'use client';

import { useState } from 'react';
import { ExternalLink, Globe } from 'lucide-react';
import { Dialog, DialogClose, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { formatDay, fullBanner, type CardCollection, type CollectionInfo } from '@/lib/agent-cards';
import { DiscordIcon, XIcon } from '@/components/ui/SocialIcons';
import { CopyMark, useCopy } from '@/components/features/connect/ConnectActions';

const font = { fontFamily: 'var(--font-departure-mono)' };
export const OPENSEA_MARK = { WebkitMask: 'url(/openseatransparent.svg) center / contain no-repeat', mask: 'url(/openseatransparent.svg) center / contain no-repeat' };
// Our own site needs no warning
const ours = (href: string) => URL.canParse(href) && /(^|\.)booa\.app$/.test(new URL(href).hostname);
const icon = 'inline-flex items-center justify-center w-8 h-8 rounded-md text-muted-foreground hover:text-foreground hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors';

/** The open collection as OpenSea shows it: its banner, its name, its dates and its links. Without an
 *  OpenSea page it is the name and the first agent's day. */
export function CollectionBanner({ collection, logo, info, firstAgent }: {
  collection: Pick<CardCollection, 'name' | 'contract'>;
  logo: string | null;
  info: CollectionInfo | undefined;
  firstAgent: number | undefined;
}) {
  // A collection's own website is not a site we know, so leaving for it is asked first
  const [leaving, setLeaving] = useState<string | null>(null);
  const { copied, copy } = useCopy(collection.contract);
  const dates = [info?.created ? `Created ${formatDay(info.created)}` : null, firstAgent ? `First agent ${formatDay(firstAgent)}` : null].filter(Boolean).join(' · ');
  const banner = fullBanner(info?.banner ?? null);
  const links = info ? [
    { label: 'X', href: info.links.x, mark: <XIcon size={15} /> },
    { label: 'Website', href: info.links.web, mark: <Globe className="w-4 h-4" strokeWidth={1.5} /> },
    { label: 'Discord', href: info.links.discord, mark: <DiscordIcon size={16} /> },
    // The mark as a mask, so it takes the same colour as the others
    { label: 'OpenSea', href: info.links.opensea, mark: <span className="block w-[15px] h-[15px] bg-current" style={OPENSEA_MARK} /> },
  ].filter((l) => l.href) : [];

  return (
    <section aria-label={collection.name} className="rounded-lg border border-neutral-200 dark:border-neutral-800 overflow-hidden">
      {banner && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={banner} alt="" className="block w-full aspect-[4/1] max-h-64 object-cover bg-neutral-100 dark:bg-neutral-900" />
      )}
      <div className="flex flex-wrap items-center gap-4 p-4">
        <span className="w-14 h-14 shrink-0 rounded-md overflow-hidden bg-neutral-100 dark:bg-neutral-900 ring-1 ring-black/10 dark:ring-white/10">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {logo && <img src={logo} alt="" className="w-full h-full object-cover" />}
        </span>
        <div className="min-w-[12rem] flex-1 space-y-1">
          <h2 className="text-base text-foreground truncate">{collection.name}</h2>
          {dates && <p className="text-[11px] text-muted-foreground">{dates}</p>}
          <button type="button" onClick={copy} title={collection.contract} aria-label={`Copy contract address ${collection.contract}`}
            className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground hover:text-foreground transition-colors">
            <span className="tabular-nums">{collection.contract.slice(0, 6)}…{collection.contract.slice(-4)}</span>
            <CopyMark done={copied} />
            <span aria-live="polite" className="sr-only">{copied ? 'Copied' : ''}</span>
          </button>
        </div>
        {links.length > 0 && (
          <nav aria-label={`${collection.name} elsewhere`} className="flex items-center gap-1">
            {links.map((l) => (l.label === 'Website' && !ours(l.href!)
              ? <button key={l.label} type="button" onClick={() => setLeaving(l.href)} aria-label={l.label} title={l.label} className={icon}>{l.mark}</button>
              : <a key={l.label} href={l.href!} target="_blank" rel="noopener noreferrer" aria-label={l.label} title={l.label} className={icon}>{l.mark}</a>
            ))}
          </nav>
        )}
      </div>
      <Dialog open={!!leaving} onOpenChange={(open) => { if (!open) setLeaving(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle style={font}>Leaving BOOA</DialogTitle>
            <DialogClose className="text-muted-foreground hover:text-foreground" />
          </DialogHeader>
          <div className="p-4 space-y-4">
            <p className="text-xs text-muted-foreground leading-relaxed" style={font}>
              You are about to visit the website {collection.name} lists on its OpenSea page. BOOA does not run or check this site.
            </p>
            <div className="space-y-2 text-[10px]" style={font}>
              <div className="flex justify-between gap-4 py-1 border-b border-neutral-100 dark:border-neutral-800">
                <span className="text-muted-foreground">Collection</span>
                <span className="text-foreground">{collection.name}</span>
              </div>
              <div className="flex justify-between gap-4 py-1">
                <span className="text-muted-foreground">URL</span>
                <span className="text-foreground break-all text-right">{leaving?.replace('https://', '')}</span>
              </div>
            </div>
            <p className="text-[9px] text-muted-foreground/40" style={font}>
              Please do your own research before connecting your wallet or sharing any data.
            </p>
            <div className="flex gap-2 pt-2">
              <button type="button" onClick={() => setLeaving(null)}
                className="flex-1 h-9 rounded-md border border-neutral-200 dark:border-neutral-800 text-[10px] uppercase hover:bg-foreground/5 transition-colors" style={font}>
                Go Back
              </button>
              {leaving && (
                <a href={leaving} target="_blank" rel="noopener noreferrer" onClick={() => setLeaving(null)}
                  className="flex-1 h-9 flex items-center justify-center gap-1.5 rounded-md bg-neutral-900 dark:bg-neutral-100 text-white dark:text-black text-[10px] uppercase hover:opacity-90 transition-opacity" style={font}>
                  Continue <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
