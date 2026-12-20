import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const IP = '203.0.113.7';
const DAY = new Date().toISOString().slice(0, 10);
const ANSWER = 'booa:v1:rewind:7';
const LOCK = 'booa:v1:rewind:7:lock';
const BUILT = `booa:v1:rewind:built:${DAY}`;
const builtBy = (ip: string) => `booa:v1:rewind:built:${DAY}:${ip}`;

const svg = (body = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -0.5 64 64" shape-rendering="crispEdges"><rect fill="#000000" y="-0.5" width="64" height="65"/>${body}</svg>`;

let historyFails = false;
const artHistory = vi.fn(async () => {
  if (historyFails) throw new Error('etherscan down');
  return { changes: [{ part: 'paint', action: 'set', block: 10, at: 10_000, tx: '0xa' }], complete: true };
});
vi.mock('@/lib/server/art-history', () => ({ artHistory }));
vi.mock('@/lib/server/booa', () => ({
  readArt: async () => ({ svg: svg() }),
  readArtAt: async () => ({ svg: svg('<path stroke="#ffffff" d="M0 0h3"/>') }),
}));

const store = new Map<string, unknown>();
const add = (k: string) => { const v = Number(store.get(k) ?? 0) + 1; store.set(k, v); return v; };
vi.mock('@/lib/server/redis', () => ({
  getRedis: () => ({
    get: async (k: string) => (store.has(k) ? JSON.parse(JSON.stringify(store.get(k))) : null),
    set: async (k: string, v: unknown, o?: { nx?: boolean }) => {
      if (o?.nx && store.has(k)) return null;
      store.set(k, JSON.parse(JSON.stringify(v)));
      return 'OK';
    },
    del: async (k: string) => (store.delete(k) ? 1 : 0),
    incr: async (k: string) => add(k),
    expire: async () => 1,
    pipeline: () => {
      const todo: (() => unknown)[] = [];
      const p = {
        incr: (k: string) => { todo.push(() => add(k)); return p; },
        expire: () => { todo.push(() => 1); return p; },
        exec: async () => todo.map((run) => run()),
      };
      return p;
    },
  }),
}));

async function rewind(ip = IP) {
  const mod = await import('@/lib/server/rewind');
  return mod.rewind(7, ip);
}

describe('building a Rewind', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    store.clear();
    artHistory.mockClear();
    historyFails = false;
  });
  afterEach(() => { vi.useRealTimers(); });

  it('builds it from the chain, keeps it, and answers from what it kept', async () => {
    const first = await rewind();
    expect(first.steps.map((s) => s.kind)).toEqual(['original', 'paint']);
    expect(await rewind()).toEqual(first);
    expect(artHistory).toHaveBeenCalledTimes(1);
    expect(store.get(BUILT)).toBe(1);
  });

  it('builds once when two ask for the same BOOA at the same moment', async () => {
    const both = Promise.all([rewind(), rewind()]);
    await vi.advanceTimersByTimeAsync(2_000);
    const [a, b] = await both;
    expect(b).toEqual(a);
    expect(artHistory).toHaveBeenCalledTimes(1);
    expect(store.get(BUILT)).toBe(1);
  });

  it('gives up, without building, when another build never lands', async () => {
    store.set(LOCK, 1);
    const waiting = rewind();
    const failed = expect(waiting).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(60_000);
    await failed;
    expect(artHistory).not.toHaveBeenCalled();
  });

  it('lets the next request build after a build that failed', async () => {
    historyFails = true;
    await expect(rewind()).rejects.toThrow();
    expect(store.has(LOCK)).toBe(false);
    historyFails = false;
    expect((await rewind()).steps).toHaveLength(2);
  });

  it('stops building for one caller long before the site runs out, and goes on for the others', async () => {
    store.set(builtBy(IP), 200);
    await expect(rewind()).rejects.toThrow();
    expect(artHistory).not.toHaveBeenCalled();
    expect(store.has(LOCK)).toBe(false);
    expect((await rewind('198.51.100.9')).steps).toHaveLength(2);
  });

  it('stops building once the site has made its builds for the day', async () => {
    store.set(BUILT, 15_000);
    await expect(rewind()).rejects.toThrow();
    expect(artHistory).not.toHaveBeenCalled();
  });

  it('still answers from what it kept when the day is used up', async () => {
    store.set(BUILT, 15_000);
    store.set(ANSWER, { complete: true, steps: [] });
    expect(await rewind()).toEqual({ complete: true, steps: [] });
  });
});
