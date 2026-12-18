// Every Paint and Look change to a BOOA on Ethereum, decoded from BOOAPaint and BOOAConfig
// events. Logs come from Etherscan's API: Alchemy's free tier caps eth_getLogs at
// 10 blocks and public RPCs refuse old ranges, so neither can read the full history.

import { decodeEventLog, parseAbi, toHex, pad } from 'viem';
import { getBooaPaintAddress } from '@/lib/contracts/booa-paint';
import { getBooaConfigAddress } from '@/lib/contracts/booa-config';

const EVENTS = parseAbi([
  'event PaintSet(uint256 indexed tokenId, address indexed owner, address indexed writer, uint256 pixels)',
  'event PaintCleared(uint256 indexed tokenId, address indexed by)',
  'event PaintFlagged(uint256 indexed tokenId, bool flagged)',
  'event ConfigSet(uint256 indexed tokenId, address indexed owner, address indexed writer)',
  'event ConfigCleared(uint256 indexed tokenId, address indexed by)',
  'event ContentFlagged(uint256 indexed tokenId, bool flagged)',
]);

const ETHERSCAN = 'https://api.etherscan.io/v2/api';
// BOOAConfig deploy block; BOOAPaint came later.
const FLOOR = 25_978_002;
const PAGE = 1000;
const TIMEOUT_MS = 8000;
const RETRY_MS = 1100;

export type ArtPart = 'paint' | 'look';
export type ArtAction = 'set' | 'clear' | 'flag' | 'unflag';

export interface ArtChange {
  part: ArtPart;
  action: ArtAction;
  /** Wallet that sent it; null for moderation. */
  by: string | null;
  /** Holder the change was saved for. */
  owner: string | null;
  pixels: number | null;
  block: number;
  logIndex: number;
  tx: string;
  at: number | null;
}

interface RawLog { topics: (string | null)[]; data: string; blockNumber: string; logIndex: string; timeStamp: string; transactionHash: string }

const lower = (a: unknown) => (typeof a === 'string' ? a.toLowerCase() : null);

function toChange(name: string, args: Record<string, unknown>): Pick<ArtChange, 'part' | 'action' | 'by' | 'owner' | 'pixels'> {
  switch (name) {
    case 'PaintSet': return { part: 'paint', action: 'set', by: lower(args.writer), owner: lower(args.owner), pixels: Number(args.pixels) };
    case 'PaintCleared': return { part: 'paint', action: 'clear', by: lower(args.by), owner: null, pixels: null };
    case 'PaintFlagged': return { part: 'paint', action: args.flagged ? 'flag' : 'unflag', by: null, owner: null, pixels: null };
    case 'ConfigSet': return { part: 'look', action: 'set', by: lower(args.writer), owner: lower(args.owner), pixels: null };
    case 'ConfigCleared': return { part: 'look', action: 'clear', by: lower(args.by), owner: null, pixels: null };
    default: return { part: 'look', action: args.flagged ? 'flag' : 'unflag', by: null, owner: null, pixels: null };
  }
}

/** Raw logs of `address` whose first indexed topic is `tokenId`; throws on anything but a clean answer. */
async function logsFor(address: string, tokenId: number, tries = 3): Promise<{ logs: RawLog[]; full: boolean }> {
  const key = process.env.ETHERSCAN_API_KEY;
  if (!key) throw new Error('no etherscan key');
  const q = new URLSearchParams({
    chainid: '1', apikey: key, module: 'logs', action: 'getLogs', address, fromBlock: String(FLOOR), toBlock: 'latest',
    topic1: pad(toHex(tokenId)), page: '1', offset: String(PAGE),
  });
  const res = await fetch(`${ETHERSCAN}?${q}`, { signal: AbortSignal.timeout(TIMEOUT_MS), cache: 'no-store' });
  if (!res.ok) throw new Error(`etherscan ${res.status}`);
  const j = (await res.json()) as { message?: string; result?: unknown };
  if (Array.isArray(j.result)) return { logs: j.result as RawLog[], full: j.result.length >= PAGE };
  if (/no (records|logs) found/i.test(j.message ?? '')) return { logs: [], full: false };
  // ponytail: the free key allows a few calls a second; waiting out the second covers short bursts.
  if (tries > 1 && /rate limit/i.test(String(j.result))) {
    await new Promise((r) => setTimeout(r, RETRY_MS + Math.random() * RETRY_MS));
    return logsFor(address, tokenId, tries - 1);
  }
  throw new Error(`etherscan: ${j.message ?? 'bad answer'}`);
}

/** Changes to one BOOA, newest first. `complete` is false when a contract had more logs than one page. */
export async function artHistory(tokenId: number): Promise<{ changes: ArtChange[]; complete: boolean }> {
  const addresses = [getBooaPaintAddress(), getBooaConfigAddress()].filter((a): a is `0x${string}` => !!a);
  const pages = [];
  for (const a of addresses) pages.push(await logsFor(a, tokenId));
  const changes: ArtChange[] = [];
  for (const { logs } of pages) {
    for (const l of logs) {
      let ev;
      try {
        // Palette and taxonomy events share topic1 with small token ids; only ours decode.
        ev = decodeEventLog({ abi: EVENTS, topics: l.topics.filter((t): t is `0x${string}` => !!t) as [`0x${string}`], data: l.data as `0x${string}` });
      } catch {
        continue;
      }
      if (Number((ev.args as { tokenId: bigint }).tokenId) !== tokenId) continue;
      changes.push({
        ...toChange(ev.eventName, ev.args as Record<string, unknown>),
        block: Number(l.blockNumber),
        logIndex: Number(l.logIndex || 0),
        tx: l.transactionHash,
        at: l.timeStamp ? Number(l.timeStamp) * 1000 : null,
      });
    }
  }
  changes.sort((a, b) => b.block - a.block || b.logIndex - a.logIndex);
  return { changes, complete: pages.every((p) => !p.full) };
}
