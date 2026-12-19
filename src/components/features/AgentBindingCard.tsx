'use client';

import { CHAIN_CONFIG } from '@/types/agent';
import { getRegistryAddress, IDENTITY_REGISTRY_MAINNET } from '@/lib/contracts/identity-registry';
import { explorerBase } from '@/utils/constants/explorers';

interface AgentBindingCardProps {
  agentId: bigint | number;
  bindingContract: string;
  chainId: number;
  className?: string;
}

const font = { fontFamily: 'var(--font-departure-mono)' };

function shortAddress(addr: string): string {
  if (!addr || addr.length < 10) return addr;
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

export function bindingLinks(chainId: number, agentId: bigint | number, bindingContract: string): { agent: string; contract: string } {
  const chainKey = Object.entries(CHAIN_CONFIG).find(([, c]) => c.chainId === chainId)?.[0] ?? 'ethereum';
  const host = getRegistryAddress(chainId) === IDENTITY_REGISTRY_MAINNET ? 'www' : 'testnet';
  return {
    agent: `https://${host}.8004scan.io/agents/${chainKey}/${agentId.toString()}`,
    contract: `${explorerBase(chainId)}/address/${bindingContract}`,
  };
}

export function AgentBindingCard({ agentId, bindingContract, chainId, className }: AgentBindingCardProps) {
  const { agent: eightScan, contract: adapterScan } = bindingLinks(chainId, agentId, bindingContract);

  return (
    <div className={`space-y-2 rounded-md border border-neutral-200 dark:border-neutral-800 p-3 ${className ?? ''}`} style={font}>
      <p className="text-xs text-foreground">
        Onchain agent binding
      </p>
      <div className="space-y-1.5">
        <div className="flex justify-between items-center text-[11px]">
          <span className="text-muted-foreground">Agent ID</span>
          <a
            href={eightScan}
            target="_blank"
            rel="noopener noreferrer"
            className="text-foreground hover:underline"
            title="View on 8004scan"
          >
            #{agentId.toString()}
          </a>
        </div>
        <div className="flex justify-between items-center text-[11px]">
          <span className="text-muted-foreground">Binding Contract</span>
          <a
            href={adapterScan}
            target="_blank"
            rel="noopener noreferrer"
            className="text-foreground hover:underline"
            title={bindingContract}
          >
            {shortAddress(bindingContract)}
          </a>
        </div>
      </div>
    </div>
  );
}
