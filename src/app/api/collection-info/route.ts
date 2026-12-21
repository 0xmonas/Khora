import { NextRequest, NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import { rejectUnknownParams } from '@/lib/server/query-params';
import { collectionInfo } from '@/lib/server/opensea-collections';
import { getIP, openseaPickIpLimiter, openseaPickLimiter } from '@/lib/ratelimit-edge';
import { cardParams, collectionLogo, type CardChain } from '@/lib/agent-cards';

export const maxDuration = 15;

/** A picked collection's page, kept a day. Only a read that is not kept spends the site's OpenSea pace;
 *  past it the read throws, so nothing is kept and the next visit asks again. */
const pickedInfo = (ref: { chain: CardChain; contract: string }) => unstable_cache(async () => {
  if (!(await openseaPickLimiter.limit('all').then((r) => r.success, () => false))) throw new Error('past the pace');
  return collectionInfo(ref, { refused: false });
}, ['picked-collection-info', ref.chain, ref.contract], { revalidate: 86_400 })();

// GET /api/collection-info?chain=mainnet|base|robinhood&contract=…
// A collection's OpenSea page (banner, logo, dates, links), the same one Agent Cards shows, for a
// collection AgentBind opens. Kept a day per collection; past the site's pace it answers without it.
export async function GET(request: NextRequest) {
  const badParam = rejectUnknownParams(request.nextUrl.searchParams, ['chain', 'contract']);
  if (badParam) return badParam;
  const ref = cardParams(request.nextUrl.searchParams.get('chain') ?? '', request.nextUrl.searchParams.get('contract') ?? '', '0');
  if (!ref) return NextResponse.json({ error: 'Invalid chain or contract' }, { status: 400 });

  // A visitor picks the contract, so one visitor gets only a small share of the site's OpenSea pace
  const mine = await openseaPickIpLimiter.limit(getIP(request)).then((r) => r.success, () => false);
  if (!mine) return NextResponse.json({ info: null, logo: collectionLogo(ref, null) }, { headers: { 'Cache-Control': 'no-store' } });

  const info = await pickedInfo(ref).catch(() => null);
  return NextResponse.json({ info, logo: collectionLogo(ref, info?.logo ?? null) }, {
    headers: { 'Cache-Control': info ? 'public, s-maxage=3600, stale-while-revalidate=86400' : 'no-store' },
  });
}
