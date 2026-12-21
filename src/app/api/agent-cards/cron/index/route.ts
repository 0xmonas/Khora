import type { NextRequest } from 'next/server';
import { cronRoute, runIndex } from '@/lib/server/agent-index';

export const maxDuration = 300;

/**
 * GET /api/agent-cards/cron/index
 *
 * Vercel cron runs this every hour: every registered agent from Adapterscan, which of their NFTs have an
 * opened Tokenbound account, and each collection's living supply, written to Redis for Agent Cards.
 * Auth: Vercel sends `Authorization: Bearer $CRON_SECRET`; anything else is refused.
 */
export const GET = (request: NextRequest) => cronRoute(request, runIndex);
