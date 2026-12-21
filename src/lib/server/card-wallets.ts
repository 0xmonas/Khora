import { unstable_cache } from 'next/cache';
import { toHex, type PublicClient } from 'viem';
import { CARD_CHAINS, type AgentCard, type CardChain } from '@/lib/agent-cards';
import { managers, receipts, walletOrigin, walletSetAt, type ChainPoint, type WalletOrigin } from '@/lib/card-wallets';
import { DELEGATE_REGISTRY, DELEGATE_REGISTRY_ABI } from '@/lib/contracts/delegate-registry';
import { tokenAccount } from '@/lib/token-account';
import { chainClient } from '@/lib/server/chain-clients';
import { getRedis } from '@/lib/server/redis';

// The live wallet facts of one card, kept a minute like the card. A read that fails becomes "could not
// check" (null or 'unknown'), never a clean answer; errors are dropped unread, since a chain error carries
// the node's address with its key.

export interface WalletFact { address: string; origin: WalletOrigin }
export interface CardWallets {
  /** Who the holder lets manage the agent; empty when nobody, null when it could not be read. */
  managedBy: string[] | null;
  agentWallet: WalletFact | null;
  operatingWallet: (WalletFact & { verified: boolean | null }) | null;
  /** Tokenbound's standard account of the NFT: opened on chain or not (null when it could not be read). */
  nftAccount: { address: string; active: boolean | null } | null;
}

async function history(ubid: string): Promise<unknown> {
  try {
    const res = await fetch(`https://adapterscan.com/api/history/${ubid}`, { signal: AbortSignal.timeout(6000), cache: 'no-store' });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

/** Where the holder received this token in the blocks given (Alchemy's transfer record, 120 CU a read). */
async function received(client: PublicClient, holder: string, contract: string, tokenId: string, fromBlock: string, toBlock: string): Promise<ChainPoint[] | null> {
  try {
    const result = await client.request({
      method: 'alchemy_getAssetTransfers',
      params: [{ fromBlock, toBlock, toAddress: holder, contractAddresses: [contract], category: ['erc721', 'erc1155'], order: 'desc', maxCount: '0x3e8', excludeZeroValue: false }],
    } as never);
    return receipts({ result }, tokenId);
  } catch {
    return null;
  }
}

// Transfer reads a day, site-wide: past this a card says "could not check" until tomorrow (~120,000 CU)
const DAILY_TRANSFER_READS = 1_000;
const TWO_DAYS = 172_800;
async function mayReadTransfers(count: number): Promise<boolean> {
  const key = `card-wallets:transfers:${new Date().toISOString().slice(0, 10)}`;
  try {
    const redis = getRedis();
    const used = await redis.incrby(key, count);
    if (used === count) await redis.expire(key, TWO_DAYS);
    return used <= DAILY_TRANSFER_READS;
  } catch {
    return false;
  }
}

/** Who set a wallet, as far as transfers show. A settled answer never changes for this holder, wallet and
 *  block, so it is kept a month; "unknown" is not kept and is asked again on the next read. */
async function originOf(client: PublicClient, chain: CardChain, contract: string, tokenId: string, holder: string, wallet: string, set: { block: bigint; log: number }): Promise<WalletOrigin> {
  const key = `card-wallets:origin:${chain}:${contract}:${tokenId}:${holder}:${wallet}:${set.block}:${set.log}`;
  const kept = await getRedis().get<WalletOrigin>(key).catch(() => null);
  if (kept === 'earlier-holder' || kept === 'this-holder') return kept;
  if (!(await mayReadTransfers(1))) return 'unknown';
  const after = await received(client, holder, contract, tokenId, toHex(set.block), 'latest');
  let origin = walletOrigin(set, after, null);
  if (origin === 'unknown' && after && (await mayReadTransfers(1))) {
    origin = walletOrigin(set, after, await received(client, holder, contract, tokenId, '0x0', toHex(set.block)));
  }
  if (origin !== 'unknown') await getRedis().set(key, origin, { ex: 30 * 86_400 }).catch(() => null);
  return origin;
}

const load = unstable_cache(async (chain: CardChain, contract: string, tokenId: string, holder: string | null, agent: string | null, operating: { address: string; verified: boolean | null } | null, ubid: string | null): Promise<CardWallets> => {
  // A token number past what the standard holds has no account address
  let account: `0x${string}` | null = null;
  try { account = tokenAccount(CARD_CHAINS[chain].id, contract, tokenId).toLowerCase() as `0x${string}`; } catch { /* stays null */ }
  const client = chainClient(chain);
  if (!client) return { managedBy: null, agentWallet: agent ? { address: agent, origin: 'unknown' } : null, operatingWallet: operating && { ...operating, origin: 'unknown' }, nftAccount: account && { address: account, active: null } };

  const events = (agent || operating) && ubid ? history(ubid) : Promise.resolve(null);
  const origin = async (kind: 'agent' | 'operating'): Promise<WalletOrigin> => {
    const set = walletSetAt(await events, kind);
    const wallet = kind === 'agent' ? agent : operating?.address;
    return set && holder && wallet ? originOf(client, chain, contract, tokenId, holder, wallet, set) : 'unknown';
  };

  const [managedBy, active, agentOrigin, operatingOrigin] = await Promise.all([
    holder
      ? client.readContract({ address: DELEGATE_REGISTRY, abi: DELEGATE_REGISTRY_ABI, functionName: 'getOutgoingDelegations', args: [holder as `0x${string}`] })
        .then((list) => managers(list, contract, tokenId), () => null)
      // Without a known holder nobody can say who manages it
      : Promise.resolve(null),
    account ? client.getCode({ address: account }).then((code) => !!code && code !== '0x', () => null) : null,
    agent ? origin('agent') : null,
    operating ? origin('operating') : null,
  ]);
  return {
    managedBy,
    agentWallet: agent ? { address: agent, origin: agentOrigin ?? 'unknown' } : null,
    operatingWallet: operating && { ...operating, origin: operatingOrigin ?? 'unknown' },
    nftAccount: account && { address: account, active },
  };
}, ['card-wallets-2'], { revalidate: 60 });

export const loadCardWallets = (card: AgentCard) =>
  load(card.chain, card.contract, card.tokenId, card.holder, card.agentWallet, card.operatingWallet, card.ubid);
