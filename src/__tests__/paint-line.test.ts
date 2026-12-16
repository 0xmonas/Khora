import { describe, it, expect } from 'vitest';
import { line, floodRegion, outlineRing, gapArea } from '@/lib/paint-tools';

describe('paint stroke line', () => {
  it('fills every cell between two points so fast drags leave no gaps', () => {
    expect(line(0, 0, 4, 0)).toEqual([[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]]);
    expect(line(3, 3, 0, 0)).toEqual([[3, 3], [2, 2], [1, 1], [0, 0]]);
    const steep = line(0, 0, 2, 6);
    expect(steep).toHaveLength(7);
    expect(steep[0]).toEqual([0, 0]);
    expect(steep[6]).toEqual([2, 6]);
  });

  it('returns the single cell for a click', () => {
    expect(line(5, 9, 5, 9)).toEqual([[5, 9]]);
  });
});

const box = (x0: number, y0: number, x1: number, y1: number) => {
  const mask = new Uint8Array(4096).fill(1);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) mask[y * 64 + x] = 0;
  return mask;
};

describe('paint region tools', () => {
  it('flood fill stays inside the allowed area', () => {
    const mask = box(10, 0, 10, 63);
    const left = floodRegion(0, (p) => mask[p] === 1);
    expect(left).toHaveLength(10 * 64);
    expect(left.every((p) => (p & 63) < 10)).toBe(true);
    expect(floodRegion(10, (p) => mask[p] === 1)).toEqual([]);
  });

  it('outline is the one-pixel ring of background around the figure', () => {
    const ring = outlineRing(box(20, 20, 29, 29));
    expect(ring).toHaveLength(40);
    expect(ring).toContain(19 * 64 + 20);
    expect(ring).not.toContain(19 * 64 + 19);
  });

  it('gap area finds background notches inside the figure but not the open background', () => {
    const mask = box(20, 20, 39, 39);
    for (let y = 30; y <= 31; y++) for (let x = 20; x <= 29; x++) mask[y * 64 + x] = 1;
    const gaps = gapArea(mask, 2);
    expect(gaps[30 * 64 + 25]).toBe(1);
    expect(gaps[0]).toBe(0);
    expect(gaps[10 * 64 + 10]).toBe(0);
    expect(gaps[25 * 64 + 25]).toBe(0);
  });
});
