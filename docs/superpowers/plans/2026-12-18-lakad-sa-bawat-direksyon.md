# Walking in every direction: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bayan people walk toward, away from, sideways and diagonally to the camera with planted feet,
and sit down, stand up, lie down and get up as smooth moves (Part 2). The engine
picks the drawing from the walk heading and the camera. Six walk shots join `kamera.js`. All of it is shown in
references and a test reel before reels are told to use it.

**Architecture:**
- **`engine/src/lakad.js`** (new) holds the walk math: styles, limb projection, the view pick, path sampling and
  `lakadSa`. It has no imports and no DOM, so Node tests it.
- **`tauhan.js`** draws:
  - walk poses projected in every view but `gilid`;
  - two diagonal views built on the front and back drawings;
  - the automatic view, chosen in `root.userData.harap(camera)`.
- **`kamera.js`** gets `lakadKuha`, built on `follow()`.
- **Drawing checks** run in the existing browser lab (`references/bayan-assets/_lab/tauhan`). The lab compares every
  existing drawing against a baseline captured before any change.

**Tech stack:** three.js 0.169 (canvas 2D cards), Node 26 `node --test`, Playwright + Chrome (lab sheets and the
renderer), ffmpeg.

**Spec:** `docs/superpowers/specs/2026-12-18-lakad-sa-bawat-direksyon-design.md`. Read it first. This plan argues from
it.

## Paths

- `$ROOT` = `C:/Users/user1/Desktop/TEST`, the main folder. It stays on `main`.
- `$WT` = `$ROOT/.claude/worktrees/lakad`, a git worktree on branch `feat/lakad-bawat-direksyon`. All code changes
  happen here. The worker makes reels from `$ROOT`'s engine and ff-merges `origin/main` into `$ROOT`, so `$ROOT` must
  not hold half-done engine code or sit on a feature branch.
- `$ENG` = `$WT/.claude/skills/bayan/engine`.
- `$LAB` = `$ROOT/references/bayan-assets/_lab/tauhan` (gitignored, lives only in `$ROOT`).
- `$KLAB` = `$ROOT/references/bayan-assets/_lab/kamera`.
- `$KIT` = `$ROOT/claude-animation-skills/kit`. `$KIT/node_modules` has three and playwright.

## Global constraints

- **Pixel-identical.** Every look × existing pose × `harap`/`gilid`/`likod`, in `bilog` and `dati`, and walk poses in
  `gilid`, draw exactly as before. The only exception is walk poses (`lakad`, `takbo`) in `harap`/`likod`.
- **Every shot's `update(t)` depends only on `t`.** `lakadSa`, the view pick and `lakadKuha` carry nothing between
  frames.
- **The view thresholds** are on |angle between heading and camera direction|:

  | Angle | View |
  |---|---|
  | under 22.5° | `harap` |
  | under 67.5° | `pahilis` |
  | under 112.5° | `gilid` |
  | under 157.5° | `pahilisLikod` |
  | otherwise | `likod` |

  These are hard thresholds, with no hysteresis.
- **Mirroring.** `harap` and `likod` keep the `flip` they are given (default 1). `pahilis`, `gilid` and
  `pahilisLikod` take `flip` from the angle's sign. A `hawak` prop stays in the arm the view draws as `R`.
- **Diagonal poses.** Walk and run poses use both diagonals. These poses never use a diagonal: seated `upo` and
  `upoYakap` (allowed `harap`/`gilid`/`likod`), and side-only `yakap`, `luhod` and `sakay` (allowed `gilid`). Every
  other pose uses its front angles and IK points on the narrower body.
- **An explicit `view` in `set()` wins** over the automatic pick.
- **Scope.** Only `.claude/skills/bayan/engine` and `.claude/skills/bayan/docs` change in PR 1. SKILL.md and
  `engine/src/shots.js` change only in PR 2, after the owner's OK on the test reel. Old reels are not touched.
- **The repo is public:** no personal paths, emails or ids in committed files.
- **Commits** end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. PR bodies end with
  `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.

## Review focus

1. **A heading near ±180° against a camera near ∓180°** must give `harap`, not `likod` (angle wrap). The test is in
   Task 3.
2. **A camera straight above a walker** (`aerial`): no NaN and a steady view. On the ground the camera's direction is
   almost zero, so the pick falls back to the camera's look direction. The test is in Task 3.
3. **A path with one point, zero length, or `bilis` 0:** the person stands in `pose` at that point, with no NaN. The
   test is in Task 3.
4. **A person whose root sits in a rotated parent** (a group, a jeepney): `papunta` is in the parent's space, and the
   pick adds the parent's world yaw. The check is in Task 6.
5. **A `pip` camera at another angle in the same frame:** the main render shows the main camera's view, and the pip
   shows its own. The check is in Task 6.

---

### Task 0: Santa additions first, then the worktree

**Files:** the 4 modified files already in `$ROOT`'s working tree:
- `.claude/skills/bayan/docs/hayop.md`
- `.claude/skills/bayan/docs/tauhan.md`
- `.claude/skills/bayan/engine/src/hayop.js`
- `.claude/skills/bayan/engine/src/tauhan.js`

- [ ] **Step 1:** In `$ROOT`, run `git diff --stat`. It must list only those 4 files (80 insertions, 2 deletions).
  Then:
  ```bash
  git switch -c feat/santa-props
  git add <the 4 files>
  git commit -m "feat(bayan): Santa hats and suit, hood, mitre, reindeer"
  git push -u origin feat/santa-props
  gh pr create --base main
  ```
  The body says these came from the Santa reel.
- [ ] **Step 2:** Run `gh pr checks <n>` until every check is SUCCESS.
  - Create `~/.claude/.pr-merge-ok` and `~/.claude/.pr-merge-ok-review` in a Bash call of their own.
  - Then run `gh pr merge <n> --merge && git switch main && git pull --ff-only origin main && git branch -d feat/santa-props && git push origin --delete feat/santa-props`.
  - Tell the owner the markers were used.
- [ ] **Step 3:** Create the worktree and the dependency link:
  - `git worktree add .claude/worktrees/lakad -b feat/lakad-bawat-direksyon origin/main`
  - Then a junction from `$ENG/node_modules` to `$KIT/node_modules`, made with `New-Item -ItemType Junction` as in
    SKILL.md step 1.
- [ ] **Step 4:** Move the spec and this plan from `$ROOT/docs/superpowers/` into the same paths in `$WT`, then commit
  `docs: walking in every direction, design and plan`.

### Task 1: The baseline and the lab sync

Capture the baseline from the engine as it is on `main`, before any change.

**Files:**
- Create: `$LAB/sync.sh`. It runs `cp "$ENG"/src/{tauhan,ink,lakad}.js "$LAB/src/" 2>/dev/null; true`: `lakad.js`
  does not exist yet.
- Modify: `$LAB/src/sheet.js`, adding the kinds `baseline` and `compare`.
- Modify: `$LAB/sheet.mjs`. A result that starts with `{` is written as JSON to `<out>`.
- Output: `$LAB/baseline.json`.

**Interfaces:**
- Produces: `node sheet.mjs baseline baseline.json` and `node sheet.mjs compare baseline.json`. `compare` prints
  `compare: N cases, M differ` followed by the first 40 differing keys.

- [ ] **Step 1:** Add the `baseline` kind. It hashes the pixels with SHA-256 via `crypto.subtle.digest`, giving
  `{ key: hex }`. The cases:
  - Every look in `LOOKS`.
  - Plus the `extra` list the `regress` kind already uses, spread on `LOOKS.dalaga`.
  - × both `estilo` (`bilog`, `dati`), `res: 300`.
  - × every pose name in `POSES`, `t: .4`.
  - × `harap`/`gilid`/`likod` × flip 1.
  - Plus, per look, these states:
    - `{ view: 'gilid', pose: lakad(1.3) }`
    - `{ view: 'gilid', pose: takbo(2), flip: -1 }`
    - `{ view: 'gilid', pose: lakad(4.1, .6) }`
    - `{ pose: 'tayo', flip: -1 }`
    - `{ hawak: 'telepono', pose: 'takipBibig' }`
  - The key is `look|estilo|pose|view|flip|i`.
- [ ] **Step 2:** Add `compare`. It draws the same cases, hashes them, and reports the keys whose hash differs from
  the file. The page reads the file through `fetch('baseline.json')`.
- [ ] **Step 3:** Run the capture with the sync pointed at `$ROOT`'s engine, then compare:
  ```bash
  ENG=$ROOT/.claude/skills/bayan/engine sh sync.sh
  node sheet.mjs baseline baseline.json
  node sheet.mjs compare baseline.json
  ```
  Expected: `compare: N cases, 0 differ`, with N in the thousands. Run `compare` twice to prove it is deterministic.
- [ ] **Step 4:** The lab is gitignored. Nothing to commit. Note N in the task report.

### Task 2: `lakad.js` walk math (styles and projection)

**Files:**
- Create: `$ENG/src/lakad.js`
- Create: `$ENG/test/lakad.test.mjs`
- Modify: `$ENG/src/tauhan.js`. Delete `limbPts`, `lakad` and `takbo` there, import them from `./lakad.js`, and add
  `export { lakad, takbo } from './lakad.js'` so `shots.js` imports still work.

**Interfaces:**
- Produces, all exported from `lakad.js`:
  - `limbPts(ox, oy, side, a1, a2, l1, l2)`: moved unchanged.
  - `ISTILO`: the styles `{ karaniwan, mabagal, pagod, masaya, takot, pasan, takbo }`. Each is
    `{ haba, tuhod, yuko, braso, siko, bobK, bobC, lean, bilis, arms? }`:
    - `haba`: the leg swing amplitude (rad).
    - `tuhod`: the swing knee bend.
    - `yuko`: a constant knee bend.
    - `braso`: the arm swing.
    - `siko`: the elbow bend.
    - `bobK`, `bobC`: bob = `(1 - cos(haba·k·|sin p|))·bobK − bobC·|cos p|`.
    - `lean`: the lean, × k.
    - `bilis`: the default speed in m/s.
    - `arms`: an optional fixed arm pose (`pasan`).
  - `lakad(p, k = 1, istilo = 'karaniwan')` → `{ legs, arms, bob, lean, lakad: true, istilo }`.
  - `takbo(p, k = 1)`, which is the same as `lakad(p, k, 'takbo')`.
  - `walkLimb(ox, oy, a1, a2, l1, l2, psi)`: the same return shape as `limbPts`.
  - `PSI = { harap: 0, pahilis: π/4, gilid: π/2, pahilisLikod: 3π/4, likod: π }`.
  - `hakbangHaba(istilo, k, binti)` → metres per stride (one full 2π cycle).
  - `paaHarap(pose, leg, binti)` → the foot's forward offset in metres.

- [ ] **Step 1: Write the failing tests** in `lakad.test.mjs`, run with `node --test test/` from `$ENG`:
  - `lakad(p, k)` legs, arms and bob equal the old formulas, within 1e-12, for p in 0..2π step .1 and k ∈ {1, .6}.
    Copy the old functions into the test as the oracle. The same holds for `takbo` against its old formula. This keeps
    `gilid` pixel-identical.
  - `walkLimb(0, -.355, a1, a2, .18, .17, Math.PI/2)` deep-equals `limbPts(0, -.355, 1, a1, a2, .18, .17)` within
    1e-12, for a grid of a1, a2.
  - At `psi = 0`, every point's x equals `ox`, and the knee y equals `oy + cos(a1)·l1`. A forward-swung leg in the
    front view is shorter and its foot higher.
  - Every `ISTILO` style gives finite legs and arms for p in 0..2π.
  - `hakbangHaba('karaniwan', 1, .567)` equals `2·(paaHarap(lakad(π/2), 'L', .567) − paaHarap(lakad(3π/2), 'L', .567))`
    and is between .8 and 1.1 m.
- [ ] **Step 2:** Run `node --test test/`. Expected: FAIL, because `lakad.js` does not exist.
- [ ] **Step 3: Implement.**
  - `karaniwan` has `haba .42, tuhod .85, yuko 0, braso .45, siko .3, bobK .33, bobC 0, lean 0`.
  - `takbo` has `haba .72, tuhod 1.5, yuko .2, braso .85, siko 1.3, bobK .3, bobC .02, lean .12`.
  - The other styles' numbers are the builder's (spec, "Left to the builder").
  - Legs:
    - L = `[haba·k·sin p, −tuhod·k·max(0, cos p) − yuko]`;
    - R is the same with `−sin p`, `−cos p`.
  - Arms:
    - L = `[−braso·k·sin p, siko]`, R = `[braso·k·sin p, siko]`;
    - or the style's `arms`.
  - `walkLimb`:
    ```js
    // u sideways (L −, R +, as harap and likod draw them), f forward, y down; the shoulder or hip at (ox, oy)
    const f1 = Math.sin(a1) * l1, y1 = oy + Math.cos(a1) * l1, b = a1 + a2;
    const f2 = f1 + Math.sin(b) * l2, y2 = y1 + Math.cos(b) * l2;
    const X = f => ox * Math.abs(Math.cos(psi)) + f * Math.sin(psi);
    return [[X(0), oy], [X(f1), y1], [X(f2), y2], b];
    ```
  - `paaHarap(pose, leg, binti)` = `(sin(a1)·TH + sin(a1+a2)·SH)/(TH+SH)·binti`, with TH .18 and SH .17, the adult
    proportions. The ratio is the same for a child within 2%, so one ratio is enough.
- [ ] **Step 4:** Run `node --test test/`. Expected: all PASS.
- [ ] **Step 5:** Run `sh $LAB/sync.sh && node sheet.mjs compare baseline.json` and `node sheet.mjs regress`.
  Expected: 0 differ for both.
- [ ] **Step 6:** Commit `feat(bayan): lakad.js, walk styles and limb projection`.

### Task 3: `lakad.js` view pick, paths and `lakadSa`

**Files:**
- Modify: `$ENG/src/lakad.js`
- Modify: `$ENG/test/lakad.test.mjs`

**Interfaces:**
- Consumes (Task 2): `lakad`, `ISTILO`, `hakbangHaba`, `paaHarap`.
- Produces:
  - `VIEWS = ['harap', 'pahilis', 'gilid', 'pahilisLikod', 'likod']`.
  - `piliView(papunta, saKamera, { views = VIEWS, flip = 1, tingin = null } = {})` → `{ view, flip }`:
    - `papunta` is the heading in radians. 0 = +Z, π/2 = +X, the same convention as `atan2(dx, dz)`.
    - `saKamera` is `[dx, dz]`, the camera minus the person on the ground.
    - `tingin` is `[fx, fz]`, the camera's look direction on the ground, for the overhead fallback.
  - `daanSa(daan, s)` → `{ x, z, papunta }` at distance `s` along the polyline.
  - `lakadSa(p, t, { daan, bilis, istilo = 'karaniwan', simula = 0, pose = 'tayo', k = 1 })` →
    `{ tapos, layo, papunta, at(time) → { x, z, papunta }, p }`.
    - It uses `p.root.position` (x and z set, y kept), `p.set(o)` and `p.binti` (leg length in metres, from Task 4).
    - It calls `p.set({ t, pose, papunta })` with no `view`.

- [ ] **Step 1: Write the failing tests.**
  - **piliView boundaries.** Use `papunta = 0` and the camera at the angle `a` from the heading,
    `saKamera = [Math.sin(a), Math.cos(a)]`. Write the expected results as a table:
    | `a` | Expected |
    |---|---|
    | 22.4° | `harap` |
    | 22.6° | `pahilis` |
    | 67.4° | `pahilis` |
    | 67.6° | `gilid` |
    | 112.4° | `gilid` |
    | 112.6° | `pahilisLikod` |
    | 157.4° | `pahilisLikod` |
    | 157.6° | `likod` |
  - **The sign, with the heading +X** (`papunta = π/2`):
    - camera at +Z (`saKamera [0, 1]`) gives `{ view: 'gilid', flip: 1 }`;
    - camera at −Z gives `flip: -1`.
  - **`harap`/`likod` keep the given flip:** `piliView(0, [0, 1], { flip: -1 })` gives `{ view: 'harap', flip: -1 }`.
  - **Wrap:** heading 179° with the camera at −179° (`[Math.sin(-179°), Math.cos(-179°)]`) gives `harap`.
  - **Overhead:** `saKamera [0, 0]`:
    - with `tingin [0, -1]` (the camera looks toward −Z), it gives `harap`;
    - with `tingin [0, 0]`, it gives `harap` with the given flip, not NaN.
  - **Restricted views:**
    - `views ['harap', 'gilid', 'likod']`: 40° gives `harap`, 50° gives `gilid`;
    - `views ['gilid']`: every angle gives `gilid`.
  - **`daanSa`:**
    - On `[[0, 0], [4, 0]]` at `s = 2`: `{ x: 2, z: 0, papunta: π/2 }`.
    - At an L corner, the heading changes smoothly. Two samples .02 m apart differ by under .15 rad.
    - Past the corner's easing zone, it equals the next segment's heading.
  - **lakadSa: planted foot.**
    - Fake person: `p = { root: { position: {x:0, y:0, z:0, set(x,y,z){…}} }, set(o){ this.last = o }, binti: .567 }`.
    - On a straight `daan [[0, 0], [10, 0]]`, `bilis 1.2`: sample t every 1/120 s.
    - Planted foot: `R` while `cos(phase) > 0`, else `L`.
    - Its ground x = `root.x + paaHarap(pose, leg, binti)·sin(papunta)`.
    - Through one stance, the foot moves less than .01 m. Check every stance.
    - Run for all 7 styles.
  - **lakadSa: ends.**
    - Before `simula`: the person stands at `daan[0]` with `pose` `'tayo'`.
    - After `tapos`: at the last point, with the last heading.
    - At `tapos`, the root is within .005 m of the end.
    - The walk has a whole number of half strides, so it ends with both feet down: at the last walking frame, both
      knees are within .05 rad of the stance bend.
  - **lakadSa: purity.** Calling t = 3, 1, 3 gives deep-equal `p.set` arguments and positions for both calls at 3.
  - **Degenerate paths.** `daan [[2, 3]]`, `daan [[0, 0], [0, 0]]` and `bilis 0` give finite numbers: standing at the
    point with `pose`, and `tapos === simula`.
- [ ] **Step 2:** Run `node --test test/`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.**
  - **The view pick.** The angle is
    `wrap(atan2(dx, dz) − papunta)` into (−π, π].
    - Use `tingin` reversed when `hypot(dx, dz) < .05`.
    - The pick is the nearest allowed view to |angle| by `PSI`. With all views allowed, this is the same as the
      thresholds.
    - `flip` = angle < 0 ? 1 : −1, except `harap`/`likod`, which keep the given flip.
  - **Corners.** The heading is blended across each corner over ±`.15·bilis` metres with smoothstep. The position
    stays on the polyline.
  - **Stride and phase:**
    - `n = max(1, round(2·layo / hakbangHaba(istilo, k, binti)))` and stride = `2·layo/n`;
    - `phase = 2π·s/stride`, with `s = clamp(bilis·(t − simula), 0, layo)`.
  - **Root distance.** The root's distance is chosen so the stance foot's ground point stays fixed through its stance.
    `r = anchor_of_this_half_step − paaHarap(stance leg)`, with anchors every stride/2, so `r = 0` at phase 0 and
    `r = layo` at the end. Scale the foot offset by `stride / hakbangHaba` so the anchors match the shortened stride.
  - **Ends.** The swing knee's bend eases in over the first quarter cycle and out over the last, so the walk starts
    and ends on both feet. The stance leg is not touched.
- [ ] **Step 4:** Run `node --test test/`. Expected: all PASS.
- [ ] **Step 5:** Commit `feat(bayan): view pick, paths and lakadSa`.

### Task 4: `tauhan.js`, the walk drawn in `harap` and `likod`

**Files:**
- Modify: `$ENG/src/tauhan.js`:
  - `draw()`'s `legPts` (around line 265);
  - `drawArm`'s `limbPts` call (around line 728);
  - `P`, adding `P.binti`.
- Modify: `$LAB/src/sheet.js`, adding the kind `lakad`.

**Interfaces:**
- Consumes (Task 2): `walkLimb`, `PSI`, the pose fields `lakad: true` and `istilo`.
- Produces:
  - `P.binti = (TH − (BUT ? .03 : 0) + SH) · L.taas`, in metres.
  - In `draw()`, `psi = PSI[view] ?? 0`. Task 5 reuses it.

- [ ] **Step 1:** Add the `lakad` sheet kind, `node sheet.mjs lakad <out.png> [istilo]`:
  - rows: the views `harap`, `gilid`, `likod`, then `pahilis` and `pahilisLikod` once Task 5 is done;
  - columns: 8 phases (0..7·π/4);
  - then the same rows again with `flip: -1`;
  - one look (`LOOKS.tatay`), `res 500`.
- [ ] **Step 2: Implement.** When `pose.lakad && !side`, legs and arms use `walkLimb(hipX(k), …, psi)`, and the arms
  use the shoulder x as their `ox`. The existing `limbPts` path stays exactly as is in every other case, `gilid` walks
  included.
  - In front and back walks, the hips and shoulders sway: a sideways shift of at most .012 body units, opposite the
    stance leg. The size is the builder's.
  - With `state.hawak` and a walk pose, the R arm's swing is × .4 (spec: the prop stays in the hand).
  - With `hawak: 'tungkod'` and the `mabagal` style, the R arm swings with the L leg, in phase, so the cane lands
    when the L foot does.
- [ ] **Step 3:** Render the sheets and look at them:
  - `node sheet.mjs lakad $ROOT/references/bayan-assets/tauhan/lakad/karaniwan.png karaniwan`;
  - the same for `takbo`.
  - Expected:
    - In `harap` and `likod`, the stepping leg gets shorter with its foot lifted, and the legs never spread sideways.
    - The `gilid` row is unchanged.
- [ ] **Step 4:** Run `compare` and `regress`. Expected: 0 differ. The baseline has no walk poses in `harap`/`likod`.
- [ ] **Step 5:** Commit `feat(bayan): walks drawn toward and away from the camera`.

### Task 5: `tauhan.js`, the diagonal views

**Files:**
- Modify: `$ENG/src/tauhan.js`, across `draw()` and the parts that test `view`, `side` or `back`.
  - Run `grep -n "view === 'likod'\|\bback\b" src/tauhan.js` for the list.
  - There are 10 `'likod'` tests and 48 uses of `back`.
- Modify: `POSES`, adding `views` to `upo`, `upoYakap` (`['harap', 'gilid', 'likod']`), and to `yakap`, `luhod` and
  `sakay` (`['gilid']`).
- Modify: `$LAB/src/sheet.js`. The `looks` and `pose` kinds also draw `pahilis` and `pahilisLikod`, each in both flips.

**Interfaces:**
- Consumes (Task 4): `psi`, and the walk projection, which already works at any `psi`.
- Produces:
  - `view` accepts `'pahilis'` and `'pahilisLikod'`.
  - `pose.views` lists the views a pose allows. Task 6 reads it.
  - A pose function's returned object may carry `views` too.

- [ ] **Step 1: Implement.**
  - `diag = view === 'pahilis' || view === 'pahilisLikod'`. `back` becomes `view === 'likod' || view === 'pahilisLikod'`.
    Every literal `view === 'likod'` becomes `back`. `side` stays `gilid` only, so the diagonals take the front or back
    drawing.
  - In `diag`:
    - `tw` and `hw` lie between their front and side values (the ratio is the builder's, spec).
    - Arm L is drawn before the torso at dim .62, as `gilid` does. Leg R is drawn first at dim .6.
    - Non-walk poses keep their front angles and IK points.
    - In a diagonal walk, the shoulders turn slightly against the hips: the shoulder line shifts sideways against
      the stance leg, by at most .01 body units.
  - In `pahilis`:
    - `turn = clamp(mukha.lingon ?? .55, −1, 1)`;
    - front details (buttons, badge, name pin, pockets, `sulat` text, tie) shift toward +x by the narrowing.
  - The `pahilisLikod` head: hair only, or a sliver of cheek. The builder picks from the sheet.
- [ ] **Step 2:** Render the reference sheets:
  - `node sheet.mjs looks <dir>`: every look in five views. Check that the per-look PNG files gain the two diagonals.
  - `node sheet.mjs pose $ROOT/references/bayan-assets/tauhan/pose.png`.
  - Look at every look in both diagonals and both flips. Nothing may be detached, doubled or cut off: hats, hair,
    beards, bags, props, the `sanggol`, the `terno` sleeves, `bahag`, `santa` trim.
  - Fix and render again until clean.
- [ ] **Step 3:** Run `compare` and `regress`. Expected: 0 differ.
- [ ] **Step 4:** Commit `feat(bayan): three-quarter views, front and back`.

### Task 6: `tauhan.js`, the automatic view

**Files:**
- Modify: `$ENG/src/tauhan.js`, in `root.userData.harap`, `P.set` and `P`.
- Modify: `$LAB/src/sheet.js`, adding the kind `auto`, a check that returns a pass/fail text.

**Interfaces:**
- Consumes (Task 3): `piliView`. Consumes (Task 5): `pose.views`.
- Produces:
  - `set({ papunta })`, the heading in the root's parent space. It turns the automatic view on, unless the same call
    passes `view`.
  - `set({ view })` without `papunta` turns it off. So does `set({ papunta: null })`.
  - `P.anyo`: the `{ view, flip }` of the last drawing.

- [ ] **Step 1:** Write the `auto` check, `node sheet.mjs auto x`. It prints `auto: N checks, M fail` with details.
  Each check creates `tao()`, adds its root to a `THREE.Scene`, sets `papunta`, calls `root.userData.harap(camera)`
  with a `PerspectiveCamera` placed and aimed (`lookAt`), and reads `P.anyo`.
  - **Heading +X:**
    - camera at +Z gives `gilid` flip 1;
    - +X gives `harap`;
    - −X gives `likod`;
    - 45° between +X and +Z gives `pahilis`.
  - **An explicit view wins:** `set({ papunta, view: 'harap' })` stays `harap` with the camera anywhere.
  - **A seated pose:** `upo` at 45° gives `harap` or `gilid`, never `pahilis`.
  - **A rotated parent:**
    - root inside a `Group` with `rotation.y = π/2`, `papunta = 0` (+Z in the parent, which is +X in the world);
    - the camera at world +Z gives `gilid`.
  - **Two cameras:**
    - call `harap(camA)` (+X, giving `harap`) and copy the canvas;
    - call `harap(camB)` (+Z, giving `gilid`), then `harap(camA)` again;
    - the canvas equals the first copy (draw-cache purity).
  - **Overhead:** the camera at `[0, 15, .001]` looking down gives a defined view and no NaN.
- [ ] **Step 2:** Run it. Expected: it fails, because `papunta` is ignored.
- [ ] **Step 3: Implement.** `harap(camera)` works out the ground vector to the camera in the parent's space: subtract
  world positions, then rotate by the inverse of the parent's world yaw. It calls `piliView` with the pose's `views`
  and `tingin` taken from `camera.getWorldDirection`. If the result differs from what was last drawn, it sets
  `state.view`/`state.flip` and redraws. It does nothing new when the automatic view is off.
- [ ] **Step 4:** Run `auto`, `compare` and `regress`. Expected: `0 fail`, `0 differ`, `0 differ`.
- [ ] **Step 5:** Commit `feat(bayan): people pick their view from heading and camera`.

### Task 7: `kamera.js`, `lakadKuha`

**Files:**
- Modify: `$ENG/src/kamera.js`, adding `lakadKuha` after `follow()`.
- Create: `$ENG/test/kamera.test.mjs`. `kamera.js` imports in Node through `$ENG/node_modules`.

**Interfaces:**
- Consumes (Task 3): what `lakadSa` returns, `{ at(time) → { x, z, papunta }, p }`.
- Produces: `lakadKuha(t, lakad, { anggulo = 'pahilis', size = 'ms', panig = 1, fov = 38, lag = .35, street = 4 })`
  → a kuha `{ pos, look, fov, roll, fp }`, already passed through `guard(K, street)`. `street: 0` skips the guard,
  for indoor scenes. `panig` (1 | −1) picks the walker's side for `pahilis`, `gilid`, `paa` and `taas`.

- [ ] **Step 1: Write the failing tests.**
  - Fake walker: a `THREE.Group` root, `taas 1.62`, `binti .567`, `set(){}`.
  - Walk with `lakadSa` on `[[-6, 0], [6, 0]]` at 1.2 m/s.
  - For each `anggulo` and t in 1..8 s step .5:
    - Apply the kuha to a `PerspectiveCamera(fov, 720/1280)` with `K.apply`.
    - Project the head point (root + `[0, .9·taas, 0]`) and the feet with `K.screen`.
  - Assertions:
    - Every `anggulo`: the head is inside the frame (0 < x < 720) and above `CAP_TOP` (y < 860).
    - The camera is relative to the heading `h`, with `w` the walker:
      - `salubong`: `dot(pos − w, h) > 0`;
      - `sunod`: `< 0`;
      - `pahilis`: the angle between `pos − w` and `h` on the ground is 30°–60°;
      - `gilid`: 75°–105°.
    - `paa`: `pos.y < .5`, and the feet are in the frame (y < 1280).
    - `taas`: `pos.y > 3`.
    - The street guard: with the default `street`, |pos.z| ≤ 4.001.
    - Purity: the same `t` called twice, before and after other times, gives equal `pos` and `look`.
- [ ] **Step 2:** Run `node --test test/`. Expected: FAIL, because `lakadKuha` is not defined.
- [ ] **Step 3: Implement** on
  `follow(t, time => { const a = lakad.at(time); return [a.x, lakad.p.root.position.y, a.z]; }, { off, look, lag, fov })`.
  - `off` is rotated by the heading at `t`.
  - The distance comes from `size` the way `frame()` sizes one person (`SIZE[size]·taas/1.6/(2·tanH(fov))`).
  - The aim keeps the face at `FACE_Y[size]`.
  - `sunod` aims ahead of the walker. `salubong` aims at the face.
  - The heights and elevations are the builder's, within the tests' bounds.
- [ ] **Step 4:** Run `node --test test/`. Expected: all PASS.
- [ ] **Step 5:** Commit `feat(bayan): lakadKuha, camera shots for walks`.

### Task 7A: Sitting down and standing up, drawn (`lakad.js`, `tauhan.js`)

This task and Tasks 7B and 7C implement spec Part 2.

**Files:**
- Modify: `$ENG/src/lakad.js`, adding `upoTayo` and `upoY`.
- Modify: `$ENG/src/tauhan.js`. `pose.upo` may be a fraction. `true` stays exactly as now.
- Modify: `$ENG/test/lakad.test.mjs`.
- Modify: `$LAB/src/sheet.js`, adding the kind `upo`.

**Interfaces:**
- Produces:
  - `upoTayo(k, { istilo } = {})` → a pose `{ legs, arms, lean, upo: k, lakad: true }`:
    - k 0 is standing (`tayo`'s legs) and k 1 seated (`upo`'s legs `[1.45, −1.45]`).
    - The legs are front-to-back swings, so `draw()` projects them with `walkLimb` in non-side views. Seated
      front-view foreshortening still comes from `upo`.
  - `upoY(binti, k, sahig, upuan, upoTaas)` → the root's y:
    - while the feet carry the weight, the in-card foot point sits on `sahig`;
    - at k 1 it is `upuan − upoTaas`;
    - it is continuous in k.

- [ ] **Step 1: Write the failing tests** (node):
  - `upoTayo(0)` legs equal `POSES.tayo` legs, and `upoTayo(1)` legs equal `POSES.upo` legs. Copy both into the test
    as literals.
  - `lean` is 0 at k 0 and k 1, and peaks between k .3 and .7.
  - For k in 0..1 step .01, the foot's height under the hip changes continuously. No jump above .01 body units per
    .01 k.
  - `upoY` is continuous, equals `sahig` at k 0 (feet on the floor, standing) and `upuan − upoTaas` at k 1.
- [ ] **Step 2:** Run `node --test test/`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `tauhan.js` reads `pose.upo` as `u = pose.upo === true ? 1 : +pose.upo || 0`.
  - The seat drop is `.2·u`.
  - The front-view thigh is `l1 = th·(1 − .65·u)`, with `a1 = .12` while `u > 0`.
  - The hem test uses `u > .5`.
  - Every place that tests `pose.upo` keeps its exact output for `true`.
- [ ] **Step 4:** Add a sheet `node sheet.mjs upo <out.png>`: rows `harap`, `gilid`, `likod`; columns k 0, .1, …, 1.
  Render it to `$ROOT/references/bayan-assets/tauhan/upo/upo.png` and look at it:
  - the feet stay level;
  - the hips go back and down;
  - the torso leans forward mid-move;
  - nothing snaps.
- [ ] **Step 5:** Run `compare`, `regress` and `node --test test/`. Expected: 0 differ, 0 differ, all pass.
- [ ] **Step 6:** Commit `feat(bayan): sitting down and standing up as a smooth move`.

### Task 7B: Lying, drawn (`tauhan.js`)

**Files:**
- Modify: `$ENG/src/tauhan.js`, in `set()`, `harap(camera)` and `draw()`.
- Modify: `$ENG/src/lakad.js`, adding `higaAnyo`.
- Modify: `$ENG/test/lakad.test.mjs`.
- Modify: `$KLAB/demo_shots.js`, adding a lying demo.

**Interfaces:**
- Produces:
  - `set({ higa, panig, ulo })`:
    - `higa` 0..1 (0 upright, 1 flat);
    - `panig` is `'tihaya'` (on the back, the default) or `'tagilid'` (on the side, knees bent about .4 rad);
    - `ulo` is the head's heading on the ground, the same convention as `papunta`.
  - `higaAnyo(ulo, saKamera, taasKamera)` → `'profile' | 'flat'`. It is pure, in `lakad.js`. It gives `'flat'` when
    the camera's elevation is above 55°, or when the ground angle between the body's axis and the camera is under
    30°.
- Behaviour:
  - With `higa > 0`, `harap(camera)` composes, after its yaw (and its pitch for a profile), a roll of the card about
    the hip point. The hip stays where the root's hip would be, as the hack at
    `reels/ang-tiyong-tambay-…/src/shots.js:77` did.
  - At `higa` 1:
    - in `'profile'` the drawing lies along the body's axis with the head at `ulo`;
    - in `'flat'` the card lies face up like `banyo.js`'s `higa()`, with the head at `ulo` and the contact shadow
      hidden.
  - In the profile form, the legs are counter-swung, `a1 = (1 − higa)·π/2` forward, so they stay along the bed while
    the torso rolls.
  - `higa` 0 (the default) changes nothing: `compare` stays at 0 differ.

- [ ] **Step 1: Write the failing node tests for `higaAnyo`:**
  - camera beside the body (90°) and low gives `profile`;
  - camera along the body (10°) gives `flat`;
  - camera at 70° elevation gives `flat`;
  - the angle wraps at ±180°.
- [ ] **Step 2:** Run them (FAIL), implement `higaAnyo` (PASS).
- [ ] **Step 3:** Implement the drawing.
  - Add a lying demo to `$KLAB/demo_shots.js`: a `papag` with a person at `higa` 0, .5 and 1, seen from beside, from
    the foot and from above.
  - Render the stills with the kamera lab (`lab.sh`: `sync_demo`, `rend`) and look at them:
    - the body lies on the bed surface, not in it or floating;
    - the head is on the pillow end;
    - the forms switch at the limits;
    - `tagilid` reads.
- [ ] **Step 4:** Run `compare`, `regress`, `auto` and `node --test test/`. Expected: 0 differ, 0 differ, 0 fail, all
  pass.
- [ ] **Step 5:** Commit `feat(bayan): people lie down in profile or flat by the camera`.

### Task 7C: The sequences (`kilos.js`)

**Files:**
- Create: `$ENG/src/kilos.js`. It imports only `./lakad.js`.
- Create: `$ENG/test/kilos.test.mjs`.

**Interfaces:**
- Consumes:
  - from Task 3: `lakadSa`, `daanSa`;
  - from Task 7A: `upoTayo`, `upoY`;
  - from Task 7B: `set({ higa, panig, ulo })`.
- Produces. Every function is pure in `t`, uses `p.set`, `p.root.position`, `p.binti` and `p.upoTaas`, and returns
  `{ tapos, at(time) → { x, z, papunta } }`:
  - `umupo(p, t, { daan, upuan: [x, y, z], harap, simula = 0, istilo, bilis, sahig = 0 })`:
    - walks `daan`. Its last point should be about .3 m in front of the seat along `harap`; if it is not, the walk
      ends there.
    - turns in place to `harap` with small steps (`lakad` at k ≤ .35, phase from the turned angle; about .5 s per
      half turn);
    - sits over ~.9 s, scaled by `bilis`, with `upoY` lowering the root onto the seat point.
  - `tumayo(p, t, { upuan, harap, daan, simula = 0, istilo, bilis, sahig = 0 })`:
    - leans and shifts forward (.25 s);
    - rises over ~1 s;
    - turns to `daan`'s first heading;
    - walks `daan` (optional).
  - `humiga(p, t, { daan, higaan: [x, y, z], ulo, panig, simula = 0, bilis })`:
    - optionally walks `daan`;
    - sits on the bed's edge (as `umupo`);
    - turns along the bed, with the legs up, ending in `gilid` (~.5 s);
    - lies back, `higa` 0 → 1 (~1.1 s).
  - `bumangon(p, t, { higaan, ulo, panig, daan, wakas = 'tayo', simula = 0, bilis })`: the reverse of `humiga`. It
    ends sitting on the edge (`wakas: 'upo'`), or standing and then walking `daan`.

- [ ] **Step 1: Write the failing tests.** Use a fake person as in Task 3, plus `upoTaas: .25`. For each sequence:
  - Purity: t = 5, 1, 5 gives deep-equal `p.set` arguments and positions.
  - The joins are continuous. Sample every 1/120 s: the root moves under .05 m between samples, the heading
    (`papunta` or `ulo`) under .1 rad, and `higa` and `upo` change under .05.
  - At the end:
    - `umupo` leaves the root at `upuan.y − upoTaas` over the seat point, facing `harap`, with pose `upo` 1;
    - `tumayo` leaves the root on `sahig` at the end of `daan`;
    - `humiga` leaves `higa` 1 with `ulo`;
    - `bumangon` with `wakas: 'upo'` ends seated on the edge.
  - Before `simula`, each stands in its start state. After `tapos`, each holds its end state.
- [ ] **Step 2:** Run `node --test test/`. Expected: FAIL.
- [ ] **Step 3:** Implement. Durations are the spec's defaults, divided by `bilis` (default 1).
- [ ] **Step 4:** Run `node --test test/`. Expected: all pass.
- [ ] **Step 5:** Commit `feat(bayan): kilos.js, walk to a seat or bed, sit, lie down, get up`.

### Task 7D: Two new looks, `yaya` and `gwardya` (`tauhan.js`)

**Files:**
- Modify: `$ENG/src/tauhan.js`, `LOOKS`.
- Modify: `$ENG/../docs/tauhan.md`, the list of looks.
- Modify: `$LAB/src/sheet.js`, in `compare`.

**Interfaces:** `LOOKS.yaya` and `LOOKS.gwardya`, built only from existing options:
- `yaya`: a white or pastel `uniporme` or `duster` with `apron`, a `bun` or `nakapusod`, `tsinelas`;
- `gwardya`: a navy or light-blue `uniporme`, `tsapa`, `sombrero: 'pulis'` or `'cap'`, `pantalon`, `sapatos`.

- [ ] **Step 1:** `compare` reports keys missing from the baseline as `new` (counted apart from `differ`), so added
  looks do not count as changes.
- [ ] **Step 2:** Add the two looks. Render `node sheet.mjs looks` for them and look at them: each reads as its role
  at a glance, in all five views.
- [ ] **Step 3:** Run `compare` (0 differ, some new) and `regress` (0 differ).
- [ ] **Step 4:** Commit `feat(bayan): yaya and gwardya looks`.

### Task 8: References and docs

**Files:**
- Create, gitignored, under `$ROOT/references/bayan-assets/`:
  - `tauhan/lakad/<istilo>.png`: 7 sheets, from Task 4's kind, now with 5 views.
  - `tauhan/lakad/lakad.png`: every style × every view at phase π/4.
  - `tauhan/lakad/<istilo>_<view>.mp4`: 2 s loops, 35 clips, made from the frames a new lab kind `lakadFrames` returns
    and joined with ffmpeg at 30 fps.
  - `kamera/lakad_<anggulo>.png`: 6 strips, start → middle → end, made with the kamera lab's `strip`.
  - `kamera/_sheet.jpg`, made again.
  - `tauhan/upo/`: `upo.png` (Task 7A), and the clips `umupo_<view>.mp4` and `tumayo_<view>.mp4` (with the walk in
    and out).
  - `tauhan/higa/`: stills from beside, the foot and above, for `tihaya` and `tagilid`, and the clips
    `humiga_<form>.mp4` and `bumangon_<form>.mp4`.
  - `tauhan/cast/<role>.png`: one sheet per role for about 26 roles. The roles are `pari`, `madre`, `yaya`, `gwardya`,
    `pulis`, `sundalo`, `tanod`, `doktor`, `nars`, `guro`, `estudyanteLalaki`, `estudyanteBabae`, `tsuper`,
    `tindera`, `tinderaPalengke`, `kargador`, `magsasaka`, `mangingisda`, `lola`, `lolongTungkod`, `bata`,
    `batang_babae`, `nanay`, `tatay`, `donya`, `pulubi`, `trabahador`, `kapitan` and `ikakasal`. Each sheet shows:
    - the walk mid-stride in the five views;
    - running, side and front;
    - sitting down at k .5, and seated, front and side;
    - lying in profile and flat;
    - getting up halfway.

    It is made by a lab kind `cast`.
  - `tauhan/cast/_<move>.png`: one overview per move, all roles side by side.
- Modify `$KLAB/demo_shots.js` with one demo shot per `anggulo` in the barangay, using `lakadSa` and `lakadKuha`. Its
  `sync_demo` also copies `tauhan.js` and `lakad.js`.
- Modify, committed:
  - `$WT/.claude/skills/bayan/docs/tauhan.md`, adding a section `## Walking (2026-12-18)` with:
    - the five views;
    - `papunta`, `P.anyo` and `P.binti`;
    - `lakadSa` and its options;
    - the styles;
    - pose `views`;
    - `upo` as a fraction, `upoTayo` and `upoY`;
    - `set({ higa, panig, ulo })` and the two lying forms;
    - `kilos.js` (`umupo`, `tumayo`, `humiga`, `bumangon`);
    - the reference files above.
  - `$WT/.claude/skills/bayan/docs/kamera.md`: a `## Walking` section with `lakadKuha`, the six angles and the
    strips.

- [ ] **Step 1:** Render all of it. Look at every sheet, at one clip per style, and at every strip.
- [ ] **Step 2:** Write the two doc sections. Use no absolute paths: `$ROOT/references/…` as the docs already do.
- [ ] **Step 3:** Commit `docs(bayan): walking, sitting, lying and the walk shots`.

### Task 8B: Vehicles and trees from every angle, and street scenes (references only)

**Files:** all gitignored, under `$ROOT/references/bayan-assets/`. A new kamera-lab demo file
`$KLAB/ikot_shots.js` is synced in as `shots.js` the way `sync_demo` does.

- `sasakyan/ikot/<name>.png`, one per vehicle:
  - which vehicles: every builder in `sasakyan.js` that stands on a street (`kotse`, `suv`, `van`, `pickup`, `bus`,
    `trak`, `bisikleta`, `padyak`, `kalesa`), and `bayan.js`'s motorcycle and tricycle builders;
  - the strip: 8 views round it at eye height (every 45°), then a low view (ankle height) and a high view (about
    50°), the walk shots' heights.
- `kalikasan/ikot/<name>.png`: the same 10-view strip per tree (`balete`, `niyog`, `saging`, `mangga`, `akasya`,
  `punoGubat`, `kawayanKumpol`).
- `kalye/<anggulo>-<araw|gabi>.png`: for each of the six walk shots, a strip (start → middle → end) of a walker
  (`lakadSa` + `lakadKuha`) on a barangay street lined with parked and passing vehicles and trees, by day and by
  night. Different roles walk in different strips.
- `sasakyan/ikot/_sheet.jpg`, `kalikasan/ikot/_sheet.jpg` and `kalye/_sheet.jpg`: contact sheets.

- [ ] **Step 1:** Write the demo shots: one per vehicle or tree, the camera orbiting by shot time, and one per
  street strip. Render the stills and build the strips with `lab.sh` (`rend`, `strip`).
- [ ] **Step 2:** Look at every strip. Anything that breaks from some angle, such as a missing back face, a card
  tree seen edge-on, or a vehicle with an open side, goes into the task report as a finding, with the image path.
  It is not fixed in this task.
- [ ] **Step 3:** In `docs/sasakyan.md`, `docs/kalikasan.md` and `docs/kamera.md`, list the new reference files.
  Commit `docs(bayan): vehicles and trees from every angle, street walk references`.

### Task 9: The test reel and PR 1

**Files:** `$ROOT/reels/lakad-test` (gitignored).
- Copy `$ENG` there and link `node_modules`, as SKILL.md step 1 says.
- Its `src/shots.js` runs about 25 s, with no voice and no captions, and covers:
  - every `anggulo` and every style;
  - a person who walks to a bench, turns, sits, then stands and walks off (`umupo`, `tumayo`);
  - a person who lies down on a `papag` and gets up again (`humiga`, `bumangon`), seen from beside and from above.
- It uses one person per shot, or two for `salubong`, plus the worked example: one person in three cuts,
  `pahilis` → `salubong` → `sunod`.

- [ ] **Step 1:** Wait until the render queue is empty and no render is running (memory: installers and parallel
  renders kill reels).
  - Render stills, two a shot, and look at them.
  - Then render `node render.mjs video silent.mp4 30` and scale it to 1080×1920 as in SKILL.md step 7, without
    audio.
- [ ] **Step 2:** Make a frame strip per walk shot and look at it. Feet must not slide, views must not flicker, and
  the shot must have no wrong mirror jump. Sitting and lying must not snap, sink into the seat or bed, or float. Fix the engine (back to the owning task) until clean.
- [ ] **Step 3:** Copy the video to `$ROOT/Kwentong Bayan Videos/lakad-test.mp4`.
- [ ] **Step 4:** Run `node --test test/`, `compare`, `regress` and `auto` one last time, all green. Then:
  - push `feat/lakad-bawat-direksyon`;
  - open PR 1, "feat(bayan): walking in every direction". The body says SKILL.md is unchanged until the owner
    approves the test reel.
  - When the checks are SUCCESS, create the markers in a Bash call of their own, merge, run
    `git pull --ff-only origin main` in `$ROOT`, and tell the owner the markers were used.
- [ ] **Step 5:** Tell the owner, in Tagalog, where the video is. Wait for their OK.

### Task 10 (after the owner's OK): the rules, PR 2

**Files:**
- Modify `SKILL.md`:
  - "The people": walking uses `lakadSa`; the five views; `papunta`.
  - Step 5: the walk rule from the spec, "Rules for reels".
- Modify `engine/src/shots.js`: import `lakadSa` and `lakadKuha`, and add the worked walk: one person, three cuts
  (`pahilis` → `salubong` → `sunod`). Import `kilos.js`. A seated or lying person who gets up or settles uses
  `tumayo`, `umupo`, `bumangon` and `humiga`, never a pose snap.
- Modify `docs/kamera.md`: add the walk shots and the rule to the camera grammar.
- Update the memory note `bayan-engine.md`, and its index line, for the walk.

- [ ] **Step 1:** Make the edits on a new branch in a fresh worktree from `origin/main`. Render the template's stills
  once to prove it runs.
- [ ] **Step 2:** Open PR 2. Merge it as in Task 9 Step 4, then report to the owner.
- [ ] **Step 3:** If the owner asks for changes instead, they go back to the owning task. PR 2 waits.
