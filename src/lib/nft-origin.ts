export function nftOriginOf(origin: unknown): { contract: string; tokenId: string } | null {
  const o = origin as { contract?: unknown; tokenId?: unknown } | null | undefined;
  const contract = typeof o?.contract === 'string' ? (o.contract.split(':').pop() ?? '').toLowerCase() : '';
  const tokenId = typeof o?.tokenId === 'number' || typeof o?.tokenId === 'string' ? String(o.tokenId) : '';
  return /^0x[0-9a-f]{40}$/.test(contract) && /^\d+$/.test(tokenId) ? { contract, tokenId } : null;
}
