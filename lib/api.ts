import { NextResponse } from 'next/server';
export const ok = (d: any) => NextResponse.json(d, { headers: { 'Cache-Control': 'no-store' } });
export const bad = (msg: string, code = 400) => NextResponse.json({ error: msg }, { status: code, headers: { 'Cache-Control': 'no-store' } });
// Validation errors (status 400/429) are shown to the user; anything else is logged and returned generically,
// so stack details or database internals never reach the browser.
export async function safe(fn: () => Promise<any>) {
  try { return ok(await fn()); }
  catch (e: any) {
    if (e && typeof e.status === 'number' && e.status < 500) return bad(String(e.message).slice(0, 300), e.status);
    console.error('[api]', e);
    const m = String(e?.message || e);
    return bad(/supabase|schema/i.test(m) ? m.slice(0, 200) : 'Server error: ' + m.slice(0, 160), 500);
  }
}
