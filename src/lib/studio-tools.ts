// Studio's tools, in one place: the Studio page draws them as apps, and the `studio` action lists them for agents.

export interface ToolCard {
  id: string;
  title: string;
  description: string;
  href: string;
  /** File path relative to /public/studio/ — supports .png, .jpg, .webp, .mp4 */
  media: string;
  tag?: string;
  /** The least a person needs for the tool's main thing; `who` says it in a sentence, with what else applies.
   *  Read from the code of each page and the routes it calls (2026-12-20). A community tool is not ours to know. */
  needs: 'nothing' | 'a wallet' | 'a BOOA' | 'unknown';
  who: string;
  /** Actions that do this tool's reads or prepare its transactions, for an agent that cannot open a page. */
  actions?: string[];
  /** External tool fields */
  external?: boolean;
  creator?: string;
  creatorUrl?: string;
  github?: string;
}

export const TOOLS: ToolCard[] = [
  {
    id: 'awaken',
    title: 'Awaken',
    description: 'Awaken your BOOA into a live onchain ERC-8004 agent. Control follows the BOOA, provable onchain. Ethereum.',
    href: '/studio/awaken',
    needs: 'a BOOA',
    who: 'A wallet that holds a BOOA on Ethereum. It sends one transaction.',
    actions: ['prepare_awaken'],
    media: 'awaken.svg',
    tag: 'NEW',
  },
  {
    id: 'my-booas',
    title: 'My BOOAs',
    description: 'Your BOOAs and their agent identities in one place. Change the look, paint and words, give an agent access, check the verified badge, export the character files, and jump to chat or the agent card.',
    href: '/studio/my-booas',
    needs: 'a BOOA',
    who: 'A wallet that holds a BOOA on Ethereum. Changes are saved on chain once the BOOA is awake. AI paint asks for a sign-in: one free edit for each BOOA, then your own Gemini key.',
    actions: ['booa_get', 'prepare_look', 'prepare_paint', 'prepare_clear', 'prepare_permission'],
    media: 'my-booas.svg',
    tag: 'NEW',
  },
  {
    id: 'bridge',
    title: 'AgentBind',
    description: 'Turn any NFT into an ERC-8004 registered agent. Pick an NFT, set its identity, bind it onchain, and link its runtime wallet.',
    href: '/agentbind',
    needs: 'a wallet',
    who: 'A signed-in wallet that holds the NFT: any ERC-721, in any collection, on Ethereum, Base or Robinhood Chain. It sends a transaction.',
    actions: ['nft_agent', 'prepare_bind'],
    media: 'agentbind.svg',
    tag: 'LIVE',
  },
  {
    id: 'booask',
    title: 'BOOASK',
    description: 'Ask anything about a BOOA, an agent, or how any of this works. Read-only oracle, no wallet required.',
    href: '/booask',
    needs: 'nothing',
    who: 'Anyone, with no wallet. A number of free questions each day, more with your own Gemini key.',
    media: 'booask.svg',
    tag: 'NEW',
  },
  {
    id: 'agent-cards',
    title: 'Agent Cards',
    description: 'A card for any NFT that is a registered agent, in any collection. Search, open, and save it.',
    href: '/agent-cards',
    needs: 'nothing',
    who: 'Anyone, with no wallet.',
    actions: ['agent_card'],
    media: 'agent-cards.svg',
    tag: 'LIVE',
  },
  {
    id: 'writers-room',
    title: 'Writers Room',
    description: '30-day collaborative comic. Holders pitch the next page; the most-liked submission wins. The visual editor is op-managed.',
    href: '/studio/writers-room',
    needs: 'a BOOA',
    who: 'Anyone can read the comic. Pitching a page and voting need a signed-in wallet that holds a BOOA.',
    media: 'writers-room.svg',
    tag: 'NEW',
  },
  {
    id: 'booascii',
    title: 'BOOASCII',
    description: 'Print any BOOA as ASCII. Pick a ramp, scale the resolution, color it like the original or strip it bare.',
    href: '/studio/booascii',
    needs: 'nothing',
    who: 'Anyone, with no wallet.',
    media: 'booascii.svg',
    tag: 'NEW',
  },
  {
    id: 'img2boa',
    title: 'Img2Booa',
    description: 'Turn any image into BOOA-style pixel art. Same C64 palette + Bayer dithering pipeline as the minter.',
    href: '/studio/img2boa',
    needs: 'a wallet',
    who: 'A signed-in wallet. No BOOA is needed.',
    media: 'img2booa.svg',
    tag: 'LIVE',
  },
  {
    id: 'banner-builder',
    title: 'Banner Builder',
    description: 'Your BOOAs on a post, a header or a story. Drag to reorder, save as PNG.',
    href: '/studio/banner-builder',
    needs: 'nothing',
    who: 'Anyone, with no wallet. A connected wallet fills in the BOOAs it holds.',
    media: 'banner-builder.svg',
    tag: 'NEW',
  },
  {
    id: 'agent-chat',
    title: 'Agent Chat',
    description: 'Talk to your BOOA agents. Each agent responds in character based on its personality and expertise.',
    href: '/studio/agent-chat',
    needs: 'a BOOA',
    who: 'A signed-in wallet that holds a BOOA: you talk to your own. A few free messages each day, then your own Gemini key.',
    media: 'agent-chat.svg',
    tag: 'NEW',
  },
  {
    id: 'agent-lore',
    title: 'Agent Lore',
    description: 'Pick one of your BOOAs. Gemini reads its on-chain traits and writes a short evocative paragraph for it.',
    href: '/studio/agent-lore',
    needs: 'a BOOA',
    who: 'A signed-in wallet that holds a BOOA: it writes for your own. A free piece each day for each BOOA, then your own Gemini key.',
    media: 'agent-lore.svg',
    tag: 'NEW',
  },
  {
    id: 'persona-quiz',
    title: 'Persona Quiz',
    description: 'Answer 7 questions and find your BOOA match among 3,333 agents.',
    href: '/studio/persona-quiz',
    needs: 'nothing',
    who: 'Anyone, with no wallet.',
    media: 'persona-quiz.svg',
    tag: 'NEW',
  },
  {
    id: 'banner-dj-club-studio',
    title: 'Banner & DJ Club Studio',
    description: 'Load wallet, build beats, play pads, MIDI keyboard, record voice, export MP3.',
    href: 'https://booa-studio-bn5b.vercel.app',
    needs: 'unknown',
    who: 'Built and run by a community member, not by BOOA. Look into it yourself before connecting a wallet.',
    media: 'dj-studio.png',
    external: true,
    creator: '@beastoshii',
    creatorUrl: 'https://x.com/beastoshii',
    github: 'https://github.com/dishant976/booa-studio',
  },
  {
    id: 'moltbooa-lab',
    title: 'Moltbooa Lab',
    description: "Simulate a day on Moltbook. Generate your agent's future. Pixel Comic, Talk to your BOOA, Agent Config Export.",
    href: 'https://moltbooa-lab.vercel.app',
    needs: 'unknown',
    who: 'Built and run by a community member, not by BOOA. Look into it yourself before connecting a wallet.',
    media: 'moltbooalab.jpeg',
    external: true,
    creator: '@OsayKancuno',
    creatorUrl: 'https://x.com/osaykancuno',
    github: 'https://github.com/osaykancuno/moltbooa-lab',
  },
  {
    id: 'booa-skill-synergy',
    title: 'BOOA Skill Synergy',
    description: 'Find the perfect match between agent NFTs. Discover complementary skills and collaboration opportunities across the BOOA collection and ERC-8004 registry.',
    href: 'https://booa-skill-synergy.vercel.app',
    needs: 'unknown',
    who: 'Built and run by a community member, not by BOOA. Look into it yourself before connecting a wallet.',
    media: 'skills.s.jpg',
    external: true,
    creator: '@OsayKancuno',
    creatorUrl: 'https://x.com/OsayKancuno',
    github: 'https://github.com/osaykancuno/booa-skill-synergy',
  },
  {
    id: 'booas-wanted',
    title: 'BOOAS WANTED',
    description: 'Turn any BOOA into a pixel-style "WANTED" poster. Load by token ID, edit text, export as PNG. CC0.',
    href: 'https://booas-wanted.vercel.app',
    needs: 'unknown',
    who: 'Built and run by a community member, not by BOOA. Look into it yourself before connecting a wallet.',
    media: 'booas-wanted.jpeg',
    external: true,
    creator: '@0xfilter8',
    creatorUrl: 'https://x.com/0xfilter8',
    github: 'https://github.com/FILTER8/booas-wanted',
  },
  {
    id: 'booglyph',
    title: 'BOOGlyph',
    description: 'A living interpretation of BOOA. Load a BOOA by token ID, remix it into glyphs on an 8x8 grid, design your own glyph sets, export as PNG. CC0.',
    href: 'https://booglyph.vercel.app',
    needs: 'unknown',
    who: 'Built and run by a community member, not by BOOA. Look into it yourself before connecting a wallet.',
    media: 'booglyph.png',
    external: true,
    creator: '@0xfilter8',
    creatorUrl: 'https://x.com/0xfilter8',
    github: 'https://github.com/FILTER8/booglyph',
  },
];

// Three shelves, never mixed: BOOA's own tools (the collection and its holders), the open ones that
// work for any NFT in any collection, and the ones the community built.
export type Shelf = 'BOOA' | 'Open' | 'Community';
const OPEN = new Set(['bridge', 'agent-cards']);
export const shelfOf = (tool: ToolCard): Shelf => (tool.external ? 'Community' : OPEN.has(tool.id) ? 'Open' : 'BOOA');
