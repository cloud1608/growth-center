// Projected values for dates after the newest stored row. Nothing here is written to the store.
// Confirmations follow the benchmark registration-pacing curve from "today's" actuals to each campaign's end-of-campaign
// projection; spend and ticket sales are spread evenly over the remaining campaign days.
import { FEST, ASSUMPTIONS, workspaceCore, curveAt, daysToEvent } from './workspace';

type Core = ReturnType<typeof workspaceCore>;
const dayDiff = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
export const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);

export function shares(lastData: string, date: string) {
  const d = date > FEST.campaignEnd ? FEST.campaignEnd : date;
  const time = Math.max(0, Math.min(1, dayDiff(lastData, d) / Math.max(1, dayDiff(lastData, FEST.campaignEnd))));
  const at = (x: string) => curveAt(Math.max(0, daysToEvent(x) - 1));
  const from = at(lastData);
  const pace = d >= FEST.campaignEnd ? 1 : from < 1 ? Math.max(0, Math.min(1, (at(d) - from) / (1 - from))) : 1;
  return { pace, time };
}

export function forecastCore(core: Core, lastData: string, date: string): Core {
  const { pace, time } = shares(lastData, date);
  const lerp = (a: number, b: number, k: number) => Math.round(a + (b - a) * k);
  // Attendees "secured by this date" = end-of-campaign forecast × share of final confirmations reached; equals the full forecast at the end.
  const secured = (end: number, now: number, final: number) => final > 0 ? Math.round(end * Math.min(1, now / final)) : end;
  const channels = core.channels.map(c => {
    const spend = lerp(c.spend, c.projectedSpend, time);
    if (c.kind === 'tickets') { const t = lerp(c.tickets, c.projectedConfirmed, time); return { ...c, spend, tickets: t, confirmed: t, projectedVerified: secured(c.projectedVerified, t, c.projectedConfirmed) }; }
    const confirmed = lerp(c.confirmed, c.projectedConfirmed, pace);
    const g = c.confirmed > 0 ? confirmed / c.confirmed : 1; // hold today's funnel rates constant
    const up = (n: number) => Math.round(n * g);
    return { ...c, spend, confirmed, projectedVerified: secured(c.projectedVerified, confirmed, c.projectedConfirmed), identified: up(c.identified), registered: up(c.registered), cancelled: up(c.cancelled), optOuts: up(c.optOuts), engaged: up(c.engaged), impressions: up(c.impressions), sessions: up(c.sessions) };
  });
  const sum = (k: 'spend' | 'impressions' | 'sessions' | 'identified' | 'registered' | 'optOuts' | 'tickets' | 'engaged') => channels.reduce((s, c) => s + (c[k] || 0), 0);
  const totals = { ...core.totals, spend: sum('spend'), impressions: sum('impressions'), sessions: sum('sessions'), identified: sum('identified'), registered: sum('registered'), optOuts: sum('optOuts'), tickets: sum('tickets'), engaged: sum('engaged'),
    confirmed: channels.filter(c => c.kind !== 'tickets').reduce((s, c) => s + c.confirmed, 0) };
  const attributed = channels.reduce((s, c) => s + c.projectedVerified, 0);
  const gate = Math.round(attributed * ASSUMPTIONS.gateRegistrationRate);
  return { ...core, channels, totals: { ...totals, projectedVerified: attributed + gate, projectedGateRegistrations: gate, projectedSpend: totals.spend } };
}
