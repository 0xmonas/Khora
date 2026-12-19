'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Link from 'next/link';
import { useAccount, useChainId, useSwitchChain, useWriteContract, usePublicClient, useReadContract } from 'wagmi';
import { mainnet } from 'wagmi/chains';
import Image from 'next/image';
import { ArrowLeft, Loader2, Check, ArrowUpRight, RefreshCw, AlertTriangle, RotateCcw, X } from 'lucide-react';
import { Header } from '@/components/layouts/Header';
import { Footer } from '@/components/layouts/Footer';
import { ConnectPrompt } from '@/components/features/generator/components/ConnectPrompt';
import { awakenedHere } from '@/lib/awakened-here';
import { getBooaEthAddress } from '@/lib/contracts/booa-eth';
import { BOOA_CONFIG_ABI, OVERRIDE_COMPONENTS, LIMITS, KEEP, getBooaConfigAddress, vibeError, encodeBg, decodeBg } from '@/lib/contracts/booa-config';
import { decodeAbiParameters } from 'viem';
import { BOOA_PERSONALITY, BOOA_BOUNDARIES, PERSONALITY_LIST, BOUNDARY_LIST, type BooaCategory } from '@/lib/booa-taxonomy';
import { OASF_SKILLS, OASF_DOMAINS } from '@/lib/oasf-taxonomy';
import { AgentRecords } from '@/components/features/AgentRecords';
import { BOOA_PALETTES, C64, LEVELS, posterize, renderPreview, renderGrid, svgToGrid, bgSlot, outsideMask, type PaintEntry } from '@/lib/booa-palettes';
import { BOOA_V2_STORAGE_ABI, getV2StorageAddress } from '@/lib/contracts/booa-v2';
import { traitsToAgent } from '@/utils/helpers/exportFormats';
import { hexToBytes, hexToString } from 'viem';
import { BOOA_PAINT_ABI, getBooaPaintAddress, encodePaint, decodePaint } from '@/lib/contracts/booa-paint';
import { PaintCanvas, type PaintAiResult } from '@/components/features/booa/PaintCanvas';
import { sfx } from '@/lib/sounds';
import { downloadFormat } from '@/components/features/booa/TokenDetail';
import { LinkAgentWalletModal } from '@/components/features/booa/LinkAgentWalletModal';
import { getAdapterAddress } from '@/lib/contracts/booa-adapter';

const font = { fontFamily: 'var(--font-departure-mono)' };
const ETH_SCAN = 'https://etherscan.io';

interface BOOA { contractAddress: string; tokenId: string; name: string; image: string }
interface Agent { name?: string; vibe?: string; personality?: string[]; boundaries?: string[]; skills?: string[]; domains?: string[] }
interface Attr { trait_type: string; value: string }
interface Registry { verified: boolean; agentWallet: string | null; stale: boolean; setBy: string | null; services: number; skills: number }
interface Live { attributes: Attr[]; agent: { agentId: number; awakenedAt: number | null; agentWallet: string | null } | null }
type Section = 'profile' | 'configure' | 'export';
type Tab = 'look' | 'voice' | 'traits' | 'history';
type View = 'preview' | 'onchain' | 'original';

const CARD = 'rounded-lg border border-neutral-200 dark:border-neutral-800 bg-background';
const LABEL = 'text-[10px] uppercase tracking-wider text-muted-foreground';
const PILL = 'inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 text-muted-foreground hover:border-neutral-400 dark:hover:border-neutral-600 hover:text-foreground transition-colors disabled:opacity-30';
const WARN = 'rounded-md border border-amber-400/50 bg-amber-400/10 text-amber-700 dark:text-amber-300';
const svgUrl = (s: string) => `data:image/svg+xml,${encodeURIComponent(s)}`;
const SECTIONS: [Section, string, string][] = [
  ['profile', 'Profile', 'What it is, onchain now'],
  ['configure', 'Configure', 'Look, paint, voice, traits'],
  ['export', 'Export', 'Files for agents and apps'],
];
const TABS: [Tab, string][] = [['look', 'Look'], ['voice', 'Voice'], ['traits', 'Traits'], ['history', 'History']];
const TRAIT_GROUPS = [['Personality', 'Personality', 'personality'], ['Boundaries', 'Boundary', 'boundaries'], ['Skills', 'Skill', 'skills'], ['Domains', 'Domain', 'domains']] as const;
const EXPORTS = [
  ['json', 'Agent JSON', '.json', 'Name, vibe, traits and skills in one file. Works with most agent tools.'],
  ['erc8004', 'ERC-8004 registration', '.json', 'The registration file an ERC-8004 registry and 8004scan read.'],
  ['openclaw', 'OpenClaw', '.zip', 'A ready agent folder: soul.md, identity.md and the art.'],
  ['svg', 'Art', '.svg', 'The live onchain art, with your palette, background and paint.'],
] as const;

const SKILL_LIST = OASF_SKILLS.flatMap((c) => c.items.map((i) => i.label));
const DOMAIN_LIST = OASF_DOMAINS.flatMap((c) => c.items.map((i) => i.label));
const SKILL_CATS: BooaCategory[] = OASF_SKILLS.map((c) => ({ label: c.label, items: c.items.map((i) => i.label) }));
const DOMAIN_CATS: BooaCategory[] = OASF_DOMAINS.map((c) => ({ label: c.label, items: c.items.map((i) => i.label) }));

const THUMB_CHUNK = 20;
const toGrid = (hex: `0x${string}`): Uint8Array | null => {
  const b = hexToBytes(hex);
  if (b.length !== 2048) return null;
  const g = new Uint8Array(4096);
  for (let i = 0; i < 2048; i++) { g[i * 2] = b[i] >> 4; g[i * 2 + 1] = b[i] & 15; }
  return g;
};

const toIdx = (list: string[], picked: string[]) =>
  picked.map((p) => list.indexOf(p)).filter((i) => i >= 0).sort((a, b) => a - b);
const fromIdx = (list: string[], idx: readonly number[]) => idx.map((i) => list[i]).filter(Boolean);

interface Form { palette: number; levels: number; bg: string; keep: number; vibe: string; personality: string[]; boundaries: string[]; skills: string[]; domains: string[] }

type Step = 'idle' | 'switching' | 'saving' | 'done' | 'error';

function PickList({ title, cats, max, picked, onChange, original, keep, onKeep }: {
  title: string; cats: BooaCategory[]; max: number; picked: string[]; onChange: (v: string[]) => void;
  original: string[]; keep: boolean; onKeep: (v: boolean) => void;
}) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const lq = q.toLowerCase();
  const toggle = (item: string) => {
    sfx.playClick();
    if (picked.includes(item)) return onChange(picked.filter((p) => p !== item));
    if (picked.length >= max) return;
    onChange([...picked, item]);
  };
  return (
    <div className="space-y-2 rounded-md border border-neutral-200 dark:border-neutral-800 p-3">
      <div className="flex items-center justify-between">
        <span className="text-xs text-foreground" style={font}>{title}</span>
        <span className="text-[10px] text-muted-foreground/60" style={font}>{picked.length}/{max}</span>
      </div>
      {original.length > 0 && (
        <div className="flex items-start justify-between gap-2">
          <p className="text-[10px] text-muted-foreground/60 line-clamp-2" style={font} title={original.join(', ')}>
            Mint: {original.join(' · ')}
          </p>
          <button onClick={() => { sfx.playClick(); onKeep(!keep); }} disabled={picked.length === 0} title={picked.length === 0 ? 'Nothing picked, mint values stay' : keep ? 'Your picks are added to the mint values' : 'Your picks replace the mint values'}
            className={`text-[10px] px-2 py-0.5 rounded-md border shrink-0 transition-colors disabled:opacity-40 ${keep ? 'border-neutral-900 dark:border-neutral-100 text-foreground' : 'border-neutral-200 dark:border-neutral-800 text-muted-foreground hover:border-neutral-400 dark:hover:border-neutral-600'}`} style={font}>
            {picked.length === 0 ? 'mint stays' : keep ? 'keeps mint' : 'replaces mint'}
          </button>
        </div>
      )}
      {picked.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {picked.map((p) => (
            <button key={p} onClick={() => toggle(p)} className="text-[10px] px-2 py-0.5 rounded-md bg-neutral-900 dark:bg-neutral-700 text-white hover:opacity-80" style={font}>
              {p} ×
            </button>
          ))}
        </div>
      )}
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search"
        className="w-full text-[11px] px-2 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 bg-transparent outline-none focus:border-neutral-400 dark:focus:border-neutral-600" style={font} />
      <div className="max-h-44 overflow-y-auto rounded-md border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-100 dark:divide-neutral-800">
        {cats.map((c) => {
          const items = lq ? c.items.filter((i) => i.toLowerCase().includes(lq)) : c.items;
          if (items.length === 0) return null;
          const isOpen = !!lq || open === c.label;
          return (
            <div key={c.label}>
              <button onClick={() => setOpen(isOpen && !lq ? null : c.label)} className="w-full text-left text-[10px] px-2 py-1.5 text-muted-foreground hover:text-foreground" style={font}>
                {c.label} <span className="opacity-50">({items.length})</span>
              </button>
              {isOpen && (
                <div className="flex flex-wrap gap-1 px-2 pb-2">
                  {items.map((i) => {
                    const on = picked.includes(i);
                    return (
                      <button key={i} onClick={() => toggle(i)} disabled={!on && picked.length >= max}
                        className={`text-[10px] px-2 py-0.5 rounded-md border transition-colors disabled:opacity-30 ${on ? 'border-neutral-900 dark:border-neutral-100 text-foreground' : 'border-neutral-200 dark:border-neutral-800 text-muted-foreground hover:border-neutral-400 dark:hover:border-neutral-600'}`} style={font}>
                        {i}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface ArtChange { part: 'paint' | 'look'; action: 'set' | 'clear' | 'flag' | 'unflag'; by: string | null; owner: string | null; pixels: number | null; tx: string; logIndex: number; at: number | null }

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

function describeChange(c: ArtChange): string {
  const part = c.part === 'paint' ? 'Paint' : 'Look';
  if (c.action === 'set') return c.part === 'paint' ? `Paint saved · ${c.pixels} px` : 'Look saved';
  if (c.action === 'clear') return `${part} reset to original`;
  return `${part} ${c.action === 'flag' ? 'hidden' : 'shown again'} by moderation`;
}

function ArtHistory({ tokenId, you }: { tokenId: string; you?: string }) {
  const [state, setState] = useState<{ changes: ArtChange[]; complete: boolean } | 'loading' | 'error'>('loading');
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setState('loading');
    const load = (retry: boolean) => fetch(`/api/v1/booas/${tokenId}/history`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => { if (alive) setState({ changes: d.changes, complete: d.complete }); })
      .catch(() => {
        if (!alive) return;
        if (retry) timer = setTimeout(() => load(false), 3000);
        else setState('error');
      });
    load(true);
    return () => { alive = false; clearTimeout(timer); };
  }, [tokenId]);
  const who = (a: string) => (you && a === you.toLowerCase() ? 'you' : short(a));

  return (
    <div className="space-y-3 max-w-2xl">
      <p className="text-[11px] text-muted-foreground leading-relaxed" style={font}>
        Every Paint and Look change saved onchain for this BOOA. A change shows only while the wallet that saved it holds the BOOA; after a transfer the new holder can restore it and save it as theirs.
      </p>
      {state === 'loading' ? (
        <p className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground" style={font}><Loader2 className="w-3 h-3 animate-spin" /> Reading onchain history</p>
      ) : state === 'error' ? (
        <p className="text-[11px] text-red-400" style={font}>History is unavailable right now. Try again in a minute.</p>
      ) : (
        <>
          {!state.complete && <p className="text-[11px] text-amber-700 dark:text-amber-300" style={font}>Still catching up with the chain, older changes may be missing.</p>}
          {state.changes.length === 0 ? (
            <p className="text-[11px] text-muted-foreground" style={font}>No changes yet. This BOOA shows its original art.</p>
          ) : (
            <ul className="divide-y divide-neutral-100 dark:divide-neutral-800 border border-neutral-100 dark:border-neutral-800 rounded-md">
              {state.changes.map((c) => (
                <li key={`${c.tx}:${c.logIndex}`} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs text-foreground" style={font}>{describeChange(c)}</p>
                    <p className="text-[10px] text-muted-foreground" style={font}>
                      {c.at ? new Date(c.at).toLocaleString() : 'date unknown'}
                      {c.by && <> · by {who(c.by)}</>}
                      {c.owner && c.by && c.owner !== c.by && <> for {who(c.owner)}</>}
                    </p>
                  </div>
                  <a href={`${ETH_SCAN}/tx/${c.tx}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground transition-colors" style={font}>
                    Transaction <ArrowUpRight className="w-3 h-3" />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

export default function MyBooasPage() {
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const { switchChainAsync } = useSwitchChain();
  const { writeContractAsync } = useWriteContract();
  const publicClient = usePublicClient({ chainId: mainnet.id });

  const [boois, setBoois] = useState<BOOA[]>([]);
  const [shapeCount, setShapeCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<BOOA | null>(null);
  const [svg, setSvg] = useState('');
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const bitmapsRef = useRef<Record<string, Uint8Array>>({});
  const [agent, setAgent] = useState<Agent | null>(null);

  const [palette, setPalette] = useState(0);
  const [levels, setLevels] = useState<number>(16);
  const [bg, setBg] = useState('');
  const [paintEntries, setPaintEntries] = useState<PaintEntry[]>([]);
  const [paintBaseline, setPaintBaseline] = useState<PaintEntry[]>([]);
  const [keep, setKeep] = useState(0);
  const [agentByToken, setAgentByToken] = useState<Record<string, number>>({});
  const [vibe, setVibe] = useState('');
  const [personality, setPersonality] = useState<string[]>([]);
  const [boundaries, setBoundaries] = useState<string[]>([]);
  const [skills, setSkills] = useState<string[]>([]);
  const [domains, setDomains] = useState<string[]>([]);

  const [baseline, setBaseline] = useState<Form | null>(null);
  const [initFor, setInitFor] = useState<string | null>(null);
  const [step, setStep] = useState<Step>('idle');
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [txHash, setTxHash] = useState<string | null>(null);
  const [section, setSection] = useState<Section>('profile');
  const [tab, setTab] = useState<Tab>('look');
  const [view, setView] = useState<View>('preview');
  const [reviewOpen, setReviewOpen] = useState(false);
  const [ack, setAck] = useState(false);
  const [zoom, setZoom] = useState(false);
  const [live, setLive] = useState<Live | null>(null);
  const [liveKey, setLiveKey] = useState(0);
  const [aiFree, setAiFree] = useState<boolean | null>(null);
  const [justAwoke, setJustAwoke] = useState<string | null>(null);
  const [reg, setReg] = useState<Registry | null | 'error'>(null);
  const [regKey, setRegKey] = useState(0);
  const [linkOpen, setLinkOpen] = useState(false);
  const [pickQ, setPickQ] = useState('');
  const [pickFilter, setPickFilter] = useState<'all' | 'agent' | 'asleep'>('all');
  const stripRef = useRef<HTMLDivElement>(null);

  const booaEth = getBooaEthAddress();
  const configAddress = getBooaConfigAddress();
  const paintAddress = getBooaPaintAddress();
  const adapterAddress = getAdapterAddress(mainnet.id);
  const onEthereum = chainId === mainnet.id;
  const busy = step === 'saving' || step === 'switching';
  const vibeErr = vibeError(vibe);
  const vibeBytes = new TextEncoder().encode(vibe).length;

  const { data: cfg, refetch: refetchCfg } = useReadContract({
    address: configAddress ?? undefined,
    abi: BOOA_CONFIG_ABI,
    functionName: 'getConfig',
    args: selected ? [BigInt(selected.tokenId)] : undefined,
    chainId: mainnet.id,
    query: { enabled: !!configAddress && !!selected },
  });
  const customized = !!cfg && cfg[1] === true;
  const cfgReady = !configAddress || cfg !== undefined;
  const { data: rawCfg } = useReadContract({
    address: configAddress ?? undefined,
    abi: BOOA_CONFIG_ABI,
    functionName: 'raw',
    args: selected ? [BigInt(selected.tokenId)] : undefined,
    chainId: mainnet.id,
    query: { enabled: !!configAddress && !!selected && cfgReady && !customized },
  });
  const { data: flagged } = useReadContract({
    address: configAddress ?? undefined,
    abi: BOOA_CONFIG_ABI,
    functionName: 'contentFlag',
    args: selected ? [BigInt(selected.tokenId)] : undefined,
    chainId: mainnet.id,
    query: { enabled: !!configAddress && !!selected && cfgReady && !customized },
  });
  const [previous, setPrevious] = useState<{ form: Form; by: string } | null>(null);
  const { data: paletteCount } = useReadContract({
    address: configAddress ?? undefined,
    abi: BOOA_CONFIG_ABI,
    functionName: 'paletteCount',
    chainId: mainnet.id,
    query: { enabled: !!configAddress },
  });
  const onchainPalettes = paletteCount === undefined ? BOOA_PALETTES.length : Number(paletteCount);

  const present = (personality.length ? KEEP.personality : 0) | (boundaries.length ? KEEP.boundaries : 0) | (skills.length ? KEEP.skills : 0) | (domains.length ? KEEP.domains : 0);
  const form: Form = useMemo(() => ({ palette, levels, bg, keep: keep & present, vibe, personality, boundaries, skills, domains }), [palette, levels, bg, keep, present, vibe, personality, boundaries, skills, domains]);
  const settingsDirty = !!baseline && JSON.stringify(form) !== JSON.stringify(baseline);
  const applyForm = (f: Form) => {
    setPalette(f.palette); setLevels(f.levels); setBg(f.bg); setKeep(f.keep); setVibe(f.vibe); setPersonality(f.personality);
    setBoundaries(f.boundaries); setSkills(f.skills); setDomains(f.domains);
  };

  const load = useCallback(async (fresh = false) => {
    if (!address || !booaEth) { setBoois([]); setShapeCount(0); return; }
    const params = new URLSearchParams(window.location.search);
    const highlight = params.get('highlight');
    const arrived = params.get('awakened') === '1' || !!highlight;
    setLoading(true);
    setSelected(null);
    try {
      const [ethRes, shapeRes, awkRes] = await Promise.all([
        fetch(`/api/fetch-nfts?address=${address}&chain=ethereum&contract=${booaEth}`),
        fetch(`/api/migration/holdings/${address}`).catch(() => null),
        fetch(`/api/awakened?chainId=${mainnet.id}${fresh || arrived ? '&fresh=1' : ''}`).catch(() => null),
      ]);
      const map: Record<string, number> = {};
      if (awkRes && awkRes.ok) {
        try {
          const awk = await awkRes.json();
          for (const a of awk.agents || []) map[String(a.tokenId)] = Number(a.agentId);
        } catch {}
      }
      for (const [tokenId, agentId] of Object.entries(awakenedHere())) if (agentId > 0 && !map[tokenId]) map[tokenId] = agentId;
      setAgentByToken(map);
      const ethData = await ethRes.json();
      const owned: BOOA[] = (Array.isArray(ethData.nfts) ? ethData.nfts as BOOA[] : [])
        .sort((a, b) => (Number(!!map[b.tokenId]) - Number(!!map[a.tokenId])) || (Number(a.tokenId) - Number(b.tokenId)));
      setBoois(owned);
      if (shapeRes && shapeRes.ok) {
        const shapeData = await shapeRes.json();
        setShapeCount(Array.isArray(shapeData.tokenIds) ? shapeData.tokenIds.length : 0);
      } else setShapeCount(0);
      const want = params.get('token');
      const pre = want ? owned.find((n) => n.tokenId === want)
        : highlight ? owned.find((n) => n.tokenId === highlight) ?? owned.find((n) => String(map[n.tokenId]) === highlight)
        : null;
      if (pre && want && !arrived) setSection('configure');
      setJustAwoke(pre && arrived && map[pre.tokenId] ? pre.tokenId : null);
      setSelected(pre ?? owned[0] ?? null);
    } catch {
      setBoois([]); setShapeCount(0);
    } finally {
      setLoading(false);
    }
  }, [address, booaEth]);

  useEffect(() => { void load(); }, [load, chainId]);

  const renderThumbs = useCallback(async (ids: string[]) => {
    if (!publicClient || ids.length === 0) return;
    const storage = getV2StorageAddress(mainnet.id);
    for (let i = 0; i < ids.length; i += THUMB_CHUNK) {
      const chunk = ids.slice(i, i + THUMB_CHUNK);
      const contracts = chunk.flatMap((id) => [
        { address: storage, abi: BOOA_V2_STORAGE_ABI, functionName: 'getImageData', args: [BigInt(id)] },
        ...(configAddress ? [{ address: configAddress, abi: BOOA_CONFIG_ABI, functionName: 'getConfig', args: [BigInt(id)] }] : []),
        ...(paintAddress ? [{ address: paintAddress, abi: BOOA_PAINT_ABI, functionName: 'getPaint', args: [BigInt(id)] }] : []),
      ]) as Parameters<typeof publicClient.multicall>[0]['contracts'];
      const per = 1 + (configAddress ? 1 : 0) + (paintAddress ? 1 : 0);
      let res;
      try { res = await publicClient.multicall({ contracts, allowFailure: true }); } catch { continue; }
      const next: Record<string, string> = {};
      chunk.forEach((id, k) => {
        const bm = res[k * per];
        if (bm.status !== 'success') return;
        const grid = toGrid(bm.result as `0x${string}`);
        if (!grid) return;
        bitmapsRef.current[id] = grid;
        let pal = C64; let bgHex = ''; let strokes: PaintEntry[] = [];
        let j = k * per + 1;
        if (configAddress) {
          const c = res[j++];
          if (c.status === 'success') {
            const [o, active] = c.result as unknown as [{ palette: number; levels: number; bg: number }, boolean];
            if (active) { pal = posterize(BOOA_PALETTES[o.palette]?.colors ?? C64, o.levels === 0 ? 16 : o.levels); bgHex = decodeBg(o.bg); }
          }
        }
        if (paintAddress) {
          const pr = res[j++];
          if (pr.status === 'success') {
            const [data, active] = pr.result as unknown as [`0x${string}`, boolean];
            if (active) strokes = decodePaint(data);
          }
        }
        next[id] = `data:image/svg+xml,${encodeURIComponent(renderGrid(grid, pal, bgHex, strokes))}`;
      });
      setThumbs((prev) => ({ ...prev, ...next }));
    }
  }, [publicClient, configAddress, paintAddress]);

  useEffect(() => { void renderThumbs(boois.map((b) => b.tokenId)); }, [boois, renderThumbs]);

  useEffect(() => {
    if (!selected) { setSvg(''); setAgent(null); return; }
    const id = Number(selected.tokenId);
    let alive = true;
    setSvg(''); setAgent(null); setLive(null); setStep('idle'); setError(null); setTxHash(null);
    setReviewOpen(false); setAck(false); setView('preview'); setLinkOpen(false);
    const storage = getV2StorageAddress(mainnet.id);
    const cached = bitmapsRef.current[selected.tokenId];
    Promise.all([
      cached
        ? Promise.resolve(cached)
        : publicClient
          ? publicClient.readContract({ address: storage, abi: BOOA_V2_STORAGE_ABI, functionName: 'getImageData', args: [BigInt(id)] })
            .then((hex) => toGrid(hex as `0x${string}`)).catch(() => null)
          : Promise.resolve(null),
      publicClient
        ? publicClient.readContract({ address: storage, abi: BOOA_V2_STORAGE_ABI, functionName: 'getTraits', args: [BigInt(id)] })
          .then((hex) => traitsToAgent(JSON.parse(hexToString(hex as `0x${string}`))) as Agent).catch(() => null)
        : Promise.resolve(null),
    ]).then(([grid, a]) => {
      if (!alive) return;
      if (grid) { bitmapsRef.current[selected.tokenId] = grid; setSvg(renderGrid(grid, C64, '')); }
      setAgent(a);
    });
    setInitFor(null); setBaseline(null);
    return () => { alive = false; };
  }, [selected, publicClient]);

  useEffect(() => {
    if (!selected) return;
    let alive = true;
    fetch(`/api/v1/booas/${selected.tokenId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (alive && d) setLive({ attributes: Array.isArray(d.attributes) ? d.attributes : [], agent: d.agent ?? null }); })
      .catch(() => {});
    return () => { alive = false; };
  }, [selected, liveKey]);

  useEffect(() => {
    setAiFree(null);
    if (!selected) return;
    let alive = true;
    fetch(`/api/paint-ai?tokenId=${selected.tokenId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (alive && typeof d?.free === 'boolean') setAiFree(d.free); })
      .catch(() => {});
    return () => { alive = false; };
  }, [selected]);

  useEffect(() => {
    setReg(null);
    if (!selected || !agentByToken[selected.tokenId]) return;
    let alive = true;
    fetch(`/api/agent-registry/${mainnet.id}/${selected.tokenId}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => {
        if (!alive) return;
        setReg({
          verified: !!d.verified,
          agentWallet: typeof d.agentWallet === 'string' ? d.agentWallet : null,
          stale: !!d.agentWalletStale,
          setBy: typeof d.agentWalletSetBy === 'string' ? d.agentWalletSetBy : null,
          services: Array.isArray(d.services) ? d.services.length : 0,
          skills: Array.isArray(d.skills) ? d.skills.length : 0,
        });
      })
      .catch(() => { if (alive) setReg('error'); });
    return () => { alive = false; };
  }, [selected, agentByToken, regKey]);

  const mintForm = useCallback((a: Agent | null): Form => ({
    palette: 0,
    levels: 16,
    bg: '',
    keep: 0,
    vibe: a?.vibe || '',
    personality: (a?.personality || []).filter((p) => PERSONALITY_LIST.includes(p)).slice(0, LIMITS.personality),
    boundaries: (a?.boundaries || []).filter((p) => BOUNDARY_LIST.includes(p)).slice(0, LIMITS.boundaries),
    skills: (a?.skills || []).filter((p) => SKILL_LIST.includes(p)).slice(0, LIMITS.skills),
    domains: (a?.domains || []).filter((p) => DOMAIN_LIST.includes(p)).slice(0, LIMITS.domains),
  }), []);

  useEffect(() => {
    if (!selected || !agent || !cfgReady || initFor === selected.tokenId) return;
    const mint = mintForm(agent);
    let f = mint;
    if (customized && cfg) {
      const o = cfg[0];
      f = {
        palette: o.palette,
        levels: o.levels === 0 ? 16 : o.levels,
        bg: decodeBg(o.bg),
        keep: o.keep,
        vibe: o.vibe || mint.vibe,
        personality: o.personality.length ? fromIdx(PERSONALITY_LIST, o.personality) : mint.personality,
        boundaries: o.boundaries.length ? fromIdx(BOUNDARY_LIST, o.boundaries) : mint.boundaries,
        skills: o.skills.length ? fromIdx(SKILL_LIST, o.skills) : mint.skills,
        domains: o.domains.length ? fromIdx(DOMAIN_LIST, o.domains) : mint.domains,
      };
    }
    applyForm(f); setBaseline(f); setInitFor(selected.tokenId);
  }, [selected, agent, cfg, cfgReady, customized, initFor, mintForm]);

  const boundAgent = selected ? agentByToken[selected.tokenId] : undefined;

  const { data: onchainPaint, refetch: refetchPaint } = useReadContract({
    address: paintAddress ?? undefined,
    abi: BOOA_PAINT_ABI,
    functionName: 'getPaint',
    args: selected ? [BigInt(selected.tokenId)] : undefined,
    chainId: mainnet.id,
    query: { enabled: !!paintAddress && !!selected },
  });
  const paintHidden = !!onchainPaint && !onchainPaint[1];
  const { data: rawPaint } = useReadContract({
    address: paintAddress ?? undefined,
    abi: BOOA_PAINT_ABI,
    functionName: 'raw',
    args: selected ? [BigInt(selected.tokenId)] : undefined,
    chainId: mainnet.id,
    query: { enabled: !!paintAddress && !!selected && paintHidden },
  });
  const { data: paintFlagged } = useReadContract({
    address: paintAddress ?? undefined,
    abi: BOOA_PAINT_ABI,
    functionName: 'paintFlag',
    args: selected ? [BigInt(selected.tokenId)] : undefined,
    chainId: mainnet.id,
    query: { enabled: !!paintAddress && !!selected && paintHidden },
  });
  const [previousPaint, setPreviousPaint] = useState<{ entries: PaintEntry[]; by: string } | null>(null);
  useEffect(() => {
    setPreviousPaint(null);
    const ptr = rawPaint?.ptr;
    if (!paintHidden || paintFlagged !== false || !publicClient || !ptr || /^0x0+$/.test(ptr)) return;
    let alive = true;
    publicClient.getCode({ address: ptr }).then((code) => {
      if (!alive || !code || code.length < 4) return;
      const entries = decodePaint(code.slice(4));
      if (entries.length) setPreviousPaint({ entries, by: rawPaint.setBy });
    }).catch(() => null);
    return () => { alive = false; };
  }, [paintHidden, paintFlagged, publicClient, rawPaint]);
  const paintGrid = useMemo(() => (svg ? svgToGrid(svg) : null), [svg]);
  const paintMeta = useMemo(() => {
    if (!paintGrid) return null;
    const bgIdx = bgSlot(paintGrid);
    const mask = outsideMask(paintGrid, bgIdx);
    let figure = 0;
    for (let i = 0; i < 4096; i++) if (paintGrid[i] !== bgIdx) figure++;
    return { bgIdx, mask, cap: figure };
  }, [paintGrid]);
  useEffect(() => {
    const entries = onchainPaint && onchainPaint[1] ? decodePaint(onchainPaint[0]) : [];
    setPaintEntries(entries); setPaintBaseline(entries);
  }, [onchainPaint, selected]);
  const paintDirty = encodePaint(paintEntries) !== encodePaint(paintBaseline);
  const painted = paintBaseline.length > 0;
  const dirty = settingsDirty || paintDirty;
  const txCount = (settingsDirty ? 1 : 0) + (paintDirty ? 1 : 0);

  const changes = useMemo(() => {
    const out: { label: string; from?: string; to: string }[] = [];
    if (!baseline) return out;
    const pal = (i: number) => BOOA_PALETTES[i]?.name ?? `#${i}`;
    const bgName = (b: string) => (b === '' ? 'Original' : b === 'transparent' ? 'Transparent' : `#${b}`);
    if (form.palette !== baseline.palette) out.push({ label: 'Palette', from: pal(baseline.palette), to: pal(form.palette) });
    if (form.levels !== baseline.levels) out.push({ label: 'Tones', from: String(baseline.levels), to: String(form.levels) });
    if (form.bg !== baseline.bg) out.push({ label: 'Background', from: bgName(baseline.bg), to: bgName(form.bg) });
    if (form.vibe !== baseline.vibe) out.push({ label: 'Vibe', from: baseline.vibe, to: form.vibe });
    for (const [label, , k] of TRAIT_GROUPS) {
      const add = form[k].filter((x) => !baseline[k].includes(x));
      const rm = baseline[k].filter((x) => !form[k].includes(x));
      if (add.length || rm.length) out.push({ label, to: [...add.map((x) => `+ ${x}`), ...rm.map((x) => `- ${x}`)].join(', ') });
    }
    if (form.keep !== baseline.keep) {
      const kept = TRAIT_GROUPS.filter(([, , k]) => form.keep & KEEP[k]).map(([label]) => label);
      out.push({ label: 'Mint traits', to: kept.length ? `kept for ${kept.join(', ')}` : 'replaced' });
    }
    if (paintDirty) out.push({ label: 'Paint', from: `${paintBaseline.length} px`, to: paintEntries.length ? `${paintEntries.length} px` : 'removed' });
    return out;
  }, [form, baseline, paintDirty, paintEntries, paintBaseline]);
  const vibeChanged = !!baseline && form.vibe !== baseline.vibe;

  useEffect(() => {
    if (!zoom && !reviewOpen) return;
    const onEsc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setZoom(false); setReviewOpen(false); } };
    document.addEventListener('keydown', onEsc);
    return () => document.removeEventListener('keydown', onEsc);
  }, [zoom, reviewOpen]);

  useEffect(() => {
    setPrevious(null);
    const ptr = rawCfg?.ptr;
    if (!selected || !agent || customized || !publicClient || !ptr || /^0x0+$/.test(ptr)) return;
    let alive = true;
    publicClient.getCode({ address: ptr }).then((code) => {
      if (!alive || !code || code.length < 4) return;
      const [o] = decodeAbiParameters([{ type: 'tuple', components: OVERRIDE_COMPONENTS }], `0x${code.slice(4)}`);
      if (o.version !== 1) return;
      const mint = mintForm(agent);
      setPrevious({
        by: rawCfg.setBy,
        form: {
          palette: o.palette,
          levels: o.levels === 0 ? 16 : o.levels,
          bg: decodeBg(o.bg),
          keep: o.keep,
          vibe: o.vibe && !flagged ? o.vibe : mint.vibe,
          personality: o.personality.length ? fromIdx(PERSONALITY_LIST, o.personality) : mint.personality,
          boundaries: o.boundaries.length ? fromIdx(BOUNDARY_LIST, o.boundaries) : mint.boundaries,
          skills: o.skills.length ? fromIdx(SKILL_LIST, o.skills) : mint.skills,
          domains: o.domains.length ? fromIdx(DOMAIN_LIST, o.domains) : mint.domains,
        },
      });
    }).catch(() => null);
    return () => { alive = false; };
  }, [selected, agent, customized, publicClient, rawCfg, flagged, mintForm]);

  const runAi = useCallback(async (prompt: string, apiKey: string): Promise<PaintAiResult> => {
    if (!selected) throw new Error('Pick a BOOA first.');
    const res = await fetch('/api/paint-ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(apiKey ? { 'x-gemini-key': apiKey } : {}) },
      body: JSON.stringify({ tokenId: Number(selected.tokenId), prompt, palette, levels, bg, paint: paintEntries }),
    });
    const d = await res.json().catch(() => ({}));
    if (res.status === 402) setAiFree(false);
    if (!res.ok) throw new Error(d.error || 'AI paint failed.');
    if (!apiKey) setAiFree(!!d.free);
    return d as PaintAiResult;
  }, [selected, palette, levels, bg, paintEntries]);

  const previewSvg = useMemo(() => {
    if (!svg) return null;
    if (palette === 0 && levels >= 16 && !bg && paintEntries.length === 0) return svg;
    return renderPreview(svg, posterize(BOOA_PALETTES[palette].colors, levels), bg, paintEntries);
  }, [svg, palette, levels, bg, paintEntries]);

  const save = useCallback(async () => {
    if (!address || !selected || !configAddress || !publicClient || vibeErr || !boundAgent || !dirty) return;
    const id = BigInt(selected.tokenId);
    const total = txCount;
    let done = 0;
    try {
      setError(null);
      if (chainId !== mainnet.id) {
        setStep('switching'); setNote('Switch your wallet to Ethereum');
        await switchChainAsync({ chainId: mainnet.id });
      }
      setStep('saving');
      if (settingsDirty) {
        setNote(total > 1 ? `Saving look and words (1/${total})` : 'Saving look and words');
        const hash = customized && JSON.stringify(form) === JSON.stringify(mintForm(agent))
          ? await writeContractAsync({ chainId: mainnet.id, address: configAddress, abi: BOOA_CONFIG_ABI, functionName: 'clearConfig', args: [id] })
          : await writeContractAsync({
          chainId: mainnet.id, address: configAddress, abi: BOOA_CONFIG_ABI, functionName: 'setConfig',
          args: [id, {
            version: 1, palette, levels, agentId: boundAgent, bg: encodeBg(bg), keep: form.keep,
            vibe: vibe === (agent?.vibe || '') ? '' : vibe,
            personality: toIdx(PERSONALITY_LIST, personality),
            boundaries: toIdx(BOUNDARY_LIST, boundaries),
            skills: toIdx(SKILL_LIST, skills),
            domains: toIdx(DOMAIN_LIST, domains),
          }],
        });
        setNote('Confirming onchain');
        await publicClient.waitForTransactionReceipt({ hash });
        setBaseline(form); setTxHash(hash); done++;
        void refetchCfg();
      }
      if (paintDirty && paintAddress) {
        setNote(total > 1 ? `Saving paint (${done + 1}/${total})` : paintEntries.length ? 'Saving paint' : 'Clearing paint');
        const hash = paintEntries.length
          ? await writeContractAsync({ chainId: mainnet.id, address: paintAddress, abi: BOOA_PAINT_ABI, functionName: 'setPaint', args: [id, boundAgent, encodePaint(paintEntries)] })
          : await writeContractAsync({ chainId: mainnet.id, address: paintAddress, abi: BOOA_PAINT_ABI, functionName: 'clearPaint', args: [id] });
        setNote('Confirming onchain');
        await publicClient.waitForTransactionReceipt({ hash });
        setPaintBaseline(paintEntries); setTxHash(hash); done++;
        void refetchPaint();
      }
      void fetch(`/api/refresh-metadata/${selected.tokenId}`, { method: 'POST' }).catch(() => null).finally(() => setLiveKey((k) => k + 1));
      void renderThumbs([selected.tokenId]);
      setStep('done'); setNote('');
      sfx.playSuccess();
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Save failed.';
      setStep('error');
      setError((/user rejected|denied/i.test(msg) ? 'Transaction rejected in wallet.' : msg) + (done ? ` (${done}/${total} saved)` : ''));
      sfx.playError();
    }
  }, [address, selected, configAddress, paintAddress, publicClient, vibeErr, chainId, switchChainAsync, writeContractAsync, palette, levels, bg, boundAgent, vibe, agent, personality, boundaries, skills, domains, form, refetchCfg, refetchPaint, dirty, settingsDirty, paintDirty, txCount, paintEntries, renderThumbs, customized, mintForm]);

  const restoreOriginal = () => { sfx.playClick(); applyForm(mintForm(agent)); setPaintEntries([]); };
  const discard = () => { sfx.playClick(); if (baseline) applyForm(baseline); setPaintEntries(paintBaseline); };
  const reset = () => { setStep('idle'); setError(null); setTxHash(null); setNote(''); };

  const agentCount = boois.filter((b) => agentByToken[b.tokenId]).length;
  const shown = boois.filter((b) =>
    (pickFilter === 'all' || (pickFilter === 'agent') === !!agentByToken[b.tokenId]) &&
    (!pickQ || b.tokenId.startsWith(pickQ.replace(/^#/, ''))));

  useEffect(() => {
    const box = stripRef.current;
    const el = box?.querySelector<HTMLElement>('[data-on="true"]');
    if (!box || !el) return;
    box.scrollTop = el.offsetTop - box.clientHeight / 2 + el.clientHeight / 2;
  }, [selected, pickFilter, pickQ]);

  const confirmSave = () => { setReviewOpen(false); setAck(false); void save(); };

  const attrs = live?.attributes ?? [];
  const get = (t: string) => attrs.find((x) => x.trait_type === t)?.value;
  const all = (t: string) => attrs.filter((x) => x.trait_type === t).map((x) => x.value);
  const exportAgent = attrs.length ? traitsToAgent(attrs) : null;
  const agentId = live?.agent?.agentId ?? boundAgent;
  const regOk = reg && reg !== 'error' ? reg : null;
  const onchainSrc = selected ? thumbs[selected.tokenId] ?? null : null;
  const liveSvg = onchainSrc ? decodeURIComponent(onchainSrc.slice(onchainSrc.indexOf(',') + 1)) : null;
  const previewSrc = previewSvg ? svgUrl(previewSvg) : null;
  const shownSrc = section !== 'configure' ? onchainSrc ?? previewSrc
    : view === 'original' ? (svg ? svgUrl(svg) : null)
    : view === 'onchain' ? onchainSrc ?? previewSrc
    : previewSrc;
  const displayName = get('Name') || selected?.name || (selected ? `BOOA #${selected.tokenId}` : '');
  const saveLabel = txCount > 1 ? 'Save all onchain' : paintDirty && paintEntries.length === 0 ? 'Remove paint onchain' : 'Save onchain';
  const canSave = !busy && !!selected && !!configAddress && !!boundAgent && !vibeErr && dirty;

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />
      <main className="flex-1">
        <div className="p-4 md:p-8 lg:p-12">
          <div className="w-full lg:grid lg:grid-cols-12">
            <div className="hidden lg:block lg:col-span-1" />
            <div className="lg:col-span-10 space-y-6">

              <div className="space-y-3">
                <Link href="/studio" className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors" style={font}>
                  <ArrowLeft className="w-3 h-3" /> Studio
                </Link>
                <h1 className="text-2xl sm:text-3xl text-foreground" style={font}>My BOOAs</h1>
                <p className="text-sm text-muted-foreground leading-relaxed max-w-lg" style={font}>
                  Everything about the BOOAs in your wallet: what they are, how they look and talk, and the files agents read. Ethereum only.
                </p>
              </div>

              {!isConnected ? (
                <ConnectPrompt />
              ) : !booaEth ? (
                <div className={`${CARD} px-4 py-16 text-center`}>
                  <p className="text-xs text-muted-foreground" style={font}>BOOA on Ethereum is not configured yet.</p>
                </div>
              ) : loading && boois.length === 0 ? (
                <div className={`${CARD} flex flex-col items-center justify-center py-16 gap-3`}>
                  <div className="w-5 h-5 border-2 border-neutral-300 dark:border-neutral-700 border-t-transparent rounded-full animate-spin" />
                  <p className="text-xs text-muted-foreground" style={font}>Loading your BOOAs</p>
                </div>
              ) : boois.length === 0 ? (
                <div className={`${CARD} flex flex-col items-center justify-center py-16 gap-3 text-center px-6`}>
                  {shapeCount > 0 ? (
                    <>
                      <p className="text-xs text-foreground" style={font}>You hold {shapeCount} BOOA on Shape, but none on Ethereum yet.</p>
                      <p className="text-[11px] text-muted-foreground max-w-xs leading-relaxed" style={font}>Configuration lives on Ethereum. Migrate first, then come back here.</p>
                      <Link href="/migrate" className="mt-1 text-[11px] px-4 py-2 rounded-md bg-neutral-900 dark:bg-neutral-100 text-white dark:text-black hover:opacity-90 transition-opacity uppercase tracking-wider" style={font}>Migrate to Ethereum</Link>
                    </>
                  ) : (
                    <>
                      <p className="text-xs text-muted-foreground" style={font}>No BOOA in this wallet.</p>
                      <Link href="/booa/gallery" className="mt-1 text-[11px] text-muted-foreground underline hover:text-foreground transition-colors" style={font}>Browse the collection</Link>
                    </>
                  )}
                </div>
              ) : (
                <>
                  <div className={`${CARD} p-3 space-y-3`}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`${LABEL} mr-1`} style={font}>Your BOOAs</span>
                      <div className="inline-flex gap-1 p-1 rounded-md bg-neutral-100 dark:bg-neutral-900">
                        {([['all', 'All', boois.length], ['agent', 'Agents', agentCount], ['asleep', 'Asleep', boois.length - agentCount]] as const).map(([k, label, n]) => (
                          <button key={k} onClick={() => { sfx.playClick(); setPickFilter(k); }} aria-pressed={pickFilter === k}
                            className={`text-[10px] uppercase tracking-wider px-2.5 py-1 rounded transition-colors ${pickFilter === k ? 'bg-background dark:bg-neutral-700 text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`} style={font}>
                            {label} <span className="opacity-60">{n}</span>
                          </button>
                        ))}
                      </div>
                      <input value={pickQ} onChange={(e) => setPickQ(e.target.value.replace(/[^0-9#]/g, ''))} placeholder="Find #" aria-label="Find a BOOA by number" inputMode="numeric"
                        className="w-24 text-[11px] px-2.5 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 bg-transparent outline-none focus:border-neutral-400 dark:focus:border-neutral-600" style={font} />
                      <div className="flex items-center gap-1 ml-auto">
                        <Link href={`/studio/agent-chat${selected ? `?token=${selected.tokenId}` : ''}`} className={PILL} style={font}>Chat</Link>
                        <Link href="/booa/gallery?filter=mine" className={PILL} style={font}>Gallery</Link>
                        <button onClick={() => { sfx.playClick(); void load(true); }} disabled={loading || busy} aria-label="Refresh"
                          className="p-1.5 rounded-md text-muted-foreground/60 hover:text-foreground hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors disabled:opacity-30" title="Refresh">
                          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                        </button>
                      </div>
                    </div>
                    {shown.length === 0 ? (
                      <p className="text-[11px] text-muted-foreground py-3" style={font}>No BOOA matches.</p>
                    ) : (
                      <div ref={stripRef} className="relative grid grid-cols-[repeat(auto-fill,minmax(56px,1fr))] gap-2 max-h-56 overflow-y-auto p-0.5">
                        {shown.map((nft) => {
                          const on = selected?.tokenId === nft.tokenId;
                          const awake = !!agentByToken[nft.tokenId];
                          return (
                            <button key={nft.tokenId} data-on={on} onClick={() => { if (on) return; sfx.playClick(); setSelected(nft); }} disabled={busy && !on}
                              title={`BOOA #${nft.tokenId}${awake ? ' · agent' : ' · not awakened'}`} aria-label={`BOOA #${nft.tokenId}`} aria-pressed={on}
                              className={`relative aspect-square rounded-md overflow-hidden transition-all disabled:opacity-40 ${on ? 'ring-2 ring-neutral-900 dark:ring-neutral-100' : 'ring-1 ring-neutral-200 dark:ring-neutral-800 hover:ring-neutral-400 dark:hover:ring-neutral-600'}`}>
                              {thumbs[nft.tokenId] || nft.image ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={thumbs[nft.tokenId] ?? nft.image} alt="" className="w-full h-full object-cover" style={{ imageRendering: 'pixelated' }} />
                              ) : (
                                <span className="block w-full h-full bg-neutral-100 dark:bg-neutral-900" />
                              )}
                              <span className="absolute inset-x-0 bottom-0 bg-black/60 text-white text-[9px] leading-4 text-center" style={font}>#{nft.tokenId}</span>
                              {awake && <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-green-500 ring-1 ring-black/40" />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {selected && (
                    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)] gap-6 items-start">

                      <div className="space-y-4 lg:sticky lg:top-6">
                        <div className={`${CARD} p-4 space-y-4`}>
                          <button onClick={() => shownSrc && setZoom(true)} title="View full size"
                            className="block w-full aspect-square rounded-md overflow-hidden ring-1 ring-neutral-200 dark:ring-neutral-800 bg-neutral-50 dark:bg-neutral-900 hover:ring-neutral-400 dark:hover:ring-neutral-600 transition-all">
                            {shownSrc ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={shownSrc} alt={displayName} className="w-full h-full object-contain" style={{ imageRendering: 'pixelated' }} />
                            ) : (
                              <span className="block w-full h-full animate-pulse bg-neutral-100 dark:bg-neutral-800" />
                            )}
                          </button>
                          {section === 'configure' && (
                            <div className="grid grid-cols-3 gap-1 p-1 rounded-md bg-neutral-100 dark:bg-neutral-900">
                              {(['preview', 'onchain', 'original'] as const).map((v) => (
                                <button key={v} onClick={() => { sfx.playClick(); setView(v); }}
                                  className={`text-[10px] uppercase tracking-wider py-1.5 rounded transition-colors ${view === v ? 'bg-background dark:bg-neutral-700 text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`} style={font}>
                                  {v === 'onchain' ? 'Onchain now' : v}
                                </button>
                              ))}
                            </div>
                          )}
                          <div className="space-y-1">
                            <p className="text-base text-foreground" style={{ ...font, overflowWrap: 'anywhere' }}>
                              {get('Emoji') && `${get('Emoji')} `}{displayName}
                            </p>
                            <p className="text-[11px] text-muted-foreground" style={font}>#{selected.tokenId} · yours</p>
                            {get('Creature') && (
                              <p className="text-xs text-muted-foreground leading-relaxed line-clamp-3" style={{ ...font, overflowWrap: 'anywhere' }}>{get('Creature')}</p>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            <a href={`https://opensea.io/assets/ethereum/${booaEth}/${selected.tokenId}`} target="_blank" rel="noopener noreferrer" className={PILL} style={font}>
                              <Image src="/openseatransparent.svg" alt="" width={12} height={12} className="invert dark:invert-0" /> OpenSea
                            </a>
                            <a href={`https://onchainchecker.xyz/collection/ethereum/${booaEth}/${selected.tokenId}`} target="_blank" rel="noopener noreferrer" className={PILL} style={font}>
                              <Image src="/onchainchecker.svg" alt="" width={12} height={12} className="dark:invert" /> Checker
                            </a>
                            {agentId && (
                              <a href={`https://www.8004scan.io/agents/ethereum/${agentId}`} target="_blank" rel="noopener noreferrer" className={PILL} style={font}>
                                <Image src="/8004scan.svg" alt="" width={12} height={12} className="dark:invert" /> 8004scan <ArrowUpRight className="w-3 h-3" />
                              </a>
                            )}
                            {agentId && adapterAddress && (
                              <a href={`${ETH_SCAN}/address/${adapterAddress}`} target="_blank" rel="noopener noreferrer" className={PILL} style={font}>
                                <Image src="/etherscan.svg" alt="" width={12} height={12} className="dark:hidden" />
                                <Image src="/etherscan-light.svg" alt="" width={12} height={12} className="hidden dark:block" /> Adapter <ArrowUpRight className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </div>

                        <div className={`${CARD} p-4 space-y-3`}>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs text-foreground" style={font}>Agent</span>
                            <span className="flex items-center gap-1">
                              {agentId && regOk && regOk.verified && (
                                <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-md border border-neutral-300 dark:border-neutral-700 text-foreground" style={font}>
                                  <Check className="w-2.5 h-2.5" /> Verified
                                </span>
                              )}
                              <span className={`text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-md border ${agentId ? 'border-green-500/40 text-green-600 dark:text-green-400' : 'border-neutral-200 dark:border-neutral-800 text-muted-foreground'}`} style={font}>
                                {agentId ? 'Awake' : 'Asleep'}
                              </span>
                            </span>
                          </div>
                          {agentId && justAwoke === selected.tokenId && (
                            <p className="text-[11px] rounded-md border border-green-500/40 bg-green-500/10 text-green-700 dark:text-green-400 px-3 py-2" style={font}>
                              Just awakened. Agent #{agentId} is live onchain and follows this NFT.
                            </p>
                          )}
                          {agentId ? (
                            <>
                              <dl className="space-y-2 text-[11px]" style={font}>
                                <div className="flex justify-between gap-3">
                                  <dt className="text-muted-foreground">Agent ID</dt>
                                  <dd className="text-foreground">#{agentId}</dd>
                                </div>
                                {live?.agent?.awakenedAt && (
                                  <div className="flex justify-between gap-3">
                                    <dt className="text-muted-foreground">Awakened</dt>
                                    <dd className="text-foreground">{new Date(live.agent.awakenedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</dd>
                                  </div>
                                )}
                                <div className="flex justify-between items-center gap-3">
                                  <dt className="text-muted-foreground">Agent wallet</dt>
                                  <dd className="text-foreground flex items-center gap-2 min-w-0">
                                    {reg === null ? <span className="text-muted-foreground">Loading…</span>
                                      : reg === 'error' ? (
                                        <button onClick={() => setRegKey((k) => k + 1)} className="underline text-muted-foreground hover:text-foreground">Could not load · retry</button>
                                      ) : (
                                        <>
                                          <span className="truncate">{reg.agentWallet ? `${reg.agentWallet.slice(0, 6)}…${reg.agentWallet.slice(-4)}` : 'Not linked'}</span>
                                          {adapterAddress && (
                                            <button onClick={() => { sfx.playClick(); setLinkOpen(true); }} disabled={busy}
                                              className="shrink-0 text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-md border border-neutral-200 dark:border-neutral-800 text-muted-foreground hover:text-foreground hover:border-neutral-400 dark:hover:border-neutral-600 transition-colors disabled:opacity-30">
                                              {reg.stale ? 'Relink' : reg.agentWallet ? 'Change' : 'Link'}
                                            </button>
                                          )}
                                        </>
                                      )}
                                  </dd>
                                </div>
                                {regOk && (
                                  <div className="flex justify-between gap-3">
                                    <dt className="text-muted-foreground">Registration</dt>
                                    <dd className="text-foreground">{regOk.services} services · {regOk.skills} skills</dd>
                                  </div>
                                )}
                                <div className="flex justify-between gap-3">
                                  <dt className="text-muted-foreground">Look</dt>
                                  <dd className="text-foreground">{customized || painted ? 'Customized onchain' : 'Original'}</dd>
                                </div>
                              </dl>
                              {regOk && regOk.stale && (
                                <p className={`text-[11px] leading-relaxed px-3 py-2 ${WARN}`} style={font}>
                                  The agent wallet was set by {regOk.setBy ? `${regOk.setBy.slice(0, 6)}…${regOk.setBy.slice(-4)}` : 'another wallet'}, not the wallet holding this BOOA. If that was not you, relink it.
                                </p>
                              )}
                              <div className="grid grid-cols-3 gap-1.5">
                                <Link href={`/studio/agent-chat?token=${selected.tokenId}`} className={`${PILL} justify-center`} style={font}>Chat</Link>
                                <Link href={`/agent/ethereum/${selected.tokenId}`} className={`${PILL} justify-center`} style={font}>Ident</Link>
                                <Link href="/bridge" className={`${PILL} justify-center`} style={font}>Bridge</Link>
                              </div>
                            </>
                          ) : (
                            <>
                              <p className="text-[11px] text-muted-foreground leading-relaxed" style={font}>
                                Awakening binds this BOOA to its own ERC-8004 agent onchain. It gets an identity and a score, can hold its own wallet, and unlocks saving the look, words and paint. Control follows the NFT.
                              </p>
                              <Link href={`/studio/awaken?token=${selected.tokenId}`}
                                className="block text-center text-[11px] px-4 py-2 rounded-md bg-neutral-900 dark:bg-neutral-100 text-white dark:text-black hover:opacity-90 transition-opacity uppercase tracking-wider" style={font}>
                                Awaken this BOOA
                              </Link>
                            </>
                          )}
                          <AgentRecords tokenId={Number(selected.tokenId)} viewer={address ?? null} />
                        </div>
                      </div>

                      <div className="space-y-4 min-w-0">
                        <div className="grid grid-cols-3 gap-2">
                          {SECTIONS.map(([k, label, sub]) => {
                            const on = section === k;
                            return (
                              <button key={k} onClick={() => { sfx.playClick(); setSection(k); }} aria-pressed={on}
                                className={`text-left rounded-lg border px-3 py-2.5 transition-colors ${on ? 'border-neutral-900 dark:border-neutral-500 bg-neutral-900 dark:bg-neutral-800 text-white' : 'border-neutral-200 dark:border-neutral-800 text-foreground hover:border-neutral-400 dark:hover:border-neutral-600'}`}>
                                <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                                  <span className="text-sm" style={font}>{label}</span>
                                  {k === 'configure' && dirty && (
                                    <span className={`text-[10px] px-1.5 py-0.5 rounded-md border border-amber-400/50 bg-amber-400/10 ${on ? 'text-amber-300' : 'text-amber-700 dark:text-amber-300'}`} style={font}>
                                      {changes.length} unsaved
                                    </span>
                                  )}
                                </span>
                                <span className={`hidden sm:block text-[10px] mt-0.5 ${on ? 'opacity-70' : 'text-muted-foreground'}`} style={font}>{sub}</span>
                              </button>
                            );
                          })}
                        </div>

                        {section === 'profile' && (
                          <div className={`${CARD} p-5 space-y-5`}>
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="space-y-1">
                                <p className="text-sm text-foreground" style={font}>Profile</p>
                                <p className="text-[11px] text-muted-foreground" style={font}>What {displayName} is, as it reads onchain right now.</p>
                              </div>
                              <button onClick={() => { sfx.playClick(); setSection('configure'); }} className={PILL} style={font}>Edit in Configure</button>
                            </div>
                            {!live ? (
                              <div className="space-y-2">
                                <div className="h-3 w-2/3 rounded bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
                                <div className="h-3 w-1/2 rounded bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
                              </div>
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
                                            ? items.map((s) => <span key={s} className="text-[11px] px-2 py-0.5 rounded-md border border-neutral-200 dark:border-neutral-800 text-muted-foreground" style={{ ...font, overflowWrap: 'anywhere' }}>{s}</span>)
                                            : <span className="text-[11px] px-2 py-0.5 rounded-md border border-neutral-200 dark:border-neutral-800 text-muted-foreground opacity-50" style={font}>None</span>}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </>
                            )}
                          </div>
                        )}

                        {section === 'configure' && (
                          <div className={CARD}>
                            {step === 'done' && txHash ? (
                              <div className="px-4 py-12 flex flex-col items-center text-center gap-3">
                                <div className="w-10 h-10 rounded-full bg-neutral-900 dark:bg-neutral-100 text-white dark:text-black flex items-center justify-center">
                                  <Check className="w-5 h-5" />
                                </div>
                                <p className="text-sm text-foreground" style={font}>Saved onchain</p>
                                <p className="text-xs text-muted-foreground max-w-xs leading-relaxed" style={font}>
                                  Marketplaces refresh on their own schedule. Your BOOA already renders the new metadata.
                                </p>
                                <div className="flex items-center gap-3 pt-1">
                                  <a href={`${ETH_SCAN}/tx/${txHash}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground transition-colors" style={font}>
                                    Transaction <ArrowUpRight className="w-3 h-3" />
                                  </a>
                                  <button onClick={reset} className="text-[11px] text-muted-foreground underline hover:text-foreground transition-colors uppercase tracking-wider" style={font}>
                                    Edit again
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <>
                                <div className="px-5 pt-5 flex flex-wrap items-start justify-between gap-3">
                                  <div className="space-y-1">
                                    <p className="text-sm text-foreground" style={font}>Configure</p>
                                    <p className="text-[11px] text-muted-foreground" style={font}>Change how it looks and talks. The original art and mint traits stay onchain.</p>
                                  </div>
                                  <div className="flex flex-wrap gap-1.5">
                                    {((!customized && previous) || (!painted && previousPaint)) && !dirty && (
                                      <button onClick={() => {
                                        sfx.playClick();
                                        if (!customized && previous) applyForm(previous.form);
                                        if (!painted && previousPaint) setPaintEntries(previousPaint.entries);
                                      }} disabled={busy}
                                        title={`Set by ${(!customized && previous ? previous.by : previousPaint?.by) ?? ''}. Applies their ${!customized && previous ? 'palette, tones, background and text picks' : ''}${!customized && previous && !painted && previousPaint ? ' and ' : ''}${!painted && previousPaint ? 'paint' : ''}; save to make it yours.`}
                                        className={`inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1.5 hover:border-amber-500 transition-colors disabled:opacity-30 ${WARN}`} style={font}>
                                        <RotateCcw className="w-3 h-3" /> Restore previous holder&apos;s look
                                      </button>
                                    )}
                                    {(customized || painted) && (
                                      <button onClick={restoreOriginal} disabled={busy} title="Loads the original look, words and traits here. Nothing changes onchain until you save." className={PILL} style={font}>
                                        <RotateCcw className="w-3 h-3" /> Restore original
                                      </button>
                                    )}
                                  </div>
                                </div>

                                <div className="flex flex-wrap gap-1 px-5 pt-4 pb-3 border-b border-neutral-100 dark:border-neutral-800">
                                  {TABS.map(([k, label]) => (
                                    <button key={k} onClick={() => { sfx.playClick(); setTab(k); }} aria-pressed={tab === k}
                                      className={`text-[11px] uppercase tracking-wider px-3 py-2 rounded-md transition-colors ${tab === k ? 'bg-neutral-900 dark:bg-neutral-700 text-white' : 'text-muted-foreground hover:text-foreground hover:bg-neutral-100 dark:hover:bg-neutral-800'}`} style={font}>
                                      {label}
                                    </button>
                                  ))}
                                </div>

                                <div className="p-5">
                                  {tab === 'look' && (
                                    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_260px]">
                                      <div className="min-w-0 space-y-2">
                                        <p className="text-[11px] text-muted-foreground" style={font}>
                                          {paintAddress ? 'Colours change the whole BOOA. Paint changes only the background around it; the figure is locked.' : 'Colours change the whole BOOA. Pixels never move.'}
                                        </p>
                                        {paintGrid && paintMeta ? (
                                          <PaintCanvas key={selected.tokenId} grid={paintGrid} mask={paintMeta.mask} bgSlot={paintMeta.bgIdx} cap={paintMeta.cap}
                                            palette={posterize(BOOA_PALETTES[palette].colors, levels)} bg={bg} paint={paintEntries} saved={paintBaseline}
                                            paintable={!!paintAddress} disabled={busy || !boundAgent} onChange={setPaintEntries} onBg={busy ? undefined : setBg}
                                            ai={{ free: aiFree, run: runAi }} />
                                        ) : (
                                          <div className="w-full max-w-[560px] mx-auto aspect-square rounded-md bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
                                        )}
                                      </div>

                                      <div className="space-y-6 xl:border-l xl:border-neutral-100 xl:dark:border-neutral-800 xl:pl-6">
                                        <div className="space-y-2">
                                          <p className={LABEL} style={font}>Palette</p>
                                          <div className="space-y-1">
                                            {BOOA_PALETTES.map((p, i) => ((p.hidden || i >= onchainPalettes) && palette !== i) ? null : (
                                              <button key={i} onClick={() => { sfx.playClick(); setPalette(i); }} aria-pressed={palette === i}
                                                className={`w-full flex items-center gap-2.5 px-2 py-1.5 rounded-md border text-left transition-colors ${palette === i ? 'border-neutral-900 dark:border-neutral-100 bg-neutral-50 dark:bg-neutral-900' : 'border-transparent hover:border-neutral-200 dark:hover:border-neutral-800'}`}>
                                                <span className={`w-16 shrink-0 text-[11px] truncate ${palette === i ? 'text-foreground' : 'text-muted-foreground'}`} style={font}>{p.name}</span>
                                                <span className="flex-1 grid grid-cols-[repeat(16,minmax(0,1fr))] h-3 rounded-sm overflow-hidden">
                                                  {p.colors.map((c, j) => <span key={j} style={{ background: `#${c}` }} />)}
                                                </span>
                                                <span className="w-12 shrink-0 text-right text-[9px] uppercase tracking-wider text-muted-foreground/70" style={font}>
                                                  {i === 0 ? 'mint' : customized && baseline?.palette === i ? 'onchain' : ''}
                                                </span>
                                              </button>
                                            ))}
                                          </div>
                                        </div>

                                        <div className="space-y-2">
                                          <p className={LABEL} style={font}>Tones</p>
                                          <div className="grid grid-cols-4 gap-1 p-1 rounded-md bg-neutral-100 dark:bg-neutral-900">
                                            {LEVELS.map((l) => (
                                              <button key={l} onClick={() => { sfx.playClick(); setLevels(l); }} aria-pressed={levels === l}
                                                className={`text-[11px] py-1.5 rounded transition-colors ${levels === l ? 'bg-background dark:bg-neutral-700 text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`} style={font}>
                                                {l}
                                              </button>
                                            ))}
                                          </div>
                                          <p className="text-[10px] text-muted-foreground/70 leading-relaxed" style={font}>Fewer tones fold the palette by brightness.</p>
                                        </div>

                                      </div>
                                    </div>
                                  )}

                                  {tab === 'voice' && (
                                    <div className="space-y-2.5 max-w-2xl">
                                      <div className="flex items-center justify-between gap-3">
                                        <label htmlFor="vibe" className="text-xs text-foreground" style={font}>Vibe · how it talks</label>
                                        <span className={`text-[11px] ${vibeErr ? 'text-red-400' : 'text-muted-foreground'}`} style={font}>{vibeBytes}/{LIMITS.vibeBytes} bytes</span>
                                      </div>
                                      <textarea id="vibe" value={vibe} onChange={(e) => setVibe(e.target.value)} rows={4}
                                        className={`w-full text-xs leading-relaxed px-3 py-2 rounded-md border bg-transparent outline-none resize-y ${vibeErr ? 'border-red-400' : 'border-neutral-200 dark:border-neutral-800 focus:border-neutral-400 dark:focus:border-neutral-600'}`} style={font} />
                                      {vibeChanged && vibe.trim() !== '' && (
                                      <div className={`flex items-start gap-2 px-3 py-2.5 ${WARN}`}>
                                        <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                                        <p className="text-[11px] leading-relaxed" style={font}>
                                          Free text goes onchain permanently and publicly. It cannot be deleted by anyone, including us. You are responsible for what you write.
                                        </p>
                                      </div>
                                      )}
                                      {vibeErr && <p className="text-[11px] text-red-400" style={font}>{vibeErr}</p>}
                                    </div>
                                  )}

                                  {tab === 'traits' && (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                      <PickList title="Personality" cats={BOOA_PERSONALITY} max={LIMITS.personality} picked={personality} onChange={setPersonality}
                                        original={agent?.personality || []} keep={!!(keep & KEEP.personality)} onKeep={(v) => setKeep((k) => (v ? k | KEEP.personality : k & ~KEEP.personality))} />
                                      <PickList title="Boundaries" cats={BOOA_BOUNDARIES} max={LIMITS.boundaries} picked={boundaries} onChange={setBoundaries}
                                        original={agent?.boundaries || []} keep={!!(keep & KEEP.boundaries)} onKeep={(v) => setKeep((k) => (v ? k | KEEP.boundaries : k & ~KEEP.boundaries))} />
                                      <PickList title="Skills (OASF)" cats={SKILL_CATS} max={LIMITS.skills} picked={skills} onChange={setSkills}
                                        original={agent?.skills || []} keep={!!(keep & KEEP.skills)} onKeep={(v) => setKeep((k) => (v ? k | KEEP.skills : k & ~KEEP.skills))} />
                                      <PickList title="Domains (OASF)" cats={DOMAIN_CATS} max={LIMITS.domains} picked={domains} onChange={setDomains}
                                        original={agent?.domains || []} keep={!!(keep & KEEP.domains)} onKeep={(v) => setKeep((k) => (v ? k | KEEP.domains : k & ~KEEP.domains))} />
                                    </div>
                                  )}

                                  {tab === 'history' && <ArtHistory key={`${selected.tokenId}:${liveKey}`} tokenId={selected.tokenId} you={address} />}
                                </div>

                                <div className="sticky bottom-0 z-10 rounded-b-lg border-t border-neutral-100 dark:border-neutral-800 bg-background">
                                  <div className={`px-5 py-3 rounded-b-lg flex flex-wrap items-center justify-between gap-3 ${dirty && !error && !busy ? 'bg-amber-400/10' : ''}`}>
                                    <div className="min-w-0 flex-1">
                                      {!configAddress ? (
                                        <span className="text-[11px] text-amber-700 dark:text-amber-300" style={font}>Onchain saving arrives with the Configure contract. Preview works now.</span>
                                      ) : !boundAgent ? (
                                        <span className="text-[11px] text-amber-700 dark:text-amber-300" style={font}>
                                          Configuration is an agent capability.{' '}
                                          <Link href="/studio/awaken" className="underline hover:text-foreground">Awaken this BOOA</Link> to unlock it. Preview works now.
                                        </span>
                                      ) : !onEthereum ? (
                                        <span className="text-[11px] text-amber-700 dark:text-amber-300" style={font}>Configure runs on Ethereum</span>
                                      ) : error ? (
                                        <span className="text-[11px] text-red-400 truncate block" style={font}>{error}</span>
                                      ) : busy ? (
                                        <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground" style={font}><Loader2 className="w-3 h-3 animate-spin" /> {note}</span>
                                      ) : dirty ? (
                                        <div className="space-y-0.5">
                                          <p className="text-xs text-amber-700 dark:text-amber-300" style={font}>{changes.length} unsaved {changes.length === 1 ? 'change' : 'changes'}</p>
                                          <p className="text-[11px] text-amber-700/80 dark:text-amber-300/80 truncate" style={font}>
                                            {changes.map((c) => c.label).join(', ')} · {txCount} {txCount > 1 ? 'transactions' : 'transaction'}, gas only
                                          </p>
                                        </div>
                                      ) : (
                                        <span className="text-[11px] text-muted-foreground" style={font}>
                                          {customized || painted ? 'Saved onchain. Restore original any time.' : 'Nothing changed yet.'}
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                      {dirty && !busy && (
                                        <button onClick={discard} className="text-[11px] px-3 py-2 rounded-md border border-neutral-200 dark:border-neutral-800 bg-background text-muted-foreground hover:text-foreground hover:border-neutral-400 dark:hover:border-neutral-600 transition-colors uppercase tracking-wider" style={font}>
                                          Discard
                                        </button>
                                      )}
                                      <button onClick={() => { sfx.playClick(); if (step === 'error') reset(); else setReviewOpen(true); }} disabled={step !== 'error' && !canSave}
                                        className="text-[11px] px-4 py-2 rounded-md bg-neutral-900 dark:bg-neutral-100 text-white dark:text-black hover:opacity-90 disabled:opacity-30 transition-opacity uppercase tracking-wider" style={font}>
                                        {busy ? 'Working' : step === 'error' ? 'Reset' : 'Review and save'}
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </>
                            )}
                          </div>
                        )}

                        {section === 'export' && (
                          <div className={`${CARD} p-5 space-y-4`}>
                            <div className="space-y-1">
                              <p className="text-sm text-foreground" style={font}>Export</p>
                              <p className="text-[11px] text-muted-foreground" style={font}>Files built from the live onchain identity. Save a change and they follow it.</p>
                            </div>
                            {!exportAgent ? (
                              <div className="h-24 rounded-md bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
                            ) : (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {EXPORTS.map(([fmt, title, ext, desc]) => (fmt === 'svg' && !liveSvg) ? null : (
                                  <div key={fmt} className="rounded-md border border-neutral-200 dark:border-neutral-800 p-3 flex flex-col gap-2">
                                    <div className="flex items-baseline justify-between gap-2">
                                      <span className="text-xs text-foreground" style={font}>{title}</span>
                                      <span className="text-[10px] text-muted-foreground" style={font}>{ext}</span>
                                    </div>
                                    <p className="text-[11px] text-muted-foreground leading-relaxed flex-1" style={font}>{desc}</p>
                                    <button onClick={() => { sfx.playClick(); void downloadFormat(exportAgent, liveSvg, fmt, fmt === 'openclaw' ? `eip155:1/erc721:${booaEth}/${selected.tokenId}` : undefined); }}
                                      className={`${PILL} self-start`} style={font}>
                                      {fmt === 'openclaw' && <Image src="/openclaw.svg" alt="" width={12} height={12} />} Download
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                            <p className="text-[11px] text-muted-foreground leading-relaxed rounded-md bg-neutral-100 dark:bg-neutral-900 px-3 py-2.5" style={font}>
                              Agents can read the same files without a download at{' '}
                              <a href={`/api/v1/booas/${selected.tokenId}`} target="_blank" rel="noopener noreferrer" className="text-foreground underline">booa.app/api/v1/booas/{selected.tokenId}</a>.
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}

            </div>
            <div className="hidden lg:block lg:col-span-1" />
          </div>
        </div>
      </main>
      <Footer />

      {zoom && shownSrc && (
        <div className="fixed inset-0 z-50 bg-neutral-900/95 flex items-center justify-center p-8" onClick={() => setZoom(false)}>
          <button onClick={() => setZoom(false)} className="absolute top-6 right-6 text-white hover:scale-110 transition-transform z-10" aria-label="Close">
            <X className="w-8 h-8" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={shownSrc} alt={displayName} className="max-h-[85vh] max-w-[85vw] object-contain" style={{ imageRendering: 'pixelated' }} onClick={(e) => e.stopPropagation()} />
        </div>
      )}

      {linkOpen && selected && agentId && adapterAddress && (
        <LinkAgentWalletModal
          open
          onClose={() => setLinkOpen(false)}
          agentId={agentId}
          chainId={mainnet.id}
          adapterAddress={adapterAddress}
          currentWallet={regOk?.agentWallet ?? null}
          onLinked={(wallet) => setReg((r) => (r && r !== 'error' ? { ...r, agentWallet: wallet.toLowerCase(), stale: false, setBy: address?.toLowerCase() ?? r.setBy } : r))}
        />
      )}

      {reviewOpen && selected && (
        <div className="fixed inset-0 z-50 bg-neutral-900/60 flex items-start sm:items-center justify-center p-4 overflow-y-auto" onClick={() => setReviewOpen(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="review-title" onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-lg border border-neutral-200 dark:border-neutral-800 bg-background p-5 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <p id="review-title" className="text-sm text-foreground" style={font}>Review before saving</p>
                <p className="text-[11px] text-muted-foreground" style={font}>This is exactly what goes onchain. Nothing is sent until you confirm in your wallet.</p>
              </div>
              <button onClick={() => setReviewOpen(false)} aria-label="Close" className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {[[onchainSrc, 'Onchain now'], [previewSrc, 'After saving']].map(([src, label], i) => (
                <div key={label} className="space-y-1.5">
                  <div className={`aspect-square rounded-md overflow-hidden bg-neutral-50 dark:bg-neutral-900 ${i ? 'ring-2 ring-neutral-900 dark:ring-neutral-100' : 'ring-1 ring-neutral-200 dark:ring-neutral-800'}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {src && <img src={src} alt={label ?? ''} className="w-full h-full object-contain" style={{ imageRendering: 'pixelated' }} />}
                  </div>
                  <p className={`text-[10px] uppercase tracking-wider ${i ? 'text-foreground' : 'text-muted-foreground'}`} style={font}>{label}</p>
                </div>
              ))}
            </div>
            <dl className="space-y-2.5 text-[11px]" style={font}>
              {changes.map((c) => c.label === 'Vibe' ? (
                <div key={c.label} className="space-y-1">
                  <dt className="text-muted-foreground">Vibe</dt>
                  {c.from && <dd className="text-muted-foreground/70 line-through leading-relaxed" style={{ overflowWrap: 'anywhere' }}>{c.from}</dd>}
                  <dd className="text-foreground leading-relaxed" style={{ overflowWrap: 'anywhere' }}>{c.to || '(mint vibe)'}</dd>
                </div>
              ) : (
                <div key={c.label} className="flex justify-between gap-4">
                  <dt className="text-muted-foreground shrink-0">{c.label}</dt>
                  <dd className="text-foreground text-right" style={{ overflowWrap: 'anywhere' }}>{c.from ? `${c.from} → ${c.to}` : c.to}</dd>
                </div>
              ))}
            </dl>
            <p className="rounded-md border border-neutral-200 dark:border-neutral-800 px-3 py-2.5 text-[11px] text-muted-foreground leading-relaxed" style={font}>
              Paint and look stay with your wallet. After a sale or transfer this BOOA shows its original art again, and the new holder can restore your version.
            </p>
            {vibeChanged && (
              <label className={`flex items-start gap-2.5 px-3 py-2.5 cursor-pointer ${WARN}`}>
                <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} className="mt-0.5 accent-amber-500" />
                <span className="text-[11px] leading-relaxed" style={font}>I understand the vibe is written onchain, publicly and permanently. Nobody can delete it, including us.</span>
              </label>
            )}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="flex-1 min-w-[160px] text-[10px] text-muted-foreground" style={font}>
                {txCount} {txCount > 1 ? 'transactions' : 'transaction'} on Ethereum · gas only, no fee
              </span>
              <button onClick={() => setReviewOpen(false)} className="text-[11px] px-3 py-2 rounded-md border border-neutral-200 dark:border-neutral-800 text-muted-foreground hover:text-foreground hover:border-neutral-400 dark:hover:border-neutral-600 transition-colors uppercase tracking-wider" style={font}>
                Keep editing
              </button>
              <button onClick={confirmSave} disabled={!canSave || (vibeChanged && !ack)}
                className="text-[11px] px-4 py-2 rounded-md bg-neutral-900 dark:bg-neutral-100 text-white dark:text-black hover:opacity-90 disabled:opacity-30 transition-opacity uppercase tracking-wider" style={font}>
                {saveLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
