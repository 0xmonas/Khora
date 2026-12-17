// BOOAs this browser session sent an awaken transaction for. The server list trails
// the chain, and a second register would mint a duplicate agent for the same BOOA.
// agentId 0 means sent but not confirmed here; that entry lapses after PENDING_MS.
const KEY = 'booa:awakened-here';
const PENDING_MS = 15 * 60_000;

type Entry = { agentId: number; at: number };
const memory = new Map<string, Entry>();

function load() {
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(KEY) || '{}');
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return;
    for (const [tokenId, e] of Object.entries(stored as Record<string, Entry | null>)) {
      if (memory.has(tokenId) || !/^\d+$/.test(tokenId)) continue;
      if (e && Number.isInteger(e.agentId) && e.agentId >= 0 && Number.isFinite(e.at)) {
        memory.set(tokenId, { agentId: e.agentId, at: e.at });
      }
    }
  } catch {}
}

function save() {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(Object.fromEntries(memory)));
  } catch {}
}

export function rememberAwakening(tokenId: string, agentId = 0) {
  load();
  memory.set(tokenId, { agentId, at: Date.now() });
  save();
}

export function forgetAwakening(tokenId: string) {
  load();
  memory.delete(tokenId);
  save();
}

export function awakenedHere(): Record<string, number> {
  load();
  const out: Record<string, number> = {};
  for (const [tokenId, e] of memory) {
    if (e.agentId > 0 || Date.now() - e.at < PENDING_MS) out[tokenId] = e.agentId;
  }
  return out;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Asks the server whether this BOOA is awakened right now, waiting while the answer is
 * still being checked. Returns its agent id, or null when it is not awakened. Throws
 * when no answer comes, so the caller never sends a register on a guess.
 */
export async function awakenedOnChain(tokenId: string, { tries = 15, intervalMs = 2000, sleep = wait } = {}): Promise<number | null> {
  for (let i = 0; i < tries; i++) {
    const res = await fetch(`/api/awakened/check?tokenId=${Number(tokenId)}`).catch(() => null);
    if (res?.status === 200) {
      const d = await res.json().catch(() => null);
      if (d && typeof d.awakened === 'boolean') return d.awakened ? Number(d.agentId) : null;
    }
    await sleep(intervalMs);
  }
  throw new Error('Could not check whether this BOOA is already awakened. Nothing was sent. Try again in a moment.');
}
