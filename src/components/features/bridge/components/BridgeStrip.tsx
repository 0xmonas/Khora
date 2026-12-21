'use client';

import { useState } from 'react';
import { ArrowUpRight, Loader2, X } from 'lucide-react';
import { useBridge } from '../BridgeContext';
import { AgentFields, ConfigPanel } from './ConfigPanel';
import { CHAIN_CONFIG, type SupportedChain } from '@/types/agent';
import { bindingLinks } from '@/components/features/AgentBindingCard';
import { getExplorerUrl } from '@/utils/constants/explorers';

const font = { fontFamily: 'var(--font-departure-mono)' };

/** Opens right under the row of the NFT that was picked, the way Awaken's does. */
export function BridgeStrip({ onClose }: { onClose: () => void }) {
  const {
    selectedNFT, isExistingAgent, configLoading, plan, openedFor, nftCollection,
    agentName, agentImage, register, updateAgent, error, step, note, registerTxHash,
  } = useBridge();
  // An existing agent is opened to be edited, so its details start open.
  const [details, setDetails] = useState(isExistingAgent);

  if (!selectedNFT) return null;

  const busy = step === 'registering';
  const chain = CHAIN_CONFIG[selectedNFT.chain as SupportedChain];
  const chainName = chain?.name || selectedNFT.chain;
  const refused = !!plan && !plan.ok;

  return (
    <div className="col-span-full rounded-md border border-neutral-200 dark:border-neutral-800 p-3 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
        {/* The picked one, shown again here so there is no doubt which it is */}
        <div className="relative w-12 h-12 shrink-0 rounded-md overflow-hidden ring-1 ring-neutral-200 dark:ring-neutral-800 bg-neutral-50 dark:bg-neutral-900">
          {(agentImage || selectedNFT.image) && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={agentImage || selectedNFT.image} alt="" className="w-full h-full object-cover"
              onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
          )}
        </div>
        <div className="min-w-0 space-y-0.5">
          <p className="text-xs text-foreground truncate" style={font}>{agentName || selectedNFT.name || `#${selectedNFT.tokenId}`}</p>
          <p className="text-[10px] text-muted-foreground truncate" style={font}>
            {isExistingAgent ? `Agent #${selectedNFT.tokenId} on ${chainName}` : `${nftCollection || selectedNFT.collection} · #${selectedNFT.tokenId} · ${chainName}`}
            {isExistingAgent && chain && (
              <a href={bindingLinks(chain.chainId, Number(selectedNFT.tokenId), '').agent} target="_blank" rel="noopener noreferrer"
                className="ml-2 inline-flex items-center gap-0.5 hover:text-foreground transition-colors">
                8004scan <ArrowUpRight className="w-3 h-3" />
              </a>
            )}
          </p>
        </div>
        </div>
        <button onClick={onClose} disabled={busy} aria-label="Close"
          className="p-1.5 rounded-md text-muted-foreground/60 hover:text-foreground hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors disabled:opacity-30">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {isExistingAgent && openedFor && (
        <p className="text-[11px] text-muted-foreground leading-relaxed" style={font}>
          {openedFor} already has this agent. You are editing it.
        </p>
      )}
      {plan && (plan.ok ? (
        <p className="text-[11px] text-muted-foreground leading-relaxed" style={font}>
          Registers on {chainName}. The agent is bound to this NFT and moves with it.
        </p>
      ) : (
        <p className="text-[11px] text-amber-500 leading-relaxed" style={font}>{plan.message}</p>
      ))}

      {!refused && <AgentFields />}

      <div className="flex flex-wrap items-center gap-3">
        {!refused && (
          <button onClick={isExistingAgent ? updateAgent : register} disabled={!agentName.trim() || busy || configLoading}
            className="shrink-0 text-[11px] px-4 py-2 rounded-md bg-neutral-900 dark:bg-neutral-100 text-white dark:text-black hover:opacity-90 disabled:opacity-30 transition-opacity uppercase tracking-wider" style={font}>
            {busy ? 'Working' : isExistingAgent ? 'Update agent' : 'Register as agent'}
          </button>
        )}
        {!refused && (
          <button onClick={() => setDetails(!details)} disabled={busy} aria-expanded={details}
            className="shrink-0 text-[11px] px-4 py-2 rounded-md border border-neutral-200 dark:border-neutral-800 text-foreground hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-30 transition-colors uppercase tracking-wider" style={font}>
            {details ? 'Hide details' : 'Details'}
          </button>
        )}
        <div className="min-w-0 flex-1" role="status">
          {error ? (
            <span className="text-[11px] text-red-400 block break-words" style={font}>{error}</span>
          ) : busy ? (
            <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground" style={font}><Loader2 className="w-3 h-3 animate-spin" /> {note || 'Working'}</span>
          ) : configLoading ? (
            <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground" style={font}><Loader2 className="w-3 h-3 animate-spin" /> Loading agent data</span>
          ) : !refused ? (
            <span className="text-[11px] text-muted-foreground/70" style={font}>
              {isExistingAgent ? 'Gas only, no fee' : details ? 'Gas only, no fee' : 'Services, skills and domains are under Details. Gas only, no fee'}
            </span>
          ) : null}
          {/* A transaction that went out stays reachable while it is pending and after an error */}
          {registerTxHash && chain && (busy || error) && (
            <a href={getExplorerUrl(chain.chainId, registerTxHash)} target="_blank" rel="noopener noreferrer"
              className="mt-1 inline-flex items-center gap-0.5 text-[11px] text-muted-foreground hover:text-foreground transition-colors" style={font}>
              Transaction <ArrowUpRight className="w-3 h-3" />
            </a>
          )}
        </div>
      </div>

      {details && !refused && (
        <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800">
          <ConfigPanel />
        </div>
      )}
    </div>
  );
}
