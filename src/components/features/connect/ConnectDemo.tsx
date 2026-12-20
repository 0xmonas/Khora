'use client';

import { Stage, type Play } from '@/components/stageshow/kit/stage';
import { Collapse } from '@/components/stageshow/kit/motion/Collapse';
import { Stream } from '@/components/stageshow/kit/motion/Stream';
import type { Act } from '@/components/stageshow/kit/act';
import { useTheme } from '@/components/providers/theme-provider';
import { TRY_LINE } from '@/lib/connect-apps';
import './connect-demo.css';

// The connector's figure: a chat app with the connector added. A question is typed and sent, the app
// calls BOOA, and the answer writes itself in beside the NFT's picture. Three things anyone can ask: a
// BOOA, the Agent Card of an NFT from another collection (no wallet), and binding an agent to an NFT the
// agent's own wallet holds (prepared, never sent). Each answer is what the live action said on
// 2026-12-20, shortened. An authored illustration; nothing is sent.

const TURNS = [
  { ask: TRY_LINE, call: 'booa_get', art: '/api/booa-image/398', answer: 'BOOA #398 is Petal-Snap. It is awake: its agent is #50905 and its holder is 0xba76…a77e.' },
  { ask: 'Show me the Agent Card of Normie #5957.', call: 'agent_card', art: '/landing/normies.png', answer: 'Normie #5957 is agent #57290, named Dinor. Rank D, 12 points. Its card is on booa.app/agent-cards.' },
  { ask: 'Bind an agent to my Chain Punk #7.', call: 'prepare_bind', art: '/cc0/chainpunk-7.png', answer: 'Prepared, not sent. It registers a new agent bound to Chain Punk #7 and cannot be undone. Send it with my wallet?' },
];
const words = (turn: number) => TURNS[turn].answer.split(' ').length;

// turn is the exchange being answered and prev the one before it, still in view above it.
// phase: the question is sent, then the app calls BOOA, then the answer arrives
type S = { turn: number; prev: number; draft: string; pressed: boolean; phase: 'ask' | 'call' | 'answer'; words: number };
// The loop opens and closes on the first question, answered, with the last one above it
const initial: S = { turn: 0, prev: TURNS.length - 1, draft: '', pressed: false, phase: 'answer', words: words(0) };

async function script(a: Act<S>) {
  await a.wait(3400);
  for (const turn of [1, 2, 0]) {
    await a.type('draft', TURNS[turn].ask, { interval: 42 });
    await a.wait(350);
    a.put({ pressed: true });
    await a.wait(140);
    // The new question lands under the last exchange and pushes it up
    a.put((s) => ({ prev: s.turn, turn, draft: '', pressed: false, phase: 'ask', words: 0 }));
    await a.wait(500);
    a.put({ phase: 'call' });
    await a.wait(1200);
    a.put({ phase: 'answer' });
    for (let i = 1; i <= words(turn); i++) {
      a.put({ words: i });
      await a.wait(48);
    }
    if (turn) await a.wait(3400);
  }
}

/** `play` is how it runs: by itself where it leads the page, when pointed at where another figure leads.
 *  `fill` lets it grow past its drawn size to fill its place. */
export function ConnectDemo({ play = 'loop', fill = true }: { play?: Play; fill?: boolean }) {
  const { theme } = useTheme();
  return (
    <Stage width={560} height={340} compact={{ below: 480, width: 358, height: 360 }} fill={fill} play={play} initial={initial} poster={initial} script={script}
      theme={theme === 'dark' ? 'dark' : 'light'} className="cd">
      {(s) => (
        <div className="cd-app">
          <div className="cd-thread">
            {TURNS.map((turn, n) => {
              // Only the exchange being answered changes; the one above it stays as it ended
              const live = s.turn === n;
              const phase = live ? s.phase : 'answer';
              return (
                <Collapse key={turn.call} open={live || s.prev === n} reveal="drop" from="below" style={{ order: live ? 2 : s.prev === n ? 1 : 0 }}>
                  <div className="cd-turn" data-past={live ? undefined : ''}>
                    <p className="cd-q">{turn.ask}</p>
                    <div className="cd-reply">
                      <p className="cd-call" data-show={phase !== 'ask' ? '' : undefined} data-done={phase === 'answer' ? '' : undefined}>
                        <i><span>·</span><span>✓</span></i>BOOA · {turn.call}
                      </p>
                      <Collapse open={phase === 'answer'} reveal="drop">
                        <div className="cd-a">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={turn.art} alt="" data-pixels={turn.art.startsWith('/api/') ? '' : undefined} />
                          <Stream text={turn.answer} count={live ? s.words : words(n)} />
                        </div>
                      </Collapse>
                    </div>
                  </div>
                </Collapse>
              );
            })}
          </div>
          <div className="cd-input">
            <p data-empty={s.draft ? undefined : ''} data-long={s.draft.length >= 40 ? '' : undefined}>{s.draft || 'Ask about a BOOA or any NFT'}</p>
            <div><b><i />BOOA</b><u data-pressed={s.pressed ? '' : undefined}>↑</u></div>
          </div>
        </div>
      )}
    </Stage>
  );
}
