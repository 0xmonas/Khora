import type { NFTItem } from '@/app/api/fetch-nfts/route';
import type { AgentService, ERC8004Registration } from '@/types/agent';
import { isBooaContract } from '@/lib/contracts/booa-v2';
import { toERC8004, traitsToAgent, type NFTOriginInput, type RegistryInfo } from '@/utils/helpers/exportFormats';
import type { CardRef } from '@/lib/agent-cards';
import type { TokenMeta } from '@/lib/nft-token';

/** What the holder can set about an agent before it is written on chain. */
export interface CardForm {
  name: string;
  description: string;
  image: string;
  services: AgentService[];
  skills: string[];
  domains: string[];
  x402Support: boolean;
  supportedTrust: string[];
}

type Trait = { trait_type: string; value: string };

const OASF_ENDPOINT = 'https://github.com/agntcy/oasf/';

/** The registration file for an agent. Awaken and Bridge both write this one. */
export function cardFromForm(form: CardForm, nftOrigin?: NFTOriginInput | null, registry?: RegistryInfo): ERC8004Registration {
  const services = form.services.map((s) => (s.name === 'OASF' && !s.endpoint.trim() ? { ...s, endpoint: OASF_ENDPOINT } : s));
  const card = toERC8004({
    name: form.name,
    description: form.description,
    image: form.image,
    services,
    skills: form.skills,
    domains: form.domains,
    x402Support: form.x402Support,
    supportedTrust: form.supportedTrust,
    creature: '', vibe: '', emoji: '', personality: [], boundaries: [],
  });
  return {
    ...card,
    // A stored origin is written back as it was; a new one arrives already normalized.
    ...(nftOrigin ? { nftOrigin } : {}),
    ...(registry ? { registrations: [{ ...(registry.agentId !== undefined ? { agentId: registry.agentId } : {}), agentRegistry: registry.agentRegistry }] } : {}),
  };
}

/** A BOOA's form comes from its own onchain traits, on whichever page it is opened. */
export function booaForm(attributes: Trait[], name: string, tokenId: string): CardForm {
  const agent = traitsToAgent(attributes);
  return {
    name,
    description: agent.description,
    // A short URL, not the embedded ~9KB SVG (which pushed register gas from ~0.4M to ~7M).
    // The endpoint renders the art live from the Ethereum renderer contract.
    image: `https://booa.app/api/booa-image/${Number(tokenId)}`,
    services: [],
    skills: agent.skills,
    domains: agent.domains,
    x402Support: false,
    supportedTrust: [],
  };
}

/**
 * A BOOA's form read from its live onchain traits. Awaken builds its card from this, and
 * Bridge fills its form from it, so the indexer's copy of the metadata never decides the card.
 */
export async function loadBooaForm(tokenId: string, fallbackName: string, fetcher: typeof fetch = fetch): Promise<CardForm> {
  const res = await fetcher(`/api/booa-token?network=mainnet&tokenId=${Number(tokenId)}`);
  if (!res.ok) throw new Error('Could not load BOOA traits. Try again.');
  const data = await res.json();
  const attributes = (data.attributes || []) as Trait[];
  if (attributes.length === 0) throw new Error('BOOA traits unavailable. Try again.');
  return booaForm(attributes, String(data.name || fallbackName), tokenId);
}

const SKILL_TRAITS = new Set(['skill', 'ability', 'power', 'class', 'trait']);
const DOMAIN_TRAITS = new Set(['domain', 'category', 'type', 'faction', 'realm']);

type ListedNFT = Pick<NFTItem, 'contractAddress' | 'tokenId' | 'name' | 'description' | 'image' | 'collection' | 'chain'> & { raw: { attributes?: Trait[] } };

/**
 * The form a freshly picked NFT starts with. The description is the agent's persona, so it starts
 * empty: an NFT's own description is about its collection, not about who the agent is.
 */
export function prefillFor(nft: ListedNFT): CardForm {
  const attributes = nft.raw.attributes || [];
  const name = nft.name || `${nft.collection} #${nft.tokenId}`;
  if (nft.chain === 'ethereum' && isBooaContract(nft.contractAddress)) return booaForm(attributes, name, nft.tokenId);
  return {
    name,
    description: '',
    image: nft.image || '',
    services: [],
    skills: attributes.filter((a) => SKILL_TRAITS.has(a.trait_type?.toLowerCase())).map((a) => a.value),
    domains: attributes.filter((a) => DOMAIN_TRAITS.has(a.trait_type?.toLowerCase())).map((a) => a.value),
    x402Support: false,
    supportedTrust: [],
  };
}

/**
 * The form of an NFT whose metadata may be written on chain: its contract decides the name, the
 * picture and the traits, because indexers can keep an older copy. Anything else keeps the list's copy.
 */
export async function loadTokenForm(nft: ListedNFT, ref: CardRef, fetcher: typeof fetch = fetch): Promise<{ form: CardForm; collection: string }> {
  const listed = { form: prefillFor(nft), collection: nft.collection };
  const res = await fetcher(`/api/nft-token?chain=${ref.chain}&contract=${ref.contract}&tokenId=${ref.tokenId}`).catch(() => null);
  if (!res?.ok) return listed;
  const data = (await res.json().catch(() => null)) as ({ onchain?: boolean; collection?: string } & Partial<TokenMeta>) | null;
  if (!data) return listed;
  const collection = data.collection || nft.collection;
  if (!data.onchain) return { form: listed.form, collection };
  const form = prefillFor({ ...nft, name: data.name || nft.name, image: data.image || nft.image, raw: { attributes: data.attributes ?? [] } });
  return { form, collection };
}
