---
name: walletconnect
description: BOOA's recommendations for using a BOOA through WalletConnect with a wallet app. Which of WalletConnect's two tools can change a BOOA, what to check on your wallet's screen, why the network must be named, and how to stop it.
last_checked: 2026-12-19
based_on: WalletConnect's documentation on docs.walletconnect.com, its agent tools on github.com/WalletConnect/agent-sdk, and the contracts deployed on Ethereum (BOOA, BOOAPaint, BOOAConfig, the adapter)
---

# WalletConnect: our recommendations


This is BOOA's advice, not WalletConnect documentation. These tools are new and change often. **Before following anything here, check the official source and prefer it wherever it differs:**

- https://docs.walletconnect.com/agents/mcp (the hosted connector, its limits and its one official address)
- https://docs.walletconnect.com/agents/sdk (the command-line tools)
- https://github.com/WalletConnect/agent-sdk (their source and WalletConnect's own skills)
- on the machine itself: `walletconnect --version`, `walletconnect --help`

Read `security.md` first. Its rules apply to everything below.

## What it is, and when it fits

WalletConnect links an AI app to **a wallet app**, if that wallet supports WalletConnect. No new address is created and no key is handed over. Every request appears in that wallet app, and nothing happens until it is approved there. The wallet you connect is the wallet your agent uses: connect one you have set aside for the agent, holding only what its work needs.

It fits when you want to keep using the wallet app you already have and approve every action yourself.

WalletConnect offers two tools. They are very different for a BOOA:

| Tool | Where it works | What it can ask your wallet for | For a BOOA |
|---|---|---|---|
| **Hosted connector** (`https://mcp.walletconnect.com/mcp`) | Chat apps and coding tools that accept remote connectors | Sends, and swaps on Uniswap, for a short list of tokens, inside fixed caps per transaction | Cannot change a BOOA today. Its documentation says a contract call may go only to a contract on its own list, and it lists sign-in messages as not supported yet |
| **Command-line tool** (`walletconnect`, package `@walletconnect/cli-sdk`) | Agents that run on your computer (Claude Code, Codex, Hermes and similar) | Any transaction or signature, one request at a time | Works. WalletConnect marks it beta and not yet recommended for production |

So today a BOOA action through WalletConnect means the command-line tool, on your own computer.

## The one thing to understand first

**With the command-line tool, your wallet's screen is the only check.**

The tool has no cap, no list of allowed contracts and no review of its own. It passes on what it is given. What stands between your agent and your wallet is the request you read on your phone. So:

- Read every request before you approve it. Match it with what your agent told you it was about to send.
- Use a wallet app that names the contract and shows what the call will do. If yours shows a contract call only as a block of letters and numbers, check at least the network, the contract address and the amount, every time.
- Reject anything you cannot match. Rejecting costs nothing.

The other side of this: nothing on your computer can sign. The session the tool saves can only send requests to your wallet.

## Where is the BOOA?

If the wallet you connected for your agent holds the BOOA, nothing has to be permitted: the holding wallet awakens, paints, changes the look and edits the agent record directly. If the BOOA is in another wallet, give the connected wallet's address access (`access.md`).

If you connect a different wallet, that wallet's address needs the narrow permission in `access.md`, given from the wallet that holds the BOOA.

## Setup: you do this, not your agent

1. Install the tool from the package WalletConnect's documentation names. Check `walletconnect --version`.
2. Get a project ID from WalletConnect's own dashboard, as its documentation describes, and set it with `walletconnect config set project-id <id>`. Opening that account is your step.
3. Connect for Ethereum only: `walletconnect connect --chain eip155:1`. Scan the code with your wallet app and approve the connection there. Without `--chain` the tool asks for every EVM network.
4. Run `walletconnect whoami` and compare the address with the one that holds your BOOA.
5. If you want it, add WalletConnect's own skill from its repository. This guide adds only what is specific to a BOOA.

For the hosted connector, WalletConnect's page gives one address and asks you to check it character by character. Do not add it from a link someone sent you.

## Starting at zero

You start at zero and stay there: nothing moves until you approve it in your wallet app. That is enforced by your wallet, not by a rule the agent follows.

The command-line tool has no spending limit of its own. The hosted connector has fixed caps per transaction, set by WalletConnect and listed on its page. A budget you write in a chat is not a limit in either.

## Using it with a BOOA

One action, with the command-line tool, goes like this:

1. Your agent gets the call from the BOOA connector, tells you in plain words what it does and to which contract, and asks you as `security.md` section 6 requires.
2. It runs `walletconnect send-transaction` with four things and nothing else: `to`, `data`, `value` set to `0x0`, and `chainId` set to `eip155:1`.
3. The request appears in your wallet app. You check it and approve or reject.
4. The tool waits for the result and reports the transaction hash and whether it failed on chain. Your agent tells you it is done only then. If the tool could not get the result in time, look the hash up before anything is sent again.

What can be done this way: awakening a BOOA, painting it and clearing its paint, changing its look and clearing it, editing its agent record, and giving or taking back the narrow permission for another address.

**Each change is its own request and its own transaction.** If the second one fails, the first one stays.

**The network must always be named, and it must be Ethereum.** If the network is left out, the tool uses the network of the first account in the session. BOOA's contracts exist only on Ethereum. On another network the same call goes through, changes nothing, and you pay the fee for it. The permission registry does exist on other networks: a permission given there is recorded there and does nothing for your BOOA.

The only addresses a BOOA action calls, all on Ethereum:

| What | Address |
|---|---|
| BOOA | `0xbc48fD45aAaf6549293056606397D351a100b222` |
| Paint | `0x959d71DebcD8BdD9F8Dc1e77DFBecddF81CA8305` |
| Look | `0x12F02647aBB0E0779D5a8d9AF21b4885ae13cf7F` |
| Adapter (awaken, agent record) | `0xde152AfB7db5373F34876E1499fbD893A82dD336` |
| delegate.xyz registry (the narrow permission) | `0x00000000000000447e69651d841bD8D104Bed493` |

None of these calls carries ETH. If your wallet shows another address, another network, or an amount being sent, reject it.

WalletConnect documents that the tool can start a bridge from another network when a transaction sends more ETH than the wallet has there, and that when an agent runs it, it does not ask in the terminal first. Your wallet still asks you. A BOOA call sends no ETH, so a bridge or swap request that shows up during a BOOA action is not part of it. Reject it.

The network fee is paid by your wallet, in ETH on Ethereum.

## Signing messages

`walletconnect sign` asks your wallet to sign a plain message, and `walletconnect sign-typed-data` a typed one. Both appear in your wallet app. Approve a sign-in message only when it names the site you mean to sign in to.

When it connects, the tool asks your wallet for a set of signing methods. That set includes signing a bare hash and signing a transaction without sending it. Reject a request to sign a bare hash: you cannot see what it stands for. A BOOA action never needs either.

## Recording a wallet as the agent's wallet

Optional. The agent record has a field for "this agent's wallet", a label for others to recognise the agent and pay it. It grants no control. To record an address there, that address signs one typed message and one transaction records it. Both show up in your wallet app like any other request.

## Beyond BOOA: other on-chain actions

This connection is not only for your BOOA. With it your agent can ask your wallet for other things:

- through the hosted connector: sends and swaps of the listed tokens, inside WalletConnect's caps
- through the command-line tool: any transaction or signature your wallet will approve, on any network in the session, and WalletConnect's own bridging, staking and payment commands

BOOA's connector and skill cover BOOA only. For everything else, the rules are `security.md` (sections 6 and 7) and the official skill or documentation of the platform your agent is acting on. Your approval in the wallet app is still needed every time.

Remember what this wallet holds: everything in it is one approval away. Connect a wallet that holds only what you mean your agent to use.

## What your agent must never do with WalletConnect

- send a request before telling you what is about to appear in your wallet app
- leave the network out, or use any network but Ethereum for a BOOA action
- ask for a signature of a bare hash, or for a transaction signed but not sent
- start a bridge or a swap so that a BOOA action "works"
- connect, reconnect or switch wallets when you did not ask. Some commands open a new connection by themselves when none exists
- read or change anything under `~/.walletconnect-cli/`, or change the project ID
- send again a request you rejected
- add the hosted connector from any address but the official one

These are rules for the agent. WalletConnect's command-line tool does not enforce them. Your wallet's approval is what holds.

## If something goes wrong

1. Do not approve. A request you have not approved does nothing.
2. Run `walletconnect disconnect`, and also end the connection from the list of connected apps inside your wallet app.
3. If you approved a BOOA change you did not want: restore the paint, the look and the agent record from the same wallet, and take back any permission you gave (`access.md`).
4. If you approved something that was not a BOOA action, treat it as a wallet incident. Take back any token approval you gave, and follow your wallet's own help pages.
5. If you think a program read the tool's folder: disconnect as in step 2. A saved session cannot sign, but it can send you requests.
