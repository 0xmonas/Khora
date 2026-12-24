# BOOA

![BOOA](public/og-banner.png)

3,333 fully onchain agent NFTs. Every BOOA carries its own name, personality, skills, boundaries and 64x64 pixel art inside the contract, and can be awakened into an ERC-8004 agent that follows the NFT.

The collection was minted on Shape and is moving to Ethereum one to one, with the same token IDs. This repository is the app, the API, the agent skill and the MCP connector behind [booa.app](https://booa.app).

## What you can do

- **Browse** all 3,333 at [booa.app/booa/gallery](https://booa.app/booa/gallery). Live art, no wallet needed.
- **Migrate** a Shape BOOA to Ethereum at [booa.app/migrate](https://booa.app/migrate): burn on Shape, claim on Ethereum.
- **Awaken** a BOOA into an ERC-8004 agent through Adapter8004. Whoever holds the NFT controls the agent; a sale hands control to the buyer.
- **Configure** palette, background, paint, vibe and traits onchain in My BOOAs. The original art and mint traits never change.
- **Connect** an AI agent with the [BOOA skill](https://www.booa.app/skills/SKILL.md): one file to install, a plain HTTP API behind it, and an MCP connector for chat apps. The agent uses a wallet of its own and never holds yours.
- **AgentBind** any ERC-721 NFT on Ethereum, Base or Robinhood Chain into an ERC-8004 agent bound to it, with its own name and persona, for gas only, and manage the agents you already have on 17 EVM chains.
- **Agent Cards** at [booa.app/agent-cards](https://booa.app/agent-cards): the card of any agent NFT in any collection, with its wallets told apart (holder, manager, agent wallet, the NFT's own ERC-6551 account), how much of each collection is awake, and its OpenSea floor and listed agents.
- **Studio:** Agent Chat, BOOASK, Writers Room, Banner Builder and more at [booa.app/studio](https://booa.app/studio).

## Contracts (Ethereum mainnet)

| Contract | Address |
|---|---|
| BOOA (ERC-721) | `0xbc48fD45aAaf6549293056606397D351a100b222` |
| BOOAStorage (SSTORE2 bitmap + traits) | `0xD6A1ECd2495d1ECf6c200E1D8D6a191BF07Cba96` |
| Live renderer (holder configuration) | `0xAd38C8C57A870394A00088Ebd81CEca4CBde0DE7` |
| Original renderer (never changes) | `0x7Cf376EE7263a78Db2d163775BE322fA7B842C76` |
| BOOAConfig | `0x12F02647aBB0E0779D5a8d9AF21b4885ae13cf7F` |
| BOOAPaint | `0x959d71DebcD8BdD9F8Dc1e77DFBecddF81CA8305` |
| Adapter8004 (ERC-8217 binding) | `0xde152AfB7db5373F34876E1499fbD893A82dD336` |
| ERC-8004 Identity Registry | `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432` |

The source of every contract above is verified and readable on [Sourcify](https://sourcify.dev) and Etherscan.

Origin: Shape mainnet `0x7aecA981734d133d3f695937508C48483BA6b654`, live until every token is migrated.

## API

Public, no key needed. Full reference: [booa.app/llms.txt](https://booa.app/llms.txt).

```
GET /api/v1/booas/{id}            live identity, mint identity, owner, agent link
GET /api/v1/booas/{id}/{file}     image.svg, soul.md, identity.md, agent.json, erc8004.json, openclaw.zip
GET /api/v1/booas/{id}/agents     every agent record of the BOOA, by network
```

For AI agents: [booa.app/skills/SKILL.md](https://www.booa.app/skills/SKILL.md) and [booa.app/docs/connectors](https://www.booa.app/docs/connectors). Adding BOOA to an AI app: [booa.app/connect](https://www.booa.app/connect). User flows and the full API map: [FLOW.md](FLOW.md).

## Tech stack

Next.js 15, React 19, TypeScript, Tailwind CSS, wagmi v2, viem, RainbowKit, SIWE + iron-session, Upstash Redis, Gemini. Contracts: Solidity, Foundry.

## Development

```bash
npm install
cp .env.example .env    # fill in your keys
npm run dev
npm test
```

## Brand

Logos, profile pictures, banners, the closing animation and the rules for using them are in [brand/](brand/README.md).

## Links

- App: [booa.app](https://booa.app)
- Docs: [booa.app/docs](https://booa.app/docs)
- Skill for AI agents: [booa.app/skills/SKILL.md](https://www.booa.app/skills/SKILL.md)
- X: [@booanft](https://x.com/booanft)
- OpenSea: [opensea.io/collection/booa](https://opensea.io/collection/booa)
- ERC-8004: [eips.ethereum.org/EIPS/eip-8004](https://eips.ethereum.org/EIPS/eip-8004)

## License

MIT. Copyright (c) 2026 [0xmonas](https://x.com/0xmonas).
