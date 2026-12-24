import { NextRequest, NextResponse } from 'next/server';
import { getIronSession } from 'iron-session';
import { sessionOptions, type SessionData } from '@/lib/session';
import { cardParams } from '@/lib/agent-cards';
import { preAdapterChain } from '@/lib/pre-adapter';
import { generalLimiter, writeLimiter, imageLimiter, connectorLimiter, memoryLimit, getIP, rateLimitHeaders } from '@/lib/ratelimit-edge';

// Routes that skip SIWE session but ARE rate-limited.
// Auth routes handle their own security (nonce matching, signature verification, Bearer token).
const AUTH_PATHS = [
  '/api/auth/nonce',
  '/api/auth/verify',
  '/api/auth/session',
  '/api/auth/logout',
  '/api/writers-room/admin/publish',
  '/api/writers-room/admin/seed',
  '/api/writers-room/admin/reset',
  '/api/writers-room/cron/auto-publish',
  '/api/agent-cards/cron/index',
  '/api/agent-cards/cron/new',
  '/api/agent-cards/cron/accounts',
];

// Prefix-matched routes that work both authenticated and unauthenticated:
// session is read and headers injected if logged in, but 401 is NOT returned
// (so /writers-room/* reads work while writes still inspect x-siwe-address).
const SOFT_AUTH_PREFIXES = [
  '/api/writers-room',
];

// Public read-only routes — no auth required, rate-limited
const PUBLIC_READ_PATHS = [
  '/api/fetch-nfts',
  '/api/fetch-collections',
  '/api/nft-token',
  '/api/nft-image',
  '/api/collection-info',
  '/api/collection-stats',
  '/api/agent-binding',
  '/api/discover-agents',
  '/api/fetch-agent',
  '/api/gallery',
  '/api/agent-card',
  '/api/agent-registry',
  '/api/stats',
  '/api/agent-files',
  '/api/booa-token',
  '/api/booask',
  '/api/migration',
  '/api/booa-image',
  '/api/awakened',
  '/api/v1/booas',
  '/api/paint-ai',
  '/api/mcp',
  '/api/v1/actions',
  '/api/siwa',
];

// Public for reads, but writes must carry a verified session. PUBLIC_READ_PATHS is
// prefix-matched and method-agnostic, so without this a POST to one of those paths
// would bypass the session check entirely.
const AUTHENTICATED_WRITE_PREFIXES = [
  '/api/agent-registry',
  '/api/paint-ai',
];

const BOOA_SUPPLY = 3333;
const isBooaId = (id: string) => /^(0|[1-9]\d{0,3})$/.test(id) && Number(id) < BOOA_SUPPLY;

// Providers bail the page tree out to the client, so a page-level notFound() is
// already past the 200 status line. Ids that can never be a BOOA are decided here.
function booaPageExists(pathname: string): boolean | null {
  const m = /^\/booa\/gallery\/([^/]+)\/?$/.exec(pathname);
  return m ? isBooaId(m[1]) : null;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const page = booaPageExists(pathname);
  if (page !== null) {
    return page ? NextResponse.next() : NextResponse.rewrite(new URL('/__booa-not-found', request.url), { status: 404 });
  }

  // Strip any x-siwe-* headers the client may have forged. We re-set
  // these only after a server-side session check passes. Without this,
  // soft-auth and public-read paths would forward attacker-controlled
  // values straight to route handlers, letting any user impersonate
  // another address.
  const sanitizedHeaders = new Headers(request.headers);
  sanitizedHeaders.delete('x-siwe-address');
  sanitizedHeaders.delete('x-siwe-chain-id');
  const sanitizedNext = () =>
    NextResponse.next({ request: { headers: sanitizedHeaders } });

  const ip = getIP(request);

  // A card page reads outside services and renders on our side, and its addresses have no end.
  // One that cannot be a card stops here; the rest are held to a per-visitor pace.
  if (pathname.startsWith('/agent-cards/')) {
    // Without a token it is the collection's own page
    const [chain = '', contract = '', tokenId = '0'] = pathname.replace(/\/$/, '').split('/').slice(2);
    // Besides a card by chain, contract and token: a BOOA agent from before the adapter, by chain name and BOOA number
    const preAdapter = chain === 'pre-adapter' && preAdapterChain(contract) !== null && /^\d{1,4}$/.test(tokenId) && Number(tokenId) >= 1 && Number(tokenId) <= 3333;
    if (!preAdapter && !cardParams(chain, contract, tokenId)) return NextResponse.rewrite(new URL('/__booa-not-found', request.url), { status: 404 });
    let cardOk = true;
    try {
      cardOk = (await generalLimiter.limit(`cards:${ip}`)).success;
    } catch {
      cardOk = memoryLimit(`cards:${ip}`, 60).success;
    }
    return cardOk ? NextResponse.next() : new NextResponse('Too many requests.', { status: 429 });
  }

  if (pathname.startsWith('/_next/image')) {
    let imgOk = true;
    try {
      imgOk = (await imageLimiter.limit(ip)).success;
    } catch {
      imgOk = memoryLimit(`img:${ip}`, 240).success;
    }
    if (!imgOk) {
      return new NextResponse('Too many requests.', { status: 429 });
    }
    return NextResponse.next();
  }

  // ── Rate limiting (applied to ALL API routes, no exceptions) ──
  const isWrite = request.method !== 'GET';
  const isImage = !isWrite && (pathname.startsWith('/api/booa-image/') || pathname === '/api/nft-image');
  let rl: Awaited<ReturnType<typeof generalLimiter.limit>> | null = null;
  try {
    rl = await (pathname === '/api/mcp' ? connectorLimiter : isWrite ? writeLimiter : isImage ? imageLimiter : generalLimiter).limit(ip);
  } catch {
    if (isWrite || pathname.startsWith('/api/auth/')) {
      return NextResponse.json(
        { error: 'Service temporarily unavailable. Please try again later.' },
        { status: 503 },
      );
    }
    if (!memoryLimit(isImage ? `img:${ip}` : `read:${ip}`, isImage ? 240 : 60).success) {
      return NextResponse.json(
        { error: 'Too many requests. Please try again later.' },
        { status: 429 },
      );
    }
  }
  if (rl && !rl.success) {
    return NextResponse.json(
      { error: 'Too many requests. Please try again later.' },
      { status: 429, headers: rateLimitHeaders(rl) },
    );
  }

  // Auth routes — rate-limited above, skip SIWE (they handle their own auth)
  if (AUTH_PATHS.some((path) => pathname === path)) {
    return sanitizedNext();
  }

  // Only genuinely mutating methods need a session. OPTIONS (CORS preflight) and HEAD
  // must still fall through to the public-read branch, or agent-facing GET consumers
  // of these public endpoints lose preflight.
  const isMutating = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method);
  const writeNeedsSession =
    isMutating &&
    AUTHENTICATED_WRITE_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(prefix + '/'),
    );

  // Public read-only routes — skip auth, already rate-limited above
  if (
    !writeNeedsSession &&
    PUBLIC_READ_PATHS.some((path) => pathname === path || pathname.startsWith(path + '/'))
  ) {
    // What agents call (the connector, the actions, sign-in) is called by servers and CLIs. A page on
    // another site gets no CORS leave here, so its preflight fails and it cannot spend the day's
    // ceilings through its visitors.
    if (pathname === '/api/mcp' || pathname.startsWith('/api/v1/actions') || pathname.startsWith('/api/siwa/')) {
      return request.method === 'OPTIONS' ? new NextResponse(null, { status: 204 }) : NextResponse.next({ request: { headers: sanitizedHeaders } });
    }
    // Handle CORS preflight (OPTIONS) requests
    if (request.method === 'OPTIONS') {
      return new NextResponse(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
          'Access-Control-Max-Age': '86400',
        },
      });
    }
    const response = NextResponse.next({ request: { headers: sanitizedHeaders } });
    response.headers.set('Access-Control-Allow-Origin', '*');
    response.headers.set('Access-Control-Allow-Methods', 'GET, OPTIONS');
    response.headers.set('Access-Control-Allow-Headers', 'Content-Type');
    return response;
  }

  // Read session from cookie
  const response = NextResponse.next();
  const session = await getIronSession<SessionData>(request, response, sessionOptions);

  const isSoftAuth =
    SOFT_AUTH_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(prefix + '/'),
    );

  if (!session.address) {
    if (isSoftAuth) return sanitizedNext();
    return NextResponse.json(
      { error: 'Authentication required. Please sign in with your wallet.' },
      { status: 401 },
    );
  }

  // Re-add the verified identity headers on top of the sanitized base.
  sanitizedHeaders.set('x-siwe-address', session.address);
  if (session.chainId) {
    sanitizedHeaders.set('x-siwe-chain-id', session.chainId.toString());
  }

  return NextResponse.next({
    request: {
      headers: sanitizedHeaders,
    },
  });
}

export const config = {
  matcher: ['/api/:path*', '/_next/image', '/booa/gallery/:id', '/agent-cards/:chain/:contract', '/agent-cards/:chain/:contract/:tokenId/:rest*'],
};
