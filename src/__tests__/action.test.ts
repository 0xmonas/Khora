import { describe, it, expect, vi } from 'vitest';
import { mismatch, runAction, ToolError, type Action } from '@/lib/server/action';

const ran = vi.fn();
const echo: Action = {
  name: 'echo', title: 'Echo', description: 'Says it back.',
  inputSchema: { type: 'object', properties: { id: { type: 'integer', minimum: 0, maximum: 3332 }, word: { type: 'string', pattern: '^[a-z]+$', maxLength: 8 } }, required: ['id'], additionalProperties: false },
  annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  run: async (args) => { ran(args); return { got: args }; },
};
const breaks: Action = {
  ...echo, name: 'breaks',
  inputSchema: { type: 'object', properties: { how: { type: 'string', enum: ['told', 'crash'] } }, required: ['how'], additionalProperties: false },
  run: async (args) => { if (args.how === 'told') throw new ToolError('Not yours.'); throw new Error('https://rpc.example/v2/SECRETKEY failed'); },
};
const ctx = { ip: '1.2.3.4' };

describe('runAction', () => {
  it('runs an action and returns what it answered', async () => {
    expect(await runAction(echo, { id: 7, word: 'hi' }, ctx)).toEqual({ ok: true, result: { got: { id: 7, word: 'hi' } } });
  });

  it('does not run an action on arguments outside its schema', async () => {
    ran.mockClear();
    for (const args of [{ id: 3333 }, { id: 1.5 }, { id: '7' }, {}, { id: 1, extra: true }, { id: 1, word: 'HI' }, { id: 1, word: 'toolongword' }, [1], 'x']) {
      expect((await runAction(echo, args, ctx)).ok).toBe(false);
    }
    expect(ran).not.toHaveBeenCalled();
  });

  it('passes on what an action says is wrong, and hides what it did not mean to say', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await runAction(breaks, { how: 'told' }, ctx)).toEqual({ ok: false, message: 'Not yours.' });
    const crash = await runAction(breaks, { how: 'crash' }, ctx);
    expect(crash.ok).toBe(false);
    expect(JSON.stringify(crash)).not.toContain('SECRETKEY');
    expect(JSON.stringify(log.mock.calls)).not.toContain('SECRETKEY');
    log.mockRestore();
  });

  it('asks the gate before running', async () => {
    ran.mockClear();
    expect(await runAction(echo, { id: 1 }, ctx, async () => 'Closed until tomorrow.')).toEqual({ ok: false, message: 'Closed until tomorrow.' });
    expect(ran).not.toHaveBeenCalled();
  });
});

describe('mismatch', () => {
  it('does not take a name every object has for a field that was sent', () => {
    const schema = { type: 'object' as const, properties: { id: { type: 'integer' as const } }, required: ['id'], additionalProperties: false as const };
    expect(mismatch(schema, JSON.parse('{"id":1,"__proto__":{}}'))).toMatch(/not a known field/);
    expect(mismatch(schema, JSON.parse('{"id":1,"constructor":1}'))).toMatch(/not a known field/);
    expect(mismatch({ ...schema, required: ['toString'] }, { id: 1 })).toMatch(/required/);
  });

  it('checks lists item by item and stops at too many', () => {
    const list = { type: 'array' as const, maxItems: 2, items: { type: 'integer' as const, minimum: 0 } };
    expect(mismatch(list, [1, 2])).toBeNull();
    expect(mismatch(list, [1, -1])).toMatch(/too small/);
    expect(mismatch(list, [1, 2, 3])).toMatch(/too many/);
  });
});
