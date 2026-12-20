---
name: wallets
description: Where to begin when a BOOA holder wants their agent to use a wallet. Lists the wallet tools BOOA has written guides for, without ranking them, and names the step that comes after the choice.
last_checked: 2026-12-20
---

# Wallets: start here


There are many wallets, and BOOA does not pick one for you. This file lists the wallet tools we have written a guide for. Each guide is our advice, checked against that tool's own documentation and against BOOA's contracts. The choice is yours.

Read `security.md` first. Its rules apply to every wallet.

## For the agent: how to present this

- Show your operator the whole list below, in this order, with the one line that describes each. Do not rank them and do not suggest one first.
- Your operator picks. If they ask what one of them is like, how much setup it needs, or what it can and cannot do, answer from that tool's guide and from its official documentation.
- Give an opinion only when your operator asks for one, and say what it is based on.
- If your operator names a wallet that is not on this list, that is fine. Use that wallet's own official documentation, and the rules in `security.md`. Say that BOOA has no guide for it yet.
- Two things below are facts, not preferences: where a tool can run, and whether it creates a new address. Say them plainly, because they decide what is possible.

## The wallet tools we have a guide for

In alphabetical order.

| Tool | What it is | Where it runs | Whose address signs | Guide |
|---|---|---|---|---|
| **Bankr** | An AI agent that comes with its own wallet, run on Bankr's servers | Bankr's own chat, Telegram, a command line; also from other AI apps with a Bankr key | A new address Bankr holds the key for, or your own wallet connected to Bankr | `bankr.md` |
| **Coinbase Wallet** | A connector between an AI app and a Coinbase Wallet | Chat apps and tools on your computer | The Coinbase Wallet it is connected to; that wallet approves each time | `coinbase-wallet.md` |
| **OWS** | A wallet kept in a folder on your own computer | Agents that run on your computer | A new address whose key is on your computer | `ows.md` |
| **WalletConnect** | A link between an AI app and a wallet app | For BOOA actions: agents that run on your computer | The connected wallet's address; that wallet approves each time | `walletconnect.md` |

Other wallets and wallet tools exist, and new ones appear often. A wallet works for a BOOA when it can send a transaction on Ethereum to BOOA's contracts.

OpenSea is not a wallet. It is the marketplace, and it has its own guide: `opensea.md`.

## More tools, from ethereum.org

ethereum.org keeps a list of tools for AI agents on Ethereum, so nobody has to search for them:
https://ethereum.org/developers/tools/categories/agent-tooling/

It had 41 entries when this file was last checked (2026-12-20). The ones a BOOA user is likely to meet, in the list's own order. This is a pointer, not a recommendation; BOOA has not tested them, and each tool's own documentation is the source.

| What for | On the list |
|---|---|
| A wallet or a way to sign | EVM MCP Server, Base MCP, Coinbase Payments MCP (Agentic Wallet), WalletChan MCP, Splits CLI and MCP server, Bankr Skills, request-wallet-sign |
| Buying and selling NFTs | OpenSea Skills |
| Signing in as an agent | SIWA (Sign In With Agent). BOOA's sign-in uses its message form. |
| Learning Ethereum | ETHSkills, wikipethia |

OWS and WalletConnect, which have guides here, are not on that list.

## The step that comes after the choice

This is the important one.

**If the wallet your agent uses holds the BOOA,** nothing more is needed. The holding wallet can already awaken, paint, change the look and edit the agent record.

**If the wallet your agent uses has a new address,** that address can do nothing with your BOOA until you permit it. You give it one narrow permission, from the wallet that holds the BOOA, for that one BOOA. The BOOA does not move. How it works, what it allows, what it does not, and how to take it back: `access.md`.

Do not skip that guide, and do not replace the narrow permission with a wider one because it is easier to find.

## Whatever you choose

- The wallet your agent uses can do more than BOOA actions. What holds it back elsewhere is that wallet's own limits and what you keep in it. Each guide has a part on this.
- A limit you tell your agent in chat is not a limit. Each guide says what that wallet enforces by itself.
- Setup is done by you, not by your agent.
