import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

// ── Mocks ──

const mockSession: Record<string, unknown> = {};

vi.mock('iron-session', () => ({
  getIronSession: vi.fn(async () => mockSession),
}));

// Mock rate limiter so tests don't hit real Upstash Redis. The middleware
// imports from `@/lib/ratelimit-edge` (Edge runtime variant), so that's the
// path we have to mock — mocking `@/lib/ratelimit` was a no-op and the
// middleware was hitting the real Upstash URL in CI.
const mockRateLimitResult = { success: true, limit: 60, remaining: 59, reset: Date.now() + 60000, pending: Promise.resolve() };
vi.mock('@/lib/ratelimit-edge', () => ({
  generalLimiter: { limit: vi.fn(async () => mockRateLimitResult) },
  writeLimiter: { limit: vi.fn(async () => mockRateLimitResult) },
  imageLimiter: { limit: vi.fn(async () => mockRateLimitResult) },
  connectorLimiter: { limit: vi.fn(async () => mockRateLimitResult) },
  memoryLimit: vi.fn(() => ({ success: true })),
  getIP: vi.fn(() => '127.0.0.1'),
  rateLimitHeaders: vi.fn((r: { limit: number; remaining: number; reset: number }) => ({
    'X-RateLimit-Limit': r.limit.toString(),
    'X-RateLimit-Remaining': r.remaining.toString(),
    'X-RateLimit-Reset': r.reset.toString(),
  })),
}));

// ── Helpers ──

function makeRequest(pathname: string, method = 'GET') {
  return new NextRequest(new URL(pathname, 'http://localhost:3000'), { method });
}

// ── Tests ──

describe('Middleware', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.keys(mockSession).forEach((key) => delete mockSession[key]);
  });

  it('should allow /api/auth/nonce without session', async () => {
    const { middleware } = await import('@/middleware');

    const response = await middleware(makeRequest('/api/auth/nonce'));
    expect(response.status).toBe(200);
  });

  it('should allow /api/auth/verify without session', async () => {
    const { middleware } = await import('@/middleware');

    const response = await middleware(makeRequest('/api/auth/verify'));
    expect(response.status).toBe(200);
  });

  it('should allow /api/auth/session without session', async () => {
    const { middleware } = await import('@/middleware');

    const response = await middleware(makeRequest('/api/auth/session'));
    expect(response.status).toBe(200);
  });

  it('should allow /api/auth/logout without session', async () => {
    const { middleware } = await import('@/middleware');

    const response = await middleware(makeRequest('/api/auth/logout'));
    expect(response.status).toBe(200);
  });

  it('should return 401 for protected route without session', async () => {
    const { middleware } = await import('@/middleware');

    const response = await middleware(makeRequest('/api/agent-chat'));

    expect(response.status).toBe(401);
    const body = await response.json();
    expect(body.error).toContain('Authentication required');
  });

  it('should return 401 for /api/generate-image without session', async () => {
    const { middleware } = await import('@/middleware');

    const response = await middleware(makeRequest('/api/generate-image'));
    expect(response.status).toBe(401);
  });

  it('should allow protected route with valid session', async () => {
    mockSession.address = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045';
    mockSession.chainId = 11011;

    const { middleware } = await import('@/middleware');

    const response = await middleware(makeRequest('/api/agent-chat'));

    // NextResponse.next() returns 200
    expect(response.status).toBe(200);
  });

  it('should forward x-siwe-address header when authenticated', async () => {
    mockSession.address = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045';
    mockSession.chainId = 11011;

    const { middleware } = await import('@/middleware');

    const response = await middleware(makeRequest('/api/agent-chat'));

    // The middleware adds headers to the request (forwarded via NextResponse.next({ request: { headers } }))
    // We check the response was not a 401
    expect(response.status).toBe(200);
  });

  it('should strip forged x-siwe-address on soft-auth path without session', async () => {
    const { middleware } = await import('@/middleware');

    const request = new NextRequest(
      new URL('/api/writers-room/state', 'http://localhost:3000'),
      {
        method: 'GET',
        headers: {
          'x-siwe-address': '0xAtTaCkErAtTaCkErAtTaCkErAtTaCkErAtTaCkEr',
          'x-siwe-chain-id': '999',
        },
      },
    );

    const response = await middleware(request);

    expect(response.status).toBe(200);
    expect(response.headers.get('x-middleware-request-x-siwe-address')).toBeNull();
    expect(response.headers.get('x-middleware-request-x-siwe-chain-id')).toBeNull();
    const override = response.headers.get('x-middleware-override-headers') ?? '';
    expect(override).not.toContain('x-siwe-address');
  });

  it('should return 401 if session has nonce but no address', async () => {
    mockSession.nonce = 'some-nonce';

    const { middleware } = await import('@/middleware');

    const response = await middleware(makeRequest('/api/agent-chat'));
    expect(response.status).toBe(401);
  });

  it('should export correct matcher config', async () => {
    const { config } = await import('@/middleware');
    expect(config.matcher).toEqual(['/api/:path*', '/_next/image', '/booa/gallery/:id', '/agent-cards/:chain/:contract', '/agent-cards/:chain/:contract/:tokenId/:rest*']);
  });

  it('should cover /_next/image so image optimization is rate limited', async () => {
    const { config } = await import('@/middleware');
    expect(config.matcher).toContain('/_next/image');
  });

  it('should let an image request through without requiring a session', async () => {
    const { middleware } = await import('@/middleware');

    const response = await middleware(makeRequest('/_next/image'));
    expect(response.status).toBe(200);
  });

  // ── Public read paths (no auth required) ──

  it('should allow /api/fetch-nfts without session (public read path)', async () => {
    const { middleware } = await import('@/middleware');

    const response = await middleware(makeRequest('/api/fetch-nfts'));
    expect(response.status).toBe(200);
  });

  it('should allow /api/discover-agents without session (public read path)', async () => {
    const { middleware } = await import('@/middleware');

    const response = await middleware(makeRequest('/api/discover-agents'));
    expect(response.status).toBe(200);
  });

  it('should allow /api/fetch-agent without session (public read path)', async () => {
    const { middleware } = await import('@/middleware');

    const response = await middleware(makeRequest('/api/fetch-agent'));
    expect(response.status).toBe(200);
  });

  // ── Rate limiting ──

  it('should return 429 when rate limited', async () => {
    const ratelimit = await import('@/lib/ratelimit-edge');
    const blockedResult = { success: false, limit: 60, remaining: 0, reset: Date.now() + 60000, pending: Promise.resolve() };
    vi.mocked(ratelimit.generalLimiter.limit).mockResolvedValueOnce(blockedResult);

    const { middleware } = await import('@/middleware');

    const response = await middleware(makeRequest('/api/fetch-nfts'));
    expect(response.status).toBe(429);
    const body = await response.json();
    expect(body.error).toContain('Too many requests');
  });

  it('should use writeLimiter for POST requests', async () => {
    const ratelimit = await import('@/lib/ratelimit-edge');

    const { middleware } = await import('@/middleware');

    await middleware(makeRequest('/api/fetch-agent', 'POST'));
    expect(ratelimit.writeLimiter.limit).toHaveBeenCalled();
    expect(ratelimit.generalLimiter.limit).not.toHaveBeenCalled();
  });

  it('lets a connector call through without a session, at a pace of its own', async () => {
    const ratelimit = await import('@/lib/ratelimit-edge');
    const { middleware } = await import('@/middleware');

    expect((await middleware(makeRequest('/api/mcp', 'POST'))).status).toBe(200);
    expect(ratelimit.connectorLimiter.limit).toHaveBeenCalledTimes(1);
    expect(ratelimit.writeLimiter.limit).not.toHaveBeenCalled();
  });

  it('lets an agent call an action and sign in over plain HTTP without a site session', async () => {
    const ratelimit = await import('@/lib/ratelimit-edge');
    const { middleware } = await import('@/middleware');

    for (const path of ['/api/v1/actions/booa_get', '/api/siwa/nonce', '/api/siwa/verify']) {
      expect((await middleware(makeRequest(path, 'POST'))).status).toBe(200);
    }
    expect((await middleware(makeRequest('/api/v1/actions'))).status).toBe(200);
    expect(ratelimit.writeLimiter.limit).toHaveBeenCalledTimes(3);
  });

  it('gives pages on other sites no leave to call the connector from a browser', async () => {
    const { middleware } = await import('@/middleware');

    const answers = [];
    for (const path of ['/api/mcp', '/api/v1/actions/booa_canvas', '/api/v1/actions', '/api/siwa/nonce', '/api/siwa/verify']) {
      answers.push(await middleware(makeRequest(path, 'OPTIONS')), await middleware(makeRequest(path, path === '/api/v1/actions' ? 'GET' : 'POST')));
    }
    for (const res of answers) {
      expect(res.headers.get('access-control-allow-origin')).toBeNull();
      expect(res.headers.get('access-control-allow-headers')).toBeNull();
    }
    expect((await middleware(makeRequest('/api/fetch-nfts', 'OPTIONS'))).headers.get('access-control-allow-origin')).toBe('*');
  });

  it('closes the connector when its pace cannot be counted, and when it is exceeded', async () => {
    const ratelimit = await import('@/lib/ratelimit-edge');
    const { middleware } = await import('@/middleware');

    vi.mocked(ratelimit.connectorLimiter.limit).mockRejectedValueOnce(new Error('redis down'));
    expect((await middleware(makeRequest('/api/mcp', 'POST'))).status).toBe(503);
    vi.mocked(ratelimit.connectorLimiter.limit).mockResolvedValueOnce({ success: false, limit: 300, remaining: 0, reset: Date.now() + 1000 } as never);
    expect((await middleware(makeRequest('/api/mcp', 'POST'))).status).toBe(429);
  });

  it('should use generalLimiter for GET requests', async () => {
    const ratelimit = await import('@/lib/ratelimit-edge');

    const { middleware } = await import('@/middleware');

    await middleware(makeRequest('/api/fetch-nfts'));
    expect(ratelimit.generalLimiter.limit).toHaveBeenCalled();
  });

  it('sends ids that can never be a BOOA to the 404 page, so they return a real 404', async () => {
    const { middleware } = await import('@/middleware');
    for (const path of ['/booa/gallery/abc', '/booa/gallery/3333', '/booa/gallery/0457']) {
      const res = await middleware(makeRequest(path));
      expect(res.headers.get('x-middleware-rewrite'), path).toMatch(/\/__booa-not-found$/);
      expect(res.status, path).toBe(404);
    }
  });

  it('lets real BOOA pages through untouched', async () => {
    const { middleware } = await import('@/middleware');
    const ratelimit = await import('@/lib/ratelimit-edge');
    for (const path of ['/booa/gallery/0', '/booa/gallery/3332']) {
      const res = await middleware(makeRequest(path));
      expect(res.headers.get('x-middleware-rewrite'), path).toBeNull();
      expect(res.status).toBe(200);
    }
    expect(ratelimit.generalLimiter.limit).not.toHaveBeenCalled();
  });

  it('sends a card address that cannot be a card to the 404 page before anything is read', async () => {
    const { middleware } = await import('@/middleware');
    const ratelimit = await import('@/lib/ratelimit-edge');
    const contract = '0xfb76734ba3ff2f336894a263fe80fb43e4a6101b';
    for (const path of [`/agent-cards/polygon/${contract}/1`, '/agent-cards/mainnet/0x123/1', `/agent-cards/mainnet/${contract}/1e3`, `/agent-cards/mainnet/${contract}/-1`]) {
      const res = await middleware(makeRequest(path));
      expect(res.headers.get('x-middleware-rewrite'), path).toMatch(/\/__booa-not-found$/);
      expect(res.status, path).toBe(404);
    }
    expect(ratelimit.generalLimiter.limit).not.toHaveBeenCalled();
  });

  it('holds card pages to a per-visitor pace of their own', async () => {
    const { middleware } = await import('@/middleware');
    const ratelimit = await import('@/lib/ratelimit-edge');
    const path = '/agent-cards/mainnet/0xfb76734ba3ff2f336894a263fe80fb43e4a6101b/4265';
    expect((await middleware(makeRequest(path))).status).toBe(200);
    expect(vi.mocked(ratelimit.generalLimiter.limit).mock.calls.at(-1)?.[0]).toMatch(/^cards:/);
    // the card's share image is drawn on our side too, so it is held to the same pace
    expect((await middleware(makeRequest(`${path}/opengraph-image`))).status).toBe(200);
    expect(vi.mocked(ratelimit.generalLimiter.limit)).toHaveBeenCalledTimes(2);
    expect((await middleware(makeRequest('/agent-cards/polygon/0x1/1/opengraph-image'))).status).toBe(404);
    vi.mocked(ratelimit.generalLimiter.limit).mockResolvedValueOnce({ success: false, limit: 60, remaining: 0, reset: Date.now() + 1000 } as never);
    expect((await middleware(makeRequest(path))).status).toBe(429);
  });

  it('holds a collection page to the same pace, and sends an address that cannot be one to the 404 page', async () => {
    const { middleware } = await import('@/middleware');
    const ratelimit = await import('@/lib/ratelimit-edge');
    const path = '/agent-cards/mainnet/0xfb76734ba3ff2f336894a263fe80fb43e4a6101b';
    expect((await middleware(makeRequest(path))).status).toBe(200);
    expect(vi.mocked(ratelimit.generalLimiter.limit).mock.calls.at(-1)?.[0]).toMatch(/^cards:/);
    vi.mocked(ratelimit.generalLimiter.limit).mockResolvedValueOnce({ success: false, limit: 60, remaining: 0, reset: Date.now() + 1000 } as never);
    expect((await middleware(makeRequest(path))).status).toBe(429);
    for (const bad of ['/agent-cards/mainnet/0x123', '/agent-cards/pre-adapter/shape']) expect((await middleware(makeRequest(bad))).status, bad).toBe(404);
  });

  it('lets through the card of a BOOA agent registered before the adapter, at the same pace', async () => {
    const { middleware } = await import('@/middleware');
    const ratelimit = await import('@/lib/ratelimit-edge');
    const before = vi.mocked(ratelimit.generalLimiter.limit).mock.calls.length;
    expect((await middleware(makeRequest('/agent-cards/pre-adapter/shape/3'))).status).toBe(200);
    expect(vi.mocked(ratelimit.generalLimiter.limit).mock.calls.at(-1)?.[0]).toMatch(/^cards:/);
    // Only the chains BOOA's agents were registered on, and a BOOA's number
    for (const path of ['/agent-cards/pre-adapter/polygon/3', '/agent-cards/pre-adapter/shape/4000', '/agent-cards/pre-adapter/shape/0x1']) {
      expect((await middleware(makeRequest(path))).status, path).toBe(404);
    }
    expect(vi.mocked(ratelimit.generalLimiter.limit).mock.calls.length).toBe(before + 1);
  });
});
