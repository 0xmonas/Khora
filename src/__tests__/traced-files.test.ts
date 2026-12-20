import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

// A route that reads a file from public/ at run time only finds it on the server when the build was told
// to ship it. The Agent Card picture failed on the live site for want of its font (2026-12-20).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const includes: Record<string, string[]> = require('../../next.config.js').outputFileTracingIncludes;

describe('files the build ships with a route', () => {
  it('ships the font with the Agent Card picture and the skill files with BOOASK and the two action routes', () => {
    const fonts = ['./public/fonts/DepartureMono-Regular.woff', './public/fonts/BarlowCondensed-ExtraBold.ttf', './public/fonts/BarlowCondensed-ExtraBoldItalic.ttf'];
    expect(includes['/agent-cards/[chain]/[contract]/[tokenId]/opengraph-image']).toEqual(fonts);
    expect(includes['/agent-cards/[chain]/[contract]/[tokenId]/card.png']).toEqual(fonts);
    expect(includes['/api/booask']).toEqual(['./public/skills/SKILL.md', './public/skills/references/security.md']);
    expect(includes['/api/mcp']).toEqual(['./public/skills/**/*.md']);
    expect(includes['/api/v1/actions/[name]']).toEqual(['./public/skills/**/*.md']);
  });

  it('names only files that exist', () => {
    for (const globs of Object.values(includes)) for (const glob of globs) expect(existsSync(join(process.cwd(), glob.split('*')[0]))).toBe(true);
  });
});
