// AI paint metrics for the last N days (default 7), from production Redis:
//   npx tsx --env-file=.env scripts/paint-ai-report.ts 14

import { paintAiDay, paintAiFailures } from '../src/lib/server/paint-ai-log';

async function main() {
  const days = Number(process.argv[2] ?? 7);
  for (let i = 0; i < days; i++) {
    const day = new Date(Date.now() - i * 86400_000).toISOString().slice(0, 10);
    const m = await paintAiDay(day);
    if (!m.requests) continue;
    const calls = m.model_calls ?? 0;
    const cost = ((m.tokens_in ?? 0) * 1.5 + (m.tokens_out ?? 0) * 30 + (m.tokens_thoughts ?? 0) * 7.5) / 1e6;
    const outcomes = Object.entries(m).filter(([k]) => k.startsWith('outcome:')).map(([k, v]) => `${k.slice(8)} ${v}`).join(', ');
    console.log(`${day}  requests ${m.requests}  free ${m['mode:free'] ?? 0}  byok ${m['mode:byok'] ?? 0}  model calls ${calls}`
      + `  avg model ${calls ? Math.round((m.ms_model ?? 0) / calls / 100) / 10 : 0}s  avg total ${Math.round((m.ms_total ?? 0) / m.requests / 100) / 10}s`
      + `  px ${m.px ?? 0}  our cost $${cost.toFixed(4)}  [${outcomes}]`);
  }
  const since = new Date(Date.now() - days * 86400_000).toISOString();
  for (const f of (await paintAiFailures()).filter((x) => x.at >= since)) {
    console.log(`${f.at}  BOOA #${f.tokenId}  ${f.mode}  ${f.outcome}${f.reason ? ` (${f.reason})` : ''}`);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
