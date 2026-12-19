import { describe, it, expect, vi, beforeEach } from 'vitest';

const BOOA = '0xbc48fD45aAaf6549293056606397D351a100b222';
const OTHER = '0x9eb6E2025B64f340691e424b7fe7022fFDE12438';
const FAILED = 'Could not check whether this NFT already has an agent. Nothing was sent. Try again in a moment.';

const item = (over: Record<string, unknown> = {}) => ({
  chain: 'mainnet', standard: 0, boundAddress: OTHER.toLowerCase(), tokenId: '7',
  agentId: '57218', agentIds: ['36925', '57218'], ...over,
});
const answer = (body: unknown, status = 200) =>
  vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }));
const binding = (boundAddress = OTHER, tokenId = 7n) => vi.fn(async () => ({ boundAddress, tokenId }));
const nft = (over: Record<string, unknown> = {}) => ({ chainId: 1, contractAddress: OTHER, tokenId: '7', ...over });

async function load() {
  return import('@/lib/bound-agent');
}

describe('does this NFT already have a bound agent', () => {
  beforeEach(() => vi.resetModules());

  it('gives the newest agent when the explorer lists one and the chain confirms the binding', async () => {
    const { findBoundAgent } = await load();
    const fetch = answer({ items: [item()], total: 1 });
    const readBinding = binding();
    expect(await findBoundAgent(nft(), { fetch, readBinding })).toBe(57218);
    expect(readBinding).toHaveBeenCalledWith(1, 57218);
  });

  it('asks for this chain, this contract in lower case, this token, registered only', async () => {
    const { findBoundAgent } = await load();
    const fetch = answer({ items: [], total: 0 });
    await findBoundAgent(nft({ chainId: 4663 }), { fetch, readBinding: binding() });
    const url = new URL(String(fetch.mock.calls[0][0]));
    expect(url.origin + url.pathname).toBe('https://adapterscan.com/api/identities');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      chain: 'robinhood', bound: OTHER.toLowerCase(), tokenId: '7', registration: 'registered',
    });
  });

  it('says none when the explorer lists nothing', async () => {
    const { findBoundAgent } = await load();
    expect(await findBoundAgent(nft(), { fetch: answer({ items: [], total: 0 }), readBinding: binding() })).toBeNull();
  });

  it('says none for a profile that is claimed but has no registered agent', async () => {
    const { findBoundAgent } = await load();
    const readBinding = binding();
    expect(await findBoundAgent(nft(), { fetch: answer({ items: [item({ agentId: null, agentIds: [] })] }), readBinding })).toBeNull();
    expect(readBinding).not.toHaveBeenCalled();
  });

  it('ignores a row for another chain, contract, token or binding rule', async () => {
    const { findBoundAgent } = await load();
    const rows = [item({ chain: 'base' }), item({ boundAddress: BOOA.toLowerCase() }), item({ tokenId: '70' }), item({ standard: 1 })];
    expect(await findBoundAgent(nft(), { fetch: answer({ items: rows }), readBinding: binding() })).toBeNull();
  });

  it('refuses to answer when the explorer fails or sends something unexpected', async () => {
    const { findBoundAgent } = await load();
    for (const fetch of [answer({ error: 'x' }, 500), answer('<html>'), answer({}), answer({ items: [item({ agentId: 'abc' })] })]) {
      await expect(findBoundAgent(nft(), { fetch, readBinding: binding() })).rejects.toThrow(FAILED);
    }
    const down = vi.fn(async () => { throw new Error('network'); });
    await expect(findBoundAgent(nft(), { fetch: down, readBinding: binding() })).rejects.toThrow(FAILED);
  });

  it('refuses to answer when the chain says the agent is bound to something else, or cannot be read', async () => {
    const { findBoundAgent } = await load();
    const fetch = answer({ items: [item()] });
    await expect(findBoundAgent(nft(), { fetch, readBinding: binding(OTHER, 8n) })).rejects.toThrow(FAILED);
    await expect(findBoundAgent(nft(), { fetch, readBinding: binding(BOOA, 7n) })).rejects.toThrow(FAILED);
    const unreadable = vi.fn(async () => { throw new Error('rpc'); });
    await expect(findBoundAgent(nft(), { fetch, readBinding: unreadable })).rejects.toThrow(FAILED);
  });

  it('asks our own index for a BOOA on Ethereum and nothing else', async () => {
    const { findBoundAgent } = await load();
    const fetch = answer({ items: [] });
    const booaCheck = vi.fn(async () => 50905);
    expect(await findBoundAgent(nft({ contractAddress: BOOA, tokenId: '398' }), { fetch, readBinding: binding(), booaCheck })).toBe(50905);
    expect(booaCheck).toHaveBeenCalledWith('398');
    expect(fetch).not.toHaveBeenCalled();
    const cannot = vi.fn(async () => { throw new Error('index down'); });
    await expect(findBoundAgent(nft({ contractAddress: BOOA }), { fetch, readBinding: binding(), booaCheck: cannot })).rejects.toThrow('index down');
  });

  it('asks the explorer for the same address on Base, where it is not BOOA', async () => {
    const { findBoundAgent } = await load();
    const fetch = answer({ items: [] });
    const booaCheck = vi.fn(async () => 1);
    expect(await findBoundAgent(nft({ chainId: 8453, contractAddress: BOOA }), { fetch, readBinding: binding(), booaCheck })).toBeNull();
    expect(booaCheck).not.toHaveBeenCalled();
    expect(new URL(String(fetch.mock.calls[0][0])).searchParams.get('chain')).toBe('base');
  });

  it('has no source for a chain the explorer does not cover', async () => {
    const { findBoundAgent } = await load();
    const fetch = answer({ items: [item()] });
    expect(await findBoundAgent(nft({ chainId: 11011 }), { fetch, readBinding: binding() })).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('remembers a registration made in this tab before the explorer has seen it', async () => {
    const { findBoundAgent, rememberBoundAgent } = await load();
    const fetch = answer({ items: [] });
    const booaCheck = vi.fn(async () => null);
    rememberBoundAgent(nft(), 77);
    rememberBoundAgent(nft({ contractAddress: BOOA.toLowerCase(), tokenId: '5' }), 78);
    expect(await findBoundAgent(nft({ contractAddress: OTHER.toLowerCase() }), { fetch, readBinding: binding(), booaCheck })).toBe(77);
    expect(await findBoundAgent(nft({ contractAddress: BOOA, tokenId: '5' }), { fetch, readBinding: binding(), booaCheck })).toBe(78);
    expect(fetch).not.toHaveBeenCalled();
    expect(booaCheck).not.toHaveBeenCalled();
  });

  it('refuses to answer while a registration sent from this tab has not confirmed', async () => {
    const { findBoundAgent, rememberSent, forgetSent, rememberBoundAgent, ALREADY_SENT } = await load();
    const fetch = answer({ items: [] });
    const booaCheck = vi.fn(async () => null);
    rememberSent(nft());
    rememberSent(nft({ contractAddress: BOOA, tokenId: '5' }));
    await expect(findBoundAgent(nft(), { fetch, readBinding: binding(), booaCheck })).rejects.toThrow(ALREADY_SENT);
    await expect(findBoundAgent(nft({ contractAddress: BOOA, tokenId: '5' }), { fetch, readBinding: binding(), booaCheck })).rejects.toThrow(ALREADY_SENT);
    expect(fetch).not.toHaveBeenCalled();
    expect(booaCheck).not.toHaveBeenCalled();

    rememberBoundAgent(nft(), 91);
    expect(await findBoundAgent(nft(), { fetch, readBinding: binding(), booaCheck })).toBe(91);

    forgetSent(nft({ contractAddress: BOOA, tokenId: '5' }));
    expect(await findBoundAgent(nft({ contractAddress: BOOA, tokenId: '5' }), { fetch, readBinding: binding(), booaCheck })).toBeNull();
  });

  it('forgetting a send does not erase a registration that already confirmed', async () => {
    const { findBoundAgent, forgetSent, rememberBoundAgent } = await load();
    rememberBoundAgent(nft(), 91);
    forgetSent(nft());
    expect(await findBoundAgent(nft(), { fetch: answer({ items: [] }), readBinding: binding() })).toBe(91);
  });

  it('shares one memory with the Awaken page for a BOOA', async () => {
    const { findBoundAgent, rememberSent, rememberBoundAgent, ALREADY_SENT } = await load();
    const here = await import('@/lib/awakened-here');
    const fetch = answer({ items: [] });
    const booaCheck = vi.fn(async () => null);
    const booa = (tokenId: string) => nft({ contractAddress: BOOA, tokenId });

    here.rememberAwakening('11', 600);
    expect(await findBoundAgent(booa('11'), { fetch, readBinding: binding(), booaCheck })).toBe(600);
    here.rememberAwakening('12');
    await expect(findBoundAgent(booa('12'), { fetch, readBinding: binding(), booaCheck })).rejects.toThrow(ALREADY_SENT);
    expect(booaCheck).not.toHaveBeenCalled();

    rememberSent(booa('13'));
    rememberBoundAgent(booa('14'), 601);
    expect(here.awakenedHere()).toMatchObject({ '13': 0, '14': 601 });
  });
});
