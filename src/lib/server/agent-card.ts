import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import sharp from 'sharp';
import { parseAbi } from 'viem';
import { chainClient } from '@/lib/server/chain-clients';
import type { CardCharacter, CardScores } from '@/components/features/agent-cards/AgentCardFace';
import { CARD_CHAINS, PICTURES, SAMPLE, agentsUrl, allCollectionRows, itemsToCards, pictureColours, toCollections, toUnbound, tokenUrl, type AgentCard, type CardChain, type CardColours, type CardRef, type UnboundToken } from '@/lib/agent-cards';
import { booaPersona, dataJson, liveImage, registrationPersona, type Persona } from '@/lib/agent-persona';
import { getRegistryAddress } from '@/lib/contracts/identity-registry';
import { BOOA_ETH_ADDRESS } from '@/lib/contracts/booa-eth';
import { getBooaCurrent, isTokenId, readArt } from '@/lib/server/booa';
import { getRedis } from '@/lib/server/redis';
import { fetch8004ScanScore } from '@/utils/agent-score';
import { preAdapterRecords } from '@/lib/server/pre-adapter';
import { PRE_ADAPTER_CHAINS } from '@/lib/pre-adapter';

// What a card page and its share image are made from. Outside text and pictures arrive validated by
// `agent-cards.ts`; the only address fetched from here besides the two APIs is the explorer's picture path.

export const isBooa = (ref: CardRef) => ref.chain === 'mainnet' && ref.contract === BOOA_ETH_ADDRESS.toLowerCase() && isTokenId(Number(ref.tokenId));

/** A BOOA's live traits, kept five minutes. The read goes through Redis and the chain, which a page that
 *  is built once and reused may only do inside a cache of its own; without this every BOOA card answers 500
 *  in a production build. A holder's change in My BOOAs reaches the card within those five minutes. */
const booaTraits = unstable_cache(async (id: number) => (await getBooaCurrent(id)).attributes, ['agent-card-booa-traits'], { revalidate: 300 });

/** A BOOA's live picture written into the page, kept a minute: a paint or a new look shows within that minute,
 *  and saving the card needs no request for it. The picture route is the fallback when the chain does not answer. */
const booaArt = unstable_cache(async (id: number) => {
  const { svg } = await readArt(id, 'live');
  if (!svg.startsWith('<svg')) throw new Error('no svg');
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}, ['agent-card-booa-art'], { revalidate: 60 });

/** A BOOA carries a character on its own contract: the card's short form of it, and the whole of it. */
async function booaCharacter(ref: CardRef): Promise<{ name: string; about: string; character: CardCharacter; persona: Persona | null } | null> {
  if (!isBooa(ref)) return null;
  try {
    const attributes = await booaTraits(Number(ref.tokenId));
    const all = (type: string) => attributes.filter((a) => a.trait_type === type).map((a) => a.value);
    return {
      name: all('Name')[0] ?? '',
      about: all('Description')[0] ?? '',
      character: { creature: all('Creature')[0] ?? '', vibe: all('Vibe')[0] ?? '', tags: [...all('Personality'), ...all('Skill'), ...all('Domain')] },
      persona: booaPersona(attributes),
    };
  } catch {
    return null;
  }
}

// Without a key nothing is read and the card falls back to what the explorer has.
const TOKEN_URI = parseAbi(['function tokenURI(uint256 tokenId) view returns (string)']);

/**
 * What the chain itself holds for a card, kept five minutes: the picture the NFT's own contract gives
 * now, and what the agent wrote into its ERC-8004 registration. Only what is written onchain counts:
 * a tokenURI or a registration that points to another site is not followed, and the card keeps the
 * explorer's copy. A read that fails ends the same way.
 */
const onchain = unstable_cache(async (chain: CardChain, contract: string, tokenId: string, agentId: number): Promise<{ art: string | null; persona: Persona | null }> => {
  const client = chainClient(chain);
  if (!client) return { art: null, persona: null };
  const [token, registration] = await Promise.allSettled([
    client.readContract({ address: contract as `0x${string}`, abi: TOKEN_URI, functionName: 'tokenURI', args: [BigInt(tokenId)] }),
    client.readContract({ address: getRegistryAddress(CARD_CHAINS[chain].id), abi: TOKEN_URI, functionName: 'tokenURI', args: [BigInt(agentId)] }),
  ]);
  return {
    art: token.status === 'fulfilled' ? liveImage(token.value) : null,
    persona: registration.status === 'fulfilled' ? registrationPersona(dataJson(registration.value)) : null,
  };
}, ['agent-card-onchain-2'], { revalidate: 300 });

// The pictures of a page of the list, read from the collection's own contract in a few calls.
const MULTICALL = '0xcA11bde05977b3631167028862bE2a173976CA11';
const PER_CALL = 16;
const ART_TTL = 300;
/** The heaviest picture a list carries. A heavier one stays the explorer's copy in the list and shows whole on its card. */
const LIST_IMAGE_MAX = 32_000;
/** Calls to a chain for list pictures in a day, by the whole site and by one caller; past either the list shows the explorer's copies until tomorrow. */
const DAILY_ART_CALLS = 3_000;
const IP_DAILY_ART_CALLS = 300;
/** List pictures sent in a day, kept or fresh, in characters; past this the route sends none until tomorrow. */
const DAILY_ART_SENT = 2_000_000_000;
const TWO_DAYS = 172_800;

/** Whether the explorer lists this collection: pictures are read for those and for no other contract. */
async function listed(chain: CardChain, contract: string): Promise<boolean> {
  const items = await allCollectionRows(async (url) => {
    const res = await fetch(url, { signal: AbortSignal.timeout(6000), next: { revalidate: 900 } });
    return res.ok ? res.json() : null;
  });
  return toCollections({ items }).some((c) => c.chain === chain && c.contract === contract);
}

/**
 * The current pictures of some tokens of one collection, for the list: token number → picture, only
 * for tokens whose contract carries the picture itself. A collection that keeps its pictures elsewhere
 * is remembered for a day and not asked again. A token that answers with no picture, or with none at
 * all, is remembered as having none; a chain that does not answer leaves its tokens to be asked again.
 * Whatever is left out keeps the explorer's copy in the list. Nothing is read, kept or fresh, without
 * the day's counters.
 */
export async function liveArtBatch(chain: CardChain, contract: string, ids: string[], ip: string): Promise<Record<string, string>> {
  const client = chainClient(chain);
  if (!client || !(await listed(chain, contract).catch(() => false))) return {};
  const redis = getRedis();
  const base = `agent-card:art:${chain}:${contract}`;
  const day = new Date().toISOString().slice(0, 10);
  const sentKey = `agent-card:art:sent:${day}`;
  const state = await redis.mget<(number | null)[]>(`${base}:elsewhere`, sentKey).catch(() => null);
  if (!state || Number(state[1]) > DAILY_ART_SENT) return {};
  const kept = await redis.mget<(string | null)[]>(...ids.map((id) => `${base}:${id}`)).catch(() => null);
  if (!kept) return {};
  const images: Record<string, string> = {};
  const missing: string[] = [];
  ids.forEach((id, i) => { if (kept[i] === null) missing.push(id); else if (kept[i]) images[id] = kept[i] as string; });
  const send = async () => {
    const size = Object.values(images).reduce((n, image) => n + image.length, 0);
    if (size) await redis.pipeline().incrby(sentKey, size).expire(sentKey, TWO_DAYS).exec().catch(() => null);
    return images;
  };
  if (state[0] || missing.length === 0) return send();

  const chunks = Array.from({ length: Math.ceil(missing.length / PER_CALL) }, (_, i) => missing.slice(i * PER_CALL, (i + 1) * PER_CALL));
  const calls = `agent-card:art:calls:${day}`;
  const mine = `${calls}:${ip}`;
  const [site, caller] = await redis.pipeline().incrby(calls, chunks.length).incrby(mine, chunks.length).expire(calls, TWO_DAYS).expire(mine, TWO_DAYS)
    .exec<[number, number, number, number]>().catch(() => [Infinity, Infinity]);
  if (site > DAILY_ART_CALLS || caller > IP_DAILY_ART_CALLS) return send();

  const outs = await Promise.all(chunks.map((chunk) =>
    client.multicall({
      multicallAddress: MULTICALL,
      allowFailure: true,
      contracts: chunk.map((id) => ({ address: contract as `0x${string}`, abi: TOKEN_URI, functionName: 'tokenURI' as const, args: [BigInt(id)] as const })),
    }).catch(() => null),
  ));
  const answers = outs.flatMap((out, i) => (out ? chunks[i].map((id, j) => ({ id, uri: out[j]?.status === 'success' ? (out[j].result as string) : null })) : []));

  const answered = answers.filter((a) => a.uri !== null);
  const found = answers.map((a) => ({ id: a.id, image: (a.uri !== null && liveImage(a.uri, LIST_IMAGE_MAX)) || '' }));
  if (answered.length >= 3 && found.every((f) => !f.image) && answered.every((a) => !String(a.uri).startsWith('data:'))) {
    await redis.set(`${base}:elsewhere`, 1, { ex: 86_400 }).catch(() => null);
    return send();
  }
  if (found.length) {
    const save = redis.pipeline();
    for (const f of found) save.set(`${base}:${f.id}`, f.image, { ex: ART_TTL });
    await save.exec().catch(() => null);
  }
  for (const f of found) if (f.image) images[f.id] = f.image;
  return send();
}

export interface LoadedCard {
  card: AgentCard;
  art: string | null;
  /** True when the picture was read from the NFT's contract, false when it is the explorer's copy. */
  liveArt: boolean;
  scores: CardScores | null;
  character: CardCharacter | null;
  persona: Persona | null;
}

/** The card for a token: null when it is not a registered agent, 'down' when the explorer cannot say.
 *  One read per request, shared by the page, its metadata and its share image. */
export const loadAgentCard = cache(async (ref: CardRef): Promise<LoadedCard | null | 'down'> => {
  let found: AgentCard | undefined;
  try {
    const res = await fetch(agentsUrl(ref, ref.tokenId), { signal: AbortSignal.timeout(6000), next: { revalidate: 60 } });
    if (!res.ok) return 'down';
    found = itemsToCards(await res.json())[0];
  } catch {
    return 'down';
  }
  if (!found) return null;
  const own = isBooa(ref);
  const [booa, live, chain, booaPicture] = await Promise.all([
    booaCharacter(ref),
    fetch8004ScanScore(CARD_CHAINS[ref.chain].id, found.agentId),
    own ? null : onchain(ref.chain, ref.contract, ref.tokenId, found.agentId).catch(() => null),
    own ? booaArt(Number(ref.tokenId)).catch(() => null) : null,
  ]);
  return {
    card: booa ? { ...found, ownName: booa.name || found.ownName, about: booa.about || found.about } : found,
    art: own ? booaPicture ?? `/api/booa-image/${ref.tokenId}` : chain?.art ?? found.image,
    liveArt: own || !!chain?.art,
    scores: live && { rank: live.rank, overall: live.overall, identity: live.identity, service: live.service, trust: live.trust, reach: live.reach },
    character: booa?.character ?? null,
    persona: booa?.persona ?? chain?.persona ?? null,
  };
});

/** A BOOA's owner, kept five minutes like its traits. */
const booaOwner = unstable_cache(async (id: number) => (await getBooaCurrent(id)).owner, ['agent-card-booa-owner'], { revalidate: 300 });

/** The card of a BOOA agent registered on `chainId` before the adapter, from the saved registration; null
 *  when no such registration was saved. Everything else is read as a bound BOOA's card reads it. */
export const loadPreAdapterCard = cache(async (chainId: number, tokenId: number): Promise<LoadedCard | null> => {
  const record = (await preAdapterRecords())[chainId]?.find(([id]) => id === tokenId);
  if (!record) return null;
  const [, agentId, at] = record;
  const ref: CardRef = { chain: 'mainnet', contract: BOOA_ETH_ADDRESS.toLowerCase(), tokenId: String(tokenId) };
  const [booa, live, holder] = await Promise.all([booaCharacter(ref), fetch8004ScanScore(chainId, agentId), booaOwner(tokenId).catch(() => null)]);
  return {
    card: {
      ...ref, agentId, tokenName: `BOOA #${tokenId}`, ownName: booa?.name || null, collection: 'BOOA', image: `/api/booa-image/${tokenId}`,
      about: booa?.about ?? '', services: [], stars: 0, holder: holder ? holder.toLowerCase() : null, agentWallet: null, operatingWallet: null, ubid: null, boundAt: null,
      notBound: { chainId, chainName: PRE_ADAPTER_CHAINS[chainId], at },
    },
    art: `/api/booa-image/${tokenId}`,
    liveArt: true,
    scores: live && { rank: live.rank, overall: live.overall, identity: live.identity, service: live.service, trust: live.trust, reach: live.reach },
    character: booa?.character ?? null,
    persona: booa?.persona ?? null,
  };
});

/** The NFT at `ref` when it exists without an agent, with its collection's name; null when there is no
 *  such NFT, or the explorer does not list its collection. A BOOA is known from its own number. */
export async function loadUnbound(ref: CardRef): Promise<{ token: UnboundToken; collection: string } | null> {
  if (isBooa(ref)) return { token: { tokenName: `BOOA #${ref.tokenId}`, image: `/api/booa-image/${ref.tokenId}`, holder: null }, collection: 'BOOA' };
  try {
    const opts = { signal: AbortSignal.timeout(6000), next: { revalidate: 300 } };
    const [tokens, about] = await Promise.all([fetch(tokenUrl(ref), opts), fetch(`https://adapterscan.com/api/collection/${ref.contract}`, opts)]);
    const token = tokens.ok ? toUnbound(await tokens.json(), ref) : null;
    if (!token) return null;
    const listed: unknown = about.ok ? (await about.json())?.collections : null;
    const name = Array.isArray(listed) ? listed.find((c) => c?.chain === ref.chain)?.name : null;
    return { token, collection: typeof name === 'string' ? name.trim().slice(0, 80) : '' };
  } catch {
    return null;
  }
}

const MAX_PICTURE = 2_000_000;
/** The bytes of a picture the explorer hosts; null for any other address, a failed answer or one too big. */
async function explorerBytes(src: string): Promise<Buffer | null> {
  if (!src.startsWith(PICTURES)) return null;
  const res = await fetch(src, { signal: AbortSignal.timeout(6000), cache: 'no-store' });
  if (!res.ok || Number(res.headers.get('content-length') ?? 0) > MAX_PICTURE) return null;
  const bytes = Buffer.from(await res.arrayBuffer());
  return bytes.length > MAX_PICTURE ? null : bytes;
}

/** The explorer's picture as it is, for the page to save a card with. Its type is read from the bytes, and
 *  only plain image formats pass: nothing that could run is served from our address. */
export async function explorerPicture(src: string): Promise<{ bytes: Buffer; type: string } | null> {
  try {
    const bytes = await explorerBytes(src);
    const format = bytes && (await open(bytes).metadata()).format;
    return bytes && format && ['webp', 'png', 'jpeg', 'gif'].includes(format) ? { bytes, type: `image/${format}` } : null;
  } catch {
    return null;
  }
}

/** A picture's bytes: a BOOA's from its contract, an inline one decoded, the explorer's fetched. Anything
 *  else, or anything too big, is left alone. */
async function pictureBytes(ref: CardRef, art: string | null): Promise<Buffer | null> {
  if (!art) return null;
  if (isBooa(ref)) return Buffer.from((await readArt(Number(ref.tokenId), 'live')).svg);
  if (art.startsWith('data:image/')) {
    const [head, body = ''] = art.split(',', 2);
    if (body.length > 200_000) return null;
    return head.endsWith(';base64') ? Buffer.from(body, 'base64') : Buffer.from(decodeURIComponent(body));
  }
  return explorerBytes(art);
}
// A picture from outside is drawn with a ceiling on its size and on the time it may take
const open = (bytes: Buffer) => sharp(bytes, { limitInputPixels: 16_000_000 }).timeout({ seconds: 4 });

/** The colours of a picture the explorer hosts. A page on another site cannot read its pixels, so they are
 *  worked out here once a day and only the colours are kept. */
export const outsideColours = unstable_cache(async (src: string): Promise<CardColours | null> => {
  try {
    const bytes = await explorerBytes(src);
    return bytes && pictureColours(await open(bytes).resize(SAMPLE, SAMPLE, { fit: 'fill', kernel: 'nearest' }).ensureAlpha().raw().toBuffer(), SAMPLE);
  } catch {
    return null;
  }
}, ['agent-card-colours-4'], { revalidate: 86400 });

/** The picture as a PNG the share image can draw, with its colours. Null when there is none to draw. */
export async function sharePicture(ref: CardRef, art: string | null, size: number): Promise<{ png: string; colours: CardColours } | null> {
  try {
    const bytes = await pictureBytes(ref, art);
    if (!bytes) return null;
    const [png, pixels] = await Promise.all([
      open(bytes).resize(size, size, { fit: 'cover', kernel: 'nearest' }).png().toBuffer(),
      open(bytes).resize(SAMPLE, SAMPLE, { fit: 'fill', kernel: 'nearest' }).ensureAlpha().raw().toBuffer(),
    ]);
    return { png: `data:image/png;base64,${png.toString('base64')}`, colours: pictureColours(pixels, SAMPLE) };
  } catch {
    return null;
  }
}
