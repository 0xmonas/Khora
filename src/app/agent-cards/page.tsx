import type { Metadata } from 'next';
import { unstable_cache } from 'next/cache';
import { Header } from '@/components/layouts/Header';
import { Footer } from '@/components/layouts/Footer';
import { AgentSearch } from '@/components/features/agent-cards/AgentSearch';
import { allCollectionRows, firstBoundUrl } from '@/lib/agent-cards';

export const metadata: Metadata = { title: 'Agent Cards', description: 'A card for any NFT that is a registered agent. Search every collection.' };

export const revalidate = 900;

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

/** Every collection's first-binding date, by "chain:contract". The explorer has no such order, so each
 *  collection is asked once, a few at a time and within a time limit; the ones not reached yet have no
 *  date, sort last, and are picked up the next time this page is rebuilt. */
async function firstBindings(): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  try {
    const items: unknown = await allCollectionRows(async (url) => {
      const res = await fetch(url, { signal: AbortSignal.timeout(8000), next: { revalidate: 900 } });
      return res.ok ? res.json() : null;
    });
    const queue = (Array.isArray(items) ? items : []).filter((c) => /^[a-z]+$/.test(c?.chain) && /^0x[0-9a-f]{40}$/.test(c?.address) && Number.isSafeInteger(c?.identities) && c.identities > 0);
    const deadline = Date.now() + 20_000;
    // The explorer allows 300 requests a minute. Dates read before come back without asking it again.
    const gate = { refused: false };
    const worker = async () => {
      for (let c = queue.pop(); c && Date.now() < deadline; c = queue.pop()) {
        try { out[`${c.chain}:${c.address}`] = await firstBoundAt(c, gate); } catch { /* undated for now */ }
      }
    };
    await Promise.all(Array.from({ length: 4 }, worker));
  } catch { /* no dates this time */ }
  return out;
}

export default async function AgentCardsPage() {
  const firstBound = await firstBindings();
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
                <a href="https://www.8004scan.io" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-foreground">8004scan</a>.
              </p>
            </div>
            <AgentSearch firstBound={firstBound} />
          </div>
          <div className="hidden lg:block lg:col-span-1" />
        </div>
      </main>
      <Footer />
    </div>
  );
}
