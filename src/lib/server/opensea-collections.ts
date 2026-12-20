import { unstable_cache } from 'next/cache';
import { openseaChain, toCollectionInfo, type CardChain, type CollectionInfo } from '@/lib/agent-cards';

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

/** A contract's collection on OpenSea, kept for good: it does not change. */
const slugOf = (c: { chain: CardChain; contract: string }, gate: { refused: boolean }) => unstable_cache(async (): Promise<string | null> => {
  if (gate.refused) throw new Error('waiting for the next rebuild');
  const chain = openseaChain(c.chain);
  if (!chain) return null;
  const contract = (await get(`/chain/${chain}/contract/${c.contract}`, gate)) as { collection?: unknown } | null;
  return typeof contract?.collection === 'string' && /^[a-z0-9_-]{1,100}$/.test(contract.collection) ? contract.collection : null;
}, ['opensea-slug', c.chain, c.contract], { revalidate: false })();
