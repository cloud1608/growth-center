import { safe } from '../../../lib/api'; import { RAW } from '../../../lib/benchmark'; import { fail } from '../../../lib/validate';
export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  return safe(async () => {
    const u = new URL(req.url); const t = u.searchParams.get('table') || 'campaigns'; const q = (u.searchParams.get('q') || '').toLowerCase().slice(0, 100);
    const page = Math.max(0, Math.min(10_000, Math.floor(Number(u.searchParams.get('page')) || 0)));
    if (!Object.prototype.hasOwnProperty.call(RAW, t)) fail('unknown table');
    const rows: any[] = (RAW as any)[t]; if (!Array.isArray(rows)) fail('unknown table');
    const f = q ? rows.filter(r => JSON.stringify(r).toLowerCase().includes(q)) : rows;
    return { table: t, total: rows.length, matched: f.length, page, rows: f.slice(page * 50, page * 50 + 50) };
  });
}
