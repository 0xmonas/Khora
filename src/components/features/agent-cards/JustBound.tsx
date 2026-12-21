'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { cardPath, itemsToCards, latestUrl, timeAgo, type AgentCard } from '@/lib/agent-cards';

const TURN_MS = 4000;
const REFRESH_MS = 60_000;

/** The stats strip's live cell: the latest bindings in any collection, one at a time with its picture,
 *  turning over like a clock. Read from the explorer once a minute while the tab is in view. */
export function JustBound({ className = '' }: { className?: string }) {
  const [list, setList] = useState<AgentCard[]>([]);
  const [i, setI] = useState(0);
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));

  useEffect(() => {
    let ctl: AbortController | null = null;
    const load = () => {
      if (document.hidden) return;
      ctl?.abort();
      ctl = new AbortController();
      fetch(latestUrl(8), { signal: ctl.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((json) => {
          const found = itemsToCards(json).filter((c) => c.boundAt);
          if (found.length) { setList(found); setNow(Math.floor(Date.now() / 1000)); }
        })
        .catch(() => {});
    };
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => { clearInterval(timer); ctl?.abort(); };
  }, []);

  useEffect(() => {
    if (list.length < 2) return;
    const timer = setInterval(() => { setI((n) => (n + 1) % list.length); setNow(Math.floor(Date.now() / 1000)); }, TURN_MS);
    return () => clearInterval(timer);
  }, [list.length]);

  const card = list[i % Math.max(1, list.length)];
  return (
    <div className={`flex flex-col bg-background p-4 md:p-5 ${className}`}>
      <dt className="order-2 mt-1 flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted-foreground">
        <span className="w-1.5 h-1.5 rounded-full bg-green-500" aria-hidden /> Just bound
      </dt>
      <dd className="min-h-[40px] overflow-hidden">
        {card?.boundAt ? (
          <Link key={`${card.chain}:${card.contract}:${card.tokenId}`} href={cardPath(card)} className="tick-in flex w-full items-center gap-3 hover:opacity-80 transition-opacity">
            <span className="w-10 h-10 shrink-0 rounded-md overflow-hidden bg-neutral-100 dark:bg-neutral-900 ring-1 ring-black/10 dark:ring-white/10">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {card.image && <img src={card.image} alt="" className="w-full h-full object-cover" style={{ imageRendering: 'pixelated' }} />}
            </span>
            <span className="min-w-0">
              <span className="block text-sm text-foreground truncate">{card.tokenName}</span>
              <span className="block text-[11px] text-muted-foreground truncate">{card.collection} · {timeAgo(card.boundAt, now) === 'now' ? 'just now' : `${timeAgo(card.boundAt, now)} ago`}</span>
            </span>
          </Link>
        ) : <span className="text-xl sm:text-2xl text-foreground">—</span>}
      </dd>
    </div>
  );
}
