'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { SIZES, type SizeId, type Slot } from '@/lib/banner';
import { drawBanner, type BannerSpec } from '@/lib/banner-draw';
import { sfx } from '@/lib/sounds';

const font = { fontFamily: 'var(--font-departure-mono)' };
const button =
  'inline-flex items-center gap-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 px-3 py-1.5 text-[10px] uppercase tracking-wider text-foreground hover:bg-neutral-100 dark:hover:bg-neutral-900 disabled:opacity-40 disabled:cursor-not-allowed transition-colors';

function save(canvas: HTMLCanvasElement, filename: string) {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filename}.png`;
    a.click();
    URL.revokeObjectURL(url);
  }, 'image/png');
}

/** The banner at export size, shown scaled, saved from the same pixels. With `onReorder` a BOOA is dragged to a new place on the banner itself. */
export function BannerCanvas({
  spec,
  size,
  fontFamily,
  filename,
  caption,
  title,
  onReorder,
}: {
  spec: BannerSpec;
  size: SizeId;
  fontFamily: string;
  filename: string;
  caption?: string;
  title: string;
  onReorder?: (from: number, to: number) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const slots = useRef<Slot[]>([]);
  const base = useRef<ImageData | null>(null);
  const drag = useRef<{ from: number; to: number } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    drag.current = null;
    slots.current = drawBanner(c, spec, size, fontFamily);
    base.current = c.getContext('2d')?.getImageData(0, 0, c.width, c.height) ?? null;
  }, [spec, size, fontFamily]);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(t);
  }, [copied]);

  const hit = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = ref.current;
    if (!c) return -1;
    const r = c.getBoundingClientRect();
    const { w, h } = SIZES[size];
    const x = ((e.clientX - r.left) / r.width) * w;
    const y = ((e.clientY - r.top) / r.height) * h;
    return slots.current.findIndex((s) => x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h);
  };

  const paint = () => {
    const c = ref.current;
    const ctx = c?.getContext('2d');
    const d = drag.current;
    if (!c || !ctx || !base.current) return;
    ctx.putImageData(base.current, 0, 0);
    if (!d) return;
    const from = slots.current[d.from];
    const to = slots.current[d.to];
    ctx.save();
    ctx.fillStyle = 'rgba(10,10,10,0.6)';
    ctx.fillRect(from.x, from.y, from.w, from.h);
    if (d.to !== d.from) {
      ctx.strokeStyle = '#f5b800';
      ctx.lineWidth = Math.max(3, Math.round(to.w / 40));
      ctx.strokeRect(to.x, to.y, to.w, to.h);
    }
    ctx.restore();
  };

  const draggable = !!onReorder && spec.ids.length > 1;
  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggable) return;
    const i = hit(e);
    if (i < 0) return;
    drag.current = { from: i, to: i };
    e.currentTarget.setPointerCapture(e.pointerId);
    paint();
  };
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current;
    if (!d) return;
    const i = hit(e);
    const to = i < 0 ? d.to : i;
    if (to !== d.to) {
      drag.current = { ...d, to };
      paint();
    }
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    paint();
    if (d && d.to !== d.from) onReorder?.(d.from, d.to);
  };

  const { w, h } = SIZES[size];
  return (
    <figure className="rounded-lg border border-neutral-200 dark:border-neutral-800 p-3">
      <canvas
        ref={ref}
        className={`mx-auto block max-h-[64vh] max-w-full rounded-md ${draggable ? 'cursor-grab touch-none active:cursor-grabbing' : ''}`}
        style={{ aspectRatio: `${w} / ${h}` }}
        role="img"
        aria-label={title}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      />
      <figcaption className="mt-3 flex flex-wrap items-center justify-between gap-2" style={font}>
        <span className="min-w-0 truncate text-[10px] uppercase tracking-widest text-muted-foreground">
          {title} · {w} × {h}
          {draggable ? ' · drag a BOOA to move it' : ''}
        </span>
        <span className="flex items-center gap-2">
          {caption && (
            <button
              type="button"
              className={button}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(caption);
                  setCopied(true);
                } catch {
                  // No clipboard here: the caption is still written out below.
                }
              }}
            >
              {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copied ? 'Copied' : 'Copy caption'}
            </button>
          )}
          <button
            type="button"
            className={button}
            disabled={spec.ids.length === 0}
            onClick={() => {
              if (!ref.current) return;
              sfx.playSuccess();
              save(ref.current, filename);
            }}
          >
            <Download className="h-3 w-3" /> Download PNG
          </button>
        </span>
      </figcaption>
      {caption && <p className="mt-2 text-xs leading-relaxed text-muted-foreground" style={font}>{caption}</p>}
    </figure>
  );
}
