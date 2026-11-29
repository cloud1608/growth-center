import { safe } from '../../../lib/api'; import { resetWorkspace } from '../../../lib/store'; import { body, fail } from '../../../lib/validate';
export const dynamic = 'force-dynamic';
// Destructive: requires an explicit {confirm:"RESET"} body so a stray POST (or link) can't wipe the workspace.
export async function POST(req: Request) { return safe(async () => { const b = await body(req).catch(() => ({})); if ((b as any).confirm !== 'RESET') fail('Send {"confirm":"RESET"} to reset the workspace'); await resetWorkspace(); return { reset: true }; }); }
