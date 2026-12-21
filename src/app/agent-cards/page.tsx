import type { Metadata } from 'next';
import { AgentCardsView } from './view';

export const metadata: Metadata = { title: 'Agent Cards', description: 'A card for any NFT that is a registered agent. Search every collection.' };

export const revalidate = 900;

export default function AgentCardsPage() {
  return <AgentCardsView />;
}
