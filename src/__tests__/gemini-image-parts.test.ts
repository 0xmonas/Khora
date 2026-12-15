import { describe, it, expect, vi } from 'vitest';

const generateContent = vi.fn();
vi.mock('@google/genai', () => ({
  GoogleGenAI: class { models = { generateContent }; },
  Modality: { IMAGE: 'IMAGE' },
}));

const JPEG = '/9j/4AAQSkZJRg';
generateContent.mockResolvedValue({
  candidates: [{ content: { parts: [{ text: 'thinking about the shark', thought: true }, { inlineData: { data: JPEG, mimeType: 'image/jpeg' } }] } }],
});

describe('Gemini image responses', () => {
  it('Pixel Forge takes the image part and keeps its type', async () => {
    const { generatePixelAsset } = await import('@/lib/pixel-forge/gemini-service');
    const url = await generatePixelAsset('key', 'shark', 32, 32, []);
    expect(url).toBe(`data:image/jpeg;base64,${JPEG}`);
    expect(generateContent.mock.calls[0][0].model).toBe('gemini-nano-banana-3');
  });

  it('Spriteworks takes the image part', async () => {
    const { generateExtendedBodyGemini } = await import('@/lib/spriteworks/gemini');
    expect(await generateExtendedBodyGemini({ apiKey: 'key', prompt: 'p', bustBase64: 'x' })).toBe(JPEG);
  });
});
