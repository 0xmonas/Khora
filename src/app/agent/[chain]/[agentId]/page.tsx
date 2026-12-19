import { notFound } from 'next/navigation';
import { CHAIN_CONFIG } from '@/types/agent';
import type { SupportedChain } from '@/types/agent';
import { AgentCard } from './AgentCard';
import { AgentRecords } from '@/components/features/AgentRecords';
import { Header } from '@/components/layouts/Header';
import { Footer } from '@/components/layouts/Footer';
import Image from 'next/image';
import Link from 'next/link';
import type { Metadata } from 'next';
import { fetchBOOAAgent, identCardScores } from '@/lib/server/ident-card';

export const revalidate = 60;

type PageParams = { chain: string; agentId: string };

export async function generateMetadata(
  { params }: { params: Promise<PageParams> },
): Promise<Metadata> {
  const { chain, agentId } = await params;
  if (!CHAIN_CONFIG[chain as SupportedChain]) return { title: 'Not Found' };

  const agent = await fetchBOOAAgent(chain as SupportedChain, Number(agentId));
  if (!agent) return { title: 'Not Found' };

  const title = `${agent.emoji ? agent.emoji + ' ' : ''}${agent.name} — BOOA #${agent.tokenId}`;
  const description = agent.description || `${agent.creature} · ${agent.vibe}`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'profile',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
  };
}

export default async function AgentPage({
  params,
}: {
  params: Promise<PageParams>;
}) {
  const { chain, agentId } = await params;

  if (!CHAIN_CONFIG[chain as SupportedChain] || !Number.isInteger(Number(agentId))) {
    notFound();
  }

  const agent = await fetchBOOAAgent(chain as SupportedChain, Number(agentId));
  if (!agent) notFound();

  const chainId = CHAIN_CONFIG[chain as SupportedChain].chainId;

  // If this BOOA hasn't been registered as an ERC-8004 agent (native or adapter-bound),
  // render a minimal "not yet registered" placeholder instead of a card with estimated data.
  if (agent.registryAgentId === null) {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <Header />
        <main className="flex-1 flex items-center justify-center px-4 py-12">
          <div className="flex flex-col items-center gap-4 max-w-sm text-center">
            {agent.image && (
              <Image src={agent.image} alt={agent.name} width={160} height={160} className="border-2 border-neutral-700 dark:border-neutral-200" unoptimized />
            )}
            <p className="font-mono text-sm dark:text-white">{agent.emoji ? `${agent.emoji} ` : ''}{agent.name}</p>
            <p className="font-mono text-xs text-neutral-500">BOOA #{agent.tokenId} on {agent.chainName}</p>
            <p className="font-mono text-[11px] text-neutral-600 dark:text-neutral-400 leading-relaxed mt-2">
              This BOOA hasn&apos;t been registered as an ERC-8004 agent yet. Identity cards are only generated for registered or adapter-bound agents.
            </p>
            <Link
              href={`/booa/gallery/${agent.tokenId}`}
              className="mt-2 inline-flex items-center justify-center h-10 px-4 border-2 border-neutral-700 dark:border-neutral-200 font-mono text-xs hover:bg-neutral-700 hover:text-white dark:hover:bg-neutral-200 dark:hover:text-neutral-900 transition-colors"
            >
              Open in Gallery
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const { scores, isLive: isLiveScore } = (await identCardScores(agent))!;
  const isMainnet = chainId !== 84532 && chainId !== 11011;
  const scan8004Url = isMainnet
    ? `https://www.8004scan.io/agents/${chain}/${agent.registryAgentId}`
    : `https://testnet.8004scan.io/agents/${chain}/${agent.registryAgentId}`;

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="flex flex-col items-center gap-4">
          <AgentCard
            agent={agent}
            scores={scores}
            scan8004Url={scan8004Url}
            isLiveScore={isLiveScore}
          />
          {chainId === 1 && (
            <div className="w-full max-w-md">
              <AgentRecords tokenId={agent.tokenId} />
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
