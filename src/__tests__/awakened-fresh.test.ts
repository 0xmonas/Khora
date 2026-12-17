import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

const scanAwakenings = vi.fn(async (..._args: unknown[]) => []);
vi.mock('@/lib/server/awakened', async (orig) => ({
  ...(await orig<typeof import('@/lib/server/awakened')>()),
  scanAwakenings: (...args: unknown[]) => scanAwakenings(...args),
}));

const store = new Map<string, { v: unknown; until: number }>();
let redisDown = false;
const live = (k: string) => {
  const e = store.get(k);
  if (e && e.until <= Date.now()) store.delete(k);
  return store.get(k);
};
vi.mock('@/lib/server/redis', () => ({
  getRedis: () => ({
    get: async (k: string) => {
      if (redisDown) throw new Error('redis down');
      return live(k)?.v ?? null;
    },
    set: async (k: string, v: unknown, opts?: { nx?: boolean; ex?: number }) => {
      if (redisDown) throw new Error('redis down');
      if (opts?.nx && live(k)) return null;
      store.set(k, { v, until: opts?.ex ? Date.now() + opts.ex * 1000 : Infinity });
      return 'OK';
    },
    incr: async (k: string) => {
      if (redisDown) throw new Error('redis down');
      const n = Number(live(k)?.v ?? 0) + 1;
      store.set(k, { v: n, until: live(k)?.until ?? Infinity });
      return n;
    },
    del: async (k: string) => (store.delete(k) ? 1 : 0),
    expire: async (k: string, s: number) => {
      const e = live(k);
      if (e) e.until = Date.now() + s * 1000;
      return 1;
    },
  }),
}));
vi.mock('@/lib/ratelimit', () => ({
  getIP: (req: Request) => req.headers.get('x-forwarded-for') ?? '127.0.0.1',
}));

async function get(query: string, ip = '10.0.0.1') {
  const { GET } = await import('@/app/api/awakened/route');
  return GET(new NextRequest(`http://localhost:3000/api/awakened${query}`, { headers: { 'x-forwarded-for': ip } }));
}
const freshScans = () => scanAwakenings.mock.calls.filter((c) => c[1] === true).length;
const wait = (seconds: number) => vi.setSystemTime(Date.now() + seconds * 1000);

describe('/api/awakened fresh scans', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    store.clear();
    redisDown = false;
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-16T12:00:10Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('runs a fresh scan when asked', async () => {
    const res = await get('?chainId=1&fresh=1');
    expect(res.status).toBe(200);
    expect(scanAwakenings).toHaveBeenCalledWith(1, true);
  });

  it('serves one IP\'s repeated fresh requests from the cache', async () => {
    await get('?chainId=1&fresh=1');
    for (let i = 0; i < 20; i++) expect((await get('?chainId=1&fresh=1')).status).toBe(200);
    expect(scanAwakenings).toHaveBeenCalledTimes(1);
  });

  it('lets one IP scan again after its own wait', async () => {
    await get('?chainId=1&fresh=1');
    wait(19);
    await get('?chainId=1&fresh=1');
    expect(freshScans()).toBe(1);
    wait(2);
    await get('?chainId=1&fresh=1');
    expect(freshScans()).toBe(2);
  });

  it('does not let one IP that keeps asking take every fresh scan', async () => {
    for (let s = 0; s < 49; s++) {
      await get('?chainId=1&fresh=1', '10.0.0.9');
      wait(1);
    }
    expect(freshScans()).toBe(3);
    wait(2);
    await get('?chainId=1&fresh=1', '10.0.0.2');
    expect(freshScans()).toBe(4);
  });

  it('runs one fresh scan per chain every 10 seconds, however many IPs ask', async () => {
    for (let i = 0; i < 50; i++) expect((await get('?chainId=1&fresh=1', `10.1.0.${i}`)).status).toBe(200);
    expect(freshScans()).toBe(1);
    wait(11);
    await get('?chainId=1&fresh=1', '10.2.0.1');
    expect(freshScans()).toBe(2);
  });

  it('counts each chain on its own', async () => {
    await get('?chainId=1&fresh=1');
    await get('?chainId=8453&fresh=1');
    expect(freshScans()).toBe(2);
  });

  it('does not run a fresh scan when the cooldown cannot be checked', async () => {
    redisDown = true;
    await get('?chainId=1&fresh=1');
    expect(scanAwakenings).not.toHaveBeenCalledWith(1, true);
  });
});
