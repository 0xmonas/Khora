import { CHAIN_CONFIG } from '@/types/agent';
import { getRegistryAddress, IDENTITY_REGISTRY_MAINNET } from '@/lib/contracts/identity-registry';

const EXPLORERS: Record<number, string> = {
  360: 'https://shapescan.xyz',
  11011: 'https://explorer-sepolia.shape.network',
  1: 'https://etherscan.io',
  8453: 'https://basescan.org',
  42161: 'https://arbiscan.io',
  10: 'https://optimistic.etherscan.io',
  137: 'https://polygonscan.com',
  43114: 'https://snowscan.xyz',
  56: 'https://bscscan.com',
  42220: 'https://celoscan.io',
  100: 'https://gnosisscan.io',
  534352: 'https://scrollscan.com',
  59144: 'https://lineascan.build',
  5000: 'https://mantlescan.xyz',
  1088: 'https://andromeda-explorer.metis.io',
  2741: 'https://abscan.org',
  143: 'https://monad.explorer.caldera.xyz',
  4663: 'https://robinhoodchain.blockscout.com',
};

export function explorerBase(chainId: number): string {
  return EXPLORERS[chainId] || 'https://shapescan.xyz';
}

// 8004scan names each chain as CHAIN_CONFIG does, except Robinhood Chain
const SCAN_CHAIN: Record<number, string> = { 4663: 'robinhood-chain', 46630: 'robinhood-chain-testnet' };

/** An agent's page on 8004scan, on the testnet site for a testnet registry. */
export function scanAgentUrl(chainId: number, agentId: bigint | number): string {
  const chain = SCAN_CHAIN[chainId] ?? Object.entries(CHAIN_CONFIG).find(([, c]) => c.chainId === chainId)?.[0] ?? 'ethereum';
  const host = getRegistryAddress(chainId) === IDENTITY_REGISTRY_MAINNET ? 'www' : 'testnet';
  return `https://${host}.8004scan.io/agents/${chain}/${agentId.toString()}`;
}

export function getExplorerUrl(chainId: number, hash: string): string {
  return `${explorerBase(chainId)}/tx/${hash}`;
}
