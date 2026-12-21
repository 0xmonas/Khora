'use client';

import { useEffect, useState } from 'react';
import { ArrowUpRight, Check, Copy } from 'lucide-react';

const font = { fontFamily: 'var(--font-departure-mono)' };
const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 dark:focus-visible:ring-neutral-100';
const PRESS = 'transition-[transform,background-color,color] duration-150 active:scale-[0.96]';
// The site's main button, as the landing draws it
const ACTION =
  `flex w-full min-h-[40px] items-center justify-center gap-2 rounded-md px-5 py-2.5 text-[11px] uppercase tracking-wider ` +
  `bg-neutral-900 dark:bg-neutral-100 text-white dark:text-black hover:opacity-90 transition-[transform,opacity] duration-150 active:scale-[0.96] ` +
  `${FOCUS} focus-visible:ring-offset-2 ring-offset-background`;
// One mark gives way to the other in place
const MARK = 'absolute inset-0 transition-[opacity,transform,filter] duration-300 ease-[cubic-bezier(0.2,0,0,1)]';
const AWAY = 'opacity-0 scale-[0.25] blur-[4px]';

/** Copies a line and says so for a moment. The line stays on screen for when the browser refuses. */
export function useCopy(text: string) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = () => navigator.clipboard.writeText(text).then(() => setCopied(true), () => {});
  return { copied, copy };
}

/** The copy mark, turning into a tick while `done`. */
export function CopyMark({ done }: { done: boolean }) {
  return (
    <span className="relative block w-3.5 h-3.5 shrink-0" aria-hidden>
      <Copy className={`${MARK} w-3.5 h-3.5 ${done ? AWAY : ''}`} strokeWidth={1.5} />
      <Check className={`${MARK} w-3.5 h-3.5 ${done ? '' : AWAY}`} strokeWidth={1.5} />
    </span>
  );
}

/** A small copy button for an address or a link beside it: the mark turns into a tick and a "Copied" bubble
 *  rises over it for a moment, then leaves the way it came. */
export function CopyChip({ text, label }: { text: string; label: string }) {
  const { copied, copy } = useCopy(text);
  return (
    <button type="button" onClick={copy} aria-label={`Copy ${label}`} title={`Copy ${label}`}
      className={`relative inline-flex items-center justify-center w-6 h-6 shrink-0 rounded-md text-muted-foreground hover:text-foreground hover:bg-neutral-100 dark:hover:bg-neutral-900 ${FOCUS} ${PRESS}`}>
      <CopyMark done={copied} />
      {/* Always there, so it can leave as smoothly as it came */}
      <span aria-hidden className={`pointer-events-none absolute bottom-full left-1/2 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-md bg-neutral-900 dark:bg-neutral-100 px-2 py-1 text-[10px] normal-case tracking-normal text-white dark:text-black shadow-sm transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.2,0,0,1)] ${copied ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-1'}`} style={font}>Copied</span>
      <span aria-live="polite" className="sr-only">{copied ? 'Copied' : ''}</span>
    </button>
  );
}

/** One line to take away (an address, a command, a sentence to type) with a button that copies it. */
export function CopyLine({ text, label }: { text: string; label: string }) {
  const { copied, copy } = useCopy(text);
  return (
    <div className="flex items-stretch rounded-md border border-neutral-200 dark:border-neutral-800 overflow-hidden">
      <code className="flex-1 min-w-0 break-all px-3 py-2.5 text-xs leading-relaxed text-foreground bg-neutral-100 dark:bg-neutral-900" style={font}>{text}</code>
      <button
        type="button"
        onClick={copy}
        aria-label={`Copy ${label}`}
        className={`shrink-0 w-24 flex items-center justify-center gap-2 border-l border-neutral-200 dark:border-neutral-800 text-xs text-muted-foreground hover:text-foreground hover:bg-neutral-100 dark:hover:bg-neutral-900 ${PRESS} ${FOCUS} focus-visible:ring-inset`}
        style={font}
      >
        <CopyMark done={copied} />
        <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
      </button>
    </div>
  );
}

/** Copies the address and, when the app has a page for adding a connector, opens that page beside it. */
export function CopyAddress({ address, app, href }: { address: string; app: string; href?: string }) {
  const { copied, copy } = useCopy(address);
  const label = <span aria-live="polite">{copied ? `Copied. Paste it in ${app}` : href ? `Copy address, open ${app}` : 'Copy address'}</span>;
  if (!href) return <button type="button" onClick={copy} className={ACTION} style={font}><CopyMark done={copied} />{label}</button>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" onClick={copy} className={ACTION} style={font}>
      {label}
      <ArrowUpRight className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} aria-hidden />
    </a>
  );
}

/** Opens the app on its own "add this connector" screen. Only for apps that document such a link. */
export function InstallLink({ href, app }: { href: string; app: string }) {
  // A web address opens beside this page; an app's own link hands over to the app
  const web = href.startsWith('https:');
  return (
    <a href={href} target={web ? '_blank' : undefined} rel={web ? 'noopener noreferrer' : undefined} className={ACTION} style={font}>
      Add to {app}
      <ArrowUpRight className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} aria-hidden />
    </a>
  );
}
