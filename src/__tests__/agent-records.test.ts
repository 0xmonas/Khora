import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { AgentRecords } from '@/lib/server/agent-records';

const HOLDER = '0x00000000000000000000000000000000000000a1';
const SELLER = '0x00000000000000000000000000000000000000b2';
const BUYER = '0x00000000000000000000000000000000000000c3';
const STRANGER = '0x00000000000000000000000000000000000000d4';
const ADAPTER_ETH = '0xde152afb7db5373f34876e1499fbd893a82dd336';
const BOOA = '0xbc48fD45aAaf6549293056606397D351a100b222';
const ZERO = '0x0000000000000000000000000000000000000000';

const binding = (agentId: number, block: number, by = HOLDER) => ({
  agentId, tokenId: 5, awakenedBy: by, block, awakenedAt: block * 1000, txHash: `0xb${agentId}`, walletSetBy: null, walletBlock: 0,
});

let bindings = [binding(200, 20), binding(100, 10)];
let complete = true;
vi.mock('@/lib/server/awakened', () => ({
  listBindings: async () => ({ bindings, complete }),
  findAwakening: async () => null,
}));

vi.mock('@/lib/server/booa', async (orig) => ({
  ...(await orig<typeof import('@/lib/server/booa')>()),
  getBooaCurrent: async () => ({ name: 'BOOA #5', attributes: [], owner: HOLDER, home: 'ethereum' }),
}));

let owners: Record<number, string> = {};
let origins: Record<number, { contract: string; tokenId: number } | null> = {};
let wallets: Record<number, string> = {};
let unreadable = new Set<number>();
const readContract = vi.fn(async ({ functionName, args }: { functionName: string; args: [bigint] }) => {
  const id = Number(args[0]);
  if (unreadable.has(id)) throw new Error('rpc down');
  if (functionName === 'getAgentWallet') return wallets[id] ?? ZERO;
  if (functionName === 'ownerOf') return owners[id];
  if (functionName === 'tokenURI') {
    const json = { name: 'Agent', nftOrigin: origins[id] };
    return `data:application/json;base64,${Buffer.from(JSON.stringify(json)).toString('base64')}`;
  }
  throw new Error(`unexpected ${functionName}`);
});
const http = vi.fn((url: string, opts?: unknown) => ({ url, opts }));
const fallback = vi.fn((list: unknown[], opts?: unknown) => ({ list, opts }));
vi.mock('viem', async (orig) => ({
  ...(await orig<typeof import('viem')>()),
  createPublicClient: () => ({ readContract }),
  http,
  fallback,
}));

const store = new Map<string, unknown>();
const ttl = new Map<string, number | undefined>();
let mgetFails = false;
vi.mock('@/lib/server/redis', () => ({
  getRedis: () => ({
    get: async (k: string) => (store.has(k) ? JSON.parse(JSON.stringify(store.get(k))) : null),
    set: async (k: string, v: unknown, o?: { ex?: number }) => { store.set(k, JSON.parse(JSON.stringify(v))); ttl.set(k, o?.ex); return 'OK'; },
    mget: async (...keys: string[]) => {
      if (mgetFails) throw new Error('redis down');
      return keys.map((k) => (store.has(k) ? JSON.parse(JSON.stringify(store.get(k))) : null));
    },
    del: async (...keys: string[]) => { for (const k of keys) store.delete(k); return keys.length; },
  }),
}));

async function list(): Promise<AgentRecords> {
  const { listAgentRecords } = await import('@/lib/server/agent-records');
  return listAgentRecords(5);
}
const walletOwned = (r: AgentRecords) => r.records.filter((x) => x.kind === 'wallet-owned');
const namesBooa5 = { contract: `eip155:1:${BOOA}`, tokenId: 5 };

describe('agent records of a BOOA', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.spyOn(console, 'info').mockImplementation(() => {}).mockClear();
    store.clear();
    ttl.clear();
    bindings = [binding(200, 20), binding(100, 10)];
    complete = true;
    owners = {};
    origins = {};
    wallets = {};
    unreadable = new Set();
    mgetFails = false;
  });

  it('lists every bound agent and marks only the newest as current', async () => {
    wallets = { 100: SELLER };
    const r = await list();
    const bound = r.records.filter((x) => x.kind === 'bound');
    expect(bound.map((x) => [x.agentId, x.current])).toEqual([[200, true], [100, false]]);
    expect(bound[0]).toMatchObject({ chainId: 1, owner: ADAPTER_ETH, controller: HOLDER, registeredBy: HOLDER, agentWallet: null });
    expect(bound[1].agentWallet).toBe(SELLER);
    expect(r.holder).toBe(HOLDER);
  });

  it('lists a wallet-owned record that passed the ownership gate and still names this BOOA', async () => {
    store.set('bridge:registered:8453:5', { agentId: 77, registeredBy: SELLER, registeredAt: 1, txHash: '0xabc' });
    owners = { 77: SELLER };
    origins = { 77: namesBooa5 };
    expect(walletOwned(await list())).toEqual([{
      chainId: 8453, agentId: 77, kind: 'wallet-owned', current: false,
      registeredBy: SELLER, registeredAt: 1, txHash: '0xabc', owner: SELLER, controller: SELLER, agentWallet: null,
    }]);
  });

  it('does not list a registration that never passed the ownership gate', async () => {
    store.set('agent:registry:137:5', { agentId: 9, registeredBy: STRANGER, registeredAt: 1, txHash: '' });
    owners = { 9: STRANGER };
    origins = { 9: namesBooa5 };
    expect(walletOwned(await list())).toEqual([]);
  });

  it('lists an older saved registration that carries the gated registrant', async () => {
    store.set('agent:registry:137:5', { agentId: 9, registeredBy: BUYER, registrantOwner: SELLER, registeredAt: 7, txHash: '0xdef' });
    owners = { 9: SELLER };
    origins = { 9: namesBooa5 };
    expect(walletOwned(await list())).toMatchObject([{ chainId: 137, agentId: 9, registeredBy: SELLER, registeredAt: 7, txHash: '0xdef' }]);
  });

  it('drops a saved registration whose agentURI no longer names this BOOA', async () => {
    store.set('bridge:registered:8453:5', { agentId: 77, registeredBy: SELLER, registeredAt: 1, txHash: '0xabc' });
    owners = { 77: SELLER };
    origins = { 77: { contract: `eip155:1:${BOOA}`, tokenId: 6 } };
    const r = await list();
    expect(walletOwned(r)).toEqual([]);
    expect(r.unchecked).toEqual([]);
  });

  it('shows the owner the chain reports now, not the saved one', async () => {
    store.set('bridge:registered:8453:5', { agentId: 77, registeredBy: SELLER, registeredAt: 1, txHash: '0xabc' });
    owners = { 77: BUYER.toUpperCase().replace('0X', '0x') };
    origins = { 77: namesBooa5 };
    expect(walletOwned(await list())).toMatchObject([{ owner: BUYER, controller: BUYER, registeredBy: SELLER }]);
  });

  it('a saved entry that is the bound agent is not listed again', async () => {
    store.set('bridge:registered:1:5', { agentId: 200, registeredBy: HOLDER, registeredAt: 1, txHash: '0xabc' });
    store.set('bridge:registered:8453:5', { agentId: 300, registeredBy: HOLDER, registeredAt: 1, txHash: '0xabd' });
    owners = { 200: ADAPTER_ETH, 300: '0x270d25D2c59A8bcA1B0f40ad95fF7806c0025c27' };
    origins = { 200: namesBooa5, 300: namesBooa5 };
    const r = await list();
    expect(walletOwned(r)).toEqual([]);
    expect(r.records.filter((x) => x.agentId === 200)).toHaveLength(1);
  });

  it('hides the date of an entry that has no transaction hash', async () => {
    store.set('agent:registry:137:5', { agentId: 9, registeredBy: SELLER, registrantOwner: SELLER, registeredAt: 999, txHash: '' });
    owners = { 9: SELLER };
    origins = { 9: namesBooa5 };
    expect(walletOwned(await list())).toMatchObject([{ registeredAt: null, txHash: null }]);
  });

  it('a chain that cannot be read is reported, not hidden', async () => {
    store.set('bridge:registered:8453:5', { agentId: 77, registeredBy: SELLER, registeredAt: 1, txHash: '0xabc' });
    store.set('bridge:registered:137:5', { agentId: 9, registeredBy: SELLER, registeredAt: 2, txHash: '0xdef' });
    owners = { 77: SELLER, 9: SELLER };
    origins = { 77: namesBooa5, 9: namesBooa5 };
    unreadable = new Set([77]);
    const r = await list();
    expect(r.unchecked).toEqual([8453]);
    expect(walletOwned(r).map((x) => x.chainId)).toEqual([137]);
    expect(ttl.get('booa:v1:agents:5')).toBe(30);
  });

  it('says so when the bound list is still being read', async () => {
    complete = false;
    const r = await list();
    expect(r.complete).toBe(false);
    expect(ttl.get('booa:v1:agents:5')).toBe(30);
  });

  it('caches a whole answer for five minutes and purgeBooa clears it', async () => {
    const first = await list();
    expect(ttl.get('booa:v1:agents:5')).toBe(300);
    readContract.mockClear();
    expect((await list()).records).toEqual(first.records);
    expect(readContract).not.toHaveBeenCalled();
    const { purgeBooa } = await import('@/lib/server/booa');
    await purgeBooa(5);
    expect(store.has('booa:v1:agents:5')).toBe(false);
    await list();
    expect(readContract).toHaveBeenCalled();
  });

  it('shows a new binding at once, without waiting for the cache to run out', async () => {
    await list();
    bindings = [binding(300, 30), binding(200, 20), binding(100, 10)];
    const r = await list();
    expect(r.records.filter((x) => x.kind === 'bound').map((x) => [x.agentId, x.current])).toEqual([[300, true], [200, false], [100, false]]);
  });

  it('marks no agent as current while the bound list is still being read', async () => {
    complete = false;
    expect((await list()).records.some((x) => x.current)).toBe(false);
  });

  it('gives a slow chain four seconds and no retries, so it ends up in the unread list', async () => {
    store.set('bridge:registered:8453:5', { agentId: 77, registeredBy: SELLER, registeredAt: 1, txHash: '0xabc' });
    owners = { 77: SELLER };
    origins = { 77: namesBooa5 };
    fallback.mockClear();
    await list();
    const mine = fallback.mock.calls.filter((c) => c[1] !== undefined);
    expect(mine.length).toBeGreaterThan(0);
    for (const [transports, opts] of mine) {
      expect(opts).toEqual({ retryCount: 0 });
      for (const t of transports as { opts: unknown }[]) expect(t.opts).toEqual({ timeout: 4_000, retryCount: 0 });
    }
  });

  it('fails when the saved registrations cannot be read', async () => {
    mgetFails = true;
    await expect(list()).rejects.toThrow();
  });

  it('writes one log line for an answer that was not cached', async () => {
    await list();
    await list();
    expect(vi.mocked(console.info).mock.calls.filter((c) => c[0] === 'agent-records build 5')).toHaveLength(1);
  });
});
