'use client';
import { useState } from 'react';
import { ResponsiveContainer, ComposedChart, Area, Line, XAxis, YAxis, Tooltip, CartesianGrid, BarChart, Bar, Cell } from 'recharts';
import { inr, num, pct, signed, Badge } from './util';
import { Icon, CountUp, Ring, Spark, Delta } from './ui';

export const TT = { background: '#FFFDF9', border: '1px solid #E6E0D3', borderRadius: 10, fontSize: 12, boxShadow: '0 12px 40px rgba(23,22,28,.16)', padding: '8px 12px' };
const AX = { fontSize: 10.5, fill: '#8D877C' };
const short = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export default function Overview({ snap, prev, state, onTask, ask, changed, simulate, go }: any) {
  const ws = snap.mode === 'workspace'; const p = snap.projection; const t = snap.targets; const started = snap.event.started;
  const headline = ws || !started ? p.verified : snap.kpis.verified;
  const comparable = prev && !!prev.isForecast === !!snap.isForecast;
  const prevHead = comparable ? (ws || !prev.event.started ? prev.projection.verified : prev.kpis.verified) : null;
  const series: any[] = snap.series || [];
  const forecast: any[] = snap.forecast || [];
  const chart = series.map((d, i) => i === series.length - 1 && forecast.length ? { ...d, fcCum: d.cumulative } : d).concat(forecast);
  // Daily rows up to the selected date (actual, then projected) for the tiles.
  const daily: { net: number; spend: number }[] = !snap.isForecast ? series : series.concat(forecast.filter(d => d.date <= snap.date).map((d, i) => ({ net: d.fcCum - (i ? forecast[i - 1].fcCum : series[series.length - 1].cumulative), spend: d.fcSpend - (i ? forecast[i - 1].fcSpend : series[series.length - 1].cumSpend) })));
  const maxScale = Math.max(t?.stretch || 0, t?.base || 0, headline) * 1.06 || 1;
  const pulse = (k: string) => changed.has(k) ? 'pulse' : '';
  const budgetUsed = t?.budget ? snap.kpis.spend / t.budget : null;
  const paceRow = snap.isForecast ? forecast.filter(d => d.date <= snap.date).pop() : series[series.length - 1];
  const pace = paceRow ? paceRow.budgetPace / (t?.budget || 1) : null;

  return (
    <div>
      <div className="hero-row">
        <div className="hero">
          <div>
            <div className="eyebrow"><Icon name="users" size={13} />{snap.isForecast ? `Projected verified attendees · secured by ${short(snap.date)}` : ws || !started ? 'Projected verified attendees · end of campaign' : 'Verified external attendees'}</div>
            <div className={`big ${pulse('verified')}`}><CountUp value={headline} format={num} /></div>
            <div className="meta">
              {snap.isForecast && p.verified !== p.end.verified && <span>Full campaign <b>{num(p.end.verified)}</b> · CAC <b>{inr(p.end.cac)}</b></span>}
              {prevHead != null && <span><Delta value={headline - prevHead} /> vs 7 days ago</span>}
              {p.gapToBase != null && <span>Gap to base <b>{signed(p.gapToBase)}</b></span>}
              {p.cac != null && <span>{ws || !started ? 'Projected CAC' : 'CAC'} <b>{inr(ws ? p.cac : started ? snap.kpis.cac : p.cac)}</b>{t?.targetCac ? <> / target {inr(t.targetCac)}</> : null}</span>}
            </div>
            <div className="hero-parts">{[...p.parts].sort((a: any, b: any) => b.value - a.value).slice(0, 4).map((x: any) => <span key={x.label} title={x.label}>{x.label.split(' (')[0]}<b>{num(x.value)}</b></span>)}</div>
          </div>
          {t?.base ? <Ring value={headline} base={t.base} stretch={t.stretch} /> : null}
          {t?.base ? <div className="hero-track">
            <div className="fill" style={{ width: `${Math.min(100, headline / maxScale * 100)}%` }} />
            <div className="mk" style={{ left: `${t.base / maxScale * 100}%` }}>base {num(t.base)}</div>
            {t.stretch ? <div className="mk st flip" style={{ left: `${t.stretch / maxScale * 100}%` }}>stretch {num(t.stretch)}</div> : null}
          </div> : <div className="hero-track" style={{ opacity: .4 }}><div className="fill" style={{ width: 0 }} /></div>}
        </div>
        <div className="tiles">
          <div className="tile"><div className="l"><span className="ic"><Icon name="rupee" size={13} /></span>{snap.isForecast ? 'Projected spend' : 'Spend to date'}</div>
            <div className={`n ${pulse('spend')}`}><CountUp value={snap.kpis.spend} format={inr} /></div>
            <div className="s">{budgetUsed != null ? <>{pct(budgetUsed, 0)} of {inr(t.budget)}</> : 'no budget in effect'}{pace != null ? <> · pace {pct(pace, 0)}</> : null}</div>
            {series.length ? <div className="spark"><Spark data={daily.slice(-28).map(d => d.spend)} color="#17161C" /></div> : null}</div>
          <div className="tile"><div className="l"><span className="ic"><Icon name="target" size={13} /></span>{ws || !started ? 'Projected CAC' : 'Actual CAC'}</div>
            <div className={`n ${pulse('cac')}`}>{inr(ws ? p.cac : started ? snap.kpis.cac : p.cac)}</div>
            <div className="s">target {inr(t?.targetCac)} {comparable && prev.projection.cac && p.cac ? <Delta value={p.cac - prev.projection.cac} invert format={n => inr(Math.abs(n))} /> : null}</div>
            {ws && <div className="spark" style={{ fontSize: 11, color: 'var(--muted)' }}>{p.cac && t?.targetCac ? <div className="mini-bar" style={{ height: 6 }}><i style={{ width: `${Math.min(100, t.targetCac / p.cac * 100)}%`, background: p.cac <= t.targetCac ? 'var(--sage)' : 'var(--accent)' }} /></div> : null}<div style={{ marginTop: 5 }}>{p.cac <= (t?.targetCac || 0) ? 'Under target CAC' : `${pct(p.cac / t.targetCac - 1, 0)} above target`}</div></div>}</div>
          <div className="tile"><div className="l"><span className="ic"><Icon name="check" size={13} /></span>{snap.isForecast ? 'Projected confirmed' : 'Net confirmed'}</div>
            <div className={`n ${pulse('confirmed')}`}><CountUp value={snap.kpis.confirmed} format={num} /></div>
            <div className="s">{prev ? <><Delta value={snap.kpis.confirmed - prev.kpis.confirmed} /> this week</> : null}{ws ? <> · {num(snap.kpis.tickets)} tickets</> : <> · {num(snap.kpis.cancelled)} cancelled</>}</div>
            {series.length ? <div className="spark"><Spark data={daily.slice(-28).map(d => d.net)} /></div> : null}</div>
          <div className="tile"><div className="l"><span className="ic"><Icon name="clock" size={13} /></span>Days to event</div>
            <div className="n">{snap.event.daysToEvent > 0 ? snap.event.daysToEvent : started ? 'Live / past' : '0'}</div>
            <div className="s">{short(snap.event.start)} → {short(snap.event.end)}</div>
            {ws && <div className="spark"><div className="mini-bar" style={{ height: 6 }}><i style={{ width: `${Math.min(100, daily.length / 81 * 100)}%`, background: 'linear-gradient(90deg,#F2A541,#E4572E)' }} /></div><div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 5 }}>Day {daily.length} of 81-day campaign</div></div>}</div>
        </div>
      </div>

      <div className="grid g2">
        <Funnel snap={snap} ask={ask} />
        {ws ? <DecisionQueue snap={snap} onTask={onTask} ask={ask} simulate={simulate} go={go} /> : <Bottlenecks snap={snap} ws={ws} onTask={onTask} ask={ask} />}
      </div>

      {ws && series.length > 0 && <div className="grid g2 mt">
        <div className="card">
          <div className="card-h"><h3><Icon name="trend" size={16} />Confirmations vs plan pace</h3><span className="sub">cumulative net confirmed · actual, then projected to campaign end</span></div>
          <ResponsiveContainer width="100%" height={260}>
            <ComposedChart data={chart} margin={{ left: -8, right: 4, top: 6 }}>
              <defs><linearGradient id="cumg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#E4572E" stopOpacity={.28} /><stop offset="1" stopColor="#E4572E" stopOpacity={0} /></linearGradient></defs>
              <CartesianGrid stroke="#EFEAE0" vertical={false} />
              <XAxis dataKey="date" tick={AX} tickFormatter={short} stroke="#E6E0D3" interval={Math.ceil(chart.length / 7)} />
              <YAxis yAxisId="l" tick={{ ...AX, fontFamily: 'JetBrains Mono' }} stroke="#E6E0D3" tickFormatter={v => v >= 1000 ? (v / 1000).toFixed(1) + 'k' : v} />
              <YAxis yAxisId="r" orientation="right" hide />
              <Tooltip contentStyle={TT} labelFormatter={short} formatter={(v: any, n: any) => [num(v), n === 'cumulative' ? 'Cumulative actual' : n === 'fcCum' ? 'Projected' : n === 'planCum' ? 'Plan pace' : 'Daily net']} />
              <Bar isAnimationActive={false} yAxisId="r" dataKey="net" fill="#E6E0D3" radius={[2, 2, 0, 0]} barSize={4} />
              <Area isAnimationActive={false} yAxisId="l" dataKey="cumulative" stroke="#E4572E" strokeWidth={2.2} fill="url(#cumg)" />
              <Line isAnimationActive={false} yAxisId="l" dataKey="fcCum" stroke="#F2A541" strokeDasharray="2 4" strokeWidth={2.4} dot={false} />
              <Line isAnimationActive={false} yAxisId="l" dataKey="planCum" stroke="#17161C" strokeDasharray="5 4" dot={false} strokeWidth={1.5} />
            </ComposedChart>
          </ResponsiveContainer>
          {(() => { const l = series[series.length - 1]; const d = l.cumulative - l.planCum; return <div className="legend-row"><span><span className="sw" style={{ background: '#E4572E' }} />actual {num(l.cumulative)}</span><span><span className="sw" style={{ background: '#17161C' }} />plan pace {num(l.planCum)}</span>{forecast.length ? <span><span className="sw" style={{ background: '#F2A541' }} />projected {num(forecast[forecast.length - 1].fcCum)} by {short(forecast[forecast.length - 1].date)}</span> : null}<span><Delta value={d} /> {d >= 0 ? 'ahead of' : 'behind'} pace</span><button className="ask" style={{ marginLeft: 'auto' }} onClick={() => ask('What changed this week and which campaigns are driving the trend?')}><Icon name="sparkles" size={12} />Explain trend</button></div>; })()}
        </div>
        <BudgetBurn snap={snap} series={snap.isForecast ? series.concat(forecast.filter(d => d.date <= snap.date).map(d => ({ ...d, cumSpend: d.fcSpend }))) : series} go={go} />
      </div>}

      <div className="grid g2 mt">
        <div className="card">
          <div className="card-h"><h3><Icon name="layers" size={16} />Projected outcome by source</h3><span className="sub">{ws ? 'end-of-campaign forecast' : started ? 'observed' : 'pre-event projection'}</span></div>
          <ResponsiveContainer width="100%" height={Math.max(220, p.parts.length * 28)}>
            <BarChart data={p.parts.map((x: any) => ({ ...x, label: x.label.length > 30 ? x.label.slice(0, 29) + '…' : x.label, full: x.label })).sort((a: any, b: any) => b.value - a.value)} layout="vertical" margin={{ left: 0, right: 28 }}>
              <CartesianGrid horizontal={false} stroke="#EFEAE0" />
              <XAxis type="number" tick={{ ...AX, fontFamily: 'JetBrains Mono' }} stroke="#E6E0D3" />
              <YAxis type="category" dataKey="label" width={196} tick={{ fontSize: 11.5, fill: '#3A3731' }} stroke="#E6E0D3" />
              <Tooltip cursor={{ fill: '#F2EDE3' }} contentStyle={TT} formatter={(v: any) => [num(v) + ` (${pct(v / Math.max(1, p.verified), 0)} of total)`, 'Verified']} labelFormatter={(l: any, pl: any) => pl?.[0]?.payload?.full || l} />
              <Bar dataKey="value" radius={[0, 5, 5, 0]} barSize={16}>{p.parts.map((x: any, i: number) => <Cell key={i} fill={/Gate|Walk/.test(x.label) ? '#CFC6B4' : i % 2 ? '#2B2932' : '#17161C'} />)}</Bar>
            </BarChart>
          </ResponsiveContainer>
          <p className="legend"><b>How it's computed:</b> {p.basis}</p>
        </div>
        {ws ? <Bottlenecks snap={snap} ws={ws} onTask={onTask} ask={ask} /> : <div className="card">
          <div className="card-h"><h3><Icon name="calendar" size={16} />Attendance by day</h3><span className="sub">distinct verified external people</span></div>
          {snap.dayUnique && Object.keys(snap.dayUnique).length ? <table className="t"><tbody>{Object.entries(snap.dayUnique).map(([d, v]: any) => <tr key={d}><td>{d}</td><td className="r num">{num(v)}</td></tr>)}<tr><td><b>Unique across days</b></td><td className="r num"><b>{num(snap.kpis.verified)}</b></td></tr></tbody></table> : <p className="muted">No check-ins at this snapshot (event starts {snap.event.start}). Drag the timeline to the event dates.</p>}
          <div className="card-h" style={{ marginTop: 18 }}><h3><Icon name="flag" size={16} />Targets in effect</h3><span className="sub">latest effective_at ≤ snapshot</span></div>
          {t ? <div className="kv"><div>Version</div><div>{t.version} (from {t.effective_at.slice(0, 10)})</div><div>Unique visitors goal</div><div className="num">{num(t.base)}</div><div>Registration goal</div><div className="num">{num(t.extra?.registration_goal)}</div><div>Identified goal</div><div className="num">{num(t.extra?.identified_goal)}</div><div>Budget</div><div className="num">{inr(t.budget)}</div></div> : <p className="muted">No target version had taken effect yet.</p>}
        </div>}
      </div>
    </div>
  );
}

function Funnel({ snap, ask }: any) {
  const ws = snap.mode === 'workspace'; const t = snap.targets;
  const [hover, setHover] = useState<number | null>(null); const [sel, setSel] = useState<number | null>(null);
  const people = snap.funnel.filter((f: any) => f.kind !== 'anon'); const funnelMax = Math.max(...people.map((f: any) => f.value), 1);
  const prevPerson = (i: number) => { for (let j = i - 1; j >= 0; j--) if (snap.funnel[j].kind === 'person' && !/ticket/i.test(snap.funnel[j].stage)) return snap.funnel[j]; return null; };
  const stageTarget = (f: any) => { if (!t) return null; const ex = t.extra || {}; if (/Identified/.test(f.stage) && ex.identified_goal) return ex.identified_goal; if (/Registered/.test(f.stage) && ex.registration_goal) return ex.registration_goal; if (/verified/i.test(f.stage) && t.base) return t.base; return null; };
  const metricOf = (c: any, st: any) => /Identified/.test(st.stage) ? c.identified : /Registered/.test(st.stage) ? c.registered : /Confirmed/.test(st.stage) ? c.confirmed : /ticket/i.test(st.stage) ? (c.extra?.tickets || 0) : (ws ? c.projectedVerified : c.verified);
  const selStage = sel != null ? snap.funnel[sel] : null;
  const stageChannels = selStage ? [...snap.channels].sort((a: any, b: any) => metricOf(b, selStage) - metricOf(a, selStage)).filter((c: any) => metricOf(c, selStage) > 0) : [];
  return <div className="card">
    <div className="card-h"><h3><Icon name="layers" size={16} />Growth funnel</h3><span className="sub">hover for drop-off · click a stage for its campaign breakdown</span></div>
    <div className="fun">
      {snap.funnel.map((f: any, i: number) => {
        const prev = prevPerson(i); const tgt = stageTarget(f); const tick = /ticket/i.test(f.stage);
        const showConv = f.conv != null && f.kind === 'person' && prev;
        return <div key={i}>
          {showConv && <div className="fun-conv"><span /><span className={f.conv < 0.6 ? 'weak' : ''}><Icon name="down" size={10} />{pct(f.conv)} <em>−{num(prev.value - f.value)}</em></span><span /></div>}
          <div className={`fun-row ${f.kind === 'anon' ? 'anon' : f.kind === 'projection' ? 'proj' : ''} ${tick ? 'tick' : ''} ${sel === i ? 'sel' : ''}`}
            onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onClick={() => f.kind !== 'anon' && setSel(sel === i ? null : i)}>
            <div className="lab">{f.stage}{f.note ? <small>{f.note}</small> : null}</div>
            <div className="barw"><div className="bar" style={{ width: f.kind === 'anon' ? '100%' : `${Math.max(2, f.value / funnelMax * 100)}%` }} /></div>
            <div className="val">{num(f.value)}</div>
            {hover === i && f.kind !== 'anon' && <div className="tip"><div style={{ fontWeight: 600, marginBottom: 6 }}>{f.stage}</div><div className="kv">
              <div>Count</div><div className="num">{num(f.value)}</div>
              {showConv ? <><div>From {prev.stage.split(' (')[0].toLowerCase()}</div><div className="num">{pct(f.conv)}</div><div>Drop-off</div><div className="num v">{num(prev.value - f.value)}</div></> : null}
              {tgt ? <><div>Target</div><div className="num">{num(tgt)} ({signed(f.value - tgt)})</div></> : null}
            </div></div>}
            {hover === i && f.kind === 'anon' && <div className="tip">Anonymous platform/session count, never added to people.</div>}
          </div>
        </div>;
      })}
    </div>
    {selStage && <div style={{ marginTop: 12, borderTop: '1px solid var(--line2)', paddingTop: 12 }}>
      <div className="card-h" style={{ marginBottom: 8 }}><b style={{ fontSize: 13 }}>{selStage.stage}, by campaign</b><button className="ask" onClick={() => ask(`Break down "${selStage.stage}" by campaign and tell me where this stage is weakest versus plan.`)}><Icon name="sparkles" size={12} />Ask Analyst</button></div>
      {stageChannels.slice(0, 7).map((c: any) => <div key={c.id} style={{ display: 'grid', gridTemplateColumns: '1fr 140px 70px', gap: 10, alignItems: 'center', fontSize: 12.5, padding: '3px 0' }}>
        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.name}</span><div className="mini-bar" style={{ height: 8, marginTop: 0 }}><i style={{ width: `${metricOf(c, selStage) / Math.max(1, metricOf(stageChannels[0], selStage)) * 100}%`, background: 'linear-gradient(90deg,#F2A541,#E4572E)' }} /></div><span className="num" style={{ textAlign: 'right' }}>{num(metricOf(c, selStage))}</span></div>)}
    </div>}
  </div>;
}

function DecisionQueue({ snap, onTask, ask, simulate, go }: any) {
  const order: Record<string, number> = { Stop: 0, Fix: 1, Scale: 2 };
  const items = snap.channels.filter((c: any) => c.badge in order).sort((a: any, b: any) => order[a.badge] - order[b.badge] || (b.costPerVerified || 0) - (a.costPerVerified || 0));
  const best = snap.channels.filter((c: any) => c.badge === 'Scale' && c.budget > 0).sort((a: any, b: any) => (a.costPerVerified || 1e9) - (b.costPerVerified || 1e9))[0];
  const worst = snap.channels.filter((c: any) => ['Stop', 'Fix'].includes(c.badge) && (c.extra?.remainingBudget || 0) > 0).sort((a: any, b: any) => (b.costPerVerified || 0) - (a.costPerVerified || 0))[0];
  const icon: Record<string, string> = { Stop: 'alert', Fix: 'zap', Scale: 'trend' };
  return <div className="card">
    <div className="card-h"><h3><Icon name="flag" size={16} />Decision queue</h3><span className="sub">{items.filter((c: any) => c.badge !== 'Scale').length} need action · {items.filter((c: any) => c.badge === 'Scale').length} ready to scale</span></div>
    <div className="dq">
      {items.length === 0 && <p className="muted">No campaign crosses a scale / fix / stop threshold at this snapshot.</p>}
      {items.map((c: any) => <div key={c.id} className="dq-item">
        <div className={`dq-ic ${c.badge}`}><Icon name={icon[c.badge]} size={16} /></div>
        <div style={{ minWidth: 0 }}><b>{c.name} <Badge b={c.badge} /></b><div className="d">{c.badgeReason}</div></div>
        <div className="dq-acts">
          {c.badge !== 'Scale' && best && (c.extra?.remainingBudget || 0) > 0 && <button className="btn sm" title={`Simulate moving budget to ${best.name}`} onClick={() => simulate({ from: c.id, to: best.id, amount: Math.max(5000, Math.round((c.extra.remainingBudget * 0.5) / 5000) * 5000) })}><Icon name="sliders" size={12} />Simulate</button>}
          {c.badge === 'Scale' && worst && c.budget > 0 && <button className="btn sm" title={`Simulate moving budget from ${worst.name}`} onClick={() => simulate({ from: worst.id, to: c.id, amount: Math.max(5000, Math.round((worst.extra.remainingBudget * 0.5) / 5000) * 5000) })}><Icon name="sliders" size={12} />Feed it</button>}
          {c.badge !== 'Scale' && <button className="btn sm" onClick={() => onTask({ title: `${c.badge === 'Stop' ? 'Stop / reallocate' : 'Fix'}: ${c.name}`, campaign_id: c.id, owner_id: c.owner_id, priority: c.badge === 'Stop' ? 'high' : 'medium', rationale: c.badgeReason })}><Icon name="plus" size={12} />Task</button>}
          <button className="icon-btn" title="Ask the Analyst" onClick={() => ask(`Why is ${c.name} (${c.id}) flagged ${c.badge}? Show the numbers and what to do.`)}><Icon name="sparkles" size={14} /></button>
          <button className="icon-btn" title="Open in diagnostics" onClick={() => go('Channels', c.id)}><Icon name="chevron" size={14} /></button>
        </div>
      </div>)}
    </div>
  </div>;
}

function BudgetBurn({ snap, series, go }: any) {
  const last = series[series.length - 1]; const budget = snap.targets?.budget || 1;
  const elapsed = last.budgetPace / Math.max(1, snap.channels.reduce((s: number, c: any) => s + (c.budget || 0), 0));
  const rows = snap.channels.filter((c: any) => c.budget > 0);
  return <div className="card">
    <div className="card-h"><h3><Icon name="rupee" size={16} />Budget burn{snap.isForecast ? ' · projected' : ''}</h3><span className="sub">{inr(last.cumSpend)} of {inr(budget)} · linear pace {inr(last.budgetPace)}</span></div>
    <ResponsiveContainer width="100%" height={110}>
      <ComposedChart data={series} margin={{ left: -8, right: 4, top: 4 }}>
        <defs><linearGradient id="spg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#17161C" stopOpacity={.18} /><stop offset="1" stopColor="#17161C" stopOpacity={0} /></linearGradient></defs>
        <XAxis dataKey="date" hide /><YAxis hide domain={[0, 'dataMax']} />
        <Tooltip contentStyle={TT} labelFormatter={short} formatter={(v: any, n: any) => [inr(v), n === 'cumSpend' ? 'Spent' : 'Linear pace']} />
        <Area dataKey="cumSpend" stroke="#17161C" strokeWidth={2} fill="url(#spg)" />
        <Line dataKey="budgetPace" stroke="#F2A541" strokeDasharray="4 3" dot={false} strokeWidth={1.6} />
      </ComposedChart>
    </ResponsiveContainer>
    <div className="bud" style={{ marginTop: 10 }}>
      {rows.map((c: any) => { const u = c.spend / c.budget; const over = u > elapsed * 1.1; return <div key={c.id} className="bud-row">
        <span className="nm" title={c.name}><button className="ask" style={{ padding: 0, color: 'var(--ink2)', fontWeight: 500 }} onClick={() => go('Channels', c.id)}>{c.name.split(' (')[0]}</button></span>
        <div className="bud-track"><div className={`f ${over ? 'over' : ''}`} style={{ width: `${Math.min(100, u * 100)}%` }} /><div className="pace" style={{ left: `${Math.min(100, elapsed * 100)}%` }} /></div>
        <span className="num" style={{ textAlign: 'right', fontSize: 11.5 }}>{inr(c.spend)} <span className="faint">/ {(c.budget / 100000).toFixed(1)}L</span></span>
      </div>; })}
    </div>
    <p className="legend" style={{ marginTop: 10 }}><span className="sw" style={{ background: '#F2A541', width: 3 }} />marker = where spend should be on a linear pace ({pct(elapsed, 0)}) · <span className="sw" style={{ background: 'var(--accent)' }} />running hot (&gt;10% ahead)</p>
  </div>;
}

function Bottlenecks({ snap, ws, onTask, ask }: any) {
  return <div className="card">
    <div className="card-h"><h3><Icon name="alert" size={16} />Bottlenecks</h3><span className="sub">auto-diagnosed from thresholds</span></div>
    {snap.bottlenecks.length === 0 && <p className="muted">Nothing flagged at this snapshot.</p>}
    {snap.bottlenecks.map((b: any, i: number) => (
      <div key={i} className={`callout ${b.severity}`}><div className="rail" /><div>
        <b>{b.title}</b><div className="d">{b.detail}</div>
        <div className="acts"><button className="ask" onClick={() => ask(`Diagnose this: ${b.title}. What is driving it and what should we do?`)}><Icon name="sparkles" size={12} />Diagnose</button>
          {ws && b.campaign_id ? <button className="btn sm" onClick={() => onTask({ title: `Fix: ${b.title.split(':')[0]}`, campaign_id: b.campaign_id, rationale: `${b.title}. ${b.detail}`, priority: b.severity === 'high' ? 'high' : 'medium' })}><Icon name="plus" size={12} />Task</button> : null}</div>
      </div></div>))}
  </div>;
}
