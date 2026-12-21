import { CARD_CHAINS } from '@/lib/agent-cards';
import { isDead } from '@/lib/card-wallets';

// The index of every Agent Cards collection: how many agents are awake, the collection's living supply,
// which agents' NFTs have an opened account, and the token numbers that are agents (to tell which OpenSea
// listings are agents). Built in full every hour, new agents added every minute, accounts checked every ten.

export interface CollectionCount { awake: number; supply: number | null; accounts: number }
export interface IndexSummary {
  /** When anything in the index was last written. */
  at: number;
  /** When every agent's NFT account was last checked. */
  accountsAt?: number;
  collections: Record<string, CollectionCount>;
}
export interface CollectionTokens { agents: string[]; accounts: string[] }
/** A collection's supply as its contract gives it: `totalSupply()` and what 0x…dEaD holds, null when unread. */
export interface Supply { total: bigint | null; dead: bigint | null }

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const TOKEN = /^\d{1,78}$/;
const MAX_TOKEN = 2n ** 256n;

/** The agents of one registered identity list, by collection ("chain:contract"), each token once. */
export function buildIndex(identities: unknown[], opened: Set<string>, supplies: Record<string, Supply>) {
  const tokens: Record<string, CollectionTokens> = {};
  const collections: Record<string, CollectionCount> = {};
  const seen = new Set<string>();
  for (const raw of identities) {
    const p = (raw ?? {}) as Record<string, unknown>;
    const chain = p.chain, contract = p.boundAddress, tokenId = p.tokenId;
    if (typeof chain !== 'string' || !Object.hasOwn(CARD_CHAINS, chain) || typeof contract !== 'string' || !ADDRESS.test(contract) || typeof tokenId !== 'string' || !TOKEN.test(tokenId) || BigInt(tokenId) >= MAX_TOKEN) continue;
    const key = `${chain}:${contract.toLowerCase()}`;
    if (seen.has(`${key}:${tokenId}`)) continue;
    seen.add(`${key}:${tokenId}`);
    const t = (tokens[key] ??= { agents: [], accounts: [] });
    const c = (collections[key] ??= { awake: 0, supply: null, accounts: 0 });
    t.agents.push(tokenId);
    if (opened.has(`${key}:${tokenId}`)) { t.accounts.push(tokenId); c.accounts++; }
    const ownerless = (p.flags as { currentlyOwnerless?: unknown } | null)?.currentlyOwnerless === true;
    if (!ownerless && !isDead(typeof p.currentControllerHolder === 'string' ? p.currentControllerHolder : null)) c.awake++;
  }
  for (const [key, c] of Object.entries(collections)) {
    const s = supplies[key];
    const living = s && s.total !== null && s.dead !== null && s.total >= s.dead ? s.total - s.dead : null;
    c.supply = living !== null && living <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(living) : null;
  }
  return { collections, tokens };
}

/** "0.12%": the share of a collection that is awake, or null when the supply cannot hold the count. */
export function awakeShare(awake: number, supply: number | null | undefined): string | null {
  if (!supply || supply <= 0 || awake > supply) return null;
  const pct = (awake / supply) * 100;
  const text = pct.toFixed(2).replace(/\.?0+$/, '');
  return awake > 0 && text === '0' ? '<0.01%' : `${text}%`;
}

export type IndexParts = ReturnType<typeof buildIndex>;

/** Whether a row names an agent the index already has. */
export function knownIn(index: { tokens: Record<string, CollectionTokens> }, raw: unknown): boolean {
  const p = (raw ?? {}) as Record<string, unknown>;
  const key = `${p.chain}:${String(p.boundAddress).toLowerCase()}`;
  return !!index.tokens[key]?.agents.includes(String(p.tokenId));
}

/** The index with the agents bound since it was built added on top: rows it already has are left out, so
 *  nothing is counted twice. The supply stays the full read's; a collection new since then has none yet. */
export function mergeIndex(base: IndexParts, rows: unknown[], opened: Set<string>): IndexParts {
  const add = buildIndex(rows.filter((r) => !knownIn(base, r)), opened, {});
  const tokens = { ...base.tokens };
  const collections = { ...base.collections };
  for (const [key, t] of Object.entries(add.tokens)) {
    const had = tokens[key] ?? { agents: [], accounts: [] };
    tokens[key] = { agents: [...had.agents, ...t.agents], accounts: [...had.accounts, ...t.accounts] };
    const c = collections[key] ?? { awake: 0, supply: null, accounts: 0 };
    collections[key] = { awake: c.awake + add.collections[key].awake, supply: c.supply, accounts: c.accounts + add.collections[key].accounts };
  }
  return { tokens, collections };
}

/** The index with a fresh answer to which agents' NFTs have an opened account ("chain:contract:token").
 *  With `checked`, an agent that was not among those checked (added since) keeps what it had. */
export function setAccounts(base: IndexParts, opened: Set<string>, checked?: Set<string>): IndexParts {
  const tokens: Record<string, CollectionTokens> = {};
  const collections = { ...base.collections };
  for (const [key, t] of Object.entries(base.tokens)) {
    const accounts = t.agents.filter((id) => (!checked || checked.has(`${key}:${id}`) ? opened.has(`${key}:${id}`) : t.accounts.includes(id)));
    tokens[key] = { agents: t.agents, accounts };
    if (collections[key]) collections[key] = { ...collections[key], accounts: accounts.length };
  }
  return { tokens, collections };
}
