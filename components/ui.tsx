'use client';
import React, { useEffect, useRef, useState } from 'react';

// ---------- Icons (lucide-style strokes, inlined so there is no icon dependency) ----------
const P: Record<string, React.ReactNode> = {
  grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /></>,
  target: <><circle cx="12" cy="12" r="10" /><circle cx="12" cy="12" r="6" /><circle cx="12" cy="12" r="2" /></>,
  bars: <><path d="M3 3v18h18" /><path d="M18 17V9" /><path d="M13 17V5" /><path d="M8 17v-3" /></>,
  sliders: <><path d="M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4" /></>,
  megaphone: <><path d="m3 11 18-5v12L3 14v-3z" /><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" /></>,
  check: <><path d="m9 11 3 3L22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></>,
  database: <><ellipse cx="12" cy="5" rx="9" ry="3" /><path d="M3 5v14a9 3 0 0 0 18 0V5" /><path d="M3 12a9 3 0 0 0 18 0" /></>,
  sparkles: <><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" /><path d="M19 15l.7 2.3L22 18l-2.3.7L19 21l-.7-2.3L16 18l2.3-.7z" /></>,
  search: <><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></>,
  calendar: <><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></>,
  x: <path d="M18 6 6 18M6 6l12 12" />,
  plus: <path d="M12 5v14M5 12h14" />,
  up: <path d="M7 17 17 7M7 7h10v10" />,
  down: <path d="M7 7l10 10M17 7v10H7" />,
  zap: <path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z" />,
  alert: <><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><path d="M12 9v4M12 17h.01" /></>,
  refresh: <><path d="M3 12a9 9 0 0 1 15-6.7L21 8" /><path d="M21 3v5h-5" /><path d="M21 12a9 9 0 0 1-15 6.7L3 16" /><path d="M3 21v-5h5" /></>,
  send: <><path d="m22 2-7 20-4-9-9-4z" /><path d="M22 2 11 13" /></>,
  users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" /></>,
  rupee: <><path d="M6 3h12M6 8h12M6 13l8.5 8M6 13h3" /><path d="M9 13c6.7 0 6.7-10 0-10" /></>,
  clock: <><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></>,
  flag: <><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" /><path d="M4 22v-7" /></>,
  chevron: <path d="m9 18 6-6-6-6" />,
  chevronDown: <path d="m6 9 6 6 6-6" />,
  copy: <><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></>,
  key: <><circle cx="7.5" cy="15.5" r="5.5" /><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3" /></>,
  trend: <><path d="m22 7-8.5 8.5-5-5L2 17" /><path d="M16 7h6v6" /></>,
  trash: <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />,
  edit: <path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />,
  play: <path d="m6 3 14 9-14 9z" />,
  message: <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  arrowRight: <path d="M5 12h14M12 5l7 7-7 7" />,
  layers: <><path d="m12 2 10 5-10 5L2 7z" /><path d="m2 17 10 5 10-5M2 12l10 5 10-5" /></>,
  ticket: <><path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" /><path d="M13 5v2M13 17v2M13 11v2" /></>,
  command: <path d="M15 6v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3" />,
};
export function Icon({ name, size = 16, className, style }: { name: string; size?: number; className?: string; style?: React.CSSProperties }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" className={className} style={{ flex: 'none', ...style }} aria-hidden>{P[name] || null}</svg>;
}

// ---------- Animated number ----------
export function useCountUp(value: number, ms = 700) {
  const [v, setV] = useState(value); const from = useRef(value); const raf = useRef(0);
  useEffect(() => {
    const start = performance.now(); const a = from.current; const b = value;
    if (a === b) return;
    const tick = (t: number) => { const k = Math.min(1, (t - start) / ms); const e = 1 - Math.pow(1 - k, 3); setV(a + (b - a) * e); if (k < 1) raf.current = requestAnimationFrame(tick); else from.current = b; };
    cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf.current); from.current = b; };
  }, [value, ms]);
  return v;
}
export function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const v = useCountUp(value || 0); return <>{format(v)}</>;
}

// ---------- Sparkline ----------
export function Spark({ data, color = 'var(--accent)', height = 34, fill = true }: { data: number[]; color?: string; height?: number; fill?: boolean }) {
  if (!data.length) return null;
  const w = 120, h = height, max = Math.max(...data), min = Math.min(...data, 0), span = max - min || 1;
  const pts = data.map((d, i) => [i / Math.max(1, data.length - 1) * w, h - 3 - (d - min) / span * (h - 6)]);
  const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  const id = 'sg' + Math.abs(data.reduce((a, b) => a * 31 + b, 7) % 1e9).toString(36);
  return <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" style={{ width: '100%', height, display: 'block' }} aria-hidden>
    <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".22" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
    {fill && <path d={line + ` L${w} ${h} L0 ${h} Z`} fill={`url(#${id})`} />}
    <path d={line} fill="none" stroke={color} strokeWidth={1.6} vectorEffect="non-scaling-stroke" />
    <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r={2.4} fill={color} />
  </svg>;
}

// ---------- Ring gauge (base inner, stretch outer) ----------
export function Ring({ value, base, stretch, size = 148 }: { value: number; base: number; stretch?: number | null; size?: number }) {
  const anim = useCountUp(value, 900);
  const r1 = size / 2 - 10, r2 = size / 2 - 24; const c1 = 2 * Math.PI * r1, c2 = 2 * Math.PI * r2;
  const pb = Math.min(1, anim / base), ps = stretch ? Math.min(1, anim / stretch) : 0;
  return <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="ring" aria-label={`${Math.round(pb * 100)}% of base target`}>
    <defs><linearGradient id="ringg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FFB86B" /><stop offset="1" stopColor="#FF5A36" /></linearGradient></defs>
    {stretch ? <><circle cx={size / 2} cy={size / 2} r={r1} fill="none" stroke="rgba(255,255,255,.08)" strokeWidth={7} />
      <circle cx={size / 2} cy={size / 2} r={r1} fill="none" stroke="#8FD3A8" strokeWidth={7} strokeLinecap="round" strokeDasharray={`${c1 * ps} ${c1}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} /></> : null}
    <circle cx={size / 2} cy={size / 2} r={r2} fill="none" stroke="rgba(255,255,255,.08)" strokeWidth={11} />
    <circle cx={size / 2} cy={size / 2} r={r2} fill="none" stroke="url(#ringg)" strokeWidth={11} strokeLinecap="round" strokeDasharray={`${c2 * pb} ${c2}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
    <text x="50%" y="47%" textAnchor="middle" fill="#fff" style={{ font: '600 26px var(--serif)' }}>{Math.round(pb * 100)}%</text>
    <text x="50%" y="62%" textAnchor="middle" fill="rgba(255,255,255,.6)" style={{ font: '600 9.5px var(--sans)', letterSpacing: '.12em' }}>OF BASE</text>
  </svg>;
}

// ---------- Threshold gauge: stop zone / change zone / scale zone with a marker ----------
export function ThresholdBar({ value, scale, stop, better, fmt }: { value: number | null; scale: number; stop: number; better: 'higher' | 'lower'; fmt: (n: number) => string }) {
  const lo = Math.min(scale, stop), hi = Math.max(scale, stop);
  const min = Math.max(0, lo - (hi - lo) * 0.9), max = hi + (hi - lo) * 0.9;
  const vv = value == null ? null : Math.max(min, Math.min(max, value));
  const pos = (x: number) => ((x - min) / (max - min)) * 100;
  const left = better === 'higher' ? 'stop' : 'scale', right = better === 'higher' ? 'scale' : 'stop';
  return <div className="tbar">
    <div className="tbar-track">
      <div className={`z z-${left}`} style={{ left: 0, width: pos(lo) + '%' }} />
      <div className="z z-change" style={{ left: pos(lo) + '%', width: pos(hi) - pos(lo) + '%' }} />
      <div className={`z z-${right}`} style={{ left: pos(hi) + '%', right: 0 }} />
      {vv != null && <div className="tbar-mark" style={{ left: pos(vv) + '%' }}><span>{fmt(value!)}</span></div>}
    </div>
    <div className="tbar-ticks"><span style={{ left: pos(lo) + '%' }}>{fmt(lo)}</span><span style={{ left: pos(hi) + '%' }}>{fmt(hi)}</span></div>
  </div>;
}

export function Delta({ value, format = (n: number) => Math.round(Math.abs(n)).toLocaleString('en-IN'), invert = false, suffix = '' }: { value: number | null | undefined; format?: (n: number) => string; invert?: boolean; suffix?: string }) {
  if (value == null || isNaN(value) || Math.round(value) === 0) return <span className="delta flat">±0{suffix}</span>;
  const good = invert ? value < 0 : value > 0;
  return <span className={`delta ${good ? 'up' : 'dn'}`}><Icon name={value > 0 ? 'up' : 'down'} size={11} />{format(value)}{suffix}</span>;
}
