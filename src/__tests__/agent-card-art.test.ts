import { describe, it, expect, vi, beforeEach } from 'vitest';

const CONTRACT = '0x00000000000000000000000000000000000000aa';
const IP = '203.0.113.7';
const DAY = new Date().toISOString().slice(0, 10);
const CALLS = `agent-card:art:calls:${DAY}`;
const SENT = `agent-card:art:sent:${DAY}`;
const callsOf = (ip: string) => `agent-card:art:calls:${DAY}:${ip}`;
const kept = (id: string) => `agent-card:art:base:${CONTRACT}:${id}`;

const picture = (size = 100) => `data:image/svg+xml;base64,${'A'.repeat(size)}`;
const carrying = (image: string) => `data:application/json;base64,${Buffer.from(JSON.stringify({ image })).toString('base64')}`;

let tokens: Record<string, string> = {};
let rpcDown = false;
const multicall = vi.fn(async ({ contracts }: { contracts: { args: readonly [bigint] }[] }) => {
  if (rpcDown) throw new Error('rpc down');
  return contracts.map(({ args }) => {
    const uri = tokens[String(args[0])];
    return uri ? { status: 'success', result: uri } : { status: 'failure', error: new Error('revert') };
  });
});
vi.mock('viem', async (orig) => ({ ...(await orig<typeof import('viem')>()), createPublicClient: () => ({ multicall }), http: () => ({}) }));
vi.mock('react', async (orig) => ({ ...(await orig<typeof import('react')>()), cache: (fn: unknown) => fn }));
vi.mock('next/cache', () => ({ unstable_cache: (fn: unknown) => fn }));
vi.mock('sharp', () => ({ default: () => ({}) }));
vi.mock('@/lib/server/booa', () => ({ getBooaCurrent: async () => ({ attributes: [] }), isTokenId: () => true, readArt: async () => ({ svg: '' }) }));
vi.mock('@/utils/agent-score', () => ({ fetch8004ScanScore: async () => null }));

const store = new Map<string, unknown>();
const asked: string[][] = [];
const add = (k: string, n: number) => { const v = Number(store.get(k) ?? 0) + n; store.set(k, v); return v; };
vi.mock('@/lib/server/redis', () => ({
  getRedis: () => ({
    get: async (k: string) => store.get(k) ?? null,
    mget: async (...keys: string[]) => { asked.push(keys); return keys.map((k) => store.get(k) ?? null); },
    set: async (k: string, v: unknown) => { store.set(k, v); return 'OK'; },
    incrby: async (k: string, n: number) => add(k, n),
    expire: async () => 1,
    pipeline: () => {
      const todo: (() => unknown)[] = [];
      const p = {
        set: (k: string, v: unknown) => { todo.push(() => { store.set(k, v); return 'OK'; }); return p; },
        incrby: (k: string, n: number) => { todo.push(() => add(k, n)); return p; },
        expire: () => { todo.push(() => 1); return p; },
        exec: async () => todo.map((run) => run()),
      };
      return p;
    },
  }),
}));

async function art(ids: string[], ip = IP) {
  const { liveArtBatch } = await import('@/lib/server/agent-card');
  return liveArtBatch('base', CONTRACT, ids, ip);
}

describe('pictures for a page of the Agent Cards list', () => {
  beforeEach(() => {
    vi.resetModules();
    store.clear();
    asked.length = 0;
    multicall.mockClear();
    tokens = {};
    rpcDown = false;
    process.env.ALCHEMY_API_KEY = 'test';
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ items: [{ chain: 'base', address: CONTRACT, registered: 3, name: 'Listed' }] }), { status: 200 })));
  });

  it('reads a token the list has not seen and keeps its picture', async () => {
    tokens = { 1: carrying(picture()) };
    expect(await art(['1'])).toEqual({ 1: picture() });
    expect(await art(['1'])).toEqual({ 1: picture() });
    expect(multicall).toHaveBeenCalledTimes(1);
  });

  it('remembers a token that does not exist and does not read it again', async () => {
    expect(await art(['5'])).toEqual({});
    expect(await art(['5'])).toEqual({});
    expect(multicall).toHaveBeenCalledTimes(1);
  });

  it('does not take a chain that did not answer for a token without a picture', async () => {
    rpcDown = true;
    expect(await art(['5'])).toEqual({});
    rpcDown = false;
    tokens = { 5: carrying(picture()) };
    expect(await art(['5'])).toEqual({ 5: picture() });
  });

  it('counts the calls it makes, not the tokens it asks for', async () => {
    await art(Array.from({ length: 48 }, (_, i) => String(i)));
    expect(multicall).toHaveBeenCalledTimes(3);
    expect(store.get(CALLS)).toBe(3);
    expect(store.get(callsOf(IP))).toBe(3);
  });

  it('stops reading the chain once the site has made its calls for the day', async () => {
    store.set(CALLS, 3000);
    tokens = { 1: carrying(picture()) };
    expect(await art(['1'])).toEqual({});
    expect(multicall).not.toHaveBeenCalled();
  });

  it('stops reading for one caller long before the site runs out, and goes on for the others', async () => {
    store.set(callsOf(IP), 300);
    tokens = { 1: carrying(picture()) };
    expect(await art(['1'])).toEqual({});
    expect(multicall).not.toHaveBeenCalled();
    expect(await art(['1'], '198.51.100.9')).toEqual({ 1: picture() });
  });

  it('leaves a picture too heavy for a list to the copy the list already has', async () => {
    tokens = { 1: carrying(picture(40_000)), 2: carrying(picture(1_000)) };
    expect(await art(['1', '2'])).toEqual({ 2: picture(1_000) });
  });

  it('adds what it sends to the count for the day', async () => {
    store.set(kept('1'), picture(500));
    await art(['1']);
    expect(store.get(SENT)).toBe(picture(500).length);
  });

  it('stops answering once the day\'s pictures have been sent, without reading them', async () => {
    store.set(SENT, 2_000_000_001);
    store.set(kept('1'), picture(500));
    expect(await art(['1'])).toEqual({});
    expect(asked.flat()).not.toContain(kept('1'));
  });
});
