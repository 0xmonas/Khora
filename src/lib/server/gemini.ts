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

// Micro-USD per token (input, output, thinking). A model missing here is refused,
// so an env override can never spend at an unknown price.
const PRICES: Record<string, [number, number, number]> = {
  'gemini-3.5-flash-lite': [0.3, 2.5, 2.5],
  'gemini-nano-banana-3': [1.5, 30, 7.5],
};

type Period = 'day' | 'week' | 'month';
export type AiTool = 'chat' | 'lore' | 'booask' | 'paint';

export class AiBudgetExceeded extends Error {
  constructor(public period: Period, public scope: 'site' | AiTool) {
    super(`AI budget for this ${period} is used up`);
  }
}

// The site cap covers every tool together; each tool also has its own cap, which defaults
// to the site cap and can only be set lower (AI_BUDGET_<TOOL>_<PERIOD>_USD).
function budgetKeys(tool: AiTool, now = new Date()) {
  const day = now.toISOString().slice(0, 10);
  const monday = new Date(now);
  monday.setUTCDate(now.getUTCDate() - ((now.getUTCDay() + 6) % 7));
  const usd = (name: string, fallback: number) => Math.round(Number(process.env[name] ?? fallback) * 1_000_000);
  const periods = [
    { period: 'day' as const, env: 'DAILY', usd: 10, stamp: day, ttl: 2 * 86400 },
    { period: 'week' as const, env: 'WEEKLY', usd: 20, stamp: monday.toISOString().slice(0, 10), ttl: 8 * 86400 },
    { period: 'month' as const, env: 'MONTHLY', usd: 50, stamp: day.slice(0, 7), ttl: 32 * 86400 },
  ];
  return periods.flatMap((p) => {
    const siteCap = usd(`AI_BUDGET_${p.env}_USD`, p.usd);
    return [
      { period: p.period, scope: 'site' as const, key: `ai:spend:site:${p.period[0]}:${p.stamp}`, capMicro: siteCap, ttl: p.ttl },
      {
        period: p.period,
        scope: tool,
        key: `ai:spend:${tool}:${p.period[0]}:${p.stamp}`,
        capMicro: Math.min(siteCap, usd(`AI_BUDGET_${tool.toUpperCase()}_${p.env}_USD`, siteCap / 1_000_000)),
        ttl: p.ttl,
      },
    ];
  });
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
export async function generate(
  params: GenerateContentParameters,
  { tool, userApiKey }: { tool: AiTool; userApiKey?: string },
): Promise<GenerateContentResponse> {
  if (userApiKey) return new GoogleGenAI({ apiKey: userApiKey }).models.generateContent(params);

  const price = PRICES[params.model];
  if (!price) throw new Error(`No price for model ${params.model}; refusing to spend`);
  const [inPrice, outPrice, thinkPrice] = price;
  const inputChars = JSON.stringify([params.contents, params.config?.systemInstruction, params.config?.tools]).length;
  const reserve = Math.ceil((inputChars / 3) * inPrice + (params.config?.maxOutputTokens ?? 8192) * outPrice);

  const keys = budgetKeys(tool);
  const totals = await addSpend(keys, reserve);
  const over = keys.find((k, i) => totals[i] > k.capMicro);
  if (over) {
    await addSpend(keys, -reserve);
    throw new AiBudgetExceeded(over.period, over.scope);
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
    const actual = Math.ceil(u.promptTokenCount * inPrice + (u.candidatesTokenCount ?? 0) * outPrice + (u.thoughtsTokenCount ?? 0) * thinkPrice);
    await addSpend(keys, actual - reserve).catch(() => {});
  }
  return response;
}
