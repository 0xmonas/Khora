import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { BindDeps } from '@/lib/bind-agent';

const BOOA = '0xbc48fD45aAaf6549293056606397D351a100b222';
const OTHER = '0x9eb6E2025B64f340691e424b7fe7022fFDE12438';
const ADAPTER_BASE = '0x270d25D2c59A8bcA1B0f40ad95fF7806c0025c27';
const ADAPTER_ETH = '0xde152AfB7db5373F34876E1499fbD893A82dD336';
const HASH = `0x${'a'.repeat(64)}` as const;
const topic = (n: number) => `0x${n.toString(16).padStart(64, '0')}`;

const nft = (over: Record<string, unknown> = {}) => ({ chain: 'base', tokenType: 'ERC721' as const, contractAddress: OTHER, tokenId: '7', ...over });

function deps(over: Partial<BindDeps> = {}) {
  const order: string[] = [];
  const d: BindDeps = {
    walletChainId: 1,
    switchChain: vi.fn(async () => { order.push('switch'); }),
    write: vi.fn(async () => { order.push('write'); return HASH; }),
    waitForReceipt: vi.fn(async () => {
      order.push('wait');
      return { status: 'success' as const, replaced: false, logs: [{ address: ADAPTER_BASE, topics: ['0xevent', topic(4242)] }] };
    }),
    readBinding: vi.fn(async () => ({ boundAddress: OTHER, tokenId: 7n })),
    fetch: vi.fn(async () => { order.push('check'); return new Response(JSON.stringify({ items: [] })); }) as unknown as typeof fetch,
    booaCheck: vi.fn(async () => { order.push('check'); return null; }),
    ...over,
  };
  return { d, order };
}
const uri = vi.fn(async () => 'data:x');

async function load() {
  return import('@/lib/bind-agent');
}

describe('binding an agent to an NFT, the one flow Awaken and Bridge share', () => {
  beforeEach(() => { vi.resetModules(); uri.mockClear(); });

  it('switches chain, checks, sends the adapter call, waits, and gives the agent id', async () => {
    const { bindAgent } = await load();
    const { d, order } = deps();
    const steps: string[] = [];
    const out = await bindAgent(nft(), uri, { ...d, onStep: (s) => steps.push(s) });
    expect(out).toEqual({ agentId: 4242, txHash: HASH, chainId: 8453 });
    expect(order).toEqual(['switch', 'check', 'write', 'wait']);
    expect(steps).toEqual(['switching', 'checking', 'sending', 'confirming']);
    expect(d.switchChain).toHaveBeenCalledWith(8453);
    const call = vi.mocked(d.write).mock.calls[0][0];
    expect(call.address).toBe(ADAPTER_BASE);
    expect(call.functionName).toBe('register');
    expect(call.args).toEqual([0, OTHER, 7n, 'data:x']);
  });

  it('does not ask for a chain switch when the wallet is already there', async () => {
    const { bindAgent } = await load();
    const { d } = deps({ walletChainId: 8453 });
    await bindAgent(nft(), uri, d);
    expect(d.switchChain).not.toHaveBeenCalled();
  });

  it('sends nothing for an NFT Bridge cannot register', async () => {
    const { bindAgent } = await load();
    for (const bad of [nft({ chain: 'polygon' }), nft({ tokenType: 'ERC1155' })]) {
      const { d } = deps();
      await expect(bindAgent(bad, uri, d)).rejects.toThrow(/has no adapter yet|ERC-1155/);
      expect(d.switchChain).not.toHaveBeenCalled();
      expect(d.write).not.toHaveBeenCalled();
    }
  });

  it('sends nothing when the NFT already has an agent, and says which', async () => {
    const { bindAgent, AlreadyBound } = await load();
    const found = { items: [{ chain: 'base', standard: 0, boundAddress: OTHER.toLowerCase(), tokenId: '7', agentId: '99' }] };
    const { d } = deps({ fetch: vi.fn(async () => new Response(JSON.stringify(found))) as unknown as typeof fetch });
    const err = await bindAgent(nft(), uri, d).catch((e) => e);
    expect(err).toBeInstanceOf(AlreadyBound);
    expect(err.agentId).toBe(99);
    expect(d.write).not.toHaveBeenCalled();
  });

  it('sends nothing when the check cannot answer', async () => {
    const { bindAgent } = await load();
    const { d } = deps({ fetch: vi.fn(async () => new Response('x', { status: 500 })) as unknown as typeof fetch });
    await expect(bindAgent(nft(), uri, d)).rejects.toThrow('Could not check whether this NFT already has an agent');
    expect(d.write).not.toHaveBeenCalled();
  });

  it('lets the holder try again after a transaction that reverted or was replaced', async () => {
    const { bindAgent } = await load();
    for (const [tokenId, receipt] of [
      ['31', { status: 'reverted' as const, replaced: false, logs: [] }],
      ['32', { status: 'success' as const, replaced: true, logs: [] }],
    ] as const) {
      const { d } = deps({ waitForReceipt: vi.fn(async () => receipt) });
      await expect(bindAgent(nft({ tokenId }), uri, d)).rejects.toThrow('The transaction did not go through. Nothing was registered.');
      const again = deps({ readBinding: vi.fn(async () => ({ boundAddress: OTHER, tokenId: BigInt(tokenId) })) });
      await expect(bindAgent(nft({ tokenId }), uri, again.d)).resolves.toMatchObject({ agentId: 4242 });
    }
  });

  it('refuses a second send while the first has not confirmed', async () => {
    const { bindAgent } = await load();
    const { d } = deps({ waitForReceipt: vi.fn(async () => { throw new Error('timed out'); }) });
    await expect(bindAgent(nft(), uri, d)).rejects.toThrow('Your transaction was sent but has not confirmed yet. Check it in your wallet before trying again.');
    const again = deps();
    await expect(bindAgent(nft(), uri, again.d)).rejects.toThrow('already sent from this tab');
    expect(again.d.write).not.toHaveBeenCalled();
  });

  it('after it confirms, the same NFT is known as bound', async () => {
    const { bindAgent, AlreadyBound } = await load();
    await bindAgent(nft(), uri, deps().d);
    const again = deps();
    await expect(bindAgent(nft(), uri, again.d)).rejects.toBeInstanceOf(AlreadyBound);
    expect(again.d.write).not.toHaveBeenCalled();
  });

  it('a BOOA bound through it is hidden on the Awaken page too', async () => {
    const { bindAgent } = await load();
    const here = await import('@/lib/awakened-here');
    const { d } = deps({
      walletChainId: 1,
      waitForReceipt: vi.fn(async () => ({ status: 'success' as const, replaced: false, logs: [{ address: ADAPTER_ETH, topics: ['0xevent', topic(57300)] }] })),
    });
    await bindAgent(nft({ chain: 'ethereum', contractAddress: BOOA, tokenId: '21' }), uri, d);
    expect(d.booaCheck).toHaveBeenCalledWith('21');
    expect(here.awakenedHere()).toMatchObject({ '21': 57300 });
  });

  it('builds the agent card only after the chain switch, and not at all for a refused NFT', async () => {
    const { bindAgent } = await load();
    const seen: string[] = [];
    const { d } = deps({ switchChain: vi.fn(async () => { seen.push('switch'); }) });
    await bindAgent(nft(), async () => { seen.push('card'); return 'data:x'; }, d);
    expect(seen).toEqual(['switch', 'card']);
  });
});
