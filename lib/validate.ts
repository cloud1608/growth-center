// Input validation shared by API routes. Every write is whitelisted field-by-field (no mass assignment).
import { OWNERS, FEST } from './workspace';

export class BadRequest extends Error { status = 400; }
export const fail = (m: string): never => { throw new BadRequest(m); };

export async function body(req: Request): Promise<any> {
  const len = Number(req.headers.get('content-length') || 0);
  if (len > 200_000) fail('Request body too large');
  try { const b = await req.json(); if (!b || typeof b !== 'object' || Array.isArray(b)) fail('JSON object body required'); return b; }
  catch (e) { if (e instanceof BadRequest) throw e; return fail('Invalid JSON body'); }
}

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export function isDate(s: any) { return typeof s === 'string' && DATE_RE.test(s) && !isNaN(Date.parse(s + 'T00:00:00Z')); }
export function date(s: any, fallback: string, min?: string, max?: string) {
  if (s == null || s === '') return fallback;
  if (!isDate(s)) fail('date must be YYYY-MM-DD');
  if (min && s < min) return min; if (max && s > max) return max; return s as string;
}
export function str(v: any, name: string, max: number, required = false) {
  if (v == null || v === '') { if (required) fail(`${name} is required`); return ''; }
  if (typeof v !== 'string' && typeof v !== 'number') fail(`${name} must be text`);
  const s = String(v).trim(); if (required && !s) fail(`${name} is required`);
  if (s.length > max) fail(`${name} must be at most ${max} characters`); return s;
}
export function numIn(v: any, name: string, min: number, max: number, dflt?: number) {
  if ((v == null || v === '') && dflt != null) return dflt;
  const n = Number(v); if (!Number.isFinite(n)) fail(`${name} must be a number`);
  if (n < min || n > max) fail(`${name} must be between ${min.toLocaleString('en-IN')} and ${max.toLocaleString('en-IN')}`); return n;
}
export function oneOf<T extends string>(v: any, name: string, opts: readonly T[], dflt: T): T {
  if (v == null || v === '') return dflt; if (!opts.includes(v)) fail(`${name} must be one of ${opts.join(', ')}`); return v;
}
export function owner(v: any) { if (!OWNERS.some(o => o.id === v)) fail('owner_id must be one of ' + OWNERS.map(o => o.id).join(', ')); return v as string; }
export const CAMPAIGN_ID_RE = /^[A-Za-z0-9_-]{1,12}$/;
export const WS_RANGE = { min: FEST.campaignStart, max: FEST.campaignEnd };

// Very small per-IP sliding-window limiter (per server instance) to protect the Gemini quota.
const hits = new Map<string, number[]>();
export function rateLimit(req: Request, limit = 20, windowMs = 60_000) {
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'local';
  const now = Date.now(); const arr = (hits.get(ip) || []).filter(t => now - t < windowMs);
  if (arr.length >= limit) { const e = new BadRequest('Too many requests, please wait a minute.'); (e as any).status = 429; throw e; }
  arr.push(now); hits.set(ip, arr); if (hits.size > 5000) hits.clear();
}
