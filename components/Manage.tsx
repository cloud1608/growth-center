'use client';
import { useEffect, useMemo, useState } from 'react';
import { api, inr, num, pct, signed, OWNERS, ownerName, Badge, PillDropdown, ConfirmDelete, cap, Avatar } from './util';
import { Icon } from './ui';

// ================= Simulator =================
export function Simulator({ snap, date, mutate, onTask, ask, preset, goWorkspace }: any) {
  const ws = snap.mode === 'workspace';
  const active = snap.channels.filter((c: any) => c.budget > 0);
  const worst = [...active].filter((c: any) => c.costPerVerified).sort((a: any, b: any) => b.costPerVerified - a.costPerVerified)[0];
  const [from, setFrom] = useState(worst?.id || active[0]?.id); const [to, setTo] = useState('W05'); const [amount, setAmount] = useState(25000);
  const [res, setRes] = useState<any>(null); const [err, setErr] = useState(''); const [applying, setApplying] = useState(false);
  useEffect(() => { if (preset) { setFrom(preset.from); setTo(preset.to); setAmount(preset.amount); } }, [preset]);
  // Keep the pair valid when campaigns are paused/deleted or the user picks the same campaign twice.
  useEffect(() => {
    if (!active.length) return;
    if (!active.some((c: any) => c.id === from)) { setFrom(worst?.id || active[0].id); return; }
    if (to === from || !active.some((c: any) => c.id === to)) setTo((active.find((c: any) => c.id === 'W05' && c.id !== from) || active.find((c: any) => c.id !== from))?.id);
  }, [from, to, active.map((c: any) => c.id).join()]); // eslint-disable-line
  const src = snap.channels.find((c: any) => c.id === from); const dst = snap.channels.find((c: any) => c.id === to);
  useEffect(() => {
    if (!ws || !from || !to || from === to) { setRes(null); return; } const h = setTimeout(async () => { setErr(''); try { setRes(await api('/api/simulate', { method: 'POST', body: { from, to, amount, date } })); } catch (e: any) { setErr(e.message); } }, 180); return () => clearTimeout(h);
  }, [from, to, amount, date, ws, snap]);
  if (!ws) return <div className="banner"><Icon name="sliders" size={16} />The reallocation simulator runs on the <b>2027 Workspace</b>, where budget is still unspent. On the benchmark, ask the Analyst for a hindsight counterfactual. <button className="btn sm" onClick={goWorkspace}>Switch to 2027 Workspace</button><button className="ask" onClick={() => ask('What if ₹25,000 had moved from Paid Social to Student Referrals in the benchmark?')}><Icon name="sparkles" size={12} />Ask Analyst</button></div>;
  const presets = [
    { label: 'Shift ₹25k Paid Social → Referrals', f: 'W02', t: 'W05', a: 25000 },
    worst ? { label: `Cut worst CAC (${worst.name.split(' (')[0]}) by 50%`, f: worst.id, t: 'W05', a: Math.round((worst.extra?.remainingBudget || 0) * 0.5 / 1000) * 1000 || 5000 } : null,
    { label: 'Move ₹50k Community → College Cup', f: 'W07', t: 'W08', a: 50000 },
  ].filter((p: any) => p && p.f !== p.t && active.some((c: any) => c.id === p.f) && active.some((c: any) => c.id === p.t)) as any[];
  if (active.length < 2) return <div className="banner"><Icon name="sliders" size={16} />You need at least two active campaigns with a cash budget to simulate a reallocation.</div>;
  async function apply() {
    if (!res || !src || !dst || applying) return; setApplying(true);
    try { await mutate(`Moved ${inr(res.moved)} ${from} → ${to}`, () => api('/api/simulate', { method: 'POST', body: { from, to, amount, date, apply: true } })); } catch { } finally { setApplying(false); }
  }
  const maxAmt = Math.max(5000, Math.ceil((src?.extra?.remainingBudget || 100000) / 5000) * 5000);
  return (
    <div className="grid g2">
      <div className="card">
        <div className="card-h"><h3><Icon name="sliders" size={16} />Budget reallocation</h3><span className="sub">live projection · same engine as the dashboard</span></div>
        <div className="presets">{presets.map(p => <button key={p.label} className="fpill" onClick={() => { setFrom(p.f); setTo(p.t); setAmount(p.a); }}>{p.label}</button>)}</div>
        <div className="toolbar">
          <label className="f" style={{ flex: 1 }}>Move from<select value={from} onChange={e => setFrom(e.target.value)}>{active.map((c: any) => <option key={c.id} value={c.id}>{c.id} · {c.name} ({c.badge})</option>)}</select></label>
          <label className="f" style={{ flex: 1 }}>To<select value={to} onChange={e => setTo(e.target.value)}>{active.filter((c: any) => c.id !== from).map((c: any) => <option key={c.id} value={c.id}>{c.id} · {c.name} ({c.badge})</option>)}</select></label>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 8 }}><span className="f">Amount to move</span><span style={{ font: '600 26px var(--serif)' }}>{inr(amount)}</span></div>
        <input type="range" min={1000} max={Math.max(maxAmt, amount)} step={1000} value={amount} onChange={e => setAmount(Number(e.target.value))} />
        <p className="muted" style={{ fontSize: 12, margin: '4px 0 12px' }}>{src?.name} has <b>{inr(src?.extra?.remainingBudget)}</b> unspent — larger moves are capped at that.</p>
        {err && <div className="banner err">{err}</div>}
        {res && <>
          <div className="grid g3">
            <div className="delta-card"><div className="l">{res.from.id} current → projected</div><div className="big">{num(res.from.before)} → {num(res.from.after)}</div><div className="num v">{signed(res.from.delta)} verified</div></div>
            <div className="delta-card"><div className="l">{res.to.id} current → projected</div><div className="big">{num(res.to.before)} → {num(res.to.after)}</div><div className="num g">{signed(res.to.delta)} verified</div></div>
            <div className="delta-card" style={{ borderColor: res.netVerifiedDelta >= 0 ? '#BBD7C2' : '#F2C4C4', background: res.netVerifiedDelta >= 0 ? 'var(--sageT)' : 'var(--brickT)' }}><div className="l">Net (incl. gate reg.)</div><div className={`big ${res.netVerifiedDelta >= 0 ? 'g' : 'v'}`}>{signed(res.netVerifiedDelta)}</div><div className="muted" style={{ fontSize: 11.5 }}>{res.capped ? `capped at ${inr(res.moved)}` : `moves ${inr(res.moved)}`}</div></div>
          </div>
          <div style={{ marginTop: 16, display: 'grid', gap: 8 }}>
            {[{ k: 'Total projected', b: snap.projection.verified, a: snap.projection.verified + res.netVerifiedDelta }, { k: 'Gap to base', b: snap.projection.gapToBase, a: snap.projection.gapToBase + res.netVerifiedDelta }, { k: 'Projected CAC', b: snap.projection.cac, a: snap.projection.spend / Math.max(1, snap.projection.verified + res.netVerifiedDelta), money: true }].map(r => <div key={r.k} style={{ display: 'grid', gridTemplateColumns: 'minmax(90px,130px) 1fr 1fr', gap: 10, fontSize: 13, alignItems: 'center' }}><span className="muted">{r.k}</span><span className="num">{r.money ? inr(r.b) : signed(r.b)} <span className="faint">now</span></span><span className="num"><b>{r.money ? inr(r.a) : signed(r.a)}</b> <span className="faint">after</span></span></div>)}
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
            <button className="btn primary" disabled={!res.moved || applying} onClick={apply}><Icon name="play" size={12} />{applying ? 'Applying…' : 'Apply to workspace'}</button>
            <button className="btn" onClick={() => onTask({ title: `Reallocate ${inr(res.moved)} from ${res.from.name} to ${res.to.name}`, campaign_id: from, owner_id: src?.owner_id, priority: 'high', rationale: `Simulator: net ${signed(res.netVerifiedDelta)} projected verified (${res.from.id} ${signed(res.from.delta)}, ${res.to.id} ${signed(res.to.delta)}) at ${date}.` })}>Create reallocation task</button>
            <button className="ask" onClick={() => ask(`If we shift ₹${amount.toLocaleString('en-IN')} from ${src?.name} to ${dst?.name}, what is the projected attendee impact and is it worth it?`)}><Icon name="sparkles" size={12} />Ask Analyst</button>
          </div>
        </>}
      </div>
      <div className="card">
        <div className="card-h"><h3><Icon name="layers" size={16} />Method & assumptions</h3><span className="sub">labelled, not hidden</span></div>
        <p style={{ fontSize: 13, marginTop: 0 }}>{res?.method || '—'}</p>
        <div className="kv" style={{ marginTop: 10 }}>
          <div>CAC elasticity</div><div className="num">{snap.assumptions.elasticity} (CAC +27% per spend doubling)</div>
          <div>Gate registrations</div><div className="num">+{snap.assumptions.gateRegistrationRate * 100}%</div>
          <div>Show-up</div><div>planned rate × (engaged-share ÷ 55%)^0.3</div>
          <div>Pacing prior</div><div>benchmark registration curve by days-to-event</div>
        </div>
        <p className="legend" style={{ marginTop: 12 }}>“Apply to workspace” edits both campaign budgets and saves them — every KPI, badge and the Analyst update immediately.</p>
      </div>
    </div>
  );
}

// ================= Campaigns =================
const MF = ['spend', 'impressions', 'sessions', 'identified', 'registrations', 'confirmations', 'cancellations', 'opt_outs', 'engaged', 'tickets_sold', 'colleges_signed', 'referral_confirms'];
export function Campaigns({ state, snap, mutate, actor, ask }: any) {
  const [edit, setEdit] = useState<Record<string, any>>({}); const [sel, setSel] = useState(state.campaigns[0]?.id);
  const [nc, setNc] = useState<any>({ id: '', name: '', channel: 'other', owner_id: actor, budget: 0, planned_showup: 0.8, plan_confirmed: 0, status: 'active' }); const [showNew, setShowNew] = useState(false);
  const row = (c: any) => ({ ...c, ...(edit[c.id] || {}) });
  const set = (id: string, k: string, v: any) => setEdit(e => ({ ...e, [id]: { ...(e[id] || {}), [k]: v } }));
  const clear = (id: string) => setEdit(e => { const n = { ...e }; delete n[id]; return n; });
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<any>) => { if (busy) return false; setBusy(true); try { await fn(); return true; } catch { return false; } finally { setBusy(false); } };
  const save = (c: any) => run(() => mutate(`Campaign ${c.id} updated`, () => api('/api/campaigns', { method: 'POST', body: row(c) }))).then(okd => okd && clear(c.id));
  const quickStatus = (c: any, s: string) => run(() => mutate(`${c.id} ${s === 'active' ? 'resumed' : s}`, () => api('/api/campaigns', { method: 'POST', body: { ...c, status: s } })));
  const del = (id: string) => run(() => mutate(`Campaign ${id} deleted`, () => api('/api/campaigns?id=' + encodeURIComponent(id), { method: 'DELETE' })));
  const idTaken = !!nc.id && state.campaigns.some((c: any) => c.id.toUpperCase() === String(nc.id).trim().toUpperCase());
  const add = () => run(() => mutate(`Campaign ${String(nc.id).toUpperCase()} added`, () => api('/api/campaigns', { method: 'POST', body: { ...nc, create: true } }))).then(okd => { if (okd) { setNc({ ...nc, id: '', name: '' }); setShowNew(false); } });
  useEffect(() => { if (!state.campaigns.some((c: any) => c.id === sel)) setSel(state.campaigns[0]?.id); }, [state.campaigns, sel]);
  useEffect(() => { if (!showNew) return; const h = (e: KeyboardEvent) => e.key === 'Escape' && setShowNew(false); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [showNew]);
  const metrics = state.metrics.filter((m: any) => m.campaign_id === sel).sort((a: any, b: any) => b.date.localeCompare(a.date));
  const [mEdit, setMEdit] = useState<Record<string, any>>({}); const [newDay, setNewDay] = useState<any>({ date: '', spend: 0, confirmations: 0 });
  const existingDay = metrics.find((m: any) => m.date === newDay.date);
  const saveMetric = (m: any) => run(() => mutate(`${sel} · ${m.date} metrics saved`, () => api('/api/metrics', { method: 'POST', body: { ...m, ...(mEdit[m.date] || {}) } }))).then(okd => okd && setMEdit(x => { const n = { ...x }; delete n[m.date]; return n; }));
  // Merge into an existing day instead of zeroing its other fields.
  const addMetric = () => run(() => mutate(`${sel} · ${newDay.date} ${existingDay ? 'updated' : 'added'}`, () => api('/api/metrics', { method: 'POST', body: { ...(existingDay || {}), campaign_id: sel, ...newDay, registrations: Math.max(Number(existingDay?.registrations || 0), Number(newDay.confirmations || 0)) } }))).then(okd => okd && setNewDay({ date: '', spend: 0, confirmations: 0 }));
  const badgeOf = (id: string) => snap.channels.find((c: any) => c.id === id);
  return (
    <div>
      <div className="card" style={{ padding: 0 }}>
        <div className="card-h" style={{ padding: '16px 20px 0' }}><h3><Icon name="megaphone" size={16} />Campaigns</h3><span style={{ display: 'flex', gap: 8, alignItems: 'center' }}><span className="sub">edit, then Save; projections and the Analyst's context recalculate instantly</span><button className="btn primary sm" onClick={() => setShowNew(true)}><Icon name="plus" size={12} />New campaign</button></span></div>
        <div className="scroll" style={{ marginTop: 8 }}><table className="t tight">
          <thead><tr><th style={{ paddingLeft: 18 }}>ID</th><th>Name</th><th>Owner</th><th className="r">Budget ₹</th><th>Status</th><th className="r">Planned show-up</th><th className="r">Plan confirmed</th><th>Now</th><th></th></tr></thead>
          <tbody>{state.campaigns.map((c0: any) => { const c = row(c0); const dirty = !!edit[c0.id]; const b = badgeOf(c0.id); return (
            <tr key={c0.id} className={dirty ? 'hl' : ''}>
              <td className="num" style={{ paddingLeft: 18 }}>{c.id}</td>
              <td><input value={c.name} onChange={e => set(c0.id, 'name', e.target.value)} style={{ minWidth: 230 }} /></td>
              <td><select value={c.owner_id} onChange={e => set(c0.id, 'owner_id', e.target.value)} style={{ minWidth: 120 }}>{OWNERS.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</select></td>
              <td><input type="number" value={c.budget} onChange={e => set(c0.id, 'budget', e.target.value)} style={{ textAlign: 'right', minWidth: 96 }} /></td>
              <td><PillDropdown value={c0.status} options={['active', 'paused', 'stopped']} onChange={v => quickStatus(c0, v)} /></td>
              <td><input type="number" step="0.01" value={c.planned_showup} onChange={e => set(c0.id, 'planned_showup', e.target.value)} style={{ textAlign: 'right', minWidth: 70 }} /></td>
              <td><input type="number" value={c.plan_confirmed} onChange={e => set(c0.id, 'plan_confirmed', e.target.value)} style={{ textAlign: 'right', minWidth: 80 }} /></td>
              <td>{b ? <Badge b={b.badge} title={b.badgeReason} /> : null}</td>
              <td style={{ whiteSpace: 'nowrap', paddingRight: 14 }}>{dirty ? <><button className="btn sm primary" onClick={() => save(c0)}>Save</button> <button className="btn sm ghost" onClick={() => clear(c0.id)}>Undo</button></> : <><button className="ask" onClick={() => ask(`How is ${c0.name} (${c0.id}) performing vs plan?`)}><Icon name="sparkles" size={12} />Ask</button><ConfirmDelete onConfirm={() => del(c0.id)} /></>}</td>
            </tr>); })}</tbody>
        </table></div>
        <p className="legend" style={{ padding: '6px 18px 12px', margin: 0 }}>Click a status pill to pause, stop or resume instantly. Paused/stopped campaigns stop accruing projected volume.</p>
      </div>

      <div className="card" style={{ marginTop: 16, padding: 0 }}>
        <div className="card-h" style={{ padding: '16px 20px 0' }}><h3><Icon name="database" size={16} />Daily metrics</h3><span className="sub">the source rows behind every KPI</span></div>
        <div className="toolbar" style={{ padding: '10px 18px 0' }}>
          <select className="input" value={sel} onChange={e => setSel(e.target.value)}>{state.campaigns.map((c: any) => <option key={c.id} value={c.id}>{c.id} · {c.name}</option>)}</select>
          <span className="spacer" />
          <input className="input" type="date" value={newDay.date} onChange={e => setNewDay({ ...newDay, date: e.target.value })} />
          <input className="input" type="number" placeholder="spend" value={newDay.spend} onChange={e => setNewDay({ ...newDay, spend: e.target.value })} style={{ width: 100 }} />
          <input className="input" type="number" placeholder="confirmations" value={newDay.confirmations} onChange={e => setNewDay({ ...newDay, confirmations: e.target.value })} style={{ width: 120 }} />
          <button className="btn" disabled={!newDay.date || busy} onClick={addMetric}>{existingDay ? 'Update this day' : 'Add day'}</button>
        </div>
        <div className="scroll" style={{ maxHeight: 420, marginTop: 8 }}><table className="t tight">
          <thead><tr><th style={{ paddingLeft: 18 }}>Date</th>{MF.map(k => <th key={k} className="r">{k.replace(/_/g, ' ')}</th>)}<th></th></tr></thead>
          <tbody>{metrics.map((m: any) => { const v = { ...m, ...(mEdit[m.date] || {}) }; return (
            <tr key={m.date} className={mEdit[m.date] ? 'hl' : ''}><td className="num" style={{ paddingLeft: 18 }}>{m.date}</td>
              {MF.map(k => <td key={k}><input type="number" value={v[k]} onChange={e => setMEdit(x => ({ ...x, [m.date]: { ...(x[m.date] || {}), [k]: e.target.value } }))} style={{ width: 82, textAlign: 'right' }} /></td>)}
              <td style={{ paddingRight: 14 }}><button className="btn sm primary" disabled={!mEdit[m.date]} onClick={() => saveMetric(m)}>Save</button></td></tr>); })}</tbody>
        </table></div>
      </div>
      {showNew && <><div className="overlay" onClick={() => setShowNew(false)} /><div className="slideover">
        <div className="hd"><h3>New campaign</h3><button className="icon-btn" aria-label="Close" onClick={() => setShowNew(false)}><Icon name="x" size={16} /></button></div>
        <div className="bd">
          <label className="f">ID<input value={nc.id} placeholder="W11" maxLength={12} onChange={e => setNc({ ...nc, id: e.target.value.replace(/[^A-Za-z0-9_-]/g, '') })} />{idTaken && <span style={{ color: 'var(--brick)', fontWeight: 500 }}>That id is already used.</span>}</label>
          <label className="f">Name<input value={nc.name} maxLength={80} onChange={e => setNc({ ...nc, name: e.target.value })} /></label>
          <label className="f">Channel<input value={nc.channel} onChange={e => setNc({ ...nc, channel: e.target.value })} /></label>
          <label className="f">Owner<select value={nc.owner_id} onChange={e => setNc({ ...nc, owner_id: e.target.value })}>{OWNERS.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
          <label className="f">Budget (₹)<input type="number" value={nc.budget} onChange={e => setNc({ ...nc, budget: e.target.value })} /></label>
          <label className="f">Plan confirmed<input type="number" value={nc.plan_confirmed} onChange={e => setNc({ ...nc, plan_confirmed: e.target.value })} /></label>
          <label className="f">Planned show-up (0–1)<input type="number" step="0.01" value={nc.planned_showup} onChange={e => setNc({ ...nc, planned_showup: e.target.value })} /></label>
        </div>
        <div className="ft"><button className="btn ghost" onClick={() => setShowNew(false)}>Cancel</button><button className="btn primary" disabled={!nc.id || !nc.name || idTaken || busy} onClick={add}>Add campaign</button></div>
      </div></>}
    </div>
  );
}

// ================= Tasks =================
export function Tasks({ state, mutate, patchTaskLocal, prefill, clearPrefill, actor, date, ask, goCampaign }: any) {
  const blank = { title: '', campaign_id: '', owner_id: actor, deadline: date, priority: 'medium', status: 'todo', rationale: '' };
  const [form, setForm] = useState<any>(null); const [view, setView] = useState<'list' | 'board'>('list'); const [q, setQ] = useState('');
  const [fs, setFs] = useState('open'); const [fo, setFo] = useState(''); const [fp, setFp] = useState(''); const [fc, setFc] = useState('');
  useEffect(() => { if (prefill) { const c = state.campaigns.find((x: any) => x.id === prefill.campaign_id); setForm({ ...blank, owner_id: c?.owner_id || actor, ...prefill }); clearPrefill(); } /* eslint-disable-next-line */ }, [prefill]);
  const campName = (id: string) => state.campaigns.find((c: any) => c.id === id)?.name || id;
  const [saving, setSaving] = useState(false);
  async function save() { if (saving || !form.title?.trim()) return; setSaving(true); const editing = !!form.id; try { await mutate(editing ? 'Task updated' : 'Task created', () => api('/api/tasks', { method: 'POST', body: { ...form, title: form.title.trim(), campaign_id: form.campaign_id || null, source: form.source || 'manual' } })); setForm(null); } catch { } finally { setSaving(false); } }
  async function patch(t: any, k: string, v: any) { patchTaskLocal({ ...t, [k]: v }); try { await mutate(`Task ${k} → ${v}`, () => api('/api/tasks', { method: 'POST', body: { ...t, [k]: v } }), true); } catch { } }
  const del = (id: string) => mutate('Task deleted', () => api('/api/tasks?id=' + encodeURIComponent(id), { method: 'DELETE' }), true).catch(() => { });
  useEffect(() => { if (!form) return; const h = (e: KeyboardEvent) => e.key === 'Escape' && setForm(null); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [form]);
  const tasks = useMemo(() => state.tasks.filter((t: any) =>
    (fs === 'all' || (fs === 'open' ? t.status !== 'done' : t.status === fs)) && (!fo || t.owner_id === fo) && (!fp || t.priority === fp) && (!fc || t.campaign_id === fc)
    && (!q || `${t.title} ${t.rationale} ${t.campaign_id} ${ownerName(t.owner_id)}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a: any, b: any) => ({ high: 0, medium: 1, low: 2 } as any)[a.priority] - ({ high: 0, medium: 1, low: 2 } as any)[b.priority] || (a.deadline || '').localeCompare(b.deadline || '')), [state.tasks, fs, fo, fp, fc, q]);
  const Chip = ({ id }: { id: string | null }) => id ? <span className="chip" title={campName(id)} onClick={() => setFc(fc === id ? '' : id)}>{id}</span> : <span className="faint">—</span>;
  const overdue = (t: any) => t.status !== 'done' && t.deadline && t.deadline < date;
  const [drag, setDrag] = useState<string | null>(null); const [over, setOver] = useState<string | null>(null);
  const load = OWNERS.map(o => { const mine = state.tasks.filter((t: any) => t.owner_id === o.id && t.status !== 'done'); return { ...o, open: mine.length, high: mine.filter((t: any) => t.priority === 'high').length, late: mine.filter(overdue).length }; });
  return (
    <div>
      <div className="workload">{load.map(o => <div key={o.id} className={`wl ${fo === o.id ? 'on' : ''}`} onClick={() => setFo(fo === o.id ? '' : o.id)} title="Filter by owner"><Avatar id={o.id} /><div><b>{o.name}</b><small>{o.open} open · {o.high} high{o.late ? <span style={{ color: 'var(--brick)' }}> · {o.late} overdue</span> : null}</small></div></div>)}</div>
      <div className="toolbar">
        <input className="input search" placeholder="Search tasks…" value={q} onChange={e => setQ(e.target.value)} />
        {['open', 'todo', 'doing', 'done', 'all'].map(s => <button key={s} className={`fpill ${fs === s ? 'on' : ''}`} onClick={() => setFs(s)}>{cap(s)}</button>)}
        <select className="input" value={fo} onChange={e => setFo(e.target.value)}><option value="">All owners</option>{OWNERS.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
        <select className="input" value={fp} onChange={e => setFp(e.target.value)}><option value="">All priorities</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select>
        <select className="input" value={fc} onChange={e => setFc(e.target.value)}><option value="">All campaigns</option>{state.campaigns.map((c: any) => <option key={c.id} value={c.id}>{c.id} · {c.name}</option>)}</select>
        <span className="spacer" style={{ flex: 1 }} />
        <div className="seg"><button className={view === 'list' ? 'on' : ''} onClick={() => setView('list')}>List</button><button className={view === 'board' ? 'on' : ''} onClick={() => setView('board')}>Board</button></div>
        <button className="btn primary" onClick={() => setForm({ ...blank, campaign_id: fc || '' })}><Icon name="plus" size={13} />New task</button>
      </div>
      {fc && <div className="strip" style={{ borderRadius: 6, marginBottom: 10, padding: '6px 12px', border: '1px solid var(--line2)' }}>Filtered to <b>{fc} · {campName(fc)}</b> <button className="btn sm ghost" onClick={() => setFc('')}>Clear</button><button className="btn sm ghost" onClick={() => goCampaign(fc)}>Open in Channels →</button></div>}
      {view === 'list' ? <div className="card" style={{ padding: 0 }}><div className="scroll"><table className="t">
        <thead><tr><th style={{ paddingLeft: 18 }}>Task</th><th>Campaign</th><th>Owner</th><th>Due</th><th>Priority</th><th>Status</th><th></th></tr></thead>
        <tbody>{tasks.map((t: any) => (
          <tr key={t.id}>
            <td style={{ paddingLeft: 18, minWidth: 340 }}><div style={{ fontWeight: 600 }}>{t.title}</div>{t.rationale ? <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>{t.rationale}</div> : null}<div className="faint num" style={{ fontSize: 10.5, marginTop: 3, display: 'flex', gap: 6, alignItems: 'center' }}>{t.id} · {t.source === 'copilot' ? <span style={{ color: 'var(--accent)', display: 'inline-flex', gap: 3, alignItems: 'center' }}><Icon name="sparkles" size={11} />from Analyst</span> : t.source}</div></td>
            <td><Chip id={t.campaign_id} /></td><td style={{ whiteSpace: 'nowrap' }}><span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}><Avatar id={t.owner_id} size={20} />{ownerName(t.owner_id)}</span></td>
            <td className="num" style={{ color: overdue(t) ? 'var(--brick)' : undefined }}>{t.deadline || '—'}{overdue(t) ? <div style={{ fontSize: 10.5 }}>overdue</div> : null}</td>
            <td><PillDropdown value={t.priority} options={['high', 'medium', 'low']} onChange={v => patch(t, 'priority', v)} /></td>
            <td><PillDropdown value={t.status} options={['todo', 'doing', 'done']} onChange={v => patch(t, 'status', v)} /></td>
            <td style={{ whiteSpace: 'nowrap', paddingRight: 12 }}><button className="icon-btn" title="Edit" onClick={() => setForm({ ...t, campaign_id: t.campaign_id || '' })}><Icon name="edit" size={14} /></button><ConfirmDelete onConfirm={() => del(t.id)} /></td>
          </tr>))}
          {tasks.length === 0 && <tr><td colSpan={7} className="muted" style={{ padding: 20, textAlign: 'center' }}>No tasks match these filters.</td></tr>}</tbody></table></div></div>
        : <div className="kanban">{(['todo', 'doing', 'done'] as const).map(col => { const list = state.tasks.filter((t: any) => t.status === col && (!fo || t.owner_id === fo) && (!fp || t.priority === fp) && (!fc || t.campaign_id === fc) && (!q || `${t.title} ${t.rationale}`.toLowerCase().includes(q.toLowerCase())));
          return <div key={col} className={`col ${over === col ? 'over' : ''}`} onDragOver={e => { e.preventDefault(); setOver(col); }} onDragLeave={() => setOver(o => o === col ? null : o)}
            onDrop={e => { e.preventDefault(); setOver(null); const t = state.tasks.find((x: any) => x.id === drag); setDrag(null); if (t && t.status !== col) patch(t, 'status', col); }}>
            <h4><span><span className="d" style={{ background: col === 'todo' ? '#A29B8F' : col === 'doing' ? 'var(--indigo)' : 'var(--sage)' }} />{cap(col)}</span> <span className="num">{list.length}</span></h4>
            {list.map((t: any) => <div key={t.id} className={`kcard ${drag === t.id ? 'dragging' : ''}`} draggable onDragStart={e => { setDrag(t.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', t.id); }} onDragEnd={() => { setDrag(null); setOver(null); }}>
              <div className="t">{t.title}</div>{t.source === 'copilot' && <div style={{ fontSize: 10.5, color: 'var(--accent)', display: 'flex', gap: 3, alignItems: 'center', marginTop: -3, marginBottom: 6 }}><Icon name="sparkles" size={11} />from Analyst</div>}<div className="m"><PillDropdown value={t.priority} options={['high', 'medium', 'low']} onChange={v => patch(t, 'priority', v)} /><Chip id={t.campaign_id} /><Avatar id={t.owner_id} size={20} /><span className="num" style={{ color: overdue(t) ? 'var(--brick)' : undefined, marginLeft: 'auto' }}>{t.deadline}</span></div>
              <div style={{ display: 'flex', gap: 4, marginTop: 8 }}>{col !== 'todo' && <button className="btn sm ghost" onClick={() => patch(t, 'status', col === 'done' ? 'doing' : 'todo')}>← {col === 'done' ? 'Doing' : 'Todo'}</button>}<span style={{ flex: 1 }} />{col !== 'done' && <button className="btn sm" onClick={() => patch(t, 'status', col === 'todo' ? 'doing' : 'done')}>{col === 'todo' ? 'Start' : 'Done'} →</button>}</div></div>)}
            {list.length === 0 && <div className="faint" style={{ fontSize: 12, padding: 14, textAlign: 'center', border: '1px dashed var(--line)', borderRadius: 10 }}>Drop tasks here</div>}</div>; })}</div>}
      {form && <><div className="overlay" onClick={() => setForm(null)} /><div className="slideover">
        <div className="hd"><h3>{form.id ? `Edit ${form.id}` : 'New task'}</h3><button className="icon-btn" aria-label="Close" onClick={() => setForm(null)}><Icon name="x" size={16} /></button></div>
        <div className="bd">
          <label className="f">Title<input autoFocus maxLength={140} value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></label>
          <label className="f">Campaign<select value={form.campaign_id || ''} onChange={e => setForm({ ...form, campaign_id: e.target.value })}><option value="">—</option>{state.campaigns.map((c: any) => <option key={c.id} value={c.id}>{c.id} · {c.name}</option>)}</select></label>
          <div className="grid g11" style={{ gap: 10 }}>
            <label className="f">Owner<select value={form.owner_id} onChange={e => setForm({ ...form, owner_id: e.target.value })}>{OWNERS.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
            <label className="f">Deadline<input type="date" value={form.deadline || ''} onChange={e => setForm({ ...form, deadline: e.target.value })} /></label>
            <label className="f">Priority<select value={form.priority} onChange={e => setForm({ ...form, priority: e.target.value })}><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select></label>
            <label className="f">Status<select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}><option value="todo">Todo</option><option value="doing">Doing</option><option value="done">Done</option></select></label>
          </div>
          <label className="f">Rationale<textarea rows={4} value={form.rationale} onChange={e => setForm({ ...form, rationale: e.target.value })} /></label>
          {form.campaign_id && <button className="ask" style={{ justifySelf: 'start' }} onClick={() => ask(`Is this the right action for ${form.campaign_id}? "${form.title}"`)}><Icon name="sparkles" size={12} />Sanity-check with Analyst</button>}
        </div>
        <div className="ft"><button className="btn ghost" onClick={() => setForm(null)}>Cancel</button><button className="btn primary" disabled={!form.title?.trim() || saving} onClick={save}>{saving ? 'Saving…' : form.id ? 'Update task' : 'Create task'}</button></div>
      </div></>}
    </div>
  );
}

// ================= Data =================
export function DataTab({ snap }: { snap: any }) {
  const [table, setTable] = useState('daily_marketing'); const [q, setQ] = useState(''); const [page, setPage] = useState(0); const [data, setData] = useState<any>(null);
  useEffect(() => { const h = setTimeout(() => api(`/api/raw?table=${table}&q=${encodeURIComponent(q)}&page=${page}`).then(setData).catch(() => setData(null)), 200); return () => clearTimeout(h); }, [table, q, page]);
  const h = snap.hygiene;
  return (
    <div>
      {h ? <div className="grid g3">
        <div className="card"><div className="card-h"><h3>Duplicate import retries</h3><span className="sub">removed on stable IDs</span></div><table className="t"><thead><tr><th>Table</th><th className="r">Raw</th><th className="r">Unique</th></tr></thead><tbody>
          {['daily_marketing', 'registration_history', 'checkins', 'interactions'].map(k => <tr key={k}><td>{k}<div className="faint num" style={{ fontSize: 10.5 }}>{h[k].duplicateIds.slice(0, 3).join(', ')}{h[k].duplicateIds.length > 3 ? '…' : ''}</div></td><td className="r num">{num(h[k].raw)}</td><td className="r num">{num(h[k].unique)}</td></tr>)}</tbody></table></div>
        <div className="card"><div className="card-h"><h3>People mix</h3><span className="sub">only external counts</span></div><table className="t"><tbody>{Object.entries(h.people.byType).map(([k, v]: any) => <tr key={k}><td>{k}</td><td className="r num">{num(v)}</td></tr>)}</tbody></table>
          <p className="legend" style={{ marginTop: 8 }}>{h.people.sharedDisplayNames.length} display names shared by different person_ids ({h.people.sharedDisplayNames.map((s: any) => s.name).join(', ')}) — joins use IDs.</p></div>
        <div className="card"><div className="card-h"><h3>Definitions</h3><span className="sub">applied everywhere</span></div><p style={{ fontSize: 13, marginTop: 0 }}>Attendee = distinct <b>person_id</b>, external, admitted, verified, scanned ≤ snapshot. Re-entries count once; denied, pending, internal, staff and test excluded. Walk-ins = admitted, no campaign.</p>
          <p style={{ fontSize: 13 }}>Snapshot = end of day IST · target = latest version effective · status = latest history version · spend = net posted debits/credits on posting date.</p></div>
      </div> : <div className="banner">Switch to <b>2025 Benchmark</b> to see the cleaning report. The workspace stores pre-aggregated daily metrics per campaign.</div>}
      <div className="card" style={{ marginTop: 16, padding: 0 }}>
        <div className="card-h" style={{ padding: '16px 20px 0' }}><h3><Icon name="database" size={16} />Original benchmark records</h3><span className="sub">verbatim, read-only — available for testing the Analyst</span></div>
        <div className="toolbar" style={{ padding: '10px 18px 0' }}>
          <select className="input" value={table} onChange={e => { setTable(e.target.value); setPage(0); }}>{['campaigns', 'targets', 'daily_marketing', 'people', 'interactions', 'registrations', 'registration_history', 'checkins', 'field_guide'].map(t => <option key={t}>{t}</option>)}</select>
          <input className="input search" value={q} onChange={e => { setQ(e.target.value); setPage(0); }} placeholder="Search, e.g. AD-C01-0228" />
          <span className="spacer" style={{ flex: 1 }} />
          {data && <span className="muted num" style={{ fontSize: 12 }}>{num(data.matched)} of {num(data.total)} · page {page + 1}</span>}
          <button className="btn sm" disabled={page === 0} onClick={() => setPage(page - 1)}>‹</button><button className="btn sm" disabled={!data || (page + 1) * 50 >= data.matched} onClick={() => setPage(page + 1)}>›</button>
        </div>
        {data && data.rows.length > 0 && <div className="scroll" style={{ maxHeight: 460, marginTop: 8 }}><table className="t tight"><thead><tr>{Object.keys(data.rows[0]).map(k => <th key={k}>{k}</th>)}</tr></thead><tbody>{data.rows.map((r: any, i: number) => <tr key={i}>{Object.values(r).map((v: any, j) => <td key={j} className={typeof v === 'number' ? 'r num' : ''} style={{ whiteSpace: 'nowrap' }}>{v == null ? <span className="faint">null</span> : String(v)}</td>)}</tr>)}</tbody></table></div>}
      </div>
    </div>
  );
}
