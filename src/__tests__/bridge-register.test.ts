import { describe, it, expect } from 'vitest';
import { registerPlan, registerCall } from '@/lib/bridge-register';

const ETH = '0xde152AfB7db5373F34876E1499fbD893A82dD336';
const BASE = '0x270d25D2c59A8bcA1B0f40ad95fF7806c0025c27';
const ROBINHOOD = '0x000000009d62675362a58911e3f32FEcf46F5E18';
const NFT = '0x9eb6E2025B64f340691e424b7fe7022fFDE12438';

describe('what Bridge may register', () => {
  it('an ERC-721 on a chain with an adapter goes to that chain\'s adapter', () => {
    expect(registerPlan({ chain: 'ethereum', tokenType: 'ERC721' })).toEqual({ ok: true, chainId: 1, adapter: ETH });
    expect(registerPlan({ chain: 'base', tokenType: 'ERC721' })).toEqual({ ok: true, chainId: 8453, adapter: BASE });
    expect(registerPlan({ chain: 'robinhood', tokenType: 'ERC721' })).toEqual({ ok: true, chainId: 4663, adapter: ROBINHOOD });
  });

  it('a chain without an adapter is refused and the reason names the chains that have one', () => {
    for (const [chain, name] of [['polygon', 'Polygon'], ['shape', 'Shape']] as const) {
      const plan = registerPlan({ chain, tokenType: 'ERC721' });
      expect(plan).toMatchObject({ ok: false, reason: 'no-adapter' });
      if (plan.ok) throw new Error('unreachable');
      expect(plan.message).toBe(`New agents can be registered for NFTs on Ethereum, Base and Robinhood Chain. ${name} has no adapter yet. Agents already registered there can still be edited under Agents.`);
    }
  });

  it('an ERC-1155 token is refused, also on a chain with an adapter', () => {
    const plan = registerPlan({ chain: 'ethereum', tokenType: 'ERC1155' });
    expect(plan).toEqual({
      ok: false,
      reason: 'erc1155',
      message: 'This is an ERC-1155 token. It can have many holders, and each of them would control the same agent, so AgentBind does not register it.',
    });
    expect(registerPlan({ chain: 'polygon', tokenType: 'ERC1155' })).toMatchObject({ reason: 'erc1155' });
  });

  it('the one call a registration makes is the adapter\'s register with the ERC-721 rule', () => {
    const plan = registerPlan({ chain: 'base', tokenType: 'ERC721' });
    if (!plan.ok) throw new Error('unreachable');
    const call = registerCall(plan, { contractAddress: NFT, tokenId: '7' }, 'data:x');
    expect(call.address).toBe(BASE);
    expect(call.chainId).toBe(8453);
    expect(call.functionName).toBe('register');
    expect(call.args).toEqual([0, NFT, 7n, 'data:x']);
  });
});
