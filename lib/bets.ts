// The five strategy bets (Slide 2) with their Slide 3 scale / change / stop thresholds.
// Pure module: shared by the dashboard (client) and the Copilot tools (server). Live values are computed from a workspace snapshot.

export const WEIGHTS = { impact: 0.30, confidence: 0.20, cost: 0.20, speed: 0.15, risk: 0.15 } as const;
export type Scores = Record<keyof typeof WEIGHTS, number>;
export const weighted = (s: Scores) => Math.round((Object.keys(WEIGHTS) as (keyof typeof WEIGHTS)[]).reduce((a, k) => a + s[k] * WEIGHTS[k], 0) * 100) / 100;

export type BetDef = {
  id: string; rank: number; name: string; verdict: 'Double down' | 'Pilot' | 'Deprioritise'; campaigns: string[]; owner: string;
  concept: string; why: string; budgetNote: string; timeline: string; test: string; kpis: string[]; risks: string[];
  earlySignal: string; leading: { label: string; better: 'higher' | 'lower'; scale: number; stop: number; fmt: 'ratio' | 'pct' | 'x' };
  actions: { scale: string; change: string; stop: string }; scores: Scores;
};

export const BETS: BetDef[] = [
  {
    id: 'cup', rank: 1, name: 'College Cup scan league', verdict: 'Double down', campaigns: ['W04', 'W08'], owner: 'T03',
    concept: 'Colleges send 40-student contingents and compete for a trophy ranked by verified gate scans. Partnerships recruit the colleges; the Cup turns each one into a group that travels together.',
    why: 'Groups beat individuals on show-up: the benchmark College Partners channel showed up at 91.7%, the best of all channels. One signed college brings ~40 attendees for one conversation.',
    budgetNote: '₹4.7L (W04 ₹2.6L + W08 ₹2.1L): travel subsidy, trophy, heat logistics', timeline: 'Wk 1–2 sign 12 colleges (gate) → Wk 3–9 heats → fest',
    test: 'Pilot with 12 colleges by Wk 2. Compare contingent show-up vs individual registrants from the same colleges.',
    kpis: ['Colleges signed vs 12-by-Wk-2 gate', 'Confirmed per signed college', 'Projected verified ÷ plan'],
    risks: ['College admin approvals stall', 'Contingents overlap with individual registrants (20% assumed)'],
    earlySignal: 'Colleges signed per week and the share confirming a contingent list within 7 days of signing.',
    leading: { label: 'Projected verified ÷ plan', better: 'higher', scale: 1.0, stop: 0.7, fmt: 'x' },
    actions: { scale: 'Move unspent budget from Stop campaigns into travel subsidies; open a second heat round.', change: 'Add a smaller 20-student tier to lower the barrier.', stop: 'Fold remaining colleges into plain College Partnerships.' },
    scores: { impact: 5, confidence: 4, cost: 4, speed: 3, risk: 3 },
  },
  {
    id: 'squad', rank: 2, name: 'Squad Unlock referrals', verdict: 'Double down', campaigns: ['W05'], owner: 'T06',
    concept: 'A registrant unlocks a perk (fast lane, merch) when 3 friends register; the referrer is paid only when a friend actually scans at the gate.',
    why: 'Benchmark Student Referrals had the lowest cost per verified attendee. Paying on scan, not on sign-up, aligns cost with attendance.',
    budgetNote: '₹2.6L: perks + per-scan payouts', timeline: 'Live from Wk 1; K-factor gate at Wk 3',
    test: 'A/B 2-friend vs 3-friend threshold across colleges (T-004).',
    kpis: ['K-factor (referral confirms ÷ confirmations)', '₹ per projected verified vs plan', 'Opt-out rate'],
    risks: ['Fake-friend gaming (mitigated: pay on scan)', 'Perk fatigue after Wk 6'],
    earlySignal: 'K-factor in the first 14 days; referral confirms per active referrer.',
    leading: { label: 'K-factor', better: 'higher', scale: 0.35, stop: 0.20, fmt: 'ratio' },
    actions: { scale: 'Raise budget cap; add a 5-friend tier with a bigger perk.', change: 'Drop the threshold to 2 friends; refresh the perk.', stop: 'Freeze payouts; keep organic share links only.' },
    scores: { impact: 4, confidence: 3, cost: 4, speed: 4, risk: 3 },
  },
  {
    id: 'scan', rank: 3, name: 'Pay-per-scan creators & ambassadors', verdict: 'Pilot', campaigns: ['W01', 'W03'], owner: 'T05',
    concept: 'Ambassadors and creator collectives get a small base (or none) plus ₹40–60 per verified gate scan from their unique link.',
    why: 'Converts a fixed-fee channel into a variable cost, so a weak creator costs almost nothing. The benchmark creators channel had a weak 70% show-up, so we pay only for attendance.',
    budgetNote: '₹2.2L (W01 ₹1.6L + W03 ₹0.6L pilot)', timeline: 'Creator pilot gate at Wk 4; ambassadors run full campaign',
    test: 'Creator pilot with 10 collectives; kill the pilot if projected ₹/verified > 2× plan at the Wk 4 gate.',
    kpis: ['Blended ₹ per projected verified ÷ plan', 'Engaged-share of confirmed', 'Scans per ambassador'],
    risks: ['Creators drop out without a base fee', 'Low engagement → weak show-up'],
    earlySignal: 'Engaged-share (brochure/question) of creator-sourced registrants in Wk 2–3.',
    leading: { label: 'Blended ₹/verified ÷ plan', better: 'lower', scale: 0.8, stop: 2.0, fmt: 'x' },
    actions: { scale: 'Recruit more ambassadors at the same per-scan rate.', change: 'Cut the creator arm; keep ambassadors.', stop: 'End the pilot; reallocate to Squad Unlock.' },
    scores: { impact: 3, confidence: 2, cost: 5, speed: 4, risk: 3 },
  },
  {
    id: 'headline', rank: 4, name: 'Two ticketed headline nights', verdict: 'Double down', campaigns: ['W09'], owner: 'T04',
    concept: 'Free day entry plus two ₹299 headline nights. Tickets fund the artists and pull in people who would not come for the day programme.',
    why: 'A paid ticket is a strong attendance commitment. Only the incremental share (35% assumed) counts toward the target.',
    budgetNote: 'Ticket- and sponsor-funded (₹0 marketing cash)', timeline: 'Presale Wk 5 → book Night 2 only if presale clears 60% of the first 1,000',
    test: 'Presale gate: ≥ 60% of the first 1,000 tickets in 72h → book Night 2 artist.',
    kpis: ['Presale share of first 1,000', 'Tickets vs 7,500 capacity', 'Incremental share (survey at gate)'],
    risks: ['Artist cost overrun', 'Cannibalises free-day attendance'],
    earlySignal: 'Tickets sold in the first 72h of presale.',
    leading: { label: 'Presale share of first 1,000', better: 'higher', scale: 0.60, stop: 0.30, fmt: 'pct' },
    actions: { scale: 'Book the Night 2 artist; open tier-2 pricing.', change: 'Run one night; bundle a free-day pass.', stop: 'Cancel nights; refund presale.' },
    scores: { impact: 4, confidence: 3, cost: 3, speed: 3, risk: 2 },
  },
  {
    id: 'sponsor', rank: 5, name: 'Sponsor in-kind media', verdict: 'Deprioritise', campaigns: ['W10'], owner: 'T05',
    concept: 'Sponsors run fest promos on their own channels (app banners, store screens) as part of their deal.',
    why: 'It costs no marketing cash, but reach is untargeted and timing depends on sponsor calendars. We take it when bundled, but don\'t chase it.',
    budgetNote: '₹0 cash · ₹3L in-kind value', timeline: 'Opportunistic; reviewed at each sponsor signing',
    test: 'Unique promo codes per sponsor surface; count confirmed registrants per code.',
    kpis: ['Projected verified ÷ plan', 'Confirmed per promo code'],
    risks: ['Sponsor timelines slip', 'Low-intent audiences'],
    earlySignal: 'Promo-code registrations in the first week after each sponsor goes live.',
    leading: { label: 'Projected verified ÷ plan', better: 'higher', scale: 1.0, stop: 0.6, fmt: 'x' },
    actions: { scale: 'Ask sponsors for a second flight.', change: 'Move sponsor surfaces to retargeting audiences.', stop: 'Stop chasing; accept only bundled media.' },
    scores: { impact: 2, confidence: 1, cost: 3, speed: 2, risk: 3 },
  },
];

export const REJECTED = [
  { name: 'Broad paid-social prospecting', why: 'In the benchmark, Paid Social had one of the weakest show-up rates, and here it already has opt-out fatigue. We keep retargeting only (W02).' },
  { name: 'Flat-fee celebrity influencers', why: 'You pay for reach whether or not anyone attends. The pay-per-scan creator pilot tests the same audience with variable cost.' },
  { name: 'Hoardings, radio and print', why: 'High fixed cost and no scan attribution, so we couldn\'t run a scale / stop decision on it.' },
  { name: 'Free entry to headline nights', why: 'Capacity is capped at 6,200 per night, and free tickets invite no-shows. A ₹299 ticket filters for intent and funds the artists.' },
];

export type BetStatus = 'Scale' | 'Change' | 'Stop' | 'No data';
export function betScorecard(snap: any) {
  const ch = (id: string) => snap.channels.find((c: any) => c.id === id);
  return BETS.map(b => {
    const cs = b.campaigns.map(ch).filter(Boolean);
    const projected = cs.reduce((s: number, c: any) => s + (c.extra?.endVerified ?? c.projectedVerified ?? 0), 0);
    const plan = cs.reduce((s: number, c: any) => s + (c.extra?.planVerified || 0), 0);
    const budget = cs.reduce((s: number, c: any) => s + (c.budget || 0), 0);
    const spend = cs.reduce((s: number, c: any) => s + (c.spend || 0), 0);
    const projSpend = cs.reduce((s: number, c: any) => s + (c.extra?.endSpend ?? c.projectedSpend ?? 0), 0);
    let value: number | null = null; const secondary: { label: string; value: string }[] = [];
    if (b.id === 'squad') { value = cs[0]?.extra?.kFactor ?? null; }
    else if (b.id === 'headline') { const t = cs[0]?.extra?.tickets || 0; value = t ? Math.min(1, t / 1000) : null; secondary.push({ label: 'Tickets sold', value: t.toLocaleString('en-IN') }); secondary.push({ label: 'Capacity', value: '7,500' }); }
    else if (b.id === 'scan') {
      const planSpend = cs.reduce((s: number, c: any) => s + (c.budget || 0), 0);
      const planCpv = plan ? planSpend / plan : null; const cpv = projected ? projSpend / projected : null;
      value = planCpv && cpv ? cpv / planCpv : null;
      cs.forEach((c: any) => secondary.push({ label: c.id + ' ₹/verified', value: c.costPerVerified ? '₹' + Math.round(c.costPerVerified).toLocaleString('en-IN') + ' (' + c.badge + ')' : '—' }));
    } else { value = plan ? projected / plan : null; }
    if (b.id === 'cup') { const w08 = ch('W08'); secondary.push({ label: 'Colleges signed', value: String(w08?.extra?.colleges ?? 0) + ' (gate 12 by Wk 2)' }); }
    let status: BetStatus = 'No data';
    if (value != null) {
      const L = b.leading;
      if (L.better === 'higher') status = value >= L.scale ? 'Scale' : value < L.stop ? 'Stop' : 'Change';
      else status = value <= L.scale ? 'Scale' : value > L.stop ? 'Stop' : 'Change';
    }
    if (cs.length && cs.every((c: any) => c.status !== 'active')) status = 'Stop';
    return { id: b.id, rank: b.rank, name: b.name, verdict: b.verdict, campaigns: b.campaigns, score: weighted(b.scores), leading: { ...b.leading, value }, status,
      projectedVerified: projected, planVerified: plan, budget, spend, secondary, nextAction: status === 'Scale' ? b.actions.scale : status === 'Stop' ? b.actions.stop : b.actions.change };
  });
}
