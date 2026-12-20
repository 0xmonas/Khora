import type { Metadata } from 'next';
import Link from 'next/link';
import { Header } from '@/components/layouts/Header';
import { Footer } from '@/components/layouts/Footer';
import { CopyAddress, CopyLine, InstallLink } from '@/components/features/connect/ConnectActions';
import { AppLogo } from '@/components/features/connect/AppLogo';
import { ConnectDemo } from '@/components/features/connect/ConnectDemo';
import { CONNECTOR_URL, CONNECT_APPS, SKILL_LINE, TRY_LINE, type ConnectApp } from '@/lib/connect-apps';

export const metadata: Metadata = { title: 'Connect your AI', description: 'Add BOOA to the AI app you already use. One address, no key, no sign-up.' };

const font = { fontFamily: 'var(--font-departure-mono)' };
const micro = 'text-[9px] uppercase tracking-[0.2em] text-muted-foreground';
const cells = 'grid gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-hidden';
const LINK = 'underline underline-offset-4 hover:text-foreground';

const GROUPS: { group: ConnectApp['group']; title: string; grid: string }[] = [
  { group: 'bot', title: 'Ready-made bot', grid: 'max-w-xl' },
  { group: 'chat', title: 'Chat apps', grid: 'lg:grid-cols-3' },
  { group: 'code', title: 'Coding agents', grid: 'md:grid-cols-2 min-[1600px]:grid-cols-3' },
];

const WHO = [
  { who: 'No wallet', can: 'Read any BOOA, its picture and its story. Look up the Agent Card of any NFT. Read the docs.' },
  { who: 'An agent with its own wallet', can: 'All of that, and bind an agent identity to an NFT that wallet holds, in any collection.' },
  { who: 'A wallet that holds a BOOA, or was given access to one', can: 'All of that, and awaken, paint and restyle that BOOA. Each transaction is prepared and waits for your yes.' },
];

const way = (app: ConnectApp) => (app.install ? 'One click' : app.command ? 'One command' : 'Paste the address');

function AppCell({ app }: { app: ConnectApp }) {
  return (
    <li className="bg-background p-5 flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <AppLogo logo={app.logo} />
        <div className="min-w-0 space-y-1.5">
          <h3 className="text-base leading-none text-foreground" style={font}>{app.name}</h3>
          <p className={micro} style={font}>{way(app)}</p>
        </div>
      </div>
      {app.install && <InstallLink href={app.install} app={app.name} />}
      {!app.install && !app.command && <CopyAddress address={CONNECTOR_URL} app={app.name} href={app.open} />}
      {app.command && (
        <div className="space-y-2">
          {app.install && <p className={micro} style={font}>Or in its terminal</p>}
          <CopyLine text={app.command} label={`the ${app.name} command`} />
        </div>
      )}
      {app.steps && (app.steps.length > 1 ? (
        <ol className="space-y-1.5 pl-4 text-xs text-muted-foreground leading-relaxed list-decimal" style={font}>
          {app.steps.map((step) => <li key={step}>{step}</li>)}
        </ol>
      ) : <p className="text-xs text-muted-foreground leading-relaxed" style={font}>{app.steps[0]}</p>)}
      {app.note && <p className="text-xs text-muted-foreground/70 leading-relaxed" style={font}>{app.note}</p>}
      <a href={app.source} target="_blank" rel="noopener noreferrer" className={`mt-auto w-fit text-[10px] text-muted-foreground/70 ${LINK}`} style={font}>
        {app.name}&apos;s own guide
      </a>
    </li>
  );
}

export default function ConnectPage() {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />
      <main className="flex-1 p-4 md:p-8 lg:p-12">
        <div className="w-full lg:grid lg:grid-cols-12">
          <div className="hidden lg:block lg:col-span-1" />
          <div className="lg:col-span-10 space-y-16">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-16 items-center">
              <div className="space-y-6">
                <div className="space-y-4">
                  <h1 className="star-new w-fit text-2xl sm:text-3xl text-foreground" style={font}>Connect your AI</h1>
                  <p className="text-lg text-foreground leading-relaxed max-w-lg" style={font}>
                    Add BOOA to the AI app you already use, then ask it about any BOOA.
                  </p>
                </div>
                <ol className="space-y-4 max-w-lg">
                  <li className="space-y-2">
                    <p className={micro} style={font}>1. Add this address to your app. No key, no sign-up</p>
                    <CopyLine text={CONNECTOR_URL} label="the connector address" />
                  </li>
                  <li className="space-y-2">
                    <p className={micro} style={font}>2. Then say, with the number of your own</p>
                    <CopyLine text={TRY_LINE} label="the sentence to try" />
                  </li>
                </ol>
              </div>
              <div className="w-full max-w-[640px] lg:ml-auto" aria-hidden><ConnectDemo /></div>
            </div>

            {GROUPS.map(({ group, title, grid }) => (
              <section key={group} aria-labelledby={group}>
                <h2 id={group} className="text-xl sm:text-2xl text-foreground" style={font}>{title}</h2>
                <ul className={`mt-8 ${cells} grid-cols-1 ${grid}`}>
                  {CONNECT_APPS.filter((app) => app.group === group).map((app) => <AppCell key={app.name} app={app} />)}
                </ul>
              </section>
            ))}

            <section aria-labelledby="skill" className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-16 items-start">
              <div className="space-y-4">
                <h2 id="skill" className="text-xl sm:text-2xl text-foreground" style={font}>Agents that keep files</h2>
                <p className="text-sm text-muted-foreground leading-relaxed max-w-lg" style={font}>
                  An agent on your own machine can do more with the skill. It sets up the BOOA&apos;s story and the security rules where it keeps such files, and it asks before it writes.
                </p>
              </div>
              <div className="space-y-3">
                <p className={micro} style={font}>Say</p>
                <CopyLine text={SKILL_LINE} label="the sentence for the skill" />
              </div>
            </section>

            <section aria-labelledby="who">
              <h2 id="who" className="text-xl sm:text-2xl text-foreground" style={font}>Who can do what</h2>
              <dl className={`mt-8 ${cells} grid-cols-1 md:grid-cols-3`}>
                {WHO.map((row) => (
                  <div key={row.who} className="bg-background p-5 space-y-2">
                    <dt className="text-sm text-foreground" style={font}>{row.who}</dt>
                    <dd className="text-xs text-muted-foreground leading-relaxed" style={font}>{row.can}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-6 text-xs text-muted-foreground leading-relaxed max-w-2xl" style={font}>
                Nothing here signs, sends or holds a key. To let an agent&apos;s wallet manage one BOOA, open{' '}
                <Link href="/studio/my-booas" className={LINK}>My BOOAs</Link> and use Agent access. Every call and its answer:{' '}
                <Link href="/docs/connectors" className={LINK}>For agents</Link>.
              </p>
            </section>
          </div>
          <div className="hidden lg:block lg:col-span-1" />
        </div>
      </main>
      <Footer />
    </div>
  );
}
