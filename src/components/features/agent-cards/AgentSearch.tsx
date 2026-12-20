'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Search, X } from 'lucide-react';
import {
  CARD_CHAINS, agentsUrl, cardPath, collectionFromQuery, collectionKey, allCollectionRows, hitsToCards, sortCollections, pageOfCards, searchUrl, toCollections, tokensToPage, tokensUrl,
  type AgentCard, type CardChain, type CardCollection, type CollectionSort, type TokenSort,
} from '@/lib/agent-cards';
import { useLiveArt } from '@/hooks/useLiveArt';

import logos from '@/lib/collection-logos.json';

const font = { fontFamily: 'var(--font-departure-mono)' };
const box = 'rounded-lg border border-neutral-200 dark:border-neutral-800';
const TOKEN = /^\d{1,78}$/;
// Collections whose own OpenSea logo is kept in public/collection-logos (fetched once); the rest show the explorer's picture
const LOGOS = new Set<string>(logos);
const logoOf = (c: CardCollection) => (LOGOS.has(collectionKey(c)) ? `/collection-logos/${c.chain}-${c.contract}.webp` : c.image);
const pick = 'h-8 px-2 rounded-md border border-neutral-200 dark:border-neutral-800 bg-background text-xs text-foreground';

/** Find an agent in any collection: by name, token number or address, or by opening a collection first. */
export function AgentSearch({ firstBound }: { firstBound: Record<string, number> }) {
  const [q, setQ] = useState('');
  const [collection, setCollection] = useState<CardCollection | null>(null);
  const [collections, setCollections] = useState<CardCollection[]>([]);
  const [results, setResults] = useState<AgentCard[]>([]);
  const [total, setTotal] = useState(0);
  // Rows read and rows there are in the open collection's list; not every row is an agent
  const [rows, setRows] = useState({ read: 0, total: 0 });
  const [order, setOrder] = useState<CollectionSort>('agents');
  const [chain, setChain] = useState<CardChain | 'all'>('all');
  const [sort, setSort] = useState<TokenSort>('token');
  const [state, setState] = useState<'idle' | 'loading' | 'done' | 'failed'>('idle');
  const more = useRef<AbortController | null>(null);
  const live = useLiveArt(results);

  useEffect(() => {
    const ctl = new AbortController();
    // A card's way back names its collection in the address
    const opened = collectionFromQuery(window.location.search.slice(1));
    if (opened) setCollection(opened);
    allCollectionRows((url) => fetch(url, { signal: ctl.signal }).then((r) => (r.ok ? r.json() : null)))
      .then((items) => setCollections(toCollections({ items }))).catch(() => {});
    return () => ctl.abort();
  }, []);

  useEffect(() => {
    const term = q.trim();
    if (!collection && term.length < 2) { setResults([]); setState('idle'); return; }
    const ctl = new AbortController();
    // Wait for a pause in typing; an older answer can never land over a newer one because it is aborted.
    const timer = setTimeout(async () => {
      setState('loading');
      try {
        const inCollection = collection && (!term || TOKEN.test(term));
        const res = await fetch(!inCollection ? searchUrl(term) : term ? agentsUrl(collection, term) : tokensUrl(collection, sort, 0), { signal: ctl.signal });
        if (!res.ok) throw new Error(String(res.status));
        const json = await res.json();
        const list = inCollection && !term ? tokensToPage(json) : null;
        const page = list ?? (inCollection ? pageOfCards(json) : null);
        setRows(list ? { read: list.read, total: list.total } : { read: 0, total: 0 });
        const found = page ? page.cards : hitsToCards(json);
        const shown = collection && !page ? found.filter((c) => c.contract === collection.contract && c.chain === collection.chain) : found;
        setResults(shown);
        setTotal(page ? page.total : shown.length);
        setState('done');
      } catch {
        if (!ctl.signal.aborted) { setResults([]); setState('failed'); }
      }
    }, 250);
    return () => { clearTimeout(timer); ctl.abort(); more.current?.abort(); };
  }, [q, collection, sort]);

  const showMore = async () => {
    if (!collection || state === 'loading') return;
    const ctl = new AbortController();
    more.current = ctl;
    setState('loading');
    try {
      const res = await fetch(tokensUrl(collection, sort, rows.read), { signal: ctl.signal });
      if (!res.ok) throw new Error(String(res.status));
      const page = tokensToPage(await res.json());
      setResults((old) => [...old, ...page.cards.filter((c) => !old.some((o) => o.tokenId === c.tokenId))]);
      // A page with no rows ends the list, whatever the total says
      setRows({ read: page.read ? rows.read + page.read : rows.total, total: rows.total });
      setState('done');
    } catch {
      if (!ctl.signal.aborted) setState('failed');
    }
  };

  const hasMore = rows.read < rows.total;
  // How many agents the open collection has, from the collection list when it is known there
  const agents = collection && (collections.find((c) => c.chain === collection.chain && c.contract === collection.contract)?.agents || collection.agents);

  const status = state === 'loading' ? 'Searching'
    : state === 'failed' ? 'Search is not answering right now. Try again in a moment.'
    : state === 'done' ? (results.length ? (hasMore ? `${results.length} of ${(agents || total).toLocaleString('en-US')} agents` : `${results.length} ${results.length === 1 ? 'agent' : 'agents'}`) : 'No agent found. Only NFTs registered as agents have a card.')
    : '';

  return (
    <div className="space-y-6" style={font}>
      <form role="search" onSubmit={(e) => e.preventDefault()} className="space-y-2">
        <label htmlFor="agent-search" className="block text-xs text-muted-foreground">
          {collection ? `Search in ${collection.name}` : 'Search every collection'}
        </label>
        <div className={`flex items-center gap-3 px-4 h-14 ${box} focus-within:border-neutral-900 dark:focus-within:border-neutral-100 transition-colors`}>
          <Search className="w-4 h-4 shrink-0 text-muted-foreground" aria-hidden />
          {collection && (
            <button type="button" onClick={() => { setCollection(null); setQ(''); }} aria-label={`Leave ${collection.name}`}
              className="shrink-0 inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-md bg-neutral-900 dark:bg-neutral-100 text-white dark:text-black">
              {collection.name} <X className="w-3 h-3" aria-hidden />
            </button>
          )}
          <input id="agent-search" type="search" value={q} onChange={(e) => setQ(e.target.value.slice(0, 80))} autoComplete="off" spellCheck={false}
            placeholder={collection ? 'Token number' : 'Name, token number or address'}
            className="flex-1 min-w-0 h-full bg-transparent outline-none text-base text-foreground placeholder:text-muted-foreground/60" />
        </div>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3 min-h-8">
        <p role="status" aria-live="polite" className="text-xs text-muted-foreground">{status}</p>
        {collection && !q.trim() && (
          <label className="flex items-center gap-2 text-xs text-muted-foreground">Sort
            <select value={sort} onChange={(e) => setSort(e.target.value as TokenSort)} className={pick}>
              <option value="token">Token number</option><option value="stars">Most stars</option><option value="name">Name</option>
            </select>
          </label>
        )}
      </div>

      {results.length > 0 && (
        <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {results.map((c) => (
            <li key={`${c.chain}:${c.contract}:${c.tokenId}`}>
              <Link href={cardPath(c)} className={`flex items-center gap-4 p-3 ${box} hover:border-neutral-400 dark:hover:border-neutral-600 transition-colors`}>
                <span className="relative w-16 h-16 shrink-0 rounded-md overflow-hidden bg-neutral-100 dark:bg-neutral-900">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {(live[`${c.chain}:${c.contract}:${c.tokenId}`] ?? c.image) && <img src={live[`${c.chain}:${c.contract}:${c.tokenId}`] ?? c.image!} alt="" loading="lazy" className="w-full h-full object-cover" style={{ imageRendering: 'pixelated' }} />}
                </span>
                <span className="min-w-0 flex-1 space-y-1">
                  <span className="block text-sm text-foreground truncate">{c.tokenName}</span>
                  <span className="block text-[11px] text-muted-foreground truncate">{[c.ownName, c.collection, CARD_CHAINS[c.chain].name].filter(Boolean).join(' · ')}</span>
                </span>
                {c.stars > 0 && <span className="shrink-0 text-xs text-[#b88400] dark:text-[#f5b800]">✦ {c.stars}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}

      {hasMore && results.length > 0 && (
        <button type="button" onClick={showMore} disabled={state === 'loading'}
          className="text-[11px] px-5 py-2.5 rounded-md border border-neutral-200 dark:border-neutral-800 text-foreground hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-40 transition-colors uppercase tracking-wider">
          Show more
        </button>
      )}

      {!collection && q.trim().length < 2 && collections.length > 0 && (
        <section aria-labelledby="agent-collections" className="space-y-3 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="agent-collections" className="text-xs text-muted-foreground">Or open a collection</h2>
            <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
              <label className="flex items-center gap-2">Chain
                <select value={chain} onChange={(e) => setChain(e.target.value as CardChain | 'all')} className={pick}>
                  <option value="all">All</option>
                  {Object.entries(CARD_CHAINS).map(([id, c]) => <option key={id} value={id}>{c.name}</option>)}
                </select>
              </label>
              <label className="flex items-center gap-2">Sort
                <select value={order} onChange={(e) => setOrder(e.target.value as CollectionSort)} className={pick}>
                  <option value="agents">Most agents</option><option value="recent">Just bound</option><option value="newest">Newest</option><option value="oldest">Oldest</option>
                </select>
              </label>
            </div>
          </div>
          <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
            {sortCollections(collections, order, firstBound).filter((c) => chain === 'all' || c.chain === chain).map((c) => (
              <li key={`${c.chain}:${c.contract}`}>
                <button type="button" onClick={() => { setCollection(c); setQ(''); }}
                  className={`w-full flex items-center gap-3 p-2.5 text-left ${box} hover:border-neutral-400 dark:hover:border-neutral-600 transition-colors`}>
                  <span className="w-10 h-10 shrink-0 rounded-md overflow-hidden bg-neutral-100 dark:bg-neutral-900">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {logoOf(c) && <img src={logoOf(c)!} alt="" loading="lazy" className="w-full h-full object-cover" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs text-foreground truncate">{c.name}</span>
                    <span className="block text-[10px] text-muted-foreground truncate">
                      {(order === 'newest' || order === 'oldest') && firstBound[collectionKey(c)]
                        ? `Since ${new Date(firstBound[collectionKey(c)] * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}`
                        : `${c.agents.toLocaleString('en-US')} agents`} · {CARD_CHAINS[c.chain].name}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
