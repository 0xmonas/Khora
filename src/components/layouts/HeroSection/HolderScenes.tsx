'use client';

import { useEffect, useMemo, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { Stage } from '@/components/stageshow/kit/stage';
import { Roll } from '@/components/stageshow/kit/motion/Roll';
import type { Act } from '@/components/stageshow/kit/act';
import { Collapse } from '@/components/stageshow/kit/motion/Collapse';
import { BOOA_PALETTES, bgSlot, outsideMask, renderGrid, svgToGrid, type PaintEntry } from '@/lib/booa-palettes';
import { gapArea } from '@/lib/paint-tools';
import { useTheme } from '@/components/providers/theme-provider';
import './scenes.css';

// Three small looping figures for the "For BOOA holders" cards: awaken, edit (palette, AI paint, voice, traits), and Studio opening one of its tools.
// Authored illustrations of what each tool does; nothing is sent or saved.

const BOOA = 398;
const art = `/api/booa-image/${BOOA}`;
const REST = { x: 316, y: 176 };

function useStageTheme() {
  const { theme } = useTheme();
  return theme === 'dark' ? 'dark' as const : 'light' as const;
}

/* ── Awaken ─────────────────────────────────────────── */

type AwakenS = { working: boolean; awake: boolean };
const awakenInitial: AwakenS = { working: false, awake: false };

async function awakenScript(a: Act<AwakenS>) {
  await a.wait(700);
  await a.move('go');
  await a.wait(200);
  await a.click();
  await a.set({ working: true });
  await a.wait(1300);
  await a.set({ working: false, awake: true });
  await a.move(REST);
  await a.wait(2600);
  // Back to sleep for the next round
  await a.set({ awake: false });
  await a.wait(900);
}

export function AwakenScene() {
  return (
    <Stage width={360} height={200} fill play="hover" initial={awakenInitial} poster={{ working: false, awake: true }} script={awakenScript} cursor={{ at: REST }} theme={useStageTheme()} className="hs">
      {(s) => (
        <div className="hs-row">
          <div className="hs-tile" data-awake={s.awake ? '' : undefined}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={art} alt="" />
            <span className="hs-badge" data-show={s.awake ? '' : undefined}><i />Awake</span>
          </div>
          <div className="hs-side">
            <span className="hs-line"><Roll>{s.awake ? 'Agent #50905 is live' : s.working ? 'Confirming onchain' : `BOOA #${BOOA}`}</Roll></span>
            <button type="button" className="hs-button" data-target="go" data-cursor="pointer" data-done={s.awake ? '' : undefined}>
              <Roll>{s.awake ? 'Awake' : s.working ? 'Working' : 'Awaken'}</Roll>
            </button>
          </div>
        </div>
      )}
    </Stage>
  );
}

/* ── My BOOAs: palette, AI paint, voice, traits ─────── */

// The same parts the real editor has: palette rows, AI paint on the 64-pixel grid, voice, traits.
const PALETTES = [0, 1, 3];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const SKY = [14, 15, 5, 6, 8, 9];
const STARS = [5 + 4 * 64, 14 + 8 * 64, 22 + 2 * 64, 47 + 2 * 64, 52 + 6 * 64, 58 + 11 * 64, 3 + 14 * 64, 60 + 3 * 64];

/** The background the figure's AI paints: a dithered dusk sky with a sun and stars, pixel by pixel.
 *  Only cells around the figure take paint, and its inner gaps are left alone, as in the editor. */
function duskSky(grid: Uint8Array): PaintEntry[] {
  const mask = outsideMask(grid, bgSlot(grid));
  const gaps = gapArea(mask, 2);
  const out: PaintEntry[] = [];
  for (let pos = 0; pos < 4096; pos++) {
    if (!mask[pos] || gaps[pos]) continue;
    const x = pos & 63; const y = pos >> 6;
    const t = Math.min(y / 46, 1) * (SKY.length - 1);
    const band = Math.min(Math.floor(t), SKY.length - 2);
    let slot = SKY[band + ((BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 < t - band ? 1 : 0)];
    if (Math.hypot(x - 9, y - 27) < 6.5) slot = 4;
    else if (STARS.includes(pos)) slot = 4;
    out.push({ pos, slot });
  }
  return out;
}

type EditS = { tab: number; palette: number; ai: boolean; prompt: string; painting: boolean; rows: number; voice: string; trait: boolean };
const editInitial: EditS = { tab: 0, palette: 0, ai: false, prompt: '', painting: false, rows: 0, voice: '', trait: false };
const EDIT_TABS = ['Look', 'Voice', 'Traits'];

async function editScript(a: Act<EditS>) {
  await a.wait(700);
  await a.move('ai');
  await a.wait(150);
  await a.click();
  await a.set({ ai: true });
  await a.wait(250);
  await a.click('prompt');
  await a.type('prompt', 'A dusk sky');
  await a.wait(300);
  await a.move('generate');
  await a.wait(150);
  await a.click();
  await a.set({ painting: true });
  await a.wait(900);
  // The sky comes down the picture a few rows at a time
  for (let rows = 2; rows <= 64; rows += 2) {
    a.put({ rows });
    await a.wait(40);
  }
  await a.set({ painting: false });
  await a.wait(1200);

  await a.move('palette-1');
  await a.wait(150);
  await a.click();
  await a.set({ palette: 1 });
  await a.wait(1400);

  await a.move('tab-1');
  await a.click();
  await a.set({ tab: 1 });
  await a.wait(300);
  await a.click('voice');
  await a.type('voice', 'Dry, sarcastic.');
  await a.wait(900);

  await a.move('tab-2');
  await a.click();
  await a.set({ tab: 2 });
  await a.wait(300);
  await a.move('trait');
  await a.click();
  await a.set({ trait: true });
  await a.wait(1600);

  // Clear the paint and go back to the mint palette: the visible cause of the reset
  await a.move('tab-0');
  await a.click();
  await a.set({ tab: 0 });
  await a.wait(300);
  await a.move('clear');
  await a.click();
  await a.set({ rows: 0, ai: false, prompt: '' });
  await a.wait(400);
  await a.move('palette-0');
  await a.click();
  await a.set({ palette: 0, voice: '', trait: false });
  await a.wait(900);
}

/** The BOOA drawn from its own pixels with the picked palette and the painted rows, the way the editor draws it. */
function Canvas({ grid, sky, palette, rows }: { grid: Uint8Array | null; sky: PaintEntry[]; palette: number; rows: number }) {
  const html = useMemo(
    () => (grid ? renderGrid(grid, BOOA_PALETTES[palette].colors, '', sky.filter((e) => e.pos < rows * 64)) : ''),
    [grid, sky, palette, rows],
  );
  // renderGrid builds the picture from grid numbers and our palette constants only.
  if (html) return <div className="hs-canvas" dangerouslySetInnerHTML={{ __html: html }} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={art} alt="" />;
}

export function EditScene() {
  const theme = useStageTheme();
  const [grid, setGrid] = useState<Uint8Array | null>(null);
  useEffect(() => {
    const ctl = new AbortController();
    // A look that is no longer the mint palette does not parse; the figure then keeps the plain picture.
    fetch(art, { signal: ctl.signal }).then((r) => (r.ok ? r.text() : '')).then((svg) => setGrid(svg ? svgToGrid(svg) : null)).catch(() => {});
    return () => ctl.abort();
  }, []);
  const sky = useMemo(() => (grid ? duskSky(grid) : []), [grid]);

  return (
    <Stage width={360} height={200} fill play="hover" initial={editInitial} poster={{ ...editInitial, palette: 1, ai: true, prompt: 'A dusk sky', rows: 64 }} script={editScript} cursor={{ at: REST }} theme={theme} className="hs">
      {(s) => (
        <div className="hs-row">
          <div className="hs-tile" data-awake="">
            <Canvas grid={grid} sky={sky} palette={PALETTES[s.palette]} rows={s.rows} />
          </div>
          <div className="hs-edit">
            <div className="hs-tabs">
              {EDIT_TABS.map((name, i) => (
                <span key={name} data-on={s.tab === i ? '' : undefined} data-target={`tab-${i}`} data-cursor="pointer">{name}</span>
              ))}
            </div>
            {s.tab === 0 && (
              <>
                <div className="hs-palettes">
                  {PALETTES.map((p, i) => (
                    <span key={p} className="hs-palette" data-on={s.palette === i ? '' : undefined} data-target={`palette-${i}`} data-cursor="pointer">
                      <b>{BOOA_PALETTES[p].name}</b>
                      <i>{BOOA_PALETTES[p].colors.map((c, n) => <u key={n} style={{ background: `#${c}` }} />)}</i>
                    </span>
                  ))}
                </div>
                <div className="hs-paintbar">
                  <span className="hs-tool-button" data-on={s.ai ? '' : undefined} data-target="ai" data-cursor="pointer"><Sparkles size={9} /> AI</span>
                  <span className="hs-clear" data-target="clear" data-cursor="pointer">Clear</span>
                </div>
                <Collapse open={s.ai}>
                  <div className="hs-prompt">
                    <div className="hs-field" data-target="prompt" data-cursor="ibeam">
                      <span data-empty={s.prompt ? undefined : ''}>{s.prompt || 'Describe it'}</span>
                    </div>
                    <span className="hs-go" data-target="generate" data-cursor="pointer"><Roll>{s.painting ? 'Painting' : 'Generate'}</Roll></span>
                  </div>
                </Collapse>
              </>
            )}
            {s.tab === 1 && (
              <div className="hs-field" data-target="voice" data-cursor="ibeam">
                <span data-empty={s.voice ? undefined : ''}>{s.voice || 'How it talks'}</span>
              </div>
            )}
            {s.tab === 2 && (
              <div className="hs-chips">
                <span data-on="">Meticulous</span>
                <span data-on="">Cynical</span>
                <span data-on={s.trait ? '' : undefined} data-target="trait" data-cursor="pointer">Protective</span>
              </div>
            )}
          </div>
        </div>
      )}
    </Stage>
  );
}

/* ── Studio: the tools, then one of them opened ─────── */

// Eight of Studio's own tools, with the pictures the Studio page uses.
const TOOLS: [string, string][] = [
  ['Agent Chat', 'agent-chat'], ['Agent Lore', 'agent-lore'], ['Spriteworks', 'spriteworks'], ['Banner Builder', 'banner-builder'],
  ['Persona Quiz', 'persona-quiz'], ['Pixel Forge', 'pixel-forge'], ['BOOASCII', 'booascii'], ['Writers Room', 'writers-room'],
];
const STUDIO_REST = { x: 338, y: 100 };

type StudioS = { open: boolean; typed: string; sent: boolean; thinking: boolean; reply: boolean };
const studioInitial: StudioS = { open: false, typed: '', sent: false, thinking: false, reply: false };

async function studioScript(a: Act<StudioS>) {
  await a.wait(1100);
  await a.move('tool-0');
  await a.wait(250);
  await a.click();
  await a.set({ open: true });
  await a.wait(700);
  await a.click('input');
  await a.type('typed', 'gm');
  await a.wait(350);
  await a.move('send');
  await a.wait(150);
  await a.click();
  await a.set({ sent: true, typed: '' });
  await a.wait(500);
  await a.set({ thinking: true });
  await a.wait(1200);
  await a.set({ thinking: false, reply: true });
  await a.wait(2400);
  // Back to Studio: the visible cause of the reset
  await a.move('back');
  await a.wait(150);
  await a.click();
  await a.set({ open: false, sent: false, reply: false });
  await a.move(STUDIO_REST);
  await a.wait(900);
}

export function StudioScene() {
  return (
    <Stage width={360} height={200} fill play="hover" initial={studioInitial} poster={studioInitial} script={studioScript} cursor={{ at: STUDIO_REST }} theme={useStageTheme()} className="hs">
      {(s) => (
        <>
          <div className="hs-tools" data-away={s.open ? '' : undefined}>
            {TOOLS.map(([name, file], i) => (
              <span key={file} data-target={`tool-${i}`} data-cursor="pointer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/studio/${file}.svg`} alt="" />
                {name}
              </span>
            ))}
          </div>
          <div className="hs-tool" data-show={s.open ? '' : undefined}>
            <p className="hs-crumb"><span data-target="back" data-cursor="pointer">← Studio</span><b>Agent Chat</b></p>
            <div className="hs-chat">
              <div className="hs-thread">
                <div className="hs-msg hs-me" data-show={s.sent ? '' : undefined}>gm</div>
                <div className="hs-msg hs-bot" data-show={s.thinking || s.reply ? '' : undefined}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={art} alt="" />
                  <span><Roll>{s.reply ? 'gm. ready when you are.' : '· · ·'}</Roll></span>
                </div>
              </div>
              <div className="hs-input" data-target="input" data-cursor="ibeam">
                <span data-empty={s.typed ? undefined : ''}>{s.typed || 'Say something'}</span>
                <i data-target="send" data-cursor="pointer">↑</i>
              </div>
            </div>
          </div>
        </>
      )}
    </Stage>
  );
}
