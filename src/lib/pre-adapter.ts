// BOOA's agents registered with ERC-8004 before Adapter8004. Each names a BOOA in its registration
// (nftOrigin) and belongs to a wallet: it does not follow the NFT. Kept as history, by chain.

/** [BOOA token id, agent id, day it was registered (unix seconds) or null]. */
export type PreAdapterRecord = [tokenId: number, agentId: number, at: number | null];
export type PreAdapter = Record<number, PreAdapterRecord[]>;

/** The mainnets BOOA's agents were registered on before the adapter. */
export const PRE_ADAPTER_CHAINS: Record<number, string> = { 360: 'Shape', 1: 'Ethereum', 8453: 'Base' };

const KEY = /^(?:agent:registry|bridge:registered):(\d+):(\d+)$/;

/** Saved registrations (their keys and values, in the same order) as records by chain, oldest first. A key
 *  read first wins for its BOOA and chain; test chains, token ids past 3,333 and values with no agent are left out. */
export function toPreAdapter(keys: string[], values: unknown[]): PreAdapter {
  const seen = new Set<string>();
  const out: PreAdapter = {};
  keys.forEach((key, i) => {
    const m = KEY.exec(key);
    const v = values[i] as { agentId?: unknown; registeredAt?: unknown } | null;
    if (!m || !v || typeof v !== 'object') return;
    const chain = Number(m[1]);
    const tokenId = Number(m[2]);
    const agentId = Number(v.agentId);
    if (!PRE_ADAPTER_CHAINS[chain] || tokenId < 1 || tokenId > 3333 || !Number.isSafeInteger(agentId) || agentId < 0) return;
    if (seen.has(`${chain}:${tokenId}`)) return;
    seen.add(`${chain}:${tokenId}`);
    const ms = Number(v.registeredAt);
    (out[chain] ??= []).push([tokenId, agentId, Number.isSafeInteger(ms) && ms > 0 ? Math.floor(ms / 1000) : null]);
  });
  for (const list of Object.values(out)) list.sort((a, b) => (a[2] ?? Infinity) - (b[2] ?? Infinity) || a[0] - b[0]);
  return out;
}

/** The card page of one of these agents: /agent-cards/pre-adapter/{chain name}/{BOOA number}. */
export const preAdapterPath = (chainId: number, tokenId: number) => `/agent-cards/pre-adapter/${PRE_ADAPTER_CHAINS[chainId].toLowerCase()}/${tokenId}`;
/** The chain a card page names, or null when BOOA's agents were not registered there. */
export function preAdapterChain(name: string): number | null {
  const hit = Object.entries(PRE_ADAPTER_CHAINS).find(([, n]) => n.toLowerCase() === name);
  return hit ? Number(hit[0]) : null;
}
