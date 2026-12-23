// An action is one thing the site does for an agent: read something, or prepare an unsigned
// transaction. Each has a name, a JSON Schema for what it takes and a function. The same list is
// served twice: over plain HTTP for skills, and as tools of the MCP connector for chat apps.

import { AsyncLocalStorage } from 'node:async_hooks';

/** The network address an action is running for. Set here once, so no action can forget to pass it to the ceilings. */
export const callerIp = new AsyncLocalStorage<string>();

type Json = Record<string, unknown>;

export interface Schema {
  type: 'object' | 'string' | 'integer' | 'boolean' | 'array';
  description?: string;
  properties?: Record<string, Schema>;
  required?: string[];
  additionalProperties?: false;
  enum?: string[];
  pattern?: string;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
  items?: Schema;
  maxItems?: number;
}

export interface Action {
  name: string;
  title: string;
  description: string;
  inputSchema: Schema;
  annotations: { readOnlyHint: boolean; destructiveHint: boolean; idempotentHint?: boolean; openWorldHint: boolean };
  // Arguments have passed inputSchema before this runs.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  run: (args: any, ctx: { ip: string }) => Promise<unknown>;
}

/** Something the caller should be told in plain words. Anything else a tool throws stays with us. */
export class ToolError extends Error {}

/** Why `value` does not fit `schema`, or null when it does. */
export function mismatch(schema: Schema, value: unknown, at = 'arguments'): string | null {
  switch (schema.type) {
    case 'object': {
      if (typeof value !== 'object' || value === null || Array.isArray(value)) return `${at} must be an object`;
      const props = schema.properties ?? {};
      for (const key of schema.required ?? []) if (!Object.hasOwn(value, key)) return `${at}.${key} is required`;
      for (const [key, v] of Object.entries(value)) {
        if (!Object.hasOwn(props, key)) return `${at}.${key} is not a known field`;
        const bad = mismatch(props[key], v, `${at}.${key}`);
        if (bad) return bad;
      }
      return null;
    }
    case 'string':
      if (typeof value !== 'string') return `${at} must be text`;
      if (schema.maxLength !== undefined && value.length > schema.maxLength) return `${at} is too long`;
      if (schema.enum && !schema.enum.includes(value)) return `${at} must be one of: ${schema.enum.join(', ')}`;
      if (schema.pattern && !new RegExp(schema.pattern).test(value)) return `${at} is not in the expected form`;
      return null;
    case 'integer':
      if (typeof value !== 'number' || !Number.isInteger(value)) return `${at} must be a whole number`;
      if (schema.minimum !== undefined && value < schema.minimum) return `${at} is too small`;
      if (schema.maximum !== undefined && value > schema.maximum) return `${at} is too large`;
      return null;
    case 'boolean':
      return typeof value === 'boolean' ? null : `${at} must be true or false`;
    case 'array': {
      if (!Array.isArray(value)) return `${at} must be a list`;
      if (schema.maxItems !== undefined && value.length > schema.maxItems) return `${at} has too many items`;
      for (let i = 0; i < value.length; i++) {
        const bad = schema.items ? mismatch(schema.items, value[i], `${at}[${i}]`) : null;
        if (bad) return bad;
      }
      return null;
    }
  }
}

export type Outcome = { ok: true; result: unknown } | { ok: false; message: string };

/**
 * Runs one action: its arguments are checked against its schema, the gate is asked, and whatever
 * goes wrong comes back as words for the caller. Words a tool did not choose to say stay with us.
 */
export async function runAction(action: Action, args: unknown, ctx: { ip: string }, gate?: (action: Action) => Promise<string | null>): Promise<Outcome> {
  const bad = mismatch(action.inputSchema, args ?? {});
  if (bad) return { ok: false, message: bad };
  try {
    return await callerIp.run(ctx.ip, async (): Promise<Outcome> => {
      const closed = gate ? await gate(action) : null;
      if (closed) return { ok: false, message: closed };
      return { ok: true, result: await action.run(args ?? {}, ctx) };
    });
  } catch (e) {
    if (e instanceof ToolError) return { ok: false, message: e.message };
    // The message of an outside error can carry a keyed URL, so only its kind is kept.
    console.error('[action]', action.name, e instanceof Error ? e.name : 'error');
    return { ok: false, message: 'That did not work on our side. Nothing was changed. Try again in a moment.' };
  }
}
