import { describe, it, expect, vi, beforeEach } from 'vitest';

const HOLDER = '0x00000000000000000000000000000000000000a1';
const BUYER = '0x00000000000000000000000000000000000000b2';
const DEPLOY = 25_555_954;

type Log = { blockNumber: bigint; logIndex: number; transactionHash: string; eventName?: string; args: Record<string, unknown> };
let bound: Log[] = [];
let wallet: Log[] = [];
let latest = BigInt(DEPLOY + 20_000);

let logsFail = false;
const getLogs = vi.fn(async (q: { address: string; fromBlock: bigint; toBlock: bigint; events?: unknown[] }) => {
  if (logsFail) throw new Error('429');
  const inRange = (l: Log) => l.blockNumber >= q.fromBlock && l.blockNumber <= q.toBlock;
  return (q.events ? wallet : bound).filter(inRange);
});

vi.mock('viem', async (orig) => ({
  ...(await orig<typeof import('viem')>()),
  createPublicClient: () => ({
    getBlockNumber: async () => latest,
    getLogs,
    getBlock: async () => ({ timestamp: BigInt(1_784_000_000) }),
  }),
}));

const store = new Map<string, unknown>();
vi.mock('@/lib/server/redis', () => ({
  getRedis: () => ({
    get: async (k: string) => (store.has(k) ? JSON.parse(JSON.stringify(store.get(k))) : null),
    set: async (k: string, v: unknown, o?: { nx?: boolean }) => {
      if (o?.nx && store.has(k)) return null;
      store.set(k, JSON.parse(JSON.stringify(v)));
      return 'OK';
    },
    del: async (k: string) => (store.delete(k) ? 1 : 0),
  }),
}));

const at = (block: number, logIndex = 0) => ({ blockNumber: BigInt(block), logIndex, transactionHash: '0x' });
const twice = (): Log[] => [
  { ...at(DEPLOY + 10), args: { agentId: BigInt(100), tokenId: BigInt(5), registeredBy: HOLDER } },
  { ...at(DEPLOY + 500), args: { agentId: BigInt(200), tokenId: BigInt(5), registeredBy: BUYER } },
];

describe('awakened index: every binding of a BOOA', () => {
  beforeEach(() => {
    vi.resetModules();
    store.clear();
    latest = BigInt(DEPLOY + 20_000);
    bound = twice();
    wallet = [];
    logsFail = false;
    getLogs.mockClear();
  });

  it('keeps both bindings of one token, newest first', async () => {
    const { listBindings, findAwakening } = await import('@/lib/server/awakened');
    const { bindings, complete } = await listBindings(1, 5);
    expect(bindings.map((b) => b.agentId)).toEqual([200, 100]);
    expect(complete).toBe(true);
    expect((await findAwakening(1, 5))?.agentId).toBe(200);
  });

  it('still gives one entry per token to existing readers', async () => {
    const { scanAwakenings } = await import('@/lib/server/awakened');
    expect((await scanAwakenings(1)).filter((a) => a.tokenId === 5)).toHaveLength(1);
  });

  it('keeps the wallet setter of an older binding', async () => {
    wallet = [{ ...at(DEPLOY + 20), eventName: 'AgentWalletSet', args: { agentId: BigInt(100), newWallet: '0xW', updatedBy: HOLDER } }];
    const { listBindings } = await import('@/lib/server/awakened');
    expect((await listBindings(1, 5)).bindings.find((b) => b.agentId === 100)?.walletSetBy).toBe(HOLDER.toLowerCase());
  });

  it('does not duplicate a binding seen again in the rescanned blocks', async () => {
    const { listBindings } = await import('@/lib/server/awakened');
    latest = BigInt(DEPLOY + 505);
    await listBindings(1, 5);
    latest = BigInt(DEPLOY + 510);
    store.set('awakened:index:v3:1', { ...(store.get('awakened:index:v3:1') as object), updatedAt: 0 });
    expect((await listBindings(1, 5)).bindings).toHaveLength(2);
  });

  it('answers from the previous index while the new one catches up', async () => {
    bound = [];
    store.set('awakened:index:v2:1', {
      agents: [{ agentId: 300, tokenId: 9, awakenedBy: HOLDER, block: DEPLOY + 900_000, awakenedAt: null, txHash: '0x', walletSetBy: null, walletBlock: 0 }],
      cursor: DEPLOY + 900_000,
      updatedAt: Date.now(),
    });
    latest = BigInt(DEPLOY + 1_000_000);
    const { findAwakening, listBindings } = await import('@/lib/server/awakened');
    expect((await findAwakening(1, 9))?.agentId).toBe(300);
    expect((await listBindings(1, 9)).complete).toBe(false);
  });

  it('keeps answering from its own index when a page fails after it has caught up', async () => {
    store.set('awakened:index:v2:1', { agents: [], cursor: DEPLOY + 50, updatedAt: 0 });
    bound = [{ ...at(DEPLOY + 100), args: { agentId: BigInt(500), tokenId: BigInt(77), registeredBy: HOLDER } }];
    latest = BigInt(DEPLOY + 200);
    const { findAwakening } = await import('@/lib/server/awakened');
    expect((await findAwakening(1, 77))?.agentId).toBe(500);
    latest = BigInt(DEPLOY + 250);
    store.set('awakened:index:v3:1', { ...(store.get('awakened:index:v3:1') as object), updatedAt: 0 });
    logsFail = true;
    expect((await findAwakening(1, 77))?.agentId).toBe(500);
  });

  it('lets only one request read the chain while the index is far behind', async () => {
    bound = [];
    store.set('awakened:index:v2:1', {
      agents: [{ agentId: 300, tokenId: 9, awakenedBy: HOLDER, block: DEPLOY + 900_000, awakenedAt: null, txHash: '0x', walletSetBy: null, walletBlock: 0 }],
      cursor: DEPLOY + 900_000,
      updatedAt: Date.now(),
    });
    latest = BigInt(DEPLOY + 1_000_000);
    const { findAwakening } = await import('@/lib/server/awakened');
    const answers = await Promise.all(Array.from({ length: 10 }, () => findAwakening(1, 9)));
    expect(answers.map((a) => a?.agentId)).toEqual(Array(10).fill(300));
    expect(getLogs.mock.calls.length).toBeLessThanOrEqual(60);
    expect(store.has('awakened:catchup:lock:1')).toBe(false);
  });

  it('records a binding for the token it ended up on after a reorg', async () => {
    bound = [{ ...at(DEPLOY + 100), args: { agentId: BigInt(500), tokenId: BigInt(1), registeredBy: HOLDER } }];
    latest = BigInt(DEPLOY + 105);
    const { listBindings } = await import('@/lib/server/awakened');
    expect((await listBindings(1, 1)).bindings.map((b) => b.agentId)).toEqual([500]);
    bound = [{ ...at(DEPLOY + 101), args: { agentId: BigInt(500), tokenId: BigInt(2), registeredBy: BUYER } }];
    latest = BigInt(DEPLOY + 108);
    store.set('awakened:index:v3:1', { ...(store.get('awakened:index:v3:1') as object), updatedAt: 0 });
    expect((await listBindings(1, 2)).bindings.map((b) => b.agentId)).toEqual([500]);
    expect((await listBindings(1, 1)).bindings).toEqual([]);
  });
});
