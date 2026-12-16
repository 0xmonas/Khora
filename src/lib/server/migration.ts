import { BaseError, ContractFunctionRevertedError, createPublicClient, http, getAddress, parseAbiItem, type Hex } from 'viem';
import { shape, mainnet } from 'viem/chains';
import { privateKeyToAccount } from 'viem/accounts';
import { getRedis } from '@/lib/server/redis';
import {
  claimDigest,
  getBooaEthAddress,
  getBurnHelperAddress,
  getShapeBooaAddress,
  ETH_MAINNET_CHAIN_ID,
  MIGRATION_MAX_SUPPLY,
} from '@/lib/contracts/booa-eth';

/**
 * Migration backend — burn-to-claim Shape → Ethereum.
 *
 * A holder burns a BOOA on Shape; this module verifies the burn ON-CHAIN and
 * only then signs a claim ticket the holder submits to BOOAEth on Ethereum.
 * The operator key never signs a ticket for a token that was not actually
 * burned by the requesting address — verification is the trust anchor, not
 * any cached state.
 */

const ZERO = '0x0000000000000000000000000000000000000000';

const SHAPE_RPC =
  process.env.SHAPE_RPC_URL ||
  process.env.NEXT_PUBLIC_SHAPE_RPC_URL ||
  'https://mainnet.shape.network';

/** Shape confirmations required before a burn is considered final (reorg guard). */
export const MIGRATION_CONFIRMATIONS = BigInt(process.env.MIGRATION_CONFIRMATIONS || '10');

/**
 * Hard floor for burn-event scans: the block BOOABurnHelper was deployed on Shape.
 * No migration burn can exist before it, so scanning down to this block gives
 * complete coverage for the entire life of the migration. A rolling
 * `latest - N` window instead makes older burns silently unprovable, which for an
 * already-burned token means permanent loss.
 */
const BURN_FLOOR_BLOCK = BigInt(process.env.MIGRATION_BURN_FLOOR_BLOCK || '31303050');
const LOG_PAGE = BigInt(9_999);

/** Confirmed burns are memoised forever so a token is scanned deeply only once. */
const BURN_MEMO_PREFIX = 'migration:burn:v1:';

function makeShapeClient() {
  return createPublicClient({ chain: shape, transport: http(SHAPE_RPC) });
}
let _shape: ReturnType<typeof makeShapeClient> | null = null;
function shapeClient() {
  if (!_shape) _shape = makeShapeClient();
  return _shape;
}

/**
 * True when the migration operator key derives to the SAME address as the Shape mint
 * signer (SIGNER_PRIVATE_KEY) — whether via the fallback below or because both env
 * vars hold the same key. BOOAEth.claim() trusts this signature alone (no on-chain
 * burn proof), so a shared key means one leak compromises both minting and migration.
 * This detects the shared state by comparing derived addresses, not env presence, so
 * it cannot be fooled by pasting the same key into MIGRATION_OPERATOR_PRIVATE_KEY.
 */
export function isSharedSigner(): boolean {
  const opKey = process.env.MIGRATION_OPERATOR_PRIVATE_KEY || process.env.SIGNER_PRIVATE_KEY;
  const mintKey = process.env.SIGNER_PRIVATE_KEY;
  if (!opKey || !mintKey) return false;
  try {
    return (
      privateKeyToAccount(opKey as Hex).address.toLowerCase() ===
      privateKeyToAccount(mintKey as Hex).address.toLowerCase()
    );
  } catch {
    return false;
  }
}

let _operator: ReturnType<typeof privateKeyToAccount> | null = null;
function operator() {
  if (!_operator) {
    // Fallback kept so the live migration keeps working; rotating to a dedicated
    // KMS key + BOOAEth.setOperatorSigner() is an operator action, not a code one.
    // The shared state is surfaced loudly (warn below + `sharedSigner` in the status
    // API) rather than silently, and can no longer re-merge unnoticed.
    const key = process.env.MIGRATION_OPERATOR_PRIVATE_KEY || process.env.SIGNER_PRIVATE_KEY;
    if (!key) {
      throw new Error('No operator key configured (MIGRATION_OPERATOR_PRIVATE_KEY or SIGNER_PRIVATE_KEY)');
    }
    if (isSharedSigner()) {
      console.warn(
        '[migration] operator key equals the Shape mint signer (SIGNER_PRIVATE_KEY). ' +
          'Rotate to a dedicated KMS key and call BOOAEth.setOperatorSigner — a single ' +
          'leak currently compromises both minting and L1 migration claims.',
      );
    }
    _operator = privateKeyToAccount(key as Hex);
  }
  return _operator;
}

/** The operator address holders can independently verify against `operatorSigner`. */
export function getOperatorAddress(): `0x${string}` | null {
  try {
    return operator().address;
  } catch {
    return null;
  }
}

export interface MigrationConfig {
  enabled: boolean;
  reason?: 'not_deployed' | 'no_signer';
  booaEth: `0x${string}` | null;
  burnHelper: `0x${string}` | null;
  shapeBooa: `0x${string}` | null;
  operator: `0x${string}` | null;
  sharedSigner: boolean;
  ethChainId: number;
  confirmations: number;
}

export function migrationConfig(): MigrationConfig {
  const booaEth = getBooaEthAddress();
  const op = getOperatorAddress();
  const enabled = Boolean(booaEth && op);
  return {
    enabled,
    reason: !booaEth ? 'not_deployed' : !op ? 'no_signer' : undefined,
    booaEth,
    burnHelper: getBurnHelperAddress(),
    shapeBooa: getShapeBooaAddress(),
    operator: op,
    sharedSigner: isSharedSigner(),
    ethChainId: ETH_MAINNET_CHAIN_ID,
    confirmations: Number(MIGRATION_CONFIRMATIONS),
  };
}

/**
 * Read `BOOAEth.claimsPaused()` on Ethereum. Returns true when claims are OPEN.
 * Null when the contract isn't configured/reachable. Used so the UI blocks
 * burning until launch day even if the env addresses are already set.
 */
export async function readClaimsOpen(): Promise<boolean | null> {
  const booaEth = getBooaEthAddress();
  if (!booaEth) return null;
  try {
    const eth = createPublicClient({
      chain: mainnet,
      transport: http(process.env.ETH_RPC_URL || 'https://ethereum-rpc.publicnode.com'),
    });
    const paused = await eth.readContract({
      address: booaEth,
      abi: [
        {
          type: 'function',
          name: 'claimsPaused',
          stateMutability: 'view',
          inputs: [],
          outputs: [{ name: '', type: 'bool' }],
        },
      ] as const,
      functionName: 'claimsPaused',
    });
    return !paused;
  } catch {
    return null;
  }
}

const OWNER_OF_ABI = [
  { type: 'function', name: 'ownerOf', stateMutability: 'view', inputs: [{ name: 'tokenId', type: 'uint256' }], outputs: [{ name: '', type: 'address' }] },
  { type: 'error', name: 'ERC721NonexistentToken', inputs: [{ name: 'tokenId', type: 'uint256' }] },
] as const;
const CLAIMED_ABI = [
  { type: 'function', name: 'claimed', stateMutability: 'view', inputs: [{ name: 'tokenId', type: 'uint256' }], outputs: [{ name: '', type: 'bool' }] },
] as const;
/** Large enough that 200 one-argument calls go out as a single eth_call. */
const MULTICALL_BATCH_BYTES = 16_384;

const TRANSFER_EVENT = parseAbiItem(
  'event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)',
);
const MIGRATION_BURN_EVENT = parseAbiItem(
  'event MigrationBurn(address indexed holder, uint256 indexed tokenId)',
);

const BURN_INDEX_KEY = 'migration:burns:index:v2';
/** Set (once a day at most) to ask the next scan to read everything again from the floor. */
const BURN_RESCAN_KEY = 'migration:burns:rescan';
/** Held by the one request that is doing a long scan; the others answer "not complete yet". */
const BURN_SCAN_LOCK = 'migration:burns:scanning';
const BURN_SCAN_BUDGET_MS = 40_000;
const BURN_INDEX_FRESH_MS = 15_000;
/** Blocks read again on every scan (two hours on Shape), so a burn a reorg moved is found. */
const BURN_RESCAN_BLOCKS = BigInt(3_600);
const FIRST_UNSCANNED = BURN_FLOOR_BLOCK - BigInt(1);

interface BurnRecord { tokenId: number; holder: string; block: number }
interface BurnIndex { cursor: number; burns: BurnRecord[]; updatedAt?: number; complete?: boolean; floorScanAt?: number }
interface BurnScan { burns: BurnRecord[]; complete: boolean; latest: bigint }
type ShapeLog = { args: unknown; blockNumber: bigint | null };
type RescanRequest = { at: number };

const burnKey = (tokenId: number, holder: string) => `${tokenId}:${holder.toLowerCase()}`;

/**
 * The burns two sets of logs credit, and to whom:
 *   direct burn   Transfer(holder, 0x0, tokenId)
 *   helper burn   MigrationBurn(holder, tokenId)   (its Transfer.from is the helper, not a holder)
 */
function burnsIn(direct: ShapeLog[], viaHelper: ShapeLog[], helper: string | null): BurnRecord[] {
  const out: BurnRecord[] = [];
  for (const l of direct) {
    const a = l.args as { from?: string; to?: string; tokenId?: bigint };
    if (l.blockNumber === null || a.to?.toLowerCase() !== ZERO || !a.from || a.tokenId === undefined) continue;
    if (helper && a.from.toLowerCase() === helper.toLowerCase()) continue;
    out.push({ tokenId: Number(a.tokenId), holder: a.from.toLowerCase(), block: Number(l.blockNumber) });
  }
  for (const l of viaHelper) {
    const a = l.args as { holder?: string; tokenId?: bigint };
    if (l.blockNumber === null || !a.holder || a.tokenId === undefined) continue;
    out.push({ tokenId: Number(a.tokenId), holder: a.holder.toLowerCase(), block: Number(l.blockNumber) });
  }
  return out;
}

// Some Shape RPCs reject partial indexed-topic filters, so logs are read by address
// and event only and matched here.
async function readBurns(from: bigint, to: bigint): Promise<BurnRecord[]> {
  const helper = getBurnHelperAddress();
  const shapeBooa = getShapeBooaAddress();
  const client = shapeClient();
  const [direct, viaHelper] = await Promise.all([
    shapeBooa
      ? client.getLogs({ address: shapeBooa, event: TRANSFER_EVENT, fromBlock: from, toBlock: to })
      : Promise.resolve([]),
    helper
      ? client.getLogs({ address: helper, event: MIGRATION_BURN_EVENT, fromBlock: from, toBlock: to })
      : Promise.resolve([]),
  ]);
  return burnsIn(direct, viaHelper, helper);
}

/**
 * Forward index of every burn since the floor block. It only says where a burn is: the
 * ticket path reads the event again from the chain before signing.
 *
 * `fresh` scans up to the chain head now (the ticket path needs a burn mined seconds
 * ago); otherwise an index refreshed within BURN_INDEX_FRESH_MS is returned as is.
 */
async function scanBurns(fresh = false): Promise<BurnScan> {
  // A failed read must throw: treating it as "no index yet" would rescan from the
  // floor block on every request for as long as Redis is down.
  const [stored, rescan] = await getRedis().mget<[BurnIndex | null, RescanRequest | null]>(BURN_INDEX_KEY, BURN_RESCAN_KEY);
  const fromFloor = !!rescan && rescan.at > (stored?.floorScanAt ?? 0);
  if (stored && !fresh && !fromFloor && stored.complete && stored.updatedAt && Date.now() - stored.updatedAt < BURN_INDEX_FRESH_MS) {
    return { burns: stored.burns, complete: true, latest: BigInt(stored.cursor) };
  }

  const latest = await shapeClient().getBlockNumber();
  // The head an RPC reports can be a block or two behind the stored cursor. A head far
  // behind it is a node that is not at the tip: unknown, so nothing is concluded.
  if (stored && BigInt(stored.cursor) > latest + BURN_RESCAN_BLOCKS) {
    throw new Error(`Shape head ${latest} is far behind the burn index cursor ${stored.cursor}`);
  }
  // Records are kept on every path: they are pointers, and a scan from the floor adds
  // whatever is missing.
  const usable = !!stored && !fromFloor;
  const byKey = new Map((stored?.burns ?? []).map((b) => [burnKey(b.tokenId, b.holder), b]));

  const resume = usable ? BigInt(stored.cursor) - BURN_RESCAN_BLOCKS : FIRST_UNSCANNED;
  let scannedTo = resume < FIRST_UNSCANNED ? FIRST_UNSCANNED : resume;
  // A catch-up of more than a couple of pages is done by one request at a time.
  const long = latest - scannedTo > LOG_PAGE * BigInt(2);
  if (long && (await getRedis().set(BURN_SCAN_LOCK, 1, { nx: true, ex: 60 })) !== 'OK') {
    return { burns: stored?.burns ?? [], complete: false, latest };
  }
  let failed = false;
  const started = Date.now();
  while (scannedTo < latest && Date.now() - started < BURN_SCAN_BUDGET_MS) {
    const from = scannedTo + BigInt(1);
    const to = from + LOG_PAGE > latest ? latest : from + LOG_PAGE;
    try {
      for (const rec of await readBurns(from, to)) byKey.set(burnKey(rec.tokenId, rec.holder), rec);
      scannedTo = to;
    } catch {
      failed = true;
      break;
    }
  }

  const burns = Array.from(byKey.values());
  const complete = !failed && scannedTo >= latest;
  // A scan that stopped inside the re-read window has still covered everything up to
  // the stored cursor, so the cursor never moves back.
  const cursor = usable && BigInt(stored.cursor) > scannedTo ? BigInt(stored.cursor) : scannedTo;
  const next: BurnIndex = { cursor: Number(cursor), burns, updatedAt: Date.now(), complete };
  const floorScanAt = fromFloor ? rescan.at : stored?.floorScanAt;
  if (floorScanAt) next.floorScanAt = floorScanAt;
  try {
    await getRedis().set(BURN_INDEX_KEY, next);
    if (long) await getRedis().del(BURN_SCAN_LOCK);
  } catch { /* rescanned next call */ }
  return { burns, complete, latest };
}

/**
 * Recovery: find tokens this holder already burned on Shape but has NOT yet
 * claimed on Ethereum. Covers the case where the claim tx failed after the burn
 * succeeded (wallet timeout, page reload) — the burn is permanent, so the holder
 * must be able to claim later without re-burning. Reads purely on-chain.
 */
export async function findBurnedUnclaimed(
  holder: `0x${string}`,
): Promise<{ tokenIds: number[]; complete: boolean }> {
  const booaEth = getBooaEthAddress();
  const helper = getBurnHelperAddress();
  const shapeBooa = getShapeBooaAddress();
  if (!booaEth || (!helper && !shapeBooa)) return { tokenIds: [], complete: true };

  const { burns, complete } = await scanBurns();
  const holderLc = holder.toLowerCase();
  const burned = new Set(burns.filter((b) => b.holder === holderLc).map((b) => b.tokenId));
  if (burned.size === 0) return { tokenIds: [], complete };

  // Keep only tokens NOT yet claimed on Ethereum.
  const eth = createPublicClient({
    chain: mainnet,
    transport: http(process.env.ETH_RPC_URL || 'https://ethereum-rpc.publicnode.com'),
  });
  const ids = Array.from(burned).sort((a, b) => a - b);
  const claimed = await eth.multicall({
    contracts: ids.map((id) => ({ address: booaEth, abi: CLAIMED_ABI, functionName: 'claimed' as const, args: [BigInt(id)] as const })),
    allowFailure: false,
    batchSize: MULTICALL_BATCH_BYTES,
  });
  return { tokenIds: ids.filter((_, i) => !claimed[i]), complete };
}

/**
 * Sign a claim ticket for (claimer, tokenId) — ONLY after the burn is verified.
 * Isolated behind this function so a KMS/HSM signer can replace the raw-key path
 * without touching callers.
 */
export async function signClaimTicket(
  claimer: `0x${string}`,
  tokenId: number,
): Promise<Hex> {
  const booaEth = getBooaEthAddress();
  if (!booaEth) throw new Error('BOOAEth address not configured');
  const digest = claimDigest(booaEth, getAddress(claimer), tokenId, ETH_MAINNET_CHAIN_ID);
  return operator().signMessage({ message: { raw: digest } });
}

export interface TicketResult {
  tokenId: number;
  signature: Hex | null;
  status: 'ready' | 'not_burned' | 'unconfirmed' | 'already_claimed' | 'error';
}

const BURN_MEMO_KEY = (tokenId: number) => `${BURN_MEMO_PREFIX}${tokenId}`;
const MISSING_KEY = (tokenId: number) => `migration:burns:missing:${tokenId}`;
const MISSING_GRACE_MS = 60_000;
const DAY_SECONDS = 86_400;
const CONFIRM_BLOCKS_AT_ONCE = 10;

/** True only when the token contract itself answered "this token does not exist". */
function saysNonexistent(error: unknown): boolean {
  if (!(error instanceof BaseError)) return false;
  const revert = error.walk((e) => e instanceof ContractFunctionRevertedError);
  return revert instanceof ContractFunctionRevertedError && revert.data?.errorName === 'ERC721NonexistentToken';
}

/**
 * A token that is gone on Shape and unclaimed on Ethereum, while the complete index
 * leads to no burn of it by anyone, means the index has a hole (or a lagging RPC node
 * for the first minutes). The caller is told to retry, never "not burned". If it is
 * still so after a grace period, the index is asked to read everything again from the
 * floor block: once a day at most, whatever the token and whoever asks.
 */
async function reportMissingBurn(tokenId: number): Promise<void> {
  const redis = getRedis();
  const key = MISSING_KEY(tokenId);
  if ((await redis.set(key, Date.now(), { nx: true, ex: DAY_SECONDS })) === 'OK') return;
  const since = Number(await redis.get<number>(key));
  if (!since || Date.now() - since < MISSING_GRACE_MS) return;
  if ((await redis.set(BURN_RESCAN_KEY, { at: Date.now() }, { nx: true, ex: DAY_SECONDS })) === 'OK') {
    console.error(`[migration] burned token ${tokenId} has no burn in the index; rescanning from the floor block`);
  }
}

/**
 * Verify each requested tokenId and sign a ticket for the ones that pass. Before a
 * signature, all of these hold, each read from the chain in this request:
 *  1. The token is unclaimed on Ethereum.
 *  2. The token is gone on Shape: `ownerOf` reverts with ERC721NonexistentToken.
 *  3. A burn event at a known block credits THIS claimer (see `burnsIn`).
 *  4. That block is at least MIGRATION_CONFIRMATIONS deep (reorg guard).
 * The burn index and the memo only say which block to read for (3). A read that
 * fails is "unknown": the request throws and the client retries.
 *
 * Work per request: one multicall per chain, one step of the index, and two log reads
 * per distinct block of the claimer's own unclaimed burns. Asking about tokens the
 * claimer did not burn adds nothing.
 */
export async function buildTickets(
  claimer: `0x${string}`,
  tokenIds: number[],
): Promise<TicketResult[]> {
  const booaEth = getBooaEthAddress();
  if (!booaEth) throw new Error('BOOAEth address not configured');
  const shapeBooa = getShapeBooaAddress();
  if (!shapeBooa) throw new Error('Shape BOOA address not configured');
  if (tokenIds.some((id) => !Number.isInteger(id) || id < 0 || id >= MIGRATION_MAX_SUPPLY)) {
    throw new Error('tokenId out of range');
  }
  const eth = createPublicClient({
    chain: mainnet,
    transport: http(process.env.ETH_RPC_URL || 'https://ethereum-rpc.publicnode.com'),
  });
  const holder = claimer.toLowerCase();

  const [claimed, owners, scan] = await Promise.all([
    eth.multicall({
      contracts: tokenIds.map((id) => ({ address: booaEth, abi: CLAIMED_ABI, functionName: 'claimed' as const, args: [BigInt(id)] as const })),
      allowFailure: false,
      batchSize: MULTICALL_BATCH_BYTES,
    }),
    shapeClient().multicall({
      contracts: tokenIds.map((id) => ({ address: shapeBooa, abi: OWNER_OF_ABI, functionName: 'ownerOf' as const, args: [BigInt(id)] as const })),
      allowFailure: true,
      batchSize: MULTICALL_BATCH_BYTES,
    }),
    scanBurns(true),
  ]);
  const gone = owners.map((o) => {
    if (o.status === 'success') return false;
    if (saysNonexistent(o.error)) return true;
    throw new Error('Shape ownership could not be read');
  });

  const indexed = new Map(scan.burns.map((b) => [burnKey(b.tokenId, b.holder), b.block]));
  const burnedByAnother = new Set(scan.burns.filter((b) => b.holder !== holder).map((b) => b.tokenId));
  const open = tokenIds.filter((id, i) => !claimed[i] && gone[i]);

  // A memo is a second pointer to the block, for a burn the index has lost.
  const unindexed = open.filter((id) => !indexed.has(burnKey(id, holder)));
  const memos = unindexed.length
    ? await getRedis().mget<({ holder?: string; block?: number } | null)[]>(...unindexed.map(BURN_MEMO_KEY))
    : [];
  const blockOf = new Map<number, number>();
  const point = (id: number, block: unknown) => {
    if (typeof block === 'number' && Number.isInteger(block) && BigInt(block) >= BURN_FLOOR_BLOCK) blockOf.set(id, block);
  };
  for (const id of open) point(id, indexed.get(burnKey(id, holder)));
  unindexed.forEach((id, i) => {
    if (memos[i]?.holder === holder) point(id, memos[i]?.block);
  });

  const onChain = new Map<number, Set<string>>();
  const blocks = Array.from(new Set(blockOf.values()));
  for (let i = 0; i < blocks.length; i += CONFIRM_BLOCKS_AT_ONCE) {
    await Promise.all(blocks.slice(i, i + CONFIRM_BLOCKS_AT_ONCE).map(async (block) => {
      const found = (await readBurns(BigInt(block), BigInt(block))).filter((b) => b.block === block);
      onChain.set(block, new Set(found.map((b) => burnKey(b.tokenId, b.holder))));
    }));
  }

  const out: TicketResult[] = [];
  const proven: Record<string, { holder: string; block: number }> = {};
  let reported = false;
  for (let i = 0; i < tokenIds.length; i++) {
    const tokenId = tokenIds[i];
    const refuse = (status: TicketResult['status']) => out.push({ tokenId, signature: null, status });
    if (claimed[i]) { refuse('already_claimed'); continue; }
    // Still there on Shape. If the index already holds this claimer's burn of it, the
    // node that answered is behind the one that served the logs: a retry, not a no.
    if (!gone[i]) { refuse(indexed.has(burnKey(tokenId, holder)) ? 'unconfirmed' : 'not_burned'); continue; }

    const block = blockOf.get(tokenId);
    const confirmed = block !== undefined && onChain.get(block)?.has(burnKey(tokenId, holder)) === true;
    if (!confirmed) {
      // Someone else's burn of this token is the common, final answer. Anything else
      // the index cannot explain is a retry, and one report per request is enough.
      if (scan.complete && block === undefined && burnedByAnother.has(tokenId)) { refuse('not_burned'); continue; }
      if (scan.complete && !reported) {
        reported = true;
        await reportMissingBurn(tokenId);
      }
      refuse('unconfirmed');
      continue;
    }
    if (scan.latest - BigInt(block) < MIGRATION_CONFIRMATIONS) { refuse('unconfirmed'); continue; }

    out.push({ tokenId, signature: await signClaimTicket(claimer, tokenId), status: 'ready' });
    proven[BURN_MEMO_KEY(tokenId)] = { holder, block };
  }

  if (Object.keys(proven).length) await getRedis().mset(proven).catch(() => null);
  return out;
}
