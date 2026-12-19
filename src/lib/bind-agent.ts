import type { NFTItem } from '@/app/api/fetch-nfts/route';
import { registerPlan, registerCall } from '@/lib/bridge-register';
import { findBoundAgent, forgetSent, rememberBoundAgent, rememberSent, type ReadBinding } from '@/lib/bound-agent';
import { CHAIN_CONFIG, type SupportedChain } from '@/types/agent';

export type BindStep = 'switching' | 'checking' | 'sending' | 'confirming';

export interface BindDeps {
  walletChainId: number;
  switchChain: (chainId: number) => Promise<unknown>;
  write: (call: ReturnType<typeof registerCall>) => Promise<`0x${string}`>;
  /** `replaced` is true when the wallet swapped the transaction for another one (cancelled or re-sent). */
  waitForReceipt: (chainId: number, hash: `0x${string}`) => Promise<{
    status: 'success' | 'reverted';
    replaced: boolean;
    logs: readonly { address: string; topics: readonly string[] }[];
  }>;
  readBinding: ReadBinding;
  fetch?: typeof fetch;
  booaCheck?: (tokenId: string) => Promise<number | null>;
  onStep?: (step: BindStep) => void;
}

export class AlreadyBound extends Error {
  constructor(public readonly agentId: number) {
    super(`This NFT already has agent #${agentId}. Nothing was sent.`);
    this.name = 'AlreadyBound';
  }
}

/**
 * Binds a new ERC-8004 agent to an NFT through the adapter. Awaken and Bridge both go
 * through here: same refusals, same check before sending, same memory of what was sent.
 */
export async function bindAgent(
  nft: Pick<NFTItem, 'chain' | 'tokenType' | 'contractAddress' | 'tokenId'>,
  buildAgentURI: () => Promise<string>,
  deps: BindDeps,
): Promise<{ agentId: number | null; txHash: `0x${string}`; chainId: number }> {
  const plan = registerPlan(nft);
  if (!plan.ok) throw new Error(plan.message);

  if (deps.walletChainId !== plan.chainId) {
    deps.onStep?.('switching');
    try {
      await deps.switchChain(plan.chainId);
    } catch {
      throw new Error(`Switch your wallet to ${CHAIN_CONFIG[nft.chain as SupportedChain]?.name ?? nft.chain} to continue.`);
    }
  }

  deps.onStep?.('checking');
  const agentURI = await buildAgentURI();
  const target = { chainId: plan.chainId, contractAddress: nft.contractAddress, tokenId: nft.tokenId };
  // The adapter mints a second agent for an NFT that is already bound; ask first.
  const existing = await findBoundAgent(target, deps);
  if (existing !== null) {
    rememberBoundAgent(target, existing);
    throw new AlreadyBound(existing);
  }

  deps.onStep?.('sending');
  const txHash = await deps.write(registerCall(plan, nft, agentURI));
  // Until this confirms, a retry would mint a second agent that no index can see yet.
  rememberSent(target);

  deps.onStep?.('confirming');
  // No receipt is not a failure: the transaction can still confirm, so the sent mark stays.
  const receipt = await deps.waitForReceipt(plan.chainId, txHash).catch(() => {
    throw new Error('Your transaction was sent but has not confirmed yet. Check it in your wallet before trying again.');
  });
  if (receipt.status !== 'success' || receipt.replaced) {
    forgetSent(target);
    throw new Error('The transaction did not go through. Nothing was registered.');
  }

  // AgentBound is the adapter's only event in a register call; its first indexed field is the agent id.
  const bound = receipt.logs.find((l) => l.address.toLowerCase() === plan.adapter.toLowerCase() && l.topics[1]);
  const agentId = bound ? Number(BigInt(bound.topics[1])) : null;
  if (agentId !== null) rememberBoundAgent(target, agentId);
  return { agentId, txHash, chainId: plan.chainId };
}
