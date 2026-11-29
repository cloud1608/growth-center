'use client';
import { useEffect, useRef, useState } from 'react';
import { api, Md, OWNERS, ownerName } from './util';
import { Icon } from './ui';

const CHIPS = [
  { k: 'DIAGNOSE', icon: 'alert', q: 'Which channel has the worst cost per verified external attendee right now, and where in the funnel is it leaking?' },
  { k: 'FORECAST', icon: 'sliders', q: 'If we shift ₹25,000 from that channel to Squad Unlock Referrals, what is the projected attendee impact?' },
  { k: 'ACTION', icon: 'check', q: 'Create a high-priority task to pause low-performing spend on that channel and reallocate the budget.' },
  { k: 'LIMITS', icon: 'x', q: 'What percentage of our attendees are from engineering colleges vs. commerce colleges?' },
];
const MORE = [
  { k: 'BETS', q: 'How are our five bets doing against their scale / stop thresholds?' },
  { k: 'TREND', q: 'What changed this week and which campaigns are driving it?' },
  { k: 'TARGET', q: 'Are we on track for the base target? What is the gap and projected CAC?' },
  { k: 'CALC', q: 'What is the opt-out rate per identified lead by campaign?' },
];
// Suggested follow-ups keyed by the last tool the Analyst used.
const FOLLOW: Record<string, string[]> = {
  get_channel_table: ['Shift ₹25,000 from that campaign to Squad Unlock', 'Create a task to fix it', 'What changed this week?'],
  simulate_reallocation: ['Create a task for this reallocation', 'What if we moved ₹50,000 instead?', 'Are we on track for the base target?'],
  propose_task: ['Show open tasks by owner', 'What is the biggest bottleneck?'],
  check_data_availability: ['Which channel has the worst cost per verified attendee?', 'How are our five bets doing?'],
  get_bet_scorecard: ['Why is the pay-per-scan bet flagged?', 'What changed this week?'],
  get_weekly_trend: ['Which channel has the worst cost per verified attendee?', 'Are we on track for the base target?'],
  get_snapshot: ['What is the biggest bottleneck?', 'How are our five bets doing?'],
  ratio_by: ['Which channel has the worst cost per verified attendee?', 'Show cancellations by owner'],
  query_metric: ['Opt-out rate per identified lead by owner', 'What changed this week?'],
  list_tasks: ['What is the biggest bottleneck?', 'How are our five bets doing?'],
};
const TOOLS = ['get_snapshot', 'get_channel_table', 'query_metric', 'ratio_by', 'simulate_reallocation', 'get_bet_scorecard', 'get_weekly_trend', 'list_tasks', 'propose_task (draft only)', 'check_data_availability', 'get_data_hygiene'];
type Msg = { role: 'user' | 'assistant'; text: string; proposals?: any[]; engine?: string; model?: string; trace?: any[]; notice?: string; sources?: any; saved?: Record<number, string> };

export default function Copilot({ open, onClose, mode, benchDate, wsDate, onSaved, campaigns, gemini, askReq, viewTasks }: any) {
  const [msgs, setMsgs] = useState<Msg[]>([]); const [input, setInput] = useState(''); const [busy, setBusy] = useState(false); const [memory, setMemory] = useState<any>({});
  const [modal, setModal] = useState(false); const [key, setKey] = useState(''); const [keyDraft, setKeyDraft] = useState(''); const [copied, setCopied] = useState<number | null>(null);
  const [kst, setKst] = useState<{ s: 'idle' | 'testing' | 'ok' | 'err'; msg?: string }>({ s: 'idle' }); const [showKey, setShowKey] = useState(false);
  const [serverKey, setServerKey] = useState<boolean>(!!gemini); const [savingP, setSavingP] = useState<string | null>(null); const queue = useRef<string[]>([]);
  useEffect(() => { api('/api/gemini').then(r => setServerKey(!!r.serverKey)).catch(() => { }); }, []);
  const box = useRef<HTMLDivElement>(null); const lastReq = useRef<number>(0); const ta = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { try { const k = localStorage.getItem('gc_gemini_key') || ''; setKey(k); setKeyDraft(k); } catch { } }, []);
  useEffect(() => { box.current?.scrollTo({ top: 1e9, behavior: 'smooth' }); }, [msgs, busy]);
  useEffect(() => { if (askReq && askReq.id !== lastReq.current) { lastReq.current = askReq.id; if (busy) queue.current.push(askReq.q); else send(askReq.q); } /* eslint-disable-next-line */ }, [askReq]);
  useEffect(() => { if (!busy && queue.current.length) send(queue.current.shift()!); /* eslint-disable-next-line */ }, [busy]);
  useEffect(() => { if (!modal) return; const h = (e: KeyboardEvent) => e.key === 'Escape' && setModal(false); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [modal]);
  useEffect(() => { if (open) setTimeout(() => ta.current?.focus(), 50); }, [open]);
  const live = !!key || serverKey || gemini;
  const keySrc = key ? 'browser key ••••' + key.slice(-4) : (serverKey || gemini) ? 'server key' : null;
  async function send(text: string) {
    text = text.trim().slice(0, 1500); if (!text || busy) return; const history = msgs.map(m => ({ role: m.role, text: m.text }));
    setMsgs(m => [...m, { role: 'user', text }]); setInput(''); setBusy(true);
    try {
      const r = await api('/api/copilot', { method: 'POST', body: { message: text, history, mode, benchDate, wsDate, memory, geminiKey: key || undefined } });
      setMemory(r.memory || memory);
      setMsgs(m => [...m, { role: 'assistant', text: r.text, proposals: (r.proposals || []).map((p: any) => ({ ...p })), engine: r.engine, model: r.model, keySource: r.keySource, trace: r.trace, notice: r.notice, sources: r.sources }]);
    } catch (e: any) { setMsgs(m => [...m, { role: 'assistant', text: 'Something went wrong: ' + e.message, engine: 'error' }]); }
    setBusy(false);
  }
  const upd = (mi: number, pi: number, k: string, v: any) => setMsgs(m => m.map((x, i) => i !== mi ? x : { ...x, proposals: x.proposals!.map((p, j) => j !== pi ? p : { ...p, [k]: v }) }));
  async function confirm(mi: number, pi: number) {
    const p = msgs[mi].proposals![pi]; const k = mi + ':' + pi; if (savingP) return; setSavingP(k);
    try { const t = await api('/api/tasks', { method: 'POST', body: { ...p, source: 'copilot', status: 'todo' } }); setMsgs(m => m.map((x, i) => i !== mi ? x : { ...x, saved: { ...(x.saved || {}), [pi]: t.id } })); onSaved(t); }
    catch (e: any) { setMsgs(m => m.map((x, i) => i !== mi ? x : { ...x, notice: 'Could not save the task: ' + e.message })); }
    finally { setSavingP(null); }
  }
  const dismiss = (mi: number, pi: number) => setMsgs(m => m.map((x, i) => i !== mi ? x : { ...x, saved: { ...(x.saved || {}), [pi]: 'dismissed' } }));
  async function testKey(k: string, useServer = false) {
    setKst({ s: 'testing' });
    try { const r = await api('/api/gemini', { method: 'POST', body: useServer ? { useServer: true } : { key: k } }); setKst({ s: 'ok', msg: `Working: answered with ${r.model}.` }); return true; }
    catch (e: any) { setKst({ s: 'err', msg: e.message }); return false; }
  }
  async function saveKey() {
    const k = keyDraft.trim();
    if (!k) { removeKey(); return; }
    if (!(await testKey(k))) return;
    try { localStorage.setItem('gc_gemini_key', k); } catch { }
    setKey(k); setTimeout(() => setModal(false), 700);
  }
  function removeKey() { try { localStorage.removeItem('gc_gemini_key'); } catch { } setKey(''); setKeyDraft(''); setKst({ s: 'idle', msg: serverKey ? 'Browser key removed. Using the server key.' : 'Key removed. Using the built-in engine.' }); }
  const lastBot = [...msgs].reverse().find(m => m.role === 'assistant' && m.engine !== 'error');
  const follow = lastBot ? (FOLLOW[lastBot.trace?.[lastBot.trace.length - 1]?.tool] || FOLLOW.get_snapshot) : [];
  return (
    <aside className={`drawer ${open ? '' : 'closed'}`} aria-label="Growth Analyst">
      <div className="dhead"><div className="ai-av"><Icon name="sparkles" size={17} /></div>
        <span className="t">Growth Analyst<small>{mode === 'benchmark' ? `Benchmark · ${benchDate}` : `2027 Workspace · ${wsDate}`}</small></span>
        <span style={{ flex: 1 }} />
        <button className={`status-pill ${live ? 'live' : ''}`} onClick={() => { setKst({ s: 'idle' }); setKeyDraft(key); setModal(true); }} title="Engine & Gemini key settings"><Icon name="key" size={11} />{live ? 'Gemini' : 'Add Gemini key'}</button>
        {msgs.length > 0 && <button className="icon-btn" onClick={() => { setMsgs([]); setMemory({}); }} title="New conversation"><Icon name="refresh" size={15} /></button>}
        <button className="icon-btn" onClick={onClose} title="Close (⌘J)"><Icon name="x" size={16} /></button></div>
      <div className="msgs" ref={box}>
        {msgs.length === 0 && <div className="empty">
          <div className="empty-hero"><div className="eyebrow"><Icon name="zap" size={12} />Grounded in live data</div><h4>Ask the campaign anything.</h4>
            <p>Every number comes from tools that read the current {mode === 'benchmark' ? 'benchmark records' : 'workspace'}; nothing is guessed. Tasks are saved only after you confirm them, and it tells you when the data can't answer.</p></div>
          <div className="faint" style={{ fontSize: 10.5, fontWeight: 600, letterSpacing: '.12em', margin: '4px 2px 8px' }}>DEMO WORKFLOW: RUN IN ORDER</div>
          <div className="grid2x2">{CHIPS.map((c, i) => <button key={c.k} className="starter" onClick={() => send(c.q)}><b><Icon name={c.icon} size={11} />{i + 1} · {c.k}</b>{c.q}</button>)}</div>
          <div className="faint" style={{ fontSize: 10.5, fontWeight: 600, letterSpacing: '.12em', margin: '14px 2px 8px' }}>MORE TO TRY</div>
          <div className="followups" style={{ marginTop: 0 }}>{MORE.map(c => <button key={c.k} onClick={() => send(c.q)}>{c.q}</button>)}</div>
        </div>}
        {msgs.map((m, i) => (
          <div key={i} className={`msg ${m.role === 'user' ? 'user' : 'bot'}`}>
            {m.notice && <div className="notice">{m.notice}</div>}
            {m.role === 'user' ? m.text : <Md text={m.text} />}
            {m.proposals?.map((p, j) => { const st = m.saved?.[j]; return (
              <div key={j} className={`proposal ${st && st !== 'dismissed' ? 'saved' : ''}`}>
                <div className="h"><span style={{ display: 'inline-flex', gap: 5, alignItems: 'center' }}><Icon name={st && st !== 'dismissed' ? 'check' : 'edit'} size={12} />{st ? (st === 'dismissed' ? 'Dismissed' : 'Saved to Tasks') : 'Draft task · needs your confirmation'}</span>{st && st !== 'dismissed' && <span className="num">{st}</span>}</div>
                {!st ? <>
                  <label className="f">Title<input value={p.title} onChange={e => upd(i, j, 'title', e.target.value)} /></label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <label className="f">Campaign<select value={p.campaign_id || ''} onChange={e => upd(i, j, 'campaign_id', e.target.value || null)}><option value="">—</option>{campaigns.map((c: any) => <option key={c.id} value={c.id}>{c.id} · {c.name.split(' (')[0]}</option>)}</select></label>
                    <label className="f">Owner<select value={p.owner_id} onChange={e => upd(i, j, 'owner_id', e.target.value)}>{OWNERS.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
                    <label className="f">Priority<select value={p.priority} onChange={e => upd(i, j, 'priority', e.target.value)}><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select></label>
                    <label className="f">Deadline<input type="date" value={p.deadline} onChange={e => upd(i, j, 'deadline', e.target.value)} /></label>
                  </div>
                  <label className="f">Rationale<textarea rows={3} value={p.rationale} onChange={e => upd(i, j, 'rationale', e.target.value)} /></label>
                  <div style={{ marginTop: 10, display: 'flex', gap: 6 }}><button className="btn primary sm" disabled={savingP === i + ':' + j || !p.title?.trim()} onClick={() => confirm(i, j)}><Icon name="check" size={12} />{savingP === i + ':' + j ? 'Saving…' : 'Confirm & save task'}</button><button className="btn sm ghost" onClick={() => dismiss(i, j)}>Dismiss</button></div>
                </> : st !== 'dismissed' ? <div style={{ fontSize: 12.5 }}>{p.title}<div className="muted" style={{ fontSize: 11.5 }}>{ownerName(p.owner_id)} · due {p.deadline} · {p.priority}</div><button className="ask" style={{ marginTop: 4, paddingLeft: 0 }} onClick={viewTasks}>View in Tasks <Icon name="arrowRight" size={12} /></button></div> : null}
              </div>); })}
            {m.role === 'assistant' && m.engine !== 'error' && <div className="msg-tools">
              <span className="eng"><Icon name={m.engine === 'gemini' ? 'sparkles' : 'zap'} size={11} />{m.engine === 'gemini' ? `${m.model || 'Gemini'}${(m as any).keySource ? ' · ' + (m as any).keySource + ' key' : ''}` : 'Built-in engine'}</span>
              {(m.trace || []).map((t, k) => <span key={k} className="tag" title={JSON.stringify(t.args)}>{t.tool}</span>)}
              <span style={{ flex: 1 }} />
              <button className="icon-btn" style={{ width: 24, height: 24 }} title="Copy answer" onClick={() => { navigator.clipboard?.writeText(m.text); setCopied(i); setTimeout(() => setCopied(null), 1200); }}><Icon name={copied === i ? 'check' : 'copy'} size={12} /></button>
            </div>}
          </div>))}
        {busy && <div className="msg bot"><span className="thinking"><i /><i /><i /> Computing from the live {mode === 'benchmark' ? 'benchmark' : 'workspace'}…</span></div>}
        {!busy && lastBot && msgs[msgs.length - 1] === lastBot && follow.length > 0 && <div className="followups">{follow.map(f => <button key={f} onClick={() => send(f)}><Icon name="arrowRight" size={11} />{f}</button>)}</div>}
      </div>
      {msgs.length > 0 && <div className="chipstrip">{CHIPS.map((c, i) => <button key={c.k} onClick={() => send(c.q)} disabled={busy} title={c.q}><b>{i + 1}</b>{c.k.toLowerCase()}</button>)}{MORE.map(c => <button key={c.k} onClick={() => send(c.q)} disabled={busy} title={c.q}>{c.k.toLowerCase()}</button>)}</div>}
      <div className="compose">
        <div className="compose-box"><textarea ref={ta} value={input} onChange={e => setInput(e.target.value)} placeholder="Ask about metrics, owners, forecasts, bets…" onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input); } }} />
          <button className="send" onClick={() => send(input)} disabled={busy || !input.trim()} aria-label="Send"><Icon name="send" size={15} /></button></div>
        <div className="hint"><span>Enter to send · Shift+Enter for a new line</span><span>{live ? `Gemini (${keySrc}) + tools` : <button className="ask" style={{ padding: 0, fontSize: 10.5 }} onClick={() => setModal(true)}>Add a Gemini key</button>}</span></div>
      </div>
      {modal && <><div className="overlay" onClick={() => setModal(false)} /><div className="modal" role="dialog" aria-label="Gemini key settings">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><h3 style={{ display: 'flex', gap: 8, alignItems: 'center', margin: 0 }}><Icon name="key" size={18} />Gemini API key</h3><button className="icon-btn" aria-label="Close" onClick={() => setModal(false)}><Icon name="x" size={16} /></button></div>
        <div className="key-src"><span className={`live-dot ${live ? '' : 'file'}`} />{keySrc ? <>Currently using the <b>{keySrc}</b>{key && serverKey ? ' (overrides the server key)' : ''}.</> : <>No key set, so answers come from the <b>built-in engine</b>.</>}</div>
        <label className="f" style={{ marginTop: 12 }}>{key ? 'Replace browser key' : 'Paste your key'}
          <div style={{ display: 'flex', gap: 6 }}><input style={{ flex: 1, fontFamily: 'var(--mono)' }} type={showKey ? 'text' : 'password'} value={keyDraft} placeholder="AIza…" autoComplete="off" spellCheck={false} onChange={e => { setKeyDraft(e.target.value); setKst({ s: 'idle' }); }} onKeyDown={e => e.key === 'Enter' && saveKey()} />
            <button className="btn" type="button" onClick={() => setShowKey(v => !v)}>{showKey ? 'Hide' : 'Show'}</button></div></label>
        {kst.s !== 'idle' && <div className={`key-msg ${kst.s}`}>{kst.s === 'testing' ? 'Testing key with Google…' : kst.msg}</div>}
        {kst.s === 'idle' && kst.msg && <div className="key-msg">{kst.msg}</div>}
        <p className="legend" style={{ marginTop: 8 }}>Get a free key at <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">aistudio.google.com/apikey</a>. A browser key is stored only in this browser and sent to this app's own server per request (never in a URL). For a deployment, set <code>GEMINI_API_KEY</code> on the server instead. If a model is rate-limited the server tries the next flash model, then falls back to the built-in engine with a notice.</p>
        <div className="faint" style={{ fontSize: 10.5, fontWeight: 600, margin: '12px 0 6px', letterSpacing: '.1em' }}>DETERMINISTIC TOOLS (BOTH ENGINES)</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>{TOOLS.map(t => <span key={t} className="chip" style={{ cursor: 'default' }}>{t}</span>)}</div>
        <div className="modal-ft">
          {key && <button className="btn ghost" style={{ color: 'var(--brick)' }} onClick={removeKey}>Remove browser key</button>}
          {serverKey && !key && <button className="btn ghost" disabled={kst.s === 'testing'} onClick={() => testKey('', true)}>Test server key</button>}
          <span className="spacer" />
          <button className="btn" disabled={!keyDraft.trim() || kst.s === 'testing'} onClick={() => testKey(keyDraft.trim())}>Test</button>
          <button className="btn primary" disabled={kst.s === 'testing' || (!keyDraft.trim() && !key)} onClick={saveKey}>{keyDraft.trim() ? 'Test & save' : 'Save'}</button>
        </div>
      </div></>}
    </aside>
  );
}
