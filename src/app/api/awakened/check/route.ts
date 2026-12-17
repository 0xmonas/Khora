import { NextRequest, NextResponse } from 'next/server';
import { rejectUnknownParams } from '@/lib/server/query-params';
import { checkAwakened } from '@/lib/server/awakened';
import { isTokenId } from '@/lib/server/booa';
import { getIP } from '@/lib/ratelimit';

export const maxDuration = 30;

const NO_STORE = { 'Cache-Control': 'no-store' };

export async function GET(req: NextRequest) {
  const badParam = rejectUnknownParams(req.nextUrl.searchParams, ['tokenId']);
  if (badParam) return badParam;
  const raw = req.nextUrl.searchParams.get('tokenId') ?? '';
  const tokenId = Number(raw);
  if (!/^(0|[1-9]\d{0,3})$/.test(raw) || !isTokenId(tokenId)) {
    return NextResponse.json({ error: 'Invalid tokenId' }, { status: 400 });
  }

  try {
    const result = await checkAwakened(tokenId, getIP(req));
    if (!result) return NextResponse.json({ status: 'checking' }, { status: 202, headers: NO_STORE });
    return NextResponse.json({ tokenId, awakened: result.agentId !== null, agentId: result.agentId }, { headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: 'Could not check right now' }, { status: 503, headers: NO_STORE });
  }
}
