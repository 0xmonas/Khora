'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Info, Search } from 'lucide-react';
import {
  CARD_CHAINS, agentsUrl, cardPath, collectionFromQuery, boundPage, orderFor, collectionKey, collectionStats, formatMonth, hitsToCards, sortCollections, pageOfCards, searchUrl, tokensToPage, tokensUrl,
  type AgentCard, type CardChain, type CardCollection, type CollectionInfo, type CollectionSort, type TokenSort,
} from '@/lib/agent-cards';
import { useLiveArt } from '@/hooks/useLiveArt';
import { CollectionBanner } from './CollectionBanner';
import { JustBound } from './JustBound';
import { PreAdapterView } from './PreAdapterView';
import { PRE_ADAPTER_CHAINS, type PreAdapter } from '@/lib/pre-adapter';
import { BOOA_ETH_ADDRESS } from '@/lib/contracts/booa-eth';

import logos from '@/lib/collection-logos.json';

const font = { fontFamily: 'var(--font-departure-mono)' };
const box = 'rounded-lg border border-neutral-200 dark:border-neutral-800';
const TOKEN = /^\d{1,78}$/;
// Collections whose own OpenSea logo is kept in public/collection-logos (fetched once); the rest show the explorer's picture
const LOGOS = new Set<string>(logos);
const logoOf = (c: CardCollection) => (LOGOS.has(collectionKey(c)) ? `/collection-logos/${c.chain}-${c.contract}.webp` : c.image);
const pick = 'h-8 px-2 rounded-md border border-neutral-200 dark:border-neutral-800 bg-background text-xs text-foreground';

/** How the collection list can be ordered. A collection's own age and its agents' age are not the same:
 *  one goes by the day the NFT collection was made (OpenSea), the other by the day its first agent was bound. */
const ORDERS = [
  ['agents', 'Most agents'], ['recent', 'Just bound'],
  ['made-new', 'Newest collection'], ['made-old', 'Oldest collection'],
  ['agent-new', 'Newest agents'], ['agent-old', 'Oldest agents'],
] as const;
type ListOrder = (typeof ORDERS)[number][0];

/** A collection as the collection list has it, when it is there: one opened from a card's link knows only its name. */
const inList = (list: CardCollection[], c: CardCollection) => list.find((x) => collectionKey(x) === collectionKey(c)) ?? c;

/** One page of an open collection, `read` rows in, in the order asked for; `known` is its agent count, 0
 *  when not known. */
async function listPage(c: CardCollection, order: TokenSort, read: number, known: number, signal: AbortSignal) {
  const get = async (url: string) => {
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(String(res.status));
    return res.json();
  };
  if (order !== 'newest' && order !== 'oldest') {
    const page = tokensToPage(await get(tokensUrl(c, order, read)));
    // A page with no rows ends the list, whatever the total says
    return { cards: page.cards, read: page.read ? read + page.read : page.total, total: page.total };
  }
  const total = known || pageOfCards(await get(agentsUrl(c, undefined, 0))).total;
  const { url, take } = boundPage(c, order, read, total);
  const cards = pageOfCards(await get(url)).cards.slice(0, take);
  return { cards: order === 'oldest' ? cards.reverse() : cards, read: cards.length ? read + take : total, total };
}

/** Find an agent in any collection: by name, token number or address, or by opening a collection first. */
const PRE_ADAPTER_NOTE = 'BOOA agents registered with ERC-8004 before Adapter8004. Each names its BOOA but belongs to a wallet, so it does not follow the NFT.';
const BOOA = { chain: 'mainnet' as const, contract: BOOA_ETH_ADDRESS.toLowerCase() };

export function AgentSearch({ collections, firstBound, info, stats, preAdapter }: {
  collections: CardCollection[];
  firstBound: Record<string, number>;
  info: Record<string, CollectionInfo>;
  stats: ReturnType<typeof collectionStats>;
  preAdapter: PreAdapter;
}) {
  const [q, setQ] = useState('');
  const [collection, setCollection] = useState<CardCollection | null>(null);
  const [results, setResults] = useState<AgentCard[]>([]);
  const [total, setTotal] = useState(0);
  // Rows read and rows there are in the open collection's list; not every row is an agent
  const [rows, setRows] = useState({ read: 0, total: 0 });
  const [order, setOrder] = useState<ListOrder>('agents');
  const [chain, setChain] = useState<CardChain | 'all'>('all');
  const [sort, setSort] = useState<TokenSort>('token');
  const [state, setState] = useState<'idle' | 'loading' | 'done' | 'failed'>('idle');
  const more = useRef<AbortController | null>(null);
  const live = useLiveArt(results);
  // BOOA's own filter: its agents from before the adapter, one collection per chain they were registered on
  const [pre, setPre] = useState(false);
  const [preOpen, setPreOpen] = useState<number | null>(null);
  const preCollections = Object.entries(preAdapter).filter(([, list]) => list.length).map(([chainId, list]) => ({
    chainId: Number(chainId), records: list, first: list.find(([, , at]) => at)?.[2] ?? null,
    collection: { ...BOOA, name: `BOOA · ${PRE_ADAPTER_CHAINS[Number(chainId)]}`, image: null, agents: list.length } as CardCollection,
  })).sort((a, b) => (a.first ?? Infinity) - (b.first ?? Infinity));

  // The day each collection was made, from its OpenSea page
  const made = useMemo(() => {
    const out: Record<string, number> = {};
    for (const c of collections) { const day = info[collectionKey(c)]?.created; if (day) out[collectionKey(c)] = day; }
    return out;
  }, [collections, info]);
  const byAgents = order === 'agent-new' || order === 'agent-old';
  const listSort: CollectionSort = order === 'agents' || order === 'recent' ? order : order.endsWith('new') ? 'newest' : 'oldest';

  useEffect(() => {
    // A card's way back names its collection in the address
    const opened = collectionFromQuery(window.location.search.slice(1));
    if (opened) setCollection(opened);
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
        if (inCollection && !term) {
          const open = inList(collections, collection);
          const list = await listPage(open, orderFor(open, sort), 0, open.agents, ctl.signal);
          setRows({ read: list.read, total: list.total });
          setResults(list.cards);
          setTotal(list.total);
          setState('done');
          return;
        }
        const res = await fetch(!inCollection ? searchUrl(term) : agentsUrl(collection, term), { signal: ctl.signal });
        if (!res.ok) throw new Error(String(res.status));
        const json = await res.json();
        const page = inCollection ? pageOfCards(json) : null;
        setRows({ read: 0, total: 0 });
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
  }, [q, collection, sort, collections]);

  const showMore = async () => {
    if (!collection || state === 'loading') return;
    const ctl = new AbortController();
    more.current = ctl;
    setState('loading');
    try {
      const open = inList(collections, collection);
      const page = await listPage(open, orderFor(open, sort), rows.read, open.agents, ctl.signal);
      setResults((old) => [...old, ...page.cards.filter((c) => !old.some((o) => o.tokenId === c.tokenId))]);
      setRows({ read: page.read, total: rows.total });
      setState('done');
    } catch {
      if (!ctl.signal.aborted) setState('failed');
    }
  };

  const hasMore = rows.read < rows.total;
  const open = collection && inList(collections, collection);
  const agents = open && open.agents;

  const status = state === 'loading' ? 'Searching'
    : state === 'failed' ? 'Search is not answering right now. Try again in a moment.'
    : state === 'done' ? (results.length ? (hasMore ? `${results.length} of ${(agents || total).toLocaleString('en-US')} agents` : `${results.length} ${results.length === 1 ? 'agent' : 'agents'}`) : 'No agent found. Only NFTs registered as agents have a card.')
    : '';

  const openPre = preCollections.find((c) => c.chainId === preOpen);
  if (openPre) {
    return (
      <div style={font}>
        <PreAdapterView chainId={openPre.chainId} collection={openPre.collection} records={openPre.records} info={info[collectionKey(BOOA)]} logo={logoOf(openPre.collection)} onBack={() => setPreOpen(null)} />
      </div>
    );
  }

  return (
    <div className="space-y-6" style={font}>
      {collection ? (
        <div className="space-y-3">
          <button type="button" onClick={() => { setCollection(null); setQ(''); }}
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden /> All collections
          </button>
          <CollectionBanner
            collection={collections.find((c) => collectionKey(c) === collectionKey(collection)) ?? collection}
            logo={logoOf(collections.find((c) => collectionKey(c) === collectionKey(collection)) ?? collection)}
            info={info[collectionKey(collection)]}
            firstAgent={firstBound[collectionKey(collection)]}
          />
        </div>
      ) : stats.collections > 0 && (
        <dl className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-hidden">
          {([['Collections', stats.collections, ''], ['Agents', stats.agents, ''], ['Chains', stats.chains, ''], ['New this week', stats.thisWeek, stats.weekComplete ? '' : '+']] as const).map(([label, n, more]) => (
            <div key={label} className="flex flex-col bg-background p-4 md:p-5">
              <dt className="order-2 mt-1 text-[10px] uppercase tracking-wider text-muted-foreground">{label}</dt>
              <dd className="text-xl sm:text-2xl text-foreground tabular-nums">{n.toLocaleString('en-US')}{more}</dd>
            </div>
          ))}
          <JustBound className="col-span-2 sm:col-span-4 lg:col-span-2" />
        </dl>
      )}

      <form role="search" onSubmit={(e) => e.preventDefault()} className="space-y-2">
        <label htmlFor="agent-search" className="block text-xs text-muted-foreground">
          {collection ? `Search in ${collection.name}` : 'Search every collection'}
        </label>
        <div className={`flex items-center gap-3 px-4 h-14 ${box} focus-within:border-neutral-900 dark:focus-within:border-neutral-100 transition-colors`}>
          <Search className="w-4 h-4 shrink-0 text-muted-foreground" aria-hidden />
          <input id="agent-search" type="search" value={q} onChange={(e) => setQ(e.target.value.slice(0, 80))} autoComplete="off" spellCheck={false}
            placeholder={collection ? 'Token number' : 'Name, token number or address'}
            className="flex-1 min-w-0 h-full bg-transparent outline-none text-base text-foreground placeholder:text-muted-foreground/60" />
        </div>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3 min-h-8">
        <p role="status" aria-live="polite" className="text-xs text-muted-foreground">{status}</p>
        {collection && !q.trim() && (
          <label className="flex items-center gap-2 text-xs text-muted-foreground">Sort
            <select value={open ? orderFor(open, sort) : sort} onChange={(e) => setSort(e.target.value as TokenSort)} className={pick}>
              {!open?.noTokenList && <option value="token">Token number</option>}
              <option value="newest">Newest bound</option><option value="oldest">Oldest bound</option>
              {!open?.noTokenList && <><option value="stars">Most stars</option><option value="name">Name</option></>}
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
              {preCollections.length > 0 && (
                <button type="button" aria-pressed={pre} onClick={() => setPre((v) => !v)} title={PRE_ADAPTER_NOTE}
                  className={`h-8 px-2.5 inline-flex items-center gap-1.5 rounded-md border text-xs transition-colors ${pre ? 'bg-neutral-900 dark:bg-neutral-100 text-white dark:text-black border-transparent' : 'border-neutral-200 dark:border-neutral-800 text-foreground hover:bg-neutral-100 dark:hover:bg-neutral-900'}`}>
                  Not bound <Info className="w-3.5 h-3.5 opacity-70" aria-hidden />
                </button>
              )}
              {!pre && <>
              <label className="flex items-center gap-2">Chain
                <select value={chain} onChange={(e) => setChain(e.target.value as CardChain | 'all')} className={pick}>
                  <option value="all">All</option>
                  {Object.entries(CARD_CHAINS).map(([id, c]) => <option key={id} value={id}>{c.name}</option>)}
                </select>
              </label>
              <label className="flex items-center gap-2">Sort
                <select value={order} onChange={(e) => setOrder(e.target.value as ListOrder)} className={pick}>
                  {ORDERS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              </>}
            </div>
          </div>
          {pre && <p className="text-xs text-muted-foreground leading-relaxed max-w-2xl">{PRE_ADAPTER_NOTE}</p>}
          <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-3">
            {pre && preCollections.map((c) => (
              <li key={c.chainId}>
                <button type="button" onClick={() => setPreOpen(c.chainId)}
                  className={`w-full flex items-center gap-3 p-2.5 text-left ${box} hover:border-neutral-400 dark:hover:border-neutral-600 transition-colors`}>
                  <span className="w-10 h-10 shrink-0 rounded-md overflow-hidden bg-neutral-100 dark:bg-neutral-900">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {logoOf(c.collection) && <img src={logoOf(c.collection)!} alt="" loading="lazy" className="w-full h-full object-cover" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs text-foreground truncate">{c.collection.name}</span>
                    <span className="block text-[10px] text-muted-foreground truncate">{c.records.length.toLocaleString('en-US')} agents · Not bound</span>
                    {c.first && <span className="block text-[10px] text-muted-foreground/70 truncate">First agent {formatMonth(c.first)}</span>}
                  </span>
                </button>
              </li>
            ))}
            {!pre && sortCollections(collections, listSort, byAgents ? firstBound : made).filter((c) => chain === 'all' || c.chain === chain).map((c) => (
              <li key={`${c.chain}:${c.contract}`}>
                <button type="button" onClick={() => { setCollection(c); setQ(''); }}
                  className={`w-full flex items-center gap-3 p-2.5 text-left ${box} hover:border-neutral-400 dark:hover:border-neutral-600 transition-colors`}>
                  <span className="w-10 h-10 shrink-0 rounded-md overflow-hidden bg-neutral-100 dark:bg-neutral-900">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {logoOf(c) && <img src={logoOf(c)!} alt="" loading="lazy" className="w-full h-full object-cover" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs text-foreground truncate">{c.name}</span>
                    <span className="block text-[10px] text-muted-foreground truncate">{c.agents.toLocaleString('en-US')} agents · {CARD_CHAINS[c.chain].name}</span>
                    {/* The day the order goes by: the first agent's when ordered by agents, else the collection's */}
                    {byAgents ? firstBound[collectionKey(c)] && (
                      <span className="block text-[10px] text-muted-foreground/70 truncate">First agent {formatMonth(firstBound[collectionKey(c)])}</span>
                    ) : made[collectionKey(c)] && (
                      <span className="block text-[10px] text-muted-foreground/70 truncate">Created {formatMonth(made[collectionKey(c)])}</span>
                    )}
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
