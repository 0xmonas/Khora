import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { Header } from '@/components/layouts/Header';
import { Footer } from '@/components/layouts/Footer';
import { AgentCardView } from '@/components/features/agent-cards/AgentCardView';
import { CARD_CHAINS, cardParams } from '@/lib/agent-cards';
import { barlow } from '@/lib/fonts';
import { isBooa, loadAgentCard, outsideColours } from '@/lib/server/agent-card';

// One render per card every five minutes, however many people open it
export const revalidate = 300;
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
  // A BOOA that is not awake yet has no card; its own page is the gallery
  if (loaded === null) { if (isBooa(ref)) redirect(`/booa/gallery/${ref.tokenId}`); notFound(); }

  let body = (
    <p className="p-8 md:p-12 text-sm text-muted-foreground" style={{ fontFamily: 'var(--font-departure-mono)' }}>
      This card cannot be read right now. Try again in a moment.
    </p>
  );
  if (loaded !== 'down') {
    const { card, art, scores, character } = loaded;
    const colours = art?.startsWith('https://') ? await outsideColours(art) : null;
    body = <AgentCardView card={card} art={art} colours={colours} scores={scores} character={character} />;
  }

  return (
    <div className={`min-h-screen flex flex-col bg-background ${barlow.variable}`}>
      <Header />
      <main className="flex-1">{body}</main>
      <Footer />
    </div>
  );
}
