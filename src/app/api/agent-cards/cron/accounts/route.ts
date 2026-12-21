import type { NextRequest } from 'next/server';
import { cronRoute, runAccounts } from '@/lib/server/agent-index';

export const maxDuration = 120;

/** GET /api/agent-cards/cron/accounts — Vercel cron, every ten minutes: every agent's NFT account checked again. */
export const GET = (request: NextRequest) => cronRoute(request, runAccounts);
