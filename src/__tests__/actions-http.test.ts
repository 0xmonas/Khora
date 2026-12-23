import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const ran = vi.hoisted(() => ({ echo: vi.fn(), secret: vi.fn(), start: vi.fn(), finish: vi.fn(), gate: vi.fn() }));
vi.mock('@/lib/ratelimit', () => ({ getIP: () => '1.2.3.4' }));
vi.mock('@/lib/server/actions', () => {
  const read = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };
  const obj = (properties: Record<string, unknown>, required: string[]) => ({ type: 'object', properties, required, additionalProperties: false });
  const ACTIONS = [
    { name: 'echo', title: 'Echo', description: 'Says it back.', inputSchema: obj({ id: { type: 'integer', minimum: 0, maximum: 9 } }, ['id']), annotations: read, run: async (a: unknown) => { ran.echo(a); return { got: a }; } },
    { name: 'secret', title: 'Secret', description: 'Needs a session.', inputSchema: obj({ session: { type: 'string', pattern: '^[0-9a-f]{4}$' } }, ['session']), annotations: read, run: async (a: unknown) => { ran.secret(a); return { ok: 1 }; } },
    { name: 'sign_in_start', title: 'Start', description: 'Start.', inputSchema: obj({ address: { type: 'string' }, agent_id: { type: 'integer' } }, ['address', 'agent_id']), annotations: read, run: async (a: unknown) => ran.start(a) },
    { name: 'sign_in_finish', title: 'Finish', description: 'Finish.', inputSchema: obj({ message: { type: 'string' }, signature: { type: 'string' } }, ['message', 'signature']), annotations: read, run: async (a: unknown) => ran.finish(a) },
  ];
  return { ACTIONS, INSTRUCTIONS: 'Read first.', actionGate: async () => ran.gate(), needsSignIn: (a: { inputSchema: { required?: string[] } }) => (a.inputSchema.required ?? []).includes('session') };
});

import { GET as list } from '@/app/api/v1/actions/route';
import { POST as call } from '@/app/api/v1/actions/[name]/route';
import { POST as nonce } from '@/app/api/siwa/nonce/route';
import { POST as verify } from '@/app/api/siwa/verify/route';
import { POST as mcp } from '@/app/api/mcp/route';
import { ToolError } from '@/lib/server/action';

const json = { 'content-type': 'application/json' };
const post = (name: string, body: unknown, headers: Record<string, string> = json, raw?: string) =>
  call(new Request(`https://www.booa.app/api/v1/actions/${name}`, { method: 'POST', headers, body: raw ?? JSON.stringify(body) }), { params: Promise.resolve({ name }) });
const REGISTRY = 'eip155:1:0x8004A169FB4a3325136EB29fA0ceB6D2e539a432';

beforeEach(() => { vi.clearAllMocks(); ran.gate.mockResolvedValue(null); });

describe('actions over HTTP', () => {
  it('lists every action with what it takes and whether it needs a sign-in', async () => {
    const body = await (await list(new NextRequest('https://www.booa.app/api/v1/actions'))).json();
    expect(body.actions.map((a: { name: string; needs_sign_in: boolean }) => [a.name, a.needs_sign_in])).toEqual([['echo', false], ['secret', true], ['sign_in_start', false], ['sign_in_finish', false]]);
    expect(body.actions[0]).toMatchObject({ title: 'Echo', input: { type: 'object', required: ['id'] } });
    expect(body.actions[0].run).toBeUndefined();
    expect((await list(new NextRequest('https://www.booa.app/api/v1/actions?x=1'))).status).toBe(400);
  });

  it('runs an action with the JSON body and answers with its result', async () => {
    const res = await post('echo', { id: 7 });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, result: { got: { id: 7 } } });
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('answers a refusal as 422 with the words, and runs nothing', async () => {
    const bad = await post('echo', { id: 99 });
    expect(bad.status).toBe(422);
    expect((await bad.json()).ok).toBe(false);
    ran.gate.mockResolvedValue('Closed until tomorrow.');
    expect(await (await post('echo', { id: 1 })).json()).toEqual({ ok: false, error: 'Closed until tomorrow.' });
    expect(ran.echo).not.toHaveBeenCalled();
  });

  it('refuses an unknown action, a body that is not JSON and one that is too large', async () => {
    expect((await post('nope', {})).status).toBe(404);
    expect((await post('echo', null, { 'content-type': 'text/plain' }, '{"id":1}')).status).toBe(415);
    expect((await post('echo', null, json, '{nope')).status).toBe(400);
    expect((await post('echo', null, json, JSON.stringify({ id: 1, pad: 'x'.repeat(140_000) }))).status).toBe(413);
    expect(ran.echo).not.toHaveBeenCalled();
  });

  it('takes the session from the X-SIWA-Receipt header for signed-in actions only, and never over one in the body', async () => {
    await post('secret', {}, { ...json, 'x-siwa-receipt': 'abcd' });
    expect(ran.secret).toHaveBeenLastCalledWith({ session: 'abcd' });
    await post('secret', { session: '1234' }, { ...json, 'x-siwa-receipt': 'abcd' });
    expect(ran.secret).toHaveBeenLastCalledWith({ session: '1234' });
    await post('echo', { id: 1 }, { ...json, 'x-siwa-receipt': 'abcd' });
    expect(ran.echo).toHaveBeenLastCalledWith({ id: 1 });
  });
});

describe('Sign In With Agent over HTTP', () => {
  const send = (handler: typeof nonce, body: unknown) => handler(new Request('https://www.booa.app/api/siwa/x', { method: 'POST', headers: json, body: JSON.stringify(body) }));

  it('issues a nonce in SIWA\'s shape for an agent of our registry', async () => {
    ran.start.mockResolvedValue({ status: 'nonce_issued', nonce: 'abc12345', agentRegistry: REGISTRY, message: 'm' });
    const res = await send(nonce, { address: '0x1111111111111111111111111111111111111111', agentId: 50905, agentRegistry: REGISTRY });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: 'nonce_issued', nonce: 'abc12345' });
    expect(ran.start).toHaveBeenCalledWith({ address: '0x1111111111111111111111111111111111111111', agent_id: 50905 });
  });

  it('issues none for another registry or with fields missing', async () => {
    ran.start.mockResolvedValue({ status: 'nonce_issued', nonce: 'abc12345', agentRegistry: REGISTRY });
    expect((await send(nonce, { address: '0x1111111111111111111111111111111111111111', agentId: 1, agentRegistry: 'eip155:8453:0x8004A169FB4a3325136EB29fA0ceB6D2e539a432' })).status).toBe(400);
    expect((await send(nonce, { address: '0x1111111111111111111111111111111111111111' })).status).toBe(400);
  });

  it('answers a good signature with a receipt and a bad one with 401', async () => {
    ran.finish.mockResolvedValue({ session: 'f'.repeat(64), address: '0xabc', agent_id: 50905, booa: 398, expires_in_seconds: 1800 });
    const ok = await send(verify, { message: 'm', signature: '0x12' });
    expect(ok.status).toBe(200);
    const body = await ok.json();
    expect(body).toMatchObject({ success: true, status: 'authenticated', receipt: 'f'.repeat(64), agentId: 50905, agentRegistry: REGISTRY, verified: 'onchain', booa: 398 });
    expect(Date.parse(body.receiptExpiresAt)).toBeGreaterThan(Date.now() + 1_700_000);
    ran.finish.mockRejectedValue(new ToolError('does not control agent #50905'));
    const no = await send(verify, { message: 'm', signature: '0x12' });
    expect(no.status).toBe(401);
    expect(await no.json()).toEqual({ success: false, status: 'rejected', error: 'does not control agent #50905' });
    expect((await send(verify, { message: 'm' })).status).toBe(400);
  });

  it('reads only a body sent as JSON', async () => {
    for (const handler of [nonce, verify]) {
      const res = await handler(new Request('https://www.booa.app/api/siwa/x', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ message: 'm', signature: '0x12', address: '0x1111111111111111111111111111111111111111', agentId: 1 }) }));
      expect(res.status).toBe(415);
    }
    expect(ran.start).not.toHaveBeenCalled();
    expect(ran.finish).not.toHaveBeenCalled();
  });
});

describe('the MCP connector on the official SDK', () => {
  const rpc = async (body: unknown, headers: Record<string, string> = {}) => {
    const res = await mcp(new Request('https://www.booa.app/api/mcp', { method: 'POST', headers: { ...json, accept: 'application/json, text/event-stream', ...headers }, body: JSON.stringify(body) }));
    const text = await res.text();
    const data = text.startsWith('{') ? text : (text.split('\n').find((l) => l.startsWith('data: ')) ?? 'data: null').slice(6);
    return { status: res.status, body: JSON.parse(data) };
  };

  it('answers the older handshake with the server and its instructions', async () => {
    const { status, body } = await rpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } });
    expect(status).toBe(200);
    expect(body.result).toMatchObject({ protocolVersion: '2025-06-18', serverInfo: { name: 'booa', title: 'BOOA' }, instructions: 'Read first.' });
    expect(body.result.capabilities.tools).toBeDefined();
    expect(body.result.capabilities.tools.listChanged).not.toBe(true);
  });

  it('lists the actions as tools with their schema and hints', async () => {
    const { body } = await rpc({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
    const echo = body.result.tools.find((t: { name: string }) => t.name === 'echo');
    expect(body.result.tools.map((t: { name: string }) => t.name)).toEqual(['echo', 'secret', 'sign_in_start', 'sign_in_finish']);
    expect(echo).toMatchObject({ title: 'Echo', description: 'Says it back.', inputSchema: { type: 'object', required: ['id'] }, annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false } });
  });

  it('runs a tool, and reports bad arguments and refusals without running it', async () => {
    const ok = await rpc({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'echo', arguments: { id: 7 } } });
    expect(JSON.parse(ok.body.result.content[0].text)).toEqual({ got: { id: 7 } });
    expect(ok.body.result.isError).toBeFalsy();
    ran.echo.mockClear();
    const bad = await rpc({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'echo', arguments: { id: 99 } } });
    expect(bad.body.error ?? bad.body.result.isError).toBeTruthy();
    ran.gate.mockResolvedValue('Closed until tomorrow.');
    const closed = await rpc({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'echo', arguments: { id: 1 } } });
    expect(closed.body.result).toMatchObject({ isError: true, content: [{ type: 'text', text: 'Closed until tomorrow.' }] });
    expect(ran.echo).not.toHaveBeenCalled();
  });

  it('takes one message in a request, so every call is counted by the limit for its address', async () => {
    const message = (id: number) => ({ jsonrpc: '2.0', id, method: 'tools/call', params: { name: 'echo', arguments: { id } } });
    for (const list of [[message(1), message(2)], [message(1)], []]) {
      const { status, body } = await rpc(list);
      expect(status).toBe(400);
      expect(body.error.message).toMatch(/one message/i);
    }
    expect(ran.gate).not.toHaveBeenCalled();
    expect(ran.echo).not.toHaveBeenCalled();
  });

  it('reads only a body sent as JSON', async () => {
    const res = await mcp(new Request('https://www.booa.app/api/mcp', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: '{}' }));
    expect(res.status).toBe(415);
  });
});
