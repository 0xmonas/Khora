import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

const OWNER = '0x00000000000000000000000000000000000000a1';
const REGISTRY = '0x8004A169FB4a3325136EB29fA0ceB6D2e539a432';

const upstream = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response(JSON.stringify({ contracts: [], pageKey: null })));

async function get(query: string) {
  const { GET } = await import('@/app/api/fetch-collections/route');
  return GET(new NextRequest(`http://localhost/api/fetch-collections${query}`));
}

describe('collections a wallet holds', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('ALCHEMY_API_KEY', 'test-key');
    upstream.mockClear();
    upstream.mockImplementation(async () => new Response(JSON.stringify({ contracts: [], pageKey: null })));
    vi.stubGlobal('fetch', upstream);
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it('lists each collection once, with its name, picture and how many the wallet holds', async () => {
    upstream.mockImplementation(async () => new Response(JSON.stringify({
      contracts: [
        { address: '0xAAA0000000000000000000000000000000000001', name: 'Apes', tokenType: 'ERC721', numDistinctTokensOwned: '3', image: { thumbnailUrl: 'https://img/apes-thumb.png', cachedUrl: 'https://img/apes.png' } },
        { address: '0xAAA0000000000000000000000000000000000002', name: '', symbol: 'CAT', tokenType: 'ERC1155', numDistinctTokensOwned: 2, openSeaMetadata: { collectionName: 'Cats', imageUrl: 'https://os/cats.png', collectionSlug: 'cats', bannerImageUrl: 'null', twitterUsername: 'null' } },
        { address: '0xAAA0000000000000000000000000000000000003', tokenType: 'ERC721', numDistinctTokensOwned: '1' },
      ],
      pageKey: 'next-page',
    })));
    const res = await get(`?address=${OWNER}&chain=base`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      collections: [
        { contractAddress: '0xAAA0000000000000000000000000000000000001', name: 'Apes', image: 'https://img/apes-thumb.png', tokenType: 'ERC721', count: 3, chain: 'base', chainId: 8453 },
        { contractAddress: '0xAAA0000000000000000000000000000000000002', name: 'Cats', image: 'https://os/cats.png', tokenType: 'ERC1155', count: 2, chain: 'base', chainId: 8453 },
        { contractAddress: '0xAAA0000000000000000000000000000000000003', name: '0xAAA0...0003', image: '', tokenType: 'ERC721', count: 1, chain: 'base', chainId: 8453 },
      ],
      pageKey: 'next-page',
    });
    const url = new URL(String(upstream.mock.calls[0][0]));
    expect(url.origin + url.pathname).toBe('https://base-mainnet.g.alchemy.com/nft/v3/test-key/getContractsForOwner');
    expect(Object.fromEntries(url.searchParams)).toEqual({ owner: OWNER, withMetadata: 'true', pageSize: '100' });
    expect(res.headers.get('Cache-Control')).toBe('public, s-maxage=60, stale-while-revalidate=120');
  });

  it('passes the page key on and makes one upstream call per request', async () => {
    await get(`?address=${OWNER}&chain=ethereum&pageKey=abc`);
    expect(upstream).toHaveBeenCalledTimes(1);
    expect(new URL(String(upstream.mock.calls[0][0])).searchParams.get('pageKey')).toBe('abc');
  });

  it('leaves out the agent registry and puts collections flagged as spam last', async () => {
    upstream.mockImplementation(async () => new Response(JSON.stringify({
      contracts: [
        { address: '0xBBB0000000000000000000000000000000000001', name: 'Free mint', isSpam: true, numDistinctTokensOwned: '9' },
        { address: REGISTRY, name: 'AgentIdentity', numDistinctTokensOwned: '2' },
        { address: '0xBBB0000000000000000000000000000000000002', name: 'Real', numDistinctTokensOwned: '1' },
      ],
    })));
    const data = await (await get(`?address=${OWNER}&chain=ethereum`)).json();
    expect(data.collections.map((c: { name: string }) => c.name)).toEqual(['Real', 'Free mint']);
    expect(data.pageKey).toBeNull();
  });

  it('refuses a bad address, an unknown chain and an unknown parameter without calling upstream', async () => {
    expect((await get('?address=0x123&chain=ethereum')).status).toBe(400);
    expect((await get(`?address=${OWNER}&chain=nowhere`)).status).toBe(400);
    expect((await get(`?address=${OWNER}&chain=ethereum&contract=0x1`)).status).toBe(400);
    expect(upstream).not.toHaveBeenCalled();
  });

  it('answers 502 when the provider fails and does not cache it', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    upstream.mockImplementation(async () => new Response('nope', { status: 500 }));
    const res = await get(`?address=${OWNER}&chain=ethereum`);
    expect(res.status).toBe(502);
    expect(res.headers.get('Cache-Control')).toBeNull();
  });
});
