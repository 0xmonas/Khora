import { describe, it, expect } from 'vitest';
import { docBlocks, inlineParts } from '@/lib/docs-inline';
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

describe('blocks of a docs page', () => {
  it('keeps a code block whole when it has blank lines inside', () => {
    expect(docBlocks('One.\n\nTwo:\n\n```\nGET /a\n\n{ "ok": true }\n```\n\nThree.')).toEqual(['One.', 'Two:', '```\nGET /a\n\n{ "ok": true }\n```', 'Three.']);
  });

  it('splits plain text on blank lines as before', () => {
    expect(docBlocks('a\n\nb\n\n\nc')).toEqual(['a', 'b', 'c']);
  });

  it('leaves no code block of any page cut in two', () => {
    for (const page of DOCS.flatMap((s) => s.pages)) {
      for (const block of docBlocks(page.content)) {
        expect((block.match(/```/g) ?? []).length % 2, `${page.slug}: ${block.slice(0, 40)}`).toBe(0);
      }
    }
  });
});

describe('the docs as a whole', () => {
  const pages = DOCS.flatMap((section) => section.pages);
  const text = JSON.stringify(DOCS);

  it('has no page for the runtimes and platforms we no longer document', () => {
    const slugs = pages.map((p) => p.slug);
    for (const gone of ['hermes', 'agent-console', 'openclaw', 'other-frameworks', 'moltbook', 'installing-skills', 'x402', 'agent-files-api']) {
      expect(slugs).not.toContain(gone);
    }
    expect(DOCS.map((section) => section.title)).toEqual(['Getting Started', 'Your BOOA', 'ERC-8004 Identity', 'For Agents', 'Studio Tools', 'API Reference', 'Community']);
  });

  it('keeps every page a link elsewhere on the site points to, each slug once', () => {
    const slugs = pages.map((p) => p.slug);
    for (const kept of ['what-is-booa', 'quick-start', 'on-chain-art', 'my-booas', 'agent-files', 'connectors', 'skill-md', 'wallet-setup', 'console-backup-format', 'api-overview', 'links']) {
      expect(slugs).toContain(kept);
    }
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it('points nowhere inside the docs that is not a page', () => {
    const slugs = new Set(pages.map((p) => p.slug));
    for (const [, slug] of text.matchAll(/\(\/docs\/([a-z0-9-]+)\)/g)) expect(slugs.has(slug), slug).toBe(true);
  });

  it('names no retired runtime as a way to run a BOOA, and recommends no wallet', () => {
    expect(text).not.toMatch(/OpenClaw|ElizaOS|Moltbook|Ident Cards|\/khora/);
    expect(text).not.toMatch(/\(Recommended\)|is the recommended/i);
    const hermes = pages.filter((p) => /Hermes/.test(p.content)).map((p) => p.slug);
    expect(hermes.sort()).toEqual(['console-backup-format', 'wallet-setup']);
  });
});
