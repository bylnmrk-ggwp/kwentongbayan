# tauhan.js: the new look (2026-12-16), for SKILL.md

Written into `engine/src/tauhan.js`. Same exports as before (`tao`, `LOOKS`, `POSES`, `lakad`, `takbo`, `ik`, `BALAT`, `BUHOK`, `bula`, `marka`), same `P` API (`set`, `punto`, `upoTaas`, `maxTilt`, `root.userData.harap`), same canvas layout (feet at `FOOT`, `siwang.js ulo()` still crops the head with its default `cy`).

## Three looks: `estilo`

- **`'kinang'` (the default since 2026-12-18)**, from a talking-cartoon reel the owner sent: everything of bilog below (body, clothes, hair, hats, props, poses, emote marks, bean bodies, dot eyes) with
  - a bigger head: about 2.5 heads tall, a child 2.2 (`HR` .2 / .228), the shoulders lowered to sit under it (`SY` -.615 / -.555);
  - the face, arms and round hands in the skin colour made 18% lighter (a cartoon skin; `balat` still sets it), small ears tucked under the head's ink line (none under `mahaba`, `gusot` or `bob` hair, nor under `belo`, `talukbong`, `sarado` or `helmet`);
  - big glossy eyes: a white eye in a thin ink line, a brown iris (dark at the top, amber below) filling most of it, a dark pupil, a big catchlight up left and a small one down right, a heavy upper lash line; a woman or a girl (a dress, a skirt or long hair; `pilikmata: true | false` overrides) gets two lashes at each outer corner. `gulat` widens the eye and shrinks the iris; lids, blinks, `duda`, `antok`, `galit`, `masaya`, `pikit`, `itim`, `x` as in bilog;
  - thin arched brows set higher, a stronger blush further out, a mouth set a little lower (`MS` .7).
  - Talking mouths: `bibig: 'salita'` takes `patinig` ('a' wide, 'e' wider and flatter with the teeth, 'o' round, opening with `buka`) and `sigla` (< 0: the corners down, for sad talk); with a `patinig` and `buka` under .05 the lips are shut (`seryoso`, or `simangot` when sad). `bibig: 'kulot'` is a nervous wavy shut mouth. `src/bibig.js` sets all of these from the voice: `mukha: { ...bibig(T, line) }`.
  - Checked: bilog and dati draw pixel for pixel as before (9920 cases of the lab's `compare`); kinang's front, side and back draw as main's kinang did before the walking work (4960 cases: `ESTILO=kinang node sheet.mjs compare x`, against `baseline-kinang.json`).
- **`'bilog'`** (the default from 2026-12-16 to 12-17): a big round warm-white face (`#f8f5ef` whatever `balat`) in a plum ink line that is heavier at the bottom right; no ears or nose; pink blush ovals; ring eyes (white, black ring, solid pupil, no catchlight); short thick rounded brows drawn over the fringe; a small mouth (open shapes dark red with a pink tongue); flat glossy hair (one lighter arc); thin stick limbs in the skin colour with a thin ink line, sleeves and trousers over them; round white hands; small dark rounded shoes or slippers. About 2.8 heads tall, a child 2.4. Old people get wrinkle lines and grey brows. `balat` still colours the arms and legs.
- **`'dati'`**: the first look, pixel-identical to the old module (checked on 480 look × pose × face × prop cases). Old reels that copy their own `tauhan.js` are untouched; to keep a new reel in the old look: `tao({ ...LOOKS.tindera, estilo: 'dati' })`.

Everything below works in every look unless it says bilog (bilog there means kinang too).

## New `tao()` options

- Body, bilog only: `hugis: 'butil'` (a bean: one rounded oval from shoulders to hips in the shirt colour, wider at the bottom, stick arms from its upper sides, stick legs from its bottom; a dress makes a longer bean), `mataHugis: 'tuldok'` (small solid dot eyes, no white; half lids for `duda`/`antok`, `gulat` shrinks the dot inside a white ring; brows longer, heavier and 1.35× as mobile with `kilay`; no blush unless `pisngi: true`), `kamay: 'tuldok'` (small ink-dot hands).
- `lugarTaas` (0..): room above the head in body units, for raised torches and long props (`sigaw` + `sulo` needs .3–.35). Feet stay at the root; only the card grows upward.
- `damit`: `kamisa` (collarless shirt, sleeves rolled below the elbow), `baro` (with wide sheer sleeves the arm shows through; `kulay2` the sleeve), `sotana` (cassock to the feet, buttons, white collar tab), `coat` (white doctor's coat over a shirt of `kulay`; `kulay2` the coat), `uniporme` (pressed polo or blouse, creases and a name pin; `pin: false` off), `terno` (a gown with butterfly sleeves, to the feet).
- `habaDamit: 'paa'`: a `bestida` or `duster` to the feet. `punit: true`: a torn jagged hem (dress, sotana, shirt, skirt).
- `ibaba`: `saya` (a long skirt), `rolyo` (trousers rolled to mid-shin with a cuff). `disenyoIbaba` on any skirt: `guhit`, `patadyong` (a woven check), `bulaklak`, `tuldok`.
- `disenyo: 'banda'`: reflective bands across a work shirt.
- `sombrero`: `salakot`, `buntal` (straw hat with a dark band), `panyo` (head scarf knotted at the side; `tuldok: true` white polka dots), `putong` (a head cloth or towel wrap), `pulis` (peaked police cap), `nars` (nurse's cap with a red cross), `belo` (a veil to the shoulders; a dark one is a nun's veil with a white band, a light one a bridal veil). Colour: `kulaySombrero`. The old `cap`, `hardhat`, `helmet`, `sarado`, `toga` stay (bilog: the cap sits higher so the visor clears the eyes). Since 2026-12-17: `talukbong` (a cloak's hood, the face in its opening; give the look `lugarTaas: .12`), `mitra` (a bishop's mitre with a gold band and cross; `lugarTaas: .3`), `santa` (a red Santa hat flopping to one side, white fur band, pompom; `lugarTaas: .22`). Change `P.look.sombrero` between `set()` calls to pull a hood down.
- `santa: true`: Santa's suit trim over a red `jacket`: white fur at the hem and down the front, a black belt with a gold buckle (with `katawan: 'mataba'`, `balbas`, `sombrero: 'santa'`).
- `buhok`: `wala` (none: under a veil), `hawi` (swept to one side with a flick), `gusot` (a ghost's long tangled hair over the face and to the knees), `tirintas` (a braid), `nakapusod` (a ponytail; `tali` the tie's colour).
- Over the clothes: `tsaleko` (vest colour), `kwintas` (bead necklace colour), `istetoskopyo: true`, `kurbata` (tie colour), `laso` (bow at the collar), `tsapa: true` (a gold shield badge) or `tsapa: { text: 'K', kulay, tinta }` (a round badge with a letter; bigger on a bean), `sulat: 'TANOD'` (printed on the back, small on the chest; `kulaySulat`), `panyoLeeg` (neckerchief colour), `bag` (backpack colour: straps in front, the pack behind in side and back views), `apron` (bilog: only its ties from the back).
- Feet: `kulaySapatos` (shoe colour), `tsinelas` (slipper colour).
- A look may carry defaults for `set()`: `hawak`, `pose`, `mukha`, `anino`, `matangAnino`, `kulayAnino`, `kulayMata`. `set({ mukha })` replaces the face as before: spread `...P.look.mukha` to keep a look's face.

## Faces (`mukha`)

- Every `mata` and `bibig` works in bilog. Bilog `duda` is a half-lidded side-eye and `antok` heavier lids looking down, unless `tingin` is given; `galit` lids slant down to the nose.
- New emote marks drawn on the card by the head (bilog): `kislap: true` (yellow sparkles: proud, smug), `ugat: true` (a bold red anger vein in the hair's corner), `tanong: true` (a question mark at the head's top corner). `pawis`, `luha`, `galit`, `pula` as before.
- `marka()` sprites gain `'ugat'` and `'kislap'`.
- `matangAnino` in bilog: the eyes sit where the ring eyes are; `kulayMata` also tints the core (nilalang: red); no eyes from the back.

## Views and the automatic view (`papunta`, since 2026-12-18)

- `set({ view })`: `harap` (front), `pahilis` (three-quarter front), `gilid` (side), `pahilisLikod` (three-quarter back), `likod` (back); `flip` 1 faces its right, -1 its left. A pose's `views` lists the views it draws well in (`upo`, `upoYakap`: harap, gilid, likod; `yakap`, `luhod`, `sakay`: gilid only).
- `set({ papunta })`: the heading in the root's parent space (0 = +Z, PI/2 = +X; `lakadSa` sets it every frame). It turns on the automatic view: each `root.userData.harap(camera)` picks the view from the heading and that camera (the angle between them under 22.5° harap, under 67.5° pahilis, under 112.5° gilid, under 157.5° pahilisLikod, else likod; only among the pose's `views`, the nearest). `pahilis`, `gilid` and `pahilisLikod` take the flip from the camera's side; `harap` and `likod` keep the `flip` given. A `view` in the same `set()` wins; `set({ view })` alone or `set({ papunta: null })` turns it off. `P.anyo` is the `{ view, flip }` of the last drawing.
- With `papunta`, read `ilawPunto`/`kamay`/`punto`/`anyo` only after `p.root.userData.harap(shot.camera)`: the calling-order rule is in `## Walking` below.

## Walking (2026-12-18)

Card people used to walk only sideways. Now a person walks in any direction on the ground, drawn in the right one of five views.

- **Views**: the five views (`harap`, `pahilis`, `gilid`, `pahilisLikod`, `likod`), `papunta`, `P.anyo` and a pose's `views` are described in the section above. Every walk style is drawn in all five (`lakad.js`: `walkLimb`), so a person walks in any direction on the ground.
- `P.binti` is the leg length in metres; `lakadSa` needs it to fit the stride to the ground. `P.hita` (the thigh, metres) and `P.hilig` (the body's own lean: an old person's .05) let it keep the feet on the road.
- **`lakadSa(p, t, { daan, bilis, istilo = 'karaniwan', simula = 0, pose = 'tayo', k = 1 })`** (`import { lakadSa } from './lakad.js'`) walks person `p` along a path and is pure in `t`. `daan` is a list of `[x, z]` points on the ground (corners ease the heading); `bilis` m/s (default: the style's own); `simula` the start time in s, standing before it and after the end in `pose`; `k` in (0, 1], how hard (the swing; 0 or less is no walk: they stand at the start, as with `bilis: 0`). The stride is fitted to the path, so the planted foot does not slide, and the bob is capped so the lower foot never sinks into the road (`bobSagad`, per view: the pose's `bobSa`, which the card draws). It sets the root's x/z, `pose` and `papunta` and returns `{ tapos, layo, papunta, at(time) → { x, z, papunta }, p }`. `tapos` is when they arrive; `at` is what `K.lakadKuha` reads.
- `lakadSa` keeps the root's y. On a barangay sidewalk set y .16 yourself, and don't run one path across a curb: end the walk at the curb, or keep the path on one level.
- **Styles** (`istilo`; default speed): `karaniwan` (1.2 m/s, the normal walk), `mabagal` (.7, slow, a little stooped), `pagod` (.6, tired: short steps, shoulders down), `masaya` (1.4, big swing and bounce), `takot` (1.5, short quick steps, arms tucked, knees bent), `pasan` (.9, carrying something on the shoulder, arms up), `takbo` (3, running). `lakad(p, k, istilo)` is the bare pose for a phase; `takbo(p, k)` is `lakad(p, k, 'takbo')`.
  - `pasan` draws no load: add one at `P.kamay` (a sack or box), or keep it to `gilid`/`sunod`. In front and diagonal views its bare hands cross the chest and read as crossed arms. In each update: `lakadSa`, the camera, `harap(shot.camera)` and `updateMatrixWorld(true)`, then put the load at `card.localToWorld` of the hands' midpoint, moved toward the far shoulder (card-local x about +.3 m × `P.anyo.flip`, the side the face turns to) and a little behind the card (.15 m away from the camera along the card's normal), turned with the card, so it shows beside the head and the head and hands stay in front. A burlap capsule (`CapsuleGeometry(.16, .42)` lying along x) reads as a sack; `panaderya.js`'s `sako()` is a standing one.
- **Calling order**: with `papunta`, place the camera first, then call `p.root.userData.harap(shot.camera)` before reading `ilawPunto`, `kamay`, `punto` or `anyo`; in a PiP shot this follows the main camera. A `set()` alone draws with the last camera's pick (the previous frame's, the PiP camera's, or none when a render starts mid-shot), so a render that starts mid-shot would differ from a play-through. main.js's own `harap` with the same camera then finds the same pick and does not redraw.

```js
// in a shot's update(t); lakadSa and K are imported and the camera c (cam(38)) and the person rosa are made in the build
const lakad = lakadSa(rosa, t, { daan: [[x0, .6], [x0 + 6, .6]] });
K.apply(c, K.lakadKuha(t, lakad, { anggulo: 'pahilis' }));   // the camera first (lakadKuha already guarded the street)
rosa.root.userData.harap(c); rosa.root.updateMatrixWorld(true);              // then the view, then read kamay / ilawPunto
```

- Shots that follow a walker: `K.lakadKuha` (`docs/kamera.md`, `## Walking`).
- Reference images: `$ROOT/references/bayan-assets/tauhan/lakad/`: `<istilo>.png` (karaniwan, mabagal, pagod, masaya, takot, pasan, takbo): that style in the five views, 8 phases a row, then the same flipped; `lakad.png`: every style × every view at phase π/4; `<istilo>_<view>.mp4`: 35 two-second loops (30 fps). They are drawn in `kinang`, with `lakadSa`'s bob cap (`bobSa`), so the feet stay on the line. Lab: `$ROOT/references/bayan-assets/_lab/tauhan`: `node sheet.mjs lakad out.png <istilo>`, `lakadAll out.png`, and `lakadFrames <dir> <istilo>` (the frames for the clips).

## Sitting, lying and kilos.js (2026-12-18)

A person sits, lies down and gets up in the same card, from any camera. `kilos.js` drives whole sequences (walk to a seat, sit, stand up and walk away; walk to a bed, lie down, get up) so a reel only gives it the places.

- **`upo` is a fraction, 0..1**: a pose's `upo: true` is seated (as before); a number is part way down (or up). `lakad.js upoTayo(k, { istilo = 'karaniwan' })` is the sit move's pose at k: the legs swing, the body leans forward about the hips (most at k .5) and the arms reach forward. The card also drops `.2 × k` of its height (the seat drop). At k 0 it draws as `tayo`, at k 1 as `upo` (checked pixel for pixel, every look and view). Once k > 0 its `views` are `UPO_VIEWS` = `harap`, `gilid`, `likod`: a seated person never uses a diagonal, so a diagonal camera picks the nearest of these. A walk-marked pose may carry `pahilis` (0..1, default 1: how far round a diagonal reaches; 0 none) so a turn into a seat narrows its diagonals away without a snap (`kilos.js` sets it).
- **`upoY(binti, k, sahig, upuan, upoTaas, sukat)`** (`lakad.js`) is the root's y at k for a person with legs `binti` metres long, from the floor `sahig` onto a seat whose top is at `upuan`: the feet stay on the floor (the lower of the side and the front drawing's) and the hips never go below the seat. **Always pass the person as `sukat`** (`upoY(P.binti, k, 0, .45, P.upoTaas, P)`): it reads `P.taas`, `P.hita` and `P.hilig`, and without it a child, a bean or an old person gets an adult's legs. k 0 gives `sahig`, k 1 gives `upuan - upoTaas`.
- **The contract**: seated, `root.y = surface − P.upoTaas` (`P.upoTaas`: the hips are that far over the root, and sit on the surface). Part way, `root.y = upoY(…)`. A sit move's feet stay where they stood while the root goes back onto the seat (`paaHarap` in `lakad.js` is how far forward the feet go), so a seat's point is where the hips go, not where the feet stand.
- **Lying: `set({ higa, panig, ulo, unan })`**. `higa` 0..1 (0 as the pose says, 1 flat); `ulo` the head's heading on the ground (as `papunta`; default `papunta + π`, else π); `unan` the pillow's height in metres (default `.12`: `papag`'s and `kama`'s; `0` flat on a mat). The person lies back about the hips, which stay on the surface (seat the root first, as the contract above), so a sit move is the way in. `root.userData.harap(camera)` picks the form from the camera and turns the card:
  - `panig: 'tihaya'` (on the back, the default): **profile** (the side view, the drawing rolled back about the hips) when the camera is beside the body, or **flat** (the card laid face up: the front view, the back view from behind) when the camera is higher than 55° over it or within 30° of the body's axis, either end. `P.anyo.higa` is `'profile'` or `'flat'`.
  - `panig: 'tagilid'` (on the side): the body turns as it lies, so the view goes with `higa`: in profile from the side view (sitting up) through the three-quarter to the front view (lying, facing the camera); in flat from the front (or back) through the three-quarter to the side view.
- **`P.gitnaUlo`** is the head's centre as drawn, in the card's local space (with the seat drop, a lean, a stoop and a lying head). `kamera.js uloNgKard(P)` turns it into world points (`docs/kamera.md`).
- **`kilos.js`** (`import { umupo, tumayo, humiga, bumangon } from './kilos.js'`). Each is **pure in `t`**: call it in `update(t)` before the camera; it works the whole sequence out from its options, keeps nothing between calls, and sets pose, `papunta`, `higa`, `panig`, `ulo`, `unan` and `hihiga` on `p` for that moment (so a render can start anywhere and nothing from an earlier call stays). It returns `{ tapos, at(time), papunta, p }`: `tapos` when it ends; `at(time)` where the root is and how seated, bent or lying at any time: `{ x, y, z, papunta, upo, higa, ulo, lean }` (`upo` 0..1, `higa` 0..1, `ulo` only from the turn on a bed's edge to the end of lying (else `undefined`), `lean` the body's forward bend in radians); `papunta` the heading now.
  - `umupo(p, t, { daan, upuan, harap, … })`: walk `daan` (`[[x, z], …]`, optional) to the spot in front of the seat, turn round to `harap`, sit down (about .9 s). `upuan` `[x, y, z]` is where the hips go, on the seat's top; `harap` the way the seated person faces (as `papunta`: 0 = +Z). `daan` ends at the spot (about .26 m in front of the seat for an adult); if its last point is elsewhere the walk goes on to it. Without `daan` they stand at the spot facing `harap`.
  - `tumayo(p, t, { upuan, harap, daan, … })`: from seated, lean forward (.25 s), rise (about 1 s) onto the spot in front, turn to `daan`'s first heading and walk it (optional).
  - `humiga(p, t, { daan, higaan, ulo, panig, unan, lapad, usog, dako, … })`: walk to a bed, sit on its edge (just past its side), turn along it with the legs up (.5 s), move the hips in (.35 s), lie back (1.1 s) to `higa` 1. `higaan` is the bed's `userData.higaan` in the world; `ulo` the head's heading (an engine bed with its head at its −z: `bed.rotation.y + π`). `panig` `'tihaya'` (default) or `'tagilid'`. `unan` the pillow's height (default `.12`). `lapad` the bed's width in metres (default 1.2, a `papag`; a `kama` is 1.5). `usog` how far the hips lie toward the foot end from `higaan` (negative: toward the head; by default the head's centre lies .74 m from `higaan`, on an engine bed's pillow, and its top no further than .93 m, so a tall person's hips go toward the foot and a child's toward the head). `dako` 1 or −1, the side to sit on (1 the bed's own +x); by default the side `daan` ends on, else 1.
  - `bumangon(p, t, { higaan, ulo, daan, wakas, … })`: the reverse: sit up (1.1 s), hips out to the edge (.35 s), turn to face out with the legs down (.5 s), then `wakas: 'tayo'` (the default) stand up and walk `daan` as `tumayo`, or `'upo'` stay seated on the edge. Same bed options as `humiga`; the side is `dako`, else the one `daan` starts on, else 1.
  - Options for all four: `simula` (when it starts, s; before it the person is in the start state, after `tapos` in the end one), `istilo` (the walk style, also the steps, the sitting lean and a load; default `karaniwan`), `bilis` (1: every move's length is divided by it and the walk goes at the style's speed times it), `sahig` (the floor's height, default 0). A bad option throws (`p.binti` or `p.upoTaas` missing, an unknown `istilo` or `panig` or `wakas`, an `upuan` or `higaan` that is not `[x, y, z]`, a `harap` or `ulo` that is not a number).
- **One short example**, a camera that follows the face through the whole sequence (the camera reads the same `at(t)` that sets the person):

```js
import { umupo, tumayo } from './kilos.js';
// in the build: const bk = put(scene, bangko(), V(0, 0, -1.3)); const upuan = bk.localToWorld(bk.userData.upuan.clone().add(V(0, 0, .2))).toArray(); const c = cam(38);
update(t) {
  const s = t < 6 ? umupo(tatay, t, { daan: [[-2.6, .3], [-.9, .1]], upuan, harap: 0, simula: .3 })
                  : tumayo(tatay, t, { upuan, harap: 0, daan: [[.9, -.2], [2.7, .5]], simula: 6 });
  const k = K.frame({ p: tatay, ...s.at(t) }, { size: 'ms', az: .5 });   // 1. the camera, from the same state
  K.apply(c, k, { street: 4 });
  tatay.root.userData.harap(c);                                           // 2. this camera's view, as a walker's (above)
}
```

- **Known limits**
  - A bench's `upuan` must be the plank's front edge (a little past it, as reels seat people): a card at the plank's middle is hidden by the plank's near half from a front camera.
  - A `kama` needs `lapad: 1.5`. The default 1.2 is a `papag`'s: on a `kama` the edge seat is .1 m inside its side and looks sunk.
  - Pass `unan: 0` on a `banig` or a `papag({ unan: false })`: the pillow default is .12.
  - A `tagilid` sleeper always faces the camera.
  - Lying ignores `view` and `flip`, so pass `ulo` explicitly.
  - From a steep camera on the bed's long side the mat still hides a seated person's lower torso (the card leans toward a camera above).
  - Flat lying seen from the foot end shows short legs mid-move; from the head end the flat body is a sliver.
  - Fast turns are capped at 10 rad/s, so above `bilis` ≈ 1 a half turn lasts longer than .5 s / `bilis`.
  - The drawing switches once, from the seated view to lying's start view, partway through the turn onto the bed.
  - `kamera.js`'s head point for a lying person is about 20–60 px off the drawn head at 720 px wide.
  - `hihiga` (`true` or a point `[x, z]`: where the root will lie, so the automatic view is the one lying would start with) and the turns' `pahilisDulo` (which side of the heading a turn's diagonals change on) are set by `kilos.js`: do not set them yourself.
- **Reference images**, `$ROOT/references/bayan-assets/tauhan/`:
  - `upo/`: `upo.png` (`upoTayo(k)` in 11 steps onto a .47 m seat, front, side and back, with the root's height and the lean); `umupo_<view>.mp4` and `tumayo_<view>.mp4` for `harap`, `gilid` and `likod`: a `tatay` walking to a bangko, turning, sitting; standing, turning and walking off (30 fps, driven by `kilos.js`, one fixed camera).
  - `higa/`: `<form>_<gilid|paa|taas>.png` for `tihaya` and `tagilid`: three frames each (hips in on the edge, lying back, lying) from beside, from the foot end and from above; `humiga_<form>.mp4` and `bumangon_<form>.mp4`: the whole move on a papag, from beside.
  - `cast/<role>.png`: 29 roles (`pari` … `ikakasal`), each in `kinang`: the walk in five views, running (side, front), sitting down at k .5 and seated (front, side), lying (profile, flat), getting up halfway; `cast/_<move>.png`: every role side by side for `lakad` (three-quarter), `takbo`, `umupo`, `upo`, `higa` (profile), `higaFlat` and `bumangon`.
  - Labs: `_lab/tauhan` `node sheet.mjs cast <outdir> [role,…]` (the cast sheets; `sync.sh` copies `tauhan.js`, `ink.js`, `lakad.js` and `kilos.js` in first), `_lab/kamera/clips.sh` and `clips2.sh` (the clips, from the `kilos_*` and `ref_bangko_*` demos in `demo_kilos.js` run in a copy of the engine: `kilos_eng` in `lab.sh`, with `ENGINE=<engine dir>`), `_lab/kamera/sheet_all.py` (`kamera/_sheet.jpg`, now with the kilos and higa sheets).

## Hand props

- `hawak` (right hand) and now `hawakKaliwa` (left hand) take: `telepono`, `walis`, `plastik`, `tasa`, `pera`, `payong`, `tulos`, `sulo`, `kawayan`, `prutas`, `patpat`, and new `maso` (sledgehammer), `pala` (shovel), `itak` (bolo), `lambat` (hand net on a pole, over the shoulder), `tungkod` (a cane to the ground), `sanggol` (a swaddled baby held in both arms; use pose `karga`), `kandila`, `flashlight` (front: the lens and rays toward us; side: a short beam), `bayong`, `rosaryo`, `bulaklak` (a bouquet; white on a `terno`), `gasera` (oil lamp), `timba` (pail), `salakotHawak` (a salakot held at the side).
- `hawakAng` (radians) turns the new long props (maso, pala, itak, lambat, tungkod, flashlight, salakotHawak).
- `P.ilawPunto`: the flame or lens of `kandila`, `flashlight`, `gasera` or `sulo` in the card's local space (null otherwise; the right hand's if both hold one). Put a 3D glow there each frame: `p.root.updateMatrixWorld(true); glow.position.copy(p.card.localToWorld(p.ilawPunto.clone()))` with `glowSprite` or `ilaw`.
- `P.kamay.L` / `P.kamay.R`: both hands in card-local space, every frame. `P.punto(x, y)`: a point in body units in card-local space, in the drawn flip.
- With `papunta` (a walker), call `p.root.userData.harap(shot.camera)` before reading these: the rule is in `## Walking` below.
- An arm in a pose may be `{ ik: [x, y], ikGilid: [x, y] }`: a second hand point for the side view.

## New poses

`karga` (cradling: with `hawak: 'sanggol'`), `sigaw` (both arms up, pumping: a mob; with `hawak` + `hawakKaliwa: 'sulo'` and `lugarTaas: .35`).

## New LOOKS

Old ones all kept. New: `magsasaka` (buntal, striped sando, rolled trousers, mustache), `magsasakaSalakot` (kamisa, salakot, towel), `mangingisda` (head wrap, shorts, barefoot), `dalagangBukid` (baro't saya with patadyong, polka-dot scarf), `binatangBukid` (kamisa, red neckerchief, salakot), `lolaDuster`, `lolongTungkod` (buntal, vest over kamisa, cane by default), `pari` (black sotana, collar tab, glasses), `madre` (dark veil, cassock), `albularyo` (red head cloth, beads, rolled trousers), `pulis` (peaked cap, gold badge, uniform), `doktor` (white coat, tie, stethoscope), `nars` (all white, nurse's cap), `guro` (blouse with name pin, glasses, bun), `estudyanteLalaki` / `estudyanteBabae` (white uniform, backpack; her ponytail, bow and checked skirt), `tsuper` (cap, towel, mustache), `tinderaPalengke` (apron, ponytail), `kargador` (sando, towel, head wrap), `engkanto` (pale, tangled black hair, torn white dress to the feet), `nilalang` (a tall dark shadow creature: torn dark dress, `anino: 1`, red `matangAnino`), `ikakasal` (terno, bridal veil, bouquet), `nobyo` (barong), `inaKarga` (a mother holding a baby: `pose: 'karga'`, `hawak: 'sanggol'`), `sundalo` (camo uniform, cap), `tanod` (vest with TANOD on the back, cap), `pulubi` (torn clothes, barefoot), `donya` (old rich lady: pearls, glasses, long saya), and the bean ones: `bidaButil` (a young man: brown swept hair, orange bean shirt with a 'K' badge), `nanayButil` (a long maroon dress bean, bun), `tatayButil` (brown shirt; starts smug: duda eyes, ngisi, sparkles), `trabahador` (yellow hard hat, orange shirt with reflective bands). 2026-12-18: `yaya` (cream floral duster, light-blue apron, ponytail, slippers) and `gwardya` (light-blue shirt with badge, dark cap, dark trousers, shoes: a guard, not the navy `pulis`).

## Gotchas

- Cards use `alphaTest: .5`: soft beams and glows drawn on the card come out hard-edged. Make light in 3D at `P.ilawPunto`.
- A raised prop needs `lugarTaas`, or its top is cut at the card's edge; a pole held out sideways (`lambat` with a raised arm) can still pass the card's side edge (the card is .78 of the height wide).
- `payong` is drawn above the hand: hold it up with an arm `{ ik: [.1, -.74] }` and `lugarTaas: .3`.
- The bilog face is pale on any skin, so a dark-skinned person reads by arms, legs and hair only; use `balat` for that.

## Reference images (this folder)

- `<look>.png`: every look (51) front, side and back (the card as drawn).
- `looks.png`: all looks, front, one sheet. `mukha.png`: every `mata` × `bibig`, then luha, pawis, galit, pula, kilay, tingin, lingon, tilt, kurap, harina, sipilyo, kislap, ugat, tanong, pisngi, and old, glasses, mustache, child, beard, matangAnino, nilalang and engkanto faces. `mukha-tuldok.png`: the same for dot eyes (`bidaButil`). `pose.png`: every POSES entry plus walk and run phases. `hawak.png`: every prop, front and side.
- `cast-luma.png` (the old looks in the new style), `cast-bago-1.png`, `cast-bago-2.png` (the new looks), `cast-butil.png` (the bean line-up), all in the barangay street at dusk; `cast-sulo-gabi.png` (a mob with torches at night: `sigaw` + 3D glows at `ilawPunto`); `cast-kanto-gabi.png` (nilalang and engkanto with a scared child's flashlight and a beggar's gasera).
- `dati-vs-bilog.png`: the same eight people in both looks. `_sheet1-3.jpg`: contact sheets.
- Lab tools in `_lab/tauhan`: `sheet.html` + `sheet.mjs <kind> <out>` draw sheets straight from the card canvases (`kind`: looks, looks2d, mukha, tuldok, pose, hawak, lakad, lakadAll, lakadFrames; `regress` checks `dati` against `tauhan.orig.js`).
