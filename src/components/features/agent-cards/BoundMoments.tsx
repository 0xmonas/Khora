'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';

const font = { fontFamily: 'var(--font-departure-mono)' };

/**
 * An agent bound a moment ago, before the explorer has read it. The page opens with `?agent=` from
 * AgentBind's last step; the binding is checked on the adapter itself, and only then does it take the place
 * of "not an agent yet" (`children`). It then reloads the card every 20 seconds, for up to five minutes.
 */
export function BoundMoments({ at, children }: { at: { chain: string; contract: string; tokenId: string }; children: ReactNode }) {
  const router = useRouter();
  const [agent, setAgent] = useState<number | null>(null);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('agent');
    if (!id || !/^\d{1,18}$/.test(id)) return;
    const ctl = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const ask = (left: number) => fetch(`/api/agent-binding?chain=${at.chain}&agentId=${id}`, { signal: ctl.signal })
      .then((res) => {
        if (res.status === 502 && left && !ctl.signal.aborted) timer = setTimeout(() => ask(left - 1), 5_000);
        return res.ok ? res.json() : null;
      })
      .then((b) => { if (b && b.contract === at.contract && b.tokenId === at.tokenId) setAgent(Number(id)); }, () => {});
    ask(3);
    return () => { ctl.abort(); clearTimeout(timer); };
  }, [at.chain, at.contract, at.tokenId]);
  useEffect(() => {
    if (agent === null) return;
    let tries = 0;
    const timer = setInterval(() => { if (++tries > 15) clearInterval(timer); else router.refresh(); }, 20_000);
    return () => clearInterval(timer);
  }, [agent, router]);
  if (agent === null) return <>{children}</>;
  return (
    <p role="status" className="text-sm text-foreground leading-relaxed max-w-md" style={font}>
      <span className="inline-block w-1.5 h-1.5 mr-2 rounded-full bg-green-500 align-middle" aria-hidden />
      Agent #{agent} is bound to this NFT on chain. Its card appears here once the explorer has read it, usually within a few minutes. This page checks again by itself.
    </p>
  );
}
