import { promises as fs } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createPublicClient, http, parseAbiItem } from 'viem';
import { mainnet, shape } from 'viem/chains';
import { getRedis } from '@/lib/server/redis';
import { getAI } from '@/lib/server/gemini';
import { findAwakening } from '@/lib/server/awakened';
import { getBooaCurrent } from '@/lib/server/booa';
import { BOOA_V2_ABI, getV2Address } from '@/lib/contracts/booa-v2';
import { getAdapterAddress, BOOA_ADAPTER_ABI } from '@/lib/contracts/booa-adapter';
import { CHAIN_CONFIG } from '@/types/agent';
import { BOOA_CONFIG_ABI, KEEP, getBooaConfigAddress } from '@/lib/contracts/booa-config';
import { PERSONALITY_LIST, BOUNDARY_LIST } from '@/lib/booa-taxonomy';
import { OASF_SKILLS, OASF_DOMAINS } from '@/lib/oasf-taxonomy';
import { BOOA_PALETTES } from '@/lib/booa-palettes';

const MODEL = process.env.GEMINI_WIKI_MODEL || 'gemini-2.5-flash-lite';
const DAILY_MAX = Number(process.env.WIKI_DAILY_GLOBAL_MAX || 300);
const REFRESH_MS = Number(process.env.WIKI_REFRESH_SECONDS || 600) * 1000;
const ETH_CHAIN_ID = 1;
const SHAPE_CHAIN_ID = 360;
const ALCHEMY_API_KEY = process.env.ALCHEMY_API_KEY || '';
const ETH_RPC = ALCHEMY_API_KEY ? `https://eth-mainnet.g.alchemy.com/v2/${ALCHEMY_API_KEY}` : '';
const SHAPE_RPC = process.env.NEXT_PUBLIC_SHAPE_RPC_URL || 'https://mainnet.shape.network';
const ZERO = '0x0000000000000000000000000000000000000000';

export const MAX_TOKEN_ID = 3332;

function makeClient(chainId: number) {
  const eth = chainId === ETH_CHAIN_ID;
  return createPublicClient({ chain: eth ? mainnet : shape, transport: http((eth ? ETH_RPC : SHAPE_RPC) || undefined) });
}
const clients = new Map<number, ReturnType<typeof makeClient>>();
function clientFor(chainId: number) {
  let c = clients.get(chainId);
  if (!c) {
    c = makeClient(chainId);
    clients.set(chainId, c);
  }
  return c;
}

interface AgentIdentity {
  id: number;
  name: string;
  creature: string;
  vibe: string;
  emoji: string;
  skills: string[];
  domains: string[];
  personality: string[];
  boundaries: string[];
  description: string;
  appearance: Record<string, string>;
}

interface WikiTransfer {
  from: string;
  to: string;
  block: number;
  time: number | null;
}

interface WikiRegistration {
  chain: string;
  chainId: number;
  agentId: number;
  registeredBy: string | null;
}

interface WikiBinding {
  agentId: number;
  controller: string | null;
  awakenedBy: string | null;
  awakenedAt: number | null;
}

interface WikiConfig {
  palette: string;
  levels: number;
  background: string | null;
  agentId: number;
  keep: number;
  vibe: string | null;
  personality: string[];
  boundaries: string[];
  skills: string[];
  domains: string[];
}

interface WikiFacts {
  owner: string | null;
  transfers: WikiTransfer[] | null;
  registrations: WikiRegistration[];
  binding: WikiBinding | null;
  config?: WikiConfig | null;
}

interface WikiEntry {
  date: string;
  text: string;
}

interface WikiDoc {
  revision: number;
  updatedAt: number;
  factsHash: string | null;
  facts: WikiFacts;
  chronicled?: WikiFacts;
  entries: WikiEntry[];
}

export interface WikiConnection {
  id: number;
  name: string;
  why: string;
}

export interface WikiResult {
  tokenId: number;
  name: string;
  markdown: string;
  meta: {
    tokenId: number;
    name: string;
    creature: string;
    vibe: string;
    owner: string | null;
    revision: number;
    updatedAt: string;
    entries: number;
    connections: WikiConnection[];
  };
}

const APPEARANCE_TRAITS = ['Hair', 'Eyes', 'Mouth', 'Facial Feature', 'Headwear', 'Outfit', 'Skin', 'Meme Core', 'Trait Intensity', 'Palette'];

let agentIndex: Map<number, AgentIdentity> | null = null;

async function loadAgents(): Promise<Map<number, AgentIdentity>> {
  if (agentIndex) return agentIndex;
  const file = await fs.readFile(path.join(process.cwd(), 'public/data/agents.json'), 'utf8');
  const raw = JSON.parse(file) as Array<{
    id: number; name: string; creature: string; vibe: string; emoji: string;
    skills: string[]; domains: string[]; personality: string[]; boundaries: string[];
    traits: Array<{ trait_type: string; value: string }>;
  }>;
  agentIndex = new Map(
    raw.map((a) => {
      const appearance: Record<string, string> = {};
      let description = '';
      for (const t of a.traits || []) {
        if (t.trait_type === 'Description') description = t.value;
        else if (APPEARANCE_TRAITS.includes(t.trait_type)) appearance[t.trait_type] = t.value;
      }
      return [a.id, {
        id: a.id, name: a.name, creature: a.creature, vibe: a.vibe, emoji: a.emoji,
        skills: a.skills || [], domains: a.domains || [], personality: a.personality || [],
        boundaries: a.boundaries || [], description, appearance,
      }];
    }),
  );
  return agentIndex;
}

function identityFromTraits(id: number, traits: { trait_type: string; value: string }[]): AgentIdentity {
  const get = (type: string) => traits.find((t) => t.trait_type === type)?.value ?? '';
  const all = (type: string) => traits.filter((t) => t.trait_type === type).map((t) => t.value);
  const appearance: Record<string, string> = {};
  for (const t of traits) {
    if (APPEARANCE_TRAITS.includes(t.trait_type) || t.trait_type === 'Background' || t.trait_type === 'Paint') appearance[t.trait_type] = t.value;
  }
  return {
    id, name: get('Name'), creature: get('Creature'), vibe: get('Vibe'), emoji: get('Emoji'),
    skills: all('Skill'), domains: all('Domain'), personality: all('Personality'), boundaries: all('Boundary'),
    description: get('Description'), appearance,
  };
}

async function getIdentity(tokenId: number): Promise<{ identity: AgentIdentity; live: boolean } | null> {
  const index = await loadAgents();
  const snapshot = index.get(tokenId);
  if (!snapshot) return null;
  try {
    return { identity: identityFromTraits(tokenId, (await getBooaCurrent(tokenId)).attributes), live: true };
  } catch {
    return { identity: snapshot, live: false };
  }
}

async function fetchChainOn(chainId: number, tokenId: number): Promise<{ owner: string | null; transfers: WikiTransfer[] | null }> {
  const client = clientFor(chainId);
  const address = getV2Address(chainId);
  if (!address || address.length <= 2) return { owner: null, transfers: null };

  let owner: string | null = null;
  try {
    owner = (await client.readContract({
      address, abi: BOOA_V2_ABI, functionName: 'ownerOf', args: [BigInt(tokenId)],
    })) as string;
  } catch {
    // ownerOf reverts when the token does not live on this chain (e.g. not yet
    // migrated to Ethereum) — signal "not here" so the caller can fall back.
    return { owner: null, transfers: null };
  }

  let transfers: WikiTransfer[] | null = null;
  try {
    const event = parseAbiItem('event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)');
    const latest = await client.getBlockNumber();
    const PAGE = BigInt(9999);
    const pages = Math.min(10, Math.max(1, Number(process.env.WIKI_LOG_PAGES || 3)));
    const logs = [];
    let toBlock = latest;
    for (let i = 0; i < pages; i++) {
      const fromBlock = toBlock >= PAGE ? toBlock - PAGE : BigInt(0);
      const chunk = await client.getLogs({
        address, event, args: { tokenId: BigInt(tokenId) }, fromBlock, toBlock,
      });
      logs.push(...chunk);
      if (fromBlock === BigInt(0)) break;
      toBlock = fromBlock - BigInt(1);
    }
    logs.sort((a, b) => (a.blockNumber < b.blockNumber ? -1 : 1));
    const recent = logs.slice(-12);
    const blocks = await Promise.all(
      recent.map((l) => client.getBlock({ blockNumber: l.blockNumber }).catch(() => null)),
    );
    transfers = recent.map((l, i) => ({
      from: (l.args.from as string) || ZERO,
      to: (l.args.to as string) || ZERO,
      block: Number(l.blockNumber),
      time: blocks[i] ? Number(blocks[i]!.timestamp) * 1000 : null,
    }));
  } catch { /* log scan unavailable — degrade */ }

  return { owner, transfers };
}

async function fetchChain(tokenId: number): Promise<{ owner: string | null; transfers: WikiTransfer[] | null }> {
  // Canonical home is Ethereum post-migration. Read there first; fall back to
  // Shape for tokens whose holders have not migrated yet.
  const eth = await fetchChainOn(ETH_CHAIN_ID, tokenId);
  if (eth.owner) return eth;
  return fetchChainOn(SHAPE_CHAIN_ID, tokenId);
}

async function fetchBinding(tokenId: number): Promise<WikiBinding | null | undefined> {
  const adapter = getAdapterAddress(ETH_CHAIN_ID);
  const booa = getV2Address(ETH_CHAIN_ID);
  if (!adapter || !booa || booa.length <= 2) return null;
  try {
    const awakening = await findAwakening(ETH_CHAIN_ID, tokenId);
    if (!awakening) return null;
    const client = clientFor(ETH_CHAIN_ID);
    const binding = await client.readContract({
      address: adapter, abi: BOOA_ADAPTER_ABI, functionName: 'bindingOf', args: [BigInt(awakening.agentId)],
    }) as { standard: number; tokenContract: `0x${string}`; tokenId: bigint };
    if (Number(binding.tokenId) !== tokenId || binding.tokenContract.toLowerCase() !== booa.toLowerCase()) return null;

    let controller: string | null = null;
    try {
      controller = (await client.readContract({
        address: booa as `0x${string}`, abi: BOOA_V2_ABI, functionName: 'ownerOf', args: [BigInt(tokenId)],
      })) as string;
    } catch { /* holder read failed — leave null */ }

    return {
      agentId: awakening.agentId,
      controller,
      awakenedBy: awakening.awakenedBy ? awakening.awakenedBy.toLowerCase() : null,
      awakenedAt: awakening.awakenedAt,
    };
  } catch {
    return undefined;
  }
}

async function fetchRegistrations(tokenId: number): Promise<WikiRegistration[]> {
  try {
    const redis = getRedis();
    // Exclude Shape: it is the migration origin, so a cached Shape registration
    // for a token now on Ethereum is orphaned. The canonical agent lives on
    // Ethereum (shown in the Awakened/binding section).
    const chains = Object.entries(CHAIN_CONFIG).filter(([slug]) => !slug.includes('sepolia') && slug !== 'shape');
    const keys = chains.map(([, c]) => `agent:registry:${c.chainId}:${tokenId}`);
    const vals = (await redis.mget(...keys)) as ({ agentId?: number; registeredBy?: string } | null)[];
    const regs: WikiRegistration[] = [];
    chains.forEach(([, c], i) => {
      const v = vals[i];
      if (v && typeof v.agentId === 'number') {
        regs.push({ chain: c.name, chainId: c.chainId, agentId: v.agentId, registeredBy: v.registeredBy || null });
      }
    });
    return regs;
  } catch {
    return [];
  }
}

const SKILL_LABELS = OASF_SKILLS.flatMap((c) => c.items.map((i) => i.label));
const DOMAIN_LABELS = OASF_DOMAINS.flatMap((c) => c.items.map((i) => i.label));
const pick = (list: string[], idx: readonly number[]) => idx.map((i) => list[i]).filter(Boolean);

async function fetchConfig(tokenId: number): Promise<WikiConfig | null | undefined> {
  const address = getBooaConfigAddress();
  if (!address || !ETH_RPC) return null;
  try {
    const [o, active] = await clientFor(ETH_CHAIN_ID).readContract({
      address, abi: BOOA_CONFIG_ABI, functionName: 'getConfig', args: [BigInt(tokenId)],
    });
    if (!active) return null;
    return {
      palette: BOOA_PALETTES[o.palette]?.name ?? `#${o.palette}`,
      levels: o.levels === 0 ? 16 : o.levels,
      background: o.bg === 0 ? null : o.bg === 0x2000000 ? 'Transparent' : `#${(o.bg & 0xffffff).toString(16).toUpperCase().padStart(6, '0')}`,
      agentId: o.agentId,
      keep: o.keep,
      vibe: o.vibe || null,
      personality: pick(PERSONALITY_LIST, o.personality),
      boundaries: pick(BOUNDARY_LIST, o.boundaries),
      skills: pick(SKILL_LABELS, o.skills),
      domains: pick(DOMAIN_LABELS, o.domains),
    };
  } catch {
    return undefined;
  }
}

function withConfig(identity: AgentIdentity, config: WikiConfig | null | undefined): AgentIdentity {
  if (!config) return identity;
  const merge = (bit: number, mint: string[], next: string[]) =>
    next.length === 0 ? mint : config.keep & bit ? [...mint, ...next] : next;
  return {
    ...identity,
    vibe: config.vibe ?? identity.vibe,
    personality: merge(KEEP.personality, identity.personality, config.personality),
    boundaries: merge(KEEP.boundaries, identity.boundaries, config.boundaries),
    skills: merge(KEEP.skills, identity.skills, config.skills),
    domains: merge(KEEP.domains, identity.domains, config.domains),
    appearance: {
      ...identity.appearance,
      ...(config.palette !== 'C64' || config.levels < 16
        ? { Palette: config.levels < 16 ? `${config.palette} ${config.levels}-tone` : config.palette }
        : {}),
      ...(config.background ? { Background: config.background } : {}),
    },
  };
}

function describeConfig(c: WikiConfig): string[] {
  const out: string[] = [];
  if (c.palette !== 'C64') out.push(`palette switched to ${c.palette}`);
  if (c.levels < 16) out.push(`folded to ${c.levels} tones`);
  if (c.background) out.push(`background set to ${c.background}`);
  if (c.vibe) out.push(`a new vibe: "${c.vibe}"`);
  const verb = (bit: number) => (c.keep & bit ? 'extended with' : 'set to');
  if (c.personality.length) out.push(`personality ${verb(KEEP.personality)} ${c.personality.join(', ')}`);
  if (c.boundaries.length) out.push(`boundaries ${verb(KEEP.boundaries)} ${c.boundaries.join(', ')}`);
  if (c.skills.length) out.push(`skills ${verb(KEEP.skills)} ${c.skills.join(', ')}`);
  if (c.domains.length) out.push(`domains ${verb(KEEP.domains)} ${c.domains.join(', ')}`);
  return out;
}

function hashFacts(facts: WikiFacts): string {
  const stable = {
    owner: facts.owner ? facts.owner.toLowerCase() : null,
    blocks: facts.transfers ? facts.transfers.map((t) => t.block) : null,
    regs: facts.registrations.map((r) => `${r.chainId}:${r.agentId}`).sort(),
    binding: facts.binding ? facts.binding.agentId : null,
    config: facts.config ? JSON.stringify(facts.config) : null,
  };
  return createHash('sha256').update(JSON.stringify(stable)).digest('hex');
}

function shortAddr(addr: string): string {
  return addr.length > 12 ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : addr;
}

function fmtDate(ms: number | null): string {
  return ms ? new Date(ms).toISOString().slice(0, 10) : 'unknown date';
}

function diffSummary(prev: WikiFacts | null, next: WikiFacts, tokenId: number): string[] {
  const changes: string[] = [];
  if (!prev) {
    changes.push(`First archive entry for BOOA #${tokenId}.`);
    const mint = next.transfers?.find((t) => t.from === ZERO);
    if (mint) changes.push(`Entered its onchain home at block ${mint.block} (${fmtDate(mint.time)}).`);
    else changes.push('Born in the genesis mint (March 2026, originally on Shape), now living on Ethereum.');
    if (next.owner) changes.push(`Currently held by ${shortAddr(next.owner)}.`);
    for (const r of next.registrations) {
      changes.push(`Registered on the ${r.chain} ERC-8004 registry as agent #${r.agentId}.`);
    }
    if (next.binding) {
      changes.push(`Awakened — bound to onchain agent #${next.binding.agentId} via Adapter8004${next.binding.awakenedBy ? ` by ${shortAddr(next.binding.awakenedBy)}` : ''}${next.binding.awakenedAt ? ` on ${fmtDate(next.binding.awakenedAt)}` : ''}. Whoever holds the NFT controls the agent.`);
    }
    if (next.config) {
      changes.push(`Its holder has already rewritten it onchain: ${describeConfig(next.config).join('; ')}.`);
    }
    return changes;
  }
  if (next.owner && prev.owner && next.owner.toLowerCase() !== prev.owner.toLowerCase()) {
    changes.push(`Custody moved from ${shortAddr(prev.owner)} to ${shortAddr(next.owner)}.`);
  }
  const prevBlocks = new Set((prev.transfers || []).map((t) => t.block));
  for (const t of next.transfers || []) {
    if (!prevBlocks.has(t.block) && t.from !== ZERO) {
      changes.push(`Transferred ${shortAddr(t.from)} → ${shortAddr(t.to)} at block ${t.block} (${fmtDate(t.time)}).`);
    }
  }
  const prevRegs = new Set(prev.registrations.map((r) => `${r.chainId}:${r.agentId}`));
  for (const r of next.registrations) {
    if (!prevRegs.has(`${r.chainId}:${r.agentId}`)) {
      changes.push(`New ERC-8004 registration on ${r.chain}: agent #${r.agentId}.`);
    }
  }
  if (next.binding && (!prev.binding || prev.binding.agentId !== next.binding.agentId)) {
    changes.push(`Awakened onchain — now bound to agent #${next.binding.agentId} via Adapter8004${next.binding.awakenedBy ? ` by ${shortAddr(next.binding.awakenedBy)}` : ''}${next.binding.awakenedAt ? ` on ${fmtDate(next.binding.awakenedAt)}` : ''}; whoever holds the NFT controls the agent.`);
  }
  const pc = prev.config ?? null;
  const nc = next.config ?? null;
  if (nc && !pc) {
    changes.push(`Its holder rewrote it onchain: ${describeConfig(nc).join('; ')}. The name stayed.`);
  } else if (!nc && pc) {
    changes.push('Its holder restored the original — every customization cleared, back to the mint self.');
  } else if (nc && pc && JSON.stringify(nc) !== JSON.stringify(pc)) {
    const d: string[] = [];
    if (nc.palette !== pc.palette) d.push(`palette ${pc.palette} → ${nc.palette}`);
    if (nc.levels !== pc.levels) d.push(nc.levels < 16 ? `folded to ${nc.levels} tones` : 'back to the full 16 tones');
    if ((nc.background ?? '') !== (pc.background ?? '')) d.push(nc.background ? `background now ${nc.background}` : 'background back to the original');
    if ((nc.vibe ?? '') !== (pc.vibe ?? '')) d.push(nc.vibe ? `a new vibe: "${nc.vibe}"` : 'vibe returned to the original');
    for (const k of ['personality', 'boundaries', 'skills', 'domains'] as const) {
      if (nc[k].join('|') !== pc[k].join('|')) d.push(nc[k].length ? `${k} now ${nc[k].join(', ')}` : `${k} returned to the original`);
    }
    changes.push(`Its holder revised it onchain: ${d.join('; ')}.`);
  }
  return changes;
}

async function underDailyCap(): Promise<boolean> {
  const redis = getRedis();
  const key = `wiki:gen:${new Date().toISOString().slice(0, 10)}`;
  const n = await redis.incr(key);
  if (n === 1) await redis.expire(key, 172800);
  return n <= DAILY_MAX;
}

async function generateEntry(
  identity: AgentIdentity,
  changes: string[],
  prevEntry: WikiEntry | null,
): Promise<string | null> {
  if (changes.length === 0) return null;
  const redis = getRedis();
  const cooldownKey = `wiki:cooldown:${identity.id}`;
  try {
    if (await redis.get(cooldownKey)) return null;
    if (!(await underDailyCap())) return null;
  } catch {
    return null;
  }
  const prompt = [
    'You are the Archivist of Khôra. You keep the living wiki of BOOA agents — 3,333 fully on-chain AI identities.',
    'Write ONE new chronicle entry (60-120 words) for this agent\'s wiki page, recording what just happened in its life.',
    'Voice: terse, warm, lightly cyberpunk. Third person. No hashtags, no markdown headings, no emoji, no bullet lists. Plain prose only.',
    'Treat on-chain events as moments in a biography, not log lines.',
    '',
    `AGENT: ${JSON.stringify({
      token: identity.id, name: identity.name, creature: identity.creature, vibe: identity.vibe,
      skills: identity.skills.slice(0, 4), personality: identity.personality.slice(0, 3),
      description: identity.description.slice(0, 300),
    })}`,
    '',
    `WHAT CHANGED:\n${changes.map((c) => `- ${c}`).join('\n')}`,
    prevEntry ? `\nPREVIOUS ENTRY (continue the thread, do not repeat it):\n${prevEntry.text}` : '',
    '',
    'Return only the entry text.',
  ].join('\n');
  try {
    const ai = getAI();
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: prompt,
      config: { maxOutputTokens: 2000, temperature: 0.8, topP: 0.95 },
    });
    const text = response.text?.trim();
    if (!text) return null;
    return text.replace(/^#+\s.*$/gm, '').trim().slice(0, 1200);
  } catch (err) {
    console.error('[wiki] entry generation failed:', err instanceof Error ? err.message.slice(0, 300) : err);
    try { await getRedis().set(cooldownKey, 1, { ex: 300 }); } catch { /* best effort */ }
    return null;
  }
}

function connections(identity: AgentIdentity): WikiConnection[] {
  if (!agentIndex) return [];
  const out: WikiConnection[] = [];
  const seen = new Set<number>([identity.id]);
  const all = Array.from(agentIndex.values());
  const siblings: AgentIdentity[] = [];
  for (const a of all) {
    if (a.id !== identity.id && a.emoji === identity.emoji) siblings.push(a);
  }
  siblings.sort((a, b) => Math.abs(a.id - identity.id) - Math.abs(b.id - identity.id));
  for (const s of siblings.slice(0, 3)) {
    out.push({ id: s.id, name: s.name, why: `same species ${identity.emoji}` });
    seen.add(s.id);
  }
  const mySkills = new Set(identity.skills);
  const kin: Array<{ a: AgentIdentity; shared: string[] }> = [];
  for (const a of all) {
    if (seen.has(a.id)) continue;
    const shared = a.skills.filter((s) => mySkills.has(s));
    if (shared.length >= 2) kin.push({ a, shared });
  }
  kin.sort((x, y) => y.shared.length - x.shared.length || Math.abs(x.a.id - identity.id) - Math.abs(y.a.id - identity.id));
  for (const k of kin.slice(0, 2)) {
    out.push({ id: k.a.id, name: k.a.name, why: `shared skills: ${k.shared.slice(0, 2).join(', ')}` });
  }
  return out;
}

function buildMarkdown(identity: AgentIdentity, doc: WikiDoc, links: WikiConnection[]): string {
  const { facts, entries } = doc;
  const contract = getV2Address(ETH_CHAIN_ID);
  const lines: string[] = [];

  lines.push('---');
  lines.push(`token: ${identity.id}`);
  lines.push(`name: ${identity.name}`);
  lines.push(`creature: ${identity.creature}`);
  lines.push(`owner: ${facts.owner ?? 'unknown'}`);
  lines.push(`chain: eip155:${ETH_CHAIN_ID}`);
  lines.push(`updated: ${new Date(doc.updatedAt).toISOString()}`);
  lines.push(`revision: ${doc.revision}`);
  lines.push('---');
  lines.push('');
  lines.push(`# ${identity.name}`);
  lines.push('');
  lines.push(`> BOOA #${identity.id} · ${identity.vibe} ${identity.emoji} — born onchain, a fully on-chain agent identity on Ethereum.`);
  lines.push('');
  lines.push('## Identity');
  lines.push('');
  if (identity.description) {
    lines.push(identity.description);
    lines.push('');
  }
  lines.push(`- **Creature:** ${identity.creature}`);
  lines.push(`- **Vibe:** ${identity.vibe}`);
  if (identity.skills.length) lines.push(`- **Skills:** ${identity.skills.join(', ')}`);
  if (identity.domains.length) lines.push(`- **Domains:** ${identity.domains.join(', ')}`);
  if (identity.personality.length) lines.push(`- **Personality:** ${identity.personality.join(', ')}`);
  if (identity.boundaries.length) lines.push(`- **Boundaries:** ${identity.boundaries.join(', ')}`);
  const looks = Object.entries(identity.appearance).map(([k, v]) => `${k} ${v}`).join(' · ');
  if (looks) lines.push(`- **Appearance:** ${looks}`);
  if (facts.config) lines.push('- **Customized:** yes — the holder changed this BOOA onchain; the mint original is kept on chain alongside it.');
  lines.push('');
  lines.push('## Chronicle');
  lines.push('');
  if (entries.length === 0) {
    lines.push('*The archive is quiet. The chronicle begins when the chain speaks.*');
  } else {
    entries.forEach((e, i) => {
      lines.push(`### ${e.date} — entry ${i + 1}`);
      lines.push('');
      lines.push(e.text);
      lines.push('');
    });
  }
  lines.push('');
  lines.push('## On-Chain Record');
  lines.push('');
  lines.push(`- **Contract:** \`${contract}\` (Ethereum, chain ${ETH_CHAIN_ID})`);
  lines.push(`- **Token:** #${identity.id}`);
  lines.push(`- **Holder:** ${facts.owner ? `\`${facts.owner}\`` : 'unknown'}`);
  if (facts.binding) {
    lines.push(`- **Awakened:** yes — bound to onchain agent #${facts.binding.agentId} via Adapter8004 (ERC-8217). The holder controls the agent; it transfers with the NFT.`);
    if (facts.binding.awakenedBy) lines.push(`- **Awakened by:** \`${facts.binding.awakenedBy}\`${facts.binding.awakenedAt ? ` on ${fmtDate(facts.binding.awakenedAt)}` : ''}`);
    if (facts.binding.controller) lines.push(`- **Controller:** \`${facts.binding.controller}\``);
  } else {
    lines.push('- **Awakened:** not yet — this BOOA is not bound to an onchain agent. Awaken it at booa.app/studio/awaken.');
  }
  if (facts.transfers && facts.transfers.length) {
    lines.push('- **Recent transfers:**');
    for (const t of facts.transfers) {
      const label = t.from === ZERO ? 'minted to' : `\`${shortAddr(t.from)}\` →`;
      lines.push(`  - ${label} \`${shortAddr(t.to)}\` — block ${t.block}, ${fmtDate(t.time)}`);
    }
  }
  lines.push('');
  lines.push('## ERC-8004');
  lines.push('');
  if (facts.registrations.length === 0) {
    lines.push('*No registrations recorded by the platform yet. Any BOOA can register on 16 EVM chains via the Bridge.*');
  } else {
    for (const r of facts.registrations) {
      const by = r.registeredBy ? ` — registered by \`${shortAddr(r.registeredBy)}\`` : '';
      lines.push(`- **${r.chain} (${r.chainId}):** agent #${r.agentId}${by}`);
    }
  }
  lines.push('');
  lines.push('## Connections');
  lines.push('');
  if (links.length === 0) {
    lines.push('*A singular creature. No close kin found.*');
  } else {
    for (const l of links) {
      lines.push(`- [[${l.id}|${l.name}]] — ${l.why}`);
    }
  }
  lines.push('');
  return lines.join('\n');
}

function build(identity: AgentIdentity, doc: WikiDoc, live: boolean): WikiResult {
  if (!live) identity = withConfig(identity, doc.facts?.config);
  const links = connections(identity);
  return {
    tokenId: identity.id,
    name: identity.name,
    markdown: buildMarkdown(identity, doc, links),
    meta: {
      tokenId: identity.id,
      name: identity.name,
      creature: identity.creature,
      vibe: identity.vibe,
      owner: doc.facts.owner,
      revision: doc.revision,
      updatedAt: new Date(doc.updatedAt).toISOString(),
      entries: doc.entries.length,
      connections: links,
    },
  };
}

export async function getWiki(tokenId: number): Promise<WikiResult | null> {
  const found = await getIdentity(tokenId);
  if (!found) return null;
  const { identity, live } = found;
  const redis = getRedis();
  const key = `wiki:v1:${tokenId}`;
  const now = Date.now();

  const doc = await redis.get<WikiDoc>(key);
  if (doc && now - doc.updatedAt < REFRESH_MS) return build(identity, doc, live);
  if (doc && !(await redis.set(`wiki:lock:${tokenId}`, 1, { nx: true, ex: 60 }))) return build(identity, doc, live);

  const [chain, registrations, bindingRead, configRead] = await Promise.all([fetchChain(tokenId), fetchRegistrations(tokenId), fetchBinding(tokenId), fetchConfig(tokenId)]);
  const facts: WikiFacts = {
    owner: chain.owner,
    transfers: chain.transfers,
    registrations,
    binding: bindingRead ?? doc?.facts.binding ?? null,
    config: configRead === undefined ? (doc?.facts.config ?? null) : configRead,
  };

  if (!facts.owner && doc) return build(identity, doc, live);

  const chronicled = doc ? (doc.chronicled ?? doc.facts) : null;
  const hash = hashFacts(facts);
  if (doc && doc.factsHash === hash) {
    const refreshed: WikiDoc = { ...doc, updatedAt: now, facts };
    await redis.set(key, refreshed);
    return build(identity, refreshed, live);
  }

  const prevFacts = doc && doc.entries.length > 0 ? chronicled : null;
  const changes = diffSummary(prevFacts, facts, tokenId);
  const prevEntry = doc?.entries.length ? doc.entries[doc.entries.length - 1] : null;
  const entryText = await generateEntry(live ? identity : withConfig(identity, facts.config), changes, prevEntry);

  const entries = [...(doc?.entries ?? [])];
  if (entryText) entries.push({ date: new Date(now).toISOString().slice(0, 10), text: entryText });

  const next: WikiDoc = {
    revision: (doc?.revision ?? 0) + (entryText ? 1 : 0),
    updatedAt: now,
    factsHash: entryText ? hash : (doc?.factsHash ?? null),
    facts,
    chronicled: entryText ? facts : (chronicled ?? facts),
    entries: entries.slice(-12),
  };
  await redis.set(key, next);
  return build(identity, next, live);
}

export interface WikiContext {
  entries: string[];
  owner: string | null;
  transfers: number;
  registrations: number;
  bound: boolean;
  customized: boolean;
}

export async function readWikiContext(tokenId: number): Promise<WikiContext | null> {
  try {
    const doc = await getRedis().get<WikiDoc>(`wiki:v1:${tokenId}`);
    if (!doc) return null;
    return {
      entries: doc.entries.slice(-3).map((e) => e.text),
      owner: doc.facts?.owner ?? null,
      transfers: doc.facts?.transfers?.length ?? 0,
      registrations: doc.facts?.registrations?.length ?? 0,
      bound: !!doc.facts?.binding,
      customized: !!doc.facts?.config,
    };
  } catch {
    return null;
  }
}
