import { safe } from '../../../lib/api'; import { upsertMetric, deleteMetric, loadState } from '../../../lib/store';
import { body, isDate, numIn, fail, WS_RANGE } from '../../../lib/validate';
export const dynamic = 'force-dynamic';
const F = ['spend', 'impressions', 'clicks', 'sessions', 'identified', 'registrations', 'confirmations', 'cancellations', 'opt_outs', 'engaged', 'tickets_sold', 'colleges_signed', 'referral_confirms'];
export async function POST(req: Request) {
  return safe(async () => {
    const b = await body(req);
    if (!isDate(b.date)) fail('date (YYYY-MM-DD) required');
    if (b.date < WS_RANGE.min || b.date > WS_RANGE.max) fail(`date must fall inside the campaign window ${WS_RANGE.min} → ${WS_RANGE.max}`);
    const s = await loadState(); if (!s.campaigns.some(c => c.id === b.campaign_id)) fail('unknown campaign_id');
    const m: any = { campaign_id: b.campaign_id, date: b.date };
    for (const k of F) m[k] = Math.round(numIn(b[k], k.replace(/_/g, ' '), 0, k === 'impressions' ? 1e9 : 1e7, 0));
    if (m.cancellations > m.confirmations) fail('cancellations cannot exceed confirmations on the same day');
    if (m.engaged > m.confirmations) fail('engaged cannot exceed confirmations');
    if (m.confirmations > m.registrations && m.registrations > 0) fail('confirmations cannot exceed registrations');
    return upsertMetric(m);
  });
}
export async function DELETE(req: Request) {
  return safe(async () => { const u = new URL(req.url); const c = u.searchParams.get('campaign_id'), d = u.searchParams.get('date'); if (!c || !isDate(d)) fail('campaign_id and date required'); await deleteMetric(c!, d!); return { deleted: [c, d] }; });
}
