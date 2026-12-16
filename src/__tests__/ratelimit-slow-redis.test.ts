import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const never = () => new Promise(() => {});
const stalled = new Proxy({}, { get: (_, k) => (k === 'then' ? undefined : never) });

vi.mock('@upstash/redis/cloudflare', () => ({
  Redis: class {
    constructor() {
      return stalled;
    }
  },
}));
vi.mock('@/lib/server/redis', () => ({ getRedis: () => stalled }));

describe('rate limiters when Redis does not answer in time', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  async function settled(p: Promise<unknown>) {
    const outcome = p.then(() => 'passed', () => 'threw');
    await vi.advanceTimersByTimeAsync(6_000);
    return outcome;
  }

  it('edge limiters throw instead of letting the request through', async () => {
    const { generalLimiter, writeLimiter, imageLimiter } = await import('@/lib/ratelimit-edge');
    expect(await settled(writeLimiter.limit('1.2.3.4'))).toBe('threw');
    expect(await settled(generalLimiter.limit('1.2.3.4'))).toBe('threw');
    expect(await settled(imageLimiter.limit('1.2.3.4'))).toBe('threw');
  });

  it('route limiters throw instead of letting the request through', async () => {
    const { generalLimiter, writeLimiter, heavyLimiter } = await import('@/lib/ratelimit');
    expect(await settled(heavyLimiter.limit('paint-ai:0xabc'))).toBe('threw');
    expect(await settled(writeLimiter.limit('refresh:1.2.3.4'))).toBe('threw');
    expect(await settled(generalLimiter.limit('1.2.3.4'))).toBe('threw');
  });

  it('passes a normal answer through and keeps the limiter bound', async () => {
    const { strict } = await import('@/lib/ratelimit-strict');
    class Fake {
      allowed = false;
      async limit(id: string) {
        return { success: this.allowed, id };
      }
    }
    const limiter = strict(new Fake() as never) as unknown as Fake;
    expect(await limiter.limit('a')).toEqual({ success: false, id: 'a' });
    limiter.allowed = true;
    expect(await limiter.limit('b')).toEqual({ success: true, id: 'b' });
  });
});
