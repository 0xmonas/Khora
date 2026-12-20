import { inkOn } from './agent-cards';
import { SIZES, sheetLayout, tileLine, tileRadius, type SizeId, type Slot } from './banner';

export const GROUNDS = {
  black: { label: 'Black', bg: '#000000' },
  charcoal: { label: 'Charcoal', bg: '#1c1c1c' },
  paper: { label: 'Paper', bg: '#f5f5f3' },
} as const;
export type GroundId = keyof typeof GROUNDS;

export type BannerSpec = {
  /** The ground as a hex colour. */
  ground: string;
  ids: number[];
  /** One per id: the BOOA's picture, or null while it loads or when it could not be read. */
  art: (CanvasImageSource | null)[];
  numbers: boolean;
  line: string;
  /** The BOOA logo for this ground, or null for a banner without it. */
  logo: HTMLImageElement | null;
};

export type CardTile = { art: CanvasImageSource | null; label?: string };
export type CardSpec = {
  ground: string;
  /** The line above the tiles, set in capitals. */
  line: string;
  /** A quiet line below them, on the left; the logo sits on the right. */
  detail?: string;
  logo: HTMLImageElement | null;
  tiles: CardTile[];
  /** Where the tiles go, when the card does not want the even grid. One per tile. */
  slots?: Slot[];
  /** Labels on the picture's corner, or outside it, just above that corner. */
  labels?: 'inside' | 'above';
};

/** Height a label set above a tile needs, for a card of this ink size. */
export const labelRoom = (ink: number) => Math.round(ink * 0.8);

/** The canvas holds twice the card's pixels; every number below is in card pixels. */
export const BANNER_SCALE = 2;
const LOGO_RATIO = 98 / 28;

function clip(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > max) cut = cut.slice(0, -1);
  return `${cut}…`;
}

/** One card: the line above, the tiles, the detail and the logo below, with the same room above as below. */
export function drawCard(canvas: HTMLCanvasElement, spec: CardSpec, size: SizeId, fontFamily: string, scale = BANNER_SCALE): Slot[] {
  const { w: W, h: H } = SIZES[size];
  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return [];
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = spec.ground;
  ctx.fillRect(0, 0, W, H);

  const light = inkOn(spec.ground) === 'dark';
  const fg = light ? '#0a0a0a' : '#ffffff';
  const muted = light ? '#666666' : '#9a9a9a';
  const faint = light ? 'rgba(10,10,10,0.08)' : 'rgba(255,255,255,0.08)';
  const outline = light ? 'rgba(10,10,10,0.2)' : 'rgba(255,255,255,0.22)';
  const line = spec.line.trim();
  const detail = spec.detail?.trim() ?? '';
  const above = spec.labels === 'above';
  const bands = { eyebrow: !!line, brand: !!spec.logo || !!detail };
  const ink = sheetLayout(0, size, bands).ink;
  const layout = sheetLayout(spec.tiles.length, size, { ...bands, labelRoom: above ? labelRoom(ink) : 0 });
  const slots = spec.slots ?? layout.slots;
  const left = slots.length ? Math.min(...slots.map((s) => s.x)) : layout.left;
  const width = slots.length ? Math.max(...slots.map((s) => s.x + s.w)) - left : layout.width;

  ctx.imageSmoothingEnabled = false;
  slots.forEach((raw, i) => {
    // Whole canvas pixels: a pixel drawing on a half pixel comes out soft.
    const s = { x: Math.round(raw.x * scale) / scale, y: Math.round(raw.y * scale) / scale, w: raw.w, h: raw.h };
    const tile = spec.tiles[i];
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(s.x, s.y, s.w, s.h, tileRadius(s.w));
    ctx.clip();
    if (tile?.art) ctx.drawImage(tile.art, s.x, s.y, s.w, s.h);
    else {
      ctx.fillStyle = faint;
      ctx.fillRect(s.x, s.y, s.w, s.h);
    }
    if (tile?.label && !above) {
      const px = Math.min(22, Math.max(9, Math.round(s.w * 0.075)));
      ctx.font = `${px}px ${fontFamily}`;
      const pad = px * 0.45;
      const inset = Math.round(Math.min(s.w * 0.04, 16));
      ctx.fillStyle = spec.ground;
      ctx.fillRect(s.x + inset, s.y + inset, ctx.measureText(tile.label).width + pad * 2, px + pad * 1.4);
      ctx.fillStyle = fg;
      ctx.fillText(tile.label, s.x + inset + pad, s.y + inset + pad * 0.7 + px * 0.82);
    }
    ctx.restore();
    const stroke = tileLine(s.w);
    ctx.strokeStyle = outline;
    ctx.lineWidth = stroke;
    ctx.beginPath();
    ctx.roundRect(s.x + stroke / 2, s.y + stroke / 2, s.w - stroke, s.h - stroke, Math.max(0, tileRadius(s.w) - stroke / 2));
    ctx.stroke();
    if (tile?.label && above) {
      ctx.font = `${Math.round(ink * 0.5)}px ${fontFamily}`;
      ctx.fillStyle = fg;
      ctx.fillText(clip(ctx, tile.label, s.w), s.x, s.y - Math.round(ink * 0.3));
    }
  });

  if (line) {
    ctx.font = `${layout.eyebrowPx}px ${fontFamily}`;
    ctx.fillStyle = fg;
    // The baseline sits one capital under the margin, so the letters start exactly at it.
    ctx.fillText(clip(ctx, line.toUpperCase(), width), left, layout.margin + layout.ink);
  }
  const logoWidth = spec.logo ? layout.ink * LOGO_RATIO : 0;
  if (detail) {
    ctx.font = `${Math.round(layout.ink * 0.57)}px ${fontFamily}`;
    ctx.fillStyle = muted;
    ctx.fillText(clip(ctx, detail.toUpperCase(), width - logoWidth - 24), left, H - layout.margin);
  }
  if (spec.logo) {
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(spec.logo, left + width - logoWidth, H - layout.margin - layout.ink, logoWidth, layout.ink);
  }
  return slots;
}

export function drawBanner(canvas: HTMLCanvasElement, spec: BannerSpec, size: SizeId, fontFamily: string, scale = BANNER_SCALE): Slot[] {
  const tiles = spec.ids.map((id, i) => ({ art: spec.art[i], label: spec.numbers ? `#${id}` : undefined }));
  return drawCard(canvas, { ground: spec.ground, line: spec.line, logo: spec.logo, tiles }, size, fontFamily, scale);
}

/** The site's own type, by the name a canvas can use. */
export function canvasFont(): string {
  const probe = document.createElement('span');
  probe.style.fontFamily = 'var(--font-departure-mono)';
  probe.style.position = 'fixed';
  probe.style.visibility = 'hidden';
  document.body.appendChild(probe);
  const family = getComputedStyle(probe).fontFamily;
  document.body.removeChild(probe);
  return family && !family.includes('var(') ? `${family}, ui-monospace, monospace` : 'ui-monospace, monospace';
}

export function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`could not load ${url}`));
    img.src = url;
  });
}

const ART_SIDE = 64;
const KEEP = 256;
const AT_ONCE = 6;
const art = new Map<number, Promise<HTMLCanvasElement>>();
let running = 0;
const waiting: (() => void)[] = [];

async function inTurn<T>(job: () => Promise<T>): Promise<T> {
  if (running >= AT_ONCE) await new Promise<void>((go) => waiting.push(go));
  running++;
  try {
    return await job();
  } finally {
    running--;
    waiting.shift()?.();
  }
}

async function readArt(id: number): Promise<HTMLCanvasElement> {
  const res = await fetch(`/api/booa-image/${id}`, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`BOOA #${id}: ${res.status}`);
  const url = URL.createObjectURL(new Blob([await res.text()], { type: 'image/svg+xml' }));
  try {
    const img = await loadImage(url);
    const tile = document.createElement('canvas');
    tile.width = ART_SIDE;
    tile.height = ART_SIDE;
    const ctx = tile.getContext('2d');
    if (!ctx) throw new Error('no canvas');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0, ART_SIDE, ART_SIDE);
    return tile;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** A BOOA's picture at its own 64 pixels, read once and kept; a failed read is forgotten so it can be tried again. */
export function loadArt(id: number): Promise<HTMLCanvasElement> {
  const kept = art.get(id);
  if (kept) return kept;
  const reading = inTurn(() => readArt(id));
  art.set(id, reading);
  reading.catch(() => art.delete(id));
  if (art.size > KEEP) art.delete(art.keys().next().value as number);
  return reading;
}
