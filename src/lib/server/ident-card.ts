import { CHAIN_CONFIG } from '@/types/agent';
import type { SupportedChain } from '@/types/agent';
import { getV2Address, getV2StorageAddress, BOOA_V2_ABI, BOOA_V2_STORAGE_ABI } from '@/lib/contracts/booa-v2';
import { calculateAgentScores, fetch8004ScanScore } from '@/utils/agent-score';
import { getRedis } from '@/lib/server/redis';
import { getBooaCurrent } from '@/lib/server/booa';
import { getRegistryAddress, IDENTITY_REGISTRY_ABI } from '@/lib/contracts/identity-registry';
import { registrationServices } from '@/utils/helpers/exportFormats';

const redis = getRedis();

interface OnChainTrait {
  trait_type: string;
  value: string;
}

export interface AgentData {
  tokenId: number;
  chain: SupportedChain;
  chainName: string;
  owner: string;
  name: string;
  description: string;
  creature: string;
  vibe: string;
  emoji: string;
  image: string;
  skills: string[];
  domains: string[];
  personality: string[];
  services: { name: string; endpoint?: string; skills?: string[]; domains?: string[] }[];
  x402Support: boolean;
  supportedTrust: string[];
  registryAgentId: number | null;
}

/**
 * The agent an Ident card shows for a BOOA on `chainId`. On Ethereum the agent bound
 * to the NFT comes first; a saved wallet-owned registration is used only when nothing
 * is bound. Other chains show their saved registration.
 */
export async function identAgentId(chainId: number, tokenId: number): Promise<number | null> {
  const bound = async () => {
    try {
      const { findAwakening } = await import('@/lib/server/awakened');
      return (await findAwakening(chainId, tokenId))?.agentId ?? null;
    } catch {
      return null;
    }
  };
  if (chainId === 1) {
    const agentId = await bound();
    if (agentId !== null) return agentId;
  }
  const saved = await redis.get<{ agentId: number }>(`agent:registry:${chainId}:${tokenId}`).catch(() => null);
  if (saved) return saved.agentId;
  return chainId === 1 ? null : bound();
}

export async function fetchBOOAAgent(chain: SupportedChain, tokenId: number): Promise<AgentData | null> {
  try {
    const { createPublicClient, http, fallback } = await import('viem');
    const { mainnet, shape, shapeSepolia } = await import('viem/chains');
    const config = CHAIN_CONFIG[chain];
    const chainId = config.chainId;

    // The URL chain selects which ERC-8004 registry to read. Where the NFT itself
    // lives is independent: Ethereum is canonical post-migration, Shape still holds
    // not-yet-migrated tokens. Try each home and use the first that resolves, so a
    // migrated token (burned on Shape) no longer 404s.
    const homeChainIds = chainId === shapeSepolia.id || chainId === 84532
      ? [shapeSepolia.id]
      : [mainnet.id, shape.id];

    let home: {
      booa: `0x${string}`;
      storage: `0x${string}`;
      owner: string;
      client: ReturnType<typeof createPublicClient>;
    } | null = null;

    for (const homeChainId of homeChainIds) {
      const booa = getV2Address(homeChainId);
      if (!booa || booa.length <= 2) continue;
      const homeCfg = Object.values(CHAIN_CONFIG).find((c) => c.chainId === homeChainId);
      const homeClient = createPublicClient({
        transport: homeCfg?.rpcUrls?.length
          ? fallback(homeCfg.rpcUrls.map((url) => http(url)))
          : http(),
      });
      try {
        const owner = (await homeClient.readContract({
          address: booa,
          abi: BOOA_V2_ABI,
          functionName: 'ownerOf',
          args: [BigInt(tokenId)],
        })) as string;
        home = { booa, storage: getV2StorageAddress(homeChainId), owner, client: homeClient };
        break;
      } catch { /* burned here (migrated) or RPC failed — try the next home */ }
    }

    if (!home) return null;

    const client = home.client;
    const booaAddress = home.booa;
    const owner = home.owner;

    let traits: OnChainTrait[] = [];
    if (homeChainIds[0] !== shapeSepolia.id) {
      try {
        traits = (await getBooaCurrent(tokenId)).attributes;
      } catch { /* fall back to the storage traits below */ }
    }

    let traitsHex = '0x';
    if (traits.length === 0) {
      try {
        traitsHex = (await client.readContract({
          address: home.storage,
          abi: BOOA_V2_STORAGE_ABI,
          functionName: 'getTraits',
          args: [BigInt(tokenId)],
        })) as string;
      } catch { /* traits unreadable — fall back to defaults below */ }
    }

    if (traits.length === 0 && traitsHex && traitsHex !== '0x') {
      try {
        const hex = traitsHex as `0x${string}`;
        const bytes = new Uint8Array(
          hex.slice(2).match(/.{1,2}/g)!.map(b => parseInt(b, 16))
        );
        const decoded = new TextDecoder().decode(bytes);
        traits = JSON.parse(decoded);
      } catch { /* empty */ }
    }

    const clamp = (s: string, max: number) => s.length > max ? s.slice(0, max) : s;
    const get = (type: string, max = 200) => clamp(traits.find(t => t.trait_type === type)?.value || '', max);
    const getAll = (type: string, max = 100) => traits.filter(t => t.trait_type === type).map(t => clamp(t.value, max));

    let image = '';
    try {
      const tokenURI = await client.readContract({
        address: booaAddress,
        abi: BOOA_V2_ABI,
        functionName: 'tokenURI',
        args: [BigInt(tokenId)],
      }) as string;

      if (tokenURI.startsWith('data:')) {
        const base64 = tokenURI.split(',')[1];
        const json = JSON.parse(Buffer.from(base64, 'base64').toString('utf-8'));
        image = json.image || '';
      }
    } catch { /* empty */ }

    let registryAgentId: number | null = null;
    let services: AgentData['services'] = [];
    let x402Support = false;
    let supportedTrust: string[] = [];

    registryAgentId = await identAgentId(chainId, tokenId);

    if (registryAgentId !== null) {
      try {
        const registryClient = createPublicClient({ transport: fallback(config.rpcUrls.map((url) => http(url))) });
        const agentURI = await registryClient.readContract({
          address: getRegistryAddress(chainId),
          abi: IDENTITY_REGISTRY_ABI,
          functionName: 'tokenURI',
          args: [BigInt(registryAgentId)],
        }) as string;
        ({ services, x402Support, supportedTrust } = registrationServices(agentURI));
      } catch { /* registry unreadable — card shows no services */ }
    }

    return {
      tokenId,
      chain,
      chainName: config.name,
      owner: owner as string,
      name: get('Name') || `BOOA #${tokenId}`,
      description: get('Description', 500) || '',
      creature: get('Creature') || '',
      vibe: get('Vibe') || '',
      emoji: get('Emoji') || '',
      image,
      skills: getAll('Skill'),
      domains: getAll('Domain'),
      personality: getAll('Personality'),
      services,
      x402Support,
      supportedTrust,
      registryAgentId,
    };
  } catch {
    return null;
  }
}

export async function identCardScores(agent: AgentData) {
  if (agent.registryAgentId === null) return null;
  const live = await fetch8004ScanScore(CHAIN_CONFIG[agent.chain].chainId, agent.registryAgentId);
  if (live) return { scores: live, isLive: true };
  return {
    scores: calculateAgentScores({
      name: agent.name,
      description: agent.description || null,
      skills: agent.skills,
      domains: agent.domains,
      services: agent.services,
      x402Support: agent.x402Support,
      supportedTrust: agent.supportedTrust,
      chainCount: 1,
      hasImage: !!agent.image,
      personality: agent.personality,
      boundaries: [],
    }),
    isLive: false,
  };
}
