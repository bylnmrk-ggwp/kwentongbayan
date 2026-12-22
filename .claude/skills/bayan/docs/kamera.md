# kamera: camera moves and framing for bayan reels

`engine/src/kamera.js` (`import * as K from './kamera.js'`). The template `engine/src/shots.js` uses it in every shot.
Every move is a pure function of the shot's local `t` (a render can start mid-shot) and returns a **kuha**:
`{ pos, look, fov, roll, up?, fp? (the subject: focus), focus?, ap? (aperture: dof on), maxblur?, ui? }`.
`apply(c, kuha, { street: 4, iwas })` puts it on the camera and returns `{ dof?, ui? }` for update: `return { ...K.apply(c, k, { street: 4 }), bloom: .6 }`.
`iwas` (the street's parked vehicles, `A.sasakyan`) lifts the camera over one in its way (`iwasan`, below); the template's `film()` passes it on every street shot.
Subjects (`who`): a person from `tao()`, `{ p, upo: true }` for a seated one (a rider on a motorcycle too), `{ p, ...s.at(t) }` for a person a `kilos.js` sequence `s` drives (sitting down, lying, getting up: `docs/tauhan.md`), a Vector3,
`[x, y, z]`, an Object3D, or an array of them (a group).

Images here: one strip per move (`<move>.png`, start → end, the caption names the move), `before-after.png` (top: the old
template, bottom: the new one, at the same 12 times), `_sheet.jpg` (all of them). The demos are in
`_lab/kamera/demo_shots.js` (one shot per move, global times in its SHOTS).

## Framing

- `frame(who, { size, az, el, fov, x, y, roll, d, fill, floor, ap, maxblur })`: the camera that makes `who` fill the frame.
  `size` `'ecu' | 'cu' | 'mcu' | 'ms' | 'fs' | 'ws' | 'ews'` or the frame height in metres at the subject; `az` radians round
  the subject (0 = camera on its +Z side, + toward +X); `el` elevation seen from the face (+ high angle, − low); `fov`
  (38); `x` subject offset across (−.5..+.5); `y` the face's height on screen (0 top .. 1 bottom; the defaults
  `FACE_Y` keep faces above the captions); `fill` how much of the width a group may take (.84). Two or more people widen
  the frame until all fit. Follows the card lean (3 passes). Returns a kuha plus `H` (frame height at the subject).
- `SIZE = { ecu .8, cu 1.3, mcu 1.9, ms 2.6, fs 3.4, ws 7, ews 16 }` metres of frame height for a 1.6 m adult (ecu/cu/mcu
  scale with the head as drawn, hair and all (`P.uloR`), against a 1.6 m adult's bare head in the same look: a `tao()`
  adult's are 3–4% wider for the hair, a kid's wider by its bigger head; the rest with the height). `FACE_Y = { ecu .42, cu .4, mcu .37, ms .35, fs .3, ws .36, ews .4 }`.
- `face(p, from?, upo?, o?)` the head centre as the person's look draws it (`lakad.js` `uloNg`: a `tao()`'s own `P.uloTaas`; `kinang` adult .804 × taas, kid .776; `bilog` .826, .792; `dati`, and a stand-in with no look, .836, .804; seated −.2 × taas), leaned toward a camera at `from`. `upo` is how seated, `true` (or 1) seated or a fraction part way down or up (`upoTayo`'s k): the head drops `.2 × upo` of the height. The 4th argument is an **object** `o`: `lean` (radians, + forward) with `papunta` (the heading): the body bent forward at the hips, as a sit move leans; `higa` (0..1) with `ulo` (the head's heading, as `tauhan.js` `set()`): lying back about the hips, which sit on the surface (`upo` is then the pose under it, seated by default). Without `higa`, a person `tauhan.js` last drew lying is read as drawn. (`faceAt(p, wp, from, upo, o)`, not exported, is the same for a person standing at `wp`; `lakadKuha` uses it.)
  `headOf(it, from)` and `point(x)` read a `kilos.js` item as `{ p, ...s.at(t) }` (its `upo`, `higa`, `ulo`, `lean` and `papunta` are `o`), so `frame` (and the moves built on it), `screen` and `checkFaces` all follow a person through a whole sequence: `K.frame({ p, ...s.at(t) }, { size: 'ms' })` with the same `t` the person was set at.
  `uloNgKard(P, upo = 0, bob = 0)` is the head as the card draws it (for main.js's check): `{ ulo, Rl, gitna, gilid }`, the head's centre on the card (`P.gitnaUlo`, which includes the seat drop, a lean, a stoop and a lying head; without it the standing head, lowered by `.2 × upo` and `bob`), its drawn radius (with the hair, `P.uloR`), the centre in the world and the point one radius from it along the card's width: the two projected give the head's size on screen. A lying person's `headOf` is within about 15 px of the drawn head in profile (seen from beside or a head-end diagonal), but 50–70 px above it in the flat form (from the foot end or above) on a bed and about 100 px on a `banig` (720 px wide, the camera 1.3–2.6 m away). In `kinang` from the foot end that is about 20 px worse than before the aims moved to the drawn head (a `papag` 46 → 68 px, a `banig` 95 → 112 px: the head's radius with the hair lifts the point): avoid foot-end close-ups of someone lying flat, or pass the aim yourself, `frame`'s `y` about .05 smaller on a bed, .09 on a `banig` (the drawn head lands that much under the aim point: 1280 px is 1).
  `point(x)` any subject → a Vector3. `screen(c, p)` → `[x, y]` px. `CAP_TOP` px: captions grow up to about here (860; 595 in 16:9).
- `checkFaces(c, who, tag)` after `apply`: warns once in the render log (`[page] [kamera] …`) when a face is under the
  captions, cut by the frame or behind the camera. Skip it mid-whip (`if (!k.ui)`): the pan takes faces out on purpose.

Distances (d = H / (2 tan(fov/2)), adult 1.6 m, 9:16):

| size | H m | fov 34 | fov 38 | fov 42 |
|---|---|---|---|---|
| ECU (eyes, mouth) | .8 | 1.31 | 1.16 | 1.04 |
| CU (face) | 1.3 | 2.13 | 1.89 | 1.69 |
| MCU (chest up) | 1.9 | 3.11 | 2.76 | 2.47 |
| MS (waist up) | 2.6 | 4.25 | 3.78 | 3.39 |
| FS (whole body) | 3.4 | 5.56 | 4.94 | 4.43 |
| two, .9 m apart | 3.7 | 6.0 | 5.4 | 4.8 |
| three in a row, 1.8 m | 5.6 | 9.1 | 8.1 | 7.3 |
| four in a row, 2.7 m | 7.5 | 12.3 | 10.9 | 9.8 |

In 16:9 (`src/frame.js`) the same call keeps the person's size against the frame's height and shows 3.2 times as much to the sides.
The 9:16 frame is .56 as wide as it is tall: a row of people across it needs a long way back. On the street (facades
at |z| 4.3) four in a row do not fit: stage groups in depth (one behind the other, 0.5–1 m apart in z), or look along
the street (az ±1.2–1.6).

## Moves (all take `D` the move's length, `t0` its start, `az` / `el` / `fov` as a value or `[from, to]`, `x`, `y`, `roll`, `ap`)

- `move(t, keys, o)` the general one: `keys = [[time, { who, size, az, el, fov, x, y, roll }], …]`, missing values carry
  over. Size glides in log space, angles round the subject (a change of az is an arc), a new `who` carries the aim
  across. First segment starts already moving when its key is at t ≤ 0 (`v0` .5), lands at `v1` .3 and creeps on;
  `creep` .03/s keeps pushing in the whole shot.
- `pushIn(t, who, { from 'ms', to | by .25 })` the default for any held shot (by .15–.3 over the shot).
- `pullOut(t, who, { from 'mcu', to | by .6 })` a fast one (D .6–1.2) is a reveal of the crowd or the place.
- `orbit(t, who, { az [a, b] | speed .14 rad/s from az −.35, size, el, by .05 })` round a person or a group.
- `crane(t, who, { el [−.08, .62], size 'fs' })` rises (or falls: `el [.5, −.12]`) keeping the ground distance and the aim.
- `lowAngle(t, who, { from 'fs', el −.2, y .3, by .15 })` power, a threat, a crowd with torches. `highAngle(t, who, { el .62 })` small, alone, caught.
- `closeUp(t, who, { size 'cu' | 'ecu', az .2, el .03, fov 34, by .15, ap .0045, maxblur .012 })` a face with the background soft.
- `overShoulder(t, a, b, { side 1, size 'mcu', back 1.8, ax .78 | wide, lift 0, by .2, x, y .38 })` from behind a's head
  onto b. Draw a with `view: 'likod'`. fov comes out 24–30 (a long lens). Sets `a.maxTilt ≤ .1` for a person; for
  `{ p, upo }` set `p.maxTilt = .1` yourself.
- `follow(t, at, { off [0, 1.4, 4.2], look [0, 1, 0], lag .35, lead .12, fov })` `at(t)` the moving thing's position at
  any time (also before the shot). Trails with a lag, so it settles after a stop; leaves room ahead. Low and ahead
  (`off [4.4, .6, 2.6]`) for a motorcycle arriving.
- `aerial(t, { at, h 15, tilt .3, yaw, spin .05, drift [x, z], sink, fov 40 })` a drone looking down, turning and
  drifting. Returns its own `up`. Set `p.maxTilt = 1.1` on people so their cards read from above.
- `reveal(t, who, { D, fg, fgW, fgH 1.9, dir 'side' | 'up', side 1, by 1.6, near 1.1, cover .7, rack, size 'ms', az … })`
  the camera starts hidden behind `fg` and slides (or rises) out onto the framing. reveal moves and turns `fg` itself
  onto the first line of sight, covering `cover` of the first frame. `rack: true` focus starts on fg.
- `harang({ uri 'dahon' | 'damo', h 1.9, w 1.2, kulay [], seed, n })` a bush or tall grass for reveal or a soft edge.

Modifiers (kuha in, kuha out): `truck(K, t, { by 1.5, D, pan 1, center true })` slide sideways (`pan .3–.5` keeps the
subject nearly still: parallax); `dolly(K, t, { by 2 })` forward along the ground; `dutch(K, a)` roll (.06–.1 rad);
`handheld(K, t, amp 1, seed)` organic drift; `shock(K, t, hits, amp 1)` a 6–8 frame kick that flips sign each frame
(`hits` a time, a list, or `[time, strength]`); `rackFocus(K, t, { from, to, t0, dur .6, ap .01, maxblur .04 })`
from/to a point, a person or a distance; `guard(K, street 4, roof 9)` (apply runs it with `street`); `mix(a, b, k)`.

`iwasan(K, harang, { gilid .3, lambot .8 })` keeps a camera out of parked vehicles (apply runs it with `iwas`, after the
guard; `lakadKuha` with its own `iwas`). `harang` is a list of Object3Ds (boxed where they are each call, so a moved one
counts) or `Box3`s; one with `visible = false` on itself or a parent is skipped, so a reel that hides `A.motor` is not
lifted over it. Each box grows by `gilid`; within `lambot` of that footprint the camera rises toward `gilid` over the
top (smoothstep), all the way once over the footprint, so it is never inside. Only `pos.y` changes: the aim, the lens
and the focus stay, a small crane over the vehicle. Each lift is from the camera's own height and the highest wins. A
lift over 1 m would change the shot: between 1 and 1.4 m of needed lift it fades out (smoothstep, all of it at 1 m,
none at 1.4 m), so a camera craning down past a vehicle, or shaking at that height, glides down (at most about 5 times
its own speed: .08 m a frame for a crane of .015) instead of dropping a metre in one frame. From 1.4 m (a bus, a jeep,
a `paa` camera by a motorcycle: 1.42 m) the camera stays where it is and the render log says `[kamera] iwas: …` once
per vehicle: move the vehicle or the camera. In the fade a camera over the vehicle is lifted only part way, so it can
still be inside it: the log says that too (`… still inside it`). Give the list once,
to `lakadKuha` or to `apply`: run twice, a camera near (not over) a vehicle rises a second time. A vehicle in front of
the camera still blocks the view: the lift only keeps the camera out of it.

Transitions (the ui layer: return `ui`, merge several with `both(…)`):
- `whip(t, A, B, { t0, dur .35, shutter .8 })` a pan between two framings inside one shot, 4% overshoot, smeared.
- `whipOut(K, t, D, { dur .2, ang .6, dir 1, tilt })` in the last .2 s of shot A, then `whipIn(K, t, { dir 1 })` in the
  first .2 s of shot B, same `dir`. The smear rides on `k.ui`: `return { ...apply(c, k), ui: K.both(k.ui, …) }`.
- `flashOut(t, D, { dur .1 })` end of A, `flashIn(t, { dur .28, max 1, kulay '255,255,255' })` start of B: a time jump, a hit.
- `blurOf(at, t)` / `smearUI(dx, dy)` the directional blur behind them (redraws the frame along the motion).

Split screen: `split(c, { cam2, k 0..1, layout 'lr' | 'tb', kulay '#ffd27a' })` after `apply(c, …)` and `apply(cam2, …)`;
`return { ...r1, ...K.split(c, { cam2, k }) }`. Works with main.js as it is (its `pip` plus a glowing divider on the
ui). `k` opens it (a wipe). Both places must be in the same scene (build the second far off). The main camera's panel
shows the middle half of its frame: frame it one size wider than you want (fs for an ms). 'tb': the lower panel is
under the captions.

`dofFix(scene)`: call at the end of every build (the template's `shot({ scene, camera, update })` does). main.js's depth
of field reads a depth picture drawn with one plain material: without this a card person's whole rectangle, a grill's
whole pane and a lamp's light beam write depth there, so the air round a person stays sharp, everything behind a grill
takes the grill's focus and a person under a lamp blurs. It changes only that depth picture.

## Walking

`lakadKuha(t, lakad, { anggulo 'pahilis', size 'ms', panig 1, fov 38, lag .35, lead .12, street 4, iwas, roll, ap, maxblur })`
→ a kuha for a person walking with `lakadSa` (`lakad.js`; `lakad` is what `lakadSa(p, t, …)` returned), already through
`guard(K, street)` (`street: 0` indoors) and, with `iwas` (parked vehicles), `iwasan` (before `sunod`'s `lampas`, so
its aim is laid from the lifted camera). Pure in `t`: it reads where they are and where they head from `lakad.at`, never
from the last frame. The distance comes from `size` as in `frame()` (ms: 3.8 m from a 1.62 m adult's face at fov 38),
the face sits at `FACE_Y[size]` and the card's lean toward a camera above is allowed for.

| `anggulo` | The camera (angle on the ground from the heading) | The walker's view |
|---|---|---|
| `salubong` | ahead on the path, about eye level (el .04), aimed at the face: they walk at the camera, which backs away | `harap` |
| `sunod` | behind and a little above (el .14); its `lampas` of 2 m: the aim point sits 2 m past the face along the same line (about chest height) | `likod` |
| `pahilis` | the front diagonal, 45° (el .06) | `pahilis` |
| `gilid` | the side truck, 90° (el .05) | `gilid` |
| `paa` | 54°, the camera .25 m off the ground: the feet step past low, in frame at ms (feet at about y 1130) | `pahilis` |
| `taas` | 50°, 40° up (el .7, the camera about 3.5 m up at ms): a high angle, tracking | `pahilis` |

- `panig` 1 puts the camera on the walker's right, so across the frame they walk left to right; −1 the other side.
  `salubong` and `sunod` have no side.
- It is `follow()` run its own delay ahead (.27 s at lag .35), so the trail is centred on the walker: a steady walk holds
  the angle (within 3°) and the distance, and no walking style flips the view at ms. A start and a stop are eased over
  the lag window: the camera starts easing about .27 s before they set off and settles about a second after they stop.
- The camera glides; the body's surge over each planted foot shows in the frame (about ±30 px across at a gilid ms)
  instead of shaking the picture. The lead (room ahead, .12 of the width) eases in and out with the walk.
- A corner swings the camera round with them in about a second, centred on the corner (the heading is eased over about
  2 × lag). For a calm shot cut at the corner instead. A U-turn flips the camera: cut there.
- Keep `taas` at ms or wider: at cu its camera is almost over the head and a quick walker crosses into `gilid`.
- Cut before a walker reaches a gate or a door: the street guard lets go once the aim passes |z| 4.
- The walker's root sits in the scene (`lakad.at` gives world points), not in a moved or turned group.
- Parked vehicles: pass them as `iwas` (the template's `film()` passes the street's `A.sasakyan`, the motorcycle and the
  tricycle, to `apply`: `lugar()` puts the list on its scene and `shot()` hands it to the shot's camera, every time, so
  a camera reused from another shot gets this scene's list or none; push a reel's own parked ones into that list, and a
  shot whose street is not from `lugar()` sets `scene.userData.iwas` before `shot()`). To leave the vehicles out on
  purpose, e.g. a camera on a passenger inside the parked tricycle, set `camera.userData.iwas = []` after `shot()`
  (`const r = shot({ scene, camera: c, update }); c.userData.iwas = []; return r;`). A walk
  camera that comes to one rises over it, .4–.7 m over the template's tricycle, gliding up and down (at most .08 m a
  frame at 30 fps, where the walk alone moves it .05), with the face still above the captions (it drops up to about
  60 px at mcu). Without it the camera went inside the tricycle, e.g. on the south sidewalk going +x, `pahilis` ms
  `panig: -1`, about 4.6 s into the walk.
- Seen from every angle (`kalye/`): `iwas` does not go over what is more than a metre above the camera (the lift
  fades out by 1.4 m: a jeep or a bus at eye level; any vehicle at all for a `paa` camera, .25 m up), and neither it nor the guard (|z| < 4) avoids trees
  or what stands between the camera and the walker. Keep the camera's side of the street (the side `panig` puts it on)
  clear of all that and of vehicles not in the list, or it ends up inside a van, over a pickup bed or behind a trunk (`pahilis`, `gilid`, `paa`), and dark at
  night. At night a car's headlight also whites out a card in view (`sunod`, `taas`): see `docs/sasakyan.md`.

Reference strips (start → end, 5 stills each): `$ROOT/references/bayan-assets/kamera/lakad_<anggulo>.png` for salubong, sunod,
pahilis, gilid, paa and taas (also in `_sheet.jpg`). The shots are the last six in `_lab/kamera/demo_shots.js`
(`lakad_<anggulo>`, 4 s each: a nanay walking +x along z .6); `sync_demo` in `lab.sh` copies `kamera.js`, `tauhan.js` and
`lakad.js` in (`ENGINE=<engine dir> source lab.sh` to use a worktree's engine).

Street strips with parked and passing vehicles and trees, day and night, start → middle → end: `$ROOT/references/bayan-assets/kalye/<anggulo>-<araw|gabi>.png` and `_sheet.jpg` in that folder (code: `_lab/kamera/ikot_shots.js`, six anggulo × two hours, different roles).

The order in a shot's `update(t)`: walk, then the camera, then the view pick, then read what was drawn. `lakadSa` sets
`papunta`, so the view comes from `root.userData.harap(camera)` (`docs/tauhan.md`); with the camera placed first it
picks this frame's view, the same one main.js then draws.

```js
import { lakadSa } from './lakad.js';
// …in the build: const rosa = put(scene, tao({ ...LOOKS.tindera, pangalan: 'rosa' }), V(x0, 0, .6)); const c = cam(38); const glow = glowSprite('#ffd36a', .5);
update(t) {
  const lakad = lakadSa(rosa, t, { daan: [[x0, .6], [x0 + 6, .6]], simula: .3 });   // 1. where she is, papunta
  const r = K.apply(c, K.lakadKuha(t, lakad, { anggulo: 'salubong' })); // 2. the camera (lakadKuha already guarded the street)
  rosa.root.userData.harap(c);                                                          // 3. this camera's view
  rosa.root.updateMatrixWorld(true);                                                    // 4. now kamay, ilawPunto, anyo
  glow.position.copy(rosa.card.localToWorld(rosa.kamay.R.clone()));
  return { ...r, bloom: .6 };
}
```

## Gotchas

- Cards lean back toward a camera above their middle, up to `p.maxTilt` (.75): frame() allows for it. Top-down: 1.1.
  OTS foreground: ≤ .1, or a's head swings into the lens. A tindera behind the counter can stay at 0.
- A camera inside a house shows black or a wall: keep `{ street: 4 }` on street shots (it slides the camera toward the
  subject and widens the fov). Lamp heads hang at y 6.4 over z 1.7 (posts x −22, −9, 4, 17 at z 3.45): an aerial or a
  crane can put one over the subject on frame 0; check the first frame. `silid()` has a ceiling at 2.8 m: el ≤ .45 at ms.
- Depth of field blurs by (focus − depth) × ap, capped at maxblur (about .4 × maxblur × 720 px: .035 ≈ 10 px). Racks
  across about 1 m (a grill in front of a face) need ap .06; across 2.5 m, .01. ap .004–.005 is a calm soft background.
- The bloom on a face right under a street lamp makes the eye whites glow: bloom .3 there.
- A mark beside a face in a close-up: place it after apply, along the camera's right and up
  (`V(.3, .26, 0).applyQuaternion(c.quaternion)`), or it leaves the frame.
- A move that starts mid-shot wants `v0` 0 (or a key at t0 > 0); one that starts the shot keeps v0 .5: no dead starts.
- shock at amp 1 is about 5 px: hard to see in a still, right in motion. 1.2–1.5 for a scare.
- handheld: the owner's reference reels have none on calm shots; keep it for fear, a chase, found footage.

## Camera grammar (owner's reels, measured 2026-12-16)

- A new view every 1–3.5 s (the template: 14 shots in 25 s). Something moves in about 90% of frames: every shot
  moves from its first frame and held shots keep a slow push-in. Change the size or the angle at every cut (MS → ECU →
  high WS …); never two straight-on eye-level shots in a row.
- Hook (0–2 s): an aerial drifting and turning over the place, or a close-up already pushing in. Don't show the
  surprise on frame 0 (bayan reels are voice-only: the reveal lands on its word with a sound hit).
- Setup / arrival: follow (low, lagged), truck along the street, crane down until the store's sign rises behind them.
- Watching, doubters, gossip: overShoulder, a rack focus through a foreground (a grill, a bush, a crate), an ECU of the
  eyes, a slow orbit round the whisperers, a low angle on a crowd, a high angle on someone alone.
- Explanation: a slow pushIn on the speaker (.2–.3 over the shot), cutaways at 1.5–3 s, alternate sizes.
- Walks: `lakadSa` with `lakadKuha` (`## Walking`). `salubong` or `pahilis` for arriving, `sunod` for leaving or going
  into a place, `paa` for tension. A side walk (`gilid`) is only one shot among others: never two in a row, and never the
  only walk angle in a reel. One walk can be cut several ways if it runs in the reel's time (the template's shots 9–11:
  `pahilis` → `salubong` at mcu → `sunod`, 1.1–2.3 s each). The camera rises over the street's parked motorcycle and
  tricycle (`iwas`); keep anything taller off its path, or move it, and check the stills: the guard keeps only |z| < 4.
- Reveal: reveal() from behind something, a fast pullOut (D .6–1.2), whipIn landing on the word, a shock on the hit.
  A white flash (flashOut .1 s + flashIn .28 s) for a time jump; a whip (.2 s each side) between places.
- Ending / cover: a close-up pushing in with a small dutch (.06–.1), the mark (?, !) in frame, the face above the
  captions; the reel ends .5 s after the last word, so the last frame is the cover.
- Lengths: moves of .6–1.3 s inside a shot, or one move over the whole shot; rack .6–.8 s; orbit about 8°/s; whips
  .2 s a side; impacts 6–8 frames.
