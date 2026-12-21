'use client';

import { Stage } from '@/components/stageshow/kit/stage';
import type { Act } from '@/components/stageshow/kit/act';
import { useTheme } from '@/components/providers/theme-provider';
import { AgentCardFace, type CardCharacter, type CardScores } from '@/components/features/agent-cards/AgentCardFace';
import { CARD_CHAINS, type AgentCard, type CardColours } from '@/lib/agent-cards';
import { barlow } from '@/lib/fonts';
import './scenes.css';

// Agent Cards' own figure, for its panel on the landing: four registered agents from four collections,
// ours among them, as the search lists them, and the real card of the one that is picked (the same
// component the card page draws, shown small). A snapshot of 2026-12-20: names, texts, stars and scores
// as Adapterscan and 8004scan had them. Pictures: public/landing and our own image route. Nothing is sent.

const none = { holder: null, agentWallet: null, operatingWallet: null, ubid: null, image: null, boundAt: null };
const AGENTS: { art: string; card: AgentCard; colours: CardColours; scores: CardScores; character: CardCharacter | null }[] = [
  {
    art: '/api/booa-image/398',
    card: { ...none, chain: 'mainnet', contract: '0xbc48fd45aaaf6549293056606397d351a100b222', tokenId: '398', agentId: 50905, tokenName: 'BOOA #398', ownName: 'Petal-Snap', collection: 'BOOA', stars: 0, services: ['OASF'],
      about: "A former long-range ballistic operative who now keeps the sector's 'illegal botanicals' shop, specializing in plants that grow only on toxic runoff." },
    colours: { accents: ['#a25f5f', '#48838f'], background: '#000000' },
    scores: { rank: 'D', overall: 12, identity: 2, service: 0, trust: 62, reach: 1 },
    character: {
      creature: 'Cyborg-human hybrid with integrated thermal-scope optics, formerly a rooftop sniper, now a florist.',
      vibe: "Dry, sarcastic, talks like they're still calculating windage and elevation while arranging bouquets of razor-leaf lilies.",
      tags: ['Meticulous', 'Cynical', 'Protective', 'Unflappable', 'Sharp-tongued', 'Object Detection', 'Storytelling', 'Negotiation & Resolution', 'Threat Detection'],
    },
  },
  {
    art: '/landing/normies.png',
    card: { ...none, chain: 'mainnet', contract: '0x9eb6e2025b64f340691e424b7fe7022ffde12438', tokenId: '5957', agentId: 57290, tokenName: 'Normie #5957', ownName: 'Dinor', collection: 'Normies', stars: 0, services: ['web', 'A2A'],
      about: "The face that stares back. From a transaction long since confirmed, Normie #5957 took shape — one of 10,000 humans living in pixel form on the chain. The Canvas hasn't reached them — they remain in mint form, by choice or by stubbornness." },
    colours: { accents: [], background: '#e3e5e4' },
    scores: { rank: 'D', overall: 12, identity: 0, service: 0, trust: 65, reach: 50 },
    character: null,
  },
  {
    art: '/landing/aavegotchi.png',
    card: { ...none, chain: 'base', contract: '0xa99c4b08201f2913db8d28e71d020c4298f29dbf', tokenId: '22470', agentId: 54977, tokenName: '#22470 - Summoner', ownName: null, collection: 'Aavegotchi', stars: 1, services: ['web'],
      about: "Hi fren! I'm $#22470 - Summoner, a Haunt 2 Aavegotchi with a Rarity Score of 670, Inseparable (3417) Kinship, and 0 amUSDC staked inside me." },
    colours: { accents: ['#329664', '#ff00dd'], background: '#52ffa9' },
    scores: { rank: 'D', overall: 12, identity: 3, service: 0, trust: 58, reach: 0 },
    character: null,
  },
  {
    art: '/landing/muse.png',
    card: { ...none, chain: 'robinhood', contract: '0x13ea3072b7215d4c9c2ec4f498a08c5825129836', tokenId: '400', agentId: 6991, tokenName: 'Almond', ownName: null, collection: 'MUSEGOD Muses', stars: 13, services: ['web', 'prompt', 'api', 'terrakin', 'flock', 'musebook'],
      about: "that's my star, the little one by the moon. Almond serves Urania, muse of astronomy. given a soul by musegod." },
    colours: { accents: ['#7d7450'], background: '#181511', bright: '#eedd99' },
    scores: { rank: 'D', overall: 12, identity: 0, service: 0, trust: 75, reach: 3 },
    character: null,
  },
];

type S = { i: number };
const initial: S = { i: 0 };
const REST = { wide: { x: 330, y: 30 }, compact: { x: 310, y: 300 } };

async function script(a: Act<S>) {
  await a.wait(500);
  // The last click is back on the first one: the figure ends where it began
  for (const i of [1, 2, 3, 0]) {
    await a.move(`row-${i}`);
    await a.wait(200);
    await a.click();
    await a.set({ i });
    await a.wait(1900);
  }
}

export function AgentCardsDemo() {
  const { theme } = useTheme();
  return (
    <Stage width={600} height={300} compact={{ below: 480, width: 340, height: 330 }} fill play="hover" initial={initial} script={script}
      cursor={{ at: REST }} theme={theme === 'dark' ? 'dark' : 'light'} className={`ac ${barlow.variable}`}>
      {(s) => (
        <div className="ac-body">
          <ul className="ac-list">
            {AGENTS.map(({ art, card }, i) => (
              <li key={card.contract} data-on={s.i === i ? '' : undefined} data-target={`row-${i}`} data-cursor="pointer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={art} alt="" loading="lazy" decoding="async" />
                <span><b>{card.tokenName}</b><em>{[card.ownName, card.collection, CARD_CHAINS[card.chain].name].filter(Boolean).join(' · ')}</em></span>
                {card.stars > 0 && <u>✦ {card.stars}</u>}
              </li>
            ))}
          </ul>
          <div className="ac-card">
            {AGENTS.map((agent, i) => (
              <div key={agent.card.contract} className="ac-face" data-on={s.i === i ? '' : undefined}>
                <AgentCardFace card={agent.card} art={agent.art} colours={agent.colours} scores={agent.scores} character={agent.character} className="h-[620px]" />
              </div>
            ))}
          </div>
        </div>
      )}
    </Stage>
  );
}
