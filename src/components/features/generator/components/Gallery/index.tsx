'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowDownUp, ArrowLeft, Check, Link2, Search } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { mainnet } from 'wagmi/chains';
import { GalleryThumbnail } from './GalleryThumbnail';
import { TokenDetail } from '@/components/features/booa/TokenDetail';
import { useGalleryTokens, selectGallery, galleryIdFromPath, type GalleryToken, type GalleryShow, type GallerySort } from '@/hooks/useGalleryTokens';
import { CustomScrollArea } from '@/components/ui/custom-scroll-area';
import { ConnectPrompt } from '../ConnectPrompt';

const PAGE = 50;
const font = { fontFamily: 'var(--font-departure-mono)' };
const SHOWS: [GalleryShow, string][] = [['all', 'All'], ['agents', 'Agents'], ['mine', 'Mine']];

function GallerySkeleton() {
  return (
    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 p-3">
      {Array.from({ length: 12 }).map((_, i) => (
        <div
          key={i}
          className="aspect-square rounded-md bg-neutral-200 dark:bg-neutral-800 animate-pulse"
        />
      ))}
    </div>
  );
}

function openToken(id: bigint | null) {
  window.history.pushState(null, '', id === null ? '/booa/gallery' : `/booa/gallery/${id}`);
}

export function Gallery() {
  const router = useRouter();
  const selectedId = galleryIdFromPath(usePathname());
  const [copied, setCopied] = useState(false);
  useEffect(() => setCopied(false), [selectedId]);
  const [searchQuery, setSearchQuery] = useState('');
  const [show, setShow] = useState<GalleryShow>('all');
  const [sort, setSort] = useState<GallerySort>('newest');
  useEffect(() => {
    const f = new URLSearchParams(window.location.search).get('filter');
    if (f === 'mine' || f === 'agents') setShow(f);
  }, []);
  const { tokens, isLoading, totalSupply, connected, ownedError, agentsError, ownedCount, agentCount } = useGalleryTokens(show);
  const [shown, setShown] = useState(PAGE);
  useEffect(() => setShown(PAGE), [show, sort, searchQuery]);

  const selectedToken: GalleryToken | null = selectedId === null ? null
    : tokens.find((t) => t.tokenId === BigInt(selectedId))
      ?? { tokenId: BigInt(selectedId), svg: null, name: `#${selectedId}`, isOwned: false };

  const copyLink = () => {
    navigator.clipboard.writeText(window.location.href).then(() => setCopied(true), () => {});
  };

  const filteredTokens = useMemo(() => selectGallery(tokens, sort, searchQuery), [tokens, searchQuery, sort]);
  const visibleTokens = filteredTokens.slice(0, shown);
  const hasMore = filteredTokens.length > shown;

  const hasActiveFilter = searchQuery.trim() || show !== 'all';
  const emptyMessage =
    show === 'mine' && ownedError ? "Couldn't load your BOOAs. Try again."
    : show === 'agents' && agentsError ? "Couldn't load the agents. Try again."
    : filteredTokens.length > 0 ? null
    : show === 'mine' && !searchQuery.trim() ? 'No BOOAs in this wallet'
    : show === 'agents' && !searchQuery.trim() ? 'No awakened BOOAs yet'
    : 'No matching BOOAs';
  const counts: Record<GalleryShow, number | null> = { all: totalSupply, agents: agentCount, mine: connected ? ownedCount : null };

  return (
    <div
      className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-background shadow-sm overflow-hidden w-full h-[min(760px,calc(100vh-240px))] min-h-[480px] min-w-0 max-w-full"
    >
      {/* Title bar */}
      <div className="h-10 border-b border-neutral-100 dark:border-neutral-800 px-3 flex justify-between items-center">
        {selectedToken ? (
          <button
            onClick={() => openToken(null)}
            className="flex items-center gap-1.5 hover:bg-neutral-700/5 dark:hover:bg-neutral-200/5 px-1 -ml-1 transition-colors"
          >
            <ArrowLeft className="w-4 h-4 dark:text-white" />
            <span className="text-sm font-mono tracking-tight dark:text-white">
              agent #{selectedToken.tokenId.toString()}
            </span>
          </button>
        ) : (
          <span className="text-sm font-mono tracking-tight dark:text-white">
            collection ({hasActiveFilter ? `${filteredTokens.length}/` : ''}{totalSupply})
          </span>
        )}
        {selectedToken && (
          <button
            onClick={copyLink}
            className="flex items-center gap-1.5 px-1 font-mono text-[11px] text-neutral-500 hover:text-neutral-900 dark:hover:text-white transition-colors"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
            {copied ? 'copied' : 'copy link'}
          </button>
        )}
      </div>

      {/* Content */}
      {selectedToken ? (
        <div className="h-[calc(100%-40px)] min-w-0 overflow-hidden">
          <CustomScrollArea className="h-full"><div className="p-4"><TokenDetail token={selectedToken} chainId={mainnet.id} /></div></CustomScrollArea>
        </div>
      ) : (
        <div className="h-[calc(100%-40px)] flex flex-col">
          <div className="px-3 pt-3 pb-2 flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 flex-1 min-w-[160px] rounded-md border border-neutral-200 dark:border-neutral-800 px-2.5 py-1.5 focus-within:border-neutral-400 dark:focus-within:border-neutral-600 transition-colors">
              <Search className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by number or name"
                aria-label="Search BOOAs by number or name"
                className="w-full bg-transparent text-xs outline-none text-foreground placeholder:text-muted-foreground/70"
                style={font}
              />
            </label>
            <div className="inline-flex gap-1 p-1 rounded-md bg-neutral-100 dark:bg-neutral-900">
              {SHOWS.map(([k, label]) => (
                <button
                  key={k}
                  onClick={() => setShow(k)}
                  aria-pressed={show === k}
                  className={`text-[10px] uppercase tracking-wider px-2.5 py-1 rounded transition-colors ${show === k ? 'bg-background dark:bg-neutral-700 text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                  style={font}
                >
                  {label}{counts[k] !== null && <span className="opacity-60"> {counts[k]}</span>}
                </button>
              ))}
            </div>
            <button
              onClick={() => setSort((s) => (s === 'newest' ? 'oldest' : 'newest'))}
              aria-label={`Sorted ${sort} first. Switch order`}
              className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider px-2.5 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 text-muted-foreground hover:text-foreground hover:border-neutral-400 dark:hover:border-neutral-600 transition-colors"
              style={font}
            >
              <ArrowDownUp className="w-3 h-3" /> {sort}
            </button>
          </div>

          <CustomScrollArea className="flex-1 min-h-0">
            {show === 'mine' && !connected ? (
              <ConnectPrompt message="Connect your wallet to see your BOOAs" className="h-full min-h-[300px]" />
            ) : isLoading ? (
              <GallerySkeleton />
            ) : emptyMessage ? (
              <div className="flex items-center justify-center h-full min-h-[200px]">
                <p className="font-mono text-sm text-neutral-500">{emptyMessage}</p>
              </div>
            ) : (
              <div>
                <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 gap-2 p-3">
                  {visibleTokens.map((token) => (
                    <GalleryThumbnail
                      key={token.tokenId.toString()}
                      tokenId={token.tokenId}
                      name={token.name}
                      isOwned={token.isOwned}
                      isAgent={token.isAgent}
                      onClick={() => (token.isOwned ? router.push(`/studio/my-booas?token=${token.tokenId.toString()}`) : openToken(token.tokenId))}
                    />
                  ))}
                </div>
                {hasMore && (
                  <div className="flex justify-center p-3">
                    <button
                      onClick={() => setShown((s) => s + PAGE)}
                      className="px-4 py-2 rounded-md border border-neutral-200 dark:border-neutral-800 text-[11px] uppercase tracking-wider text-muted-foreground hover:text-foreground hover:border-neutral-400 dark:hover:border-neutral-600 transition-colors"
                      style={font}
                    >
                      Load More
                    </button>
                  </div>
                )}
              </div>
            )}
          </CustomScrollArea>
        </div>
      )}
    </div>
  );
}
