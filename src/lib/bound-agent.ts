import { awakenedHere, awakenedOnChain, forgetAwakening, rememberAwakening } from '@/lib/awakened-here';
import { getV2Address } from '@/lib/contracts/booa-v2';

export type ReadBinding = (chainId: number, agentId: number) => Promise<{ boundAddress: string; tokenId: bigint }>;

interface Nft { chainId: number; contractAddress: string; tokenId: string }

export const BOUND_CHECK_FAILED = 'Could not check whether this NFT already has an agent. Nothing was sent. Try again in a moment.';
export const ALREADY_SENT = 'A registration for this NFT was already sent from this tab. Wait for it to confirm before trying again.';

// The adapter has no "agents of this NFT" read and AgentBound does not index the token id,
// so collections other than BOOA are looked up in the adapter authors' explorer.
const EXPLORER = 'https://adapterscan.com/api/identities';
const EXPLORER_CHAIN: Record<number, string> = { 1: 'mainnet', 8453: 'base', 4663: 'robinhood' };
const ERC721 = 0;
const TIMEOUT_MS = 6_000;

const keyOf = (nft: Nft) => `${nft.chainId}:${nft.contractAddress.toLowerCase()}:${nft.tokenId}`;

const isBooa = (nft: Nft) => nft.chainId === 1 && nft.contractAddress.toLowerCase() === getV2Address(1).toLowerCase();

// Registrations made in this tab: the explorer can be a few seconds behind them, and a
// transaction that is still pending is on no index at all. A BOOA is remembered where the
// Awaken page remembers it, so both pages know what the other one sent.
const SENT = -1;
const madeHere = new Map<string, number>();

export function rememberBoundAgent(nft: Nft, agentId: number): void {
  if (isBooa(nft)) rememberAwakening(nft.tokenId, agentId);
  else madeHere.set(keyOf(nft), agentId);
}

/** A registration for this NFT went out and has not confirmed: a retry would mint a second agent. */
export function rememberSent(nft: Nft): void {
  if (isBooa(nft)) rememberAwakening(nft.tokenId);
  else madeHere.set(keyOf(nft), SENT);
}

/** The registration that went out failed on chain, so trying again is safe. */
export function forgetSent(nft: Nft): void {
  if (isBooa(nft)) {
    if (awakenedHere()[nft.tokenId] === 0) forgetAwakening(nft.tokenId);
  } else if (madeHere.get(keyOf(nft)) === SENT) {
    madeHere.delete(keyOf(nft));
  }
}

function madeInThisTab(nft: Nft): number | undefined {
  if (!isBooa(nft)) return madeHere.get(keyOf(nft));
  const agentId = awakenedHere()[nft.tokenId];
  return agentId === undefined ? undefined : agentId > 0 ? agentId : SENT;
}

/**
 * The agent bound to this NFT on its own chain, or null when there is none. Throws when
 * no answer comes, so a registration is never sent on a guess.
 */
export async function findBoundAgent(
  nft: Nft,
  deps: { readBinding: ReadBinding; fetch?: typeof fetch; booaCheck?: (tokenId: string) => Promise<number | null> },
): Promise<number | null> {
  const made = madeInThisTab(nft);
  if (made === SENT) throw new Error(ALREADY_SENT);
  if (made !== undefined) return made;

  const contract = nft.contractAddress.toLowerCase();
  if (isBooa(nft)) return (deps.booaCheck ?? awakenedOnChain)(nft.tokenId);

  const chain = EXPLORER_CHAIN[nft.chainId];
  if (!chain) return null;

  try {
    const url = `${EXPLORER}?${new URLSearchParams({ chain, bound: contract, tokenId: nft.tokenId, registration: 'registered' })}`;
    const res = await (deps.fetch ?? fetch)(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (res.status !== 200) throw new Error(`explorer ${res.status}`);
    const body = await res.json();
    if (!Array.isArray(body?.items)) throw new Error('explorer shape');

    const row = body.items.find((i: Record<string, unknown>) =>
      i?.chain === chain && i.standard === ERC721 && String(i.boundAddress).toLowerCase() === contract && String(i.tokenId) === nft.tokenId);
    if (!row || row.agentId === null || row.agentId === undefined) return null;

    const agentId = Number(row.agentId);
    if (!Number.isSafeInteger(agentId) || agentId < 0) throw new Error('explorer agent id');

    const binding = await deps.readBinding(nft.chainId, agentId);
    if (binding.boundAddress.toLowerCase() !== contract || binding.tokenId !== BigInt(nft.tokenId)) throw new Error('binding mismatch');
    return agentId;
  } catch {
    throw new Error(BOUND_CHECK_FAILED);
  }
}
