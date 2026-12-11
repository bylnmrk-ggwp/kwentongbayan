# Page dashboard and niche suggestion: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every nightly report ends with a niche suggestion aimed at followers. The website gets a `/dashboard` built from hourly page snapshots, and the 9 PM report pops up on an open page.

**Architecture:**
- The worker reads the Facebook page every hour while it is idle, and in the report stage. It saves compact snapshots to `page_stats`.
- Claude's report JSON gains a `plan` that is saved to `reports.plan`.
- The website reads only Supabase. The dashboard math lives in `web/lib/dashboard.ts`, as pure tested functions.

**Tech stack:**
- Node ESM worker, tested with `node --test`.
- Next.js 16 (cacheComponents) with Tailwind; charts are inline SVG.
- Supabase Postgres with RLS.

**Spec:** `docs/superpowers/specs/2026-12-11-page-dashboard-design.md`

## Global constraints

- The Page token never leaves the PC. The website reads only `page_stats` and `reports`.
- No ids, tokens or personal paths go in code or docs (the repo is public).
- Copy on the website is in Taglish, like the rest of the studio.
- Thresholds:

| What | Value |
|---|---|
| Snapshot interval | 1 h |
| Rows keep `reels` for | 2 days |
| "Too many posts" | more than 3 reels in 24 h |
| Weak watch | under 30% watched |
| Weak hook | under 70% still watching at 3 s |
| Few comments | under 1 comment per 1,000 plays |
| Live pop-up check | every 2 min |
| plan `niche` | at most 120 characters |
| plan `why` | at most 400 characters |
| plan `followers` | at most 400 characters |

## Review focus

1. **A failed hourly read must not retry every 15 s.** The worker's idle loop ticks every 15 s, so the next try waits an hour. Covered by a test in task 2.
2. **Reels with very few plays must not be flagged.** A reel with 1 play and 3% watched is noise, so "weak watch" and "weak hook" need at least 50 plays. Covered by a test in task 3.
3. **Old reports have no `plan`.** They show their one-line niche as before. Covered in task 1 by rendering through the `plan == null` branch, checked with tsc.
4. **A reel with no retention graph, or one with fewer than 2 points,** gives no hook value and no crash. Covered by a test in task 3.
5. **The dashboard before any snapshot exists** shows a "no numbers yet" message instead of crashing. Handled in task 3's page, checked with the build.

---

### Task 1: Niche suggestion in the report

**Files:**
- Create: `supabase/migrations/20261211020000_page_dashboard.sql`. It adds `reports.plan jsonb` and the `page_stats` table that task 2 uses.
- Modify:
  - `worker/lib/report.mjs`: `validateReport`, `reportPrompt`
  - `worker/lib/stages.mjs`: `runReportStage` saves `plan`
  - `worker/test/report.test.mjs`
  - `worker/test/stages.test.mjs`
  - `web/lib/reel.ts`: `NichePlan` type, `Report.plan`
  - `web/components/ReportBody.tsx`
  - `web/app/(studio)/layout.tsx` and `reports/page.tsx`: select `plan`

**Interfaces:**
- Claude's JSON becomes `{summary, plan: {keep: {niche, why}, try: {niche, why}, avoid: {niche, why} | null, followers}, suggestions}`.
- `validateReport(obj) -> {niche: plan.keep.niche, plan, summary, suggestions}`
- Web exports:
  - `type NichePlan = { keep: Pick; try: Pick; avoid: Pick | null; followers: string }`, where `type Pick = { niche: string; why: string }`
  - `NicheSuggestion({ plan })` and `Suggestions({ report })` from `ReportBody.tsx`, which task 3 reuses.

- [ ] **Step 1. Tests.** In `report.test.mjs`:
  - `good()` returns a plan.
  - `validateReport` returns `niche === plan.keep.niche` and accepts `avoid: null`.
  - It throws `/plan.try/` for a missing try, `/plan.keep.niche/` for 121 characters, and `/plan.followers/` for 401 characters.
  - `reportPrompt` mentions "followers" and "Subukan".

  In `stages.test.mjs`, the saved report row has `plan` deep-equal to the written plan.
- [ ] **Step 2.** Run `cd worker && npm test`. Expected: FAIL.
- [ ] **Step 3. Implement.**
  - The prompt asks for keep / try / avoid / followers aimed at followers, says "try" is a niche not made yet inside Filipino stories (and that its "why" says so when it is a guess), and makes the JSON shape above.
  - The migration adds the column.
  - `ReportBody` order: date and followers, then (when there is no plan) the old Niche line, then the body, then `NicheSuggestion` (heading "Suggestion ko: magandang niche", rows Ituloy / Subukan / Iwasan muna / Para sa followers), then `Suggestions` ("Gawin bukas").
- [ ] **Step 4.** Run `npm test` in `worker` and `npx tsc --noEmit` in `web`. Expected: PASS.
- [ ] **Step 5.** Commit.

### Task 2: Hourly page snapshots

**Files:**
- Create:
  - `worker/lib/stats.mjs`
  - `worker/test/stats.test.mjs` (added to the npm test script)
- Modify:
  - `worker/lib/stages.mjs`: `tick` and `runReportStage`
  - `worker/lib/store.mjs`
  - `worker/test/fakes.mjs`
  - `worker/test/stages.test.mjs`
  - the migration from task 1 (the `page_stats` table)

**Interfaces:**
- `compactPage({page, reels}) -> {followers, plays, reels: ReelStat[]}`, where `ReelStat` is `{id, posted, title, seconds, link, plays, avg_ms, followers, reactions, comments, shares, retention: number[]}`. How each field is filled:

| Field | Source |
|---|---|
| `plays` | `blue_reels_play_count`, else `fb_reels_total_plays`, else null |
| `reactions` | sum of `post_video_likes_by_reaction_type`, else `likes` |
| `comments` | `comments`, else `social_actions.COMMENT` |
| `shares` | `social_actions.SHARE`, else 0 |
| `retention` | the graph's values in key order, rounded to 3 decimals |
| `title` | the caption's first line, at most 80 characters |
| top-level `plays` | sum of the non-null plays |

- `statsDue(now, savedAt, triedAt) -> boolean`: true when both are null or at least 1 h old.
- Store:
  - `latestStatsAt() -> string | null`
  - `saveStats(row)` inserts, then sets `reels = null` on rows older than 2 days.
- `tick` returns `'stats'` after a snapshot attempt and records `deps.statsTriedAt = now`.

- [ ] **Step 1. Tests.**
  - `compactPage` maps the real-shaped sample (from the field notes in the spec) to the exact numbers.
  - `statsDue` gives true for (null, null), false for 59 minutes, and true for 60 minutes.
  - Stages tests:
    - An idle tick with a page saves one snapshot and returns `'stats'`.
    - The next tick within the hour returns `'idle'`.
    - A failed `readPage` logs, saves nothing, and the next tick within the hour returns `'idle'`.
    - The report stage also saves a snapshot.
    - Reel jobs still come first.
- [ ] **Step 2.** Run `npm test`. Expected: FAIL.
- [ ] **Step 3. Implement.**
  - The report runs before stats when both are due.
  - The table has an identity `id`, `owner` defaulting to `auth.uid()`, `taken_at` defaulting to `now()`, `followers int`, `plays bigint`, `reels jsonb`, and an index on `(owner, taken_at desc)`.
  - RLS lets the owner select; insert, update and delete are revoked from anon and authenticated.
- [ ] **Step 4.** Run `npm test`. Expected: PASS.
- [ ] **Step 5.** Commit.

### Task 3: Dashboard page

**Files:**
- Create:
  - `web/lib/dashboard.ts`
  - `web/lib/dashboard.test.ts` (added to the web test script)
  - `web/app/(studio)/dashboard/page.tsx`
  - `web/components/LineChart.tsx`
  - `web/components/Retention.tsx`
- Modify: `web/app/(studio)/layout.tsx` (nav link "Dashboard")

**Interfaces:**
- `change(points: {at: string; value: number | null}[], now: number, hours: number) -> number | null`: the latest value minus the value at or before `now - hours`. Null when there is no earlier point.
- `watched(r) -> number | null`, which is `avg_ms / 1000 / seconds`.
- `holdAt(r, sec) -> number | null`, read from `retention` at index `round(sec / seconds * (len - 1))`. Null when there are fewer than 2 points.
- `fixes(reels, now) -> {kind: 'too_many' | 'watch' | 'hook' | 'comments'; text: string; reels: string[]}[]`. A reel needs at least 50 plays for "watch" and "hook".
- `perThousand(n, plays) -> number | null`

- [ ] **Step 1. Tests.**
  - `change`: no earlier point gives null; 24 → 30 over 24 h gives 6.
  - `watched`: 17913 ms on 39 s gives about 0.459.
  - `holdAt` on the 41-point sample at 3 s on 40 s gives 0.9995; one point gives null.
  - `fixes` flags 4 posts in 24 h, a 25%-watched reel with 60 plays (but not one with 10), a hook of 0.6 at 3 s, and 1 comment in 5,000 plays.
- [ ] **Step 2.** Run `cd web && npm test`. Expected: FAIL.
- [ ] **Step 3. Implement the page.**
  - Server-side, inside `<Suspense>`, it reads: `page_stats` (taken_at, followers, plays) for the last 90 days ascending, up to 2,500 rows; the latest row with `reels`; the newest row with `reels` taken at or before now − 24 h (for plays in the last 24 h); and the latest report without an error.
  - It shows the sections in the spec, with an empty state.
  - Charts are SVG lines with a hover `<title>` on the points.
- [ ] **Step 4.** Run `npm test`, `npx tsc --noEmit`, `npx eslint` and `npx next build`. Expected: all clean.
- [ ] **Step 5.** Commit.

### Task 4: Live pop-up

**Files:**
- Create: `web/components/ReportWatcher.tsx`
- Modify:
  - `web/app/actions.ts`: add `newestUnseenReport(): Promise<string | null>`
  - `web/app/(studio)/layout.tsx`: `NewReport` always renders `<ReportWatcher shown={id | null} />`, and `ReportModal` gets `key={report.id}`

- [ ] **Step 1. Implement.** Every 120,000 ms the watcher calls the action. When it returns an id different from `shown`, it calls `router.refresh()`.
- [ ] **Step 2.** Run `npx tsc --noEmit`, `eslint` and `next build`. Expected: clean.
- [ ] **Step 3.** Commit.

### Task 5: Ship

- [ ] Apply the migration with `supabase db push`, then check that `reports.plan` and `page_stats` exist.
- [ ] Open a PR, wait for the checks, and merge it (the owner asked for it to be done now). Check the Vercel deploy for that commit.
- [ ] When no reel is scripting, revising or rendering, restart the worker. Check that the log shows a snapshot within a minute, and that `page_stats` has a row.
