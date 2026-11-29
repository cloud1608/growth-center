// Deterministic tools the Copilot must call. The LLM never does arithmetic on raw rows — it calls these.
import { benchmarkSnapshot, workspaceSnapshot, Mode, THRESHOLDS } from '../snapshot';
import { benchmarkMetric, BENCH_METRICS, BENCH_DIMS, BENCH_FIELDS, HYGIENE } from '../benchmark';
import { betScorecard } from '../bets';
import { workspaceMetric, simulateShift, WS_METRICS, WS_DIMS, WorkspaceState, OWNERS, FEST, ASSUMPTIONS } from '../workspace';

export type Ctx = { mode: Mode; date: string; state: WorkspaceState; benchDate: string; wsDate: string };

const WS_FIELDS = ['campaigns.id', 'campaigns.name', 'campaigns.channel', 'campaigns.bet', 'campaigns.owner_id', 'campaigns.budget', 'campaigns.in_kind', 'campaigns.status', 'campaigns.planned_showup',
  'daily_metrics.spend', 'daily_metrics.impressions', 'daily_metrics.clicks', 'daily_metrics.sessions', 'daily_metrics.identified', 'daily_metrics.registrations', 'daily_metrics.confirmations',
  'daily_metrics.cancellations', 'daily_metrics.opt_outs', 'daily_metrics.engaged', 'daily_metrics.tickets_sold', 'daily_metrics.colleges_signed', 'daily_metrics.referral_confirms',
  'tasks.title', 'tasks.owner_id', 'tasks.deadline', 'tasks.priority', 'tasks.status'];

// Concepts people ask about that NO table contains. Matched before answering.
export const MISSING_CONCEPTS: { re: RegExp; concept: string; why: string }[] = [
  { re: /\b(engineering|commerce|arts|science|medical|law|management)\b.*\b(college|student|attendee|stream)s?\b|\b(stream|discipline|major|course of study|degree|faculty)\b/i, concept: 'college stream / course of study', why: 'People records carry person_id, person_type, first-touch source and campaign — no college name, stream, course or degree.' },
  { re: /\bage(d|s)?\b|\byear of study\b|\b(first|second|third|final)[- ]year\b|\bdate of birth\b/i, concept: 'age / year of study', why: 'No age, date of birth or year-of-study field exists.' },
  { re: /\b(gender|male|female|women|men|boys|girls)\b/i, concept: 'gender', why: 'No gender field exists (and display names must not be used to infer it).' },
  { re: /\b(which college|college name|institution name|from which college|per college attendance|attendees? (by|per) college)\b/i, concept: 'college / institution of each attendee', why: 'Attendees are not linked to a college in any table. (The workspace tracks only a count of colleges signed for the College Cup.)' },
  { re: /\b(revenue|ticket price|price paid|sales value|profit|gmv)\b/i, concept: 'ticket revenue / price paid', why: 'The benchmark has no ticketing or payment table; the workspace tracks ticket counts, not money received.' },
  { re: /\b(weather|rain|rainfall|temperature|monsoon)\b/i, concept: 'weather', why: 'No weather data is joined to any table.' },
  { re: /\b(competitor|competition spend|rival fest|other fests?)\b/i, concept: 'competitor activity / spend', why: 'No competitor data exists.' },
  { re: /\b(watch time|views|viewership|reels?|video|completion rate|creatives?|thumbnails?)\b/i, concept: 'creative / video performance (watch time, views)', why: 'Daily marketing has impressions, clicks, reach, sessions and spend per campaign-day — no creative-level or video metrics.' },
  { re: /\b(satisfaction|nps|net promoter|star rating|survey)\b/i, concept: 'satisfaction / NPS', why: 'No survey or feedback table exists.' },
  { re: /\b(city|cities|locality|pincode|pin code|distance travelled|suburb|hometown|neighbourhood)\b/i, concept: 'attendee location', why: 'No address, locality or distance field exists.' },
  { re: /\b(income|caste|religion)\b/i, concept: 'sensitive demographics', why: 'Not collected — and should not be inferred.' },
];

export const TOOL_DECLS = [
  { name: 'get_snapshot', description: 'Headline KPIs, targets in effect, funnel, projection and bottlenecks for a dataset at a snapshot date (end of day IST).', parameters: { type: 'object', properties: { dataset: { type: 'string', enum: ['benchmark', 'workspace'] }, date: { type: 'string', description: 'YYYY-MM-DD; omit for the date selected in the UI' } } } },
  { name: 'get_channel_table', description: 'Per-campaign table: spend, identified, registered, confirmed, show-up, opt-out rate, cost per confirmed, cost per (actual or projected) verified attendee, Scale/Watch/Fix/Stop badge and reason. Sort by a field.', parameters: { type: 'object', properties: { dataset: { type: 'string', enum: ['benchmark', 'workspace'] }, date: { type: 'string' }, sort_by: { type: 'string', enum: ['costPerVerified', 'costPerConfirmed', 'spend', 'verified', 'projectedVerified', 'showUp', 'optOutRate', 'engagedShare'] }, descending: { type: 'boolean' } } } },
  { name: 'query_metric', description: `Aggregate one metric grouped by a dimension. Benchmark metrics: ${BENCH_METRICS.join(', ')}; dims: ${BENCH_DIMS.join(', ')}. Workspace metrics: ${WS_METRICS.join(', ')}; dims: ${WS_DIMS.join(', ')}.`, parameters: { type: 'object', properties: { dataset: { type: 'string', enum: ['benchmark', 'workspace'] }, metric: { type: 'string' }, by: { type: 'string' }, date: { type: 'string' } }, required: ['metric', 'by'] } },
  { name: 'ratio_by', description: 'Compute numerator ÷ denominator per group (e.g. opt_outs/identified by campaign, reconfirmed_after_cancel/ever_cancelled by owner, spend/verified_attendees by channel). Returns each group with both parts.', parameters: { type: 'object', properties: { dataset: { type: 'string', enum: ['benchmark', 'workspace'] }, numerator: { type: 'string' }, denominator: { type: 'string' }, by: { type: 'string' }, date: { type: 'string' } }, required: ['numerator', 'denominator', 'by'] } },
  { name: 'simulate_reallocation', description: 'Workspace only: projected change in verified attendees if ₹amount of remaining budget moves from one campaign to another. Capped at the source campaign\'s remaining budget.', parameters: { type: 'object', properties: { from_campaign: { type: 'string', description: 'campaign id (e.g. W03) or name' }, to_campaign: { type: 'string' }, amount: { type: 'number' } }, required: ['from_campaign', 'to_campaign', 'amount'] } },
  { name: 'list_tasks', description: 'Current tasks / action items with owner, deadline, priority, status, linked campaign.', parameters: { type: 'object', properties: { status: { type: 'string', enum: ['todo', 'doing', 'done', 'any'] } } } },
  { name: 'propose_task', description: 'Draft a task for the user to CONFIRM in the UI. Never claims the task is saved. Use when the user asks to act or agrees to a recommendation.', parameters: { type: 'object', properties: { title: { type: 'string' }, campaign_id: { type: 'string' }, owner_id: { type: 'string', description: 'T03 Meera Iyer, T04 Arjun Verma, T05 Nisha Rao, T06 Dev Malhotra' }, deadline: { type: 'string', description: 'YYYY-MM-DD' }, priority: { type: 'string', enum: ['high', 'medium', 'low'] }, rationale: { type: 'string', description: 'cite the numbers that justify it' } }, required: ['title', 'owner_id', 'deadline', 'priority', 'rationale'] } },
  { name: 'check_data_availability', description: 'Before answering about any attribute (demographics, college, stream, revenue, weather, creative metrics…), check whether the datasets contain it. Returns available fields or what is missing.', parameters: { type: 'object', properties: { concept: { type: 'string' } }, required: ['concept'] } },
  { name: 'get_bet_scorecard', description: 'Workspace: the five strategy bets (College Cup, Squad Unlock, pay-per-scan, headline nights, sponsor media) with weighted priority score, leading indicator vs its scale/stop thresholds, live Scale/Change/Stop status, projected vs plan verified attendees, budget and the pre-agreed next action.', parameters: { type: 'object', properties: {} } },
  { name: 'get_weekly_trend', description: 'Workspace: week-by-week net confirmations vs the benchmark-paced plan, spend vs linear budget pace, tickets, plus last-7-days vs prior-7-days movers per campaign. Use for trend / momentum / "what changed" questions.', parameters: { type: 'object', properties: { date: { type: 'string' } } } },
  { name: 'get_data_hygiene', description: 'Benchmark data-cleaning report: duplicate IDs removed per table, person-type mix, shared display names, attendance filter definition.', parameters: { type: 'object', properties: {} } },
];

function resolveCampaign(state: WorkspaceState, q: string) {
  const s = String(q || '').toLowerCase().trim();
  return state.campaigns.find(c => c.id.toLowerCase() === s) || state.campaigns.find(c => c.name.toLowerCase().includes(s)) || state.campaigns.find(c => c.channel.toLowerCase().includes(s.replace(/\s+/g, '_')))
    || state.campaigns.find(c => s.split(/\s+/).some(w => w.length > 4 && c.name.toLowerCase().includes(w)));
}

export function runTool(name: string, args: any, ctx: Ctx): any {
  const ds: Mode = args?.dataset === 'benchmark' || args?.dataset === 'workspace' ? args.dataset : ctx.mode;
  const date = args?.date || (ds === 'benchmark' ? ctx.benchDate : ctx.wsDate);
  const snap = () => ds === 'benchmark' ? benchmarkSnapshot(date) : workspaceSnapshot(ctx.state, date);
  const cite = { dataset: ds, snapshot: `${date} end of day IST`, source: ds === 'benchmark' ? 'benchmark dataset (original Challenge A records, deduped)' : 'workspace store: campaigns + daily_metrics' };
  switch (name) {
    case 'get_snapshot': { const s = snap(); return { cite, label: s.label, event: s.event, targets: s.targets, kpis: s.kpis, funnel: s.funnel, projection: s.projection, bottlenecks: s.bottlenecks, assumptions: s.assumptions }; }
    case 'get_channel_table': {
      const s = snap(); const k = args?.sort_by || 'costPerVerified'; const desc = args?.descending !== false;
      const rows = s.channels.map(c => ({ id: c.id, name: c.name, owner: c.owner, status: c.status, budget: c.budget, spend: c.spend, identified: c.identified, registered: c.registered, confirmed: c.confirmed, cancelled: c.cancelled,
        verified: c.verified, projectedVerified: c.projectedVerified, showUp: c.showUp, showUpBasis: c.showUpBasis, optOutRate: c.optOutRate, engagedShare: c.engagedShare, costPerConfirmed: c.costPerConfirmed,
        costPerVerified: c.costPerVerified, costBasis: c.costBasis, badge: c.badge, badgeReason: c.badgeReason, extra: c.extra }))
        .sort((a: any, b: any) => ((b[k] ?? -Infinity) - (a[k] ?? -Infinity)) * (desc ? 1 : -1));
      return { cite, sorted_by: k, descending: desc, rows, thresholds: THRESHOLDS, note: ds === 'workspace' ? 'Event has not happened: verified = 0; cost per verified is PROJECTED (spend ÷ confirmed × expected show-up).' : (s.event.started ? 'Observed attendance.' : 'Pre-event snapshot: cost per verified is projected with an assumed 75% show-up.') };
    }
    case 'query_metric': {
      const out = ds === 'benchmark' ? benchmarkMetric(args.metric, args.by, date) : workspaceMetric(ctx.state, args.metric, args.by, date);
      return { cite, metric: args.metric, by: args.by, values: out, total: Object.values(out).reduce((a, b) => a + b, 0) };
    }
    case 'ratio_by': {
      const n = ds === 'benchmark' ? benchmarkMetric(args.numerator, args.by, date) : workspaceMetric(ctx.state, args.numerator, args.by, date);
      const d = ds === 'benchmark' ? benchmarkMetric(args.denominator, args.by, date) : workspaceMetric(ctx.state, args.denominator, args.by, date);
      const keys = Array.from(new Set([...Object.keys(n), ...Object.keys(d)])).sort();
      const rows = keys.map(k => ({ group: k, numerator: n[k] || 0, denominator: d[k] || 0, ratio: d[k] ? (n[k] || 0) / d[k] : null }));
      const N = rows.reduce((s, r) => s + r.numerator, 0), D = rows.reduce((s, r) => s + r.denominator, 0);
      return { cite, numerator: args.numerator, denominator: args.denominator, by: args.by, rows: rows.sort((a, b) => (b.ratio ?? -1) - (a.ratio ?? -1)), overall: { numerator: N, denominator: D, ratio: D ? N / D : null } };
    }
    case 'simulate_reallocation': {
      if (ds === 'benchmark' && ctx.mode === 'benchmark') {
        // Benchmark is historical: answer with an explicit counterfactual using the same elasticity model on benchmark unit economics.
        const s = benchmarkSnapshot(ctx.benchDate);
        const f = s.channels.find(c => c.id.toLowerCase() === String(args.from_campaign).toLowerCase() || c.name.toLowerCase().includes(String(args.from_campaign).toLowerCase()));
        const t = s.channels.find(c => c.id.toLowerCase() === String(args.to_campaign).toLowerCase() || c.name.toLowerCase().includes(String(args.to_campaign).toLowerCase()));
        if (!f || !t) return { error: 'Campaign not found in benchmark. Use ids C01–C07 or names.' };
        const yieldOf = (spend: number, base: typeof f) => { const v = base.verified || base.projectedVerified; return base.spend ? v * Math.pow(spend / base.spend, 1 - ASSUMPTIONS.elasticity) : 0; };
        const amt = Math.min(args.amount, f.spend);
        const dF = yieldOf(f.spend - amt, f) - (f.verified || f.projectedVerified), dT = yieldOf(t.spend + amt, t) - (t.verified || t.projectedVerified);
        return { cite, counterfactual: true, moved: amt, from: { id: f.id, name: f.name, verified: f.verified, delta: Math.round(dF) }, to: { id: t.id, name: t.name, verified: t.verified, delta: Math.round(dT) }, netVerifiedDelta: Math.round(dF + dT), method: `Hindsight counterfactual on benchmark unit economics: verified ∝ spend^(1−${ASSUMPTIONS.elasticity}) per channel (assumed diminishing returns). Not observed.` };
      }
      const f = resolveCampaign(ctx.state, args.from_campaign), t = resolveCampaign(ctx.state, args.to_campaign);
      if (!f || !t) return { error: `Campaign not found. Workspace ids: ${ctx.state.campaigns.map(c => c.id + ' ' + c.name).join('; ')}` };
      return { cite: { ...cite, dataset: 'workspace' }, ...simulateShift(ctx.state, ctx.wsDate, f.id, t.id, Number(args.amount)) };
    }
    case 'list_tasks': {
      const st = args?.status && args.status !== 'any' ? args.status : null;
      return { cite: { source: 'workspace store: tasks' }, tasks: ctx.state.tasks.filter(t => !st || t.status === st).map(t => ({ ...t, owner: OWNERS.find(o => o.id === t.owner_id)?.name })) };
    }
    case 'propose_task': {
      const c = args.campaign_id ? resolveCampaign(ctx.state, args.campaign_id) : null;
      const owner = OWNERS.find(o => o.id === args.owner_id || o.name.toLowerCase().includes(String(args.owner_id || '').toLowerCase())) || (c ? OWNERS.find(o => o.id === c.owner_id) : OWNERS[0]);
      const draft = { title: String(args.title).slice(0, 140), campaign_id: c?.id || null, owner_id: owner!.id, deadline: /^\d{4}-\d{2}-\d{2}$/.test(args.deadline) ? args.deadline : addDaysIso(ctx.wsDate, 3), priority: ['high', 'medium', 'low'].includes(args.priority) ? args.priority : 'medium', rationale: String(args.rationale || '') };
      return { status: 'DRAFT — awaiting user confirmation in the UI. Not saved yet.', draft };
    }
    case 'check_data_availability': {
      const q = String(args.concept || '');
      const miss = MISSING_CONCEPTS.find(m => m.re.test(q));
      const words = q.toLowerCase().split(/[^a-z_]+/).filter(w => w.length > 3);
      const hits = [...BENCH_FIELDS.map(f => 'benchmark.' + f), ...WS_FIELDS.map(f => 'workspace.' + f)].filter(f => words.some(w => f.toLowerCase().includes(w)));
      return miss ? { available: false, concept: miss.concept, reason: miss.why, closest_available: hits.slice(0, 8) } : { available: hits.length > 0 ? 'possibly' : 'unknown', matching_fields: hits.slice(0, 15), all_benchmark_fields: BENCH_FIELDS, workspace_fields: WS_FIELDS };
    }
    case 'get_bet_scorecard': { const s = workspaceSnapshot(ctx.state, ctx.wsDate); return { cite: { ...cite, dataset: 'workspace', snapshot: `${ctx.wsDate} end of day IST` }, weights: 'impact 30%, confidence 20%, cost efficiency 20%, speed to signal 15%, low risk 15% (scores 1–5)', bets: betScorecard(s), note: 'Projected values are forecasts, not observed attendance.' }; }
    case 'get_weekly_trend': {
      const s = workspaceSnapshot(ctx.state, args?.date || ctx.wsDate); const ser = s.series || [];
      const weeks: Record<string, any> = {};
      ser.forEach((d, i) => { const w = 'Wk ' + (Math.floor(i / 7) + 1); const o = (weeks[w] ||= { week: w, from: d.date, to: d.date, netConfirmed: 0, spend: 0, tickets: 0 }); o.to = d.date; o.netConfirmed += d.net; o.spend += d.spend; o.tickets += d.tickets; o.cumulative = d.cumulative; o.planCumulative = d.planCum; o.cumSpend = d.cumSpend; o.budgetPace = d.budgetPace; });
      const mv = s.channels.map(c => ({ id: c.id, name: c.name, last7: c.extra.conf7, prior7: c.extra.confPrev7, change: (c.extra.conf7 as number) - (c.extra.confPrev7 as number), changePct: c.extra.confPrev7 ? ((c.extra.conf7 as number) - (c.extra.confPrev7 as number)) / (c.extra.confPrev7 as number) : null, spend7: c.extra.spend7, optOutRate7: c.extra.optOutRate7 })).sort((a, b) => b.change - a.change);
      return { cite: { ...cite, dataset: 'workspace' }, weeks: Object.values(weeks), movers_last7_vs_prior7: mv, note: 'planCumulative = sum of active campaigns\' plan confirmed × benchmark registration-pacing share at that days-to-event (a prior, not a target). Movers include ticket sales for W09.' };
    }
    case 'get_data_hygiene': return { cite: { source: 'benchmark raw vs deduped rows' }, hygiene: HYGIENE, attendance_definition: 'distinct person_id where person_type = external AND result = admitted AND verification = verified, at or before snapshot; walk-ins = admitted with null campaign_id' };
    default: return { error: 'unknown tool ' + name };
  }
}
const addDaysIso = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
export { FEST };
