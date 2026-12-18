# Website in the creatory.cc manner, and the voice: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A near-black studio site with gold accents, a story maker card with Uri and length chips, a numbered pipeline on each reel, and (after the owner hears a sample) a faster, tighter voice.

**Architecture:** Theme tokens and utilities in `web/app/globals.css` restyle every page; `NewReelForm` and `RenderProgress` are rebuilt; a nullable `uri` column carries the story kind from the form to the worker's script and render prompts; `voicebox_tts.py` gains a pause style.

**Tech Stack:** Next.js 16.5 (App Router, server actions, Tailwind 4), lucide-react, Supabase Postgres, Node test runner, Python 3 (voicebox_tts.py).

**Spec:** `docs/superpowers/specs/2026-12-18-website-creatory-anyo-design.md`

## Global Constraints

- Read `web/node_modules/next/dist/docs/` before writing Next.js code (`web/AGENTS.md`): this Next.js differs from what you know.
- Uri values exactly `araw-araw`, `misteryo`, `nakakatakot`, `paliwanag`; labels Araw-araw, Misteryo, Nakakatakot, Paliwanag (totoo).
- Length chips exactly 30–45 s (default), 1 min, 1½ min, 2 min, 3 min, Iba; values are today's `LENGTHS` / typed-minutes values (`short`, `60s`, `90s`, `120s`, `180s`, typed).
- Phone first: tap targets ≥ 44 px (`touch:` variant), inputs 16 px.
- Nothing the form does today is lost: own script (with its live reading), style, voice, episodes, the link-retell hint, errors and kept values after a failed submit.
- No creatory text, logo, names, images or videos in the repo or on the site.
- `web`: `npm test`, `npm run lint` and `npm run build` pass; `worker`: `npm test` passes; viral-short: `python -m unittest test_voicebox_tts` passes.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

- A failed submit (server error) keeps every value, including the chosen Uri chip and length chip.
- A reel made before this change (no `uri`) shows, edits and renders as before; the worker's prompts add no Uri line.
- The own-script path: with a script, the length chips step aside exactly as `LengthField` does today.
- The reel page of a reel still waiting for script approval, of one rendering, of one done, of one failed: the pipeline shows the right row as now.
- On a 360 px wide phone the Uri row and the length chips wrap without overflowing.

---

### Task 1: The look

**Files:** Modify `web/app/globals.css`, `web/app/layout.tsx` (font), and any component whose hard-coded colours fight the new tokens (grep for `night`, `dusk`, `#090c29`, `rgb(60 50 140`).

- [ ] **Step 1:** Tokens: background #09090b, cards #141417 with `border-white/10`, text #f4f4f6 (keep the token names `night`, `dusk`, `cream` so every class follows; add `--color-ink` only if needed); body without the blue/gold glows (one faint gold glow at the top right at most); `--font-sans` Plus Jakarta Sans via next/font (weights 400–800), the serif kept only for the brand wordmark if `Brand.tsx` uses it.
- [ ] **Step 2:** Utilities: `btn-gold` → white pill primary (`rounded-full bg-white text-black`, a soft white glow on hover); `btn-ghost` → dark pill (`rounded-full bg-white/5 border-white/10`); `card` → `rounded-2xl border-white/10 bg-dusk` with no blue tint; `field` → black inside (`bg-black/60`), `rounded-xl`, focus ring white/30; a new `chip` utility (pill, `aria-checked`/`:checked` state white) and `seg` (segmented row container). Gold stays on headings' key words (`text-gold`), progress bars and links.
- [ ] **Step 3:** `npm run build`, then look at every page (`/`, `/reels/[id]`, `/dashboard`, `/reports`, `/code`, `/account`, `/login`) at 390 × 844 and 1280 × 800 with `next start` and Playwright screenshots (sign in with the local test setup the repo already uses for its screenshots, or render the components with fixture data if there is none); fix anything unreadable.
- [ ] **Step 4:** Commit: `feat(web): a near-black studio with gold accents`.

### Task 2: Uri, from the form to the PC

**Files:** Create `supabase/migrations/20261218000000_reel_uri.sql`; modify `web/lib/reel.ts` (+ `reel.test.ts`), `web/app/actions.ts`, `worker/lib/reel.mjs` (+ `worker/test/reel.test.mjs`).

**Interfaces:**
- Produces: `URI: { value: Uri; label: string; hint: string }[]` and `parseUri(value: string): Uri | null` in `web/lib/reel.ts`; the `reels.uri` column; `createReel` reads form field `uri` (empty allowed → null); `scriptPrompt` and `renderPrompt` in `worker/lib/reel.mjs` add `Uri: <line>` only when `reel.uri` is set.

- [ ] **Step 1:** Tests: `parseUri` accepts the four values and rejects others; `createReel`'s row carries `uri` (or null); `scriptPrompt` with each Uri contains its rule line and the spoken-Tagalog rules (spec goal 5, third bullet), and without Uri contains neither; `renderPrompt` with `nakakatakot` asks for `--hinto kuwento`, with any other Uri `--hinto mabilis`, without Uri says nothing about `--hinto` (the render-prompt part lands in Task 5; test it there).
- [ ] **Step 2:** Run both suites: the new tests fail.
- [ ] **Step 3:** Migration: `alter table public.reels add column uri text check (uri in ('araw-araw','misteryo','nakakatakot','paliwanag'));` plus a comment line like the earlier migrations. Implement `URI`, `parseUri`, the action, the script-prompt lines (spec goal 3 and the spoken-Tagalog rules of goal 5) and the post-kit line for Paliwanag.
- [ ] **Step 4:** Both suites pass.
- [ ] **Step 5:** Commit: `feat: the story's kind (Uri) goes from the form to the script`.

### Task 3: The story maker card

**Files:** Modify `web/components/NewReelForm.tsx`, `web/components/LengthField.tsx` (chips), and `web/app/(studio)/page.tsx` only if the card's placement needs it.

**Interfaces:** Consumes `URI`, `parseUri` (Task 2). The form still posts `topic`, `uri`, `notes`, `length`, `language`, `engine`, `voice`, `kind`, `script`.

- [ ] **Step 1:** Build the card as spec goal 2 lays out: header with Sparkles and the language select; Topic beside the Uri segmented row (radio inputs styled as chips; stacked under Topic on phones); "Gusto mo" (`name="notes"`) with the hint of the chosen Uri; length chips (radio inputs, "Iba" reveals the minutes box) — `LengthField` becomes this chip row so the episode form that uses it keeps working; the white pill "Isulat ang kwento" (or "Gawin ang video mula sa script ko" with a script); "Iba pang ayos" (`<details>`) holding the own-script box, Style, Voice and Isang kwento / May episodes with their hints; the three small step cards under the card. Folded open state stays as today (one button "Bagong reel" until opened).
- [ ] **Step 2:** Keep every value after a failed submit (`state.values`), including `uri` and the chip chosen.
- [ ] **Step 3:** `npm test`, `npm run lint`, `npm run build`; screenshots at 360, 390 and 1280 wide, closed and open, with and without a script, each Uri; look at them.
- [ ] **Step 4:** Commit: `feat(web): the story maker card`.

### Task 4: The pipeline on each reel

**Files:** Modify `web/components/RenderProgress.tsx`, `web/lib/reel.ts` (`renderProgress` or a new `pipeline(reel, now)` + tests), `web/app/(studio)/reels/[id]/page.tsx`.

**Interfaces:** Produces `pipeline(reel, now) → { done: number; total: number; percent; minutesLeft; status: string; rows: { n; label; note; badge: 'Auto' | 'Ikaw'; state: 'done' | 'now' | 'next' | 'failed'; took; ago }[] }`.

- [ ] **Step 1:** Tests for `pipeline`: a reel writing its script (row 1 now), waiting for approval (row 2 now, badge Ikaw), recording the voice (rows 1–2 done, row 3 now), each later step, done (all done), failed (the step it failed on marked failed); the minutes left match today's `renderProgress` for the render rows.
- [ ] **Step 2:** Run: fails. Implement until it passes.
- [ ] **Step 3:** Rebuild `RenderProgress` in the spec's manner (n / N, thin gold bar, status pill, numbered rows with check / spinner / ring, notes, badges, times) and use it on the reel page for every state where today's page shows progress or the approval step; `ThinProgress` in the list stays a thin bar.
- [ ] **Step 4:** `npm test`, lint, build; screenshots of the reel page in each state; look at them.
- [ ] **Step 5:** Commit: `feat(web): each reel's steps, numbered`.

### Task 5: The voice (sample first, then the default)

**Files:** Modify `.claude/skills/viral-short/voicebox_tts.py` (+ `test_voicebox_tts.py`), `.claude/skills/viral-short/SKILL.md` (voice step), `worker/lib/reel.mjs` (render prompt, + test).

- [ ] **Step 1:** Tests: `pause_before` and `line_rest` with `hinto='mabilis'` stay within 0.18–0.32 s (a question or a turn word at the top of the range, never below 0.18); with the default they return exactly today's values.
- [ ] **Step 2:** Implement `--hinto kuwento|mabilis` (default `kuwento`).
- [ ] **Step 3:** The A/B sample: the same 5 lines of a short Araw-araw script written in the spec's spoken style, voiced twice, with today's settings and with `--hinto mabilis --speed 1.15`, saved as `boses-luma.wav` and `boses-bago.wav` (and the same as .mp3 for the phone) in `Kwentong Bayan Videos/boses-sample/`. Run Voicebox in the background with the 2 h timeout. Commit steps 1–2, then stop and report: the controller asks the owner.

Execution order: Task 5 steps 1–3 run first, so the owner can listen while Tasks 1–4 are built; Task 5 steps 4–5 run last, after the owner's OK.
- [ ] **Step 4 (after the owner's OK):** the render prompt passes `--hinto mabilis` (every Uri but Nakakatakot) and `--speed 1.15`, and SKILL.md's voice step says so; tests for the prompt lines; worker tests pass.
- [ ] **Step 5:** Commit: `feat(voice): a quicker, tighter narrator for everyday stories`.
