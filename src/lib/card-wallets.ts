import { accessRows, type Delegation } from '@/lib/agent-access';

// The wallets around an agent NFT, told apart: who holds it, who the holder lets manage it, the agent
// wallet on its ERC-8004 record, the operating wallet the adapter's lighter record names, and the NFT's
// own account. Pure parts here; the reads are in `server/card-wallets.ts`.

const DEAD = new Set(['0x0000000000000000000000000000000000000000', '0x000000000000000000000000000000000000dead']);
/** The zero address and 0x…dEaD: an NFT there is gone for good. */
export const isDead = (a: string | null | undefined) => !!a && DEAD.has(a.toLowerCase());

export type WalletOrigin = 'earlier-holder' | 'this-holder' | 'unknown';

// The explorer's names for the events that set each wallet
const SET_BY: Record<'agent' | 'operating', string> = { agent: 'AgentWalletSet', operating: 'CounterfactualAgentWalletSet' };

/** Where an event sits on the chain: its block, and its place in the block when known. */
export interface ChainPoint { block: bigint; log: number | null }

/** The block and place a wallet was last set at, from the explorer's history of an identity; null when it is not there. */
export function walletSetAt(history: unknown, kind: 'agent' | 'operating'): { block: bigint; log: number; at: number } | null {
  if (!Array.isArray(history)) return null;
  let last: { block: bigint; log: number; at: number } | null = null;
  for (const r of history) {
    if (r?.eventName !== SET_BY[kind] || r?.outcome !== 'applied' || !/^\d{1,20}$/.test(String(r?.order?.blockNumber))) continue;
    const block = BigInt(r.order.blockNumber);
    const log = Number(r.order.logIndex) || 0;
    if (!last || block > last.block || (block === last.block && log > last.log)) last = { block, log, at: Number(r.order.timestamp) || 0 };
  }
  return last;
}

/** Where the holder received this token in a page of transfers to it: null when the answer is not whole
 *  (more pages, an error, or not a list), so not found is never taken for not there. */
export function receipts(json: unknown, tokenId: string): ChainPoint[] | null {
  const result = (json as { result?: { transfers?: unknown; pageKey?: unknown } } | null)?.result;
  if (!result || !Array.isArray(result.transfers) || result.pageKey) return null;
  const id = BigInt(tokenId);
  const hex = (v: unknown) => typeof v === 'string' && /^0x[0-9a-f]{1,64}$/i.test(v);
  return result.transfers.flatMap((t) => {
    const raw = t?.erc721TokenId ?? t?.tokenId ?? t?.erc1155Metadata?.[0]?.tokenId;
    if (!hex(raw) || BigInt(raw) !== id || !hex(t?.blockNum)) return [];
    const log = /:log:(\d{1,6})$/.exec(String(t?.uniqueId ?? ''));
    return [{ block: BigInt(t.blockNum), log: log ? Number(log[1]) : null }];
  });
}

/** Who set the wallet, as far as the transfers show. `after` are the receipts from the wallet's block on,
 *  `before` those up to it. The NFT reached its holder after the wallet was set: an earlier holder set it.
 *  It reached them before and not again since: they did. In the same block the order inside it decides;
 *  anything less is unknown. */
export function walletOrigin(set: { block: bigint; log: number }, after: ChainPoint[] | null, before: ChainPoint[] | null): WalletOrigin {
  const later = (r: ChainPoint) => r.block > set.block || (r.block === set.block && r.log !== null && r.log > set.log);
  const earlier = (r: ChainPoint) => r.block < set.block || (r.block === set.block && r.log !== null && r.log < set.log);
  if (after?.some(later)) return 'earlier-holder';
  if (!after || after.some((r) => r.block === set.block && r.log === null)) return 'unknown';
  return before?.some(earlier) ? 'this-holder' : 'unknown';
}

/** The addresses the holder lets manage this agent through delegate.xyz, as the adapter accepts them. */
export function managers(delegations: readonly Delegation[], contract: string, tokenId: string): string[] {
  return [...new Set(accessRows(delegations, contract, tokenId).map((r) => r.to))];
}
