import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (file: string) => readFileSync(join(process.cwd(), file), 'utf8');

describe('Img2Booa', () => {
  // The route is not on the middleware's public lists, so it answers 401 without a wallet sign-in.
  // The page has to ask for that sign-in before it offers the upload, or a visitor only meets the error.
  it('asks for the sign-in its route needs before it offers the upload', () => {
    const lists = read('src/middleware.ts').split('export')[0];
    expect(lists).not.toContain('/api/img2boa');
    const page = read('src/app/studio/img2boa/page.tsx');
    expect(page).toContain('<SignedInGate');
    expect(page.indexOf('<SignedInGate')).toBeLessThan(page.indexOf('Drop an image or click to upload'));
  });
});
