// Copilot orchestration: Gemini function-calling over deterministic tools, with an honest rules-based fallback.
import { TOOL_DECLS, runTool, Ctx, MISSING_CONCEPTS } from './tools';
import { OWNERS } from '../workspace';

export type ChatMsg = { role: 'user' | 'assistant'; text: string };
export type Reply = { text: string; proposals: any[]; trace: { tool: string; args: any }[]; engine: 'gemini' | 'fallback'; memory: Record<string, any>; notice?: string; model?: string; sources?: { dataset: string; snapshot: string } };

const SYSTEM = (ctx: Ctx) => `You are the Growth Analyst & Copilot inside the "Growth Center" for the Mumbai Inter-College Fest 2027 (event 26–28 Feb 2027).
Two datasets exist: "benchmark" = the original Challenge A records of a past 2-day campus fest (read-only; campaigns C01–C07), and "workspace" = the live 2027 campaign workspace (campaigns W01–W10, daily metrics, tasks; seeded with SIMULATED data plus the team's edits).
The user is currently viewing dataset="${ctx.mode}" at snapshot date ${ctx.mode === 'benchmark' ? ctx.benchDate : ctx.wsDate} (end of day IST). Default to that dataset unless the user names the other one.
RULES — follow strictly:
1. Never compute from memory or guess numbers. Get every number from a tool call, then quote it. The UI already shows the dataset, snapshot date and tools used, so do not append a source line.
2. Distinguish OBSERVED data from PROJECTIONS/ASSUMPTIONS explicitly. In the workspace the event hasn't happened: verified attendees are projected.
3. Before answering about any attribute not obviously in the tables (college, stream, age, gender, location, revenue, weather, competitors, creative/video metrics, satisfaction), call check_data_availability. If unavailable, say plainly the dataset does not contain it, name what IS available, and do not estimate.
4. "Diagnose" = name the worst campaign on the relevant metric, then show where its funnel leaks versus the portfolio (identified→registered, registered→confirmed, confirmed→show-up or engaged-share, opt-out rate) using get_channel_table numbers.
5. Recommendations must reference the Scale/Watch/Fix/Stop thresholds and the numbers behind them.
6. To create a task: call propose_task (owner = campaign owner unless told otherwise; deadline within 7 days of the snapshot; rationale with numbers). Then tell the user to confirm the card — NEVER say it is saved.
7. For "what if we shift ₹X" use simulate_reallocation and report from/to deltas, the cap if hit, and that it is a projection.
8. Be concise: short paragraphs or a compact list, numbers formatted in Indian style (₹1,20,000). Resolve follow-ups like "that channel" from the conversation.
9. For "how are our bets / strategy doing" use get_bet_scorecard and report each bet's leading indicator against its scale/stop thresholds and the pre-agreed next action.
10. For trend, momentum, pacing or "what changed / what is driving it" questions use get_weekly_trend (weekly actual vs plan pace, budget burn, last-7 vs prior-7 movers). Name the campaigns driving the change with numbers.
11. If the evidence is thin (e.g. fewer than ~50 confirmations, or a single week of data), say so and state what data would settle it.
Owners: ${OWNERS.map(o => o.id + ' ' + o.name).join(', ')}.`;

function upper(schema: any): any {
  if (Array.isArray(schema)) return schema.map(upper);
  if (schema && typeof schema === 'object') { const o: any = {}; for (const [k, v] of Object.entries(schema)) o[k] = k === 'type' && typeof v === 'string' ? v.toUpperCase() : upper(v); return o; }
  return schema;
}

// Free-tier keys hit per-model rate limits (429) and model names get retired (404), so try a short chain of flash models.
export const GEMINI_MODELS = Array.from(new Set([process.env.GEMINI_MODEL, 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.5-flash', 'gemini-3.8-flash'].filter(Boolean) as string[]));
// Models that just hung or were overloaded are tried last for a few minutes, so one bad model doesn't slow every question.
const coolUntil = new Map<string, number>();
const ordered = () => [...GEMINI_MODELS].sort((a, b) => Number((coolUntil.get(a) || 0) > Date.now()) - Number((coolUntil.get(b) || 0) > Date.now()));
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
class GeminiHttpError extends Error { constructor(public status: number, msg: string) { super(msg); } }

export async function askGemini(history: ChatMsg[], message: string, ctx: Ctx, key: string): Promise<Reply> {
  let last: any; const started = Date.now();
  for (const model of ordered()) {
    if (Date.now() - started > 30_000) break; // stay inside the serverless 60s limit
    for (let attempt = 0; attempt < 2; attempt++) {
      try { const r = await askGeminiModel(history, message, ctx, key, model); r.model = model; return r; }
      catch (e: any) {
        last = e;
        if (e instanceof GeminiHttpError && [400, 401, 403].includes(e.status) && /API key|API_KEY|UNAUTHENTICATED|PERMISSION/i.test(e.message)) throw new Error('Gemini rejected the API key. Check it in Google AI Studio.');
        // 503 = model overloaded (temporary): retry the same model with backoff before moving on.
        if (e instanceof GeminiHttpError && e.status === 503 && attempt < 1) { await sleep(500); continue; }
        if (e?.name === 'TimeoutError') { coolUntil.set(model, Date.now() + 300_000); break; } // hung model → next model
        if (!(e instanceof GeminiHttpError) || ![404, 429, 500, 503].includes(e.status)) throw e;
        coolUntil.set(model, Date.now() + 120_000);
        break; // retired / rate-limited / still overloaded → next model
      }
    }
  }
  throw last;
}

async function askGeminiModel(history: ChatMsg[], message: string, ctx: Ctx, key: string, model: string): Promise<Reply> {
  const contents: any[] = history.slice(-10).map(m => ({ role: m.role === 'user' ? 'user' : 'model', parts: [{ text: m.text }] }));
  contents.push({ role: 'user', parts: [{ text: message }] });
  const trace: Reply['trace'] = []; const proposals: any[] = [];
  for (let step = 0; step < 6; step++) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, signal: AbortSignal.timeout(10000),
      body: JSON.stringify({ systemInstruction: { parts: [{ text: SYSTEM(ctx) }] }, contents, tools: [{ functionDeclarations: upper(TOOL_DECLS).map((d: any) => (d.parameters && Object.keys(d.parameters.properties || {}).length === 0 ? { name: d.name, description: d.description } : d)) }], generationConfig: { temperature: 0.2, ...(model.startsWith('gemini-3') ? { thinkingConfig: { thinkingLevel: 'low' } } : {}) } }),
    });
    if (!res.ok) throw new GeminiHttpError(res.status, `Gemini ${model} HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const data = await res.json();
    const parts: any[] = data?.candidates?.[0]?.content?.parts || [];
    const calls = parts.filter(p => p.functionCall);
    if (!calls.length) {
      const text = parts.map(p => p.text || '').join('').trim();
      if (!text) throw new Error('Empty Gemini response');
      return { text, proposals, trace, engine: 'gemini', memory: {}, sources: { dataset: ctx.mode, snapshot: (ctx.mode === 'benchmark' ? ctx.benchDate : ctx.wsDate) + ' EOD IST' } };
    }
    contents.push({ role: 'model', parts }); // keep thought signatures alongside function calls
    const responses = calls.map(p => {
      const { name, args } = p.functionCall; trace.push({ tool: name, args });
      let out: any; try { out = runTool(name, args || {}, ctx); } catch (e: any) { out = { error: e.message }; }
      if (name === 'propose_task' && out?.draft) proposals.push(out.draft);
      return { functionResponse: { name, response: { result: out } } };
    });
    contents.push({ role: 'user', parts: responses });
  }
  return { text: 'I hit my tool-call limit before finishing. Please narrow the question.', proposals, trace, engine: 'gemini', memory: {} };
}

// ---------------------------------------------------------------------------------------------
// Fallback analyst: deterministic intent routing over the same tools (used when no/failed API key).
const inr = (n: number | null | undefined) => n == null ? 'n/a' : '₹' + Math.round(n).toLocaleString('en-IN');
const pct = (n: number | null | undefined, d = 1) => n == null ? 'n/a' : (n * 100).toFixed(d) + '%';
const num = (n: number) => Math.round(n).toLocaleString('en-IN');

const METRIC_WORDS: [RegExp, { b: string; w: string }][] = [
  [/opt.?outs?/i, { b: 'opt_outs', w: 'opt_outs' }], [/identified|leads?/i, { b: 'identified', w: 'identified' }],
  [/reconfirm/i, { b: 'reconfirmed_after_cancel', w: 'confirmations' }], [/cancell?ation|cancel/i, { b: 'ever_cancelled', w: 'cancellations' }],
  [/spend|cost|budget spent/i, { b: 'spend', w: 'spend' }], [/registration starts?/i, { b: 'registration_starts', w: 'registrations' }], [/registrations?|registered/i, { b: 'registrations', w: 'registrations' }],
  [/confirm(ed|ations?)?/i, { b: 'confirmed', w: 'confirmed_net' }], [/attendee|attendance|verified|show.?ups?/i, { b: 'verified_attendees', w: 'projected_verified' }],
  [/page visits?|visits?/i, { b: 'page_visits', w: 'sessions' }], [/impressions?/i, { b: 'impressions', w: 'impressions' }], [/clicks?/i, { b: 'clicks', w: 'clicks' }],
  [/sessions?/i, { b: 'landing_page_sessions', w: 'sessions' }], [/brochure/i, { b: 'brochure_downloads', w: 'engaged' }], [/questions?/i, { b: 'questions_submitted', w: 'engaged' }],
  [/tickets?/i, { b: 'checkin_scans', w: 'tickets_sold' }], [/denied/i, { b: 'denied_scans', w: 'cancellations' }],
];
const DIM_WORDS: [RegExp, string][] = [[/\bowner/i, 'owner'], [/\bchannel/i, 'channel'], [/\bcampaign/i, 'campaign'], [/\bweek/i, 'week'], [/\bday|date|daily/i, 'date'], [/\bbet\b/i, 'bet']];

function findCampaignIn(text: string, ctx: Ctx, memory: any): { id: string; name: string } | null {
  const s = text.toLowerCase();
  if (ctx.mode === 'workspace') {
    const hit = ctx.state.campaigns.find(c => s.includes(c.id.toLowerCase()) || s.includes(c.name.toLowerCase().split(' (')[0]) || (c.channel === 'referrals' && /referral|squad/.test(s)) || (c.channel === 'paid_social' && /paid social/.test(s)) || (c.channel === 'creators' && /creator/.test(s)) || (c.channel === 'ambassadors' && /ambassador/.test(s)) || (c.channel === 'college_partners' && /college partner/.test(s)) || (c.channel === 'contingents' && /college cup|contingent/.test(s)) || (c.channel === 'organic' && /organic/.test(s)) || (c.channel === 'community' && /community/.test(s)) || (c.channel === 'ticketing' && /headline|ticket/.test(s)) || (c.channel === 'sponsor_media' && /sponsor/.test(s)));
    return hit ? { id: hit.id, name: hit.name } : null;
  }
  const map: [RegExp, string][] = [[/ambassador|c01/, 'C01'], [/paid social|c02/, 'C02'], [/creator|c03/, 'C03'], [/college partner|c04/, 'C04'], [/referral|c05/, 'C05'], [/organic|c06/, 'C06'], [/community|c07/, 'C07']];
  const m = map.find(([re]) => re.test(s)); return m ? { id: m[1], name: m[1] } : null;
}

export function fallbackAnswer(history: ChatMsg[], messageIn: string, ctx: Ctx, memory: Record<string, any> = {}): Reply {
  let message = messageIn; const m = message.toLowerCase(); const trace: Reply['trace'] = []; const call = (name: string, args: any) => { trace.push({ tool: name, args }); return runTool(name, args, ctx); };
  const dsLabel = ctx.mode === 'benchmark' ? `benchmark · ${ctx.benchDate} EOD` : `workspace · ${ctx.wsDate} EOD`;
  const out = (text: string, extra: Partial<Reply> = {}): Reply => ({ text, proposals: [], trace, engine: 'fallback', sources: { dataset: ctx.mode, snapshot: (ctx.mode === 'benchmark' ? ctx.benchDate : ctx.wsDate) + ' EOD IST' }, ...extra, memory: { ...memory, ...(extra.memory || {}) } });

  // 1) Honest refusal for fields that do not exist
  const miss = MISSING_CONCEPTS.find(x => x.re.test(message));
  if (miss) {
    const r = call('check_data_availability', { concept: message });
    return out(`I can't answer that from the data: neither dataset contains **${miss.concept}**. ${miss.why}\n\nWhat I *can* break attendance down by: campaign/channel, owner, first-touch source, registration and check-in dates, and (benchmark) Day 1 vs Day 2. If you want stream-level analysis for 2027, we'd need to add a "college" and "stream" field to the registration form — I can draft that as a task.`);
  }
  // 2) Reallocation simulation
  const amt = (() => { const mm = m.match(/₹?\s?([\d,.]+)\s*(k|l|lakh|lac)?/i); if (!mm || !/shift|move|realloc|transfer/.test(m)) return null; let v = parseFloat(mm[1].replace(/,/g, '')); const u = (mm[2] || '').toLowerCase(); if (u === 'k') v *= 1e3; if (u.startsWith('l')) v *= 1e5; return v; })();
  if (amt) {
    const fromTxt = m.split(/\bto\b/)[0]; const toTxt = m.split(/\bto\b/).slice(1).join(' to ');
    let from = /that channel|that campaign|\bit\b|this channel/.test(fromTxt) && memory.lastCampaign ? memory.lastCampaign : findCampaignIn(fromTxt, ctx, memory);
    const to = findCampaignIn(toTxt || 'referrals', ctx, memory);
    if (!from && memory.lastCampaign) from = memory.lastCampaign;
    if (!from || !to) return out('Tell me which campaign to move budget from and to (e.g. "shift ₹25,000 from Creator Collectives to Squad Unlock Referrals").');
    const r = call('simulate_reallocation', { from_campaign: from.id, to_campaign: to.id, amount: amt });
    if (r.error) return out(r.error);
    if (r.counterfactual) return out(`**Hindsight counterfactual (benchmark):** moving ${inr(r.moved)} from ${r.from.name} to ${r.to.name} would have changed verified attendees by **${r.netVerifiedDelta >= 0 ? '+' : ''}${num(r.netVerifiedDelta)}** (${r.from.name} ${r.from.delta}, ${r.to.name} +${r.to.delta}).\n\nMethod: ${r.method}`, { memory: { lastCampaign: from } });
    return out(`**Projected impact of shifting ${inr(r.requested)}** from ${r.from.name} to ${r.to.name}:\n` +
      (r.capped ? `- Only **${inr(r.moved)}** can move — that's all ${r.from.name} has left of its budget (${inr(r.fromRemainingBudget)} remaining).\n` : '') +
      `- ${r.from.name}: ${num(r.from.before)} → ${num(r.from.after)} projected verified (${r.from.delta})\n- ${r.to.name}: ${num(r.to.before)} → ${num(r.to.after)} (+${r.to.delta})\n- **Net: ${r.netVerifiedDelta >= 0 ? '+' : ''}${num(r.netVerifiedDelta)} projected verified attendees** (incl. gate registrations)\n\nThis is a projection, not observed data. ${r.method}`,
      { memory: { lastCampaign: from, lastShift: r } });
  }
  // 3) Create / propose task
  if (/create|add|make|log|set up|assign/.test(m) && /task|action|todo|to-do/.test(m) || /^(yes|ok|do it|go ahead)/.test(m) && memory.pendingSuggestion) {
    const tbl = call('get_channel_table', { sort_by: 'costPerVerified', descending: true, dataset: 'workspace' });
    const target = findCampaignIn(m, { ...ctx, mode: 'workspace' }, memory) || (memory.lastCampaign && memory.lastCampaign.id?.startsWith('W') ? memory.lastCampaign : null) || { id: tbl.rows.find((r: any) => r.status === 'active' && r.costPerVerified)?.id };
    const row = tbl.rows.find((r: any) => r.id === target.id) || tbl.rows[0];
    const ref = tbl.rows.find((r: any) => r.id === 'W05');
    const pause = /pause|stop|cut/.test(m); const realloc = /realloc|shift|move/.test(m);
    const title = (pause ? `Pause low-performing spend on ${row.name}` : `Fix ${row.name}`) + (realloc ? ` and reallocate remaining ${inr(row.extra?.remainingBudget)} to Squad Unlock` : '');
    const deadline = new Date(Date.parse(ctx.wsDate + 'T00:00:00Z') + 3 * 86400000).toISOString().slice(0, 10);
    const r = call('propose_task', { title, campaign_id: row.id, owner_id: row.id && ctx.state.campaigns.find(c => c.id === row.id)?.owner_id, deadline, priority: 'high', rationale: `${row.name}: projected ${inr(row.costPerVerified)} per verified attendee (${row.badge}: ${row.badgeReason}); engaged-share ${pct(row.engagedShare, 0)}. Squad Unlock projects ${inr(ref?.costPerVerified)} per verified.` });
    return out(`Here's a draft task — **it is not saved until you confirm it** on the card below:\n- **${r.draft.title}**\n- Owner: ${OWNERS.find(o => o.id === r.draft.owner_id)?.name} · due ${r.draft.deadline} · priority ${r.draft.priority}\n- Why: ${r.draft.rationale}`, { proposals: [r.draft], memory: { lastCampaign: { id: row.id, name: row.name } } });
  }
  // 3c) Strategy bets scorecard
  if (/\bbets?\b|scorecard|strategy|double down|which ideas|our ideas/.test(m)) {
    const r = call('get_bet_scorecard', {});
    const f = (b: any) => b.leading.value == null ? 'n/a' : b.leading.fmt === 'pct' ? pct(b.leading.value, 0) : b.leading.fmt === 'ratio' ? b.leading.value.toFixed(2) : b.leading.value.toFixed(2) + '×';
    const th = (b: any) => b.leading.fmt === 'pct' ? `${pct(b.leading.scale, 0)} / ${pct(b.leading.stop, 0)}` : `${b.leading.scale} / ${b.leading.stop}`;
    return out(`**Bet scorecard at ${ctx.wsDate}** (projected, not observed):\n` + r.bets.map((b: any) => `- **#${b.rank} ${b.name}** (score ${b.score.toFixed(2)}): ${b.leading.label} **${f(b)}** vs scale/stop ${th(b)} → **${b.status}**. Projected ${num(b.projectedVerified)} vs plan ${num(b.planVerified)} verified. Next: ${b.nextAction}`).join('\n'));
  }
  // 3d) Trend / momentum / what changed
  if (/trend|momentum|week.over.week|\bwow\b|last week|this week|what changed|driving|accelerat|slowing|pacing|\bpace\b/.test(m) && !/diagnos|worst|leak|bottleneck/.test(m)) {
    const r = call('get_weekly_trend', {});
    const wk = r.weeks.slice(-3); const lw = r.weeks[r.weeks.length - 1];
    const up = r.movers_last7_vs_prior7.filter((x: any) => x.change > 0).slice(0, 3); const down = r.movers_last7_vs_prior7.filter((x: any) => x.change < 0).slice(-3).reverse();
    const fmtM = (x: any) => `${x.name} ${x.change > 0 ? '+' : ''}${num(x.change)} (${num(x.prior7)} → ${num(x.last7)})`;
    return out(`**Momentum at ${ctx.wsDate}:**\n` + wk.map((w: any) => `- ${w.week} (${w.from.slice(5)}–${w.to.slice(5)}): **${num(w.netConfirmed)}** net confirmed, spend ${inr(w.spend)}`).join('\n') +
      `\n\nCumulative ${num(lw.cumulative)} vs plan pace ${num(lw.planCumulative)} (**${lw.cumulative >= lw.planCumulative ? '+' : ''}${num(lw.cumulative - lw.planCumulative)}**). Spend ${inr(lw.cumSpend)} vs linear budget pace ${inr(lw.budgetPace)}.\n\n` +
      `**Driving it (last 7 days vs prior 7):**\n${up.map((x: any) => '- ▲ ' + fmtM(x)).join('\n')}${down.length ? '\n' + down.map((x: any) => '- ▼ ' + fmtM(x)).join('\n') : ''}\n\nPlan pace is a benchmark pacing prior, not a commitment.`);
  }
  // 3b) Explicit rate questions ("highest opt-out rate per lead", "show-up rate by channel") go to the ratio engine, not cost diagnosis
  const rateQ = /(rate|per |ratio|share|%)/.test(m) && !/cost per|cac|₹|diagnos/.test(m) && METRIC_WORDS.filter(([re]) => re.test(m)).length >= 1 && /opt.?out|cancel|reconfirm|registration|confirm|identified|lead/.test(m);
  if (rateQ && !DIM_WORDS.some(([re]) => re.test(m))) message = message + ' by campaign';
  // 4) Worst / best channel diagnosis
  if (!rateQ && (/worst|best|highest|lowest|underperform|leak|diagnos|bottleneck|which channel|which campaign/.test(m) && !/by owner|per owner/.test(m))) {
    const best = /best|lowest cost|most efficient/.test(m);
    const tbl = call('get_channel_table', { sort_by: 'costPerVerified', descending: !best });
    const rows = tbl.rows.filter((r: any) => r.costPerVerified != null && r.status !== 'paused' && r.status !== 'stopped');
    const named = !/worst|best|highest|lowest|which channel|which campaign/.test(m) ? findCampaignIn(m, ctx, memory) : null;
    const w = (named && tbl.rows.find((r: any) => r.id === named.id)) || rows[0]; if (!w) return out('No campaign has both spend and yield at this snapshot yet.');
    const P = tbl.rows.filter((r: any) => !(r.extra?.tickets > 0)).reduce((a: any, r: any) => { a.i += r.identified; a.r += r.registered; a.c += r.confirmed; a.o += (r.optOutRate || 0) * r.identified; a.v += r.verified; return a; }, { i: 0, r: 0, c: 0, o: 0, v: 0 });
    const lines = [
      `identified → registered: **${pct(w.registered / Math.max(1, w.identified))}** vs portfolio ${pct(P.r / Math.max(1, P.i))}`,
      `registered → confirmed: **${pct(w.confirmed / Math.max(1, w.registered))}** vs ${pct(P.c / Math.max(1, P.r))}`,
      ctx.mode === 'benchmark' && w.showUp != null ? `confirmed → showed up: **${pct(w.showUp)}** vs ${pct((P.v - (ctx.mode === 'benchmark' ? 0 : 0)) / Math.max(1, P.c))} (portfolio incl. attributed only)` : `engaged-share of confirmed (show-up predictor): **${pct(w.engagedShare, 0)}** vs plan 55%`,
      `opt-out rate: **${pct(w.optOutRate)}** of identified vs ${pct(P.o / Math.max(1, P.i))}`,
    ];
    const leak = ctx.mode === 'benchmark' && w.showUp != null && w.showUp < 0.7 ? 'The biggest leak is **after confirmation** — confirmed people not showing up.' : (w.engagedShare != null && w.engagedShare < 0.4 ? 'The leak is **post-confirmation quality**: low engagement predicts weak show-up, so each confirmed lead is worth less.' : 'The leak is mainly **cost**: spend is high relative to the confirmed volume it produces.');
    const head = named && w.id === named.id ? `**Diagnosis: ${w.name}**` : `**${best ? 'Most' : 'Least'} efficient: ${w.name}**`;
    const optLeak = w.optOutRate != null && w.optOutRate > 0.05 ? `Opt-out is **${pct(w.optOutRate)}** of identified leads, above the 5% guardrail: audience fatigue. Pause frequency-capped sends and refresh targeting before adding spend. ` : '';
    return out(`${head} — ${inr(w.costPerVerified)} per ${w.costBasis} verified attendee (badge **${w.badge}**: ${w.badgeReason}). Spend ${inr(w.spend)}.\n\nWhere it leaks:\n- ${lines.join('\n- ')}\n\n${optLeak}${leak}${!best ? ` Lowest-cost alternative right now: ${rows[rows.length - 1].name} at ${inr(rows[rows.length - 1].costPerVerified)}.` : ''}`, { memory: { lastCampaign: { id: w.id, name: w.name } } });
  }
  // 5) Ratio / metric by dimension (unfamiliar calculations)
  const m2 = message.toLowerCase(); const dims = DIM_WORDS.find(([re]) => re.test(m2))?.[1];
  const mets = METRIC_WORDS.filter(([re]) => re.test(m)).map(([, v]) => v);
  if (dims && mets.length) {
    const key = ctx.mode === 'benchmark' ? 'b' : 'w';
    let num1 = mets[0][key as 'b' | 'w'], den = mets[1]?.[key as 'b' | 'w'];
    if (/reconfirm/.test(m) && /cancel/.test(m)) { num1 = key === 'b' ? 'reconfirmed_after_cancel' : 'confirmations'; den = key === 'b' ? 'ever_cancelled' : 'cancellations'; }
    if (/opt.?out/.test(m) && /lead|identified/.test(m)) { num1 = 'opt_outs'; den = 'identified'; }
    if (/(rate|per|ratio|share|%)/.test(m) && den && num1 !== den) {
      const r = call('ratio_by', { numerator: num1, denominator: den, by: dims });
      const top = r.rows.slice(0, 8).map((x: any) => `- ${x.group}: **${x.ratio == null ? 'n/a' : (x.ratio < 5 ? pct(x.ratio) : num(x.ratio))}** (${num(x.numerator)} / ${num(x.denominator)})`).join('\n');
      return out(`**${num1} ÷ ${den} by ${dims}** (highest first):\n${top}\n\nOverall: ${r.overall.ratio == null ? 'n/a' : pct(r.overall.ratio)} (${num(r.overall.numerator)} / ${num(r.overall.denominator)}).`);
    }
    const r = call('query_metric', { metric: num1, by: dims });
    const rows = Object.entries(r.values).sort((a: any, b: any) => b[1] - a[1]).slice(0, 10).map(([k, v]: any) => `- ${k}: **${num1 === 'spend' ? inr(v) : num(v)}**`).join('\n');
    return out(`**${num1} by ${dims}:**\n${rows}\n\nTotal: ${num1 === 'spend' ? inr(r.total) : num(r.total)}.`);
  }
  // 6) Tasks / owners
  if (/task|to-?do|action item|owner|workload|deadline/.test(m)) {
    const r = call('list_tasks', { status: 'any' });
    const open = r.tasks.filter((t: any) => t.status !== 'done');
    return out(`**${open.length} open tasks** (${r.tasks.length} total):\n` + open.map((t: any) => `- [${t.priority}] ${t.title} — ${t.owner}, due ${t.deadline} (${t.status})`).join('\n'));
  }
  // 7) Hygiene / attendance count
  if (/duplicate|dedup|clean|hygiene|how many (attendees|people)|attendance count|internal|test record/.test(m)) {
    const h = call('get_data_hygiene', {}).hygiene; const s = call('get_snapshot', { dataset: 'benchmark', date: ctx.benchDate });
    return out(`Benchmark cleaning: daily_marketing ${h.daily_marketing.raw}→${h.daily_marketing.unique} (dupes ${h.daily_marketing.duplicateIds.join(', ')}), registration_history ${h.registration_history.raw}→${h.registration_history.unique}, check-ins ${h.checkins.raw}→${h.checkins.unique}. People: ${Object.entries(h.people.byType).map(([k, v]) => `${v} ${k}`).join(', ')}; ${h.people.sharedDisplayNames.length} display names shared across different person_ids (joins use IDs).\n\nVerified external attendees at ${ctx.benchDate}: **${num(s.kpis.verified)}** (incl. ${num(s.kpis.walkins)} walk-ins).`);
  }
  // 8) Projection / overview
  if (/on track|forecast|project|target|goal|gap|summary|overview|how are we|status|end of campaign|cac|budget/.test(m)) {
    const s = call('get_snapshot', {});
    const p = s.projection; const t = s.targets;
    return out(`**${s.label}**\n- ${ctx.mode === 'workspace' || !s.event.started ? 'Projected' : 'Actual'} verified attendees: **${num(p.verified)}**${t?.base ? ` vs base ${num(t.base)} (${p.gapToBase >= 0 ? '+' : ''}${num(p.gapToBase)})` : ''}${t?.stretch ? `, stretch ${num(t.stretch)} (${num(p.gapToStretch)})` : ''}\n- Spend to date ${inr(s.kpis.spend)}${ctx.mode === 'workspace' ? `; projected ${inr(p.spend)} → projected CAC ${inr(p.cac)}` : ''}\n- Top bottleneck: ${s.bottlenecks[0]?.title || 'none flagged'}\n\nBasis: ${p.basis}`);
  }
  return out(`I answer from the live data with computed tools. Try:\n- "Which channel has the worst cost per verified attendee, and where is it leaking?"\n- "Shift ₹25,000 from that channel to Student Referrals"\n- "Opt-out rate per identified lead by channel" · "cancellation-to-reconfirmation rate by owner"\n- "Are we on track for the base target?" · "How are our five bets doing?" · "What changed this week?"\n- "Create a high-priority task to pause low performers"`);
}
