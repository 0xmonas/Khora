import { Ratelimit } from '@upstash/ratelimit';
import { strict } from '@/lib/ratelimit-strict';
import { Redis } from '@upstash/redis/cloudflare';

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.UPSTASH_REDIS_REST_TOKEN!,
});

/**
 * General API rate limiter: 60 requests per 60 seconds per IP.
 * Sliding window algorithm for smooth limiting.
 */
export const generalLimiter = strict(new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(60, '60 s'),
  prefix: 'rl:general',
  timeout: 1000,
}));

/**
 * Rate limiter for write operations (POST/DELETE): 30 per 60s per IP.
 */
export const writeLimiter = strict(new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(30, '60 s'),
  prefix: 'rl:write',
  timeout: 1000,
}));

export const imageLimiter = strict(new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(240, '60 s'),
  prefix: 'rl:image',
  timeout: 1000,
}));

/**
 * Connector (MCP) calls: 300 per 60s per IP. Chat apps reach us from a few shared addresses, so one
 * address is many people; the day's ceilings in the route are what bound the cost.
 */
export const connectorLimiter = strict(new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(300, '60 s'),
  prefix: 'rl:connector',
  timeout: 1000,
}));

/**
 * OpenSea reads for collections a visitor picks (AgentBind): 40 per 60s for the whole site, so
 * the key's 120 a minute always leaves room for Agent Cards. One key, not one per address.
 */
export const openseaPickLimiter = strict(new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(40, '60 s'),
  prefix: 'rl:opensea-pick',
  timeout: 1000,
}));

/** The same reads by one visitor: 10 per 60s, so nobody can spend the site's share alone. */
export const openseaPickIpLimiter = strict(new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(10, '60 s'),
  prefix: 'rl:opensea-pick-ip',
  timeout: 1000,
}));

/**
 * Agent Cards market reads (floor and listings of one collection, up to seven OpenSea calls each, kept an
 * hour): 8 per 60s for the whole site, so with AgentBind's 40 the key stays under its 120 a minute.
 */
export const openseaMarketLimiter = strict(new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(8, '60 s'),
  prefix: 'rl:opensea-market',
  timeout: 1000,
}));

const MEMORY_WINDOW_MS = 60_000;
const memoryHits = new Map<string, number[]>();

export function memoryLimit(key: string, max: number): { success: boolean } {
  const now = Date.now();
  const cutoff = now - MEMORY_WINDOW_MS;

  const hits = (memoryHits.get(key) || []).filter((t) => t > cutoff);
  hits.push(now);
  memoryHits.set(key, hits);

  if (memoryHits.size > 10_000) {
    for (const [k, times] of memoryHits) {
      if (!times.some((t) => t > cutoff)) memoryHits.delete(k);
    }
  }

  return { success: hits.length <= max };
}

/**
 * Helper to extract IP from Next.js request.
 * On Vercel, x-forwarded-for is rewritten to contain ONLY the real client IP
 * (external IPs are not forwarded), so spoofing is not possible.
 */
export function getIP(req: Request): string {
  return (
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    '127.0.0.1'
  );
}

/**
 * Returns rate limit headers for the response.
 */
export function rateLimitHeaders(result: { limit: number; remaining: number; reset: number }) {
  return {
    'X-RateLimit-Limit': result.limit.toString(),
    'X-RateLimit-Remaining': result.remaining.toString(),
    'X-RateLimit-Reset': result.reset.toString(),
  };
}
