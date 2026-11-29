import { safe } from '../../../lib/api'; import { upsertTask, deleteTask, loadState } from '../../../lib/store';
import { body, str, oneOf, owner, isDate, fail } from '../../../lib/validate';
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  return safe(async () => {
    const b = await body(req); const s = await loadState();
    const prev: any = b.id ? s.tasks.find(t => t.id === b.id) : null;
    if (b.id && !prev) fail('task not found');
    const campaign_id = b.campaign_id ? String(b.campaign_id) : null;
    if (campaign_id && !s.campaigns.some(c => c.id === campaign_id)) fail('unknown campaign_id');
    if (b.deadline && !isDate(b.deadline)) fail('deadline must be YYYY-MM-DD');
    const t: any = {
      id: prev?.id || 'T-' + String(Date.now()).slice(-6) + Math.floor(Math.random() * 90 + 10),
      title: str(b.title, 'title', 140, true), rationale: str(b.rationale, 'rationale', 1000),
      owner_id: owner(b.owner_id), campaign_id, deadline: b.deadline || null,
      priority: oneOf(b.priority, 'priority', ['high', 'medium', 'low'] as const, 'medium'),
      status: oneOf(b.status, 'status', ['todo', 'doing', 'done'] as const, 'todo'),
      source: prev?.source || oneOf(b.source, 'source', ['manual', 'copilot'] as const, 'manual'),
      created_at: prev?.created_at || new Date().toISOString(),
    };
    return upsertTask(t);
  });
}
export async function DELETE(req: Request) {
  return safe(async () => { const id = new URL(req.url).searchParams.get('id'); if (!id || id.length > 40) fail('id required'); await deleteTask(id!); return { deleted: id }; });
}
