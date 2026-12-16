export function line(x0: number, y0: number, x1: number, y1: number): [number, number][] {
  const out: [number, number][] = [];
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    out.push([x0, y0]);
    if (x0 === x1 && y0 === y1) return out;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

function neighbours(p: number, f: (q: number) => void) {
  const x = p & 63;
  if (x > 0) f(p - 1);
  if (x < 63) f(p + 1);
  if (p >= 64) f(p - 64);
  if (p < 4032) f(p + 64);
}

export function floodRegion(start: number, allowed: (p: number) => boolean): number[] {
  if (start < 0 || start > 4095 || !allowed(start)) return [];
  const seen = new Uint8Array(4096);
  const out: number[] = [];
  const stack = [start];
  seen[start] = 1;
  while (stack.length) {
    const p = stack.pop()!;
    out.push(p);
    neighbours(p, (q) => { if (!seen[q] && allowed(q)) { seen[q] = 1; stack.push(q); } });
  }
  return out;
}

export function outlineRing(mask: Uint8Array): number[] {
  const out: number[] = [];
  for (let p = 0; p < 4096; p++) {
    if (!mask[p]) continue;
    let edge = false;
    neighbours(p, (q) => { if (!mask[q]) edge = true; });
    if (edge) out.push(p);
  }
  return out;
}

export function gapArea(mask: Uint8Array, r: number): Uint8Array {
  const morph = (src: Uint8Array, grow: boolean) => {
    const out = new Uint8Array(4096);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      let v = grow ? 0 : 1;
      scan: for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const xx = x + dx, yy = y + dy;
        const s = xx < 0 || yy < 0 || xx > 63 || yy > 63 ? (grow ? 0 : 1) : src[yy * 64 + xx];
        if (grow && s) { v = 1; break scan; }
        if (!grow && !s) { v = 0; break scan; }
      }
      out[y * 64 + x] = v;
    }
    return out;
  };
  const figure = new Uint8Array(4096);
  for (let p = 0; p < 4096; p++) figure[p] = mask[p] ? 0 : 1;
  const closed = morph(morph(figure, true), false);
  const gaps = new Uint8Array(4096);
  for (let p = 0; p < 4096; p++) gaps[p] = mask[p] && closed[p] ? 1 : 0;
  return gaps;
}
