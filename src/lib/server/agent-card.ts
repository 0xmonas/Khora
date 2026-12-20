import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import sharp from 'sharp';
import type { CardCharacter, CardScores } from '@/components/features/agent-cards/AgentCardFace';
import { CARD_CHAINS, SAMPLE, agentsUrl, itemsToCards, pictureColours, toUnbound, tokenUrl, type AgentCard, type CardColours, type CardRef, type UnboundToken } from '@/lib/agent-cards';
import { BOOA_ETH_ADDRESS } from '@/lib/contracts/booa-eth';
import { getBooaCurrent, isTokenId, readArt } from '@/lib/server/booa';
import { fetch8004ScanScore } from '@/utils/agent-score';

// What a card page and its share image are made from. Outside text and pictures arrive validated by
// `agent-cards.ts`; the only address fetched from here besides the two APIs is the explorer's picture path.

const PICTURES = 'https://adapterscan.com/pic/';

export const isBooa = (ref: CardRef) => ref.chain === 'mainnet' && ref.contract === BOOA_ETH_ADDRESS.toLowerCase() && isTokenId(Number(ref.tokenId));

/** A BOOA's live traits, kept five minutes. The read goes through Redis and the chain, which a page that
 *  is built once and reused may only do inside a cache of its own; without this every BOOA card answers 500
 *  in a production build. A holder's change in My BOOAs reaches the card within those five minutes. */
const booaTraits = unstable_cache(async (id: number) => (await getBooaCurrent(id)).attributes, ['agent-card-booa-traits'], { revalidate: 300 });

/** A BOOA carries a character; other collections do not. */
async function booaCharacter(ref: CardRef): Promise<{ name: string; about: string; character: CardCharacter } | null> {
  if (!isBooa(ref)) return null;
  try {
    const attributes = await booaTraits(Number(ref.tokenId));
    const all = (type: string) => attributes.filter((a) => a.trait_type === type).map((a) => a.value);
    return { name: all('Name')[0] ?? '', about: all('Description')[0] ?? '', character: { creature: all('Creature')[0] ?? '', vibe: all('Vibe')[0] ?? '', tags: [...all('Personality'), ...all('Skill'), ...all('Domain')].slice(0, 9) } };
  } catch {
    return null;
  }
}

export interface LoadedCard { card: AgentCard; art: string | null; scores: CardScores | null; character: CardCharacter | null }

/** The card for a token: null when it is not a registered agent, 'down' when the explorer cannot say.
 *  One read per request, shared by the page, its metadata and its share image. */
export const loadAgentCard = cache(async (ref: CardRef): Promise<LoadedCard | null | 'down'> => {
  let found: AgentCard | undefined;
  try {
    const res = await fetch(agentsUrl(ref, ref.tokenId), { signal: AbortSignal.timeout(6000), next: { revalidate: 300 } });
    if (!res.ok) return 'down';
    found = itemsToCards(await res.json())[0];
  } catch {
    return 'down';
  }
  if (!found) return null;
  const [booa, live] = await Promise.all([booaCharacter(ref), fetch8004ScanScore(CARD_CHAINS[ref.chain].id, found.agentId)]);
  return {
    card: booa ? { ...found, ownName: booa.name || found.ownName, about: booa.about || found.about } : found,
    art: booa ? `/api/booa-image/${ref.tokenId}` : found.image,
    scores: live && { rank: live.rank, overall: live.overall, identity: live.identity, service: live.service, trust: live.trust, reach: live.reach },
    character: booa?.character ?? null,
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
  if (!art.startsWith(PICTURES)) return null;
  const res = await fetch(art, { signal: AbortSignal.timeout(6000), cache: 'no-store' });
  if (!res.ok || Number(res.headers.get('content-length') ?? 0) > 2_000_000) return null;
  return Buffer.from(await res.arrayBuffer());
}
// A picture from outside is drawn with a ceiling on its size and on the time it may take
const open = (bytes: Buffer) => sharp(bytes, { limitInputPixels: 16_000_000 }).timeout({ seconds: 4 });

/** The colours of a picture the explorer hosts. A page on another site cannot read its pixels, so they are
 *  worked out here once a day and only the colours are kept. */
export const outsideColours = unstable_cache(async (src: string): Promise<CardColours | null> => {
  try {
    if (!src.startsWith(PICTURES)) return null;
    const res = await fetch(src, { signal: AbortSignal.timeout(6000), cache: 'no-store' });
    if (!res.ok || Number(res.headers.get('content-length') ?? 0) > 2_000_000) return null;
    return pictureColours(await open(Buffer.from(await res.arrayBuffer())).resize(SAMPLE, SAMPLE, { fit: 'fill', kernel: 'nearest' }).ensureAlpha().raw().toBuffer(), SAMPLE);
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
