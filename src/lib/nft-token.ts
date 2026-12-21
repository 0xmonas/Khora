// An NFT's own metadata, read from what its contract returns. Indexers can hold an old copy of
// metadata written on chain, and their thumbnails of on-chain SVGs come out blank, so the chain
// decides when it carries the metadata itself. Nothing here follows a link.

import { dataJson, liveImage } from '@/lib/agent-persona';
import { cardRefOn } from '@/lib/agent-cards';
import { BOOA_ETH_ADDRESS } from '@/lib/contracts/booa-eth';

export type Trait = { trait_type: string; value: string };
export interface TokenMeta { name: string; description: string; image: string; attributes: Trait[] }

const MAX_IMAGE = 200_000;
// A list page carries up to 50 of these, and a function response stops at 4.5 MB
const MAX_LIST_IMAGE = 60_000;
const MAX_TRAITS = 50;
const ONCHAIN_IMAGE = /^data:image\/(svg\+xml|png|jpeg|gif|webp)[;,]/;
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** The metadata inside a `data:` token URI, or null when the token points elsewhere. */
export function tokenMetaFrom(tokenUri: unknown): TokenMeta | null {
  const meta = dataJson(tokenUri);
  if (!meta || typeof meta !== 'object') return null;
  const m = meta as { name?: unknown; description?: unknown; attributes?: unknown };
  const attributes = (Array.isArray(m.attributes) ? m.attributes : [])
    .filter((a): a is { trait_type: unknown; value: unknown } => !!a && typeof a === 'object' && typeof (a as { trait_type?: unknown }).trait_type === 'string')
    .filter((a) => typeof a.value === 'string' || typeof a.value === 'number')
    .slice(0, MAX_TRAITS)
    .map((a) => ({ trait_type: text(a.trait_type, 100), value: text(String(a.value), 200) }));
  return { name: text(m.name, 200), description: text(m.description, 2000), image: liveImage(tokenUri, MAX_IMAGE) ?? '', attributes };
}

/** The picture a list tile shows: the one written on chain when there is one, else the indexer's. */
export function listImage(image: { thumbnailUrl?: string; cachedUrl?: string; originalUrl?: string }, metadataImage?: string): string {
  const onchain = [image.originalUrl, metadataImage].find((u) => typeof u === 'string' && u.length <= MAX_LIST_IMAGE && ONCHAIN_IMAGE.test(u));
  return onchain || image.thumbnailUrl || image.cachedUrl || metadataImage || image.originalUrl || '';
}

/**
 * A list tile's picture. A BOOA comes from its own source. An ERC-721 whose metadata and picture are both
 * written on chain is shown through our chain reader, because the indexer can keep its art from before a
 * reveal; `onchain` says so, and only then is the token's metadata read from the chain too. Anything
 * else keeps the indexer's picture, which is only worked out then.
 */
export function tileImage(at: { chainId: number; contract: string; tokenId: string }, tokenUri: unknown, tokenType: string, indexed: () => string): { image: string; onchain: boolean } {
  if (at.chainId === 1 && at.contract.toLowerCase() === BOOA_ETH_ADDRESS.toLowerCase()) return { image: `/api/booa-image/${at.tokenId}`, onchain: false };
  const ref = tokenType === 'ERC721' && liveImage(tokenUri) ? cardRefOn(at.chainId, at.contract, at.tokenId) : null;
  return ref ? { image: `/api/nft-image?chain=${ref.chain}&contract=${ref.contract}&tokenId=${ref.tokenId}`, onchain: true } : { image: indexed(), onchain: false };
}

/** The bytes and type of an image written into a `data:` URI, or null for anything that is not an image. */
export function dataImage(uri: string): { type: string; bytes: Buffer } | null {
  const m = /^data:(image\/(?:svg\+xml|png|jpeg|gif|webp))((?:;[^,;]*)*),/.exec(uri);
  if (!m) return null;
  const body = uri.slice(m[0].length);
  try {
    return { type: m[1], bytes: m[2].includes(';base64') ? Buffer.from(body, 'base64') : Buffer.from(decodeURIComponent(body)) };
  } catch {
    return null;
  }
}
