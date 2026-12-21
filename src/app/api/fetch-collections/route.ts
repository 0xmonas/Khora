import { NextRequest, NextResponse } from 'next/server';
import { IDENTITY_REGISTRY_MAINNET, IDENTITY_REGISTRY_TESTNET } from '@/lib/contracts/identity-registry';
import { rejectUnknownParams } from '@/lib/server/query-params';
import { CHAIN_TO_NETWORK, CHAIN_IDS } from '@/lib/server/nft-networks';

export const maxDuration = 30;

const ALCHEMY_API_KEY = process.env.ALCHEMY_API_KEY || '';

// ERC-8004 Identity Registry contracts — these are ERC-721 but should not appear as "NFTs"
const FILTERED_CONTRACTS = new Set(
  [IDENTITY_REGISTRY_MAINNET, IDENTITY_REGISTRY_TESTNET].map(a => a.toLowerCase())
);

export interface CollectionItem {
  contractAddress: string;
  name: string;
  image: string;
  tokenType: 'ERC721' | 'ERC1155';
  count: number;
  chain: string;
  chainId: number;
}

// GET /api/fetch-collections?address=…&chain=…[&pageKey=…]
// The NFT collections a wallet holds on one chain, one provider page per request.
export async function GET(request: NextRequest) {
  const badParam = rejectUnknownParams(request.nextUrl.searchParams, ['address', 'chain', 'pageKey']);
  if (badParam) return badParam;

  const address = request.nextUrl.searchParams.get('address');
  const chain = request.nextUrl.searchParams.get('chain') || 'ethereum';
  const pageKey = request.nextUrl.searchParams.get('pageKey') || undefined;

  if (!address || !/^0x[a-fA-F0-9]{40}$/.test(address)) {
    return NextResponse.json({ error: 'Invalid address' }, { status: 400 });
  }
  const network = CHAIN_TO_NETWORK[chain];
  if (!network) {
    return NextResponse.json({ error: `Unsupported chain: ${chain}` }, { status: 400 });
  }
  if (!ALCHEMY_API_KEY) {
    return NextResponse.json({ error: 'Alchemy API key not configured' }, { status: 500 });
  }

  try {
    const url = new URL(`https://${network}.g.alchemy.com/nft/v3/${ALCHEMY_API_KEY}/getContractsForOwner`);
    url.searchParams.set('owner', address);
    url.searchParams.set('withMetadata', 'true');
    url.searchParams.set('pageSize', '100');
    if (pageKey) url.searchParams.set('pageKey', pageKey);

    const res = await fetch(url.toString(), {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      console.error('fetch-collections upstream error:', res.status, await res.text().catch(() => ''));
      return NextResponse.json({ error: 'Failed to fetch collections from provider' }, { status: 502 });
    }
    const data = await res.json();
    const chainId = CHAIN_IDS[chain] || 0;

    const listed: (CollectionItem & { spam: boolean })[] = ((data.contracts || []) as Record<string, unknown>[])
      .filter((c) => typeof c.address === 'string' && !FILTERED_CONTRACTS.has((c.address as string).toLowerCase()))
      .map((c) => {
        const contractAddress = c.address as string;
        const image = (c.image as Record<string, unknown>) || {};
        const openSea = (c.openSeaMetadata as Record<string, unknown>) || {};
        return {
          contractAddress,
          name: (c.name as string) || (openSea.collectionName as string) || (c.symbol as string) || `${contractAddress.slice(0, 6)}...${contractAddress.slice(-4)}`,
          image: (image.thumbnailUrl as string) || (image.cachedUrl as string) || (image.pngUrl as string) || (image.originalUrl as string) || (openSea.imageUrl !== 'null' && (openSea.imageUrl as string)) || '',
          tokenType: (c.tokenType === 'ERC1155' ? 'ERC1155' : 'ERC721') as 'ERC721' | 'ERC1155',
          count: Number(c.numDistinctTokensOwned) || 0,
          chain,
          chainId,
          spam: c.isSpam === true,
        };
      });
    // The provider's spam flag is a hint, not a verdict: flagged collections go last, they are not hidden.
    const collections: CollectionItem[] = [...listed.filter((c) => !c.spam), ...listed.filter((c) => c.spam)]
      .map(({ spam: _spam, ...c }) => c);

    return NextResponse.json({ collections, pageKey: data.pageKey || null }, {
      headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120' },
    });
  } catch (err) {
    console.error('fetch-collections error:', err);
    return NextResponse.json({ error: 'Failed to fetch collections' }, { status: 500 });
  }
}
