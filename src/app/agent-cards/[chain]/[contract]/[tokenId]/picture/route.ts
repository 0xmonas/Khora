import { NextRequest, NextResponse } from 'next/server';
import { PICTURES, cardParams } from '@/lib/agent-cards';
import { explorerPicture, loadAgentCard } from '@/lib/server/agent-card';
import { rejectUnknownParams } from '@/lib/server/query-params';

export const maxDuration = 15;

const FAILED = { 'Cache-Control': 'no-store' };

/**
 * GET /agent-cards/{chain}/{contract}/{tokenId}/picture
 *
 * The picture Adapterscan keeps for this agent, from our own address, so the card's page can draw it into
 * the file a visitor saves. The caller names an agent, never an address to fetch. The middleware has
 * already refused what cannot be a card and holds each visitor to a pace.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ chain: string; contract: string; tokenId: string }> }) {
  const bad = rejectUnknownParams(req.nextUrl.searchParams, []);
  if (bad) return bad;
  const p = await params;
  const ref = cardParams(p.chain, p.contract, p.tokenId);
  const loaded = ref && await loadAgentCard(ref);
  if (loaded === 'down') return NextResponse.json({ error: 'The agent explorer did not answer' }, { status: 503, headers: FAILED });
  const src = loaded?.card.image;
  if (!src?.startsWith(PICTURES)) return NextResponse.json({ error: 'No picture kept by the explorer' }, { status: 404 });
  const picture = await explorerPicture(src);
  if (!picture) return NextResponse.json({ error: 'The picture could not be read' }, { status: 502, headers: FAILED });
  return new NextResponse(new Uint8Array(picture.bytes), {
    headers: { 'Content-Type': picture.type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' },
  });
}
