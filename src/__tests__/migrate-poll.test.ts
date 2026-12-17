import { describe, it, expect, vi, beforeEach } from 'vitest';
import { pollTickets, type TicketResult } from '@/lib/migrate-poll';

const ADDRESS = '0x0000000000000000000000000000000000000001';
let answers: (TicketResult['status'][] | number)[] = [];
const fetchMock = vi.fn(async () => {
  const next = answers.length > 1 ? answers.shift()! : answers[0];
  if (typeof next === 'number') return new Response('{}', { status: next });
  const tickets = next.map((status, i) => ({ tokenId: i, signature: status === 'ready' ? '0xsig' : null, status }));
  return new Response(JSON.stringify({ tickets }), { status: 200 });
});
const noWait = async () => {};
const statuses = (t: TicketResult[]) => t.map((x) => x.status);

describe('pollTickets', () => {
  beforeEach(() => {
    fetchMock.mockClear();
    vi.stubGlobal('fetch', fetchMock);
  });

  it('keeps waiting right after a burn while a lagging node still reports the token', async () => {
    answers = [['not_burned'], ['not_burned'], ['unconfirmed'], ['ready']];
    const out = await pollTickets(ADDRESS, [0], { justBurned: true, sleep: noWait });
    expect(statuses(out)).toEqual(['ready']);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('takes "not burned" as the answer when no burn was just sent', async () => {
    answers = [['not_burned'], ['ready']];
    const out = await pollTickets(ADDRESS, [0], { sleep: noWait });
    expect(statuses(out)).toEqual(['not_burned']);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('gives up after its attempts when the token never shows as burned', async () => {
    answers = [['not_burned']];
    const out = await pollTickets(ADDRESS, [0], { justBurned: true, attempts: 5, sleep: noWait });
    expect(statuses(out)).toEqual(['not_burned']);
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it('stops as soon as every ticket is settled', async () => {
    answers = [['ready', 'already_claimed']];
    await pollTickets(ADDRESS, [0, 1], { justBurned: true, sleep: noWait });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('retries a failed or rate-limited request', async () => {
    answers = [500, 429, ['ready']];
    const out = await pollTickets(ADDRESS, [0], { sleep: noWait });
    expect(statuses(out)).toEqual(['ready']);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
