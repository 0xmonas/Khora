import { NextRequest, NextResponse } from 'next/server';
import { rejectUnknownParams } from '@/lib/server/query-params';
import { cardParams, collectionKey } from '@/lib/agent-cards';
import { awakeShare } from '@/lib/agent-index';
import { liveAccounts, readCollectionTokens, readIndexSummary } from '@/lib/server/agent-index';
import { collectionMarket } from '@/lib/server/opensea-collections';

export const maxDuration = 20;

// GET /api/collection-stats?chain=mainnet|base|robinhood&contract=…
// What an open Agent Cards collection shows over its list: how much of it is awake (the index), which
// agents' NFTs have an opened account, and its OpenSea floor and listed agents (kept an hour). Only
// collections the index knows are answered, so the site's OpenSea key is never spent on a picked contract.
export async function GET(request: NextRequest) {
  const badParam = rejectUnknownParams(request.nextUrl.searchParams, ['chain', 'contract']);
  if (badParam) return badParam;
  const ref = cardParams(request.nextUrl.searchParams.get('chain') ?? '', request.nextUrl.searchParams.get('contract') ?? '', '0');
  if (!ref) return NextResponse.json({ error: 'Invalid chain or contract' }, { status: 400 });

  const summary = await readIndexSummary();
  const count = summary?.collections[collectionKey(ref)];
  if (!summary || !count) return NextResponse.json({ error: 'Not an Agent Cards collection' }, { status: 404 });
  const tokens = await readCollectionTokens(ref);

  // Past the site's pace for OpenSea reads the counts still come, without the market. The accounts are
  // checked now (kept a minute) when the day's budget allows; else the last check stands, with its time.
  const [market, live] = await Promise.all([
    collectionMarket(ref).catch(() => null),
    tokens ? liveAccounts(ref, tokens.agents).catch(() => null) : null,
  ]);
  const agents = tokens && new Set(tokens.agents);
  return NextResponse.json({
    awake: count.awake, supply: count.supply, share: awakeShare(count.awake, count.supply),
    // Null when the day's token list could not be read: never shown as none
    accounts: live?.accounts ?? tokens?.accounts ?? null, indexedAt: summary.at,
    accountsAt: live?.at ?? summary.accountsAt ?? summary.at,
    market: market && {
      floor: market.floor, at: market.at, opensea: `https://opensea.io/collection/${market.slug}`,
      listed: agents ? market.listings.filter((l) => agents.has(l.tokenId)) : null,
    },
  }, { headers: { 'Cache-Control': market ? 'public, s-maxage=60, stale-while-revalidate=60' : 'no-store' } });
}
