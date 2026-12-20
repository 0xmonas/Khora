// A BOOA's Rewind, built from the chain and kept. A past picture never changes, so each is read once
// and stored for good; the assembled answer is kept for a few minutes because a new change can arrive.

import { getRedis } from '@/lib/server/redis';
import { artHistory } from '@/lib/server/art-history';
import { readArt, readArtAt } from '@/lib/server/booa';
import { buildRewind, decodePicture, encodePicture, readPicture, type Picture, type PictureJson, type RewindStep } from '@/lib/rewind';

const ANSWER_TTL = 600;
/** Fresh builds a day, over the whole site. Each one asks the explorer twice; past this the route answers 503 until tomorrow. */
const DAILY_BUILDS = 15_000;

export type RewindJson = { complete: boolean; steps: (Omit<RewindStep, 'picture'> & { picture: PictureJson })[] };

async function kept(key: string, read: () => Promise<Picture>): Promise<Picture> {
  const redis = getRedis();
  const hit = await redis.get<PictureJson>(key).catch(() => null);
  if (hit) {
    try { return decodePicture(hit); } catch { /* a bad entry is read again below and overwritten */ }
  }
  const picture = await read();
  await redis.set(key, encodePicture(picture)).catch(() => null);
  return picture;
}

export async function rewind(id: number): Promise<RewindJson> {
  const redis = getRedis();
  const key = `booa:v1:rewind:${id}`;
  const hit = await redis.get<RewindJson>(key).catch(() => null);
  if (hit) return hit;

  // Counted before any outside call. Without the counter nothing is built: the ceiling is not optional.
  const day = `booa:v1:rewind:built:${new Date().toISOString().slice(0, 10)}`;
  const built = await redis.incr(day);
  if (built === 1) await redis.expire(day, 172_800).catch(() => null);
  if (built > DAILY_BUILDS) throw new Error('rewind: daily ceiling reached');

  const { changes, complete } = await artHistory(id);
  const original = await kept(`booa:v1:picture:${id}:original`, async () => readPicture((await readArt(id, 'original')).svg));
  const out = await buildRewind(
    changes,
    original,
    (block) => kept(`booa:v1:picture:${id}:${block}`, async () => readPicture((await readArtAt(id, block)).svg)),
    complete,
  );
  const answer: RewindJson = { complete: out.complete, steps: out.steps.map((s) => ({ ...s, picture: encodePicture(s.picture) })) };
  await redis.set(key, answer, { ex: ANSWER_TTL }).catch(() => null);
  return answer;
}
