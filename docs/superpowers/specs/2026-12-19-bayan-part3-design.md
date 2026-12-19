# Bayan engine Part 3: beds, banig, skirts, shadows, cameras — design

Date: 2026-12-19. Size: a project (eight engine fixes). Paths are under `.claude/skills/bayan/` unless they start
otherwise; line numbers are from main at cfa7620.

## Intent

The owner asked for people who walk, sit, stand, lie down and get up like a person (PRs #35, #36, #40). Eight known
glitches were left as "Part 3"; on 2026-12-19 the owner said to finish what is unfinished ("ITULOY MO ANG MGA HINDI PA
TAPOS"). Each fix must leave older reels that copy the engine working: a call without the new option draws exactly as
today unless the item says otherwise.

## Goals and non-goals

- Goals: items A–H below, each with a unit test where the logic is pure, and stills where it is a drawing.
- Non-goals: new poses or props beyond what an item needs; changing the walk; the skirt clip line ramp (H's optional
  part); cameras blocked *behind* a vehicle (the stills check already flags a hidden face).
- Anti-goal: a fix that silently moves the framing or drawing of every existing reel. Only D step 2 does that, on
  purpose, and it is the last task so it can be dropped alone.

## Approaches considered

- **One branch, one task per item, in dependency order** (chosen): B → E → F → G+H → C → D1 → A → D2. A needs B's bed
  fields and F's front-view legs; D2 changes framing, so it goes last.
- One PR per item: eight review and merge rounds for the owner to wait on, with A blocked on B and F anyway.
- Fix only the "visible" four (A, C, F, G): leaves known wrong numbers (D) and a skirt through seats (E).

## The items

### B. Beds carry their own width (`userData.lapad`)
Today `kilos.js:207` `kamaNg(p, { higaan, ulo, usog, lapad = 1.2 })`; no bed builder sets a width, so callers pass
`lapad` by hand (hospital bed needs 1; siwang's `kama()` is scaled .75 in x).
- Builders set fields on their group: `gamit.js` `papag` → `lapad = w`, `unan = o.unan === false ? 0 : .12`; `bayan.js`
  `kama` → `lapad = 1.5`, `unan = .12`; `oras.js` `ospitalSilid` → on the bed group `higaan = V(0, .74, 0)`, `lapad = 1`,
  `unan = .12` (keep `room.userData.higaan`); `gamit.js` `banig` → `lapad = w`, `unan = 0`, `sahig = true`. Leave
  `banyo.js` `kabaongBukas` alone.
- `kilos.js` stays free of three.js imports and reads a bed by duck typing: `export function saKama(bed)` →
  `{ higaan, ulo, lapad, unan, sahig }`: `bed.updateWorldMatrix(true, false)`; `higaan` = world point of
  `bed.userData.higaan`; with `e = bed.matrixWorld.elements`, `ulo = atan2(-e[8], -e[10])` (head at local −z),
  `lapad = userData.lapad × hypot(e[0], e[1], e[2])`; `sahig` = `userData.sahig === true`.
- `humiga`/`bumangon` accept `kama: bed`; explicit `higaan`/`ulo`/`lapad`/`unan` still win; with neither, width 1.2.
  Old calls give identical output.

### E. `palda` sits like the other skirts
`tauhan.js:833` plain skirt never calls `upoHem`/`saPaa` (`:532-538`), so seated it keeps the standing hem (hip + .17)
and hangs through the seat in the side view (nanay, lola, nars, guro, batang_babae, estudyanteBabae, inaKarga).
- `const bot = upoHem(HIP + .17, HIP + .1), fl = upoHem(.07, .04);` draw the lower points and hem curve inside
  `saPaa(...)`; `skirtPattern(sk, HIP - .02, bot + .02)`; `shadow(..., bot - HIP + .03, .12)`. Standing (u = 0) draws
  exactly as today.

### F. Shins stay on the bed during the turn and the hip slide
`tauhan.js:594`: front/back views of any seated pose ignore the pose's legs and hang the shins (~.233 of height, about
40 cm under the hips) while the card lifts only 5–7 cm, so from the second half of `baling` through `usod` (and back in
`bumangon`) the shins go 33–40 cm into the mattress; then lie-back start snaps to short flat legs (`paaAbot`,
`:565-568`).
- When `s.hihiga && u0 > 0 && !side`: `w = smoothstep((b − π/4)/(π/4))` with `b = a1 + a2` from the pose's legs (0
  until mid-turn, where `hihiga` turns on, so continuous); blend the front-view leg points toward the lying-flat legs at
  h = 0 (straight down, scaled by `kk0 = min(.35, (angat·taas + HIGA_LALIM)/leg)`), reusing the h = 0 lying branch so
  it joins lie-back without a snap. Without `hihiga` nothing changes.
- A pure helper in `lakad.js`, `harapPaaLalim(legs, u, { hita, binti, angat, hihiga })` (front-view foot depth under the
  hips), used by `tauhan.js`, is what the unit tests check.

### G. The contact shadow lies on the floor, not on a bed's side panel
`tauhan.js:230-232` puts the shadow at the root (y .012); on a bed edge the root is 27–39 cm up, so half the ellipse
floats in front of the kama's side panel (evidence: `references/bayan-assets/_lab/kamera/anino/kama-bago-pagkatapos.png`).
- New `set()` key `sahig` (floor height in the root's parent space); in `harap()`:
  `blob.position.y = state.sahig != null ? state.sahig - root.position.y + .012 : .012`.
- `kilos.js` `gawin` (`:261`) passes its `sahig` every frame (header contract `:28-29` says so). People not driven by
  `kilos.js` are unchanged. Accepted side effect: an `umupo` onto a chair or sofa now puts the shadow on the floor in
  front of the seat (template shots 7–8 change slightly).

### H. The shadow fades instead of popping at mid-turn
No shadow flips for exactly one frame (probed through `humiga`/`bumangon`/`umupo` at 30 and 120 fps, 24 camera
directions × 3 heights). What exists is a one-frame pop: when `hihiga` turns on at mid-turn the shadow vanishes in one
frame (and reappears in one frame in `bumangon`), the same frame the skirt is clipped and the view may switch.
- In `harap()`, while `hihiga && u0 > 0`: `blob.material.opacity = opacityDati × (1 − w)` with w the legs-up weight
  (same formula as `angatNg`, `tauhan.js:270`; 0 at mid-turn); `visible = false` only at w = 1 or lying; restore the
  reel's own `visible` and opacity after, as `aninoDati` does. Each `tao()` has its own material.

### C. `lakadKuha` keeps the camera out of parked vehicles
`kamera.js:555` `guard()` only keeps |z| ≤ 4; at seed 4 the parked traysikel (x −9.95..−7.97, y 0..1.85,
z .07..1.99) and motor (x 4.44..6.34, y 0..1.37, z −2.8..−1.92) are inside that, and ~35 walk-cut combinations put the
camera inside the tricycle for ~50 frames (e.g. south sidewalk +x, `pahilis`, ms, panig −1, walk t ≈ 4.6 s).
- `kamera.js` `export function iwasan(K, harang, { gilid = .3, lambot = .8 })`: for each obstacle visible up its
  parent chain (an Object3D, boxed with `Box3.setFromObject` each call, or a `Box3`), grow the box by `gilid`; lift the
  camera to `max(y, top + gilid)` weighted by `1 − smoothstep(d / lambot)`, d = the camera's horizontal distance to the
  grown footprint (0 inside, so it can never be inside). Aim unchanged: a small crane over the vehicle. If the lift
  would exceed 1 m (bus, jeep), leave the camera and `console.warn` once per obstacle.
- `lakadKuha` takes `o.iwas` and applies it after `guard`, before `lampas`; `apply(c, K, { iwas })` lets any kuha use it.
- `barangay()` exports `A.sasakyan = [motor, traysikel]`; the template's `film()` passes `iwas: A.sasakyan`.
- Without the option the output is identical.

### D. One head-size helper
Copies: `kilos.js:209-213` `kamaNg`; `kamera.js:53,70` `faceAt` (used by `face`, `frame`, `headOf`, `lakadKuha`),
`:85-86` `uloNgKard`, `:104-105` `scaleOf`; `siwang.js:464` `ulo()`; source of truth `tauhan.js:208,213,1924-1928`.
All fallbacks use the old `dati` numbers (.836/.804/1.004), about 5 cm above the drawn `kinang` head.
- `lakad.js` (no imports; shared by tauhan and kilos): `export const ULO_HR = { kinang: [.2, .228], bilog: [.178, .212],
  dati: [.168, .2] }` and `export function uloNg(p)` → `{ taas, gitna, R, layo }`, reading `P`'s own numbers first
  (`tao()` also sets `P.uloTaas = -HY * taas`), else the look, else today's dati numbers. `tauhan.js` builds `HR`/`RH`
  from `ULO_HR`; kilos and the three kamera sites call the helper (`siwang.ulo` keeps its own `cy ?? .21`: below).
- **Step 1 (D1):** pure refactor, every number kept; the 74 tests pass unchanged.
  `siwang.js` `ulo()` is left as is in step 1: its `cy ?? .21` is a fraction of the card's height, not a copy of the
  head-size numbers (`uloNg` gives metres and a body-height fraction). D2 decided to keep it: `siwang.ulo` stays on
  `cy ?? .21` (a crop set by eye; every reel passes its own `cy`).
- **Step 2 (D2):** `faceAt` and friends use the look's numbers. This deliberately moves every K.frame/lakadKuha aim by
  ~5 cm toward the drawn head (`docs/tauhan.md:115`); kamera test stand-ins gain a `look`; stills of the template's
  close-ups before and after.

### A. Lying down on and getting up from a floor banig
On a banig `humiga` sits on the mat's edge like a bench (`kilos.js:298`), so `upoY` (`lakad.js:306-327`) sinks the root
~.25 m and the hanging shins go 24–30 cm into the floor; the hand recipe in `docs/tauhan.md:107` and `SKILL.md:52`
works around it.
- Floor detection in `humiga`/`bumangon`: `higaan[1] - sahig < .2` or the bed's `sahig === true` (B). On the floor
  `unan` defaults to 0.
- `lakad.js` (pure): `upoSahig(k, { istilo })` — legs from tayo [.05, 0] through a kneel near `luhod` [.9, −2.2] at
  k ≈ .5 to the long sit `PAA` [π/2, 0]; seat drop with k (upo 0→1); views `UPO_VIEWS`; pose flag `sahig: true`.
  `sahigY(binti, k, sahig, surface, upoTaas, sukat)` — root height: the lower drawn foot or knee never under `sahig`,
  hips never under `surface`; k 0 gives `sahig`, k 1 gives `surface − upoTaas` (the `upoY` contract).
- `kilos.js` floor branch: walk to a spot on the mat's middle line a step toward the foot end from the hips point; turn
  (`pihit`) to `ulo + π`; an `upoSahig` move (~1.4 s / bilis) with the root moving back onto `K.hips`; then the existing
  `lie` move unchanged; `hihiga` = the hips point from when the hips reach the mat. `bumangon`: `up`, `upoSahig`
  backward, turn, walk. No `baling`/`usod` on the floor.
- `tauhan.js`: for poses marked `sahig`, front/back views draw the side legs projected (as walk front views do with
  `walkLimb` at psi 0 and tayo's splay): knees up, feet on the floor, never deeper than F's limit. Shares F's code.
- Docs: replace the recipe in `docs/tauhan.md` and `SKILL.md`.

## Proof

- Engine unit tests (`cd .claude/skills/bayan/engine && node --test test/`) stay green; each item adds the tests its
  task names. Existing `kilos.test.mjs` CASES gain `'humiga banig'`/`'bumangon banig'` (pure-in-t and continuity).
- Stills for every drawing change, rendered into a scratch copy of the engine (never by editing the engine's
  `shots.js` for a look), compared before/after; the controller looks at them.
- At the end: a short test reel for the owner (`Kwentong Bayan Videos/part3-test.mp4`) showing a banig lie-down and
  get-up, a palda sitting, a bed lie-down filmed from the foot end, and a walk cut past the parked tricycle.

## Left to the builder

Exact tuning numbers inside the stated contracts (kneel timing, lift curve), test names, and lab sheet updates.
