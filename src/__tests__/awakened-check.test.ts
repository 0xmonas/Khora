import { describe, it, expect, vi, beforeEach } from 'vitest';

const HOLDER = '0x00000000000000000000000000000000000000a1';
const DEPLOY = 25_555_954;

type Log = { blockNumber: bigint; logIndex: number; transactionHash: string; args: Record<string, unknown> };
let bound: Log[] = [];
let latest = BigInt(DEPLOY + 20_000);
let failLogs = false;
let msPerLogRead = 0;
let hideFrom: bigint | null = null;
const getLogs = vi.fn(async (q: { fromBlock: bigint; toBlock: bigint; events?: unknown[] }) => {
  if (failLogs) throw new Error('rpc');
  if (msPerLogRead) vi.setSystemTime(Date.now() + msPerLogRead);
  if (q.events) return [];
  return bound.filter((l) => l.blockNumber >= q.fromBlock && l.blockNumber <= q.toBlock && (hideFrom === null || l.blockNumber < hideFrom));
});
const getBlockNumber = vi.fn(async () => latest);

vi.mock('viem', async (orig) => ({
  ...(await orig<typeof import('viem')>()),
  createPublicClient: () => ({ getBlockNumber, getLogs, getBlock: async () => ({ timestamp: BigInt(1_784_000_000) }) }),
}));

const store = new Map<string, { v: unknown; until: number }>();
let redisDown = false;
const live = (k: string) => {
  const e = store.get(k);
  if (e && e.until <= Date.now()) store.delete(k);
  return store.get(k);
};
const copy = (v: unknown) => JSON.parse(JSON.stringify(v));
const reads: string[] = [];
vi.mock('@/lib/server/redis', () => ({
  getRedis: () => ({
    get: async (k: string) => {
      reads.push(k);
      if (redisDown) throw new Error('redis down');
      return live(k) ? copy(live(k)!.v) : null;
    },
    mget: async (...ks: string[]) => {
      if (redisDown) throw new Error('redis down');
      return ks.map((k) => (live(k) ? copy(live(k)!.v) : null));
    },
    set: async (k: string, v: unknown, o?: { nx?: boolean; ex?: number }) => {
      if (redisDown) throw new Error('redis down');
      if (o?.nx && live(k)) return null;
      store.set(k, { v: copy(v), until: o?.ex ? Date.now() + o.ex * 1000 : Infinity });
      return 'OK';
    },
    incr: async (k: string) => {
      const n = Number(live(k)?.v ?? 0) + 1;
      store.set(k, { v: n, until: live(k)?.until ?? Infinity });
      return n;
    },
    expire: async (k: string, sec: number) => {
      const e = live(k);
      if (e) e.until = Date.now() + sec * 1000;
      return 1;
    },
    hget: async (k: string, field: string) => {
      if (redisDown) throw new Error('redis down');
      const h = live(k)?.v as Record<string, unknown> | undefined;
      return h && field in h ? h[field] : null;
    },
    del: async (k: string) => (store.delete(k) ? 1 : 0),
    hset: async (k: string, fields: Record<string, unknown>) => {
      const h = (live(k)?.v as Record<string, unknown> | undefined) ?? {};
      store.set(k, { v: { ...h, ...copy(fields) }, until: Infinity });
      return Object.keys(fields).length;
    },
  }),
}));

const awakening = (tokenId: number, agentId: number, block: number): Log => ({
  blockNumber: BigInt(block), logIndex: 0, transactionHash: '0x',
  args: { agentId: BigInt(agentId), tokenId: BigInt(tokenId), registeredBy: HOLDER },
});
const later = (seconds: number) => vi.setSystemTime(Date.now() + seconds * 1000);

let ipSeq = 0;
async function check(tokenId: number, ip = `10.0.0.${++ipSeq}`) {
  const { checkAwakened } = await import('@/lib/server/awakened');
  return checkAwakened(tokenId, ip);
}

describe('checkAwakened', () => {
  beforeEach(() => {
    vi.resetModules();
    store.clear();
    getLogs.mockClear();
    getBlockNumber.mockClear();
    redisDown = false;
    failLogs = false;
    msPerLogRead = 0;
    hideFrom = null;
    reads.length = 0;
    latest = BigInt(DEPLOY + 20_000);
    bound = [awakening(5, 100, DEPLOY + 10)];
    vi.useFakeTimers({ toFake: ['Date'] });
  });

  it('answers with the agent of an awakened BOOA', async () => {
    expect(await check(5)).toEqual({ agentId: 100 });
  });

  it('answers that a BOOA is not awakened', async () => {
    expect(await check(6)).toEqual({ agentId: null });
  });

  it('sees an awakening mined seconds ago that the stored list does not have yet', async () => {
    const { scanAwakenings } = await import('@/lib/server/awakened');
    await scanAwakenings(1);
    latest += BigInt(3);
    bound.push(awakening(6, 101, Number(latest)));
    later(11);
    expect(await check(6)).toEqual({ agentId: 101 });
  });

  it('reuses a check that reached the chain head within the last few seconds', async () => {
    await check(5);
    getLogs.mockClear();
    getBlockNumber.mockClear();
    later(5);
    expect(await check(6)).toEqual({ agentId: null });
    expect(getLogs).not.toHaveBeenCalled();
    expect(getBlockNumber).not.toHaveBeenCalled();
  });

  it('runs one scan for many checks that arrive together', async () => {
    await check(5);
    later(11);
    getBlockNumber.mockClear();
    const answers = await Promise.all(Array.from({ length: 20 }, () => check(6)));
    expect(getBlockNumber).toHaveBeenCalledTimes(1);
    expect(answers.filter((a) => a?.agentId === null)).toHaveLength(1);
    expect(answers.filter((a) => a === null)).toHaveLength(19);
    expect(await check(6)).toEqual({ agentId: null });
  });

  it('lets one IP start a new scan only every 20 seconds', async () => {
    await check(5, '10.9.9.9');
    getBlockNumber.mockClear();
    for (let s = 0; s < 60; s += 11) {
      later(11);
      await check(6, '10.9.9.9');
    }
    expect(getBlockNumber.mock.calls.length).toBeLessThanOrEqual(3);
  });

  it('is answered from a fresh scan /api/awakened ran, so those requests cannot starve it', async () => {
    const { claimFreshScan, scanAwakenings } = await import('@/lib/server/awakened');
    latest += BigInt(2);
    bound.push(awakening(6, 101, Number(latest)));
    expect(await claimFreshScan(1, '10.7.0.1')).toBe(true);
    await scanAwakenings(1, true);
    getBlockNumber.mockClear();
    later(3);
    expect(await check(6)).toEqual({ agentId: 101 });
    expect(await check(7)).toEqual({ agentId: null });
    expect(getBlockNumber).not.toHaveBeenCalled();
  });

  it('does not spend an IP\'s turn when another request holds the scan', async () => {
    await check(5);
    later(11);
    store.set('awakened:scan:lock:1', { v: 1, until: Date.now() + 2_000 });
    expect(await check(6, '10.6.0.1')).toBeNull();
    later(3);
    expect(await check(6, '10.6.0.1')).toEqual({ agentId: null });
  });

  it('answers "not known yet" when its own scan took longer than the freshness window', async () => {
    await check(5);
    later(11);
    msPerLogRead = 6_000;
    expect(await check(6)).toBeNull();
    msPerLogRead = 0;
    expect(await check(6)).toEqual({ agentId: null });
  });

  it('counts an answer\'s age from when the chain head was read, not from when the scan ended', async () => {
    await check(5);
    later(11);
    msPerLogRead = 4_500;
    expect(await check(6)).toEqual({ agentId: null });
    msPerLogRead = 0;
    later(2);
    bound.push(awakening(6, 101, Number(latest) + 1));
    latest += BigInt(1);
    expect(await check(6)).toEqual({ agentId: 101 });
  });

  it('keeps an awakening once seen, whatever a later scan writes', async () => {
    latest += BigInt(2);
    bound.push(awakening(6, 101, Number(latest)));
    expect(await check(6)).toEqual({ agentId: 101 });
    latest += BigInt(50);
    const index = store.get('awakened:index:v3:1')!.v as { agents: { tokenId: number }[]; cursor: number };
    index.agents = index.agents.filter((a) => a.tokenId !== 6);
    index.cursor = Number(latest);
    store.set('awakened:index:v3:1', { v: index, until: Infinity });
    later(11);
    expect(await check(6)).toEqual({ agentId: 101 });
    later(11);
    expect(await check(6)).toEqual({ agentId: 101 });
  });

  it('reads again the last blocks, so an awakening a lagging node missed is found', async () => {
    await check(5);
    later(11);
    latest += BigInt(3);
    bound.push(awakening(6, 101, Number(latest)));
    hideFrom = latest;
    expect(await check(6)).toEqual({ agentId: null });
    hideFrom = null;
    later(21);
    latest += BigInt(1);
    expect(await check(6)).toEqual({ agentId: 101 });
  });

  it('keeps the answers it reuses small', async () => {
    bound = Array.from({ length: 300 }, (_, i) => awakening(i, 1000 + i, DEPLOY + 10 + i));
    await check(5);
    later(5);
    reads.length = 0;
    expect(await check(6)).toEqual({ agentId: 1006 });
    expect(reads).toEqual(['awakened:check:1']);
  });

  it('says "not known yet", never "not awakened", while another request holds the scan', async () => {
    await check(5);
    later(11);
    store.set('awakened:scan:lock:1', { v: 1, until: Date.now() + 10_000 });
    expect(await check(6)).toBeNull();
  });

  it('says "not known yet" when the scan could not reach the chain head', async () => {
    await check(5);
    later(11);
    failLogs = true;
    latest += BigInt(50);
    expect(await check(6)).toBeNull();
  });


  it('fails when Redis cannot be read, instead of guessing', async () => {
    redisDown = true;
    await expect(check(6)).rejects.toThrow();
  });
});
