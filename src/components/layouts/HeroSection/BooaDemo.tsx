'use client';

import { useEffect, useRef, useState } from 'react';
import { Stage } from '@/components/stageshow/kit/stage';
import { Roll } from '@/components/stageshow/kit/motion/Roll';
import type { Act } from '@/components/stageshow/kit/act';
import { useTheme } from '@/components/providers/theme-provider';
import { C64, svgToGrid } from '@/lib/booa-palettes';
import './scenes.css';

// The landing's hero: what a BOOA is, one at a time. One BOOA dissolves into the next pixel by pixel
// on its own 64 by 64 grid, then its name, its home and its agent fill in. Nothing is sent.

// A snapshot of four real BOOAs; `agent` is the agent bound to it, when it has one.
const BOOAS = [
  { id: 398, name: 'Petal-Snap', agent: 50905 },
  { id: 924, name: 'Octo-Sync', agent: 57218 },
  { id: 981, name: 'Ratchet-Zero', agent: null },
  { id: 42, name: 'Vandal-0x', agent: 56878 },
];
const src = (id: number) => `/api/booa-image/${id}`;
const RGB = C64.map((hex) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)));
// Ordered dither: the order in which the pixels of an 8 by 8 block change over
const BAYER = [
  0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22,
  3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21,
];
const STEPS = 32;

// step: 1 art, 2 name, 3 home, 4 agent
type S = { from: number; to: number; mix: number; step: number };
// The loop opens and closes on the first BOOA, complete
const initial: S = { from: BOOAS.length - 1, to: 0, mix: 1, step: 4 };

async function script(a: Act<S>) {
  await a.wait(2600);
  for (const to of [1, 2, 3, 0]) {
    await a.set((s) => ({ from: s.to, to, mix: 0, step: 1 }));
    for (let k = 1; k <= STEPS; k++) {
      a.put({ mix: k / STEPS });
      await a.wait(30);
    }
    await a.wait(300);
    await a.set({ step: 2 });
    await a.wait(600);
    await a.set({ step: 3 });
    await a.wait(600);
    await a.set({ step: 4 });
    if (to) await a.wait(2600);
  }
}

/** Draws BOOA `to` over BOOA `from`, as far as `mix` says. A BOOA whose picture does not parse into
 *  the mint palette is left to the plain image under the canvas, so it swaps without the dissolve. */
function Dissolve({ from, to, mix }: { from: number; to: number; mix: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [grids, setGrids] = useState<(Uint8Array | null)[]>(() => BOOAS.map(() => null));

  useEffect(() => {
    const ctl = new AbortController();
    BOOAS.forEach((b, n) => {
      fetch(src(b.id), { signal: ctl.signal })
        .then((r) => (r.ok ? r.text() : ''))
        .then((svg) => { const grid = svg ? svgToGrid(svg) : null; if (grid) setGrids((all) => all.map((g, k) => (k === n ? grid : g))); })
        .catch(() => {});
    });
    return () => ctl.abort();
  }, []);

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    const out = ctx.createImageData(64, 64);
    const next = grids[to];
    if (next) {
      const level = mix * 64;
      for (let p = 0; p < 4096; p++) {
        const grid = BAYER[((p >> 6) & 7) * 8 + (p & 7)] < level ? next : grids[from];
        if (!grid) continue;
        const [r, g, b] = RGB[grid[p]];
        out.data.set([r, g, b, 255], p * 4);
      }
    }
    ctx.putImageData(out, 0, 0);
  }, [grids, from, to, mix]);

  return <canvas ref={canvas} width={64} height={64} />;
}

export function BooaDemo() {
  const { theme } = useTheme();
  return (
    <Stage width={720} height={420} compact={{ below: 600, width: 358, height: 440 }} fill initial={initial} script={script}
      theme={theme === 'dark' ? 'dark' : 'light'} className="bh">
      {(s) => {
        const booa = BOOAS[s.to];
        const rows: [string, string, boolean?][] = [
          ['Art', 'Onchain pixel art'],
          ['Name', booa.name],
          ['Home', 'Ethereum'],
          ['Agent', booa.agent ? `Awake · #${booa.agent}` : 'Not awake yet', !!booa.agent],
        ];
        return (
          <>
            <div className="bh-art">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src(booa.id)} alt="" />
              <Dissolve from={s.from} to={s.to} mix={s.mix} />
            </div>
            <div className="bh-strip">
              {BOOAS.map((b, n) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={b.id} src={src(b.id)} alt="" data-on={n === s.to ? '' : undefined} />
              ))}
            </div>
            <div className="bh-info">
              <div className="bh-head">
                <span className="bh-id"><Roll>{`#${booa.id}`}</Roll></span>
                <span className="bh-of">of 3,333</span>
              </div>
              <div className="bh-rows">
                {rows.map(([label, value, dot], n) => (
                  <div key={label} className="bh-row" data-lit={s.step > n ? '' : undefined}>
                    <span>{label}</span>
                    <b>{dot && s.step > n && <i />}<Roll>{s.step > n ? value : '—'}</Roll></b>
                  </div>
                ))}
              </div>
            </div>
          </>
        );
      }}
    </Stage>
  );
}
