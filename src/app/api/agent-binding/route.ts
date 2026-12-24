import { NextRequest, NextResponse } from 'next/server';
import { BaseError, ContractFunctionRevertedError, parseAbi } from 'viem';
import { rejectUnknownParams } from '@/lib/server/query-params';
import { CARD_CHAINS, type CardChain } from '@/lib/agent-cards';
import { getAdapterAddress } from '@/lib/contracts/booa-adapter';
import { chainClient } from '@/lib/server/chain-clients';
import { mayRead } from '@/lib/server/open-reads';
import { getIP } from '@/lib/ratelimit-edge';

export const maxDuration = 10;

const BINDING_OF = parseAbi(['function bindingOf(uint256 agentId) view returns ((uint8 standard, address tokenContract, uint256 tokenId) binding)']);

// GET /api/agent-binding?chain=mainnet|base|robinhood&agentId=…
// Which NFT an agent is bound to, read from the adapter itself: a card page asks this for an agent bound a
// moment ago, before the explorer has read it. A binding never changes, so the answer is kept a day.
export async function GET(request: NextRequest) {
  const badParam = rejectUnknownParams(request.nextUrl.searchParams, ['chain', 'agentId']);
  if (badParam) return badParam;
  const chain = request.nextUrl.searchParams.get('chain') ?? '';
  const raw = request.nextUrl.searchParams.get('agentId') ?? '';
  if (!Object.hasOwn(CARD_CHAINS, chain) || !/^\d{1,18}$/.test(raw)) return NextResponse.json({ error: 'Invalid chain or agentId' }, { status: 400 });
  const adapter = getAdapterAddress(CARD_CHAINS[chain as CardChain].id);
  const client = chainClient(chain as CardChain);
  if (!adapter || !client) return NextResponse.json({ error: 'Not readable on this chain' }, { status: 404 });
  if (!(await mayRead(getIP(request)))) return NextResponse.json({ error: 'Too many chain reads today. Try again tomorrow.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  const unbound = () => NextResponse.json({ error: 'No binding for this agent' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  try {
    const b = await client.readContract({ address: adapter, abi: BINDING_OF, functionName: 'bindingOf', args: [BigInt(raw)] });
    if (/^0x0{40}$/.test(b.tokenContract)) return unbound();
    return NextResponse.json({ chain, agentId: Number(raw), contract: b.tokenContract.toLowerCase(), tokenId: b.tokenId.toString() },
      { headers: { 'Cache-Control': 'public, s-maxage=86400' } });
  } catch (e) {
    if (e instanceof BaseError && e.walk((x) => x instanceof ContractFunctionRevertedError)) return unbound();
    // An error from the chain is never passed on: its text carries the node's key
    return NextResponse.json({ error: 'Could not read the chain' }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
  }
}
