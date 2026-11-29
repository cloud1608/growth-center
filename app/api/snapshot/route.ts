import { safe } from '../../../lib/api'; import { loadState } from '../../../lib/store'; import { benchmarkSnapshot, workspaceSnapshot } from '../../../lib/snapshot';
import { date } from '../../../lib/validate'; import { FEST } from '../../../lib/workspace';
export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  return safe(async () => {
    const u = new URL(req.url); const mode = u.searchParams.get('mode') === 'benchmark' ? 'benchmark' : 'workspace'; const raw = u.searchParams.get('date');
    return mode === 'benchmark' ? benchmarkSnapshot(date(raw, '2025-04-20', '2025-01-01', '2025-04-30')) : workspaceSnapshot(await loadState(), date(raw, '2027-01-24', '2026-11-01', FEST.end));
  });
}
