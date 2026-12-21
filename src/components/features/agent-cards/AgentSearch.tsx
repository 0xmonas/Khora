'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Info } from 'lucide-react';
import {
  CARD_CHAINS, agentsUrl, cardPath, timeAgo, collectionFromQuery, collectionLogo, boundPage, orderFor, collectionKey, collectionStats, formatMonth, hitsToCards, sortCollections, pageOfCards, searchUrl, tokensToPage, tokensUrl,
  type AgentCard, type CardChain, type CardCollection, type CollectionInfo, type CollectionSort, type TokenSort,
} from '@/lib/agent-cards';
import { useLiveArt } from '@/hooks/useLiveArt';
import { CollectionBanner, OPENSEA_MARK } from './CollectionBanner';
import { awakeShare, type CollectionCount } from '@/lib/agent-index';
import { CollectionFace, Picker, RowFace, SearchField, rowClass, tileClass } from './ListParts';
import { JustBound } from './JustBound';
import { PreAdapterView } from './PreAdapterView';
import { PRE_ADAPTER_CHAINS, type PreAdapter } from '@/lib/pre-adapter';
import { BOOA_ETH_ADDRESS } from '@/lib/contracts/booa-eth';


const font = { fontFamily: 'var(--font-departure-mono)' };
const TOKEN = /^\d{1,78}$/;
// The rest show the explorer's picture
const logoOf = (c: CardCollection) => collectionLogo(c, c.image);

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

/** What an open collection shows over its list, from the index and OpenSea (`/api/collection-stats`). */
interface OpenStats {
  awake: number; supply: number | null; share: string | null;
  /** Null when the token list could not be read: never shown as none. */
  accounts: string[] | null; indexedAt: number; accountsAt: number;
  market: { floor: { price: number; currency: string } | null; at: number; opensea: string; listed: { tokenId: string; price: string; currency: string }[] | null } | null;
}
type Show = 'all' | 'listed' | 'accounts';
// Cards read one token at a time from the explorer, so a filtered list comes in small pages
const PICKED_PAGE = 24;
async function pickedCards(c: CardCollection, ids: string[], signal: AbortSignal): Promise<AgentCard[]> {
  const found = await Promise.all(ids.map(async (id) => {
    const res = await fetch(agentsUrl(c, id), { signal });
    if (!res.ok) throw new Error(String(res.status));
    return pageOfCards(await res.json()).cards[0] ?? null;
  }));
  return found.filter((x): x is AgentCard => !!x);
}
const ACCOUNTS_NOTE = 'Agents whose NFT has its own account (ERC-6551) opened on chain, as Tokenbound opens it. Checked every ten minutes.';
/** "2,823 awake · 41.34%" for a tile (the supply is in the open collection), the count alone without one. */
const awakeLine = (awake: number, supply: number | null) => {
  const share = awakeShare(awake, supply);
  return `${awake.toLocaleString('en-US')} awake${share ? ` · ${share}` : ''}`;
};
const n = (x: number) => x.toLocaleString('en-US');
/** "13m ago", or "just now". */
const ago = (unix: number) => { const t = timeAgo(unix, Math.floor(Date.now() / 1000)); return t === 'now' ? 'just now' : `${t} ago`; };

/** Find an agent in any collection: by name, token number or address, or by opening a collection first. */
const PRE_ADAPTER_NOTE = 'BOOA agents registered with ERC-8004 before Adapter8004. Each names its BOOA but belongs to a wallet, so it does not follow the NFT.';
const BOOA = { chain: 'mainnet' as const, contract: BOOA_ETH_ADDRESS.toLowerCase() };

export function AgentSearch({ collections, firstBound, info, stats, preAdapter, counts }: {
  collections: CardCollection[];
  /** The index by collection: awake, living supply, opened NFT accounts. */
  counts: Record<string, CollectionCount>;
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
  const [show, setShow] = useState<Show>('all');
  // undefined while it is read, null when the collection has none
  const [openStats, setOpenStats] = useState<OpenStats | null | undefined>(undefined);
  // The main list's own filter: only collections whose agents have opened NFT accounts
  const [withAccounts, setWithAccounts] = useState(false);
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
    setOpenStats(undefined);
    if (!collection) return;
    const ctl = new AbortController();
    fetch(`/api/collection-stats?chain=${collection.chain}&contract=${collection.contract}`, { signal: ctl.signal })
      .then((res) => (res.ok ? res.json() : null)).then((json) => { if (!ctl.signal.aborted) setOpenStats(json); }, () => { if (!ctl.signal.aborted) setOpenStats(null); });
    return () => ctl.abort();
  }, [collection]);
  // A filter whose list could not be read goes back to every agent, and the page says why
  const unread = openStats === null || (show === 'listed' && !openStats?.market?.listed) || (show === 'accounts' && openStats?.accounts === null);
  useEffect(() => { if (openStats !== undefined && unread && show !== 'all') setShow('all'); }, [openStats, unread, show]);
  // The tokens a filter shows, in its order: listed ones cheapest first, those with an account by number
  const picked = show === 'all' || openStats === undefined ? null : show === 'listed' ? openStats?.market?.listed?.map((l) => l.tokenId) ?? null : openStats?.accounts ?? null;
  // The list reloads when the tokens it shows change, not each time the counts arrive
  const pickedKey = show === 'all' ? '' : picked ? picked.join(',') : 'waiting';
  const price = useMemo(() => new Map((openStats?.market?.listed ?? []).map((l) => [l.tokenId, l])), [openStats]);

  useEffect(() => {
    const term = q.trim();
    if (!collection && term.length < 2) { setResults([]); setState('idle'); return; }
    const ctl = new AbortController();
    // Wait for a pause in typing; an older answer can never land over a newer one because it is aborted.
    const timer = setTimeout(async () => {
      setState('loading');
      try {
        const inCollection = collection && (!term || TOKEN.test(term));
        if (inCollection && !term && show !== 'all') {
          if (!picked) { setResults([]); setState('loading'); return; }
          const cards = await pickedCards(collection, picked.slice(0, PICKED_PAGE), ctl.signal);
          setRows({ read: Math.min(PICKED_PAGE, picked.length), total: picked.length });
          setResults(cards);
          setTotal(picked.length);
          setState('done');
          return;
        }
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
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `picked` is read through its key
  }, [q, collection, sort, collections, show, pickedKey]);

  const showMore = async () => {
    if (!collection || state === 'loading') return;
    const ctl = new AbortController();
    more.current = ctl;
    setState('loading');
    try {
      if (show !== 'all' && picked) {
        const cards = await pickedCards(collection, picked.slice(rows.read, rows.read + PICKED_PAGE), ctl.signal);
        setResults((old) => [...old, ...cards.filter((c) => !old.some((o) => o.tokenId === c.tokenId))]);
        setRows({ read: Math.min(rows.read + PICKED_PAGE, picked.length), total: rows.total });
        setState('done');
        return;
      }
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
    : state === 'done' ? (results.length ? (hasMore ? `${results.length} of ${(show !== 'all' ? total : agents || total).toLocaleString('en-US')} agents` : `${results.length} ${results.length === 1 ? 'agent' : 'agents'}`)
      : show === 'listed' ? `None of its agents is among the 1,000 cheapest listings${openStats?.market ? `, read ${ago(openStats.market.at)}` : ''}.` : show === 'accounts' ? 'No agent here had an opened NFT account at the last read.' : 'No agent found. Only NFTs registered as agents have a card.')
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
          <button type="button" onClick={() => { setCollection(null); setQ(''); setShow('all'); }}
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden /> All collections
          </button>
          <CollectionBanner
            collection={collections.find((c) => collectionKey(c) === collectionKey(collection)) ?? collection}
            logo={logoOf(collections.find((c) => collectionKey(c) === collectionKey(collection)) ?? collection)}
            info={info[collectionKey(collection)]}
            firstAgent={firstBound[collectionKey(collection)]}
          />
          {openStats && (
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-hidden">
              {[
                { k: 'Awake', v: openStats.share ? `${n(openStats.awake)} / ${n(openStats.supply!)}` : n(openStats.awake), sub: openStats.share },
                { k: 'Floor', v: openStats.market?.floor ? `${openStats.market.floor.price} ${openStats.market.floor.currency}` : '–', href: openStats.market?.opensea },
                { k: 'Listed', v: openStats.market?.listed ? n(openStats.market.listed.length) : '–', href: openStats.market?.opensea },
                { k: 'NFT accounts', v: openStats.accounts ? n(openStats.accounts.length) : '–' },
              ].map((cell) => (
                <div key={cell.k} className="flex flex-col bg-background p-4">
                  <dt className="order-2 mt-1 inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted-foreground">
                    {cell.k}
                    {cell.href && <a href={cell.href} target="_blank" rel="noopener noreferrer" aria-label={`${cell.k} on OpenSea`} title="OpenSea" className="text-muted-foreground hover:text-foreground"><span className="block w-3 h-3 bg-current" style={OPENSEA_MARK} /></a>}
                  </dt>
                  <dd className="text-lg sm:text-xl text-foreground tabular-nums"><span className="whitespace-nowrap">{cell.v}</span>{cell.sub && <span className="block sm:inline sm:ml-2 text-xs text-muted-foreground">{cell.sub}</span>}</dd>
                </div>
              ))}
            </dl>
          )}
          {openStats && (
            <p className="text-[11px] text-muted-foreground/80">
              Awake read {ago(openStats.indexedAt)}, NFT accounts {ago(openStats.accountsAt)}{openStats.market ? `, floor and listings ${ago(openStats.market.at)} (the 1,000 cheapest)` : ''}.
            </p>
          )}
          {openStats === null && <p className="text-[11px] text-muted-foreground/80">This collection&apos;s counts could not be read right now.</p>}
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

      <SearchField id="agent-search" label={collection ? `Search in ${collection.name}` : 'Search every collection'} value={q} onChange={setQ}
        placeholder={collection ? 'Token number' : 'Name, token number or address'} />

      <div className="flex flex-wrap items-center justify-between gap-3 min-h-8">
        <p role="status" aria-live="polite" className="text-xs text-muted-foreground">{status}</p>
        {collection && !q.trim() && (
          <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">Show
            <Picker label="Show" value={show} onChange={setShow} options={[
              { value: 'all' as const, label: 'All agents' },
              ...(openStats?.market?.listed ? [{ value: 'listed' as const, label: 'Listed' }] : []),
              ...(openStats?.accounts ? [{ value: 'accounts' as const, label: 'NFT account' }] : []),
            ]} />
          </div>
          {show === 'all' && <div className="flex items-center gap-2">Sort
            <Picker label="Sort" value={open ? orderFor(open, sort) : sort} onChange={setSort} options={[
              ...(open?.noTokenList ? [] : [{ value: 'token' as const, label: 'Token number' }]),
              { value: 'newest', label: 'Newest bound' }, { value: 'oldest', label: 'Oldest bound' },
              ...(open?.noTokenList ? [] : [{ value: 'stars' as const, label: 'Most stars' }, { value: 'name' as const, label: 'Name' }]),
            ]} />
          </div>}
          </div>
        )}
      </div>

      {results.length > 0 && (
        <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {results.map((c) => (
            <li key={`${c.chain}:${c.contract}:${c.tokenId}`}>
              <Link href={cardPath(c)} className={rowClass}>
                <RowFace image={live[`${c.chain}:${c.contract}:${c.tokenId}`] ?? c.image} title={c.tokenName}
                  subtitle={[c.ownName, c.collection, CARD_CHAINS[c.chain].name].filter(Boolean).join(' · ')}
                  aside={show === 'listed' && price.get(c.tokenId)
                    ? <span className="shrink-0 inline-flex items-center gap-1.5 text-xs text-foreground tabular-nums" title="Listed"><span className="block w-3 h-3 bg-current opacity-60" style={OPENSEA_MARK} />{price.get(c.tokenId)!.price} {price.get(c.tokenId)!.currency}</span>
                    : c.stars > 0 && <span className="shrink-0 text-xs text-[#b88400] dark:text-[#f5b800]">✦ {c.stars}</span>} />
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
              {!pre && (
                <button type="button" aria-pressed={withAccounts} onClick={() => setWithAccounts((v) => !v)} title={ACCOUNTS_NOTE}
                  className={`h-8 px-2.5 inline-flex items-center gap-1.5 rounded-md border text-xs transition-colors ${withAccounts ? 'bg-neutral-900 dark:bg-neutral-100 text-white dark:text-black border-transparent' : 'border-neutral-200 dark:border-neutral-800 text-foreground hover:bg-neutral-100 dark:hover:bg-neutral-900'}`}>
                  NFT accounts <Info className="w-3.5 h-3.5 opacity-70" aria-hidden />
                </button>
              )}
              {!pre && <>
              <div className="flex items-center gap-2">Chain
                <Picker label="Chain" value={chain} onChange={setChain}
                  options={[{ value: 'all' as const, label: 'All' }, ...(Object.keys(CARD_CHAINS) as CardChain[]).map((id) => ({ value: id, label: CARD_CHAINS[id].name }))]} />
              </div>
              <div className="flex items-center gap-2">Sort
                <Picker label="Sort" value={order} onChange={setOrder} options={ORDERS.map(([value, label]) => ({ value, label }))} />
              </div>
              </>}
            </div>
          </div>
          {pre && <p className="text-xs text-muted-foreground leading-relaxed max-w-2xl">{PRE_ADAPTER_NOTE}</p>}
          {!pre && withAccounts && <p className="text-xs text-muted-foreground leading-relaxed max-w-2xl">{ACCOUNTS_NOTE}</p>}
          <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-3">
            {pre && preCollections.map((c) => (
              <li key={c.chainId}>
                <button type="button" onClick={() => setPreOpen(c.chainId)} className={tileClass}>
                  <CollectionFace name={c.collection.name} logo={logoOf(c.collection)}
                    lines={[`${c.records.length.toLocaleString('en-US')} agents · Not bound`, c.first && `First agent ${formatMonth(c.first)}`]} />
                </button>
              </li>
            ))}
            {!pre && sortCollections(collections, listSort, byAgents ? firstBound : made)
              .filter((c) => (chain === 'all' || c.chain === chain) && (!withAccounts || counts[collectionKey(c)]?.accounts > 0)).map((c) => {
              const count = counts[collectionKey(c)];
              return (
              <li key={`${c.chain}:${c.contract}`}>
                <button type="button" onClick={() => { setCollection(c); setQ(''); setShow(withAccounts ? 'accounts' : 'all'); }} className={tileClass}>
                  {/* The day the order goes by: the first agent's when ordered by agents, else the collection's */}
                  <CollectionFace name={c.name} logo={logoOf(c)} lines={[
                    withAccounts && count ? `${n(count.accounts)} NFT ${count.accounts === 1 ? 'account' : 'accounts'}` : count ? awakeLine(count.awake, count.supply) : `${n(c.agents)} agents`,
                    [CARD_CHAINS[c.chain].name, byAgents ? firstBound[collectionKey(c)] && `First agent ${formatMonth(firstBound[collectionKey(c)])}` : made[collectionKey(c)] && `Created ${formatMonth(made[collectionKey(c)])}`].filter(Boolean).join(' · '),
                  ]} />
                </button>
              </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
