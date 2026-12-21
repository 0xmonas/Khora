import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Header } from '@/components/layouts/Header';
import { Footer } from '@/components/layouts/Footer';
import { AgentCardView } from '@/components/features/agent-cards/AgentCardView';
import { barlow } from '@/lib/fonts';
import { preAdapterChain } from '@/lib/pre-adapter';
import { loadPreAdapterCard } from '@/lib/server/agent-card';

// One render per card every five minutes, however many people open it
export const revalidate = 300;
export const generateStaticParams = () => [];

type Params = { params: Promise<{ chain: string; tokenId: string }> };

/** The card a BOOA agent registered before the adapter has, by the chain it was registered on. */
async function load(p: { chain: string; tokenId: string }) {
  const chainId = preAdapterChain(p.chain);
  const tokenId = /^\d{1,4}$/.test(p.tokenId) ? Number(p.tokenId) : 0;
  return chainId && tokenId ? loadPreAdapterCard(chainId, tokenId) : null;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const loaded = await load(await params);
  if (!loaded) return { title: 'Agent Card' };
  const { card } = loaded;
  const title = `${card.tokenName}${card.ownName ? ` · ${card.ownName}` : ''} · Agent Card`;
  const description = `Agent #${card.agentId} on ${card.notBound?.chainName}, registered before Adapter8004 · not bound`;
  return { title, description, openGraph: { title, description }, twitter: { card: 'summary', title, description } };
}

export default async function PreAdapterCardPage({ params }: Params) {
  const loaded = await load(await params);
  if (!loaded) notFound();
  const { card, art, liveArt, scores, character, persona } = loaded;
  return (
    <div className={`min-h-screen flex flex-col bg-background ${barlow.variable}`}>
      <Header />
      <main className="flex-1">
        <AgentCardView card={card} art={art} liveArt={liveArt} colours={null} scores={scores} character={character} persona={persona} />
      </main>
      <Footer />
    </div>
  );
}
