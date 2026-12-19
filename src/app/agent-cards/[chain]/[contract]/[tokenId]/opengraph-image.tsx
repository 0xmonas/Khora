import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { CARD_CHAINS, cardGradient, cardParams, inkOn, wash } from '@/lib/agent-cards';
import { loadAgentCard, sharePicture } from '@/lib/server/agent-card';

export const revalidate = 300;
export const contentType = 'image/png';
export const size = { width: 1200, height: 630 };
export const alt = 'Agent Card';

const STRIP = 120;
const ART = size.height - STRIP;

// The card page's poster as a picture: the token's own background from edge to edge, its colours washed in
// from the left, the name, and the score strip.
export default async function Image({ params }: { params: Promise<{ chain: string; contract: string; tokenId: string }> }) {
  const p = await params;
  const ref = cardParams(p.chain, p.contract, p.tokenId);
  const loaded = ref && await loadAgentCard(ref);
  const font = await readFile(join(process.cwd(), 'public/fonts/DepartureMono-Regular.woff'));
  const fonts = [{ name: 'Departure Mono', data: font, style: 'normal' as const, weight: 400 as const }];

  if (!ref || !loaded || loaded === 'down') {
    return new ImageResponse(
      <div style={{ display: 'flex', width: '100%', height: '100%', backgroundColor: '#0a0a0a', color: '#ffffff', alignItems: 'center', justifyContent: 'center', fontFamily: 'Departure Mono', fontSize: 56 }}>Agent Cards</div>,
      { ...size, fonts },
    );
  }

  const { card, art, scores } = loaded;
  const picture = await sharePicture(ref, art, ART);
  const [accent, toward] = cardGradient(picture?.colours.accents ?? []);
  const ground = picture?.colours.background ?? '#0a0a0a';
  const dark = inkOn(ground) === 'dark';
  const ink = dark ? '#0a0a0a' : '#ffffff';
  const quiet = dark ? 'rgba(10,10,10,0.6)' : '#9a9a9a';
  const room = size.width - ART - 64 - 24;
  const nameSize = Math.round(Math.max(38, Math.min(92, room / (card.tokenName.length * 0.62))));
  const stats: [string, string | number][] = scores
    ? [['RANK', scores.rank], ['SCORE', Math.round(scores.overall)], ['IDENT', Math.round(scores.identity)], ['SERVC', Math.round(scores.service)], ['TRUST', Math.round(scores.trust)], ['REACH', Math.round(scores.reach)]]
    : [['COLLECTION', card.collection || 'NFT'], ['CHAIN', CARD_CHAINS[card.chain].name]];

  return new ImageResponse(
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', backgroundColor: ground, color: ink, fontFamily: 'Departure Mono' }}>
      <div style={{ display: 'flex', position: 'relative', width: '100%', height: ART }}>
        <div style={{ display: 'flex', position: 'absolute', left: 0, top: 0, width: size.width - ART, height: ART, backgroundImage: wash(accent, toward, 0.45, 100) }} />
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: size.width - ART, height: ART, padding: '44px 24px 48px 64px' }}>
          <span style={{ fontSize: 20, letterSpacing: 4, color: quiet }}>AGENT CARDS · BOOA.APP</span>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
            <span style={{ fontSize: nameSize, lineHeight: 1.05 }}>{card.tokenName}</span>
            {card.ownName && (
              <span style={{ marginTop: 18, padding: '8px 18px', fontSize: 34, color: '#ffffff', backgroundImage: `linear-gradient(105deg, ${accent} 0%, ${toward} 100%)` }}>{card.ownName}</span>
            )}
            <div style={{ display: 'flex', alignItems: 'center', marginTop: 28, fontSize: 22, letterSpacing: 2 }}>
              <div style={{ display: 'flex', alignItems: 'center', padding: '10px 16px', borderRadius: 8, backgroundColor: dark ? '#0a0a0a' : '#ffffff', color: dark ? '#ffffff' : '#0a0a0a' }}>
                <div style={{ display: 'flex', width: 10, height: 10, borderRadius: 5, backgroundColor: '#22c55e', marginRight: 10 }} />
                AGENT #{card.agentId}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', marginLeft: 24, color: card.stars ? (dark ? '#a87400' : '#f5b800') : quiet }}>
                <div style={{ display: 'flex', width: 14, height: 14, transform: 'rotate(45deg)', backgroundColor: card.stars ? (dark ? '#a87400' : '#f5b800') : quiet, marginRight: 12 }} />
                {card.stars} {card.stars === 1 ? 'STAR' : 'STARS'}
              </div>
            </div>
          </div>
        </div>
        {picture && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={picture.png} alt="" width={ART} height={ART} style={{ position: 'absolute', right: 0, top: 0 }} />
        )}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', width: '100%', height: STRIP, padding: '0 64px', color: '#ffffff', backgroundImage: `linear-gradient(105deg, ${accent} 0%, ${toward} 100%)` }}>
        {stats.map(([k, v]) => (
          <div key={k} style={{ display: 'flex', flexDirection: 'column', marginRight: 56 }}>
            <span style={{ fontSize: 16, letterSpacing: 3, opacity: 0.75 }}>{k}</span>
            <span style={{ fontSize: 46, lineHeight: 1.1 }}>{v}</span>
          </div>
        ))}
      </div>
    </div>,
    { ...size, fonts },
  );
}
