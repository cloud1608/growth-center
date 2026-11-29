// Persistence adapter. Supabase (server-side, service-role key) when env vars are set; otherwise a local JSON file
// (.data/workspace.json) for `npm run dev` on your laptop. The benchmark dataset is never written to.
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';
import { seedState, WorkspaceState, Campaign, Metric, Task } from './workspace';

const URL = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
export const STORE_KIND: 'supabase' | 'file' = URL && KEY ? 'supabase' : 'file';

let sb: SupabaseClient | null = null;
function client() { if (!sb) sb = createClient(URL!, KEY!, { auth: { persistSession: false } }); return sb; }

const FILE = path.join(process.cwd(), '.data', 'workspace.json');
let mem: WorkspaceState | null = null;
function fileLoad(): WorkspaceState {
  if (mem) return mem;
  try { mem = JSON.parse(fs.readFileSync(FILE, 'utf8')); return mem!; } catch { mem = seedState(); fileSave(); return mem; }
}
function fileSave() { try { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(mem)); } catch { /* read-only FS: memory only */ } }

async function sbSeedIfEmpty() {
  const c = client(); const { count, error } = await c.from('campaigns').select('id', { count: 'exact', head: true });
  if (error) throw new Error('Supabase error: ' + error.message + ' — did you run supabase/schema.sql?');
  if ((count || 0) > 0) return;
  const s = seedState();
  await must(c.from('campaigns').insert(s.campaigns));
  for (let i = 0; i < s.metrics.length; i += 500) await must(c.from('daily_metrics').insert(s.metrics.slice(i, i + 500)));
  await must(c.from('tasks').insert(s.tasks));
}
async function must<T = any>(p: PromiseLike<any>): Promise<T> { const r: any = await p; if (r.error) throw new Error(r.error.message); return r.data; }

export async function loadState(): Promise<WorkspaceState> {
  if (STORE_KIND === 'file') return JSON.parse(JSON.stringify(fileLoad()));
  await sbSeedIfEmpty(); const c = client();
  const [camps, tasks] = await Promise.all([must<any[]>(c.from('campaigns').select('*').order('id')), must<any[]>(c.from('tasks').select('*').order('created_at'))]);
  const metrics: any[] = [];
  for (let from = 0; ; from += 1000) { const page = await must<any[]>(c.from('daily_metrics').select('*').order('campaign_id').order('date').range(from, from + 999)); metrics.push(...(page || [])); if (!page || page.length < 1000) break; }
  return { campaigns: camps as Campaign[], tasks: tasks as Task[], metrics: metrics.map(m => ({ ...m, date: String(m.date).slice(0, 10) })) as Metric[] };
}

export async function upsertCampaign(c: Campaign) {
  c.updated_at = new Date().toISOString();
  if (STORE_KIND === 'file') { const s = fileLoad(); const i = s.campaigns.findIndex(x => x.id === c.id); if (i >= 0) s.campaigns[i] = c; else s.campaigns.push(c); fileSave(); return c; }
  await must(client().from('campaigns').upsert(c)); return c;
}
export async function deleteCampaign(id: string) {
  if (STORE_KIND === 'file') { const s = fileLoad(); s.campaigns = s.campaigns.filter(c => c.id !== id); s.metrics = s.metrics.filter(m => m.campaign_id !== id); s.tasks.forEach(t => { if (t.campaign_id === id) t.campaign_id = null; }); fileSave(); return; }
  const c = client(); await must(c.from('daily_metrics').delete().eq('campaign_id', id)); await must(c.from('tasks').update({ campaign_id: null }).eq('campaign_id', id)); await must(c.from('campaigns').delete().eq('id', id));
}
export async function upsertMetric(m: Metric) {
  if (STORE_KIND === 'file') { const s = fileLoad(); const i = s.metrics.findIndex(x => x.campaign_id === m.campaign_id && x.date === m.date); if (i >= 0) s.metrics[i] = m; else s.metrics.push(m); fileSave(); return m; }
  await must(client().from('daily_metrics').upsert(m, { onConflict: 'campaign_id,date' })); return m;
}
export async function deleteMetric(campaign_id: string, date: string) {
  if (STORE_KIND === 'file') { const s = fileLoad(); s.metrics = s.metrics.filter(x => !(x.campaign_id === campaign_id && x.date === date)); fileSave(); return; }
  await must(client().from('daily_metrics').delete().eq('campaign_id', campaign_id).eq('date', date));
}
export async function upsertTask(t: Task) {
  t.updated_at = new Date().toISOString();
  if (STORE_KIND === 'file') { const s = fileLoad(); const i = s.tasks.findIndex(x => x.id === t.id); if (i >= 0) s.tasks[i] = t; else s.tasks.push(t); fileSave(); return t; }
  await must(client().from('tasks').upsert(t)); return t;
}
export async function deleteTask(id: string) {
  if (STORE_KIND === 'file') { const s = fileLoad(); s.tasks = s.tasks.filter(t => t.id !== id); fileSave(); return; }
  await must(client().from('tasks').delete().eq('id', id));
}
export async function resetWorkspace() {
  if (STORE_KIND === 'file') { mem = seedState(); fileSave(); return; }
  const c = client(); await must(c.from('daily_metrics').delete().neq('campaign_id', '')); await must(c.from('tasks').delete().neq('id', '')); await must(c.from('campaigns').delete().neq('id', ''));
  await sbSeedIfEmpty();
}
