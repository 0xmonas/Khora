---
name: ows
description: BOOA's recommendations for giving an agent its own wallet with Open Wallet Standard (OWS). What it protects, what it does not, setup, backup, and how to stop it.
last_verified: 2026-12-19
verified_against: OWS documentation and release 1.4.5 on github.com/open-wallet-standard/core
---

# OWS: our recommendations


This is BOOA's advice, not OWS documentation. OWS changes. **Before following anything here, check the official source and prefer it wherever it differs:**

- https://github.com/open-wallet-standard/core (README, `docs/`, `SECURITY.md`, `skills/ows`)
- https://openwallet.sh
- on the machine itself: `ows --version`, `ows --help`, `ows <command> --help`

Read `security.md` first. Its rules apply to everything below.

## What OWS is, and when it fits

OWS keeps a wallet in a folder on your own computer (`~/.ows/`) and lets an agent sign through a token. It creates a **new address**. Your NFTs and funds stay in your main wallet.

It fits when your agent runs on your computer (Claude Code, Codex, Hermes and similar) and you want it to act without asking you each time. It does not work inside a chat app in the browser.

Its site and funding command are run with MoonPay. The documentation we read names no security audit.

## The one thing to understand first

**An OWS wallet is a pocket, not a safe.** OWS is designed around two callers: the owner, with full access, and an agent that is handed only a token and held to that token's policy. Its documentation states that a caller with the token *and* access to the vault folder is outside what the token protects. An agent that can run commands on your computer, under your user account, is exactly that caller, so OWS's limits do not hold against it. This is the documented design, not a defect. So:

- Put in **only gas money**, or only what you can afford to lose. That amount is your real limit.
- Give the address only the **narrow BOOA permission** (one token, `adapter8004.manage`). Then the worst case is a repainted BOOA and lost gas money, not your NFTs or your main wallet.
- Do not hold anything of value at this address. Do not approve it for anything else.

## What follows from that design

Based on OWS's own documentation for release 1.4.5. Last checked 2026-12-19.

- **The CLI gives a wallet no password.** OWS's CLI reference documents `wallet create` without one, and says export asks for a password only "if the wallet is passphrase-protected".
- **Owner access is not limited by any policy.** In OWS's words, owner mode "bypasses all policies". With no password on the wallet, any program running as you has owner access.
- **A token is limited only for a caller that has nothing but the token.** OWS's own table: "Token + disk access: can decrypt".
- **Policies are ordinary files** in `~/.ows/policies/`. OWS does not treat them as secret, and its commands for creating and deleting them ask for no password.
- **There is no spending limit.** The ready-made rules are allowed chains, an expiry date, and a contract list for typed-data signatures.
- **A key with no policy attached is not limited at all.**

If your agent cannot read or write `~/.ows/` and can run `ows` only with its token, OWS's limits do hold. Whether your agent app can guarantee that is for its own documentation to say.

## Setup: you do this, not your agent

Do these steps yourself, in a terminal your agent is not using. Your agent must not run them or see their output.

1. **Install** from the official source (command on the official README). Check `ows --version`.
2. **Create the wallet and write down the recovery phrase.**
   `ows wallet create --name "my-agent" --show-mnemonic`
   The phrase is shown once. OWS marks this flag "DANGEROUS — only for backup". Write the words on paper. No photo, no notes app, no cloud, no chat.
3. **Confirm the backup before funding.** Read the words back from the paper. If you cannot, delete the wallet and start again.
4. **Fund it with gas money only**, last, after the steps in "The agent's key".

About passwords: the CLI gives the wallet none. If you want one, the wallet has to be created through OWS's SDK; follow OWS's own SDK documentation for that, choose at least 12 characters, and never put the password where your agent can read it. A password protects the recovery phrase and key creation. It does not protect the policy files.

About backups: OWS's lifecycle document describes `ows backup` and `ows restore`. Neither exists in 1.4.5 or 1.2.0. Your backup is the recovery phrase on paper.

## The agent's key

1. Write a policy file that allows only the chains you need. Add the typed-data contract list if your agent must sign typed data.
2. `ows policy create --file <your-policy.json>`
3. `ows key create --name "my-agent" --wallet my-agent --policy <policy-id> --expires-at <date>`
   The token is shown once. **Always attach a policy and an expiry.** A key without a policy can sign anything.
4. Give the token to your agent the way your agent app's own documentation recommends for secrets. Never paste it into a chat.

## Starting at zero

OWS cannot enforce "zero". When your agent says "your spending limit is 0", with OWS that is the agent's own rule. You make it real like this:

- gas money only in the wallet
- no key until you need one; revoke it when you stop
- a short expiry on the key, renewed on purpose

## Using it with a BOOA

The OWS address has no say over your BOOA until you give it one narrow permission from your main wallet: one token, rights `adapter8004.manage`. See `access.md`. With that the agent can paint, change the look and edit the agent record of that one BOOA. It cannot move the NFT or reach your main wallet.

## Beyond BOOA: other on-chain actions

An OWS wallet is not only for your BOOA. With its token your agent can sign any transaction or message on the chains the policy allows: sends, swaps, purchases, calls to any contract, on any platform it has a skill or connector for.

OWS has no spending limit, so nothing but the balance bounds those actions. BOOA's connector and skill cover BOOA only. For everything else, the rules are `security.md` (sections 6 and 7) and the official skill or documentation of the platform your agent is acting on.

If you want your agent to do more than BOOA actions from this wallet, the amount you put in is the amount at risk. Decide it on purpose, and keep it at that.

## What your agent must never do with OWS

- run `ows wallet export`, `ows wallet create`, `ows wallet import`, or read or change anything under `~/.ows/`
- create, change or delete a policy or a key
- sign without its token
- sign an account authorization (EIP-7702)
- sign a transaction or typed data it cannot explain to you in a sentence

These are rules for the agent. OWS does not enforce them for an agent that can run commands as you.

## If something goes wrong

1. `ows key list`, then `ows key revoke --id <key-id> --confirm`.
2. Move any funds out of the agent's address from a wallet you control.
3. Revoke the BOOA permission from your main wallet (`access.md`).
4. If you think a program read the folder or the recovery phrase: the address is burned. Revoke the permission first, then stop using it. Revoking the key is not enough.
