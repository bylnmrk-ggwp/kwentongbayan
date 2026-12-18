# Walking in every direction (bayan people): design

## Why

On 2026-12-18 the owner said: "ayaw ko nung tauhan na naglalakad patagilid lang tulad nung sa natutulog si tatay". That
means they don't want people who only ever walk sideways across the screen. In that reel ("Ang Trabaho ni Tatay"), 11
of 12 walks are side-on crossings with a nearly still camera.

The cause is in the engine. `tauhan.js` has one walk (`lakad`, and `takbo` for running), and it is right only in the
side view (`gilid`). A pose's limb angles mean a forward swing in the side view, but a sideways spread in the front
and back views. So a person walking toward or away from the camera opens and closes their legs like a jumping jack, or
seems to glide. The Simbang Gabi reel's processions seen from behind glide, for example. Reels avoid this by walking
everyone side-on.

The owner's first request (the same day) also asked for better actions and camera angles in every reel, with many
references for them. Hair, glasses, beards and other looks come after this work, as a second project.

## Goals

1. **A walk that reads in every direction.** The directions are toward the camera, away from it, side-on (as now) and
   the two diagonals (three-quarter front, three-quarter back), each facing left or right. Steps follow the distance
   walked, so feet never slide.
2. **The reel says where a person walks; the engine picks the drawing.** It picks from the angle between the walk
   heading and the camera, every frame, for every camera (the main one and a `pip` one). A change of heading turns the
   person through the views in between.
3. **Walk styles.** Each style works in every direction:
   - `karaniwan`: ordinary.
   - `mabagal`: old, short steps, stooped; with a `tungkod` cane it plants the cane.
   - `pagod`: tired, leaning, heavy steps.
   - `masaya`: bouncy, big arm swing.
   - `takot`: crouched, small quick steps, arms in.
   - `pasan`: carrying a load, leaning, arms up to it.
   - `takbo`: running.
4. **Camera shots made for walks** (`kamera.js`):
   - `salubong`: the camera is ahead and they walk toward it.
   - `sunod`: behind, following.
   - `pahilis`: three-quarter, tracking.
   - `paa`: low at the feet.
   - `taas`: high, tracking.
   - `gilid`: the side truck, kept but no longer the default.
5. **Rules that reels follow.** These go in SKILL.md, the `shots.js` template and the docs. A walk is not side-on by
   default. Never two side walks in a row. A walking scene changes angle at each cut.
6. **References.** Sheets and short clips of every style in every view, and a strip of every walk shot. They go in
   `$ROOT/references/bayan-assets/` (gitignored), like the other modules' references.

## Non-goals

- 3D bodies. People stay 2D cards: the owner chose this look and rejected realistic people (2026-12-11).
- Animals' walks (`hayop.js`). Maybe later.
- Re-rendering old reels. Each reel has its own copy of the engine.
- Hair, glasses, beards and other looks. That is the second project, with its own design.
- A continuous body turn (any angle). Five drawn views only. Most of the 141 KB of drawing code (clothes, hair, props)
  is written for three views, and the diagonals reuse it.

## Constraints

- Existing drawings stay pixel-identical. That covers every look × existing pose × `harap`/`gilid`/`likod`, in both
  `bilog` and `dati`, and walk poses in `gilid`. The one exception is walk poses (`lakad`, `takbo`) drawn in
  `harap`/`likod`: they were wrong and are replaced.
- Every shot's `update(t)` depends only on `t`, because a render can start mid-shot. The walk helper must be the same:
  position, heading and phase come from `t`, with nothing carried between frames.
- `main.js` turns every card to the camera through `root.userData.harap(camera)`. It calls it for the main camera,
  then again for a `pip` camera after the main render. The view is picked there, and the card is redrawn only when the
  picked view differs from the one drawn.
- Reels copy the engine at the start. All changes go to `.claude/skills/bayan/engine` and `docs/`.
- The working tree holds uncommitted additions from the Santa reel in `tauhan.js`, `hayop.js` and their docs: the
  hood, mitre and Santa hats, Santa's suit trim, and the reindeer. They go in first, as their own PR, so this work
  builds on them and this folder can still fast-forward to `main`.
- The repo is public: no personal paths or ids in docs.

## Approaches

1. **Draw the walk in every direction (picked).** A walk's limb angles are read as swings in the body's own
   front-to-back plane and projected for the view:
   - In the front and back views, a forward swing foreshortens: the stepping leg gets shorter and its foot rises.
   - In the side view it shows across the screen, as now.
   - In the diagonals it shows as both.
   - The two new diagonal views reuse the front and back drawings, with the face turned, a narrower body and
     projected limbs.
   - The engine picks the view from the heading and the camera.

   I recommended this one, and the owner went with it on 2026-12-18 ("gawin mo yang dalawa").
2. **Camera only.** Keep three views and film walks from more angles. It is cheaper, but walks toward or away from the
   camera would still glide, and a diagonal would show a paper-thin side card.
3. **3D bodies.** Rejected: it breaks the 2D look the owner chose.

## Design

### The walk, projected (`tauhan.js`)

- `lakad(phase, k)` and `takbo(phase, k)` keep their signatures and their side-view output (pixel-identical in
  `gilid`). The pose they return is marked as a walk, so `draw()` knows its angles are front-to-back swings.
- In `draw()`, a walk pose in any view but `gilid` gets its limbs in body space:
  - Each hip or shoulder sits at its sideways offset. The thigh and shin (upper and lower arm) swing front-to-back by
    the pose's angles.
  - The limbs are projected by the view's yaw ψ: front 0, diagonal about 45°, side 90°, diagonal-back about 135°,
    back 180°. `screen x = sideways · cos ψ + forward · sin ψ`, and `screen y` is the height.
  - Depth decides which limbs go behind the body, drawn dimmed like the side view's far arm and leg.
  - At ψ = 90° this gives exactly the side view's points.
- The body moves while walking. The existing `bob` stays. In the front and back views, the hips and shoulders sway a
  little side to side as the weight shifts. In the diagonals, the shoulders turn slightly against the hips. The head
  stays steady.
- The stance foot stays planted on the ground (the root moves with the distance), and the swing foot lifts.

### Five views

- `view` is `'harap'`, `'pahilis'` (three-quarter front), `'gilid'`, `'pahilisLikod'` (three-quarter back) or `'likod'`.
  `flip` mirrors as now: `pahilis` with `flip: 1` turns toward the card's right, like `gilid`.
- **`pahilis`:** the front drawing with these changes:
  - The face turns toward the heading (`lingon` about ±.55, unless the reel sets `lingon`).
  - The torso and hips narrow to between their front and side widths.
  - The far arm and leg go behind and dimmed.
  - Details on the front of the clothes (buttons, badge, pockets, printed text) shift toward the near side.
- **`pahilisLikod`:** the back drawing, narrowed the same way.
- Every look, clothes option, hat, hair, face and hand prop must draw in both new views without breaking: the
  sheets check all 51+ looks.
- **Poses in the diagonals** (my call):
  - Walking and running always get the diagonals.
  - Standing poses that are drawn front-on (`tayo`, talking, `baywang`, `krus`, `dasal`, `isip`, `takipBibig`,
    `bulong`, `kaway`, `turo`, `turoTaas`, `gulat`, `hawakUlo`, `tanaw`, `tiyan`, `lamig`, `iyak`, `karga`, `sigaw`,
    `palakpak`) use their front angles and IK points on the narrower body.
  - Poses drawn for the side only (`yakap`, `luhod`, `sakay`) and seated poses (`upo`, `upoYakap`) never take a
    diagonal: the automatic pick snaps them to the nearest view they have.
  - The sheets show every pose in both diagonals and both flips.
- **Mirroring** (my call):
  - `harap` and `likod` keep the `flip` they are given (default 1) and never mirror on their own, so `salubong` and
    `sunod` never jump.
  - `pahilis`, `gilid` and `pahilisLikod` mirror by side.
  - A hand prop stays in the arm the view draws as `R`, so it may change sides at a view change. That reads as part of
    the turn. If the test reel shows it as a jump, swap `hawak`/`hawakKaliwa` in the mirrored views.

### Walking where the reel says

- **`lakadSa(p, t, { daan, bilis, istilo, simula, pose })`** (exported from `tauhan.js`):
  - `daan` is a list of `[x, z]` ground points, `bilis` the speed in m/s (default by style), and `simula` the start
    time.
  - At time `t` it sets `p.root.position` along the path. The heading follows the path, eased round corners in about
    .3 s. The phase comes from the distance walked, with the stride from the person's height and the style. The view
    is picked by the camera rule below.
  - Before `simula` and after the end, the person stands in `pose` (default `tayo`) facing the first or last heading.
  - It returns `{ tapos, layo, heading, at(time) }`. `at(time)` is the position and heading at any time, which the
    camera uses.
  - It is pure in `t`: the same `t` always gives the same result.
- **`set({ papunta })`:** a heading in radians on the ground (0 = +Z, toward +X positive). It is for reels that move
  people themselves. With `papunta` set and no explicit `view`, `harap(camera)` picks the view from the angle between
  the heading and the direction to the camera:

  | Angle | View |
  |---|---|
  | under 22.5° | `harap` |
  | under 67.5° | `pahilis` |
  | under 112.5° | `gilid` |
  | under 157.5° | `pahilisLikod` |
  | otherwise | `likod` |

  `flip` comes from the angle's sign, in the views that mirror (see "Mirroring" above).
- **Hard thresholds, no hysteresis** (my call). A pick that remembers the last view would break mid-shot starts and the
  parallel render workers, which each start at a different `t`. The walk cameras move smoothly, so a shot crosses a
  boundary once. Keep `handheld` off a walk shot that sits near a boundary.
- An explicit `view` in `set()` still wins, so old shot code works unchanged.

### Walk styles (`istilo`)

- A style is a set of values: stride length, steps a second, arm swing, lean, bob, knee lift, crouch, and an optional
  arm pose (`pasan` holds the arms up to a load). The styles are `karaniwan`, `mabagal`, `pagod`, `masaya`, `takot`,
  `pasan` and `takbo`.
- `lakad(phase, k, istilo)` takes the style as an optional third argument. `lakadSa` passes it through.
- A hand holding a prop (`hawak`) swings less, and its prop stays in the hand.

### Camera for walks (`kamera.js`)

- **`lakadKuha(t, lakad, { anggulo, size, … })`** is built on `follow()`. `lakad` is what `lakadSa` returned, so the
  camera can read where the walker is and is heading at any time, and stays pure in `t`. The angles:

  | `anggulo` | The camera |
  |---|---|
  | `salubong` | Ahead on the heading, looking back at the face, backing away at the walker's speed. |
  | `sunod` | Behind and a little above, looking where they go. |
  | `pahilis` | About 45° ahead of the side. |
  | `paa` | Low, about ankle height, feet in frame. |
  | `taas` | A high angle, tracking. |
  | `gilid` | The side truck. |

- It keeps the street guard (out of the houses) and the default face heights (faces above the captions).
- `docs/kamera.md` gets a "Walking" section, and its camera grammar gets the walk shots and the rule.

### Rules for reels

- SKILL.md (step 5, and "The people") and the `shots.js` template: walks use `lakadSa` with `lakadKuha`. A side walk is
  only one shot among others, never two in a row, and never the only walk angle in a reel. Prefer `salubong` and
  `pahilis` for arriving, `sunod` for leaving or going into a place, and `paa` for tension.
- The template gets a worked walk: one person, three cuts (`pahilis` → `salubong` → `sunod`).

### References

All of these go in the gitignored `$ROOT/references/bayan-assets/`:

- **`tauhan/lakad/`:**
  - A sheet per style: the five views × 8 phases, and flipped.
  - `lakad.png`: all styles in all views at one phase.
  - A 2 s mp4 loop per style per view.
- **`tauhan/pose.png`:** made again.
- **`kamera/`:** a strip per walk shot (start → end) in the barangay, and `_sheet.jpg` made again.
- **Lab:** `_lab/tauhan/sheet.mjs` gets a `lakad` kind, and the kamera lab gets the walk shots.
- `docs/tauhan.md` and `docs/kamera.md` list the new files.

## Testing

- **Regression:**
  - The existing `regress` check: `dati` against `tauhan.orig.js`.
  - A new bilog baseline, captured before the change: every look × existing pose × `harap`/`gilid`/`likod`, and walk
    poses in `gilid`. These must stay pixel-identical.
- **Checks in node:**
  - The projection at ψ = 90° equals the side view's points.
  - With `lakadSa`, a planted foot moves under 1 cm on the ground during its stance.
  - The view picking is right at the boundaries, with flip and hysteresis.
  - `lakadSa` gives the same result for the same `t` in any call order.
- **A test reel:** about 15 s, no voice, with every walk shot and style in the barangay. It is rendered, and its stills
  and a frame strip per walk are looked at before the docs are final.
- **The owner sees the test reel before the rules change** (to confirm with the owner). The work goes in two PRs:
  1. The engine, `docs/` and references. Old reels are untouched, nothing makes reels use the new walk yet, and walks in
     `harap`/`likod` only get better.
  2. The rules in SKILL.md and the `shots.js` template, after the owner's OK on the test reel. The test reel goes into
     `Kwentong Bayan Videos` so the owner can watch it on the phone or the PC.

## Left to the builder

- The numbers of each style.
- How much the diagonal views narrow.
- How the diagonal-back head looks: hair only, or a sliver of cheek. Pick from the sheets.
- The clip format.
- Whether `lakadSa` lives in `tauhan.js` or a small `lakad.js`.
