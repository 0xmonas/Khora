import type { Ratelimit } from '@upstash/ratelimit';

export class RateLimitTimeout extends Error {
  constructor() {
    super('Rate limiter timed out');
  }
}

/**
 * @upstash/ratelimit answers `success: true` when Redis is slower than its timeout.
 * Throwing instead lets every caller's own Redis-failure branch decide.
 */
export function strict<T extends Ratelimit>(limiter: T): T {
  const limit = limiter.limit.bind(limiter);
  limiter.limit = async (...args) => {
    const result = await limit(...args);
    if (result.reason === 'timeout') throw new RateLimitTimeout();
    return result;
  };
  return limiter;
}
