import { safe } from '../../../lib/api'; import { loadState } from '../../../lib/store'; import { askGemini, fallbackAnswer } from '../../../lib/copilot/engine';
import { asOfDate, FEST } from '../../../lib/workspace';
import { body, date, fail, rateLimit, WS_RANGE } from '../../../lib/validate';
export const dynamic = 'force-dynamic'; export const maxDuration = 60;
const KEY_RE = /^[A-Za-z0-9._\-]{20,120}$/;
export async function POST(req: Request) {
  return safe(async () => {
    rateLimit(req, 20);
    const b = await body(req);
    if (typeof b.message !== 'string' || !b.message.trim()) fail('message required');
    const message = b.message.trim().slice(0, 1500);
    const mode = b.mode === 'benchmark' ? 'benchmark' : 'workspace';
    const state = await loadState();
    const ctx = { mode, benchDate: date(b.benchDate, '2025-04-20', '2025-01-01', '2025-04-30'), wsDate: asOfDate(state, date(b.wsDate, '2027-01-24', WS_RANGE.min, FEST.end)), state } as any;
    ctx.date = mode === 'benchmark' ? ctx.benchDate : ctx.wsDate;
    const history = (Array.isArray(b.history) ? b.history : []).slice(-10)
      .filter((m: any) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string')
      .map((m: any) => ({ role: m.role, text: m.text.slice(0, 4000) }));
    const memory = b.memory && typeof b.memory === 'object' && !Array.isArray(b.memory) ? b.memory : {};
    const userKey = typeof b.geminiKey === 'string' ? b.geminiKey.trim() : '';
    if (userKey && !KEY_RE.test(userKey)) fail('That Gemini key looks malformed. Re-paste it in the engine settings.');
    const key = userKey || process.env.GEMINI_API_KEY;
    if (key && !b.forceFallback) {
      try { return { ...(await askGemini(history, message, ctx, key)), keySource: userKey ? 'browser' : 'server' }; }
      catch (e: any) { const r = fallbackAnswer(history, message, ctx, memory); r.notice = `Gemini unavailable (${String(e.message).replace(/key=[^&\s]+/g, 'key=***').slice(0, 140)}). The built-in analyst answered instead.`; return r; }
    }
    return fallbackAnswer(history, message, ctx, memory);
  });
}
