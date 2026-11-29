// One snapshot shape for both datasets, so the dashboard and the Copilot read the same computed numbers.
import { benchmarkCore, benchmarkTargets, BENCH_EVENT, HYGIENE } from './benchmark';
import { workspaceCore, WorkspaceState, TARGETS, FEST, ASSUMPTIONS, daysToEvent, curveAt, lastDataDate, asOfDate } from './workspace';
import { forecastCore, shares, addDays as shiftDay } from './forecast';

const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);

// Daily series for trend charts: net confirmations vs benchmark-paced plan, spend vs linear budget pace, tickets.
function workspaceSeries(state: WorkspaceState, date: string) {
  const byDate: Record<string, { net: number; spend: number; tickets: number; identified: number }> = {};
  for (const m of state.metrics) {
    if (m.date > date) continue;
    const r = (byDate[m.date] ||= { net: 0, spend: 0, tickets: 0, identified: 0 });
    r.net += m.confirmations - m.cancellations; r.spend += m.spend; r.tickets += m.tickets_sold; r.identified += m.identified;
  }
  const planTotal = state.campaigns.filter(c => c.kind !== 'tickets' && c.status === 'active').reduce((s, c) => s + c.plan_confirmed, 0);
  const budget = state.campaigns.reduce((s, c) => s + (c.budget || 0), 0);
  const totalDays = Math.round((Date.parse(FEST.campaignEnd) - Date.parse(FEST.campaignStart)) / 86400000) + 1;
  const out: { date: string; net: number; cumulative: number; planCum: number; spend: number; cumSpend: number; budgetPace: number; tickets: number; cumTickets: number; identified: number }[] = [];
  let cum = 0, cumSpend = 0, cumTickets = 0;
  for (let d = FEST.campaignStart, i = 0; d <= date && d <= FEST.campaignEnd; d = addDays(d, 1), i++) {
    const r = byDate[d] || { net: 0, spend: 0, tickets: 0, identified: 0 };
    cum += r.net; cumSpend += r.spend; cumTickets += r.tickets;
    out.push({ date: d, net: r.net, cumulative: cum, planCum: Math.round(planTotal * curveAt(daysToEvent(d))), spend: r.spend, cumSpend, budgetPace: Math.round(budget * (i + 1) / totalDays), tickets: r.tickets, cumTickets, identified: r.identified });
  }
  return out;
}

// Projected daily points from the newest data to the end of the campaign.
function workspaceForecast(state: WorkspaceState, series: ReturnType<typeof workspaceSeries>, core: ReturnType<typeof workspaceCore>) {
  const last = series[series.length - 1]; if (!last) return [];
  const planTotal = state.campaigns.filter(c => c.kind !== 'tickets' && c.status === 'active').reduce((s, c) => s + c.plan_confirmed, 0);
  const budget = state.campaigns.reduce((s, c) => s + (c.budget || 0), 0);
  const totalDays = Math.round((Date.parse(FEST.campaignEnd) - Date.parse(FEST.campaignStart)) / 86400000) + 1;
  const endConfirmed = core.channels.filter(c => c.kind !== 'tickets').reduce((s, c) => s + c.projectedConfirmed, 0);
  const endSpend = core.channels.reduce((s, c) => s + c.projectedSpend, 0);
  const out: { date: string; fcCum: number; fcSpend: number; planCum: number; budgetPace: number }[] = [];
  for (let d = addDays(last.date, 1); d <= FEST.campaignEnd; d = addDays(d, 1)) {
    const { pace, time } = shares(last.date, d); const i = Math.round((Date.parse(d) - Date.parse(FEST.campaignStart)) / 86400000);
    out.push({ date: d, fcCum: Math.round(last.cumulative + (endConfirmed - last.cumulative) * pace), fcSpend: Math.round(last.cumSpend + (endSpend - last.cumSpend) * time), planCum: Math.round(planTotal * curveAt(daysToEvent(d))), budgetPace: Math.round(budget * (i + 1) / totalDays) });
  }
  return out;
}

// Last-7-days vs prior-7-days movement per campaign: "what is driving changes".
function movers(state: WorkspaceState, date: string) {
  const a7 = addDays(date, -6), p0 = addDays(date, -13), p1 = addDays(date, -7);
  const out: Record<string, { conf7: number; confPrev7: number; spend7: number; spendPrev7: number; optOuts7: number; identified7: number }> = {};
  for (const m of state.metrics) {
    const o = (out[m.campaign_id] ||= { conf7: 0, confPrev7: 0, spend7: 0, spendPrev7: 0, optOuts7: 0, identified7: 0 });
    const net = m.confirmations - m.cancellations + (m.tickets_sold || 0);
    if (m.date >= a7 && m.date <= date) { o.conf7 += net; o.spend7 += m.spend; o.optOuts7 += m.opt_outs; o.identified7 += m.identified; }
    else if (m.date >= p0 && m.date <= p1) { o.confPrev7 += net; o.spendPrev7 += m.spend; }
  }
  return out;
}

export type Mode = 'benchmark' | 'workspace';
export type Badge = 'Scale' | 'Watch' | 'Fix' | 'Stop' | 'Paused' | 'No data';

// Slide 3 thresholds, stored as config (shown in UI, used by the Copilot)
export const THRESHOLDS = {
  scaleCacRatio: 0.8, // cost per (projected) verified <= 0.8 x target CAC -> Scale
  watchCacRatio: 1.2, // <= 1.2x -> Watch
  stopCacRatio: 2.0,  // > 2x -> Stop ; between -> Fix
  maxOptOutRate: 0.05, // > 5% of identified leads -> Fix (at least)
  minEngagedShare: 0.40, // < 40% engaged-share of confirmed -> Fix (show-up risk)
  squadK: { scale: 0.35, stop: 0.20 },
  presale: { scale: 0.60, stop: 0.30 },
  cupCollegesByWk2: 12,
};

export type ChannelOut = {
  id: string; name: string; channel: string; bet?: string; owner_id: string; owner: string; status?: string; kind?: string;
  budget: number | null; in_kind?: number; spend: number; identified: number; registered: number; confirmed: number; cancelled: number;
  optOuts: number; optOutRate: number | null; engagedShare: number | null; showUp: number | null; showUpBasis: string;
  verified: number; projectedVerified: number; projectedSpend: number; costPerConfirmed: number | null;
  costPerVerified: number | null; costBasis: 'actual' | 'projected'; badge: Badge; badgeReason: string;
  extra: Record<string, number | string | null>;
};

export type Snapshot = {
  mode: Mode; date: string; label: string; generatedAt: string; source: string;
  event: { name: string; start: string; end: string; daysToEvent: number; started: boolean };
  targets: { base: number | null; stretch: number | null; budget: number | null; version: string; effective_at: string; targetCac: number | null; extra?: Record<string, any> } | null;
  funnel: { stage: string; value: number; kind: 'anon' | 'person' | 'projection'; conv: number | null; note?: string }[];
  kpis: Record<string, number | null>;
  channels: ChannelOut[];
  projection: { end?: { verified: number; spend: number; cac: number | null; gapToBase: number; gapToStretch: number }; verified: number; spend: number; cac: number | null; gapToBase: number | null; gapToStretch: number | null; basis: string; parts: { label: string; value: number }[] };
  bottlenecks: { severity: 'high' | 'medium' | 'low'; title: string; detail: string; campaign_id?: string }[];
  hygiene?: typeof HYGIENE; dayUnique?: Record<string, number>; assumptions: Record<string, any>; dateRange: { min: string; max: string; dataMax?: string }; asOf?: string;
  series?: ReturnType<typeof workspaceSeries>; isForecast?: boolean; forecast?: ReturnType<typeof workspaceForecast>;
};

function badgeFor(cpv: number | null, target: number | null, optOut: number | null, engaged: number | null, status?: string): [Badge, string] {
  if (status && status !== 'active') return ['Paused', `Campaign ${status}`];
  if (cpv == null || !target) return ['No data', 'No spend or no yield yet'];
  const r = cpv / target; const fmt = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');
  if (r > THRESHOLDS.stopCacRatio) return ['Stop', `${fmt(cpv)} per verified is ${r.toFixed(2)}× target (>${THRESHOLDS.stopCacRatio}×)`];
  if (optOut != null && optOut > THRESHOLDS.maxOptOutRate) return ['Fix', `Opt-out ${(optOut * 100).toFixed(1)}% of identified > ${THRESHOLDS.maxOptOutRate * 100}%`];
  if (engaged != null && engaged < THRESHOLDS.minEngagedShare) return ['Fix', `Engaged-share ${(engaged * 100).toFixed(0)}% < ${THRESHOLDS.minEngagedShare * 100}% (show-up risk)`];
  if (r > THRESHOLDS.watchCacRatio) return ['Fix', `${fmt(cpv)} per verified is ${r.toFixed(2)}× target`];
  if (r > THRESHOLDS.scaleCacRatio) return ['Watch', `${fmt(cpv)} per verified is ${r.toFixed(2)}× target`];
  return ['Scale', `${fmt(cpv)} per verified is ${r.toFixed(2)}× target`];
}

export function benchmarkSnapshot(date: string): Snapshot {
  const core = benchmarkCore(date); const t: any = benchmarkTargets(date);
  const targetCac = t ? t.marketing_budget_inr / t.unique_external_visitors_goal : null;
  const channels: ChannelOut[] = core.channels.map(c => {
    const engagedShare = c.confirmed ? c.engaged / c.confirmed : null;
    const [badge, reason] = badgeFor(c.costPerVerified, targetCac, c.optOutRate, null);
    return { ...c, budget: null, engagedShare, showUpBasis: core.eventStarted ? 'observed' : `assumed ${core.assumedShowUp * 100}% (pre-event)`, badge, badgeReason: reason, projectedSpend: c.spend, extra: { pageVisits: c.pageVisits, regStarts: c.regStarts, waitlisted: c.waitlisted } };
  });
  const T = core.totals;
  const funnel = [
    { stage: 'Ad impressions', value: T.impressions, kind: 'anon' as const, conv: null, note: 'anonymous platform counts — not people' },
    { stage: 'Landing-page sessions', value: T.sessions, kind: 'anon' as const, conv: null, note: 'anonymous sessions' },
    { stage: 'Identified external people', value: T.identified, kind: 'person' as const, conv: null, note: 'distinct person_id, first_seen ≤ date' },
    { stage: 'Registered', value: T.registered, kind: 'person' as const, conv: T.identified ? T.registered / T.identified : null },
    { stage: 'Confirmed (latest status)', value: T.confirmed, kind: 'person' as const, conv: T.registered ? T.confirmed / T.registered : null },
    core.eventStarted
      ? { stage: 'Verified external attendees', value: T.verified, kind: 'person' as const, conv: T.confirmed ? (T.verified - core.walkins) / T.confirmed : null, note: `incl. ${core.walkins} walk-ins (no campaign)` }
      : { stage: 'Projected verified attendees', value: T.projectedVerified, kind: 'projection' as const, conv: core.assumedShowUp, note: 'run-rate projection × assumed 75% show-up' },
  ];
  const spend = T.spend; const ver = core.eventStarted ? T.verified : T.projectedVerified;
  const bottlenecks = buildBottlenecks(channels, targetCac, 'benchmark');
  const base = t?.unique_external_visitors_goal ?? null;
  return {
    mode: 'benchmark', date, label: 'Benchmark campus fest — original Challenge A dataset (read-only)', generatedAt: new Date().toISOString(),
    source: 'data/benchmark/*.json (verbatim export of Attendee Dataset.xlsx), deduped on activity_id/history_id/event_id/interaction_id',
    event: { name: BENCH_EVENT.name, start: BENCH_EVENT.start, end: BENCH_EVENT.end, daysToEvent: Math.round((Date.parse(BENCH_EVENT.start) - Date.parse(date)) / 86400000), started: core.eventStarted },
    targets: t ? { base, stretch: null, budget: t.marketing_budget_inr, version: t.target_version, effective_at: t.effective_at, targetCac, extra: { identified_goal: t.identified_external_people_goal, registration_goal: t.registration_goal } } : null,
    funnel, channels,
    kpis: { verified: core.eventStarted ? T.verified : 0, projectedVerified: ver, spend, identified: T.identified, registered: T.registered, confirmed: T.confirmed, cancelled: T.cancelled, waitlisted: T.waitlisted, optOuts: T.optOuts, walkins: core.walkins, cac: core.eventStarted && T.verified ? spend / T.verified : null, budget: t?.marketing_budget_inr ?? null },
    projection: { verified: ver, spend, cac: ver ? spend / ver : null, gapToBase: base != null ? ver - base : null, gapToStretch: null, basis: core.eventStarted ? 'Observed check-ins (event has started)' : 'Linear 14-day run-rate of registrations to event eve × confirm rate × assumed 75% show-up. Uses only data ≤ snapshot.', parts: channels.map(c => ({ label: c.name, value: c.projectedVerified })).concat(core.eventStarted ? [{ label: 'Walk-ins', value: core.walkins }] : []) },
    bottlenecks, hygiene: HYGIENE, dayUnique: core.dayUnique,
    assumptions: { preEventShowUp: core.assumedShowUp, targetCac, thresholds: THRESHOLDS }, dateRange: { min: '2025-01-15', max: '2025-04-20' },
  };
}

export function workspaceSnapshot(state: WorkspaceState, selected: string): Snapshot {
  const date = asOfDate(state, selected); const lastData = lastDataDate(state);
  const actual = workspaceCore(state, date); const target = TARGETS.targetCac; const mv = movers(state, date);
  const isForecast = selected > lastData; const core = isForecast ? forecastCore(actual, lastData, selected) : actual;
  const series = workspaceSeries(state, date);
  // Week-on-week movement; for future dates it is measured on the projected path.
  const confirmedAt = (d: string) => d > lastData ? forecastCore(actual, lastData, d) : workspaceCore(state, d);
  if (isForecast) {
    const w1 = confirmedAt(shiftDay(selected, -7)), w2 = confirmedAt(shiftDay(selected, -14));
    core.channels.forEach(c => { const a = w1.channels.find(x => x.id === c.id)?.confirmed || 0, b = w2.channels.find(x => x.id === c.id)?.confirmed || 0; if (mv[c.id]) { mv[c.id].conf7 = c.confirmed - a; mv[c.id].confPrev7 = a - b; } });
  }
  const channels: ChannelOut[] = core.channels.map(c => {
    const camp = state.campaigns.find(x => x.id === c.id)!;
    const planCpv = camp.budget > 0 ? camp.budget / (camp.plan_confirmed * camp.planned_showup) : null;
    let [badge, reason] = badgeFor(c.kind === 'tickets' ? null : c.projectedCostPerVerified, planCpv, c.optOutRate, c.engagedShare, c.status);
    if (c.kind !== 'tickets' && planCpv) reason = reason.replace('× target', '× plan ₹' + Math.round(planCpv));
    if (camp.budget === 0 && c.kind !== 'tickets' && c.status === 'active') { badge = 'Watch'; reason = `In-kind only (₹${(camp.in_kind / 100000).toFixed(1)}L value); ${c.confirmed} confirmed vs ${Math.round(camp.plan_confirmed * (Math.min(1, 1 - (daysToEvent(date) - 1) / 81)))} plan-to-date`; }
    if (c.kind === 'tickets') {
      const first1000 = c.tickets; const sell = Math.min(1, first1000 / 1000);
      if (c.status !== 'active') { badge = 'Paused'; reason = `Campaign ${c.status}`; }
      else if (c.tickets === 0) { badge = 'No data'; reason = 'Presale not started'; }
      else if (sell >= THRESHOLDS.presale.scale) { badge = 'Scale'; reason = `${c.tickets.toLocaleString('en-IN')} tickets sold; presale gate ≥60% cleared`; }
      else if (sell >= THRESHOLDS.presale.stop) { badge = 'Watch'; reason = `Presale ${(sell * 100).toFixed(0)}% of first 1,000`; }
      else { badge = 'Fix'; reason = `Presale ${(sell * 100).toFixed(0)}% of first 1,000 (<30%) → resize nights`; }
    }
    if (c.id === 'W05' && c.kFactor != null && c.status === 'active') {
      if (c.kFactor < THRESHOLDS.squadK.stop) { badge = 'Stop'; reason = `K-factor ${c.kFactor.toFixed(2)} < 0.20`; }
      else if (c.kFactor >= THRESHOLDS.squadK.scale && badge === 'Scale') reason += ` · K ${c.kFactor.toFixed(2)} ≥ 0.35`;
    }
    return {
      id: c.id, name: c.name, channel: c.channel, bet: c.bet, owner_id: c.owner_id, owner: c.owner, status: c.status, kind: c.kind,
      budget: c.budget, in_kind: c.in_kind, spend: c.spend, identified: c.identified, registered: c.registered, confirmed: c.confirmed, cancelled: c.cancelled,
      optOuts: c.optOuts, optOutRate: c.optOutRate, engagedShare: c.engagedShare, showUp: c.showUp,
      showUpBasis: c.kind === 'tickets' ? 'incremental-share assumption 35%' : 'planned rate × engaged-share adjustment (projection)',
      verified: 0, projectedVerified: c.projectedVerified, projectedSpend: c.projectedSpend, costPerConfirmed: c.costPerConfirmed,
      costPerVerified: c.kind === 'tickets' ? null : c.projectedCostPerVerified, costBasis: 'projected', badge, badgeReason: reason,
      extra: { planCostPerVerified: planCpv, kFactor: c.kFactor, colleges: c.colleges, tickets: c.tickets, remainingBudget: c.remainingBudget, projectedConfirmed: c.projectedConfirmed,
        planVerified: Math.round(camp.plan_confirmed * camp.planned_showup),
        endVerified: actual.channels.find(x => x.id === c.id)!.projectedVerified, endSpend: actual.channels.find(x => x.id === c.id)!.projectedSpend,
        conf7: mv[c.id]?.conf7 ?? 0, confPrev7: mv[c.id]?.confPrev7 ?? 0, spend7: mv[c.id]?.spend7 ?? 0, spendPrev7: mv[c.id]?.spendPrev7 ?? 0,
        optOutRate7: mv[c.id]?.identified7 ? mv[c.id].optOuts7 / mv[c.id].identified7 : null },
    };
  });
  const T = core.totals; const dte = daysToEvent(date);
  const funnel = [
    { stage: 'Ad impressions', value: T.impressions, kind: 'anon' as const, conv: null, note: 'anonymous platform counts — not people' },
    { stage: 'Landing-page sessions', value: T.sessions, kind: 'anon' as const, conv: null, note: 'anonymous sessions' },
    { stage: 'Identified people', value: T.identified, kind: 'person' as const, conv: null },
    { stage: 'Registered', value: T.registered, kind: 'person' as const, conv: T.identified ? T.registered / T.identified : null },
    { stage: 'Confirmed (net of cancellations)', value: T.confirmed, kind: 'person' as const, conv: T.registered ? T.confirmed / T.registered : null },
    { stage: 'Headline-night tickets sold', value: T.tickets, kind: 'person' as const, conv: null, note: 'separate funnel' },
    { stage: 'Projected verified attendees', value: T.projectedVerified, kind: 'projection' as const, conv: null, note: 'end-of-campaign forecast' },
  ];
  const bottlenecks = buildBottlenecks(channels, target, 'workspace');
  if (isForecast) funnel.forEach(f => { if (f.kind !== 'projection') f.stage += ' · projected'; else f.note = 'expected to be secured by this date'; });
  const A = actual.totals;
  const end = { verified: A.projectedVerified, spend: A.projectedSpend, cac: A.projectedVerified ? A.projectedSpend / A.projectedVerified : null, gapToBase: A.projectedVerified - TARGETS.base, gapToStretch: A.projectedVerified - TARGETS.stretch };
  return {
    mode: 'workspace', date: selected, asOf: date, label: `${FEST.name} — live campaign workspace (simulated seed + your edits)`, generatedAt: new Date().toISOString(),
    source: 'workspace store (campaigns, daily_metrics, tasks)',
    event: { name: FEST.name, start: FEST.start, end: FEST.end, daysToEvent: daysToEvent(selected), started: date >= FEST.start },
    targets: { base: TARGETS.base, stretch: TARGETS.stretch, budget: TARGETS.budget, version: TARGETS.version, effective_at: TARGETS.effective_at, targetCac: target, extra: { stretchBudget: TARGETS.stretchBudget } },
    funnel, channels,
    kpis: { verified: 0, projectedVerified: T.projectedVerified, spend: T.spend, budget: TARGETS.budget, identified: T.identified, registered: T.registered, confirmed: T.confirmed, tickets: T.tickets, optOuts: T.optOuts, projectedSpend: T.projectedSpend, cac: null },
    projection: {
      end, verified: T.projectedVerified, spend: T.projectedSpend, cac: T.projectedVerified ? T.projectedSpend / T.projectedVerified : null,
      gapToBase: T.projectedVerified - TARGETS.base, gapToStretch: T.projectedVerified - TARGETS.stretch,
      basis: 'Per campaign: confirmed-to-date ÷ benchmark pacing share at this days-to-event, remaining volume scaled by (remaining budget ÷ pace-implied spend)^0.65, × show-up (planned rate adjusted by engaged-share). Tickets: 7-day run-rate × 35% incremental, capped 7,500. +10% gate registrations.',
      parts: channels.map(c => ({ label: c.name, value: c.projectedVerified })).concat([{ label: 'Gate registrations (+10%)', value: T.projectedGateRegistrations }]),
    },
    bottlenecks, assumptions: { ...ASSUMPTIONS, targetCac: target, thresholds: THRESHOLDS }, dateRange: { min: FEST.campaignStart, max: FEST.end, dataMax: lastData },
    series, isForecast, forecast: lastData === date ? workspaceForecast(state, series, actual) : [],
  };
}

function buildBottlenecks(ch: ChannelOut[], target: number | null, mode: Mode) {
  const out: Snapshot['bottlenecks'] = [];
  const fmt = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');
  const withCpv = ch.filter(c => c.costPerVerified != null && c.status !== 'paused' && c.status !== 'stopped');
  const worst = withCpv.sort((a, b) => (b.costPerVerified! - a.costPerVerified!))[0];
  if (worst && target) {
    const totalSpend = ch.reduce((s, c) => s + c.spend, 0);
    out.push({ severity: worst.costPerVerified! > 2 * target ? 'high' : 'medium', campaign_id: worst.id,
      title: `${worst.name}: highest cost per ${worst.costBasis} verified attendee (${fmt(worst.costPerVerified!)})`,
      detail: `${(worst.spend / Math.max(1, totalSpend) * 100).toFixed(0)}% of spend to date; ${worst.costBasis === 'actual' ? 'show-up ' + (worst.showUp != null ? (worst.showUp * 100).toFixed(1) + '%' : 'n/a') : 'engaged-share ' + (worst.engagedShare != null ? (worst.engagedShare * 100).toFixed(0) + '%' : 'n/a')}; target CAC ${fmt(target)}.` });
  }
  ch.filter(c => c.optOutRate != null && c.optOutRate > THRESHOLDS.maxOptOutRate).forEach(c => out.push({ severity: 'medium', campaign_id: c.id, title: `${c.name}: opt-out ${(c.optOutRate! * 100).toFixed(1)}% of identified leads`, detail: `Above the ${THRESHOLDS.maxOptOutRate * 100}% guardrail — audience fatigue; pause sends and refresh targeting.` }));
  if (mode === 'benchmark') {
    const leak = ch.filter(c => c.showUp != null).map(c => ({ c, noShow: Math.round(c.confirmed * (1 - (c.showUp || 0))) })).sort((a, b) => b.noShow - a.noShow);
    const tot = leak.reduce((s, x) => s + x.noShow, 0);
    if (tot) out.push({ severity: 'high', title: `Show-up leak: ${tot} confirmed no-shows`, detail: `${leak.slice(0, 2).map(x => `${x.c.name} ${x.noShow}`).join(', ')} → ${Math.round((leak[0].noShow + (leak[1]?.noShow || 0)) / tot * 100)}% of all no-shows.` });
  } else {
    ch.filter(c => c.engagedShare != null && c.engagedShare < THRESHOLDS.minEngagedShare && c.status === 'active').forEach(c => out.push({ severity: 'medium', campaign_id: c.id, title: `${c.name}: engaged-share ${(c.engagedShare! * 100).toFixed(0)}%`, detail: 'Below 40% — benchmark data shows non-engaged confirmed registrants show up ~12 pts less. Push slot-pick / reconfirm.' }));
  }
  return out;
}
