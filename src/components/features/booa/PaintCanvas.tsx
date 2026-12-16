'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Paintbrush, Eraser, PaintBucket, Replace, Undo2, Redo2, Grid3x3, ScanEye, RotateCcw, Trash2, SquareDashed, Sparkles, Loader2, Eye, EyeOff, ExternalLink } from 'lucide-react';
import type { PaintEntry } from '@/lib/booa-palettes';
import { line, floodRegion, outlineRing, gapArea } from '@/lib/paint-tools';

const font = { fontFamily: 'var(--font-departure-mono)' };
const SIZE = 640;
const CELL = SIZE / 64;
const HISTORY = 50;
const SIZES = [1, 2, 3] as const;
const GAPS = [1, 2, 3, 4] as const;
const HEX = /^[0-9A-F]{6}$/;

type Tool = 'brush' | 'eraser' | 'fill' | 'replace';
const KEY_STORAGE = 'booa-paint:gemini-key';
const PROMPT_MAX = 200;

export interface PaintAiResult { paint: PaintEntry[]; bg: string | null; changed: number; dropped: number; free: boolean; refunded: boolean }
export interface PaintAi { free: boolean | null; run: (prompt: string, apiKey: string) => Promise<PaintAiResult> }
type Mode = 'background' | 'paint';

const key = (p: PaintEntry[]) => p.map((e) => `${e.pos}:${e.slot}`).join(',');

function ToolButton({ on, disabled, onClick, onHover, label, shortcut, children }: {
  on?: boolean; disabled?: boolean; onClick: () => void; onHover?: (on: boolean) => void; label: string; shortcut?: string; children: React.ReactNode;
}) {
  return (
    <button onClick={onClick} disabled={disabled} aria-pressed={on} aria-label={label} title={shortcut ? `${label} (${shortcut})` : label}
      onMouseEnter={() => onHover?.(true)} onMouseLeave={() => onHover?.(false)}
      className={`h-8 min-w-8 px-2 inline-flex items-center justify-center gap-1.5 rounded-md text-[11px] transition-colors disabled:opacity-30 ${on ? 'bg-neutral-900 dark:bg-neutral-700 text-white' : 'text-muted-foreground hover:text-foreground hover:bg-neutral-100 dark:hover:bg-neutral-800'}`}
      style={font}>
      {children}
    </button>
  );
}

const Sep = () => <span className="w-px h-5 bg-neutral-200 dark:bg-neutral-800 mx-0.5" />;

function Swatch({ color, on, label, onClick, disabled }: { color: string; on: boolean; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button onClick={onClick} disabled={disabled} title={label} aria-label={label} aria-pressed={on}
      className={`w-8 h-8 rounded-md ring-offset-2 ring-offset-background transition-shadow disabled:opacity-40 ${on ? 'ring-2 ring-neutral-900 dark:ring-neutral-100' : 'ring-1 ring-neutral-200 dark:ring-neutral-800 hover:ring-neutral-400'}`}
      style={{ backgroundColor: `#${color}` }} />
  );
}

export function PaintCanvas({ grid, mask, bgSlot, palette, bg, paint, saved, cap, paintable, disabled, onChange, onBg, ai }: {
  grid: Uint8Array; mask: Uint8Array; bgSlot: number; palette: string[]; bg: string; paint: PaintEntry[]; saved: PaintEntry[]; cap: number;
  paintable: boolean; disabled?: boolean; onChange: (next: PaintEntry[]) => void; onBg?: (bg: string) => void; ai?: PaintAi;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const stroke = useRef<PaintEntry[] | null>(null);
  const last = useRef<[number, number] | null>(null);
  const [mode, setMode] = useState<Mode>('background');
  const [tool, setTool] = useState<Tool>('brush');
  const [size, setSize] = useState<number>(1);
  const [gapsOnly, setGapsOnly] = useState(true);
  const [gap, setGap] = useState<number>(2);
  const [slot, setSlot] = useState<number>(() => palette.findIndex((c, i) => i !== bgSlot && c !== palette[bgSlot]));
  const [showGrid, setShowGrid] = useState(false);
  const [showArea, setShowArea] = useState(false);
  const [hover, setHover] = useState<{ x: number; y: number; locked: boolean } | null>(null);
  const [outlineHover, setOutlineHover] = useState(false);
  const [past, setPast] = useState<PaintEntry[][]>([]);
  const [future, setFuture] = useState<PaintEntry[][]>([]);
  const [notice, setNotice] = useState('');
  useEffect(() => { setNotice(''); }, [paint, tool, mode]);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(''), 6000);
    return () => clearTimeout(t);
  }, [notice]);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiStart, setAiStart] = useState<number | null>(null);
  const [aiNow, setAiNow] = useState(0);
  useEffect(() => {
    if (aiStart === null) return;
    const t = setInterval(() => setAiNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [aiStart]);
  const [aiMsg, setAiMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  useEffect(() => { try { setApiKey(localStorage.getItem(KEY_STORAGE) || ''); } catch {} }, []);
  useEffect(() => {
    try { if (apiKey) localStorage.setItem(KEY_STORAGE, apiKey); else localStorage.removeItem(KEY_STORAGE); } catch {}
  }, [apiKey]);
  const painting = mode === 'paint' && paintable;
  const active = painting && !disabled;

  const swatches = useMemo(() => {
    const seen = new Set<string>();
    const out: { slot: number; color: string }[] = [];
    palette.forEach((c, i) => { if (i === bgSlot || c === palette[bgSlot] || seen.has(c)) return; seen.add(c); out.push({ slot: i, color: c }); });
    return out;
  }, [palette, bgSlot]);
  const bgColours = useMemo(() => [...new Set(palette.map((c) => c.toUpperCase()))], [palette]);

  useEffect(() => {
    if (!swatches.some((s) => s.slot === slot) && swatches.length) setSlot(swatches[0].slot);
  }, [swatches, slot]);

  const byPos = useMemo(() => { const m = new Map<number, number>(); for (const p of paint) m.set(p.pos, p.slot); return m; }, [paint]);
  const gaps = useMemo(() => gapArea(mask, gap), [mask, gap]);
  const ring = useMemo(() => outlineRing(mask), [mask]);

  const colourAt = useCallback((pos: number) => {
    const p = byPos.get(pos);
    if (p !== undefined) return palette[p];
    if (mask[pos] && bg) return bg;
    return palette[grid[pos]];
  }, [byPos, palette, mask, bg, grid]);

  const region = useMemo(() => {
    if (!active) return null;
    if (outlineHover) return ring;
    if (!hover || hover.locked) return null;
    const start = hover.y * 64 + hover.x;
    if (tool === 'fill') {
      const c = colourAt(start);
      return floodRegion(start, (q) => mask[q] === 1 && (!gapsOnly || gaps[q] === 1) && colourAt(q) === c);
    }
    if (tool === 'replace') {
      const c = colourAt(start);
      const out: number[] = [];
      for (let q = 0; q < 4096; q++) if (mask[q] && colourAt(q) === c) out.push(q);
      return out;
    }
    return null;
  }, [active, hover, tool, gapsOnly, gaps, mask, colourAt, outlineHover, ring]);

  const regionAdds = region ? region.filter((p) => !byPos.has(p)).length : 0;
  const left = Math.max(cap - paint.length, 0);
  const tooBig = !!region && regionAdds > left;

  useEffect(() => {
    const c = ref.current; if (!c) return;
    const ctx = c.getContext('2d'); if (!ctx) return;
    for (let pos = 0; pos < 4096; pos++) {
      const x = (pos & 63) * CELL, y = (pos >> 6) * CELL;
      const colour = colourAt(pos);
      ctx.fillStyle = colour === 'transparent' ? (((pos & 63) >> 1 ^ (pos >> 7)) & 1 ? '#d4d4d4' : '#f5f5f5') : `#${colour}`;
      ctx.fillRect(x, y, CELL, CELL);
      if (painting && showArea && !mask[pos]) { ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(x, y, CELL, CELL); }
    }
    if (region) {
      ctx.fillStyle = tooBig ? '#F87171' : `#${palette[slot]}`;
      ctx.globalAlpha = tooBig ? 0.45 : 0.7;
      for (const pos of region) ctx.fillRect((pos & 63) * CELL, (pos >> 6) * CELL, CELL, CELL);
      ctx.globalAlpha = 1;
    }
    if (painting && showGrid) {
      ctx.strokeStyle = 'rgba(128,128,128,0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 1; i < 64; i++) {
        ctx.moveTo(i * CELL + 0.5, 0); ctx.lineTo(i * CELL + 0.5, SIZE);
        ctx.moveTo(0, i * CELL + 0.5); ctx.lineTo(SIZE, i * CELL + 0.5);
      }
      ctx.stroke();
    }
  }, [mask, palette, colourAt, showGrid, showArea, region, slot, tooBig, painting]);

  const cellAt = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] | null => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * 64);
    const y = Math.floor(((e.clientY - r.top) / r.height) * 64);
    return x < 0 || x > 63 || y < 0 || y > 63 ? null : [x, y];
  };

  const record = (before: PaintEntry[]) => {
    setPast((p) => [...p, before].slice(-HISTORY));
    setFuture([]);
  };
  const undo = useCallback(() => {
    if (!past.length) return;
    setFuture((f) => [paint, ...f].slice(0, HISTORY));
    setPast(past.slice(0, -1));
    onChange(past[past.length - 1]);
  }, [past, paint, onChange]);
  const redo = useCallback(() => {
    if (!future.length) return;
    setPast((p) => [...p, paint].slice(-HISTORY));
    setFuture(future.slice(1));
    onChange(future[0]);
  }, [future, paint, onChange]);
  const replace = (next: PaintEntry[]) => { if (key(next) === key(paint)) return; record(paint); onChange(next); };
  const fromMap = (m: Map<number, number>) => [...m].map(([pos, s]) => ({ pos, slot: s })).sort((a, b) => a.pos - b.pos);

  const applyCells = (cells: [number, number][]) => {
    const m = new Map(byPos);
    let changed = false;
    let hitCap = false;
    for (const [cx, cy] of cells) {
      for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) {
        const x = cx + dx, y = cy + dy;
        if (x > 63 || y > 63) continue;
        const pos = y * 64 + x;
        if (!mask[pos]) continue;
        if (tool === 'eraser') { if (m.delete(pos)) changed = true; continue; }
        if (m.get(pos) === slot) continue;
        if (!m.has(pos) && m.size >= cap) { hitCap = true; continue; }
        m.set(pos, slot); changed = true;
      }
    }
    if (changed) onChange(fromMap(m));
    else if (hitCap) setNotice(`All ${cap} paint pixels are used. Erase some to paint more.`);
  };

  const applyRegion = (cells: number[]) => {
    if (cells.length === 0) return;
    const m = new Map(byPos);
    const added = cells.filter((p) => !m.has(p)).length;
    if (m.size + added > cap) {
      setNotice(`This area is ${added} px and ${Math.max(cap - m.size, 0)} paint pixels are left.`);
      return;
    }
    for (const p of cells) m.set(p, slot);
    replace(fromMap(m));
  };

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest('input, textarea, select, [contenteditable="true"]')) return;
      const mod = e.metaKey || e.ctrlKey;
      const k = e.key.toLowerCase();
      if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if (mod || e.altKey) return;
      if (k === 'b') setTool('brush');
      else if (k === 'e') setTool('eraser');
      else if (k === 'f') setTool('fill');
      else if (k === 'r') setTool('replace');
      else if (k === 'g') setShowGrid((v) => !v);
      else if (k === '1' || k === '2' || k === '3') setSize(Number(k));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, undo, redo]);

  const endStroke = () => {
    if (stroke.current && key(stroke.current) !== key(paint)) record(stroke.current);
    stroke.current = null;
    last.current = null;
  };

  const unsaved = key(saved) !== key(paint);
  const used = paint.length / Math.max(cap, 1);
  const hint = tool === 'fill'
    ? gapsOnly ? 'Fills a gap inside the figure that shows the background. A bigger number closes wider openings.' : 'Fills the connected area of the same colour.'
    : tool === 'replace' ? 'Swaps the colour you click for the selected one, everywhere it is painted.'
    : '';
  const customBg = HEX.test(bg) && !bgColours.includes(bg);
  const userKey = apiKey.trim();
  const aiBlocked = !userKey && ai?.free === false;

  const runAi = async () => {
    if (!ai || aiBusy || !active || aiPrompt.trim().length < 3 || aiBlocked) return;
    setAiBusy(true);
    setAiMsg(null);
    const started = Date.now();
    setAiStart(started);
    setAiNow(started);
    try {
      const r = await ai.run(aiPrompt.trim(), userKey);
      if (r.changed > 0 || r.bg !== null) {
        if (r.changed > 0) replace(r.paint);
        if (r.bg !== null) onBg?.(r.bg);
        const parts = [
          r.bg !== null ? `set the background to ${r.bg ? `#${r.bg}` : 'the original'}` : '',
          r.changed > 0 ? `painted ${r.changed} px` : '',
        ].filter(Boolean).join(' and ');
        setAiMsg({ text: `AI ${parts}. Undo or change it if you do not like it.${r.dropped ? ` ${r.dropped} px were left out to stay within the paint limit.` : ''}` });
      } else {
        setAiMsg({ text: r.refunded ? 'Nothing usable came back, so your free edit was not used. Try describing it differently.' : 'Nothing usable came back. Try describing it differently.', bad: true });
      }
    } catch (e) {
      setAiMsg({ text: e instanceof Error ? e.message : 'AI paint failed.', bad: true });
    } finally {
      setAiBusy(false);
      setAiStart(null);
    }
  };

  return (
    <div className="space-y-3">
      {paintable && (
        <div className="grid grid-cols-2 gap-1 p-1 rounded-md bg-neutral-100 dark:bg-neutral-900">
          {([['background', 'Background', 'Whole outside · no limit'], ['paint', 'Paint', `Pixel by pixel · ${paint.length}/${cap} px`]] as const).map(([m, label, sub]) => (
            <button key={m} onClick={() => { setMode(m); setHover(null); }} aria-pressed={mode === m}
              className={`text-left px-3 py-2 rounded transition-colors ${mode === m ? 'bg-background dark:bg-neutral-700 text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>
              <span className="block text-xs" style={font}>{label}</span>
              <span className="block text-[10px] opacity-70" style={font}>{sub}</span>
            </button>
          ))}
        </div>
      )}

      {painting && (
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-1 rounded-md border border-neutral-200 dark:border-neutral-800 p-1">
            <ToolButton on={tool === 'brush'} disabled={!active} onClick={() => setTool('brush')} label="Brush" shortcut="B"><Paintbrush className="w-3.5 h-3.5" /></ToolButton>
            <ToolButton on={tool === 'eraser'} disabled={!active} onClick={() => setTool('eraser')} label="Eraser" shortcut="E"><Eraser className="w-3.5 h-3.5" /></ToolButton>
            <ToolButton on={tool === 'fill'} disabled={!active} onClick={() => setTool('fill')} label="Fill" shortcut="F"><PaintBucket className="w-3.5 h-3.5" /></ToolButton>
            <ToolButton on={tool === 'replace'} disabled={!active} onClick={() => setTool('replace')} label="Replace colour" shortcut="R"><Replace className="w-3.5 h-3.5" /></ToolButton>
            <ToolButton disabled={!active} onClick={() => applyRegion(ring)} onHover={setOutlineHover} label="Draw outline around the figure"><SquareDashed className="w-3.5 h-3.5" /><span className="hidden sm:inline">Outline</span></ToolButton>
            {ai && <ToolButton on={aiOpen} disabled={!active} onClick={() => setAiOpen((v) => !v)} label="Paint with AI"><Sparkles className="w-3.5 h-3.5" /><span className="hidden sm:inline">AI</span></ToolButton>}
            <Sep />
            {(tool === 'brush' || tool === 'eraser') && SIZES.map((s) => (
              <ToolButton key={s} on={size === s} disabled={!active} onClick={() => setSize(s)} label={`Brush ${s}×${s}`} shortcut={String(s)}>
                <span className="bg-current rounded-[1px]" style={{ width: 2 + s * 3, height: 2 + s * 3 }} />
              </ToolButton>
            ))}
            {tool === 'fill' && (
              <>
                <ToolButton on={gapsOnly} disabled={!active} onClick={() => setGapsOnly(true)} label="Fill gaps inside the figure">Gaps</ToolButton>
                <ToolButton on={!gapsOnly} disabled={!active} onClick={() => setGapsOnly(false)} label="Fill the whole connected area">Area</ToolButton>
                {gapsOnly && GAPS.map((g) => (
                  <ToolButton key={g} on={gap === g} disabled={!active} onClick={() => setGap(g)} label={`Close openings up to ${g * 2} px`}>{g}</ToolButton>
                ))}
              </>
            )}
            <Sep />
            <ToolButton disabled={!active || !past.length} onClick={undo} label="Undo" shortcut="Ctrl+Z"><Undo2 className="w-3.5 h-3.5" /></ToolButton>
            <ToolButton disabled={!active || !future.length} onClick={redo} label="Redo" shortcut="Ctrl+Shift+Z"><Redo2 className="w-3.5 h-3.5" /></ToolButton>
            <Sep />
            <ToolButton on={showGrid} onClick={() => setShowGrid((v) => !v)} label="Pixel grid" shortcut="G"><Grid3x3 className="w-3.5 h-3.5" /></ToolButton>
            <ToolButton on={showArea} onClick={() => setShowArea((v) => !v)} label="Show paintable area"><ScanEye className="w-3.5 h-3.5" /></ToolButton>
            <span className="flex-1" />
            <ToolButton disabled={!active || !unsaved} onClick={() => replace(saved)} label="Back to saved"><RotateCcw className="w-3.5 h-3.5" /><span className="hidden sm:inline">Saved</span></ToolButton>
            <ToolButton disabled={!active || paint.length === 0} onClick={() => replace([])} label="Remove all paint"><Trash2 className="w-3.5 h-3.5" /><span className="hidden sm:inline">Clear</span></ToolButton>
          </div>
          {hint && <p className="text-[10px] text-muted-foreground px-1" style={font}>{hint}</p>}
          {ai && aiOpen && active && (
            <div className="rounded-md border border-neutral-200 dark:border-neutral-800 p-3 space-y-2.5">
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void runAi(); }}>
                <input value={aiPrompt} onChange={(e) => setAiPrompt(e.target.value.slice(0, PROMPT_MAX))} disabled={aiBusy} maxLength={PROMPT_MAX}
                  placeholder="What should AI add? e.g. a small moon top left" aria-label="Describe what AI should paint"
                  className="flex-1 min-w-0 text-xs px-3 py-2 rounded-md border border-neutral-200 dark:border-neutral-800 bg-transparent outline-none focus:border-neutral-400 dark:focus:border-neutral-600" style={font} />
                <button type="submit" disabled={aiBusy || aiPrompt.trim().length < 3 || aiBlocked}
                  className="shrink-0 inline-flex items-center gap-1.5 text-[11px] px-3 py-2 rounded-md bg-neutral-900 dark:bg-neutral-100 text-white dark:text-black hover:opacity-90 disabled:opacity-30 transition-opacity uppercase tracking-wider" style={font}>
                  {aiBusy ? <><Loader2 className="w-3 h-3 animate-spin" /> Painting</> : <><Sparkles className="w-3 h-3" /> Generate</>}
                </button>
              </form>
              <p className="text-[10px] text-muted-foreground leading-relaxed" style={font}>
                {aiBusy ? <>This takes 10 to 30 seconds. Only background pixels change; the figure stays as it is. <span className="text-foreground tabular-nums">{(Math.max(0, aiNow - (aiStart ?? aiNow)) / 1000).toFixed(1)} s</span></>
                  : userKey ? 'Using your own Gemini key: unlimited, billed to your Google account.'
                  : ai.free === null ? 'Checking your free edit…'
                  : ai.free ? 'Every BOOA gets 1 free AI edit, once. After that, add your own Gemini key below.'
                  : 'The free AI edit for this BOOA is used. Add your own Gemini key below to keep going.'}
              </p>
              {aiMsg && <p className={`text-[11px] ${aiMsg.bad ? 'text-red-400' : 'text-foreground'}`} style={font}>{aiMsg.text}</p>}
              <details open={aiBlocked} className="group">
                <summary className="text-[10px] uppercase tracking-wider text-muted-foreground cursor-pointer hover:text-foreground" style={font}>
                  {userKey ? 'Using your Gemini key' : 'Use your own Gemini key'}
                </summary>
                <div className="pt-2 space-y-1.5">
                  <div className="flex gap-1">
                    <input type={showKey ? 'text' : 'password'} value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="AIza… or AQ.…"
                      aria-label="Your Gemini API key" autoComplete="off" spellCheck={false}
                      className="flex-1 min-w-0 bg-transparent border-0 border-b border-foreground/30 focus:border-foreground outline-none px-1 py-1.5 text-xs placeholder:text-foreground/30" style={font} />
                    <button type="button" onClick={() => setShowKey((v) => !v)} className="px-2 text-muted-foreground hover:text-foreground" aria-label={showKey ? 'Hide key' : 'Show key'}>
                      {showKey ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                    </button>
                  </div>
                  <p className="text-[10px] text-muted-foreground leading-relaxed" style={font}>
                    Stays in this browser and is sent only with your AI request. Google bills about $0.04 per edit to your account.
                  </p>
                  <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground" style={font}>
                    Where do I find my API key? <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                </div>
              </details>
            </div>
          )}
        </div>
      )}

      <div className="relative w-full max-w-[560px] mx-auto">
        <canvas ref={ref} width={SIZE} height={SIZE}
          className={`block w-full aspect-square rounded-md ring-1 ring-neutral-200 dark:ring-neutral-800 touch-none ${!active ? '' : hover?.locked || tooBig ? 'cursor-not-allowed' : 'cursor-crosshair'}`}
          style={{ imageRendering: 'pixelated' }}
          onPointerDown={(e) => {
            if (!active) return;
            const c = cellAt(e); if (!c) return;
            if (tool === 'fill' || tool === 'replace') { if (region) applyRegion(region); return; }
            stroke.current = paint; last.current = c;
            e.currentTarget.setPointerCapture(e.pointerId);
            applyCells([c]);
          }}
          onPointerMove={(e) => {
            const c = cellAt(e);
            if (!active || !c) { setHover(null); return; }
            const locked = !mask[c[1] * 64 + c[0]];
            setHover((h) => (h && h.x === c[0] && h.y === c[1] && h.locked === locked ? h : { x: c[0], y: c[1], locked }));
            if (!stroke.current) return;
            const from = last.current ?? c;
            last.current = c;
            applyCells(line(from[0], from[1], c[0], c[1]));
          }}
          onPointerLeave={() => setHover(null)}
          onPointerUp={endStroke}
          onPointerCancel={endStroke}
        />
        {hover && (tool === 'brush' || tool === 'eraser' || hover.locked) && (
          <span aria-hidden className={`pointer-events-none absolute border ${hover.locked ? 'border-red-400' : 'border-white mix-blend-difference'}`}
            style={{ left: `${(hover.x / 64) * 100}%`, top: `${(hover.y / 64) * 100}%`, width: `${(Math.min(hover.locked ? 1 : size, 64 - hover.x) / 64) * 100}%`, height: `${(Math.min(hover.locked ? 1 : size, 64 - hover.y) / 64) * 100}%` }} />
        )}
        {region && (tool === 'fill' || tool === 'replace' || outlineHover) && (
          <span className={`pointer-events-none absolute left-2 bottom-2 text-[10px] px-2 py-1 rounded-md ${tooBig ? 'bg-red-500 text-white' : 'bg-neutral-900/80 text-white'}`} style={font}>
            {tooBig ? `${regionAdds} px · only ${left} left` : `+${regionAdds} px`}
          </span>
        )}
      </div>

      <div className="space-y-3 max-w-[560px] mx-auto">
        {mode === 'background' || !paintable ? (
          onBg && (
            <div className="space-y-2">
              <p className="text-[11px] text-muted-foreground" style={font}>Pick a colour for everything around the figure. It costs no paint pixels.</p>
              <div className="flex flex-wrap items-center gap-1.5">
                {([['', 'Original'], ['transparent', 'None']] as const).map(([v, l]) => (
                  <button key={l} onClick={() => onBg(v)} aria-pressed={bg === v}
                    className={`h-8 text-[11px] px-3 rounded-md border transition-colors ${bg === v ? 'border-neutral-900 dark:border-neutral-100 text-foreground' : 'border-neutral-200 dark:border-neutral-800 text-muted-foreground hover:border-neutral-400 dark:hover:border-neutral-600'}`} style={font}>
                    {l}
                  </button>
                ))}
                {bgColours.map((c) => <Swatch key={c} color={c} on={bg === c} label={`Background #${c}`} onClick={() => onBg(c)} />)}
                <label title="Any colour"
                  className={`relative w-8 h-8 rounded-md cursor-pointer overflow-hidden ring-offset-2 ring-offset-background flex items-center justify-center text-sm text-muted-foreground ${customBg ? 'ring-2 ring-neutral-900 dark:ring-neutral-100' : 'border border-dashed border-neutral-400 dark:border-neutral-600'}`}
                  style={customBg ? { background: `#${bg}` } : undefined}>
                  {customBg ? '' : '+'}
                  <input type="color" value={`#${HEX.test(bg) ? bg : '000000'}`} aria-label="Any background colour"
                    onChange={(e) => onBg(e.target.value.slice(1).toUpperCase())} className="absolute inset-0 w-full h-full cursor-pointer opacity-0" />
                </label>
              </div>
            </div>
          )
        ) : (
          <>
            <div className="space-y-1.5">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground" style={font}>Paint colour</p>
              <p className="text-[10px] text-muted-foreground/80 leading-relaxed" style={font}>
                The chain stores each painted pixel as one of the palette&apos;s colours, so paint can&apos;t take a custom colour. For other colours, pick another palette.
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                {swatches.map((s) => (
                  <Swatch key={s.slot} color={s.color} on={tool !== 'eraser' && slot === s.slot} label={`Paint colour #${s.color}`} disabled={!active}
                    onClick={() => { if (tool === 'eraser') setTool('brush'); setSlot(s.slot); }} />
                ))}
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-3 text-[10px]" style={font}>
                <span className="text-muted-foreground">Paint pixels · the chain allows as many as the figure has</span>
                <span className={used >= 1 ? 'text-red-400' : used > 0.9 ? 'text-amber-700 dark:text-amber-300' : 'text-muted-foreground'}>{paint.length}/{cap} px</span>
              </div>
              <div className="h-1 rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
                <div className={`h-full ${used >= 1 ? 'bg-red-400' : used > 0.9 ? 'bg-amber-400' : 'bg-neutral-900 dark:bg-neutral-100'}`} style={{ width: `${Math.min(used, 1) * 100}%` }} />
              </div>
              {notice && (
                <p className="text-[10px] text-red-400" style={font}>
                  {notice}{' '}
                  {onBg && <button onClick={() => setMode('background')} className="underline hover:text-foreground">To colour the whole outside, use Background.</button>}
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
