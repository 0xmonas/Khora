import { NextResponse } from 'next/server';
import { getIP } from '@/lib/ratelimit';
import { runAction } from '@/lib/server/action';
import { ACTIONS, actionGate, needsSignIn } from '@/lib/server/actions';

export const maxDuration = 30;

const MAX_BODY = 131_072;
const answer = (body: unknown, status: number) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

/**
 * POST /api/v1/actions/{name}
 *
 * Runs one action with the JSON body as its input: a read, or an unsigned transaction prepared and
 * tried on chain first. Nothing is signed or sent here.
 */
export async function POST(req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const action = ACTIONS.find((a) => a.name === name);
  if (!action) return answer({ ok: false, error: 'No such action. GET /api/v1/actions lists them.' }, 404);
  if (!/^application\/json\b/i.test(req.headers.get('content-type') ?? '')) return answer({ ok: false, error: 'Send application/json.' }, 415);
  const text = await req.text();
  if (text.length > MAX_BODY) return answer({ ok: false, error: 'The body is too large.' }, 413);
  let args: unknown;
  try { args = text ? JSON.parse(text) : {}; } catch { return answer({ ok: false, error: 'The body is not JSON.' }, 400); }
  const receipt = req.headers.get('x-siwa-receipt');
  if (receipt && needsSignIn(action) && typeof args === 'object' && args !== null && !Array.isArray(args) && !('session' in args)) {
    args = { ...args, session: receipt };
  }
  const out = await runAction(action, args, { ip: getIP(req) }, actionGate);
  return out.ok ? answer({ ok: true, result: out.result }, 200) : answer({ ok: false, error: out.message }, 422);
}
