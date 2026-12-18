import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { encodeEventTopics, encodeAbiParameters, parseAbi, toHex } from 'viem';

const PAINT = '0x959d71DebcD8BdD9F8Dc1e77DFBecddF81CA8305';
const CONFIG = '0x12F02647aBB0E0779D5a8d9AF21b4885ae13cf7F';
vi.mock('@/lib/contracts/booa-paint', () => ({ getBooaPaintAddress: () => PAINT }));
vi.mock('@/lib/contracts/booa-config', () => ({ getBooaConfigAddress: () => CONFIG }));

const A = '0x686adbfcaa75f7491bba9f8d035613671c11b507';
const B = '0x232444efa19d1aa555a50399f438ce61fd2e2dd6';
const ABI = parseAbi([
  'event PaintSet(uint256 indexed tokenId, address indexed owner, address indexed writer, uint256 pixels)',
  'event PaintCleared(uint256 indexed tokenId, address indexed by)',
  'event ConfigSet(uint256 indexed tokenId, address indexed owner, address indexed writer)',
  'event ContentFlagged(uint256 indexed tokenId, bool flagged)',
  'event PaletteAppended(uint256 indexed index, string name)',
]);

const raw = (eventName: string, args: Record<string, unknown>, data: `0x${string}`, block: number, logIndex = 0) => ({
  topics: encodeEventTopics({ abi: ABI, eventName, args } as Parameters<typeof encodeEventTopics>[0]),
  data, blockNumber: toHex(block), logIndex: toHex(logIndex), timeStamp: toHex(1_760_000_000 + block), transactionHash: `0xtx${block}`,
});

let byAddress: Record<string, unknown>;
const fetchMock = vi.fn(async (url: string) => {
  const q = new URL(url).searchParams;
  const answer = byAddress[q.get('address')!.toLowerCase()];
  if (answer instanceof Response) return answer;
  return new Response(JSON.stringify(answer));
});

async function history(id = '3172', query = '') {
  const { GET } = await import('@/app/api/v1/booas/[id]/history/route');
  const res = await GET(new NextRequest(`http://localhost:3000/api/v1/booas/${id}/history${query}`), { params: Promise.resolve({ id }) });
  return { status: res.status, body: await res.json(), cache: res.headers.get('cache-control') };
}

describe('/api/v1/booas/{id}/history', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('ETHERSCAN_API_KEY', 'test-key');
    byAddress = {
      [PAINT.toLowerCase()]: { status: '1', result: [
        raw('PaintSet', { tokenId: BigInt(3172), owner: A, writer: A }, encodeAbiParameters([{ type: 'uint256' }], [BigInt(552)]), 100, 1),
        raw('PaintCleared', { tokenId: BigInt(3172), by: B }, '0x', 300),
      ] },
      [CONFIG.toLowerCase()]: { status: '1', result: [
        raw('ConfigSet', { tokenId: BigInt(3172), owner: A, writer: B }, '0x', 50),
        raw('ContentFlagged', { tokenId: BigInt(3172) }, encodeAbiParameters([{ type: 'bool' }], [true]), 200),
        raw('PaletteAppended', { index: BigInt(3172) }, encodeAbiParameters([{ type: 'string' }], ['x']), 10),
      ] },
    };
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it('lists every change newest first with who sent it and for whom', async () => {
    const { status, body, cache } = await history();
    expect(status).toBe(200);
    expect(body.complete).toBe(true);
    expect(body.changes.map((c: { part: string; action: string }) => `${c.part}:${c.action}`)).toEqual(['paint:clear', 'look:flag', 'paint:set', 'look:set']);
    expect(body.changes[2]).toMatchObject({ by: A, owner: A, pixels: 552, block: 100, logIndex: 1, at: (1_760_000_000 + 100) * 1000 });
    expect(body.changes[3]).toMatchObject({ by: B, owner: A });
    expect(body.changes[1].by).toBeNull();
    expect(cache).toContain('s-maxage');
  });

  it('asks for this token only, from the contracts deploy block', async () => {
    await history();
    const q = new URL(fetchMock.mock.calls[0][0]).searchParams;
    expect(q.get('topic1')).toBe(`0x${(3172).toString(16).padStart(64, '0')}`);
    expect(q.get('fromBlock')).toBe('25978002');
    expect(q.get('chainid')).toBe('1');
  });

  it('answers unavailable without an Etherscan key', async () => {
    vi.stubEnv('ETHERSCAN_API_KEY', '');
    expect((await history()).status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('answers empty for a BOOA with no changes', async () => {
    byAddress[PAINT.toLowerCase()] = { status: '0', message: 'No logs found', result: [] };
    byAddress[CONFIG.toLowerCase()] = { status: '0', message: 'No records found', result: null };
    const { status, body } = await history();
    expect(status).toBe(200);
    expect(body.changes).toEqual([]);
  });

  it('fails rather than showing a partial history when a source errors', async () => {
    byAddress[CONFIG.toLowerCase()] = new Response('busy', { status: 429 });
    expect((await history()).status).toBe(503);
    byAddress[CONFIG.toLowerCase()] = { status: '0', message: 'NOTOK', result: 'Max calls per sec rate limit reached (5/sec)' };
    const r = await history();
    expect(r.status).toBe(503);
    expect(r.cache).toBe('no-store');
  });

  it('waits once and retries when the key is rate limited', async () => {
    const limited = { status: '0', message: 'NOTOK', result: 'Max calls per sec rate limit reached (3/sec)' };
    fetchMock.mockImplementationOnce(async () => new Response(JSON.stringify(limited)));
    vi.useFakeTimers();
    const pending = history();
    await vi.advanceTimersByTimeAsync(2300);
    const { status, body } = await pending;
    vi.useRealTimers();
    expect(status).toBe(200);
    expect(body.changes).toHaveLength(4);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('marks a full page as incomplete and does not cache it', async () => {
    const list = (byAddress[PAINT.toLowerCase()] as { result: unknown[] }).result;
    byAddress[PAINT.toLowerCase()] = { status: '1', result: Array.from({ length: 1000 }, () => list[0]) };
    const { body, cache } = await history();
    expect(body.complete).toBe(false);
    expect(cache).toBe('no-store');
  });

  it('rejects unknown ids and query params', async () => {
    expect((await history('3333')).status).toBe(404);
    expect((await history('01')).status).toBe(404);
    expect((await history('3172', '?cb=1')).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
