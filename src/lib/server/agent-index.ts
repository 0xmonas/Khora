import { unstable_cache } from 'next/cache';
import { parseAbi } from 'viem';
import { CARD_CHAINS, registeredUrl, type CardChain } from '@/lib/agent-cards';
import { NextRequest, NextResponse } from 'next/server';
import { buildIndex, knownIn, mergeIndex, setAccounts, type CollectionTokens, type IndexParts, type IndexSummary, type Supply } from '@/lib/agent-index';
import { rejectUnknownParams } from '@/lib/server/query-params';
import { tokenAccount } from '@/lib/token-account';
import { chainClient } from '@/lib/server/chain-clients';
import { codeSizes } from '@/lib/server/code-sizes';
import { getRedis } from '@/lib/server/redis';

// The index jobs and their readers: a full read every hour, the agents bound since then every minute, and
// every agent's NFT account every ten minutes. Nothing is written until every read of a run is done, so a
// run that dies half way leaves the last index in place. Chain errors are dropped unread: their text
// carries the key. All runs share one lock and one daily budget of chain reads.

const SUMMARY = 'agent-cards:index:summary';
const tokensKey = (key: string) => `agent-cards:index:${key}`;
// Each run has its own lock, held a little past its time limit so a run Vercel stops frees it soon; the
// write itself has a short lock that a run waits for, so runs of different kinds never skip each other
const RUN_LOCK: Record<'full' | 'new' | 'accounts', number> = { full: 310, new: 70, accounts: 130 };
const WRITE_LOCK = 'agent-cards:index:write';
// Kept a week, so a collection that leaves the explorer drops out on its own
const KEEP = 7 * 86_400;
const MULTICALL = '0xcA11bde05977b3631167028862bE2a173976CA11';
const DEAD = '0x000000000000000000000000000000000000dEaD';
const SUPPLY_ABI = parseAbi(['function totalSupply() view returns (uint256)', 'function balanceOf(address) view returns (uint256)']);
// Past this many pages the explorer's list is not what it should be
const MAX_PAGES = 400;

/** One page of the explorer's agents. Asked to wait, it waits only when the wait ends before `deadline`. */
async function page(offset: number, deadline: number): Promise<{ items: unknown[]; total: number }> {
  const res = await fetch(registeredUrl(offset), { signal: AbortSignal.timeout(15_000), cache: 'no-store' });
  // The explorer allows 300 requests a window and says when the window resets
  if (res.status === 429) {
    const wait = Math.min(60, Math.max(1, Number(res.headers.get('ratelimit-reset')) || 10)) * 1000;
    if (Date.now() + wait < deadline) {
      await new Promise((resolve) => setTimeout(resolve, wait));
      return page(offset, deadline);
    }
  }
  if (!res.ok) throw new Error(`explorer ${res.status}`);
  const json = await res.json() as { items?: unknown; total?: unknown };
  const total = Number(json.total);
  if (!Array.isArray(json.items) || !Number.isSafeInteger(total) || total <= 0) throw new Error('explorer answered without a list');
  // Only what the index uses: a full row carries the agent's whole registration
  return { items: json.items.map((r) => ({ chain: r?.chain, boundAddress: r?.boundAddress, tokenId: r?.tokenId, currentControllerHolder: r?.currentControllerHolder, flags: { currentlyOwnerless: r?.flags?.currentlyOwnerless } })), total };
}

/** Every registered agent, one page after another; throws when any page fails. */
async function allIdentities(deadline: number): Promise<unknown[]> {
  const first = await page(0, deadline);
  if (first.total > MAX_PAGES * 200) throw new Error('explorer lists more agents than the index reads');
  const rows = [...first.items];
  for (let i = 1; i < Math.ceil(first.total / 200); i++) rows.push(...(await page(i * 200, deadline)).items);
  // Rows that left the list while it was read are missing: a short list is not written as the whole
  const unique = new Set(rows.map((r) => { const x = r as Record<string, unknown>; return `${x.chain}:${x.boundAddress}:${x.tokenId}`; })).size;
  if (unique < first.total * 0.98) throw new Error('explorer list came short');
  return rows;
}

const keyOf = (raw: unknown) => {
  const p = (raw ?? {}) as Record<string, unknown>;
  return typeof p.chain === 'string' && typeof p.boundAddress === 'string' && typeof p.tokenId === 'string' && /^\d{1,78}$/.test(p.tokenId) && /^0x[0-9a-fA-F]{40}$/.test(p.boundAddress) && Object.hasOwn(CARD_CHAINS, p.chain)
    ? { chain: p.chain as CardChain, contract: p.boundAddress.toLowerCase(), tokenId: p.tokenId } : null;
};

// Chain reads (eth_call, 26 CU) the jobs may make in a day, and what visitors opening a collection may, counted
// apart so visitors cannot stop the jobs. Past it they stop until tomorrow and the pages show the last read.
const DAILY_CU = { jobs: 400_000, visitors: 100_000 };
type Budget = keyof typeof DAILY_CU;
const CALL_CU = 26;
const PER_READ = 500;
export async function spendReads(calls: number, budget: Budget = 'jobs'): Promise<boolean> {
  const key = `agent-cards:cu:${budget === 'jobs' ? '' : `${budget}:`}${new Date().toISOString().slice(0, 10)}`;
  try {
    const redis = getRedis();
    const used = await redis.incrby(key, calls * CALL_CU);
    if (used === calls * CALL_CU) await redis.expire(key, 172_800);
    return used <= DAILY_CU[budget];
  } catch {
    return false;
  }
}

type Ref = { chain: CardChain; contract: string; tokenId: string };
const refsOf = (rows: unknown[]) => rows.map(keyOf).filter((r): r is Ref => !!r);
const refsInIndex = (index: IndexParts): Ref[] => Object.entries(index.tokens).flatMap(([key, t]) => {
  const [chain, contract] = key.split(':') as [CardChain, string];
  return t.agents.map((tokenId) => ({ chain, contract, tokenId }));
});

/** Which of these NFTs have an opened Tokenbound account, as "chain:contract:token". Throws when a chain
 *  does not answer or the day's budget is spent. */
async function openedAccounts(all: Ref[], budget: Budget = 'jobs'): Promise<Set<string>> {
  const opened = new Set<string>();
  for (const chain of Object.keys(CARD_CHAINS) as CardChain[]) {
    const refs = [...new Map(all.filter((r) => r.chain === chain).map((r) => [`${r.contract}:${r.tokenId}`, r])).values()];
    if (!refs.length) continue;
    const client = chainClient(chain);
    if (!(await spendReads(Math.ceil(refs.length / PER_READ), budget))) throw new Error('no account sizes: the day\'s budget is spent');
    const sizes = client && await codeSizes(client, refs.map((r) => tokenAccount(CARD_CHAINS[chain].id, r.contract, r.tokenId)));
    if (!sizes) throw new Error(`no account sizes on ${chain}`);
    refs.forEach((r, i) => { if (sizes[i] > 0) opened.add(`${chain}:${r.contract}:${r.tokenId}`); });
  }
  return opened;
}

/** Each collection's `totalSupply()` and what 0x…dEaD holds, in one read a chain; a chain that fails gives none. */
async function supplies(identities: unknown[]): Promise<Record<string, Supply>> {
  const out: Record<string, Supply> = {};
  for (const chain of Object.keys(CARD_CHAINS) as CardChain[]) {
    const contracts = [...new Set(identities.map(keyOf).filter((r) => r?.chain === chain).map((r) => r!.contract))];
    const client = chainClient(chain);
    if (!contracts.length || !client) continue;
    const res = await client.multicall({
      // One call a chain: split into many at once, they run past the plan's pace
      multicallAddress: MULTICALL, allowFailure: true, batchSize: 0,
      contracts: contracts.flatMap((address) => [
        { address: address as `0x${string}`, abi: SUPPLY_ABI, functionName: 'totalSupply' as const },
        { address: address as `0x${string}`, abi: SUPPLY_ABI, functionName: 'balanceOf' as const, args: [DEAD] as const },
      ]),
    }).catch(() => null);
    if (!res) continue;
    contracts.forEach((c, i) => {
      const [total, dead] = [res[i * 2], res[i * 2 + 1]];
      out[`${chain}:${c}`] = { total: total.status === 'success' ? total.result as bigint : null, dead: dead.status === 'success' ? dead.result as bigint : null };
    });
  }
  return out;
}

export type IndexRun = { ran: false; reason: 'busy' | 'no index yet' } | { ran: true; collections: number; agents: number };

/** The full index, read but not written; throws when a read fails. */
export async function buildDailyIndex(deadline = Date.now() + 240_000) {
  const identities = await allIdentities(deadline);
  const [opened, supply] = await Promise.all([openedAccounts(refsOf(identities)), supplies(identities)]);
  return { identities: identities.length, ...buildIndex(identities, opened, supply) };
}

const now = () => Math.floor(Date.now() / 1000);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The kept lists of these collections; throws when one the summary names is missing, since adding on top
 *  of a missing list would count its agents again. */
async function loadTokens(summary: IndexSummary, keys: string[]): Promise<Record<string, CollectionTokens>> {
  if (!keys.length) return {};
  const lists = await getRedis().mget<(CollectionTokens | null)[]>(...keys.map(tokensKey));
  const out: Record<string, CollectionTokens> = {};
  keys.forEach((k, i) => {
    if (lists[i]) out[k] = lists[i]!;
    else if (summary.collections[k]) throw new Error('index list missing');
  });
  return out;
}

/** The whole index as kept, or null when there is none. */
async function loadIndex(): Promise<(IndexParts & { summary: IndexSummary }) | null> {
  const summary = await getRedis().get<IndexSummary>(SUMMARY);
  if (!summary) return null;
  return { summary, collections: summary.collections, tokens: await loadTokens(summary, Object.keys(summary.collections)) };
}

/** Writes these lists and the summary at once: old and new keys are never mixed. */
async function writeIndex(tokens: Record<string, CollectionTokens>, summary: IndexSummary) {
  const write = getRedis().multi();
  for (const [key, t] of Object.entries(tokens)) write.set(tokensKey(key), t, { ex: KEEP });
  write.set(SUMMARY, summary, { ex: KEEP });
  await write.exec();
}

/** Runs `write` under the short write lock, waiting up to 15 seconds for another run's write to end. */
async function withWriteLock<T>(write: () => Promise<T>): Promise<T> {
  const redis = getRedis();
  for (const until = Date.now() + 15_000; !(await redis.set(WRITE_LOCK, Date.now(), { nx: true, ex: 20 })); await sleep(250)) {
    if (Date.now() > until) throw new Error('index write busy');
  }
  try {
    return await write();
  } finally {
    await redis.del(WRITE_LOCK).catch(() => null);
  }
}

/** One run of a kind at a time; a second run of the same kind gives way. */
async function locked(kind: keyof typeof RUN_LOCK, run: () => Promise<IndexRun>): Promise<IndexRun> {
  const redis = getRedis();
  const key = `agent-cards:index:lock:${kind}`;
  if (!(await redis.set(key, Date.now(), { nx: true, ex: RUN_LOCK[kind] }))) return { ran: false, reason: 'busy' };
  try {
    return await run();
  } finally {
    await redis.del(key).catch(() => null);
  }
}

/** Every hour: the whole index read again and written; throws (and writes nothing) when a read fails. */
export const runIndex = () => locked('full', async () => {
  const { identities, collections, tokens } = await buildDailyIndex();
  await withWriteLock(() => writeIndex(tokens, { at: now(), accountsAt: now(), collections }));
  return { ran: true, collections: Object.keys(collections).length, agents: identities };
});

const keyOfRow = (r: unknown) => { const k = keyOf(r); return k ? `${k.chain}:${k.contract}` : null; };

/** Every minute: the agents bound since the index was written, newest first, added on top of it. Only the
 *  collections they belong to are read and written. The explorer is not waited for: the next minute asks again. */
export const runNew = () => locked('new', async () => {
  const redis = getRedis();
  const summary = await redis.get<IndexSummary>(SUMMARY);
  if (!summary) return { ran: false, reason: 'no index yet' };
  const deadline = Date.now() + 40_000;
  const rows: unknown[] = [];
  const tokens: Record<string, CollectionTokens> = {};
  // Up to five pages; a busier minute than that is left to the next full read
  for (let i = 0; i < 5; i++) {
    const { items } = await page(i * 200, deadline);
    const keys = [...new Set(items.map(keyOfRow).filter((k): k is string => !!k && !(k in tokens)))];
    Object.assign(tokens, await loadTokens(summary, keys));
    const fresh = items.filter((r) => !knownIn({ tokens }, r));
    rows.push(...fresh);
    if (fresh.length < items.length || items.length < 200) break;
  }
  if (!rows.length) return { ran: true, collections: Object.keys(summary.collections).length, agents: 0 };
  const opened = await openedAccounts(refsOf(rows));
  const changed = [...new Set(rows.map(keyOfRow).filter((k): k is string => !!k))];
  return withWriteLock(async () => {
    // Read again under the lock: another run may have written since
    const current = await redis.get<IndexSummary>(SUMMARY);
    if (!current) return { ran: false, reason: 'no index yet' } as const;
    const merged = mergeIndex({ collections: current.collections, tokens: await loadTokens(current, changed) }, rows, opened);
    await writeIndex(Object.fromEntries(changed.map((k) => [k, merged.tokens[k]]).filter(([, t]) => t)), { ...current, at: now(), collections: merged.collections });
    return { ran: true, collections: Object.keys(merged.collections).length, agents: rows.length };
  });
});

/** Every ten minutes: every agent's NFT account checked again, from the token lists already kept. */
export const runAccounts = () => locked('accounts', async () => {
  const index = await loadIndex();
  if (!index) return { ran: false, reason: 'no index yet' };
  const refs = refsInIndex(index);
  const opened = await openedAccounts(refs);
  const checked = new Set(refs.map((r) => `${r.chain}:${r.contract}:${r.tokenId}`));
  return withWriteLock(async () => {
    const current = await loadIndex();
    if (!current) return { ran: false, reason: 'no index yet' } as const;
    const updated = setAccounts(current, opened, checked);
    await writeIndex(updated.tokens, { ...current.summary, at: now(), accountsAt: now(), collections: updated.collections });
    return { ran: true, collections: Object.keys(updated.collections).length, agents: refs.length };
  });
});

/** A collection's opened NFT accounts checked now, kept a minute, within the day's budget; null when it
 *  could not be checked. For the collection someone opens, so its filter is never more than a minute old. */
export const liveAccounts = (c: { chain: CardChain; contract: string }, agents: string[]) => unstable_cache(async () => {
  if (!agents.length) return { accounts: [] as string[], at: now() };
  const opened = await openedAccounts(agents.map((tokenId) => ({ chain: c.chain, contract: c.contract, tokenId })), 'visitors');
  return { accounts: agents.filter((id) => opened.has(`${c.chain}:${c.contract}:${id}`)), at: now() };
}, ['agent-cards-live-accounts', c.chain, c.contract, String(agents.length)], { revalidate: 60 })();

/** A cron route: only Vercel's cron (its secret), no query, and our own words only when a run fails. */
export async function cronRoute(request: NextRequest, run: () => Promise<IndexRun>) {
  const expected = process.env.CRON_SECRET;
  if (!expected || request.headers.get('authorization') !== `Bearer ${expected}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const badParam = rejectUnknownParams(request.nextUrl.searchParams, []);
  if (badParam) return badParam;
  try {
    const result = await run();
    return result.ran || result.reason !== 'busy' ? NextResponse.json(result) : NextResponse.json({ error: 'Already running' }, { status: 409 });
  } catch (e) {
    // A chain error is never passed on, since it carries the node's key
    console.warn('[agent-cards index] not written:', e instanceof Error && /^(explorer|no account)/.test(e.message) ? e.message : 'a read failed');
    return NextResponse.json({ error: 'Not written; the last index stays' }, { status: 502 });
  }
}

export async function readIndexSummary(): Promise<IndexSummary | null> {
  return getRedis().get<IndexSummary>(SUMMARY).catch(() => null);
}

/** The summary for a page that is built once and reused: a Redis read may only happen there inside a cache of
 *  its own, or the page answers 500 the first time it is rebuilt. Kept a minute, like the index's freshest run. */
export const pageIndexSummary = unstable_cache(readIndexSummary, ['agent-cards-index-summary'], { revalidate: 60 });

export async function readCollectionTokens(c: { chain: CardChain; contract: string }): Promise<CollectionTokens | null> {
  return getRedis().get<CollectionTokens>(tokensKey(`${c.chain}:${c.contract}`)).catch(() => null);
}
