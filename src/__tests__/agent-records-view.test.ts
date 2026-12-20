import { describe, it, expect } from 'vitest';
import type { AgentRecord } from '@/lib/server/agent-records';
import { recordLine, recordLink } from '@/components/features/AgentRecords';

const ME = '0x00000000000000000000000000000000000000a1';
const OTHER = '0x1234000000000000000000000000000000abcd';
const base: AgentRecord = {
  chainId: 1, agentId: 200, kind: 'bound', current: true, registeredBy: ME, registeredAt: 1, txHash: '0x1',
  owner: '0xde152afb7db5373f34876e1499fbd893a82dd336', controller: ME, agentWallet: null,
};

describe('how an agent record reads on screen', () => {
  it('the newest bound agent', () => {
    expect(recordLine(base, ME)).toEqual({
      title: 'Agent #200 on Ethereum',
      detail: "Bound to this BOOA. Control follows the NFT. Shown as this BOOA's agent.",
    });
  });

  it('an older bound agent', () => {
    expect(recordLine({ ...base, agentId: 100, current: false }, ME).detail).toBe('Bound to this BOOA. Control follows the NFT.');
  });

  it('a wallet-owned record that is the viewer\'s', () => {
    const r: AgentRecord = { ...base, chainId: 8453, agentId: 77, kind: 'wallet-owned', current: false, owner: ME, controller: ME };
    expect(recordLine(r, ME.toUpperCase().replace('0X', '0x'))).toEqual({
      title: 'Agent #77 on Base',
      detail: 'Older type. Belongs to 0x0000…00a1. That is your wallet.',
    });
  });

  it('a wallet-owned record that belongs to someone else', () => {
    const r: AgentRecord = { ...base, chainId: 137, agentId: 9, kind: 'wallet-owned', current: false, owner: OTHER, controller: OTHER };
    expect(recordLine(r, ME).detail).toBe('Older type. Belongs to 0x1234…abcd. It does not follow the NFT.');
    expect(recordLine(r, null).detail).toBe('Older type. Belongs to 0x1234…abcd. It does not follow the NFT.');
  });

  it('links to the agent on 8004scan by chain', () => {
    expect(recordLink(base)).toBe('https://www.8004scan.io/agents/ethereum/200');
    expect(recordLink({ ...base, chainId: 8453, agentId: 77 })).toBe('https://www.8004scan.io/agents/base/77');
    expect(recordLink({ ...base, chainId: 4663, agentId: 6991 })).toBe('https://www.8004scan.io/agents/robinhood-chain/6991');
  });
});

describe('what the list shows', () => {
  const bound = base;
  const old: AgentRecord = { ...base, chainId: 137, agentId: 9, kind: 'wallet-owned', current: false, owner: OTHER, controller: OTHER };
  const data = (records: AgentRecord[], unchecked: number[] = [], complete = true) =>
    ({ tokenId: 5, holder: ME, records, unchecked, complete, readAt: 1 });

  it('the notice before Awaken stays hidden when there is nothing older to show', async () => {
    const { shownRecords } = await import('@/components/features/AgentRecords');
    expect(shownRecords(data([bound]), 'wallet-owned')).toEqual({ rows: [], unread: '', show: false });
  });

  it('the notice shows only the older, wallet-owned records', async () => {
    const { shownRecords } = await import('@/components/features/AgentRecords');
    expect(shownRecords(data([bound, old]), 'wallet-owned')).toEqual({ rows: [old], unread: '', show: true });
  });

  it('the notice shows when a network could not be read, even with no rows', async () => {
    const { shownRecords } = await import('@/components/features/AgentRecords');
    expect(shownRecords(data([bound], [8453, 137]), 'wallet-owned')).toEqual({ rows: [], unread: 'Base, Polygon', show: true });
  });

  it('the full list always shows, with every record', async () => {
    const { shownRecords } = await import('@/components/features/AgentRecords');
    expect(shownRecords(data([bound, old]))).toEqual({ rows: [bound, old], unread: '', show: true });
    expect(shownRecords(data([])).show).toBe(true);
  });
});
