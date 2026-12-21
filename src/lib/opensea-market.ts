// A collection's market as OpenSea lists it: its floor and its listings, one a token, cheapest first.
// Everything is someone else's data, so anything not what it should be is left out.

export interface Listing { tokenId: string; price: string; currency: string; wei: bigint }
export interface Floor { price: number; currency: string }

const CURRENCY = /^[A-Za-z0-9]{1,10}$/;

/** "0.0123": a price in whole units, four decimals at most. */
export function formatPrice(wei: bigint, decimals: number): string {
  const n = Number(wei) / 10 ** decimals;
  return (n >= 0.0001 ? n.toFixed(4) : n.toPrecision(2)).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
}

/** The listings of one page of OpenSea's best listings that sell one token of `contract`. */
export function toListings(page: unknown, contract: string): Listing[] {
  const rows = (page as { listings?: unknown } | null)?.listings;
  if (!Array.isArray(rows)) return [];
  return rows.flatMap((l) => {
    const id = l?.asset?.identifier;
    const offer = l?.protocol_data?.parameters?.offer;
    const p = l?.price?.current;
    if (typeof id !== 'string' || !/^\d{1,78}$/.test(id) || String(l?.asset?.contract).toLowerCase() !== contract || !Array.isArray(offer) || offer.length !== 1) return [];
    if (typeof p?.currency !== 'string' || !CURRENCY.test(p.currency) || !Number.isInteger(p?.decimals) || p.decimals < 0 || p.decimals > 36 || typeof p?.value !== 'string' || !/^\d{1,40}$/.test(p.value)) return [];
    const wei = BigInt(p.value);
    return [{ tokenId: id, price: formatPrice(wei, p.decimals), currency: p.currency, wei }];
  });
}

// Prices are compared only within one currency; ETH (and WETH, the same price) comes before any other
const eth = (l: Listing) => l.currency === 'ETH' || l.currency === 'WETH';
const before = (a: Listing, b: Listing) => (eth(a) !== eth(b) ? eth(a) : a.currency !== b.currency ? a.currency < b.currency : a.wei < b.wei);

/** One listing a token, its cheapest, cheapest first: OpenSea sends every listing of a token. */
export function cheapestPerToken(list: Listing[]): Listing[] {
  const best = new Map<string, Listing>();
  for (const l of list) { const had = best.get(l.tokenId); if (!had || before(l, had)) best.set(l.tokenId, l); }
  return [...best.values()].sort((a, b) => (before(a, b) ? -1 : before(b, a) ? 1 : 0));
}

/** The floor from a collection's stats, when it is a price with a currency. */
export function toFloor(stats: unknown): Floor | null {
  const t = (stats as { total?: { floor_price?: unknown; floor_price_symbol?: unknown } } | null)?.total;
  return typeof t?.floor_price === 'number' && t.floor_price > 0 && typeof t.floor_price_symbol === 'string' && CURRENCY.test(t.floor_price_symbol)
    ? { price: t.floor_price, currency: t.floor_price_symbol } : null;
}
