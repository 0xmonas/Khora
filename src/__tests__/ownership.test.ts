import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ContractFunctionExecutionError, ContractFunctionRevertedError, encodeErrorResult } from 'viem';

const A = '0x00000000000000000000000000000000000000a1';
const B = '0x00000000000000000000000000000000000000b2';
const NONEXISTENT = [{ type: 'error', name: 'ERC721NonexistentToken', inputs: [{ name: 'tokenId', type: 'uint256' }] }] as const;

let owners = new Map<number, string>();
let block = BigInt(25_000_000);
let chunkFails = false;
let hang = false;
let msPerCall = 0;
let headAgeS = 12;
const blocksRead: (bigint | undefined)[] = [];
const rpc = { calls: 0 };

function gone(id: number) {
  const call = { abi: NONEXISTENT, functionName: 'ownerOf' };
  const data = encodeErrorResult({ abi: NONEXISTENT, errorName: 'ERC721NonexistentToken', args: [BigInt(id)] });
  return new ContractFunctionExecutionError(new ContractFunctionRevertedError({ ...call, data }), call);
}

vi.mock('viem', async (orig) => ({
  ...(await orig<typeof import('viem')>()),
  createPublicClient: () => ({
    getBlock: async () => { rpc.calls++; return { number: block, timestamp: BigInt(Math.floor(Date.now() / 1000) - headAgeS) }; },
    multicall: async ({ contracts, blockNumber }: { contracts: { args: readonly [bigint] }[]; blockNumber?: bigint }) => {
      rpc.calls++;
      if (hang) await new Promise(() => {});
      if (msPerCall) vi.setSystemTime(Date.now() + msPerCall);
      blocksRead.push(blockNumber);
      return contracts.map((c) => {
        const id = Number(c.args[0]);
        if (chunkFails && id >= 2000) return { status: 'failure', error: new Error('rpc 429') };
        const owner = owners.get(id);
        return owner ? { status: 'success', result: owner } : { status: 'failure', error: gone(id) };
      });
    },
  }),
}));

const store = new Map<string, unknown>();
const expires = new Map<string, number>();
const has = (k: string) => {
  if ((expires.get(k) ?? Infinity) <= Date.now()) { store.delete(k); expires.delete(k); }
  return store.has(k);
};
let redisDown = false;
const ops = { n: 0 };
const live = () => { if (redisDown) throw new Error('redis down'); ops.n++; };
vi.mock('@/lib/server/redis', () => ({
  getRedis: () => ({
    get: async (k: string) => { live(); return store.get(k) ?? null; },
    hget: async (k: string, f: string) => {
      live();
      const v = (store.get(k) as Record<string, string> | undefined)?.[f];
      if (v === undefined) return null;
      try { return JSON.parse(v); } catch { return v; }
    },
    set: async (k: string, v: unknown, o?: { nx?: boolean; ex?: number }) => {
      live();
      if (o?.nx && has(k)) return null;
      store.set(k, JSON.parse(JSON.stringify(v)));
      if (o?.ex) expires.set(k, Date.now() + o.ex * 1000); else expires.delete(k);
      return 'OK';
    },
    del: async (k: string) => { live(); return store.delete(k) ? 1 : 0; },
    multi: () => {
      const steps: (() => void)[] = [];
      const tx = {
        del: (k: string) => { steps.push(() => store.delete(k)); return tx; },
        hset: (k: string, v: Record<string, string>) => { steps.push(() => store.set(k, { ...v })); return tx; },
        set: (k: string, v: unknown) => { steps.push(() => store.set(k, JSON.parse(JSON.stringify(v)))); return tx; },
        exec: async () => { live(); steps.forEach((s) => s()); return []; },
      };
      return tx;
    },
  }),
}));

const later = (seconds: number) => vi.setSystemTime(Date.now() + seconds * 1000);
async function owned(chainId: 1 | 360, owner: string) {
  const { ownedBooas } = await import('@/lib/server/ownership');
  return ownedBooas(chainId, owner);
}

describe('BOOA ownership read from the chain', () => {
  beforeEach(() => {
    vi.resetModules();
    store.clear();
    expires.clear();
    process.env.NEXT_PUBLIC_BOOA_V2_ADDRESS = '0x00000000000000000000000000000000000005a1';
    owners = new Map([[0, A], [7, A], [2500, A], [9, B]]);
    block = BigInt(25_000_000);
    chunkFails = false;
    hang = false;
    msPerCall = 0;
    headAgeS = 12;
    redisDown = false;
    blocksRead.length = 0;
    rpc.calls = 0;
    vi.useFakeTimers({ toFake: ['Date'] });
  });

  it('lists the BOOAs an address holds, whatever the case of the address', async () => {
    expect(await owned(1, A)).toEqual([0, 7, 2500]);
    expect(await owned(1, A.toUpperCase().replace('0X', '0x'))).toEqual([0, 7, 2500]);
    expect(await owned(1, B)).toEqual([9]);
  });

  it('lists nothing for an address that holds none', async () => {
    expect(await owned(1, '0x00000000000000000000000000000000000000c3')).toEqual([]);
  });

  it('reads every token at one and the same block', async () => {
    await owned(1, A);
    expect(blocksRead.length).toBeGreaterThan(1);
    expect(new Set(blocksRead.map(String))).toEqual(new Set([String(block)]));
  });

  it('answers from a reading taken in the last 15 seconds without touching the chain', async () => {
    await owned(1, A);
    rpc.calls = 0;
    later(10);
    expect(await owned(1, B)).toEqual([9]);
    expect(rpc.calls).toBe(0);
  });

  it('shows a transfer once the reading is older than 15 seconds', async () => {
    await owned(1, A);
    owners.set(7, B);
    later(16);
    expect(await owned(1, A)).toEqual([0, 2500]);
    expect(await owned(1, B)).toEqual([7, 9]);
  });

  it('reads the chain once while many requests wait, and serves them the previous reading', async () => {
    await owned(1, A);
    later(16);
    rpc.calls = 0;
    const answers = await Promise.all(Array.from({ length: 10 }, () => owned(1, A)));
    expect(answers.every((a) => a.join() === '0,7,2500')).toBe(true);
    expect(rpc.calls).toBeLessThan(8);
  });

  it('fails instead of listing nothing when a read fails for any reason other than "no such token"', async () => {
    chunkFails = true;
    await expect(owned(1, A)).rejects.toThrow();
    expect(store.has('booa:owners:v1:1')).toBe(false);
  });

  it('keeps its last good reading when a later read fails', async () => {
    await owned(1, A);
    later(16);
    chunkFails = true;
    await expect(owned(1, A)).resolves.toEqual([0, 7, 2500]);
    later(60);
    await expect(owned(1, A)).rejects.toThrow();
  });

  it('reads a holder of one token, or of token 0 alone, back as a list', async () => {
    owners = new Map([[0, A], [7, B]]);
    expect(await owned(1, A)).toEqual([0]);
    expect(await owned(1, B)).toEqual([7]);
    later(5);
    expect(await owned(1, A)).toEqual([0]);
    expect(await owned(1, B)).toEqual([7]);
  });

  it('does not store a reading that took longer than the refresh lock', async () => {
    await owned(1, A);
    const firstReadAt = store.get('booa:owners:v1:1:at');
    later(16);
    owners.set(7, B);
    msPerCall = 4_000;
    expect(await owned(1, B)).toEqual([7, 9]);
    expect(store.get('booa:owners:v1:1:at')).toBe(firstReadAt);
    expect((store.get('booa:owners:v1:1') as Record<string, string>)[B]).toBe('9');
  });

  it('gives up on a chain read that hangs, serving the previous reading or failing', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout'] });
    await owned(1, A);
    later(16);
    hang = true;
    const served = owned(1, A);
    await vi.advanceTimersByTimeAsync(8_000);
    await expect(served).resolves.toEqual([0, 7, 2500]);
    later(60);
    const failed = owned(1, A);
    failed.catch(() => {});
    await vi.advanceTimersByTimeAsync(8_000);
    await expect(failed).rejects.toThrow();
  });

  it('does not use a node that is behind the chain', async () => {
    headAgeS = 600;
    await expect(owned(1, A)).rejects.toThrow();
    expect(store.has('booa:owners:v1:1')).toBe(false);
  });

  it('fails when the refresh is held elsewhere and its reading is too old to serve', async () => {
    await owned(1, A);
    later(61);
    expires.delete('booa:owners:v1:1:lock');
    store.set('booa:owners:v1:1:lock', 1);
    await expect(owned(1, A)).rejects.toThrow();
  });

  it('keeps each chain apart', async () => {
    await owned(1, A);
    owners = new Map([[3, A]]);
    expect(await owned(360, A)).toEqual([3]);
    expect(await owned(1, A)).toEqual([0, 7, 2500]);
  });

  it('fails when Redis cannot be read', async () => {
    redisDown = true;
    await expect(owned(1, A)).rejects.toThrow();
  });

  it('answers a request with two Redis reads once the reading is fresh', async () => {
    await owned(1, A);
    ops.n = 0;
    await owned(1, B);
    expect(ops.n).toBe(2);
  });
});
