import { createPublicClient, http, type PublicClient } from 'viem';
import type { CardChain } from '@/lib/agent-cards';

// One client a chain, kept for the life of the server instance. Without a key nothing is read.
const NETWORKS: Record<CardChain, string> = { mainnet: 'eth-mainnet', base: 'base-mainnet', robinhood: 'robinhood-mainnet' };
const clients = new Map<CardChain, PublicClient>();

export function chainClient(chain: CardChain): PublicClient | null {
  const key = process.env.ALCHEMY_API_KEY;
  if (!key) return null;
  let client = clients.get(chain);
  if (!client) {
    client = createPublicClient({ transport: http(`https://${NETWORKS[chain]}.g.alchemy.com/v2/${key}`, { timeout: 4000, retryCount: 0 }) });
    clients.set(chain, client);
  }
  return client;
}
