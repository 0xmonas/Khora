import { NextRequest, NextResponse } from 'next/server';
import { getAddress } from 'viem';
import { IDENTITY_REGISTRY_MAINNET, IDENTITY_REGISTRY_TESTNET } from '@/lib/contracts/identity-registry';
import { rejectUnknownParams } from '@/lib/server/query-params';
import { isBooaContract } from '@/lib/contracts/booa-v2';
import { BOOA_ETH_ADDRESS, getShapeBooaAddress } from '@/lib/contracts/booa-eth';
import { ownedBooas, type OwnershipChain } from '@/lib/server/ownership';
import { CHAIN_TO_NETWORK, CHAIN_IDS } from '@/lib/server/nft-networks';
import { listImage, tileImage } from '@/lib/nft-token';

export const maxDuration = 30;

const ALCHEMY_API_KEY = process.env.ALCHEMY_API_KEY || '';

// ERC-8004 Identity Registry contracts — these are ERC-721 but should not appear as "NFTs"
const FILTERED_CONTRACTS = new Set(
  [IDENTITY_REGISTRY_MAINNET, IDENTITY_REGISTRY_TESTNET].map(a => a.toLowerCase())
);

export interface NFTItem {
  contractAddress: string;
  tokenId: string;
  name: string;
  description: string;
  image: string;
  collection: string;
  tokenType: 'ERC721' | 'ERC1155';
  /** Its metadata and picture are written on chain: the tile is read from the contract, and so is its form. */
  onchain?: true;
  chain: string;
  chainId: number;
  raw: {
    attributes?: { trait_type: string; value: string }[];
    external_url?: string;
  };
}

const MAX_CONTRACT_PAGES = 34;

/** The BOOA contract a list is read from the chain for, or null for any other list. */
function booaChain(chain: string, contract: string | undefined): OwnershipChain | null {
  const c = contract?.toLowerCase();
  if (!c) return null;
  if (chain === 'ethereum' && c === BOOA_ETH_ADDRESS.toLowerCase()) return 1;
  if (chain === 'shape' && c === getShapeBooaAddress()?.toLowerCase()) return 360;
  return null;
}

function booaItem(tokenId: number, contractAddress: string, chain: string, chainId: number): NFTItem {
  return {
    contractAddress,
    tokenId: String(tokenId),
    name: `BOOA #${tokenId}`,
    description: 'BOOA on-chain AI agent PFP',
    image: `/api/booa-image/${tokenId}`,
    collection: 'BOOA',
    tokenType: 'ERC721',
    chain,
    chainId,
    raw: { attributes: [], external_url: '' },
  };
}

export async function GET(request: NextRequest) {
  const badParam = rejectUnknownParams(request.nextUrl.searchParams, ['address', 'chain', 'pageKey', 'contract']);
  if (badParam) return badParam;

  const address = request.nextUrl.searchParams.get('address');
  const chain = request.nextUrl.searchParams.get('chain') || 'ethereum';
  const pageKey = request.nextUrl.searchParams.get('pageKey') || undefined;
  const contractFilter = request.nextUrl.searchParams.get('contract') || undefined;

  if (!address || !/^0x[a-fA-F0-9]{40}$/.test(address)) {
    return NextResponse.json({ error: 'Invalid address' }, { status: 400 });
  }

  const network = CHAIN_TO_NETWORK[chain];
  if (!network) {
    return NextResponse.json({ error: `Unsupported chain: ${chain}` }, { status: 400 });
  }

  const chainId = CHAIN_IDS[chain] || 0;

  // BOOA lists are read from the chain, so a sale shows up in seconds; the indexer
  // below is the fallback when that reading is not available, and is not cached then.
  const fromChain = pageKey ? null : booaChain(chain, contractFilter);
  if (fromChain) {
    const ids = await ownedBooas(fromChain, address).catch(() => null);
    if (ids) {
      const nfts = ids.map((id) => booaItem(id, getAddress(contractFilter!), chain, chainId));
      return NextResponse.json({ nfts, totalCount: nfts.length, pageKey: null }, { headers: { 'Cache-Control': 'no-store' } });
    }
  }

  if (!ALCHEMY_API_KEY) {
    return NextResponse.json({ error: 'Alchemy API key not configured' }, { status: 500 });
  }

  try {
    const singleContract = !!contractFilter && /^0x[a-fA-F0-9]{40}$/.test(contractFilter);
    const fullList = singleContract && isBooaContract(contractFilter);
    const owned: Record<string, unknown>[] = [];
    let nextKey: string | undefined = pageKey;
    for (let page = 0; page < (fullList ? MAX_CONTRACT_PAGES : 1); page++) {
      const url = new URL(`https://${network}.g.alchemy.com/nft/v3/${ALCHEMY_API_KEY}/getNFTsForOwner`);
      url.searchParams.set('owner', address);
      url.searchParams.set('withMetadata', 'true');
      url.searchParams.set('pageSize', fullList ? '100' : '50');
      if (nextKey) url.searchParams.set('pageKey', nextKey);
      if (singleContract) url.searchParams.append('contractAddresses[]', contractFilter!);

      const res = await fetch(url.toString(), {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(15000),
      });

      if (!res.ok) {
        console.error('fetch-nfts upstream error:', res.status, await res.text().catch(() => ''));
        return NextResponse.json(
          { error: 'Failed to fetch NFTs from provider' },
          { status: 502 },
        );
      }

      const pageData = await res.json();
      owned.push(...(pageData.ownedNfts || []));
      nextKey = pageData.pageKey || undefined;
      if (!nextKey) break;
    }
    const data = { ownedNfts: owned, pageKey: nextKey };

    const nfts: NFTItem[] = (data.ownedNfts || []).map((nft: Record<string, unknown>) => {
      const contract = nft.contract as Record<string, unknown> || {};
      const raw = nft.raw as Record<string, unknown> || {};
      const metadata = raw.metadata as Record<string, unknown> || {};
      const image = nft.image as Record<string, unknown> || {};

      const tile = tileImage({ chainId, contract: (contract.address as string) || '', tokenId: (nft.tokenId as string) || '0' }, raw.tokenUri, (nft.tokenType as string) || 'ERC721',
        () => listImage(image as { thumbnailUrl?: string; cachedUrl?: string; originalUrl?: string }, typeof metadata.image === 'string' ? metadata.image : undefined));

      return {
        contractAddress: (contract.address as string) || '',
        tokenId: (nft.tokenId as string) || '0',
        name: (nft.name as string) || (metadata.name as string) || `#${nft.tokenId}`,
        description: (nft.description as string) || (metadata.description as string) || '',
        image: tile.image,
        ...(tile.onchain ? { onchain: true as const } : {}),
        collection: (contract.name as string) || ((contract.openSeaMetadata as Record<string, unknown>)?.collectionName as string) || (contract.symbol as string) || `${((contract.address as string) || '').slice(0, 6)}...${((contract.address as string) || '').slice(-4)}`,
        tokenType: ((nft.tokenType as string) || 'ERC721') as 'ERC721' | 'ERC1155',
        chain,
        chainId,
        raw: {
          attributes: (metadata.attributes as { trait_type: string; value: string }[]) || [],
          external_url: (metadata.external_url as string) || '',
        },
      };
    });

    // Filter out ERC-8004 Identity Registry tokens (they're ERC-721 but not "NFTs")
    const filtered = nfts.filter(nft => !FILTERED_CONTRACTS.has(nft.contractAddress.toLowerCase()));

    return NextResponse.json({
      nfts: filtered,
      totalCount: filtered.length,
      pageKey: data.pageKey || null,
    }, {
      headers: { 'Cache-Control': fromChain ? 'no-store' : 'public, s-maxage=60, stale-while-revalidate=120' },
    });
  } catch (error) {
    console.error('fetch-nfts error:', error);
    return NextResponse.json({ error: 'Failed to fetch NFTs' }, { status: 500 });
  }
}
