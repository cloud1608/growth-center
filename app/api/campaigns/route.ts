import { safe } from '../../../lib/api'; import { upsertCampaign, deleteCampaign, loadState } from '../../../lib/store';
import { body, str, numIn, oneOf, owner, fail, CAMPAIGN_ID_RE } from '../../../lib/validate';
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  return safe(async () => {
    const b = await body(req);
    const id = str(b.id, 'id', 12, true).toUpperCase(); if (!CAMPAIGN_ID_RE.test(id)) fail('id may contain only letters, digits, - and _ (max 12)');
    const s = await loadState(); const prev: any = s.campaigns.find(c => c.id === id);
    if (b.create && prev) fail(`Campaign ${id} already exists. Pick a new id.`);
    if (!b.create && !prev) fail(`Campaign ${id} not found`);
    const base: any = prev || { channel: 'other', bet: 'Non-bet', kind: 'standard', notes: '', in_kind: 0 };
    const c: any = {
      ...base, id,
      name: str(b.name ?? base.name, 'name', 80, true),
      channel: str(b.channel ?? base.channel, 'channel', 40) || 'other',
      owner_id: owner(b.owner_id ?? base.owner_id ?? 'T03'),
      budget: numIn(b.budget ?? base.budget, 'budget', 0, 5_000_000, 0),
      in_kind: numIn(b.in_kind ?? base.in_kind, 'in_kind', 0, 5_000_000, 0),
      status: oneOf(b.status ?? base.status, 'status', ['active', 'paused', 'stopped'] as const, 'active'),
      planned_showup: numIn(b.planned_showup ?? base.planned_showup, 'planned_showup', 0.01, 1, 0.8),
      plan_confirmed: Math.round(numIn(b.plan_confirmed ?? base.plan_confirmed, 'plan_confirmed', 0, 100_000, 0)),
      notes: str(b.notes ?? base.notes, 'notes', 300),
    };
    return upsertCampaign(c);
  });
}
export async function DELETE(req: Request) {
  return safe(async () => { const id = new URL(req.url).searchParams.get('id'); if (!id || !CAMPAIGN_ID_RE.test(id)) fail('valid id required'); await deleteCampaign(id!); return { deleted: id }; });
}
