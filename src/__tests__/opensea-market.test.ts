import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { cheapestPerToken, formatPrice, toFloor, toListings } from '@/lib/opensea-market';

const NORMIES = '0x9eb6e2025b64f340691e424b7fe7022ffde12438';
const listing = (id: string, value: string, currency = 'ETH', decimals = 18, contract = NORMIES) => ({
  asset: { identifier: id, contract },
  price: { current: { currency, decimals, value } },
  protocol_data: { parameters: { offer: [{ token: contract, identifierOrCriteria: id }] } },
});

describe('OpenSea listings', () => {
  it('reads the token and price of each listing of the collection', () => {
    expect(toListings({ listings: [listing('6101', '299800000000000000')] }, NORMIES)).toEqual([{ tokenId: '6101', price: '0.2998', currency: 'ETH', wei: 299800000000000000n }]);
    // A bundle, another contract, a junk price or currency: left out
    const bundle = { ...listing('1', '1'), protocol_data: { parameters: { offer: [{}, {}] } } };
    expect(toListings({ listings: [bundle, listing('2', '5', 'ETH', 18, '0x1649cd37f4748807b4882fc48765ba0b2affa94a'), listing('3', 'x'), listing('4', '5', '<b>')] }, NORMIES)).toEqual([]);
    expect(toListings(null, NORMIES)).toEqual([]);
  });

  it('keeps one listing a token, the cheapest, cheapest first', () => {
    const list = toListings({ listings: [listing('7', '300'), listing('5', '200'), listing('7', '100')] }, NORMIES);
    expect(cheapestPerToken(list).map((l) => [l.tokenId, l.wei])).toEqual([['7', 100n], ['5', 200n]]);
  });

  it('never compares prices in different currencies by their raw units', () => {
    const list = toListings({ listings: [listing('8', '100000000', 'USDC', 6), listing('8', '500000000000000000'), listing('9', '1000000', 'USDC', 6)] }, NORMIES);
    // ETH first, cheapest first; a token listed in ETH keeps its ETH price
    expect(cheapestPerToken(list).map((l) => `${l.tokenId} ${l.price} ${l.currency}`)).toEqual(['8 0.5 ETH', '9 1 USDC']);
  });

  it('writes a price the way people read it', () => {
    expect(formatPrice(12300000000000000n, 18)).toBe('0.0123');
    expect(formatPrice(1500000000000000000n, 18)).toBe('1.5');
    expect(formatPrice(123456789012345678n, 18)).toBe('0.1235');
    expect(formatPrice(2500000n, 6)).toBe('2.5');
  });

  it('reads the floor only when it is a number with a currency', () => {
    expect(toFloor({ total: { floor_price: 0.2998, floor_price_symbol: 'ETH' } })).toEqual({ price: 0.2998, currency: 'ETH' });
    expect(toFloor({ total: { floor_price: 0, floor_price_symbol: 'ETH' } })).toBeNull();
    expect(toFloor({ total: { floor_price: '1', floor_price_symbol: 'ETH' } })).toBeNull();
  });
});

const redis = { get: vi.fn() };
vi.mock('@/lib/server/redis', () => ({ getRedis: () => redis }));
vi.mock('next/cache', () => ({ unstable_cache: (fn: unknown) => fn }));
const limit = vi.fn();
vi.mock('@/lib/ratelimit-edge', () => ({ openseaMarketLimiter: { limit: (...a: unknown[]) => limit(...a) } }));

describe('a collection\'s stats route', () => {
  beforeEach(() => { redis.get.mockReset(); limit.mockReset(); vi.stubEnv('OPENSEA_API_KEY', 'k'); });
  const get = async (q: string) => (await import('@/app/api/collection-stats/route')).GET(new NextRequest(`http://x/api/collection-stats?${q}`));

  it('refuses a collection the index does not know, so nobody spends the key on a contract they pick', async () => {
    redis.get.mockResolvedValue({ at: 1, collections: {} });
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const res = await get(`chain=mainnet&contract=${NORMIES}`);
    expect(res.status).toBe(404);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('keeps a collection\'s answer at the edge for a minute, so its account filter is never older', async () => {
    redis.get.mockImplementation(async (key: string) => (key.endsWith('summary') ? { at: 100, collections: { [`mainnet:${NORMIES}`]: { awake: 2, supply: 10, accounts: 0 } } } : { agents: [], accounts: [] }));
    limit.mockResolvedValue({ success: true });
    vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(JSON.stringify(
      url.includes('/contract/') ? { collection: 'normies' } : url.includes('/stats') ? { total: { floor_price: 0.3, floor_price_symbol: 'ETH' } } : { listings: [] }))));
    const res = await get(`chain=mainnet&contract=${NORMIES}`);
    expect((await res.json()).market.floor).toEqual({ price: 0.3, currency: 'ETH' });
    expect(res.headers.get('cache-control')).toBe('public, s-maxage=60, stale-while-revalidate=60');
  });

  it('says it could not read the tokens instead of saying there are none', async () => {
    redis.get.mockImplementation(async (key: string) => (key.endsWith('summary') ? { at: 100, collections: { [`mainnet:${NORMIES}`]: { awake: 2823, supply: 6828, accounts: 51 } } } : null));
    limit.mockResolvedValue({ success: false });
    vi.stubGlobal('fetch', vi.fn());
    const body = await (await get(`chain=mainnet&contract=${NORMIES}`)).json();
    expect(body.accounts).toBeNull();
  });

  it('answers with the day\'s counts and no market when the site has asked OpenSea enough this minute', async () => {
    redis.get.mockImplementation(async (key: string) => (key.endsWith('summary')
      ? { at: 100, collections: { [`mainnet:${NORMIES}`]: { awake: 2823, supply: 6828, accounts: 51 } } }
      : { agents: ['1', '2'], accounts: ['2'] }));
    limit.mockResolvedValue({ success: false });
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const res = await get(`chain=mainnet&contract=${NORMIES}`);
    const body = await res.json();
    expect(body).toMatchObject({ awake: 2823, supply: 6828, share: '41.34%', accounts: ['2'], indexedAt: 100, market: null });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
