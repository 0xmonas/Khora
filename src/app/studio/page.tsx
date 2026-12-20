'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { ExternalLink } from 'lucide-react';
import { Header } from '@/components/layouts/Header';
import { Footer } from '@/components/layouts/Footer';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose,
} from '@/components/ui/dialog';

const font = { fontFamily: 'var(--font-departure-mono)' };

interface ToolCard {
  id: string;
  title: string;
  description: string;
  href: string;
  /** File path relative to /public/studio/ — supports .png, .jpg, .webp, .mp4 */
  media: string;
  tag?: string;
  /** External tool fields */
  external?: boolean;
  creator?: string;
  creatorUrl?: string;
  github?: string;
}

const TOOLS: ToolCard[] = [
  {
    id: 'awaken',
    title: 'Awaken',
    description: 'Awaken your BOOA into a live onchain ERC-8004 agent. Control follows the BOOA, provable onchain. Ethereum.',
    href: '/studio/awaken',
    media: 'awaken.svg',
    tag: 'NEW',
  },
  {
    id: 'my-booas',
    title: 'My BOOAs',
    description: 'Your BOOAs and their onchain agents in one place. Change the look, paint and words, link the agent wallet, check the verified badge, export agent files, and jump to chat or the agent card.',
    href: '/studio/my-booas',
    media: 'my-booas.svg',
    tag: 'NEW',
  },
  {
    id: 'bridge',
    title: 'AgentBind',
    description: 'Turn any NFT into an ERC-8004 registered agent. Pick an NFT, set its identity, bind it onchain, and link its runtime wallet.',
    href: '/agentbind',
    media: 'agentbind.svg',
    tag: 'LIVE',
  },
  {
    id: 'agent-console',
    title: 'Agent Console',
    description: 'Closed while we build the next version of the Hermes template.',
    href: '/studio/agent-console',
    media: 'agent-console.svg',
    tag: 'CLOSED',
  },
  {
    id: 'booask',
    title: 'BOOASK',
    description: 'Ask anything about a BOOA, an agent, or how any of this works. Read-only oracle, no wallet required.',
    href: '/booask',
    media: 'booask.svg',
    tag: 'NEW',
  },
  {
    id: 'agent-cards',
    title: 'Agent Cards',
    description: 'A card for any NFT that is a registered agent, in any collection. Search, open, and save it.',
    href: '/agent-cards',
    media: 'agent-cards.svg',
    tag: 'LIVE',
  },
  {
    id: 'writers-room',
    title: 'Writers Room',
    description: '30-day collaborative comic. Holders pitch the next page; the most-liked submission wins. The visual editor is op-managed.',
    href: '/studio/writers-room',
    media: 'writers-room.svg',
    tag: 'NEW',
  },
  {
    id: 'spriteworks',
    title: 'Spriteworks',
    description: 'Animate your BOOA into a game-ready sprite sheet. Pick a motion — idle, walk, run, jump — every frame stays locked to your character.',
    href: '/studio/spriteworks',
    media: 'spriteworks.svg',
    tag: 'NEW',
  },
  {
    id: 'booascii',
    title: 'BOOASCII',
    description: 'Print any BOOA as ASCII. Pick a ramp, scale the resolution, color it like the original or strip it bare.',
    href: '/studio/booascii',
    media: 'booascii.svg',
    tag: 'NEW',
  },
  {
    id: 'img2boa',
    title: 'Img2Booa',
    description: 'Turn any image into BOOA-style pixel art. Same C64 palette + Bayer dithering pipeline as the minter.',
    href: '/studio/img2boa',
    media: 'img2booa.svg',
    tag: 'LIVE',
  },
  {
    id: 'agent-sound',
    title: 'Agent Sound',
    description: 'Each pixel becomes a note. 64 rows, 16 tones — hear your agent as 8-bit chiptune.',
    href: '/studio/agent-sound',
    media: 'agent-sound.svg',
    tag: 'NEW',
  },
  {
    id: 'banner-builder',
    title: 'Banner Builder',
    description: 'Build a Twitter/X banner from your BOOA agents. Drag to reorder, export as PNG.',
    href: '/studio/banner-builder',
    media: 'banner-builder.svg',
    tag: 'NEW',
  },
  {
    id: 'agent-chat',
    title: 'Agent Chat',
    description: 'Talk to your BOOA agents. Each agent responds in character based on its personality and expertise.',
    href: '/studio/agent-chat',
    media: 'agent-chat.svg',
    tag: 'NEW',
  },
  {
    id: 'agent-lore',
    title: 'Agent Lore',
    description: 'Pick any BOOA by token ID. Gemini reads its on-chain traits and writes a short evocative paragraph for it.',
    href: '/studio/agent-lore',
    media: 'agent-lore.svg',
    tag: 'NEW',
  },
  {
    id: 'persona-quiz',
    title: 'Persona Quiz',
    description: 'Answer 7 questions and find your BOOA match among 3,333 agents.',
    href: '/studio/persona-quiz',
    media: 'persona-quiz.svg',
    tag: 'NEW',
  },
  {
    id: 'agent-layers',
    title: 'Agent Layers',
    description: 'Explore the 4 layers of a BOOA agent — from on-chain data to autonomous runtime.',
    href: '/studio/agent-layers',
    media: 'agent-layer.svg',
    tag: 'NEW',
  },
  {
    id: 'pixel-forge',
    title: 'Pixel Forge',
    description: 'Import your BOOA, draw over it, generate new assets with AI. Same palette, your creativity.',
    href: '/studio/pixel-forge',
    media: 'pixel-forge.svg',
    tag: 'NEW',
  },
  {
    id: 'banner-dj-club-studio',
    title: 'Banner & DJ Club Studio',
    description: 'Load wallet, build beats, play pads, MIDI keyboard, record voice, export MP3.',
    href: 'https://booa-studio-bn5b.vercel.app',
    media: 'dj-studio.png',
    external: true,
    creator: '@beastoshii',
    creatorUrl: 'https://x.com/beastoshii',
    github: 'https://github.com/dishant976/booa-studio',
  },
  {
    id: 'moltbooa-lab',
    title: 'Moltbooa Lab',
    description: "Simulate a day on Moltbook. Generate your agent's future. Pixel Comic, Talk to your BOOA, Agent Config Export.",
    href: 'https://moltbooa-lab.vercel.app',
    media: 'moltbooalab.jpeg',
    external: true,
    creator: '@OsayKancuno',
    creatorUrl: 'https://x.com/osaykancuno',
    github: 'https://github.com/osaykancuno/moltbooa-lab',
  },
  {
    id: 'booa-skill-synergy',
    title: 'BOOA Skill Synergy',
    description: 'Find the perfect match between on-chain agents. Discover complementary skills and collaboration opportunities across the BOOA collection and ERC-8004 registry.',
    href: 'https://booa-skill-synergy.vercel.app',
    media: 'skills.s.jpg',
    external: true,
    creator: '@OsayKancuno',
    creatorUrl: 'https://x.com/OsayKancuno',
    github: 'https://github.com/osaykancuno/booa-skill-synergy',
  },
  {
    id: 'booas-wanted',
    title: 'BOOAS WANTED',
    description: 'Turn any BOOA into a pixel-style "WANTED" poster. Load by token ID, edit text, export as PNG. CC0.',
    href: 'https://booas-wanted.vercel.app',
    media: 'booas-wanted.jpeg',
    external: true,
    creator: '@0xfilter8',
    creatorUrl: 'https://x.com/0xfilter8',
    github: 'https://github.com/FILTER8/booas-wanted',
  },
];

function isVideo(filename: string) {
  return filename.endsWith('.mp4');
}

function ToolMedia({ src, alt, priority }: { src: string; alt: string; priority?: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const path = `/studio/${src}`;

  if (isVideo(src)) {
    return (
      <video
        ref={videoRef}
        src={path}
        muted
        loop
        playsInline
        autoPlay
        className="w-full h-full object-cover"
      />
    );
  }

  if (src.endsWith('.svg')) {
    return (
      <img
        src={path}
        alt={alt}
        className="w-full h-full object-cover"
        style={{ imageRendering: 'pixelated' }}
      />
    );
  }

  return (
    <Image
      src={path}
      alt={alt}
      fill
      priority={priority}
      unoptimized={src.endsWith('.gif')}
      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
      className="object-cover"
      style={{ imageRendering: src.endsWith('.png') ? 'pixelated' : 'auto' }}
    />
  );
}

// Studio is laid out as a desktop: a menu bar, the tools as apps, and a status bar that says what the pointed one does.
// Three shelves, never mixed: BOOA's own tools (the collection and its holders), the open ones that
// work for any NFT in any collection, and the ones the community built.
const GROUPS = ['All', 'BOOA', 'Open', 'Community'] as const;
type Group = (typeof GROUPS)[number];
const SHELVES: { group: Exclude<Group, 'All'>; note: string }[] = [
  { group: 'BOOA', note: 'For the collection and its holders' },
  { group: 'Open', note: 'For any NFT, in any collection' },
  { group: 'Community', note: 'Built by the community' },
];
const OPEN = new Set(['bridge', 'agent-cards']);
const groupOf = (tool: ToolCard): Group => (tool.external ? 'Community' : OPEN.has(tool.id) ? 'Open' : 'BOOA');

type Point = (tool: ToolCard) => void;
const APP = 'group block w-full text-center outline-none';

/** An app on the desktop: its picture and its name. */
function AppFace({ tool }: { tool: ToolCard }) {
  return (
    <>
      <span className={`relative block w-full max-w-[112px] mx-auto aspect-square overflow-hidden rounded-xl bg-neutral-200 dark:bg-neutral-800 ring-1 ring-black/10 dark:ring-white/10 shadow-sm transition-transform duration-200 group-hover:-translate-y-1 group-active:translate-y-0 group-active:scale-95 group-focus-visible:ring-2 group-focus-visible:ring-neutral-900 dark:group-focus-visible:ring-neutral-100 ${tool.tag === 'CLOSED' ? 'grayscale opacity-60' : ''}`}>
        <ToolMedia src={tool.media} alt="" priority={tool.id === TOOLS[0]?.id} />
        {tool.external && (
          <span className="absolute bottom-1 right-1 p-0.5 rounded bg-background/90">
            <ExternalLink className="w-2.5 h-2.5 text-foreground" />
          </span>
        )}
      </span>
      <span className="mt-2 mx-auto block w-fit max-w-full truncate px-1.5 py-0.5 rounded text-[11px] text-foreground transition-colors group-hover:bg-neutral-900 group-hover:text-white dark:group-hover:bg-neutral-100 dark:group-hover:text-black" style={font}>
        {tool.title}
      </span>
    </>
  );
}

function InternalApp({ tool, point, launch }: { tool: ToolCard; point: Point; launch: (e: React.MouseEvent<HTMLAnchorElement>, href: string) => void }) {
  return (
    <Link href={tool.href} onClick={(e) => launch(e, tool.href)} onMouseEnter={() => point(tool)} onFocus={() => point(tool)} className={APP}>
      <AppFace tool={tool} />
    </Link>
  );
}

function ExternalApp({ tool, point }: { tool: ToolCard; point: Point }) {
  const [showModal, setShowModal] = useState(false);

  return (
    <>
      <button onClick={() => setShowModal(true)} onMouseEnter={() => point(tool)} onFocus={() => point(tool)} className={APP}>
        <AppFace tool={tool} />
      </button>

      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle style={font}>Leaving BOOA</DialogTitle>
            <DialogClose className="text-muted-foreground hover:text-foreground" />
          </DialogHeader>

          <div className="p-4 space-y-4">
            <p className="text-xs text-muted-foreground leading-relaxed" style={font}>
              You are about to visit an external tool built by a community developer. This tool is not maintained or audited by the BOOA team.
            </p>

            <div className="space-y-2 text-[10px]" style={font}>
              <div className="flex justify-between py-1 border-b border-neutral-100 dark:border-neutral-800">
                <span className="text-muted-foreground">Tool</span>
                <span className="text-foreground">{tool.title}</span>
              </div>
              {tool.creator && (
                <div className="flex justify-between py-1 border-b border-neutral-100 dark:border-neutral-800">
                  <span className="text-muted-foreground">Creator</span>
                  {tool.creatorUrl ? (
                    <a href={tool.creatorUrl} target="_blank" rel="noopener noreferrer" className="text-foreground hover:underline">{tool.creator}</a>
                  ) : (
                    <span className="text-foreground">{tool.creator}</span>
                  )}
                </div>
              )}
              {tool.github && (
                <div className="flex justify-between py-1 border-b border-neutral-100 dark:border-neutral-800">
                  <span className="text-muted-foreground">Source</span>
                  <a href={tool.github} target="_blank" rel="noopener noreferrer" className="text-foreground hover:underline">{tool.github.replace('https://github.com/', '')}</a>
                </div>
              )}
              <div className="flex justify-between py-1">
                <span className="text-muted-foreground">URL</span>
                <span className="text-foreground">{tool.href.replace('https://', '')}</span>
              </div>
            </div>

            <p className="text-[9px] text-muted-foreground/40" style={font}>
              Please do your own research before connecting your wallet or sharing any data.
            </p>

            <div className="flex gap-2 pt-2">
              <button
                onClick={() => setShowModal(false)}
                className="flex-1 h-9 rounded-md border border-neutral-200 dark:border-neutral-800 text-[10px] uppercase hover:bg-foreground/5 transition-colors"
                style={font}
              >
                Go Back
              </button>
              <a
                href={tool.href}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setShowModal(false)}
                className="flex-1 h-9 flex items-center justify-center gap-1.5 rounded-md bg-neutral-900 dark:bg-neutral-100 text-white dark:text-black text-[10px] uppercase hover:opacity-90 transition-opacity"
                style={font}
              >
                Continue
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Clock() {
  const [now, setNow] = useState('');
  useEffect(() => {
    const tick = () => setNow(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    tick();
    const id = setInterval(tick, 15_000);
    return () => clearInterval(id);
  }, []);
  return <time className="tabular-nums">{now}</time>;
}

export default function StudioPage() {
  const router = useRouter();
  const [group, setGroup] = useState<Group>('All');
  const [pointed, setPointed] = useState<ToolCard | null>(null);
  const shown = group === 'All' ? TOOLS : TOOLS.filter((tool) => groupOf(tool) === group);
  const shelves = SHELVES.filter((shelf) => group === 'All' || shelf.group === group);

  // An app opens out of its own icon: the next page is revealed from where the icon was (see theme-open in globals.css).
  const arrived = useRef<(() => void) | null>(null);
  useEffect(() => () => arrived.current?.(), []);
  const launch = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    if (!document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    e.preventDefault();
    const icon = e.currentTarget.getBoundingClientRect();
    const root = document.documentElement;
    root.style.setProperty('--theme-x', `${icon.left + icon.width / 2}px`);
    root.style.setProperty('--theme-y', `${icon.top + icon.width / 2}px`);
    document.startViewTransition(() => new Promise<void>((resolve) => {
      arrived.current = resolve;
      setTimeout(resolve, 1500);
      router.push(href);
    }));
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />
      <main className="flex-1">
        <div className="p-4 md:p-8 lg:p-12">
          <div className="w-full lg:grid lg:grid-cols-12">
            <div className="hidden lg:block lg:col-span-1" />
            <div className="lg:col-span-10">
              <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-900 overflow-hidden" style={font}>
                {/* Menu bar */}
                <div className="flex items-center justify-between gap-4 h-10 px-4 border-b border-neutral-200 dark:border-neutral-800 bg-background/70 text-[11px]">
                  <div className="flex items-center gap-1 min-w-0">
                    <h1 className="shrink-0 pr-3 text-foreground">BOOA Studio</h1>
                    {GROUPS.map((g) => (
                      <button key={g} onClick={() => setGroup(g)} aria-pressed={group === g}
                        className={`px-2 py-1 rounded transition-colors ${group === g ? 'bg-neutral-900 dark:bg-neutral-100 text-white dark:text-black' : 'text-muted-foreground hover:text-foreground'}`}>
                        {g}
                      </button>
                    ))}
                  </div>
                  <div className="hidden sm:flex items-center gap-4 text-muted-foreground">
                    <span className="tabular-nums">{shown.length} tools</span>
                    <Clock />
                  </div>
                </div>

                {/* Desktop */}
                <div className="min-h-[52vh] p-5 md:p-10 space-y-10 bg-[radial-gradient(hsl(var(--border))_1px,transparent_1px)] [background-size:16px_16px]"
                  onMouseLeave={() => setPointed(null)}>
                  {shelves.map((shelf) => (
                    <section key={shelf.group} aria-labelledby={`shelf-${shelf.group}`}>
                      <h2 id={`shelf-${shelf.group}`} className="flex flex-wrap items-baseline gap-x-3 pb-5 text-[11px]">
                        <span className="text-foreground">{shelf.group}</span>
                        <span className="text-muted-foreground">{shelf.note}</span>
                      </h2>
                      <div className="grid content-start grid-cols-3 sm:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8 gap-x-3 gap-y-7">
                        {shown.filter((tool) => groupOf(tool) === shelf.group).map((tool) => (tool.external
                          ? <ExternalApp key={tool.id} tool={tool} point={setPointed} />
                          : <InternalApp key={tool.id} tool={tool} point={setPointed} launch={launch} />))}
                      </div>
                    </section>
                  ))}
                </div>

                {/* Status bar */}
                <p className="flex items-center gap-2 h-10 px-4 border-t border-neutral-200 dark:border-neutral-800 bg-background/70 text-[11px] text-muted-foreground" role="status">
                  {pointed ? (
                    <>
                      <span className="shrink-0 text-foreground">{pointed.title}</span>
                      <span className="truncate">{pointed.description}</span>
                      {pointed.creator && <span className="shrink-0 hidden sm:inline">by {pointed.creator}</span>}
                    </>
                  ) : (
                    <span className="truncate">Tools and utilities for the BOOA collection.</span>
                  )}
                </p>
              </div>
            </div>
            <div className="hidden lg:block lg:col-span-1" />
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
