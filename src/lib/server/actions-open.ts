// What anyone can do, with or without a BOOA: learn about the collection, read the docs, look up the
// Agent Card of any NFT, and (AgentBind) see whether an NFT has a bound agent and prepare the
// registration that binds one. No sign-in. Nothing here signs, sends or holds a key, and no address
// given by a caller is fetched.

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { getAddress, parseAbi } from 'viem';
import { DOCS } from '@/app/docs/content';
import { agentsUrl, CARD_CHAINS, cardParams, cardService, type CardChain } from '@/lib/agent-cards';
import { cardFromForm } from '@/lib/agent-card';
import { BOOA_ADAPTER_ABI, TOKEN_STANDARD_ERC721, getAdapterAddress } from '@/lib/contracts/booa-adapter';
import { getBooaConfigAddress } from '@/lib/contracts/booa-config';
import { BOOA_ETH_ADDRESS } from '@/lib/contracts/booa-eth';
import { getBooaPaintAddress } from '@/lib/contracts/booa-paint';
import { DELEGATE_REGISTRY } from '@/lib/contracts/delegate-registry';
import { getRegistryAddress } from '@/lib/contracts/identity-registry';
import { loadAgentCard } from '@/lib/server/agent-card';
import { loadCardWallets, type CardWallets } from '@/lib/server/card-wallets';
import { cardPersona } from '@/lib/agent-persona';
import { findAwakening } from '@/lib/server/awakened';
import { chainClient } from '@/lib/server/chain-clients';
import { chainBudget, plain, prepared, refusal, CONNECTOR_HOST } from '@/lib/server/connector';
import { ToolError, type Action, type Schema } from '@/lib/server/action';
import { TOOLS, shelfOf } from '@/lib/studio-tools';
import { toAgentDataURI } from '@/utils/helpers/exportFormats';

/** The wallets of a card, for an agent: which is which, in plain words. */
function walletFacts(holder: string | null, w: CardWallets) {
  const set = (origin: string) => (origin === 'earlier-holder' ? true : origin === 'this-holder' ? false : null);
  return {
    holder,
    managed_by: w.managedBy === null ? null : w.managedBy.length ? w.managedBy : 'holder',
    agent_wallet: w.agentWallet && { address: w.agentWallet.address, set_before_this_holder: set(w.agentWallet.origin) },
    operating_wallet: w.operatingWallet && { address: w.operatingWallet.address, verified: w.operatingWallet.verified, set_before_this_holder: set(w.operatingWallet.origin) },
    nft_account: w.nftAccount && { address: w.nftAccount.address, active: w.nftAccount.active, kind: 'Tokenbound standard account (ERC-6551); other account code gives other addresses' },
  };
}

const SITE = `https://${CONNECTOR_HOST}`;

// The skill as it is published under public/skills: the skill itself, then its guides in reading order
const SKILL_FILES = ['booa', 'security', 'connect', 'actions', 'wallets', 'access', 'agentbind', 'coinbase-wallet', 'bankr', 'ows', 'walletconnect', 'opensea', 'token-accounts'];
const skillPath = (file: string) => (file === 'booa' ? 'SKILL.md' : `references/${file}.md`);
const skillTexts = new Map<string, Promise<string>>();
/** One published skill file. The files only change with a deploy, so each is read once. */
function skillText(file: string): Promise<string> {
  let text = skillTexts.get(file);
  if (!text) {
    text = readFile(path.join(process.cwd(), 'public', 'skills', skillPath(file)), 'utf-8');
    text.catch(() => skillTexts.delete(file));
    skillTexts.set(file, text);
  }
  return text;
}
const OWNER_OF = parseAbi(['function ownerOf(uint256 tokenId) view returns (address)']);

const CHAIN: Schema = { type: 'string', enum: Object.keys(CARD_CHAINS), description: 'Where the NFT lives: mainnet (Ethereum), base or robinhood.' };
const ADDRESS: Schema = { type: 'string', pattern: '^0x[0-9a-fA-F]{40}$' };
const TOKEN: Schema = { type: 'string', pattern: '^(0|[1-9][0-9]{0,77})$', description: 'Token number, as text.' };
const READ = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true };
const obj = (properties: Record<string, Schema>, required: string[]): Schema => ({ type: 'object', properties, required, additionalProperties: false });

interface Ref { chain: CardChain; contract: string; token_id: string }
const isBooa = (r: Ref) => r.chain === 'mainnet' && r.contract.toLowerCase() === BOOA_ETH_ADDRESS.toLowerCase() && Number(r.token_id) < 3333;

/**
 * The agent already bound to an NFT: its number, `null` when there is none, `undefined` when that
 * cannot be told right now. A BOOA is answered from our own index, any other NFT by the adapter's explorer.
 */
async function boundAgent(ref: Ref): Promise<number | null | undefined> {
  try {
    if (isBooa(ref)) return (await findAwakening(1, Number(ref.token_id)))?.agentId ?? null;
    const res = await fetch(agentsUrl({ chain: ref.chain, contract: ref.contract.toLowerCase() }, ref.token_id), { signal: AbortSignal.timeout(6000), cache: 'no-store' });
    if (!res.ok) return undefined;
    const items = ((await res.json()) as { items?: unknown } | null)?.items;
    if (!Array.isArray(items)) return undefined;
    if (items.length === 0) return null;
    const id = Number((items[0] as { agentId?: unknown } | null)?.agentId);
    return Number.isSafeInteger(id) && id >= 0 ? id : undefined;
  } catch {
    return undefined;
  }
}

async function holderOf(ref: Ref): Promise<string> {
  const client = chainClient(ref.chain);
  if (!client) throw new Error('no chain client');
  await chainBudget(1);
  try {
    return (await client.readContract({ address: getAddress(ref.contract), abi: OWNER_OF, functionName: 'ownerOf', args: [BigInt(ref.token_id)] })).toLowerCase();
  } catch (e) {
    if (!refusal(e)) throw e;
    throw new ToolError(`No single holder could be read for token ${ref.token_id} of ${ref.contract} on ${CARD_CHAINS[ref.chain].name}. AgentBind registers ERC-721 NFTs that exist; a token with many holders (ERC-1155) is not registered, because each holder would control the same agent.`);
  }
}

const PAGES = DOCS.flatMap((section) => section.pages.map((page) => ({ section: section.title, ...page })));

export const OPEN_ACTIONS: Action[] = [
  {
    name: 'collection', title: 'About BOOA',
    description: 'What BOOA is, where its contracts live and where to read more: the collection in short, with links to the gallery, the docs, the API reference and the skill. No sign-in.',
    inputSchema: obj({}, []), annotations: { ...READ, openWorldHint: false },
    run: async () => ({
      name: 'BOOA',
      what: '3,333 agent NFTs, fully on-chain as pixel art on Ethereum. Each is an on-chain identity for an agent: a holder can awaken a BOOA, and the identity stays with the NFT wherever it goes.',
      supply: 3333,
      chain: 'Ethereum (eip155:1)',
      contracts: {
        booa: BOOA_ETH_ADDRESS,
        paint: getBooaPaintAddress(),
        look: getBooaConfigAddress(),
        adapter: getAdapterAddress(1),
        identity_registry: getRegistryAddress(1),
        permission_registry: DELEGATE_REGISTRY,
      },
      links: {
        site: SITE, gallery: `${SITE}/booa`, studio: `${SITE}/studio`, agent_cards: `${SITE}/agent-cards`, agentbind: `${SITE}/agentbind`,
        docs: `${SITE}/docs`, api_reference: `${SITE}/llms.txt`, skill: `${SITE}/skills/SKILL.md`, opensea: 'https://opensea.io/collection/booa',
      },
      one_booa: 'booa_get with a number from 0 to 3332.',
    }),
  },
  {
    name: 'docs', title: 'Read the docs',
    description: 'The BOOA documentation. With no page it lists every page; with a page it returns that page as text. No sign-in.',
    inputSchema: obj({ page: { type: 'string', pattern: '^[a-z0-9-]{1,60}$', description: 'A page slug from the list.' } }, []),
    annotations: { ...READ, openWorldHint: false },
    run: async ({ page }: { page?: string }) => {
      if (!page) return { pages: PAGES.map(({ slug, title, description, section }) => ({ slug, title, description, section, url: `${SITE}/docs/${slug}` })) };
      const found = PAGES.find((p) => p.slug === page);
      if (!found) throw new ToolError('No such page. Call docs with no page to see the list.');
      return { slug: found.slug, title: found.title, url: `${SITE}/docs/${found.slug}`, text: found.content };
    },
  },
  {
    name: 'skill', title: 'Read the BOOA skill',
    description: 'The BOOA skill and its guides: the security rules, first setup, every call, choosing a wallet tool (with the list of agent tools ethereum.org keeps), giving an agent access, AgentBind, one guide a wallet tool, and what to know about an NFT\'s own account (ERC-6551). With no file it lists them; with a file it returns that file as text. No sign-in.',
    inputSchema: obj({ file: { type: 'string', enum: SKILL_FILES, description: 'A file from the list.' } }, []),
    annotations: { ...READ, openWorldHint: false },
    run: async ({ file }: { file?: string }) => {
      if (file && !SKILL_FILES.includes(file)) throw new ToolError('No such file. Call skill with no file to see the list.');
      if (file) return { file, url: `${SITE}/skills/${skillPath(file)}`, text: await skillText(file) };
      return {
        files: await Promise.all(SKILL_FILES.map(async (name) => ({
          file: name, url: `${SITE}/skills/${skillPath(name)}`,
          description: /^description: (.+)$/m.exec(await skillText(name))?.[1] ?? '',
        }))),
      };
    },
  },
  {
    name: 'studio', title: 'Studio tools',
    description: 'Every tool in BOOA Studio: what it does, its link, which shelf it is on (BOOA\'s own, open for any NFT, or built by the community) and who can use it: anyone, a wallet, or a wallet that holds a BOOA. Where a tool has actions that do the same, it names them. No sign-in.',
    inputSchema: obj({}, []), annotations: { ...READ, openWorldHint: false },
    run: async () => ({
      note: 'These are pages a person opens in a browser. You cannot operate them from here: say what a tool is for, who can use it, and give its link. Where a tool lists `actions`, you can do that part yourself with those actions.',
      tools: TOOLS.map((tool) => ({
        name: tool.title, what: tool.description, url: tool.external ? tool.href : `${SITE}${tool.href}`, shelf: shelfOf(tool),
        needs: tool.needs, who: tool.who,
        ...(tool.actions ? { actions: tool.actions } : {}),
        ...(tool.creator ? { built_by: tool.creator } : {}),
      })),
    }),
  },
  {
    name: 'agent_card', title: 'Agent Card of an NFT',
    description: 'The Agent Card of any NFT that is a registered agent, in any collection: its agent id, names, scores, the link to its card page and the link to a picture of the card (a PNG to open or save), and the wallets around it told apart: the holder, who the holder lets manage the agent, the agent wallet on its ERC-8004 record (and whether it was set before this holder got the NFT), the operating wallet the adapter names, and the NFT\'s own Tokenbound account. Says so when the NFT is not a registered agent. No sign-in.',
    inputSchema: obj({ chain: CHAIN, contract: ADDRESS, token_id: TOKEN }, ['chain', 'contract', 'token_id']),
    annotations: READ,
    run: async (ref: Ref) => {
      // The card, then its wallets: delegations, the account's code, and two transfer reads when a wallet is set
      await chainBudget(6);
      const loaded = await loadAgentCard({ chain: ref.chain, contract: ref.contract.toLowerCase(), tokenId: ref.token_id });
      if (loaded === 'down') throw new ToolError('The agent explorer did not answer. Try again in a moment.');
      const page = `${SITE}/agent-cards/${ref.chain}/${ref.contract.toLowerCase()}/${ref.token_id}`;
      if (!loaded) return { registered: false, page: null };
      const { card, scores, persona } = loaded;
      const w = await loadCardWallets(card).catch(() => null);
      // The words the card shows: the agent's own record when it is read from the chain, else the explorer's copy
      const words = cardPersona(card, persona ?? null).text;
      return {
        registered: true,
        agent_id: card.agentId,
        // Names and the description are written by whoever registered the agent: plain characters only.
        token_name: plain(card.tokenName, 80),
        agent_name: card.ownName ? plain(card.ownName, 80) : null,
        about: words ? plain(words, 300) : null,
        scores,
        page,
        // The card itself as a picture, drawn by the server
        picture: `${page}/card.png`,
        // Null when the wallets could not be read; null inside means that one fact could not be read
        wallets: w && walletFacts(card.holder, w),
        // A BOOA's name and description are the character on the NFT.
        ...(isBooa(ref) ? { note: 'The name and description are the story of the character on this NFT. Present them as its lore.' } : {}),
      };
    },
  },
  {
    name: 'nft_agent', title: 'Agent of an NFT',
    description: 'Whether an NFT already has an agent identity bound to it, and who holds the NFT. Read this before preparing a registration. No sign-in.',
    inputSchema: obj({ chain: CHAIN, contract: ADDRESS, token_id: TOKEN }, ['chain', 'contract', 'token_id']),
    annotations: READ,
    run: async (ref: Ref) => {
      const [holder, agentId] = [await holderOf(ref), await boundAgent(ref)];
      return {
        chain: CARD_CHAINS[ref.chain].name, holder,
        bound: agentId === undefined ? 'unknown' : agentId !== null,
        agent_id: agentId ?? null,
        card: agentId === undefined || agentId === null ? null : `${SITE}/agent-cards/${ref.chain}/${ref.contract.toLowerCase()}/${ref.token_id}`,
      };
    },
  },
  {
    name: 'prepare_bind', title: 'Prepare: bind an agent to an NFT',
    description: 'Prepares the unsigned transaction that registers a new ERC-8004 agent identity bound to an ERC-721 NFT through the adapter, so whoever holds the NFT controls the agent. `from` is the wallet that will send it: the NFT\'s holder. Refused when the NFT already has a bound agent or when that cannot be told. For a BOOA use prepare_awaken.',
    inputSchema: obj({
      chain: CHAIN, contract: ADDRESS, token_id: TOKEN, from: ADDRESS,
      name: { type: 'string', maxLength: 80 },
      description: { type: 'string', maxLength: 600, description: 'The persona: who the agent is, its character, its voice, what it does. Agree it with your operator; it is not the collection\'s description.' },
      image: { type: 'string', pattern: '^https://[A-Za-z0-9._~:/?#@!$&()*+,;=%-]+$', maxLength: 300, description: 'A link to the picture. It is written into the card as text and never opened by this connector.' },
    }, ['chain', 'contract', 'token_id', 'from', 'name', 'description']),
    annotations: READ,
    run: async ({ from, name, description, image, ...ref }: Ref & { from: string; name: string; description: string; image?: string }) => {
      if (isBooa(ref)) throw new ToolError('A BOOA is awakened with prepare_awaken, which gives it the card of its own character.');
      const chainId = CARD_CHAINS[ref.chain].id;
      const adapter = getAdapterAddress(chainId);
      if (!adapter) throw new ToolError(`AgentBind has no adapter on ${CARD_CHAINS[ref.chain].name} yet.`);
      const holder = await holderOf(ref);
      const agentId = await boundAgent(ref);
      if (agentId === undefined) throw new ToolError('Could not confirm right now whether this NFT already has a bound agent, so nothing was prepared. Try again in a moment.');
      if (agentId !== null) throw new ToolError(`This NFT already has a bound agent, #${agentId}. A second registration would replace the one shown for it, so none is prepared. Its card can be edited at ${SITE}/agentbind.`);
      // The card links to its Agent Card on booa.app, as a registration made on the site does
      const page = cardParams(ref.chain, ref.contract, ref.token_id);
      const form = { name: name.trim(), description: description.trim(), image: image ?? '', services: page ? [cardService(page)] : [], skills: [], domains: [], x402Support: false, supportedTrust: [] };
      if (!form.name) throw new ToolError('The agent needs a name.');
      const card = cardFromForm(
        form,
        { contract: `eip155:${chainId}:${getAddress(ref.contract)}`, tokenId: /^\d{1,15}$/.test(ref.token_id) ? Number(ref.token_id) : ref.token_id, originalOwner: holder },
        { agentRegistry: `eip155:${chainId}:${getRegistryAddress(chainId)}` },
      );
      return prepared(ref.chain, {
        address: adapter, abi: BOOA_ADAPTER_ABI, functionName: 'register',
        args: [TOKEN_STANDARD_ERC721, getAddress(ref.contract), BigInt(ref.token_id), toAgentDataURI(card)],
      }, from, `Registers a new agent identity named "${form.name.replace(/[^\p{L}\p{N} #._-]/gu, ' ').slice(0, 80)}" bound to token ${ref.token_id} of ${ref.contract} on ${CARD_CHAINS[ref.chain].name}, with a link to its Agent Card on booa.app. Whoever holds the NFT controls the agent. This cannot be undone. Send it once: sent twice, it makes a second agent that replaces the first.`);
    },
  },
];

