'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { BooaDemo } from './BooaDemo';
import { AwakenScene, EditScene, StudioScene } from './HolderScenes';
import { BridgeDemo } from './BridgeDemo';
import { AgentCardsDemo } from './AgentCardsDemo';
import { ConnectDemo } from '@/components/features/connect/ConnectDemo';
import { AppLogo } from '@/components/features/connect/AppLogo';
import { CONNECT_APPS } from '@/lib/connect-apps';
import { POSTS } from '@/app/blog/posts';
import { bindingChainIds } from '@/lib/contracts/booa-adapter';
import { getRegistryAddress, IDENTITY_REGISTRY_MAINNET } from '@/lib/contracts/identity-registry';
import { CHAIN_CONFIG } from '@/types/agent';

const font = { fontFamily: 'var(--font-departure-mono)' };
const micro = 'text-[9px] uppercase tracking-[0.2em]';
const cells = 'gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-hidden';

/* The page is about BOOA. Top to bottom: the collection (hero), who is behind it (About),
   what its holders use, then Bridge shown as a platform of its own inside BOOA (for any NFT),
   and last what anyone can read and build on across the whole site. */

// BOOA's own world: only for the collection and its holders. Each card plays its own small figure.
const HOLDERS = [
  { title: 'Awaken', text: 'Bind an onchain agent to your BOOA.', href: '/studio/awaken', Scene: AwakenScene },
  { title: 'My BOOAs', text: 'Change its look, paint, voice and traits.', href: '/studio/my-booas', Scene: EditScene },
  { title: 'Studio', text: 'Chat, lore, banners and sound.', href: '/studio', Scene: StudioScene },
];

// Reading and building: these belong to the whole site, not to one tool.
const DOCS = [
  { name: 'Getting Started', href: '/docs/what-is-booa' },
  { name: 'Your BOOA', href: '/docs/on-chain-art' },
  { name: 'ERC-8004 Identity', href: '/docs/what-is-erc-8004' },
  { name: 'Studio Tools', href: '/docs/overview' },
];
// One mark per app family, in the order the connect page lists them
const APP_LOGOS = CONNECT_APPS.map((app) => app.logo).filter((logo, i, all) => all.findIndex((l) => l.src === logo.src) === i);
const LATEST = [...POSTS].sort((x, y) => y.date.localeCompare(x.date)).slice(0, 2);
const API_SAMPLE = `{
  "id": 398,
  "name": "BOOA #398",
  "home": "ethereum",
  "identity": {
    "name": "Petal-Snap",
    …
  }
}`;
const tile = 'group rounded-lg border border-neutral-200 dark:border-neutral-800 p-6 hover:border-neutral-400 dark:hover:border-neutral-600 transition-colors';
const arrow = 'w-4 h-4 text-muted-foreground/30 group-hover:text-foreground transition-colors';

// Mainnets where the adapter is deployed, so a new agent can be bound there.
const BIND_CHAINS = bindingChainIds()
  .filter((id) => getRegistryAddress(id) === IDENTITY_REGISTRY_MAINNET)
  .map((id) => Object.values(CHAIN_CONFIG).find((c) => c.chainId === id)?.name)
  .filter((n): n is string => !!n);

const CAPABILITIES = [
  { label: 'Collection', desc: '3,333 agent NFTs, fully on-chain as pixel art on Ethereum.' },
  { label: 'Agents', desc: 'Awaken a BOOA, or bind an agent to an NFT from any collection. Its identity moves with the NFT.' },
  { label: 'Tools', desc: 'Studio and My BOOAs for holders. AgentBind and Agent Cards for every collection.' },
  { label: 'Builders', desc: 'A public API, an agent skill and an MCP connector.' },
];

// The open side: platforms of their own inside BOOA, for any NFT in any collection.
const PLATFORMS = [
  { name: 'AgentBind', sparkle: true, href: '/agentbind', title: 'An agent for any NFT.', text: `Bind an agent to an NFT from any collection. ${BIND_CHAINS.join(', ')}.`, Figure: BridgeDemo },
  { name: 'Agent Cards', sparkle: true, href: '/agent-cards', title: 'A card for every agent.', text: 'Search any collection, see an agent\u2019s score and stars, and save its card.', Figure: AgentCardsDemo },
];

/** The page's column grid, so every part lines up. */
function Columns({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <section className={`px-4 md:px-8 lg:px-12 ${className}`}>
      <div className="w-full lg:grid lg:grid-cols-12">
        <div className="hidden lg:block lg:col-span-1" />
        <div className="lg:col-span-10">{children}</div>
        <div className="hidden lg:block lg:col-span-1" />
      </div>
    </section>
  );
}

/** BOOA's two live numbers. */
function BooaNumbers() {
  const [minted, setMinted] = useState<number | null>(null);
  const [awake, setAwake] = useState<number | null>(null);

  useEffect(() => {
    const ctl = new AbortController();
    fetch('/api/stats', { signal: ctl.signal })
      .then((r) => r.json())
      .then((d) => setMinted(typeof d.booaMinted === 'number' ? d.booaMinted : null))
      .catch(() => {});
    fetch('/api/awakened', { signal: ctl.signal })
      .then((r) => r.json())
      .then((d) => setAwake(typeof d.count === 'number' ? d.count : null))
      .catch(() => {});
    return () => ctl.abort();
  }, []);

  const items: [string, number | null][] = [['BOOAs onchain', minted], ['Agents awake', awake]];
  return (
    <dl className="flex flex-wrap gap-x-10 gap-y-2">
      {items.map(([label, value]) => (
        <div key={label} className="flex items-baseline gap-3">
          <dd className="text-2xl text-foreground tabular-nums" style={font}>{value !== null ? value.toLocaleString() : '—'}</dd>
          <dt className="text-xs text-muted-foreground" style={font}>{label}</dt>
        </div>
      ))}
    </dl>
  );
}

export function HeroSection() {
  return (
    <div className="flex-1 flex flex-col">

      {/* ── BOOA: the collection ───────────────────────────── */}
      <div className="px-4 md:px-8 lg:px-12 pt-12 md:pt-20">
        <div className="w-full lg:grid lg:grid-cols-12 lg:items-center gap-y-10">
          <div className="hidden lg:block lg:col-span-1" />

          <div className="lg:col-span-4 flex flex-col items-start">
            <p className={`${micro} text-muted-foreground/60`} style={font}>The collection</p>
            <h1 className="mt-4 text-4xl sm:text-5xl md:text-6xl text-foreground leading-[1.1]" style={font}>
              Born onchain.<br />Owned agents.
            </h1>
            <p className="mt-5 text-sm sm:text-base text-muted-foreground max-w-md leading-relaxed" style={font}>
              3,333 agent NFTs, fully on-chain as pixel art on Ethereum.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href="/booa" className="text-[11px] px-5 py-2.5 rounded-md bg-neutral-900 dark:bg-neutral-100 text-white dark:text-black hover:opacity-90 transition-opacity uppercase tracking-wider" style={font}>
                Explore BOOA
              </Link>
              <Link href="/studio/awaken" className="text-[11px] px-5 py-2.5 rounded-md border border-neutral-200 dark:border-neutral-800 text-foreground hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors uppercase tracking-wider" style={font}>
                Awaken yours
              </Link>
            </div>
            <div className="mt-10">
              <BooaNumbers />
            </div>
          </div>

          <div className="lg:col-span-6 mt-12 lg:mt-0">
            <BooaDemo />
          </div>

          <div className="hidden lg:block lg:col-span-1" />
        </div>
      </div>

      {/* ── About: right under the hero ────────────────────── */}
      <Columns className="mt-16 md:mt-24">
        <h2 className="text-xl sm:text-2xl text-foreground" style={font}>About</h2>
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-16">
          <div>
            <p className="text-lg sm:text-xl text-foreground leading-relaxed" style={font}>
              An open-source home for agentic NFTs:
              one collection, and the tools around it.
            </p>
            <p className="text-sm text-muted-foreground/60 mt-3" style={font}>
              Built in the open, piece by piece.
            </p>
          </div>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground leading-relaxed" style={font}>
              BOOA is a collection of 3,333 agent NFTs, fully on-chain as pixel art on Ethereum.
              Each one is an on-chain identity for an agent: a holder can awaken a BOOA, and
              the identity stays with the NFT wherever it goes. We believe the next wave of
              on-chain applications will be built by and for agents, and the identities and
              tools they depend on should be open, verifiable, and composable.
            </p>
            <p className="text-sm text-muted-foreground leading-relaxed" style={font}>
              Around the collection we build open tools for agent NFTs. Studio and My BOOAs
              are for holders. AgentBind and Agent Cards work for any collection. Builders get
              a public API, an agent skill and an MCP connector. Everything we build is
              fully open source.
            </p>
          </div>
        </div>

        <div className={`mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 ${cells}`}>
          {CAPABILITIES.map((cap, i) => (
            <div key={cap.label} className="bg-background p-5 md:p-6">
              <div className="flex items-center gap-2 mb-3">
                <span className="text-[9px] text-muted-foreground/30 tabular-nums" style={font}>
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span className="text-sm text-foreground" style={font}>{cap.label}</span>
              </div>
              <p className="text-xs text-muted-foreground/70 leading-relaxed" style={font}>
                {cap.desc}
              </p>
            </div>
          ))}
        </div>
      </Columns>

      {/* ── BOOA: for its holders ──────────────────────────── */}
      <Columns className="mt-16 md:mt-24">
        <h2 className="text-xl sm:text-2xl text-foreground" style={font}>For BOOA holders</h2>
        <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-4">
          {HOLDERS.map(({ Scene, ...d }) => (
            <Link key={d.title} href={d.href}
              className="group flex flex-col rounded-lg border border-neutral-200 dark:border-neutral-800 p-2 hover:border-neutral-400 dark:hover:border-neutral-600 transition-colors">
              <div aria-hidden><Scene /></div>
              <div className="p-4">
                <h3 className="flex items-center justify-between text-lg text-foreground" style={font}>
                  {d.title}
                  <ArrowUpRight className={arrow} />
                </h3>
                <p className="mt-2 text-sm text-muted-foreground leading-relaxed" style={font}>{d.text}</p>
              </div>
            </Link>
          ))}
        </div>
      </Columns>

      {/* ── Platforms inside the platform: AgentBind and Agent Cards, side by side ─ */}
      <Columns className="mt-20 md:mt-28">
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {PLATFORMS.map(({ Figure, ...p }) => (
            <section key={p.name} className="flex flex-col rounded-lg border border-neutral-200 dark:border-neutral-800 p-6">
              <div className="flex items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-neutral-800">
                <span className={`text-lg font-semibold text-foreground ${p.sparkle ? 'star-new' : ''}`} style={font}>{p.name}</span>
                <span className={`${micro} text-muted-foreground`} style={font}>A platform inside BOOA</span>
              </div>
              <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="text-xl leading-tight text-foreground" style={font}>{p.title}</h2>
                  <p className="mt-2 text-xs text-muted-foreground max-w-sm leading-relaxed" style={font}>{p.text}</p>
                </div>
                <Link href={p.href} className="shrink-0 text-[11px] px-4 py-2 rounded-md bg-neutral-900 dark:bg-neutral-100 text-white dark:text-black hover:opacity-90 transition-opacity uppercase tracking-wider" style={font}>
                  Open
                </Link>
              </div>
              <div aria-hidden className="mt-6"><Figure /></div>
            </section>
          ))}
        </div>
      </Columns>

      {/* ── Read and build: for the whole site ─────────────── */}
      <Columns className="mt-20 md:mt-28">
        <h2 className="text-xl sm:text-2xl text-foreground" style={font}>Read and build</h2>
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-6 gap-4">
          <Link href="/connect" className={`${tile} lg:col-span-3 flex flex-col`}>
            <h3 className="flex items-center justify-between text-lg text-foreground" style={font}><span className="star-new">MCP</span> <ArrowUpRight className={arrow} /></h3>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
              <p className="text-sm text-muted-foreground" style={font}>Use your BOOA from the AI you already use.</p>
              <ul className="flex gap-1.5">
                {APP_LOGOS.map((logo) => <li key={logo.src}><AppLogo logo={logo} className="w-6 h-6 rounded-md" /></li>)}
              </ul>
            </div>
            {/* The figure at its drawn size, on a panel of its own ground that fills the tile as the API's panel does */}
            <div className="mt-6 flex-1 flex items-center justify-center rounded-[10px] bg-[#f1f1f0] dark:bg-[#262626]" aria-hidden>
              <div className="w-full max-w-[520px]"><ConnectDemo play="hover" fill={false} /></div>
            </div>
          </Link>

          <Link href="/docs/api-overview" className={`${tile} lg:col-span-3 flex flex-col`}>
            <h3 className="flex items-center justify-between text-lg text-foreground" style={font}>API <ArrowUpRight className={arrow} /></h3>
            <p className="mt-2 text-sm text-muted-foreground" style={font}>Every BOOA as JSON.</p>
            <div className="mt-6 flex-1 rounded-md bg-neutral-100 dark:bg-neutral-900 overflow-hidden text-xs" style={font}>
              <p className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 text-foreground">
                <span className="text-green-600 dark:text-green-500">GET</span> /api/v1/booas/398
              </p>
              <pre className="px-4 py-4 text-muted-foreground leading-relaxed overflow-x-auto" style={font}>{API_SAMPLE}</pre>
            </div>
          </Link>

          <div className={`${tile} lg:col-span-2`}>
            <h3 style={font}>
              <Link href="/docs" className="flex items-center justify-between text-lg text-foreground">Docs <ArrowUpRight className={arrow} /></Link>
            </h3>
            <ul className="mt-4 flex flex-wrap gap-2">
              {DOCS.map((d) => (
                <li key={d.href}>
                  <Link href={d.href} className="block text-xs px-3 py-1.5 rounded-md bg-neutral-100 dark:bg-neutral-900 text-muted-foreground hover:text-foreground transition-colors" style={font}>{d.name}</Link>
                </li>
              ))}
            </ul>
          </div>

          <div className={`${tile} lg:col-span-2`}>
            <h3 style={font}>
              <Link href="/blog" className="flex items-center justify-between text-lg text-foreground">Blog <ArrowUpRight className={arrow} /></Link>
            </h3>
            <ul className="mt-4 divide-y divide-neutral-200 dark:divide-neutral-800">
              {LATEST.map((post) => (
                <li key={post.slug}>
                  <Link href={`/blog/${post.slug}`} className="flex items-baseline justify-between gap-4 py-2.5 text-sm text-muted-foreground hover:text-foreground transition-colors" style={font}>
                    <span className="truncate">{post.title}</span>
                    <time dateTime={post.date} className="shrink-0 text-xs text-muted-foreground/60 tabular-nums">{post.date}</time>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <a href="https://github.com/0xmonas/Khora" target="_blank" rel="noreferrer" className={`${tile} lg:col-span-2`}>
            <h3 className="flex items-center justify-between text-lg text-foreground" style={font}>GitHub <ArrowUpRight className={arrow} /></h3>
            <p className="mt-2 text-sm text-muted-foreground" style={font}>The whole site, open source under MIT.</p>
          </a>

        </div>
      </Columns>

      {/* Bottom spacer */}
      <div className="h-16 md:h-24" />

    </div>
  );
}
