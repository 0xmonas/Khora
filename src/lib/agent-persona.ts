// What a card says about who an agent is, and the picture its NFT carries, read from what is written
// on the chain itself. Pure: the chain reads are the caller's. Everything here arrives from contracts
// anyone can write to, so it is cut to size and kept as plain text; nothing is fetched from a link.

export type Persona = {
  /** `collection`: the character the NFT's own contract carries. `registration`: the agent's ERC-8004 registration. */
  source: 'collection' | 'registration';
  /** What the words are, by where they come from: a persona (a BOOA's character, or a registration booa.app
   *  wrote, whose description is the persona its holder typed) or a plain description. */
  label: 'Persona' | 'Description';
  description: string;
  lines: { label: string; text: string }[];
  groups: { label: string; items: string[] }[];
};

const MAX_JSON = 200_000;
const MAX_IMAGE = 200_000;
const MAX_TEXT = 600;
const MAX_ITEMS = 24;
const IMAGE = /^data:image\/(svg\+xml|png|jpeg|gif|webp)[;,]/;
const OASF_PATH = /^[a-z0-9_]+(\/[a-z0-9_]+)*$/;

const text = (v: unknown, max = MAX_TEXT) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** JSON written into a `data:` URI. Null for a link of any kind: this never goes out to read one. */
export function dataJson(uri: unknown): unknown | null {
  if (typeof uri !== 'string' || uri.length > MAX_JSON || !uri.startsWith('data:application/json')) return null;
  const comma = uri.indexOf(',');
  if (comma < 0) return null;
  try {
    const body = uri.slice(comma + 1);
    const json = uri.slice(0, comma).endsWith(';base64') ? new TextDecoder().decode(Uint8Array.from(atob(body), (c) => c.charCodeAt(0))) : decodeURIComponent(body);
    return JSON.parse(json);
  } catch {
    return null;
  }
}

/** The picture inside a token's own metadata, when the token carries it onchain. Null when it points elsewhere, or is heavier than `max`. */
export function liveImage(tokenUri: unknown, max = MAX_IMAGE): string | null {
  const meta = dataJson(tokenUri) as { image?: unknown } | null;
  const image = meta && typeof meta === 'object' ? meta.image : null;
  return typeof image === 'string' && image.length <= max && IMAGE.test(image) ? image : null;
}

/** `security_privacy/threat_detection` → `Threat Detection`. Empty for anything that is not a taxonomy path. */
export function oasfLabel(path: unknown): string {
  if (typeof path !== 'string' || path.length > 120 || !OASF_PATH.test(path)) return '';
  return path.slice(path.lastIndexOf('/') + 1).split('_').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
}

const unique = (items: string[]) => [...new Set(items.filter(Boolean))].slice(0, MAX_ITEMS);

/** What an agent wrote about itself in its ERC-8004 registration: the description, and its skills and domains. */
export function registrationPersona(registration: unknown): Persona | null {
  if (!registration || typeof registration !== 'object') return null;
  const r = registration as { description?: unknown; services?: unknown; registeredVia?: unknown };
  const services = Array.isArray(r.services) ? r.services.filter((s): s is Record<string, unknown> => !!s && typeof s === 'object') : [];
  const listed = (key: 'skills' | 'domains') => unique(services.flatMap((s) => (Array.isArray(s[key]) ? (s[key] as unknown[]).slice(0, 200).map(oasfLabel) : [])));
  const groups = [{ label: 'Skills', items: listed('skills') }, { label: 'Domains', items: listed('domains') }].filter((g) => g.items.length > 0);
  const description = text(r.description);
  if (!description && groups.length === 0) return null;
  return { source: 'registration', label: r.registeredVia === 'https://booa.app' ? 'Persona' : 'Description', description, lines: [], groups };
}

/** The words a card shows, named by the field they come from, and the tags beside them: the record's persona
 *  or description, with its skills and domains; without a record read from the chain, the explorer's copy of
 *  the description and the services it lists. */
export function cardPersona(card: { about: string; services: string[] }, persona: Persona | null): { label: 'PERSONA' | 'DESCRIPTION'; text: string; tags: string[] } {
  const tags = persona ? persona.groups.flatMap((g) => g.items) : [];
  const own = persona?.description;
  return { label: own && persona.label === 'Persona' ? 'PERSONA' : 'DESCRIPTION', text: own || card.about, tags: tags.length ? tags : card.services };
}

/** The character a BOOA carries, as its contract gives it. */
export function booaPersona(attributes: { trait_type: string; value: string }[]): Persona | null {
  const all = (type: string) => unique(attributes.filter((a) => a.trait_type === type).map((a) => text(a.value, 120)));
  const one = (type: string) => text(attributes.find((a) => a.trait_type === type)?.value);
  const lines = [{ label: 'Vibe', text: one('Vibe') }, { label: 'Creature', text: one('Creature') }].filter((l) => l.text);
  const groups = [
    { label: 'Personality', items: all('Personality') },
    { label: 'Boundaries', items: all('Boundary') },
    { label: 'Skills', items: all('Skill') },
    { label: 'Domains', items: all('Domain') },
  ].filter((g) => g.items.length > 0);
  const description = one('Description');
  if (!description && lines.length === 0 && groups.length === 0) return null;
  return { source: 'collection', label: 'Persona', description, lines, groups };
}

/** The most tokens one picture request may name: a page of the list. */
export const ART_BATCH = 48;

const ART_ID = /^(0|[1-9]\d{0,77})$/;

/**
 * The token numbers of a picture request. Null unless each is a plain number, they rise, and they fit a
 * page: one page of tokens has one spelling, so it is read and kept once however it is asked for.
 */
export function artIds(raw: unknown): string[] | null {
  if (typeof raw !== 'string' || raw === '' || raw.length > ART_BATCH * 79) return null;
  const ids = raw.split(',');
  if (ids.length > ART_BATCH || !ids.every((id) => ART_ID.test(id))) return null;
  return ids.every((id, i) => i === 0 || BigInt(ids[i - 1]) < BigInt(id)) ? ids : null;
}

/** A page of token numbers, written the way `artIds` reads them. */
export const artQuery = (ids: string[]): string =>
  [...new Set(ids.map((id) => BigInt(id)))].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)).join(',');
