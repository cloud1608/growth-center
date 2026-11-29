// 2027 workspace: campaigns, daily metrics and tasks for the Mumbai Inter-College Fest 2027.
// Seed data is SIMULATED (deterministic) from the strategy plan; every dashboard number is recomputed from the stored rows.
import { REG_CURVE, BENCH_CHANNEL_SHOWUP } from './benchmark';

export const FEST = { name: 'Mumbai Inter-College Fest 2027', start: '2027-02-26', end: '2027-02-28', campaignStart: '2026-12-07', campaignEnd: '2027-02-25', seedAsOf: '2027-01-24' };
export const OWNERS = [
  { id: 'T03', name: 'Meera Iyer' }, { id: 'T04', name: 'Arjun Verma' }, { id: 'T05', name: 'Nisha Rao' }, { id: 'T06', name: 'Dev Malhotra' },
];
export const TARGETS = { base: 14988, stretch: 19936, budget: 1240000, stretchBudget: 1505000, targetCac: 83, version: 'Plan v1 (locked 29 Nov 2026)', effective_at: '2026-11-29' };
export const ASSUMPTIONS = {
  elasticity: 0.35, // CAC rises 27% per doubling of spend
  gateRegistrationRate: 0.10, // on-spot gate registrations as share of other verified attendees
  headlineIncrementalShare: 0.35, // share of headline-night ticket buyers who would not otherwise attend
  headlineCapacity: 7500, // 2 nights x 3,750 (hard cap 6,200/night)
  plannedEngagedShare: 0.55, // planned share of confirmed registrants with brochure/question engagement
  engagedShowupElasticity: 0.3,
};

export type Campaign = {
  id: string; name: string; channel: string; bet: string; owner_id: string; budget: number; in_kind: number;
  status: 'active' | 'paused' | 'stopped'; planned_showup: number; plan_confirmed: number; kind: 'standard' | 'tickets' | 'contingent';
  notes: string; updated_at?: string;
};
export type Metric = {
  campaign_id: string; date: string; spend: number; impressions: number; clicks: number; sessions: number; identified: number;
  registrations: number; confirmations: number; cancellations: number; opt_outs: number; engaged: number; tickets_sold: number;
  colleges_signed: number; referral_confirms: number;
};
export type Task = {
  id: string; title: string; campaign_id: string | null; owner_id: string; deadline: string; priority: 'high' | 'medium' | 'low';
  status: 'todo' | 'doing' | 'done'; rationale: string; source: 'manual' | 'copilot' | 'seed'; created_at: string; updated_at?: string;
};
export type WorkspaceState = { campaigns: Campaign[]; metrics: Metric[]; tasks: Task[] };

export const SEED_CAMPAIGNS: Campaign[] = [
  { id: 'W01', name: 'Campus Ambassadors (pay-per-scan)', channel: 'ambassadors', bet: 'Pay-per-scan', owner_id: 'T05', budget: 160000, in_kind: 0, status: 'active', planned_showup: 0.84, plan_confirmed: 1145, kind: 'standard', notes: 'Stipend + per-scan bonus' },
  { id: 'W02', name: 'Paid Social (retargeting only)', channel: 'paid_social', bet: 'Non-bet', owner_id: 'T04', budget: 100000, in_kind: 0, status: 'active', planned_showup: 0.69, plan_confirmed: 608, kind: 'standard', notes: 'Retarget engaged visitors only' },
  { id: 'W03', name: 'Creator Collectives (pay-per-scan pilot)', channel: 'creators', bet: 'Pay-per-scan', owner_id: 'T05', budget: 60000, in_kind: 0, status: 'active', planned_showup: 0.70, plan_confirmed: 293, kind: 'standard', notes: 'Zero base, ₹40→₹60 per verified scan' },
  { id: 'W04', name: 'College Partnerships', channel: 'college_partners', bet: 'College Cup', owner_id: 'T03', budget: 260000, in_kind: 0, status: 'active', planned_showup: 0.917, plan_confirmed: 1673, kind: 'standard', notes: 'Feeds College Cup' },
  { id: 'W05', name: 'Squad Unlock Referrals', channel: 'referrals', bet: 'Squad Unlock', owner_id: 'T06', budget: 260000, in_kind: 0, status: 'active', planned_showup: 0.88, plan_confirmed: 1753, kind: 'standard', notes: 'Referrer paid on friend\'s gate scan' },
  { id: 'W06', name: 'Organic Search', channel: 'organic', bet: 'Non-bet', owner_id: 'T04', budget: 80000, in_kind: 0, status: 'active', planned_showup: 0.88, plan_confirmed: 699, kind: 'standard', notes: '' },
  { id: 'W07', name: 'Community Groups', channel: 'community', bet: 'Non-bet', owner_id: 'T05', budget: 80000, in_kind: 0, status: 'active', planned_showup: 0.90, plan_confirmed: 527, kind: 'standard', notes: 'Watch opt-out fatigue' },
  { id: 'W08', name: 'College Cup Contingents', channel: 'contingents', bet: 'College Cup', owner_id: 'T03', budget: 210000, in_kind: 0, status: 'active', planned_showup: 0.917, plan_confirmed: 4800, kind: 'contingent', notes: '150 colleges × 40, −20% overlap' },
  { id: 'W09', name: 'Headline Nights (ticketed)', channel: 'ticketing', bet: 'Headline nights', owner_id: 'T04', budget: 0, in_kind: 0, status: 'active', planned_showup: 0.35, plan_confirmed: 7500, kind: 'tickets', notes: 'Ticket- and sponsor-funded; 35% incremental' },
  { id: 'W10', name: 'Sponsor In-kind Media', channel: 'sponsor_media', bet: 'Sponsor reach', owner_id: 'T05', budget: 0, in_kind: 300000, status: 'active', planned_showup: 0.69, plan_confirmed: 1234, kind: 'standard', notes: 'Counted only when bundled with deals' },
];

// Deterministic PRNG so the seed is reproducible
function rng(seed: number) { return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }; }
const dayDiff = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
export const daysToEvent = (d: string) => dayDiff(d, FEST.start);
export const lastDataDate = (state: { metrics: { date: string }[] }) => state.metrics.reduce((m, r) => (r.date > m ? r.date : m), '') || FEST.seedAsOf;
// A date after the newest stored row has no data yet: compute as of the newest row, never as if days had passed with zero results.
export const asOfDate = (state: { metrics: { date: string }[] }, date: string) => { const last = lastDataDate(state); return date > last ? last : date; };
export const curveAt = (dte: number) => REG_CURVE[Math.max(0, Math.min(REG_CURVE.length - 1, dte))];

// Performance vs plan per campaign — the simulated "story" at Week 7.
const PERF: Record<string, number> = { W01: 1.0, W02: 0.82, W03: 0.5, W04: 1.06, W05: 1.38, W06: 0.95, W07: 0.92, W08: 1.15, W10: 0.55 };
const OPTOUT: Record<string, number> = { W02: 0.074, W07: 0.052 };
const ENGAGED: Record<string, number> = { W03: 0.34, W02: 0.42 };

export function seedState(): WorkspaceState {
  const r = rng(2027); const metrics: Metric[] = [];
  const days = dayDiff(FEST.campaignStart, FEST.seedAsOf);
  for (const c of SEED_CAMPAIGNS) {
    for (let i = 0; i <= days; i++) {
      const date = addDays(FEST.campaignStart, i); const dte = daysToEvent(date);
      const share = curveAt(dte) - curveAt(dte + 1); const noise = 0.75 + r() * 0.5;
      const sr = (x: number) => Math.floor(x + r()); // stochastic rounding keeps small daily counts unbiased
      let registrations = 0, confirmations = 0, tickets = 0, colleges = 0;
      if (c.kind === 'tickets') {
        if (date >= '2027-01-04') tickets = Math.round((date <= '2027-01-06' ? 213 : 58) * (0.85 + r() * 0.3));
      } else {
        const holiday = date >= '2026-12-24' && date <= '2027-01-01' ? 0.45 : 1;
        registrations = sr(c.plan_confirmed / 0.893 * share * (PERF[c.id] ?? 1) * noise * holiday * 1.25);
        let conf = 0; for (let k = 0; k < registrations; k++) if (r() < 0.893) conf++; confirmations = conf;
        if (c.kind === 'contingent' && r() < 0.35 && date <= '2027-01-20') colleges = 1 + Math.floor(r() * 3);
      }
      let cancellations = 0; for (let k = 0; k < confirmations; k++) if (r() < 0.07) cancellations++;
      const identified = sr(registrations / 0.80);
      const sessions = sr(identified * (6 + r() * 2));
      const impressions = c.kind === 'contingent' ? 0 : Math.round(identified * (220 + r() * 140));
      const spendShare = 1 / (dayDiff(FEST.campaignStart, FEST.campaignEnd) + 1);
      const spend = c.budget ? Math.round(c.budget * spendShare * (0.8 + r() * 0.4) * (c.id === 'W03' ? 1.15 : 1) / 50) * 50 : 0;
      metrics.push({
        campaign_id: c.id, date, spend, impressions, clicks: Math.round(sessions * 1.3), sessions, identified, registrations, confirmations, cancellations,
        opt_outs: sr(identified * (OPTOUT[c.id] ?? 0.03) * (0.7 + r() * 0.6)), engaged: sr(confirmations * (ENGAGED[c.id] ?? 0.56) * (0.9 + r() * 0.2)),
        tickets_sold: tickets, colleges_signed: colleges, referral_confirms: c.id === 'W05' ? sr(confirmations * 0.41) : 0,
      });
    }
  }
  const t0 = '2027-01-20T10:00:00';
  const tasks: Task[] = [
    { id: 'T-001', title: 'Sign 15 more colleges for College Cup heats', campaign_id: 'W08', owner_id: 'T03', deadline: '2027-01-31', priority: 'high', status: 'doing', rationale: 'Cup is the largest engine; heats need confirmed slots by Wk 9.', source: 'seed', created_at: t0 },
    { id: 'T-002', title: 'Book Night-2 artist after presale gate', campaign_id: 'W09', owner_id: 'T04', deadline: '2027-01-28', priority: 'high', status: 'todo', rationale: 'Presale cleared 60% in 72h.', source: 'seed', created_at: t0 },
    { id: 'T-003', title: 'Review creator collective scan contracts', campaign_id: 'W03', owner_id: 'T05', deadline: '2027-01-27', priority: 'medium', status: 'todo', rationale: 'Pilot Wk 4 gate.', source: 'seed', created_at: t0 },
    { id: 'T-004', title: 'Launch 2-friend squad variant in 5 colleges', campaign_id: 'W05', owner_id: 'T06', deadline: '2027-01-30', priority: 'medium', status: 'done', rationale: 'Test lower squad threshold.', source: 'seed', created_at: t0 },
  ];
  return { campaigns: SEED_CAMPAIGNS.map(c => ({ ...c })), metrics, tasks };
}

// ---------------------- engine ----------------------
export type WChannel = {
  id: string; name: string; channel: string; bet: string; owner_id: string; owner: string; status: string; kind: string;
  budget: number; in_kind: number; spend: number; impressions: number; clicks: number; sessions: number; identified: number; registered: number;
  confirmations: number; cancelled: number; confirmed: number; optOuts: number; engaged: number; tickets: number; colleges: number; referralConfirms: number;
  engagedShare: number | null; optOutRate: number | null; showUp: number; projectedConfirmed: number; projectedVerified: number; projectedSpend: number;
  costPerConfirmed: number | null; costPerVerified: number | null; projectedCostPerVerified: number | null; kFactor: number | null;
  remainingBudget: number;
};

export function projectCampaign(c: Campaign, agg: any, date: string, budgetOverride?: number) {
  const dte = daysToEvent(date) - 1; // remaining campaign days end the day before gates open
  const cum = curveAt(Math.max(0, dte));
  const budget = budgetOverride ?? c.budget;
  const active = c.status === 'active';
  const confirmed = agg.confirmations - agg.cancellations;
  const spendShareElapsed = Math.min(1, (dayDiff(FEST.campaignStart, date) + 1) / (dayDiff(FEST.campaignStart, FEST.campaignEnd) + 1));
  let projectedConfirmed = confirmed, projectedSpend = agg.spend, tickets = agg.tickets;
  if (c.kind === 'tickets') {
    const daily = agg.recentTickets / 7; const remaining = Math.max(0, dayDiff(date, FEST.campaignEnd));
    tickets = Math.min(ASSUMPTIONS.headlineCapacity, agg.tickets + (active ? daily * remaining : 0));
    return { projectedConfirmed: tickets, projectedVerified: tickets * ASSUMPTIONS.headlineIncrementalShare, projectedSpend: agg.spend, showUp: ASSUMPTIONS.headlineIncrementalShare, remainingBudget: 0 };
  }
  if (active && cum > 0) {
    const curveRemaining = confirmed / Math.max(cum, 0.02) - confirmed; // benchmark pacing prior
    if (c.budget > 0) {
      const paceRemSpend = Math.max(1, agg.spend / spendShareElapsed - agg.spend);
      const remBudget = Math.max(0, budget - agg.spend);
      const ratio = remBudget / paceRemSpend;
      projectedConfirmed = confirmed + curveRemaining * Math.pow(ratio, 1 - ASSUMPTIONS.elasticity);
      projectedSpend = agg.spend + remBudget;
    } else projectedConfirmed = confirmed + curveRemaining;
  }
  const engagedShare = agg.confirmations ? agg.engaged / agg.confirmations : ASSUMPTIONS.plannedEngagedShare;
  const showUp = Math.max(0.45, Math.min(0.95, c.planned_showup * Math.pow(Math.max(engagedShare, 0.05) / ASSUMPTIONS.plannedEngagedShare, ASSUMPTIONS.engagedShowupElasticity)));
  return { projectedConfirmed, projectedVerified: projectedConfirmed * showUp, projectedSpend, showUp, remainingBudget: Math.max(0, budget - agg.spend) };
}

export function aggregate(state: WorkspaceState, date: string) {
  const by: Record<string, any> = {};
  const recentFrom = addDays(date, -6);
  for (const m of state.metrics) {
    if (m.date > date) continue;
    const a = (by[m.campaign_id] ||= { spend: 0, impressions: 0, clicks: 0, sessions: 0, identified: 0, registrations: 0, confirmations: 0, cancellations: 0, opt_outs: 0, engaged: 0, tickets: 0, colleges: 0, referral: 0, recentTickets: 0, lastDate: '' });
    a.spend += m.spend; a.impressions += m.impressions; a.clicks += m.clicks; a.sessions += m.sessions; a.identified += m.identified; a.registrations += m.registrations;
    a.confirmations += m.confirmations; a.cancellations += m.cancellations; a.opt_outs += m.opt_outs; a.engaged += m.engaged; a.tickets += m.tickets_sold;
    a.colleges += m.colleges_signed; a.referral += m.referral_confirms; if (m.date >= recentFrom) a.recentTickets += m.tickets_sold; if (m.date > a.lastDate) a.lastDate = m.date;
  }
  return by;
}

export function workspaceCore(state: WorkspaceState, date: string) {
  const agg = aggregate(state, date);
  const ownerName = (id: string) => OWNERS.find(o => o.id === id)?.name || id;
  const channels: WChannel[] = state.campaigns.map(c => {
    const a = agg[c.id] || { spend: 0, impressions: 0, clicks: 0, sessions: 0, identified: 0, registrations: 0, confirmations: 0, cancellations: 0, opt_outs: 0, engaged: 0, tickets: 0, colleges: 0, referral: 0, recentTickets: 0 };
    const p = projectCampaign(c, a, date);
    const confirmed = c.kind === 'tickets' ? a.tickets : a.confirmations - a.cancellations;
    const yieldNow = confirmed * p.showUp;
    return {
      id: c.id, name: c.name, channel: c.channel, bet: c.bet, owner_id: c.owner_id, owner: ownerName(c.owner_id), status: c.status, kind: c.kind,
      budget: c.budget, in_kind: c.in_kind, spend: a.spend, impressions: a.impressions, clicks: a.clicks, sessions: a.sessions, identified: a.identified, registered: a.registrations,
      confirmations: a.confirmations, cancelled: a.cancellations, confirmed, optOuts: a.opt_outs, engaged: a.engaged, tickets: a.tickets, colleges: a.colleges, referralConfirms: a.referral,
      engagedShare: a.confirmations ? a.engaged / a.confirmations : null, optOutRate: a.identified ? a.opt_outs / a.identified : null,
      showUp: p.showUp, projectedConfirmed: Math.round(p.projectedConfirmed), projectedVerified: Math.round(p.projectedVerified), projectedSpend: Math.round(p.projectedSpend),
      costPerConfirmed: confirmed && a.spend ? a.spend / confirmed : null, costPerVerified: yieldNow && a.spend ? a.spend / yieldNow : null,
      projectedCostPerVerified: p.projectedVerified && p.projectedSpend ? p.projectedSpend / p.projectedVerified : null,
      kFactor: c.id === 'W05' && a.confirmations ? a.referral / a.confirmations : null, remainingBudget: Math.round(p.remainingBudget),
    };
  });
  const attributedProjected = channels.reduce((s, c) => s + c.projectedVerified, 0);
  const gateReg = attributedProjected * ASSUMPTIONS.gateRegistrationRate;
  const sum = (k: keyof WChannel) => channels.reduce((s, c) => s + ((c[k] as number) || 0), 0);
  const nonTicket = channels.filter(c => c.kind !== 'tickets');
  const totals = {
    spend: sum('spend'), budget: sum('budget'), impressions: sum('impressions'), sessions: sum('sessions'), identified: sum('identified'), registered: sum('registered'),
    confirmed: nonTicket.reduce((s, c) => s + c.confirmed, 0), tickets: sum('tickets'), optOuts: sum('optOuts'), engaged: sum('engaged'),
    projectedVerified: Math.round(attributedProjected + gateReg), projectedGateRegistrations: Math.round(gateReg), projectedSpend: sum('projectedSpend'),
    verified: 0, lastDataDate: Object.values(agg).reduce((m: string, a: any) => (a.lastDate > m ? a.lastDate : m), ''),
  };
  return { channels, totals, agg };
}

// Reallocation simulator: shift ₹amount from one campaign to another; recompute projected verified attendees.
export function simulateShift(state: WorkspaceState, date: string, fromId: string, toId: string, amount: number) {
  const agg = aggregate(state, date);
  const f = state.campaigns.find(c => c.id === fromId), t = state.campaigns.find(c => c.id === toId);
  if (!f || !t) throw new Error('Unknown campaign id');
  const z = { spend: 0, confirmations: 0, cancellations: 0, engaged: 0, tickets: 0, recentTickets: 0 };
  const fa = agg[fromId] || z, ta = agg[toId] || z;
  const fRem = Math.max(0, f.budget - fa.spend);
  const moved = Math.min(amount, fRem);
  const before = { from: projectCampaign(f, fa, date), to: projectCampaign(t, ta, date) };
  const after = { from: projectCampaign(f, fa, date, f.budget - moved), to: projectCampaign(t, ta, date, t.budget + moved) };
  const dFrom = after.from.projectedVerified - before.from.projectedVerified, dTo = after.to.projectedVerified - before.to.projectedVerified;
  const net = (dFrom + dTo) * (1 + ASSUMPTIONS.gateRegistrationRate);
  return {
    requested: amount, moved, capped: moved < amount, fromRemainingBudget: fRem,
    from: { id: f.id, name: f.name, before: Math.round(before.from.projectedVerified), after: Math.round(after.from.projectedVerified), delta: Math.round(dFrom) },
    to: { id: t.id, name: t.name, before: Math.round(before.to.projectedVerified), after: Math.round(after.to.projectedVerified), delta: Math.round(dTo) },
    netVerifiedDelta: Math.round(net),
    method: `Remaining volume scales with (remaining budget ÷ pace-implied spend)^(1−${ASSUMPTIONS.elasticity}); show-up from each campaign's planned rate adjusted by engaged-share; +${ASSUMPTIONS.gateRegistrationRate * 100}% gate registrations. Projection, not observed.`,
  };
}

export const WS_METRICS = ['spend', 'budget', 'impressions', 'clicks', 'sessions', 'identified', 'registrations', 'confirmations', 'cancellations', 'confirmed_net', 'opt_outs', 'engaged', 'tickets_sold', 'colleges_signed', 'referral_confirms', 'projected_verified', 'projected_spend'] as const;
export const WS_DIMS = ['total', 'campaign', 'owner', 'channel', 'bet', 'week', 'date'] as const;
export function workspaceMetric(state: WorkspaceState, metric: string, by: string, date: string) {
  const out: Record<string, number> = {}; const camp = new Map(state.campaigns.map(c => [c.id, c]));
  const keyOf = (cid: string, d?: string) => {
    const c = camp.get(cid);
    if (by === 'total') return 'total'; if (by === 'campaign') return `${cid} ${c?.name}`; if (by === 'owner') return `${c?.owner_id} ${OWNERS.find(o => o.id === c?.owner_id)?.name}`;
    if (by === 'channel') return c?.channel || cid; if (by === 'bet') return c?.bet || cid; if (by === 'date') return d || 'n/a';
    if (by === 'week') { if (!d) return 'n/a'; const w = Math.floor(dayDiff(FEST.campaignStart, d) / 7) + 1; return `Wk ${w}`; } return 'total';
  };
  const add = (k: string, v: number) => { out[k] = (out[k] || 0) + v; };
  if (metric === 'budget') { state.campaigns.forEach(c => add(keyOf(c.id), c.budget)); return out; }
  if (metric === 'projected_verified' || metric === 'projected_spend') {
    if (by === 'date' || by === 'week') throw new Error('Projections are end-of-campaign totals; group by campaign, owner, channel, bet or total.');
    const { channels } = workspaceCore(state, date); channels.forEach(c => add(keyOf(c.id), metric === 'projected_verified' ? c.projectedVerified : c.projectedSpend)); return out;
  }
  const col: Record<string, (m: Metric) => number> = { confirmed_net: m => m.confirmations - m.cancellations };
  const f = col[metric] || ((m: any) => { if (!(metric in m)) throw new Error(`Unknown workspace metric "${metric}". Available: ${WS_METRICS.join(', ')}`); return m[metric]; });
  state.metrics.filter(m => m.date <= date).forEach(m => add(keyOf(m.campaign_id, m.date), f(m)));
  return out;
}
