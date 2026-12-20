'use client';

import { useEffect, useMemo, useState } from 'react';
import { useChainId, usePublicClient, useReadContract, useSwitchChain, useWriteContract } from 'wagmi';
import { mainnet } from 'wagmi/chains';
import { AlertTriangle, Loader2, RefreshCw } from 'lucide-react';
import { accessRows, agentAddress, grantCall, revokeCall, type AccessRow } from '@/lib/agent-access';
import { BOOA_ETH_ADDRESS } from '@/lib/contracts/booa-eth';
import { DELEGATE_REGISTRY, DELEGATE_REGISTRY_ABI } from '@/lib/contracts/delegate-registry';

const font = { fontFamily: 'var(--font-departure-mono)' };
const CARD = 'rounded-lg border border-neutral-200 dark:border-neutral-800 bg-background';
const PILL = 'inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 text-muted-foreground hover:border-neutral-400 dark:hover:border-neutral-600 hover:text-foreground transition-colors disabled:opacity-30';
const WARN = 'rounded-md border border-amber-400/50 bg-amber-400/10 text-amber-700 dark:text-amber-300';
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const WIDER: Record<AccessRow['scope'], string | null> = { booa: null, collection: 'Every BOOA in this wallet', wallet: 'Everything in this wallet' };

/** Who the holder lets manage this BOOA: give an agent's address the permission, see who has it, take it back. */
export function AgentAccess({ tokenId, holder }: { tokenId: string; holder: `0x${string}` }) {
  const chainId = useChainId();
  const { switchChainAsync } = useSwitchChain();
  const { writeContractAsync } = useWriteContract();
  const publicClient = usePublicClient({ chainId: mainnet.id });
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data, isError, isPending, refetch } = useReadContract({
    chainId: mainnet.id, address: DELEGATE_REGISTRY, abi: DELEGATE_REGISTRY_ABI, functionName: 'getOutgoingDelegations', args: [holder],
  });
  const rows = useMemo(() => (data ? accessRows(data, BOOA_ETH_ADDRESS, tokenId) : []), [data, tokenId]);

  useEffect(() => { setOpen(false); setInput(''); setError(null); }, [tokenId, holder]);

  const agent = agentAddress(input, holder);
  const already = !!agent && rows.some((r) => r.scope === 'booa' && r.to === agent.toLowerCase());

  const send = async (key: string, call: ReturnType<typeof grantCall> | ReturnType<typeof revokeCall>) => {
    if (busy || !publicClient) return;
    setBusy(key);
    setError(null);
    try {
      if (chainId !== mainnet.id) await switchChainAsync({ chainId: mainnet.id });
      const hash = await writeContractAsync({ chainId: mainnet.id, ...call } as Parameters<typeof writeContractAsync>[0]);
      await publicClient.waitForTransactionReceipt({ hash, timeout: 120_000 });
      await refetch();
      setOpen(false);
      setInput('');
    } catch (e) {
      const text = e instanceof Error ? e.message : '';
      if (!/rejected|denied/i.test(text)) setError('That did not go through. Nothing changed unless your wallet shows a sent transaction.');
      await refetch().catch(() => null);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className={`${CARD} p-4 space-y-3`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-foreground" style={font} title="An address you allow to manage this BOOA: its paint, look, words and agent record. It can never move or sell the NFT.">Agent access</span>
        {!open && <button type="button" className={PILL} style={font} onClick={() => setOpen(true)} disabled={!!busy}>Give access</button>}
      </div>

      {isPending ? (
        <p className="text-[11px] text-muted-foreground flex items-center gap-1.5" style={font}><Loader2 className="w-3 h-3 animate-spin" /> Reading the list</p>
      ) : isError ? (
        <p className="text-[11px] text-muted-foreground flex items-center gap-2" style={font}>
          Could not read the list.
          <button type="button" className="underline inline-flex items-center gap-1" onClick={() => refetch()}><RefreshCw className="w-3 h-3" /> Try again</button>
        </p>
      ) : rows.length === 0 ? (
        <p className="text-[11px] text-muted-foreground" style={font}>No address has access.</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => {
            const key = `${r.to}:${r.scope}:${r.rights}`;
            const wider = WIDER[r.scope];
            return (
              <li key={key} className="flex items-center justify-between gap-2">
                <span className="min-w-0 text-[11px]" style={font}>
                  <a href={`https://etherscan.io/address/${r.to}`} target="_blank" rel="noopener noreferrer" className="text-foreground hover:underline" title={r.to}>{short(r.to)}</a>
                  {(wider || r.rights === 'everything') && (
                    <span className="block text-[10px] text-amber-700 dark:text-amber-300" title="This entry was not made here. It reaches further than one BOOA or one kind of permission, and it also lets this address manage this BOOA.">
                      {wider ?? 'This BOOA'}{r.rights === 'everything' ? ', every permission' : ''}
                    </span>
                  )}
                </span>
                <button type="button" className={PILL} style={font} disabled={!!busy}
                  onClick={() => {
                    if (wider && !window.confirm(`This entry was not made here and covers more than this BOOA: ${wider.toLowerCase()}. Take it back everywhere?`)) return;
                    send(key, revokeCall(r, BOOA_ETH_ADDRESS, tokenId));
                  }}>
                  {busy === key ? <Loader2 className="w-3 h-3 animate-spin" /> : null} Take back
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {open && (
        <div className="space-y-2">
          <input
            value={input} onChange={(e) => setInput(e.target.value)} disabled={!!busy} spellCheck={false} autoComplete="off"
            placeholder="Agent's address, 0x…" aria-label="Agent's address"
            className="w-full text-[11px] px-2.5 py-2 rounded-md border border-neutral-200 dark:border-neutral-800 bg-transparent outline-none focus:border-neutral-400 dark:focus:border-neutral-600" style={font}
          />
          {input.trim() && !agent && <p className="text-[11px] text-muted-foreground" style={font}>Enter another wallet&apos;s full address.</p>}
          {agent && (
            <div className="space-y-2">
              <p className="text-[11px] text-foreground break-all" style={font}>{agent}</p>
              <p className="text-[11px] text-muted-foreground leading-relaxed" style={font}>
                Can paint BOOA #{tokenId}, set its look and words, edit its agent record and agent wallet, and register a new agent in place of the current one. Cannot move, sell or approve it. No other BOOA.
              </p>
              <p className={`${WARN} text-[11px] leading-relaxed px-2.5 py-2 flex gap-2`} style={font}>
                <AlertTriangle className="w-3 h-3 mt-0.5 shrink-0" />
                It stays until you take it back. Take it back before you sell or move this BOOA: if the BOOA returns to this wallet, it applies again.
              </p>
            </div>
          )}
          <div className="flex gap-2">
            <button type="button" disabled={!agent || already || !!busy} onClick={() => agent && send('give', grantCall(agent, BOOA_ETH_ADDRESS, tokenId))}
              className="flex-1 text-[11px] px-4 py-2 rounded-md bg-neutral-900 dark:bg-neutral-100 text-white dark:text-black hover:opacity-90 transition-opacity uppercase tracking-wider disabled:opacity-30 inline-flex items-center justify-center gap-1.5" style={font}>
              {busy === 'give' ? <Loader2 className="w-3 h-3 animate-spin" /> : null} {already ? 'Already has access' : 'Give access'}
            </button>
            <button type="button" className={PILL} style={font} disabled={!!busy} onClick={() => { setOpen(false); setInput(''); setError(null); }}>Cancel</button>
          </div>
        </div>
      )}

      {error && <p className="text-[11px] text-red-600 dark:text-red-400" style={font}>{error}</p>}
    </div>
  );
}
