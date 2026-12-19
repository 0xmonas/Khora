import { createPublicClient, fallback, http } from 'viem';
import { getRedis } from '@/lib/server/redis';
import { listBindings, type Awakening } from '@/lib/server/awakened';
import { getBooaCurrent } from '@/lib/server/booa';
import { getAdapterAddress, BOOA_ADAPTER_ABI } from '@/lib/contracts/booa-adapter';
import { getRegistryAddress, IDENTITY_REGISTRY_ABI, IDENTITY_REGISTRY_MAINNET } from '@/lib/contracts/identity-registry';
import { isBooaContract } from '@/lib/contracts/booa-v2';
import { nftOriginOf } from '@/lib/nft-origin';
import { CHAIN_CONFIG } from '@/types/agent';

export type AgentRecordKind = 'bound' | 'wallet-owned';

export interface AgentRecord {
  chainId: number;
  agentId: number;
  kind: AgentRecordKind;
  current: boolean;
  registeredBy: string | null;
  registeredAt: number | null;
  txHash: string | null;
  owner: string | null;
  controller: string | null;
  agentWallet: string | null;
}

export interface AgentRecords {
  tokenId: number;
  holder: string | null;
  records: AgentRecord[];
  unchecked: number[];
  complete: boolean;
  readAt: number;
}

export const RECORD_CHAIN_IDS: number[] = Object.values(CHAIN_CONFIG)
  .map((c) => c.chainId)
  .filter((id) => getRegistryAddress(id) === IDENTITY_REGISTRY_MAINNET);

const ETHEREUM = 1;
const ZERO = '0x0000000000000000000000000000000000000000';
const WHOLE_TTL = 300;
const PARTIAL_TTL = 30;
const RPC_TIMEOUT_MS = 4_000;

interface Saved {
  agentId: number;
  registeredBy?: string;
  registrantOwner?: string;
  registeredAt?: number;
  txHash?: string;
}

const clients = new Map<number, ReturnType<typeof createPublicClient>>();
function clientFor(chainId: number) {
  const cached = clients.get(chainId);
  if (cached) return cached;
  const urls = Object.values(CHAIN_CONFIG).find((c) => c.chainId === chainId)?.rpcUrls ?? [];
  if (urls.length === 0) throw new Error(`No RPC for chain ${chainId}`);
  // One try per URL: a chain that hangs ends in `unchecked` well inside the route's time limit.
  const client = createPublicClient({
    transport: fallback(urls.map((u) => http(u, { timeout: RPC_TIMEOUT_MS, retryCount: 0 })), { retryCount: 0 }),
  });
  clients.set(chainId, client);
  return client;
}

function namesThisBooa(agentURI: string, tokenId: number): boolean {
  if (!agentURI.startsWith('data:')) return false;
  try {
    const json = JSON.parse(Buffer.from(agentURI.slice(agentURI.indexOf(',') + 1), 'base64').toString('utf8'));
    const origin = nftOriginOf(json?.nftOrigin);
    return !!origin && origin.tokenId === String(tokenId) && isBooaContract(origin.contract);
  } catch {
    return false;
  }
}

interface Bound { bindings: Awakening[]; complete: boolean }

async function build(tokenId: number, { bindings, complete }: Bound): Promise<AgentRecords> {
  const keys = RECORD_CHAIN_IDS.flatMap((c) => [`bridge:registered:${c}:${tokenId}`, `agent:registry:${c}:${tokenId}`]);
  const [current, saved] = await Promise.all([
    getBooaCurrent(tokenId),
    getRedis().mget<(Saved | null)[]>(...keys),
  ]);
  const holder = current.owner;
  const unchecked = new Set<number>();

  const adapter = getAdapterAddress(ETHEREUM);
  const bound: AgentRecord[] = await Promise.all(bindings.map(async (b, i) => {
    let agentWallet: string | null = null;
    if (adapter) {
      try {
        const w = (await clientFor(ETHEREUM).readContract({
          address: adapter, abi: BOOA_ADAPTER_ABI, functionName: 'getAgentWallet', args: [BigInt(b.agentId)],
        })) as string;
        if (w && w.toLowerCase() !== ZERO) agentWallet = w.toLowerCase();
      } catch {
        unchecked.add(ETHEREUM);
      }
    }
    return {
      chainId: ETHEREUM,
      agentId: b.agentId,
      kind: 'bound' as const,
      current: complete && i === 0,
      registeredBy: b.awakenedBy ? b.awakenedBy.toLowerCase() : null,
      registeredAt: b.awakenedAt,
      txHash: b.txHash || null,
      owner: adapter ? adapter.toLowerCase() : null,
      controller: holder,
      agentWallet,
    };
  }));
  const boundIds = new Set(bindings.map((b) => b.agentId));

  const candidates = RECORD_CHAIN_IDS.flatMap((chainId, i) => {
    const marker = saved[2 * i];
    const registry = saved[2 * i + 1];
    const entry = marker ?? (registry?.registrantOwner ? registry : null);
    if (!entry || !Number.isSafeInteger(Number(entry.agentId))) return [];
    if (chainId === ETHEREUM && boundIds.has(Number(entry.agentId))) return [];
    return [{ chainId, entry }];
  });

  const walletOwned = (await Promise.all(candidates.map(async ({ chainId, entry }): Promise<AgentRecord | null> => {
    const agentId = Number(entry.agentId);
    try {
      const client = clientFor(chainId);
      const address = getRegistryAddress(chainId);
      const [owner, agentURI] = await Promise.all([
        client.readContract({ address, abi: IDENTITY_REGISTRY_ABI, functionName: 'ownerOf', args: [BigInt(agentId)] }),
        client.readContract({ address, abi: IDENTITY_REGISTRY_ABI, functionName: 'tokenURI', args: [BigInt(agentId)] }),
      ]);
      const ownerNow = String(owner).toLowerCase();
      if (ownerNow === getAdapterAddress(chainId)?.toLowerCase()) return null;
      if (!namesThisBooa(String(agentURI), tokenId)) return null;
      const hasTx = !!entry.txHash;
      return {
        chainId,
        agentId,
        kind: 'wallet-owned',
        current: false,
        registeredBy: (entry.registrantOwner ?? entry.registeredBy ?? '').toLowerCase() || null,
        registeredAt: hasTx ? entry.registeredAt ?? null : null,
        txHash: hasTx ? entry.txHash! : null,
        owner: ownerNow,
        controller: ownerNow,
        agentWallet: null,
      };
    } catch {
      unchecked.add(chainId);
      return null;
    }
  }))).filter((r): r is AgentRecord => r !== null);

  return {
    tokenId,
    holder,
    records: [...bound, ...walletOwned],
    unchecked: RECORD_CHAIN_IDS.filter((c) => unchecked.has(c)),
    complete,
    readAt: Date.now(),
  };
}

/** A cached answer stands only while the BOOA's bound agents are the ones it lists. */
function sameBound(hit: AgentRecords, live: Bound): boolean {
  const listed = hit.records.filter((r) => r.kind === 'bound').map((r) => r.agentId);
  return hit.complete === live.complete && listed.length === live.bindings.length && listed.every((id, i) => id === live.bindings[i].agentId);
}

export async function listAgentRecords(tokenId: number): Promise<AgentRecords> {
  const redis = getRedis();
  const key = `booa:v1:agents:${tokenId}`;
  const [hit, live] = await Promise.all([
    redis.get<AgentRecords>(key).catch(() => null),
    listBindings(ETHEREUM, tokenId),
  ]);
  if (hit && sameBound(hit, live)) return hit;
  const built = await build(tokenId, live);
  console.info(`agent-records build ${tokenId}`);
  const whole = built.complete && built.unchecked.length === 0;
  await redis.set(key, built, { ex: whole ? WHOLE_TTL : PARTIAL_TTL }).catch(() => null);
  return built;
}
