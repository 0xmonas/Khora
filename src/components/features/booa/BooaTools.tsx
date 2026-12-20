import Link from 'next/link';
import { AppLogo } from '@/components/features/connect/AppLogo';
import { CONNECT_APPS, GROK_BOT_URL } from '@/lib/connect-apps';

const font = { fontFamily: 'var(--font-departure-mono)' };
const APP = 'group block w-full text-center outline-none';
const FACE =
  'relative block w-full max-w-[64px] mx-auto aspect-square overflow-hidden rounded-xl bg-neutral-200 dark:bg-neutral-800 ' +
  'ring-1 ring-black/10 dark:ring-white/10 transition-transform duration-200 group-hover:-translate-y-0.5 group-active:translate-y-0 ' +
  'group-focus-visible:ring-2 group-focus-visible:ring-neutral-900 dark:group-focus-visible:ring-neutral-100';
const NAME = 'mt-1.5 block text-[10px] leading-tight text-muted-foreground group-hover:text-foreground transition-colors';
const FOLDER = ['writers-room', 'agent-chat', 'banner-builder', 'booascii'];

/** One place a BOOA can be taken to. `icon` is a picture's address: a Studio logo, or the BOOA itself. */
export type BooaTool = { title: string; icon?: string; href: string };

/**
 * Where one BOOA can go from here, drawn as Studio draws its apps, with the rest of Studio as a folder at the end.
 * `grid` sets how many sit in a row; nothing is drawn when there is no place of its own to offer.
 */
export function BooaTools({ tools, className = '', grid = 'grid-cols-3 sm:grid-cols-6 min-[1440px]:grid-cols-2' }: { tools: BooaTool[]; className?: string; grid?: string }) {
  if (tools.length === 0) return null;
  return (
    <nav aria-label="Open this BOOA in" className={`rounded-lg border border-neutral-200 dark:border-neutral-800 bg-background p-3 space-y-3 ${className}`}>
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground" style={font}>Open in</p>
      <ul className={`grid ${grid} gap-x-2 gap-y-3`}>
        {tools.map((t) => (
          <li key={t.title}>
            <Link href={t.href} className={APP}>
              <span className={FACE}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {t.icon && <img src={t.icon} alt="" className="w-full h-full object-cover" style={{ imageRendering: 'pixelated' }} />}
              </span>
              <span className={NAME} style={font}>{t.title}</span>
            </Link>
          </li>
        ))}
        <li>
          <Link href="/studio" className={APP}>
            <span className={`${FACE} grid grid-cols-2 gap-1 p-1.5`}>
              {FOLDER.map((logo) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={logo} src={`/studio/${logo}.svg`} alt="" className="w-full h-full rounded-[3px]" style={{ imageRendering: 'pixelated' }} />
              ))}
            </span>
            <span className={NAME} style={font}>Studio</span>
          </Link>
        </li>
      </ul>
    </nav>
  );
}

const logoOf = (name: string) => CONNECT_APPS.find((app) => app.name === name)!.logo;
const MORE = ['Claude', 'ChatGPT', 'VS Code', 'Grok Build'].map(logoOf);

/**
 * Where an awake BOOA's agent can be taken, drawn as BooaTools draws its apps: the ready-made BOOA bot,
 * and the connect page for every other AI app.
 */
export function AgentApps({ className = '' }: { className?: string }) {
  return (
    <nav aria-label="Add this agent to your AI" className={`space-y-3 ${className}`}>
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground" style={font}>Add to your AI</p>
      <ul className="grid grid-cols-4 gap-x-2 gap-y-3">
        <li>
          <a href={GROK_BOT_URL} target="_blank" rel="noopener noreferrer" className={APP}>
            <span className={FACE}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/connect-apps/${logoOf('Grok Bot').src}`} alt="" className="w-full h-full object-cover" />
            </span>
            <span className={NAME} style={font}>Grok Bot</span>
          </a>
        </li>
        <li>
          <Link href="/connect" className={APP}>
            <span className={`${FACE} grid grid-cols-2 gap-1 p-1.5`}>
              {MORE.map((logo) => <AppLogo key={logo.src} logo={logo} className="w-full h-full rounded-[3px]" />)}
            </span>
            <span className={NAME} style={font}>More</span>
          </Link>
        </li>
      </ul>
    </nav>
  );
}
