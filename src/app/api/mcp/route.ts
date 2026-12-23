import { NextResponse } from 'next/server';
import { mcpHandler } from '@/lib/server/mcp-server';

export const maxDuration = 30;

/**
 * POST /api/mcp
 *
 * The BOOA connector, a remote MCP server for chat apps. It offers the same actions as
 * /api/v1/actions: reading is open, preparing a change to an awake BOOA needs a sign-in as its
 * agent. It never signs or sends.
 */
export async function POST(req: Request) {
  // The SDK reads only a JSON body. A page on another site cannot send one without a preflight, and
  // the middleware answers that preflight for this path with no CORS leave.
  // A list of messages would count as one request against the limit for an address, so it is refused.
  if (Array.isArray(await req.clone().json().catch(() => null))) {
    return NextResponse.json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Send one message in a request.' } }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  return mcpHandler.fetch(req);
}
