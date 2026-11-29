'use client';
import React, { useEffect, useRef, useState } from 'react';
export const inr = (n: number | null | undefined) => n == null || isNaN(n as number) ? '—' : '₹' + Math.round(n).toLocaleString('en-IN');
export const num = (n: number | null | undefined) => n == null || isNaN(n as number) ? '—' : Math.round(n).toLocaleString('en-IN');
export const pct = (n: number | null | undefined, d = 1) => n == null || isNaN(n as number) ? '—' : (n * 100).toFixed(d) + '%';
export const signed = (n: number) => (n > 0 ? '+' : '') + num(n);
export const OWNERS = [{ id: 'T03', name: 'Meera Iyer' }, { id: 'T04', name: 'Arjun Verma' }, { id: 'T05', name: 'Nisha Rao' }, { id: 'T06', name: 'Dev Malhotra' }];
export const ownerName = (id: string) => OWNERS.find(o => o.id === id)?.name || id;
const OWNER_COLOR: Record<string, string> = { T03: '#E4572E', T04: '#4559C9', T05: '#1F8A5B', T06: '#C07A10' };
export function Avatar({ id, size }: { id: string; size?: number }) {
  const n = ownerName(id); const ini = n.split(' ').map(w => w[0]).join('').slice(0, 2);
  return <span className="avatar" title={n} style={{ background: OWNER_COLOR[id] || '#6E685E', ...(size ? { width: size, height: size, fontSize: size * 0.36 } : {}) }}>{ini}</span>;
}
export function Badge({ b, title }: { b: string; title?: string }) { return <span className={`badge b-${b.split(' ')[0]}`} title={title}>{b}</span>; }
export async function api(path: string, opts?: { method?: string; body?: any }) {
  const r = await fetch(path, { method: opts?.method || 'GET', headers: { 'Content-Type': 'application/json' }, body: opts?.body ? JSON.stringify(opts.body) : undefined, cache: 'no-store' });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`); return j;
}

const ICON: Record<string, string> = { high: '▲', medium: '■', low: '▼', todo: '○', doing: '→', done: '✓', active: '●', paused: '❚❚', stopped: '■' };
export function PillDropdown({ value, options, onChange }: { value: string; options: string[]; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false); const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); }; document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h); }, []);
  return <div className="pill-dd" ref={ref}>
    <button className={`pill ${value}`} onClick={() => setOpen(o => !o)} aria-haspopup="listbox">{ICON[value] || ''} {cap(value)} <span className="car">▾</span></button>
    {open && <div className="menu" role="listbox">{options.map(o => <button key={o} onClick={() => { setOpen(false); if (o !== value) onChange(o); }}><span className={`pill ${o}`} style={{ cursor: 'pointer' }}>{ICON[o] || ''} {cap(o)}</span>{o === value ? <span className="faint">✓</span> : null}</button>)}</div>}
  </div>;
}
export const cap = (s: string) => s ? s[0].toUpperCase() + s.slice(1) : s;

export function ConfirmDelete({ onConfirm, label = 'Delete' }: { onConfirm: () => void; label?: string }) {
  const [ask, setAsk] = useState(false);
  if (!ask) return <button className="icon-btn danger" title={label} aria-label={label} onClick={() => setAsk(true)}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></svg></button>;
  return <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}><span className="muted" style={{ fontSize: 11.5 }}>Sure?</span><button className="btn sm" style={{ color: 'var(--brick)' }} onClick={() => { setAsk(false); onConfirm(); }}>Yes</button><button className="btn sm ghost" onClick={() => setAsk(false)}>No</button></span>;
}

// minimal markdown with KPI chips: **bold**, *italic*, lists, tables (| a | b |), ₹ amounts and % highlighted
function chips(s: string, key: number) {
  const parts = s.split(/(₹[\d,]+(?:\.\d+)?(?:L|k)?|[+−-]?\d[\d,]*(?:\.\d+)?%)/g);
  return <React.Fragment key={key}>{parts.map((p, i) => i % 2 ? <span key={i} className="kchip">{p}</span> : p)}</React.Fragment>;
}
function inline(s: string, k: number) {
  return <React.Fragment key={k}>{s.split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g).map((p, i) => p.startsWith('**') ? <b key={i}>{chips(p.slice(2, -2), i)}</b> : p.startsWith('*') && p.length > 2 ? <i key={i}>{chips(p.slice(1, -1), i)}</i> : chips(p, i))}</React.Fragment>;
}
export function Md({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/);
  return <>{blocks.map((b, i) => {
    const lines = b.split('\n').filter(l => l.trim() !== '');
    if (lines.length > 1 && lines.every(l => l.trim().startsWith('|'))) {
      const rows = lines.filter(l => !/^\s*\|\s*:?-{2,}/.test(l)).map(l => l.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim()));
      return <table key={i} className="t tight" style={{ fontSize: 12, margin: '6px 0' }}><thead><tr>{rows[0].map((c, j) => <th key={j}>{c}</th>)}</tr></thead><tbody>{rows.slice(1).map((r, j) => <tr key={j}>{r.map((c, k) => <td key={k}>{inline(c, k)}</td>)}</tr>)}</tbody></table>;
    }
    const isLi = (l: string) => /^\s*([-•*]|\d+\.)\s/.test(l); const strip = (l: string) => l.replace(/^\s*([-•*]|\d+\.)\s/, '');
    const head = lines.filter(l => !isLi(l)), list = lines.filter(isLi);
    return <div key={i}>{head.map((h, j) => <p key={j}>{inline(h.replace(/^#+\s*/, ''), j)}</p>)}{list.length ? <ul>{list.map((l, j) => <li key={j}>{inline(strip(l), j)}</li>)}</ul> : null}</div>;
  })}</>;
}
