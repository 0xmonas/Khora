import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const store = vi.hoisted(() => ({ counts: new Map<string, number>(), down: false }));
const add = (k: string, n: number) => { const v = (store.counts.get(k) ?? 0) + n; store.counts.set(k, v); return v; };
vi.mock('@/lib/server/redis', () => ({
  getRedis: () => ({
    pipeline: () => {
      const todo: (() => number)[] = [];
      const p = {
        incrby: (k: string, n: number) => { todo.push(() => add(k, n)); return p; },
        expire: () => { todo.push(() => 1); return p; },
        exec: async () => { if (store.down) throw new Error('down'); return todo.map((f) => f()); },
      };
      return p;
    },
  }),
}));
const chain = vi.hoisted(() => ({ readContract: vi.fn() }));
vi.mock('@/lib/server/chain-clients', () => ({ chainClient: () => chain }));

const NFT = '0x9eb6e2025b64f340691e424b7fe7022ffde12438';
const PATHS = {
  'nft-image': `chain=mainnet&contract=${NFT}&tokenId=1`,
  'nft-token': `chain=mainnet&contract=${NFT}&tokenId=1`,
  'agent-binding': 'chain=mainnet&agentId=1',
};
const routes = {
  'nft-image': () => import('@/app/api/nft-image/route'),
  'nft-token': () => import('@/app/api/nft-token/route'),
  'agent-binding': () => import('@/app/api/agent-binding/route'),
};
const get = async (name: keyof typeof PATHS, ip = '1.1.1.1') =>
  (await routes[name]()).GET(new NextRequest(`http://x/api/${name}?${PATHS[name]}`, { headers: { 'x-forwarded-for': ip, 'x-real-ip': ip } }));

describe('open chain reads stay under a daily ceiling', () => {
  beforeEach(() => { store.counts.clear(); store.down = false; chain.readContract.mockReset().mockResolvedValue('ipfs://x'); });

  for (const name of Object.keys(PATHS) as (keyof typeof PATHS)[]) {
    it(`${name} stops one visitor, then the site, and never reads without a counter`, async () => {
      await get(name);
      const keys = [...store.counts.keys()];
      expect(keys).toHaveLength(2);
      const mine = keys.find((k) => k.endsWith('1.1.1.1'))!;
      const site = keys.find((k) => k !== mine)!;

      chain.readContract.mockClear();
      store.counts.set(mine, 1_000);
      expect((await get(name)).status).toBe(503);
      expect((await get(name, '2.2.2.2')).status).not.toBe(503);

      chain.readContract.mockClear();
      store.counts.set(site, 10_000);
      expect((await get(name, '3.3.3.3')).status).toBe(503);
      store.counts.clear();
      store.down = true;
      expect((await get(name)).status).toBe(503);
      expect(chain.readContract).not.toHaveBeenCalled();
    });
  }
});
