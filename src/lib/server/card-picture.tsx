import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

// What the server-drawn pictures of an agent card share with the card itself (AgentCardFace): its three
// typefaces and its star. The browser gets Barlow from next/font; a picture drawn here needs the files.

const font = (file: string) => readFile(join(process.cwd(), 'public/fonts', file));
type Face = { name: string; data: Buffer; weight: 400 | 800; style: 'normal' | 'italic' };
let faces: Promise<Face[]> | undefined;

/** The card's typefaces, read once. A read that fails is tried again by the next picture. */
export function cardFonts(): Promise<Face[]> {
  faces ??= Promise.all([font('DepartureMono-Regular.woff'), font('BarlowCondensed-ExtraBold.ttf'), font('BarlowCondensed-ExtraBoldItalic.ttf')])
    .then(([mono, bold, italic]): Face[] => [
      { name: 'Departure Mono', data: mono, weight: 400, style: 'normal' },
      { name: 'Barlow Condensed', data: bold, weight: 800, style: 'normal' },
      { name: 'Barlow Condensed', data: italic, weight: 800, style: 'italic' },
    ]);
  faces.catch(() => { faces = undefined; });
  return faces;
}

export const MONO = 'Departure Mono';
/** The name and the big score, as the card sets them. */
export const DISPLAY = { fontFamily: 'Barlow Condensed', fontStyle: 'italic', fontWeight: 800, textTransform: 'uppercase' } as const;
/** Numbers in the strip and the star count. */
export const FIGURE = { fontFamily: 'Barlow Condensed', fontWeight: 800 } as const;
const GOLD = '#f5b800';

/** The card's four-pointed star, drawn, since none of the three typefaces carries the character. */
export function StarMark({ size, colour }: { size: number; colour: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24">
      <path d="M12 0C12.7 6.6 17.4 11.3 24 12C17.4 12.7 12.7 17.4 12 24C11.3 17.4 6.6 12.7 0 12C6.6 11.3 11.3 6.6 12 0Z" fill={colour} />
    </svg>
  );
}

/** Stars as the card shows them: the mark, the count as a figure, the word. Gold once there is one,
 *  a deeper gold on a light ground. */
export function StarCount({ count, size, dim, onLight = false }: { count: number; size: number; dim: string; onLight?: boolean }) {
  const colour = count ? (onLight ? '#b07d00' : GOLD) : dim;
  return (
    <div style={{ display: 'flex', alignItems: 'center' }}>
      <StarMark size={Math.round(size * 0.46)} colour={colour} />
      <span style={{ ...FIGURE, fontSize: size, lineHeight: 1, color: colour, marginLeft: size * 0.25 }}>{count}</span>
      <span style={{ fontSize: size / 3, letterSpacing: size / 16, color: dim, marginLeft: size * 0.25 }}>STARS</span>
    </div>
  );
}
