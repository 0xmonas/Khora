import { NextRequest, NextResponse } from 'next/server';
import { rejectUnknownParams } from '@/lib/server/query-params';
import { Modality, ThinkingLevel } from '@google/genai';
import sharp from 'sharp';
import { BaseError, ContractFunctionRevertedError, createPublicClient, fallback, hexToBytes, http, parseAbi } from 'viem';
import { mainnet } from 'viem/chains';
import { generate, AiBudgetExceeded } from '@/lib/server/gemini';
import { getRedis } from '@/lib/server/redis';
import { normalizeGeminiKey } from '@/lib/server/byok';
import { isAllowedOrigin } from '@/lib/server/origin';
import { getBooaAgent, isTokenId } from '@/lib/server/booa';
import { heavyLimiter } from '@/lib/ratelimit';
import { recordPaintAi, type PaintAiEvent } from '@/lib/server/paint-ai-log';
import { BOOA_ETH_ADDRESS } from '@/lib/contracts/booa-eth';
import { BOOA_V2_STORAGE_ABI, getV2StorageAddress } from '@/lib/contracts/booa-v2';
import { BOOA_PALETTES, LEVELS, posterize, bgSlot, outsideMask, type PaintEntry } from '@/lib/booa-palettes';
import { PAINT_AI_MODEL, PAINT_AI_PROMPT_MAX, PAINT_AI_SCALE, holeMask, lookRgba, paintPrompt, settle } from '@/lib/paint-ai';

export const maxDuration = 60;

const ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;
const HEX = /^[0-9A-F]{6}$/;
const BLOCKED = /SAFETY|PROHIBITED|BLOCKLIST|RECITATION|SPII/;
const PENDING_TTL = 90;
const MAX_FREE_RETRIES = 2;
const MAX_FREE_TRIES_PER_DAY = 5;
const freeKey = (id: number) => `paint-ai:free:${id}`;
const retryKey = (id: number) => `paint-ai:retry:${id}`;
const triesKey = (id: number) => `paint-ai:tries:${id}:${new Date().toISOString().slice(0, 10)}`;

const alchemy = process.env.ALCHEMY_API_KEY;
const client = createPublicClient({
  chain: mainnet,
  transport: fallback([
    ...(alchemy ? [http(`https://eth-mainnet.g.alchemy.com/v2/${alchemy}`, { timeout: 10_000 })] : []),
    http('https://ethereum-rpc.publicnode.com', { timeout: 10_000 }),
  ]),
});
const OWNER_ABI = parseAbi(['function ownerOf(uint256 tokenId) view returns (address)']);

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

// viem also wraps an RPC internal error (-32603) as a revert; only one with revert data is the contract's answer.
const reverted = (e: unknown) =>
  e instanceof BaseError && e.walk((x) => x instanceof ContractFunctionRevertedError && !!x.raw && x.raw !== '0x') !== null;

async function holderCheck(id: number, wallet: string): Promise<{ error: string; status: number } | null> {
  const [owner, agent] = await Promise.all([
    client.readContract({ address: BOOA_ETH_ADDRESS, abi: OWNER_ABI, functionName: 'ownerOf', args: [BigInt(id)] })
      .catch((e) => (reverted(e) ? null : undefined)),
    getBooaAgent(id).catch(() => undefined),
  ]);
  if (owner === undefined || agent === undefined) return { error: 'Could not read this BOOA from the chain. Try again.', status: 502 };
  if (!owner || owner.toLowerCase() !== wallet) return { error: 'Only the holder of this BOOA can use AI paint.', status: 403 };
  if (!agent) return { error: 'AI paint is for awakened BOOAs. Awaken this BOOA first.', status: 403 };
  return null;
}

async function readGrid(id: number): Promise<Uint8Array | null> {
  const hex = await client.readContract({
    address: getV2StorageAddress(mainnet.id), abi: BOOA_V2_STORAGE_ABI, functionName: 'getImageData', args: [BigInt(id)],
  }).catch(() => null) as `0x${string}` | null;
  if (!hex) return null;
  const b = hexToBytes(hex);
  if (b.length !== 2048) return null;
  const g = new Uint8Array(4096);
  for (let i = 0; i < 2048; i++) { g[i * 2] = b[i] >> 4; g[i * 2 + 1] = b[i] & 15; }
  return g;
}

export async function GET(request: NextRequest) {
  const badParam = rejectUnknownParams(request.nextUrl.searchParams, ['tokenId']);
  if (badParam) return badParam;
  const id = Number(request.nextUrl.searchParams.get('tokenId'));
  if (!isTokenId(id)) return fail('Invalid token ID.', 400);
  const used = await getRedis().exists(freeKey(id)).catch(() => null);
  if (used === null) return fail('Could not check the free edit right now.', 503);
  return NextResponse.json({ free: used === 0 });
}

export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request.headers.get('origin'))) return fail('Forbidden origin.', 403);
  const walletRaw = request.headers.get('x-siwe-address')?.trim() || '';
  if (!ADDRESS_RE.test(walletRaw)) return fail('Sign in with your wallet first.', 401);
  const wallet = walletRaw.toLowerCase();

  const rl = await heavyLimiter.limit(`paint-ai:${wallet}`).catch(() => null);
  if (!rl) return fail('Service temporarily unavailable. Please try again later.', 503);
  if (!rl.success) return fail('Too many AI requests. Wait a minute and try again.', 429);

  let body: { tokenId?: unknown; prompt?: unknown; palette?: unknown; levels?: unknown; bg?: unknown; paint?: unknown };
  try { body = await request.json(); } catch { return fail('Invalid JSON body.', 400); }
  const id = Number(body.tokenId);
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  const paletteIdx = Number(body.palette);
  const levels = Number(body.levels);
  const bg = typeof body.bg === 'string' ? body.bg.toUpperCase().replace('TRANSPARENT', 'transparent') : '';
  if (!isTokenId(id)) return fail('Invalid token ID.', 400);
  if (prompt.length < 3 || prompt.length > PAINT_AI_PROMPT_MAX) return fail(`Describe the change in 3 to ${PAINT_AI_PROMPT_MAX} characters.`, 400);
  if (!Number.isInteger(paletteIdx) || !BOOA_PALETTES[paletteIdx]) return fail('Invalid palette.', 400);
  if (!(LEVELS as readonly number[]).includes(levels)) return fail('Invalid tones.', 400);
  if (bg !== '' && bg !== 'transparent' && !HEX.test(bg)) return fail('Invalid background.', 400);
  if (!Array.isArray(body.paint) || body.paint.length > 4096) return fail('Invalid paint.', 400);

  const userApiKey = normalizeGeminiKey(request.headers.get('x-gemini-key')) ?? undefined;
  const started = Date.now();
  const ms: PaintAiEvent['ms'] = { total: 0 };
  const done = (outcome: PaintAiEvent['outcome'], extra: Partial<PaintAiEvent> = {}) =>
    void recordPaintAi({ tokenId: id, mode: userApiKey ? 'byok' : 'free', outcome, ...extra, ms: { ...ms, total: Date.now() - started } });

  const denied = await holderCheck(id, wallet);
  ms.check = Date.now() - started;
  if (denied) { done(denied.status === 403 ? 'denied' : 'error'); return fail(denied.error, denied.status); }

  const grid = await readGrid(id);
  ms.chain = Date.now() - started - ms.check;
  if (!grid) { done('error'); return fail('Could not read this BOOA from the chain. Try again.', 502); }
  const bgIdx = bgSlot(grid);
  const mask = outsideMask(grid, bgIdx);
  let cap = 0;
  for (let i = 0; i < 4096; i++) if (grid[i] !== bgIdx) cap++;
  const seen = new Set<number>();
  const paint: PaintEntry[] = [];
  for (const e of body.paint as { pos?: unknown; slot?: unknown }[]) {
    const pos = Number(e?.pos), slot = Number(e?.slot);
    if (!Number.isInteger(pos) || !Number.isInteger(slot) || pos < 0 || pos > 4095 || slot < 0 || slot > 15) return fail('Invalid paint.', 400);
    if (!mask[pos] || slot === bgIdx || seen.has(pos)) return fail('Invalid paint.', 400);
    seen.add(pos);
    paint.push({ pos, slot });
  }
  if (paint.length > cap) return fail('Invalid paint.', 400);
  const palette = posterize(BOOA_PALETTES[paletteIdx].colors, levels);

  const redis = getRedis();
  const useFree = !userApiKey;
  const refund = () => (useFree ? redis.del(freeKey(id)).catch(() => null) : Promise.resolve(null));
  if (useFree) {
    const claimed = await redis.set(freeKey(id), `pending:${wallet}`, { nx: true, ex: PENDING_TTL }).catch(() => undefined);
    if (claimed === undefined) return fail('Service temporarily unavailable. Please try again later.', 503);
    if (claimed !== 'OK') { done('free_used'); return fail('The free AI edit for this BOOA is used. Add your own Gemini key to keep going.', 402); }
    const today = triesKey(id);
    const tries = await redis.incr(today).catch(() => null);
    if (tries === 1) await redis.expire(today, 2 * 86400).catch(() => null);
    if (tries === null || tries > MAX_FREE_TRIES_PER_DAY) {
      await refund();
      if (tries === null) return fail('Service temporarily unavailable. Please try again later.', 503);
      done('free_limit');
      return fail('Too many free AI attempts on this BOOA today. Try again tomorrow, or add your own Gemini key.', 429);
    }
  }

  try {
    const holes = holeMask(mask, paint);
    const input = await sharp(Buffer.from(lookRgba(grid, mask, palette, bg, bgIdx, paint, holes)), { raw: { width: 64, height: 64, channels: 4 } })
      .resize(64 * PAINT_AI_SCALE, 64 * PAINT_AI_SCALE, { kernel: 'nearest' })
      .png()
      .toBuffer();
    const modelStart = Date.now();
    const response = await generate({
      model: PAINT_AI_MODEL,
      contents: { parts: [{ inlineData: { data: input.toString('base64'), mimeType: 'image/png' } }, { text: paintPrompt(prompt, palette, bgIdx, holes.some((h) => h === 1)) }] },
      config: { responseModalities: [Modality.IMAGE], thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } },
    }, { tool: 'paint', userApiKey });
    ms.model = Date.now() - modelStart;
    const u = response.usageMetadata;
    const tokens = { input: u?.promptTokenCount ?? 0, output: u?.candidatesTokenCount ?? 0, thoughts: u?.thoughtsTokenCount ?? 0 };
    const image = response.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData?.data;
    if (!image) {
      await refund();
      const reason = response.promptFeedback?.blockReason ?? response.candidates?.[0]?.finishReason ?? 'NONE';
      done('no_image', { tokens, reason });
      const what = BLOCKED.test(reason) ? "Google's filter blocked this picture" : 'The AI did not return a picture';
      return fail(`${what}${useFree ? ', so your free edit was not used' : ''}. Try describing it with different words.`, 502);
    }
    if (process.env.NODE_ENV !== 'production' && process.env.PAINT_AI_DEBUG_DIR) {
      const { writeFile, mkdir } = await import('node:fs/promises');
      const stamp = `${id}-${Date.now()}`;
      await mkdir(process.env.PAINT_AI_DEBUG_DIR, { recursive: true });
      await writeFile(`${process.env.PAINT_AI_DEBUG_DIR}/${stamp}-in.png`, input);
      await writeFile(`${process.env.PAINT_AI_DEBUG_DIR}/${stamp}-out.png`, Buffer.from(image, 'base64'));
      await writeFile(`${process.env.PAINT_AI_DEBUG_DIR}/${stamp}-prompt.txt`, paintPrompt(prompt, palette, bgIdx, holes.some((h) => h === 1)));
    }
    const { data, info } = await sharp(Buffer.from(image, 'base64'), { limitInputPixels: 4096 * 4096 })
      .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const settleStart = Date.now();
    const result = settle({ rgba: data, width: info.width, height: info.height, grid, mask, palette, bg, bgSlot: bgIdx, paint, cap });
    ms.settle = Date.now() - settleStart;
    const outcome = { tokens, changed: result.changed, dropped: result.dropped, bgChanged: result.bg !== null };

    if (useFree) {
      if (result.changed === 0 && result.bg === null && (await redis.incr(retryKey(id)).catch(() => MAX_FREE_RETRIES + 1)) <= MAX_FREE_RETRIES) {
        await refund();
        done('empty_refunded', outcome);
        return NextResponse.json({ ...result, free: true, refunded: true });
      }
      await redis.set(freeKey(id), JSON.stringify({ by: wallet, at: Date.now() })).catch(() => null);
    }
    done('ok', outcome);
    return NextResponse.json({ ...result, free: false, refunded: false });
  } catch (err) {
    await refund();
    if (err instanceof AiBudgetExceeded) {
      done('budget');
      return fail(`Free AI edits are paused for this ${err.period}. Add your own Gemini key to keep going.`, 503);
    }
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (userApiKey && (msg.includes('api key not valid') || msg.includes('api_key_invalid') || msg.includes('permission'))) {
      done('key_refused');
      return fail('Your Gemini key was refused. Check the key and try again.', 400);
    }
    if (userApiKey && (msg.includes('quota') || msg.includes('resource_exhausted') || msg.includes('429'))) {
      done('key_quota');
      return fail('Your Gemini key is out of quota.', 429);
    }
    console.error('paint-ai failed:', err instanceof Error ? err.message : err);
    const status = (err as { status?: unknown } | null)?.status;
    done('error', typeof status === 'number' ? { reason: `HTTP_${status}` } : {});
    return fail(useFree ? 'AI paint failed. Your free edit was not used. Try again.' : 'AI paint failed. Try again.', 502);
  }
}
