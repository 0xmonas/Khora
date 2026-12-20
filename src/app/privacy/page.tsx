'use client';

import Link from 'next/link';
import { Header } from '@/components/layouts/Header';
import { Footer } from '@/components/layouts/Footer';

const font = { fontFamily: 'var(--font-departure-mono)' };

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />

      <main className="flex-1 py-16 md:py-24 px-4 md:px-6">
        <div className="max-w-3xl mx-auto">
          {/* Title */}
          <div className="mb-12 text-center">
            <p className="text-[10px] text-muted-foreground/60 uppercase tracking-widest mb-2" style={font}>
              legal
            </p>
            <h1 className="text-2xl sm:text-3xl text-foreground mb-2" style={font}>
              Privacy Policy
            </h1>
            <p className="text-[10px] text-muted-foreground/60" style={font}>
              Last updated: December 20, 2026
            </p>
          </div>

          <div className="space-y-6">
            {/* Introduction */}
            <Section title="Introduction">
              <p>
                BOOA (&quot;we,&quot; &quot;our,&quot; or &quot;the Project&quot;) is committed to protecting your privacy. This Privacy Policy explains how we collect, use, and protect your information when you use our AI agent identity platform and Web3 services.
              </p>
            </Section>

            {/* Information We Collect */}
            <Section title="Information We Collect">
              <div>
                <h3 className="text-[11px] font-bold text-foreground uppercase mb-1">Blockchain Data</h3>
                <p>
                  When you connect your wallet, we access your public wallet address. This information is publicly available on the blockchain and is necessary to provide our services (ownership verification, holder tools, agent chat).
                </p>
              </div>
              <div>
                <h3 className="text-[11px] font-bold text-foreground uppercase mb-1">SIWE Authentication</h3>
                <p>
                  We use Sign-In with Ethereum (SIWE) for authentication. Your session is stored in an encrypted iron-session cookie. No passwords or private keys are ever collected.
                </p>
              </div>
              <div>
                <h3 className="text-[11px] font-bold text-foreground uppercase mb-1">Rate Limiting Data</h3>
                <p>
                  We store usage counters per wallet or IP address (daily AI tool and chat quotas, injection attempt counts) in Upstash Redis with automatic TTL expiration (24 hours for quotas, 1 hour for security locks). IP addresses are used for rate limiting and are not stored as such. BOOASK also keeps daily usage totals for 90 days, including a count of unique visitors that is kept in a form that cannot be turned back into IP addresses.
                </p>
              </div>
              <div>
                <h3 className="text-[11px] font-bold text-foreground uppercase mb-1">Agent Metadata</h3>
                <p>
                  Agent data (name, traits, personality) is cached in Redis for performance. This data is also stored on-chain — the Redis cache is a performance optimization only.
                </p>
              </div>
              <div>
                <h3 className="text-[11px] font-bold text-foreground uppercase mb-1">Writers Room</h3>
                <p>
                  If you take part in Writers Room, we store your wallet address together with the X (Twitter) handle you link to it, the entries you submit (including earlier versions when you edit one), the entries you like, and leaderboard totals. Entries, with their author&apos;s X handle, and leaderboards are shown publicly on booa.app.
                </p>
              </div>
              <div>
                <h3 className="text-[11px] font-bold text-foreground uppercase mb-1">Analytics</h3>
                <p>
                  We use Vercel Analytics for anonymized usage data including page views and general navigation patterns. No personally identifiable information is collected through analytics.
                </p>
              </div>
            </Section>

            {/* What We Do NOT Collect */}
            <Section title="What We Do NOT Collect">
              <ul className="space-y-1.5 list-disc list-inside">
                <li>Private keys or seed phrases — never, under any circumstance</li>
                <li>Chat history — stored only in your browser (localStorage), never on our servers</li>
                <li>Your own AI API keys — sent with each request only, never stored, logged, or cached on our servers</li>
                <li>Email addresses, phone numbers, or real names</li>
                <li>Location data beyond what IP-based rate limiting infers</li>
              </ul>
            </Section>

            {/* How We Use Information */}
            <Section title="How We Use Your Information">
              <ul className="space-y-1.5 list-disc list-inside">
                <li>To verify NFT ownership for agent chat and holder features</li>
                <li>To enforce rate limits and prevent abuse (AI tool and chat quotas)</li>
                <li>To detect and block prompt injection attacks</li>
                <li>To cache agent metadata for faster page loads</li>
                <li>To run Writers Room (entries, likes, linked X handles and leaderboards)</li>
              </ul>
            </Section>

            {/* Third-Party Services */}
            <Section title="Third-Party Services">
              <div>
                <h3 className="text-[11px] font-bold text-foreground uppercase mb-1">Google Gemini AI</h3>
                <p>
                  Used by Agent Chat, Agent Lore and BOOASK. Your messages and questions to these tools are sent to Google&apos;s API for processing. When you enter your own Gemini key in Pixel Forge or Spriteworks, your browser sends your prompts and images to Google directly. See <a href="https://ai.google.dev/gemini-api/terms" target="_blank" rel="noopener noreferrer" className="text-foreground underline hover:text-muted-foreground">Google&apos;s Gemini API Terms</a>.
                </p>
              </div>
              <div>
                <h3 className="text-[11px] font-bold text-foreground uppercase mb-1">Replicate</h3>
                <p>
                  Used by Pixel Forge with your own Replicate key. Your prompt and image are sent through our server to Replicate for generation. See <a href="https://replicate.com/privacy" target="_blank" rel="noopener noreferrer" className="text-foreground underline hover:text-muted-foreground">Replicate&apos;s Privacy Policy</a>.
                </p>
              </div>
              <div>
                <h3 className="text-[11px] font-bold text-foreground uppercase mb-1">Upstash Redis</h3>
                <p>
                  Used for rate limiting, quota tracking, metadata caching and Writers Room data. Counters and caches expire automatically. See <a href="https://upstash.com/privacy" target="_blank" rel="noopener noreferrer" className="text-foreground underline hover:text-muted-foreground">Upstash Privacy Policy</a>.
                </p>
              </div>
              <div>
                <h3 className="text-[11px] font-bold text-foreground uppercase mb-1">OpenRouter</h3>
                <p>
                  When you enter your own OpenRouter key in Pixel Forge or Spriteworks, your browser sends your prompts and images to OpenRouter directly. See <a href="https://openrouter.ai/privacy" target="_blank" rel="noopener noreferrer" className="text-foreground underline hover:text-muted-foreground">OpenRouter&apos;s Privacy Policy</a>.
                </p>
              </div>
              <div>
                <h3 className="text-[11px] font-bold text-foreground uppercase mb-1">Alchemy</h3>
                <p>
                  Used for blockchain RPC calls and NFT data fetching. See <a href="https://www.alchemy.com/policies/privacy-policy" target="_blank" rel="noopener noreferrer" className="text-foreground underline hover:text-muted-foreground">Alchemy&apos;s Privacy Policy</a>.
                </p>
              </div>
              <div>
                <h3 className="text-[11px] font-bold text-foreground uppercase mb-1">Adapterscan</h3>
                <p>
                  When you pick or register an NFT of a collection other than BOOA in AgentBind, your browser asks adapterscan.com whether that NFT already has an agent. The request carries the NFT&apos;s chain, contract address and token id.
                </p>
                <p className="mt-2">
                  On Agent Cards, your browser sends what you type in the search box, and the collection you open, to adapterscan.com to list agents. When a card is opened, our server asks adapterscan.com for that token&apos;s profile. An agent&apos;s picture is loaded by your browser from where its collection keeps it, which can be adapterscan.com or the collection&apos;s own host.
                </p>
              </div>
              <div>
                <h3 className="text-[11px] font-bold text-foreground uppercase mb-1">8004scan</h3>
                <p>
                  When an agent card is opened, our server asks 8004scan.io for that agent&apos;s score. The request carries the chain and the agent&apos;s id.
                </p>
              </div>
              <div>
                <h3 className="text-[11px] font-bold text-foreground uppercase mb-1">Wallet Providers</h3>
                <p>
                  MetaMask, Rainbow, WalletConnect, and other wallet providers have their own privacy policies. We do not control or have access to your private keys.
                </p>
              </div>
              <div>
                <h3 className="text-[11px] font-bold text-foreground uppercase mb-1">Blockchain Networks</h3>
                <p>
                  Transactions on Ethereum, Base, Shape Network, and other supported EVM chains are permanent and publicly visible. We do not control blockchain data.
                </p>
              </div>
            </Section>

            {/* Cookies */}
            <Section title="Cookies & Storage">
              <div>
                <h3 className="text-[11px] font-bold text-foreground uppercase mb-1">Essential Cookies</h3>
                <p>
                  iron-session cookie for SIWE authentication. Required for wallet sign-in. Cannot be disabled.
                </p>
              </div>
              <div>
                <h3 className="text-[11px] font-bold text-foreground uppercase mb-1">Local Storage</h3>
                <p>
                  Chat history, wallet connection state, user preferences and any AI API keys you save in Pixel Forge or Spriteworks are stored locally in your browser. We do not have access to this data. You can clear it at any time.
                </p>
              </div>
            </Section>

            {/* Self-Hosted Agents */}
            <Section title="Self-Hosted Agents">
              <p>
                If you deploy the open-source agent template, your agent runs on <strong className="text-foreground">your own infrastructure</strong>. We never receive, proxy, store, or log your agent&apos;s chat, memories, runtime logs, backups, API keys, or wallet activity — that data lives only on your instance.
              </p>
              <p>
                The Agent Console on booa.app is closed. If you used it before, your browser may still hold your instance URL and console key in local storage. We cannot read these values; you can remove them by clearing this site&apos;s data in your browser.
              </p>
              <p>
                Data held by your self-hosted instance is controlled by you as its operator and is governed by your own configuration, not by this Privacy Policy.
              </p>
            </Section>

            {/* Third-Party Links */}
            <Section title="Third-Party Links">
              <p>
                This website contains links to third-party services (8004scan.io, OpenSea, OnchainChecker, wallet providers, etc.). These services have their own privacy policies. We do not control how they collect or use your data. Clicking external links is at your own risk.
              </p>
            </Section>

            {/* ERC-8004 */}
            <Section title="ERC-8004 Registry Data">
              <p>
                Agent registrations on the ERC-8004 Identity Registry are processed through third-party smart contracts we do not own or control. Data written to the registry (agent metadata, identity records) is permanent and publicly visible on the blockchain. We facilitate the registration process but are not responsible for the registry&apos;s data handling.
              </p>
              <p>
                On-chain actions such as migrating (burning on Shape, minting on Ethereum), awakening (binding a BOOA to an agent), setting an agent wallet and configuring a BOOA in My BOOAs (palette, paint, vibe text) are likewise permanent and public — including the agent binding, any wallet address you link and anything you write. These transactions and addresses are visible to anyone on the blockchain.
              </p>
            </Section>

            {/* Data Retention */}
            <Section title="Data Retention">
              <ul className="space-y-1.5">
                <li><strong className="text-foreground">Rate limit counters:</strong> 24 hours (auto-expire)</li>
                <li><strong className="text-foreground">Security locks:</strong> 1 hour (auto-expire)</li>
                <li><strong className="text-foreground">BOOASK usage totals:</strong> 90 days</li>
                <li><strong className="text-foreground">Metadata cache:</strong> Variable TTL, refreshed from on-chain data</li>
                <li><strong className="text-foreground">Writers Room entries, likes, linked handles and leaderboards:</strong> No set expiry</li>
                <li><strong className="text-foreground">Local storage:</strong> Until you clear it manually</li>
                <li><strong className="text-foreground">Blockchain data:</strong> Permanent and immutable</li>
              </ul>
            </Section>

            {/* Your Rights */}
            <Section title="Your Privacy Rights">
              <p>Depending on your location, you may have the right to:</p>
              <ul className="space-y-1.5 list-disc list-inside">
                <li>Access your personal data</li>
                <li>Request data deletion (where technically feasible)</li>
                <li>Opt-out of analytics</li>
                <li>Data portability</li>
              </ul>
              <p>
                Note: Blockchain data cannot be deleted or modified once recorded, as it is a permanent, decentralized public ledger.
              </p>
            </Section>

            {/* Children */}
            <Section title="Children&apos;s Privacy">
              <p>
                Our platform is not intended for users under 18 years of age. We do not knowingly collect personal information from children.
              </p>
            </Section>

            {/* Changes */}
            <Section title="Changes to Privacy Policy">
              <p>
                We may update this Privacy Policy from time to time. Changes will be posted on this page with an updated date. Continued use of the platform constitutes acceptance of the updated policy.
              </p>
            </Section>

            {/* Contact */}
            <Section title="Contact">
              <p>
                For privacy questions, reach out through <a href="https://x.com/booanft" target="_blank" rel="noopener noreferrer" className="text-foreground underline hover:text-muted-foreground">X (@booanft)</a>.
              </p>
            </Section>
          </div>

          <div className="mt-12 text-center">
            <Link href="/" className="text-[10px] text-muted-foreground/60 hover:text-foreground transition-colors" style={font}>
              &larr; back to home
            </Link>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 p-5 space-y-3">
      <h2 className="text-xs text-foreground uppercase tracking-wider" style={{ fontFamily: 'var(--font-departure-mono)' }}>
        {title}
      </h2>
      <div className="text-[11px] text-muted-foreground leading-relaxed space-y-2" style={{ fontFamily: 'var(--font-departure-mono)' }}>
        {children}
      </div>
    </div>
  );
}
