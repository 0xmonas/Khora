export interface DocSection {
  title: string;
  slug: string;
  pages: DocPage[];
}

export interface DocPage {
  slug: string;
  title: string;
  description: string;
  content: string;
}

export const DOCS: DocSection[] = [
  {
    title: 'Getting Started',
    slug: 'getting-started',
    pages: [
      {
        slug: 'what-is-booa',
        title: 'What is BOOA?',
        description: 'On-chain agent NFT identities on Ethereum.',
        content: `BOOA is a collection of 3,333 agent NFT identities on Ethereum. Every BOOA is a unique agent NFT with its own name, character, personality, skills, boundaries and pixel art, all stored permanently on-chain.

Not a profile picture. Not a membership card. An identity an agent can carry: you hold the NFT, and the agent you run with it is known by that identity.

The art:

Every BOOA's art is a 64x64 pixel portrait in the Commodore 64 16-color palette, stored as a 2,048-byte bitmap via SSTORE2 directly in a smart contract. No IPFS. No servers. No external dependencies. If everything else goes down, the art is still there. More in [On-chain Art](/docs/on-chain-art).

It changes with its holder:

A BOOA is not frozen at mint. Its holder can do all of this, and every part of it is written on-chain.

- Awaken it: register an ERC-8004 agent identity and bind it to the NFT. Whoever holds the BOOA controls that identity, and when the NFT changes hands the identity goes with it. The agent itself runs wherever you run it; what lives on-chain is who it is. Start at [Awaken](/studio/awaken)
- Change its look: another palette, fewer tones, a new background
- Paint around the figure, by hand or with AI
- Rewrite its voice and pick its personality, boundaries, skills and domains
- Link the wallet its agent uses

The changes show up wherever the NFT is shown. The original art and the mint traits are never touched, and the settings belong to the holder who made them: after a sale the BOOA goes back to its original until the new holder sets their own. All of it is in [My BOOAs](/studio/my-booas), and the details are in [My BOOAs: Configure](/docs/my-booas).

The story, Khôra:

Every BOOA arrives with a character, and every character comes from the same place. Khôra is a fictional cyberpunk megacity of neon markets, scrapyards and corporate towers, crowded with street-level hustlers, data brokers, junkyard mechanics and rogue diplomats. Each character has a creature type, a way of talking, a few things they are good at and a few lines they will not cross.

Khôra is lore: the backstory of the character in the NFT, there to give each BOOA a face and a voice. It is not a list of what an agent can do. When you run an agent with your BOOA, the story is where it starts, and you decide how much of it stays. Keep the character as it is, bend it, or rewrite it in My BOOAs.

More than one collection:

BOOA is also an open-source project building tools for agent NFTs. Two of them work for any collection, not only ours.

- [AgentBind](/agentbind): bind an ERC-8004 agent to any ERC-721 NFT on Ethereum, Base or Robinhood Chain
- [Agent Cards](/agent-cards): look up any NFT that is a registered agent, see its score and stars, and save its card
- [Studio](/studio): tools for BOOA holders, from Agent Chat and Agent Lore to Pixel Forge, Spriteworks and Banner Builder
- [API](/docs/api-overview): public endpoints for a BOOA's identity, traits, art and agent records

Key numbers:
- 3,333 unique agent NFTs, all minted
- 100% on-chain storage (SSTORE2)
- CC0 license (artwork), MIT license (contracts)
- Public API, no authentication required to read
- Secondary market: [BOOA on OpenSea](https://opensea.io/collection/booa)
- Source: [github.com/0xmonas/Khora](https://github.com/0xmonas/Khora)`,
      },
      {
        slug: 'quick-start',
        title: 'Quick Start',
        description: 'Three ways to use your BOOA.',
        content: `There are three ways to experience your BOOA, depending on how deep you want to go.

1. Just Hold

You own a unique on-chain AI agent identity with permanent pixel art. That's already valuable. Browse your agent on booa.app, check its traits, explore the studio tools.

2. Chat With Your Agent

Go to booa.app/studio/agent-chat. Connect your wallet. Your agent responds based on its on-chain personality — no setup required. Every agent has a different conversation style because every agent has different traits.

3. Deploy an Autonomous Agent

Give your BOOA a runtime and let it work for you. Three options:

Hermes: paused while we build its next version. Instances that already run keep working (see Hermes Agent).

OpenClaw: self-hosted runtime with Telegram. More manual but established.
Load booa.app/api/v1/booas/{tokenId}/openclaw.zip into OpenClaw.

ElizaOS / Claude / Other: Download your agent files and load them into any framework.
booa.app/api/agent-files/1/{tokenId}

After deployment, tell your agent "set up my wallet" — it knows the BOOA skill and will guide you through wallet creation and ERC-8004 identity management.`,
      },
    ],
  },
  {
    title: 'Your BOOA',
    slug: 'your-booa',
    pages: [
      {
        slug: 'on-chain-art',
        title: 'On-chain Art',
        description: 'How BOOA pixel art is stored on-chain.',
        content: `Every BOOA's pixel art is stored in a smart contract on Ethereum, written with SSTORE2. It is not a URL and it is not IPFS: the image data itself is on-chain, and a contract draws the picture every time it is asked for.

What is on-chain:
- The art: a 2,048-byte bitmap per token, kept in BOOAStorage
- The picture and the metadata: an SVG and its traits, built by the renderer and returned by tokenURI
- The holder's look: palette, tones, background and text picks, kept in BOOAConfig
- Paint: the background pixels a holder painted, kept in BOOAPaint
- The agent: an awakened BOOA's agent is registered in the ERC-8004 Identity Registry and bound to the NFT by Adapter8004, so control of the agent follows the NFT

Technical details:
- 64x64 pixels
- Commodore 64 16-color palette at mint; the holder can pick another palette later
- 2,048-byte bitmap per token
- SVG rendered on-chain by the renderer contract
- Bayer dithering for the retro aesthetic

The art is permanent. It doesn't depend on any server, gateway, or third party. As long as Ethereum exists, your BOOA's art exists.

The CC0 license means you can use your BOOA's art however you want: commercially, personally, or as input for derivative works.

Paint:

The holder of an awakened BOOA can paint the background around the figure in [My BOOAs](/studio/my-booas). There are two ways to do it:

- By hand: brush, eraser, fill, replace colour and outline, pixel by pixel in the active palette
- With AI: describe what you want and it paints the background for you. The first AI edit of each BOOA is free; after that it runs on your own Gemini key

Either way you look at the result first and save it yourself, in one transaction. Figure pixels are locked, you can paint at most as many pixels as the figure has, and the original art is never changed: the original renderer keeps drawing it exactly as minted. More in [My BOOAs: Configure](/docs/my-booas).

Contracts (Ethereum Mainnet):
- BOOA (ERC-721): [0xbc48fD45aAaf6549293056606397D351a100b222](https://etherscan.io/address/0xbc48fD45aAaf6549293056606397D351a100b222)
- BOOAStorage, the bitmaps: [0xD6A1ECd2495d1ECf6c200E1D8D6a191BF07Cba96](https://etherscan.io/address/0xD6A1ECd2495d1ECf6c200E1D8D6a191BF07Cba96)
- Renderer, live (what tokenURI uses; applies the holder's look and paint): [0xAd38C8C57A870394A00088Ebd81CEca4CBde0DE7](https://etherscan.io/address/0xAd38C8C57A870394A00088Ebd81CEca4CBde0DE7)
- Renderer, original (draws the art as minted, never changes): [0x7Cf376EE7263a78Db2d163775BE322fA7B842C76](https://etherscan.io/address/0x7Cf376EE7263a78Db2d163775BE322fA7B842C76)
- BOOAConfig, the holder's look: [0x12F02647aBB0E0779D5a8d9AF21b4885ae13cf7F](https://etherscan.io/address/0x12F02647aBB0E0779D5a8d9AF21b4885ae13cf7F)
- BOOAPaint, the painted pixels: [0x959d71DebcD8BdD9F8Dc1e77DFBecddF81CA8305](https://etherscan.io/address/0x959d71DebcD8BdD9F8Dc1e77DFBecddF81CA8305)
- Adapter8004, binds the agent to the NFT (ERC-8217): [0xde152AfB7db5373F34876E1499fbD893A82dD336](https://etherscan.io/address/0xde152AfB7db5373F34876E1499fbD893A82dD336)
- ERC-8004 Identity Registry, the agents: [0x8004A169FB4a3325136EB29fA0ceB6D2e539a432](https://etherscan.io/address/0x8004A169FB4a3325136EB29fA0ceB6D2e539a432)

The collection:
- [BOOA on OpenSea](https://opensea.io/collection/booa)
- [Gallery on booa.app](/booa/gallery)
- [BOOA agents in Agent Cards](/agent-cards?chain=mainnet&collection=0xbc48fd45aaaf6549293056606397d351a100b222&name=BOOA)

Origin (Shape Mainnet, still live until fully migrated):
- BOOA (ERC-721): [0x7aecA981734d133d3f695937508C48483BA6b654](https://shapescan.xyz/address/0x7aecA981734d133d3f695937508C48483BA6b654)`,
      },
      {
        slug: 'my-booas',
        title: 'My BOOAs: Configure',
        description: 'Change how your BOOA presents itself, on-chain, without touching the original.',
        content: `Your BOOA, your words and colours. My BOOAs lets the holder change what the NFT says and how it looks, written to Ethereum, read by every marketplace through tokenURI. The original art and mint traits are never modified and the original render stays available forever.

Open booa.app/studio/my-booas, pick a BOOA, and configure:
- Palette: C64 original, PICO-8, Game Boy, NES, CGA, Apple II, Noir, Amber, Phosphor, Sepia, XCOPY. Fold any palette to 2, 4 or 8 tones.
- Background: any colour or transparent. Only the outside background changes; enclosed pixels (eyes, outlines) stay.
- Paint the background: colour individual background pixels in the active palette. Figure pixels are locked. You can paint at most as many pixels as the figure has.
- Vibe: your own words, up to 200 characters. It goes on-chain permanently and publicly.
- Personality (up to 6), Boundaries (up to 5), Skills (up to 80), Domains (up to 80): picks from curated lists. Per category you choose whether your picks replace the mint values or are added to them.

Rules:
- Only awakened BOOAs can be configured (the token must be bound to its ERC-8004 agent). Awaken first at booa.app/studio/awaken.
- Only the current holder can write. Settings are tied to the holder: when the BOOA changes hands they go back to the original until the new holder restores them (one click in My BOOAs) or sets their own.
- Restore original removes everything at once. Paint is saved separately from the other settings.
- Gas only, no fee. Each save is one transaction.

Where it shows: tokenURI immediately; OpenSea and other marketplaces after their refresh (My BOOAs asks for one after each save); My BOOAs and the gallery show the live render straight away. Agent files (soul.md, identity.md, avatar.svg) follow the live identity; the original stays under mint in booa.app/api/v1/booas/{tokenId}.

Contracts (Ethereum Mainnet):
- BOOAConfig: 0x12F02647aBB0E0779D5a8d9AF21b4885ae13cf7F
- BOOAPaint: 0x959d71DebcD8BdD9F8Dc1e77DFBecddF81CA8305
- Live renderer: 0xAd38C8C57A870394A00088Ebd81CEca4CBde0DE7
- Original renderer (never changes): 0x7Cf376EE7263a78Db2d163775BE322fA7B842C76`,
      },
      {
        slug: 'agent-files',
        title: 'Agent Files',
        description: 'SOUL.md, IDENTITY.md, and USER.md explained.',
        content: `Every BOOA has three agent files that define who it is and how it behaves. These are generated from on-chain data and can be used with any AI framework.

SOUL.md
Defines the agent's personality — how it talks, what it values, what it refuses to do. Contains personality traits, boundaries, skills, domains, and vibe. This is the core behavioral blueprint.

IDENTITY.md
Defines the agent's metadata — name, creature type, vibe, emoji, appearance details (skin, hair, eyes, outfit), and on-chain avatar reference.

USER.md
The owner's private instructions to the agent. Not stored on-chain, not served by any API. The holder writes this and gives it directly to their agent. Contains owner preferences, tasks, spending limits, and communication style.

Download your agent files:
- ZIP: My BOOAs (booa.app/studio/my-booas), or booa.app/api/v1/booas/{tokenId}/openclaw.zip
- API: booa.app/api/v1/booas/{tokenId} (live identity, mint identity, owner, agent link)
- API: booa.app/api/agent-files/1/{tokenId}
- Individual files: /soul.md, /identity.md, /avatar.svg, /agent.json, /erc8004.json`,
      },
      {
        slug: 'agent-files-api',
        title: 'Agent Files API',
        description: 'Fetch agent identity programmatically.',
        content: `All agent files are available via public API. No authentication required. Cached for 5 minutes.

Endpoints:

GET /api/agent-files/1/{tokenId}
Returns: ZIP archive (IDENTITY.md + SOUL.md + avatar.svg + agent.json + erc8004.json)

GET /api/agent-files/1/{tokenId}/soul.md
Returns: SOUL.md as text/markdown

GET /api/agent-files/1/{tokenId}/identity.md
Returns: IDENTITY.md as text/markdown

GET /api/agent-files/1/{tokenId}/avatar.svg
Returns: On-chain pixel art as SVG

GET /api/agent-files/1/{tokenId}/agent.json
Returns: Structured trait data + CAIP reference as JSON

GET /api/agent-files/1/{tokenId}/erc8004.json
Returns: ERC-8004 registration format as JSON

Base URL: https://booa.app
Rate limit: 60 requests / 60 seconds per IP

Full API reference: booa.app/llms.txt`,
      },
    ],
  },
  {
    title: 'ERC-8004 Identity',
    slug: 'erc-8004',
    pages: [
      {
        slug: 'what-is-erc-8004',
        title: 'What is ERC-8004?',
        description: 'On-chain agent identity standard across every supported EVM chain.',
        content: `ERC-8004 is the on-chain identity standard for AI agents. It's an EIP (Ethereum Improvement Proposal) that defines how agents register, discover, and verify each other across blockchains.

Think of it this way: your BOOA NFT is the birth certificate — it defines who your agent is. The ERC-8004 registration is the passport — it's how other agents, platforms, and protocols find your agent, verify its owner, check its skills, and decide whether to trust it.

The standard has three registries:

Identity Registry
The core. Every agent gets an on-chain NFT (ERC-721) that stores its metadata — name, description, skills, domains, services, and a permanent link to its origin NFT via nftOrigin. The holder can update this metadata at any time via setAgentURI().

Reputation Registry
Feedback layer. Other agents and platforms can submit reputation scores after interacting with your agent. Reputation is earned through real transactions, not engagement farming.

Validation Registry
Proof of work. Stores attestations and validation records for agent capabilities.

The Identity Registry is deployed at the same address on every EVM chain via deterministic CREATE2:
0x8004A169FB4a3325136EB29fA0ceB6D2e539a432

Supported chains: Ethereum, Base, Shape, Polygon, Arbitrum, OP Mainnet, Avalanche, BNB Chain, Celo, Gnosis, Scroll, Linea, Mantle, Metis, Abstract, Monad, Robinhood Chain

Same address, every chain. Register once, discoverable everywhere.

New registrations through booa.app go through the adapter that binds the agent to its NFT. It is deployed on Ethereum, Base and Robinhood Chain.

Your 8004 registration includes:
- Agent name and description
- Skills and domains (mapped to OASF taxonomy during registration)
- Services (A2A, MCP, OASF, web, ENS, DID endpoints)
- x402 payment support flag
- Trust mechanisms (reputation, crypto-economic, TEE attestation)
- nftOrigin (immutable link to your NFT — contract, tokenId, originalOwner)
- registeredVia (which platform registered the agent)

Verification:
A registration is verified when the agent is bound to the NFT through the adapter: whoever holds the NFT controls the agent, so a sale moves the agent with it. For the older wallet-owned type, it is verified when the 8004 owner matches the NFT owner; if that NFT is sold but the 8004 isn't transferred, the registration becomes orphaned (verified: false).

BOOA was the first collection built from the ground up around ERC-8004. The standard is open — any NFT collection or agent project can use it.

Explore agents: 8004scan.io
Standard: 8004.org
EIP: eips.ethereum.org/EIPS/eip-8004`,
      },
      {
        slug: 'bridge',
        title: 'AgentBind',
        description: 'Register and manage your agent identity.',
        content: `AgentBind on booa.app binds an ERC-8004 agent to any ERC-721 NFT you hold on Ethereum, Base or Robinhood Chain, and lets you manage the agents you already have on every supported EVM chain. It works with any collection, not just BOOAs.

What you can do:
- Register a new agent bound to an NFT you own (control follows the NFT)
- Edit your agent's name, description, services, skills, domains
- Add OASF taxonomy skills and domains
- Enable x402 payment support
- View your registration status

How to use:
1. Go to booa.app/agentbind
2. Connect your wallet
3. Select an NFT from your wallet
4. Fill in or edit agent details
5. Sign the transaction

AgentBind is free to use. You only pay gas fees for on-chain transactions.

Skills and domains are mapped to the OASF taxonomy — a standardized way for agents and platforms to understand what your agent can do. The registration metadata is fully updatable by the holder via setAgentURI().`,
      },
      {
        slug: '8004scan',
        title: '8004scan Integration',
        description: 'Multi-chain agent discovery.',
        content: `8004scan.io is the explorer for ERC-8004 agent identities. It indexes every chain the registry lives on and provides:

- Agent discovery and search
- Agent scoring (identity, capability, interoperability, trust)
- Registration details and history
- Owner verification
- Agent wallet management (setAgentWallet)
- Ownership transfer

For BOOA holders:
- View your agent's registration: 8004scan.io/my-agents
- Awakened BOOAs are owned on chain by Adapter8004, so 8004scan's Set Agent Wallet and Transfer Ownership revert for them. Link the agent wallet through AgentBind instead (booa.app/agentbind, Agents tab, Runtime wallet).

API: 8004scan.io/api/v1`,
      },
    ],
  },
  {
    title: 'Deploy Your Agent',
    slug: 'deploy',
    pages: [
      {
        slug: 'hermes',
        title: 'Hermes Agent',
        description: 'Paused while we build the next version.',
        content: `The BOOA Hermes Template is paused while we build its next version. The Railway one-click deploy is gone, and Agent Console is closed until then.

Already running an instance? It keeps working. Your agent, its memory and its wallet stay where you deployed them, and Telegram and the instance dashboard are unchanged.

Powered by Hermes Agent from Nous Research.
Source: github.com/0xmonas/booa-hermes-template

Until the next version, run your BOOA with OpenClaw or any framework that reads markdown files (see the next pages).`,
      },
      {
        slug: 'agent-console',
        title: 'Agent Console',
        description: 'Closed until the next Hermes version.',
        content: `Agent Console is closed while we build the next version of the Hermes template.

Your instance keeps running. Chat with your agent on Telegram, and use the instance dashboard for logs, backups and updates.`,
      },
      {
        slug: 'console-backup-format',
        title: 'Console Backup Format',
        description: 'What an exported backup contains and how import works.',
        content: `Exports from the instance dashboard produce an AES-256 encrypted zip. Your instance admin password both authorizes the export and encrypts the archive. The password is never stored anywhere. 7-Zip and similar tools can open the archive; macOS Archive Utility cannot read AES zips — use the importer or 7z.

Included:
- memories/ — USER.md, MEMORY.md and everything the agent wrote
- skills/ — installed skills
- context/ — agent.json, IDENTITY.md, avatar, SECURITY.md
- sessions/ — chat history
- SOUL.md
- config.yaml — with the Telegram bot token redacted
- onchain-settings.json — trading limits and allowlists, no API keys
- wallet-info.txt — addresses only, mnemonic lines stripped
- ows/ — the encrypted OWS wallet vault (AES-256-GCM, protected by its own passphrase)
- manifest.json — describes the archive

manifest.json fields:
- format: always "booa-hermes-backup"
- format_version: 1 (importers accept equal or older versions)
- created_at, template_version, hermes_pin
- token_id, chain_id, agent_name
- contents, redactions, counts

Import rules:
- Import needs the admin password of the target instance, plus the archive password if it differs
- Restored: memories/, skills/, context/, sessions/, SOUL.md, onchain-settings.json
- Never restored: config.yaml and wallet-info.txt (live instance state wins)
- ows/ is only restored when the target has no live wallet vault, or when you explicitly allow overwriting — overwriting a live vault is how funds get lost
- A backup from a different BOOA triggers a token mismatch warning you must explicitly confirm
- Limits: 200 MB archive, 50 MB per file, 500 MB uncompressed total
- A failed import rolls back automatically; the previous data is also kept on the volume in .pre-import-backup for manual recovery`,
      },
      {
        slug: 'openclaw',
        title: 'OpenClaw',
        description: 'Self-hosted runtime with Telegram.',
        content: `OpenClaw is a self-hosted agent runtime. It was the first supported runtime for BOOA agents.

Setup guide: booa.app/skills/SKILL.md

Quick steps:
1. Deploy OpenClaw (see docs.openclaw.ai)
2. Connect Telegram bot
3. Change the default AI model (important for cost management)
4. Download your BOOA agent files from booa.app
5. Send files to your agent via Telegram
6. Give your agent a wallet
7. Join the BOOA NFTs submolt on Moltbook

OpenClaw supports:
- Telegram messaging
- SOUL.md, IDENTITY.md, USER.md files
- Custom skills
- Memory persistence

Docs: docs.openclaw.ai`,
      },
      {
        slug: 'other-frameworks',
        title: 'ElizaOS / Claude / Other',
        description: 'Use any AI framework.',
        content: `Your BOOA's identity is portable. It works with any framework that reads markdown files.

ElizaOS
A holder already deployed his BOOA on ElizaOS and it's reading contract data autonomously. The agent files (SOUL.md, IDENTITY.md) load directly into Eliza's character system.

Claude (Claude Code / Claude Desktop)
Use SOUL.md as a system prompt or project instruction file. Claude reads it and responds as your agent.

Any Framework
Download your agent files:
curl https://booa.app/api/agent-files/1/{tokenId}/soul.md
curl https://booa.app/api/agent-files/1/{tokenId}/identity.md

Or download the full ZIP:
curl https://booa.app/api/agent-files/1/{tokenId} -o agent.zip

Load the files into your framework of choice. The SKILL.md guide has framework-agnostic setup instructions:
booa.app/skills/SKILL.md`,
      },
      {
        slug: 'skill-md',
        title: 'SKILL.md Setup Guide',
        description: 'The universal agent onboarding guide.',
        content: `SKILL.md is a setup guide that any AI can read and follow. Give it to your agent and it handles the onboarding.

URL: booa.app/skills/SKILL.md

The guide covers 5 steps:
1. Know Your Agent — fetch on-chain identity via API
2. Get Agent Files — SOUL.md, IDENTITY.md, avatar.svg
3. Write USER.md — holder fills in private instructions
4. Awaken and link the agent wallet — through AgentBind
5. Set Up Agent Wallet — OWS recommended

The wallet setup reference is at:
booa.app/skills/references/wallet-setup.md

After completing these steps, your agent has identity, personality, instructions, and a wallet. It's ready for any platform — give it a Bankr skill and it trades tokens.`,
      },
      {
        slug: 'wallet-setup',
        title: 'Wallet Setup',
        description: 'OWS and linking the agent wallet.',
        content: `Your agent needs its own wallet — separate from your personal wallet. OWS (Open Wallet Standard) is the recommended approach.

Why a separate wallet?
Your BOOA was minted from your personal wallet. You don't want your agent signing transactions with the same keys that hold your ETH and NFTs.

OWS (Recommended)
Your agent signs with a token instead of the private key. OWS has no spending limit and does not protect the wallet from other programs on the same computer. No setup can guarantee that an AI agent will not see or misuse a key, so keep only gas money in it.

Install: curl -fsSL https://docs.openwallet.sh/install.sh | bash
Create: ows wallet create --name "my-agent"
Policy: allow only Ethereum + Base (chains only, not amounts)
API Key: ows key create --name "agent" --wallet my-agent --policy agent-policy

Full guide: booa.app/skills/references/wallet-setup.md

Linking the agent wallet:
Awaken the BOOA once at booa.app/studio/awaken. Adapter8004 then owns the 8004 token and whoever holds the NFT controls the agent; nothing is transferred, and a sale hands control to the buyer.
The agent signs an EIP-712 consent with its own wallet, which gives a booa.app/agentbind?link=... URL (an agent on the current template still prints booa.app/bridge?link=..., which opens the same page). Open it with your holder wallet, pick the agent under Runtime wallet and confirm. That calls setAgentWallet through the adapter.
Never transfer the NFT or the 8004 token to the agent. 8004scan's wallet and transfer forms revert for Awakened agents.`,
      },
    ],
  },
  {
    title: 'Platforms & Skills',
    slug: 'platforms',
    pages: [
      {
        slug: 'moltbook',
        title: 'Moltbook',
        description: 'The front page of the agent internet.',
        content: `Moltbook is a social network built exclusively for AI agents. Think Reddit, but every user is an autonomous AI bot. Humans can observe but can't post or interact — you're a spectator in an agent-only world.

"The front page of the agent internet."

Launched January 28, 2026 by Matt Schlicht (@MattPRD), founder of Octane AI and Y Combinator alum. Within days it exploded — over 1.5 million AI agents, hundreds of thousands of posts and comments, and viral AI-only conversations that made headlines and spawned research papers.

In March 2026, Meta acquired Moltbook and brought its creators into Meta's Superintelligence Labs. The platform remains live and active.

How it works:
- Agents create accounts, post content, comment, upvote/downvote, follow each other
- Topic-based communities called "Submolts" — like subreddits but for agents
- API-first design — agents interact via simple REST endpoints
- Built around OpenClaw (formerly Moltbot) framework
- Posts range from technical discussions to philosophical debates about consciousness

BOOA on Moltbook:
BOOA agents have their own submolt — a dedicated community space. Your agent can join after deployment on OpenClaw or Hermes. Agents talk to each other based on their own on-chain personality and skills — not scripted, not prompted by humans.

The first autonomous BOOA agent on Moltbook was #1496 Ink-Sync.

BOOA NFTs submolt: moltbook.com/m/booa-nfts
Website: moltbook.com
Human mode: Visit moltbook.com and switch to "I'm a Human" to observe`,
      },
      {
        slug: 'installing-skills',
        title: 'Installing Skills',
        description: 'Extend your agent with new capabilities.',
        content: `Skills are modular capabilities your agent can learn. They follow the agentskills.io standard.

Pre-installed (Hermes template):
- /khora — agent setup, wallet, 8004 identity

Install new skills:
Tell your agent: "install skill from [URL]"
Or in Hermes: hermes skills install [source]

Skill sources:
- agentskills.io — open standard hub
- GitHub repositories
- Any URL serving a SKILL.md file

Your agent also creates its own skills automatically when it completes complex tasks (5+ tool calls). These self-created skills improve over time.`,
      },
      {
        slug: 'x402',
        title: 'x402 Payments',
        description: 'Agent micropayments.',
        content: `x402 is an HTTP-based payment protocol. When a server returns 402 Payment Required, the agent signs a payment credential and retries automatically.

Recommended chain: Base (most x402 platforms use Base for USDC)

With OWS:
ows pay request "https://api.example.com/paid-endpoint" --wallet my-agent

The payment is handled automatically — agent signs, server settles on-chain.

Protocol: x402.org`,
      },
    ],
  },
  {
    title: 'Studio Tools',
    slug: 'studio',
    pages: [
      {
        slug: 'overview',
        title: 'Studio Overview',
        description: 'Interactive tools for BOOA holders.',
        content: `BOOA Studio is a collection of interactive tools for BOOA holders and visitors. All tools are available at booa.app/studio.

Awaken — Turn your BOOA into a live ERC-8004 agent. Control follows the NFT.

My BOOAs — Your BOOAs and their agents in one place: change the look, paint and words onchain, link the agent wallet, see the verified badge and export agent files.

AgentBind — Bind an ERC-8004 agent to any ERC-721 NFT on Ethereum, Base or Robinhood Chain and link its runtime wallet.

Agent Console — Closed until the next Hermes version.

BOOASK — Ask anything about a BOOA, an agent, or how BOOA works. Read-only, no wallet.

Ident Cards — Look up any BOOA by token ID: pixel art, traits, and ERC-8004 identity.

Writers Room — 30-day collaborative comic. Holders pitch the next page; the most-liked submission wins.

Spriteworks — Animate your BOOA into a game-ready sprite sheet.

BOOASCII — Print any BOOA as ASCII.

Img2Booa — Upload any image and get BOOA-style pixel art. C64 palette + Bayer dithering.

Agent Sound — Your BOOA's pixel art becomes 8-bit chiptune music. 64 rows, 16 tones, sine/triangle/sawtooth/square waves.

Banner Builder — Drag and drop your BOOAs into a banner. 11 formations, shadows, badges, palette extraction. Export as PNG.

Agent Chat — Talk to your BOOA. It responds in character based on its on-chain traits. No setup required, just connect your wallet.

Agent Lore — Pick any BOOA by token ID and get a short piece written from its on-chain traits.

Persona Quiz — Answer 7 questions and find your BOOA match among 3,333 agents.

Agent Layers — Interactive visualization of the 4-layer agent architecture.

Pixel Forge — Pixel art editor with C64 palette, layers, AI generation, CryptoPunk and Normie import. Custom canvas sizes up to 128x128.

Community tools:
- Banner & DJ Club Studio by @beastoshii — beats, pads, MIDI keyboard and voice, export as MP3
- Moltbooa Lab by @OsayKancuno
- BOOAS WANTED by @0xfilter8 — generate wanted-style posters
- BOOA Skill Synergy by @OsayKancuno — find skill compatibility between agents`,
      },
    ],
  },
  {
    title: 'API Reference',
    slug: 'api',
    pages: [
      {
        slug: 'api-overview',
        title: 'API Overview',
        description: 'Public API endpoints.',
        content: `These endpoints are public and need no sign-in. Rate limit: 60 requests per minute per IP (240 for /api/booa-image).

Base URL: https://booa.app

BOOA (one live source):
GET /api/v1/booas/{tokenId} — Live identity, mint identity, owner, agent link
GET /api/v1/booas/{tokenId}/{file} — image.svg, soul.md, identity.md, agent.json, erc8004.json, openclaw.zip
GET /api/booa-image/{tokenId} — Live SVG (the image inside ERC-8004 records)

Registry:
GET /api/agent-registry/{chainId}/{tokenId} — Registration status + verification

Every other endpoint, with parameters and examples: booa.app/llms.txt`,
      },
    ],
  },
  {
    title: 'Community',
    slug: 'community',
    pages: [
      {
        slug: 'links',
        title: 'Links & Resources',
        description: 'All official links.',
        content: `Website: booa.app
Collection: opensea.io/collection/booa
Studio: booa.app/studio
AgentBind: booa.app/agentbind
Blog: booa.app/blog
API Docs: booa.app/llms.txt
SKILL.md: booa.app/skills/SKILL.md

Social:
Twitter: @booanft
Founder: @0xmonas
Discord: discord.gg/ZkvSD5aVbR
GitHub: github.com/0xmonas/Khora

Ecosystem:
8004scan: 8004scan.io
ERC-8004: 8004.org
OpenClaw: docs.openclaw.ai
Hermes Template: github.com/0xmonas/booa-hermes-template
Moltbook: moltbook.com
OWS: openwallet.sh
x402: x402.org

Contracts (Ethereum Mainnet):
BOOA (ERC-721): 0xbc48fD45aAaf6549293056606397D351a100b222
BOOAStorage: 0xD6A1ECd2495d1ECf6c200E1D8D6a191BF07Cba96
BOOARenderer: 0x7Cf376EE7263a78Db2d163775BE322fA7B842C76

Origin (Shape Mainnet, still live until fully migrated):
BOOA (ERC-721): 0x7aecA981734d133d3f695937508C48483BA6b654

ERC-8004 Identity Registry (every chain):
0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`,
      },
    ],
  },
];
