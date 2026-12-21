import { unstable_cache } from 'next/cache';
import { openseaChain, toCollectionInfo, type CardChain, type CollectionInfo } from '@/lib/agent-cards';
import { cheapestPerToken, toFloor, toListings, type Listing } from '@/lib/opensea-market';
import { openseaMarketLimiter } from '@/lib/ratelimit-edge';

const API = 'https://api.opensea.io/api/v2';

/** The explorer's collections are the only ones asked about, and each page at most once a day, so the site's
 *  OpenSea key is never spent on a contract someone else picked. The key allows 120 requests a minute: past
 *  that a rebuild stops asking and the next one carries on. */
const TTL = 86_400;

async function get(path: string, gate: { refused: boolean }): Promise<unknown> {
  const key = process.env.OPENSEA_API_KEY;
  if (!key) throw new Error('no OpenSea key');
  const res = await fetch(`${API}${path}`, { headers: { 'x-api-key': key, accept: 'application/json' }, signal: AbortSignal.timeout(5000), cache: 'no-store' });
  gate.refused ||= res.status === 429;
  // A contract OpenSea does not list answers 400 or 404: that is an answer, kept like any other
  if (res.status === 400 || res.status === 404) return null;
  if (!res.ok) throw new Error(`OpenSea ${res.status}`);
  return res.json();
}

/** One collection's OpenSea page, or null when OpenSea does not list it. A read that fails throws, so
 *  nothing wrong is kept and it is tried again on the next rebuild. */
export const collectionInfo = (c: { chain: CardChain; contract: string }, gate: { refused: boolean }) => unstable_cache(async (): Promise<CollectionInfo | null> => {
  const slug = await slugOf(c, gate);
  if (!slug) return null;
  if (gate.refused) throw new Error('waiting for the next rebuild');
  return toCollectionInfo(await get(`/collections/${slug}`, gate));
}, ['opensea-collection', c.chain, c.contract], { revalidate: TTL })();

/** A contract's collection on OpenSea, kept a month: it rarely changes, and a kept answer is not kept forever. */
const slugOf = (c: { chain: CardChain; contract: string }, gate: { refused: boolean }) => unstable_cache(async (): Promise<string | null> => {
  if (gate.refused) throw new Error('waiting for the next rebuild');
  const chain = openseaChain(c.chain);
  if (!chain) return null;
  const contract = (await get(`/chain/${chain}/contract/${c.contract}`, gate)) as { collection?: unknown } | null;
  return typeof contract?.collection === 'string' && /^[a-z0-9_-]{1,100}$/.test(contract.collection) ? contract.collection : null;
}, ['opensea-slug', c.chain, c.contract], { revalidate: 30 * 86_400 })();

/** A collection's OpenSea market, kept an hour: its floor and up to the 1,000 cheapest listings, one a token.
 *  Only the explorer's collections get here (the route checks the day's index first). */
export const collectionMarket = (c: { chain: CardChain; contract: string }) => unstable_cache(async () => {
  // Only a read that is not kept pays: up to seven OpenSea calls, so its own pace keeps the key under its limit
  if (!(await openseaMarketLimiter.limit('all').then((r) => r.success, () => false))) throw new Error('past the pace');
  const gate = { refused: false };
  const slug = await slugOf(c, gate);
  if (!slug) return null;
  if (gate.refused) throw new Error('waiting for the next read');
  const floor = toFloor(await get(`/collections/${slug}/stats`, gate));
  const listings: Listing[] = [];
  let next: string | null = null;
  for (let page = 0; page < 5; page++) {
    const json = (await get(`/listings/collection/${slug}/best?limit=200${next ? `&next=${encodeURIComponent(next)}` : ''}`, gate)) as { next?: unknown } | null;
    // A page that does not come is not the end of the list: nothing half read is kept
    if (gate.refused || (page > 0 && !json)) throw new Error('listings not whole');
    listings.push(...toListings(json, c.contract));
    next = typeof json?.next === 'string' && json.next.length < 2000 ? json.next : null;
    if (!next) break;
  }
  // Prices as text: a bigint cannot be kept in the cache
  return { slug, floor, listings: cheapestPerToken(listings).map(({ tokenId, price, currency }) => ({ tokenId, price, currency })), at: Math.floor(Date.now() / 1000) };
}, ['opensea-market', c.chain, c.contract], { revalidate: 3600 })();
