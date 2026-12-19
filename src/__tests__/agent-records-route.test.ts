import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const whole = { tokenId: 5, holder: '0xa1', records: [], unchecked: [] as number[], complete: true, readAt: 1 };
let answer: typeof whole | Error = whole;
vi.mock('@/lib/server/agent-records', () => ({
  listAgentRecords: async () => {
    if (answer instanceof Error) throw answer;
    return answer;
  },
}));

async function get(id: string, query = '') {
  const { GET } = await import('@/app/api/v1/booas/[id]/agents/route');
  return GET(new NextRequest(`https://booa.app/api/v1/booas/${id}/agents${query}`), { params: Promise.resolve({ id }) });
}

describe('GET /api/v1/booas/{id}/agents', () => {
  beforeEach(() => { answer = whole; });

  it('rejects an unknown query parameter', async () => {
    expect((await get('5', '?x=1')).status).toBe(400);
  });

  it('answers 404 for an id that is not a BOOA', async () => {
    for (const id of ['3333', '01', '-1', 'abc']) expect((await get(id)).status).toBe(404);
  });

  it('returns the list', async () => {
    const res = await get('5');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(whole);
  });

  it('lets a whole answer be cached and keeps a partial one out of the cache', async () => {
    expect((await get('5')).headers.get('cache-control')).toBe('public, s-maxage=60, stale-while-revalidate=300');
    answer = { ...whole, unchecked: [8453] };
    expect((await get('5')).headers.get('cache-control')).toBe('no-store');
    answer = { ...whole, complete: false };
    expect((await get('5')).headers.get('cache-control')).toBe('no-store');
  });

  it('answers 503 when the list cannot be built', async () => {
    answer = new Error('redis down');
    const res = await get('5');
    expect(res.status).toBe(503);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ error: 'Agent records unavailable' });
  });
});
