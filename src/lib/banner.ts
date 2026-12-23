export type SizeId = 'square' | 'x' | 'header' | 'og' | 'story';

export const SIZES: Record<SizeId, { w: number; h: number; label: string }> = {
  square: { w: 1080, h: 1080, label: 'Square · 1080 × 1080' },
  x: { w: 1200, h: 675, label: 'X post · 1200 × 675' },
  header: { w: 1500, h: 500, label: 'X header · 1500 × 500' },
  og: { w: 1200, h: 630, label: 'Link · 1200 × 630' },
  story: { w: 1080, h: 1920, label: 'Story · 1080 × 1920' },
};

export const MAX_BY_ID = 48;
export const MAX_FROM_WALLET = 100;
export const LINE_MAX = 40;

export type Slot = { x: number; y: number; w: number; h: number };

/** Departure Mono's capitals are 8 of its 11 pixels tall. */
export const CAP = 8 / 11;

/** The logo is 47 by 12 cells. */
export const LOGO_RATIO = 47 / 12;

/** `ink` is the height of the logo and of the capitals in the line above: one size, so the two bands match. A multiple of twelve keeps the logo's cells on whole pixels. */
const METRICS: Record<SizeId, { m: number; ink: number }> = {
  square: { m: 80, ink: 24 },
  x: { m: 80, ink: 24 },
  header: { m: 80, ink: 24 },
  og: { m: 80, ink: 24 },
  story: { m: 96, ink: 36 },
};

/** A tile's corners are rounded a little, enough to tell one picture from the next. */
export const tileRadius = (side: number) => Math.max(2, Math.round(side * 0.015));

/** Width of the thin line round a tile: most BOOAs share the ground's black, and the line is what tells them apart. */
export const tileLine = (side: number) => Math.max(1, Math.round(side / 400));

/** A grid of full rows is taken while its tiles stay at least this large beside the largest possible. */
const FULL_ROWS_WORTH = 0.75;

/**
 * `n` square tiles in a w by h area. Full rows first (six is three and three, fifty is ten by five),
 * as long as that keeps the tiles near their largest; otherwise the column count that draws them
 * largest, a tie going to more columns. `rowExtra` is height each row needs beyond its tiles.
 */
export function gridPlan(n: number, w: number, h: number, gap: number, rowExtra = 0): { cols: number; rows: number; side: number } {
  let best = { cols: 1, rows: n, side: 0 };
  let full: typeof best | null = null;
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const side = Math.floor(Math.min((w - (cols - 1) * gap) / cols, (h - (rows - 1) * gap - rows * rowExtra) / rows));
    if (side >= best.side) best = { cols, rows, side };
    if (n % cols === 0 && (!full || side >= full.side)) full = { cols, rows, side };
  }
  return full && full.side >= best.side * FULL_ROWS_WORTH ? full : best;
}

/** How many tiles each row holds: as even as the count allows, the fuller rows first. */
export function rowCounts(n: number, rows: number): number[] {
  const base = Math.floor(n / rows);
  return Array.from({ length: rows }, (_, r) => base + (r < n % rows ? 1 : 0));
}

export type SheetLayout = {
  slots: Slot[];
  margin: number;
  /** Height kept above the tiles for the holder's line and below them for the logo: the same on both sides. */
  head: number;
  foot: number;
  /** Where the tiles start and how wide they run: the line above aligns with them. */
  left: number;
  width: number;
  /** Font size of the line above: its capitals come out `ink` tall. */
  eyebrowPx: number;
  ink: number;
};

export function sheetLayout(n: number, size: SizeId, opts: { eyebrow: boolean; brand: boolean; labelRoom?: number }): SheetLayout {
  const { w: W, h: H } = SIZES[size];
  const mt = METRICS[size];
  const margin = Math.round(mt.m * 0.6);
  const ink = mt.ink;
  const eyebrowPx = ink / CAP;
  // One of the two is enough to keep both bands: the tiles stay in the middle of the card.
  const band = opts.eyebrow || opts.brand ? ink + Math.round(margin * 0.5) : 0;
  const head = band;
  const foot = band;
  const base = { margin, head, foot, eyebrowPx, ink };
  if (n <= 0) return { ...base, slots: [], left: margin, width: W - 2 * margin };

  // Many BOOAs: the space between them shrinks with them.
  const gap = Math.max(4, Math.round(margin * 0.5 * Math.min(1, 6 / Math.sqrt(n))));
  const aw = W - 2 * margin;
  const ah = H - 2 * margin - head - foot;
  // A label set outside a tile sits just above it, so every row is that much taller.
  const room = opts.labelRoom ?? 0;
  const plan = gridPlan(n, aw, ah, gap, room);
  const s = Math.max(1, plan.side);
  const gw = plan.cols * s + (plan.cols - 1) * gap;
  const gh = plan.rows * (s + room) + (plan.rows - 1) * gap;
  const x0 = margin + (aw - gw) / 2;
  const y0 = margin + head + (ah - gh) / 2;
  const slots = rowCounts(n, plan.rows).flatMap((inRow, row) =>
    Array.from({ length: inRow }, (_, col) => ({
      x: x0 + ((plan.cols - inRow) * (s + gap)) / 2 + col * (s + gap),
      y: y0 + room + row * (s + room + gap),
      w: s,
      h: s,
    })),
  );
  return { ...base, slots, left: x0, width: gw };
}

/** Take the item at `from` and put it at `to`; the others slide. */
export function reorder<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  if (from < 0 || to < 0 || from >= next.length || to >= next.length) return next;
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function bannerCaption(ids: number[], host = 'booa.app'): string {
  const who = ids.length === 1 ? 'My BOOA' : `My ${ids.length} BOOAs`;
  return `${who}: ${ids.map((id) => `#${id}`).join(', ')}. ${host}`;
}
