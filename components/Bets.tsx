'use client';
import { Fragment, useState } from 'react';
import { BETS, REJECTED, WEIGHTS, betScorecard } from '../lib/bets';
import { inr, num, pct, Badge, ownerName, Avatar } from './util';
import { Icon, ThresholdBar } from './ui';

const CRIT: { k: keyof typeof WEIGHTS; label: string; color: string }[] = [
  { k: 'impact', label: 'Impact', color: '#E4572E' }, { k: 'confidence', label: 'Confidence', color: '#F2A541' }, { k: 'cost', label: 'Cost efficiency', color: '#1F8A5B' },
  { k: 'speed', label: 'Speed to signal', color: '#4559C9' }, { k: 'risk', label: 'Low risk', color: '#8D877C' },
];
const fmtL = (f: string) => (n: number) => f === 'pct' ? pct(n, 0) : f === 'ratio' ? n.toFixed(2) : n.toFixed(2) + '×';

export default function Bets({ snap, ask, onTask, goWorkspace, go }: any) {
  const [open, setOpen] = useState<string | null>('cup');
  if (snap.mode !== 'workspace') return <div className="banner"><Icon name="target" size={16} />The bets are scored live on the <b>2027 Workspace</b>. The benchmark is the evidence base they were built from. <button className="btn sm" onClick={goWorkspace}>Switch to 2027 Workspace</button></div>;
  const card = betScorecard(snap);
  const totals = card.reduce((a, b) => ({ proj: a.proj + b.projectedVerified, plan: a.plan + b.planVerified, budget: a.budget + b.budget }), { proj: 0, plan: 0, budget: 0 });
  const counts = card.reduce((a: any, b) => { a[b.status] = (a[b.status] || 0) + 1; return a; }, {});
  return <div>
    <div className="grid g3" style={{ marginBottom: 16 }}>
      <div className="card"><div className="card-h" style={{ marginBottom: 6 }}><h3><Icon name="target" size={16} />Bets contribution</h3></div>
        <div style={{ font: '600 30px var(--serif)' }}>{num(totals.proj)} <span className="muted" style={{ fontSize: 14, fontFamily: 'var(--sans)', fontWeight: 400 }}>projected vs {num(totals.plan)} plan</span></div>
        <div className="mini-bar" style={{ height: 8 }}><i style={{ width: `${Math.min(100, totals.proj / Math.max(1, totals.plan) * 100)}%`, background: totals.proj >= totals.plan ? 'var(--sage)' : 'var(--accent)' }} /></div>
        <p className="legend" style={{ marginBottom: 0 }}>{pct(totals.proj / Math.max(1, totals.plan), 0)} of the plan's bet volume · {inr(totals.budget)} cash budget</p></div>
      <div className="card"><div className="card-h" style={{ marginBottom: 6 }}><h3><Icon name="flag" size={16} />Live verdicts</h3></div>
        <div style={{ display: 'flex', gap: 18, marginTop: 4 }}>{(['Scale', 'Change', 'Stop'] as const).map(s => <div key={s}><div style={{ font: '600 30px var(--serif)' }}>{counts[s] || 0}</div><Badge b={s} /></div>)}</div>
        <p className="legend" style={{ marginBottom: 0 }}>Each bet's leading indicator compared with the thresholds agreed in Slide 3.</p></div>
      <div className="card"><div className="card-h" style={{ marginBottom: 8 }}><h3><Icon name="sliders" size={16} />Prioritisation framework</h3></div>
        <div className="weights">{CRIT.map(c => <span key={c.k}>{c.label}<b>{Math.round(WEIGHTS[c.k] * 100)}%</b></span>)}</div>
        <p className="legend" style={{ marginBottom: 0 }}>Each criterion is scored 1–5; the weighted sum ranks the bets. Scoring is fixed up front, so live data changes the verdict, not the rank.</p></div>
    </div>

    {BETS.map(def => {
      const b = card.find(x => x.id === def.id)!; const isOpen = open === def.id;
      return <div key={def.id} className={`card bet r${def.rank}`}>
        <div className="rank">{def.rank}</div>
        <div className="bet-col">
          <h4>{def.name}<span className={`verdict ${def.verdict === 'Double down' ? 'dd' : def.verdict === 'Pilot' ? 'pi' : 'de'}`}>{def.verdict}</span></h4>
          <p>{def.concept}</p>
          <div className="lbl" style={{ marginTop: 10 }}>Weighted score <span className="num" style={{ color: 'var(--ink)', fontSize: 13, marginLeft: 6 }}>{b.score.toFixed(2)}</span><span className="faint"> / 5</span></div>
          <div className="score-bar">{CRIT.map(c => <i key={c.k} title={`${c.label}: ${def.scores[c.k]}/5 × ${WEIGHTS[c.k]}`} style={{ width: `${def.scores[c.k] * WEIGHTS[c.k] / 5 * 100}%`, background: c.color }} />)}</div>
          <div className="score-leg">{CRIT.map(c => <span key={c.k}><i style={{ background: c.color }} />{c.label} {def.scores[c.k]}</span>)}</div>
        </div>
        <div className="bet-col">
          <div className="lbl">Leading indicator · {def.leading.label}</div>
          <ThresholdBar value={b.leading.value} scale={def.leading.scale} stop={def.leading.stop} better={def.leading.better} fmt={fmtL(def.leading.fmt)} />
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}><Badge b={b.status} /><span className="legend">{def.leading.better === 'higher' ? `Scale ≥ ${fmtL(def.leading.fmt)(def.leading.scale)} · stop < ${fmtL(def.leading.fmt)(def.leading.stop)}` : `Scale ≤ ${fmtL(def.leading.fmt)(def.leading.scale)} · stop > ${fmtL(def.leading.fmt)(def.leading.stop)}`}</span></div>
          <div className="next"><b>Pre-agreed next action</b>{b.nextAction}</div>
        </div>
        <div className="bet-col">
          <div className="kvs">
            <span>Projected</span><span className="num"><b>{num(b.projectedVerified)}</b> <span className="faint">/ plan {num(b.planVerified)} verified</span></span>
            <span>Budget</span><span>{def.budgetNote}</span>
            {b.budget > 0 && <><span>Spent</span><span className="num">{inr(b.spend)} <span className="faint">({pct(b.spend / b.budget, 0)})</span></span></>}
            {b.secondary.map(s => <Fragment key={s.label}><span>{s.label}</span><span className="num">{s.value}</span></Fragment>)}
            <span>Owner</span><span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}><Avatar id={def.owner} size={18} />{ownerName(def.owner)}</span>
            <span>Campaigns</span><span style={{ display: 'flex', gap: 4 }}>{def.campaigns.map(id => <span key={id} className="chip" onClick={() => go(id)}>{id}</span>)}</span>
          </div>
          <div style={{ display: 'flex', gap: 6, marginTop: 12, flexWrap: 'wrap' }}>
            <button className="btn sm" onClick={() => setOpen(isOpen ? null : def.id)}><Icon name={isOpen ? 'chevronDown' : 'chevron'} size={12} />{isOpen ? 'Hide plan' : 'Test plan & risks'}</button>
            <button className="btn sm" onClick={() => onTask({ title: `${def.name}: ${b.nextAction.split(';')[0].split('.')[0]}`, campaign_id: def.campaigns[0], owner_id: def.owner, priority: b.status === 'Change' || b.status === 'Stop' ? 'high' : 'medium', rationale: `${def.leading.label} = ${b.leading.value == null ? 'n/a' : fmtL(def.leading.fmt)(b.leading.value)} → ${b.status}. Projected ${num(b.projectedVerified)} vs plan ${num(b.planVerified)} verified.` })}><Icon name="plus" size={12} />Task</button>
            <button className="ask" onClick={() => ask(`How is the ${def.name} bet doing against its thresholds, and should we scale, change or stop it?`)}><Icon name="sparkles" size={12} />Ask</button>
          </div>
        </div>
        {isOpen && <div className="more">
          <div><div className="lbl">Why it could work</div><p style={{ margin: 0 }}>{def.why}</p><div className="lbl" style={{ marginTop: 12 }}>Timeline</div><p style={{ margin: 0 }}>{def.timeline}</p></div>
          <div><div className="lbl">How we test it</div><p style={{ margin: 0 }}>{def.test}</p><div className="lbl" style={{ marginTop: 12 }}>KPIs we monitor</div><ul>{def.kpis.map(k => <li key={k}>{k}</li>)}</ul></div>
          <div><div className="lbl">Early signal</div><p style={{ margin: 0 }}>{def.earlySignal}</p><div className="lbl" style={{ marginTop: 12 }}>Biggest risks</div><ul>{def.risks.map(k => <li key={k}>{k}</li>)}</ul>
            <div className="lbl" style={{ marginTop: 12 }}>Playbook</div><div className="kvs"><span className="g">Scale</span><span>{def.actions.scale}</span><span style={{ color: 'var(--ochre)' }}>Change</span><span>{def.actions.change}</span><span className="v">Stop</span><span>{def.actions.stop}</span></div></div>
        </div>}
      </div>;
    })}

    <div className="card mt">
      <div className="card-h"><h3><Icon name="x" size={16} />What we chose not to do</h3><span className="sub">rejected so the budget can go to the bets above</span></div>
      <div className="rej">{REJECTED.map(r => <div key={r.name}><b><Icon name="x" size={13} />{r.name}</b>{r.why}</div>)}</div>
    </div>
  </div>;
}
