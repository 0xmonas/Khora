import type { NextRequest } from 'next/server';
import { cronRoute, runNew } from '@/lib/server/agent-index';

export const maxDuration = 60;

/** GET /api/agent-cards/cron/new — Vercel cron, every minute: the agents bound since the index was written. */
export const GET = (request: NextRequest) => cronRoute(request, runNew);
