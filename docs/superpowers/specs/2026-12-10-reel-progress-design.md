# Live progress for a reel being made

Approved 2026-12-10. A small change: this records what was agreed in the conversation.

## Why

While the PC makes a video, the website only says "Making the video" for about 20 minutes. The owner wants to see,
without asking anyone, which step the reel is on and about how long is left.

## What the owner sees

On the reel page, while the status is `rendering`, the page reloads every 5 seconds and shows:

```
Making the video                          62%
███████████████░░░░░░░░░░    about 7 min left
✓ Voice recorded                     3 min
● Animating the scenes     started 6 min ago
○ Drawing the video
○ Titles and caption
○ Logo and upload
```

The reels list shows a thin version of the bar (percent only) for a reel being made.

## Goals, non-goals

- Goal: a step list, a bar and a time-left guess, updated by itself, for the video stage.
- Non-goal: progress inside the script stage (2 to 5 minutes, one step); its message stays as it is.
- Non-goal: instant push (Supabase Realtime). Steps change every few minutes; a 5-second reload looks the same and
  has fewer parts.
- Anti-goal: progress must never slow, block or fail a render. Writing a step is best-effort.

## Approaches considered

1. **Picked: the worker watches the reel folder.** Each step leaves files: `audio/lines.json` once the voice is
   recorded, `seg/` or `silent.mp4` once frames are being drawn, `<slug>.mp4` once the video exists. The worker checks
   every 10 s while Claude works, saves the furthest step reached, then sets the last step itself before its own
   logo-and-upload work. Deterministic: it does not depend on Claude remembering to report.
2. Claude writes a progress file at each step (told so in the render prompt). Rejected: depends on Claude following
   one more instruction; a missed write freezes the bar.
3. Supabase Realtime push to the browser. Rejected for now (see non-goals).

## Design

- **Database** (`reels`): `step` text, null or one of `voice`, `animation`, `frames`, `post`, `upload`; `step_times`
  jsonb, `{step: start time}`. A before-update trigger owns `step_times`: when `step` changes, it adds the new step
  with the database's `now()` (a wrong PC clock cannot skew it, as with the heartbeat); when `step` goes null it clears
  them; nothing else can change `step_times`.
- **Worker**: at render start it saves step `voice`; while Claude runs it checks the folder every 10 s and saves a step
  only when it moves forward (never back). After Claude exits it saves `upload`, then the finished or failed save clears
  `step`. `recover()` also clears `step` on a reel it puts back. Step writes are one try, errors logged and ignored.
  The folder is wiped at render start, so files from an earlier try never count. Template files copied in by the
  skill don't include `audio/lines.json` (the skill empties `audio/`).
- **Website**: `Reel` gains `step` and `step_times`. A pure `renderProgress(step, stepTimes, now)` gives the current
  step, the percent and the minutes left from typical step lengths (voice 3, animation 12, frames 3, titles 1,
  upload 1 minutes; about 20 in all, from the Pinya and Bakunawa renders). The current step counts toward the percent
  up to 90% of its typical length, so the bar never claims a step is done early, and the percent stays under 100 until
  the reel is done. Time left is at least 1 minute. Done steps show how long they took when both times are known.
- A reel rendered by a worker from before this change has no step: the page shows the first step with no times.

## Left to the builder

Labels and styling within the site's existing look (gold bar on the dark card), file placement, test shapes.
