import { unstable_cache } from 'next/cache';
import { getRedis } from '@/lib/server/redis';
import { toPreAdapter, type PreAdapter } from '@/lib/pre-adapter';

/** Every saved BOOA registration from before the adapter, read once an hour: they are history and no new
 *  ones are made. A few SCAN calls and one MGET per 500 keys. */
export const preAdapterRecords = unstable_cache(async (): Promise<PreAdapter> => {
  const redis = getRedis();
  const keys: string[] = [];
  for (const match of ['agent:registry:*', 'bridge:registered:*']) {
    let cursor = '0';
    // At most 50 pages of 1,000 keys; there are under 2,000 today
    for (let page = 0; page < 50; page++) {
      const [next, batch] = await redis.scan(cursor, { match, count: 1000 });
      keys.push(...batch);
      cursor = String(next);
      if (cursor === '0') break;
    }
  }
  const values: unknown[] = [];
  for (let i = 0; i < keys.length; i += 500) values.push(...(await redis.mget(...keys.slice(i, i + 500))));
  return toPreAdapter(keys, values);
}, ['booa-pre-adapter'], { revalidate: 3600 });
