import { safe } from '../../../lib/api'; import { loadState, STORE_KIND } from '../../../lib/store';
export const dynamic = 'force-dynamic';
export async function GET() { return safe(async () => ({ state: await loadState(), store: STORE_KIND, gemini: !!process.env.GEMINI_API_KEY })); }
