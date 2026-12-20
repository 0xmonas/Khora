'use client';

import { Fragment, useEffect, useRef, useState, useMemo, useCallback } from 'react';
import { useAccount } from 'wagmi';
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
    agentName, step, registryAgentId, registerTxHash, reset, error,
  } = useBridge();

  const { address, isConnected } = useAccount();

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
  const isEmpty = !isLoading && items.length === 0;
  const showSentinel = listing ? !!collectionsKey : tab === 'nfts' ? hasMore : agentHasMore;
  const chainLabel = CHAIN_OPTIONS.find(c => c.value === selectedChain)?.label || selectedChain;
  // The strip never disappears with its tile: if the tile leaves the list, the strip moves above it.
  const anchorShown = !!openKey && items.some((nft) => keyOf(tab, nft) === openKey);
  const stripKey = selectedNFT ? `${selectedNFT.contractAddress}:${selectedNFT.tokenId}` : '';

  const tabClass = (active: boolean) =>
    `text-[11px] px-3 py-1.5 rounded-md transition-colors uppercase tracking-wider disabled:opacity-30 ${
      active
        ? 'bg-neutral-900 dark:bg-neutral-100 text-white dark:text-black'
        : 'text-muted-foreground hover:text-foreground hover:bg-neutral-100 dark:hover:bg-neutral-800'
    }`;

  const done = step === 'complete' && selectedNFT;
  const doneAgentId = done ? (isExistingAgent ? selectedNFT.tokenId : registryAgentId?.toString() ?? '') : '';
  const doneChainId = done ? CHAIN_IDS[selectedNFT.chain] || 0 : 0;

  return (
    <div className="w-full rounded-lg border border-neutral-200 dark:border-neutral-800 bg-background shadow-sm overflow-hidden">

      {/* Card header */}
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-neutral-100 dark:border-neutral-800">
        <span className="text-xs text-foreground truncate" style={font}>
          {done
            ? (isExistingAgent ? 'Updated' : 'Registered')
            : selectedNFT ? (agentName || selectedNFT.name || `#${selectedNFT.tokenId}`) : listing ? 'Select a collection' : tab === 'nfts' ? 'Select an NFT' : 'Select an agent'}
        </span>
        {!done && (
          <button onClick={reload} disabled={isLoading || busy}
            className="p-1.5 rounded-md text-muted-foreground/60 hover:text-foreground hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors disabled:opacity-30" title="Refresh">
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        )}
      </div>

      {done ? (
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
      ) : (
        <>
          {/* Tabs, search, chain */}
          <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 border-b border-neutral-100 dark:border-neutral-800">
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => switchTab('nfts')} disabled={busy} className={tabClass(tab === 'nfts')} style={font}>NFTs</button>
              <button type="button" onClick={() => switchTab('agents')} disabled={busy} className={tabClass(tab === 'agents')} style={font}>Agents</button>
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={listing ? 'Search collections' : 'Search by name or id'}
              aria-label={listing ? 'Search collections' : 'Search by name or id'}
              className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 bg-transparent text-[11px] text-foreground placeholder:text-muted-foreground/50 outline-none"
              style={font}
            />
            {tab === 'agents' && (
              <select
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value as SortOrder)}
                className="px-2 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 bg-background text-foreground text-[10px] cursor-pointer outline-none"
                style={font}
              >
                <option value="latest">Latest</option>
                <option value="oldest">Oldest</option>
              </select>
            )}
            <span className="text-[10px] text-muted-foreground" style={font}>{chainLabel}</span>
          </div>

          {/* Body */}
          <div className="px-4 py-4 min-h-[220px]">
            {selectedNFT && !anchorShown && (
              <div className="mb-3"><BridgeStrip key={stripKey} onClose={close} /></div>
            )}
            {tab === 'nfts' && collection && (
              <div className="flex items-center gap-3 mb-3">
                <button onClick={() => { setOpenKey(null); setSearchQuery(''); closeCollection(); }} disabled={busy}
                  className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors disabled:opacity-30" style={font}>
                  <ArrowLeft className="w-3 h-3" /> Collections
                </button>
                <span className="text-[11px] text-foreground truncate" style={font}>{collection.name}</span>
              </div>
            )}
            {listing ? (
              collectionsLoading && collections.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 gap-3">
                  <div className="w-5 h-5 border-2 border-neutral-300 dark:border-neutral-700 border-t-transparent rounded-full animate-spin" />
                  <p className="text-xs text-muted-foreground" style={font}>Loading your collections</p>
                </div>
              ) : collectionsError && collections.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 gap-3 text-center px-6">
                  <p className="text-xs text-foreground" style={font}>Could not load your collections right now.</p>
                  <button onClick={() => void loadCollections(null)} className="mt-1 text-[11px] px-4 py-2 rounded-md bg-neutral-900 dark:bg-neutral-100 text-white dark:text-black hover:opacity-90 transition-opacity uppercase tracking-wider" style={font}>
                    Try again
                  </button>
                </div>
              ) : shownCollections.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 gap-3 text-center px-6">
                  <p className="text-xs text-muted-foreground" style={font}>
                    {searchQuery.trim() ? 'Nothing matches that search.' : `No NFTs found on ${chainLabel}.`}
                  </p>
                  {!searchQuery.trim() && (
                    <p className="text-[11px] text-muted-foreground/60 max-w-xs leading-relaxed" style={font}>
                      The list follows the chain your wallet is on. Switch chains in your wallet to see what you hold elsewhere.
                    </p>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-x-3 gap-y-4">
                  {shownCollections.map((c) => (
                    <button key={c.contractAddress} onClick={() => { setSearchQuery(''); openCollection({ contractAddress: c.contractAddress, name: c.name }); }}
                      className="group text-left" title={c.name}>
                      <div className="relative aspect-square rounded-lg overflow-hidden ring-1 ring-neutral-200 dark:ring-neutral-800 group-hover:ring-neutral-400 dark:group-hover:ring-neutral-600 transition-all">
                        <div className="absolute inset-0 flex items-center justify-center bg-neutral-50 dark:bg-neutral-900 text-[10px] text-muted-foreground/50 px-1 text-center" style={font}>{c.name.slice(0, 14)}</div>
                        {c.image && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={c.image} alt="" className="absolute inset-0 w-full h-full object-cover" loading="lazy"
                            onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                        )}
                      </div>
                      <div className="mt-2 space-y-0.5">
                        <p className="text-[11px] text-foreground truncate" style={font}>{c.name}</p>
                        <p className="text-[10px] text-muted-foreground" style={font}>{c.count} {c.count === 1 ? 'NFT' : 'NFTs'}</p>
                      </div>
                    </button>
                  ))}
                </div>
              )
            ) : isLoading && items.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 gap-3">
                <div className="w-5 h-5 border-2 border-neutral-300 dark:border-neutral-700 border-t-transparent rounded-full animate-spin" />
                <p className="text-xs text-muted-foreground" style={font}>{tab === 'nfts' ? 'Loading your NFTs' : 'Loading your agents'}</p>
              </div>
            ) : isEmpty ? (
              <div className="flex flex-col items-center justify-center py-16 gap-3 text-center px-6">
                <p className="text-xs text-muted-foreground" style={font}>
                  {searchQuery.trim()
                    ? 'Nothing matches that search.'
                    : tab === 'nfts' ? `No NFTs found on ${chainLabel}.` : `No registered agents on ${chainLabel}.`}
                </p>
                {!searchQuery.trim() && (
                  <p className="text-[11px] text-muted-foreground/60 max-w-xs leading-relaxed" style={font}>
                    The list follows the chain your wallet is on. Switch chains in your wallet to see what you hold elsewhere.
                  </p>
                )}
              </div>
            ) : (
              <div className="grid grid-flow-row-dense grid-cols-5 sm:grid-cols-8 md:grid-cols-10 lg:grid-cols-12 gap-2">
                {items.map((nft) => {
                  const key = keyOf(tab, nft);
                  const isOpen = openKey === key && !!selectedNFT;
                  const boundId = tab === 'nfts' ? boundAgentByToken.get(`${nft.contractAddress.toLowerCase()}:${nft.tokenId}`) : undefined;
                  const badge = tab === 'agents' ? `#${nft.tokenId}` : boundId !== undefined ? `#${boundId}` : undefined;
                  const label = nft.name || `${nft.collection} #${nft.tokenId}`;
                  return (
                    <Fragment key={key}>
                      <button
                        onClick={() => { if (busy || isOpen) return; setOpenKey(key); selectNFT(nft); }}
                        disabled={busy}
                        className={`group relative aspect-square rounded-md overflow-hidden transition-all disabled:cursor-not-allowed ${
                          isOpen ? `ring-2 ${badge ? 'ring-[#f5b800]' : 'ring-neutral-900 dark:ring-neutral-100'} ring-offset-2 ring-offset-background` : 'ring-1 ring-neutral-200 dark:ring-neutral-800 hover:ring-neutral-400 dark:hover:ring-neutral-600'
                        } ${selectedNFT && anchorShown && !isOpen ? 'opacity-40 hover:opacity-100' : ''}`}
                        title={label}
                      >
                        {/* Shown when there is no picture, or when it fails to load */}
                        <div className="absolute inset-0 flex items-center justify-center bg-neutral-50 dark:bg-neutral-900 text-[9px] text-muted-foreground/50" style={font}>#{nft.tokenId}</div>
                        {nft.image && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={nft.image}
                            alt={label}
                            className="absolute inset-0 w-full h-full object-cover"
                            loading="lazy"
                            onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                          />
                        )}
                        <span className="absolute inset-x-0 bottom-0 bg-black/70 px-1 py-0.5 text-[10px] text-white text-center truncate opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity" style={font}>
                          #{nft.tokenId}{nft.name && !nft.name.startsWith('#') ? ` ${nft.name}` : ''}
                        </span>
                        {badge && (
                          <span className="absolute bottom-0.5 left-0.5 px-1 py-px rounded-sm bg-[#f5b800] text-[#1a1400] text-[7px] leading-none transition-[bottom] group-hover:bottom-[22px] group-focus-visible:bottom-[22px]" style={font}>
                            {badge}
                          </span>
                        )}
                      </button>
                      {/* Opens right under the row of the tile that was picked: the dense grid lets the tiles after it finish that row. */}
                      {isOpen && <BridgeStrip key={stripKey} onClose={close} />}
                    </Fragment>
                  );
                })}
              </div>
            )}

            {!listing && !isLoading && items.length > 0 && tab === 'nfts' && boundAgentByToken.size > 0 && (
              <p className="mt-3 text-[10px] text-muted-foreground/70 text-center" style={font}>
                {boundAgentByToken.size} already {boundAgentByToken.size === 1 ? 'has' : 'have'} an agent on {chainLabel}, tagged with its number
              </p>
            )}

            {/* Infinite scroll sentinel (both tabs) */}
            {showSentinel && <div ref={sentinelRef} className="h-4" />}
          </div>

          {!selectedNFT && (listing ? shownCollections.length > 0 : items.length > 0) && (
            <div className="px-4 py-3 border-t border-neutral-100 dark:border-neutral-800">
              {error ? (
                <span className="text-[11px] text-red-400 block break-words" role="status" style={font}>{error}</span>
              ) : (
                <span className="text-[11px] text-muted-foreground/70" style={font}>
                  {listing ? 'Pick a collection above' : tab === 'nfts' ? 'Pick an NFT above' : 'Pick an agent above'}
                </span>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
