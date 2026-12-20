import { NextRequest, NextResponse } from 'next/server';
import { rejectUnknownParams } from '@/lib/server/query-params';
import { ACTIONS, needsSignIn } from '@/lib/server/actions';

/**
 * GET /api/v1/actions
 *
 * Everything an agent can ask this site to do, with the JSON each action takes. Call one with
 * POST /api/v1/actions/{name}.
 */
export async function GET(req: NextRequest) {
  const bad = rejectUnknownParams(req.nextUrl.searchParams, []);
  if (bad) return bad;
  return NextResponse.json({
    call: 'POST /api/v1/actions/{name} with a JSON body of the action\'s input. The answer is {"ok":true,"result":…} or {"ok":false,"error":"…"}.',
    sign_in: 'Actions marked needs_sign_in take a `session` from sign_in_finish (or the same value in an X-SIWA-Receipt header).',
    actions: ACTIONS.map((a) => ({ name: a.name, title: a.title, description: a.description, needs_sign_in: needsSignIn(a), input: a.inputSchema })),
  }, { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } });
}
