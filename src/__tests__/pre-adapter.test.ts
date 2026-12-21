import { describe, it, expect } from 'vitest';
import { preAdapterChain, preAdapterPath, toPreAdapter } from '@/lib/pre-adapter';

describe('BOOA agents registered before the adapter', () => {
  it('lists them by chain, oldest first, one record per BOOA and chain', () => {
    const keys = [
      'agent:registry:360:12', 'agent:registry:360:7', 'bridge:registered:360:7',
      'agent:registry:1:400', 'agent:registry:8453:9',
      // A test chain, a BOOA that does not exist and a record without an agent are left out
      'agent:registry:11011:5', 'agent:registry:360:4000', 'agent:registry:360:8',
    ];
    const values = [
      { agentId: 1944, registeredAt: 1776002976003 }, { agentId: 13, registeredAt: 1774333032777 }, { agentId: 14, registeredAt: 1774333099999 },
      { agentId: 36746, registeredAt: 1784740636782 }, { agentId: 77 },
      { agentId: 1, registeredAt: 1 }, { agentId: 2, registeredAt: 2 }, { registeredAt: 3 },
    ];
    expect(toPreAdapter(keys, values)).toEqual({
      360: [[7, 13, 1774333032], [12, 1944, 1776002976]],
      1: [[400, 36746, 1784740636]],
      8453: [[9, 77, null]],
    });
  });

  it('reads nothing from values that are not records', () => {
    expect(toPreAdapter(['agent:registry:360:1', 'agent:registry:360:2'], [null, 'text'])).toEqual({});
  });
});

describe('the card of an agent registered before the adapter', () => {
  it('has its own address, by chain name and BOOA number', () => {
    expect(preAdapterPath(360, 3)).toBe('/agent-cards/pre-adapter/shape/3');
    expect(preAdapterPath(8453, 12)).toBe('/agent-cards/pre-adapter/base/12');
    expect(preAdapterChain('shape')).toBe(360);
    expect(preAdapterChain('ethereum')).toBe(1);
    // Only the chains BOOA's agents were registered on, by name
    expect(preAdapterChain('polygon')).toBeNull();
    expect(preAdapterChain('360')).toBeNull();
  });
});
