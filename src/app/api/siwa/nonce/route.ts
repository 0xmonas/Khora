import { NextResponse } from 'next/server';
import { getIP } from '@/lib/ratelimit';
import { runAction } from '@/lib/server/action';
import { ACTIONS, actionGate } from '@/lib/server/actions';

const answer = (body: unknown, status: number) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

/**
 * POST /api/siwa/nonce
 *
 * First half of Sign In With Agent, for the agent of an awake BOOA: {address, agentId, agentRegistry}
 * in, a nonce and the message to sign out. The same thing as the sign_in_start action, in SIWA's shape.
 */
export async function POST(req: Request) {
  // Only a JSON body is read: a page on another site cannot send one without a preflight it is never granted.
  if (!/^application\/json\b/i.test(req.headers.get('content-type') ?? '')) return answer({ error: 'Send application/json' }, 415);
  const body = (await req.json().catch(() => null)) as { address?: unknown; agentId?: unknown; agentRegistry?: unknown } | null;
  if (!body || typeof body.address !== 'string' || body.agentId === undefined) return answer({ error: 'Missing required fields' }, 400);
  const action = ACTIONS.find((a) => a.name === 'sign_in_start')!;
  const out = await runAction(action, { address: body.address, agent_id: Number(body.agentId) }, { ip: getIP(req) }, actionGate);
  if (!out.ok) return answer({ error: out.message }, 400);
  const issued = out.result as { agentRegistry: string };
  if (typeof body.agentRegistry === 'string' && body.agentRegistry.toLowerCase() !== issued.agentRegistry.toLowerCase()) {
    return answer({ error: `This site signs in agents of ${issued.agentRegistry} only.` }, 400);
  }
  return answer(issued, 200);
}
