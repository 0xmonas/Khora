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
  return mcpHandler.fetch(req);
}
