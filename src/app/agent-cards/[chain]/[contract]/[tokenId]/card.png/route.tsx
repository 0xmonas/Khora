import { ImageResponse } from 'next/og';
import { NextRequest, NextResponse } from 'next/server';
import { cardStats } from '@/components/features/agent-cards/AgentCardFace';
import { CARD_CHAINS, cardGradient, cardParams, formatDay, numberColour, shortAddress, wash } from '@/lib/agent-cards';
import { loadAgentCard, sharePicture } from '@/lib/server/agent-card';
import { DISPLAY, FIGURE, MONO, StarCount, cardFonts } from '@/lib/server/card-picture';
import { rejectUnknownParams } from '@/lib/server/query-params';
import { cardPersona } from '@/lib/agent-persona';

export const maxDuration = 15;

// The card is 420 wide on its page; the picture is drawn at twice that.
const K = 2;
const size = { width: 420 * K, height: 635 * K };
const ART = 216 * K;
const LABEL = { fontSize: 8 * K, letterSpacing: 1.44 * K, color: '#737373' } as const;
const LINE = '#262626';
const CACHE = { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' };

/**
 * GET /agent-cards/{chain}/{contract}/{tokenId}/card.png
 *
 * The agent card as a picture: the card its page shows (AgentCardFace), drawn on the server so that a
 * link is enough to get it. A change to the card's design is made in both places. The middleware has
 * already refused an address that cannot be a card and holds each visitor to a pace.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ chain: string; contract: string; tokenId: string }> }) {
  const bad = rejectUnknownParams(req.nextUrl.searchParams, []);
  if (bad) return bad;
  const p = await params;
  const ref = cardParams(p.chain, p.contract, p.tokenId);
  const loaded = ref && await loadAgentCard(ref);
  if (!ref || !loaded) return NextResponse.json({ error: 'Not a registered agent' }, { status: 404 });
  if (loaded === 'down') return NextResponse.json({ error: 'The agent explorer did not answer' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });

  const { card, art, scores, character, persona } = loaded;
  const own = cardPersona(card, persona);
  const [fonts, picture] = await Promise.all([cardFonts(), sharePicture(ref, art, ART)]);
  const colours = picture?.colours ?? { accents: [], background: null };
  const [accent, toward] = cardGradient(colours.accents);
  const ground = colours.background ?? '#0a0a0a';
  const stats = cardStats(scores);
  const tags = character ? character.tags : own.tags;
  const score = scores && String(Math.round(scores.overall));
  const text = (lines: number) => ({ display: 'block', lineClamp: lines, fontSize: 10 * K, lineHeight: 1.5, color: '#e5e5e5' } as const);
  const block = { display: 'flex', flexDirection: 'column', marginTop: 10 * K } as const;

  const drawn = new ImageResponse(
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', backgroundColor: '#0a0a0a', color: '#ffffff', borderRadius: 20 * K, overflow: 'hidden', fontFamily: MONO }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 48 * K, padding: `0 ${24 * K}px`, fontSize: 10 * K, letterSpacing: 2 * K }}>
        <span>AGENT CARD</span>
        <StarCount count={card.stars} size={24 * K} dim="#8a8a8a" />
      </div>
      <div style={{ display: 'flex', position: 'relative', height: 226 * K, overflow: 'hidden', backgroundColor: ground, backgroundImage: wash(accent, toward, 0.45, 42) }}>
        {score && (
          <span style={{ ...DISPLAY, position: 'absolute', left: 20 * K, bottom: 12 * K, lineHeight: 0.8, fontSize: Math.min(170, 300 / score.length) * K, color: numberColour(colours.bright ?? accent, ground) }}>{score}</span>
        )}
        {picture && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={picture.png} alt="" width={ART} height={ART} style={{ position: 'absolute', right: 24 * K, bottom: 0 }} />
        )}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', padding: `${20 * K}px ${24 * K}px` }}>
        <span style={LABEL}>NAME</span>
        <span style={{ ...DISPLAY, marginTop: 4 * K, fontSize: 44 * K, lineHeight: 0.92 }}>{card.tokenName}</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', marginTop: 6 * K }}>
          {card.ownName && <span style={{ ...DISPLAY, marginRight: 12 * K, padding: `${2 * K}px ${10 * K}px`, fontSize: 18 * K, lineHeight: 1, backgroundImage: `linear-gradient(105deg, ${accent} 0%, ${toward} 100%)` }}>{card.ownName}</span>}
          <div style={{ display: 'flex', alignItems: 'center', fontSize: 9 * K, letterSpacing: 1.26 * K, color: '#d4d4d4' }}>
            <div style={{ display: 'flex', width: 6 * K, height: 6 * K, borderRadius: 3 * K, backgroundColor: '#22c55e', marginRight: 6 * K }} />
            AGENT #{card.agentId}
          </div>
        </div>
        {character ? (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={block}><span style={LABEL}>CREATURE</span><span style={{ ...text(2), marginTop: 4 * K }}>{character.creature}</span></div>
            <div style={block}><span style={LABEL}>VIBE</span><span style={{ ...text(2), marginTop: 4 * K }}>{character.vibe}</span></div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={block}><span style={LABEL}>COLLECTION</span><span style={{ ...text(1), marginTop: 4 * K }}>{card.collection || shortAddress(card.contract)}</span></div>
            {own.text && <div style={block}><span style={LABEL}>{own.label}</span><span style={{ ...text(3), marginTop: 4 * K }}>{own.text}</span></div>}
          </div>
        )}
        {tags.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', marginTop: 10 * K, fontSize: 9 * K }}>
            {tags.slice(0, 3).map((t) => <span key={t} style={{ marginRight: 6 * K, padding: `${4 * K}px ${6 * K}px`, borderRadius: 4 * K, border: `${K / 2}px solid #404040` }}>{t}</span>)}
            {tags.length > 3 && <span style={{ color: '#737373' }}>+{tags.length - 3}</span>}
          </div>
        )}
      </div>
      {stats.length > 0 && (
        <div style={{ display: 'flex', marginTop: 'auto', borderTop: `${K / 2}px solid ${LINE}` }}>
          {stats.map(([k, v], i) => (
            <div key={k} style={{ display: 'flex', flexDirection: 'column', flex: 1, padding: `${10 * K}px 0 ${10 * K}px ${(i ? 12 : 24) * K}px`, ...(i ? { borderLeft: `${K / 2}px solid ${LINE}` } : {}) }}>
              <span style={LABEL}>{k}</span>
              <span style={{ ...FIGURE, marginTop: 2 * K, fontSize: 26 * K, lineHeight: 1 }}>{v}</span>
            </div>
          ))}
        </div>
      )}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 40 * K, marginTop: stats.length ? 0 : 'auto', padding: `0 ${24 * K}px`, borderTop: `${K / 2}px solid ${LINE}`, fontSize: 9 * K, letterSpacing: 1.08 * K, color: '#e5e5e5' }}>
        <div style={{ display: 'flex' }}><span style={{ color: '#737373', marginRight: 6 * K }}>TOKEN</span>#{card.tokenId}</div>
        <div style={{ display: 'flex' }}><span style={{ color: '#737373', marginRight: 6 * K }}>CHAIN</span>{CARD_CHAINS[card.chain].name.toUpperCase()}</div>
        <div style={{ display: 'flex' }}><span style={{ color: '#737373', marginRight: 6 * K }}>BOUND</span>{card.boundAt ? formatDay(card.boundAt).toUpperCase() : 'YES'}</div>
      </div>
    </div>,
    { ...size, fonts },
  );
  // Drawn to the end before anything is sent, so a picture that cannot be drawn is an answer and not a cut line
  try {
    return new NextResponse(await drawn.arrayBuffer(), { headers: { 'Content-Type': 'image/png', ...CACHE } });
  } catch (e) {
    console.error('[agent-cards/card.png]', e instanceof Error ? e.message : e);
    return NextResponse.json({ error: 'The card could not be drawn' }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
}
