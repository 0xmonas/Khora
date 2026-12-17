import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const ownedBooas = vi.fn(async (..._args: unknown[]): Promise<number[]> => []);
vi.mock('@/lib/server/ownership', () => ({ ownedBooas: (...args: unknown[]) => ownedBooas(...args) }));

const WALLET = '0x0000000000000000000000000000000000000001';

async function holdings() {
  const { GET } = await import('@/app/api/migration/holdings/[address]/route');
  const res = await GET(new NextRequest(`https://booa.app/api/migration/holdings/${WALLET}`), { params: Promise.resolve({ address: WALLET }) });
  return { status: res.status, json: await res.json() };
}

describe('/api/migration/holdings', () => {
  beforeEach(() => {
    vi.resetModules();
    ownedBooas.mockReset();
    process.env.ALCHEMY_API_KEY = 'test';
    process.env.NEXT_PUBLIC_BOOA_V2_ADDRESS = '0x7aecA981734d133d3f695937508C48483BA6b654';
  });

  it('lists the Shape BOOAs a wallet holds, read from the chain', async () => {
    ownedBooas.mockResolvedValue([3, 12]);
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    expect(await holdings()).toEqual({ status: 200, json: { address: WALLET, count: 2, tokenIds: [3, 12] } });
    expect(ownedBooas).toHaveBeenCalledWith(360, WALLET);
    expect(f).not.toHaveBeenCalled();
  });

  it('falls back to the indexer when the chain reading is not available', async () => {
    ownedBooas.mockRejectedValue(new Error('rpc down'));
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ownedNfts: [{ tokenId: '5' }] }), { status: 200 })));
    expect(await holdings()).toEqual({ status: 200, json: { address: WALLET, count: 1, tokenIds: [5] } });
  });
});
