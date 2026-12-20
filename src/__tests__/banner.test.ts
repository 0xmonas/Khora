import { describe, expect, it } from 'vitest';
import { SIZES, bannerCaption, gridPlan, reorder, sheetLayout, type SizeId } from '@/lib/banner';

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
