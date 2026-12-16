import { describe, it, expect, vi, beforeEach } from 'vitest';

const HOLDER = '0x0000000000000000000000000000000000000001';
const OTHER = '0x0000000000000000000000000000000000000002';
const SHAPE_BOOA = '0x00000000000000000000000000000000000000a1';
const HELPER = '0x00000000000000000000000000000000000000b1';
const ZERO = '0x0000000000000000000000000000000000000000';

type Log = { address: string; blockNumber: bigint; args: Record<string, unknown> };
const logs: Log[] = [
  { address: HELPER, blockNumber: BigInt(500), args: { holder: HOLDER, tokenId: BigInt(5) } },
  { address: SHAPE_BOOA, blockNumber: BigInt(15_000), args: { from: HOLDER, to: ZERO, tokenId: BigInt(9) } },
  { address: SHAPE_BOOA, blockNumber: BigInt(16_000), args: { from: HOLDER, to: OTHER, tokenId: BigInt(11) } },
  { address: HELPER, blockNumber: BigInt(21_000), args: { holder: OTHER, tokenId: BigInt(12) } },
];

let latest = BigInt(25_000);
let failFrom: bigint | null = null;
const getLogs = vi.fn(async ({ address, fromBlock, toBlock }: { address: string; fromBlock: bigint; toBlock: bigint }) => {
  if (failFrom !== null && fromBlock === failFrom) throw new Error('rpc');
  return logs.filter((l) => l.address === address && l.blockNumber >= fromBlock && l.blockNumber <= toBlock);
});

vi.mock('viem', async (orig) => ({
  ...(await orig<typeof import('viem')>()),
  createPublicClient: () => ({
    getBlockNumber: async () => latest,
    getLogs,
    readContract: async () => false,
    multicall: async ({ contracts }: { contracts: unknown[] }) => contracts.map(() => false),
  }),
}));

const store = new Map<string, unknown>();
let redisDown = false;
vi.mock('@/lib/server/redis', () => ({
  getRedis: () => ({
    get: async (k: string) => {
      if (redisDown) throw new Error('redis down');
      return store.get(k) ?? null;
    },
    mget: async (...keys: string[]) => {
      if (redisDown) throw new Error('redis down');
      return keys.map((k) => store.get(k) ?? null);
    },
    set: async (k: string, v: unknown) => { store.set(k, JSON.parse(JSON.stringify(v))); return 'OK'; },
    del: async (k: string) => (store.delete(k) ? 1 : 0),
  }),
}));

const INDEX = 'migration:burns:index:v2';
const cursor = () => (store.get(INDEX) as { cursor: number }).cursor;
const burnBlock = (tokenId: number) =>
  (store.get(INDEX) as { burns: { tokenId: number; block: number }[] }).burns.find((b) => b.tokenId === tokenId)?.block;

async function pending() {
  const { findBurnedUnclaimed } = await import('@/lib/server/migration');
  return findBurnedUnclaimed(HOLDER);
}

describe('findBurnedUnclaimed', () => {
  beforeEach(() => {
    vi.resetModules();
    store.clear();
    getLogs.mockClear();
    latest = BigInt(25_000);
    failFrom = null;
    redisDown = false;
    vi.useFakeTimers({ toFake: ['Date'] });
    process.env.NEXT_PUBLIC_BOOA_V2_ADDRESS = SHAPE_BOOA;
    process.env.NEXT_PUBLIC_BOOA_BURN_HELPER_ADDRESS = HELPER;
    process.env.MIGRATION_BURN_FLOOR_BLOCK = '0';
  });

  it('finds direct burns as well as BurnHelper burns, and ignores sales', async () => {
    expect(await pending()).toEqual({ tokenIds: [5, 9], complete: true });
  });

  it('reports a failed page as incomplete and picks it up on the next call', async () => {
    failFrom = BigInt(10_000);
    expect(await pending()).toEqual({ tokenIds: [5], complete: false });
    failFrom = null;
    expect(await pending()).toEqual({ tokenIds: [5, 9], complete: true });
  });

  it('only scans recent blocks once the index has caught up', async () => {
    await pending();
    getLogs.mockClear();
    latest = BigInt(25_100);
    vi.setSystemTime(Date.now() + 16_000);
    await pending();
    expect(getLogs.mock.calls.every(([q]) => q.fromBlock > BigInt(25_000 - 3_601))).toBe(true);
    expect(getLogs).toHaveBeenCalledTimes(2);
  });

  it('serves the stored index without touching the chain inside the fresh window', async () => {
    await pending();
    getLogs.mockClear();
    latest = BigInt(25_100);
    expect(await pending()).toEqual({ tokenIds: [5, 9], complete: true });
    expect(getLogs).not.toHaveBeenCalled();
  });

  it('follows a burn that a reorg moved to another recent block', async () => {
    const moved = logs.find((l) => l.args.tokenId === BigInt(9))!;
    try {
      latest = BigInt(26_000);
      moved.blockNumber = BigInt(24_000);
      await pending();
      expect(burnBlock(9)).toBe(24_000);
      moved.blockNumber = BigInt(24_700);
      vi.setSystemTime(Date.now() + 16_000);
      await pending();
      expect(burnBlock(9)).toBe(24_700);
    } finally {
      moved.blockNumber = BigInt(15_000);
    }
  });

  it('does not move its cursor back when a scan fails', async () => {
    await pending();
    const before = cursor();
    failFrom = BigInt(25_000 - 3_600 + 1);
    latest = BigInt(25_050);
    vi.setSystemTime(Date.now() + 16_000);
    expect((await pending()).complete).toBe(false);
    expect(cursor()).toBe(before);
  });

  it('concludes nothing, and keeps the index, when the chain head reads far behind the stored cursor', async () => {
    await pending();
    const before = JSON.stringify(store.get(INDEX));
    latest = BigInt(1_000);
    vi.setSystemTime(Date.now() + 16_000);
    await expect(pending()).rejects.toThrow();
    expect(JSON.stringify(store.get(INDEX))).toBe(before);
  });

  it('keeps the index when the chain head reads a block behind the stored cursor', async () => {
    await pending();
    getLogs.mockClear();
    latest = BigInt(24_999);
    vi.setSystemTime(Date.now() + 16_000);
    expect(await pending()).toEqual({ tokenIds: [5, 9], complete: true });
    expect(cursor()).toBe(25_000);
    expect(getLogs).toHaveBeenCalledTimes(2);
    expect(getLogs.mock.calls.every(([q]) => q.fromBlock > BigInt(25_000 - 3_601))).toBe(true);
  });

  it('reads everything again from the floor when asked to, keeping what it knows', async () => {
    await pending();
    const holed = store.get(INDEX) as { burns: { tokenId: number }[] };
    holed.burns = holed.burns.filter((b) => b.tokenId !== 9);
    store.set(INDEX, holed);
    store.set('migration:burns:rescan', { at: Date.now() });
    getLogs.mockClear();
    expect(await pending()).toEqual({ tokenIds: [5, 9], complete: true });
    expect(getLogs.mock.calls.some(([q]) => q.fromBlock === BigInt(0))).toBe(true);

    getLogs.mockClear();
    vi.setSystemTime(Date.now() + 16_000);
    await pending();
    expect(getLogs.mock.calls.every(([q]) => q.fromBlock > BigInt(25_000 - 3_601))).toBe(true);
  });

  it('starts the floor scan again when an older write lands on top of it', async () => {
    await pending();
    const before = JSON.parse(JSON.stringify(store.get(INDEX)));
    store.set('migration:burns:rescan', { at: Date.now() });
    vi.setSystemTime(Date.now() + 16_000);
    await pending();
    store.set(INDEX, before);
    getLogs.mockClear();
    vi.setSystemTime(Date.now() + 16_000);
    await pending();
    expect(getLogs.mock.calls.some(([q]) => q.fromBlock === BigInt(0))).toBe(true);
  });

  it('credits a helper burn to the holder, never to the helper', async () => {
    logs.push({ address: SHAPE_BOOA, blockNumber: BigInt(500), args: { from: HELPER, to: ZERO, tokenId: BigInt(5) } });
    try {
      await pending();
      const index = store.get(INDEX) as { burns: { tokenId: number; holder: string }[] };
      expect(index.burns.filter((b) => b.tokenId === 5).map((b) => b.holder)).toEqual([HOLDER]);
    } finally {
      logs.pop();
    }
  });

  it('fails without rescanning from the floor when the stored index cannot be read', async () => {
    await pending();
    getLogs.mockClear();
    redisDown = true;
    await expect(pending()).rejects.toThrow();
    expect(getLogs).not.toHaveBeenCalled();
  });
});
