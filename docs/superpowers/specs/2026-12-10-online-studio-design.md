# Kwentong Bayan online studio: design

Approved by the owner on 2026-12-10 ("OK GO AHEAD, USE <owner email>").

## Intent
The owner makes Kwentong Bayan shorts (Filipino folk stories, Taglish, YouTube Shorts and Facebook Reels) with the local `/viral-short` system. They want to drive it from anywhere, including their phone: queue a story, approve the script, then watch, download and post the finished reel. Rendering needs the owner's PC (RTX 5060 Ti, Voicebox, Chrome, ffmpeg, the animation kit), so the website queues work and the PC does it.

## Goals
- Add a story topic from a phone, with a style (`stick-figure` or `zach-d-films`), a voice and optional notes.
- See the 3 hook options and the script, then approve it (choosing a hook and editing lines) or send it back with feedback.
- After every reel, get its **post kit**: 3 title options, a Taglish caption, 3 to 5 hashtags and a **thumbnail** (1080x1920 JPEG: the most striking frame with the title words in gold Lora and the Kwentong Bayan logo). Watch and download the reel and the thumbnail, and copy each text with one tap.
- The Kwentong Bayan logo appears online: in the site header, as the favicon and home-screen icon, in link previews (Open Graph), at the top of the GitHub README, and as the GitHub social preview image (the owner uploads that in the repo settings, because GitHub has no API for it).
- See each reel's status as it moves, and see why one failed, with a retry button.

## Non-goals
- Rendering in the cloud, multiple users, teams, billing, or posting to YouTube or Facebook automatically.
- Editing shots or animation from the browser.

## Anti-goals
- Anyone except the owner can read reels or create jobs. The worker runs Claude Code with shell access on the owner's PC, so the dashboard login is the trust boundary.
- Secrets in the repo (the repo is public).
- A job that silently disappears: every failure ends as `failed` with a readable reason.

## Constraints
- Free plans: Supabase (2 active projects, 1 GB storage, 50 MB per file) and Vercel Hobby.
- The PC and Voicebox must be on for jobs to progress. Claude Code runs on the owner's Claude plan.
- Windows 11 and Git Bash. The `/viral-short` skill and `claude-animation-skills` already exist in this repo.

## Approaches considered
1. **Website queues, PC worker renders (chosen).** Vercel and Supabase hold the UI, state and files, and a Node worker on the PC polls for jobs and runs Claude Code headless. Free, and it reuses the pipeline that is already proven on this PC.
2. **Rendering on a rented cloud GPU.** It works with the PC off, but it costs money every month, needs Voicebox and the kit containerised, and needs Claude Code credentials on a server. The owner declined.
3. **Website talks to the PC directly through a tunnel.** No queue, but the PC would be exposed to the internet, and nothing works while it is asleep. Rejected for security.

## Design

### Repo layout (additions)
```
web/                     Next.js 16 app (App Router, TypeScript, Tailwind), deployed by Vercel with Root Directory = web
worker/                  Node worker for the PC: polls Supabase, runs Claude Code, uploads results
supabase/migrations/     SQL: the reels table, row-level security, the storage bucket and its policies
docs/superpowers/        this design and its plan
```

### Supabase (new project `kwentongbayan`, ap-southeast-1)
- `public.reels`: `id uuid pk`, `owner uuid default auth.uid()`, `created_at`, `updated_at`, `topic text`, `engine text` (`stick-figure` | `zach-d-films`), `voice text`, `notes text`, `status text`, `hooks jsonb` (3 strings), `hook_index int`, `script jsonb` (array of sentences), `feedback text`, `slug text`, `post jsonb` (`{titles: [3], caption, hashtags: [3-5], thumbnail_text}`), `duration real`, `error text`.
- Status: `queued → scripting → script_ready → (revise → scripting) | approved → rendering → done`, and any working state can end in `failed`. A `check` constraint lists the states.
- RLS: an authenticated user can select, insert, update and delete only rows where `owner = auth.uid()`. The worker uses the secret key and bypasses RLS.
- Storage: a private bucket `reels`, with objects at `<reel id>/reel.mp4`, `<reel id>/thumbnail.jpg` and `<reel id>/post.md`. Owners can read objects whose first path segment is a reel they own. Only the worker writes.
- Auth: email magic link. The owner's user is created up front and sign-ups are disabled, so no one else can get an account. The site URL is the Vercel production URL, with localhost allowed as a redirect for development.

### Website (`web/`)
- `/login`: an email field, which sends a magic link (`shouldCreateUser: false`).
- `/`: the reel list (topic, status badge, age) and a "New reel" form (topic, style, voice prefilled from `NEXT_PUBLIC_DEFAULT_VOICE`, notes).
- `/reels/[id]`, by status:
  - `script_ready`: the hook choices, the editable script lines, word count and estimated length, and **Approve** or **Request changes** (with feedback).
  - `done`: the video player (signed URL), **Download video**, the thumbnail with **Download thumbnail**, and the titles, caption and hashtags, each with a copy button.
  - `failed`: the error and **Retry**.
  - Any working state: a progress note.
  - Delete is always available.
- Mutations are server actions running as the signed-in user, so RLS applies. Pages refresh every 10 s while a reel is in a working state.
- Auth uses `@supabase/ssr` cookies, and Next 16 `proxy.ts` refreshes the session and sends signed-out visitors to `/login`.
- Brand: the night indigo, moon cream and gold palette, Lora headings and the Kwentong Bayan logo from `brand/`.

### Worker (`worker/`)
- Node 18+, `@supabase/supabase-js`, configured by `worker/.env` (gitignored): the Supabase URL, the secret key, the project root and `VOICEBOX_VOICE`.
- It polls every 15 s and handles one job at a time. It claims a job atomically: `update ... set status='scripting' where id=? and status in ('queued','revise')`, and works only if a row came back. The same applies to `approved → rendering`.
- **Script stage:** it runs `claude -p` in the project root with a prompt that invokes `/viral-short` for the topic, engine and notes (and, on a revise, the current script and the owner's feedback). The prompt tells Claude to stop after the script and to write `reels/<slug>/hooks.json` and `reels/<slug>/script.json`. The worker reads them and sets `script_ready`.
- **Render stage:** it writes the approved script and chosen hook into `reels/<slug>/script.json`, then runs `claude -p` to continue `/viral-short` from the voiceover through `post.md` without asking questions. Claude also writes `post.json` (titles, caption, hashtags, `cover_time`, `thumbnail_text`). Next, the worker compresses the MP4 with ffmpeg (H.264 at about 3.5 Mbit/s, AAC at 128 kbit/s, about 15 MB), takes the frame at `cover_time`, and composes the thumbnail with `brand/thumbnail.js` (the frame, a dark gradient, `thumbnail_text` in gold Lora and the logo). It uploads the files and sets `done` with the duration and `post`.
- Claude runs with `--permission-mode bypassPermissions --output-format json`. A job times out after 60 minutes, then the worker stores the last 2,000 characters of output as `error` and sets `failed`.
- On startup, it resets jobs left in `scripting` or `rendering` by a crash back to `queued` or `approved`.
- **Start:** `worker/start.cmd`, plus `worker/install-startup.ps1`, which registers a logon task so the worker runs whenever the owner is logged in.

### Vercel
- A project linked to `bylnmrk-ggwp/kwentongbayan`, Root Directory `web`, on team MRKBYLN.
- Environment variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `NEXT_PUBLIC_DEFAULT_VOICE`. The secret key is never sent to Vercel.

## Builder's calls (made during design, open to change)
- Polling instead of Supabase Realtime, both on the worker and on the page: simpler, and fast enough for jobs that take minutes.
- One job at a time on the PC, because the GPU and Voicebox are shared.
- 15 MB reels, which fit about 60 on the free 1 GB. Older reels can be deleted from the dashboard.
- Tests: SQL policies checked with a second, non-owner user. Worker job-claiming and state transitions are unit-tested with the Claude and ffmpeg calls stubbed. The web build and the type check run in CI on Vercel. Then one real end-to-end reel.
