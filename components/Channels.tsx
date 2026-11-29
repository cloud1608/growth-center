'use client';
import { ResponsiveContainer, ScatterChart, Scatter, XAxis, YAxis, ZAxis, Tooltip, CartesianGrid, Cell, ReferenceArea, ReferenceLine, LabelList } from 'recharts';
import { inr, num, pct, Badge, ownerName, Avatar } from './util';
import { Icon, Delta } from './ui';
import { TT } from './Overview';
const COL: Record<string, string> = { Scale: '#1F8A5B', Watch: '#C07A10', Fix: '#E4572E', Stop: '#C42B2B', Paused: '#B9B1A2', 'No data': '#B9B1A2' };

export default function Channels({ snap, tasks, onTask, ask, focus, setFocus, simulate }: any) {
  const ws = snap.mode === 'workspace';
  const ref = (c: any) => ws ? c.extra?.planCostPerVerified : snap.targets?.targetCac;
  const pts = snap.channels.filter((c: any) => c.costPerVerified != null && ref(c)).map((c: any) => ({ id: c.id, name: c.name.split(' (')[0], x: c.spend, y: Math.min(3.2, c.costPerVerified / ref(c)), raw: c.costPerVerified / ref(c), z: ws ? c.projectedVerified : (c.verified || c.projectedVerified), badge: c.badge, cpv: c.costPerVerified, refv: ref(c) }));
  const fc = snap.channels.find((c: any) => c.id === focus);
  const related = fc ? (tasks || []).filter((t: any) => t.campaign_id === fc.id) : [];
  const mv = ws ? snap.channels.map((c: any) => ({ id: c.id, name: c.name.split(' (')[0], d: (c.extra?.conf7 || 0) - (c.extra?.confPrev7 || 0), last: c.extra?.conf7 || 0, prior: c.extra?.confPrev7 || 0 })).sort((a: any, b: any) => b.d - a.d) : [];
  const mvMax = Math.max(1, ...mv.map((m: any) => Math.abs(m.d)));
  const best = snap.channels.filter((c: any) => c.badge === 'Scale' && c.budget > 0).sort((a: any, b: any) => (a.costPerVerified || 1e9) - (b.costPerVerified || 1e9))[0];
  return (
    <div>
      <div className="grid g2">
        <div className="card">
          <div className="card-h"><h3><Icon name="target" size={16} />Decision map</h3><span className="sub">x = spend to date · y = ₹ per {ws ? 'projected ' : ''}verified ÷ {ws ? 'campaign plan' : 'target CAC'} · bubble = {ws ? 'projected ' : ''}attendees</span></div>
          <ResponsiveContainer width="100%" height={320}>
            <ScatterChart margin={{ left: -6, right: 16, top: 10, bottom: 4 }} onClick={(e: any) => e?.activePayload?.[0] && setFocus(e.activePayload[0].payload.id)}>
              <CartesianGrid stroke="#EFEAE0" />
              <ReferenceArea y1={0} y2={0.8} fill="#1F8A5B" fillOpacity={0.06} ifOverflow="hidden" />
              <ReferenceArea y1={0.8} y2={1.2} fill="#C07A10" fillOpacity={0.05} ifOverflow="hidden" />
              <ReferenceArea y1={1.2} y2={2} fill="#E4572E" fillOpacity={0.06} ifOverflow="hidden" />
              <ReferenceArea y1={2} y2={3.4} fill="#C42B2B" fillOpacity={0.08} ifOverflow="hidden" />
              <ReferenceLine y={1} stroke="#17161C" strokeDasharray="4 3" label={{ value: ws ? 'on plan' : 'target', position: 'insideTopLeft', fontSize: 10.5, fill: '#6E685E' }} />
              <XAxis type="number" dataKey="x" name="Spend" tick={{ fontSize: 10.5, fill: '#8D877C', fontFamily: 'JetBrains Mono' }} stroke="#E6E0D3" tickFormatter={v => '₹' + (v / 1000).toFixed(0) + 'k'} />
              <YAxis type="number" dataKey="y" domain={[0, 3.4]} ticks={[0, 0.8, 1.2, 2, 3]} tick={{ fontSize: 10.5, fill: '#8D877C', fontFamily: 'JetBrains Mono' }} stroke="#E6E0D3" tickFormatter={v => v + '×'} />
              <ZAxis type="number" dataKey="z" range={[380, 1500]} />
              <Tooltip cursor={{ strokeDasharray: '3 3' }} contentStyle={TT} content={({ payload }: any) => { const d = payload?.[0]?.payload; if (!d) return null; return <div style={TT}><b>{d.name}</b> <span style={{ color: COL[d.badge] }}>· {d.badge}</span><div className="kv" style={{ marginTop: 6 }}><div>Spend</div><div className="num">{inr(d.x)}</div><div>₹ / verified</div><div className="num">{inr(d.cpv)} ({d.raw.toFixed(2)}×)</div><div>{ws ? 'Plan ₹/verified' : 'Target CAC'}</div><div className="num">{inr(d.refv)}</div><div>{ws ? 'Projected' : 'Verified'}</div><div className="num">{num(d.z)}</div></div></div>; }} />
              <Scatter data={pts} style={{ cursor: 'pointer' }} isAnimationActive={false}>
                {pts.map((d: any) => <Cell key={d.id} fill={COL[d.badge] || '#17161C'} fillOpacity={!focus || focus === d.id ? 0.78 : 0.25} stroke="#fff" strokeWidth={1.5} />)}
                <LabelList dataKey="id" position="center" style={{ fontSize: 9.5, fill: '#fff', fontWeight: 700, fontFamily: 'JetBrains Mono', pointerEvents: 'none' }} />
              </Scatter>
            </ScatterChart>
          </ResponsiveContainer>
          <div className="legend-row">{['Scale ≤ 0.8×', 'Watch 0.8–1.2×', 'Fix 1.2–2×', 'Stop > 2×'].map((l, i) => <span key={l}><span className="sw" style={{ background: ['#1F8A5B', '#C07A10', '#E4572E', '#C42B2B'][i] }} />{l}</span>)}<span className="faint">Opt-out &gt; 5% or engaged-share &lt; 40% forces Fix</span></div>
        </div>
        {ws ? <div className="card">
          <div className="card-h"><h3><Icon name="trend" size={16} />What changed this week</h3><span className="sub">net confirmations (+ tickets), last 7 days vs prior 7</span></div>
          <div className="movers">
            {mv.map((m: any) => <div key={m.id} className="mv-row">
              <span className="nm" title={m.name}>{m.name}</span>
              <div className="mv-neg">{m.d < 0 && <i style={{ width: `${Math.abs(m.d) / mvMax * 100}%` }} />}</div>
              <div className="mv-pos">{m.d > 0 && <i style={{ width: `${m.d / mvMax * 100}%` }} />}</div>
              <span className="val" style={{ color: m.d > 0 ? 'var(--sage)' : m.d < 0 ? 'var(--brick)' : 'var(--muted)' }}>{m.d > 0 ? '+' : ''}{num(m.d)}</span>
            </div>)}
          </div>
          <p className="legend" style={{ marginTop: 12 }}>{(() => { const up = mv[0], dn = mv[mv.length - 1]; return <>Biggest gain: <b>{up?.name}</b> ({num(up?.prior)} → {num(up?.last)}). Biggest drop: <b>{dn?.name}</b> ({num(dn?.prior)} → {num(dn?.last)}).</>; })()}</p>
          <button className="ask" onClick={() => ask('What changed this week and which campaigns are driving it? Separate evidence from assumption.')}><Icon name="sparkles" size={12} />Explain these movements</button>
        </div> : <div className="card">
          <div className="card-h"><h3><Icon name="sliders" size={16} />Scale / Watch / Fix / Stop rules</h3><span className="sub">live config</span></div>
          <Rules ws={ws} snap={snap} />
        </div>}
      </div>

      {fc && <div className="card mt" style={{ borderColor: COL[fc.badge] || 'var(--line)' }}>
        <div className="card-h"><h3>{fc.name} <Badge b={fc.badge} /></h3><span style={{ display: 'flex', gap: 6 }}><button className="ask" onClick={() => ask(`Diagnose ${fc.name} (${fc.id}) in detail and recommend scale, fix or stop with numbers.`)}><Icon name="sparkles" size={12} />Diagnose</button>{ws && best && fc.id !== best.id && (fc.extra?.remainingBudget || 0) > 0 && <button className="btn sm" onClick={() => simulate({ from: fc.id, to: best.id, amount: Math.max(5000, Math.round(fc.extra.remainingBudget * 0.5 / 5000) * 5000) })}><Icon name="sliders" size={12} />Simulate shift</button>}{ws && <button className="btn sm" onClick={() => onTask({ title: `Review ${fc.name}`, campaign_id: fc.id, owner_id: fc.owner_id, rationale: fc.badgeReason })}><Icon name="plus" size={12} />Task</button>}<button className="icon-btn" onClick={() => setFocus(null)}><Icon name="x" size={14} /></button></span></div>
        <p className="muted" style={{ marginTop: -6, fontSize: 12.5 }}>{fc.badgeReason}</p>
        <div className="grid g3">
          <div className="kv"><div>Owner</div><div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}><Avatar id={fc.owner_id} size={18} />{fc.owner}</div><div>Spend</div><div className="num">{inr(fc.spend)}{fc.budget ? ` of ${inr(fc.budget)}` : ''}</div><div>Remaining</div><div className="num">{inr(fc.extra?.remainingBudget)}</div>{ws && <><div>This week</div><div><Delta value={(fc.extra?.conf7 || 0) - (fc.extra?.confPrev7 || 0)} /> <span className="faint">{num(fc.extra?.confPrev7)} → {num(fc.extra?.conf7)}</span></div></>}</div>
          <div className="kv"><div>Identified → registered</div><div className="num">{pct(fc.registered / Math.max(1, fc.identified))}</div><div>Registered → confirmed</div><div className="num">{pct(fc.confirmed / Math.max(1, fc.registered))}</div><div>{ws ? 'Show-up (projected)' : 'Show-up'}</div><div className="num">{pct(fc.showUp)}</div><div>Opt-out</div><div className="num" style={{ color: fc.optOutRate > 0.05 ? 'var(--brick)' : undefined }}>{pct(fc.optOutRate)}</div></div>
          <div><div className="faint" style={{ fontSize: 10.5, fontWeight: 600, letterSpacing: '.1em', marginBottom: 6 }}>RELATED TASKS ({related.length})</div>{related.length ? related.map((t: any) => <div key={t.id} style={{ fontSize: 12.5, marginBottom: 4, display: 'flex', gap: 6, alignItems: 'center' }}><span className={`pill ${t.status}`} style={{ cursor: 'default', padding: '0 7px', fontSize: 10.5 }}>{t.status}</span>{t.title} <span className="faint">· {ownerName(t.owner_id)} · {t.deadline}</span></div>) : <span className="muted" style={{ fontSize: 12.5 }}>None yet.</span>}</div>
        </div>
      </div>}

      <div className="card mt" style={{ padding: 0 }}>
        <div className="card-h" style={{ padding: '16px 20px 0' }}><h3><Icon name="bars" size={16} />Campaign performance</h3><span className="sub">{ws ? 'cost per verified is projected (event not yet held)' : snap.event.started ? 'observed' : 'pre-event: projected with assumed 75% show-up'} · click a row to focus</span></div>
        <div className="scroll" style={{ marginTop: 8 }}>
          <table className="t tight">
            <thead><tr><th style={{ paddingLeft: 20 }}>Campaign</th><th>Owner</th>{ws && <th className="r">Spend / budget</th>}{!ws && <th className="r">Spend</th>}<th className="r">Identified</th><th className="r">Confirmed</th>
              <th className="r">{ws ? 'Engaged' : 'Show-up'}</th><th className="r">Opt-out</th><th className="r">₹ / verified</th><th className="r">{ws ? 'Proj. verified' : 'Verified'}</th>{ws && <th className="r">7-day Δ</th>}<th style={{ paddingRight: 20 }}>Status</th></tr></thead>
            <tbody>{snap.channels.map((c: any) => (
              <tr key={c.id} className={focus === c.id ? 'hl' : ''} onClick={() => setFocus(focus === c.id ? null : c.id)} style={{ cursor: 'pointer' }}>
                <td style={{ paddingLeft: 20, minWidth: 210 }}><b>{c.name}</b><div className="faint" style={{ fontSize: 11 }}>{c.id} · {c.bet || c.channel}{c.extra?.kFactor != null ? ` · K ${c.extra.kFactor.toFixed(2)}` : ''}{c.extra?.colleges ? ` · ${c.extra.colleges} colleges` : ''}{c.kind === 'tickets' ? ` · ${num(c.extra?.tickets)} tickets` : ''}</div></td>
                <td style={{ whiteSpace: 'nowrap' }}><span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}><Avatar id={c.owner_id} size={20} />{c.owner.split(' ')[0]}</span></td>
                {ws ? <td className="r num" style={{ minWidth: 120 }}>{c.budget ? <>{inr(c.spend)}<div className="mini-bar"><i style={{ width: `${Math.min(100, c.spend / c.budget * 100)}%` }} /></div></> : c.in_kind ? <span className="faint">in-kind</span> : '—'}</td> : <td className="r num">{inr(c.spend)}</td>}
                <td className="r num">{num(c.identified)}</td><td className="r num">{num(c.kind === 'tickets' ? c.extra?.tickets : c.confirmed)}</td>
                <td className="r num" style={{ color: ws && c.engagedShare != null && c.engagedShare < 0.4 ? 'var(--brick)' : undefined }}>{ws ? pct(c.engagedShare, 0) : pct(c.showUp)}</td>
                <td className="r num" style={{ color: c.optOutRate > 0.05 ? 'var(--brick)' : undefined }}>{pct(c.optOutRate)}</td>
                <td className="r num"><b>{inr(c.costPerVerified)}</b>{c.extra?.planCostPerVerified ? <div className="faint" style={{ fontSize: 10.5 }}>plan {inr(c.extra.planCostPerVerified)}</div> : null}</td>
                <td className="r num">{num(ws ? c.projectedVerified : c.verified)}{ws && c.extra?.planVerified ? <div className="faint" style={{ fontSize: 10.5 }}>plan {num(c.extra.planVerified)}</div> : null}</td>
                {ws && <td className="r"><Delta value={(c.extra?.conf7 || 0) - (c.extra?.confPrev7 || 0)} /></td>}
                <td style={{ paddingRight: 16 }}><Badge b={c.badge} title={c.badgeReason} /></td>
              </tr>))}</tbody>
          </table>
        </div>
      </div>
      {ws && <div className="card mt"><div className="card-h"><h3><Icon name="sliders" size={16} />Scale / Watch / Fix / Stop rules</h3><span className="sub">live config, also used by the Analyst</span></div><Rules ws={ws} snap={snap} /></div>}
    </div>
  );
}

function Rules({ ws, snap }: any) {
  return <>
    <table className="t"><tbody>
      <tr><td><Badge b="Scale" /></td><td>₹/verified ≤ 0.8× {ws ? 'campaign plan' : 'target CAC'}, opt-out ≤ 5%{ws ? ', engaged-share ≥ 40%' : ''}</td></tr>
      <tr><td><Badge b="Watch" /></td><td>0.8–1.2× {ws ? 'plan' : 'target'}</td></tr>
      <tr><td><Badge b="Fix" /></td><td>1.2–2× {ws ? 'plan' : 'target'}, or opt-out &gt; 5%{ws ? ', or engaged-share < 40%' : ''}</td></tr>
      <tr><td><Badge b="Stop" /></td><td>&gt; 2× {ws ? 'plan' : 'target'}{ws ? '; Squad K-factor < 0.20' : ''}</td></tr>
      {ws ? <tr><td><Badge b="Scale" /></td><td>Headline nights: ≥ 60% of the first 1,000 presale tickets sold; Fix if &lt; 30%</td></tr> : null}
    </tbody></table>
    <p className="legend" style={{ marginTop: 8 }}>{ws ? 'Plan ₹/verified = campaign budget ÷ (plan confirmed × planned show-up).' : `Target CAC = budget ÷ unique-visitor goal of the target version in effect (${snap.targets ? inr(snap.targets.targetCac) : 'none'}).`}</p>
  </>;
}
