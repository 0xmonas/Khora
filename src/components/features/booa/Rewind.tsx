'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Share2, X } from 'lucide-react';
import { canvasFont, loadImage } from '@/lib/banner-draw';
import { decodePicture, shortDate, stepLabel, type RewindStep } from '@/lib/rewind';
import { drawRewindCard, drawStepCard, pictureTile } from '@/lib/rewind-draw';

const font = { fontFamily: 'var(--font-departure-mono)' };
const LABEL = 'text-[10px] uppercase tracking-wider text-muted-foreground';
const PILL =
  'inline-flex items-center gap-1 text-[10px] uppercase tracking-wider px-2 py-1 rounded-md border ' +
  'border-neutral-200 dark:border-neutral-800 text-muted-foreground ' +
  'hover:border-neutral-400 dark:hover:border-neutral-600 hover:text-foreground transition-colors';
const DARK_PILL =
  'inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider px-3 py-2 rounded-md border ' +
  'border-neutral-700 text-neutral-200 hover:border-neutral-400 hover:text-white disabled:opacity-30 transition-colors';

type Opened = number | 'all';

function parseSteps(body: unknown): RewindStep[] {
  const raw = (body as { steps?: unknown })?.steps;
  if (!Array.isArray(raw)) return [];
  return raw.map((s) => ({
    kind: s.kind === 'paint' || s.kind === 'look' ? s.kind : 'original',
    action: s.action === 'set' || s.action === 'clear' || s.action === 'flag' || s.action === 'unflag' ? s.action : null,
    block: typeof s.block === 'number' ? s.block : null,
    at: typeof s.at === 'number' ? s.at : null,
    tx: typeof s.tx === 'string' ? s.tx : null,
    pixels: Number.isInteger(s.pixels) ? s.pixels : 0,
    picture: decodePicture(s.picture),
  }));
}

/**
 * Every look one BOOA has had, from the original to now. On its own it shows nothing for a BOOA that
 * never changed; `framed`, inside a panel of its own, it says so, and says when it is reading or could not read.
 */
export function Rewind({ tokenId, framed = false }: { tokenId: number; framed?: boolean }) {
  const [state, setState] = useState<'reading' | 'ready' | 'failed'>('reading');
  const [steps, setSteps] = useState<RewindStep[]>([]);
  const [complete, setComplete] = useState(true);
  const [showOriginal, setShowOriginal] = useState(true);
  const [opened, setOpened] = useState<Opened | null>(null);
  const [fontFamily, setFontFamily] = useState<string | null>(null);
  const [logo, setLogo] = useState<HTMLImageElement | null>(null);
  const [whatChanged, setWhatChanged] = useState(false);
  const [note, setNote] = useState('');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setSteps([]);
    setOpened(null);
    setState('reading');
    const ctl = new AbortController();
    fetch(`/api/v1/booas/${tokenId}/rewind`, { signal: ctl.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((body) => {
        setSteps(parseSteps(body));
        setComplete(body.complete !== false);
        setState('ready');
      })
      .catch(() => { if (!ctl.signal.aborted) setState('failed'); });
    return () => ctl.abort();
  }, [tokenId]);

  useEffect(() => {
    let live = true;
    (document.fonts?.ready ?? Promise.resolve()).then(() => { if (live) setFontFamily(canvasFont()); });
    loadImage('/booalogo-dark.svg').then((img) => { if (live) setLogo(img); }).catch(() => undefined);
    return () => { live = false; };
  }, []);

  const shown = useMemo(() => (showOriginal ? steps : steps.slice(1)), [showOriginal, steps]);
  const thumbs = useMemo(() => shown.map((s) => pictureTile(s.picture).toDataURL()), [shown]);
  const current = typeof opened === 'number' ? shown[opened] : null;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (opened === null || !canvas || !fontFamily) return;
    const shared = { id: tokenId, fontFamily, logo };
    const earlier = (step: RewindStep) => { const at = steps.indexOf(step); return at > 0 ? steps[at - 1].picture : null; };
    if (opened === 'all') return drawRewindCard(canvas, shown, shared, { whatChanged, before: earlier });
    const step = shown[opened];
    if (!step) return;
    const at = steps.indexOf(step);
    const before = at > 0 && (showOriginal || at > 1) ? steps[at - 1].picture : null;
    drawStepCard(canvas, step, before, shared);
  }, [opened, shown, steps, showOriginal, whatChanged, fontFamily, logo, tokenId]);

  useEffect(() => {
    if (opened === null) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpened(null);
      if (typeof opened !== 'number') return;
      if (e.key === 'ArrowLeft' && opened > 0) setOpened(opened - 1);
      if (e.key === 'ArrowRight' && opened < shown.length - 1) setOpened(opened + 1);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [opened, shown.length]);

  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(''), 2500);
    return () => clearTimeout(t);
  }, [note]);

  if (steps.length < 2) {
    if (!framed) return null;
    return (
      <p className="text-[11px] text-muted-foreground leading-relaxed" style={font} role="status">
        {state === 'reading' ? 'Reading…' : state === 'failed' ? 'Could not read it. Try again.' : 'Still its original look.'}
      </p>
    );
  }

  const fileName = opened === 'all' ? `booa-${tokenId}-rewind${whatChanged ? '-changes' : ''}` : `booa-${tokenId}-rewind-${(typeof opened === 'number' ? opened : 0) + 1}`;
  const png = () => new Promise<Blob | null>((done) => (canvasRef.current ? canvasRef.current.toBlob(done, 'image/png') : done(null)));
  const download = async () => {
    const blob = await png();
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fileName}.png`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const share = async () => {
    const link = `${window.location.origin}/booa/gallery/${tokenId}`;
    const blob = await png();
    const file = blob ? new File([blob], `${fileName}.png`, { type: 'image/png' }) : null;
    if (file && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: `BOOA #${tokenId} · Rewind`, url: link });
        return;
      } catch (e) {
        if (e instanceof Error && e.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(link);
      setNote('Link copied');
    } catch {
      setNote(link);
    }
  };

  const caption = opened === 'all'
    ? `${shown.length} looks`
    : current
      ? [stepLabel(current), shortDate(current.at), current.pixels ? `${current.pixels.toLocaleString('en-US')} pixels` : ''].filter(Boolean).join(' · ')
      : '';

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={LABEL} style={font}>{framed ? `${shown.length} ${shown.length === 1 ? 'look' : 'looks'}` : `Rewind · ${shown.length} ${shown.length === 1 ? 'look' : 'looks'}`}</p>
        <span className="flex gap-1.5">
          <button type="button" className={PILL} style={font} aria-pressed={showOriginal} onClick={() => { setOpened(null); setShowOriginal((v) => !v); }}>
            Original: {showOriginal ? 'shown' : 'hidden'}
          </button>
          <button type="button" className={PILL} style={font} onClick={() => setOpened('all')}>One card</button>
        </span>
      </div>
      <ol className="flex gap-2 overflow-x-auto pb-1" aria-label={`Looks of BOOA #${tokenId}, oldest first`}>
        {shown.map((step, i) => (
          <li key={step.block ?? 'original'} className="shrink-0">
            <button
              type="button"
              onClick={() => setOpened(i)}
              className="block w-16 text-left group"
              aria-label={`${stepLabel(step)}${step.at ? `, ${shortDate(step.at)}` : ''}: open the card`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={thumbs[i]} alt="" className="block w-16 h-16 rounded-md ring-1 ring-neutral-200 dark:ring-neutral-800 group-hover:ring-neutral-400 dark:group-hover:ring-neutral-600 transition-all" style={{ imageRendering: 'pixelated' }} />
              <span className="mt-1 block truncate text-[9px] uppercase tracking-wider text-foreground/80" style={font}>{stepLabel(step)}</span>
              <span className="block truncate text-[9px] text-muted-foreground/70" style={font}>{step.at ? shortDate(step.at).replace(/, \d{4}$/, '') : 'As minted'}</span>
            </button>
          </li>
        ))}
      </ol>
      {!complete && <p className="text-[9px] text-muted-foreground/70" style={font}>Older changes are not shown.</p>}

      {opened !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Rewind of BOOA #${tokenId}`}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-neutral-900/95 p-4 sm:p-8"
          onClick={() => setOpened(null)}
        >
          <button ref={closeRef} type="button" onClick={() => setOpened(null)} className="absolute top-4 right-4 p-2 text-white hover:scale-110 transition-transform" aria-label="Close">
            <X className="w-7 h-7" />
          </button>
          <canvas
            ref={canvasRef}
            role="img"
            aria-label={caption}
            className="block max-h-[70vh] max-w-full rounded-md"
            style={{ aspectRatio: '1 / 1' }}
            onClick={(e) => e.stopPropagation()}
          />
          <div className="flex flex-wrap items-center justify-center gap-2" style={font} onClick={(e) => e.stopPropagation()}>
            {typeof opened === 'number' && (
              <>
                <button type="button" className={DARK_PILL} disabled={opened === 0} onClick={() => setOpened(opened - 1)} aria-label="Earlier look">
                  <ChevronLeft className="w-3 h-3" />
                </button>
                <button type="button" className={DARK_PILL} disabled={opened >= shown.length - 1} onClick={() => setOpened(opened + 1)} aria-label="Later look">
                  <ChevronRight className="w-3 h-3" />
                </button>
              </>
            )}
            {opened === 'all' && (
              <button type="button" className={DARK_PILL} aria-pressed={whatChanged} onClick={() => setWhatChanged((v) => !v)}>
                What changed: {whatChanged ? 'on' : 'off'}
              </button>
            )}
            <span className="px-1 text-[10px] uppercase tracking-wider text-neutral-400" role="status" aria-live="polite">{note || caption}</span>
            <button type="button" className={DARK_PILL} onClick={download}><Download className="w-3 h-3" /> Download</button>
            <button type="button" className={DARK_PILL} onClick={share}><Share2 className="w-3 h-3" /> Share</button>
          </div>
        </div>
      )}
    </div>
  );
}
