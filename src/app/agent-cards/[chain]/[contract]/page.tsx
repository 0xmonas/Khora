import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AgentCardsView, collectionsWithDates } from '../../view';
import { pageIndexSummary } from '@/lib/server/agent-index';
import { cardParams, collectionKey, shortAddress } from '@/lib/agent-cards';

export const revalidate = 900;
export const generateStaticParams = () => [];

type Params = { params: Promise<{ chain: string; contract: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const p = await params;
  const ref = cardParams(p.chain, p.contract, '0');
  if (!ref) return { title: 'Agent Cards' };
  const { collections } = await collectionsWithDates();
  const name = collections.find((c) => collectionKey(c) === collectionKey(ref))?.name ?? shortAddress(ref.contract);
  const title = `${name} · Agent Cards`;
  const description = `Every agent NFT of ${name}: their cards, how much of the collection is awake, and its listed agents.`;
  return { title, description, openGraph: { title, description } };
}

/** One collection of Agent Cards at its own address, the card's address without the token. */
export default async function CollectionPage({ params }: Params) {
  const p = await params;
  const ref = cardParams(p.chain, p.contract, '0');
  if (!ref) notFound();
  // An empty list is one that could not be read, which says nothing about this address
  const [{ collections }, index] = await Promise.all([collectionsWithDates(), pageIndexSummary()]);
  const key = collectionKey(ref);
  if (collections.length && !collections.some((c) => collectionKey(c) === key) && !index?.collections[key]) notFound();
  return <AgentCardsView initial={{ chain: ref.chain, contract: ref.contract }} />;
}
