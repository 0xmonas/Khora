import { useEffect, useRef, useState } from 'react';
import type { AgentCard } from '@/lib/agent-cards';
import { ART_BATCH, artQuery } from '@/lib/agent-persona';
import { BOOA_ETH_ADDRESS } from '@/lib/contracts/booa-eth';

const keyOf = (c: Pick<AgentCard, 'chain' | 'contract' | 'tokenId'>) => `${c.chain}:${c.contract}:${c.tokenId}`;
const BOOA = BOOA_ETH_ADDRESS.toLowerCase();

/**
 * The pictures the cards' NFTs carry onchain right now, by card key, so a list shows what the card
 * page shows. Cards without an entry keep the picture they came with.
 */
export function useLiveArt(cards: AgentCard[]): Record<string, string> {
  const [live, setLive] = useState<Record<string, string>>({});
  const asked = useRef(new Set<string>());

  useEffect(() => {
    if (asked.current.size > 4000) asked.current.clear();
    const ctl = new AbortController();
    const own: Record<string, string> = {};
    const groups = new Map<string, AgentCard[]>();
    for (const c of cards) {
      const key = keyOf(c);
      if (asked.current.has(key)) continue;
      if (c.chain === 'mainnet' && c.contract === BOOA) {
        own[key] = `/api/booa-image/${c.tokenId}`;
        asked.current.add(key);
        continue;
      }
      const group = `${c.chain}:${c.contract}`;
      groups.set(group, [...(groups.get(group) ?? []), c]);
    }
    if (Object.keys(own).length) setLive((prev) => ({ ...prev, ...own }));

    for (const group of groups.values()) {
      for (let i = 0; i < group.length; i += ART_BATCH) {
        const page = group.slice(i, i + ART_BATCH);
        const { chain, contract } = page[0];
        fetch(`/api/agent-card/art?chain=${chain}&contract=${contract}&ids=${artQuery(page.map((c) => c.tokenId))}`, { signal: ctl.signal })
          .then((res) => (res.ok ? res.json() : null))
          .then((body) => {
            if (!body || typeof body.images !== 'object') return;
            for (const c of page) asked.current.add(keyOf(c));
            const found: Record<string, string> = {};
            for (const c of page) {
              const image = body.images[c.tokenId];
              if (typeof image === 'string' && image.startsWith('data:image/')) found[keyOf(c)] = image;
            }
            if (Object.keys(found).length) setLive((prev) => ({ ...prev, ...found }));
          })
          // No answer: the list keeps the pictures it has, and asks again next time.
          .catch(() => undefined);
      }
    }
    return () => ctl.abort();
  }, [cards]);

  return live;
}
