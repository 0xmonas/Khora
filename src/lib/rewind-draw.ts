import { drawCard } from './banner-draw';
import { SIDE, changedPixels, shortDate, stepHeadline, stepLabel, stepSlots, type Picture, type RewindStep } from './rewind';

const GROUND = '#000000';
const DIM = 0.2;

/** A picture at its own 64 pixels. With `keep`, only those pixels stay in colour and the rest go dark grey. */
export function pictureTile(picture: Picture, keep?: Uint8Array): HTMLCanvasElement {
  const tile = document.createElement('canvas');
  tile.width = SIDE;
  tile.height = SIDE;
  const ctx = tile.getContext('2d');
  if (!ctx) return tile;
  const image = ctx.createImageData(SIDE, SIDE);
  const colours = picture.palette.map((hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]);
  for (let i = 0; i < picture.px.length; i++) {
    let [r, g, b] = colours[picture.px[i]];
    if (keep && !keep[i]) r = g = b = Math.round((0.299 * r + 0.587 * g + 0.114 * b) * DIM);
    image.data.set([r, g, b, 255], i * 4);
  }
  ctx.putImageData(image, 0, 0);
  return tile;
}

type Shared = { id: number; fontFamily: string; logo: HTMLImageElement | null };

/** One change as a card: after, before and what changed. Without `before` it is the picture alone. */
export function drawStepCard(canvas: HTMLCanvasElement, step: RewindStep, before: Picture | null, { id, fontFamily, logo }: Shared): void {
  const line = stepHeadline(id, step);
  const detail = shortDate(step.at) || 'As minted';
  if (!before) {
    const alone = step.kind === 'original' ? line : `BOOA #${id} · ${stepLabel(step).toUpperCase()}`;
    drawCard(canvas, { ground: GROUND, line: alone, detail, logo, tiles: [{ art: pictureTile(step.picture) }] }, 'square', fontFamily);
    return;
  }
  drawCard(canvas, {
    ground: GROUND,
    line,
    detail,
    logo,
    slots: stepSlots('square'),
    labels: 'above',
    tiles: [
      { art: pictureTile(step.picture), label: 'AFTER' },
      { art: pictureTile(before), label: 'BEFORE' },
      { art: pictureTile(step.picture, changedPixels(before, step.picture).mask), label: 'WHAT CHANGED' },
    ],
  }, 'square', fontFamily);
}

const monthDay = (at: number | null) => (at === null ? '' : new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).toUpperCase());

/**
 * Every step on one card, oldest first. With `whatChanged`, each step shows only the pixels that differ
 * from the step before it; `before` gives that earlier picture, also when it is not among the steps shown.
 */
export function drawRewindCard(
  canvas: HTMLCanvasElement,
  steps: RewindStep[],
  { id, fontFamily, logo }: Shared,
  { whatChanged = false, before }: { whatChanged?: boolean; before?: (step: RewindStep) => Picture | null } = {},
): void {
  const changes = steps.filter((s) => s.kind !== 'original');
  const first = changes[0]?.at ?? null;
  const last = changes[changes.length - 1]?.at ?? null;
  const span = first !== null && last !== null ? (shortDate(first) === shortDate(last) ? shortDate(last) : `${shortDate(first)} to ${shortDate(last)}`) : '';
  const count = `${changes.length} ${changes.length === 1 ? 'change' : 'changes'}`;
  drawCard(canvas, {
    ground: GROUND,
    line: `BOOA #${id} · REWIND${whatChanged ? ' · WHAT CHANGED' : ''}`,
    detail: span ? `${count} · ${span}` : count,
    logo,
    labels: 'above',
    tiles: steps.map((s) => {
      const earlier = whatChanged ? before?.(s) ?? null : null;
      return {
        art: pictureTile(s.picture, earlier ? changedPixels(earlier, s.picture).mask : undefined),
        label: [stepLabel(s).toUpperCase(), monthDay(s.at)].filter(Boolean).join(' · '),
      };
    }),
  }, 'square', fontFamily);
}
