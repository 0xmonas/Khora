import { describe, it, expect, vi, beforeEach } from 'vitest';

const ctor = vi.fn();
vi.mock('@google/genai', () => ({
  GoogleGenAI: class { constructor(opts: unknown) { ctor(opts); } },
}));

describe('wiki Gemini client', () => {
  beforeEach(() => {
    vi.resetModules();
    ctor.mockClear();
    vi.unstubAllEnvs();
  });

  it('uses GEMINI_API_KEY even when Google Cloud variables are set', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'k');
    vi.stubEnv('GOOGLE_CLOUD_PROJECT', 'p');
    vi.stubEnv('GOOGLE_SERVICE_ACCOUNT_KEY', Buffer.from('{"type":"service_account"}').toString('base64'));
    vi.stubEnv('GOOGLE_APPLICATION_CREDENTIALS', '/x.json');
    const { getAI } = await import('@/lib/server/gemini');
    getAI();
    expect(ctor).toHaveBeenCalledWith({ apiKey: 'k' });
  });

  it('throws without GEMINI_API_KEY', async () => {
    vi.stubEnv('GEMINI_API_KEY', '');
    vi.stubEnv('GOOGLE_CLOUD_PROJECT', 'p');
    vi.stubEnv('GOOGLE_APPLICATION_CREDENTIALS', '/x.json');
    const { getAI } = await import('@/lib/server/gemini');
    expect(() => getAI()).toThrow('GEMINI_API_KEY');
    expect(ctor).not.toHaveBeenCalled();
  });
});
