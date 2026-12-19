import { describe, it, expect } from 'vitest';
import { inlineParts } from '@/lib/docs-inline';
import { DOCS } from '@/app/docs/content';

describe('links in docs text', () => {
  it('splits text into plain parts and links', () => {
    expect(inlineParts('BOOA: [0xbc48](https://etherscan.io/address/0xbc48), see [My BOOAs](/studio/my-booas).')).toEqual([
      { text: 'BOOA: ' }, { text: '0xbc48', href: 'https://etherscan.io/address/0xbc48' }, { text: ', see ' }, { text: 'My BOOAs', href: '/studio/my-booas' }, { text: '.' },
    ]);
    expect(inlineParts('no links here')).toEqual([{ text: 'no links here' }]);
  });

  it('leaves anything that is not an https or site link as plain text', () => {
    for (const bad of ['[x](javascript:alert(1))', '[x](http://plain.example)', '[x](//evil.example)', '[x](data:text/html,1)']) {
      expect(inlineParts(bad)).toEqual([{ text: bad }]);
    }
  });

  it('gives every contract on the On-chain Art page an explorer link to that same address', () => {
    const page = DOCS.flatMap((s) => s.pages).find((p) => p.slug === 'on-chain-art')!;
    const links = page.content.split('\n').flatMap((line) => inlineParts(line)).filter((p) => p.href);
    expect(links.filter((p) => /^0x[0-9a-fA-F]{40}$/.test(p.text)).length).toBeGreaterThanOrEqual(9);
    for (const part of links.filter((p) => /^0x[0-9a-fA-F]{40}$/.test(p.text))) {
      expect(part.href).toMatch(new RegExp(`^https://(etherscan\\.io|shapescan\\.xyz)/address/${part.text}$`));
    }
    // no address is left as bare text
    const plain = page.content.split('\n').flatMap((line) => inlineParts(line)).filter((p) => !p.href).map((p) => p.text).join(' ');
    expect(plain).not.toMatch(/0x[0-9a-fA-F]{40}/);
    for (const name of ['BOOAPaint', 'BOOAConfig', 'Adapter8004', 'Identity Registry']) expect(page.content).toContain(name);
  });

  it('presents Khôra on the What is BOOA page as the story of the character, not as where agents are', () => {
    const page = DOCS.flatMap((s) => s.pages).find((p) => p.slug === 'what-is-booa')!;
    expect(page.content).toMatch(/Khôra is lore/);
    expect(page.content).not.toMatch(/agents? lives? in Khôra|unique AI agent|AI agent identities/);
    expect(page.description).toBe('On-chain agent NFT identities on Ethereum.');
  });
});
