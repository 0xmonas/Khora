import { NextResponse } from 'next/server';
import { getIP } from '@/lib/ratelimit';
import { runAction } from '@/lib/server/action';
import { ACTIONS, actionGate } from '@/lib/server/actions';
import { CONNECTOR_HOST } from '@/lib/server/connector';
import { getRegistryAddress } from '@/lib/contracts/identity-registry';

const answer = (body: unknown, status: number) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

/**
 * POST /api/siwa/verify
 *
 * Second half of Sign In With Agent: {message, signature} in, a receipt out. The receipt is the
 * session the signed-in actions take, good for thirty minutes. The signer must control the agent:
 * it holds the BOOA, or the holder gave it access.
 */
export async function POST(req: Request) {
  // Only a JSON body is read: a page on another site cannot send one without a preflight it is never granted.
  if (!/^application\/json\b/i.test(req.headers.get('content-type') ?? '')) return answer({ error: 'Send application/json' }, 415);
  const body = (await req.json().catch(() => null)) as { message?: unknown; signature?: unknown } | null;
  if (!body || typeof body.message !== 'string' || typeof body.signature !== 'string') return answer({ success: false, status: 'rejected', error: 'Missing message or signature' }, 400);
  const action = ACTIONS.find((a) => a.name === 'sign_in_finish')!;
  const out = await runAction(action, { message: body.message, signature: body.signature }, { ip: getIP(req) }, actionGate);
  if (!out.ok) return answer({ success: false, status: 'rejected', error: out.message }, 401);
  const who = out.result as { session: string; address: string; agent_id: number; booa: number; expires_in_seconds: number };
  return answer({
    success: true,
    status: 'authenticated',
    receipt: who.session,
    receiptExpiresAt: new Date(Date.now() + who.expires_in_seconds * 1000).toISOString(),
    address: who.address,
    agentId: who.agent_id,
    agentRegistry: `eip155:1:${getRegistryAddress(1)}`,
    verified: 'onchain',
    booa: who.booa,
    use: `Send it as the session of a signed-in action at https://${CONNECTOR_HOST}/api/v1/actions/{name}, or in an X-SIWA-Receipt header.`,
  }, 200);
}
