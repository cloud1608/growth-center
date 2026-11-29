import { safe } from '../../../lib/api'; import { loadState, upsertCampaign } from '../../../lib/store'; import { simulateShift, asOfDate, FEST } from '../../../lib/workspace';
import { body, date, numIn, fail, WS_RANGE } from '../../../lib/validate';
export const dynamic = 'force-dynamic';
// POST {from,to,amount,date} → projection. With apply:true both budgets are written in one request (no half-applied moves).
export async function POST(req: Request) {
  return safe(async () => {
    const b = await body(req);
    if (!b.from || !b.to) fail('from and to are required'); if (b.from === b.to) fail('Pick two different campaigns');
    const amount = numIn(b.amount, 'amount', 1, 10_000_000);
    const s = await loadState(); const d = asOfDate(s, date(b.date, WS_RANGE.min, WS_RANGE.min, FEST.end));
    const r = simulateShift(s, d, String(b.from), String(b.to), amount);
    if (!b.apply) return r;
    if (!r.moved) fail('Nothing to move: the source campaign has no unspent budget');
    const f = s.campaigns.find(c => c.id === r.from.id)!, t = s.campaigns.find(c => c.id === r.to.id)!;
    await upsertCampaign({ ...f, budget: f.budget - r.moved }); await upsertCampaign({ ...t, budget: t.budget + r.moved });
    return { ...r, applied: true };
  });
}
