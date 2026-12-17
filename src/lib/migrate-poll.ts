export interface TicketResult {
  tokenId: number;
  signature: `0x${string}` | null;
  status: 'ready' | 'not_burned' | 'unconfirmed' | 'already_claimed' | 'error';
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Poll the ticket endpoint until burns confirm. The backend only signs after
 * MIGRATION_CONFIRMATIONS Shape blocks, so early calls return `unconfirmed`.
 * `justBurned`: the caller holds a successful burn receipt for these tokens, so a
 * `not_burned` answer can only come from a node that has not seen the block yet.
 */
export async function pollTickets(
  address: `0x${string}`,
  tokenIds: number[],
  { justBurned = false, attempts = 20, intervalMs = 6000, sleep = wait }: {
    justBurned?: boolean; attempts?: number; intervalMs?: number; sleep?: (ms: number) => Promise<unknown>;
  } = {},
): Promise<TicketResult[]> {
  let last: TicketResult[] = [];
  for (let i = 0; i < attempts; i++) {
    const res = await fetch(`/api/migration/tickets/${address}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ tokenIds }),
    });
    if (res.ok) {
      const data = await res.json();
      last = data.tickets ?? [];
      const waiting = last.filter((t) => t.status === 'unconfirmed' || (justBurned && t.status === 'not_burned')).length;
      if (waiting === 0) return last;
    } else if (res.status === 429) {
      await sleep(intervalMs * 2);
      continue;
    }
    await sleep(intervalMs);
  }
  return last;
}
