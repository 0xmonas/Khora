import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const list = vi.hoisted(() => ({ collections: [] as { chain: string; contract: string; name: string }[], index: null as { collections: Record<string, unknown> } | null }));
vi.mock('@/app/agent-cards/view', () => ({ AgentCardsView: () => null, collectionsWithDates: async () => ({ collections: list.collections }) }));
vi.mock('@/lib/server/agent-index', () => ({ pageIndexSummary: async () => list.index }));
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('404'); } }));

vi.stubGlobal('React', React);

const KNOWN = '0xfb76734ba3ff2f336894a263fe80fb43e4a6101b';
const OTHER = '0x00000000000000000000000000000000000000aa';
const open = async (contract: string) => (await import('@/app/agent-cards/[chain]/[contract]/page')).default({ params: Promise.resolve({ chain: 'mainnet', contract }) });

describe('a collection page', () => {
  beforeEach(() => { list.collections = [{ chain: 'mainnet', contract: KNOWN, name: 'A' }]; list.index = null; });

  it('exists only for a collection with agents', async () => {
    await expect(open(KNOWN)).resolves.toBeTruthy();
    await expect(open(OTHER)).rejects.toThrow('404');
  });

  it('opens for one the index has and the explorer list does not have yet', async () => {
    list.index = { collections: { [`mainnet:${OTHER}`]: {} } };
    await expect(open(OTHER)).resolves.toBeTruthy();
  });

  it('is not called missing when the list could not be read', async () => {
    list.collections = [];
    await expect(open(OTHER)).resolves.toBeTruthy();
  });
});
