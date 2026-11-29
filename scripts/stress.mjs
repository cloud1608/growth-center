// 10-case evaluator stress test against a running Growth Center (default http://localhost:3005)
const B = process.env.BASE || 'http://localhost:3005';
const j = async (p, o) => { const r = await fetch(B + p, o ? { method: o.method || 'POST', headers: { 'Content-Type': 'application/json' }, body: o.body ? JSON.stringify(o.body) : undefined } : undefined); return r.json(); };
const ask = (message, extra = {}) => j('/api/copilot', { body: { message, mode: 'workspace', forceFallback: !!process.env.FALLBACK, ...extra } });
let pass = 0, fail = 0; const ok = (name, cond, info = '') => { (cond ? pass++ : fail++); console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`); };
(async () => {
  const b = await j('/api/snapshot?mode=benchmark&date=2025-04-20');
  ok('1 Dedup: daily_marketing 483→481', b.hygiene.daily_marketing.raw === 483 && b.hygiene.daily_marketing.unique === 481, b.hygiene.daily_marketing.duplicateIds.join(','));
  ok('2 Dedup: registration_history 5911→5907, check-ins 3390→3370', b.hygiene.registration_history.unique === 5907 && b.hygiene.checkins.unique === 3370);
  ok('3 Verified external attendees = 2,050 (125 walk-ins)', b.kpis.verified === 2050 && b.kpis.walkins === 125, `verified=${b.kpis.verified}`);
  ok('4 Net spend = ₹2,74,000', b.kpis.spend === 274000);
  const m = await j('/api/snapshot?mode=benchmark&date=2025-03-01');
  ok('5 Point-in-time 2025-03-01: Jan-15 target 1,800/₹2,40,000 and zero check-ins', m.targets.base === 1800 && m.targets.budget === 240000 && m.kpis.verified === 0, `target=${m.targets.base}, verified=${m.kpis.verified}`);
  const a10 = await j('/api/snapshot?mode=benchmark&date=2025-04-11');
  ok('6 Pre-event spend excludes post-event credits (₹2,76,500 on Apr 11)', a10.kpis.spend === 276500, `spend=${a10.kpis.spend}`);
  // live mutation
  const before = await j('/api/snapshot?mode=workspace&date=2027-01-24');
  const st = await j('/api/state'); const w05 = st.state.campaigns.find(c => c.id === 'W05');
  await j('/api/campaigns', { body: { ...w05, budget: w05.budget + 100000 } });
  const after = await j('/api/snapshot?mode=workspace&date=2027-01-24');
  const r1 = await ask('Are we on track for the base target? What is the projected verified total?', { forceFallback: true });
  ok('7 Live mutation: +₹1L to W05 raises projection and Copilot quotes new number', after.projection.verified > before.projection.verified && r1.text.includes(after.projection.verified.toLocaleString('en-IN')), `${before.projection.verified} → ${after.projection.verified}`);
  await j('/api/campaigns', { body: w05 });
  const r2 = await ask('cancellation-to-reconfirmation rate by owner', { mode: 'benchmark', forceFallback: true });
  const r3 = await ask('Which channel has the highest opt-out rate per identified lead?', { mode: 'benchmark', forceFallback: true });
  ok('8 Unfamiliar calc: reconfirm/cancel by owner + opt-out per lead', /T04 Arjun Verma/.test(r2.text) && /%/.test(r2.text) && /Paid Social|paid_social|C02/.test(r3.text), (r3.text.split('\n')[1] || '').slice(0, 80));
  const d = await ask('Which channel has the worst cost per verified external attendee right now, and where in the funnel is it leaking?');
  const t = await ask('Create a high-priority task to pause low-performing ad sets and reallocate that budget.', { memory: d.memory });
  const draft = t.proposals?.[0]; let persisted = false;
  if (draft) { const saved = await j('/api/tasks', { body: { ...draft, source: 'copilot' } }); const st2 = await j('/api/state'); persisted = st2.state.tasks.some(x => x.id === saved.id); await j('/api/tasks?id=' + saved.id, { method: 'DELETE' }); }
  ok('9 Insight→action: draft only until confirmed, then persists', !!draft && /not saved until you confirm|confirm/i.test(t.text) && persisted, draft?.title);
  const u1 = await ask('What percentage of attendees came from engineering colleges?'); const u2 = await ask('What was our Instagram Reel watch time?');
  ok('10 Uncertainty: refuses missing fields (stream, watch time)', /can't answer|does not contain|doesn.t contain|not contain/i.test(u1.text) && /can't answer|not contain|no creative/i.test(u2.text));
  console.log(`\n${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
})();
