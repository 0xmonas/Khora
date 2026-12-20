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

const METRICS: Record<SizeId, { m: number; eyebrow: number; footer: number }> = {
  square: { m: 80, eyebrow: 26, footer: 24 },
  x: { m: 80, eyebrow: 22, footer: 22 },
  header: { m: 80, eyebrow: 22, footer: 22 },
  og: { m: 80, eyebrow: 22, footer: 22 },
  story: { m: 96, eyebrow: 30, footer: 26 },
};

/** `n` square tiles in a w by h area: the column count that draws them largest. A tie goes to more columns. */
export function gridPlan(n: number, w: number, h: number, gap: number): { cols: number; rows: number; side: number } {
  let best = { cols: 1, rows: n, side: 0 };
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const side = Math.floor(Math.min((w - (cols - 1) * gap) / cols, (h - (rows - 1) * gap) / rows));
    if (side >= best.side) best = { cols, rows, side };
  }
  return best;
}

export type SheetLayout = {
  slots: Slot[];
  margin: number;
  /** Height kept above the tiles for the holder's line, 0 without one. */
  head: number;
  /** Height kept below the tiles for the logo, 0 without it. */
  foot: number;
  /** Where the tiles start and how wide they run: the line above aligns with them. */
  left: number;
  width: number;
  eyebrowPx: number;
  logoHeight: number;
};

export function sheetLayout(n: number, size: SizeId, opts: { eyebrow: boolean; brand: boolean }): SheetLayout {
  const { w: W, h: H } = SIZES[size];
  const mt = METRICS[size];
  const margin = Math.round(mt.m * 0.6);
  const eyebrowPx = Math.round(mt.eyebrow * 1.5);
  const logoHeight = Math.round(mt.footer * 2.2);
  const head = opts.eyebrow ? Math.round(mt.eyebrow * 2.6) : 0;
  const foot = opts.brand ? logoHeight + Math.round(mt.footer * 1.2) : 0;
  const base = { margin, head, foot, eyebrowPx, logoHeight };
  if (n <= 0) return { ...base, slots: [], left: margin, width: W - 2 * margin };

  // Many BOOAs: the space between them shrinks with them.
  const gap = Math.max(4, Math.round(margin * 0.5 * Math.min(1, 6 / Math.sqrt(n))));
  const aw = W - 2 * margin;
  const ah = H - 2 * margin - head - foot;
  const plan = gridPlan(n, aw, ah, gap);
  const s = Math.max(1, plan.side);
  const gw = plan.cols * s + (plan.cols - 1) * gap;
  const gh = plan.rows * s + (plan.rows - 1) * gap;
  const x0 = margin + (aw - gw) / 2;
  const y0 = margin + head + (ah - gh) / 2;
  const slots = Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / plan.cols);
    const inRow = row === plan.rows - 1 ? n - row * plan.cols : plan.cols;
    return {
      x: x0 + ((plan.cols - inRow) * (s + gap)) / 2 + (i % plan.cols) * (s + gap),
      y: y0 + row * (s + gap),
      w: s,
      h: s,
    };
  });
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
