import { forwardRef } from 'react';
import { CARD_CHAINS, cardGradient, formatDay, numberColour, shortAddress, wash, type AgentCard, type CardColours } from '@/lib/agent-cards';
import { cardPersona, type Persona } from '@/lib/agent-persona';

export interface CardScores { rank: string; overall: number; identity: number; service: number; trust: number; reach: number }
/** What only a BOOA has: the character its NFT carries. */
export interface CardCharacter { creature: string; vibe: string; tags: string[] }

export const mono = { fontFamily: 'var(--font-departure-mono)' };
export const display = { fontFamily: 'var(--font-barlow), sans-serif', fontStyle: 'italic', fontWeight: 800, textTransform: 'uppercase' } as const;
export const figure = { fontFamily: 'var(--font-barlow), sans-serif', fontWeight: 800 } as const;
const gold = { backgroundImage: 'linear-gradient(100deg, #d99a00 0%, #f5b800 40%, #fff6c2 55%, #f5b800 75%, #d99a00 100%)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' } as const;
const goldOnLight = { ...gold, backgroundImage: 'linear-gradient(100deg, #8f6400 0%, #c98f00 45%, #e0a800 60%, #8f6400 100%)' } as const;
const label = 'text-[8px] tracking-[0.18em] text-neutral-500';

export const cardStats = (scores: CardScores | null): [string, string | number][] => (scores
  ? [['RANK', scores.rank], ['SCORE', Math.round(scores.overall)], ['IDENT', Math.round(scores.identity)], ['SERVC', Math.round(scores.service)], ['TRUST', Math.round(scores.trust)], ['REACH', Math.round(scores.reach)]]
  : []);

export function Stars({ count, size, dim, onLight = false }: { count: number; size: number; dim: string; onLight?: boolean }) {
  const paint = count ? (onLight ? goldOnLight : gold) : { color: dim };
  return (
    <span className="inline-flex items-center gap-1.5" title="Stars on Adapterscan">
      <span style={{ ...paint, fontSize: size * 0.62, lineHeight: 1 }}>✦</span>
      <span style={{ ...figure, ...paint, fontSize: size, lineHeight: 1 }}>{count}</span>
      <span className="text-[8px] tracking-[0.18em]" style={{ color: dim }}>STARS</span>
    </span>
  );
}

/** The agent card itself, 420 wide: what the card page shows and saves, and what the landing shows small.
 *  Needs the Barlow display face on an ancestor (`barlow.variable` from `@/lib/fonts`). Plain divs and
 *  spans with a named border style on purpose: inside a landing figure the stage kit rolls the page's
 *  element resets back, so lists, paragraphs and bare borders would not look the same there. */
export const AgentCardFace = forwardRef<HTMLDivElement, { card: AgentCard; art: string | null; colours: CardColours; scores: CardScores | null; character: CardCharacter | null; persona?: Persona | null; className?: string }>(
  function AgentCardFace({ card, art, colours, scores, character, persona = null, className = '' }, ref) {
    const [accent, toward] = cardGradient(colours.accents);
    const fill = `linear-gradient(105deg, ${accent} 0%, ${toward} 100%)`;
    const ground = colours.background;
    const chain = CARD_CHAINS[card.chain].name;
    const stats = cardStats(scores);
    const own = cardPersona(card, persona);
    const tags = character ? character.tags : own.tags;
    return (
      <div ref={ref} className={`w-[420px] max-w-full shrink-0 flex flex-col bg-[#0a0a0a] text-white rounded-[20px] overflow-hidden ${className}`} style={mono}>
        <div className="flex items-center justify-between h-12 px-6 text-[10px] tracking-[0.2em]"><span>AGENT CARD</span><Stars count={card.stars} size={24} dim="#8a8a8a" /></div>
        {/* The poster in small: the picture's background, the same soft wash, the score in the picture's colour */}
        <div className="relative h-[226px] overflow-hidden" style={{ background: `${wash(accent, toward, 0.45, 42)}, ${ground ?? '#0a0a0a'}` }}>
          {/* Sized so the whole number stands clear of the picture, however many digits it has */}
            {scores && <span aria-hidden className="absolute left-5 bottom-3 leading-[0.8]" style={{ ...display, fontSize: Math.min(170, 300 / String(Math.round(scores.overall)).length), color: numberColour(colours.bright ?? accent, ground ?? '#0a0a0a') }}>{Math.round(scores.overall)}</span>}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {art && <img src={art} alt="" className="absolute right-6 bottom-0 w-[216px] h-[216px] object-cover" style={{ imageRendering: 'pixelated' }} />}
        </div>
        <div className="flex flex-col gap-2.5 px-6 py-5">
          <div className="flex flex-col gap-1"><span className={label}>NAME</span><span className="text-[44px] leading-[0.92] break-words" style={display}>{card.tokenName}</span>
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              {card.ownName && <span className="px-2.5 py-0.5 text-lg leading-none" style={{ ...display, background: fill }}>{card.ownName}</span>}
              <span className="inline-flex items-center gap-1.5 text-[9px] tracking-[0.14em] text-neutral-300"><span className={`w-1.5 h-1.5 rounded-full ${card.notBound ? 'bg-neutral-500' : 'bg-green-500'}`} />{card.notBound ? 'NOT BOUND · ' : ''}AGENT #{card.agentId}</span>
            </span>
          </div>
          {character ? (
            <>
              <div className="flex flex-col gap-1"><span className={label}>CREATURE</span><div className="text-[10px] leading-normal text-neutral-200 line-clamp-2">{character.creature}</div></div>
              <div className="flex flex-col gap-1"><span className={label}>VIBE</span><div className="text-[10px] leading-normal text-neutral-200 line-clamp-2">{character.vibe}</div></div>
            </>
          ) : (
            <>
              <div className="flex flex-col gap-1"><span className={label}>COLLECTION</span><div className="text-[10px] text-neutral-200 truncate">{card.collection || shortAddress(card.contract)}</div></div>
              {own.text && <div className="flex flex-col gap-1"><span className={label}>{own.label}</span><div className="text-[10px] leading-normal text-neutral-200 line-clamp-3">{own.text}</div></div>}
            </>
          )}
          {tags.length > 0 && (
            <div role="list" className="flex flex-wrap gap-1.5 text-[9px]">
              {tags.slice(0, 3).map((t) => <span role="listitem" key={t} className="px-1.5 py-1 rounded border border-solid border-neutral-700">{t}</span>)}
              {tags.length > 3 && <span role="listitem" className="px-1 py-1 text-neutral-500">+{tags.length - 3}</span>}
            </div>
          )}
        </div>
        {stats.length > 0 && (
          <div className="grid grid-cols-6 border-t [border-top-style:solid] border-neutral-800 mt-auto">
            {stats.map(([k, v], i) => (
              <div key={k} className={`py-2.5 pl-3 first:pl-6 flex flex-col gap-0.5 ${i ? 'border-l [border-left-style:solid] border-neutral-800' : ''}`}><span className={label}>{k}</span><span className="text-[26px] leading-none" style={figure}>{v}</span></div>
            ))}
          </div>
        )}
        <div className="flex items-center justify-between h-10 px-6 border-t [border-top-style:solid] border-neutral-800 text-[9px] tracking-[0.12em] text-neutral-200">
          <span><span className="text-neutral-500">TOKEN</span> #{card.tokenId}</span>
          <span><span className="text-neutral-500">CHAIN</span> {(card.notBound?.chainName ?? chain).toUpperCase()}</span>
          {card.notBound
            ? <span><span className="text-neutral-500">REGISTERED</span> {card.notBound.at ? formatDay(card.notBound.at).toUpperCase() : '—'}</span>
            : <span><span className="text-neutral-500">BOUND</span> {card.boundAt ? formatDay(card.boundAt).toUpperCase() : 'YES'}</span>}
        </div>
      </div>
    );
  },
);
