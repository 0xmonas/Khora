import { getRedis } from '@/lib/server/redis';

const PREFIX = 'paint-ai:metrics';
const TTL = 90 * 86400;
const FAILURES = 'paint-ai:failures';
const FAILURES_KEPT = 200;

export type PaintAiOutcome = 'ok' | 'empty_refunded' | 'no_image' | 'budget' | 'key_refused' | 'key_quota' | 'free_used' | 'free_limit' | 'denied' | 'error';

export interface PaintAiEvent {
  tokenId: number;
  mode: 'free' | 'byok';
  outcome: PaintAiOutcome;
  reason?: string;
  ms: { check?: number; chain?: number; model?: number; settle?: number; total: number };
  changed?: number;
  dropped?: number;
  bgChanged?: boolean;
  tokens?: { input: number; output: number; thoughts: number };
}

export async function recordPaintAi(e: PaintAiEvent): Promise<void> {
  console.info('paint-ai', JSON.stringify(e));
  try {
    const key = `${PREFIX}:${new Date().toISOString().slice(0, 10)}`;
    const p = getRedis().pipeline();
    p.hincrby(key, 'requests', 1);
    p.hincrby(key, `mode:${e.mode}`, 1);
    p.hincrby(key, `outcome:${e.outcome}`, 1);
    p.hincrby(key, 'ms_total', Math.round(e.ms.total));
    if (e.ms.model !== undefined) {
      p.hincrby(key, 'model_calls', 1);
      p.hincrby(key, 'ms_model', Math.round(e.ms.model));
    }
    if (e.changed) p.hincrby(key, 'px', e.changed);
    if (e.tokens && e.mode === 'free') {
      p.hincrby(key, 'tokens_in', e.tokens.input);
      p.hincrby(key, 'tokens_out', e.tokens.output);
      p.hincrby(key, 'tokens_thoughts', e.tokens.thoughts);
    }
    p.expire(key, TTL);
    if (e.outcome !== 'ok') {
      p.lpush(FAILURES, JSON.stringify({ at: new Date().toISOString(), tokenId: e.tokenId, mode: e.mode, outcome: e.outcome, reason: e.reason }));
      p.ltrim(FAILURES, 0, FAILURES_KEPT - 1);
      p.expire(FAILURES, TTL);
    }
    await p.exec();
  } catch {}
}

export async function paintAiDay(day: string): Promise<Record<string, number>> {
  const raw = await getRedis().hgetall<Record<string, number | string>>(`${PREFIX}:${day}`);
  return Object.fromEntries(Object.entries(raw ?? {}).map(([k, v]) => [k, Number(v)]));
}

export type PaintAiFailure = Pick<PaintAiEvent, 'tokenId' | 'mode' | 'outcome' | 'reason'> & { at: string };

export async function paintAiFailures(): Promise<PaintAiFailure[]> {
  return getRedis().lrange<PaintAiFailure>(FAILURES, 0, -1);
}
