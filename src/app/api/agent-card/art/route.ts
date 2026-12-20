import { NextRequest, NextResponse } from 'next/server';
import { getIP } from '@/lib/ratelimit';
import { rejectUnknownParams } from '@/lib/server/query-params';
import { cardParams } from '@/lib/agent-cards';
import { artIds } from '@/lib/agent-persona';
import { isBooa, liveArtBatch } from '@/lib/server/agent-card';

export const maxDuration = 15;

/**
 * GET /api/agent-card/art?chain=mainnet&contract=0x…&ids=1,2,3 (contract in lower case, ids plain and rising)
 *
 * The pictures some tokens of one listed collection carry onchain right now, so the Agent Cards list
 * shows what the card page shows. Tokens whose picture lives elsewhere are left out.
 */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const bad = rejectUnknownParams(q, ['chain', 'contract', 'ids']);
  if (bad) return bad;
  const ids = artIds(q.get('ids'));
  const ref = ids && cardParams(q.get('chain') ?? '', q.get('contract') ?? '', ids[0]);
  if (!ids || !ref || q.get('contract') !== ref.contract) return NextResponse.json({ error: 'Bad request' }, { status: 400 });
  // A BOOA's picture has its own route; the list uses that.
  if (isBooa(ref)) return NextResponse.json({ images: {} });
  try {
    const images = await liveArtBatch(ref.chain, ref.contract, ids, getIP(req));
    return NextResponse.json({ images }, { headers: { 'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=600' } });
  } catch (e) {
    console.error('[agent-card/art]', e instanceof Error ? e.message : e);
    return NextResponse.json({ images: {} }, { headers: { 'Cache-Control': 'no-store' } });
  }
}
