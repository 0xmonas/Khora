import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PRIVACY_TEXT, TERMS_TEXT } from '@/lib/booask/legal-content';

const ENTITIES: Record<string, string> = { quot: '"', apos: "'", amp: '&', larr: '←' };

function pageText(file: string): string {
  const src = readFileSync(join(process.cwd(), file), 'utf8');
  const body = src.slice(src.indexOf('<h1'), src.indexOf('&larr; back to home'));
  return body
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/<Section title="([^"]+)">/g, '\n$1\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(\w+);/g, (m, e) => ENTITIES[e] ?? m);
}

const flat = (s: string) => s.replace(/^\s*- /gm, '').replace(/\s+/g, ' ').trim();

describe('BOOASK legal mirror matches the pages', () => {
  it('privacy', () => {
    expect(flat(PRIVACY_TEXT)).toBe(flat(pageText('src/app/privacy/page.tsx')));
  });

  it('terms', () => {
    expect(flat(TERMS_TEXT)).toBe(flat(pageText('src/app/terms/page.tsx')));
  });
});
