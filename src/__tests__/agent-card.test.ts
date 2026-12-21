import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cardFromForm, booaForm, loadBooaForm, loadTokenForm, prefillFor, type CardForm } from '@/lib/agent-card';
import { skillLabelsToSlugs, domainLabelsToSlugs } from '@/lib/oasf-taxonomy';
import type { AgentService } from '@/types/agent';

const BOOA = '0xbc48fD45aAaf6549293056606397D351a100b222';
const OTHER = '0x9eb6E2025B64f340691e424b7fe7022fFDE12438';
const OWNER = '0x00000000000000000000000000000000000000A1';

// The builder Bridge carried inside its context before the two pages shared one.
function legacyBridgeCard(f: CardForm) {
  const cleaned = f.services.filter((s) => s.endpoint.trim() || s.name === 'OASF');
  const skillSlugs = skillLabelsToSlugs(f.skills);
  const domainSlugs = domainLabelsToSlugs(f.domains);
  let hasOASF = false;
  const enriched: AgentService[] = cleaned.map((s) => {
    if (s.name === 'OASF') {
      hasOASF = true;
      return { ...s, skills: Array.from(new Set([...(s.skills || []), ...skillSlugs])), domains: Array.from(new Set([...(s.domains || []), ...domainSlugs])) };
    }
    return s;
  });
  if (!hasOASF && (skillSlugs.length || domainSlugs.length)) {
    enriched.push({ name: 'OASF', endpoint: 'https://github.com/agntcy/oasf/', version: '0.8.0', skills: skillSlugs, domains: domainSlugs });
  }
  for (const svc of enriched) if (svc.name === 'OASF' && !svc.endpoint.trim()) svc.endpoint = 'https://github.com/agntcy/oasf/';
  return {
    type: 'https://eips.ethereum.org/EIPS/eip-8004#registration-v1',
    name: f.name,
    description: f.description,
    image: f.image,
    services: enriched,
    active: enriched.some((s) => s.endpoint?.trim() !== ''),
    x402Support: f.x402Support,
    supportedTrust: f.supportedTrust.length ? f.supportedTrust : undefined,
    updatedAt: Math.floor(Date.now() / 1000),
    registeredVia: 'https://booa.app',
  };
}

const form = (over: Partial<CardForm> = {}): CardForm => ({
  name: 'Agent', description: 'd', image: 'https://x/i.png', services: [], skills: [], domains: [], x402Support: false, supportedTrust: [], ...over,
});

const BOOA_TRAITS = [
  { trait_type: 'Name', value: 'Vex' },
  { trait_type: 'Description', value: 'A night courier.' },
  { trait_type: 'Creature', value: 'Fox' },
  { trait_type: 'Skill', value: 'Negotiation' },
  { trait_type: 'Skill', value: 'Data Analysis' },
  { trait_type: 'Domain', value: 'Finance' },
  { trait_type: 'Type', value: 'not a domain for a BOOA' },
  { trait_type: 'Hair', value: 'Short' },
];

describe('the agent card both pages write', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-19T12:00:00Z')); });
  afterEach(() => vi.useRealTimers());

  it('is byte for byte what Bridge wrote before, for every shape of form', () => {
    const cases: CardForm[] = [
      form(),
      form({ skills: ['Negotiation'], domains: ['Finance'] }),
      form({ services: [{ name: 'web', endpoint: 'https://a.example', version: '1' }, { name: 'MCP', endpoint: '  ', version: '1' }] }),
      form({ services: [{ name: 'OASF', endpoint: '', version: '0.8.0', skills: ['x/y'] }], skills: ['Negotiation'] }),
      form({ x402Support: true, supportedTrust: ['reputation'] }),
    ];
    for (const c of cases) expect(JSON.stringify(cardFromForm(c))).toBe(JSON.stringify(legacyBridgeCard(c)));
  });

  it('carries the NFT it belongs to and the registry it is on, in that order, after the form fields', () => {
    const origin = { contract: `eip155:8453:${OTHER}`, tokenId: 7, originalOwner: OWNER.toLowerCase() };
    const card = cardFromForm(form(), origin, { agentRegistry: 'eip155:8453:0x8004' });
    expect(Object.keys(card).slice(-2)).toEqual(['nftOrigin', 'registrations']);
    expect(card.nftOrigin).toEqual(origin);
    expect(card.registrations).toEqual([{ agentRegistry: 'eip155:8453:0x8004' }]);
    expect(cardFromForm(form(), origin, { agentId: 12, agentRegistry: 'r' }).registrations).toEqual([{ agentId: 12, agentRegistry: 'r' }]);
  });

  it('keeps a stored origin exactly as it was written', () => {
    const stored = { contract: `eip155:1:${BOOA}`, tokenId: '7', originalOwner: OWNER };
    expect(cardFromForm(form(), stored).nftOrigin).toEqual(stored);
  });

  it('gives a BOOA the same card from Awaken and from Bridge', () => {
    const origin = { contract: `eip155:1:${BOOA}`, tokenId: 398, originalOwner: OWNER.toLowerCase() };
    const registry = { agentRegistry: 'eip155:1:0x8004A169FB4a3325136EB29fA0ceB6D2e539a432' };
    const fromAwaken = cardFromForm(booaForm(BOOA_TRAITS, 'BOOA #398', '398'), origin, registry);
    const listed = { contractAddress: BOOA, tokenId: '398', name: 'BOOA #398', description: 'list text', image: 'https://cdn/x.png', collection: 'BOOA', chain: 'ethereum', raw: { attributes: BOOA_TRAITS } };
    const fromBridge = cardFromForm(prefillFor(listed), origin, registry);
    expect(fromBridge).toEqual(fromAwaken);
    expect(fromAwaken).toMatchObject({ name: 'BOOA #398', description: 'A night courier.', image: 'https://booa.app/api/booa-image/398' });
    expect(JSON.stringify(fromAwaken.services)).not.toContain('not a domain');
  });

  it('fills the form of another collection from its own metadata', () => {
    const f = prefillFor({
      contractAddress: OTHER, tokenId: '7', name: '', description: 'An ape.', image: 'ipfs://x', collection: 'Apes', chain: 'base',
      raw: { attributes: [{ trait_type: 'Class', value: 'Negotiation' }, { trait_type: 'Realm', value: 'Finance' }, { trait_type: 'Fur', value: 'Gold' }] },
    });
    expect(f).toEqual({ name: 'Apes #7', description: '', image: 'ipfs://x', services: [], skills: ['Negotiation'], domains: ['Finance'], x402Support: false, supportedTrust: [] });
  });

  it('never fills the persona of another collection with the collection text', () => {
    const f = prefillFor({ contractAddress: OTHER, tokenId: '7', name: 'Ape #7', description: 'Ten thousand apes on a chain.', image: '', collection: 'Apes', chain: 'base', raw: { attributes: [] } });
    expect(f.description).toBe('');
  });

  it('fills the form of an NFT whose metadata is written on chain from the chain, not the indexer copy', async () => {
    const listed = { contractAddress: OTHER, tokenId: '942', name: 'The Manings', description: 'Collection text', image: 'https://res.cloudinary.com/blank', collection: 'The Manings', chain: 'ethereum', raw: { attributes: [] } };
    const live = vi.fn(async (_url: string | URL | Request) => new Response(JSON.stringify({ onchain: true, collection: 'The Manings', name: 'The Manings #942', description: 'Collection text', image: 'data:image/svg+xml;base64,AAAA', attributes: [{ trait_type: 'Class', value: 'Explorer' }] })));
    const out = await loadTokenForm(listed, { chain: 'mainnet', contract: OTHER.toLowerCase(), tokenId: '942' }, live as unknown as typeof fetch);
    expect(String(live.mock.calls[0][0])).toBe(`/api/nft-token?chain=mainnet&contract=${OTHER.toLowerCase()}&tokenId=942`);
    expect(out.collection).toBe('The Manings');
    expect(out.form).toMatchObject({ name: 'The Manings #942', description: '', image: 'data:image/svg+xml;base64,AAAA', skills: ['Explorer'] });

    const elsewhere = vi.fn(async () => new Response(JSON.stringify({ onchain: false, collection: 'Apes' })));
    const kept = await loadTokenForm(listed, { chain: 'mainnet', contract: OTHER.toLowerCase(), tokenId: '942' }, elsewhere as unknown as typeof fetch);
    expect(kept).toEqual({ form: prefillFor(listed), collection: 'Apes' });

    const down = vi.fn(async () => new Response('{}', { status: 502 }));
    expect(await loadTokenForm(listed, { chain: 'mainnet', contract: OTHER.toLowerCase(), tokenId: '942' }, down as unknown as typeof fetch)).toEqual({ form: prefillFor(listed), collection: 'The Manings' });
  });

  it('writes a semver OASF version on every page, as Awaken always did', () => {
    const card = cardFromForm(form({ services: [{ name: 'OASF', endpoint: 'https://github.com/agntcy/oasf/', version: '1' }] }));
    expect(card.services[0].version).toBe('0.8.0');
  });

  it('loads a BOOA form from its live traits, the one source both pages use', async () => {
    const live = vi.fn(async (_url: string | URL | Request) => new Response(JSON.stringify({ name: 'Vex the Courier', attributes: BOOA_TRAITS })));
    const f = await loadBooaForm('398', 'BOOA #398', live as unknown as typeof fetch);
    expect(String(live.mock.calls[0][0])).toBe('/api/booa-token?network=mainnet&tokenId=398');
    expect(f).toEqual(booaForm(BOOA_TRAITS, 'Vex the Courier', '398'));
    const unnamed = vi.fn(async () => new Response(JSON.stringify({ attributes: BOOA_TRAITS })));
    expect((await loadBooaForm('398', 'BOOA #398', unnamed as unknown as typeof fetch)).name).toBe('BOOA #398');
  });

  it('refuses to make a BOOA card when its traits cannot be read', async () => {
    const down = vi.fn(async () => new Response('x', { status: 503 }));
    await expect(loadBooaForm('398', 'BOOA #398', down as unknown as typeof fetch)).rejects.toThrow('Could not load BOOA traits. Try again.');
    const empty = vi.fn(async () => new Response(JSON.stringify({ name: 'x', attributes: [] })));
    await expect(loadBooaForm('398', 'BOOA #398', empty as unknown as typeof fetch)).rejects.toThrow('BOOA traits unavailable. Try again.');
  });
});
