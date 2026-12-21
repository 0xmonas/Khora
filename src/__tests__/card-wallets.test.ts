import { describe, it, expect, vi, beforeEach } from 'vitest';
import { isDead, managers, receipts, walletOrigin, walletSetAt } from '@/lib/card-wallets';
import { MANAGE_RIGHTS, ALL_RIGHTS } from '@/lib/contracts/delegate-registry';

const NFT = '0xbc48fd45aaaf6549293056606397d351a100b222';
const row = (eventName: string, blockNumber: string, logIndex = 0, outcome = 'applied') => ({ order: { blockNumber, logIndex, timestamp: Number(blockNumber) }, eventName, outcome });

describe('wallet facts on a card', () => {
  it('finds when the agent wallet and the operating wallet were last set', () => {
    const history = [
      row('AgentBound', '100'),
      row('AgentWalletSet', '120'),
      row('CounterfactualAgentWalletSet', '130'),
      row('AgentWalletSet', '150', 3),
      row('AgentWalletSet', '150', 1),
      row('AgentWalletSet', '170', 0, 'reverted'),
    ];
    expect(walletSetAt(history, 'agent')).toEqual({ block: 150n, log: 3, at: 150 });
    expect(walletSetAt(history, 'operating')).toEqual({ block: 130n, log: 0, at: 130 });
    expect(walletSetAt([row('AgentBound', '1')], 'agent')).toBeNull();
    expect(walletSetAt({ error: 'x' }, 'agent')).toBeNull();
  });

  it('reads when the holder got this token from the transfers read', () => {
    const t = (id: string, block: number, log: number) => ({ erc721TokenId: `0x${BigInt(id).toString(16)}`, blockNum: `0x${block.toString(16)}`, uniqueId: `0xabc:log:${log}` });
    const page = (rows: unknown[], pageKey?: string) => ({ result: { transfers: rows, ...(pageKey ? { pageKey } : {}) } });
    expect(receipts(page([t('397', 5, 1), t('398', 9, 4)]), '398')).toEqual([{ block: 9n, log: 4 }]);
    expect(receipts(page([t('397', 5, 1)]), '398')).toEqual([]);
    // More pages that were not read: not found is not the same as not there
    expect(receipts(page([t('397', 5, 1)], 'next'), '398')).toBeNull();
    expect(receipts({ error: { message: 'unsupported' } }, '398')).toBeNull();
    expect(receipts(page([{ tokenId: '0x18e', blockNum: '0x9' }]), '398')).toEqual([{ block: 9n, log: null }]);
  });

  it('warns only on proof that the wallet was set before this holder got the NFT', () => {
    const set = { block: 100n, log: 5 };
    const r = (block: number, log: number | null) => ({ block: BigInt(block), log });
    expect(walletOrigin(set, [r(120, 0)], null)).toBe('earlier-holder');
    expect(walletOrigin(set, [], [r(90, 2)])).toBe('this-holder');
    // A seller can set the wallet and sell in the same block: the order inside the block decides
    expect(walletOrigin(set, [r(100, 7)], [r(100, 7)])).toBe('earlier-holder');
    expect(walletOrigin(set, [r(100, 3)], [r(100, 3)])).toBe('this-holder');
    expect(walletOrigin(set, [r(100, null)], [r(100, null)])).toBe('unknown');
    // An empty answer from a chain whose transfers are not kept proves nothing either way
    expect(walletOrigin(set, [], [])).toBe('unknown');
    expect(walletOrigin(set, null, [r(90, 2)])).toBe('unknown');
  });

  it('lists who the holder let manage this agent, once each', () => {
    const d = (type_: number, to: string, contract_: string, tokenId: bigint, rights: string = MANAGE_RIGHTS) => ({ type_, to, from: '0x1', rights, contract_, tokenId, amount: 0n });
    const list = [
      d(3, '0xAAaa000000000000000000000000000000000001', NFT, 398n),
      d(2, '0xaaaa000000000000000000000000000000000001', NFT, 0n, ALL_RIGHTS),
      d(1, '0xbbbb000000000000000000000000000000000002', '0x0000000000000000000000000000000000000000', 0n),
      d(3, '0xcccc000000000000000000000000000000000003', NFT, 399n),
      d(3, '0xdddd000000000000000000000000000000000004', '0x9eb6e2025b64f340691e424b7fe7022ffde12438', 398n),
      d(3, '0xeeee000000000000000000000000000000000005', NFT, 398n, `0x${'11'.repeat(32)}`),
    ];
    expect(managers(list, NFT, '398')).toEqual(['0xaaaa000000000000000000000000000000000001', '0xbbbb000000000000000000000000000000000002']);
  });

  it('knows the two dead addresses', () => {
    expect(isDead('0x000000000000000000000000000000000000dEaD')).toBe(true);
    expect(isDead('0x0000000000000000000000000000000000000000')).toBe(true);
    expect(isDead(NFT)).toBe(false);
    expect(isDead(null)).toBe(false);
  });
});

// The server read: a chain that keeps no transfers must not turn into "no warning"
const chain = { request: vi.fn(), readContract: vi.fn(), getCode: vi.fn() };
vi.mock('@/lib/server/chain-clients', () => ({ chainClient: () => chain }));
vi.mock('next/cache', () => ({ unstable_cache: (fn: unknown) => fn }));
const redis = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn(), incrby: vi.fn(), expire: vi.fn() }));
vi.mock('@/lib/server/redis', () => ({ getRedis: () => redis }));

describe('loading a card\'s wallets', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    chain.request.mockReset(); chain.readContract.mockReset(); chain.getCode.mockReset();
    redis.get.mockReset().mockResolvedValue(null); redis.set.mockReset().mockResolvedValue('OK');
    redis.incrby.mockReset().mockResolvedValue(1); redis.expire.mockReset().mockResolvedValue(1);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify([row('AgentWalletSet', '1000')]))));
  });
  const card = {
    chain: 'mainnet' as const, contract: NFT, tokenId: '398', agentId: 50905, tokenName: 'BOOA #398', ownName: null, collection: 'BOOA', image: null,
    about: '', services: [], stars: 0, holder: '0xba7682862fbfbc9e5215462c00a48e486142a77e', agentWallet: '0x78db3b4d750cb0bbc7f730f907ea6faeb45ce8e7',
    operatingWallet: null, ubid: `0x${'ab'.repeat(32)}`, boundAt: 1,
  };

  it('warns when the NFT reached its holder after the agent wallet was set', async () => {
    const { loadCardWallets } = await import('@/lib/server/card-wallets');
    chain.request.mockImplementation(async ({ params }: { params: [{ fromBlock: string }] }) => ({
      transfers: params[0].fromBlock === '0x0' ? [] : [{ erc721TokenId: '0x18e', blockNum: '0x400', uniqueId: '0x1:log:2' }],
    }));
    chain.readContract.mockResolvedValue([]);
    chain.getCode.mockResolvedValue('0x3d3d');
    const w = await loadCardWallets(card);
    expect(w.agentWallet).toEqual({ address: card.agentWallet, origin: 'earlier-holder' });
    expect(w.managedBy).toEqual([]);
    expect(w.nftAccount?.active).toBe(true);
    // Read from the block the wallet was set in; with an answer that settles it, nothing before it is read
    expect(chain.request.mock.calls.map(([c]) => [c.params[0].fromBlock, c.params[0].toBlock])).toEqual([['0x3e8', 'latest']]);
    // A settled answer never changes, so it is kept
    expect(redis.set).toHaveBeenCalledWith(expect.stringContaining(':1000'), 'earlier-holder', expect.anything());
  });

  it('answers a settled origin from what was kept, without reading transfers again', async () => {
    const { loadCardWallets } = await import('@/lib/server/card-wallets');
    redis.get.mockResolvedValue('this-holder');
    chain.readContract.mockResolvedValue([]);
    chain.getCode.mockResolvedValue('0x');
    expect((await loadCardWallets(card)).agentWallet?.origin).toBe('this-holder');
    expect(chain.request).not.toHaveBeenCalled();
  });

  it('stops reading transfers for the day once the site has read its share', async () => {
    const { loadCardWallets } = await import('@/lib/server/card-wallets');
    redis.incrby.mockResolvedValue(5_000);
    chain.readContract.mockResolvedValue([]);
    chain.getCode.mockResolvedValue('0x');
    expect((await loadCardWallets(card)).agentWallet?.origin).toBe('unknown');
    expect(chain.request).not.toHaveBeenCalled();
  });

  it('does not call a holder it does not know the manager', async () => {
    const { loadCardWallets } = await import('@/lib/server/card-wallets');
    chain.getCode.mockResolvedValue('0x');
    expect((await loadCardWallets({ ...card, holder: null })).managedBy).toBeNull();
  });

  it('says it could not check when the chain answers with nothing either way', async () => {
    const { loadCardWallets } = await import('@/lib/server/card-wallets');
    chain.request.mockResolvedValue({ transfers: [] });
    chain.readContract.mockRejectedValue(new Error('https://eth-mainnet.g.alchemy.com/v2/secret'));
    chain.getCode.mockRejectedValue(new Error('down'));
    const w = await loadCardWallets(card);
    expect(w.agentWallet?.origin).toBe('unknown');
    expect(w.managedBy).toBeNull();
    expect(w.nftAccount?.active).toBeNull();
  });
});
