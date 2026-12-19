'use client';

import { useEffect, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { AgentRecord, AgentRecords as Records } from '@/lib/server/agent-records';
import { CHAIN_CONFIG } from '@/types/agent';

const font = { fontFamily: 'var(--font-departure-mono)' };
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

function chainOf(chainId: number): { key: string; name: string } {
  const hit = Object.entries(CHAIN_CONFIG).find(([, c]) => c.chainId === chainId);
  return hit ? { key: hit[0], name: hit[1].name } : { key: String(chainId), name: `chain ${chainId}` };
}

export function recordLine(r: AgentRecord, viewer: string | null): { title: string; detail: string } {
  const title = `Agent #${r.agentId} on ${chainOf(r.chainId).name}`;
  if (r.kind === 'bound') {
    return { title, detail: `Bound to this BOOA. Control follows the NFT.${r.current ? " Shown as this BOOA's agent." : ''}` };
  }
  const mine = !!viewer && !!r.owner && r.owner.toLowerCase() === viewer.toLowerCase();
  return {
    title,
    detail: `Older type. Belongs to ${r.owner ? short(r.owner) : 'an unknown wallet'}. ${mine ? 'That is your wallet.' : 'It does not follow the NFT.'}`,
  };
}

export function recordLink(r: AgentRecord): string {
  return `https://www.8004scan.io/agents/${chainOf(r.chainId).key}/${r.agentId}`;
}

export function shownRecords(data: Records, only?: 'wallet-owned'): { rows: AgentRecord[]; unread: string; show: boolean } {
  const rows = only ? data.records.filter((r) => r.kind === only) : data.records;
  const unread = data.unchecked.map((c) => chainOf(c).name).join(', ');
  return { rows, unread, show: !only || rows.length > 0 || unread !== '' };
}

export function AgentRecords({ tokenId, viewer = null, only, lead }: {
  tokenId: number;
  viewer?: string | null;
  only?: 'wallet-owned';
  lead?: string;
}) {
  const [data, setData] = useState<Records | 'error' | null>(null);

  useEffect(() => {
    const ctl = new AbortController();
    setData(null);
    fetch(`/api/v1/booas/${tokenId}/agents`, { signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: Records) => setData(d))
      .catch(() => { if (!ctl.signal.aborted) setData('error'); });
    return () => ctl.abort();
  }, [tokenId]);

  if (data === null) {
    return only ? null : <p className="text-[11px] text-muted-foreground" style={font}>Reading agent records</p>;
  }
  if (data === 'error') {
    return <p className="text-[11px] text-muted-foreground" style={font}>Agent records are unavailable right now.</p>;
  }

  const { rows, unread, show } = shownRecords(data, only);
  if (!show) return null;

  return (
    <div className="space-y-2 text-[11px]" style={font}>
      {lead ? <p className="text-foreground leading-relaxed">{lead}</p> : !only && <p className="text-muted-foreground">Agent records</p>}
      {rows.length > 0 && (
        <ul className="rounded-md border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800">
          {rows.map((r) => {
            const { title, detail } = recordLine(r, viewer);
            return (
              <li key={`${r.chainId}:${r.agentId}`} className="flex items-start justify-between gap-3 px-3 py-2">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-foreground">{title}</p>
                  <p className="text-muted-foreground leading-relaxed">{detail}</p>
                </div>
                <a href={recordLink(r)} target="_blank" rel="noopener noreferrer" aria-label={`Open agent #${r.agentId} on 8004scan`}
                  className="shrink-0 inline-flex items-center gap-0.5 text-muted-foreground hover:text-foreground transition-colors">
                  8004scan <ArrowUpRight className="w-3 h-3" />
                </a>
              </li>
            );
          })}
        </ul>
      )}
      {!only && rows.length === 0 && data.complete && !unread && <p className="text-muted-foreground">No agent records yet.</p>}
      {!data.complete && <p className="text-muted-foreground">Still reading the chain. Check again in a moment.</p>}
      {unread && <p className="text-amber-700 dark:text-amber-300">Could not read {unread}. There may be more records there.</p>}
      {!only && (
        <p className="text-[10px] text-muted-foreground/70">
          Older records made outside booa.app are not listed. Read at {new Date(data.readAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.
        </p>
      )}
    </div>
  );
}
