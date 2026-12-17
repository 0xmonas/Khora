import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const storage = new Map<string, string>();
const fakeStorage = {
  getItem: (k: string) => storage.get(k) ?? null,
  setItem: (k: string, v: string) => { storage.set(k, v); },
};

async function fresh() {
  vi.resetModules();
  return import('@/lib/awakened-here');
}

describe('BOOAs awakened in this browser session', () => {
  beforeEach(() => {
    storage.clear();
    vi.stubGlobal('sessionStorage', fakeStorage);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-16T12:00:00Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('keeps a confirmed awakening across a reload, with its agent', async () => {
    (await fresh()).rememberAwakening('7', 5600);
    vi.setSystemTime(new Date('2026-12-16T20:00:00Z'));
    expect((await fresh()).awakenedHere()).toEqual({ '7': 5600 });
  });

  it('hides a BOOA from the moment its transaction is sent, across a reload', async () => {
    (await fresh()).rememberAwakening('7');
    expect((await fresh()).awakenedHere()).toEqual({ '7': 0 });
  });

  it('offers a BOOA again when its transaction never confirmed', async () => {
    (await fresh()).rememberAwakening('7');
    vi.setSystemTime(new Date('2026-12-16T12:16:00Z'));
    expect((await fresh()).awakenedHere()).toEqual({});
  });

  it('offers a BOOA again when its transaction failed', async () => {
    const here = await fresh();
    here.rememberAwakening('7');
    here.forgetAwakening('7');
    expect(here.awakenedHere()).toEqual({});
    expect((await fresh()).awakenedHere()).toEqual({});
  });

  it('ignores stored junk', async () => {
    for (const junk of ['not json', '[null]', '[""]', '{"x":{"agentId":1,"at":1}}', '{"5":{"agentId":"a","at":1}}', '{"5":null}', '{"5":{"agentId":-1,"at":1}}']) {
      storage.set('booa:awakened-here', junk);
      expect((await fresh()).awakenedHere(), junk).toEqual({});
    }
  });

  it('still remembers within the page when storage is unavailable', async () => {
    vi.stubGlobal('sessionStorage', { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } });
    const here = await fresh();
    here.rememberAwakening('7', 5600);
    expect(here.awakenedHere()).toEqual({ '7': 5600 });
  });
});

describe('awakenedOnChain', () => {
  const noWait = async () => {};
  let answers: (number | Record<string, unknown>)[] = [];
  const fetchMock = vi.fn(async () => {
    const next = answers.length > 1 ? answers.shift()! : answers[0];
    if (typeof next === 'number') return new Response('{}', { status: next });
    return new Response(JSON.stringify(next), { status: 200 });
  });

  beforeEach(() => {
    fetchMock.mockClear();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns the agent of an awakened BOOA', async () => {
    answers = [{ awakened: true, agentId: 56996 }];
    expect(await (await fresh()).awakenedOnChain('315', { sleep: noWait })).toBe(56996);
  });

  it('returns null for a BOOA that is not awakened', async () => {
    answers = [{ awakened: false, agentId: null }];
    expect(await (await fresh()).awakenedOnChain('7', { sleep: noWait })).toBeNull();
  });

  it('waits while the server is still checking', async () => {
    answers = [202, 202, 503, { awakened: false, agentId: null }];
    expect(await (await fresh()).awakenedOnChain('7', { sleep: noWait })).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('gives up with an error, never with "not awakened", when no answer comes', async () => {
    answers = [202];
    await expect((await fresh()).awakenedOnChain('7', { tries: 4, sleep: noWait })).rejects.toThrow();
    answers = [{ unexpected: true }];
    await expect((await fresh()).awakenedOnChain('7', { tries: 2, sleep: noWait })).rejects.toThrow();
  });
});
