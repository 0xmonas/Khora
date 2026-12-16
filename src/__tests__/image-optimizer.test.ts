import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const config = createRequire(import.meta.url)(join(process.cwd(), 'next.config.js'));

describe('image optimizer', () => {
  it('transforms no remote images', () => {
    expect(config.images?.remotePatterns ?? []).toEqual([]);
    expect(config.images?.domains ?? []).toEqual([]);
  });

  it('transforms local images only from the static folders that use it, with no query string', () => {
    const patterns: { pathname: string; search?: string }[] = config.images.localPatterns;
    expect(patterns.map((p) => p.pathname).sort()).toEqual(['/chains/**', '/opensea.png', '/studio/**']);
    expect(patterns.every((p) => p.search === '')).toBe(true);
  });

  it('keeps one quality and a long cache for the local images it does transform', () => {
    expect(config.images.qualities).toEqual([75]);
    expect(config.images.minimumCacheTTL).toBeGreaterThanOrEqual(2678400);
  });
});
