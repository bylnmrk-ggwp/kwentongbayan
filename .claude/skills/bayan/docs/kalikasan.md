# kalikasan.js: trees, forests, rice paddies, a river, a sunset backdrop

`engine/src/kalikasan.js`. Nature in the engine's toon look (clumped round blob canopies, flat greens and teals, ink
outlines). Builds on, and does not replace, `puno` / `halaman` (bayan.js) and `bundok`, `gubat`, `pino`, `kawayanan`,
`damuhan`, `tubig` (ifugao.js).

```js
import { balete, niyog, saging, mangga, akasya, punoGubat, kawayanKumpol, gubat2, kagubatanGabi, palayan,
  palayanCrossSection, ilog2, alon, bundok2, damo2, bato, batuhan, alitaptap, sinagLiwanag, suloKawayan,
  tubigMat, langitEnv } from './kalikasan.js';
```

Every builder takes one options object and returns a `THREE.Group`, origin on the ground (y 0) unless said
otherwise. Metres, +Y up, a person card is about 1.6 m. **Call the top group's `userData.update(t)` every frame**
(main.js does not): it moves the wind, the water, the fireflies and the flames of everything inside it. Seeds make
every build repeatable.

## Trees (one at a time, full detail)

- `balete({ seed, laki, det, ugat, ugatPuno, haligi, lubid, alitaptap })`: an old strangler fig, about 13.5 m tall,
  17 m across. Twelve buttress roots rise, twist round the trunk and part into the limbs; the two at the front (+Z)
  lean in over a dark arched hollow (to about 2.6 m). About 110 hanging aerial roots sway (`ugat`: count), a few
  reach the ground, 4 thickened pillar roots (`haligi`). `lubid: true`: a rope swing on a low limb to the front right.
  `alitaptap: true | n`: fireflies round it. `det` 3 (canopy smoothness; 2 for far trees).
  userData: `butas` (a spot in front of the hollow, tree frame), `lubid` (the swing group: rock it with
  `.rotation.x`; seat at `lubid.userData.upuan`, local: add the card to the swing,
  `card.root.position.copy(upuan).add(V(0, -card.upoTaas, .05))`, pose `'upo'`), `ugat` (InstancedMesh), `taas`,
  `lapad`, `update(t)`. No roots hang in front of the hollow or round the swing, so both stay clear to film.
- `niyog({ taas = 8, lean = 1, ikot, seed, dahon = 15, bunga = 8, tuyo, habaDahon, kulayPuno })`: a coconut palm. A
  curved ringed trunk leaning `lean` metres toward +X (turn with `ikot`, radians), drooping swaying fronds, one dry
  frond hanging, a coconut cluster. userData: `korona` (crown centre), `dahon[]`, `bunga[]`, `taas`, `update(t)`.
- `saging({ taas = 2.3, seed, bunga, dahon = 8, tuyo = 2, ikotBunga })`: a banana plant: a soft stem, big leaves torn
  along their veins, a rolled young leaf, `tuyo` dry leaves hanging down the stem, a bunch of green bananas with the
  purple heart. userData: `buwig`, `puso`, `dahon[]`, `taas`, `update(t)`.
- `mangga({ seed, laki, bunga, det })`: a mango tree, about 8 m tall and across, dense dark canopy; `bunga: true | n`
  hangs yellow and green mangoes (`userData.bunga`, one mesh). userData `taas`, `lapad`.
- `akasya({ seed, laki, det })`: a huge rain tree ("acacia"): six long limbs, an umbrella canopy 23 m across, top
  near 11.5 m. userData `taas`, `lapad`, `lilim` (a spot in the shade, 4 m to the front).
- `punoGubat({ uri: 'bilog' | 'payong' | 'taas', seed, taas, kulay, det })`: plain forest trees: round (about 7 m),
  flat umbrella (8 m), tall emergent with a small buttress (17 m). userData `taas`.
- `kawayanKumpol({ seed, n = 14, taas = 9 })`: a bamboo clump: culms of stacked segments (the nodes read as ink
  rings) arching outward, feathery leaf sprays on the upper half, each culm swaying about its foot. Use it instead of
  ifugao's `kawayanan` (flat leaf plates) whenever bamboo is close. userData `tangkay[]`, `update(t)`.
- `pino` is not redone: ifugao's cone pines are fine.

## Forests (hundreds of trees, instanced)

- `gubat2({ uri: 'tropikal' | 'balete' | 'niyugan', lapad = 40, lalim = 30, seed, linaw: [x, z, r], iwas(x, z),
  lupa, damo, gabi, kulayGabi: [r, g, b], ulap, alitaptap, siksik = 1 })`: a forest filling lapad (x) by lalim (z)
  round its origin, in layers (understory, trees, emergent). `tropikal`: jungle of round and umbrella trees,
  emergents, palms, bananas, ferns, shrubs. `balete`: an old dark forest of balete with hanging roots. `niyugan`: a
  coconut grove in loose rows over grass and wildflowers, bananas between. `linaw`: a round clearing kept empty (put
  the camera and people there). `iwas(x, z)`: true where no tree may stand (a path, a house). `gabi`: dark blue
  night colours. `ulap: true | n`: low mist (kept out of the clearing). `alitaptap: n`: fireflies (in the clearing if
  there is one). `lupa: false`: no ground plane (it is lapad+40 by lalim+40). `damo`: grass (default on for niyugan).
  userData: `puno[]` ({ kind, x, z, s, ry }) every tree placed, `update(t)`.
- `kagubatanGabi(o)`: `gubat2({ uri: 'balete', gabi: true, ulap: true, alitaptap: 70, ...o })` for horror nights. Pair
  with `bayanStage({ oras: 'gabi', fog: .012 to .02 })`; a torch (`suloKawayan`) or a `PointLight` near the hero.

## Rice paddies

- `palayan({ lapad = 60, lalim = 40, yugto: 'punla' | 'berde' | 'ginto', tubig, sukat: [10, 8], kanal, paligid,
  oras, seed, siksik, kulayTubig })`: a grid of plots about `sukat` metres (jittered corners), earth dikes (pilapil,
  top at y .3) you can walk on, a 2.2 m path along the front (+Z) edge, a canal along the back, water at y 0 that
  reflects the sky of `oras` (pass the stage's oras), rice in rows (seedlings, green, or golden with drooping heads).
  `tubig: false` drains it (default for 'ginto'). `paligid`: grass beyond the field. `kanal: false`: no canal.
  userData: `pilapil[]` ({ a, b }: dike top centre lines, already at y .3: a card walks at `a.clone().lerp(b, k)`; the
  first (nx+1)·nz run along z, the rest along x), `daan` ({ a, b } the front path), `taasPilapil` .3, `tubigY` (0, or
  null when drained), `kanal` ({ z, y }), `palay` (InstancedMesh), `update(t)`.
  Aerial (drone) shot: camera 40-50 m up, looking straight down. Eye level: stand the card on a pilapil, camera 1.5-2 m
  up behind it looking along the dike.
- `palayanCrossSection({ lapad = 2.4, lalim = 1, yugto })`: a cut block for an explainer: subsoil, the hard plough
  pan, soft mud, water, a dike at the left end, rice with pale roots on the cut face (+Z). Water top y .95. userData:
  `tubigY`, `putikY` (.8), `ugat`, `halaman`, `update(t)`. Film it from about 7 m on a mid-grey ground (a white ground
  washes it out).

## A river

- `ilog2({ haba = 40, lapad = 8, lalim = 1.5, pampang = 8, liko = 1.2, oras, kulay, seed, damo, tambo, bato, liryo,
  paligid })`: a river along X between grassy banks: a muddy edge, rocks, reeds with pale plumes (talahib), lily pads
  with a few flowers, a glossy teal water plane at y -.35 that reflects the sky of `oras`. Bank tops near y 0; grass
  beyond them (`paligid: false` to leave it out). The river ends at x = ±haba/2: make it long enough for the frame.
  userData: `tubigY` (-.35), `taas(x, z)` (ground or riverbed height), `gitna(x)` (the middle line's z),
  `alon(x, z, o)` (adds ripple rings there, returns them), `update(t)`.
  A card waist deep: `root.position.set(x, R.userData.tubigY - .52 * cardHeight, z)` near `gitna(x)` (the bed there is
  deeper than that). The part under water shows faintly through it.
- `alon({ x, z, y, laki = 1.4, dami = 3, bilis = 2.4, kapal = .05, kulay, opacity = .85, simula, ulit, simulaT })`:
  white ripple rings spreading from (x, z): `dami` rings growing to `laki` metres every `bilis` seconds; `ulit: false`
  for one drop; `simulaT` offsets the start. noInk. `update(t)`. Use ilog2's `userData.alon` (it sets y).

## Backdrop, small things, light

- `bundok2({ oras = 'hapon', layo = 60, lapad = 2.6, taas = 1, bulkan, bulkanAt = .1, usok, araw, arawAt = -.18,
  arawTaas = 26, seed })`: four layered hill ridges in an arc toward -Z, `layo` m away (farthest 2.3 layo), each paler
  toward the horizon, a volcano cone behind the second ridge (`bulkan: false` to drop it), `usok`: a smoke plume, a
  setting sun disc (default on for 'hapon'). Palettes: 'hapon' purples/pinks, 'araw' blue-greens, 'gabi' navy,
  'madaling' dawn mauves, 'bagyo' greys. Unlit, no fog. **Set its x, z to the camera's** (the arc is centred on its
  origin; from far off-centre its ends show). Turn it to aim. userData `araw` (the sun sprite), `update(t)`.
- `damo2({ area: [x0, x1, z0, z1], n = 1200, bulaklak, kulay: 'berde' | 'tuyo' | 'gabi' | 'palay', taas(x, z),
  iwas(x, z), laki, seed })`: instanced grass tufts swaying in the wind, `bulaklak` wildflowers (white, yellow, pink,
  purple, orange). `taas(x, z)`: ground height. `update(t)`.
- `bato({ laki, seed, lumot, kulay })`: one smooth river rock, `lumot`: moss on top. userData `taas`.
  `batuhan({ area, n = 40, laki: [.2, .9], taas(x, z), iwas, seed, lumot })`: a scatter, instanced.
- `alitaptap({ n = 40, gitna: [x, y, z], sukat: [w, h, d], kulay, laki = .16, seed })`: fireflies: small bright
  dots with a faint halo that drift and blink in a box. Need bloom and a dark scene. `update(t)`.
- `sinagLiwanag({ n = 5, area: [6, 4], haba = 12, lapad = 1.1, dir: [x, y, z], kulay, lakas = .35, alikabok, seed })`:
  light shafts falling along `dir` (default a steep slant) from `haba` m up to the ground at the group's origin;
  additive, they turn about their own axis to face the camera (`userData.harap`, called by main.js). `alikabok: n`
  dust motes. Read best against dark trees; use lakas .5-.8 in daylight. `update(t)`.
- `suloKawayan({ taas = 1.7, lakas = 9, seed })`: a bamboo torch: pole, wick, flickering flame sprites, a glow and a
  warm PointLight (14 m). userData `ilaw`, `apoy` (flame position), `update(t)`. Each one is a real light: keep it
  to a few per scene.
- `tubigMat({ oras, kulay, kinang, opacity, metal, gaspang })`: the glossy water material (cached per options),
  reflecting `langitEnv(oras)`: the stage's sky (SKIES[oras]) as an equirect picture with the sun or moon.

## Gotchas

- Grass, rice, reeds and flowers sway in a vertex shader the ink pass cannot see, so they carry a
  `customDepthMaterial` (`walangGuhit`): ink treats them as cards (they hide lines behind them, get none). Keep it.
- One shared wind clock (`HANGIN`): any of gubat2, damo2, palayan, ilog2, palayanCrossSection's `update(t)` sets it
  for all of them. Calling one is enough; calling several with the same t is harmless.
- Forest trees are full trees built once per kind, baked to one geometry per material (`geometry.userData.keep`, so
  main.js's dropFar never disposes the shared copies) and drawn as instances; instance colours become vertex colours.
  The baked balete's hanging roots are drawn without ink (with it they read as black strings). Forest roots do not sway.
- Colour multipliers (night tint) go through `setRGB` (linear); a hex colour is sRGB and comes out far too dark.
- Pass the stage's `oras` to palayan / ilog2 / tubigMat, or a day sky shows in night water.
- The torch glow and fireflies have fog off: in blue night fog an orange glow turns pink.
- pow() of a value that should be 0 can come out a hair negative: the volcano gave NaN geometry until clamped.
- Stage fog: daylight stills look best at fog .003-.004; night forests .012-.02 (heavier turns everything flat blue).
- Seen from every angle (`$ROOT/references/bayan-assets/kalikasan/ikot/`): all 7 trees are solid 3D, none is an edge-on card. The niyog has a square stump block at the foot of its trunk (film it from above the knee or hide it in grass); the kawayanKumpol is sparse from above, the ground shows through it.
- A frame of the heaviest scenes here (a 70×46 m jungle from the air, the 60×44 m paddies, the night forest) renders
  and captures in 200-280 ms; the first frame, which builds everything, takes 0.5-1 s.

## Reference images (`references/bayan-assets/kalikasan/`)

`_sheet.jpg` and `_sheet2.jpg` are contact sheets of all 32. Every image has a person card for scale.

| image | shows |
|---|---|
| balete.png | balete alone, hollow, hanging roots, pillars |
| balete-ugat.png | close on the buttress roots and the dark arched hollow |
| balete-lubid.png | the rope swing with a child, afternoon |
| niyog.png, saging.png, mangga.png, akasya.png | each tree alone (mango with fruit) |
| punoGubat.png | the three forest trees: bilog, payong, taas |
| kawayanKumpol.png | bamboo clump |
| damo2-bato.png | grass tufts, wildflowers, rocks with moss |
| suloKawayan.png | two bamboo torches at night |
| alitaptap.png | fireflies over night grass |
| gubat2-tropikal(-itaas).png | jungle from the ground and from above (with a clearing) |
| gubat2-balete(-itaas).png | balete forest, ground and above |
| gubat2-niyugan(-itaas).png | coconut grove, ground and above |
| niyugan-hapon.png | coconut grove at sunset with bundok2 |
| kagubatanGabi.png | horror night forest, mist, fireflies, a torch |
| balete-gabi.png | balete at night with fireflies and two torches |
| palayan-itaas.png | paddies from above (drone), a farmer on a dike |
| palayan-berde.png | eye level along a dike, green rice, hills |
| palayan-ginto-hapon.png | golden rice at sunset, sun, volcano |
| palayan-punla.png | flooded paddies with seedlings |
| palayanCrossSection.png | the cut block with roots |
| ilog2.png | river, ripples, a boy waist deep, reeds, lily pads |
| ilog2-itaas.png | the river from above |
| bundok2-hapon/-araw/-gabi.png | the backdrop at three hours |
| sinagLiwanag.png | light shafts in the jungle |

## Every tree from every angle

`$ROOT/references/bayan-assets/kalikasan/ikot/<name>.png` for balete, niyog, saging, mangga, akasya, punoGubat and kawayanKumpol, with `_sheet.jpg`: a 5×2 grid of a camera orbiting each tree (az every 45° at 1.5 m, a low view at .25 m, a high one at 50°). Code: `_lab/kamera/ikot_shots.js`.

## Still weak

- Canopies are big round blobs (the house style), so trees from far away look alike; vary `kulay`/seed.
- Palm trunk rings near the crown break into dotted ink (the ledges get thin there).
- Light shafts are subtle in full daylight; they want a darker forest or `lakas` .7+.
- Rocks read pale from straight above.
