import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CAP, LOGO_RATIO, SIZES, bannerCaption, gridPlan, reorder, sheetLayout, tileLine, tileRadius, type SizeId } from '@/lib/banner';

const overlap = (a: { x: number; y: number; w: number; h: number }, b: typeof a) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('gridPlan', () => {
  it('puts four BOOAs in one row on a wide header', () => {
    expect(gridPlan(4, 1400, 400, 24)).toMatchObject({ cols: 4, rows: 1 });
  });

  it('puts four BOOAs two by two on a square', () => {
    expect(gridPlan(4, 984, 984, 24)).toMatchObject({ cols: 2, rows: 2 });
  });

  it('gives a tie to more columns, so the short last row is the fuller one', () => {
    expect(gridPlan(5, 984, 984, 24)).toMatchObject({ cols: 3, rows: 2 });
  });

  it('puts six BOOAs three and three on a wide post, not four and two', () => {
    expect(gridPlan(6, 1104, 448, 24)).toMatchObject({ cols: 3, rows: 2 });
  });

  it('takes full rows when they cost little: eight as four and four, fifty as ten by five', () => {
    expect(gridPlan(8, 984, 866, 24)).toMatchObject({ cols: 4, rows: 2 });
    expect(gridPlan(50, 984, 866, 20)).toMatchObject({ cols: 10, rows: 5 });
  });

  it('keeps the larger tiles when full rows would shrink them too far', () => {
    expect(gridPlan(14, 984, 866, 24)).toMatchObject({ cols: 4, rows: 4 });
  });

  it('keeps the tiles inside the area it was given', () => {
    const plan = gridPlan(7, 1104, 579, 24);
    expect(plan.cols * plan.side + (plan.cols - 1) * 24).toBeLessThanOrEqual(1104);
    expect(plan.rows * plan.side + (plan.rows - 1) * 24).toBeLessThanOrEqual(579);
  });
});

describe('sheetLayout', () => {
  it('draws nothing for an empty banner', () => {
    expect(sheetLayout(0, 'square', { eyebrow: false, brand: false }).slots).toEqual([]);
  });

  it.each(Object.keys(SIZES) as SizeId[])('keeps every tile on the %s card and apart from the others', (size) => {
    for (const n of [1, 2, 5, 12, 37, 100]) {
      const { slots, margin } = sheetLayout(n, size, { eyebrow: true, brand: true });
      const { w, h } = SIZES[size];
      expect(slots).toHaveLength(n);
      for (const s of slots) {
        expect(s.w).toBeGreaterThan(0);
        expect(s.x).toBeGreaterThanOrEqual(margin);
        expect(s.y).toBeGreaterThanOrEqual(margin);
        expect(s.x + s.w).toBeLessThanOrEqual(w - margin);
        expect(s.y + s.h).toBeLessThanOrEqual(h - margin);
      }
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) expect(overlap(slots[i], slots[j])).toBe(false);
    }
  });

  it('centres a short last row', () => {
    const { slots } = sheetLayout(5, 'square', { eyebrow: false, brand: false });
    const last = slots.slice(3);
    const middle = (last[0].x + last[1].x + last[1].w) / 2;
    expect(middle).toBeCloseTo(SIZES.square.w / 2, 5);
  });

  it('spreads a count that cannot fill its rows evenly: fourteen as 4, 4, 3, 3', () => {
    const { slots } = sheetLayout(14, 'square', { eyebrow: true, brand: true });
    const perRow = new Map<number, number>();
    for (const s of slots) perRow.set(s.y, (perRow.get(s.y) ?? 0) + 1);
    expect([...perRow.entries()].sort((a, b) => a[0] - b[0]).map(([, n]) => n)).toEqual([4, 4, 3, 3]);
  });

  it('keeps the logo small: under a twentieth of the card', () => {
    for (const size of Object.keys(SIZES) as SizeId[]) {
      expect(sheetLayout(4, size, { eyebrow: false, brand: true }).ink).toBeLessThan(SIZES[size].h / 20);
    }
  });

  it.each(Object.keys(SIZES) as SizeId[])('gives the line above and the logo below the same room on the %s card', (size) => {
    for (const n of [1, 6, 14, 50]) {
      const l = sheetLayout(n, size, { eyebrow: true, brand: true });
      const top = Math.min(...l.slots.map((s) => s.y));
      const bottom = Math.max(...l.slots.map((s) => s.y + s.h));
      expect(l.head).toBe(l.foot);
      // The capitals of the line are as tall as the logo, so the two bands hold the same ink.
      expect(l.eyebrowPx * CAP).toBeCloseTo(l.ink, 5);
      expect(top - (l.margin + l.ink)).toBeCloseTo(SIZES[size].h - l.margin - l.ink - bottom, 5);
    }
  });

  it('keeps the tiles in the middle of the card when only the logo is on', () => {
    const l = sheetLayout(6, 'square', { eyebrow: false, brand: true });
    const top = Math.min(...l.slots.map((s) => s.y));
    const bottom = Math.max(...l.slots.map((s) => s.y + s.h));
    expect(top).toBeCloseTo(SIZES.square.h - bottom, 5);
  });

  it('draws a thin line round each tile, a pixel on small ones and two on large ones', () => {
    expect(tileLine(80)).toBe(1);
    expect(tileLine(312)).toBe(1);
    expect(tileLine(880)).toBe(2);
  });

  it('keeps room above every tile when its label goes outside it', () => {
    for (const n of [1, 6, 14, 24]) {
      const room = 22;
      const l = sheetLayout(n, 'square', { eyebrow: true, brand: true, labelRoom: room });
      const rows = [...new Set(l.slots.map((s) => s.y))].sort((a, b) => a - b);
      expect(rows[0] - room).toBeGreaterThanOrEqual(l.margin + l.head);
      for (let r = 1; r < rows.length; r++) expect(rows[r] - room).toBeGreaterThanOrEqual(rows[r - 1] + l.slots[0].h);
      expect(Math.max(...l.slots.map((s) => s.y + s.h))).toBeLessThanOrEqual(SIZES.square.h - l.margin - l.foot);
    }
  });

  it('rounds the corners of a tile a little, never under two pixels', () => {
    expect(tileRadius(880)).toBe(13);
    expect(tileRadius(312)).toBe(5);
    expect(tileRadius(80)).toBe(2);
  });

  it('leaves room above for the line and below for the logo', () => {
    const bare = sheetLayout(4, 'square', { eyebrow: false, brand: false });
    const full = sheetLayout(4, 'square', { eyebrow: true, brand: true });
    expect(full.head).toBeGreaterThan(0);
    expect(full.foot).toBeGreaterThan(0);
    expect(Math.min(...full.slots.map((s) => s.y))).toBeGreaterThanOrEqual(bare.margin + full.head);
    expect(Math.max(...full.slots.map((s) => s.y + s.h))).toBeLessThanOrEqual(SIZES.square.h - bare.margin - full.foot);
  });
});

describe('reorder', () => {
  it('moves one BOOA and slides the others', () => {
    expect(reorder(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(reorder(['a', 'b', 'c', 'd'], 3, 1)).toEqual(['a', 'd', 'b', 'c']);
  });

  it('leaves the list alone for a place that is not on it', () => {
    const list = ['a', 'b'];
    expect(reorder(list, 0, 5)).toEqual(['a', 'b']);
    expect(reorder(list, -1, 0)).toEqual(['a', 'b']);
  });
});

describe('bannerCaption', () => {
  it('names one BOOA', () => {
    expect(bannerCaption([398])).toBe('My BOOA: #398. booa.app');
  });

  it('counts and lists several', () => {
    expect(bannerCaption([12, 398, 981])).toBe('My 3 BOOAs: #12, #398, #981. booa.app');
  });
});

describe('the logo', () => {
  it.each(['booalogo.svg', 'booalogo-dark.svg'])('%s has the shape the drawings give it', (file) => {
    const [, w, h] = readFileSync(`public/${file}`, 'utf8').match(/viewBox="0 0 (\d+) (\d+)"/)!.map(Number);
    expect(w / h).toBe(LOGO_RATIO);
  });

  it('is drawn on whole pixels on every card: it is twelve cells high', () => {
    for (const size of Object.keys(SIZES) as SizeId[]) {
      expect(sheetLayout(4, size, { eyebrow: false, brand: true }).ink % 12).toBe(0);
    }
  });
});
