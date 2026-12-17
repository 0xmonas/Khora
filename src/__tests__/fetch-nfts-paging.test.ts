import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const ownedBooas = vi.fn(async (..._args: unknown[]): Promise<number[]> => { throw new Error('no reading'); });
vi.mock('@/lib/server/ownership', () => ({ ownedBooas: (...args: unknown[]) => ownedBooas(...args) }));

const BOOA_ETH = '0xbc48fD45aAaf6549293056606397D351a100b222';
const WALLET = '0x0000000000000000000000000000000000000001';
const url = (q: string) => new NextRequest(`https://booa.app/api/fetch-nfts?address=${WALLET}&${q}`);

const page = (n: number, start: number, next?: string) => ({
  ownedNfts: Array.from({ length: n }, (_, i) => ({
    contract: { address: '0xbc48fD45aAaf6549293056606397D351a100b222', name: 'BOOA' },
    tokenId: String(start + i),
    raw: { metadata: {} },
    image: {},
  })),
  pageKey: next,
});

describe('/api/fetch-nfts for BOOA', () => {
  beforeEach(() => {
    vi.resetModules();
    process.env.ALCHEMY_API_KEY = 'test';
    process.env.NEXT_PUBLIC_BOOA_V2_ADDRESS = '0x7aecA981734d133d3f695937508C48483BA6b654';
    ownedBooas.mockReset();
  });

  it('reads the list from the chain, without the indexer', async () => {
    ownedBooas.mockResolvedValue([7, 315]);
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    const { GET } = await import('@/app/api/fetch-nfts/route');
    const res = await GET(url(`chain=ethereum&contract=${BOOA_ETH}`));
    const json = await res.json();
    expect(ownedBooas).toHaveBeenCalledWith(1, WALLET);
    expect(json.nfts.map((n: { tokenId: string }) => n.tokenId)).toEqual(['7', '315']);
    expect(json.nfts[0]).toMatchObject({ name: 'BOOA #7', image: '/api/booa-image/7', chain: 'ethereum', chainId: 1, contractAddress: BOOA_ETH });
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(f).not.toHaveBeenCalled();
  });

  it('reads Shape BOOAs from the chain too', async () => {
    ownedBooas.mockResolvedValue([3]);
    vi.stubGlobal('fetch', vi.fn());
    const { GET } = await import('@/app/api/fetch-nfts/route');
    await GET(url('chain=shape&contract=0x7aecA981734d133d3f695937508C48483BA6b654'));
    expect(ownedBooas).toHaveBeenCalledWith(360, WALLET);
  });

  it('falls back to the indexer when the chain reading is not available', async () => {
    ownedBooas.mockRejectedValue(new Error('rpc down'));
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(page(2, 40)), { status: 200 })));
    const { GET } = await import('@/app/api/fetch-nfts/route');
    const json = await (await GET(url(`chain=ethereum&contract=${BOOA_ETH}`))).json();
    expect(json.nfts.map((n: { tokenId: string }) => n.tokenId)).toEqual(['40', '41']);
  });

  it('serves an empty list from the chain without asking the indexer', async () => {
    ownedBooas.mockResolvedValue([]);
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    const { GET } = await import('@/app/api/fetch-nfts/route');
    const json = await (await GET(url(`chain=ethereum&contract=${BOOA_ETH.toLowerCase()}`))).json();
    expect(json.nfts).toEqual([]);
    expect(f).not.toHaveBeenCalled();
  });

  it('names the contract in its checksummed form, however the caller wrote it', async () => {
    ownedBooas.mockResolvedValue([7]);
    vi.stubGlobal('fetch', vi.fn());
    const { GET } = await import('@/app/api/fetch-nfts/route');
    const json = await (await GET(url(`chain=ethereum&contract=${BOOA_ETH.toLowerCase()}`))).json();
    expect(json.nfts[0].contractAddress).toBe(BOOA_ETH);
  });

  it('does not let the CDN keep the indexer fallback for a BOOA list', async () => {
    ownedBooas.mockRejectedValue(new Error('rpc down'));
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(page(1, 0)), { status: 200 })));
    const { GET } = await import('@/app/api/fetch-nfts/route');
    const res = await GET(url(`chain=ethereum&contract=${BOOA_ETH}`));
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('leaves other collections to the indexer', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(page(1, 0)), { status: 200 })));
    const { GET } = await import('@/app/api/fetch-nfts/route');
    await GET(url('chain=ethereum&contract=0x0000000000000000000000000000000000000abc'));
    await GET(url('chain=ethereum'));
    expect(ownedBooas).not.toHaveBeenCalled();
  });
});

describe('/api/fetch-nfts paging', () => {
  beforeEach(() => {
    vi.resetModules();
    process.env.ALCHEMY_API_KEY = 'test';
  });

  it('returns every token of a single contract, not just the first page, when the indexer is used', async () => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (u: string) => {
      calls.push(u);
      const key = new URL(u).searchParams.get('pageKey');
      const body = !key ? page(100, 0, 'p2') : page(9, 100);
      return new Response(JSON.stringify(body), { status: 200 });
    }));
    const { GET } = await import('@/app/api/fetch-nfts/route');
    const res = await GET(new NextRequest('https://booa.app/api/fetch-nfts?address=0x0000000000000000000000000000000000000001&chain=ethereum&contract=0xbc48fD45aAaf6549293056606397D351a100b222'));
    const json = await res.json();
    expect(json.nfts).toHaveLength(109);
    expect(json.pageKey).toBeNull();
    expect(calls).toHaveLength(2);
  });

  it('keeps one page per call for the unfiltered wallet view', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(page(50, 0, 'next')), { status: 200 })));
    const { GET } = await import('@/app/api/fetch-nfts/route');
    const res = await GET(new NextRequest('https://booa.app/api/fetch-nfts?address=0x0000000000000000000000000000000000000001&chain=ethereum'));
    const json = await res.json();
    expect(json.nfts).toHaveLength(50);
    expect(json.pageKey).toBe('next');
  });
});

describe('owner routes stay single-page outside BOOA', () => {
  beforeEach(() => {
    vi.resetModules();
    process.env.ALCHEMY_API_KEY = 'test';
  });

  it('fetch-nfts does not follow pages for a non-BOOA contract', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify(page(50, 0, 'next')), { status: 200 }));
    vi.stubGlobal('fetch', f);
    const { GET } = await import('@/app/api/fetch-nfts/route');
    const res = await GET(new NextRequest('https://booa.app/api/fetch-nfts?address=0x0000000000000000000000000000000000000001&chain=ethereum&contract=0x0000000000000000000000000000000000000abc'));
    const json = await res.json();
    expect(f).toHaveBeenCalledTimes(1);
    expect(json.pageKey).toBe('next');
  });
});

describe('query validation closes cache-key widening', () => {
  it('rejects unknown and repeated parameters', async () => {
    const { rejectUnknownParams } = await import('@/lib/server/query-params');
    expect(rejectUnknownParams(new URLSearchParams('live=1'), ['live'])).toBeNull();
    expect(rejectUnknownParams(new URLSearchParams('live=1&x=1'), ['live'])?.status).toBe(400);
    expect(rejectUnknownParams(new URLSearchParams('live=1&live=1'), ['live'])?.status).toBe(400);
  });
});

