import { describe, it, expect } from 'vitest';
import { bindingLinks } from '@/components/features/AgentBindingCard';

const ADAPTER = '0xde152AfB7db5373F34876E1499fbD893A82dD336';

describe('links on the agent binding card', () => {
  it('point at the agent\'s own chain', () => {
    expect(bindingLinks(1, 57218, ADAPTER)).toEqual({
      agent: 'https://www.8004scan.io/agents/ethereum/57218',
      contract: `https://etherscan.io/address/${ADAPTER}`,
    });
    expect(bindingLinks(8453, 12, ADAPTER)).toEqual({
      agent: 'https://www.8004scan.io/agents/base/12',
      contract: `https://basescan.org/address/${ADAPTER}`,
    });
    expect(bindingLinks(4663, 3, ADAPTER).contract).toBe(`https://robinhoodchain.blockscout.com/address/${ADAPTER}`);
  });

  it('name Robinhood Chain the way 8004scan does', () => {
    expect(bindingLinks(4663, 6991, ADAPTER).agent).toBe('https://www.8004scan.io/agents/robinhood-chain/6991');
  });

  it('use the testnet explorer for the test fixture chain', () => {
    expect(bindingLinks(11011, 9, ADAPTER)).toEqual({
      agent: 'https://testnet.8004scan.io/agents/shape-sepolia/9',
      contract: `https://explorer-sepolia.shape.network/address/${ADAPTER}`,
    });
  });
});
