'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { useAccount } from 'wagmi';
import { ArrowUpRight, X } from 'lucide-react';
import { AgentRecords } from '@/components/features/AgentRecords';
import { BOOA_ETH_ADDRESS } from '@/lib/contracts/booa-eth';
import { getV2Address } from '@/lib/contracts/booa-v2';
import { shape } from 'wagmi/chains';
import type { BooaAgent } from '@/types/agent';
import type { GalleryToken } from '@/hooks/useGalleryTokens';
import { AgentApps, BooaTools, type BooaTool } from './BooaTools';
import { Rewind } from './Rewind';

const font = { fontFamily: 'var(--font-departure-mono)' };
// The same panel, label and pill as My BOOAs: a BOOA looks the same before it is yours and after.
const CARD = 'rounded-lg border border-neutral-200 dark:border-neutral-800 bg-background';
const LABEL = 'text-[10px] uppercase tracking-wider text-muted-foreground';
const PILL =
  'inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 ' +
  'text-muted-foreground hover:border-neutral-400 dark:hover:border-neutral-600 hover:text-foreground transition-colors';
const CHIP = 'text-[11px] px-2 py-0.5 rounded-md border border-neutral-200 dark:border-neutral-800 text-muted-foreground';
const ETH_SCAN = 'https://etherscan.io';

type Section = 'profile' | 'rewind' | 'export';
type View = 'onchain' | 'original';
const SECTIONS: [Section, string, string][] = [
  ['profile', 'Profile', 'What it is, onchain now'],
  ['rewind', 'Rewind', 'Every look it has had'],
  ['export', 'Export', 'Files for agents and apps'],
];
const TRAIT_GROUPS = [['Personality', 'Personality'], ['Boundaries', 'Boundary'], ['Skills', 'Skill'], ['Domains', 'Domain']] as const;
const EXPORTS = [
  ['agent.json', 'Agent JSON', '.json', 'Name, vibe, traits and skills in one file. Works with most agent tools.'],
  ['erc8004.json', 'ERC-8004 registration', '.json', 'The registration file an ERC-8004 registry and 8004scan read.'],
  ['openclaw.zip', 'OpenClaw', '.zip', 'A ready agent folder: soul.md, identity.md and the art.'],
  ['image.svg', 'Art', '.svg', 'The live onchain art, with its palette, background and paint.'],
] as const;

interface Trait { trait_type: string; value: string }
interface Live {
  owner: string | null;
  home: 'ethereum' | 'shape';
  attributes: Trait[];
  agent: { agentId: number; awakenedAt: number | null; agentWallet: string | null; walletStale?: boolean } | null;
}

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

function downloadBlob(blob: Blob, filename: string) {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.style.display = 'none';
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  window.URL.revokeObjectURL(url);
  document.body.removeChild(a);
}

export async function downloadFormat(
  agent: BooaAgent,
  svgString: string | null,
  format: 'json' | 'erc8004' | 'openclaw' | 'png' | 'svg',
  onChainImage?: string,
) {
  const fileName = agent.name.toLowerCase().replace(/\s+/g, '-') || 'agent';
  if (format === 'json') {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { image: _img, ...dataWithoutImage } = agent;
    downloadBlob(new Blob([JSON.stringify(dataWithoutImage, null, 2)], { type: 'application/json' }), `${fileName}.json`);
  } else if (format === 'erc8004') {
    const { toERC8004 } = await import('@/utils/helpers/exportFormats');
    downloadBlob(new Blob([JSON.stringify(toERC8004(agent), null, 2)], { type: 'application/json' }), `${fileName}-erc8004.json`);
  } else if (format === 'openclaw') {
    const { toOpenClawZip } = await import('@/utils/helpers/exportFormats');
    downloadBlob(await toOpenClawZip(agent, onChainImage), `${fileName}-openclaw.zip`);
  } else if (format === 'svg' && svgString) {
    downloadBlob(new Blob([svgString], { type: 'image/svg+xml' }), `${fileName}.svg`);
  } else if (format === 'png' && agent.image) {
    const { embedJsonInPng } = await import('@/utils/helpers/pngEncoder');
    downloadBlob(await embedJsonInPng(agent.image, agent), `${fileName}.png`);
  }
}

/** One BOOA as anyone sees it in the collection: the same panels and order as My BOOAs, without the holder's controls. */
export function TokenDetail({ token }: { token: GalleryToken }) {
  const { address } = useAccount();
  const tokenId = token.tokenId.toString();
  const [live, setLive] = useState<Live | null>(null);
  const [failed, setFailed] = useState(false);
  const [liveSvg, setLiveSvg] = useState<string | null>(null);
  const [section, setSection] = useState<Section>('profile');
  const [view, setView] = useState<View>('onchain');
  const [zoom, setZoom] = useState(false);

  useEffect(() => {
    setLive(null);
    setFailed(false);
    setLiveSvg(null);
    setSection('profile');
    setView('onchain');
    const ctl = new AbortController();
    fetch(`/api/v1/booas/${tokenId}`, { signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => setLive({
        owner: typeof d.owner === 'string' ? d.owner : null,
        home: d.home === 'shape' ? 'shape' : 'ethereum',
        attributes: Array.isArray(d.attributes) ? d.attributes : [],
        agent: d.agent && typeof d.agent.agentId === 'number' ? d.agent : null,
      }))
      .catch(() => { if (!ctl.signal.aborted) setFailed(true); });
    fetch(`/api/booa-image/${tokenId}?live=1`, { signal: ctl.signal })
      .then((r) => (r.ok ? r.text() : null))
      .then((svg) => { if (svg) setLiveSvg(svg); })
      .catch(() => undefined);
    return () => ctl.abort();
  }, [tokenId]);

  useEffect(() => {
    if (!zoom) return;
    const onEsc = (e: KeyboardEvent) => { if (e.key === 'Escape') setZoom(false); };
    document.addEventListener('keydown', onEsc);
    return () => document.removeEventListener('keydown', onEsc);
  }, [zoom]);

  const traits = live?.attributes ?? [];
  const get = (t: string) => traits.find((x) => x.trait_type === t)?.value;
  const all = (t: string) => traits.filter((x) => x.trait_type === t).map((x) => x.value);
  const displayName = get('Name') || `BOOA #${tokenId}`;
  const onShape = live?.home === 'shape';
  const agent = live?.agent ?? null;
  const yours = !!address && !!live?.owner && live.owner.toLowerCase() === address.toLowerCase();
  const onchain = liveSvg ?? token.svg;
  const src = view === 'original'
    ? `/api/v1/booas/${tokenId}/image.svg?variant=original`
    : onchain ? `data:image/svg+xml,${encodeURIComponent(onchain)}` : null;
  const openSea = onShape
    ? `https://opensea.io/assets/shape/${getV2Address(shape.id)}/${tokenId}`
    : `https://opensea.io/assets/ethereum/${BOOA_ETH_ADDRESS}/${tokenId}`;
  const checker = onShape
    ? `https://onchainchecker.xyz/collection/shape/${getV2Address(shape.id)}/${tokenId}`
    : `https://onchainchecker.xyz/collection/ethereum/${BOOA_ETH_ADDRESS}/${tokenId}`;
  const tools: BooaTool[] = onShape ? [] : [
    ...(agent ? [{ title: 'Agent Card', icon: '/studio/agent-cards.svg', href: `/agent-cards/mainnet/${BOOA_ETH_ADDRESS.toLowerCase()}/${tokenId}` }] : []),
    ...(yours ? [
      { title: 'My BOOAs', icon: '/studio/my-booas.svg', href: `/studio/my-booas?token=${tokenId}` },
      { title: 'Agent Chat', icon: '/studio/agent-chat.svg', href: `/studio/agent-chat?token=${tokenId}` },
      ...(agent ? [] : [{ title: 'Awaken', icon: '/studio/awaken.svg', href: `/studio/awaken?token=${tokenId}` }]),
    ] : []),
  ];

  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)] gap-6 items-start min-w-0">

        <div className="space-y-4 min-w-0">
          <div className={`${CARD} p-4 space-y-4`}>
            <button onClick={() => src && setZoom(true)} title="View full size"
              className="block w-full aspect-square rounded-md overflow-hidden ring-1 ring-neutral-200 dark:ring-neutral-800 bg-neutral-50 dark:bg-neutral-900 hover:ring-neutral-400 dark:hover:ring-neutral-600 transition-all">
              {src ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={src} alt={displayName} className="w-full h-full object-contain" style={{ imageRendering: 'pixelated' }} />
              ) : (
                <span className="block w-full h-full animate-pulse bg-neutral-100 dark:bg-neutral-800" />
              )}
            </button>
            {!onShape && (
              <div className="grid grid-cols-2 gap-1 p-1 rounded-md bg-neutral-100 dark:bg-neutral-900">
                {(['onchain', 'original'] as const).map((v) => (
                  <button key={v} onClick={() => setView(v)} aria-pressed={view === v}
                    className={`text-[10px] uppercase tracking-wider py-1.5 rounded transition-colors ${view === v ? 'bg-background dark:bg-neutral-700 text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`} style={font}>
                    {v === 'onchain' ? 'Onchain now' : 'Original'}
                  </button>
                ))}
              </div>
            )}
            <div className="space-y-1">
              <p className="text-base text-foreground" style={{ ...font, overflowWrap: 'anywhere' }}>
                {get('Emoji') && `${get('Emoji')} `}{displayName}
              </p>
              <p className="text-[11px] text-muted-foreground" style={font}>#{tokenId}{yours && ' · yours'}{onShape && ' · on Shape, not migrated'}</p>
              {get('Creature') && (
                <p className="text-xs text-muted-foreground leading-relaxed" style={{ ...font, overflowWrap: 'anywhere' }}>{get('Creature')}</p>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <a href={openSea} target="_blank" rel="noopener noreferrer" className={PILL} style={font}>
                <Image src="/openseatransparent.svg" alt="" width={12} height={12} className="invert dark:invert-0" /> OpenSea
              </a>
              <a href={checker} target="_blank" rel="noopener noreferrer" className={PILL} style={font}>
                <Image src="/onchainchecker.svg" alt="" width={12} height={12} className="dark:invert" /> Checker
              </a>
              {agent && (
                <a href={`https://www.8004scan.io/agents/ethereum/${agent.agentId}`} target="_blank" rel="noopener noreferrer" className={PILL} style={font}>
                  <Image src="/8004scan.svg" alt="" width={12} height={12} className="dark:invert" /> 8004scan <ArrowUpRight className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>

          {!onShape && (
            <div className={`${CARD} p-4 space-y-3`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-foreground" style={font}>Agent</span>
                {live && (
                  <span className={`text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-md border ${agent ? 'border-green-500/40 text-green-600 dark:text-green-400' : 'border-neutral-200 dark:border-neutral-800 text-muted-foreground'}`} style={font}>
                    {agent ? 'Awake' : 'Not awake'}
                  </span>
                )}
              </div>
              {!live ? (
                <p className="text-[11px] text-muted-foreground" style={font} role="status">{failed ? 'Could not read this BOOA right now.' : 'Reading the chain…'}</p>
              ) : (
                <>
                  <dl className="space-y-2 text-[11px]" style={font}>
                    {agent && (
                      <div className="flex justify-between gap-3">
                        <dt className="text-muted-foreground">Agent ID</dt>
                        <dd className="text-foreground">#{agent.agentId}</dd>
                      </div>
                    )}
                    {agent?.awakenedAt && (
                      <div className="flex justify-between gap-3">
                        <dt className="text-muted-foreground">Awakened</dt>
                        <dd className="text-foreground">{new Date(agent.awakenedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</dd>
                      </div>
                    )}
                    {agent && (
                      <div className="flex justify-between gap-3">
                        <dt className="text-muted-foreground">Agent wallet</dt>
                        <dd className="text-foreground">
                          {agent.agentWallet
                            ? <a href={`${ETH_SCAN}/address/${agent.agentWallet}`} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{short(agent.agentWallet)}</a>
                            : 'Not linked'}
                        </dd>
                      </div>
                    )}
                    {live.owner && (
                      <div className="flex justify-between gap-3">
                        <dt className="text-muted-foreground">Holder</dt>
                        <dd className="text-foreground">
                          <a href={`${ETH_SCAN}/address/${live.owner}`} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{yours ? 'You' : short(live.owner)}</a>
                        </dd>
                      </div>
                    )}
                  </dl>
                </>
              )}
              {agent && <AgentApps className="pt-3 border-t border-neutral-200 dark:border-neutral-800" />}
              <AgentRecords tokenId={Number(token.tokenId)} viewer={address ?? null} />
            </div>
          )}
          <BooaTools tools={tools} grid="grid-cols-4" />
        </div>

        <div className="space-y-4 min-w-0">
          <div className="grid grid-cols-3 gap-2">
            {SECTIONS.map(([k, label, sub]) => {
              const on = section === k;
              return (
                <button key={k} onClick={() => setSection(k)} aria-pressed={on}
                  className={`text-left rounded-lg border px-3 py-2.5 transition-colors ${on ? 'border-neutral-900 dark:border-neutral-500 bg-neutral-900 dark:bg-neutral-800 text-white' : 'border-neutral-200 dark:border-neutral-800 text-foreground hover:border-neutral-400 dark:hover:border-neutral-600'}`}>
                  <span className="block text-sm" style={font}>{label}</span>
                  <span className={`hidden sm:block text-[10px] mt-0.5 ${on ? 'opacity-70' : 'text-muted-foreground'}`} style={font}>{sub}</span>
                </button>
              );
            })}
          </div>

          {section === 'profile' && (
            <div className={`${CARD} p-5 space-y-5`}>
              <div className="space-y-1">
                <p className="text-sm text-foreground" style={font}>Profile</p>
                <p className="text-[11px] text-muted-foreground" style={font}>What {displayName} is, as it reads onchain right now.</p>
              </div>
              {!live ? (
                failed ? (
                  <p className="text-[11px] text-muted-foreground" style={font} role="status">Could not read this BOOA right now. Try again in a moment.</p>
                ) : (
                  <div className="space-y-2">
                    <div className="h-3 w-2/3 rounded bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
                    <div className="h-3 w-1/2 rounded bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
                  </div>
                )
              ) : (
                <>
                  {get('Vibe') && (
                    <div className="space-y-1.5">
                      <p className={LABEL} style={font}>Vibe</p>
                      <p className="text-sm text-foreground leading-relaxed max-w-2xl" style={{ ...font, overflowWrap: 'anywhere' }}>{get('Vibe')}</p>
                    </div>
                  )}
                  {get('Description') && (
                    <div className="space-y-1.5">
                      <p className={LABEL} style={font}>Description</p>
                      <p className="text-xs text-foreground/80 leading-relaxed max-w-2xl" style={{ ...font, overflowWrap: 'anywhere' }}>{get('Description')}</p>
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-5 border-t border-neutral-100 dark:border-neutral-800">
                    {TRAIT_GROUPS.map(([label, type]) => {
                      const items = all(type);
                      return (
                        <div key={label} className="space-y-1.5">
                          <p className={LABEL} style={font}>{label} <span className="opacity-60">{items.length}</span></p>
                          <div className="flex flex-wrap gap-1">
                            {items.length > 0
                              ? items.map((s) => <span key={s} className={CHIP} style={{ ...font, overflowWrap: 'anywhere' }}>{s}</span>)
                              : <span className={`${CHIP} opacity-50`} style={font}>None</span>}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {section === 'rewind' && (
            <div className={`${CARD} p-5 space-y-4`}>
              <div className="space-y-1">
                <p className="text-sm text-foreground" style={font}>Rewind</p>
                <p className="text-[11px] text-muted-foreground" style={font}>Every look {displayName} has had, from the original to now. Open one to save or share its card.</p>
              </div>
              {onShape
                ? <p className="text-[11px] text-muted-foreground" style={font}>Still on Shape.</p>
                : <Rewind tokenId={Number(token.tokenId)} framed />}
            </div>
          )}

          {section === 'export' && (
            <div className={`${CARD} p-5 space-y-4`}>
              <div className="space-y-1">
                <p className="text-sm text-foreground" style={font}>Export</p>
                <p className="text-[11px] text-muted-foreground" style={font}>Files built from the live onchain identity. They follow every saved change.</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {EXPORTS.map(([file, title, ext, desc]) => (
                  <div key={file} className="rounded-md border border-neutral-200 dark:border-neutral-800 p-3 flex flex-col gap-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs text-foreground" style={font}>{title}</span>
                      <span className="text-[10px] text-muted-foreground" style={font}>{ext}</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-relaxed flex-1" style={font}>{desc}</p>
                    <a href={`/api/v1/booas/${tokenId}/${file}`} download={`booa-${tokenId}-${file}`} className={`${PILL} self-start`} style={font}>
                      {file === 'openclaw.zip' && <Image src="/openclaw.svg" alt="" width={12} height={12} />} Download
                    </a>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-muted-foreground leading-relaxed rounded-md bg-neutral-100 dark:bg-neutral-900 px-3 py-2.5" style={font}>
                Agents can read the same files without a download at{' '}
                <a href={`/api/v1/booas/${tokenId}`} target="_blank" rel="noopener noreferrer" className="text-foreground underline">booa.app/api/v1/booas/{tokenId}</a>.
              </p>
            </div>
          )}
        </div>
      </div>

      {zoom && src && (
        <div className="fixed inset-0 z-50 bg-neutral-900/95 flex items-center justify-center p-8" onClick={() => setZoom(false)}>
          <button onClick={() => setZoom(false)} className="absolute top-6 right-6 text-white hover:scale-110 transition-transform z-10" aria-label="Close">
            <X className="w-8 h-8" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={displayName} className="max-h-[85vh] max-w-[85vw] object-contain" style={{ imageRendering: 'pixelated' }} onClick={(e) => e.stopPropagation()} />
        </div>
      )}
    </>
  );
}
