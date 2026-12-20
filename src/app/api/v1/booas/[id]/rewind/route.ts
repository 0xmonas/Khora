import { NextRequest, NextResponse } from 'next/server';
import { getIP } from '@/lib/ratelimit';
import { rejectUnknownParams } from '@/lib/server/query-params';
import { isTokenId } from '@/lib/server/booa';
import { rewind } from '@/lib/server/rewind';

export const maxDuration = 30;

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const bad = rejectUnknownParams(req.nextUrl.searchParams, []);
  if (bad) return bad;
  const raw = (await params).id;
  const id = Number(raw);
  if (!/^(0|[1-9]\d{0,3})$/.test(raw) || !isTokenId(id)) return NextResponse.json({ error: 'Unknown BOOA' }, { status: 404 });

  try {
    const { steps, complete } = await rewind(id, getIP(req));
    return NextResponse.json(
      { id, complete, steps },
      { headers: { 'Cache-Control': complete ? 'public, s-maxage=120' : 'no-store' } },
    );
  } catch (e) {
    console.error('[rewind]', id, e instanceof Error ? e.message : e);
    return NextResponse.json({ error: 'Rewind unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
