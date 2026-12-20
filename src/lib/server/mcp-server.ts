// The MCP connector: the same actions, offered as tools to chat apps that cannot call HTTP or write
// files themselves. The protocol is the official SDK's; this file only hands it the action list.

import { createMcpHandler, fromJsonSchema, McpServer, type JsonSchemaType } from '@modelcontextprotocol/server';
import { getIP } from '@/lib/ratelimit';
import { runAction } from '@/lib/server/action';
import { ACTIONS, INSTRUCTIONS, actionGate } from '@/lib/server/actions';

export const mcpHandler = createMcpHandler((ctx) => {
  const ip = ctx.requestInfo ? getIP(ctx.requestInfo) : '';
  // The list of tools never changes while a client is connected, so nothing is offered to listen to:
  // a listening stream would hold a function open for nothing.
  const server = new McpServer({ name: 'booa', title: 'BOOA', version: '1.0.0' }, { instructions: INSTRUCTIONS, capabilities: { tools: { listChanged: false } } });
  for (const action of ACTIONS) {
    server.registerTool(action.name, {
      title: action.title,
      description: action.description,
      inputSchema: fromJsonSchema<Record<string, unknown>>(action.inputSchema as unknown as JsonSchemaType),
      annotations: action.annotations,
    }, async (args) => {
      const out = await runAction(action, args, { ip }, actionGate);
      return out.ok
        ? { content: [{ type: 'text' as const, text: JSON.stringify(out.result) }] }
        : { content: [{ type: 'text' as const, text: out.message }], isError: true };
    });
  }
  return server;
}, { responseMode: 'json' });
