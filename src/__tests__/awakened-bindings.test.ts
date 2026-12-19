import { describe, it, expect, vi, beforeEach } from 'vitest';

const HOLDER = '0x00000000000000000000000000000000000000a1';
const BUYER = '0x00000000000000000000000000000000000000b2';
const DEPLOY = 25_555_954;

type Log = { blockNumber: bigint; logIndex: number; transactionHash: string; eventName?: string; args: Record<string, unknown> };
let bound: Log[] = [];
let wallet: Log[] = [];
let latest = BigInt(DEPLOY + 20_000);

const getLogs = vi.fn(async (q: { address: string; fromBlock: bigint; toBlock: bigint; events?: unknown[] }) => {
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
    set: async (k: string, v: unknown) => { store.set(k, JSON.parse(JSON.stringify(v))); return 'OK'; },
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
});
