import { GoogleGenAI, type GenerateContentParameters, type GenerateContentResponse } from '@google/genai';
import { getRedis } from '@/lib/server/redis';

let _ai: GoogleGenAI | null = null;

export function getAI(): GoogleGenAI {
  if (!_ai) {
    if (!process.env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY not configured');
    _ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  }
  return _ai;
}

// Micro-USD per token (input, output incl. thinking). A model missing here is refused,
// so an env override can never spend at an unknown price.
const PRICES: Record<string, [number, number]> = {
  'gemini-3.5-flash-lite': [0.3, 2.5],
};

type Period = 'day' | 'week' | 'month';

export class AiBudgetExceeded extends Error {
  constructor(public period: Period) {
    super(`AI budget for this ${period} is used up`);
  }
}

function budgetKeys(now = new Date()): { period: Period; key: string; capMicro: number; ttl: number }[] {
  const day = now.toISOString().slice(0, 10);
  const monday = new Date(now);
  monday.setUTCDate(now.getUTCDate() - ((now.getUTCDay() + 6) % 7));
  const usd = (name: string, fallback: number) => Math.round(Number(process.env[name] ?? fallback) * 1_000_000);
  return [
    { period: 'day', key: `ai:spend:d:${day}`, capMicro: usd('AI_BUDGET_DAILY_USD', 10), ttl: 2 * 86400 },
    { period: 'week', key: `ai:spend:w:${monday.toISOString().slice(0, 10)}`, capMicro: usd('AI_BUDGET_WEEKLY_USD', 20), ttl: 8 * 86400 },
    { period: 'month', key: `ai:spend:m:${day.slice(0, 7)}`, capMicro: usd('AI_BUDGET_MONTHLY_USD', 50), ttl: 32 * 86400 },
  ];
}

async function addSpend(keys: ReturnType<typeof budgetKeys>, micro: number): Promise<number[]> {
  const p = getRedis().pipeline();
  for (const k of keys) p.incrby(k.key, micro).expire(k.key, k.ttl);
  const res = await p.exec();
  return keys.map((_, i) => Number(res[i * 2]));
}

// Site-key calls reserve their worst case first (increment, then check, roll back if
// over), so parallel requests can never pass a cap; the real cost is settled after.
// BYOK calls are billed to the user and skip the budget.
export async function generate(params: GenerateContentParameters, userApiKey?: string): Promise<GenerateContentResponse> {
  if (userApiKey) return new GoogleGenAI({ apiKey: userApiKey }).models.generateContent(params);

  const price = PRICES[params.model];
  if (!price) throw new Error(`No price for model ${params.model}; refusing to spend`);
  const [inPrice, outPrice] = price;
  const inputChars = JSON.stringify([params.contents, params.config?.systemInstruction, params.config?.tools]).length;
  const reserve = Math.ceil((inputChars / 3) * inPrice + (params.config?.maxOutputTokens ?? 8192) * outPrice);

  const keys = budgetKeys();
  const totals = await addSpend(keys, reserve);
  const over = keys.find((k, i) => totals[i] > k.capMicro);
  if (over) {
    await addSpend(keys, -reserve);
    throw new AiBudgetExceeded(over.period);
  }

  let response: GenerateContentResponse;
  try {
    response = await getAI().models.generateContent(params);
  } catch (err) {
    await addSpend(keys, -reserve).catch(() => {});
    throw err;
  }
  const u = response.usageMetadata;
  if (u?.promptTokenCount !== undefined) {
    const actual = Math.ceil(u.promptTokenCount * inPrice + ((u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0)) * outPrice);
    await addSpend(keys, actual - reserve).catch(() => {});
  }
  return response;
}
