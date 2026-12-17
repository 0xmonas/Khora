import { BaseError, ContractFunctionRevertedError, createPublicClient, fallback, http, parseAbi, type Chain } from 'viem';
import { mainnet, shape } from 'viem/chains';
import { getRedis } from '@/lib/server/redis';
import { BOOA_ETH_ADDRESS, getShapeBooaAddress, MIGRATION_MAX_SUPPLY } from '@/lib/contracts/booa-eth';

export type OwnershipChain = 1 | 360;

/** A reading this young is served as is; an older one is read again from the chain. */
const FRESH_MS = 15_000;
/** While the chain cannot be read, a reading this young is still served. */
const STALE_OK_MS = 60_000;
/** A chain read that takes longer is abandoned, well inside the refresh lock. */
const READ_DEADLINE_MS = 8_000;
/** A head block older than this means the node is behind; its reading is not used. */
const HEAD_MAX_AGE_S = 120;
const TOKENS_PER_CALL = 700;

const ABI = parseAbi([
  'function ownerOf(uint256 tokenId) view returns (address)',
  'error ERC721NonexistentToken(uint256 tokenId)',
]);

const alchemy = process.env.ALCHEMY_API_KEY;
const SOURCES: Record<OwnershipChain, { chain: Chain; urls: string[]; contract: () => `0x${string}` | null }> = {
  1: {
    chain: mainnet,
    urls: ['https://ethereum-rpc.publicnode.com', ...(alchemy ? [`https://eth-mainnet.g.alchemy.com/v2/${alchemy}`] : [])],
    contract: () => BOOA_ETH_ADDRESS,
  },
  360: {
    chain: shape,
    urls: [
      process.env.NEXT_PUBLIC_SHAPE_RPC_URL || 'https://mainnet.shape.network',
      ...(alchemy ? [`https://shape-mainnet.g.alchemy.com/v2/${alchemy}`] : []),
    ],
    contract: getShapeBooaAddress,
  },
};

const HOLDINGS = (chainId: OwnershipChain) => `booa:owners:v1:${chainId}`;
const READ_AT = (chainId: OwnershipChain) => `booa:owners:v1:${chainId}:at`;
const LOCK = (chainId: OwnershipChain) => `booa:owners:v1:${chainId}:lock`;

/** True only when the token contract itself answered "this token does not exist". */
export function saysNonexistent(error: unknown): boolean {
  if (!(error instanceof BaseError)) return false;
  const revert = error.walk((e) => e instanceof ContractFunctionRevertedError);
  return revert instanceof ContractFunctionRevertedError && revert.data?.errorName === 'ERC721NonexistentToken';
}

const clients = new Map<OwnershipChain, ReturnType<typeof createPublicClient>>();
function clientFor(chainId: OwnershipChain) {
  let client = clients.get(chainId);
  if (!client) {
    const { chain, urls } = SOURCES[chainId];
    client = createPublicClient({ chain, transport: fallback(urls.map((u) => http(u, { timeout: 4_000, retryCount: 0 }))) });
    clients.set(chainId, client);
  }
  return client;
}

/** Every token's owner at one block. Any failure other than "no such token" throws. */
async function readOwners(chainId: OwnershipChain): Promise<Record<string, number[]>> {
  const contract = SOURCES[chainId].contract();
  if (!contract) throw new Error(`No BOOA contract on chain ${chainId}`);
  const client = clientFor(chainId);
  const head = await client.getBlock({ blockTag: 'latest' });
  if (Date.now() / 1000 - Number(head.timestamp) > HEAD_MAX_AGE_S) throw new Error(`Chain ${chainId} node is behind`);
  const blockNumber = head.number;

  const chunks: number[][] = [];
  for (let start = 0; start < MIGRATION_MAX_SUPPLY; start += TOKENS_PER_CALL) {
    chunks.push(Array.from({ length: Math.min(TOKENS_PER_CALL, MIGRATION_MAX_SUPPLY - start) }, (_, i) => start + i));
  }
  const results = await Promise.all(chunks.map((ids) => client.multicall({
    contracts: ids.map((id) => ({ address: contract, abi: ABI, functionName: 'ownerOf' as const, args: [BigInt(id)] as const })),
    allowFailure: true,
    blockNumber,
    batchSize: 0,
  })));

  const byOwner: Record<string, number[]> = {};
  results.forEach((chunk, c) => chunk.forEach((r, i) => {
    if (r.status === 'success') (byOwner[r.result.toLowerCase()] ??= []).push(chunks[c][i]);
    else if (!saysNonexistent(r.error)) throw new Error(`ownerOf(${chunks[c][i]}) could not be read`);
  }));
  return byOwner;
}

const parse = (stored: unknown) => (stored === null || stored === undefined ? [] : String(stored).split(',').filter(Boolean).map(Number));

/**
 * The BOOAs `owner` holds on Ethereum (1) or Shape (360), read from the chain: every
 * token's owner at one block, at most FRESH_MS old. One request at a time reads the
 * chain; the others are served the previous reading while it is under STALE_OK_MS.
 * Throws when no reading that young exists, so the caller can fall back.
 */
export async function ownedBooas(chainId: OwnershipChain, owner: string): Promise<number[]> {
  const redis = getRedis();
  const who = owner.toLowerCase();
  const [readAt, mine] = await Promise.all([
    redis.get<number>(READ_AT(chainId)),
    redis.hget<string>(HOLDINGS(chainId), who),
  ]);
  const age = readAt ? Date.now() - Number(readAt) : Infinity;
  if (age < FRESH_MS) return parse(mine);

  const previous = () => {
    if (age < STALE_OK_MS) return parse(mine);
    throw new Error(`BOOA ownership on chain ${chainId} is not available right now`);
  };
  if ((await redis.set(LOCK(chainId), 1, { nx: true, ex: FRESH_MS / 1000 })) !== 'OK') return previous();

  const startedAt = Date.now();
  let byOwner: Record<string, number[]>;
  try {
    byOwner = await Promise.race([
      readOwners(chainId),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('chain read timed out')), READ_DEADLINE_MS)),
    ]);
  } catch (err) {
    console.warn(`[ownership] chain ${chainId}:`, err instanceof Error ? err.message : err);
    return previous();
  }
  // Written only while this request still holds the refresh lock, so a slower, older
  // reading can never replace a newer one.
  if (Date.now() - startedAt < FRESH_MS - 1_000) {
    const fields = Object.fromEntries(Object.entries(byOwner).map(([o, ids]) => [o, ids.join(',')]));
    const tx = redis.multi().del(HOLDINGS(chainId));
    if (Object.keys(fields).length) tx.hset(HOLDINGS(chainId), fields);
    tx.set(READ_AT(chainId), startedAt);
    await tx.exec().catch(() => null);
  }
  return byOwner[who] ?? [];
}
