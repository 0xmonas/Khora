import { NextRequest, NextResponse } from 'next/server';
import { rejectUnknownParams } from '@/lib/server/query-params';
import { isTokenId } from '@/lib/server/booa';
import { listAgentRecords } from '@/lib/server/agent-records';

export const maxDuration = 30;

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const bad = rejectUnknownParams(req.nextUrl.searchParams, []);
  if (bad) return bad;
  const raw = (await params).id;
  const id = Number(raw);
  if (!/^(0|[1-9]\d{0,3})$/.test(raw) || !isTokenId(id)) return NextResponse.json({ error: 'Unknown BOOA' }, { status: 404 });

  try {
    const records = await listAgentRecords(id);
    const whole = records.complete && records.unchecked.length === 0;
    return NextResponse.json(records, {
      headers: { 'Cache-Control': whole ? 'public, s-maxage=60, stale-while-revalidate=300' : 'no-store' },
    });
  } catch {
    return NextResponse.json({ error: 'Agent records unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
