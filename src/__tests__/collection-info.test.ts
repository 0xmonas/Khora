import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const site = vi.fn();
const perIp = vi.fn();
vi.mock('@/lib/ratelimit-edge', () => ({
  openseaPickLimiter: { limit: (...a: unknown[]) => site(...a) },
  openseaPickIpLimiter: { limit: (...a: unknown[]) => perIp(...a) },
  getIP: () => '1.2.3.4',
}));
vi.mock('next/cache', () => ({ unstable_cache: (fn: unknown) => fn }));

const NFT = '0x9eb6e2025b64f340691e424b7fe7022ffde12438';
const get = async () => (await import('@/app/api/collection-info/route')).GET(new NextRequest(`http://x/api/collection-info?chain=mainnet&contract=${NFT}`));

describe('a picked collection\'s OpenSea page (AgentBind)', () => {
  beforeEach(() => { site.mockReset(); perIp.mockReset(); vi.stubEnv('OPENSEA_API_KEY', 'k'); });

  it('lets one visitor use only a small share of the site\'s OpenSea pace', async () => {
    perIp.mockResolvedValue({ success: false });
    site.mockResolvedValue({ success: true });
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const body = await (await get()).json();
    expect(body.info).toBeNull();
    expect(site).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
