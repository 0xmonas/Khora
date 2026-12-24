import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { encodeAbiParameters } from 'viem';
import { awakeShare, buildIndex, mergeIndex, setAccounts } from '@/lib/agent-index';

const A = '0x9eb6e2025b64f340691e424b7fe7022ffde12438';
const B = '0x1649cd37f4748807b4882fc48765ba0b2affa94a';
const id = (chain: string, contract: string, tokenId: string, holder: string, extra: Record<string, unknown> = {}) =>
  ({ chain, boundAddress: contract, tokenId, agentId: tokenId, currentControllerHolder: holder, ...extra });
const ALICE = '0x00000000000000000000000000000000000a11ce';

describe('the daily Agent Cards index', () => {
  it('counts awake agents without the ones whose NFT sits at a dead address', () => {
    const index = buildIndex([
      id('mainnet', A, '1', ALICE),
      id('mainnet', A, '1', ALICE), // the same token twice: a page moved while it was read
      id('mainnet', A, '2', '0x000000000000000000000000000000000000dEaD'),
      id('mainnet', A, '3', ALICE, { flags: { currentlyOwnerless: true } }),
      id('base', B, '9', ALICE),
      { chain: 'polygon', boundAddress: A, tokenId: '1', agentId: '1' },
    ], new Set([`mainnet:${A}:3`, `base:${B}:9`]), { [`mainnet:${A}`]: { total: 6829n, dead: 1n }, [`base:${B}`]: { total: 7777n, dead: null } });
    expect(index.collections[`mainnet:${A}`]).toEqual({ awake: 1, supply: 6828, accounts: 1 });
    // A supply whose dead balance could not be read is not a supply
    expect(index.collections[`base:${B}`]).toEqual({ awake: 1, supply: null, accounts: 1 });
    expect(index.tokens[`mainnet:${A}`]).toEqual({ agents: ['1', '2', '3'], accounts: ['3'] });
    expect(Object.keys(index.collections)).toHaveLength(2);
  });

  it('leaves out a token number past what a contract can hold, and a supply no number can hold', () => {
    const index = buildIndex([id('mainnet', A, '9'.repeat(78), ALICE), id('mainnet', A, '1', ALICE)], new Set(), { [`mainnet:${A}`]: { total: 2n ** 255n, dead: 0n } });
    expect(index.tokens[`mainnet:${A}`].agents).toEqual(['1']);
    expect(index.collections[`mainnet:${A}`].supply).toBeNull();
  });

  it('adds agents bound since the last full read without counting one twice', () => {
    const base = buildIndex([id('mainnet', A, '1', ALICE)], new Set(), { [`mainnet:${A}`]: { total: 100n, dead: 0n } });
    const rows = [id('mainnet', A, '1', ALICE), id('mainnet', A, '2', ALICE), id('base', B, '9', '0x000000000000000000000000000000000000dEaD')];
    const merged = mergeIndex(base, rows, new Set([`mainnet:${A}:2`]));
    expect(merged.tokens[`mainnet:${A}`]).toEqual({ agents: ['1', '2'], accounts: ['2'] });
    // The supply comes from the full read and stays; a collection new since then has none yet
    expect(merged.collections[`mainnet:${A}`]).toEqual({ awake: 2, supply: 100, accounts: 1 });
    expect(merged.collections[`base:${B}`]).toEqual({ awake: 0, supply: null, accounts: 0 });
  });

  it('replaces which agents have an opened account with a fresh check', () => {
    const base = buildIndex([id('mainnet', A, '1', ALICE), id('mainnet', A, '2', ALICE)], new Set([`mainnet:${A}:1`]), {});
    const after = setAccounts(base, new Set([`mainnet:${A}:2`]));
    expect(after.tokens[`mainnet:${A}`].accounts).toEqual(['2']);
    expect(after.collections[`mainnet:${A}`].accounts).toBe(1);
  });

  it('writes the awake share only when the supply makes sense', () => {
    expect(awakeShare(12, 10000)).toBe('0.12%');
    expect(awakeShare(1, 3)).toBe('33.33%');
    expect(awakeShare(5, 10)).toBe('50%');
    expect(awakeShare(1, 1_000_000)).toBe('<0.01%');
    expect(awakeShare(5, 0)).toBeNull();
    expect(awakeShare(11, 10)).toBeNull();
    expect(awakeShare(3, null)).toBeNull();
  });
});

const redis = { set: vi.fn(), del: vi.fn(), get: vi.fn(), mget: vi.fn(), multi: vi.fn(), incrby: vi.fn(), expire: vi.fn() };
vi.mock('@/lib/server/redis', () => ({ getRedis: () => redis }));
const chainMock = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('@/lib/server/chain-clients', () => ({ chainClient: () => chainMock.client }));

describe('the index job', () => {
  beforeEach(() => {
    vi.stubEnv('CRON_SECRET', 'right');
    redis.set.mockReset().mockResolvedValue('OK');
    redis.del.mockReset().mockResolvedValue(1);
    redis.multi.mockReset();
    redis.mget.mockReset();
    redis.incrby.mockReset();
    redis.get.mockReset();
  });

  it('answers only Vercel\'s cron', async () => {
    const { GET } = await import('@/app/api/agent-cards/cron/index/route');
    const res = await GET(new NextRequest('http://x/api/agent-cards/cron/index', { headers: { authorization: 'Bearer wrong' } }));
    expect(res.status).toBe(401);
  });

  it('keeps yesterday\'s index when a page of agents does not come', async () => {
    let n = 0;
    vi.stubGlobal('fetch', vi.fn(async () => (++n === 1
      ? new Response(JSON.stringify({ total: 600, items: [id('mainnet', A, '1', ALICE)] }))
      : new Response('busy', { status: 503 }))));
    const { GET } = await import('@/app/api/agent-cards/cron/index/route');
    const res = await GET(new NextRequest('http://x/api/agent-cards/cron/index', { headers: { authorization: 'Bearer right' } }));
    expect(res.status).toBe(502);
    expect(redis.multi).not.toHaveBeenCalled();
    // The lock is let go so tomorrow's run is not blocked
    expect(redis.del).toHaveBeenCalled();
  });

  it('writes nothing when the explorer does not say how many agents there are', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ items: [id('mainnet', A, '1', ALICE)] }))));
    const { GET } = await import('@/app/api/agent-cards/cron/index/route');
    const res = await GET(new NextRequest('http://x/api/agent-cards/cron/index', { headers: { authorization: 'Bearer right' } }));
    expect(res.status).toBe(502);
    expect(redis.multi).not.toHaveBeenCalled();
  });

  it('adds new agents every minute only on top of a full index', async () => {
    redis.get.mockResolvedValue(null);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ total: 1, items: [id('mainnet', A, '1', ALICE)] }))));
    const { GET } = await import('@/app/api/agent-cards/cron/new/route');
    const res = await GET(new NextRequest('http://x/api/agent-cards/cron/new', { headers: { authorization: 'Bearer right' } }));
    expect(await res.json()).toMatchObject({ ran: false, reason: 'no index yet' });
    expect(redis.multi).not.toHaveBeenCalled();
  });

  it('stops checking accounts for the day once the budget is spent, and keeps the last index', async () => {
    redis.get.mockResolvedValue({ at: 1, collections: { [`mainnet:${A}`]: { awake: 1, supply: 10, accounts: 0 } } });
    redis.mget.mockResolvedValue([{ agents: ['1'], accounts: [] }]);
    redis.incrby.mockResolvedValue(500_000);
    // A chain that would answer: only the budget stops the read
    chainMock.client = { call: async () => ({ data: encodeAbiParameters([{ type: 'uint256[]' }], [[0n]]) }) };
    redis.multi.mockReturnValue({ set: vi.fn(), exec: vi.fn() });
    const { GET } = await import('@/app/api/agent-cards/cron/accounts/route');
    const res = await GET(new NextRequest('http://x/api/agent-cards/cron/accounts', { headers: { authorization: 'Bearer right' } }));
    expect(res.status).toBe(502);
    expect(redis.multi).not.toHaveBeenCalled();
    chainMock.client = null;
  });

  it('counts what a visitor opens apart from what the jobs need', async () => {
    redis.incrby.mockResolvedValue(26);
    const { spendReads } = await import('@/lib/server/agent-index');
    await spendReads(1);
    await spendReads(1, 'visitors');
    const [jobs, visitors] = redis.incrby.mock.calls.map(([key]) => key);
    expect(visitors).not.toBe(jobs);
    redis.incrby.mockResolvedValue(150_000);
    expect(await spendReads(1)).toBe(true);
    expect(await spendReads(1, 'visitors')).toBe(false);
  });

  it('adds new agents while the hourly read runs, reading and writing only the collections that changed', async () => {
    redis.set.mockImplementation(async (key: string) => (key.endsWith(':full') ? null : 'OK'));
    redis.get.mockResolvedValue({ at: 1, collections: { [`mainnet:${A}`]: { awake: 1, supply: 10, accounts: 0 }, [`base:${B}`]: { awake: 5, supply: null, accounts: 0 } } });
    redis.mget.mockResolvedValue([{ agents: ['1'], accounts: [] }]);
    const set = vi.fn();
    redis.multi.mockReturnValue({ set, exec: vi.fn() });
    redis.incrby.mockResolvedValue(26);
    chainMock.client = { call: async () => ({ data: encodeAbiParameters([{ type: 'uint256[]' }], [[0n]]) }) };
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ total: 2, items: [id('mainnet', A, '2', ALICE), id('mainnet', A, '1', ALICE)] }))));
    const { GET } = await import('@/app/api/agent-cards/cron/new/route');
    const res = await GET(new NextRequest('http://x/api/agent-cards/cron/new', { headers: { authorization: 'Bearer right' } }));
    expect(await res.json()).toMatchObject({ ran: true, agents: 1 });
    expect(redis.mget).toHaveBeenCalledWith(`agent-cards:index:mainnet:${A}`);
    expect(set.mock.calls.map(([key]) => key)).toEqual([`agent-cards:index:mainnet:${A}`, 'agent-cards:index:summary']);
    expect(set.mock.calls[1][1].collections[`mainnet:${A}`]).toEqual({ awake: 2, supply: 10, accounts: 0 });
    chainMock.client = null;
  });

  it('does not wait out the explorer\'s pause inside a one-minute run', async () => {
    redis.get.mockResolvedValue({ at: 1, collections: {} });
    vi.stubGlobal('fetch', vi.fn(async () => new Response('slow down', { status: 429, headers: { 'ratelimit-reset': '60' } })));
    const { GET } = await import('@/app/api/agent-cards/cron/new/route');
    const started = Date.now();
    const res = await GET(new NextRequest('http://x/api/agent-cards/cron/new', { headers: { authorization: 'Bearer right' } }));
    expect(res.status).toBe(502);
    expect(Date.now() - started).toBeLessThan(2000);
  });

  it('runs once at a time', async () => {
    redis.set.mockResolvedValue(null);
    const { GET } = await import('@/app/api/agent-cards/cron/index/route');
    const res = await GET(new NextRequest('http://x/api/agent-cards/cron/index', { headers: { authorization: 'Bearer right' } }));
    expect(res.status).toBe(409);
  });
});
