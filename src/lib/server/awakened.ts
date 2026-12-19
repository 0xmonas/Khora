// Canonical agentic-data source: reads Adapter8004 bindings straight from chain.
//
// An "awakening" is an AgentBound event on the adapter for the BOOA contract —
// a BOOA that became an onchain ERC-8004 agent. This module is the single place
// every surface (Agent Chat, BOOASK, /api/awakened) resolves binding facts
// from, so the numbers never disagree.

import { createPublicClient, decodeEventLog, encodeEventTopics, fallback, http, pad, parseAbiItem } from 'viem';
import { mainnet, shapeSepolia } from 'viem/chains';
import { getAdapterAddress } from '@/lib/contracts/booa-adapter';
import { getV2Address } from '@/lib/contracts/booa-v2';
import { CHAIN_CONFIG } from '@/types/agent';
import { getRedis } from '@/lib/server/redis';

const ALCHEMY_API_KEY = process.env.ALCHEMY_API_KEY || '';
const ALCHEMY_NETWORKS: Partial<Record<number, string>> = {
  1: 'eth-mainnet',
  8453: 'base-mainnet',
  360: 'shape-mainnet',
  11011: 'shape-sepolia',
};

function rpcUrlsFor(chainId: number): string[] {
  const cfg = Object.values(CHAIN_CONFIG).find((c) => c.chainId === chainId);
  const urls = cfg ? [...cfg.rpcUrls] : [];
  const net = ALCHEMY_NETWORKS[chainId];
  // Public RPCs cap eth_getLogs ranges; prefer Alchemy where we have coverage.
  if (ALCHEMY_API_KEY && net) return [`https://${net}.g.alchemy.com/v2/${ALCHEMY_API_KEY}`, ...urls];
  return urls;
}

const AGENT_BOUND_EVENT =
  'event AgentBound(uint256 indexed agentId, uint8 indexed standard, address indexed tokenContract, uint256 tokenId, address registeredBy)';
const WALLET_EVENTS = [
  parseAbiItem('event AgentWalletSet(uint256 indexed agentId, address indexed newWallet, address indexed updatedBy)'),
  parseAbiItem('event AgentWalletUnset(uint256 indexed agentId, address indexed updatedBy)'),
] as const;

// eth_getLogs page size + a per-call page cap. The index is cumulative and persisted,
// so a long-idle instance catches up over successive calls instead of one huge scan.
const LOG_PAGE = BigInt(9_999);
const CATCHUP_PAGES = 30;

// First block that could contain an awakening per chain (the BOOA token contract's
// deploy block). Scanning forward from here — rather than a fixed window back from
// head — is what stops early awakenings from silently dropping off the list.
const DEPLOY_BLOCK: Partial<Record<number, bigint>> = {
  1: BigInt(25_555_954), // BOOA ETH contract deploy
};
// Chains without a known deploy block seed from a window back and accumulate forward.
const SEED_SPAN = BigInt(120_000);
// Skip re-scanning when the index is caught up and was refreshed this recently.
const FRESH_WINDOW_MS = 60_000;
const HEAD_SLACK = BigInt(5);
// Blocks read again on every scan, so an event a reorg moved or a lagging node missed is found.
const RESCAN_BLOCKS = BigInt(12);

export interface Awakening {
  agentId: number;
  tokenId: number;
  awakenedBy: string;      // registeredBy from the event
  block: number;
  awakenedAt: number | null; // ms
  txHash: string;
  walletSetBy: string | null;
  walletBlock: number;
}

interface AwakenedIndex {
  agents: Awakening[];
  cursor: number;   // last block scanned (inclusive)
  updatedAt: number; // ms
}

const clients = new Map<number, ReturnType<typeof createPublicClient>>();
async function makeClient(chainId: number) {
  const cached = clients.get(chainId);
  if (cached) return cached;
  const urls = rpcUrlsFor(chainId);
  if (urls.length === 0) return null;
  const client = createPublicClient({ transport: fallback(urls.map((u) => http(u))) });
  clients.set(chainId, client);
  return client;
}

/**
 * Cumulative, persisted index of every AgentBound event for the BOOA contract on
 * `chainId`, newest first. Every surface that needs binding facts goes through here,
 * so they cannot disagree. The index scans FORWARD from the token contract's deploy
 * block and never forgets a binding: every binding of a token is kept, and readers
 * that want one per token get the newest. Each call only scans blocks past the
 * stored cursor (bounded per call), so cost stays low once caught up. `fresh` forces
 * a delta scan even when the index was refreshed within FRESH_WINDOW_MS.
 */
const INDEX_KEY = (chainId: number) => `awakened:index:v3:${chainId}`;
const PREV_INDEX_KEY = (chainId: number) => `awakened:index:v2:${chainId}`;
const CATCHUP_LOCK = (chainId: number) => `awakened:catchup:lock:${chainId}`;
const CATCHUP_LOCK_S = 30;

// Old blocks: Alchemy's free tier caps eth_getLogs at 10 blocks and public nodes refuse
// archive ranges, so a history older than a page is read from Etherscan instead.
const EXPLORER = 'https://api.etherscan.io/v2/api';
const EXPLORER_PAGE = 1000;
const EXPLORER_PAGES = 10;
const EXPLORER_TIMEOUT_MS = 8000;
// The explorer may trail the head; the nodes read these last blocks again.
const SEED_LAG = BigInt(64);

export async function scanAwakenings(chainId: number, fresh = false): Promise<Awakening[]> {
  return (await scan(chainId, fresh)).agents;
}

/**
 * `head`: the chain head this result covers, or null when it may miss recent blocks.
 * `startedAt`: when that head was read, so an answer's age counts from there.
 */
function newestPerToken(all: Awakening[]): Awakening[] {
  const byToken = new Map<number, Awakening>();
  for (const a of all) {
    const prev = byToken.get(a.tokenId);
    if (!prev || a.block > prev.block) byToken.set(a.tokenId, a);
  }
  return Array.from(byToken.values()).sort((a, b) => b.block - a.block);
}

/**
 * The per-token answer while this index has not reached the head: the index it
 * replaces, for as long as that one has read further. A failed read throws.
 */
async function whileBehind(chainId: number, all: Awakening[], cursor: number): Promise<Awakening[]> {
  const prev = await getRedis().get<AwakenedIndex>(PREV_INDEX_KEY(chainId));
  return prev && prev.cursor > cursor ? prev.agents : newestPerToken(all);
}

interface ExplorerLog { topics: (string | null)[]; data: string; blockNumber: string; timeStamp: string; transactionHash: string }

/**
 * Every binding of the BOOA contract since its deploy block, from the explorer, as an
 * index that ends just short of `latest`. Who set each agent's wallet is carried over
 * from the indexes already stored. Throws on anything but a clean, whole answer.
 */
async function seedFromExplorer(
  chainId: number,
  adapter: string,
  booa: string,
  latest: bigint,
  index: AwakenedIndex | null,
): Promise<AwakenedIndex> {
  const key = process.env.ETHERSCAN_API_KEY;
  if (!key) throw new Error('no explorer key');
  const event = parseAbiItem(AGENT_BOUND_EVENT);
  const [topic0] = encodeEventTopics({ abi: [event], eventName: 'AgentBound' });
  const found: Awakening[] = [];
  let whole = false;
  for (let page = 1; page <= EXPLORER_PAGES && !whole; page++) {
    const q = new URLSearchParams({
      chainid: String(chainId), apikey: key, module: 'logs', action: 'getLogs', address: adapter,
      fromBlock: String(DEPLOY_BLOCK[chainId]), toBlock: 'latest',
      topic0, topic3: pad(booa as `0x${string}`), topic0_3_opr: 'and', page: String(page), offset: String(EXPLORER_PAGE),
    });
    const res = await fetch(`${EXPLORER}?${q}`, { signal: AbortSignal.timeout(EXPLORER_TIMEOUT_MS), cache: 'no-store' });
    if (!res.ok) throw new Error(`explorer ${res.status}`);
    const j = (await res.json()) as { message?: string; result?: unknown };
    if (!Array.isArray(j.result)) {
      if (/no (records|logs) found/i.test(j.message ?? '')) break;
      throw new Error(`explorer: ${j.message ?? 'bad answer'}`);
    }
    for (const l of j.result as ExplorerLog[]) {
      const args = decodeEventLog({
        abi: [event], topics: l.topics.filter((t): t is `0x${string}` => !!t) as [`0x${string}`], data: l.data as `0x${string}`,
      }).args as { agentId: bigint; tokenId: bigint; registeredBy: string };
      found.push({
        agentId: Number(args.agentId),
        tokenId: Number(args.tokenId),
        awakenedBy: args.registeredBy,
        block: Number(l.blockNumber),
        awakenedAt: l.timeStamp ? Number(l.timeStamp) * 1000 : null,
        txHash: l.transactionHash,
        walletSetBy: null,
        walletBlock: 0,
      });
    }
    whole = j.result.length < EXPLORER_PAGE;
  }
  if (found.length > 0 && !whole) throw new Error('explorer: more pages than expected');

  const prev = await getRedis().get<AwakenedIndex>(PREV_INDEX_KEY(chainId));
  const known = new Map([...(prev?.agents ?? []), ...(index?.agents ?? [])].map((a) => [a.agentId, a]));
  const agents = found
    .map((a) => {
      const k = known.get(a.agentId);
      return k ? { ...a, walletSetBy: k.walletSetBy, walletBlock: k.walletBlock } : a;
    })
    .sort((a, b) => b.block - a.block);
  return { agents, cursor: Number(latest - SEED_LAG), updatedAt: Date.now() };
}

interface Scan {
  agents: Awakening[];   // newest binding per token
  all: Awakening[];      // every binding, newest first
  caughtUp: boolean;     // the index has reached the chain head
  head: bigint | null;
  startedAt: number;
}

const BOOA_CHAINS = new Set<number>([mainnet.id, shapeSepolia.id]);

async function scan(chainId: number, fresh: boolean): Promise<Scan> {
  const startedAt = Date.now();
  const none: Scan = { agents: [], all: [], caughtUp: false, head: null, startedAt };
  // The adapter is on more chains than BOOA. getV2Address answers with the testnet
  // contract for any chain it does not know, which would scan Base and Robinhood for it.
  if (!BOOA_CHAINS.has(chainId)) return none;
  const adapter = getAdapterAddress(chainId);
  const booa = getV2Address(chainId);
  if (!adapter || !booa || booa.length <= 2) return none;

  const client = await makeClient(chainId);
  if (!client) return none;

  // A failed read must throw: treating it as "no index yet" would rescan from the
  // deploy block on every request for as long as Redis is down.
  let index = await getRedis().get<AwakenedIndex>(INDEX_KEY(chainId));

  const latest = await client.getBlockNumber(fresh ? { cacheTime: 0 } : undefined);
  const caughtUp = index !== null && BigInt(index.cursor) >= latest - HEAD_SLACK;
  if (index && !fresh && caughtUp && Date.now() - index.updatedAt < FRESH_WINDOW_MS) {
    return { agents: newestPerToken(index.agents), all: index.agents, caughtUp: true, head: null, startedAt };
  }

  // More than a page behind (a new index, or a long idle): one reader at a time, the
  // rest answer from what is already stored.
  let locked = false;
  const lock = async () => (locked = (await getRedis().set(CATCHUP_LOCK(chainId), 1, { nx: true, ex: CATCHUP_LOCK_S })) === 'OK');
  const behind = async (): Promise<Scan> => {
    const all = index?.agents ?? [];
    return { agents: await whileBehind(chainId, all, index?.cursor ?? 0), all, caughtUp: false, head: null, startedAt };
  };
  if (DEPLOY_BLOCK[chainId] !== undefined && (!index || latest - BigInt(index.cursor) > LOG_PAGE)) {
    if (!(await lock())) return behind();
    // When the explorer cannot answer, the nodes are asked for the whole range below.
    index = await seedFromExplorer(chainId, adapter, booa, latest, index).catch(() => index);
  }

  const floor = DEPLOY_BLOCK[chainId] ?? (latest > SEED_SPAN ? latest - SEED_SPAN : BigInt(0));
  const resume = index ? BigInt(index.cursor) + BigInt(1) - RESCAN_BLOCKS : floor;
  const fromBlock = resume < floor ? floor : resume;
  if (fromBlock > latest) {
    const all = index?.agents ?? [];
    const agents = newestPerToken(all);
    if (fresh && index) await publishCheck(chainId, agents, startedAt);
    if (locked) await getRedis().del(CATCHUP_LOCK(chainId)).catch(() => null);
    return { agents, all, caughtUp: !!index, head: index ? latest : null, startedAt };
  }

  if (!locked && latest - fromBlock > LOG_PAGE && !(await lock())) return behind();

  const event = parseAbiItem(AGENT_BOUND_EVENT);

  // AgentBound has a non-indexed tokenId; filter by the indexed tokenContract.
  const fresh_raw: { agentId: number; tokenId: number; awakenedBy: string; block: bigint; txHash: string }[] = [];
  const walletRaw: { agentId: number; by: string | null; block: number; logIndex: number }[] = [];
  let cursor = fromBlock;
  let scannedTo = fromBlock - BigInt(1);
  for (let i = 0; i < CATCHUP_PAGES && cursor <= latest; i++) {
    const to = cursor + LOG_PAGE > latest ? latest : cursor + LOG_PAGE;
    try {
      const [logs, walletLogs] = await Promise.all([
        client.getLogs({
          address: adapter,
          event,
          args: { tokenContract: booa as `0x${string}` },
          fromBlock: cursor,
          toBlock: to,
        }),
        client.getLogs({ address: adapter, events: WALLET_EVENTS, fromBlock: cursor, toBlock: to }),
      ]);
      for (const l of walletLogs) {
        const args = l.args as { agentId?: bigint; updatedBy?: string };
        if (args.agentId === undefined) continue;
        walletRaw.push({
          agentId: Number(args.agentId),
          by: l.eventName === 'AgentWalletSet' && args.updatedBy ? args.updatedBy.toLowerCase() : null,
          block: Number(l.blockNumber ?? 0),
          logIndex: l.logIndex ?? 0,
        });
      }
      for (const l of logs) {
        fresh_raw.push({
          agentId: Number(l.args.agentId),
          tokenId: Number(l.args.tokenId),
          awakenedBy: (l.args.registeredBy as string) || '',
          block: l.blockNumber ?? BigInt(0),
          txHash: l.transactionHash ?? '',
        });
      }
      scannedTo = to;
    } catch {
      // Page failed — stop advancing here so the next call retries this range
      // rather than skipping past unscanned blocks and losing their events.
      break;
    }
    cursor = to + BigInt(1);
  }

  // Resolve timestamps for the newly-seen blocks only.
  const blocks = await Promise.all(
    fresh_raw.map((r) => client.getBlock({ blockNumber: r.block }).catch(() => null)),
  );
  const newEvents: Awakening[] = fresh_raw.map((r, i) => ({
    agentId: r.agentId,
    tokenId: r.tokenId,
    awakenedBy: r.awakenedBy,
    block: Number(r.block),
    awakenedAt: blocks[i] ? Number(blocks[i]!.timestamp) * 1000 : null,
    txHash: r.txHash,
    walletSetBy: null,
    walletBlock: 0,
  }));

  // Merge into the cumulative set: one entry per agent, so every binding of a token stays.
  // What the chain says now about the blocks just read again replaces what was stored for them.
  const seenAgain = (a: Awakening) => newEvents.some((e) => e.agentId === a.agentId && e.tokenId === a.tokenId && e.block === a.block);
  const reread = (a: Awakening) => BigInt(a.block) >= fromBlock && BigInt(a.block) <= scannedTo;
  const byAgent = new Map<number, Awakening>();
  for (const a of index?.agents ?? []) if (!reread(a) || seenAgain(a)) byAgent.set(a.agentId, a);
  for (const a of newEvents) if (!byAgent.has(a.agentId)) byAgent.set(a.agentId, a);
  walletRaw.sort((a, b) => a.block - b.block || a.logIndex - b.logIndex);
  for (const w of walletRaw) {
    const a = byAgent.get(w.agentId);
    if (a && w.block >= a.walletBlock) {
      a.walletSetBy = w.by;
      a.walletBlock = w.block;
    }
  }
  const merged = Array.from(byAgent.values()).sort((a, b) => b.block - a.block);

  const next: AwakenedIndex = { agents: merged, cursor: Number(scannedTo), updatedAt: Date.now() };
  try {
    await getRedis().set(INDEX_KEY(chainId), next);
  } catch { /* best effort — next call re-scans the same delta */ }
  if (locked) await getRedis().del(CATCHUP_LOCK(chainId)).catch(() => null);

  const head = scannedTo >= latest ? latest : null;
  const done = scannedTo >= latest - HEAD_SLACK;
  const agents = done ? newestPerToken(merged) : await whileBehind(chainId, merged, Number(scannedTo));
  if (fresh && head !== null) await publishCheck(chainId, agents, startedAt);
  return { agents, all: merged, caughtUp: done, head, startedAt };
}

/** Every binding of one BOOA token, newest first. `complete` is false while the index is still reaching the head. */
export async function listBindings(chainId: number, tokenId: number): Promise<{ bindings: Awakening[]; complete: boolean }> {
  const { all, caughtUp } = await scan(chainId, false);
  return { bindings: all.filter((a) => a.tokenId === tokenId), complete: caughtUp };
}

/** The current awakening for one BOOA token (newest binding), or null. */
export async function findAwakening(chainId: number, tokenId: number): Promise<Awakening | null> {
  const all = await scanAwakenings(chainId);
  return all.find((a) => a.tokenId === tokenId) ?? null;
}

const CHECK_KEY = (chainId: number) => `awakened:check:${chainId}`;
const CHECK_AGENTS = (chainId: number) => `awakened:check:agents:${chainId}`;
const SCAN_LOCK = (chainId: number) => `awakened:scan:lock:${chainId}`;
const CHECK_FRESH_MS = 10_000;
const FRESH_PER_IP_S = 20;

/** Per-token answers only grow (a binding never goes away), so a late write cannot hide one. */
async function publishCheck(chainId: number, agents: Awakening[], startedAt: number): Promise<void> {
  const redis = getRedis();
  try {
    if (agents.length) await redis.hset(CHECK_AGENTS(chainId), Object.fromEntries(agents.map((a) => [String(a.tokenId), a.agentId])));
    await redis.set(CHECK_KEY(chainId), { at: startedAt });
  } catch { /* the next fresh scan publishes again */ }
}

/**
 * Permission for one fresh scan of `chainId`: one at a time per CHECK_FRESH_MS for
 * everyone together, and one per FRESH_PER_IP_S for one IP. Every fresh scan publishes
 * what it saw, so whoever runs it, everyone else is answered from it.
 */
export async function claimFreshScan(chainId: number, ip: string): Promise<boolean> {
  const redis = getRedis();
  if ((await redis.set(SCAN_LOCK(chainId), 1, { nx: true, ex: CHECK_FRESH_MS / 1000 })) !== 'OK') return false;
  if ((await redis.set(`awakened:fresh:${chainId}:${ip}`, 1, { nx: true, ex: FRESH_PER_IP_S })) !== 'OK') {
    await redis.del(SCAN_LOCK(chainId));
    return false;
  }
  return true;
}

/**
 * Whether a BOOA on Ethereum was awakened as of a chain head read in the last
 * CHECK_FRESH_MS, for a page about to send a register transaction: the adapter
 * accepts a second register for the same token and mints a second agent.
 * Null means "not known yet": the caller waits and asks again, and never registers on it.
 *
 * Not covered: a register still in the mempool, and one mined while the holder's own
 * wallet prompt is open.
 */
export async function checkAwakened(tokenId: number, ip: string): Promise<{ agentId: number | null } | null> {
  const chainId = 1;
  const redis = getRedis();
  const [last, stored] = await Promise.all([
    redis.get<{ at: number }>(CHECK_KEY(chainId)),
    redis.hget<number>(CHECK_AGENTS(chainId), String(tokenId)),
  ]);
  const known = stored === null || stored === undefined ? null : Number(stored);
  if (last && Date.now() - last.at < CHECK_FRESH_MS) return { agentId: known };

  if (!(await claimFreshScan(chainId, ip))) return null;
  const { agents, head, startedAt } = await scan(chainId, true);
  if (head === null || Date.now() - startedAt >= CHECK_FRESH_MS) return null;
  const seen = agents.find((a) => a.tokenId === tokenId)?.agentId;
  if (seen !== undefined) return { agentId: seen };
  const after = await redis.hget<number>(CHECK_AGENTS(chainId), String(tokenId));
  return { agentId: after === null || after === undefined ? known : Number(after) };
}
