'use client';

import { Fragment, useEffect, useRef, useState, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { useAccount, useSwitchChain } from 'wagmi';
import { ArrowLeft, ArrowUpRight, Check, RefreshCw } from 'lucide-react';
import { useBridge } from '../BridgeContext';
import { BridgeStrip } from './BridgeStrip';
import { bindingLinks } from '@/components/features/AgentBindingCard';
import type { NFTItem } from '@/app/api/fetch-nfts/route';
import type { CollectionItem } from '@/app/api/fetch-collections/route';
import { CHAIN_CONFIG } from '@/types/agent';
import type { DiscoveredAgent } from '@/types/agent';
import { VISIBLE_CHAIN_OPTIONS } from '@/utils/constants/chains';
import { getExplorerUrl } from '@/utils/constants/explorers';
import { cardPath, cardRefOn, collectionLogo, type CollectionInfo } from '@/lib/agent-cards';
import { CollectionBanner } from '@/components/features/agent-cards/CollectionBanner';
import { CollectionFace, Picker, RowFace, SearchField, box, rowClass, tileClass } from '@/components/features/agent-cards/ListParts';

const font = { fontFamily: 'var(--font-departure-mono)' };

const CHAIN_IDS: Record<string, number> = Object.fromEntries(
  Object.entries(CHAIN_CONFIG).map(([key, val]) => [key, val.chainId])
);

const CHAIN_OPTIONS = VISIBLE_CHAIN_OPTIONS;

const PAGE_SIZE = 20;

type Tab = 'nfts' | 'agents';
type SortOrder = 'latest' | 'oldest';

function agentToNFTItem(agent: DiscoveredAgent): NFTItem {
  let image = agent.image || '';
  if (image.startsWith('ipfs://')) {
    image = `https://ipfs.io/ipfs/${image.slice(7)}`;
  }
  return {
    contractAddress: '0x8004',
    tokenId: agent.tokenId.toString(),
    name: agent.name || `Agent #${agent.tokenId}`,
    description: agent.description || '',
    image,
    collection: `8004 · ${agent.chainName}`,
    tokenType: 'ERC721',
    chain: agent.chain,
    chainId: CHAIN_IDS[agent.chain] || 0,
    raw: { attributes: [] },
  };
}

const keyOf = (tab: Tab, nft: NFTItem) => `${tab}:${nft.chain}:${nft.contractAddress}:${nft.tokenId}`;

/** One panel, the same shape as Awaken's: tiles, and the action right under the tile that was picked. */
export function NFTGrid() {
  const {
    collection, openCollection, closeCollection,
    nfts, loading, loadMore, refresh, hasMore,
    selectedChain,
    selectedNFT, selectNFT, clearSelection, isExistingAgent,
    step, registryAgentId, registerTxHash, card, reset, error,
  } = useBridge();

  const { address, isConnected } = useAccount();
  const { switchChainAsync } = useSwitchChain();
  // The open collection's OpenSea page, read the way Agent Cards reads it
  const [header, setHeader] = useState<{ info: CollectionInfo | null; logo: string | null } | null>(null);

  const [tab, setTab] = useState<Tab>('nfts');
  const [agents, setAgents] = useState<DiscoveredAgent[]>([]);
  const [agentsLoading, setAgentsLoading] = useState(false);
  const [agentsVersion, setAgentsVersion] = useState(0);
  const [collections, setCollections] = useState<CollectionItem[]>([]);
  const [collectionsKey, setCollectionsKey] = useState<string | null>(null);
  const [collectionsLoading, setCollectionsLoading] = useState(false);
  const [collectionsError, setCollectionsError] = useState(false);
  const [sortOrder, setSortOrder] = useState<SortOrder>('latest');
  const [agentVisibleCount, setAgentVisibleCount] = useState(PAGE_SIZE);
  const [searchQuery, setSearchQuery] = useState('');
  // The tile the strip is open under. The selection itself can turn into that NFT's agent.
  const [openKey, setOpenKey] = useState<string | null>(null);

  const busy = step === 'registering';

  // Fetch agents only for the selected chain
  useEffect(() => {
    if (!isConnected || !address) { setAgents([]); return; }
    const ctl = new AbortController();
    setAgentsLoading(true);
    setAgents([]);
    setAgentVisibleCount(PAGE_SIZE);
    fetch(`/api/discover-agents?address=${address}&chain=${selectedChain}`, { signal: ctl.signal })
      .then((res) => res.json())
      .then((data) => setAgents(data.agents || []))
      .catch(() => { if (!ctl.signal.aborted) setAgents([]); })
      .finally(() => { if (!ctl.signal.aborted) setAgentsLoading(false); });
    return () => ctl.abort();
  }, [isConnected, address, selectedChain, agentsVersion]);

  // The wallet's collections on the selected chain, one provider page at a time.
  const loadCollections = useCallback(async (pageKey: string | null, signal?: AbortSignal) => {
    if (!address) return;
    setCollectionsLoading(true);
    setCollectionsError(false);
    try {
      const url = new URL('/api/fetch-collections', window.location.origin);
      url.searchParams.set('address', address);
      url.searchParams.set('chain', selectedChain);
      if (pageKey) url.searchParams.set('pageKey', pageKey);
      const res = await fetch(url.toString(), { signal });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'failed');
      setCollections((prev) => (pageKey ? [...prev, ...(data.collections || [])] : data.collections || []));
      setCollectionsKey(data.pageKey || null);
    } catch {
      if (!signal?.aborted) setCollectionsError(true);
    } finally {
      if (!signal?.aborted) setCollectionsLoading(false);
    }
  }, [address, selectedChain]);

  useEffect(() => {
    setCollections([]);
    setCollectionsKey(null);
    if (!isConnected || !address) return;
    const ctl = new AbortController();
    void loadCollections(null, ctl.signal);
    return () => ctl.abort();
  }, [isConnected, address, loadCollections, agentsVersion]);

  // Adapter-bound agents carry the BOOA they are bound to, so an NFT in the NFTs tab
  // can show where it already lives as an agent instead of looking unregistered.
  // Keyed by contract too, since tokenIds collide across collections.
  const boundAgentByToken = useMemo(() => {
    const m = new Map<string, number>();
    for (const a of agents) {
      if (a.boundContract && typeof a.boundTokenId === 'number') {
        m.set(`${a.boundContract.toLowerCase()}:${a.boundTokenId}`, a.tokenId);
      }
    }
    return m;
  }, [agents]);

  // Sort agents by tokenId (proxy for registration order)
  const sortedAgents = useMemo(() => {
    const sorted = [...agents];
    sorted.sort((a, b) =>
      sortOrder === 'latest' ? b.tokenId - a.tokenId : a.tokenId - b.tokenId
    );
    return sorted;
  }, [agents, sortOrder]);

  // Client-side paginated agent items
  const agentItems = useMemo(
    () => sortedAgents.slice(0, agentVisibleCount).map(agentToNFTItem),
    [sortedAgents, agentVisibleCount],
  );
  const agentHasMore = agentVisibleCount < sortedAgents.length;

  const loadMoreAgents = useCallback(() => {
    setAgentVisibleCount((prev) => prev + PAGE_SIZE);
  }, []);

  // Reset visible count when sort changes
  useEffect(() => {
    setAgentVisibleCount(PAGE_SIZE);
  }, [sortOrder]);

  const sentinelRef = useRef<HTMLDivElement>(null);

  // Unified infinite scroll for both tabs
  useEffect(() => {
    const isNftsTab = tab === 'nfts';
    const listing = isNftsTab && !collection;
    const shouldObserve = listing
      ? (!!collectionsKey && !collectionsLoading)
      : isNftsTab ? (hasMore && !loading) : (agentHasMore && !agentsLoading);
    if (!shouldObserve) return;

    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          if (listing) void loadCollections(collectionsKey);
          else if (isNftsTab) loadMore();
          else loadMoreAgents();
        }
      },
      { threshold: 0.1 },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [tab, collection, collectionsKey, collectionsLoading, loadCollections, hasMore, loading, loadMore, agentHasMore, agentsLoading, loadMoreAgents]);

  // A collection on a chain Agent Cards reads, as Agent Cards names it
  const cardOf = useCallback((contract: string) => cardRefOn(CHAIN_CONFIG[selectedChain]?.chainId ?? 0, contract, '0'), [selectedChain]);
  const logoOf = (contract: string, fallback?: string) => {
    const ref = cardOf(contract);
    return ref ? collectionLogo(ref, fallback || null) : fallback || null;
  };

  useEffect(() => {
    setHeader(null);
    const ref = collection ? cardOf(collection.contractAddress) : null;
    if (!ref) return;
    const ctl = new AbortController();
    fetch(`/api/collection-info?chain=${ref.chain}&contract=${ref.contract}`, { signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d) setHeader({ info: d.info ?? null, logo: d.logo ?? null }); })
      .catch(() => {});
    return () => ctl.abort();
  }, [collection, cardOf]);

  const close = useCallback(() => {
    setOpenKey(null);
    clearSelection();
  }, [clearSelection]);

  const switchTab = (next: Tab) => {
    if (next === tab || busy) return;
    close();
    setSearchQuery('');
    setTab(next);
  };

  const reload = () => {
    close();
    refresh();
    setAgentsVersion((v) => v + 1);
  };

  // NFTs tab without an open collection lists the collections themselves.
  const listing = tab === 'nfts' && !collection;
  const shownCollections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return q ? collections.filter((c) => c.name.toLowerCase().includes(q) || c.contractAddress.toLowerCase().includes(q)) : collections;
  }, [collections, searchQuery]);

  const isLoading = listing ? collectionsLoading : tab === 'nfts' ? loading : agentsLoading;
  const rawItems = tab === 'nfts' ? nfts : agentItems;
  const items = useMemo(() => {
    if (!searchQuery.trim()) return rawItems;
    const q = searchQuery.trim().toLowerCase();
    // The tile the strip is open under stays, whatever is typed.
    return rawItems.filter(nft =>
      keyOf(tab, nft) === openKey ||
      nft.tokenId.toLowerCase().includes(q) ||
      (nft.name && nft.name.toLowerCase().includes(q)) ||
      (nft.collection && nft.collection.toLowerCase().includes(q))
    );
  }, [rawItems, searchQuery, tab, openKey]);
  const showSentinel = listing ? !!collectionsKey : tab === 'nfts' ? hasMore : agentHasMore;
  const chainLabel = CHAIN_OPTIONS.find(c => c.value === selectedChain)?.label || selectedChain;
  // The strip never disappears with its tile: if the tile leaves the list, the strip moves above it.
  const anchorShown = !!openKey && items.some((nft) => keyOf(tab, nft) === openKey);
  const stripKey = selectedNFT ? `${selectedNFT.contractAddress}:${selectedNFT.tokenId}` : '';

  const done = step === 'complete' && selectedNFT;
  const doneAgentId = done ? (isExistingAgent ? selectedNFT.tokenId : registryAgentId?.toString() ?? '') : '';
  const doneChainId = done ? CHAIN_IDS[selectedNFT.chain] || 0 : 0;

  // What the list shows right now, in words: the same line Agent Cards keeps under its search
  const status = error && !selectedNFT ? error
    : isLoading && (listing ? collections.length === 0 : items.length === 0) ? (listing ? 'Loading your collections' : tab === 'nfts' ? 'Loading your NFTs' : 'Loading your agents')
    : listing ? (collectionsError && collections.length === 0 ? '' : `${shownCollections.length} ${shownCollections.length === 1 ? 'collection' : 'collections'} on ${chainLabel}`)
    : `${items.length}${(tab === 'nfts' ? hasMore : agentHasMore) ? '+' : ''} ${tab === 'nfts' ? (items.length === 1 ? 'NFT' : 'NFTs') : (items.length === 1 ? 'agent' : 'agents')}${tab === 'nfts' && boundAgentByToken.size > 0 ? ` · ${boundAgentByToken.size} already ${boundAgentByToken.size === 1 ? 'has' : 'have'} an agent` : ''}`;
  const searchLabel = listing ? 'Search your collections' : tab === 'nfts' && collection ? `Search in ${collection.name}` : 'Search your agents';

  if (done) {
    return (
      <div className={`${box} bg-background`}>
        <div className="px-4 py-10 flex flex-col items-center text-center gap-3">
          <div className="w-10 h-10 rounded-full bg-neutral-900 dark:bg-neutral-100 text-white dark:text-black flex items-center justify-center">
            <Check className="w-5 h-5" />
          </div>
          <p className="text-sm text-foreground" style={font}>
            {isExistingAgent
              ? `Agent #${doneAgentId} is updated`
              : doneAgentId ? `Agent #${doneAgentId} is live` : 'Your NFT is now a live agent'}
          </p>
          <p className="text-xs text-muted-foreground max-w-xs leading-relaxed" style={font}>
            {isExistingAgent ? 'The new details are onchain.' : 'Bound onchain to your NFT. Whoever holds it controls the agent.'}
          </p>
          {card && (
            <>
              <Link href={doneAgentId ? `${cardPath(card)}?agent=${doneAgentId}` : cardPath(card)} className="mt-1 text-[11px] px-4 py-2 rounded-md bg-neutral-900 dark:bg-neutral-100 text-white dark:text-black hover:opacity-90 transition-opacity uppercase tracking-wider" style={font}>
                Open its Agent Card
              </Link>
              <p className="text-[10px] text-muted-foreground/60 max-w-xs leading-relaxed" style={font}>
                A new card can take a few minutes to show up.
              </p>
            </>
          )}
          <div className="flex items-center gap-3 pt-1">
            {registerTxHash && (
              <a href={getExplorerUrl(doneChainId, registerTxHash)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground transition-colors" style={font}>
                Transaction <ArrowUpRight className="w-3 h-3" />
              </a>
            )}
            {doneAgentId && (
              <a href={bindingLinks(doneChainId, Number(doneAgentId), '').agent} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground transition-colors" style={font}>
                8004scan <ArrowUpRight className="w-3 h-3" />
              </a>
            )}
            <button onClick={() => { setOpenKey(null); reset(); refresh(); setAgentsVersion((v) => v + 1); }}
              className="text-[11px] text-muted-foreground underline hover:text-foreground transition-colors uppercase tracking-wider" style={font}>
              Back to the list
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6" style={font}>
      {tab === 'nfts' && collection && (
        <div className="space-y-3">
          <button type="button" onClick={() => { setOpenKey(null); setSearchQuery(''); closeCollection(); }} disabled={busy}
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors disabled:opacity-30">
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden /> All collections
          </button>
          <CollectionBanner collection={{ name: collection.name, contract: collection.contractAddress }} logo={header?.logo ?? logoOf(collection.contractAddress, collection.image)} info={header?.info ?? undefined} firstAgent={undefined} />
        </div>
      )}

      <SearchField id="bind-search" label={searchLabel} value={searchQuery} onChange={setSearchQuery}
        placeholder={listing ? 'Collection name or address' : 'Name or token number'} />

      <div className="flex flex-wrap items-center justify-between gap-3 min-h-8">
        <p role="status" aria-live="polite" className={`text-xs ${error && !selectedNFT ? 'text-red-400' : 'text-muted-foreground'}`}>{status}</p>
        <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
          <div className="flex items-center gap-1" role="group" aria-label="Show">
            {(['nfts', 'agents'] as const).map((t) => (
              <button key={t} type="button" aria-pressed={tab === t} onClick={() => switchTab(t)} disabled={busy}
                className={`h-8 px-2.5 rounded-md border text-xs transition-colors disabled:opacity-30 ${tab === t ? 'bg-neutral-900 dark:bg-neutral-100 text-white dark:text-black border-transparent' : 'border-neutral-200 dark:border-neutral-800 text-foreground hover:bg-neutral-100 dark:hover:bg-neutral-900'}`}>
                {t === 'nfts' ? 'NFTs' : 'Agents'}
              </button>
            ))}
          </div>
          {tab === 'agents' && (
            <div className="flex items-center gap-2">Sort
              <Picker label="Sort" value={sortOrder} onChange={setSortOrder} options={[{ value: 'latest', label: 'Newest' }, { value: 'oldest', label: 'Oldest' }]} />
            </div>
          )}
          {/* The same switch as the header's: it moves the wallet to that chain, and the list follows */}
          <div className="flex items-center gap-2">Chain
            <Picker label="Chain" value={selectedChain} disabled={busy} options={CHAIN_OPTIONS}
              onChange={(v) => { close(); void switchChainAsync({ chainId: CHAIN_CONFIG[v].chainId }).catch(() => {}); }} />
          </div>
          <button type="button" onClick={reload} disabled={isLoading || busy} aria-label="Refresh" title="Refresh"
            className="h-8 w-8 inline-flex items-center justify-center rounded-md border border-neutral-200 dark:border-neutral-800 text-foreground hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors disabled:opacity-30">
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {selectedNFT && !anchorShown && <BridgeStrip key={stripKey} onClose={close} />}

      {listing ? (
        collectionsError && collections.length === 0 ? (
          <div className="space-y-3">
            <p className="text-xs text-foreground">Could not load your collections right now.</p>
            <button onClick={() => void loadCollections(null)} className="text-[11px] px-4 py-2 rounded-md bg-neutral-900 dark:bg-neutral-100 text-white dark:text-black hover:opacity-90 transition-opacity uppercase tracking-wider">
              Try again
            </button>
          </div>
        ) : !collectionsLoading && shownCollections.length === 0 ? (
          <Empty searched={!!searchQuery.trim()} what={`No NFTs found on ${chainLabel}.`} />
        ) : (
          <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-3">
            {shownCollections.map((c) => (
              <li key={c.contractAddress}>
                <button type="button" onClick={() => { setSearchQuery(''); openCollection({ contractAddress: c.contractAddress, name: c.name, image: c.image }); }} className={tileClass}>
                  <CollectionFace name={c.name} logo={logoOf(c.contractAddress, c.image)} lines={[`${c.count} ${c.count === 1 ? 'NFT' : 'NFTs'} · ${chainLabel}`]} />
                </button>
              </li>
            ))}
          </ul>
        )
      ) : !isLoading && items.length === 0 ? (
        <Empty searched={!!searchQuery.trim()} what={tab === 'nfts' ? `No NFTs found on ${chainLabel}.` : `No registered agents on ${chainLabel}.`} />
      ) : (
        <ul className="grid grid-flow-row-dense grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {items.map((nft) => {
            const key = keyOf(tab, nft);
            const isOpen = openKey === key && !!selectedNFT;
            const boundId = tab === 'nfts' ? boundAgentByToken.get(`${nft.contractAddress.toLowerCase()}:${nft.tokenId}`) : undefined;
            const label = nft.name || `${nft.collection} #${nft.tokenId}`;
            return (
              <Fragment key={key}>
                <li className={selectedNFT && anchorShown && !isOpen ? 'opacity-40 hover:opacity-100 transition-opacity' : ''}>
                  <button type="button" onClick={() => { if (busy || isOpen) return; setOpenKey(key); selectNFT(nft); }} disabled={busy} aria-pressed={isOpen}
                    className={`${rowClass} disabled:cursor-not-allowed ${isOpen ? '!border-neutral-900 dark:!border-neutral-100' : ''}`}>
                    <RowFace image={nft.image || null} title={label}
                      subtitle={tab === 'agents' ? `Agent #${nft.tokenId} · ${chainLabel}` : `${nft.collection} · #${nft.tokenId}`}
                      aside={boundId !== undefined && <span className="shrink-0 text-xs text-[#b88400] dark:text-[#f5b800]">Agent #{boundId}</span>} />
                  </button>
                </li>
                {/* Opens right under the row that was picked: the dense grid lets the rows after it fill in. */}
                {isOpen && <li className="col-span-full"><BridgeStrip key={stripKey} onClose={close} /></li>}
              </Fragment>
            );
          })}
        </ul>
      )}

      {/* Infinite scroll sentinel (both tabs) */}
      {showSentinel && <div ref={sentinelRef} className="h-4" />}
    </div>
  );
}

function Empty({ searched, what }: { searched: boolean; what: string }) {
  return (
    <div className="space-y-1">
      <p className="text-xs text-muted-foreground">{searched ? 'Nothing matches that search.' : what}</p>
      {!searched && <p className="text-[11px] text-muted-foreground/60 max-w-md leading-relaxed">The list follows the chain your wallet is on. Switch chains in your wallet to see what you hold elsewhere.</p>}
    </div>
  );
}
