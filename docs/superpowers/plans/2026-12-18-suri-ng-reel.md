# Suri ng reel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A check of the planned bayan reel before it renders, and an audit of every finished reel, both followed by the worker.

**Architecture:** The bayan page gets `window.suri(t)` (poses a shot, checks its people with rays and projection, draws
nothing); `render.mjs suri` steps it every 0.25 s and reports. A standard-library Python script audits any mp4 with
ffmpeg. The two `SKILL.md` files make both part of the steps, with a fix loop of at most 3 rounds.

**Tech Stack:** three.js 0.169 in Chrome via Playwright (bayan engine), Node test runner, Python 3 stdlib + ffmpeg.

**Spec:** `docs/superpowers/specs/2026-12-18-suri-ng-reel-design.md`

## Global Constraints

- A render's pixels never change: `node render.mjs stills` of the engine template at 1.0,6.0,12.0,18.5 is byte-identical before and after.
- Levels are exactly `MALI` (exit 1) and `BABALA` (never fails); output lines as the spec shows.
- `render.mjs suri` draws no frames (`composer.render` is never called in the pass).
- `suri_video.py` uses only the Python standard library and ffmpeg/ffprobe.
- No personal paths or ids in committed files (the repo is public).
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

- A seated person on a chair, a person on a bed, a rider on a motorcycle, a person inside a jeepney: no `MALI`.
- A shot filmed through window grills or past a post: the face-hidden check must not fire on bars.
- A person walking into the frame from the side: no `MALI`.
- A reel with a planned dip to black in the middle (`FADES`): no `MALI` from the audit.
- A shot whose `update` throws at one time: the pass reports it and goes on.

---

### Task 1: `render.mjs suri` (bayan engine)

**Files:**
- Create: `.claude/skills/bayan/engine/src/suri.js`, `.claude/skills/bayan/test/suri.test.mjs`
- Modify: `.claude/skills/bayan/engine/render.mjs`, `.claude/skills/bayan/engine/src/main.js` (split `renderAt`, add `window.suri`), `.claude/skills/bayan/engine/src/tauhan.js` (`root.userData.tao = P`, `P.pose`), `.claude/skills/bayan/engine/src/kamera.js` (export what `checkFaces` uses, without changing its warnings)
- Modify: `.claude/skills/bayan/SKILL.md` step 6

**Interfaces:**
- Produces: `window.suri(t) → { t, shot, findings: [{ check, who, value, mali }] }` (per-sample raw findings; `mali` true when the finding can become `MALI` given its duration rule); `src/suri.js` exports `pagsamahin(samples, step) → [{ check, who, shot, from, to, level, text }]` and `buod(ranges) → string` (the printed report).

- [ ] **Step 1:** Write `test/suri.test.mjs`: back-to-back samples of the same check and person merge into one range; a gap of one step splits it; the spec's duration rules give `MALI`/`BABALA` (face under captions 0.75 s → BABALA, 1.0 s → MALI; floating 0.5 s → MALI; face cut at the side never MALI; page error → MALI); `buod` lists MALI first and ends with the count line.
- [ ] **Step 2:** Run `node --test .claude/skills/bayan/test/` — the new tests fail.
- [ ] **Step 3:** Implement `src/suri.js` (pure, no three.js import) until they pass.
- [ ] **Step 4:** Implement the marks in `tauhan.js`, the split in `main.js`, the checks in the page (`window.suri`) as the spec's table says, and the `suri` mode of `render.mjs` (prints `buod`, writes `suri.json`, exit code).
- [ ] **Step 5:** Pixel guard: stills of the template at 1.0,6.0,12.0,18.5 before and after are byte-identical (`cmp`).
- [ ] **Step 6:** Run `node render.mjs suri` on the engine template and on at least two recent bayan reels (copies in a scratch folder with the new engine files). For every `MALI` and a sample of `BABALA`, take a still at that time and look at it. Tune only as the spec allows; record each change and why.
- [ ] **Step 7:** `SKILL.md` step 6 as the spec's section 3 says.
- [ ] **Step 8:** Commit: `feat(bayan): check the planned reel before it renders`.

### Task 2: `suri_video.py` (all engines)

**Files:**
- Create: `.claude/skills/viral-short/suri_video.py`, `.claude/skills/viral-short/test_suri_video.py`
- Modify: `.claude/skills/viral-short/SKILL.md` step 6 (and step 7's post kit: the "Hindi naayos" list)

**Interfaces:**
- Produces: `suri_video.py <mp4> [--out <dir>]` → `audit_sheet.jpg`, `audit.json` (`{ duration, frames: [t…], checks: [{ check, level, text }] }`), exit 1 on MALI. Pure functions: `oras_ng_frame(duration) → [t…]`, parsers for `blackdetect`, `freezedetect`, `ebur128` summary and `silencedetect` stderr, and `suriin(info) → [checks]`.

- [ ] **Step 1:** Write `test_suri_video.py` (same style as `test_music.py`): frame times for 20 s, 45 s and 120 s (0.5 s first, last = duration − 0.05, no gap > 8 s, ≤ 16); each parser on a captured ffmpeg stderr sample; the spec's rules (black at 0.2 s → MALI, black at 10 s → BABALA, true peak −0.4 → MALI, −1.5 → nothing).
- [ ] **Step 2:** Run `"$PY" -m unittest test_suri_video` from the skill folder — fails.
- [ ] **Step 3:** Implement until it passes.
- [ ] **Step 4:** Run it on two finished reels in the videos folder and look at each `audit_sheet.jpg`. Make sure the labels draw on this PC.
- [ ] **Step 5:** `SKILL.md` steps 6 and 7 as the spec's section 3 says.
- [ ] **Step 6:** Commit: `feat(viral-short): audit every finished reel`.
