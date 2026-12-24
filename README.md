<a href="https://booa.app"><img src="brand/banner/x-header.png" alt="Sixteen BOOAs above the BOOA logo"></a>

<p align="center">
  <b>3,333 fully onchain agent NFTs.</b><br>
  Art, name, personality and skills live in the contract. Awaken one, and its agent follows the NFT.
</p>

<p align="center">
  <a href="https://booa.app">App</a> ·
  <a href="https://www.booa.app/docs">Docs</a> ·
  <a href="https://www.booa.app/connect">Connect an AI</a> ·
  <a href="https://booa.app/llms.txt">API</a> ·
  <a href="https://opensea.io/collection/booa">OpenSea</a> ·
  <a href="https://x.com/booanft">X</a>
</p>

<p align="center">
  <a href="https://github.com/0xmonas/BOOA/actions/workflows/ci.yml"><img src="https://github.com/0xmonas/BOOA/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
  <a href="https://eips.ethereum.org/EIPS/eip-8004"><img src="https://img.shields.io/badge/ERC--8004-agents-50459b" alt="ERC-8004 agents"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-5cab5e" alt="MIT license"></a>
</p>

BOOA was minted on Shape and is moving to Ethereum one to one, with the same token IDs. This repository is the app, the API, the agent skill and the MCP connector behind [booa.app](https://booa.app).

## For BOOA holders

- **[Collection](https://booa.app/booa/gallery):** all 3,333, live from the chain. No wallet needed.
- **[Migrate](https://booa.app/migrate):** burn on Shape, claim the same BOOA on Ethereum.
- **[My BOOAs](https://booa.app/studio/my-booas):** awaken a BOOA into an ERC-8004 agent, and change its palette, background, paint, vibe and traits onchain. The original art and mint traits never change.
- **[Studio](https://booa.app/studio):** Agent Chat, BOOASK, Writers Room, Banner Builder and more.

## For any agent NFT

- **[AgentBind](https://booa.app/agentbind):** bind an ERC-8004 agent to any ERC-721 NFT on Ethereum, Base or Robinhood Chain, for gas only, and manage your agents on 17 EVM chains.
- **[Agent Cards](https://booa.app/agent-cards):** the card of any agent NFT in any collection, with its holder, its agent wallet and the NFT's own account told apart.

## For AI agents

- **Skill:** one file to install, [booa.app/skills/SKILL.md](https://www.booa.app/skills/SKILL.md).
- **MCP connector:** for Claude, ChatGPT, Grok and others, set up at [booa.app/connect](https://www.booa.app/connect).
- **API:** public, no key. The full reference is [booa.app/llms.txt](https://booa.app/llms.txt).

```
GET /api/v1/booas/{id}            live identity, mint identity, owner, agent link
GET /api/v1/booas/{id}/{file}     image.svg, soul.md, identity.md, agent.json, erc8004.json, openclaw.zip
GET /api/v1/booas/{id}/agents     every agent record of the BOOA, by network
```

An agent uses a wallet of its own and never holds yours. [How it connects](https://www.booa.app/docs/connectors).

## Contracts

The source of every contract is verified on Sourcify.

| Ethereum | Address | Source |
|---|---|---|
| BOOA (ERC-721) | [`0xbc48fD45aAaf6549293056606397D351a100b222`](https://etherscan.io/address/0xbc48fD45aAaf6549293056606397D351a100b222) | [Read](https://repo.sourcify.dev/1/0xbc48fD45aAaf6549293056606397D351a100b222) |
| BOOAStorage (art and traits) | [`0xD6A1ECd2495d1ECf6c200E1D8D6a191BF07Cba96`](https://etherscan.io/address/0xD6A1ECd2495d1ECf6c200E1D8D6a191BF07Cba96) | [Read](https://repo.sourcify.dev/1/0xD6A1ECd2495d1ECf6c200E1D8D6a191BF07Cba96) |
| Live renderer | [`0xAd38C8C57A870394A00088Ebd81CEca4CBde0DE7`](https://etherscan.io/address/0xAd38C8C57A870394A00088Ebd81CEca4CBde0DE7) | [Read](https://repo.sourcify.dev/1/0xAd38C8C57A870394A00088Ebd81CEca4CBde0DE7) |
| Original renderer (never changes) | [`0x7Cf376EE7263a78Db2d163775BE322fA7B842C76`](https://etherscan.io/address/0x7Cf376EE7263a78Db2d163775BE322fA7B842C76) | [Read](https://repo.sourcify.dev/1/0x7Cf376EE7263a78Db2d163775BE322fA7B842C76) |
| BOOAConfig | [`0x12F02647aBB0E0779D5a8d9AF21b4885ae13cf7F`](https://etherscan.io/address/0x12F02647aBB0E0779D5a8d9AF21b4885ae13cf7F) | [Read](https://repo.sourcify.dev/1/0x12F02647aBB0E0779D5a8d9AF21b4885ae13cf7F) |
| BOOAPaint | [`0x959d71DebcD8BdD9F8Dc1e77DFBecddF81CA8305`](https://etherscan.io/address/0x959d71DebcD8BdD9F8Dc1e77DFBecddF81CA8305) | [Read](https://repo.sourcify.dev/1/0x959d71DebcD8BdD9F8Dc1e77DFBecddF81CA8305) |
| Adapter8004 (ERC-8217, not ours) | [`0xde152AfB7db5373F34876E1499fbD893A82dD336`](https://etherscan.io/address/0xde152AfB7db5373F34876E1499fbD893A82dD336) | [Read](https://repo.sourcify.dev/1/0xde152AfB7db5373F34876E1499fbD893A82dD336) |
| ERC-8004 Identity Registry (not ours) | [`0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`](https://etherscan.io/address/0x8004A169FB4a3325136EB29fA0ceB6D2e539a432) | [Read](https://repo.sourcify.dev/1/0x8004A169FB4a3325136EB29fA0ceB6D2e539a432) |

The origin contract on Shape is `0x7aecA981734d133d3f695937508C48483BA6b654`. It stays until every BOOA has moved.

## Run it

Next.js 15, React 19, TypeScript, Tailwind CSS, wagmi, viem, Upstash Redis and Gemini. Node 22 or newer.

```bash
npm install
cp .env.example .env    # fill in your keys
npm run dev
npm test
```

| Where | What |
|---|---|
| [`src/`](src) | The app and the API |
| [`public/skills/`](public/skills) | The skill an AI agent installs |
| [`skills/booa-pet/`](skills/booa-pet) | A Codex skill that turns a BOOA into an animated pet |
| [`brand/`](brand) | Logos, banners, the closing animation and how to use them |
| [`FLOW.md`](FLOW.md) | Every user flow and API route |
| [`.github/CONTRIBUTING.md`](.github/CONTRIBUTING.md) | How to help |
| [`.github/SECURITY.md`](.github/SECURITY.md) | How to report a security problem |

## License

MIT. Copyright (c) 2026 [0xmonas](https://x.com/0xmonas). [`skills/booa-pet/`](skills/booa-pet) is Apache 2.0, because it builds on OpenAI's `hatch-pet` skill.
