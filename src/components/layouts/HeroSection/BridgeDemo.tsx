'use client';

import { Stage } from '@/components/stageshow/kit/stage';
import { Collapse } from '@/components/stageshow/kit/motion/Collapse';
import { Roll } from '@/components/stageshow/kit/motion/Roll';
import type { Act } from '@/components/stageshow/kit/act';
import { useTheme } from '@/components/providers/theme-provider';
import './scenes.css';

// Bridge's own figure, for its panel on the landing: an NFT from any collection is picked and an
// agent is bound to it. The tiles are tokens of five CC0 collections (public/cc0/README.md). Nothing is sent.

const TILES = [
  'grifter-007', 'mfer-7', 'normie-7', 'chainpunk-7', 'skull-7',
  'skull-1337', 'chainpunk-398', 'mfer-8', 'grifter-099', 'normie-100',
];

type S = { picked: boolean; working: boolean; bound: boolean };
const initial: S = { picked: false, working: false, bound: false };
const POSTER: S = { picked: true, working: false, bound: true };
const PICK = 3;
const REST = { wide: { x: 560, y: 40 }, compact: { x: 320, y: 30 } };

async function script(a: Act<S>) {
  const rest = a.layout === 'compact' ? REST.compact : REST.wide;
  await a.wait(700);
  await a.move('nft');
  await a.wait(200);
  await a.click();
  await a.set({ picked: true });
  await a.wait(800);
  await a.move('bind');
  await a.wait(200);
  await a.click();
  await a.set({ working: true });
  await a.wait(1500);
  await a.set({ working: false, bound: true });
  await a.move(rest);
  await a.wait(3000);
  // Close the strip: the visible cause of the reset
  await a.move('shut');
  await a.wait(200);
  await a.click();
  await a.set({ picked: false, bound: false });
  await a.wait(900);
}

export function BridgeDemo() {
  const { theme } = useTheme();
  return (
    <Stage width={600} height={300} compact={{ below: 480, width: 340, height: 330 }} fill play="hover" initial={initial} poster={POSTER} script={script}
      cursor={{ at: REST }} theme={theme === 'dark' ? 'dark' : 'light'} className="bx">
      {(s) => (
        <div className="bx-grid">
          {TILES.slice(0, 5).map((name, i) => (
            <div key={name} className="bx-tile" data-target={i === PICK ? 'nft' : undefined} data-cursor={i === PICK ? 'pointer' : undefined}
              data-picked={i === PICK && s.picked ? '' : undefined} data-bound={i === PICK && s.bound ? '' : undefined} data-dim={i !== PICK && s.picked ? '' : undefined}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/cc0/${name}.png`} alt="" loading="lazy" decoding="async" />
              {i === PICK && <span className="bx-chip" data-show={s.bound ? '' : undefined}>Agent #1204</span>}
            </div>
          ))}
          <div className="bx-slot">
            <Collapse open={s.picked}>
              <div className="bx-strip">
                <button type="button" className="bx-button" data-target="bind" data-cursor="pointer" data-done={s.bound ? '' : undefined}>
                  <Roll>{s.bound ? 'Bound' : s.working ? 'Working' : 'Register as agent'}</Roll>
                </button>
                <span className="bx-status"><Roll>{s.bound ? 'The agent moves with this NFT' : s.working ? 'Confirm in your wallet' : 'Any collection'}</Roll></span>
                <span className="bx-shut" data-target="shut" data-cursor="pointer" aria-hidden>×</span>
              </div>
            </Collapse>
          </div>
          {TILES.slice(5).map((name) => (
            <div key={name} className="bx-tile" data-dim={s.picked ? '' : undefined}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/cc0/${name}.png`} alt="" loading="lazy" decoding="async" />
            </div>
          ))}
        </div>
      )}
    </Stage>
  );
}
