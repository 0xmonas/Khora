// What both connectors stand on: the day's ceilings, sign-in, who may manage a BOOA, and turning a
// contract call into an unsigned transaction that has been tried first. Nothing here signs or sends.

import { createHash, randomBytes } from 'node:crypto';
import {
  BaseError, ContractFunctionRevertedError, ContractFunctionZeroDataError, ExecutionRevertedError,
  encodeFunctionData, getAddress, parseAbi, verifyMessage, type Abi,
} from 'viem';
import { CARD_CHAINS, type CardChain } from '@/lib/agent-cards';
import { BOOA_ADAPTER_ABI, getAdapterAddress } from '@/lib/contracts/booa-adapter';
import { BOOA_ETH_ADDRESS } from '@/lib/contracts/booa-eth';
import { DELEGATE_REGISTRY, DELEGATE_REGISTRY_ABI, MANAGE_RIGHTS } from '@/lib/contracts/delegate-registry';
import { getRegistryAddress } from '@/lib/contracts/identity-registry';
import { chainClient } from '@/lib/server/chain-clients';
import { ToolError, callerIp } from '@/lib/server/action';
import { getRedis } from '@/lib/server/redis';

export const CONNECTOR_HOST = 'www.booa.app';

/**
 * A day's ceilings. Calls and chain reads are counted in three shares that cannot use each other up:
 * open actions, signing in, and signed-in work. A flood of open calls then stops neither a sign-in
 * nor a holder who is signed in. One network address may use half of the open and sign-in ceilings,
 * so it cannot close them for everyone. One wallet may ask for a fixed number of transactions a day.
 */
export type Share = 'open' | 'signin' | 'in';
const DAILY_CALLS = 20_000;
const DAILY_SIGN_INS = 5_000;
const DAILY_CHAIN = 3_000;
const DAILY_PREPARED = 100;
const TWO_DAYS = 172_800;
const SIGN_IN_S = 600;
export const SESSION_S = 1_800;
const LOG_KEPT = 50;
const LOG_S = 2_592_000;

const today = () => new Date().toISOString().slice(0, 10);

async function count(key: string, by = 1): Promise<number> {
  const [n] = await getRedis().pipeline().incrby(key, by).expire(key, TWO_DAYS).exec<[number, number]>();
  return n;
}

const reached = new Set<string>();

/** Whether `by` more fits under a day's ceiling. One that is reached stays reached for its day, so it is not counted again. */
async function fits(key: string, by: number, ceiling: number): Promise<boolean> {
  if (reached.has(key)) return false;
  if ((await count(key, by)) <= ceiling) return true;
  if (reached.size >= 1_000) reached.clear();
  reached.add(key);
  return false;
}

const TOMORROW = 'It opens again tomorrow (UTC).';

/** Why a shared ceiling has no room, or null. The caller's own half is asked first, so what it is refused costs the others nothing. */
async function shared(key: string, by: number, ceiling: number, full: string): Promise<string | null> {
  const ip = callerIp.getStore();
  if (ip !== undefined && !(await fits(`${key}:${ip}`, by, ceiling / 2))) return `This network address has used its part of today's limit. People who use the same chat app can share one. ${TOMORROW}`;
  return (await fits(key, by, ceiling)) ? null : `${full} ${TOMORROW}`;
}

/** Counts a tool call. A string is why it will not run; without the counter nothing runs. */
export async function gate(share: 'open' | 'signin' = 'open'): Promise<string | null> {
  try {
    const full = 'This has reached its limit for today.';
    return share === 'signin' ? await shared(`mcp:calls:signin:${today()}`, 1, DAILY_SIGN_INS, full) : await shared(`mcp:calls:${today()}`, 1, DAILY_CALLS, full);
  } catch {
    return 'The connector cannot count its work right now, so it is closed for a moment. Try again shortly.';
  }
}

/** Counted before any chain read. */
export async function chainBudget(reads: number, share: Share = 'open'): Promise<void> {
  const full = 'The connector has read the chain as much as it may today.';
  const key = `mcp:chain:${share === 'open' ? '' : `${share}:`}${today()}`;
  const closed = share === 'in' ? ((await fits(key, reads, DAILY_CHAIN)) ? null : `${full} ${TOMORROW}`) : await shared(key, reads, DAILY_CHAIN, full);
  if (closed) throw new ToolError(closed);
}

export async function preparedBudget(address: string): Promise<void> {
  if (!(await fits(`mcp:prepared:${today()}:${address.toLowerCase()}`, 1, DAILY_PREPARED))) throw new ToolError(`This address has prepared as many transactions as it may today. ${TOMORROW}`);
}

const client = (chain: CardChain) => {
  const c = chainClient(chain);
  if (!c) throw new Error('no chain client');
  return c;
};

const REGISTRY = `eip155:1:${getRegistryAddress(1)}`;
const STATEMENT = 'Sign in to BOOA as this agent. This signature sends nothing, moves nothing and approves nothing.';
// The SIWA message (Sign In With Agent, github.com/builders-garden/siwa), line for line.
const SIWA = new RegExp(
  '^([^\\n ]+) wants you to sign in with your Agent account:\\n(0x[0-9a-fA-F]{40})\\n\\n(?:[^\\n]*\\n)?\\n'
  + 'URI: ([^\\n]+)\\nVersion: 1\\nAgent ID: (\\d{1,20})\\nAgent Registry: ([^\\n]+)\\nChain ID: (\\d{1,10})\\n'
  + 'Nonce: ([A-Za-z0-9]{8,64})\\nIssued At: ([^\\n]+)(?:\\nExpiration Time: ([^\\n]+))?(?:\\nNot Before: ([^\\n]+))?(?:\\nRequest ID: [^\\n]*)?$',
);

export interface SignInStart {
  status: 'nonce_issued';
  nonce: string;
  issuedAt: string;
  expirationTime: string;
  chainId: 1;
  domain: string;
  uri: string;
  agentRegistry: string;
  statement: string;
  /** The whole message, for an agent that has a plain "sign this text" tool and nothing that builds it. */
  message: string;
}

/**
 * First half of sign-in, in SIWA's shape: a nonce for one address and one agent, and the message
 * to sign. Signing it sends nothing and approves nothing.
 */
export async function signInStart(address: string, agentId: number): Promise<SignInStart> {
  const signer = getAddress(address);
  const nonce = randomBytes(16).toString('hex');
  const issuedAt = new Date().toISOString();
  const expirationTime = new Date(Date.now() + SIGN_IN_S * 1000).toISOString();
  const uri = `https://${CONNECTOR_HOST}/api/siwa`;
  const message = `${CONNECTOR_HOST} wants you to sign in with your Agent account:\n${signer}\n\n${STATEMENT}\n\nURI: ${uri}\nVersion: 1\nAgent ID: ${agentId}\nAgent Registry: ${REGISTRY}\nChain ID: 1\nNonce: ${nonce}\nIssued At: ${issuedAt}\nExpiration Time: ${expirationTime}`;
  await getRedis().set(`mcp:signin:${nonce}`, { address: signer.toLowerCase(), agentId }, { ex: SIGN_IN_S });
  return { status: 'nonce_issued', nonce, issuedAt, expirationTime, chainId: 1, domain: CONNECTOR_HOST, uri, agentRegistry: REGISTRY, statement: STATEMENT, message };
}

export interface SignedIn { address: `0x${string}`; agentId: number; booa: number }

/**
 * Second half: the signed SIWA message. The nonce works once. Where SIWA asks whether the signer
 * owns the agent's registry token, this asks the adapter whether the signer controls the agent,
 * because a BOOA's agent is held by the adapter for whoever holds the NFT: the holder passes, and so
 * does an address the holder gave access to. The agent must be bound to a BOOA.
 */
export async function signInFinish(message: string, signature: string): Promise<SignedIn> {
  const refuse = (why: string) => new ToolError(`That sign-in did not check out: ${why}. Start again with a new nonce.`);
  const m = SIWA.exec(message);
  if (!m) throw refuse('the message is not in the SIWA form this site issues');
  const [, domain, address, uri, agent, registry, chain, nonce, , expires, notBefore] = m;
  if (domain !== CONNECTOR_HOST || !uri.startsWith(`https://${CONNECTOR_HOST}/`) || chain !== '1' || registry.toLowerCase() !== REGISTRY.toLowerCase()) throw refuse('it names another site, chain or registry');
  const now = Date.now();
  if ((expires && !(Date.parse(expires) > now)) || (notBefore && !(Date.parse(notBefore) <= now))) throw refuse('the message is outside its time window');
  const issued = await getRedis().getdel<{ address: string; agentId: number }>(`mcp:signin:${nonce}`);
  if (!issued || issued.address !== address.toLowerCase() || String(issued.agentId) !== agent) throw refuse('the nonce is unknown, already used or expired, or was issued for another address or agent');
  const signer = getAddress(address);
  const sig = signature as `0x${string}`;
  let valid = await verifyMessage({ address: signer, message, signature: sig }).catch(() => false);
  if (!valid) {
    // A smart account signs through its contract, which only the chain can check.
    await chainBudget(1, 'signin');
    valid = await client('mainnet').verifyMessage({ address: signer, message, signature: sig }).catch(() => false);
  }
  if (!valid) throw refuse('the signature is not from that address');

  const adapter = getAdapterAddress(1);
  if (!adapter) throw new Error('adapter address is not configured');
  await chainBudget(2, 'signin');
  const agentId = BigInt(agent);
  const [binding, controls] = await Promise.all([
    client('mainnet').readContract({ address: adapter, abi: BOOA_ADAPTER_ABI, functionName: 'bindingOf', args: [agentId] }).catch((e) => { if (refusal(e)) return null; throw e; }),
    client('mainnet').readContract({ address: adapter, abi: BOOA_ADAPTER_ABI, functionName: 'isController', args: [agentId, signer] }).catch((e) => { if (refusal(e)) return false; throw e; }),
  ]);
  if (!binding || binding.tokenContract.toLowerCase() !== BOOA_ETH_ADDRESS.toLowerCase()) throw new ToolError(`Agent #${agent} is not bound to a BOOA. Sign-in is for the agent of an awake BOOA.`);
  if (!controls) throw new ToolError(`${signer} does not control agent #${agent}: it neither holds BOOA #${binding.tokenId} nor has access from its holder. The holder gives access in My BOOAs under Agent access.`);
  return { address: signer, agentId: Number(agentId), booa: Number(binding.tokenId) };
}

const hashed = (token: string) => `mcp:session:${createHash('sha256').update(token).digest('hex')}`;

export async function openSession(address: string): Promise<string> {
  const token = randomBytes(32).toString('hex');
  await getRedis().set(hashed(token), getAddress(address), { ex: SESSION_S });
  return token;
}

export async function closeSession(token: string): Promise<void> {
  await getRedis().del(hashed(token));
}

export async function sessionAddress(token: string): Promise<`0x${string}`> {
  const address = await getRedis().get<string>(hashed(token));
  if (!address) throw new ToolError('Sign in first: sign_in_start, sign the message with the agent\'s wallet, sign_in_finish. A session lasts thirty minutes.');
  return getAddress(address);
}

const ERC721 = parseAbi(['function ownerOf(uint256 tokenId) view returns (address)']);

/** Whether an address holds a BOOA, was given permission for it by the holder, or neither. Read from the chain now. */
export async function booaAccess(id: number, address: string, share: Share = 'open'): Promise<{ holder: string; role: 'holder' | 'permitted' | 'none' }> {
  await chainBudget(2, share);
  const holder = (await client('mainnet').readContract({ address: BOOA_ETH_ADDRESS, abi: ERC721, functionName: 'ownerOf', args: [BigInt(id)] }).catch((e) => {
    if (refusal(e)) throw new ToolError(`BOOA #${id} is not on Ethereum yet. Its holder has to migrate it first (booa.app/migrate).`);
    throw e;
  })).toLowerCase();
  if (holder === address.toLowerCase()) return { holder, role: 'holder' };
  const permitted = await client('mainnet').readContract({
    address: DELEGATE_REGISTRY, abi: DELEGATE_REGISTRY_ABI, functionName: 'checkDelegateForERC721',
    args: [getAddress(address), getAddress(holder), BOOA_ETH_ADDRESS, BigInt(id), MANAGE_RIGHTS],
  });
  return { holder, role: permitted ? 'permitted' : 'none' };
}

export interface PreparedTx {
  to: `0x${string}`;
  value: '0x0';
  data: `0x${string}`;
  chainId: number;
  chain: `eip155:${number}`;
  from: `0x${string}`;
  does: string;
  send: string;
  prepared_at: string;
}

interface Call { address: `0x${string}`; abi: Abi | readonly unknown[]; functionName: string; args: readonly unknown[] }

/** Words a contract, a holder or a caller wrote reach the calling model, so only plain characters of them are passed on. */
export const plain = (text: string, max = 80) => text.replace(/[^A-Za-z0-9 _:.,'()-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

/** The contract's own refusal, when that is what an error is; null for a read that simply failed. */
export function refusal(e: unknown): BaseError | null {
  return e instanceof BaseError
    ? e.walk((x) => x instanceof ContractFunctionRevertedError || x instanceof ContractFunctionZeroDataError || x instanceof ExecutionRevertedError) as BaseError | null
    : null;
}

/**
 * A contract call as an unsigned transaction. It is first tried on the chain as the sender; one the
 * contract would refuse is not returned.
 */
export async function prepared(chain: CardChain, call: Call, from: string, does: string, share: Share = 'open'): Promise<PreparedTx> {
  const sender = getAddress(from);
  await chainBudget(1, share);
  try {
    await client(chain).simulateContract({ account: sender, address: call.address, abi: call.abi as Abi, functionName: call.functionName, args: call.args });
  } catch (e) {
    const cause = refusal(e);
    if (!cause) throw e;
    const said = cause instanceof ContractFunctionRevertedError ? plain(cause.reason ?? cause.data?.errorName ?? '') : '';
    throw new ToolError(`The contract would refuse this from ${sender}${said ? ` (it says: "${said}")` : ''}. Nothing was prepared.`);
  }
  const chainId = CARD_CHAINS[chain].id;
  return {
    to: call.address,
    value: '0x0',
    data: encodeFunctionData({ abi: call.abi as Abi, functionName: call.functionName, args: call.args }),
    chainId,
    chain: `eip155:${chainId}`,
    from: sender,
    does,
    send: `Unsigned, for ${CARD_CHAINS[chain].name} only. Show the person what it does, then send it once and unchanged with their wallet tool. It carries no ETH. It was checked against the chain when prepared; if it is not sent now, prepare it again instead of sending this one later. BOOA never signs or sends.`,
    prepared_at: new Date().toISOString(),
  };
}

export interface Note { tool: string; booa?: number; ok: boolean; why?: string }

/** What a signed-in address did through the connector. Tool names and outcomes only. */
export async function note(address: string, entry: Note): Promise<void> {
  const key = `mcp:log:${address.toLowerCase()}`;
  await getRedis().pipeline().lpush(key, { at: Date.now(), ...entry }).ltrim(key, 0, LOG_KEPT - 1).expire(key, LOG_S).exec().catch(() => null);
}

export async function activity(address: string): Promise<(Note & { at: number })[]> {
  return getRedis().lrange<Note & { at: number }>(`mcp:log:${address.toLowerCase()}`, 0, LOG_KEPT - 1);
}
