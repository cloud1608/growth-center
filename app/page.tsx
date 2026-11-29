'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Overview from '../components/Overview';
import Channels from '../components/Channels';
import Copilot from '../components/Copilot';
import Bets from '../components/Bets';
import { Simulator, Campaigns, Tasks, DataTab } from '../components/Manage';
import { api, OWNERS, signed } from '../components/util';
import { Icon } from '../components/ui';

type Tab = 'Overview' | 'Bets' | 'Channels' | 'Simulator' | 'Campaigns' | 'Tasks' | 'Data';
const NAV: { t: Tab; icon: string; title: string; sub: string; group: string }[] = [
  { t: 'Overview', icon: 'grid', title: 'Command overview', sub: 'Are we on track, and what needs a decision today?', group: 'Measure' },
  { t: 'Bets', icon: 'target', title: 'Strategy bets', sub: 'Five ranked bets, scored live against their scale / change / stop thresholds', group: 'Measure' },
  { t: 'Channels', icon: 'bars', title: 'Campaign diagnostics', sub: 'Which campaigns are working, which are leaking, and what changed this week', group: 'Diagnose' },
  { t: 'Simulator', icon: 'sliders', title: 'Budget simulator', sub: 'Test a reallocation on the live projection engine before you commit', group: 'Decide' },
  { t: 'Campaigns', icon: 'megaphone', title: 'Campaign manager', sub: 'Edit budgets, plans, status and the daily rows behind every number', group: 'Execute' },
  { t: 'Tasks', icon: 'check', title: 'Action items', sub: 'Owners, deadlines and status: insights turned into work', group: 'Execute' },
  { t: 'Data', icon: 'database', title: 'Data & hygiene', sub: 'Original benchmark records and every cleaning rule, auditable', group: 'Execute' },
];
const MILESTONES: Record<string, { date: string }[]> = {
  workspace: ['2026-12-07', '2026-12-26', '2027-01-06', '2027-01-17', 'data', '2027-02-26'].map(date => ({ date })),
  benchmark: ['2025-01-20', '2025-03-01', '2025-03-15', '2025-04-10', '2025-04-12', '2025-04-20'].map(date => ({ date })),
};
const DAY = 86400000;
const toIdx = (d: string, min: string) => Math.round((Date.parse(d) - Date.parse(min)) / DAY);
const fromIdx = (i: number, min: string) => new Date(Date.parse(min) + i * DAY).toISOString().slice(0, 10);
const fmtDate = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const kpiVals = (s: any) => !s ? {} : ({ verified: s.mode === 'workspace' || !s.event.started ? s.projection.verified : s.kpis.verified, gap: s.projection.gapToBase, spend: s.kpis.spend, cac: s.projection.cac, confirmed: s.kpis.confirmed });

export default function Page() {
  const [mode, setMode] = useState<'workspace' | 'benchmark'>('workspace');
  const [wsDate, setWsDate] = useState('2027-01-24'); const [benchDate, setBenchDate] = useState('2025-04-20');
  const [tab, setTab] = useState<Tab>('Overview'); const [snap, setSnap] = useState<any>(null); const [prev, setPrev] = useState<any>(null); const [st, setSt] = useState<any>(null);
  const [err, setErr] = useState(''); const [copilot, setCopilot] = useState(false); const [toasts, setToasts] = useState<{ id: number; m: React.ReactNode }[]>([]);
  const [actor, setActor] = useState('T03'); const [prefill, setPrefill] = useState<any>(null);
  const [askReq, setAskReq] = useState<any>(null); const [changed, setChanged] = useState<Set<string>>(new Set()); const [focus, setFocus] = useState<string | null>(null);
  const [simPreset, setSimPreset] = useState<any>(null); const [cmdk, setCmdk] = useState(false); const [mini, setMini] = useState(false);
  const [scrub, setScrub] = useState<number | null>(null);
  const snapRef = useRef<any>(null);
  const date = mode === 'workspace' ? wsDate : benchDate;

  const refresh = useCallback(async () => {
    try {
      const range = snapRef.current?.mode === mode ? snapRef.current.dateRange : null;
      const prevDate = new Date(Date.parse(date) - 7 * DAY).toISOString().slice(0, 10);
      const [s, sn, pv] = await Promise.all([api('/api/state'), api(`/api/snapshot?mode=${mode}&date=${date}`), range && prevDate < range.min ? Promise.resolve(null) : api(`/api/snapshot?mode=${mode}&date=${prevDate}`).catch(() => null)]);
      setSt(s); setSnap(sn); setPrev(pv); snapRef.current = sn; setErr(''); return sn;
    } catch (e: any) { setErr(e.message); return null; }
  }, [mode, date]);
  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => { try { setMini(localStorage.getItem('gc_side_mini') === '1'); if (window.innerWidth > 1480) setCopilot(localStorage.getItem('gc_copilot') !== '0'); } catch { } }, []);
  const showCopilot = (v: boolean) => { setCopilot(v); try { localStorage.setItem('gc_copilot', v ? '1' : '0'); } catch { } };
  // Deep links: #Bets, #Channels… (and #Tasks&ai to open the Analyst)
  const firstHash = useRef(true);
  useEffect(() => {
    if (firstHash.current) { firstHash.current = false; const [t, flag] = decodeURIComponent(location.hash.slice(1)).split('&'); if (flag === 'ai') setCopilot(true); if (NAV.some(n => n.t === t) && t !== tab) { setTab(t as Tab); return; } }
    try { history.replaceState(null, '', '#' + tab); } catch { }
  }, [tab]); // eslint-disable-line
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setCmdk(o => !o); } else if ((e.metaKey || e.ctrlKey) && e.key === 'j') { e.preventDefault(); setCopilot(o => { try { localStorage.setItem('gc_copilot', o ? '0' : '1'); } catch { } return !o; }); } };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, []);

  const toast = (m: React.ReactNode) => { const id = Date.now() + Math.random(); setToasts(t => [...t, { id, m }]); setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 3800); };
  // Run a mutation, refresh, then report what moved (toast + KPI pulse).
  const mutate = async (label: string, fn: () => Promise<any>, quiet = false) => {
    const before: any = kpiVals(snapRef.current);
    try { await fn(); } catch (e: any) { toast(<>Error: {e.message}</>); await refresh(); throw e; }
    const after: any = kpiVals(await refresh());
    const ch = new Set(Object.keys(after).filter(k => before[k] != null && Math.round(before[k]) !== Math.round(after[k])));
    setChanged(ch); setTimeout(() => setChanged(new Set()), 1800);
    const d = Math.round((after.verified ?? 0) - (before.verified ?? 0));
    if (!quiet || d) toast(<><Icon name="zap" size={15} />{label} · {d ? <>projected attendees recalculated (<b>{signed(d)}</b>)</> : 'saved'}</>);
  };
  const patchTaskLocal = (t: any) => setSt((s: any) => ({ ...s, state: { ...s.state, tasks: s.state.tasks.map((x: any) => x.id === t.id ? t : x) } }));
  const onTask = (p: any) => { setPrefill(p); setTab('Tasks'); };
  const ask = (q: string) => { setCopilot(true); setAskReq({ q, id: Date.now() }); };
  const simulate = (p: any) => { setSimPreset({ ...p, id: Date.now() }); setMode('workspace'); setTab('Simulator'); };
  const setDate = (d: string) => mode === 'workspace' ? setWsDate(d) : setBenchDate(d);
  const openTasks = st?.state?.tasks?.filter((t: any) => t.status !== 'done').length;
  const range = snap?.dateRange || (mode === 'workspace' ? { min: '2026-12-07', max: '2027-02-28', dataMax: '2027-01-24' } : { min: '2025-01-15', max: '2025-04-20' });
  // Marker names are derived from the date, so they always read the same way and match the position.
  const ms = MILESTONES[mode].map(m => {
    const d = m.date === 'data' ? range.dataMax || '2027-01-24' : m.date; const day = fmtDate(d).replace(/ \d{4}$/, '');
    return { date: d, label: mode !== 'workspace' ? day : d === '2027-02-26' ? `Event day · ${day}` : `Week ${Math.floor(toIdx(d, range.min) / 7) + 1} · ${day}` };
  });
  const span = Math.max(1, toIdx(range.max, range.min));
  const curIdx = scrub ?? toIdx(date, range.min);
  useEffect(() => { if (scrub == null) return; const h = setTimeout(() => { setDate(fromIdx(scrub, range.min)); setScrub(null); }, 140); return () => clearTimeout(h); /* eslint-disable-next-line */ }, [scrub]);
  const nav = NAV.find(n => n.t === tab)!;
  const flagged = snap?.channels?.filter((c: any) => ['Fix', 'Stop'].includes(c.badge)).length || 0;

  return (
    <div className="app">
      <aside className={`side ${mini ? 'mini' : ''}`}>
        <div className="logo"><div className="logo-mark">GC</div><div className="logo-t">Growth Center<small>Mumbai Fest 2027</small></div></div>
        {['Measure', 'Diagnose', 'Decide', 'Execute'].map(g => <div key={g} className="nav-g">
          <div className="side-sec">{g}</div>
          {NAV.filter(n => n.group === g).map(n => <button key={n.t} className={`nav ${tab === n.t ? 'on' : ''}`} onClick={() => setTab(n.t)} title={n.t}>
            <Icon name={n.icon} size={17} /><span className="nav-l">{n.t}</span>
            {n.t === 'Tasks' && openTasks ? <span className="cnt">{openTasks}</span> : null}
            {n.t === 'Channels' && flagged ? <span className="cnt">{flagged}</span> : null}
          </button>)}
        </div>)}
        <div className="side-sec">Dataset</div>
        <div className="ds">
          <button className={mode === 'workspace' ? 'on' : ''} onClick={() => setMode('workspace')} title="2027 Workspace"><span className="dot2" /><span className="ds-l">2027 Workspace</span></button>
          <button className={mode === 'benchmark' ? 'on' : ''} onClick={() => setMode('benchmark')} title="2025 Benchmark"><span className="dot2" /><span className="ds-l">2025 Benchmark</span></button>
        </div>
        <div className="side-foot">
          <div className="row" title={st?.store === 'supabase' ? 'Edits persist to Supabase' : 'Edits persist to a local JSON file'}><span className={`live-dot ${st?.store === 'supabase' ? '' : 'file'}`} /><span className="lbl">{st ? (st.store === 'supabase' ? 'Supabase · live' : 'Local DB · saved to disk') : 'Connecting…'}</span></div>
          <button className="row" onClick={async () => { if (confirm('Reset the 2027 workspace to the simulated seed? Your edits and tasks will be replaced.')) await mutate('Workspace reset', () => api('/api/reset', { method: 'POST', body: { confirm: 'RESET' } })); }}><Icon name="refresh" size={14} /><span className="lbl">Reset workspace</span></button>
          <button className="row" onClick={() => { setMini(m => { try { localStorage.setItem('gc_side_mini', m ? '0' : '1'); } catch { } return !m; }); }}><Icon name="menu" size={14} /><span className="lbl">Collapse sidebar</span></button>
        </div>
      </aside>

      <main className="main">
        <header className="head">
          <div className="head-row">
            <div style={{ minWidth: 0 }}><h1>{nav.title}</h1><div className="crumb">{nav.sub}</div></div>
            <span className="spacer" />
            <div className="seg m-only" role="tablist" aria-label="Dataset"><button className={mode === 'workspace' ? 'on' : ''} onClick={() => setMode('workspace')}>2027</button><button className={mode === 'benchmark' ? 'on' : ''} onClick={() => setMode('benchmark')}>2025</button></div>
            <button className="icon-btn m-only" aria-label="Search and actions" onClick={() => setCmdk(true)}><Icon name="search" size={18} /></button>
            <button className="cmdk-btn" onClick={() => setCmdk(true)}><Icon name="search" size={14} /><span className="lbl">Search or ask…</span><span className="spacer" /><span className="kbd">⌘K</span></button>
            <label className="ctl date"><Icon name="calendar" size={14} /><input type="date" value={date} min={range.min} max={range.max} onChange={e => e.target.value && setDate(e.target.value)} /></label>
            <label className="ctl actor" title="Acting as"><Icon name="users" size={14} /><select value={actor} onChange={e => setActor(e.target.value)}>{OWNERS.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
            {!copilot && <button className="ai-btn" onClick={() => showCopilot(true)}><Icon name="sparkles" size={15} />AI Analyst</button>}
          </div>
          <div className="timeline">
            <span className="lbl">Snapshot</span>
            <div className="tl">
              <div className="tl-track" /><div className="tl-fill" style={{ width: `${curIdx / span * 100}%` }} />
              <input type="range" min={0} max={span} value={curIdx} onChange={e => setScrub(Number(e.target.value))} aria-label="Snapshot date" />
              <div className="tl-thumb" style={{ left: `${curIdx / span * 100}%` }} />
              {ms.map(m => { const i = toIdx(m.date, range.min); return <button key={m.date} className={`tl-ms ${m.date === date ? 'on' : ''}`} style={{ left: `${i / span * 100}%` }} onClick={() => setDate(m.date)} title={m.label}><span>{m.label}</span><i /></button>; })}
            </div>
            <span className="tl-date">{fmtDate(scrub != null ? fromIdx(scrub, range.min) : date)}</span>
          </div>
        </header>

        <div className="content" key={tab}>
          {err && <div className="banner err"><b>Error:</b> {err}</div>}
          {snap && (tab === 'Overview' || tab === 'Channels') && <div className="strip"><Icon name={mode === 'workspace' ? 'zap' : 'database'} size={15} /><span>{mode === 'workspace' ? <><b>Live 2027 workspace.</b> Seed rows are simulated from the plan; every number is recomputed from stored rows, so your edits flow straight through. Data through {fmtDate(snap.dateRange.dataMax)}.{snap.date > snap.asOf ? <> <b>Showing projected figures for {fmtDate(snap.date)}</b>, estimated from actuals up to {fmtDate(snap.asOf)}.</> : null}</> : <><b>Original Challenge A records.</b> Deduped on IDs, external + admitted + verified only, point-in-time. Read-only.</>}</span></div>}
          {!snap || !st ? <Skeleton /> : <>
            {tab === 'Overview' && <Overview snap={snap} prev={prev} state={st.state} onTask={onTask} ask={ask} changed={changed} simulate={simulate} go={(t: Tab, f?: string) => { if (f) setFocus(f); setTab(t); }} />}
            {tab === 'Bets' && <Bets snap={snap} ask={ask} onTask={onTask} goWorkspace={() => setMode('workspace')} go={(f: string) => { setFocus(f); setTab('Channels'); }} />}
            {tab === 'Channels' && <Channels snap={snap} tasks={st.state.tasks} onTask={onTask} ask={ask} focus={focus} setFocus={setFocus} simulate={simulate} />}
            {tab === 'Simulator' && <Simulator snap={snap} date={wsDate} mutate={mutate} onTask={onTask} ask={ask} preset={simPreset} goWorkspace={() => setMode('workspace')} />}
            {tab === 'Campaigns' && (mode === 'workspace' ? <Campaigns state={st.state} snap={snap} mutate={mutate} actor={actor} ask={ask} /> : <div className="banner"><Icon name="alert" size={16} />Campaign editing lives in the <b>2027 Workspace</b>. The benchmark is kept read-only for testing; browse it under <b>Data</b>. <button className="btn sm" onClick={() => setMode('workspace')}>Switch to 2027 Workspace</button></div>)}
            {tab === 'Tasks' && <Tasks state={st.state} mutate={mutate} patchTaskLocal={patchTaskLocal} prefill={prefill} clearPrefill={() => setPrefill(null)} actor={actor} date={wsDate} ask={ask} goCampaign={(id: string) => { setMode('workspace'); setFocus(id); setTab('Channels'); }} />}
            {tab === 'Data' && <DataTab snap={snap} />}
          </>}
          <footer className="foot"><span>Computed live from {snap?.source || '…'} · snapshot {date} 23:59 IST</span><span><span className="kbd">⌘K</span> command palette · <span className="kbd">⌘J</span> toggle Analyst</span></footer>
        </div>
      </main>
      <Copilot open={copilot} onClose={() => showCopilot(false)} mode={mode} benchDate={benchDate} wsDate={wsDate} campaigns={st?.state?.campaigns || []} gemini={!!st?.gemini} askReq={askReq}
        viewTasks={() => setTab('Tasks')} onSaved={(t: any) => { toast(<><Icon name="check" size={15} />Task <b>{t.id}</b> saved to Tasks</>); refresh(); }} />
      {!copilot && <button className="fab" onClick={() => showCopilot(true)}><Icon name="sparkles" size={18} />Ask the Analyst</button>}
      {cmdk && <CommandPalette onClose={() => setCmdk(false)} tabs={NAV} setTab={setTab} mode={mode} setMode={setMode} ms={ms} setDate={setDate} ask={ask} newTask={() => onTask({})} reset={async () => { if (confirm('Reset the 2027 workspace to the simulated seed? Your edits and tasks will be replaced.')) await mutate('Workspace reset', () => api('/api/reset', { method: 'POST', body: { confirm: 'RESET' } })).catch(() => { }); }} channels={snap?.channels || []} focus={(id: string) => { setFocus(id); setTab('Channels'); }} />}
      <div className="toasts">{toasts.map(t => <div key={t.id} className="toast">{t.m}</div>)}</div>
    </div>
  );
}

function Skeleton() {
  return <div className="grid" style={{ gap: 16 }}>{[180, 260, 220].map((h, i) => <div key={i} className="card" style={{ height: h, background: 'linear-gradient(90deg, var(--card), var(--tint2), var(--card))', backgroundSize: '200% 100%', animation: 'shimmer 1.2s infinite' }} />)}<style>{'@keyframes shimmer{from{background-position:200% 0}to{background-position:-200% 0}}'}</style></div>;
}

function CommandPalette({ onClose, tabs, setTab, mode, setMode, ms, setDate, ask, newTask, channels, focus, reset }: any) {
  const [q, setQ] = useState(''); const [i, setI] = useState(0);
  const items = useMemo(() => {
    const all: { g: string; label: string; icon: string; hint?: string; run: () => void }[] = [
      ...tabs.map((t: any) => ({ g: 'Go to', label: t.title, icon: t.icon, hint: t.t, run: () => setTab(t.t) })),
      { g: 'Actions', label: 'Create a new task', icon: 'plus', run: newTask },
      { g: 'Actions', label: 'Reset workspace to seed data', icon: 'refresh', run: reset },
      { g: 'Actions', label: mode === 'workspace' ? 'Switch to 2025 Benchmark' : 'Switch to 2027 Workspace', icon: 'layers', run: () => setMode(mode === 'workspace' ? 'benchmark' : 'workspace') },
      ...ms.map((m: any) => ({ g: 'Jump to snapshot', label: m.label, icon: 'calendar', hint: m.date, run: () => setDate(m.date) })),
      ...channels.map((c: any) => ({ g: 'Campaigns', label: `${c.id} · ${c.name}`, icon: 'megaphone', hint: c.badge, run: () => focus(c.id) })),
    ];
    const s = q.trim().toLowerCase();
    const f = s ? all.filter(x => (x.label + ' ' + (x.hint || '') + ' ' + x.g).toLowerCase().includes(s)) : all.filter(x => x.g !== 'Campaigns');
    return s ? [{ g: 'AI Analyst', label: `Ask: "${q.trim()}"`, icon: 'sparkles', run: () => ask(q.trim()) }, ...f] : f;
  }, [q, tabs, mode, ms, channels]); // eslint-disable-line
  useEffect(() => setI(0), [q]);
  const run = (k: number) => { items[k]?.run(); onClose(); };
  let lastG = '';
  return <><div className="overlay" onClick={onClose} /><div className="cmdk" role="dialog" aria-label="Command palette">
    <div className="cmdk-in"><Icon name="search" size={17} /><input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Jump to a page, campaign or snapshot… or type a question for the Analyst"
      onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); setI(x => Math.min(items.length - 1, x + 1)); } else if (e.key === 'ArrowUp') { e.preventDefault(); setI(x => Math.max(0, x - 1)); } else if (e.key === 'Enter') run(i); else if (e.key === 'Escape') onClose(); }} /><span className="kbd">esc</span></div>
    <div className="cmdk-list">{items.map((x, k) => { const head = x.g !== lastG; lastG = x.g; return <div key={k}>{head && <div className="cmdk-g">{x.g}</div>}<button className={`cmdk-it ${k === i ? 'on' : ''}`} onMouseEnter={() => setI(k)} onClick={() => run(k)}><Icon name={x.icon} size={15} />{x.label}{x.hint && <span className="hint">{x.hint}</span>}</button></div>; })}
      {items.length === 0 && <div className="muted" style={{ padding: 16, fontSize: 13 }}>No matches.</div>}</div>
  </div></>;
}
