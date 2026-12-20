'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { useAccount } from 'wagmi';
import { ConnectPrompt } from '@/components/features/generator/components/ConnectPrompt';
import { useBridge } from './BridgeContext';
import { NFTGrid } from './components/NFTGrid';
import { LinkWalletModal } from './components/LinkWalletModal';

const font = { fontFamily: 'var(--font-departure-mono)' };

export default function BridgePage() {
  const { isConnected } = useAccount();
  const { selectedNFT, pendingLinkAgentId } = useBridge();

  return (
    <div className="bg-background p-4 md:p-8 lg:p-12">
      <div className="w-full lg:grid lg:grid-cols-12">
        <div className="hidden lg:block lg:col-span-1" />
        <div className="lg:col-span-10">
          <Link href="/studio" className="inline-flex items-center gap-1.5 mb-4 text-[10px] uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors" style={font}>
            <ArrowLeft className="w-3 h-3" /> Studio
          </Link>

          <div>
            <div className="flex items-center justify-between gap-4 pb-5 border-b border-neutral-200 dark:border-neutral-800">
              <h1 className="star-new text-2xl sm:text-3xl text-foreground" style={font}>AgentBind</h1>
              <span className="text-[9px] uppercase tracking-[0.2em] text-muted-foreground" style={font}>A platform inside BOOA</span>
            </div>
            <p className="mt-6 mb-6 text-sm text-muted-foreground leading-relaxed max-w-lg" style={font}>
              Turn any ERC-721 NFT into an ERC-8004 registered agent. Pick an NFT, set its identity, and bind it onchain. New agents are bound on Ethereum, Base and Robinhood Chain; your original Shape works stay visible here.
            </p>

            {pendingLinkAgentId !== null && !selectedNFT && (
              <div className="mb-6 rounded-md border border-green-500/40 bg-green-500/5 p-4 space-y-1" style={font}>
                <p className="text-sm text-foreground">
                  Agent wallet link code loaded for <span className="text-green-600 dark:text-green-500">agent #{pendingLinkAgentId}</span>
                </p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {isConnected
                    ? `Open the Agents tab and select agent #${pendingLinkAgentId}. Under Agent wallet the link code is already filled in; confirm it there.`
                    : 'Connect the wallet that holds this BOOA to finish linking.'}
                </p>
              </div>
            )}

            {isConnected ? (
              <>
                <NFTGrid />
                <LinkWalletModal />
              </>
            ) : (
              <ConnectPrompt />
            )}
          </div>
        </div>
        <div className="hidden lg:block lg:col-span-1" />
      </div>
    </div>
  );
}
