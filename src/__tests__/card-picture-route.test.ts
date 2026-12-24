import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import sharp from 'sharp';
import { PICTURES } from '@/lib/agent-cards';

vi.mock('react', async (orig) => ({ ...(await orig<typeof import('react')>()), cache: (fn: unknown) => fn }));
vi.mock('next/cache', () => ({ unstable_cache: (fn: unknown) => fn }));
vi.mock('@/lib/server/chain-clients', () => ({ chainClient: () => null }));
vi.mock('@/lib/server/redis', () => ({ getRedis: () => ({}) }));
vi.mock('@/lib/server/pre-adapter', () => ({ preAdapterRecords: async () => ({}) }));
vi.mock('@/utils/agent-score', () => ({ fetch8004ScanScore: async () => null }));

const NFT = '0x7ff1b27cc6815a56d81b3be1c2f136b3304630f5';
const agent = (image: string | null) => ({ items: [{ chain: 'mainnet', boundAddress: NFT, tokenId: '512', agentId: '57009', subjectLabel: 'Funkers #511', contractName: 'FUNKERS', image }] });
const fetched = vi.fn();
let identity: unknown;
let picture: () => Response;

async function ask(query = '', params = { chain: 'mainnet', contract: NFT, tokenId: '512' }) {
  const { GET } = await import('@/app/agent-cards/[chain]/[contract]/[tokenId]/picture/route');
  return GET(new NextRequest(`https://booa.app/agent-cards/mainnet/${NFT}/512/picture${query}`), { params: Promise.resolve(params) });
}
const asked = () => fetched.mock.calls.map(([url]) => String(url)).filter((url) => !url.includes('/api/'));

beforeEach(() => {
  identity = agent('/pic/abc.webp');
  fetched.mockReset().mockImplementation(async (url: string) => (url.includes('/api/') ? Response.json(identity) : picture()));
  vi.stubGlobal('fetch', fetched);
});
afterEach(() => vi.unstubAllGlobals());

describe('GET /agent-cards/{chain}/{contract}/{tokenId}/picture', () => {
  it('hands on the explorer’s picture as it is, so any collection’s card can be saved', async () => {
    const webp = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#7eebc7' } }).webp().toBuffer();
    picture = () => new Response(new Uint8Array(webp));
    const res = await ask();
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('image/webp');
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(Buffer.from(await res.arrayBuffer()).equals(webp)).toBe(true);
    expect(asked()).toEqual([`${PICTURES}abc.webp`]);
  });

  it('never serves a page or an SVG from outside under our own address', async () => {
    for (const body of ['<html><script>1</script></html>', '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><script>1</script></svg>']) {
      picture = () => new Response(body, { headers: { 'Content-Type': 'image/webp' } });
      expect((await ask()).status, body).toBe(502);
    }
  });

  it('stops at two megabytes when the explorer does not say the size', async () => {
    picture = () => new Response(new Uint8Array(2_000_001));
    expect((await ask()).status).toBe(502);
  });

  it('does not fetch a picture kept anywhere but the explorer', async () => {
    for (const image of ['https://example.com/a.png', 'https://adapterscan.com.example.com/pic/a.png', null]) {
      identity = agent(image);
      expect((await ask()).status, String(image)).toBe(404);
    }
    expect(asked()).toEqual([]);
  });

  it('is not kept when the explorer fails, and refuses parameters it does not know', async () => {
    picture = () => new Response('', { status: 500 });
    const res = await ask();
    expect(res.status).toBe(502);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect((await ask('?v=1')).status).toBe(400);
  });

  it('answers 404 for an NFT without an agent', async () => {
    identity = { items: [] };
    expect((await ask()).status).toBe(404);
  });
});
