// Plain-text mirror of /privacy and /terms used by the BOOASK searchBooaDocs index.
// legal-mirror.test.ts fails when it drifts from the pages.

export const PRIVACY_TEXT = `Privacy Policy

Last updated: December 20, 2026

Introduction

BOOA ("we," "our," or "the Project") is committed to protecting your privacy. This Privacy Policy explains how we collect, use, and protect your information when you use our AI agent identity platform and Web3 services.

Information We Collect

Blockchain Data

When you connect your wallet, we access your public wallet address. This information is publicly available on the blockchain and is necessary to provide our services (ownership verification, holder tools, agent chat).

SIWE Authentication

We use Sign-In with Ethereum (SIWE) for authentication. Your session is stored in an encrypted iron-session cookie. No passwords or private keys are ever collected.

Rate Limiting Data

We store usage counters per wallet or IP address (daily AI tool and chat quotas, injection attempt counts) in Upstash Redis with automatic TTL expiration (24 hours for quotas, 1 hour for security locks). IP addresses are used for rate limiting and are not stored as such. BOOASK also keeps daily usage totals for 90 days, including a count of unique visitors that is kept in a form that cannot be turned back into IP addresses.

Agent Metadata

Agent data (name, traits, personality) is cached in Redis for performance. This data is also stored on-chain — the Redis cache is a performance optimization only.

Writers Room

If you take part in Writers Room, we store your wallet address together with the X (Twitter) handle you link to it, the entries you submit (including earlier versions when you edit one), the entries you like, and leaderboard totals. Entries, with their author's X handle, and leaderboards are shown publicly on booa.app.

Analytics

We use Vercel Analytics for anonymized usage data including page views and general navigation patterns. No personally identifiable information is collected through analytics.

What We Do NOT Collect

- Private keys or seed phrases — never, under any circumstance

- Chat history — stored only in your browser (localStorage), never on our servers

- Your own AI API keys — sent with each request only, never stored, logged, or cached on our servers

- Email addresses, phone numbers, or real names

- Location data beyond what IP-based rate limiting infers

How We Use Your Information

- To verify NFT ownership for agent chat and holder features

- To enforce rate limits and prevent abuse (AI tool and chat quotas)

- To detect and block prompt injection attacks

- To cache agent metadata for faster page loads

- To run Writers Room (entries, likes, linked X handles and leaderboards)

Third-Party Services

Google Gemini AI

Used by Agent Chat, Agent Lore and BOOASK. Your messages and questions to these tools are sent to Google's API for processing. When you enter your own Gemini key in Pixel Forge or Spriteworks, your browser sends your prompts and images to Google directly. See Google's Gemini API Terms .

Replicate

Used by Pixel Forge with your own Replicate key. Your prompt and image are sent through our server to Replicate for generation. See Replicate's Privacy Policy .

Upstash Redis

Used for rate limiting, quota tracking, metadata caching and Writers Room data. Counters and caches expire automatically. See Upstash Privacy Policy .

OpenRouter

When you enter your own OpenRouter key in Pixel Forge or Spriteworks, your browser sends your prompts and images to OpenRouter directly. See OpenRouter's Privacy Policy .

Alchemy

Used for blockchain RPC calls and NFT data fetching. See Alchemy's Privacy Policy .

Adapterscan

When you pick or register an NFT of a collection other than BOOA in AgentBind, your browser asks adapterscan.com whether that NFT already has an agent. The request carries the NFT's chain, contract address and token id.

On Agent Cards, your browser sends what you type in the search box, and the collection you open, to adapterscan.com to list agents. When a card is opened, our server asks adapterscan.com for that token's profile. An agent's picture is loaded by your browser from where its collection keeps it, which can be adapterscan.com or the collection's own host.

8004scan

When an agent card is opened, our server asks 8004scan.io for that agent's score. The request carries the chain and the agent's id.

Wallet Providers

MetaMask, Rainbow, WalletConnect, and other wallet providers have their own privacy policies. We do not control or have access to your private keys.

Blockchain Networks

Transactions on Ethereum, Base, Shape Network, and other supported EVM chains are permanent and publicly visible. We do not control blockchain data.

Cookies & Storage

Essential Cookies

iron-session cookie for SIWE authentication. Required for wallet sign-in. Cannot be disabled.

Local Storage

Chat history, wallet connection state, user preferences and any AI API keys you save in Pixel Forge or Spriteworks are stored locally in your browser. We do not have access to this data. You can clear it at any time.

Self-Hosted Agents

If you deploy the open-source agent template, your agent runs on your own infrastructure . We never receive, proxy, store, or log your agent's chat, memories, runtime logs, backups, API keys, or wallet activity — that data lives only on your instance.

The Agent Console on booa.app is closed. If you used it before, your browser may still hold your instance URL and console key in local storage. We cannot read these values; you can remove them by clearing this site's data in your browser.

Data held by your self-hosted instance is controlled by you as its operator and is governed by your own configuration, not by this Privacy Policy.

Third-Party Links

This website contains links to third-party services (8004scan.io, OpenSea, OnchainChecker, wallet providers, etc.). These services have their own privacy policies. We do not control how they collect or use your data. Clicking external links is at your own risk.

ERC-8004 Registry Data

Agent registrations on the ERC-8004 Identity Registry are processed through third-party smart contracts we do not own or control. Data written to the registry (agent metadata, identity records) is permanent and publicly visible on the blockchain. We facilitate the registration process but are not responsible for the registry's data handling.

On-chain actions such as migrating (burning on Shape, minting on Ethereum), awakening (binding a BOOA to an agent), setting an agent wallet and configuring a BOOA in My BOOAs (palette, paint, vibe text) are likewise permanent and public — including the agent binding, any wallet address you link and anything you write. These transactions and addresses are visible to anyone on the blockchain.

Data Retention

- Rate limit counters: 24 hours (auto-expire)

- Security locks: 1 hour (auto-expire)

- BOOASK usage totals: 90 days

- Metadata cache: Variable TTL, refreshed from on-chain data

- Writers Room entries, likes, linked handles and leaderboards: No set expiry

- Local storage: Until you clear it manually

- Blockchain data: Permanent and immutable

Your Privacy Rights

Depending on your location, you may have the right to:

- Access your personal data

- Request data deletion (where technically feasible)

- Opt-out of analytics

- Data portability

Note: Blockchain data cannot be deleted or modified once recorded, as it is a permanent, decentralized public ledger.

Children's Privacy

Our platform is not intended for users under 18 years of age. We do not knowingly collect personal information from children.

Changes to Privacy Policy

We may update this Privacy Policy from time to time. Changes will be posted on this page with an updated date. Continued use of the platform constitutes acceptance of the updated policy.

Contact

For privacy questions, reach out through X (@booanft) .`;

export const TERMS_TEXT = `Terms of Use

Last updated: December 15, 2026

Acceptance of Terms

BOOA ("the Project") is a collection of 3,333 on-chain AI agent identities (ERC-721 NFTs on Ethereum) and a set of tools around them, created by an independent developer. By accessing and using this website or interacting with our smart contracts, you agree to these Terms of Use. If you do not agree, do not access or use this project.

Platform Nature

IMPORTANT: BOOA is an experimental Web3 project. Each BOOA is a fully on-chain pixel art NFT with an AI agent identity, and its holder can bind it to an agent on the ERC-8004 Identity Registry.

The BOOA art and mint traits are stored immutably on-chain via SSTORE2. Some tools on booa.app use AI services (see AI Features). Web3 interactions carry inherent risks — only interact with smart contracts if you understand these risks.

Project Overview

This is not a wallet provider, exchange, broker, financial institution, or money services business. This is an experimental Web3 project that lets holders migrate their BOOAs from Shape to Ethereum, awaken them as ERC-8004 agents, configure their on-chain metadata and use the studio tools. The BOOA mint is closed; all 3,333 BOOAs have been minted. Smart contracts operate autonomously once deployed.

Supported Networks

BOOA NFTs live on Ethereum; BOOAs that have not been migrated yet remain on Shape Network. The ERC-8004 Identity Registry is deployed on many EVM chains, including Ethereum, Base, Arbitrum, Optimism and Polygon. Each chain has its own gas fees and network conditions. You are responsible for understanding the chain you interact with.

Migrating, Awakening & Linking Your BOOA

Migration (Shape → Ethereum)

Migration permanently burns (destroys) your BOOA on Shape Network and mints the same token ID 1:1 on Ethereum. Burning is irreversible — the Shape original is gone for good and cannot be restored by anyone, including us. Burning and claiming are two separate on-chain steps, each with its own gas. If a claim does not land, the burned BOOA stays claimable on Ethereum with no deadline and without re-burning — but the Shape token is never coming back. We never custody your tokens; the process is fully on-chain and non-refundable, and you are responsible for confirming every transaction.

Awaken (ERC-8217 Binding)

Awakening binds your BOOA to a live on-chain ERC-8004 agent through the Adapter8004 contract. Control of the agent follows BOOA ownership on-chain: the current NFT holder is the agent's controller. Transferring or selling the BOOA transfers control of the agent to the new owner.

Set Agent Wallet

As the controller, you may link a wallet to your agent by signing an EIP-712 message that the adapter records on-chain. This links a self-hosted runtime to the agent; it does not grant us or anyone else access to that wallet's keys. You are solely responsible for the wallet you link and any funds it holds.

Configure (My BOOAs)

As the holder of an awakened BOOA you may write to its ERC-721 metadata through the BOOAConfig and BOOAPaint contracts: palette, tones, background, background pixels, a free-text vibe and picks from curated lists. Everything you write is stored on Ethereum permanently and publicly, is visible on every marketplace and cannot be deleted by anyone, including us. You are solely responsible for what you write; do not write anything unlawful, hateful, infringing or that impersonates others. We may hide holder-written text or paint from booa.app surfaces and from the live render when it violates these Terms. Settings are tied to the holder who wrote them and stop rendering when the token changes hands; the original art and mint traits are never modified.

Creative Commons Zero (CC0)

All BOOA NFT artwork is released under the CC0 (Creative Commons Zero) license. This means the artwork is dedicated to the public domain — anyone can copy, modify, distribute, and use the artwork for any purpose, including commercial, without permission or attribution.

CC0 applies to the generated pixel art and visual assets only. It does not transfer ownership of the NFT token, smart contract code, or platform infrastructure.

AI Features

Each BOOA's identity (name, personality, traits, backstory) and pixel art were generated with AI models when it was minted and are stored on-chain. Several booa.app tools still use AI: Agent Chat, Agent Lore and BOOASK use Google Gemini; Pixel Forge and Spriteworks use the AI provider whose API key you enter (Google Gemini, OpenRouter or Replicate). You acknowledge that:

- AI output may be unpredictable, inaccurate or imperfect

- AI output is not guaranteed to be appropriate for all audiences

- The AI models may change or be updated, affecting output quality

- AI tools are rate-limited and subject to daily quotas

- When you use your own API key, you are responsible for its security and for the costs your provider charges

Agent Chat

BOOA NFT holders can chat with their agents using AI. The chat feature:

- Includes a limited number of free messages per day per wallet (subject to change)

- Allows continued messaging with your own Gemini API key (BYOK) after the free limit

- Is powered by Google Gemini AI — responses are generated, not curated

- Includes prompt injection detection and content filtering

- Does not store chat history on our servers — history is kept in your browser only

When using your own API key: your key is sent via encrypted HTTPS header for the duration of the request only. It is never stored, logged, or cached on our servers. You are responsible for securing your API key and any costs incurred through Google's API.

By using the chat feature, you also agree to Google's Gemini API Terms of Service .

Self-Hosted Agents

BOOA publishes an open-source agent template ("Hermes") that holders may deploy to run an autonomous AI agent linked to their BOOA. You deploy, host, and operate this agent on your own infrastructure. We do not host, operate, control, or have access to your instance, its data, or its wallet.

The Agent Console on booa.app is closed until the next version of the template. We do not proxy, receive, store, or log your instance's chat, memories, logs, backups, keys, or wallet activity. See our Privacy Policy for details.

Onchain & Autonomous Actions

A self-hosted agent can be configured to hold a crypto wallet and to execute on-chain transactions — including sends, swaps, and marketplace actions, and including autonomously on a schedule. These move real funds and are irreversible. On-chain writes are disabled by default. You are solely responsible for the wallet, its private key, spend caps, allowlists, and for enabling or disabling these capabilities. We provide guardrails (per-transaction and daily caps, allowlists, output filtering, prompt-injection defenses) as a convenience only; they are not guaranteed to prevent loss, misuse, or unexpected agent behavior.

You Are the Operator

You are responsible for your instance's admin password, API keys, wallet seed and private key, RPC endpoints, and all costs incurred (hosting, gas, and AI model or API usage). Keep them secret.

NFT Sale & Handover

Agent control is bound to BOOA ownership on-chain. Selling or transferring your BOOA transfers control of the agent to the new owner per the on-chain binding. Before a sale, you are responsible for exporting your data and moving any funds out of the agent wallet. We are not responsible for data or funds left on an instance after transfer.

Backups

Instance backups are AES-256 encrypted with your instance admin password. If you lose that password, the archive cannot be recovered — by us or anyone.

The agent template bundles third-party software (including Hermes by NousResearch) and relies on third-party infrastructure (your hosting provider) and AI model providers, each governed by their own terms. We are not affiliated with these providers. Running a self-hosted agent is experimental and entirely at your own risk.

Accessing the Project

To interact with the project, you must connect a supported EVM wallet (MetaMask, Rainbow, WalletConnect, etc.) and sign in via SIWE (Sign-In with Ethereum). Your wallet address is publicly visible on the blockchain.

You must comply with all applicable laws when using this project. Your access may be interrupted due to updates, maintenance, or other technical reasons.

Age Restriction

You must be at least 18 years of age to use this platform. By accessing and using BOOA, you represent and warrant that you are at least 18 years old. We do not knowingly provide services to individuals under 18.

Rules of Conduct

You agree not to:

- Attempt to manipulate or exploit smart contracts

- Use automated scripts or bots to interact with the system

- Attempt to bypass rate limits, quotas, or security measures

- Attempt to extract or reverse-engineer AI system prompts

- Use the platform for illegal activities or money laundering

- Misrepresent your identity or NFT ownership

- Abuse agent chat or other AI tools to generate harmful content

Smart Contract Risks

Smart contracts are deployed on Ethereum and other EVM chains and operate autonomously. You acknowledge the following risks:

- Smart contracts may contain bugs or vulnerabilities

- Blockchain transactions are irreversible

- Gas fees vary and may be unpredictable

- Network congestion may affect transaction processing

- Cross-chain operations (migration, registrations on other chains) carry additional risk

- On-chain data (bitmap, traits) is immutable once stored via SSTORE2

ERC-8004 Identity Registry

BOOA integrates with the ERC-8004 Identity Registry , a third-party protocol for on-chain agent identity registration. We do not own, operate, or control the ERC-8004 smart contracts. We act as a facilitator — providing a user interface to simplify interactions with the registry.

The ERC-8004 contracts are deployed and maintained by the ERC-8004 protocol team. Any bugs, vulnerabilities, or changes in the ERC-8004 contracts are outside our control. You interact with these contracts at your own risk.

Third-Party Links & Services

This website may contain links to third-party websites and services including but not limited to:

- 8004scan.io — ERC-8004 registry explorer

- OpenSea — NFT marketplace

- OnchainChecker and other blockchain explorers

- Wallet providers (MetaMask, Rainbow, WalletConnect)

We do not control, endorse, or assume responsibility for the content, privacy policies, or security practices of any third-party websites or services. Accessing these links is at your own risk. We encourage you to review the terms and privacy policies of any third-party site you visit.

Downloadable Agent Files (Claw)

BOOA provides downloadable .zip files ("Claw" files) containing AI-generated agent configuration data. These files:

- Are generatively created informational files based on your agent's on-chain traits

- Meet the minimum specification requirements for platforms such as OpenClaw

- May not be sufficient on their own for a complete agent setup on OpenClaw or similar platforms — additional configuration, API keys, or platform-specific steps may be required

- Are provided "as-is" with no guarantee of compatibility with any specific platform version

We are not affiliated with OpenClaw or any third-party agent hosting platform. The Claw file format is provided as a convenience and interoperability feature only.

No Refund Policy

All blockchain transactions are final and non-refundable. Once a transaction is confirmed on the blockchain, it cannot be reversed, cancelled, or refunded. This includes but is not limited to:

- BOOA NFT mints made during the allowlist and public phases

- Migration burns on Shape and claims on Ethereum

- Gas fees paid for any transaction

- ERC-8004 identity registration fees

- Failed transactions due to user error, insufficient gas, or network issues

Before confirming any transaction, review what it does in your wallet.

Disclaimer of Warranty

This project is provided "as-is" without warranties of any kind. The developer disclaims all implied warranties including merchantability, fitness for a particular purpose, and non-infringement. There is no guarantee that the project will be uninterrupted, secure, or error-free.

Limitation of Liability

TO THE MAXIMUM EXTENT PERMITTED BY LAW:

The developer is not liable for any direct, indirect, special, incidental, or consequential damages arising from your use of this project, including but not limited to loss of funds, lost profits, or data loss.

Taxes

You are solely responsible for determining what, if any, taxes apply to your transactions involving BOOA NFTs, including minting, buying, selling, or transferring. This includes all applicable federal, state, local, and international taxes in your jurisdiction.

BOOA does not provide tax advice and is not responsible for determining or collecting any taxes on your behalf. The regulatory regime governing NFTs, cryptocurrencies, and digital assets varies by jurisdiction and is subject to change. You should consult a qualified tax professional regarding your specific tax obligations.

No Financial Advice

Nothing on this website constitutes financial, investment, legal, or tax advice. NFTs are digital collectibles, not investment instruments. You should consult your own advisors before making any decisions related to cryptocurrency or blockchain transactions.

Changes & Termination

The developer may modify, suspend, or discontinue any part of the website or terminate access at any time, with or without notice. Smart contracts will continue to operate autonomously on the blockchain regardless of website availability.

Indemnity

You agree to indemnify and hold the developer harmless from any claims, liabilities, damages, or expenses arising from your use of this project or violation of these terms.

Governing Law

These Terms are governed by the laws of Turkey. Any disputes shall be resolved in the courts of Istanbul, Turkey, unless otherwise required by mandatory law.

Contact

For questions about these terms, please reach out through our official channels on X (@booanft) .

Final Warning

BOOA involves Web3 interactions and blockchain transactions. You may lose funds through incorrect transactions or smart contract interactions. Only use wallet features and blockchain transactions if you fully understand the risks. The developer accepts no responsibility for any financial losses.

Blockchain transactions are IRREVERSIBLE. Double-check everything.`;
