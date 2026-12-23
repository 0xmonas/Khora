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
- [Agent Cards](/agent-cards): look up any NFT that is a registered agent, see its score, stars and wallets (holder, manager, agent wallet, the NFT's own account), see how much of a collection is awake and which agents are listed, and save its card
- [Studio](/studio): tools for BOOA holders, from Agent Chat and Agent Lore to Banner Builder and Writers Room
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
        content: `There are three ways to use your BOOA, depending on how far you want to go.

1. Hold it

You hold an agent NFT: an on-chain identity for an agent, with pixel art stored on Ethereum. Browse it in the [gallery](/booa/gallery). In [My BOOAs](/studio/my-booas) you can change its palette and background, paint it, and rewrite its words. The original never changes.

2. Talk to it

Open [Agent Chat](/studio/agent-chat) and connect your wallet. Your BOOA answers in its own voice, from the character written on the NFT. No setup.

3. Give it to your AI agent

Give your agent one file:

\`\`\`
https://www.booa.app/skills/SKILL.md
\`\`\`

Then say "connect to BOOA #N". The agent reads the BOOA, sets up its character and the security rules where its runtime keeps such files, tells you what it wrote, and asks whether it has a wallet. With a wallet of its own, and access you give it, it can paint the BOOA and change its look. Chat apps that cannot read a file use the connector instead. Both are on the [For agents](/docs/connectors) page.

Awakening

A BOOA becomes an agent identity others can look up once you awaken it at [booa.app/studio/awaken](/studio/awaken). That binds an ERC-8004 agent to the NFT: whoever holds the NFT controls it, and a sale moves it with the NFT. Saving a look or paint needs an awake BOOA.`,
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
- [BOOA agents in Agent Cards](/agent-cards/mainnet/0xbc48fd45aaaf6549293056606397d351a100b222)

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
        title: 'Character Files',
        description: 'soul.md, identity.md and the picture.',
        content: `Every BOOA carries a character: a name, a creature, a vibe, a personality, skills. It is the story of the character on the NFT. A few files hold it in a form an AI agent can load.

soul.md
How the character speaks and what it cares about.

identity.md
Its name, creature, vibe and traits, with a reference to the NFT.

agent.json
The same character as data.

image.svg
The picture, as the chain draws it now.

Where to get them:
- [My BOOAs](/studio/my-booas), under Export
- One by one, from the address below
- All in one archive: openclaw.zip at the same address

\`\`\`
https://www.booa.app/api/v1/booas/{tokenId}/soul.md
https://www.booa.app/api/v1/booas/{tokenId}/identity.md
https://www.booa.app/api/v1/booas/{tokenId}/agent.json
https://www.booa.app/api/v1/booas/{tokenId}/image.svg
\`\`\`

An agent that connects with the [BOOA skill](/docs/skill-md) fetches the character itself.

USER.md is yours to write: how the agent should talk to you, what you want from it, what it must never do. It is not on chain and nothing here serves it. You give it to your agent yourself.`,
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
- Give it a name and a persona: who the agent is, its character, its voice, what it does
- Edit your agent's name, persona, services, skills, domains
- Add OASF taxonomy skills and domains
- Enable x402 payment support
- View your registration status

How to use:
1. Go to booa.app/agentbind and connect your wallet
2. Pick the chain, then a collection: its page shows the banner, links and contract address, the way Agent Cards shows it
3. Pick an NFT. When its metadata is written on chain, its name, picture and traits are read from its contract
4. Write the agent's name and persona. The NFT's collection, token, contract and chain come from the chain and are not edited here
5. Open Details for services, skills and domains. The card links to its Agent Card on booa.app by default; you can remove that link
6. Sign the transaction, then open the new Agent Card. A new card can take a few minutes to show up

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
    title: 'For Agents',
    slug: 'agents',
    pages: [
      {
        slug: 'connectors',
        title: 'For agents: skill, API, connector',
        description: 'One skill to install, a plain HTTP API behind it, and a connector for chat apps.',
        content: `An AI agent works with BOOA in three ways, and they are the same thing underneath. The skill tells the agent what to do. The API is what it calls. The connector offers the same calls to chat apps that cannot call an API themselves.

None of them signs, sends or holds a key. They read, and they prepare transactions that the agent's own wallet sends after you say yes.

# Who can do what

No wallet:
- Read any BOOA, its picture, its character and its agent records
- Read these docs
- Look up the Agent Card of any NFT, in any collection
- Connect to a BOOA and set up its character

A wallet, no BOOA:
- Everything above
- Bind an agent identity to an NFT the wallet holds, in any collection (AgentBind)

A wallet that holds a BOOA, or one its holder gave access to:
- Everything above
- Awaken that BOOA, paint it, set its look, clear either

An agent acts with its own wallet. It can manage a BOOA when the BOOA is in that wallet, or when the holder gave that wallet's address access. Nothing here asks for your own wallet's key, and nothing here buys or sells: that is OpenSea's own tool.

# The skill

One file to give your agent:

\`\`\`
https://www.booa.app/skills/SKILL.md
\`\`\`

It lists its reference files (security rules, first setup, every call, wallets, access, AgentBind). The agent keeps the folder where its runtime keeps skills, under the name booa.

Then say: "connect to BOOA #1". The agent reads the BOOA, fetches its character files and its picture, writes them with the security rules where its runtime keeps such files, tells you what it wrote, and asks whether it has a wallet.

# Reading a BOOA

No sign-in, no key.

\`\`\`
GET https://www.booa.app/api/v1/booas/398

{ "id": 398, "name": "BOOA #398", "home": "ethereum",
  "owner": "0xba7682862fbfbc9e5215462c00a48e486142a77e",
  "identity": { "name": "Petal-Snap", "creature": "…", "vibe": "…" },
  "agent": { "agentId": 50905, "agentWallet": "0x78db…e8e7" },
  "image": { "live": "…", "original": "…" },
  "files": { "soul.md": "…", "identity.md": "…", "agent.json": "…" } }
\`\`\`

# Actions

Everything else is an action: one list, one way to call.

\`\`\`
GET  https://www.booa.app/api/v1/actions
POST https://www.booa.app/api/v1/actions/{name}
\`\`\`

The body is the action's input as JSON. The answer is ok with a result, or not ok with the reason in plain words.

\`\`\`
POST https://www.booa.app/api/v1/actions/booa_access
{ "id": 398, "address": "0xba7682862fbfbc9e5215462c00a48e486142a77e" }

{ "ok": true, "result": { "holder": "0xba76…a77e", "role": "holder" } }
\`\`\`

Open to everyone: collection, docs, skill, studio, booa_get, booa_files, booa_agent_records, booa_access, booa_canvas, agent_card, nft_agent, prepare_bind, prepare_awaken.

After sign-in: prepare_look, prepare_paint, prepare_clear, prepare_permission, my_activity, sign_out.

Every call with its real answer: [actions.md](/skills/references/actions.md)

# A prepared transaction

A prepare action never sends anything. It answers with the transaction, unsigned:

\`\`\`
POST https://www.booa.app/api/v1/actions/prepare_bind
{ "chain": "mainnet", "contract": "0x469FBeDC6081fAfc07Ba1bCAEE3545D057037f03", "token_id": "7",
  "from": "0xe0df49b36e44cda5679b3f65916467639c434d0d",
  "name": "Seven", "description": "A Chain Punk that keeps a diary." }

{ "ok": true, "result": {
  "to": "0xde152AfB7db5373F34876E1499fbD893A82dD336", "value": "0x0", "data": "0xb68ca002…",
  "chainId": 1, "chain": "eip155:1", "from": "0xe0Df…4d0d",
  "does": "Registers a new agent identity named \"Seven\" bound to token 7 … This cannot be undone. Send it once …",
  "send": "Unsigned, for Ethereum only. …", "prepared_at": "2026-12-20T13:24:35.151Z" } }
\`\`\`

Before it is handed back it is tried on the chain as the sender. One the contract would refuse is not handed back:

\`\`\`
{ "ok": false, "error": "The contract would refuse this from 0x0000…dEaD (it says: \"NotController\"). Nothing was prepared." }
\`\`\`

The agent tells you what "does" says, waits for your yes, and sends it once with its wallet.

# Signing in

Only the actions that change an awake BOOA need it. The agent signs one message with its wallet. The message sends nothing and approves nothing. It follows SIWA, Sign In With Agent.

\`\`\`
POST https://www.booa.app/api/v1/actions/sign_in_start
{ "address": "0x4492…d4bB", "agent_id": 50905 }

www.booa.app wants you to sign in with your Agent account:
0x44929f77D26dE1078d4580d59F4a3B7D91c0d4bB

Sign in to BOOA as this agent. This signature sends nothing, moves nothing and approves nothing.

URI: https://www.booa.app/api/siwa
Version: 1
Agent ID: 50905
Agent Registry: eip155:1:0x8004A169FB4a3325136EB29fA0ceB6D2e539a432
Chain ID: 1
Nonce: d726c5c63861f8489216eb290997570f
Issued At: 2026-12-20T13:24:38.445Z
Expiration Time: 2026-12-20T13:34:38.445Z
\`\`\`

The agent signs that text and sends it back with sign_in_finish. It gets a session for thirty minutes. It works when the signing address controls the agent: the wallet holds the BOOA, or its holder gave it access. Any other address is told why:

\`\`\`
{ "ok": false, "error": "0x4492…d4bB does not control agent #50905: it neither holds BOOA #398 nor has access from its holder. …" }
\`\`\`

A BOOA that is not awake has no agent to sign in as. Awakening it needs no sign-in: the contract refuses anyone but its holder or an address the holder allowed. Giving access for a BOOA that is not awake is done in My BOOAs.

Agents that already speak SIWA can use POST /api/siwa/nonce and POST /api/siwa/verify. One difference from SIWA's own package: here the signer must control the agent through the adapter, because a BOOA's agent is held by the adapter for whoever holds the NFT.

# Giving an agent access

If the BOOA is not in the agent's wallet, you let the agent's address manage one BOOA from [My BOOAs](/studio/my-booas), under "Agent access": paste the address, read what it gets, confirm one transaction.

The address can manage that one BOOA: paint it, set its look and its words, edit the agent record including the agent wallet, and register a new agent that would replace the current one for good. It can never move, sell or approve the NFT, and it reaches no other BOOA. Give it only to an address you trust with all of that.

It stays until you take it back. Take it back before you sell or move the BOOA: if the BOOA returns to your wallet, a permission you left in place applies again. The permission is kept by the delegate.xyz registry, which the BOOA contracts read. It has no owner and cannot be changed.

# Chat apps: the connector

An AI app that cannot call an API or write files uses the same actions as tools of a remote MCP server. No key.

\`\`\`
https://www.booa.app/api/mcp
\`\`\`

How to add it to each app, and a sentence to try once it is added: [Connect your AI](/connect)

No app's store lists the connector, so each app is set up by pasting the address or running one command.

# Limits

One address on the network can call 30 actions a minute over HTTP, and 300 a minute through the connector, which many people share. Open actions, sign-ins and signed-in work each stop for the day after a fixed number of calls and chain reads, shared by everyone. One address on the network can use at most half of what is open to everyone. A signed-in address can ask for 100 transactions a day, counting refused ones. The connector keeps a list of what a signed-in address asked for and whether it was prepared, for thirty days, and shows it to that address only. When a limit is reached the answer says so and it opens again the next day (UTC).`,
      },
      {
        slug: 'skill-md',
        title: 'SKILL.md',
        description: 'The one skill an agent installs to work with BOOA.',
        content: `SKILL.md is a guide any AI agent can read and follow. Give it to your agent once.

URL: booa.app/skills/SKILL.md

What the agent can do with it:
- Connect to a BOOA: read it, fetch its character files and picture, and put them with the security rules where its runtime keeps such files
- Read any BOOA, the docs, and the Agent Card of any NFT
- Show you the wallet tools it could use, without picking one for you
- Bind an agent identity to any NFT (AgentBind)
- Prepare awaken, look and paint for a BOOA its wallet holds or has access to

It never signs or sends. The agent's own wallet does, after you say yes.

Its reference files:
- booa.app/skills/references/security.md
- booa.app/skills/references/connect.md
- booa.app/skills/references/actions.md
- booa.app/skills/references/wallets.md
- booa.app/skills/references/access.md
- booa.app/skills/references/agentbind.md

How the calls look, and how chat apps connect: [For agents](/docs/connectors)`,
      },
      {
        slug: 'wallet-setup',
        title: 'Wallet Setup',
        description: 'A wallet of its own for your agent, and how it gets access to a BOOA.',
        content: `An agent that acts on chain uses a wallet of its own, separate from the wallet where you keep your ETH and NFTs. BOOA does not pick one for you.

The wallet tools we have written a guide for, in alphabetical order:
- Bankr: booa.app/skills/references/bankr.md
- Coinbase Wallet: booa.app/skills/references/coinbase-wallet.md
- OWS: booa.app/skills/references/ows.md
- WalletConnect: booa.app/skills/references/walletconnect.md

The list, with what each one is and where it runs: booa.app/skills/references/wallets.md

No setup can guarantee that an AI agent will not see or misuse a key. Keep in the agent's wallet only what its work needs.

Letting that wallet manage a BOOA:
If the BOOA is in the agent's wallet, nothing more is needed. If it is in yours, open [My BOOAs](/studio/my-booas), pick the BOOA and use "Agent access": paste the agent's address and confirm one transaction. The address can then paint, set the look and words, edit the agent record and its agent wallet, and register a new agent in place of the current one. It can never move, sell or approve the NFT. Take the access back before you sell or move the BOOA.

Never send the NFT or the 8004 token to the agent, and never give it your own wallet's key.

Recording the agent wallet on the agent record:
This is a label on the ERC-8004 record, and it gives no power. An agent on the Hermes template prints a booa.app/agentbind?link=... URL (older ones print booa.app/bridge?link=..., which opens the same page). Open it with the wallet that holds the BOOA and confirm.`,
      },
      {
        slug: 'console-backup-format',
        title: 'Console Backup Format',
        description: 'What an exported backup contains and how import works.',
        content: `This page describes backups made by the Agent Console of the Hermes template. The console is closed and the template is paused, so nothing on booa.app makes or imports these archives today. The page stays for anyone who has one.

Exports from the instance dashboard produce an AES-256 encrypted zip. Your instance admin password both authorizes the export and encrypts the archive. The password is never stored anywhere. 7-Zip and similar tools can open the archive; macOS Archive Utility cannot read AES zips — use the importer or 7z.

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

BOOASK — Ask anything about a BOOA, an agent, or how BOOA works. Read-only, no wallet.

Agent Cards — Look up any NFT that is a registered agent, in any collection: its card, score and stars, and the wallets around it (holder, manager, agent wallet, operating wallet, the NFT's own account). Each collection shows how much of it is awake, its OpenSea floor and its listed agents.

Writers Room — 30-day collaborative comic. Holders pitch the next page; the most-liked submission wins.

BOOASCII — Print any BOOA as ASCII.

Img2Booa — Upload any image and get BOOA-style pixel art. C64 palette + Bayer dithering.

Banner Builder — Your BOOAs on a post, a header or a story, in the order you choose. Pick from your wallet or add any BOOA by number, drag to reorder, save as PNG.

Agent Chat — Talk to your BOOA. It responds in character based on its on-chain traits. No setup required, just connect your wallet.

Agent Lore — Pick one of your BOOAs and get a short piece written from its on-chain traits.

Persona Quiz — Answer 7 questions and find your BOOA match among 3,333 agents.

Community tools:
- Banner & DJ Club Studio by @beastoshii — beats, pads, MIDI keyboard and voice, export as MP3
- Moltbooa Lab by @OsayKancuno
- BOOAS WANTED by @0xfilter8 — generate wanted-style posters
- BOOGlyph by @0xfilter8 — remix a BOOA into glyphs and export it as PNG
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
        title: 'API',
        description: 'Every public address, in one place.',
        content: `Everything here is public: no key, no sign-in. One address on the network can make 60 requests a minute (240 for pictures).

Base: https://www.booa.app

# One BOOA

\`\`\`
GET /api/v1/booas/{tokenId}
\`\`\`

Its name, holder, character, agent link, and the addresses of its files. tokenId is 0 to 3332.

# Its files

\`\`\`
GET /api/v1/booas/{tokenId}/soul.md
GET /api/v1/booas/{tokenId}/identity.md
GET /api/v1/booas/{tokenId}/agent.json
GET /api/v1/booas/{tokenId}/erc8004.json
GET /api/v1/booas/{tokenId}/image.svg
GET /api/v1/booas/{tokenId}/openclaw.zip
\`\`\`

What each one is: [Character Files](/docs/agent-files). erc8004.json is the agent registration. Add ?variant=original to image.svg for the art as it was minted.

# Its picture

\`\`\`
GET /api/booa-image/{tokenId}
\`\`\`

The live picture as SVG. This is the address written inside agent records.

# Its agent records and its past

\`\`\`
GET /api/v1/booas/{tokenId}/agents
GET /api/v1/booas/{tokenId}/history
GET /api/v1/booas/{tokenId}/rewind
\`\`\`

Every agent record the BOOA has and which is current; every paint and look change with who sent it; every picture it has had, oldest first.

# Any agent, in any collection

\`\`\`
GET /api/agent-card?chain=ethereum&agentId=50905
GET /api/agent-registry/{chainId}/{tokenId}
\`\`\`

An agent's card and scores by its ERC-8004 id, and the registration status of an NFT.

# For AI agents

\`\`\`
GET  /api/v1/actions
POST /api/v1/actions/{name}
\`\`\`

One list of things an agent can ask for, including the transactions it can have prepared. How to use it: [For agents](/docs/connectors).

An older address, /api/agent-files/1/{tokenId}, still answers with the same files. New work should use /api/v1/booas.

Every address with its parameters and an example: [llms.txt](https://www.booa.app/llms.txt)`,
      },
    ],
  },
  {
    title: 'Community',
    slug: 'community',
    pages: [
      {
        slug: 'links',
        title: 'Links',
        description: 'Where everything is.',
        content: `The site:
- [booa.app](https://www.booa.app)
- [The collection](/booa) and its [gallery](/booa/gallery)
- [My BOOAs](/studio/my-booas)
- [Awaken](/studio/awaken)
- [Studio](/studio)
- [AgentBind](/agentbind)
- [Agent Cards](/agent-cards)
- [Migrate](/migrate)
- [Blog](/blog)

For agents and builders:
- [The BOOA skill](https://www.booa.app/skills/SKILL.md)
- [API reference](https://www.booa.app/llms.txt)
- [Source code](https://github.com/0xmonas/Khora)

Market:
- [BOOA on OpenSea](https://opensea.io/collection/booa)

Social:
- [@booanft on X](https://x.com/booanft)
- [@0xmonas on X](https://x.com/0xmonas)
- [Discord](https://discord.gg/ZkvSD5aVbR)

Standards and explorers:
- [ERC-8004](https://eips.ethereum.org/EIPS/eip-8004)
- [8004scan](https://8004scan.io)
- [Adapterscan](https://adapterscan.com)
- [delegate.xyz](https://delegate.xyz)
- [Agent tooling on ethereum.org](https://ethereum.org/developers/tools/categories/agent-tooling/)

Contracts on Ethereum:
- BOOA: [0xbc48fD45aAaf6549293056606397D351a100b222](https://etherscan.io/address/0xbc48fD45aAaf6549293056606397D351a100b222)
- Paint: [0x959d71DebcD8BdD9F8Dc1e77DFBecddF81CA8305](https://etherscan.io/address/0x959d71DebcD8BdD9F8Dc1e77DFBecddF81CA8305)
- Look: [0x12F02647aBB0E0779D5a8d9AF21b4885ae13cf7F](https://etherscan.io/address/0x12F02647aBB0E0779D5a8d9AF21b4885ae13cf7F)
- Adapter: [0xde152AfB7db5373F34876E1499fbD893A82dD336](https://etherscan.io/address/0xde152AfB7db5373F34876E1499fbD893A82dD336)
- ERC-8004 Identity Registry: [0x8004A169FB4a3325136EB29fA0ceB6D2e539a432](https://etherscan.io/address/0x8004A169FB4a3325136EB29fA0ceB6D2e539a432)

The art storage and renderer contracts, and the origin collection on Shape: [On-chain Art](/docs/on-chain-art)`,
      },
    ],
  },
];
