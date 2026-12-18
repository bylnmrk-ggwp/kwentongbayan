# Suri ng reel: a check before the render, an audit after it

## Why

On 2026-12-18 the owner read what the "Aklatan ni Jarvis" 2.5D engine's skill does and asked that two of its habits become
part of how every reel is made, so reels come out better:

1. a check of the planned video before it is rendered, which stops the render when something is physically wrong (a
   person floating, two people inside each other, a face cut by the frame or under the captions);
2. an audit after the render: frames pulled from the finished video at set points into one labelled sheet that is looked
   at, with automatic checks, and a fix, re-render and re-audit loop of up to 3 rounds.

Today the bayan steps have only stills picked by hand (step 6) and a `checkFaces` warning a shot must call itself; the
viral-short check (step 6) makes an 8-frame contact sheet with `anim.py`, which lives in an untracked folder.

## Goals

- `node render.mjs suri` in the bayan engine: steps through the whole reel every 0.25 s without drawing frames, checks
  every person in every shot, prints each problem with its time, shot and person, writes `suri.json`, and exits 1 when
  any problem must be fixed (`MALI`). Shorter or doubtful ones are `BABALA` (warnings) and never fail.
- `suri_video.py` in the viral-short skill, for every engine: an audit sheet of the finished mp4 and automatic checks
  of its picture and sound, `audit.json`, exit 1 on `MALI`.
- The steps that the worker follows (bayan `SKILL.md`, viral-short `SKILL.md`) run both, fix what they find, and loop at
  most 3 times; what is still wrong after that is listed in `post.md` so the owner sees it, and the reel still ships.

## Non-goals

- No check that needs a model or a network. No change to the website.
- The pre-render check is for the bayan engine only (it reads its 3D scene). Other engines get the audit only.
- Nothing is fixed automatically: the checks report, the worker (Claude following the skill) fixes the shots.

## Anti-goals

- A check that cries wolf. The worker runs unattended; a false `MALI` costs a fix round and can push it to break a good
  shot. Every `MALI` rule must be one a person looking at the still would agree with; anything doubtful is `BABALA`.
- A slower render: the pre-render pass must not draw frames, and must not change a single pixel of any render.

## 1. Before the render: `node render.mjs suri [step]` (bayan)

`render.mjs` gets a third mode. It loads the page as today, then for t = 0, step, 2·step, … < DURATION (step 0.25)
calls `window.suri(t)`, collects its findings, merges them, prints them and writes `suri.json` in the reel folder.

`main.js`: `renderAt` is split so the part that poses the shot (find the shot, `update(lt, t)`, camera aspect, the sky,
`updateMatrixWorld`, cards turned to the camera) is one function used by both `renderAt` and `window.suri(t)`.
`window.suri(t)` poses the shot and runs the checks; it never calls `composer.render`. Console errors and page errors
seen during the pass are findings too.

`tauhan.js`: two marks so the checks can find people and their pose: `root.userData.tao = P`, and `draw()` keeps the
pose it resolved as `P.pose` (the object, after a function pose is called). People `banyo.js`'s `higa` lays down keep
the mark.

The checks, per sample, for each person whose root is visible (it and every parent `visible`) and on screen (any part of
the card's box projects inside the frame):

| Check | How | MALI when | else |
|---|---|---|---|
| face under the captions | head point (kamera.js's `headOf`) projected; y > `CAP_TOP` | ≥ 1.0 s, head drawn ≥ 30 px | BABALA |
| face cut at the top | projected y < 50 | ≥ 1.0 s, head ≥ 30 px | BABALA |
| face cut at the side | x < 40 or x > W − 40 | never (people walk in and out) | BABALA if ≥ 1.0 s |
| face hidden | rays from the camera to the head centre and 4 points ±0.4 head radius; a hit on an opaque visible mesh (not a person's card, not `transparent`, not `alphaTest` > 0, not a Line, Points or Sprite) closer than the head − 0.15 m | 4 of 5 rays blocked ≥ 1.0 s, head ≥ 30 px | BABALA |
| floating | ray straight down from 0.3 m above the root; gap from the feet to the first surface below (same mesh filter, also skipping the person's own card and shadow) > 0.08 m | ≥ 0.5 s | BABALA; no surface at all below: BABALA |
| sinking | that first surface is above the feet by > 0.05 m | never | BABALA if ≥ 0.5 s |
| two people inside each other | roots closer than 0.30 m on the ground (x, z), both on screen | ≥ 0.5 s | BABALA |
| camera through a person | camera closer to a card than `near` + 0.05 m | any | |
| broken numbers | camera or a person position is NaN | any | |
| page errors | console error or page error during the pass | any | |

Skipped, so they never cry wolf: floating and sinking for a person whose root's parent is not the shot's scene (riding,
carried, inside a jeepney), whose pose has `sakay`, `higa` or `lipad`, or who has no `harap` (laid down); overlap when
either pose is `yakap`, or one is the other's parent. A shot can switch every check off for one person with
`p.root.userData.suri = false`, and the reason goes in a comment beside it.

Findings with the same check and person in back-to-back samples merge into one range (`t 3.25–4.50`). Output, one line
each, `MALI` first:

```
MALI   t 3.25-4.50  shot 2  nanay: the face is under the captions (y 912)
BABALA t 9.00-9.25  shot 4  tatay: floating 0.11 m
suri: 1 MALI, 1 BABALA (suri.json)
```

The pure part (merging samples into ranges, the duration rules, the summary) lives in `src/suri.js` with node tests;
the three.js part (rays, projection) runs in the page.

## 2. After the render: `suri_video.py <mp4> [--out <dir>]` (viral-short, all engines)

Python 3 standard library and ffmpeg/ffprobe only (the kit's venv has no Pillow). It writes `audit_sheet.jpg` and
`audit.json` next to the mp4 (or in `--out`), prints one line per check, and exits 1 on any `MALI`.

**The sheet.** Frames at 0.5 s, 25 %, 50 %, 75 % and 95 % of the duration, then more frames halfway into any gap still
longer than 8 s, then the last frame (duration − 0.05 s); at most 16. Each frame 270 × 480 with the red safe area that
`anim.py sheet` draws (the same numbers), and a strip under it with its time and percent (`15.0 s · 25 %`), 5 a row.
If no font is found for the labels, the sheet has no text and the times are printed instead.

**Automatic checks:**

| Check | MALI | BABALA |
|---|---|---|
| size | not 1080 × 1920 | fps not 30 |
| sound | no audio stream | audio and video lengths differ by > 0.15 s |
| black picture (`blackdetect`, d ≥ 0.25 s) | touches the first 0.5 s or the last 0.7 s | anywhere else (a planned dip to black is allowed) |
| frozen picture (`freezedetect`, ≥ 2.5 s) | | any |
| loudness (`ebur128`, peak) | true peak > −1.0 dBTP | integrated outside −16…−12 LUFS |
| start | | the voice starts later than 0.6 s |
| end | | the sound after the last voice is shorter than 0.2 s or longer than 1.0 s |

The pure parts (picking the times, parsing ffmpeg's output, the rules) have unit tests in `test_suri_video.py`.

## 3. The steps

- bayan `SKILL.md` step 6 (Stills) gains: run `node render.mjs suri`. Exit 1 is a `MALI`; exit 2 (`suri: error: …`)
  is the check failing, not the reel: note it in `post.md` and render (a reel with no people at all gets "no people
  found" and just renders, with nothing in post.md; a reel made before 2026-12-18 has no check and skips it). Take a
  still at every `MALI`, and for the `BABALA` one per shot and person (none for `side`), only for new ranges in later
  rounds. Fix every `MALI`; one the still shows is staged on purpose (a jump, a ghost that floats, a face behind a
  held-up book) is marked instead (a pose with `lipad: true`, or `p.root.userData.suri = false` with the reason in a
  comment) and counts as fixed. Re-run; at most 3 rounds, then render.
- viral-short `SKILL.md` step 6 (Check): `suri_video.py` replaces the `anim.py sheet` line. Exit 2 is the tool failing;
  check lines printed before it still count. Look at `audit_sheet.jpg` with a short list (the hook's subject in the
  first frame; faces and props inside the red frame and above the captions; nobody floating, cut, doubled or inside a
  wall; no broken or blank picture; the last frame is a striking picture). Fix and re-audit: at most 3 rounds. A sound
  or size `MALI` (true peak, no audio, picture size) and a length mismatch are fixed by a re-mux only; a re-render is
  only for a picture `MALI` or something clearly broken in the sheet.
- The time stop: the worker's render prompt says how many minutes the whole job has (the same as its timeout, capped at
  Node's longest timer). The rounds of either check stop early when the next fix would leave fewer than about 15
  minutes: for bayan's check, the render still to come (about 0.3 s a frame) plus 15 minutes; for the audit, a re-mux
  needs only the 15 minutes and a re-render as long as the first render took.
- What is still `MALI` when the rounds stop goes in `post.md` under "Hindi naayos" with its time, with a check that
  failed (exit 2), and the reel is still delivered.
- The face checks skip a person drawn from behind by tauhan.js's pixel-free mark `P.likod` (`likod`, and the
  three-quarter back view `pahilisLikod` of the walking branch).

## Left to the builder

- The exact thresholds above may move after running the check on the engine's template and recent bayan reels, if a
  rule flags a shot that looks fine in its still. Each change and its reason goes in the report.
- How to find the font for the labels on this PC.
