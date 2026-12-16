'use client';

import { useEffect, useMemo, useState } from 'react';
import { useAccount } from 'wagmi';
import { BOOA_ETH_ADDRESS, MIGRATION_MAX_SUPPLY } from '@/lib/contracts/booa-eth';

export type GalleryShow = 'all' | 'agents' | 'mine';
export type GallerySort = 'newest' | 'oldest';

export interface GalleryToken {
  tokenId: bigint;
  svg: string | null;
  name: string;
  isOwned: boolean;
  isAgent?: boolean;
}

export const booaImageUrl = (tokenId: bigint | number) => `/api/booa-image/${tokenId}`;

export function galleryIdFromPath(pathname: string): number | null {
  const m = /^\/booa\/gallery\/(0|[1-9]\d{0,3})$/.exec(pathname);
  const id = m ? Number(m[1]) : NaN;
  return id < MIGRATION_MAX_SUPPLY ? id : null;
}

export function buildGallery(names: string[] | null, owned: Set<string> | null, show: GalleryShow, agents: Set<string> | null = null): GalleryToken[] {
  const all: GalleryToken[] = Array.from({ length: MIGRATION_MAX_SUPPLY }, (_, i) => ({
    tokenId: BigInt(i),
    svg: null,
    name: names?.[i] || `#${i}`,
    isOwned: !!owned?.has(String(i)),
    isAgent: !!agents?.has(String(i)),
  }));
  return show === 'mine' ? all.filter((t) => t.isOwned) : show === 'agents' ? all.filter((t) => t.isAgent) : all;
}

export function selectGallery(tokens: GalleryToken[], sort: GallerySort, query: string): GalleryToken[] {
  const q = query.trim().toLowerCase();
  const hits = q ? tokens.filter((t) => t.tokenId.toString().includes(q) || t.name.toLowerCase().includes(q)) : [...tokens];
  return hits.sort((a, b) => Number(sort === 'oldest' ? a.tokenId - b.tokenId : b.tokenId - a.tokenId));
}

let agentsRequest: Promise<Set<string> | null> | null = null;
function loadAgents(): Promise<Set<string> | null> {
  agentsRequest ??= fetch('/api/awakened?chainId=1')
    .then((r) => (r.ok ? (r.json() as Promise<{ agents?: { tokenId: number | string }[] }>) : null), () => null)
    .then((d) => {
      if (!d) { agentsRequest = null; return null; }
      return new Set((d.agents ?? []).map((a) => String(a.tokenId)));
    });
  return agentsRequest;
}

let namesRequest: Promise<string[] | null> | null = null;
function loadNames(): Promise<string[] | null> {
  namesRequest ??= fetch('/data/booa-names.json')
    .then((r) => (r.ok ? (r.json() as Promise<string[]>) : null), () => null)
    .then((n) => { if (!n) namesRequest = null; return n; });
  return namesRequest;
}

export function useGalleryTokens(show: GalleryShow = 'all') {
  const { address } = useAccount();
  const [names, setNames] = useState<string[] | null>(null);
  const [owned, setOwned] = useState<Set<string> | null>(null);
  const [ownedError, setOwnedError] = useState(false);
  const [agents, setAgents] = useState<Set<string> | null>(null);
  const [agentsError, setAgentsError] = useState(false);

  useEffect(() => {
    let alive = true;
    void loadNames().then((n) => { if (alive) setNames(n); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    setOwned(null);
    setOwnedError(false);
    if (!address) return;
    let alive = true;
    fetch(`/api/fetch-nfts?address=${address}&chain=ethereum&contract=${BOOA_ETH_ADDRESS}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`fetch-nfts ${r.status}`))))
      .then((d: { nfts?: { tokenId: string }[] }) => { if (alive) setOwned(new Set((d.nfts ?? []).map((n) => n.tokenId))); })
      .catch(() => { if (alive) setOwnedError(true); });
    return () => { alive = false; };
  }, [address]);

  const wantAgents = show !== 'mine';
  useEffect(() => {
    if (!wantAgents || agents) return;
    let alive = true;
    setAgentsError(false);
    void loadAgents().then((a) => { if (!alive) return; if (a) setAgents(a); else setAgentsError(true); });
    return () => { alive = false; };
  }, [wantAgents, agents]);

  const tokens = useMemo(() => buildGallery(names, owned, show, agents), [names, owned, show, agents]);

  return {
    tokens,
    totalSupply: MIGRATION_MAX_SUPPLY,
    isLoading: (show === 'mine' && !!address && !owned && !ownedError) || (show === 'agents' && !agents && !agentsError),
    connected: !!address,
    ownedError,
    agentsError,
    ownedCount: owned?.size ?? null,
    agentCount: agents?.size ?? null,
  };
}
