---
name: coinbase-wallet
description: BOOA's recommendations for using a BOOA through Coinbase Wallet's Wallet MCP. Which mode works for a BOOA, where the BOOA has to be, what an approval looks like, and how to stop it.
last_checked: 2026-12-19
based_on: Coinbase's Wallet MCP documentation on docs.cdp.coinbase.com, and the contracts deployed on Ethereum (BOOA, BOOAPaint, BOOAConfig, the adapter)
---

# Coinbase Wallet: our recommendations


This is BOOA's advice, not Coinbase documentation. Wallet MCP changes often. **Before following anything here, check the official source and prefer it wherever it differs:**

- https://docs.cdp.coinbase.com/ai-agents/coinbase-for-agents/wallet-mcp (setup for each AI app, modes, limits)
- https://docs.cdp.coinbase.com/ai-agents/coinbase-for-agents/let-your-agent-pay (which limits Coinbase enforces)
- the tool descriptions your AI app shows for Wallet MCP. Coinbase says to trust those over its written pages.
- https://help.coinbase.com/en/wallet (the wallet itself: access, recovery)

Read `security.md` first. Its rules apply to everything below.

## What it is, and when it fits

Wallet MCP connects an AI app to your Coinbase Wallet. It works inside chat apps (Claude on the web, desktop and phone, ChatGPT, Perplexity) as well as in tools that run on your computer. Coinbase's page lists the apps and the steps for each.

It is not "Coinbase MCP". That one connects to an exchange account and cannot call a contract, so it cannot change a BOOA.

Coinbase's pages call the wallet "Coinbase Wallet", "Coinbase Wallet Account" or "Base Account". It is the same wallet.

## Three modes. For a BOOA, use approval mode

| Mode | Who signs | For a BOOA |
|---|---|---|
| **Approval** | You, every time, through an approval link | Works. This is what we recommend |
| **Agent wallet with a spending limit** | A separate wallet, inside a limit Coinbase enforces | Cannot change a BOOA today. Coinbase's documentation limits its contract calls to the native token, USDC and Basenames, and says anything else is refused, not turned into an approval request |
| **Local Agent Wallet** | A key kept on your computer | A pocket, not a safe. See the end of this guide |

## The one thing to understand first

**Your Coinbase Wallet has its own address. Is your BOOA at that address?**

Ask your agent to list your wallets and compare the address with the one that holds your BOOA.

- **The BOOA is in the Coinbase Wallet your agent uses.** Nothing else is needed.
- **The BOOA is in another wallet** (MetaMask, a hardware wallet, anything else). Coinbase Wallet cannot sign for that wallet. From the wallet that holds the BOOA, give your Coinbase Wallet address the one narrow permission in `access.md`. The BOOA stays where it is, and you still approve every change in Coinbase Wallet. We recommend this over moving the NFT.

A Coinbase Wallet address is a smart contract account, not a plain key address (Coinbase's own description). BOOA's contracts treat it like any other holder.

## Setup: you do this, not your agent

1. Add Wallet MCP to your AI app with the steps on Coinbase's page. The server is `wallet-mcp.coinbase.com`. Do not add it from a link someone sent you.
2. Approve the connection in Coinbase Wallet.
3. If you are offered an agent wallet, you can decline. Coinbase says declining can complete the connection in approval mode.
4. Load Coinbase's own skill for Wallet MCP, as its page describes. This guide adds only what is specific to a BOOA.

Whether your ChatGPT plan lets you add a custom connector is for OpenAI's documentation to say.

## Starting at zero

In approval mode your agent cannot spend or change anything by itself. In Coinbase's words: "The agent cannot move funds without your signature." That is zero, and it is enforced by your wallet, not by a rule the agent follows.

A budget you write in a prompt is not a limit. Coinbase's documentation says so itself: it treats such a budget as an instruction to the agent and does not enforce it.

## Using it with a BOOA

One action goes like this:

1. Your agent gets the calls from the BOOA connector and tells you, in plain words, what each call does. Coinbase's skill requires it to say that these calls are not a Wallet MCP feature and that Wallet MCP did not choose or verify the contract.
2. It sends them with `send_calls`, with `chain` set to `ethereum`. It gets back an approval link and a request ID.
3. You open the link. It starts with `https://wallet-mcp.coinbase.com/approve/`. You review the calls in Coinbase Wallet and approve or reject.
4. Your agent checks the request's status and tells you it is done only when the status says completed.

What you can approve this way: awakening a BOOA, painting it and clearing its paint, changing its look and clearing it, editing its agent record, and giving or taking back the narrow permission. Several changes can go in one approval. They happen together or not at all.

The only addresses a BOOA action calls, all on Ethereum:

| What | Address |
|---|---|
| BOOA | `0xbc48fD45aAaf6549293056606397D351a100b222` |
| Paint | `0x959d71DebcD8BdD9F8Dc1e77DFBecddF81CA8305` |
| Look | `0x12F02647aBB0E0779D5a8d9AF21b4885ae13cf7F` |
| Adapter (awaken, agent record) | `0xde152AfB7db5373F34876E1499fbD893A82dD336` |
| delegate.xyz registry (the narrow permission) | `0x00000000000000447e69651d841bD8D104Bed493` |

None of these calls carries ETH. If the review screen shows another address, another network, or an amount being sent, reject it.

The network fee on Ethereum is paid by your wallet, in ETH. Keep a little ETH on Ethereum in it.

## Signing messages

`sign` asks you to sign a message through the same kind of approval link, and Coinbase Wallet shows the message in full. Approve a sign-in message only when it names the site you are signing in to. Never approve an "authorization" or "delegation" for your account that a site asks for (`security.md`, section 7).

## Recording your Coinbase Wallet as the agent's wallet

Optional. The agent record has a field for "this agent's wallet", a label for others to recognise the agent and pay it. It grants no control. To record a Coinbase Wallet address there:

- The address must already exist on Ethereum, which means it has made at least one transaction there. Before that, the registry refuses it.
- The wallet signs one typed message, then one transaction records it.
- Coinbase documents that `sign` sometimes returns a wrapped signature (it ends in `6492` repeated). The registry refuses that form. Ask for the signature again; do not edit it.

## Local Agent Wallet, if you want your agent to act without you

Only for agents that run on your computer. Coinbase marks it experimental. Its documentation says that any command running as your user can read the key and sign, a prompt injection included, that this mode has no spending limit, and that you should fund it only with an amount you are willing to lose.

So treat it as `ows.md` treats an OWS wallet:

- gas money only
- the narrow permission for one BOOA (`access.md`), nothing wider
- nothing of value kept at that address

Check that the wallet can write on Ethereum before you rely on it: its wallet listing names the networks it can use. It needs ETH on Ethereum for fees. It has no `sign` tool, so it cannot sign in with a message or sign the agent's-wallet message above.

Setting this wallet up includes a step in which Coinbase's own helper turns the new address into a smart account. That is the wallet's own setup, started by you. It is not the same as a website asking you or your agent to sign an account authorization.

## Beyond BOOA: other on-chain actions

This wallet is not only for your BOOA. With Wallet MCP your agent can also act on other platforms:

- in approval mode: sends, swaps, payments for paid services, and calls to any contract. You approve each one through its link
- with the spending-limit agent wallet: sends, swaps and payments inside the limit Coinbase enforces. Coinbase's documentation says other contract calls are refused there
- with the Local Agent Wallet: anything it can sign, with no limit but its balance

BOOA's connector and skill cover BOOA only. For everything else, the rules are `security.md` (sections 6 and 7) and the official skill or documentation of the platform your agent is acting on. Coinbase's own skill asks the same of an agent for any call it did not get from Wallet MCP: say so, and say that Wallet MCP did not choose or check the contract.

Everything in this wallet is one approval away. Use a Coinbase Wallet that holds only what your agent's work needs, and read each review screen for what it is, not for what you expect it to be.

## What your agent must never do with Wallet MCP

- make up, shorten or rewrite an approval link, or say an action is done before the status says so
- switch to another wallet or another mode after a refusal. Coinbase's rule: a refusal is not a fallback
- ask you to enrol an agent wallet, raise a limit or add funds so that a BOOA action "works"
- send a call to an address outside the table above without explaining it and getting the confirmations `security.md` requires
- create a Local Agent Wallet you did not ask for, or read anything from your computer's key store

## If something goes wrong

1. Do not approve. A link you have not approved does nothing, and it expires.
2. Remove Wallet MCP from your AI app, and disconnect it from the wallet controls in your signed-in Coinbase Wallet session (Coinbase's page describes where).
3. If you approved a BOOA change you did not want: restore the paint, the look and the agent record from the wallet that holds the BOOA, and take back any permission you gave (`access.md`).
4. If you approved something that was not a BOOA action, treat it as a wallet incident and follow Coinbase's help pages.
5. Local Agent Wallet, and you think something read its key: the address is burned. Take back its BOOA permission first, move what is left out of it, and stop using it.
