import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

function routes(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) routes(p, out);
    else if (name === 'route.ts') out.push(p);
  }
  return out;
}

describe('per-IP rate limits', () => {
  it('are counted once, by the middleware, not again inside routes', () => {
    const doubled = routes(join(process.cwd(), 'src/app/api')).filter((f) =>
      /\b(generalLimiter|writeLimiter)\.limit\(ip\)/.test(readFileSync(f, 'utf8')),
    );
    expect(doubled).toEqual([]);
  });
});

// A CDN keys on the whole URL, so a route that ignores `?cb=1` still runs once per
// made-up value. Routes listed here read only Redis or the session and send no
// `s-maxage`, so the CDN holds nothing for extra params to get past.
const NO_QUERY_CHECK = [
  'auth/nonce',
  'auth/session',
  'writers-room/cron/auto-publish',
  'writers-room/day/[n]',
  'writers-room/leaderboard',
  'writers-room/state',
  'writers-room/submission/[id]',
  'writers-room/submissions/[n]',
];

describe('query parameters', () => {
  it('are checked against a list on every GET route', () => {
    const api = join(process.cwd(), 'src/app/api');
    const open = routes(api)
      .filter((f) => {
        const src = readFileSync(f, 'utf8');
        return /export async function GET\b/.test(src) && !/rejectUnknownParams\(/.test(src);
      })
      .map((f) => f.slice(api.length + 1, -'/route.ts'.length))
      .filter((r) => !NO_QUERY_CHECK.includes(r));
    expect(open).toEqual([]);
  });
});
