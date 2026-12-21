import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Header } from '@/components/layouts/Header';
import { Footer } from '@/components/layouts/Footer';
import { AgentCardView } from '@/components/features/agent-cards/AgentCardView';
import { NotAnAgent } from '@/components/features/agent-cards/NotAnAgent';
import { CARD_CHAINS, cardParams } from '@/lib/agent-cards';
import { barlow } from '@/lib/fonts';
import { isBooa, loadAgentCard, loadUnbound, outsideColours } from '@/lib/server/agent-card';
import { loadCardWallets } from '@/lib/server/card-wallets';

// One render per card a minute, however many people open it
export const revalidate = 60;
export const generateStaticParams = () => [];


type Params = { params: Promise<{ chain: string; contract: string; tokenId: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const p = await params;
  const ref = cardParams(p.chain, p.contract, p.tokenId);
  const loaded = ref && await loadAgentCard(ref);
  if (!loaded || loaded === 'down') return { title: 'Agent Card' };
  const { card, scores } = loaded;
  const title = `${card.tokenName}${card.ownName ? ` · ${card.ownName}` : ''} · Agent Card`;
  const description = [`Agent #${card.agentId} on ${CARD_CHAINS[card.chain].name}`, scores && `rank ${scores.rank}, score ${Math.round(scores.overall)}`, `${card.stars} ${card.stars === 1 ? 'star' : 'stars'}`].filter(Boolean).join(' · ');
  return { title, description, openGraph: { title, description }, twitter: { card: 'summary_large_image', title, description } };
}

export default async function AgentCardPage({ params }: Params) {
  const p = await params;
  const ref = cardParams(p.chain, p.contract, p.tokenId);
  if (!ref) notFound();
  const loaded = await loadAgentCard(ref);
  // An NFT that exists without an agent gets a page that says so and points to the next step
  const unbound = loaded === null ? await loadUnbound(ref) : null;
  if (loaded === null && !unbound) notFound();

  let body = unbound ? <NotAnAgent token={unbound.token} at={ref} collection={unbound.collection} booa={isBooa(ref)} /> : (
    <p className="p-8 md:p-12 text-sm text-muted-foreground" style={{ fontFamily: 'var(--font-departure-mono)' }}>
      This card cannot be read right now. Try again in a moment.
    </p>
  );
  if (loaded && loaded !== 'down') {
    const { card, art, liveArt, scores, character, persona } = loaded;
    const [colours, wallets] = await Promise.all([art?.startsWith('https://') ? outsideColours(art) : null, loadCardWallets(card).catch(() => null)]);
    body = <AgentCardView card={card} art={art} liveArt={liveArt} colours={colours} scores={scores} character={character} persona={persona} wallets={wallets} />;
  }

  return (
    <div className={`min-h-screen flex flex-col bg-background ${barlow.variable}`}>
      <Header />
      <main className="flex-1">{body}</main>
      <Footer />
    </div>
  );
}
