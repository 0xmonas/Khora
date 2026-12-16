import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ContractFunctionExecutionError, ContractFunctionRevertedError, encodeErrorResult, recoverMessageAddress } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';

const HOLDER = '0x0000000000000000000000000000000000000001';
const OTHER = '0x0000000000000000000000000000000000000002';
const SHAPE_BOOA = '0x00000000000000000000000000000000000000a1';
const HELPER = '0x00000000000000000000000000000000000000b1';
const BOOA_ETH = '0x00000000000000000000000000000000000000e1';
const ZERO = '0x0000000000000000000000000000000000000000';
const OPERATOR_KEY = `0x${'11'.repeat(32)}` as const;
const LATEST = BigInt(6_550_000);
const RESCAN = 'migration:burns:rescan';

type Log = { address: string; blockNumber: bigint; args: Record<string, unknown> };
let logs: Log[] = [];
let blocklessLogs: Record<string, unknown>[] = [];
let msPerLogRead = 0;
let alive = new Set<number>();
let claimed = new Set<number>();
let claimedReadFails = false;
let shapeReadFails = false;
let failLogsFrom: bigint | null = null;
const rpc = { getLogs: 0, reads: 0, multicalls: 0 };
const redisOps = { n: 0 };
const NONEXISTENT = [{ type: 'error', name: 'ERC721NonexistentToken', inputs: [{ name: 'tokenId', type: 'uint256' }] }] as const;

const matches = (l: Log, args?: Record<string, unknown>) =>
  !args || Object.entries(args).every(([k, v]) => String(l.args[k]).toLowerCase() === String(v).toLowerCase());

function read(functionName: string, args: readonly unknown[]) {
  const id = Number(args[0]);
  if (functionName === 'claimed') {
    if (claimedReadFails) throw new Error('rpc 429');
    return claimed.has(id);
  }
  if (shapeReadFails) throw new Error('rpc 429');
  if (!alive.has(id)) {
    const call = { abi: NONEXISTENT, functionName: 'ownerOf' };
    const data = encodeErrorResult({ abi: NONEXISTENT, errorName: 'ERC721NonexistentToken', args: [BigInt(id)] });
    throw new ContractFunctionExecutionError(new ContractFunctionRevertedError({ ...call, data }), call);
  }
  return OTHER;
}

vi.mock('viem', async (orig) => ({
  ...(await orig<typeof import('viem')>()),
  createPublicClient: () => ({
    getBlockNumber: async () => LATEST,
    getLogs: async ({ address, fromBlock, toBlock, args }: { address: string; fromBlock: bigint; toBlock: bigint; args?: Record<string, unknown> }) => {
      rpc.getLogs++;
      if (msPerLogRead) vi.setSystemTime(Date.now() + msPerLogRead);
      if (failLogsFrom !== null && fromBlock >= failLogsFrom) throw new Error('rpc');
      const found: { blockNumber: bigint | null; args: Record<string, unknown> }[] =
        logs.filter((l) => l.address === address && l.blockNumber >= fromBlock && l.blockNumber <= toBlock && matches(l, args));
      return address === SHAPE_BOOA ? [...found, ...blocklessLogs.map((a) => ({ blockNumber: null, args: a }))] : found;
    },
    readContract: async ({ functionName, args }: { functionName: string; args: readonly unknown[] }) => {
      rpc.reads++;
      return read(functionName, args);
    },
    multicall: async ({ contracts, allowFailure }: { contracts: { functionName: string; args: readonly unknown[] }[]; allowFailure?: boolean }) => {
      rpc.multicalls++;
      return contracts.map((c) => {
        if (allowFailure === false) return read(c.functionName, c.args);
        try {
          return { status: 'success', result: read(c.functionName, c.args) };
        } catch (error) {
          return { status: 'failure', error };
        }
      });
    },
  }),
}));

const expiry = new Map<string, number>();
const store = {
  raw: new Map<string, unknown>(),
  live(k: string) {
    if ((expiry.get(k) ?? Infinity) <= Date.now()) { this.raw.delete(k); expiry.delete(k); }
    return this.raw;
  },
  get(k: string) { return this.live(k).get(k); },
  has(k: string) { return this.live(k).has(k); },
  set(k: string, v: unknown, ex?: number) {
    this.raw.set(k, JSON.parse(JSON.stringify(v)));
    if (ex) expiry.set(k, Date.now() + ex * 1000); else expiry.delete(k);
  },
  delete(k: string) { expiry.delete(k); return this.raw.delete(k); },
  clear() { this.raw.clear(); expiry.clear(); },
};
vi.mock('@/lib/server/redis', () => ({
  getRedis: () => ({
    get: async (k: string) => { redisOps.n++; return store.get(k) ?? null; },
    set: async (k: string, v: unknown, opts?: { nx?: boolean; ex?: number }) => {
      redisOps.n++;
      if (opts?.nx && store.has(k)) return null;
      store.set(k, v, opts?.ex);
      return 'OK';
    },
    del: async (k: string) => { redisOps.n++; return store.delete(k) ? 1 : 0; },
    mget: async (...keys: string[]) => { redisOps.n++; return keys.map((k) => store.get(k) ?? null); },
    mset: async (kv: Record<string, unknown>) => { redisOps.n++; for (const [k, v] of Object.entries(kv)) store.set(k, v); return 'OK'; },
  }),
}));

const INDEX = 'migration:burns:index:v2';
const index = () => store.get(INDEX) as { cursor: number; complete: boolean; burns: { tokenId: number; holder: string; block: number }[] };
const reset = () => { rpc.getLogs = rpc.reads = rpc.multicalls = 0; redisOps.n = 0; };
const later = (seconds: number) => vi.setSystemTime(Date.now() + seconds * 1000);

async function tickets(claimer: string, ids: number[]) {
  const { buildTickets } = await import('@/lib/server/migration');
  return buildTickets(claimer as `0x${string}`, ids);
}
const calls = () => rpc.getLogs + rpc.reads + rpc.multicalls;
const directBurn = (holder: string, tokenId: number, block: number): Log =>
  ({ address: SHAPE_BOOA, blockNumber: BigInt(block), args: { from: holder, to: ZERO, tokenId: BigInt(tokenId) } });
const helperBurn = (holder: string, tokenId: number, block: number): Log =>
  ({ address: HELPER, blockNumber: BigInt(block), args: { holder, tokenId: BigInt(tokenId) } });

describe('migration claim tickets', () => {
  beforeEach(() => {
    vi.resetModules();
    store.clear();
    reset();
    shapeReadFails = false;
    blocklessLogs = [];
    msPerLogRead = 0;
    vi.useFakeTimers({ toFake: ['Date'] });
    logs = [directBurn(HOLDER, 9, 6_000_000), helperBurn(HOLDER, 5, 6_100_000), directBurn(OTHER, 12, 6_200_000)];
    alive = new Set([100, 101, 102]);
    claimed = new Set();
    claimedReadFails = false;
    failLogsFrom = null;
    process.env.NEXT_PUBLIC_BOOA_V2_ADDRESS = SHAPE_BOOA;
    process.env.NEXT_PUBLIC_BOOA_BURN_HELPER_ADDRESS = HELPER;
    process.env.NEXT_PUBLIC_BOOA_ETH_ADDRESS = BOOA_ETH;
    process.env.MIGRATION_BURN_FLOOR_BLOCK = '0';
    process.env.MIGRATION_OPERATOR_PRIVATE_KEY = OPERATOR_KEY;
  });

  it('signs for the holder who burned, by a direct burn or through the helper', async () => {
    const { claimDigest, ETH_MAINNET_CHAIN_ID } = await import('@/lib/contracts/booa-eth');
    const out = await tickets(HOLDER, [5, 9]);
    expect(out.map((t) => t.status)).toEqual(['ready', 'ready']);
    for (const t of out) {
      const digest = claimDigest(BOOA_ETH, HOLDER, t.tokenId, ETH_MAINNET_CHAIN_ID);
      const signer = await recoverMessageAddress({ message: { raw: digest }, signature: t.signature! });
      expect(signer).toBe(privateKeyToAccount(OPERATOR_KEY).address);
    }
  });

  it('never signs for an address that did not burn the token', async () => {
    const out = await tickets(OTHER, [5, 9]);
    expect(out).toEqual([
      { tokenId: 5, signature: null, status: 'not_burned' },
      { tokenId: 9, signature: null, status: 'not_burned' },
    ]);
  });

  it('answers for a burned token someone else burned without scanning the chain from the start', async () => {
    await tickets(HOLDER, [9]);
    reset();
    const cursorBefore = index().cursor;
    for (let i = 0; i < 5; i++) {
      later(200);
      expect(await tickets(OTHER, [9])).toEqual([{ tokenId: 9, signature: null, status: 'not_burned' }]);
    }
    expect(calls()).toBeLessThan(5 * 6);
    expect(index().cursor).toBe(cursorBefore);
  });

  it('checks 200 tokens that still exist with a handful of RPC calls and Redis commands', async () => {
    await tickets(HOLDER, [9]);
    reset();
    const ids = Array.from({ length: 200 }, (_, i) => 1000 + i);
    for (const id of ids) alive.add(id);
    const out = await tickets(OTHER, ids);
    expect(out.every((t) => t.status === 'not_burned' && t.signature === null)).toBe(true);
    expect(calls()).toBeLessThan(10);
    expect(redisOps.n).toBeLessThan(5);
  });

  it('checks 200 burned tokens someone else burned with a handful of RPC calls and Redis commands', async () => {
    const ids = Array.from({ length: 200 }, (_, i) => 2000 + i);
    logs.push(...ids.map((id) => directBurn(HOLDER, id, 6_400_000)));
    await tickets(HOLDER, [9]);
    reset();
    const out = await tickets(OTHER, ids);
    expect(out.every((t) => t.status === 'not_burned' && t.signature === null)).toBe(true);
    expect(calls()).toBeLessThan(10);
    expect(redisOps.n).toBeLessThan(5);
  });

  it('signs a 200-token batch burn from one read of its block', async () => {
    const ids = Array.from({ length: 200 }, (_, i) => 2000 + i);
    logs.push(...ids.map((id) => helperBurn(HOLDER, id, 6_400_000)));
    reset();
    const out = await tickets(HOLDER, ids);
    expect(out.every((t) => t.status === 'ready' && t.signature)).toBe(true);
    expect(calls()).toBeLessThan(1400);
    reset();
    await tickets(HOLDER, ids);
    expect(calls()).toBeLessThan(10);
    expect(redisOps.n).toBeLessThan(6);
  });

  it('signs nothing and fails the request when the claimed state cannot be read', async () => {
    await tickets(HOLDER, [100]);
    reset();
    claimedReadFails = true;
    await expect(tickets(HOLDER, [5, 9])).rejects.toThrow();
    expect(calls()).toBeLessThan(10);
  });

  it('signs nothing and fails the request when Shape ownership cannot be read', async () => {
    store.set('migration:burn:v1:100', { holder: HOLDER.toLowerCase(), block: 6_000_000 });
    logs.push(directBurn(HOLDER, 100, 6_000_000));
    shapeReadFails = true;
    await expect(tickets(HOLDER, [100, 9])).rejects.toThrow();
  });

  it('skips a token already claimed on Ethereum', async () => {
    claimed = new Set([9]);
    const out = await tickets(HOLDER, [9]);
    expect(out).toEqual([{ tokenId: 9, signature: null, status: 'already_claimed' }]);
  });

  it('holds a burn back until it has enough confirmations', async () => {
    logs.push(directBurn(HOLDER, 20, Number(LATEST) - 3));
    const out = await tickets(HOLDER, [20]);
    expect(out).toEqual([{ tokenId: 20, signature: null, status: 'unconfirmed' }]);
  });

  it('refuses a token that still exists on Shape', async () => {
    expect(await tickets(HOLDER, [100])).toEqual([{ tokenId: 100, signature: null, status: 'not_burned' }]);
  });

  it('asks for a retry, without signing, when the token still reads as existing but its burn by the claimer is indexed', async () => {
    logs.push(directBurn(HOLDER, 100, 6_300_000));
    expect(await tickets(HOLDER, [100])).toEqual([{ tokenId: 100, signature: null, status: 'unconfirmed' }]);
    expect(await tickets(OTHER, [100])).toEqual([{ tokenId: 100, signature: null, status: 'not_burned' }]);
  });

  it('never signs from a stored burn record the chain does not confirm', async () => {
    await tickets(HOLDER, [100]);
    const forged = index();
    forged.burns.push({ tokenId: 12, holder: HOLDER.toLowerCase(), block: 6_200_000 });
    store.set(INDEX, forged);
    for (let i = 0; i < 6; i++) {
      expect(await tickets(HOLDER, [12])).toEqual([{ tokenId: 12, signature: null, status: 'unconfirmed' }]);
      later(200);
    }
  });

  it('never signs from a log that has no block yet', async () => {
    alive.delete(100);
    alive.delete(101);
    blocklessLogs = [{ from: HOLDER, to: ZERO, tokenId: BigInt(100) }, { holder: HOLDER, tokenId: BigInt(101) }];
    expect((await tickets(HOLDER, [101]))[0].signature).toBeNull();
    for (let i = 0; i < 3; i++) {
      expect((await tickets(HOLDER, [100]))[0].signature).toBeNull();
      later(200);
    }
  });

  it('never follows a pointer to a block before the migration started', async () => {
    process.env.MIGRATION_BURN_FLOOR_BLOCK = '1000';
    alive.delete(100);
    logs.push(directBurn(HOLDER, 100, 500));
    store.set('migration:burn:v1:100', { holder: HOLDER.toLowerCase(), block: 500 });
    expect((await tickets(HOLDER, [100]))[0].signature).toBeNull();
  });

  it('signs 200 burns made in 200 different blocks, reading the blocks a few at a time', async () => {
    const ids = Array.from({ length: 200 }, (_, i) => 2000 + i);
    logs.push(...ids.map((id, i) => directBurn(HOLDER, id, 6_300_000 + i * 7)));
    await tickets(HOLDER, [9]);
    reset();
    const out = await tickets(HOLDER, ids);
    expect(out.every((t) => t.status === 'ready' && t.signature)).toBe(true);
    expect(rpc.getLogs).toBe(2 + 400);
    expect(redisOps.n).toBeLessThan(6);
  });

  it('never signs from a stored memo the chain does not confirm', async () => {
    store.set('migration:burn:v1:12', { holder: HOLDER.toLowerCase(), block: 6_200_000 });
    store.set('migration:burn:v1:100', { holder: HOLDER.toLowerCase(), block: 6_200_000 });
    const out = await tickets(HOLDER, [12, 100]);
    expect(out.map((t) => t.signature)).toEqual([null, null]);
  });

  it('never signs from a stored memo that names another holder', async () => {
    store.set('migration:burn:v1:9', { holder: HOLDER.toLowerCase(), block: 6_000_000 });
    const out = await tickets(OTHER, [9]);
    expect(out).toEqual([{ tokenId: 9, signature: null, status: 'not_burned' }]);
  });

  it('finds a burn the index lost through the memo of an earlier check', async () => {
    await tickets(HOLDER, [9]);
    const holed = index();
    holed.burns = holed.burns.filter((b) => b.tokenId !== 9);
    store.set(INDEX, holed);
    expect((await tickets(HOLDER, [9]))[0].status).toBe('ready');
  });

  it('repairs a hole in the index instead of telling a real burner the token was not burned', async () => {
    await tickets(HOLDER, [100]);
    const holed = index();
    holed.burns = holed.burns.filter((b) => b.tokenId !== 9);
    store.set(INDEX, holed);

    expect((await tickets(HOLDER, [9]))[0].status).toBe('unconfirmed');
    later(30);
    expect((await tickets(HOLDER, [9]))[0].status).toBe('unconfirmed');
    expect(store.has(RESCAN)).toBe(false);
    later(31);
    expect((await tickets(HOLDER, [9]))[0].status).toBe('unconfirmed');
    expect(store.has(RESCAN)).toBe(true);
    expect((await tickets(HOLDER, [9]))[0].status).toBe('ready');
  });

  it('does not report a hole while the index is still catching up', async () => {
    failLogsFrom = BigInt(5_000_000);
    for (let i = 0; i < 3; i++) {
      await tickets(HOLDER, [9]);
      later(200);
    }
    expect(store.has('migration:burns:missing:9')).toBe(false);
    expect(store.has(RESCAN)).toBe(false);
  });

  it('repairs a record that points at a block the burn is no longer in', async () => {
    await tickets(HOLDER, [100]);
    const stale = index();
    stale.burns.find((b) => b.tokenId === 9)!.block = 5_000_000;
    store.set(INDEX, stale);

    expect((await tickets(HOLDER, [9]))[0].status).toBe('unconfirmed');
    later(121);
    expect((await tickets(HOLDER, [9]))[0].status).toBe('unconfirmed');
    expect((await tickets(HOLDER, [9]))[0].status).toBe('ready');
  });

  it('lets tokens with no burn to find cause one rescan from the floor a day, however many are asked about', async () => {
    const ids = [100, 101, 102];
    for (const id of ids) alive.delete(id);
    await tickets(HOLDER, [9]);
    expect((await tickets(OTHER, ids)).map((t) => t.status)).toEqual(['unconfirmed', 'unconfirmed', 'unconfirmed']);
    later(121);
    for (const id of ids) expect((await tickets(OTHER, [id]))[0]).toEqual({ tokenId: id, signature: null, status: 'unconfirmed' });
    await tickets(OTHER, ids);
    reset();
    for (let i = 0; i < 6; i++) {
      later(600);
      for (const id of ids) expect((await tickets(OTHER, [id]))[0].status).toBe('unconfirmed');
    }
    expect(rpc.getLogs).toBe(18 * 2);
    expect(redisOps.n).toBeLessThanOrEqual(18 * 6);

    reset();
    later(86_400);
    for (let i = 0; i < 4; i++) {
      for (const id of ids) await tickets(OTHER, [id]);
      later(600);
    }
    expect(rpc.getLogs).toBeGreaterThan(1_300);
    expect(rpc.getLogs).toBeLessThan(1_300 + 12 * 2 + 20);
  });

  it('lets one request at a time do a long catch-up', async () => {
    const all = await Promise.all([tickets(HOLDER, [9]), tickets(HOLDER, [9]), tickets(HOLDER, [9])]);
    expect(all.flat().filter((t) => t.status === 'ready')).toHaveLength(1);
    expect(all.flat().filter((t) => t.status === 'unconfirmed')).toHaveLength(2);
    expect(rpc.getLogs).toBeLessThan(1_400);
    expect((await tickets(HOLDER, [9]))[0].status).toBe('ready');
  });

  it('stops a catch-up at its time budget and carries on from there', async () => {
    msPerLogRead = 200;
    const steps: string[] = [];
    for (let i = 0; i < 12 && steps.at(-1) !== 'ready'; i++) steps.push((await tickets(HOLDER, [9]))[0].status);
    expect(steps.length).toBeGreaterThan(3);
    expect(steps.slice(0, -1).every((st) => st === 'unconfirmed')).toBe(true);
    expect(steps.at(-1)).toBe('ready');
    expect(index().complete).toBe(true);
  });

  it('asks the holder to retry, without signing, while the burn index is still catching up', async () => {
    failLogsFrom = BigInt(5_000_000);
    const out = await tickets(HOLDER, [9]);
    expect(out).toEqual([{ tokenId: 9, signature: null, status: 'unconfirmed' }]);
  });
});
