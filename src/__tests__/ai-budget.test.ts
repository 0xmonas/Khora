import { describe, it, expect, vi, beforeEach } from 'vitest';

const store = new Map<string, number>();
const incrby = (k: string, n: number) => { const v = (store.get(k) ?? 0) + n; store.set(k, v); return v; };
vi.mock('@/lib/server/redis', () => ({
  getRedis: () => ({
    pipeline: () => {
      const ops: (() => unknown)[] = [];
      const p = {
        incrby: (k: string, n: number) => { ops.push(() => incrby(k, n)); return p; },
        expire: () => { ops.push(() => 1); return p; },
        exec: async () => ops.map((op) => op()),
      };
      return p;
    },
  }),
}));

const ctor = vi.fn();
const generateContent = vi.fn();
vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    models = { generateContent };
    constructor(opts: { apiKey: string }) { ctor(opts.apiKey); }
  },
}));

const MODEL = 'gemini-3.5-flash-lite';
const usage = { promptTokenCount: 1000, candidatesTokenCount: 200, thoughtsTokenCount: 100 };
const spent = () => [...store.entries()].filter(([k]) => k.startsWith('ai:spend:'));

describe('AI budget', () => {
  beforeEach(() => {
    vi.resetModules();
    store.clear();
    ctor.mockClear();
    generateContent.mockReset();
    vi.unstubAllEnvs();
    vi.stubEnv('GEMINI_API_KEY', 'site');
  });

  it('charges the real cost of a call to the day, week and month', async () => {
    generateContent.mockResolvedValue({ text: 'ok', usageMetadata: usage });
    const { generate } = await import('@/lib/server/gemini');
    await generate({ model: MODEL, contents: 'hi', config: { maxOutputTokens: 500 } }, { tool: 'booask' });
    // 1000 * 0.30 + 300 * 2.50 = 1050 micro-USD, on the site and on the tool
    expect(spent().map(([, v]) => v)).toEqual([1050, 1050, 1050, 1050, 1050, 1050]);
    expect(spent().map(([k]) => k.split(':').slice(2, 4).join(':')).sort()).toEqual(
      ['booask:d', 'booask:m', 'booask:w', 'site:d', 'site:m', 'site:w'],
    );
  });

  it('prices image tokens and thinking tokens of the image model separately', async () => {
    generateContent.mockResolvedValue({ usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 1120, thoughtsTokenCount: 6000 } });
    const { generate } = await import('@/lib/server/gemini');
    await generate({ model: 'gemini-nano-banana-3', contents: 'draw' }, { tool: 'paint' });
    // 1000 * 1.5 + 1120 * 30 + 6000 * 7.5 = 80,100 micro-USD
    expect(spent().map(([, v]) => v)).toEqual([80100, 80100, 80100, 80100, 80100, 80100]);
  });

  it('refuses before calling the model when the daily cap would be passed', async () => {
    vi.stubEnv('AI_BUDGET_DAILY_USD', '0.001');
    const { generate, AiBudgetExceeded } = await import('@/lib/server/gemini');
    const err = await generate({ model: MODEL, contents: 'hi', config: { maxOutputTokens: 500 } }, { tool: 'booask' }).catch((e) => e);
    expect(err).toBeInstanceOf(AiBudgetExceeded);
    expect(err.period).toBe('day');
    expect(generateContent).not.toHaveBeenCalled();
    expect(spent().every(([, v]) => v === 0)).toBe(true);
  });

  it('names the weekly and monthly caps when those are the ones reached', async () => {
    vi.stubEnv('AI_BUDGET_MONTHLY_USD', '0.001');
    const { generate } = await import('@/lib/server/gemini');
    const err = await generate({ model: MODEL, contents: 'hi', config: { maxOutputTokens: 500 } }, { tool: 'booask' }).catch((e) => e);
    expect(err.period).toBe('month');
  });

  it('lets only one of two parallel calls through when only one fits', async () => {
    vi.stubEnv('AI_BUDGET_DAILY_USD', '0.002');
    generateContent.mockResolvedValue({ text: 'ok', usageMetadata: usage });
    const { generate } = await import('@/lib/server/gemini');
    const req = { model: MODEL, contents: 'x'.repeat(300), config: { maxOutputTokens: 500 } };
    const results = await Promise.allSettled([generate(req, { tool: 'booask' }), generate(req, { tool: 'booask' })]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(generateContent).toHaveBeenCalledTimes(1);
  });

  it('stops a tool at its own cap while the site budget still has room', async () => {
    vi.stubEnv('AI_BUDGET_BOOASK_DAILY_USD', '0.001');
    const { generate } = await import('@/lib/server/gemini');
    const err = await generate({ model: MODEL, contents: 'hi', config: { maxOutputTokens: 500 } }, { tool: 'booask' }).catch((e) => e);
    expect([err.scope, err.period]).toEqual(['booask', 'day']);
    expect(generateContent).not.toHaveBeenCalled();
    generateContent.mockResolvedValue({ text: 'ok', usageMetadata: usage });
    await generate({ model: MODEL, contents: 'hi', config: { maxOutputTokens: 500 } }, { tool: 'chat' });
    expect(generateContent).toHaveBeenCalledTimes(1);
  });

  it('never lets a tool cap sit above the site cap', async () => {
    vi.stubEnv('AI_BUDGET_DAILY_USD', '0.001');
    vi.stubEnv('AI_BUDGET_CHAT_DAILY_USD', '100');
    const { generate } = await import('@/lib/server/gemini');
    const err = await generate({ model: MODEL, contents: 'hi', config: { maxOutputTokens: 500 } }, { tool: 'chat' }).catch((e) => e);
    expect(err.period).toBe('day');
    expect(generateContent).not.toHaveBeenCalled();
  });

  it('releases the reservation when the model call fails', async () => {
    generateContent.mockRejectedValue(Object.assign(new Error('quota'), { status: 429 }));
    const { generate } = await import('@/lib/server/gemini');
    await expect(generate({ model: MODEL, contents: 'hi', config: { maxOutputTokens: 500 } }, { tool: 'booask' })).rejects.toThrow('quota');
    expect(spent().every(([, v]) => v === 0)).toBe(true);
  });

  it('keeps the reservation when the response has no usage to settle with', async () => {
    generateContent.mockResolvedValue({ text: 'ok' });
    const { generate } = await import('@/lib/server/gemini');
    await generate({ model: MODEL, contents: 'hi', config: { maxOutputTokens: 500 } }, { tool: 'booask' });
    expect(spent().every(([, v]) => v > 0)).toBe(true);
  });

  it('refuses a model with no known price', async () => {
    const { generate } = await import('@/lib/server/gemini');
    await expect(generate({ model: 'gemini-4-carbon', contents: 'hi', config: { maxOutputTokens: 500 } }, { tool: 'booask' })).rejects.toThrow(/price/);
    expect(generateContent).not.toHaveBeenCalled();
  });

  it('does not count calls made with the user\'s own key', async () => {
    generateContent.mockResolvedValue({ text: 'ok', usageMetadata: usage });
    const { generate } = await import('@/lib/server/gemini');
    await generate({ model: MODEL, contents: 'hi', config: { maxOutputTokens: 500 } }, { tool: 'booask', userApiKey: 'AQ.user-key' });
    expect(ctor).toHaveBeenCalledWith('AQ.user-key');
    expect(spent()).toHaveLength(0);
  });
});
