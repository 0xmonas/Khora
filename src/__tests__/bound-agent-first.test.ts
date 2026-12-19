import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const REGISTRY = '0x8004a169fb4a3325136eb29fa0ceb6d2e539a432';
const ADAPTER = '0xde152afb7db5373f34876e1499fbd893a82dd336';
const HOLDER = '0x00000000000000000000000000000000000000a1';
const SELLER = '0x00000000000000000000000000000000000000b2';
const ZERO = '0x0000000000000000000000000000000000000000';

const store: Record<string, unknown> = {};
vi.mock('@/lib/server/redis', () => ({
  getRedis: () => ({
    get: async (k: string) => store[k] ?? null,
    set: async (k: string, v: unknown) => { store[k] = v; return 'OK'; },
  }),
}));

let awakening: { agentId: number; walletSetBy: string | null } | null = null;
const findAwakening = vi.fn(async () => awakening);
vi.mock('@/lib/server/awakened', () => ({ findAwakening }));
vi.mock('@/lib/server/eight004scan', () => ({ getAgentsByOwner: async () => [] }));

const origin = (tokenId: number) =>
  `data:application/json;base64,${Buffer.from(JSON.stringify({ name: 'Agent', nftOrigin: { contract: 'eip155:1:0xbc48fD45aAaf6549293056606397D351a100b222', tokenId, originalOwner: SELLER } })).toString('base64')}`;
const readContract = vi.fn(async ({ address, functionName, args }: { address: string; functionName: string; args: [bigint] }) => {
  const id = Number(args[0]);
  if (functionName === 'getAgentWallet') return ZERO;
  if (address.toLowerCase() === REGISTRY) {
    if (functionName === 'ownerOf') return id === 900 ? ADAPTER : SELLER;
    if (functionName === 'tokenURI') return origin(42);
  }
  if (functionName === 'ownerOf') return HOLDER;
  throw new Error(`unexpected ${functionName} on ${address}`);
});
vi.mock('viem', async (orig) => ({
  ...(await orig<typeof import('viem')>()),
  createPublicClient: () => ({ readContract, multicall: async () => [] }),
}));

async function status(chainId: string) {
  const { GET } = await import('@/app/api/agent-registry/[chainId]/[tokenId]/route');
  const res = await GET(new NextRequest(`https://booa.app/api/agent-registry/${chainId}/42`), { params: Promise.resolve({ chainId, tokenId: '42' }) });
  return res.json();
}

describe('which agent is the BOOA\'s agent', () => {
  beforeEach(() => {
    vi.resetModules();
    for (const k of Object.keys(store)) delete store[k];
    awakening = { agentId: 900, walletSetBy: null };
  });

  it('Ident shows the bound agent when a saved wallet-owned one also exists', async () => {
    store['agent:registry:1:42'] = { agentId: 7 };
    const { identAgentId } = await import('@/lib/server/ident-card');
    expect(await identAgentId(1, 42)).toBe(900);
  });

  it('Ident still shows the saved agent when nothing is bound', async () => {
    store['agent:registry:1:42'] = { agentId: 7 };
    awakening = null;
    const { identAgentId } = await import('@/lib/server/ident-card');
    expect(await identAgentId(1, 42)).toBe(7);
  });

  it('Ident on another chain shows that chain\'s saved agent', async () => {
    store['agent:registry:137:42'] = { agentId: 7 };
    const { identAgentId } = await import('@/lib/server/ident-card');
    expect(await identAgentId(137, 42)).toBe(7);
  });

  it('the status route reports the bound agent first', async () => {
    store['agent:registry:1:42'] = { agentId: 7, registeredBy: SELLER };
    const body = await status('1');
    expect(body.registrations[0].agentId).toBe(900);
    expect(body.bound).toBe(true);
    expect(body.controller).toBe(HOLDER);
  });

  it('the status route still reports the saved agent on a chain without an adapter', async () => {
    store['agent:registry:137:42'] = { agentId: 7, registeredBy: SELLER };
    const body = await status('137');
    expect(body.registrations[0].agentId).toBe(7);
    expect(body.bound).toBe(false);
  });
});
