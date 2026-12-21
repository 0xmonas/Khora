import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const chain = vi.hoisted(() => ({ readContract: vi.fn() }));
vi.mock('@/lib/server/chain-clients', () => ({ chainClient: () => chain }));

const NFT = '0x9eb6e2025b64f340691e424b7fe7022ffde12438';
const get = async (q: string) => (await import('@/app/api/agent-binding/route')).GET(new NextRequest(`http://x/api/agent-binding?${q}`));

describe('which NFT an agent is bound to, read from the adapter', () => {
  beforeEach(() => { chain.readContract.mockReset(); });

  it('answers with the NFT the adapter binds the agent to', async () => {
    chain.readContract.mockResolvedValue({ standard: 1, tokenContract: '0x9eB6E2025b64F340691E424B7Fe7022FfdE12438', tokenId: 3127n });
    const res = await get('chain=mainnet&agentId=56992');
    expect(await res.json()).toEqual({ chain: 'mainnet', agentId: 56992, contract: NFT, tokenId: '3127' });
  });

  it('says nothing is bound when the adapter does not know the agent', async () => {
    chain.readContract.mockImplementation(async () => { throw new Error('reverted'); });
    expect((await get('chain=base&agentId=7')).status).toBe(404);
  });

  it('refuses anything but a card chain and an agent number', async () => {
    expect((await get('chain=polygon&agentId=7')).status).toBe(400);
    expect((await get('chain=mainnet&agentId=x')).status).toBe(400);
    expect((await get('chain=mainnet&agentId=7&cb=1')).status).toBe(400);
    expect(chain.readContract).not.toHaveBeenCalled();
  });
});
