import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const CONTRACT = '0x00000000000000000000000000000000000000aa';
const IP = '203.0.113.7';
const from = (url: string) => new NextRequest(url, { headers: { 'x-forwarded-for': IP } });

vi.mock('@/lib/ratelimit', () => ({ getIP: (req: Request) => req.headers.get('x-forwarded-for') }));
const rewind = vi.fn(async () => ({ complete: true, steps: [] }));
vi.mock('@/lib/server/rewind', () => ({ rewind }));
vi.mock('@/lib/server/booa', () => ({ isTokenId: (id: number) => Number.isInteger(id) && id >= 0 && id < 3333 }));
const liveArtBatch = vi.fn(async () => ({}));
vi.mock('@/lib/server/agent-card', () => ({ liveArtBatch, isBooa: () => false }));

describe('GET /api/v1/booas/{id}/rewind', () => {
  beforeEach(() => { vi.resetModules(); rewind.mockClear(); });

  it('lets a shared cache keep an answer two minutes, and never hand out an older one', async () => {
    const { GET } = await import('@/app/api/v1/booas/[id]/rewind/route');
    const res = await GET(from('https://booa.app/api/v1/booas/7/rewind'), { params: Promise.resolve({ id: '7' }) });
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('public, s-maxage=120');
  });

  it('builds in the name of the caller', async () => {
    const { GET } = await import('@/app/api/v1/booas/[id]/rewind/route');
    await GET(from('https://booa.app/api/v1/booas/7/rewind'), { params: Promise.resolve({ id: '7' }) });
    expect(rewind).toHaveBeenCalledWith(7, IP);
  });
});

describe('GET /api/agent-card/art', () => {
  beforeEach(() => { vi.resetModules(); liveArtBatch.mockClear(); });
  const get = async (query: string) => {
    const { GET } = await import('@/app/api/agent-card/art/route');
    return GET(from(`https://booa.app/api/agent-card/art?${query}`));
  };

  it('reads in the name of the caller', async () => {
    expect((await get(`chain=base&contract=${CONTRACT}&ids=1,2`)).status).toBe(200);
    expect(liveArtBatch).toHaveBeenCalledWith('base', CONTRACT, ['1', '2'], IP);
  });

  it('refuses a contract written in capitals, so one page has one address', async () => {
    expect((await get(`chain=base&contract=${CONTRACT.toUpperCase().replace('0X', '0x')}&ids=1,2`)).status).toBe(400);
    expect(liveArtBatch).not.toHaveBeenCalled();
  });
});
