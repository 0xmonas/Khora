// Agent Cards: a card for any NFT that is a registered agent, in any collection on the chains the
// adapter is on. Profiles are read from Adapterscan's public API (no key, CORS open). Everything
// that comes back is someone else's text, so it is validated here before a page shows it.

import logos from '@/lib/collection-logos.json';

const API = 'https://adapterscan.com/api';

export const CARD_CHAINS = {
  mainnet: { id: 1, name: 'Ethereum' },
  base: { id: 8453, name: 'Base' },
  robinhood: { id: 4663, name: 'Robinhood Chain' },
} as const;
export type CardChain = keyof typeof CARD_CHAINS;

export interface CardRef { chain: CardChain; contract: string; tokenId: string }
export interface AgentCard extends CardRef {
  agentId: number;
  tokenName: string;
  /** The agent's own name, when it has one that is not just the token's name. */
  ownName: string | null;
  collection: string;
  image: string | null;
  about: string;
  services: string[];
  stars: number;
  holder: string | null;
  /** The agent wallet on the ERC-8004 record, set with that wallet's own signature. */
  agentWallet: string | null;
  /** The wallet the adapter's lighter record names (Adapterscan calls it the operating wallet); verified
   *  once that wallet points back at the agent. */
  operatingWallet: { address: string; verified: boolean | null } | null;
  /** The profile's id on Adapterscan. */
  ubid: string | null;
  /** When the agent was bound to the NFT (unix seconds). */
  boundAt: number | null;
  /** Set for a BOOA agent registered before the adapter: it names the BOOA but does not follow it. */
  notBound?: { chainId: number; chainName: string; at: number | null };
}

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const TOKEN = /^\d{1,78}$/;
const isChain = (v: unknown): v is CardChain => typeof v === 'string' && Object.hasOwn(CARD_CHAINS, v);
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const address = (v: unknown) => (typeof v === 'string' && ADDRESS.test(v) ? v.toLowerCase() : null);

/** The parts of a card's address, or null when any of them is not what it should be. */
export function cardParams(chain: string, contract: string, tokenId: string): CardRef | null {
  if (!isChain(chain) || !ADDRESS.test(contract) || !TOKEN.test(tokenId)) return null;
  return { chain, contract: contract.toLowerCase(), tokenId };
}

export const cardPath = (ref: { chain: string; contract: string; tokenId: string }) => `/agent-cards/${ref.chain}/${ref.contract}/${ref.tokenId}`;

/** The card of an NFT on a chain given by id, or null on a chain Agent Cards does not read. */
export function cardRefOn(chainId: number, contract: string, tokenId: string): CardRef | null {
  const chain = (Object.keys(CARD_CHAINS) as CardChain[]).find((c) => CARD_CHAINS[c].id === chainId);
  return chain ? cardParams(chain, contract, tokenId) : null;
}

/** The card of the NFT a registration's `nftOrigin` names (`eip155:<chain>:<contract>`). */
export function cardRefOfOrigin(origin: { contract: string; tokenId: string | number } | null): CardRef | null {
  const m = origin ? /^eip155:(\d+):(0x[0-9a-fA-F]{40})$/.exec(origin.contract) : null;
  return m && origin ? cardRefOn(Number(m[1]), m[2], String(origin.tokenId)) : null;
}

/** The service that points a registration at its Agent Card on booa.app. */
export const cardService = (ref: CardRef) => ({ name: 'web', endpoint: `https://booa.app${cardPath(ref)}`, version: '1' });

export function ownName(tokenName: string, agentName: string): string | null {
  const name = agentName.trim();
  if (!name || tokenName.includes(name)) return null;
  const rest = name.startsWith(tokenName) ? name.slice(tokenName.length).replace(/^[\s\-–—:·|]+/, '') : name;
  // "Token #783" is a label for the token again, not a name the agent was given
  return rest && !/(?:#|\s)\d+$/.test(rest) ? rest : null;
}

/** Where Adapterscan keeps the pictures it serves. Its answers carry no leave for other sites to read them. */
export const PICTURES = 'https://adapterscan.com/pic/';

/** A picture address a card may load: https, an inline image, or Adapterscan's own picture path. */
export function safeImage(src: unknown): string | null {
  if (typeof src !== 'string') return null;
  if (src.startsWith('/pic/')) return `https://adapterscan.com${src}`;
  if (src.startsWith('https://') || src.startsWith('data:image/')) return src;
  return null;
}

export function toCard(identity: unknown): AgentCard | null {
  if (!identity || typeof identity !== 'object') return null;
  const p = identity as Record<string, unknown>;
  const contract = address(p.boundAddress);
  const agentId = Number(p.agentId);
  if (!isChain(p.chain) || !contract || typeof p.tokenId !== 'string' || !TOKEN.test(p.tokenId)) return null;
  if (p.agentId == null || !Number.isSafeInteger(agentId) || agentId < 0) return null;
  const card = (p.card && typeof p.card === 'object' ? p.card : {}) as Record<string, unknown>;
  const tokenName = text(p.subjectLabel, 80) || `#${p.tokenId}`;
  const services = Array.isArray(card.services) ? card.services : [];
  const stars = Number((p.reputation as { stars?: unknown } | null)?.stars);
  const boundAt = Number((p.created as { timestamp?: unknown } | null)?.timestamp);
  const operating = address(p.agentWallet);
  const unverified = (p.flags as { walletUnverified?: unknown } | null)?.walletUnverified;
  return {
    chain: p.chain, contract, tokenId: p.tokenId, agentId, tokenName,
    // The collection's name is not a name of the agent's own either
    ownName: text(p.agentName, 80) === text(p.contractName, 80) ? null : ownName(tokenName, text(p.agentName, 80)),
    collection: text(p.contractName, 80),
    image: safeImage(p.image),
    about: text(card.description, 600),
    // Names only: a service's address is never shown or linked
    services: [...new Set(services.map((s) => text((s as { name?: unknown } | null)?.name, 24)).filter(Boolean))].slice(0, 6),
    stars: Number.isSafeInteger(stars) && stars > 0 ? stars : 0,
    holder: address(p.currentControllerHolder),
    agentWallet: address((p.registry as { agentWallet?: unknown } | null)?.agentWallet),
    // Verified only when the explorer says so; a row that does not say is unknown, never verified
    operatingWallet: operating ? { address: operating, verified: unverified === false ? true : unverified === true ? false : null } : null,
    ubid: typeof p.ubid === 'string' && /^0x[0-9a-f]{64}$/.test(p.ubid) ? p.ubid : null,
    boundAt: Number.isSafeInteger(boundAt) && boundAt > 0 ? boundAt : null,
  };
}

const cards = (list: unknown): AgentCard[] => (Array.isArray(list) ? list.map(toCard).filter((c): c is AgentCard => !!c) : []);

export function hitsToCards(json: unknown): AgentCard[] {
  const hits = (json as { hits?: unknown } | null)?.hits;
  return Array.isArray(hits) ? cards(hits.filter((h) => h?.kind === 'identity').map((h) => h.identity)) : [];
}
export const itemsToCards = (json: unknown): AgentCard[] => cards((json as { items?: unknown } | null)?.items);
/** One page of a collection's agents, with how many the collection has in all. */
export function pageOfCards(json: unknown): { cards: AgentCard[]; total: number } {
  const found = itemsToCards(json);
  const total = Number((json as { total?: unknown } | null)?.total);
  return { cards: found, total: Number.isSafeInteger(total) && total >= found.length ? total : found.length };
}

export interface CardCollection {
  chain: CardChain; contract: string; name: string; image: string | null; agents: number;
  /** The explorer keeps no token list for it (too big, or not listed), so its agents are read from their records. */
  noTokenList?: true;
}
export function toCollections(json: unknown): CardCollection[] {
  const items = (json as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) return [];
  return items.flatMap((c) => {
    const contract = address(c?.address);
    const agents = Number(c?.registered);
    if (!isChain(c?.chain) || !contract || !(agents > 0)) return [];
    const listed = c?.listing?.state === 'listed';
    return [{ chain: c.chain as CardChain, contract, name: text(c.name, 60) || contract.slice(0, 10), image: safeImage(c.image), agents, ...(listed ? {} : { noTokenList: true as const }) }];
  });
}

export const searchUrl = (q: string) => `${API}/search?q=${encodeURIComponent(q)}`;
export type CollectionSort = 'agents' | 'recent' | 'newest' | 'oldest';
/** One page of collections, the one an NFT was bound in most recently first. The explorer sends 200 at most. */
export const collectionsUrl = (offset = 0) => `${API}/collections?limit=200&sort=newest&offset=${offset}`;
/** Every collection's row, page after page, in the order they arrive, at most ten pages. A page that does
 *  not come ends the reading with what arrived before it. A binding between two reads moves the list, so a
 *  collection that comes again on the next page is kept once. */
export async function allCollectionRows(get: (url: string) => Promise<unknown>): Promise<unknown[]> {
  const rows = new Map<string, unknown>();
  let read = 0;
  for (let page = 0; page < 10; page++) {
    const json = (await get(collectionsUrl(read))) as { items?: unknown; total?: unknown } | null;
    const items: { chain?: unknown; address?: unknown }[] = Array.isArray(json?.items) ? json.items : [];
    for (const c of items) rows.set(`${c?.chain}:${c?.address}`, rows.get(`${c?.chain}:${c?.address}`) ?? c);
    read += items.length;
    if (!items.length || !(read < Number(json?.total))) break;
  }
  return [...rows.values()];
}
/** The first identity ever bound to a collection's NFT: the last row of its list, which runs newest first. */
export const firstBoundUrl = (c: { chain: string; address: string; identities: number }) =>
  `${API}/identities?chain=${c.chain}&bound=${c.address}&limit=1&offset=${Math.max(0, c.identities - 1)}`;
export const collectionKey = (c: { chain: string; contract: string }) => `${c.chain}:${c.contract}`;

// Collections whose own OpenSea logo is kept in public/collection-logos (fetched once)
const LOGOS = new Set<string>(logos);
/** A collection's logo: the one kept in public/collection-logos when there is one, else `fallback`. */
export const collectionLogo = (c: { chain: string; contract: string }, fallback: string | null) =>
  (LOGOS.has(collectionKey(c)) ? `/collection-logos/${c.chain}-${c.contract}.webp` : fallback);
/** 'recent' is the order the list arrives in (latest binding first). Newest and oldest go by when a
 *  collection's first NFT was bound (unix seconds, by `collectionKey`); one with no date yet comes last. */
export function sortCollections(list: CardCollection[], sort: CollectionSort, firstBound: Record<string, number>): CardCollection[] {
  if (sort === 'recent') return [...list];
  if (sort === 'agents') return [...list].sort((x, y) => y.agents - x.agents);
  const at = (c: CardCollection) => firstBound[collectionKey(c)];
  return [...list].sort((x, y) => {
    const a = at(x); const b = at(y);
    if (a === undefined || b === undefined) return a === b ? 0 : a === undefined ? 1 : -1;
    return sort === 'newest' ? b - a : a - b;
  });
}

/** The strip over the list: collections, their agents, chains, and collections first bound in the last week.
 *  The week is counted from the first-agent days read so far; `weekComplete` says whether every one was. The
 *  days are read latest-bound first, so the collections new this week are among the first read. */
export function collectionStats(list: CardCollection[], firstBound: Record<string, number>, now: number) {
  return {
    collections: list.length,
    agents: list.reduce((n, c) => n + c.agents, 0),
    chains: new Set(list.map((c) => c.chain)).size,
    thisWeek: list.filter((c) => firstBound[collectionKey(c)] > now - 7 * 86_400).length,
    weekComplete: list.every((c) => firstBound[collectionKey(c)]),
  };
}

/** What a collection's banner shows, from its OpenSea page. */
export interface CollectionInfo {
  slug: string;
  banner: string | null;
  /** The collection's own picture on OpenSea. */
  logo: string | null;
  /** When the collection was made (unix seconds, day only). */
  created: number | null;
  links: { opensea: string; x: string | null; web: string | null; discord: string | null };
}
const https = (v: unknown) => (typeof v === 'string' && /^https:\/\/[^\s"'<>\\]{1,300}$/.test(v) ? v : null);
/** A banner at full width: OpenSea's picture server sends a small square crop unless asked for one. */
export function fullBanner(src: string | null): string | null {
  if (!src || !URL.canParse(src)) return null;
  const url = new URL(src);
  if (url.hostname === 'i2c.seadn.io') url.searchParams.set('w', '2048');
  return url.toString();
}
/** A collection's OpenSea page, read as someone else's text: anything not what it should be is left out. */
export function toCollectionInfo(detail: unknown): CollectionInfo | null {
  const d = (detail ?? {}) as Record<string, unknown>;
  if (typeof d.collection !== 'string' || !/^[a-z0-9_-]{1,100}$/.test(d.collection)) return null;
  const day = typeof d.created_date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(d.created_date) ? Date.parse(`${d.created_date.slice(0, 10)}T00:00:00Z`) / 1000 : NaN;
  const x = typeof d.twitter_username === 'string' && /^[A-Za-z0-9_]{1,15}$/.test(d.twitter_username) ? `https://x.com/${d.twitter_username}` : null;
  return {
    slug: d.collection,
    banner: https(d.banner_image_url),
    logo: https(d.image_url),
    created: Number.isFinite(day) ? day : null,
    links: { opensea: `https://opensea.io/collection/${d.collection}`, x, web: https(d.project_url), discord: https(d.discord_url) },
  };
}

export type TokenSort = 'token' | 'stars' | 'name' | 'newest' | 'oldest';
/** How a filtered list (listed agents, agents with an NFT account) can be ordered: by price too. */
export type PickedSort = TokenSort | 'price' | 'price-desc';
/** Token numbers in the order asked: price keeps the listings' order (cheapest first), token goes by number.
 *  Orders that need each agent's card (stars, name, bound) are left as they are. */
export function orderPicked(ids: string[], sort: PickedSort): string[] {
  if (sort === 'price-desc') return [...ids].reverse();
  if (sort === 'token') return [...ids].sort((a, b) => (BigInt(a) < BigInt(b) ? -1 : BigInt(a) > BigInt(b) ? 1 : 0));
  return [...ids];
}
/** Cards in the order asked, for the orders that need the card: most stars, name, newest or oldest bound. */
export function sortCards(cards: AgentCard[], sort: PickedSort): AgentCard[] {
  const out = [...cards];
  if (sort === 'stars') out.sort((a, b) => b.stars - a.stars);
  else if (sort === 'name') out.sort((a, b) => (a.ownName ?? a.tokenName).localeCompare(b.ownName ?? b.tokenName, 'en'));
  else if (sort === 'newest' || sort === 'oldest') {
    // A card without a day goes last either way
    out.sort((a, b) => (a.boundAt === null ? 1 : b.boundAt === null ? -1 : sort === 'newest' ? b.boundAt - a.boundAt : a.boundAt - b.boundAt));
  }
  return out;
}
/** The order a collection can be read in: without a token list only by when its agents were bound. */
export const orderFor = (c: { noTokenList?: true }, sort: TokenSort): TokenSort => (c.noTokenList && sort !== 'newest' && sort !== 'oldest' ? 'newest' : sort);
/** A collection's agents in the order asked for: by token number, by stars, or by name. */
export const tokensUrl = (c: { chain: CardChain; contract: string }, sort: TokenSort, offset: number) =>
  `${API}/collection/${c.contract}/tokens?chain=${c.chain}&bound=yes&limit=${PAGE}&offset=${offset}${sort === 'token' ? '' : `&sort=${sort}`}`;
/** `total` and `read` count rows, and a row can be a token whose profile is not a registered agent. */
export function tokensToPage(json: unknown): { cards: AgentCard[]; total: number; read: number } {
  const items = (json as { items?: unknown } | null)?.items;
  const rows = Array.isArray(items) ? items : [];
  const total = Number((json as { total?: unknown } | null)?.total);
  return { cards: cards(rows.map((t) => t?.identity)), total: Number.isSafeInteger(total) && total >= rows.length ? total : rows.length, read: rows.length };
}
export const PAGE = 48;
export const agentsUrl = (c: { chain: CardChain; contract: string }, tokenId?: string, offset = 0) =>
  `${API}/identities?chain=${c.chain}&bound=${c.contract}&registration=registered${tokenId ? `&tokenId=${tokenId}` : `&limit=${PAGE}&offset=${offset}`}`;

/** The next page of a collection's agents by when they were bound, `read` of `total` shown already. The
 *  explorer lists the newest first and has no other order, so the oldest are read from the end of its
 *  list: take the first `take` rows of the page and turn them round. */
export function boundPage(c: { chain: CardChain; contract: string }, sort: 'newest' | 'oldest', read: number, total: number) {
  if (sort === 'newest') return { url: agentsUrl(c, undefined, read), take: PAGE };
  const end = Math.max(0, total - read);
  const start = Math.max(0, end - PAGE);
  return { url: agentsUrl(c, undefined, start), take: end - start };
}

/** A collection's own page: its card's address without the token. */
export const collectionPath = (c: { chain: CardChain; contract: string }) => `/agent-cards/${c.chain}/${c.contract}`;
/** The collection a page address names, or null when it names none (or names a card). */
export function collectionFromPath(pathname: string): { chain: CardChain; contract: string } | null {
  const m = /^\/agent-cards\/([a-z]+)\/(0x[0-9a-fA-F]{40})\/?$/.exec(pathname);
  const ref = m && cardParams(m[1], m[2], '0');
  return ref && { chain: ref.chain, contract: ref.contract };
}
/** An older link that named the collection in its query. */
export function collectionFromQuery(query: string): CardCollection | null {
  const q = new URLSearchParams(query);
  const contract = address(q.get('collection'));
  const chain = q.get('chain');
  if (!isChain(chain) || !contract) return null;
  return { chain, contract, name: text(q.get('name'), 60) || shortAddress(contract), image: null, agents: 0 };
}

/** The strongest colours in a picture's pixels (RGBA), as RGB: the most vivid one and, when the picture
 *  has one, a second that clearly differs. Never a grey, and never `avoid`. Empty when there is no colour. */
function strongest(rgba: ArrayLike<number>, avoid: string | null): number[][] {
  // The picture's own background is what the card sits on, so it cannot be the colour drawn over it
  const not = avoid ? [1, 3, 5].map((i) => parseInt(avoid.slice(i, i + 2), 16)) : null;
  const counts = new Map<number, number>();
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    if (rgba[i + 3] < 128) continue;
    const key = ((rgba[i] >> 4) << 8) | ((rgba[i + 1] >> 4) << 4) | (rgba[i + 2] >> 4);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const scored: { rgb: number[]; score: number; hue: number }[] = [];
  for (const [key, n] of counts) {
    const rgb = [(key >> 8) & 15, (key >> 4) & 15, key & 15].map((v) => v * 17);
    const max = Math.max(...rgb); const min = Math.min(...rgb);
    const light = (max + min) / 510;
    const sat = max === min ? 0 : (max - min) / (255 - Math.abs(max + min - 255));
    if (sat < 0.25 || light < 0.18 || light > 0.85) continue;
    if (not && Math.hypot(rgb[0] - not[0], rgb[1] - not[1], rgb[2] - not[2]) < 70) continue;
    const [r, g, b] = rgb;
    const hue = 60 * (max === r ? ((g - b) / (max - min)) % 6 : max === g ? (b - r) / (max - min) + 2 : (r - g) / (max - min) + 4);
    // How vivid the colour is counts for more than how much of the picture it covers, but not so much
    // more that a small bright detail outranks the colour most of the figure is drawn in
    scored.push({ rgb, score: n ** 0.75 * (max - min) * (max / 255), hue: (hue + 360) % 360 });
  }
  scored.sort((x, y) => y.score - x.score);
  const picked = scored.slice(0, 1);
  if (picked[0]) {
    // The second colour is the one furthest round the colour wheel that is still a real part of the
    // picture, not a few stray pixels: a small bright detail can outrank a large near-match.
    const apart = (c: { hue: number }) => { const d = Math.abs(c.hue - picked[0].hue); return Math.min(d, 360 - d); };
    const others = scored.filter((c) => apart(c) >= 40 && c.score > picked[0].score * 0.04);
    others.sort((x, y) => apart(y) * Math.sqrt(y.score) - apart(x) * Math.sqrt(x.score));
    if (others[0]) picked.push(others[0]);
  }
  return picked.map(({ rgb }) => rgb);
}
const hex = (rgb: number[]) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
/** A card's colours for its bands and gradient: the strongest ones, brought down when too light for white text. */
export function pickAccents(rgba: ArrayLike<number>, avoid: string | null = null): string[] {
  return strongest(rgba, avoid).map((rgb) => {
    const bright = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
    return hex(rgb.map((v) => v * (bright > 0.45 ? 0.45 / bright : 1)));
  });
}
export const pickAccent = (rgba: ArrayLike<number>): string | null => pickAccents(rgba)[0] ?? null;

/** The background of a square picture: the colour most of its edge has, from its pixels (RGBA, `size`
 *  wide). Null when the edge is see-through. */
export function pickBackground(rgba: ArrayLike<number>, size: number): string | null {
  const buckets = new Map<number, { n: number; sum: number[] }>();
  for (let i = 0; i < size * size && size > 1; i++) {
    const x = i % size; const y = (i - x) / size;
    if (x && y && x < size - 1 && y < size - 1) continue;
    const o = i * 4;
    if (!(rgba[o + 3] >= 128)) continue;
    const key = ((rgba[o] >> 4) << 8) | ((rgba[o + 1] >> 4) << 4) | (rgba[o + 2] >> 4);
    const b = buckets.get(key) ?? { n: 0, sum: [0, 0, 0] };
    b.n++; b.sum[0] += rgba[o]; b.sum[1] += rgba[o + 1]; b.sum[2] += rgba[o + 2];
    buckets.set(key, b);
  }
  let best: { n: number; sum: number[] } | null = null;
  for (const b of buckets.values()) if (!best || b.n > best.n) best = b;
  return best && `#${best.sum.map((v) => Math.round(v / best.n).toString(16).padStart(2, '0')).join('')}`;
}

/** How many pixels a side a picture is read at for its colours: picked, never averaged. */
export const SAMPLE = 64;

/** What a card takes from its picture. */
/** `accents` are toned down so white text reads on them; `bright` is the first of them at full strength. */
export interface CardColours { accents: string[]; background: string | null; bright?: string | null }
export function pictureColours(rgba: ArrayLike<number>, size: number): CardColours {
  const background = pickBackground(rgba, size);
  const first = strongest(rgba, background)[0];
  return { accents: pickAccents(rgba, background), background, bright: first ? hex(first) : null };
}

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hexOf = (rgb: number[]) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
/** Which text can be read on a background: 'dark' text on a light one, 'light' on a dark one or on none. */
const luminance = (hex: string) => {
  const [r, g, b] = channels(hex).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export function inkOn(background: string | null): 'dark' | 'light' {
  return background && luminance(background) > 0.179 ? 'dark' : 'light';
}

/** The colour of the big score: the card's own colour, stepped toward black or white until it stands
 *  out from what is behind it. */
export function numberColour(accent: string, ground: string | null): string {
  if (!ground) return accent;
  const base = luminance(ground);
  const contrast = (hex: string) => { const l = luminance(hex); return (Math.max(l, base) + 0.05) / (Math.min(l, base) + 0.05); };
  const end = inkOn(ground) === 'dark' ? 0 : 255;
  let colour = accent;
  for (let step = 1; contrast(colour) < 3 && step <= 10; step++) colour = hexOf(channels(accent).map((v) => v + (end - v) * (step / 10)));
  return colour;
}

/** A wash laid over a background: `from` at `strength` on the left, turning into `to` as it thins out to
 *  nothing at `end` percent (or wherever `end` puts each step, 0 to 1). The strength follows an eased
 *  curve, so no edge shows at either end. */
export function wash(from: string, to: string, strength: number, end: number | ((t: number) => string)): string {
  const a = channels(from); const b = channels(to);
  const stops = Array.from({ length: 11 }, (_, i) => {
    const t = i / 10;
    const ease = t * t * t * (t * (t * 6 - 15) + 10);
    const rgb = a.map((v, k) => Math.round(v + (b[k] - v) * t));
    return `rgba(${rgb.join(', ')}, ${Number((strength * (1 - ease)).toFixed(3))}) ${typeof end === 'number' ? `${Number((t * end).toFixed(1))}%` : end(t)}`;
  });
  return `linear-gradient(90deg, ${stops.join(', ')})`;
}

/** The two ends of a card's gradient, kept soft: from the picture's colour a third of the way to its
 *  second colour, or to a deeper shade of itself; two greys for a picture with no colour. */
export function cardGradient(accents: string[]): [string, string] {
  if (!accents[0]) return ['#6f7472', '#565b59'];
  const from = channels(accents[0]);
  const to = accents[1] ? channels(accents[1]) : from.map((v) => v * 0.45);
  const share = accents[1] ? 0.4 : 0.5;
  return [accents[0], hexOf(from.map((v, i) => v + (to[i] - v) * share))];
}

// Each chain's explorer and how it addresses one token; OpenSea only where it lists the chain.
const SITES: Record<CardChain, { explorer: string; token: (contract: string, id: string) => string; opensea: string | null }> = {
  mainnet: { explorer: 'https://etherscan.io', token: (c, id) => `/nft/${c}/${id}`, opensea: 'ethereum' },
  base: { explorer: 'https://basescan.org', token: (c, id) => `/nft/${c}/${id}`, opensea: 'base' },
  robinhood: { explorer: 'https://robinhoodchain.blockscout.com', token: (c, id) => `/token/${c}/instance/${id}`, opensea: 'robinhood' },
};

export const openseaChain = (chain: CardChain) => SITES[chain].opensea;

/** An address on the chain's explorer. */
export const explorerAddress = (chain: CardChain, a: string) => `${SITES[chain].explorer}/address/${a}`;

/** Where each fact on a card can be checked. Built from validated parts only. */
export function cardLinks(card: Pick<AgentCard, 'chain' | 'contract' | 'tokenId' | 'holder' | 'ubid'>) {
  const site = SITES[card.chain];
  const at = (a: string | null) => (a ? explorerAddress(card.chain, a) : null);
  return {
    collection: `https://adapterscan.com/collection/${card.chain}/${card.contract}`,
    profile: card.ubid ? `https://adapterscan.com/identity/${card.ubid}` : null,
    opensea: site.opensea ? `https://opensea.io/item/${site.opensea}/${card.contract}/${card.tokenId}` : null,
    token: site.explorer + site.token(card.contract, card.tokenId),
    holder: at(card.holder),
  };
}

/** One token of a collection the explorer lists, agent or not. */
export const tokenUrl = (ref: CardRef) => `${API}/collection/${ref.contract}/tokens?chain=${ref.chain}&q=${ref.tokenId}&limit=10`;
export interface UnboundToken { tokenName: string; image: string | null; holder: string | null }
/** The NFT at `ref` when it exists and no agent is bound to it; null when it is missing or already an agent. */
export function toUnbound(json: unknown, ref: CardRef): UnboundToken | null {
  const items = (json as { items?: unknown } | null)?.items;
  const row = Array.isArray(items) ? items.find((t) => t?.tokenId === ref.tokenId) : null;
  if (!row || row.identity) return null;
  return { tokenName: text(row.name, 80) || `#${ref.tokenId}`, image: safeImage(row.image), holder: address(row.holder) };
}

export const shortAddress = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
/** A day as the cards write it: "Feb 18, 2026". */
export const formatDay = (unix: number) => new Date(unix * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
/** A month, for where a whole day does not fit: "Feb 2026". */
export const formatMonth = (unix: number) => new Date(unix * 1000).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
/** How long ago, in the largest whole unit: "now", "4m", "3h", "2d". */
export function timeAgo(unix: number, now: number): string {
  const s = Math.max(0, now - unix);
  return s < 60 ? 'now' : s < 3600 ? `${Math.floor(s / 60)}m` : s < 86_400 ? `${Math.floor(s / 3600)}h` : `${Math.floor(s / 86_400)}d`;
}
/** One page of every registered agent in any collection, newest first, 200 at most. */
export const registeredUrl = (offset: number) => `${API}/identities?registration=registered&limit=200&offset=${offset}`;
/** The latest bindings in any collection, newest first. */
export const latestUrl = (n: number) => `${API}/identities?registration=registered&limit=${n}`;
