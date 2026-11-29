import { safe } from '../../../lib/api'; import { body, fail, rateLimit } from '../../../lib/validate'; import { GEMINI_MODELS } from '../../../lib/copilot/engine';
export const dynamic = 'force-dynamic';
// Verify a Gemini key with a tiny request. GET reports whether a server key is configured (never the key itself).
export async function GET() { return safe(async () => ({ serverKey: !!process.env.GEMINI_API_KEY, models: GEMINI_MODELS })); }
export async function POST(req: Request) {
  return safe(async () => {
    rateLimit(req, 10);
    const b = await body(req); const key = typeof b.key === 'string' && b.key.trim() ? b.key.trim() : (b.useServer ? process.env.GEMINI_API_KEY : '');
    if (!key) fail(b.useServer ? 'No GEMINI_API_KEY is set on the server' : 'Paste a key first');
    if (!/^[A-Za-z0-9._\-]{20,120}$/.test(key!)) fail('That does not look like a Gemini API key (they usually start with "AIza").');
    let last = '';
    for (const model of GEMINI_MODELS) {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key! }, body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'Reply with OK' }] }], }), signal: AbortSignal.timeout(15000) }).catch((e: any) => ({ ok: false, status: 0, text: async () => String(e.message) } as any));
      if (r.ok) return { ok: true, model };
      if (r.status === 503) { await new Promise(res => setTimeout(res, 1200)); const r2 = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key! }, body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'Reply with OK' }] }] }), signal: AbortSignal.timeout(20000) }).catch(() => null); if (r2?.ok) return { ok: true, model }; }
      const t = (await r.text()).slice(0, 300); last = `${model}: HTTP ${r.status}`;
      if (r.status === 400 || r.status === 401 || r.status === 403) { if (/API key|API_KEY|PERMISSION/i.test(t)) fail('Google rejected this key. Check it was copied fully from aistudio.google.com/apikey.'); }
      if (r.status === 0 && /timeout|abort/i.test(t)) { last = `${model}: timed out`; continue; }
      if (r.status === 0) fail('Could not reach Google (network): ' + t.slice(0, 100));
    }
    fail('Key accepted format-wise, but every model failed (' + last + '). The free tier may be rate-limited: try again in a minute.');
  });
}
