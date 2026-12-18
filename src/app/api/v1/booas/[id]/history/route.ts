import { NextRequest, NextResponse } from 'next/server';
import { rejectUnknownParams } from '@/lib/server/query-params';
import { isTokenId } from '@/lib/server/booa';
import { artHistory } from '@/lib/server/art-history';

export const maxDuration = 30;

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const bad = rejectUnknownParams(req.nextUrl.searchParams, []);
  if (bad) return bad;
  const raw = (await params).id;
  const id = Number(raw);
  if (!/^(0|[1-9]\d{0,3})$/.test(raw) || !isTokenId(id)) return NextResponse.json({ error: 'Unknown BOOA' }, { status: 404 });

  try {
    const { changes, complete } = await artHistory(id);
    return NextResponse.json(
      { id, complete, changes },
      { headers: { 'Cache-Control': complete ? 'public, s-maxage=60, stale-while-revalidate=600' : 'no-store' } },
    );
  } catch {
    return NextResponse.json({ error: 'History unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
