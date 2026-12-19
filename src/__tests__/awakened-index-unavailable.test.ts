import { describe, it, expect, vi, beforeEach } from 'vitest';

const getLogs = vi.fn(async () => []);
const getBlockNumber = vi.fn(async () => BigInt(26_000_000));

vi.mock('viem', async (orig) => ({
  ...(await orig<typeof import('viem')>()),
  createPublicClient: () => ({ getBlockNumber, getLogs, getBlock: async () => ({ timestamp: BigInt(1) }) }),
}));

let redisDown = false;
vi.mock('@/lib/server/redis', () => ({
  getRedis: () => ({
    get: async () => {
      if (redisDown) throw new Error('redis down');
      return null;
    },
    set: async () => 'OK',
    del: async () => 1,
  }),
}));

describe('awakened index when Redis is unreachable', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    redisDown = false;
  });

  it('builds the index from the chain when it has never been stored', async () => {
    const { scanAwakenings } = await import('@/lib/server/awakened');
    await scanAwakenings(1);
    expect(getLogs).toHaveBeenCalled();
  });

  it('fails without scanning the chain when the stored index cannot be read', async () => {
    redisDown = true;
    const { scanAwakenings } = await import('@/lib/server/awakened');
    await expect(scanAwakenings(1)).rejects.toThrow();
    expect(getLogs).not.toHaveBeenCalled();
    expect(getBlockNumber).not.toHaveBeenCalled();
  });
});
