import { getAddress, isAddress, zeroAddress } from 'viem';
import { ALL_RIGHTS, DELEGATE_REGISTRY, DELEGATE_REGISTRY_ABI, MANAGE_RIGHTS } from '@/lib/contracts/delegate-registry';

// Who a holder has allowed to manage a BOOA, read from delegate.xyz, and the calls that give and take
// that back. The permission covers paint, look and the agent record; it never moves or sells the NFT.

export interface Delegation {
  type_: number;
  to: string;
  from: string;
  rights: string;
  contract_: string;
  tokenId: bigint;
  amount: bigint;
}

export interface AccessRow {
  to: string;
  /** What the entry was given for: this BOOA, every BOOA in the wallet, or everything in the wallet. */
  scope: 'booa' | 'collection' | 'wallet';
  rights: 'manage' | 'everything';
}

const ALL = 1, CONTRACT = 2, ERC721 = 3;
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** The entries of a holder's list that let someone manage this BOOA. */
export function accessRows(delegations: readonly Delegation[], booa: string, tokenId: number | bigint | string): AccessRow[] {
  const rows: AccessRow[] = [];
  for (const d of delegations) {
    const rights = same(d.rights, MANAGE_RIGHTS) ? 'manage' : same(d.rights, ALL_RIGHTS) ? 'everything' : null;
    if (!rights) continue;
    const scope = d.type_ === ALL ? 'wallet'
      : d.type_ === CONTRACT && same(d.contract_, booa) ? 'collection'
      : d.type_ === ERC721 && same(d.contract_, booa) && d.tokenId === BigInt(tokenId) ? 'booa'
      : null;
    if (scope) rows.push({ to: d.to.toLowerCase(), scope, rights });
  }
  return rows;
}

/** A pasted agent address, checked: a real address (a mistyped mixed-case one fails its checksum), not empty and not the holder's own. */
export function agentAddress(raw: string, holder: string): `0x${string}` | null {
  const text = raw.trim();
  if (!isAddress(text)) return null;
  if (same(text, zeroAddress) || same(text, holder)) return null;
  return getAddress(text);
}

const call = <F extends 'delegateAll' | 'delegateContract' | 'delegateERC721', A extends readonly unknown[]>(functionName: F, args: A) =>
  ({ address: DELEGATE_REGISTRY, abi: DELEGATE_REGISTRY_ABI, functionName, args }) as const;

/** Let `to` manage one BOOA, or take that back. */
export function grantCall(to: string, booa: string, tokenId: number | bigint | string, enable = true) {
  return call('delegateERC721', [getAddress(to), getAddress(booa), BigInt(tokenId), MANAGE_RIGHTS, enable] as const);
}

/** Take back an entry with the call that made it. */
export function revokeCall(row: AccessRow, booa: string, tokenId: number | bigint | string) {
  const rights = row.rights === 'manage' ? MANAGE_RIGHTS : ALL_RIGHTS;
  if (row.scope === 'wallet') return call('delegateAll', [getAddress(row.to), rights, false] as const);
  if (row.scope === 'collection') return call('delegateContract', [getAddress(row.to), getAddress(booa), rights, false] as const);
  return call('delegateERC721', [getAddress(row.to), getAddress(booa), BigInt(tokenId), rights, false] as const);
}
