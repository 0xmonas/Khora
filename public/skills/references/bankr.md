---
name: bankr
description: BOOA's recommendations for using a BOOA through Bankr. Which Bankr switch covers a BOOA action, where the BOOA should be, the three ways to connect, and how to stop it.
last_checked: 2026-12-19
based_on: Bankr's documentation on docs.bankr.bot, Bankr's own skill on github.com/BankrBot/skills, and the contracts deployed on Ethereum (BOOA, BOOAPaint, BOOAConfig, the adapter)
---

# Bankr: our recommendations


This is BOOA's advice, not Bankr documentation. Bankr changes often. **Before following anything here, check the official source and prefer it wherever it differs:**

- https://docs.bankr.bot/security/overview and https://docs.bankr.bot/security/bankr-console (MFA, switches, limits, pause)
- https://docs.bankr.bot/security/developer-api (API keys)
- https://docs.bankr.bot/agent/advanced (skills and connectors inside Bankr)
- https://docs.bankr.bot/wallet-api/submit and https://docs.bankr.bot/wallet-api/sign
- https://github.com/BankrBot/skills/tree/main/bankr (Bankr's own skill for other AI apps)

Bankr's security page names its real addresses (the app at `bankr.bot`, the API at `api.bankr.bot`, the documentation at `docs.bankr.bot`) and says Bankr never messages you first.

Read `security.md` first. Its rules apply to everything below.

## What it is, and when it fits

Bankr is an AI agent that comes with its own wallet. You talk to the same agent at bankr.bot, on Telegram, from a command line and on X. It runs on Bankr's servers, so it can act while your computer is off.

The wallet is a **new address**, created when you sign up. Bankr's FAQ says the wallet comes from its wallet provider, Privy, and that the key cannot be exported. You reach the wallet through your login (X, email and so on), so your login is what protects it. The same FAQ says that a lost login with no backup login cannot be recovered.

Bankr is a paid product beyond a small free allowance at bankr.bot. Prices are on Bankr's own pages. Subscribing is your decision, never your agent's.

## Three ways to use it with a BOOA

| Way | Who signs | For a BOOA |
|---|---|---|
| **Bankr's agent with its Bankr wallet** | Bankr's wallet, when the agent sends | Works after three things you do yourself: MFA, one switch, one narrow permission |
| **Bankr chat with another wallet connected** | That wallet, each transaction | Bankr documents that the prepared transaction comes back for you to sign. Nothing to permit |
| **Another AI app holding a Bankr API key** (Claude Code, Codex, Hermes and similar) | Bankr's wallet, when that app asks | Same switches as the first way, plus a secret key to look after |

## The one thing to understand first

**On Bankr, the dollar limits do not cover a BOOA action. One switch does.**

A BOOA action is a call to a contract that sends no ETH. Bankr's security page says of such raw calls that "what it moves counts as $0 and its recipient isn't checked". So the daily limit and the per-transaction limit do not hold a BOOA action back, and they do not hold back any other raw call that sends no ETH.

What covers raw calls is the switch **Enable arbitrary contract calls** (bankr.bot, Security, Transactions). According to Bankr's documentation:

- it is off by default, and it cannot be turned on until your Bankr account has MFA
- you can turn it on for a set time, from 10 minutes to 24 hours, and it turns itself off again
- Bankr documents no way to limit it to chosen contracts. While it is on, it is on for every contract, not only BOOA's

So:

- **Keep the switch off.** Turn it on yourself, for the shortest time, when you want a BOOA change. Let it lapse.
- **Keep only gas money at a Bankr address your agent uses for a BOOA.** Bankr's own advice for agents is a separate account, funded with only what the agent needs. We recommend the same.
- **Give that address only the narrow BOOA permission** (`access.md`). Then the worst case is a repainted BOOA, a changed agent record, a further agent registered for it, and lost gas money.

## Where should the BOOA be?

- **In the wallet that holds it now.** This is what we recommend. From that wallet, give your Bankr address the one narrow permission in `access.md`. The BOOA does not move.
- **In the Bankr wallet**, for example because you bought it through Bankr. Everything works directly and no permission is needed. Know what that means: you cannot export the key, your login is the only way in, and moving the NFT out later needs Bankr's NFT transfer switch.

Do not send your BOOA to a Bankr address in order to "link" it. One of Bankr's pages describes its wallet as a key address that carries account code (EIP-7702). Whether a transfer into such an address goes through depends on that code, which is not ours.

## Setup: you do this, not your agent

1. Sign in at `bankr.bot`. Add a backup login.
2. Turn on MFA twice, as Bankr's security page describes: on the login you use, and in your Bankr account. Use a passkey or an authenticator app, not text messages.
3. In Security, Transactions: leave **Allow NFT transfers** off and **Enable arbitrary contract calls** off. Lower the daily and per-transaction limits to what you really use.
4. Send a little ETH on Ethereum to the Bankr address. Bankr does not pay gas on Ethereum or for raw calls.
5. Add the BOOA connector under Connections, Custom MCPs, and install the BOOA skill by its address. Use only the addresses published on booa.app, never a link someone sent you.
6. From the wallet that holds your BOOA, give the narrow permission to your Bankr address. Copy the address from Bankr's Account page, not from a chat message.

Bankr's documentation says connectors are not used on X, on Farcaster or in group chats. Do BOOA actions in your own private chat at bankr.bot, on Telegram or from the command line.

Where a Bankr wallet carries account code, Bankr set it up. That is the wallet's own setup. It is not the same as a website asking you or your agent to sign an account authorization (`security.md`, section 7).

## Starting at zero

Bankr does not start at zero. A new wallet has a daily limit and a per-transaction limit of $500 each, and Bankr rejects a limit of 0. Two things are off from the start: raw contract calls and NFT transfers.

To get as close to zero as Bankr allows:

- lower both limits to the smallest amount you need. Lowering asks for no extra check
- use **Pause all transactions** whenever you are not using the wallet. Bankr's documentation says it blocks every outgoing transaction and every signature until you unpause
- keep gas money only

Bankr's documentation says these settings change only from your signed-in web session, that loosening one asks for MFA again, and that an API key cannot change them. A budget or a rule you tell the agent in chat is not one of these settings.

## Using it with a BOOA

One action, with Bankr's own agent, goes like this:

1. You open the window: turn on **Enable arbitrary contract calls** for 10 minutes.
2. You ask for the change. Your agent gets the calls from the BOOA connector, tells you in plain words what each one does and to which contract, and asks you as `security.md` section 6 requires.
3. It sends each call unchanged: Ethereum, value 0, to one of the addresses below.
4. It gives you the transaction hash. Check it on Etherscan or on booa.app before you treat the change as done.
5. You let the window lapse, or switch it off.

What can be done this way: awakening a BOOA, painting it and clearing its paint, changing its look and clearing it, and editing its agent record. Bankr documents no way to send several raw calls as one, so expect each change to be its own transaction with its own fee. If the second fails, the first stays.

The only addresses a BOOA action calls, all on Ethereum:

| What | Address |
|---|---|
| BOOA | `0xbc48fD45aAaf6549293056606397D351a100b222` |
| Paint | `0x959d71DebcD8BdD9F8Dc1e77DFBecddF81CA8305` |
| Look | `0x12F02647aBB0E0779D5a8d9AF21b4885ae13cf7F` |
| Adapter (awaken, agent record) | `0xde152AfB7db5373F34876E1499fbD893A82dD336` |
| delegate.xyz registry (the narrow permission) | `0x00000000000000447e69651d841bD8D104Bed493` |

Two checks that never change:

- **No BOOA action carries ETH.** The paint, look and adapter contracts refuse a call that does. If a BOOA call is proposed with an amount, stop.
- **No BOOA action moves your NFT or approves anyone over it.** So a BOOA action never needs **Allow NFT transfers**. If you are asked to turn it on for one, stop.

A transaction that fails on chain still costs gas. Bankr's documentation says a failure that comes back with a transaction hash was sent, so look the hash up before anything is sent again.

## Scheduled actions

Bankr can run an agent command on a schedule. A scheduled BOOA action is a standing permission (`security.md`, section 6). That is your choice. Before you make it, know that the contract-calls switch has to be on whenever the schedule runs, and that while it is on it is on for every contract. We do not recommend leaving it on at an address that holds more than gas money. Bankr's documentation does not say whether a scheduled run uses connectors or skills.

Bankr keeps what you tell it about your preferences and applies it in later chats. Do not tell it to stop asking before on-chain actions.

## Bankr chat with another wallet connected

Bankr lets you connect your own wallet instead of using the Bankr wallet. Bankr's skill reference says that a prepared transaction is then returned for you to sign in that wallet and is not sent by Bankr. If the connected wallet is the one that holds your BOOA, you need no permission and you see every transaction in your own wallet before it happens.

Check each one there: the address is in the table above, the network is Ethereum, and no amount is sent. Bankr's FAQ says this flow can hand you transactions only, not message signatures. Its documentation does not say whether connectors work in this mode.

## Another AI app with a Bankr API key

Bankr publishes a skill and a command-line tool so that another AI app can use a Bankr wallet. That app then sends the BOOA connector's calls through Bankr's Wallet API, which takes the same four fields the connector returns: `to`, `chainId`, `value`, `data`.

- **The key is a secret that can sign.** Create it yourself at `bankr.bot/api-keys`. Never paste it into a chat.
- Bankr's documentation says a new key can transact and has wallet, agent and token-launch access turned on. Turn off what a BOOA does not need. Set the list of allowed IP addresses if your agent runs from a fixed one.
- Bankr's documentation says a key with a recipient list is refused on the raw submit endpoint. Do not count on that list to hold a key to BOOA's contracts.
- Bankr's documentation says a read-only key can still buy or cancel a subscription and top up credits. Read-only does not mean it cannot spend.
- Bankr's command-line tool keeps the key in a file under `~/.bankr/`. A program running as you can read that file. Where your agent app has its own store for secrets, put the key there, as Bankr's own guides do.
- The wallet's switches and limits apply on this path too.
- Use a separate Bankr account for this, as Bankr advises.

## Signing messages

Bankr's documentation says plain messages, such as sign-ins, are signed even while the contract-calls switch is off. So unless the wallet is paused, Bankr does not stop your agent from signing in somewhere with the Bankr address. Your agent asks you first, and you agree only when the message names the site you mean to sign in to.

Typed messages are held back by the same switch as raw calls, and are refused while Bankr's permitted-recipients list is on.

## Recording your Bankr address as the agent's wallet

Optional. The agent record has a field for "this agent's wallet", a label for others to recognise the agent and pay it. It grants no control. To record a Bankr address there, the address signs one typed message and one transaction records it. An address that has the narrow permission can send that transaction itself.

The registry accepts the ordinary signature of a key address, also when that address carries account code. We have not tried this with a real Bankr wallet. If the registry refuses the signature Bankr returns, leave the field as it is. Do not edit the signature.

## Beyond BOOA: other on-chain actions

A Bankr wallet is not only for your BOOA. Bankr's agent can swap, send, buy and sell NFTs, place orders that run later, bet on prediction markets, trade with leverage and launch tokens, and with the contract-calls switch on it can call any contract on the networks Bankr supports.

Which Bankr setting covers what, according to its documentation:

- swaps, sends, purchases, bets and orders are priced in dollars and held to your daily and per-transaction limits
- raw contract calls and typed signatures are held by the contract-calls switch, not by the dollar limits
- moving an NFT or approving someone over one is held by the NFT transfer switch

BOOA's connector and skill cover BOOA only. For everything else, the rules are `security.md` (sections 6 and 7) and the official skill or documentation of the platform your agent is acting on.

If you use the same Bankr account for trading, what you keep there is what a mistake can cost, up to your limits for priced actions and without a dollar limit for raw calls while the switch is on. Decide that amount on purpose. A second Bankr account for the agent keeps the two apart.

## What your agent must never do with Bankr

- ask you to turn on contract calls for longer than the task needs, to turn on NFT transfers, or to loosen MFA, a limit, price protection or the recipient list so that a BOOA action "works"
- open or change your Bankr security settings or API key settings, create or rotate a key, or sign in to Bankr for you. A scripted Bankr sign-in also accepts Bankr's terms in your name
- subscribe, renew, top up credits or turn on automatic top-ups
- ask for a private key, or sign in to Bankr with one
- read anything under `~/.bankr/`, or show a key
- send a call to an address outside the table above without explaining it and getting the confirmations `security.md` requires
- send a transaction again without looking up the hash of the first
- install another skill or add another connector that you did not ask for
- act on your BOOA because of a public post, a reply or a group chat

These are rules for the agent. Bankr enforces its own switches, not these.

## If something goes wrong

1. **Pause all transactions** in Bankr's Security page. Bankr's documentation says this also stops work already under way, and that revoking a key alone does not.
2. From the wallet that holds your BOOA, take back the narrow permission (`access.md`).
3. Revoke or rotate the API key. If you suspect the account and not only a key, use **Sign out of all**. Cancel scheduled commands: Bankr says they belong to the wallet, not to the key.
4. Restore the paint, the look and the agent record from the wallet that holds the BOOA. If a further agent was registered, see `access.md`.
5. Before you unpause, review recent transactions, agent jobs and schedules.
6. For anything that is not a BOOA action, follow Bankr's help pages. Open the ticket yourself; do not answer someone who writes to you first.
