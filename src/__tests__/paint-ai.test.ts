import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import sharp from 'sharp';
import { ContractFunctionExecutionError, ContractFunctionRevertedError } from 'viem';
import { getBooaAgent } from '@/lib/server/booa';
import { lookRgba, settle, holeMask, keyFor, paintPrompt, PAINT_AI_SCALE } from '@/lib/paint-ai';
import { bgSlot, outsideMask, posterize, BOOA_PALETTES } from '@/lib/booa-palettes';

const palette = posterize(BOOA_PALETTES[0].colors, 16);

function figureGrid() {
  const grid = new Uint8Array(4096).fill(6);
  for (let y = 20; y < 50; y++) for (let x = 20; x < 44; x++) grid[y * 64 + x] = 0;
  for (let y = 30; y < 34; y++) for (let x = 28; x < 36; x++) grid[y * 64 + x] = 1;
  return grid;
}

function upscale(cells: Uint8ClampedArray, shiftX = 0) {
  const w = 64 * PAINT_AI_SCALE;
  const out = new Uint8ClampedArray(w * w * 4);
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
    const cx = Math.min(63, Math.max(0, Math.floor(x / PAINT_AI_SCALE) - shiftX)), cy = Math.floor(y / PAINT_AI_SCALE);
    out.set(cells.subarray((cy * 64 + cx) * 4, (cy * 64 + cx) * 4 + 4), (y * w + x) * 4);
  }
  return out;
}

function paintCell(cells: Uint8ClampedArray, x: number, y: number, hex: string) {
  cells.set([parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16), 255], (y * 64 + x) * 4);
}

describe('AI paint settle', () => {
  const grid = figureGrid();
  const bgIdx = bgSlot(grid);
  const mask = outsideMask(grid, bgIdx);
  const base = { width: 64 * PAINT_AI_SCALE, height: 64 * PAINT_AI_SCALE, grid, mask, palette, bg: '', bgSlot: bgIdx, paint: [], cap: 1000 };

  it('turns a drawn background shape into paint and ignores a lone speck', () => {
    const cells = lookRgba(grid, mask, palette, '', bgIdx, []);
    for (let y = 5; y < 8; y++) for (let x = 5; x < 8; x++) paintCell(cells, x, y, palette[13]);
    paintCell(cells, 60, 60, palette[13]);
    const r = settle({ ...base, rgba: upscale(cells) });
    expect(r.changed).toBe(9);
    expect(r.paint.every((e) => e.slot === 13)).toBe(true);
    expect(r.paint.map((e) => e.pos)).toContain(6 * 64 + 6);
    expect(r.paint.map((e) => e.pos)).not.toContain(60 * 64 + 60);
  });

  it('never paints the figure and never uses the background slot', () => {
    const cells = lookRgba(grid, mask, palette, '', bgIdx, []);
    for (let y = 22; y < 26; y++) for (let x = 22; x < 26; x++) paintCell(cells, x, y, palette[13]);
    const r = settle({ ...base, rgba: upscale(cells) });
    expect(r.changed).toBe(0);
    expect(r.paint.every((e) => mask[e.pos] === 1 && e.slot !== bgIdx)).toBe(true);
  });

  it('lines the reply up again when the model shifts the picture', () => {
    const cells = lookRgba(grid, mask, palette, '', bgIdx, []);
    for (let y = 5; y < 8; y++) for (let x = 5; x < 8; x++) paintCell(cells, x, y, palette[13]);
    const r = settle({ ...base, rgba: upscale(cells, 1) });
    expect(r.changed).toBe(9);
    expect(r.paint.map((e) => e.pos)).toContain(5 * 64 + 5);
    expect(r.paint.map((e) => e.pos)).not.toContain(5 * 64 + 8);
  });

  it('turns a whole new backdrop into the background colour instead of paint', () => {
    const cells = lookRgba(grid, mask, palette, '', bgIdx, []);
    for (let pos = 0; pos < 4096; pos++) if (mask[pos]) paintCell(cells, pos & 63, pos >> 6, palette[14]);
    for (let y = 5; y < 8; y++) for (let x = 5; x < 8; x++) paintCell(cells, x, y, palette[13]);
    const r = settle({ ...base, rgba: upscale(cells) });
    expect(r.bg).toBe(palette[14].toUpperCase());
    expect(r.changed).toBe(9);
  });

  it('fills a gap inside the figure with the figure colour', () => {
    const notched = figureGrid();
    for (let y = 34; y < 36; y++) for (let x = 20; x < 26; x++) notched[y * 64 + x] = 6;
    const nIdx = bgSlot(notched);
    const nMask = outsideMask(notched, nIdx);
    const cells = lookRgba(notched, nMask, palette, '', nIdx, []);
    for (let y = 34; y < 36; y++) for (let x = 20; x < 26; x++) paintCell(cells, x, y, palette[0]);
    const r = settle({ ...base, grid: notched, mask: nMask, bgSlot: nIdx, rgba: upscale(cells) });
    expect(r.changed).toBe(12);
    expect(r.paint.every((e) => e.slot === 0)).toBe(true);
    expect(r.bg).toBeNull();
  });

  it('keeps a dark detail the model draws in the background colour once the backdrop changes', () => {
    const notched = figureGrid();
    for (let y = 34; y < 36; y++) for (let x = 20; x < 26; x++) notched[y * 64 + x] = 6;
    const nIdx = bgSlot(notched);
    const nMask = outsideMask(notched, nIdx);
    const cells = lookRgba(notched, nMask, palette, '', nIdx, []);
    for (let pos = 0; pos < 4096; pos++) if (nMask[pos]) paintCell(cells, pos & 63, pos >> 6, palette[14]);
    for (let y = 34; y < 36; y++) for (let x = 20; x < 26; x++) paintCell(cells, x, y, palette[nIdx]);
    const r = settle({ ...base, grid: notched, mask: nMask, bgSlot: nIdx, rgba: upscale(cells) });
    expect(r.bg).toBe(palette[14].toUpperCase());
    const notch = r.paint.filter((e) => (e.pos >> 6) >= 34 && (e.pos >> 6) < 36 && (e.pos & 63) >= 20 && (e.pos & 63) < 26);
    expect(notch).toHaveLength(12);
    expect(notch.every((e) => e.slot !== nIdx && palette[e.slot].toUpperCase() !== palette[14].toUpperCase() && palette[e.slot] !== palette[nIdx])).toBe(true);
  });

  it('leaves a hole alone when the model keeps it in the background colour and the backdrop stays', () => {
    const notched = figureGrid();
    for (let y = 34; y < 36; y++) for (let x = 20; x < 26; x++) notched[y * 64 + x] = 6;
    const nIdx = bgSlot(notched);
    const nMask = outsideMask(notched, nIdx);
    const cells = lookRgba(notched, nMask, palette, '', nIdx, []);
    const r = settle({ ...base, grid: notched, mask: nMask, bgSlot: nIdx, rgba: upscale(cells) });
    expect(r.changed).toBe(0);
    expect(r.bg).toBeNull();
  });

  it('takes a wide negative area the model fills with the character colour', () => {
    const cells = lookRgba(grid, mask, palette, '', bgIdx, []);
    for (let y = 30; y < 40; y++) for (let x = 44; x < 50; x++) paintCell(cells, x, y, palette[0]);
    const r = settle({ ...base, rgba: upscale(cells) });
    expect(r.changed).toBe(60);
    expect(r.paint.map((e) => e.pos)).toContain(35 * 64 + 44);
  });

  it('marks holes in magenta for the model and leaves them alone when the model does', () => {
    const notched = figureGrid();
    for (let y = 34; y < 36; y++) for (let x = 20; x < 26; x++) notched[y * 64 + x] = 6;
    const nIdx = bgSlot(notched);
    const nMask = outsideMask(notched, nIdx);
    const holes = holeMask(nMask, [{ pos: 34 * 64 + 20, slot: 0 }]);
    expect(holes[35 * 64 + 22]).toBe(1);
    expect(holes[34 * 64 + 20]).toBe(0);
    expect(holes[5 * 64 + 5]).toBe(0);
    const cells = lookRgba(notched, nMask, palette, '', nIdx, [], holes);
    expect([...cells.subarray((35 * 64 + 22) * 4, (35 * 64 + 22) * 4 + 3)]).toEqual([255, 0, 255]);
    const r = settle({ ...base, grid: notched, mask: nMask, bgSlot: nIdx, rgba: upscale(cells) });
    expect(r.changed).toBe(0);
    expect(r.bg).toBeNull();
  });

  it('ignores holes the model only swapped for the colour closest to the marker', () => {
    const notched = figureGrid();
    for (let y = 34; y < 36; y++) for (let x = 20; x < 26; x++) notched[y * 64 + x] = 6;
    const nIdx = bgSlot(notched);
    const nMask = outsideMask(notched, nIdx);
    const key = keyFor(palette);
    const [kr, kg, kb] = [parseInt(key.slice(0, 2), 16), parseInt(key.slice(2, 4), 16), parseInt(key.slice(4, 6), 16)];
    const lookalike = palette.reduce((best, h) => {
      const d = (c: string) => (parseInt(c.slice(0, 2), 16) - kr) ** 2 + (parseInt(c.slice(2, 4), 16) - kg) ** 2 + (parseInt(c.slice(4, 6), 16) - kb) ** 2;
      return d(h) < d(best) ? h : best;
    });
    const cells = lookRgba(notched, nMask, palette, '', nIdx, []);
    for (let y = 34; y < 36; y++) for (let x = 20; x < 26; x++) paintCell(cells, x, y, lookalike);
    const r = settle({ ...base, grid: notched, mask: nMask, bgSlot: nIdx, rgba: upscale(cells) });
    expect(r.changed).toBe(0);
  });

  it('tells the model the palette and keeps the unstorable background colour out of what it draws', () => {
    const text = paintPrompt('a city', palette, 0, true);
    const drawLine = text.split('\n').find((l) => l.startsWith('3.'))!;
    expect(drawLine).toContain(`#${palette[1].toUpperCase()}`);
    expect(drawLine).toContain(`Never draw with #${palette[0].toUpperCase()}`);
    expect(drawLine.split('Never draw')[0]).not.toContain(`#${palette[0].toUpperCase()}`);
    expect(text).toContain(`#${keyFor(palette)}`);
  });

  it('makes the most used colour of a pattern too big to paint the free background', () => {
    const cells = lookRgba(grid, mask, palette, '', bgIdx, []);
    const band = (pos: number) => ((pos & 63) + (pos >> 6)) % 20;
    for (let pos = 0; pos < 4096; pos++) if (mask[pos]) paintCell(cells, pos & 63, pos >> 6, palette[band(pos) < 8 ? 13 : band(pos) < 14 ? 3 : 11]);
    const r = settle({ ...base, rgba: upscale(cells), cap: 2600 });
    expect(r.bg).toBe(palette[13].toUpperCase());
    expect(r.dropped).toBe(0);
    expect(r.paint.some((e) => e.slot === 13)).toBe(false);
  });

  it('keeps whole shapes that fit and drops the rest at the paint cap', () => {
    const cells = lookRgba(grid, mask, palette, '', bgIdx, []);
    for (let y = 2; y < 6; y++) for (let x = 2; x < 6; x++) paintCell(cells, x, y, palette[13]);
    for (let y = 2; y < 4; y++) for (let x = 50; x < 52; x++) paintCell(cells, x, y, palette[13]);
    const r = settle({ ...base, rgba: upscale(cells), cap: 18 });
    expect(r.changed).toBe(16);
    expect(r.dropped).toBe(4);
    expect(r.paint.length).toBeLessThanOrEqual(18);
  });

  it('keeps a full scene that is just over the paint cap instead of dropping all of it', () => {
    const cells = lookRgba(grid, mask, palette, '', bgIdx, []);
    const slots = [1, 2, 3, 4, 5, 13, 14];
    let scene = 0;
    for (let pos = 0; pos < 4096; pos++) {
      if (!mask[pos] || pos >= 4096 - 300) continue;
      paintCell(cells, pos & 63, pos >> 6, palette[slots[(pos >> 6) % slots.length]]);
      scene++;
    }
    const cap = scene - 50;
    const r = settle({ ...base, rgba: upscale(cells), cap });
    expect(r.changed).toBeGreaterThan(scene * 0.7);
    expect(r.paint.length).toBeLessThanOrEqual(cap);
    expect(r.paint.every((e) => mask[e.pos] === 1 && e.slot !== bgIdx)).toBe(true);
  });

  it('leaves out the pixels closest to the backdrop first when a scene is over the cap', () => {
    const cells = lookRgba(grid, mask, palette, '', bgIdx, []);
    const [far, near] = [1, 2, 3, 4, 5, 13, 14]
      .map((i) => ({ i, d: [0, 2, 4].reduce((n, k) => n + (parseInt(palette[i].slice(k, k + 2), 16) - parseInt(palette[bgIdx].slice(k, k + 2), 16)) ** 2, 0) }))
      .sort((a, b) => b.d - a.d).filter((_, i, all) => i === 0 || i === all.length - 1).map((x) => x.i);
    for (let y = 0; y < 10; y++) for (let x = 0; x < 40; x++) paintCell(cells, x, y, palette[x < 20 ? far : near]);
    const r = settle({ ...base, rgba: upscale(cells), cap: 250 });
    expect(r.paint).toHaveLength(250);
    expect(r.paint.filter((e) => e.slot === far)).toHaveLength(200);
    expect(r.dropped).toBe(150);
  });
});

const store = new Map<string, string>();
const generateMock = vi.fn();
const HOLDER = '0x00000000000000000000000000000000000000aa';
const reads: { owner: string | Error; bitmap: string } = { owner: HOLDER, bitmap: '' };

vi.mock('@/lib/server/redis', () => ({
  getRedis: () => ({
    set: vi.fn(async (k: string, v: string, o?: { nx?: boolean }) => {
      if (o?.nx && store.has(k)) return null;
      store.set(k, v);
      return 'OK';
    }),
    del: vi.fn(async (k: string) => (store.delete(k) ? 1 : 0)),
    exists: vi.fn(async (k: string) => (store.has(k) ? 1 : 0)),
    incr: vi.fn(async (k: string) => { const n = Number(store.get(k) ?? 0) + 1; store.set(k, String(n)); return n; }),
    expire: vi.fn(async () => 1),
  }),
}));
vi.mock('@/lib/ratelimit', () => ({ heavyLimiter: { limit: vi.fn(async () => ({ success: true })) } }));
const events: { outcome: string; mode: string; reason?: string; ms: Record<string, number> }[] = [];
vi.mock('@/lib/server/paint-ai-log', () => ({ recordPaintAi: vi.fn(async (e: { outcome: string; mode: string; ms: Record<string, number> }) => { events.push(e); }) }));
vi.mock('@/lib/server/origin', () => ({ isAllowedOrigin: () => true }));
vi.mock('@/lib/server/booa', () => ({
  isTokenId: (id: number) => Number.isInteger(id) && id >= 0 && id < 3333,
  getBooaAgent: vi.fn(async () => ({ agentId: 1 })),
}));
vi.mock('@/lib/server/gemini', () => ({
  generate: (...a: unknown[]) => generateMock(...a),
  AiBudgetExceeded: class extends Error { period = 'day'; },
}));
vi.mock('viem', async (orig) => {
  const real = await orig<typeof import('viem')>();
  return {
    ...real,
    createPublicClient: () => ({
      readContract: vi.fn(async ({ functionName }: { functionName: string }) => {
        if (functionName !== 'ownerOf') return reads.bitmap;
        if (reads.owner instanceof Error) throw reads.owner;
        return reads.owner;
      }),
    }),
  };
});

function bitmapHex(grid: Uint8Array) {
  let hex = '0x';
  for (let i = 0; i < 2048; i++) hex += ((grid[i * 2] << 4) | grid[i * 2 + 1]).toString(16).padStart(2, '0');
  return hex;
}

async function modelReply(addShape: boolean, backdrop?: string) {
  const grid = figureGrid();
  const bgIdx = bgSlot(grid);
  const m = outsideMask(grid, bgIdx);
  const cells = lookRgba(grid, m, palette, '', bgIdx, []);
  if (backdrop) for (let pos = 0; pos < 4096; pos++) if (m[pos]) paintCell(cells, pos & 63, pos >> 6, backdrop);
  if (addShape) for (let y = 5; y < 8; y++) for (let x = 5; x < 8; x++) paintCell(cells, x, y, palette[13]);
  const png = await sharp(Buffer.from(upscale(cells)), { raw: { width: 512, height: 512, channels: 4 } }).png().toBuffer();
  return { candidates: [{ content: { parts: [{ inlineData: { data: png.toString('base64'), mimeType: 'image/png' } }] } }] };
}

const noPicture = { candidates: [], usageMetadata: { promptTokenCount: 1300 } };

async function post(headers: Record<string, string> = {}) {
  const { POST } = await import('@/app/api/paint-ai/route');
  return POST(new NextRequest('http://localhost:3000/api/paint-ai', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-siwe-address': HOLDER, ...headers },
    body: JSON.stringify({ tokenId: 7, prompt: 'a small moon', palette: 0, levels: 16, bg: '', paint: [] }),
  }));
}

describe('POST /api/paint-ai free edit', () => {
  beforeEach(() => {
    store.clear();
    events.length = 0;
    generateMock.mockReset();
    reads.owner = HOLDER;
    reads.bitmap = bitmapHex(figureGrid());
  });

  it('spends the one free edit and refuses a second one', async () => {
    generateMock.mockResolvedValue(await modelReply(true));
    const first = await post();
    expect(first.status).toBe(200);
    expect((await first.json()).changed).toBe(9);
    const second = await post();
    expect(second.status).toBe(402);
    expect(generateMock).toHaveBeenCalledTimes(1);
    expect(events.map((e) => e.outcome)).toEqual(['ok', 'free_used']);
    expect(events[0].mode).toBe('free');
    expect(events[0].ms.model).toBeGreaterThanOrEqual(0);
    expect(events[0].ms.total).toBeGreaterThanOrEqual(events[0].ms.model);
  });

  it('gives the free edit back when the model fails', async () => {
    generateMock.mockRejectedValueOnce(new Error('upstream down'));
    expect((await post()).status).toBe(502);
    expect(store.has('paint-ai:free:7')).toBe(false);
    generateMock.mockResolvedValue(await modelReply(true));
    expect((await post()).status).toBe(200);
  });

  it('gives it back when nothing usable came back, but only twice', async () => {
    generateMock.mockResolvedValue(await modelReply(false));
    for (let i = 0; i < 2; i++) expect((await (await post()).json()).refunded).toBe(true);
    expect((await (await post()).json()).refunded).toBe(false);
    expect((await post()).status).toBe(402);
  });

  it('spends the free edit when the reply only changes the background colour', async () => {
    generateMock.mockResolvedValue(await modelReply(false, palette[14]));
    const d = await (await post()).json();
    expect(d.bg).toBe(palette[14].toUpperCase());
    expect(d.refunded).toBe(false);
    expect((await post()).status).toBe(402);
  });

  it('lets an own key through after the free edit is used, without touching it', async () => {
    store.set('paint-ai:free:7', 'used');
    generateMock.mockResolvedValue(await modelReply(true));
    const res = await post({ 'x-gemini-key': `AIza${'a'.repeat(35)}` });
    expect(res.status).toBe(200);
    expect(generateMock.mock.calls[0][1]).toMatchObject({ tool: 'paint', userApiKey: `AIza${'a'.repeat(35)}` });
  });

  it('refuses a wallet that does not hold the BOOA', async () => {
    const res = await post({ 'x-siwe-address': '0x00000000000000000000000000000000000000bb' });
    expect(res.status).toBe(403);
    expect(generateMock).not.toHaveBeenCalled();
    expect(store.size).toBe(0);
  });

  it('gives the free edit back when the model returns no picture', async () => {
    generateMock.mockResolvedValue(noPicture);
    expect((await post()).status).toBe(502);
    expect(store.has('paint-ai:free:7')).toBe(false);
  });

  it('records why the model returned no picture and says the free edit is still there', async () => {
    generateMock.mockResolvedValueOnce({ candidates: [{ finishReason: 'IMAGE_SAFETY' }] });
    const blocked = await (await post()).json();
    expect(events.at(-1)).toMatchObject({ outcome: 'no_image', reason: 'IMAGE_SAFETY' });
    expect(blocked.error).toMatch(/blocked/i);
    expect(blocked.error).toMatch(/free edit was not used/i);

    generateMock.mockResolvedValueOnce({ promptFeedback: { blockReason: 'PROHIBITED_CONTENT' } });
    await post();
    expect(events.at(-1)?.reason).toBe('PROHIBITED_CONTENT');

    generateMock.mockResolvedValueOnce(noPicture);
    const empty = await (await post()).json();
    expect(events.at(-1)?.reason).toBe('NONE');
    expect(empty.error).not.toMatch(/blocked/i);
    expect(empty.error).toMatch(/free edit was not used/i);
  });

  it('does not mention the free edit to someone using their own key', async () => {
    generateMock.mockResolvedValueOnce({ candidates: [{ finishReason: 'IMAGE_SAFETY' }] });
    const d = await (await post({ 'x-gemini-key': `AIza${'a'.repeat(35)}` })).json();
    expect(d.error).toMatch(/blocked/i);
    expect(d.error).not.toMatch(/free edit/i);
  });

  it('stops paying for free attempts on one BOOA after the daily limit', async () => {
    generateMock.mockResolvedValue(noPicture);
    const statuses: number[] = [];
    for (let i = 0; i < 12; i++) statuses.push((await post()).status);
    expect(generateMock).toHaveBeenCalledTimes(5);
    expect(statuses.slice(0, 5)).toEqual([502, 502, 502, 502, 502]);
    expect(statuses.slice(5).every((s) => s === 429)).toBe(true);
    expect(store.has('paint-ai:free:7')).toBe(false);
    expect(events.at(-1)?.outcome).toBe('free_limit');
  });

  it('counts attempts that end in a model error too', async () => {
    generateMock.mockRejectedValue(new Error('upstream down'));
    for (let i = 0; i < 12; i++) await post();
    expect(generateMock).toHaveBeenCalledTimes(5);
  });

  it('does not count attempts made with the holder\'s own key', async () => {
    generateMock.mockResolvedValue(noPicture);
    for (let i = 0; i < 8; i++) expect((await post({ 'x-gemini-key': `AIza${'a'.repeat(35)}` })).status).toBe(502);
    expect(generateMock).toHaveBeenCalledTimes(8);
    expect((await post()).status).toBe(502);
    expect(generateMock).toHaveBeenCalledTimes(9);
  });

  it('refuses a BOOA that is not awakened', async () => {
    vi.mocked(getBooaAgent).mockResolvedValueOnce(null);
    const res = await post();
    expect(res.status).toBe(403);
    expect((await res.json()).error).toMatch(/awaken/i);
  });

  it('treats a BOOA that does not exist on Ethereum as not held', async () => {
    const call = { abi: [], functionName: 'ownerOf' };
    const nonexistentToken = `0x7e273289${'0'.repeat(63)}7` as const;
    reads.owner = new ContractFunctionExecutionError(new ContractFunctionRevertedError({ ...call, data: nonexistentToken }), call);
    expect((await post()).status).toBe(403);
    expect(generateMock).not.toHaveBeenCalled();
  });

  it('reports an RPC internal error as a failed read, though viem labels it a revert', async () => {
    const call = { abi: [], functionName: 'ownerOf' };
    reads.owner = new ContractFunctionExecutionError(new ContractFunctionRevertedError({ ...call, message: 'internal error' }), call);
    const res = await post();
    expect(res.status).toBe(502);
    expect((await res.json()).error).not.toMatch(/holder/i);
  });

  it('reports a failed chain read as a failed read, not as a missing holder', async () => {
    reads.owner = new Error('rpc down');
    const res = await post();
    expect(res.status).toBe(502);
    expect((await res.json()).error).not.toMatch(/holder/i);
    expect(generateMock).not.toHaveBeenCalled();
  });

  it('reports a failed agent lookup as a failed read, not as a BOOA that is not awake', async () => {
    vi.mocked(getBooaAgent).mockRejectedValueOnce(new Error('index unavailable'));
    const res = await post();
    expect(res.status).toBe(502);
    expect((await res.json()).error).not.toMatch(/awaken/i);
    expect(generateMock).not.toHaveBeenCalled();
  });
});
