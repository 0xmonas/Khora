import type { NFTItem } from '@/app/api/fetch-nfts/route';
import { BOOA_ADAPTER_ABI, bindingChainIds, getAdapterAddress, TOKEN_STANDARD_ERC721 } from '@/lib/contracts/booa-adapter';
import { getRegistryAddress, IDENTITY_REGISTRY_MAINNET } from '@/lib/contracts/identity-registry';
import { CHAIN_CONFIG, type SupportedChain } from '@/types/agent';

export type RegisterPlan =
  | { ok: true; chainId: number; adapter: `0x${string}` }
  | { ok: false; reason: 'erc1155' | 'no-adapter'; message: string };

const nameOf = (chainId: number) => Object.values(CHAIN_CONFIG).find((c) => c.chainId === chainId)?.name ?? `chain ${chainId}`;

function bindingChainNames(): string {
  const names = bindingChainIds().filter((id) => getRegistryAddress(id) === IDENTITY_REGISTRY_MAINNET).map(nameOf);
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names.join('');
}

/** Bridge registers through the adapter only: an ERC-721 on a chain where the adapter is deployed. */
export function registerPlan(nft: Pick<NFTItem, 'chain' | 'tokenType'>): RegisterPlan {
  if (nft.tokenType === 'ERC1155') {
    return {
      ok: false,
      reason: 'erc1155',
      message: 'This is an ERC-1155 token. It can have many holders, and each of them would control the same agent, so AgentBind does not register it.',
    };
  }
  const chain = CHAIN_CONFIG[nft.chain as SupportedChain];
  const adapter = chain ? getAdapterAddress(chain.chainId) : null;
  if (!chain || !adapter) {
    return {
      ok: false,
      reason: 'no-adapter',
      message: `New agents can be registered for NFTs on ${bindingChainNames()}. ${chain?.name ?? nft.chain} has no adapter yet. Agents already registered there can still be edited under Agents.`,
    };
  }
  return { ok: true, chainId: chain.chainId, adapter };
}

export function registerCall(
  plan: Extract<RegisterPlan, { ok: true }>,
  nft: Pick<NFTItem, 'contractAddress' | 'tokenId'>,
  agentURI: string,
) {
  return {
    address: plan.adapter,
    chainId: plan.chainId,
    abi: BOOA_ADAPTER_ABI,
    functionName: 'register' as const,
    args: [TOKEN_STANDARD_ERC721, nft.contractAddress as `0x${string}`, BigInt(nft.tokenId), agentURI] as const,
  };
}
