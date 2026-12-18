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

## Part 2: lying down, getting up, sitting down and standing up (added 2026-12-18)

### Why

The owner, the same day:
- "ayusin mo rin ang bawat pag higa at pag tayo ng mga tauhan" (fix every lying down and standing up);
- then "ayusin mo rin bago umupo at tumayo ang tauhan" (fix what comes before sitting down and standing up too).

Today:
- A person lying down is the card laid flat (`higa()` in `banyo.js`). It reads only from above; from beside the bed it
  is a sliver.
- Getting up has no motion:
  - In "dahan-dahang bumangon si Tatay" the seated body slides up while the pose snaps from `upo` to `tayo` halfway.
  - Other reels snap `pose: up ? 'tayo' : 'upo'` or cut.
  - One reel tips the whole card back about the hips as its own hack.
- Nobody walks to a seat, turns and sits, or rises and steps away.

### Goals

1. **Sitting down and standing up move.**
   - **Sitting down:** bend the knees with the hips going back, lean forward, lower onto the seat.
   - **Standing up:** the reverse, with a push: lean forward, the hips rise, the knees straighten.
   - The feet stay on the floor throughout.
   - Both work in `harap`, `gilid` and `likod`.
2. **What comes before and after, in one call:**
   - `umupo`: walk to the seat, turn round to face away from it, sit.
   - `tumayo`: shift forward, rise, turn to the way out, walk away.
3. **Lying down that reads from beside the bed.**
   - Seen from the side of the bed, the person lies in profile (the card's drawing rolled flat about the hips, on the
     bed's surface).
   - Seen from above or from along the body, the card lies flat as today.
   - The engine picks between the two from the camera, like the walk views.
   - On the back (`tihaya`) or on the side (`tagilid`, knees a little bent).
4. **Lying down and getting up move.**
   - `humiga`: sit on the edge, swing the legs up while turning along the bed, lean back to lie.
   - `bumangon`: the reverse, ending standing or sitting on the edge.
   - Both can start or end with a walk, as in goal 2.
5. **References** of every transition in every view (sheets and clips). The test reel shows them too.
6. **A cast in the references.**
   - The owner asked, the same day: "gumawa ka ng mga images references ng mga yan ibat ibang tao katulad ng pari, yaya,
     guwardya, pulis at iba pa pati na rin mga sasakyan at puno". That means reference images of these moves for many
     kinds of people, and vehicles and trees.
   - Every move (the walks in five views, running, sitting down and standing up, lying and getting up) is shown for
     about 26 roles: a priest, a nun, a nanny, a guard, police, a soldier, a tanod, a doctor, a nurse, a teacher,
     students, a driver, vendors, a porter, a farmer, a fisherman, grandparents, children, parents, a rich lady, a
     beggar, a worker, the kapitan and a bride.
   - `yaya` (a nanny's uniform with an apron) and `gwardya` (a security guard's uniform, cap and badge) join `LOOKS`;
     the others exist.
   - Vehicles and trees are shown in two ways:
     - from all round and from the walk shots' heights, so they hold up from every new camera angle;
     - in street scenes where people walk past them, by day and by night.

### Non-goals

- Lying face down, rolling over in sleep, and sitting on the floor cross-legged.
- Animals.
- Old reels and `banyo.js`'s `higa()`, which stays as it is.

### Constraints

The same as the walk, all of them:
- pixel-identical existing drawings (a pose with `upo: true` draws exactly as now);
- pure in `t`;
- engine and `docs/` only;
- the rules in SKILL.md only after the owner's OK on the test reel.

### Design

- **`upo` becomes a fraction** in a pose: 0 standing … 1 seated, with `true` meaning 1. The fraction blends:
  - the seat drop;
  - the front view's foreshortened thighs;
  - the hem.

  `upoTayo(k, o)` (in `lakad.js`) returns the pose at k:
  - Side view: the thigh swings from 0 to the seated angle, and the shin keeps the foot under the knee.
  - The torso leans forward, most of all at the middle of the move.
  - The arms reach forward or to the knees.
  - It is marked so `draw()` knows its legs are front-to-back swings, as with walks.
- **The root height** during the move keeps the feet on the floor until the seat takes the weight:
  `upoY(p, k, sahig, upuan)`.
- **Lying.** `set({ higa: 0..1, panig: 'tihaya' | 'tagilid', ulo })`:
  - `higa` rolls the card's drawing back about the hips by `higa`·90°, with the legs counter-swung so they stay
    along the bed.
  - `ulo` is the heading the head points to, on the ground.
  - The flat-card form is picked when the camera is high above (more than about 55°) or within about 30° of the
    body's axis.
  - `harap(camera)` keeps doing the turning. The roll is composed onto the yaw it already sets, about the hip point,
    as the reel hack did.
- **The sequences live in a new pure module, `kilos.js`, next to `lakad.js`.** Each is pure in `t` and returns
  `{ tapos, … }`:
  - `umupo(p, t, { daan, upuan, harap, simula, istilo })`
  - `tumayo(p, t, { upuan, harap, daan, simula, istilo })`
  - `humiga(p, t, { daan, higaan, ulo, panig, simula })`
  - `bumangon(p, t, { higaan, ulo, panig, daan, wakas: 'tayo' | 'upo', simula })`

  They chain `lakadSa`, a turn in place (small steps, heading eased), and the transitions. The joins are continuous
  in position, heading and pose.
- **Default timing:**
  - turn in place: ~.5 s per half turn;
  - sit: ~.9 s;
  - stand: ~1 s;
  - lie down: ~1.6 s;
  - get up: ~1.8 s.

  Each can be scaled with `bilis`.

### Left to the builder

- The curves' numbers.
- The exact camera limits for the flat-card form.
- How the arms help (hands on the knees, on the seat, on the bed).
