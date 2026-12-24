import { getRedis } from '@/lib/server/redis';

// Chain reads (26 CU each) the open NFT routes may make in a day: 260,000 CU site-wide, a quarter of the free month
const DAILY_READS = 10_000;
const IP_DAILY_READS = 1_000;
const TWO_DAYS = 172_800;

/** Whether `calls` more chain reads fit today, for this visitor and for the site. Without a counter nothing is read. */
export async function mayRead(ip: string, calls = 1): Promise<boolean> {
  const site = `open-reads:${new Date().toISOString().slice(0, 10)}`;
  const mine = `${site}:${ip}`;
  try {
    const [all, own] = await getRedis().pipeline().incrby(site, calls).incrby(mine, calls).expire(site, TWO_DAYS).expire(mine, TWO_DAYS)
      .exec<[number, number, number, number]>();
    return all <= DAILY_READS && own <= IP_DAILY_READS;
  } catch {
    return false;
  }
}
