import { NextRequest, NextResponse } from 'next/server';
import { parseAbi } from 'viem';
import { rejectUnknownParams } from '@/lib/server/query-params';
import { chainClient } from '@/lib/server/chain-clients';
import { mayRead } from '@/lib/server/open-reads';
import { getIP } from '@/lib/ratelimit-edge';
import { cardParams } from '@/lib/agent-cards';
import { tokenMetaFrom } from '@/lib/nft-token';

export const maxDuration = 15;

const ABI = parseAbi(['function tokenURI(uint256) view returns (string)', 'function name() view returns (string)']);

// GET /api/nft-token?chain=mainnet|base|robinhood&contract=…&tokenId=…
// One NFT's metadata as its contract returns it, for the AgentBind form. Only metadata written
// on chain is read; a token that points to a link gets `onchain: false` and nothing is fetched.
export async function GET(request: NextRequest) {
  const badParam = rejectUnknownParams(request.nextUrl.searchParams, ['chain', 'contract', 'tokenId']);
  if (badParam) return badParam;
  const q = request.nextUrl.searchParams;
  const ref = cardParams(q.get('chain') ?? '', q.get('contract') ?? '', q.get('tokenId') ?? '');
  if (!ref) return NextResponse.json({ error: 'Invalid chain, contract or tokenId' }, { status: 400 });
  const client = chainClient(ref.chain);
  if (!client) return NextResponse.json({ error: 'Chain reader not configured' }, { status: 500 });
  if (!(await mayRead(getIP(request), 2))) return NextResponse.json({ error: 'Too many chain reads today. Try again tomorrow.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });

  const address = ref.contract as `0x${string}`;
  const [uri, name] = await Promise.allSettled([
    client.readContract({ address, abi: ABI, functionName: 'tokenURI', args: [BigInt(ref.tokenId)] }),
    client.readContract({ address, abi: ABI, functionName: 'name' }),
  ]);
  if (uri.status === 'rejected') return NextResponse.json({ error: 'Could not read the token' }, { status: 502 });

  const collection = name.status === 'fulfilled' ? name.value.trim().slice(0, 200) : '';
  const meta = tokenMetaFrom(uri.value);
  return NextResponse.json(meta ? { onchain: true, collection, ...meta } : { onchain: false, collection }, {
    headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' },
  });
}
