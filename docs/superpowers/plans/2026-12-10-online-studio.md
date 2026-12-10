# Kwentong Bayan Online Studio Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A phone-friendly website (Vercel + Supabase) that queues Kwentong Bayan reels, lets the owner approve scripts, and serves the finished videos, while a worker on the owner's PC does the scripting and rendering with Claude Code.

**Architecture:** Supabase holds the `reels` table (RLS: owner only), a private `reels` storage bucket and the owner's account (email-code sign-in, sign-ups off). A Next.js 16 app in `web/` reads and writes as the signed-in user. A Node worker in `worker/` polls with the secret key, claims one job at a time atomically, runs `claude -p` against the `/viral-short` skill, compresses the result with ffmpeg and uploads it.

**Tech Stack:** Supabase (Postgres, Auth, Storage; CLI 3.5.0), Next.js 16.5 (App Router, TypeScript, Tailwind), `@supabase/ssr` 0.12, `@supabase/supabase-js` 2.120, Node 26 (`node --test`, native TS type stripping, `--env-file`), Claude Code 2.1 (`claude -p`), ffmpeg 9.1, Vercel.

**Spec:** `docs/superpowers/specs/2026-12-10-online-studio-design.md`

## Global Constraints
- The owner's email is kept out of this public repo (it is in Supabase Auth). It is the only account, and sign-ups are disabled.
- The Supabase project is `kwentongbayan` in org `sgucoofhhwdqydyycfjx`, region `ap-southeast-1`, on the free plan.
- The Vercel team is `MRKBYLN`, the repo is `bylnmrk-ggwp/kwentongbayan` (public: no secrets in git), and the Root Directory is `web`.
- Statuses are exactly `queued, scripting, script_ready, revise, approved, rendering, done, failed`.
- Engines are exactly `stick-figure, zach-d-films`.
- Storage paths are `<reel id>/reel.mp4`, `<reel id>/thumbnail.jpg` and `<reel id>/post.md`. `reels.post` is jsonb `{titles: string[3], caption: string, hashtags: string[3..5], thumbnail_text: string}`.
- Brand: logo `brand/kwentong-bayan-logo.png`, palette night `#090c29`, gold `#ecbd52`, cream `#f7ead0`, red `#93302a`, Lora headings.
- Upload target: about 15 MB (H.264 at 3500 kbit/s, AAC at 128 kbit/s). It must stay under Supabase's free per-file limit of 50 MB.
- Worker: it polls every 15 s, runs one job at a time and times out a Claude run after 60 min. On failure it keeps the last 2,000 characters of output.
- Secrets go only in `worker/.env` and `web/.env.local` (both gitignored), plus Vercel env vars. The secret key never goes to Vercel or the browser.
- Use Next 16 `proxy.ts`, not `middleware.ts`.

## Review Focus
1. **The owner opens the sign-in email in the Gmail app's in-app browser.** A magic link would fail the PKCE exchange there, so sign-in uses a 6-digit code typed into the page (`verifyOtp({ email, token, type: 'email' })`), and the email template shows `{{ .Token }}`. Task 1 checks the template; Task 5 checks a sign-in from the phone.
2. **The PC is off or asleep when a reel is queued.** The owner sees "PC offline, last seen X ago" instead of a reel stuck forever. The worker heartbeat and the web banner are in Tasks 2 and 4.
3. **A double tap on Approve, or the worker restarting mid-job.** Only one worker run per transition: the claim is conditional on status, and `recover()` resets stale working states. Tested in Task 2.
4. **Claude writes a malformed or missing draft or video, or writes `FAILED.txt`.** The reel ends `failed` with a readable reason, never stuck in `scripting` or `rendering`. Tested in Task 2.
5. **Deleting a reel.** Its storage objects are removed too, so the free 1 GB doesn't silently fill up. The storage delete policy is checked in Task 1, and the delete action is in Task 4.
6. **A long or accented thumbnail title ("Ang Alamat ng Bakunawa na Kumain ng Buwan").** The text wraps and shrinks to fit inside the safe area instead of running off the image. Tested in Task 3.

---

### Task 1: Supabase project, schema and auth

**Files:**
- Create: `supabase/config.toml` (via `supabase init`), `supabase/migrations/20261210000000_reels.sql`, `supabase/templates/magic_link.html`, `worker/package.json`, `worker/test/rls.integration.test.mjs`
- Create (gitignored): `worker/.env`, `.env.local` (DB password)
- Modify: `.gitignore` (add `worker/.env`, `worker/node_modules/`, `web/.env*.local`, `supabase/.temp/`, `supabase/.branches/`)

**Interfaces:**
- Produces: table `public.reels` (columns as in the spec, plus `updated_at` maintained by a trigger), table `public.worker_status (id int pk default 1 check (id = 1), seen_at timestamptz not null)`, private bucket `reels`, env names `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.

- [ ] **Step 1:** Create the project: `supabase projects create kwentongbayan --org-id sgucoofhhwdqydyycfjx --region ap-southeast-1 --db-password <generated 32-char>`, save the password in `.env.local` as `SUPABASE_DB_PASSWORD`, wait until the status is `ACTIVE_HEALTHY`, then `supabase init` and `supabase link --project-ref <ref>`.
- [ ] **Step 2:** Get the keys with `supabase projects api-keys --project-ref <ref>`. Write `worker/.env` (`SUPABASE_URL`, `SUPABASE_SECRET_KEY` = the `sb_secret_…` key, `PROJECT_ROOT=C:/Users/user1/Desktop/TEST`, `VOICEBOX_VOICE=`). Write `web/.env.local` (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = the `sb_publishable_…` key, `NEXT_PUBLIC_DEFAULT_VOICE=`).
- [ ] **Step 3: Write the failing RLS test** `worker/test/rls.integration.test.mjs` (skipped when `SUPABASE_URL` is unset). It creates users A and B with passwords through the admin API, signs each in with a password, and deletes them afterwards. Assertions:
  - A inserts `{topic:'t', engine:'stick-figure', voice:'v'}`, which returns `status === 'queued'` and `owner === A.id`.
  - B's `select` of A's reel returns 0 rows, and B's `update` of it changes 0 rows.
  - After the service client uploads `<A reel id>/post.md`: B's `createSignedUrl` errors, A's succeeds, and A's `remove([...])` deletes it.
  - Inserting `engine:'other'` fails with a check violation.
  - An anon `select` of `worker_status` returns 0 rows, and A's returns the row.
- [ ] **Step 4:** Run `cd worker && npm i @supabase/supabase-js@2.120.0 && node --env-file=.env --test test/rls.integration.test.mjs`. Expected: FAIL (relation `reels` does not exist).
- [ ] **Step 5: Write the migration.** It contains:
  - the `reels` table, with `check`s on `status` and `engine`, `status default 'queued'` and `owner uuid not null default auth.uid() references auth.users on delete cascade`
  - an `updated_at` trigger
  - an index on `(status, created_at)`
  - RLS enabled, with four policies `using/with check (owner = (select auth.uid()))` for `authenticated`
  - the `worker_status` table with RLS (select for `authenticated`), seeded with row 1
  - `insert into storage.buckets (id, name, public) values ('reels','reels',false)`
  - `storage.objects` policies for `authenticated` select and delete where `bucket_id = 'reels' and exists (select 1 from public.reels r where r.id::text = (storage.foldername(name))[1] and r.owner = (select auth.uid()))`

  Then run `supabase db push`.
- [ ] **Step 6:** Run the test again. Expected: PASS.
- [ ] **Step 7: Auth config.** In `supabase/config.toml` `[auth]`: `site_url = "http://localhost:3000"` (Task 5 changes it to the Vercel URL), `enable_signup = false`, and `[auth.email] enable_confirmations = false`. Add `[auth.email.template.magic_link] subject = "Kwentong Bayan sign-in code"` and `content_path = "./supabase/templates/magic_link.html"`; the body shows `{{ .Token }}` large, with no link. Run `supabase config push`. Create the owner with `POST /auth/v1/admin/users {"email":"<owner email>","email_confirm":true}` using the secret key.
- [ ] **Step 8: Verify.** Check that the pushed auth config has `disable_signup: true` and that the template contains `{{ .Token }}`. Call `signInWithOtp({email:'<owner email>', options:{shouldCreateUser:false}})`, which should give no error and send the email. A random email should be refused. If the default SMTP rejects the owner's address because it is not an org member, stop and tell the owner to add `<owner email>` under Supabase → Organization → Team.
- [ ] **Step 9: Commit** `supabase/`, `worker/package.json`, `worker/package-lock.json`, `worker/test/rls.integration.test.mjs` and `.gitignore` with the message `feat(supabase): reels schema, owner-only RLS, storage bucket, code sign-in`.

### Task 2: Worker logic (pure and tested)

**Files:**
- Create: `worker/lib/reel.mjs`, `worker/lib/store.mjs`, `worker/lib/stages.mjs`, `worker/test/fakes.mjs`, `worker/test/reel.test.mjs`, `worker/test/stages.test.mjs`

**Interfaces:**
- `reel.mjs`:
  - `slugFor(topic: string, id: string): string`: lowercase ASCII `[a-z0-9-]`, at most 40 characters, plus `-` and `id.slice(0,6)`. It strips accents (ñ → n) and falls back to `reel` when nothing is left.
  - `validateDraft(obj): {hooks: string[], script: string[]}`: exactly 3 non-empty hooks, and 6 to 20 non-empty script lines. Otherwise it throws `Error('draft: <what is wrong>')`.
  - `validatePost(obj): Post`: 3 non-empty titles, each 70 characters or fewer, a non-empty caption, 3 to 5 hashtags that start with `#`, a numeric `cover_time` of 0 or more, and a non-empty `thumbnail_text` of 6 words or fewer. Otherwise it throws `Error('post: <what is wrong>')`.
  - `scriptPrompt(reel, draftPath: string): string` and `renderPrompt(reel, dir: string): string`.
- `store.mjs`: `supabaseStore(db)` gives `{ claim(from: string[], to: string): Promise<Reel|null>, update(id, fields): Promise<void>, recover(): Promise<number>, heartbeat(): Promise<void>, upload(objectPath, localFile, contentType): Promise<void> }`. `claim` selects the oldest row in `from`, then updates it `.eq('id').in('status', from).select()`, and returns it only if a row came back. `recover` moves `scripting` to `queued` and `rendering` to `approved`.
- `stages.mjs`:
  - `runScriptStage(reel, deps): Promise<void>` and `runRenderStage(reel, deps): Promise<void>`, where `deps = {store, claude, media, root}`, `claude(prompt) -> {code, output}` and `media = {compress(src,dst), still(src,sec,dst), duration(file), thumbnail(frame,text,dst)}`.
  - `tick(deps): Promise<'script'|'render'|'idle'>`: heartbeat, then claim `['queued','revise']` → `scripting`, else `['approved']` → `rendering`.

- [ ] **Step 1: Write the failing tests.**
  - `reel.test.mjs`:
    - `slugFor('Alamat ng Pinya!', 'abcdef12-…') === 'alamat-ng-pinya-abcdef'`
    - `slugFor('🔥🔥', 'abcdef12') === 'reel-abcdef'`
    - an 80-character topic gives a slug of length ≤ 47
    - `validateDraft` throws `draft: need 3 hooks` for 2 hooks and `draft: script line 3 is empty`
    - `scriptPrompt` includes the topic, the engine, `reels/_drafts/<slug>.json` and `Do not ask questions`, and, on a revise, the feedback and the current script
    - `renderPrompt` includes every approved line verbatim and `FAILED.txt`
  - `stages.test.mjs` uses `fakes.mjs` (`memoryStore(rows)`, `fakeClaude(writeFiles)`, `fakeMedia()`):
    - A script stage whose Claude writes a valid draft sets `script_ready` with `hooks`, `script` and `slug`.
    - A missing draft gives `failed` with an `error` that contains `draft` and the output tail.
    - Claude exit code 1 gives `failed`.
    - A render stage that produces `reels/<slug>/<slug>.mp4`, `post.md` and a valid `post.json` calls `media.still` at `cover_time`, then `media.thumbnail` with `thumbnail_text`. It uploads `reel.mp4`, `thumbnail.jpg` and `post.md`, and sets `done` with `duration` and `post` (equal to the validated post.json minus `cover_time`).
    - An invalid `post.json` gives `failed` with an error that starts with `post:`.
    - When `FAILED.txt` exists, the reel is `failed` with its text.
    - `tick` prefers `queued` over `approved`.
    - A second `claim` of the same row returns `null`.
    - `recover` resets `scripting` to `queued` and `rendering` to `approved`.
- [ ] **Step 2:** Run `cd worker && node --test test/reel.test.mjs test/stages.test.mjs`. Expected: FAIL (modules missing).
- [ ] **Step 3: Implement** `reel.mjs`, `store.mjs` and `stages.mjs`.
  - Prompts tell Claude to read and follow `.claude/skills/viral-short/SKILL.md` (Kwentong Bayan channel).
  - The script prompt says to stop after the script, to write `{hooks:[best, alt, alt], script:[...]}` (where `script[0]` is the best hook) to the draft path, and not to create the reel folder.
  - The render prompt says to create `reels/<slug>` from the engine (SKILL step 4), write exactly the approved lines as `script.json`, use voice `reel.voice`, name the video `<slug>.mp4`, write `post.md` and `post.json` (`{titles, caption, hashtags, cover_time, thumbnail_text}`, in Taglish, following the SKILL's post kit rules), and, on any blocker (for example Voicebox not reachable), write the reason to `FAILED.txt` and stop.
  - The error tail is `output.slice(-2000)`.
- [ ] **Step 4:** Run the tests again. Expected: PASS.
- [ ] **Step 5: Commit** with the message `feat(worker): job claiming, prompts, script and render stages`.

### Task 3: Worker runtime

**Files:**
- Create: `worker/lib/claude.mjs`, `worker/lib/media.mjs`, `worker/index.mjs`, `worker/start.cmd`, `worker/install-startup.ps1`, `worker/test/media.test.mjs`, `brand/thumbnail.html`, `brand/thumbnail.js`

**Interfaces:**
- `claude.mjs`: `runClaude(prompt: string, {cwd, timeoutMs = 3_600_000}): Promise<{code: number, output: string}>`. It spawns `claude -p <prompt> --permission-mode bypassPermissions --output-format json` (`shell: false`, prompt as an argument), kills the process tree on timeout and gives `code = 124`.
- `media.mjs`: `compress(src, dst)` runs `ffmpeg -y -i src -c:v libx264 -b:v 3500k -maxrate 4000k -bufsize 8000k -preset medium -pix_fmt yuv420p -c:a aac -b:a 128k -movflags +faststart dst`. `still(src, sec, dst)` takes one 1080×1920 JPEG. `duration(file)` uses ffprobe and returns seconds. `thumbnail(frame, text, dst)` runs `node brand/thumbnail.js <frame> <text> <dst>` with `NODE_PATH` pointing at the kit's `node_modules` and `CHROME` set. It draws the frame full-bleed at 1080x1920, a bottom-to-top night gradient, `text` in gold Lora 700 that wraps to 3 lines at most and shrinks from 150 px down to 80 px to stay inside x 100 to 980 and y 1000 to 1500, and the logo at 260 px at the top center (y 230). The output is a JPEG at quality 90.
- `index.mjs`: loads `.env` through `node --env-file`, runs `recover()` once, then loops `tick` every 15 s, logging to `worker/worker.log`. A thrown error is logged and the loop continues.

- [ ] **Step 1: Write the failing test** `media.test.mjs`. ffmpeg makes a 3 s 1080×1920 test clip (`testsrc2` plus `sine`). Then: `compress` output exists, `duration` is about 3 (±0.1), and `still(…, 1, cover.jpg)` gives a JPEG whose probe width is 1080. `thumbnail(cover.jpg, 'Ang Alamat ng Bakunawa na Kumain ng Buwan', thumb.jpg)` gives a 1080x1920 JPEG, and its text block (read back from the page through `thumbnail.js --measure`) fits inside x 100 to 980 and y 1000 to 1500.
- [ ] **Step 2:** Run `node --test test/media.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement** `media.mjs`, `claude.mjs`, `index.mjs`, `start.cmd` (`cd /d %~dp0 && node --env-file=.env index.mjs`) and `install-startup.ps1`. The latter registers a `Register-ScheduledTask` named `KwentongBayanWorker` with an at-logon trigger for the current user that runs `start.cmd` hidden, and it is idempotent.
- [ ] **Step 4:** Run all worker tests. Expected: PASS. Smoke test: insert a `queued` reel as the service role, then run `node --env-file=.env index.mjs` once. The row should reach `script_ready` with a valid draft (this uses a real Claude call). Delete the row afterwards.
- [ ] **Step 5: Commit** with the message `feat(worker): runtime loop, claude runner, ffmpeg media, startup task`.

### Task 4: Website

**Files:**
- Create: `web/` from `npx create-next-app@16.5.1 web --ts --tailwind --app --eslint --no-src-dir --import-alias "@/*" --use-npm`.
- `web/lib/supabase/{server,client}.ts`: `createClient()` with `@supabase/ssr` `getAll`/`setAll` cookies.
- `web/proxy.ts`: refreshes the session and redirects to `/login` when there's no user (except on `/login`).
- `web/lib/reel.ts`: `type Reel`, `STATUS_LABEL: Record<Status,string>`, `WORKING: Status[]`, `estimateSeconds(lines: string[]): number` (words / 2.75, rounded), `retryStatus(r: Reel): 'queued'|'approved'` (`approved` when `r.script` is set).
- `web/lib/reel.test.ts`.
- `web/app/actions.ts`: server actions `createReel(form)`, `approveReel(id, script: string[], hookIndex: number)` (sets `approved` only `.eq('status','script_ready')`), `requestChanges(id, feedback)` (sets `revise`), `retryReel(id)`, `deleteReel(id)` (removes the 3 storage objects, then the row), `signOut()`.
- `web/app/login/page.tsx`: step 1 is the email with `signInWithOtp` (`shouldCreateUser:false`). Step 2 is a 6-digit code with `verifyOtp({email, token, type:'email'})`, then `router.replace('/')`.
- `web/app/page.tsx`: the reel list and the New Reel form.
- `web/app/reels/[id]/page.tsx`: the view for each status.
- `web/components/{ScriptEditor,AutoRefresh,PcStatus,CopyButton}.tsx`.
- `web/app/layout.tsx`: the brand palette, Lora headings (from `brand/fonts`, copied to `web/app/fonts/`), the logo in the header (`brand/kwentong-bayan-logo.png` copied to `web/public/logo.png`), and metadata title `Kwentong Bayan Studio`.
- `web/app/icon.png` (the profile icon at 512 px), `web/app/apple-icon.png` (180 px) and `web/app/opengraph-image.png` (a new 1200x630 `og` asset from `brand/brand.html`).
- The done view shows the thumbnail with **Download thumbnail**, the 3 titles, the caption and the hashtags, each with a `CopyButton`, plus **Copy all** for the caption and hashtags together.

**Interfaces:**
- Consumes: the Task 1 schema, the env names and the status and storage path conventions.

- [ ] **Step 1: Write the failing test** `web/lib/reel.test.ts`:
  - `estimateSeconds(['one two three', 'four five'])` is 2
  - `retryStatus({script:null})` is `'queued'`
  - `retryStatus({script:['a']})` is `'approved'`
  - `STATUS_LABEL` has all 8 statuses
- [ ] **Step 2:** Run `cd web && node --test lib/reel.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** all of the above.
  - `PcStatus` reads `worker_status.seen_at`. It shows "PC online" when the last heartbeat is under 60 s old, else "PC offline, last seen <relative>".
  - `AutoRefresh` calls `router.refresh()` every 10 s while the status is in `WORKING`.
  - Video and cover come from signed URLs valid for 1 h, created server-side.
  - The script editor shows the 3 hooks as radio buttons (choosing one replaces line 1), a textarea per line, and the word count with `~N s`.
- [ ] **Step 4:** `node --test lib/reel.test.ts` passes, and `npm run build` succeeds. Manual check on `npm run dev`:
  - sign in with the code
  - create a reel
  - the PC banner shows online while the worker runs
  - an approve-able script appears after the worker's script stage
- [ ] **Step 5: Commit** with the message `feat(web): dashboard, code sign-in, script approval, reel player`.

### Task 5: Vercel deployment

- [ ] **Step 1:** Create the Vercel project from `bylnmrk-ggwp/kwentongbayan` with Root Directory `web` and framework Next.js, on team MRKBYLN. Use the MCP `create_git_project`, or `vercel link` plus `vercel git connect`. If the Vercel GitHub app lacks access to the repo, give the owner the install link and wait.
- [ ] **Step 2:** Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `NEXT_PUBLIC_DEFAULT_VOICE` for Production and Preview. Push `main` and wait for the deployment to be `READY`.
- [ ] **Step 3:** Set `site_url` in `supabase/config.toml` to the production URL, add it to `additional_redirect_urls` with `http://localhost:3000`, run `supabase config push` and commit.
- [ ] **Step 4: Verify.** The production `/` redirects to `/login` when signed out, with an HTTP 307 to `/login`. The owner signs in on their phone with the emailed code, which covers Review Focus 1.

### Task 6: End-to-end reel, docs and push

- [ ] **Step 1:** With Voicebox open and the worker running, the owner queues a real Kwentong Bayan topic from their phone, approves the script, and the reel reaches `done`. The video plays in the browser, the download works and the post kit can be copied.
- [ ] **Step 2:** Add a `social` asset (1280x640) to `brand/brand.html` and render it. Put the logo at the top of `README.md` (`<p align="center"><img src="brand/kwentong-bayan-logo.png" width="200"></p>`). Tell the owner to upload `brand/kwentong-bayan-github-social-1280x640.png` in the repo's Settings → General → Social preview.
- [ ] **Step 3:** Update `README.md` with:
  - the online studio's URL
  - how the worker starts (`worker/install-startup.ps1`)
  - "PC must be on"
  - where the secrets live
- [ ] **Step 4:** Run `worker/install-startup.ps1`, commit and push to `origin main`.
