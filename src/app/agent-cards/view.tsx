import { unstable_cache } from 'next/cache';
import { Header } from '@/components/layouts/Header';
import { Footer } from '@/components/layouts/Footer';
import { AgentSearch } from '@/components/features/agent-cards/AgentSearch';
import { cache } from 'react';
import { allCollectionRows, collectionKey, collectionStats, firstBoundUrl, toCollections, type CardChain, type CollectionInfo } from '@/lib/agent-cards';
import { collectionInfo } from '@/lib/server/opensea-collections';
import { preAdapterRecords } from '@/lib/server/pre-adapter';
import { pageIndexSummary } from '@/lib/server/agent-index';



const font = { fontFamily: 'var(--font-departure-mono)' };

/** When a collection's first NFT was bound (unix seconds). It never changes, so once it has been read it
 *  is kept for good; a read that fails throws, so nothing wrong is kept and it is tried again later. */
const firstBoundAt = (c: { chain: string; address: string; identities: number }, gate: { refused: boolean }) => unstable_cache(async () => {
  // Only a date not read before gets here. Once the explorer has said stop, nothing more is asked of it.
  if (gate.refused) throw new Error('waiting for the next rebuild');
  const res = await fetch(firstBoundUrl(c), { signal: AbortSignal.timeout(5000), cache: 'no-store' });
  const at = res.ok ? Number((await res.json())?.items?.[0]?.created?.timestamp) : NaN;
  gate.refused ||= res.status === 429;
  if (!Number.isSafeInteger(at) || at <= 0) throw new Error(`no first binding for ${c.chain}:${c.address} (${res.status})`);
  return at;
}, ['agent-cards-first-bound', c.chain, c.address], { revalidate: false })();

/** Runs `each` over the list a few at a time until the time is up; what is not reached is picked up the
 *  next time this page is rebuilt. */
async function within<T>(list: T[], each: (item: T) => Promise<void>, workers = 4): Promise<void> {
  const queue = [...list];
  const deadline = Date.now() + 20_000;
  const worker = async () => {
    // In the list's order: the explorer lists the collection bound to most recently first
    for (let item = queue.shift(); item && Date.now() < deadline; item = queue.shift()) {
      try { await each(item); } catch { /* not this time */ }
    }
  };
  await Promise.all(Array.from({ length: workers }, worker));
}

/** Every collection, its first-binding date and its OpenSea page, by "chain:contract". The explorer has no
 *  such order, so each collection is asked once; one not reached yet has no date and sorts last. */
export const collectionsWithDates = cache(async () => {
  const firstBound: Record<string, number> = {};
  const info: Record<string, CollectionInfo> = {};
  const rows = await allCollectionRows(async (url) => {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000), next: { revalidate: 900 } });
    return res.ok ? res.json() : null;
  }).catch(() => []);
  const collections = toCollections({ items: rows });
  const bound = (rows as { chain?: unknown; address?: unknown; identities?: unknown }[]).filter((c): c is { chain: string; address: string; identities: number } =>
    typeof c?.chain === 'string' && /^[a-z]+$/.test(c.chain) && typeof c.address === 'string' && /^0x[0-9a-f]{40}$/.test(c.address) && Number.isSafeInteger(c.identities) && (c.identities as number) > 0);
  // The explorer allows 300 requests a minute; dates and pages read before come back without asking again
  const explorer = { refused: false };
  const opensea = { refused: false };
  await Promise.all([
    within(bound, async (c) => { firstBound[`${c.chain}:${c.address}`] = await firstBoundAt(c, explorer); }),
    within(collections, async (c) => { const found = await collectionInfo(c, opensea); if (found) info[collectionKey(c)] = found; }, 8),
  ]);
  return { collections, firstBound, info };
});

/** The Agent Cards page, on its own or with one collection open (`initial`, from the collection's address). */
export async function AgentCardsView({ initial }: { initial?: { chain: CardChain; contract: string } }) {
  const [{ collections, firstBound, info }, preAdapter, index] = await Promise.all([collectionsWithDates(), preAdapterRecords().catch(() => ({})), pageIndexSummary()]);
  const stats = collectionStats(collections, firstBound, Math.floor(Date.now() / 1000));
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />
      <main className="flex-1 p-4 md:p-8 lg:p-12">
        <div className="w-full lg:grid lg:grid-cols-12">
          <div className="hidden lg:block lg:col-span-1" />
          <div className="lg:col-span-10 space-y-8">
            <div className="space-y-3">
              <h1 className="star-new w-fit text-2xl sm:text-3xl text-foreground" style={font}>Agent Cards</h1>
              <p className="text-sm text-muted-foreground leading-relaxed max-w-lg" style={font}>
                A card for any NFT that is a registered agent, in any collection. Find one, then save its card.
              </p>
              <p className="text-xs text-muted-foreground/80" style={font}>
                Agents, collections and stars come from{' '}
                <a href="https://adapterscan.com" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-foreground">Adapterscan</a>, scores from{' '}
                <a href="https://www.8004scan.io" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-foreground">8004scan</a>, collection pages from{' '}
                <a href="https://opensea.io" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-foreground">OpenSea</a>.
              </p>
            </div>
            <AgentSearch collections={collections} firstBound={firstBound} info={info} stats={stats} preAdapter={preAdapter} counts={index?.collections ?? {}} initial={initial} />
          </div>
          <div className="hidden lg:block lg:col-span-1" />
        </div>
      </main>
      <Footer />
    </div>
  );
}

