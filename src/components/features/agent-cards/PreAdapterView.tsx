'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Search } from 'lucide-react';
import { formatDay, type CardCollection, type CollectionInfo } from '@/lib/agent-cards';
import { preAdapterPath, PRE_ADAPTER_CHAINS, type PreAdapterRecord } from '@/lib/pre-adapter';
import { CollectionBanner } from './CollectionBanner';

const box = 'rounded-lg border border-neutral-200 dark:border-neutral-800';
const pick = 'h-8 px-2 rounded-md border border-neutral-200 dark:border-neutral-800 bg-background text-xs text-foreground';
const PAGE = 48;

/** One chain's BOOA agents from before the adapter, oldest first, each leading to its own Agent Card. */
export function PreAdapterView({ chainId, collection, records, info, logo, onBack }: {
  chainId: number;
  collection: CardCollection;
  records: PreAdapterRecord[];
  info: CollectionInfo | undefined;
  logo: string | null;
  onBack: () => void;
}) {
  const [q, setQ] = useState('');
  const [order, setOrder] = useState<'oldest' | 'newest'>('oldest');
  const [shown, setShown] = useState(PAGE);
  const list = useMemo(() => {
    const term = q.trim();
    const found = /^\d{1,4}$/.test(term) ? records.filter(([id]) => String(id).startsWith(term)) : records;
    return order === 'oldest' ? found : [...found].reverse();
  }, [records, q, order]);
  const first = records.find(([, , at]) => at)?.[2] ?? undefined;
  const chain = PRE_ADAPTER_CHAINS[chainId];

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors">
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden /> All collections
        </button>
        <CollectionBanner collection={collection} logo={logo} info={info} firstAgent={first} />
        <p className="text-xs text-muted-foreground leading-relaxed max-w-2xl">
          Registered with ERC-8004 on {chain} before Adapter8004. Each agent names its BOOA but belongs to a wallet, so it does not follow the NFT.
        </p>
      </div>

      <div className="space-y-2">
        <label htmlFor="pre-adapter-search" className="block text-xs text-muted-foreground">Search in {collection.name}</label>
        <div className={`flex items-center gap-3 px-4 h-14 ${box} focus-within:border-neutral-900 dark:focus-within:border-neutral-100 transition-colors`}>
          <Search className="w-4 h-4 shrink-0 text-muted-foreground" aria-hidden />
          <input id="pre-adapter-search" type="search" inputMode="numeric" value={q} onChange={(e) => { setQ(e.target.value.slice(0, 4)); setShown(PAGE); }}
            autoComplete="off" placeholder="BOOA number" className="flex-1 min-w-0 h-full bg-transparent outline-none text-base text-foreground placeholder:text-muted-foreground/60" />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 min-h-8">
        <p role="status" aria-live="polite" className="text-xs text-muted-foreground">
          {list.length ? `${Math.min(shown, list.length).toLocaleString('en-US')} of ${list.length.toLocaleString('en-US')} agents` : 'No agent found.'}
        </p>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">Sort
          <select value={order} onChange={(e) => { setOrder(e.target.value as 'oldest' | 'newest'); setShown(PAGE); }} className={pick}>
            <option value="oldest">Oldest registered</option><option value="newest">Newest registered</option>
          </select>
        </label>
      </div>

      {list.length > 0 && (
        <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {list.slice(0, shown).map(([id, agentId, at]) => (
            <li key={id}>
              <Link href={preAdapterPath(chainId, id)} className={`flex items-center gap-4 p-3 ${box} hover:border-neutral-400 dark:hover:border-neutral-600 transition-colors`}>
                <span className="w-16 h-16 shrink-0 rounded-md overflow-hidden bg-neutral-100 dark:bg-neutral-900">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/booa-image/${id}`} alt="" loading="lazy" className="w-full h-full object-cover" style={{ imageRendering: 'pixelated' }} />
                </span>
                <span className="min-w-0 flex-1 space-y-1">
                  <span className="block text-sm text-foreground truncate">BOOA #{id}</span>
                  <span className="block text-[11px] text-muted-foreground truncate">Agent #{agentId} · {chain} · Not bound</span>
                  {at && <span className="block text-[11px] text-muted-foreground/70 truncate">Registered {formatDay(at)}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {shown < list.length && (
        <button type="button" onClick={() => setShown((n) => n + PAGE)}
          className="text-[11px] px-5 py-2.5 rounded-md border border-neutral-200 dark:border-neutral-800 text-foreground hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors uppercase tracking-wider">
          Show more
        </button>
      )}
    </div>
  );
}
