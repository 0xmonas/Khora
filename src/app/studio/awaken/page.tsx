'use client';

import { Fragment, useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAccount, useChainId, useSwitchChain, useWriteContract, usePublicClient } from 'wagmi';
import { mainnet } from 'wagmi/chains';
import { ArrowLeft, Loader2, Check, ArrowUpRight, RefreshCw } from 'lucide-react';
import { Header } from '@/components/layouts/Header';
import { Footer } from '@/components/layouts/Footer';
import { awakenedHere } from '@/lib/awakened-here';
import { bindAgent, AlreadyBound, type BindStep } from '@/lib/bind-agent';
import { cardFromForm, loadBooaForm } from '@/lib/agent-card';
import { getRegistryAddress } from '@/lib/contracts/identity-registry';
import { AgentRecords } from '@/components/features/AgentRecords';
import { ConnectPrompt } from '@/components/features/generator/components/ConnectPrompt';
import { getBooaEthAddress } from '@/lib/contracts/booa-eth';
import { toAgentDataURI } from '@/utils/helpers/exportFormats';
import { sfx } from '@/lib/sounds';

const font = { fontFamily: 'var(--font-departure-mono)' };
const ETH_SCAN = 'https://etherscan.io';

interface BOOA {
  contractAddress: string;
  tokenId: string;
  name: string;
  image: string;
}

// The card is built by the same code Bridge uses; a BOOA's form comes from its onchain traits.
async function buildAgentURI(nft: BOOA, owner: string): Promise<string> {
  const form = await loadBooaForm(nft.tokenId, nft.name || `BOOA #${Number(nft.tokenId)}`);
  return toAgentDataURI(cardFromForm(
    form,
    { contract: `eip155:${mainnet.id}:${nft.contractAddress}`, tokenId: Number(nft.tokenId), originalOwner: owner.toLowerCase() },
    { agentRegistry: `eip155:${mainnet.id}:${getRegistryAddress(mainnet.id)}` },
  ));
}

const STEP_NOTES: Record<BindStep, (label: string) => string> = {
  switching: () => 'Switch your wallet to Ethereum',
  checking: () => 'Checking it is not awakened already',
  sending: (label) => `Awakening ${label}`,
  confirming: () => 'Confirming onchain',
};

type AwakenState = 'idle' | 'switching' | 'awakening' | 'done' | 'error';

export default function AwakenPage() {
  const router = useRouter();
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const { switchChainAsync } = useSwitchChain();
  const { writeContractAsync } = useWriteContract();
  const publicClient = usePublicClient({ chainId: mainnet.id });

  const [boois, setBoois] = useState<BOOA[]>([]);
  const [shapeCount, setShapeCount] = useState(0);
  const [awakenedCount, setAwakenedCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [listError, setListError] = useState(false);
  const [selected, setSelected] = useState<BOOA | null>(null);
  const [state, setState] = useState<AwakenState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [result, setResult] = useState<{ agentId: string; txHash: string } | null>(null);

  const onEthereum = chainId === mainnet.id;
  const booaEth = getBooaEthAddress();

  // `fresh` bypasses the awakened cache so a BOOA awakened seconds ago is not offered
  // again — a second register would mint a duplicate agent for the same BOOA.
  const load = useCallback(async (fresh = false) => {
    if (!address || !booaEth) { setBoois([]); setShapeCount(0); return; }
    setLoading(true);
    setListError(false);
    setSelected(null);
    setError(null);
    setState((s) => (s === 'error' ? 'idle' : s));
    try {
      const [ethRes, shapeRes, awkRes] = await Promise.all([
        fetch(`/api/fetch-nfts?address=${address}&chain=ethereum&contract=${booaEth}`),
        // Count Shape BOOAs so the empty state can point un-migrated holders to /migrate.
        fetch(`/api/migration/holdings/${address}`).catch(() => null),
        // Already-awakened tokens must not be offered again — binding is one-way and a
        // second register would mint a duplicate agent for the same BOOA.
        fetch(`/api/awakened?chainId=${mainnet.id}${fresh ? '&fresh=1' : ''}`).catch(() => null),
      ]);
      const ethData = await ethRes.json();
      const owned: BOOA[] = Array.isArray(ethData.nfts) ? ethData.nfts : [];

      // Without the awakened list nothing is offered: showing every BOOA would let
      // an already-awakened one be registered a second time.
      if (!ethRes.ok || !awkRes || !awkRes.ok) throw new Error('list unavailable');
      const awkData = await awkRes.json();
      if (!Array.isArray(awkData?.agents)) throw new Error('list unavailable');
      const awakenedIds = new Set<number>(Object.keys(awakenedHere()).map(Number));
      for (const a of awkData.agents as { tokenId: number }[]) awakenedIds.add(Number(a.tokenId));

      setAwakenedCount(owned.filter((n) => awakenedIds.has(Number(n.tokenId))).length);
      const open = owned.filter((n) => !awakenedIds.has(Number(n.tokenId)));
      setBoois(open);
      const want = new URLSearchParams(window.location.search).get('token');
      const pre = want ? open.find((n) => n.tokenId === want) : null;
      if (pre) setSelected(pre);

      if (shapeRes && shapeRes.ok) {
        const shapeData = await shapeRes.json();
        setShapeCount(Array.isArray(shapeData.tokenIds) ? shapeData.tokenIds.length : 0);
      } else {
        setShapeCount(0);
      }
    } catch {
      setBoois([]);
      setShapeCount(0);
      setAwakenedCount(0);
      setListError(true);
    } finally {
      setLoading(false);
    }
  }, [address, booaEth]);

  // Reload on connect/address change AND on network switch — holders often flip
  // to Ethereum right here and expect their BOOA to appear without a manual refresh.
  // Not while a BOOA is being awakened: the chain switch it asks for would otherwise
  // reload the list and close the strip that shows what is happening.
  const busyRef = useRef(false);
  useEffect(() => { if (!busyRef.current) void load(); }, [load, chainId]);

  // The flow itself (refusals, the check before sending, what is remembered) is shared with Bridge.
  const awaken = useCallback(async () => {
    if (!address || !selected) return;
    if (!publicClient) { setState('error'); setError('RPC unavailable, retry in a moment.'); return; }
    const nft = selected;
    const label = nft.name || `BOOA #${nft.tokenId}`;

    try {
      setError(null);
      setState('awakening');
      const out = await bindAgent(
        { chain: 'ethereum', tokenType: 'ERC721', contractAddress: nft.contractAddress, tokenId: nft.tokenId },
        () => buildAgentURI(nft, address),
        {
          walletChainId: chainId,
          switchChain: (id) => switchChainAsync({ chainId: id }),
          write: (call) => writeContractAsync(call),
          waitForReceipt: async (_chainId, hash) => {
            let replaced = false;
            const receipt = await publicClient.waitForTransactionReceipt({ hash, onReplaced: (r) => { replaced = r.reason !== 'repriced'; } });
            return { status: receipt.status, logs: receipt.logs, replaced };
          },
          // A BOOA is checked against our own index, never through the adapter read.
          readBinding: async () => { throw new Error('not used for a BOOA'); },
          onStep: (step) => { setState(step === 'switching' ? 'switching' : 'awakening'); setNote(STEP_NOTES[step](label)); },
        },
      );
      setResult({ agentId: out.agentId ? String(out.agentId) : '', txHash: out.txHash });
      setState('done');
      setNote('');
      sfx.playSuccess();
    } catch (e) {
      setState('error');
      if (e instanceof AlreadyBound) {
        // The message stays under the BOOA; Reset reloads the list without it.
        setError(`${label} is already awakened as agent #${e.agentId}. Nothing was sent.`);
        return;
      }
      const msg = e instanceof Error ? e.message : 'Awaken failed.';
      setError(/user rejected|denied/i.test(msg) ? 'Transaction rejected in wallet.' : msg);
      sfx.playError();
    }
  }, [address, selected, chainId, publicClient, switchChainAsync, writeContractAsync]);

  const reset = () => { setState('idle'); setError(null); setResult(null); setSelected(null); setNote(''); void load(true); };

  const myBooasHref = result && selected
    ? `/studio/my-booas?token=${selected.tokenId}&awakened=1`
    : '/studio/my-booas';

  // Onboard the holder straight into My BOOAs after a successful awaken.
  useEffect(() => {
    if (state !== 'done') return;
    const t = setTimeout(() => router.push(myBooasHref), 3500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  const busy = state === 'awakening' || state === 'switching';
  busyRef.current = busy;

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />
      <main className="flex-1">
        <div className="p-4 md:p-8 lg:p-12">
          <div className="w-full lg:grid lg:grid-cols-12">
            <div className="hidden lg:block lg:col-span-1" />
            <div className="lg:col-span-10">

              <div className="space-y-3 mb-6">
                <Link href="/studio" className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors" style={font}>
                  <ArrowLeft className="w-3 h-3" /> Studio
                </Link>
                <h1 className="text-2xl sm:text-3xl text-foreground" style={font}>Awaken</h1>
                <p className="text-sm text-muted-foreground leading-relaxed max-w-lg" style={font}>
                  Bring your BOOA through as a live onchain agent. Control follows the BOOA, provable onchain. Ethereum only.
                </p>
              </div>

              {!isConnected ? (
                <ConnectPrompt />
              ) : (
                <div className="w-full rounded-lg border border-neutral-200 dark:border-neutral-800 bg-background shadow-sm overflow-hidden">

                  {/* Card header */}
                  <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-neutral-100 dark:border-neutral-800">
                    <span className="text-xs text-foreground" style={font}>
                      {state === 'done' ? 'Awakened' : selected ? (selected.name || `BOOA #${selected.tokenId}`) : 'Select a BOOA'}
                    </span>
                    {state !== 'done' && (
                      <button onClick={() => { sfx.playClick(); load(); }} disabled={loading || busy}
                        className="p-1.5 rounded-md text-muted-foreground/60 hover:text-foreground hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors disabled:opacity-30" title="Refresh">
                        <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                      </button>
                    )}
                  </div>

                  {/* Body */}
                  {!booaEth ? (
                    <div className="px-4 py-16 text-center">
                      <p className="text-xs text-muted-foreground" style={font}>BOOA on Ethereum is not configured yet.</p>
                    </div>
                  ) : state === 'done' && result ? (
                    <div className="px-4 py-10 flex flex-col items-center text-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-neutral-900 dark:bg-neutral-100 text-white dark:text-black flex items-center justify-center">
                        <Check className="w-5 h-5" />
                      </div>
                      <p className="text-sm text-foreground" style={font}>
                        {result.agentId ? `Agent #${result.agentId} is live` : 'Your BOOA is now a live agent'}
                      </p>
                      <p className="text-xs text-muted-foreground max-w-xs leading-relaxed" style={font}>
                        Bound onchain to your BOOA. Whoever holds it controls the agent.
                      </p>
                      <Link href={myBooasHref} className="mt-1 inline-flex items-center gap-1.5 text-[11px] px-4 py-2 rounded-md bg-neutral-900 dark:bg-neutral-100 text-white dark:text-black hover:opacity-90 transition-opacity uppercase tracking-wider" style={font}>
                        View in My BOOAs <ArrowUpRight className="w-3 h-3" />
                      </Link>
                      <p className="text-[10px] text-muted-foreground/60" style={font}>Taking you there…</p>
                      <div className="flex items-center gap-3 pt-1">
                        <a href={`${ETH_SCAN}/tx/${result.txHash}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground transition-colors" style={font}>
                          Transaction <ArrowUpRight className="w-3 h-3" />
                        </a>
                        {result.agentId && (
                          <a href={`https://www.8004scan.io/agents/ethereum/${result.agentId}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground transition-colors" style={font}>
                            8004scan <ArrowUpRight className="w-3 h-3" />
                          </a>
                        )}
                        <button onClick={reset} className="text-[11px] text-muted-foreground underline hover:text-foreground transition-colors uppercase tracking-wider" style={font}>
                          Awaken another
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="px-4 py-4 min-h-[220px]">
                        {loading ? (
                          <div className="flex flex-col items-center justify-center py-16 gap-3">
                            <div className="w-5 h-5 border-2 border-neutral-300 dark:border-neutral-700 border-t-transparent rounded-full animate-spin" />
                            <p className="text-xs text-muted-foreground" style={font}>Loading your BOOAs</p>
                          </div>
                        ) : listError ? (
                          <div className="flex flex-col items-center justify-center py-16 gap-3 text-center px-6">
                            <p className="text-xs text-foreground" style={font}>Could not load your BOOAs right now.</p>
                            <p className="text-[11px] text-muted-foreground max-w-xs leading-relaxed" style={font}>
                              Nothing is offered until we can check which BOOAs are already awakened. Try again in a moment.
                            </p>
                            <button onClick={() => void load(true)} className="mt-1 text-[11px] px-4 py-2 rounded-md bg-neutral-900 dark:bg-neutral-100 text-white dark:text-black hover:opacity-90 transition-opacity uppercase tracking-wider" style={font}>
                              Try again
                            </button>
                          </div>
                        ) : boois.length === 0 ? (
                          <div className="flex flex-col items-center justify-center py-16 gap-3 text-center px-6">
                            {awakenedCount > 0 ? (
                              <>
                                <p className="text-xs text-foreground" style={font}>
                                  All {awakenedCount} of your BOOA{awakenedCount === 1 ? ' is' : 's are'} already awakened.
                                </p>
                                <p className="text-[11px] text-muted-foreground max-w-xs leading-relaxed" style={font}>
                                  Each BOOA binds to one onchain agent, so there is nothing left to awaken in this wallet.
                                </p>
                                <Link href="/studio/my-booas" className="mt-1 text-[11px] px-4 py-2 rounded-md bg-neutral-900 dark:bg-neutral-100 text-white dark:text-black hover:opacity-90 transition-opacity uppercase tracking-wider" style={font}>
                                  View My BOOAs
                                </Link>
                              </>
                            ) : shapeCount > 0 ? (
                              <>
                                <p className="text-xs text-foreground" style={font}>
                                  You hold {shapeCount} BOOA on Shape, but none on Ethereum yet.
                                </p>
                                <p className="text-[11px] text-muted-foreground max-w-xs leading-relaxed" style={font}>
                                  Awakening binds your BOOA to an onchain agent on Ethereum, so it has to live on Ethereum first. Migrate it, then come back here to awaken.
                                </p>
                                <Link href="/migrate" className="mt-1 text-[11px] px-4 py-2 rounded-md bg-neutral-900 dark:bg-neutral-100 text-white dark:text-black hover:opacity-90 transition-opacity uppercase tracking-wider" style={font}>
                                  Migrate to Ethereum
                                </Link>
                              </>
                            ) : (
                              <>
                                <p className="text-xs text-muted-foreground" style={font}>No BOOA in this wallet.</p>
                                <p className="text-[11px] text-muted-foreground/60 max-w-xs leading-relaxed" style={font}>
                                  Awaken runs on Ethereum. If your BOOA is still on Shape, migrate it first, then it shows up here.
                                </p>
                                <Link href="/migrate" className="mt-1 text-[11px] text-muted-foreground underline hover:text-foreground transition-colors" style={font}>
                                  Go to migrate
                                </Link>
                              </>
                            )}
                          </div>
                        ) : (
                          <div className="grid grid-flow-row-dense grid-cols-5 sm:grid-cols-8 md:grid-cols-10 lg:grid-cols-12 gap-2">
                            {boois.map((nft) => {
                              const isSel = selected?.tokenId === nft.tokenId;
                              return (
                                <Fragment key={nft.tokenId}>
                                <button onClick={() => { sfx.playClick(); if (busy || isSel) return; setSelected(nft); setError(null); setState('idle'); }} disabled={busy}
                                  className={`relative aspect-square rounded-md overflow-hidden transition-all disabled:cursor-not-allowed ${
                                    isSel ? 'ring-2 ring-neutral-900 dark:ring-neutral-100 ring-offset-2 ring-offset-background' : 'ring-1 ring-neutral-200 dark:ring-neutral-800 hover:ring-neutral-400 dark:hover:ring-neutral-600'
                                  } ${selected && !isSel ? 'opacity-40 hover:opacity-100' : ''}`} title={nft.name || `BOOA #${nft.tokenId}`}>
                                  {nft.image ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={nft.image} alt={nft.name} className="w-full h-full object-cover" style={{ imageRendering: 'pixelated' }} />
                                  ) : (
                                    <div className="w-full h-full flex items-center justify-center bg-neutral-50 dark:bg-neutral-900 text-[9px] text-muted-foreground/50" style={font}>#{nft.tokenId}</div>
                                  )}
                                </button>
                                {/* Opens right under the row of the BOOA that was picked: the dense grid lets the tiles after it finish that row. */}
                                {isSel && (
                                  <div className="col-span-full rounded-md border border-neutral-200 dark:border-neutral-800 p-3 space-y-3">
                                    <div className="flex items-center gap-3">
                                      {/* The picked one, shown again here so there is no doubt which it is */}
                                      <div className="w-12 h-12 shrink-0 rounded-md overflow-hidden ring-1 ring-neutral-200 dark:ring-neutral-800 bg-neutral-50 dark:bg-neutral-900">
                                        {nft.image && (
                                          // eslint-disable-next-line @next/next/no-img-element
                                          <img src={nft.image} alt="" className="w-full h-full object-cover" style={{ imageRendering: 'pixelated' }} />
                                        )}
                                      </div>
                                      <p className="text-xs text-foreground" style={font}>{nft.name || `BOOA #${nft.tokenId}`}</p>
                                    </div>
                                    <AgentRecords tokenId={Number(nft.tokenId)} viewer={address ?? null} only="wallet-owned"
                                      lead="This BOOA already has agent records. Awaken opens a new agent bound to the NFT. The older ones stay with the wallet that owns them." />
                                    <div className="flex flex-wrap items-center gap-3">
                                      <button onClick={() => (state === 'error' ? reset() : awaken())} disabled={busy}
                                        className="shrink-0 text-[11px] px-4 py-2 rounded-md bg-neutral-900 dark:bg-neutral-100 text-white dark:text-black hover:opacity-90 disabled:opacity-30 transition-opacity uppercase tracking-wider" style={font}>
                                        {busy ? 'Working' : state === 'error' ? 'Reset' : 'Awaken'}
                                      </button>
                                      <div className="min-w-0 flex-1">
                                        {!onEthereum ? (
                                          <span className="text-[11px] text-amber-500" style={font}>Awaken runs on Ethereum</span>
                                        ) : error ? (
                                          <span className="text-[11px] text-red-400 block break-words" style={font}>{error}</span>
                                        ) : busy ? (
                                          <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground" style={font}><Loader2 className="w-3 h-3 animate-spin" /> {note}</span>
                                        ) : (
                                          <span className="text-[11px] text-muted-foreground/70" style={font}>Ready to awaken</span>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                )}
                                </Fragment>
                              );
                            })}
                          </div>
                        )}

                        {!loading && awakenedCount > 0 && boois.length > 0 && (
                          <p className="mt-3 text-[10px] text-muted-foreground/70 text-center" style={font}>
                            {awakenedCount} already awakened and hidden ·{' '}
                            <Link href="/studio/my-booas" className="underline hover:text-foreground transition-colors">
                              My BOOAs
                            </Link>
                          </p>
                        )}
                      </div>

                      {!selected && boois.length > 0 && (
                        <div className="px-4 py-3 border-t border-neutral-100 dark:border-neutral-800">
                          {!onEthereum ? (
                            <span className="text-[11px] text-amber-500" style={font}>Awaken runs on Ethereum</span>
                          ) : (
                            <span className="text-[11px] text-muted-foreground/70" style={font}>Pick a BOOA above</span>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

            </div>
            <div className="hidden lg:block lg:col-span-1" />
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
