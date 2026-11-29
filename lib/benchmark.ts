// Benchmark dataset engine — the original Challenge A records, preserved verbatim in /data/benchmark.
// Every number is computed at request time from raw rows: dedupe on stable IDs, join on IDs (never names),
// filter to external + admitted + verified, and enforce point-in-time snapshots (end of day, Asia/Kolkata).
import eventJ from '../data/benchmark/event.json';
import targetsJ from '../data/benchmark/targets.json';
import campaignsJ from '../data/benchmark/campaigns.json';
import dmJ from '../data/benchmark/daily_marketing.json';
import peopleJ from '../data/benchmark/people.json';
import ixJ from '../data/benchmark/interactions.json';
import regJ from '../data/benchmark/registrations.json';
import rhJ from '../data/benchmark/registration_history.json';
import ciJ from '../data/benchmark/checkins.json';
import fieldJ from '../data/benchmark/field_guide.json';

type Tab = { columns: string[]; rows: any[][] };
function rows<T = any>(t: Tab): T[] {
  return t.rows.map(r => Object.fromEntries(t.columns.map((c, i) => [c, r[i]])) as T);
}

export const RAW = {
  event: rows(eventJ as Tab)[0],
  targets: rows(targetsJ as Tab),
  campaigns: rows(campaignsJ as Tab),
  daily_marketing: rows(dmJ as Tab),
  people: rows(peopleJ as Tab),
  interactions: rows(ixJ as Tab),
  registrations: rows(regJ as Tab),
  registration_history: rows(rhJ as Tab),
  checkins: rows(ciJ as Tab),
  field_guide: rows(fieldJ as Tab),
};

function dedupe<T>(arr: T[], key: keyof T) {
  const seen = new Set<any>(); const out: T[] = []; const dupIds: any[] = [];
  for (const r of arr) { const k = r[key]; if (seen.has(k)) { dupIds.push(k); continue; } seen.add(k); out.push(r); }
  return { rows: out, dupIds };
}

const dm = dedupe(RAW.daily_marketing, 'activity_id');
const rh = dedupe(RAW.registration_history, 'history_id');
const ci = dedupe(RAW.checkins, 'event_id');
const ix = dedupe(RAW.interactions, 'interaction_id');
const rg = dedupe(RAW.registrations, 'registration_id');
const personType = new Map<string, string>(RAW.people.map((p: any) => [p.person_id, p.person_type]));
const isExt = (pid: string) => personType.get(pid) === 'external';

export const CLEAN = { dm: dm.rows, rh: rh.rows, ci: ci.rows, ix: ix.rows, reg: rg.rows };

export const HYGIENE = {
  daily_marketing: { raw: RAW.daily_marketing.length, unique: dm.rows.length, duplicateIds: Array.from(new Set(dm.dupIds)) },
  registration_history: { raw: RAW.registration_history.length, unique: rh.rows.length, duplicateIds: Array.from(new Set(rh.dupIds)) },
  checkins: { raw: RAW.checkins.length, unique: ci.rows.length, duplicateIds: Array.from(new Set(ci.dupIds)) },
  interactions: { raw: RAW.interactions.length, unique: ix.rows.length, duplicateIds: Array.from(new Set(ix.dupIds)) },
  people: (() => {
    const c: Record<string, number> = {}; RAW.people.forEach((p: any) => { c[p.person_type] = (c[p.person_type] || 0) + 1; });
    const names = new Map<string, Set<string>>(); RAW.people.forEach((p: any) => { if (!names.has(p.person_name)) names.set(p.person_name, new Set()); names.get(p.person_name)!.add(p.person_id); });
    const shared = Array.from(names.entries()).filter(([, s]) => s.size > 1).map(([n, s]) => ({ name: n, person_ids: Array.from(s) }));
    return { total: RAW.people.length, byType: c, sharedDisplayNames: shared };
  })(),
};

export const BENCH_EVENT = { start: '2025-04-12', end: '2025-04-13', historyStart: '2025-01-15', historyEnd: '2025-04-20', name: 'Benchmark campus fest (2-day)' };
const eod = (d: string) => `${d}T23:59:59`;
const dayDiff = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);

export type ChannelRow = {
  id: string; name: string; channel: string; owner_id: string; owner: string; budget: number | null;
  spend: number; impressions: number; clicks: number; sessions: number; anonRegStarts: number;
  identified: number; pageVisits: number; regStarts: number; registered: number; confirmed: number; cancelled: number; waitlisted: number;
  optOuts: number; engaged: number; verified: number; projectedVerified: number;
  showUp: number | null; optOutRate: number | null; costPerConfirmed: number | null; costPerVerified: number | null; costBasis: 'actual' | 'projected';
  extra?: Record<string, number | string>;
};

export function benchmarkTargets(date: string) {
  const t = RAW.targets.filter((t: any) => t.effective_at <= eod(date)).sort((a: any, b: any) => a.effective_at.localeCompare(b.effective_at)).pop();
  return t || null;
}

// Core point-in-time computation over the benchmark records.
export function benchmarkCore(date: string) {
  const E = eod(date);
  const camps = RAW.campaigns;
  const spendBy: Record<string, any> = {};
  for (const r of CLEAN.dm) {
    if (r.activity_date > E) continue;
    const s = (spendBy[r.campaign_id] ||= { spend: 0, impressions: 0, clicks: 0, sessions: 0, anonRegStarts: 0, reach: 0 });
    s.spend += r.marketing_spend_inr; s.impressions += r.impressions; s.clicks += r.clicks; s.sessions += r.landing_page_sessions; s.anonRegStarts += r.registration_starts; s.reach += r.reported_reach;
  }
  const ppl = RAW.people.filter((p: any) => p.person_type === 'external' && p.first_seen_at <= E);
  const identifiedBy: Record<string, Set<string>> = {};
  ppl.forEach((p: any) => { const k = p.first_campaign_id || 'WALKIN'; (identifiedBy[k] ||= new Set()).add(p.person_id); });
  const evBy: Record<string, Record<string, Set<string>>> = {};
  for (const r of CLEAN.ix) {
    if (r.occurred_at > E || !isExt(r.person_id)) continue;
    ((evBy[r.event_type] ||= {})[r.campaign_id] ||= new Set()).add(r.person_id);
  }
  const regs = CLEAN.reg.filter((r: any) => r.registered_at <= E && isExt(r.person_id));
  const regBy: Record<string, Set<string>> = {}; regs.forEach((r: any) => (regBy[r.campaign_id] ||= new Set()).add(r.registration_id));
  // latest status version <= snapshot per registration
  const latest = new Map<string, any>();
  for (const h of CLEAN.rh) {
    if (h.effective_at > E || !isExt(h.person_id)) continue;
    const cur = latest.get(h.registration_id);
    if (!cur || h.effective_at > cur.effective_at || (h.effective_at === cur.effective_at && h.history_id > cur.history_id)) latest.set(h.registration_id, h);
  }
  const statusBy: Record<string, Record<string, number>> = {};
  latest.forEach(h => { const s = (statusBy[h.campaign_id] ||= {}); s[h.status] = (s[h.status] || 0) + 1; });
  // verified external attendance: distinct person, admitted + verified; attribution = first admitted scan's campaign
  const adm = CLEAN.ci.filter((c: any) => c.occurred_at <= E && isExt(c.person_id) && c.result === 'admitted' && c.verification === 'verified')
    .sort((a: any, b: any) => a.occurred_at.localeCompare(b.occurred_at));
  const firstScan = new Map<string, any>(); adm.forEach((c: any) => { if (!firstScan.has(c.person_id)) firstScan.set(c.person_id, c); });
  const verBy: Record<string, number> = {}; firstScan.forEach(c => { const k = c.campaign_id || 'WALKIN'; verBy[k] = (verBy[k] || 0) + 1; });
  const confirmedPersons = new Map<string, string>(); latest.forEach(h => { if (h.status === 'confirmed') confirmedPersons.set(h.person_id, h.campaign_id); });
  const showedBy: Record<string, number> = {}; confirmedPersons.forEach((cid, pid) => { if (firstScan.has(pid)) showedBy[cid] = (showedBy[cid] || 0) + 1; });
  const engagedBy: Record<string, number> = {};
  const engagedSet = new Set<string>([...(Object.values(evBy['brochure_download'] || {}).flatMap(s => Array.from(s))), ...(Object.values(evBy['event_question_submitted'] || {}).flatMap(s => Array.from(s)))]);
  confirmedPersons.forEach((cid, pid) => { if (engagedSet.has(pid)) engagedBy[cid] = (engagedBy[cid] || 0) + 1; });

  const eventStarted = date >= BENCH_EVENT.start;
  // Pre-event projection uses ONLY data <= snapshot (no future leakage): linear 14-day run-rate of new confirmations to event eve,
  // then an explicitly assumed show-up rate (planning assumption 75%; the benchmark's realised 77.0% is never used pre-event).
  const ASSUMED_SHOWUP = 0.75;
  const daysLeft = Math.max(0, dayDiff(date, '2025-04-11'));
  const window14 = new Date(Date.parse(date + 'T00:00:00Z') - 13 * 86400000).toISOString().slice(0, 10);
  const recentRegBy: Record<string, number> = {};
  regs.forEach((r: any) => { if (r.registered_at.slice(0, 10) >= window14) recentRegBy[r.campaign_id] = (recentRegBy[r.campaign_id] || 0) + 1; });

  const channels: ChannelRow[] = camps.map((c: any) => {
    const s = spendBy[c.campaign_id] || { spend: 0, impressions: 0, clicks: 0, sessions: 0, anonRegStarts: 0 };
    const st = statusBy[c.campaign_id] || {};
    const confirmed = st.confirmed || 0, registered = regBy[c.campaign_id]?.size || 0, verified = verBy[c.campaign_id] || 0;
    const identified = identifiedBy[c.campaign_id]?.size || 0;
    const optOuts = evBy['opted_out']?.[c.campaign_id]?.size || 0;
    const confRate = registered ? confirmed / registered : 0.89;
    const projConfirmed = eventStarted ? confirmed : confirmed + (recentRegBy[c.campaign_id] || 0) / 14 * daysLeft * confRate;
    const projectedVerified = eventStarted ? verified : projConfirmed * ASSUMED_SHOWUP;
    const showUp = eventStarted && confirmed ? (showedBy[c.campaign_id] || 0) / confirmed : null;
    const yieldV = eventStarted ? verified : projectedVerified;
    return {
      id: c.campaign_id, name: c.campaign_name, channel: c.channel, owner_id: c.owner_id, owner: c.owner_name, budget: null,
      spend: s.spend, impressions: s.impressions, clicks: s.clicks, sessions: s.sessions, anonRegStarts: s.anonRegStarts,
      identified, pageVisits: evBy['page_visit']?.[c.campaign_id]?.size || 0, regStarts: evBy['registration_start']?.[c.campaign_id]?.size || 0,
      registered, confirmed, cancelled: st.cancelled || 0, waitlisted: st.waitlisted || 0, optOuts, engaged: engagedBy[c.campaign_id] || 0,
      verified, projectedVerified: Math.round(projectedVerified), showUp,
      optOutRate: identified ? optOuts / identified : null,
      costPerConfirmed: confirmed ? s.spend / confirmed : null,
      costPerVerified: yieldV ? s.spend / yieldV : null, costBasis: eventStarted ? 'actual' : 'projected',
      extra: { interested: st.interested || 0 },
    };
  });
  const walkins = verBy['WALKIN'] || 0;
  const totals = channels.reduce((a, c) => {
    (['spend', 'impressions', 'clicks', 'sessions', 'anonRegStarts', 'identified', 'pageVisits', 'regStarts', 'registered', 'confirmed', 'cancelled', 'waitlisted', 'optOuts', 'engaged', 'verified', 'projectedVerified'] as const)
      .forEach(k => { (a as any)[k] = ((a as any)[k] || 0) + (c as any)[k]; }); return a;
  }, {} as any);
  totals.verified += walkins; totals.identified += identifiedBy['WALKIN']?.size || 0;
  if (!eventStarted) totals.projectedVerified = Math.round(totals.projectedVerified);
  else totals.projectedVerified = totals.verified;
  // day split of verified attendance
  const days: Record<string, Set<string>> = {}; adm.forEach((c: any) => (days[c.occurred_at.slice(0, 10)] ||= new Set()).add(c.person_id));
  return { channels, totals, walkins, eventStarted, daysLeft, assumedShowUp: ASSUMED_SHOWUP, latestStatus: latest, firstScan, dayUnique: Object.fromEntries(Object.entries(days).map(([d, s]) => [d, s.size])) };
}

// Dimensioned metric query for unfamiliar questions (used by the Copilot). Point-in-time aware.
export const BENCH_METRICS = ['identified', 'page_visits', 'registration_starts', 'registrations', 'confirmed', 'cancelled', 'waitlisted', 'interested', 'ever_cancelled',
  'reconfirmed_after_cancel', 'opt_outs', 'brochure_downloads', 'questions_submitted', 'nurture_emails_opened', 'verified_attendees', 'spend', 'impressions', 'clicks',
  'landing_page_sessions', 'anon_registration_starts', 'reported_reach', 'checkin_scans', 'denied_scans', 'pending_scans'] as const;
export const BENCH_DIMS = ['total', 'campaign', 'owner', 'channel', 'week', 'date', 'checkin_day'] as const;

export function benchmarkMetric(metric: string, by: string, date: string): Record<string, number> {
  const E = eod(date); const out: Record<string, number> = {};
  const camp = new Map<string, any>(RAW.campaigns.map((c: any) => [c.campaign_id, c]));
  const keyOf = (cid: string | null, ts: string | null): string => {
    if (by === 'total') return 'total';
    if (by === 'campaign') return cid ? `${cid} ${camp.get(cid)?.campaign_name}` : 'walk_in (no campaign)';
    if (by === 'owner') return cid ? `${camp.get(cid)?.owner_id} ${camp.get(cid)?.owner_name}` : 'unattributed';
    if (by === 'channel') return cid ? camp.get(cid)?.channel : 'walk_in';
    if (by === 'date' || by === 'checkin_day') return ts ? ts.slice(0, 10) : 'n/a';
    if (by === 'week') { if (!ts) return 'n/a'; const d = new Date(ts.slice(0, 10) + 'T00:00:00Z'); const day = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - day); return 'week of ' + d.toISOString().slice(0, 10); }
    return 'total';
  };
  const add = (k: string, v = 1) => { out[k] = (out[k] || 0) + v; };
  const distinct = (pairs: [string, string][]) => { const s = new Map<string, Set<string>>(); pairs.forEach(([k, id]) => (s.get(k) || s.set(k, new Set()).get(k)!).add(id)); s.forEach((v, k) => { out[k] = v.size; }); };
  const ixType: Record<string, string> = { page_visits: 'page_visit', registration_starts: 'registration_start', opt_outs: 'opted_out', brochure_downloads: 'brochure_download', questions_submitted: 'event_question_submitted', nurture_emails_opened: 'nurture_email_opened' };
  if (metric in ixType) { distinct(CLEAN.ix.filter((r: any) => r.event_type === ixType[metric] && r.occurred_at <= E && isExt(r.person_id)).map((r: any) => [keyOf(r.campaign_id, r.occurred_at), r.person_id])); return out; }
  if (metric === 'identified') { distinct(RAW.people.filter((p: any) => p.person_type === 'external' && p.first_seen_at <= E).map((p: any) => [keyOf(p.first_campaign_id, p.first_seen_at), p.person_id])); return out; }
  if (metric === 'registrations') { CLEAN.reg.filter((r: any) => r.registered_at <= E && isExt(r.person_id)).forEach((r: any) => add(keyOf(r.campaign_id, r.registered_at))); return out; }
  if (['spend', 'impressions', 'clicks', 'landing_page_sessions', 'anon_registration_starts', 'reported_reach'].includes(metric)) {
    const col: Record<string, string> = { spend: 'marketing_spend_inr', impressions: 'impressions', clicks: 'clicks', landing_page_sessions: 'landing_page_sessions', anon_registration_starts: 'registration_starts', reported_reach: 'reported_reach' };
    CLEAN.dm.filter((r: any) => r.activity_date <= E).forEach((r: any) => add(keyOf(r.campaign_id, r.activity_date), r[col[metric]])); return out;
  }
  if (['confirmed', 'cancelled', 'waitlisted', 'interested'].includes(metric)) {
    const { latestStatus } = benchmarkCore(date); latestStatus.forEach((h: any) => { if (h.status === metric) add(keyOf(h.campaign_id, h.effective_at)); }); return out;
  }
  if (metric === 'ever_cancelled' || metric === 'reconfirmed_after_cancel') {
    const hist = new Map<string, any[]>(); CLEAN.rh.filter((h: any) => h.effective_at <= E && isExt(h.person_id)).forEach((h: any) => (hist.get(h.registration_id) || hist.set(h.registration_id, []).get(h.registration_id)!).push(h));
    hist.forEach(list => {
      list.sort((a, b) => a.effective_at.localeCompare(b.effective_at)); const ci = list.findIndex(h => h.status === 'cancelled'); if (ci < 0) return;
      if (metric === 'ever_cancelled') add(keyOf(list[ci].campaign_id, list[ci].effective_at));
      else if (list.slice(ci + 1).some(h => h.status === 'confirmed') && list[list.length - 1].status === 'confirmed') add(keyOf(list[ci].campaign_id, list[ci].effective_at));
    }); return out;
  }
  if (metric === 'verified_attendees') { const { firstScan } = benchmarkCore(date); firstScan.forEach((c: any) => add(keyOf(c.campaign_id, c.occurred_at))); return out; }
  if (['checkin_scans', 'denied_scans', 'pending_scans'].includes(metric)) {
    const want: Record<string, (c: any) => boolean> = { checkin_scans: c => c.result === 'admitted' && c.verification === 'verified' && isExt(c.person_id), denied_scans: c => c.result === 'denied', pending_scans: c => c.result === 'pending' };
    CLEAN.ci.filter((c: any) => c.occurred_at <= E && want[metric](c)).forEach((c: any) => add(keyOf(c.campaign_id, c.occurred_at))); return out;
  }
  throw new Error(`Unknown benchmark metric "${metric}". Available: ${BENCH_METRICS.join(', ')}`);
}

export const BENCH_FIELDS = Array.from(new Set(RAW.field_guide.map((f: any) => `${String(f.source_table).replace('.csv', '')}.${f.field}`)));

// Registration pacing curve (share of all registrations made by N days before event). Used ONLY as a prior for the
// 2027 workspace forecast — never inside benchmark snapshots (that would leak future data into the past).
export const REG_CURVE: number[] = (() => {
  const total = CLEAN.reg.filter((r: any) => isExt(r.person_id)).length; const byDays: number[] = new Array(120).fill(0);
  CLEAN.reg.filter((r: any) => isExt(r.person_id)).forEach((r: any) => { const d = Math.max(0, Math.min(119, dayDiff(r.registered_at.slice(0, 10), BENCH_EVENT.start))); byDays[d]++; });
  // cum[d] = share registered with >= d days remaining (i.e. done by the time d days remain)
  const cum: number[] = new Array(120).fill(0); let run = 0;
  for (let d = 119; d >= 0; d--) { run += byDays[d]; cum[d] = run / total; }
  return cum;
})();
export const BENCH_CHANNEL_SHOWUP: Record<string, number> = (() => {
  const { channels } = benchmarkCore(BENCH_EVENT.historyEnd); const o: Record<string, number> = {};
  channels.forEach(c => { o[c.channel] = c.showUp || 0; }); return o;
})();
