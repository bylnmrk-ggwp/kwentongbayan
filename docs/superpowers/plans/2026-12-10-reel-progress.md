# Live Reel Progress Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** While the PC makes a video, the reel page shows which step it is on, a bar with a percent, and about how long is left, updating by itself.

**Architecture:** The worker watches the reel folder during the render and saves the furthest step reached on the `reels` row; a database trigger stamps each step's start time with the database clock. The website turns the step and its times into a step list, a percent and minutes left with one pure function, and reloads every 5 s while rendering.

**Tech Stack:** Supabase Postgres (migration + plpgsql trigger), Node ESM worker (`node:test`), Next.js 16 server components (Tailwind v4), `tsx --test` for web unit tests.

**Spec:** `docs/superpowers/specs/2026-12-10-reel-progress-design.md`

## Global Constraints

- Steps, in order: `voice`, `animation`, `frames`, `post`, `upload`. `step` is null when no video is being made.
- Typical minutes: voice 3, animation 12, frames 3, post 1, upload 1 (20 in all).
- Labels (doing / done): Recording the voice / Voice recorded; Animating the scenes / Scenes animated; Drawing the video / Video drawn; Writing the titles and caption / Titles and caption written; Adding the logo and uploading / Uploaded.
- Progress never slows, blocks or fails a render: a step write is one try; its error is logged and ignored.
- Only the database writes `step_times`, with its own `now()`.
- Never print or commit secrets (`worker/.env`, `web/.env.local`, keys, `OWNER_ID`). The repo is public.
- Files are LF (`.gitattributes`); commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- ffmpeg for worker tests: `export PATH="$PATH:/c/Users/user1/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-9.1-full_build/bin"`.

## Review Focus

1. A reel rendering on a worker from before this change (`step` null): the page shows the first step as current, 0%, no times, no crash. Pinned in Task 3 (`null step` test).
2. A step that runs long: the bar stays under 100% and time left is at least 1 minute. Pinned in Task 3 (overrun and last-step tests).
3. A retry after a failure: no step times from the failed try survive. Pinned in Task 1 (clearing the step clears its times) and Task 2 (failed save clears `step`).
4. The network drops while a step is saved: the render still finishes. Pinned in Task 2.
5. Template files copied into the reel folder (`audio/vo_kokoro.wav`, `audio/words_ref.json`) must not move the bar past the voice. Pinned in Task 2 (`renderStep` test).

---

### Task 1: Database: `step` and `step_times`, stamped by the database

**Files:**
- Create: `supabase/migrations/20261210030000_reel_step.sql`
- Test: `worker/test/store.integration.test.mjs` (append)
- Modify: `worker/lib/store.mjs` (`recover`), `worker/test/fakes.mjs` (`memoryStore.recover`)

**Interfaces:**
- Produces: columns `reels.step text` (null or one of the five steps, check constraint) and `reels.step_times jsonb` (`{"voice": "<timestamptz>", ...}`); `store.recover()` also sets `step: null` on the reels it puts back.

- [ ] **Step 1: Write the failing integration tests** (append to `store.integration.test.mjs`)

```js
test('the database stamps when each step starts, keeps earlier steps, and clears them with the step', { skip }, async () => {
  const r = await insert('rendering');
  const row = async () => (await admin.from('reels').select('step,step_times').eq('id', r.id).single()).data;
  await store.update(r.id, { step: 'voice', step_times: { voice: '2000-01-01T00:00:00Z' } });   // a PC can't set the times
  const a = await row();
  assert.equal(a.step, 'voice');
  assert.ok(Math.abs(Date.parse(a.step_times.voice) - Date.now()) < 120_000, 'the database clock, not the one sent');
  await store.update(r.id, { step: 'animation' });
  const b = await row();
  assert.deepEqual(Object.keys(b.step_times).sort(), ['animation', 'voice']);
  assert.equal(b.step_times.voice, a.step_times.voice);
  await store.update(r.id, { status: 'done' });            // other updates leave the times alone
  assert.deepEqual((await row()).step_times, b.step_times);
  await store.update(r.id, { step: null });
  assert.deepEqual(await row(), { step: null, step_times: null });
});

test('an unknown step is refused', { skip }, async () => {
  const r = await insert('rendering');
  await assert.rejects(store.update(r.id, { step: 'dancing' }));
});

test('recover clears the step of a reel it puts back', { skip }, async () => {
  const r = await insert('rendering');
  await store.update(r.id, { step: 'frames' });
  await store.recover();
  assert.deepEqual((await admin.from('reels').select('status,step,step_times').eq('id', r.id).single()).data,
    { status: 'approved', step: null, step_times: null });
});
```

- [ ] **Step 2: Run them to see them fail**

Run (from `worker/`): `npm run test:db`
Expected: the three new tests FAIL (column `step` does not exist).

- [ ] **Step 3: Write the migration**

Add the two columns with `check (step in ('voice', 'animation', 'frames', 'post', 'upload'))`, and one `before insert or update` trigger function `public.stamp_step_times()` (`language plpgsql set search_path = ''`), commented like `20261210010000_heartbeat_clock.sql`:

```sql
if tg_op = 'INSERT' then
  new.step := null; new.step_times := null;
elsif new.step is distinct from old.step then
  new.step_times := case when new.step is null then null
                         else coalesce(old.step_times, '{}'::jsonb) || jsonb_build_object(new.step, now()) end;
else
  new.step_times := old.step_times;
end if;
return new;
```

Apply (from the repo root): `set -a && . ./.env.local && set +a && npx --yes supabase@3.5.0 db push --remote --yes --agent no --output-format text`

- [ ] **Step 4: `recover()` clears the step**

`worker/lib/store.mjs`: both `recover` updates set `step: null` along with the status. `worker/test/fakes.mjs`: `memoryStore.recover` sets `r.step = null` on each reel it puts back.

- [ ] **Step 5: Run the tests to see them pass**

Run: `npm run test:db` (worker). Expected: all pass (13 + 3).

- [ ] **Step 6: Commit** the migration, `store.mjs`, `fakes.mjs`, the integration test.

---

### Task 2: Worker: report the step while rendering

**Files:**
- Create: `worker/lib/progress.mjs`, `worker/test/progress.test.mjs`
- Modify: `worker/lib/stages.mjs` (`runRenderStage`), `worker/index.mjs` (pass `log` in `deps`), `worker/package.json` (add `test/progress.test.mjs` to the `test` script)
- Test: `worker/test/stages.test.mjs` (append)

**Interfaces:**
- Consumes: `store.update(id, { step })` from Task 1.
- Produces: `STEPS: string[]` (the five, in order); `renderStep(dir: string, slug: string): 'voice'|'animation'|'frames'|'post'`; `deps.progressMs` (default 10 000, tests pass 5); `deps.log?(...parts)`.

- [ ] **Step 1: Write the failing `renderStep` tests** (`progress.test.mjs`, a fresh temp dir per test)

- empty or missing folder → `'voice'`
- `audio/vo_kokoro.wav` and `audio/words_ref.json` only (the template's) → `'voice'`
- `audio/lines.json` → `'animation'`
- `seg/` (a folder) → `'frames'`; `silent.mp4` → `'frames'`
- `<slug>.mp4` → `'post'`
- `STEPS` deep-equals `['voice', 'animation', 'frames', 'post', 'upload']`

- [ ] **Step 2: Write the failing render-stage tests** (append to `stages.test.mjs`)

```js
test('render stage: saves each step it reaches, in order, and clears it when done', async () => {
  const store = memoryStore([reelRow({ status: 'rendering', slug: 'alamat-ng-pinya-abcdef', script: LINES })]);
  const steps = [];
  const update = store.update;
  store.update = async (id, f) => { if ('step' in f) steps.push(f.step); return update(id, f); };
  const dir = join(root, 'reels', 'alamat-ng-pinya-abcdef');
  const wait = () => new Promise(r => setTimeout(r, 40));
  const claude = fakeClaude(async () => {
    mkdirSync(join(dir, 'audio'), { recursive: true }); await wait();
    writeFileSync(join(dir, 'audio', 'lines.json'), '[]'); await wait();
    mkdirSync(join(dir, 'seg')); await wait();
    writeRender()(); await wait();
  });
  await runRenderStage(store.rows[0], { store, claude, media: fakeMedia(), root, progressMs: 5 });
  assert.equal(store.rows[0].status, 'done', store.rows[0].error);
  assert.deepEqual(steps, ['voice', 'animation', 'frames', 'post', 'upload', null]);
});

test('render stage: a step that cannot be saved does not stop the video', async () => {
  // store.update throws whenever the fields hold only `step`; expect status 'done' and one log line per failed write
});

test('render stage: a failed render clears the step', async () => {
  // writeRender({ video: false }) → status 'failed', step null
});
```

- [ ] **Step 3: Run them to see them fail**

Run (from `worker/`, ffmpeg on PATH): `node --test test/progress.test.mjs test/stages.test.mjs`
Expected: FAIL (`progress.mjs` missing; no step updates).

- [ ] **Step 4: Implement `progress.mjs`** — `renderStep` checks, furthest first: `<slug>.mp4` → post; `seg/` or `silent.mp4` → frames; `audio/lines.json` → animation; else voice.

- [ ] **Step 5: Wire it into `runRenderStage`**

After the folder is wiped: save `voice`; start `setInterval(…, deps.progressMs ?? 10_000)` that saves `renderStep(dir, slug)` only when it is later in `STEPS` than the last step saved; `clearInterval` in a `finally` around the Claude call. Save `upload` just before `media.compress`. The `done` and `failed` saves include `step: null`. A step save is one `store.update` with `.catch(e => deps.log?.('progress:', e.message))`, never `save()` (no retries, nothing awaited from the interval). `index.mjs`: `const deps = { store, claude, media, root, log };`.

- [ ] **Step 6: Run the worker suite**

Run: `npm test` (worker, ffmpeg on PATH). Expected: all pass.

- [ ] **Step 7: Commit** `progress.mjs`, both tests, `stages.mjs`, `index.mjs`, `package.json`.

---

### Task 3: Website: the step list, bar and time left

**Files:**
- Modify: `web/lib/reel.ts`, `web/lib/reel.test.ts`, `web/app/(studio)/reels/[id]/page.tsx`, `web/app/(studio)/page.tsx`
- Create: `web/components/RenderProgress.tsx`

**Interfaces:**
- Consumes: `reels.step`, `reels.step_times` (Task 1).
- Produces (in `web/lib/reel.ts`):
  - `type Step = 'voice' | 'animation' | 'frames' | 'post' | 'upload'`; `Reel` gains `step: Step | null` and `step_times: Partial<Record<Step, string>> | null`.
  - `STEPS: { value: Step; doing: string; done: string; minutes: number }[]` with the Global Constraints' labels and minutes.
  - `renderProgress(step: Step | null, times: Reel['step_times'], now: number): { percent: number; minutesLeft: number; steps: { label: string; state: 'done' | 'now' | 'next'; took: number | null; ago: number | null }[] }` — `label` is `done` for done steps, `doing` otherwise; `took` = whole minutes from this step's start to the next step's start (null if either is missing); `ago` = whole minutes since the current step started (null without a time).

- [ ] **Step 1: Write the failing tests** (append to `reel.test.ts`; `T` = a fixed epoch ms, `iso = ms => new Date(ms).toISOString()`, `m = 60_000`)

- `renderProgress(null, null, T)` → percent 0, minutesLeft 20, `steps[0]` = `{ label: 'Recording the voice', state: 'now', took: null, ago: null }`, the other four `state: 'next'`.
- `renderProgress('animation', { voice: iso(T), animation: iso(T + 3*m) }, T + 9*m)` → percent 45, minutesLeft 11, `steps[0]` = `{ label: 'Voice recorded', state: 'done', took: 3, ago: null }`, `steps[1].state` `'now'` with `ago` 6.
- Overrun: `renderProgress('voice', { voice: iso(T) }, T + 10*m)` → percent 14 (the step counts at most 90% of its 3 minutes), minutesLeft 17.
- Last step: `renderProgress('upload', { upload: iso(T) }, T + 5*m)` → percent 99 (never 100 before done), minutesLeft 1.
- A skipped step: `renderProgress('post', { voice: iso(T), animation: iso(T + 3*m), post: iso(T + 16*m) }, T + 16*m)` → `steps[1].took` null, `steps[2]` `{ state: 'done', took: null }`.

- [ ] **Step 2: Run them to see them fail** — `npm test` (web). Expected: FAIL (`renderProgress` not exported).

- [ ] **Step 3: Implement `renderProgress`**

```
done   = sum of minutes of steps before the current one
part   = min(elapsed minutes in the current step, 0.9 × its minutes)   (0 without a time)
percent     = min(99, round(100 × (done + part) / 20))
minutesLeft = max(1, ceil(max(0, current minutes − elapsed) + sum of minutes after the current one))
```

- [ ] **Step 4: Run the tests to see them pass** — `npm test` (web). Expected: all pass.

- [ ] **Step 5: `RenderProgress` component and pages**

- `web/components/RenderProgress.tsx`: server component taking `{ step, times }`, reading the clock once like `PcStatus.tsx`. Shows "Making the video" with the percent, a gold bar (`role="progressbar"`, `aria-valuenow` = percent, `aria-valuemin` 0, `aria-valuemax` 100), "about N min left", then the five steps with ✓ / ● / ○: done steps add "N min" when `took` is known, the current step adds "started N min ago" when `ago` is known.
- Reel page: for `rendering`, the working card shows `<RenderProgress …/>` in place of the spinner line; `PcStatus` and "This page updates by itself." stay; `<AutoRefresh every={reel.status === 'rendering' ? 5_000 : 10_000} />`.
- Reels list: select `step,step_times` too; a rendering reel shows a thin gold bar (`percent`) under its status badge.

- [ ] **Step 6: Check lint, build and the real page**

Run (web): `npm run lint && npm run build`. Expected: clean, build succeeds.
Then a Playwright check against `npm run dev` with a throwaway user (pattern: scratchpad `lang-check.js`): insert a `rendering` reel for that user, set `step` to `voice` then `animation` with the secret key, open `/reels/<id>`; expect the text "Animating the scenes", "Voice recorded", "min left", a `[role=progressbar]`, and a screenshot. Delete the user afterwards.

- [ ] **Step 7: Commit** `reel.ts`, `reel.test.ts`, `RenderProgress.tsx`, both pages.

---

### Task 4: Ship

**Files:**
- Modify: `README.md` (step 3 of the studio: "the reel page shows each step, a progress bar and about how long is left")

- [ ] **Step 1:** README line; commit.
- [ ] **Step 2:** Full suites: worker `npm test`, `npm run test:db`; web `npm test`, `npm run lint`, `npm run build`. All pass.
- [ ] **Step 3:** Push `reel-progress`, open the PR (body ends with the Claude Code line), wait for checks, land it, sync `main`, delete the branch, confirm the Vercel production deploy is READY.
- [ ] **Step 4:** Restart the worker on the new code (`worker\install-startup.ps1`) and check the log says it started.
