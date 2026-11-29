# Growth Center — Mumbai Inter-College Fest 2027

**RISA Labs Growth APM Assignment · Challenge A (Attendee Growth) · Ansh Goyal**

This is a working command center for running the fest's attendee-growth campaign. It has three parts:

- **Measure & Diagnose:** funnel, targets vs actuals, end-of-campaign projection, Scale / Watch / Fix / Stop badges and bottleneck callouts.
- **Decide & Execute:** a budget reallocation simulator, plus create/edit/delete for campaigns, daily metrics and tasks, all saved to a database.
- **AI Growth Analyst:** a Gemini assistant that answers only by calling deterministic tools over the live data, cites its source, drafts tasks that are saved only after you confirm them, and refuses questions the data can't support.

---

## 1. Problem, city and strategy (summary of the 3-slide deck)

| | |
|---|---|
| **City** | Mumbai: ~7 lakh students in one university system (~800 colleges); 6–9M daily rail riders; colleges cluster on 3 rail corridors |
| **Host** | A ~550-acre residential engineering campus in the eastern suburbs (generic; based on IIT Bombay's profile). 3 days, 26–28 Feb 2027. Free day entry plus 2 ticketed headline nights at ₹299 |
| **Target** | **Base 14,988 / stretch 19,936 unique verified attendees** (footfall 23,981 / 33,892) |
| **Budget** | ₹12.4L / ₹15.05L marketing cash, i.e. ₹83 / ₹75 per verified attendee (benchmark fest: ₹133.7) |
| **Bets** | College Cup scan league, Squad Unlock referrals and two headline nights **(double down)** · pay-per-scan for creators and ambassadors **(pilot)** · sponsor in-kind media **(deprioritise)** |

### How the base target is built

| Source of attendees | Base | Stretch | Sourced (●) vs assumed (○) |
|---|---:|---:|---|
| Benchmark channels, re-weighted | 5,579 | 6,178 | ● cost per confirmed from the benchmark; ○ cost rises 27% each time spend doubles (elasticity 0.35) |
| Show-up lift | 169 | 354 | ● channel show-up rates; ○ close 30% / 60% of each channel's gap to the best channel (91.7%) |
| College Cup groups | 4,402 | 6,602 | ○ 150 / 200 colleges × 40 / 45 students, minus 20% overlap; ● 91.7% partner-channel show-up |
| Headline-night buyers | 2,625 | 3,150 | ○ 7,500 / 9,000 tickets × 35% who wouldn't otherwise come |
| Sponsor in-kind media | 851 | 1,358 | ○ ₹3L / ₹5L of media, counted at Paid Social economics |
| On-spot gate registrations | 1,363 | 2,294 | ○ 10% / 13% of other attendees (benchmark walk-ins: 6.5%) |

**Sensitivity of the base total:**

| Assumption | Range | Base total |
|---|---|---|
| Cost elasticity | 0.5 → 0.2 | 13,361 → 17,201 |
| Colleges sending groups | 100 → 200 | 13,374 → 16,602 |
| Headline-night incremental share | 20% → 50% | 13,751 → 16,226 |
| Sponsor media | ₹0 → ₹6L | 14,052 → 15,521 |

**Prioritisation:** each bet is scored 1–5 on impact (30%), confidence (20%), cost efficiency (20%), speed to an early signal (15%) and low risk (15%). Scores: College Cup 4.00 · Squad Unlock 3.65 · pay-per-scan 3.35 · headline nights 3.15 · sponsor reach 2.15.

**Reconciliation:** the bets add up exactly to the base target: 1,925 baseline + 10,800 from bets + 731 non-bet channels + 169 show-up operations + 1,363 gate registrations = **14,988**.

## 2. Data hygiene: every trap handled (`lib/benchmark.ts`)

The original `Attendee Dataset.xlsx` is exported verbatim to `data/benchmark/*.json`. All cleaning happens at request time, so it's auditable.

| Trap | Handling | Verified result |
|---|---|---|
| Duplicate import retries | Dedupe on `activity_id`, `history_id`, `event_id`, `interaction_id` | daily marketing 483→481 (AD-C01-0228, AD-C03-0213); registration history 5,911→5,907; check-ins 3,390→3,370 |
| Duplicate display names | Every join and distinct count uses `person_id` / `campaign_id` / `registration_id` / `owner_id` | 3 shared names across different people are harmless |
| Non-external records and bad scans | Count only `person_type=external` AND `result=admitted` AND `verification=verified`, distinct person; re-entries count once | **2,050** verified attendees (1,925 from campaigns + 125 walk-ins) |
| Point-in-time snapshots | Snapshot = end of day IST; target = latest `effective_at` ≤ date; status = latest history version ≤ date; check-ins and spend ≤ date | On 2025-03-01: target 1,800 / ₹2,40,000 and 0 check-ins |
| Net spend and credits | Spend is summed with credits on their posting date | ₹2,74,000 total; ₹2,76,500 on 11 Apr (the 16 and 18 Apr credits are excluded) |
| Anonymous vs identified counts | Impressions and sessions are shown as hatched "anonymous" rows and never added to people counts | Visible in the funnel |
| No future leakage in projections | A benchmark projection uses only data ≤ the snapshot (14-day run-rate plus an *assumed* 75% show-up) | The realised 77% is never used before the event |

## 3. The 2027 workspace and the projection engine (`lib/workspace.ts`, `lib/snapshot.ts`)

- **Seed data:** the campaign rows (W01–W10, matching the bets), daily metrics from 7 Dec 2026 to 24 Jan 2027 and 4 tasks are **simulated deterministically** from the plan, with per-campaign performance multipliers. That gives the "Week 7" story: Creators failing, Squad Unlock scaling, Paid Social opt-out fatigue.
- **Everything else is computed:** all KPIs are recalculated from the stored rows, so every edit changes the numbers.
- **Projection, per campaign:**
  1. Confirmed so far ÷ the benchmark's registration-pacing share at this many days before the event. (This is a prior from past data, so it doesn't leak.)
  2. Remaining volume × (remaining budget ÷ the spend implied by current pace)^0.65.
  3. × show-up, which is the planned rate × (engaged-share ÷ 55%)^0.3. The engagement signal comes from the benchmark: brochure downloaders showed up at 82.4% vs 70.6%.
  4. Headline tickets: 7-day run-rate, capped at 7,500, × 35%.
  5. Plus 10% gate registrations.
- **Badges:** projected cost per verified attendee is compared with each campaign's **own plan** (budget ÷ (plan confirmed × planned show-up)). Scale ≤ 0.8×, Watch ≤ 1.2×, Fix ≤ 2×, Stop > 2×. Opt-out > 5% or engaged-share < 40% forces Fix. There are also bet-specific rules: Squad K-factor < 0.20 means Stop; headline presale ≥ 60% of the first 1,000 tickets means Scale.

## 4. AI Copilot architecture (`lib/copilot/*`)

- **Gemini function calling** (`gemini-2.5-flash`). The system prompt forbids answering from memory. Tools:
  - `get_snapshot`, `get_channel_table`
  - `query_metric` (24 benchmark metrics and 17 workspace metrics, by campaign, owner, channel, week or date)
  - `ratio_by`, for unfamiliar calculations such as reconfirmation rate by owner or opt-outs per identified lead
  - `simulate_reallocation`
  - `list_tasks`
  - `propose_task`, which returns a **draft only**
  - `check_data_availability`, which knows every field in the field guide and a list of concepts the data doesn't hold (stream, age, gender, college, revenue, weather, competitors, creative/video metrics, NPS, location)
  - `get_data_hygiene`
- **Insight → action:** a draft task appears as an editable card. Nothing is written until **Confirm & save**, which calls `/api/tasks`. The task then shows in the Task Manager and survives a page reload.
- **Built-in analyst fallback:** if `GEMINI_API_KEY` is missing or fails, a deterministic intent router answers from the same tools, carries "that channel" across follow-ups, and labels itself as the fallback.
- **Live context:** every request reloads state from the database, so edits show up in the very next answer.

### UI & interaction design
- **Layout:** a compact 60px top bar with a dataset pill switch, snapshot date, "Acting as", a database status dot and the Analyst toggle. The info strip below it can be dismissed. One-click milestone jumps (Launch, Revised targets, Event Day…) make it easy to test point-in-time views.
- **Feedback:** every edit, reallocation or task change shows a toast with the change in projected attendees, and briefly highlights any KPI that moved.
- **Ask Analyst:** buttons on bottlenecks, flagged channels, funnel stages and the simulator open the Analyst with a targeted question already asked.
- **Funnel and charts:** the funnel shows drop-off and target-gap tooltips; click a stage to see it by campaign. Channel rows and bars open a focus panel with related tasks.
- **Simulator:** preset scenarios, a live slider, current-vs-projected cards, and one-click **Apply to workspace** or **Create reallocation task**.
- **Tasks:** search, filter pills, List/Board toggle, colour-coded priority and status pill menus with instant updates, campaign chips that filter, a slide-over editor and delete with confirmation.
- **Analyst panel:** a 2×2 grid of demo prompts that collapses to a chip strip once you start chatting. Answers highlight key numbers and have a collapsible "Sources & tools" footer. Task proposals are editable cards with Confirm/Dismiss and a "Saved ✓ → View in Tasks" state. An engine status pill opens a modal where you can paste a Gemini key and see the list of deterministic tools.

## 5. Stress test (`npm test` with the server running)

```
PASS  1 Dedup: daily_marketing 483→481  — AD-C01-0228,AD-C03-0213
PASS  2 Dedup: registration_history 5911→5907, check-ins 3390→3370
PASS  3 Verified external attendees = 2,050 (125 walk-ins)
PASS  4 Net spend = ₹2,74,000
PASS  5 Point-in-time 2025-03-01: Jan-15 target 1,800/₹2,40,000 and zero check-ins
PASS  6 Pre-event spend excludes post-event credits (₹2,76,500 on Apr 11)
PASS  7 Live mutation: +₹1L to W05 raises projection and Copilot quotes new number
PASS  8 Unfamiliar calc: reconfirm/cancel by owner + opt-out per lead
PASS  9 Insight→action: draft only until confirmed, then persists
PASS  10 Uncertainty: refuses missing fields (stream, watch time)
10/10 passed
```

These results come from the built-in analyst path. Re-run them after adding your Gemini key: `FALLBACK=` is empty by default, so the run uses Gemini when the key is set.

## 6. Run it

**Locally (no accounts needed):**

```bash
npm install
npm run dev        # open http://localhost:3000
```

Without environment variables, edits are saved to `.data/workspace.json` and the Copilot uses the built-in analyst. To use Gemini locally, put `GEMINI_API_KEY=...` in `.env.local`.

**Live (Vercel + Supabase + Gemini):**

1. In Supabase → **SQL Editor**, paste `supabase/schema.sql` and click **Run**. The app seeds itself on first load.
2. Push this folder to a GitHub repo. In Vercel, click **Add New → Project**, import the repo and accept the defaults (Next.js).
3. In Vercel → **Settings → Environment Variables**, add `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (from Supabase → Project Settings → API) and `GEMINI_API_KEY` (from Google AI Studio). Then click **Redeploy**.
4. The header badge should read **DB: Supabase** and the Copilot should say **Gemini + tools**.

## 7. Tools, plans and what was reused, modified or verified

- **Stack and plans:** Next.js 14, React 18, Recharts, supabase-js, Supabase free tier, Vercel Hobby, Google AI Studio free tier. Fonts are self-hosted with @fontsource (Fraunces, IBM Plex Sans, JetBrains Mono).
- **Built with Claude (Cowork).** All engine, UI and copilot code was written for this project; no templates were used.
- **Verified:** every benchmark headline figure was recomputed independently in pandas and matches the app (see §2). The deck numbers come from `scripts/check.ts` and the planning model.

## 8. Known limitations (honest)

- **The 2027 workspace data is simulated.** Its numbers show how the engine works; they are not real campaign results.
- **No logins.** The "Acting as" picker is a convenience. Writes go through server routes using the Supabase service-role key, and the tables are locked down with row-level security.
- **Fragile assumptions:** elasticity 0.35, 35% headline incremental share and the 10% gate-registration rate are assumptions. The deck shows their sensitivity, and the Copilot labels them as assumptions.
- **The benchmark is read-only by design,** so it stays intact for evaluators. Edits only happen in the workspace.
- **Fallback limits:** the built-in analyst covers the core workflows and common metric/ratio questions. Truly open-ended questions need the Gemini key.
- **Gemini wasn't tested live from the build environment,** because its network blocks the Gemini endpoint. The request format follows the v1beta function-calling spec, and the fallback covers any failure.
