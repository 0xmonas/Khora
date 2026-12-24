import { NextRequest, NextResponse } from 'next/server';
import { parseAbi } from 'viem';
import { rejectUnknownParams } from '@/lib/server/query-params';
import { chainClient } from '@/lib/server/chain-clients';
import { mayRead } from '@/lib/server/open-reads';
import { getIP } from '@/lib/ratelimit-edge';
import { liveImage } from '@/lib/agent-persona';
import { cardParams } from '@/lib/agent-cards';
import { dataImage } from '@/lib/nft-token';

export const maxDuration = 15;

const ABI = parseAbi(['function tokenURI(uint256) view returns (string)']);

// GET /api/nft-image?chain=mainnet|base|robinhood&contract=…&tokenId=…
// The picture an NFT carries in metadata written on chain, for AgentBind's tiles. The bytes are
// someone else's: an SVG is served so that, opened on its own, it can run nothing.
export async function GET(request: NextRequest) {
  const badParam = rejectUnknownParams(request.nextUrl.searchParams, ['chain', 'contract', 'tokenId']);
  if (badParam) return badParam;
  const q = request.nextUrl.searchParams;
  const ref = cardParams(q.get('chain') ?? '', q.get('contract') ?? '', q.get('tokenId') ?? '');
  if (!ref) return NextResponse.json({ error: 'Invalid chain, contract or tokenId' }, { status: 400 });
  const client = chainClient(ref.chain);
  if (!client) return NextResponse.json({ error: 'Chain reader not configured' }, { status: 500 });
  if (!(await mayRead(getIP(request)))) return NextResponse.json({ error: 'Too many chain reads today. Try again tomorrow.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });

  const uri = await client.readContract({ address: ref.contract as `0x${string}`, abi: ABI, functionName: 'tokenURI', args: [BigInt(ref.tokenId)] }).catch(() => null);
  if (uri === null) return NextResponse.json({ error: 'Could not read the token' }, { status: 502 });
  const image = dataImage(liveImage(uri) ?? '');
  if (!image) return NextResponse.json({ error: 'No picture written on chain' }, { status: 404, headers: { 'Cache-Control': 'public, s-maxage=60' } });

  return new NextResponse(new Uint8Array(image.bytes), {
    headers: {
      'Content-Type': image.type,
      'Content-Security-Policy': "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox",
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'public, max-age=300, s-maxage=300, stale-while-revalidate=3600',
    },
  });
}
