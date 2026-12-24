import { describe, it, expect, vi, beforeEach } from 'vitest';
import { recordPaintAi } from '@/lib/server/paint-ai-log';

const calls: unknown[][] = [];
vi.mock('@/lib/server/redis', () => ({
  getRedis: () => ({
    pipeline: () => new Proxy({}, { get: (_t, name: string) => (...a: unknown[]) => { calls.push([name, ...a]); return name === 'exec' ? Promise.resolve([]) : undefined; } }),
  }),
}));

describe('recordPaintAi', () => {
  beforeEach(() => { calls.length = 0; vi.spyOn(console, 'info').mockImplementation(() => {}); });

  it('keeps a failed attempt with its reason in a list that cannot grow without end', async () => {
    await recordPaintAi({ tokenId: 7, mode: 'free', outcome: 'no_image', reason: 'IMAGE_SAFETY', ms: { total: 10 } });
    const push = calls.find((c) => c[0] === 'lpush');
    expect(push?.[1]).toBe('paint-ai:failures');
    expect(JSON.parse(String(push?.[2]))).toMatchObject({ tokenId: 7, mode: 'free', outcome: 'no_image', reason: 'IMAGE_SAFETY', at: expect.any(String) });
    expect(calls).toContainEqual(['ltrim', 'paint-ai:failures', 0, 199]);
    expect(calls.some((c) => c[0] === 'expire' && c[1] === 'paint-ai:failures')).toBe(true);
  });

  it('does not list an edit that worked', async () => {
    await recordPaintAi({ tokenId: 7, mode: 'free', outcome: 'ok', ms: { total: 10 } });
    expect(calls.some((c) => c[0] === 'lpush')).toBe(false);
  });
});
