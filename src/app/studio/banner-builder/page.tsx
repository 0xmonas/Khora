'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react';
import { useAccount } from 'wagmi';
import { Header } from '@/components/layouts/Header';
import { Footer } from '@/components/layouts/Footer';
import { BannerCanvas } from '@/components/features/banner/BannerCanvas';
import { inkOn } from '@/lib/agent-cards';
import { LINE_MAX, MAX_BY_ID, MAX_FROM_WALLET, SIZES, bannerCaption, reorder, type SizeId } from '@/lib/banner';
import { GROUNDS, loadArt, loadImage, type BannerSpec, type GroundId } from '@/lib/banner-draw';
import { getBooaEthAddress } from '@/lib/contracts/booa-eth';
import { sfx } from '@/lib/sounds';

const font = { fontFamily: 'var(--font-departure-mono)' };
const SUPPLY = 3333;
const SHOW_STEPS = [1, 4, 6, 9, 12, 16, 24];

const labelCls = 'text-[10px] uppercase tracking-widest text-muted-foreground/60';
const seg = 'rounded-md border px-2.5 py-1.5 text-[10px] uppercase tracking-wider transition-colors';
const on = `${seg} border-foreground bg-foreground text-background`;
const off = `${seg} border-neutral-200 dark:border-neutral-800 text-muted-foreground hover:text-foreground hover:bg-neutral-100 dark:hover:bg-neutral-900`;
const quiet = `${off} disabled:opacity-40 disabled:cursor-not-allowed`;
const field =
  'w-full min-w-0 rounded-md border border-neutral-200 dark:border-neutral-800 bg-transparent px-2.5 py-1.5 text-xs text-foreground outline-none placeholder:text-muted-foreground/50 focus:border-neutral-400 dark:focus:border-neutral-600';
const panel = 'rounded-lg border border-neutral-200 dark:border-neutral-800';
const iconBtn =
  'flex h-6 w-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground disabled:opacity-25 disabled:hover:text-muted-foreground transition-colors';

function Seg<T extends string>({ label, value, onChange, options }: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: { id: T; label: string }[];
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1">
      <span className={`mr-1 ${labelCls}`}>{label}</span>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={o.id === value}
          onClick={() => { sfx.playSelect(); onChange(o.id); }}
          className={o.id === value ? on : off}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Thumb({ id, className = '' }: { id: number; className?: string }) {
  return (
    <img
      src={`/api/booa-image/${id}`}
      alt={`BOOA #${id}`}
      loading="lazy"
      className={`block aspect-square w-full ${className}`}
      style={{ imageRendering: 'pixelated' }}
    />
  );
}

function shuffled<T>(list: T[]): T[] {
  const next = [...list];
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

function canvasFont(): string {
  const probe = document.createElement('span');
  probe.style.fontFamily = 'var(--font-departure-mono)';
  probe.style.position = 'fixed';
  probe.style.visibility = 'hidden';
  document.body.appendChild(probe);
  const family = getComputedStyle(probe).fontFamily;
  document.body.removeChild(probe);
  return family && !family.includes('var(') ? `${family}, ui-monospace, monospace` : 'ui-monospace, monospace';
}

export default function BannerBuilderPage() {
  const { address } = useAccount();
  const booaEth = getBooaEthAddress();

  const [owned, setOwned] = useState<number[]>([]);
  const [wallet, setWallet] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [walletTry, setWalletTry] = useState(0);

  const [picked, setPicked] = useState<number[]>([]);
  const [idInput, setIdInput] = useState('');
  const [note, setNote] = useState('');
  const [size, setSize] = useState<SizeId>('square');
  const [ground, setGround] = useState<GroundId | 'custom'>('black');
  const [custom, setCustom] = useState('#40318d');
  const [numbers, setNumbers] = useState(true);
  const [brand, setBrand] = useState(true);
  const [line, setLine] = useState('');

  const [fontFamily, setFontFamily] = useState<string | null>(null);
  const [logos, setLogos] = useState<{ onDark: HTMLImageElement | null; onLight: HTMLImageElement | null }>({ onDark: null, onLight: null });
  const [tiles, setTiles] = useState<Map<number, HTMLCanvasElement>>(new Map());
  const [failed, setFailed] = useState<number[]>([]);
  const [artTry, setArtTry] = useState(0);

  useEffect(() => {
    let live = true;
    (document.fonts?.ready ?? Promise.resolve()).then(() => { if (live) setFontFamily(canvasFont()); });
    Promise.all([loadImage('/booalogo-dark.svg').catch(() => null), loadImage('/booalogo.svg').catch(() => null)])
      .then(([onDark, onLight]) => { if (live) setLogos({ onDark, onLight }); });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    if (!address || !booaEth) {
      setOwned([]);
      setWallet('idle');
      return;
    }
    const ctl = new AbortController();
    setWallet('loading');
    fetch(`/api/fetch-nfts?address=${address}&chain=ethereum&contract=${booaEth}`, { signal: ctl.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((data) => {
        const ids = (Array.isArray(data?.nfts) ? data.nfts : [])
          .map((n: { tokenId: string }) => Number(n.tokenId))
          .filter((id: number) => Number.isInteger(id) && id >= 0 && id < SUPPLY)
          .sort((a: number, b: number) => a - b);
        setOwned(ids);
        setWallet('ready');
      })
      .catch(() => {
        if (ctl.signal.aborted) return;
        setOwned([]);
        setWallet('error');
      });
    return () => ctl.abort();
  }, [address, booaEth, walletTry]);

  const byWallet = owned.length > 0;
  const cap = byWallet ? MAX_FROM_WALLET : MAX_BY_ID;

  // A wallet's BOOAs start on the banner, once, the first time they are known.
  const preset = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!byWallet || preset.current === address) return;
    preset.current = address;
    setPicked(owned.slice(0, MAX_FROM_WALLET));
  }, [byWallet, address, owned]);

  // The pictures of what is on the banner, read a few at a time and handed over once a frame.
  useEffect(() => {
    let live = true;
    let frame = 0;
    const ready: [number, HTMLCanvasElement][] = [];
    const lost: number[] = [];
    const flush = () => {
      frame = 0;
      if (!live) return;
      const got = ready.splice(0);
      const bad = lost.splice(0);
      if (got.length) {
        setTiles((prev) => {
          const next = new Map(prev);
          for (const [id, tile] of got) next.set(id, tile);
          if (next.size > 300) for (const id of next.keys()) if (!picked.includes(id)) next.delete(id);
          return next;
        });
      }
      if (bad.length) setFailed((prev) => [...new Set([...prev, ...bad])]);
    };
    const later = () => { if (!frame) frame = requestAnimationFrame(flush); };
    for (const id of picked) {
      if (tiles.has(id)) continue;
      loadArt(id).then(
        (tile) => { ready.push([id, tile]); later(); },
        () => { lost.push(id); later(); },
      );
    }
    return () => {
      live = false;
      if (frame) cancelAnimationFrame(frame);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tiles is what this effect fills
  }, [picked, artTry]);

  const add = (id: number) => setPicked((p) => (p.includes(id) || p.length >= cap ? p : [...p, id]));
  const remove = (id: number) => setPicked((p) => p.filter((x) => x !== id));
  const move = (i: number, d: number) => setPicked((p) => reorder(p, i, i + d));
  const addTyped = () => {
    const n = Number(idInput);
    if (idInput.trim() === '' || !Number.isInteger(n) || n < 0 || n >= SUPPLY) {
      sfx.playError();
      setNote(`Type a number from 0 to ${SUPPLY - 1}.`);
      return;
    }
    if (picked.length >= cap && !picked.includes(n)) {
      sfx.playError();
      setNote(`A banner holds ${cap} BOOAs. Take one off first.`);
      return;
    }
    sfx.playClick();
    setNote('');
    add(n);
    setIdInput('');
  };

  const source = byWallet ? owned : picked;
  const showAll = Math.min(source.length, cap);
  const show = (n: string) => setPicked(source.slice(0, n === 'all' ? cap : Number(n)));
  const showValue = picked.length === showAll ? 'all' : String(picked.length);

  const groundHex = ground === 'custom' ? custom : GROUNDS[ground].bg;
  const logo = brand ? (inkOn(groundHex) === 'dark' ? logos.onLight : logos.onDark) : null;
  const spec = useMemo<BannerSpec>(
    () => ({ ground: groundHex, ids: picked, art: picked.map((id) => tiles.get(id) ?? null), numbers, line, logo }),
    [groundHex, picked, tiles, numbers, line, logo],
  );
  const missing = failed.filter((id) => picked.includes(id) && !tiles.has(id));

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />
      <main className="flex-1">
        <div className="p-4 md:p-8 lg:p-12" style={font}>
          <div className="w-full lg:grid lg:grid-cols-12">
            <div className="hidden lg:block lg:col-span-1" />
            <div className="lg:col-span-10">

              <div className="space-y-3 mb-6">
                <Link href="/studio" className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors">
                  <ArrowLeft className="w-3 h-3" /> Studio
                </Link>
                <h1 className="text-2xl sm:text-3xl text-foreground">Banner Builder</h1>
                <p className="text-sm text-muted-foreground leading-relaxed max-w-lg">
                  Your BOOAs on a post, a header or a story, in the order you choose. Drawn in your browser and saved as a PNG.
                </p>
              </div>

              <div className={`${panel} mb-4 flex flex-wrap items-center gap-x-5 gap-y-3 p-3`}>
                <Seg label="Size" value={size} onChange={setSize} options={(Object.keys(SIZES) as SizeId[]).map((id) => ({ id, label: SIZES[id].label }))} />
                <div className="flex flex-wrap items-center gap-1">
                  <Seg
                    label="Ground"
                    value={ground}
                    onChange={setGround}
                    options={[...(Object.keys(GROUNDS) as GroundId[]).map((id) => ({ id, label: GROUNDS[id].label })), { id: 'custom' as const, label: 'Custom' }]}
                  />
                  {ground === 'custom' && (
                    <input
                      type="color"
                      value={custom}
                      onChange={(e) => setCustom(e.target.value)}
                      aria-label="Ground colour"
                      className="h-7 w-9 cursor-pointer rounded border border-neutral-200 dark:border-neutral-800 bg-transparent"
                    />
                  )}
                </div>
                <Seg label="Numbers" value={numbers ? 'on' : 'off'} onChange={(v) => setNumbers(v === 'on')} options={[{ id: 'on', label: 'On' }, { id: 'off', label: 'Off' }]} />
                <Seg label="Logo" value={brand ? 'on' : 'off'} onChange={(v) => setBrand(v === 'on')} options={[{ id: 'on', label: 'On' }, { id: 'off', label: 'Off' }]} />
                {source.length > 1 && (
                  <Seg
                    label="Show"
                    value={showValue}
                    onChange={show}
                    options={[...SHOW_STEPS.filter((n) => n < showAll).map(String), 'all'].map((n) => ({ id: n, label: n === 'all' ? `All ${showAll}` : n }))}
                  />
                )}
              </div>

              <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[288px_minmax(0,1fr)]">
                <aside aria-label="What goes on the banner" className={`${panel} space-y-5 p-3 lg:sticky lg:top-6 lg:self-start`}>
                  {byWallet && (
                    <section aria-labelledby="mine" className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <h2 id="mine" className={labelCls}>Your BOOAs · {picked.filter((id) => owned.includes(id)).length}/{owned.length}</h2>
                        {owned.length > 1 && (
                          <span className="flex gap-1">
                            <button type="button" className={quiet} onClick={() => setPicked(owned.slice(0, cap))}>All</button>
                            <button type="button" className={quiet} onClick={() => setPicked([])}>None</button>
                          </span>
                        )}
                      </div>
                      <ul className="grid max-h-[340px] grid-cols-3 gap-2 overflow-y-auto pr-0.5">
                        {owned.map((id) => {
                          const chosen = picked.includes(id);
                          return (
                            <li key={id}>
                              <button
                                type="button"
                                aria-pressed={chosen}
                                aria-label={`BOOA #${id}`}
                                onClick={() => { sfx.playClick(); if (chosen) remove(id); else add(id); }}
                                className={`block w-full overflow-hidden rounded-md border text-left transition-colors ${chosen ? 'border-foreground' : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-400 dark:hover:border-neutral-600'}`}
                              >
                                <Thumb id={id} className={chosen ? '' : 'opacity-40'} />
                                <span className={`flex items-center justify-between px-1.5 py-1 text-[10px] tabular-nums ${chosen ? 'text-foreground' : 'text-muted-foreground'}`}>
                                  #{id}
                                  {chosen && <Check className="h-3 w-3" aria-hidden />}
                                </span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                  )}

                  <section aria-labelledby="byid" className="space-y-2">
                    <h2 id="byid" className={labelCls}>Add a BOOA by number</h2>
                    {!byWallet && (
                      <p className="text-xs leading-relaxed text-muted-foreground" role="status">
                        {wallet === 'loading'
                          ? 'Reading your wallet…'
                          : wallet === 'error'
                            ? 'Could not read your wallet. Add by number meanwhile, or try again.'
                            : address
                              ? 'No BOOA in this wallet on Ethereum. Add any BOOA by its number.'
                              : `Connect your wallet to pick from your own BOOAs, or type a number, #0 to #${SUPPLY - 1}.`}
                      </p>
                    )}
                    {wallet === 'error' && (
                      <button type="button" className={quiet} onClick={() => setWalletTry((n) => n + 1)}>Try again</button>
                    )}
                    <div className="flex gap-1.5">
                      <label htmlFor="pick-id" className="sr-only">BOOA number</label>
                      <input
                        id="pick-id"
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={SUPPLY - 1}
                        value={idInput}
                        placeholder="#"
                        onChange={(e) => setIdInput(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') addTyped(); }}
                        className={field}
                      />
                      <button type="button" className={on} onClick={addTyped}>Add</button>
                      <button
                        type="button"
                        className={quiet}
                        disabled={picked.length >= cap}
                        onClick={() => { sfx.playClick(); setNote(''); add(Math.floor(Math.random() * SUPPLY)); }}
                      >
                        Random
                      </button>
                    </div>
                    <p className="min-h-[1rem] text-[10px] text-muted-foreground" role="status" aria-live="polite">{note}</p>
                  </section>

                  <section className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="banner-line" className={labelCls}>A line at the top</label>
                      <span className="text-[10px] tabular-nums text-muted-foreground/60" aria-live="polite">{line.length}/{LINE_MAX}</span>
                    </div>
                    <input
                      id="banner-line"
                      value={line}
                      maxLength={LINE_MAX}
                      placeholder="YOUR NAME · @HANDLE"
                      onChange={(e) => setLine(e.target.value.slice(0, LINE_MAX))}
                      className={`${field} uppercase`}
                    />
                    <p className="text-[10px] text-muted-foreground/60">Optional. Leave it empty for no line.</p>
                  </section>
                </aside>

                <div className="min-w-0 space-y-4">
                  {fontFamily ? (
                    <BannerCanvas
                      spec={spec}
                      size={size}
                      fontFamily={fontFamily}
                      filename={`booa-${picked.length}-${size}`}
                      caption={picked.length ? bannerCaption(picked) : undefined}
                      title={picked.length ? `${picked.length} ${picked.length === 1 ? 'BOOA' : 'BOOAs'}` : 'An empty banner'}
                      onReorder={(from, to) => setPicked((p) => reorder(p, from, to))}
                    />
                  ) : (
                    <p className="text-xs text-muted-foreground">Loading the type…</p>
                  )}

                  {missing.length > 0 && (
                    <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground" role="status">
                      Could not read {missing.map((id) => `#${id}`).join(', ')}.
                      <button type="button" className={quiet} onClick={() => { setFailed([]); setArtTry((n) => n + 1); }}>Try again</button>
                    </p>
                  )}

                  <section aria-labelledby="order" className={`${panel} p-3`}>
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <h2 id="order" className={labelCls}>On the banner · {picked.length} of {cap}</h2>
                      <button type="button" className={quiet} disabled={picked.length < 2} onClick={() => { sfx.playClick(); setPicked((p) => shuffled(p)); }}>
                        Shuffle
                      </button>
                    </div>
                    {picked.length === 0 ? (
                      <p className="py-2 text-xs text-muted-foreground">Nothing yet.</p>
                    ) : (
                      <ol className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6 xl:grid-cols-8" aria-label="Order on the banner">
                        {picked.map((id, i) => (
                          <li key={id} className="group relative overflow-hidden rounded-md border border-neutral-200 dark:border-neutral-800">
                            <span className="pointer-events-none absolute left-1 top-1 rounded bg-foreground px-1.5 py-0.5 text-[9px] tabular-nums text-background">
                              {String(i + 1).padStart(2, '0')}
                            </span>
                            <Thumb id={id} />
                            <div className="flex items-center justify-between gap-1 px-1 py-0.5">
                              <button type="button" className={iconBtn} aria-label={`Move #${id} earlier`} disabled={i === 0} onClick={() => move(i, -1)}>
                                <ArrowLeft className="h-3 w-3" aria-hidden />
                              </button>
                              <span className="min-w-0 truncate text-[10px] tabular-nums text-muted-foreground">#{id}</span>
                              <button type="button" className={iconBtn} aria-label={`Move #${id} later`} disabled={i === picked.length - 1} onClick={() => move(i, 1)}>
                                <ArrowRight className="h-3 w-3" aria-hidden />
                              </button>
                            </div>
                            <button
                              type="button"
                              className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded bg-background/90 text-muted-foreground opacity-0 transition-opacity hover:text-red-600 focus-visible:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100"
                              aria-label={`Take #${id} off the banner`}
                              onClick={() => remove(id)}
                            >
                              <X className="h-3 w-3" aria-hidden />
                            </button>
                          </li>
                        ))}
                      </ol>
                    )}
                  </section>
                </div>
              </div>

            </div>
            <div className="hidden lg:block lg:col-span-1" />
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
