# hayop.js: animals (cards like the people)

`src/hayop.js`, own module, no private imports (only `three`). Animals are drawn on a canvas in metres, real size, on a
card that turns to the camera like `tao()`: flat colours, ink outline `#2a2130`, ring eyes whose pupils follow `tingin`,
blinking, a mouth that opens, blush on the young ones. The card has a `customDepthMaterial`, so ink.js treats it as a
card (no lines of its own, hides lines behind it) and it casts a shadow; a soft blob sits on the ground under it.

```js
import { hayop, HAYOP, kawan, panikian, paaralan, lukso } from './hayop.js';
const aso = hayop('aso', { kulay: 'batik' }); aso.root.position.set(x, 0, z); scene.add(aso.root);
// each frame
aso.set({ t, gawa: 'lakad', yugto: dist / aso.hakbang.lakad * 2 * Math.PI, flip: 1, mukha: { bibig: 'dila' } });
```

## hayop(kind, o) → P
- kind: one of `HAYOP` = aso, tuta, pusa, kuting, kalabaw, baka, kabayo, usa, baboy, biik, kambing, daga, unggoy, manok,
  tandang, sisiw, pato, ibon, agila, isda, kuhol, palaka, butiki, ahas, paniki.
- o (all optional): `kulay` (a colour name of that animal, below, or `'#hex'` where noted), `laki` (scale, 1 = real
  size), `seed` (blink rhythm and small offsets), `res` (canvas px on the card's long side, default 760), `anino: false`
  (no blob), `patag: true` (the card keeps the root's turn instead of facing the camera), `lupa` (ground height the
  blob sits on, default 0), `pangalan` (root.name), `view`, `flip`, plus the animal's own options.
- P: `root` (add this), `card`, `canvas`, `kind`, `laki`, `taas` (height in m), `maxTilt` (how far the card tips back
  toward a camera above, default .75), `patag`, `lupa` (read each frame: change it when the animal stands on a
  shelf, a roof, a cart), `blob`, `hakbang { lakad, takbo }` (metres one walk / run cycle covers), `bilis { lakad, takbo }`
  (m/s at tulin 1), `sakay` (riders), and:
  - `P.set({...})` redraws. Keys (kept between calls): `t`, `gawa` (action, below), `view` 'gilid' (side, the main one) |
    'harap' (front) | 'likod' (back, four-legged ones), `flip` (1 faces +x, -1 faces -x), `yugto` (walk phase in
    radians; leave it out and the cycle runs on t), `tulin` (cycle speed, 1 = normal), `lakas` (0..1 how far into
    an action, e.g. tilaok), `mukha { mata, tingin [x, y] -1..1, kurap 0..1, bibig, buka 0..1, kilay, pisngi }`,
    `alpha`, `anino` 0..1 + `kulayAnino` (a dark shape that keeps its outline: a dog in the dark).
    mata: normal | masaya | pikit | x | gulat | itim | pula | dilaw | duda | antok | galit | lungkot.
    bibig: bukas/o | sigaw/tahol | salita | dila | sara/seryoso | ngiti (a vocal gawa opens it by itself).
  - `P.punto(x, y)`: a point of the drawing (m, y up negative) in card space.
  - `P.upuan()`: where a rider sits (card space) or null; `P.isakay(person, { dx })`: the person rides (their root is
    parented to the card, their blob hidden); pose them `{ pose: 'sakay', view: 'gilid', flip }` every frame.
  - `P.hila()`: where cart shafts tie on (kalabaw, kabayo with kalesa), card space.
- `root.userData.harap(camera)` is called by main.js each frame: full yaw to the camera, pitch back up to maxTilt
  (none when patag); the blob stays at y = lupa, turns with the card and fades as the animal rises (gone at 4 m).

## Actions (gawa)
Four-legged (aso tuta pusa kuting kalabaw baka kabayo baboy biik kambing daga unggoy): `tayo` (idle: breathing, tail,
ear flicks, blinking), `lakad`, `takbo` (trot; kabayo gallops), `upo`, `higa`, `tulog`, `kain`, `amoy` (sniff),
`kawag`/`saya` (tail wags hard, tongue out), `talon` (legs out: move root.y with `lukso`), voices: `tahol` (aso),
`ngiyaw` (pusa), `unga` (kalabaw, baka), `hiyaw` (kabayo), `oink` (baboy), `mee` (kambing), `tili` (daga, unggoy),
`tunog` (any). Extra: pusa `arko`, `unat`; kalabaw `lublob` (wallowing, sunk to the belly); kabayo `tindig` (rears);
daga `tayo2` (up on its hind legs); unggoy front view sits: `kamot`, `kain` (banana), `kaway`, `tili`.
Birds (manok tandang sisiw pato ibon agila): `tayo` (head jerks), `lakad` (head bob, duck waddle), `takbo`, `tuka`
(pecks), `kahig` (scratches), `pagaspas` (wing flap on the spot), `tilaok` (rooster crows; lakas 0..1), `upo`, `lipad`
(flaps; raise root.y, or `o.taasLipad`), `lutang` (glide), `langoy` (duck on water), voices `putak`, `kwak`, `huni`,
`sigaw` (agila). Side-view wings swing in the picture plane (cartoon flap), front view spreads them.
isda `langoy` (default) | `tayo` | `bilis` | `kain`; kuhol `lakad` | `tayo` | `tago`; palaka `tayo` | `kokak` | `talon` |
`dila` | `lakad`; butiki `lakad` | `tayo` | `huli`; ahas `tayo` | `lakad` | `tuklaw` | `sitsit`; paniki `lipad` (default)
| `bitin` | `tili`.

## Each animal (o options; size in the side view, length × height)
- aso: askal. kulay kayumanggi | luya | itim | puti | abo | batik; tainga 'tayo' | 'luyloy'; kwelyo '#hex'. 1.1 × .8 m.
- tuta: puppy (floppy ears, blush), same options. .6 × .46.
- pusa: kulay kahel | itim | puti | abo | calico. .8 × .55 (tail up). kuting: kitten (blush). .5 × .36.
- kalabaw: kulay abo | putik | albino; seat (upuan, isakay), hila. 2.6 × 1.6 (horns).
- baka: kulay kayumanggi | batik | puti | itim. 2.35 × 1.5.
- usa: a reindeer (since 2026-12-17): the horse's body with antlers (`kulaySungay`); the same kulay as kabayo. `sungay: true` puts the antlers on a kabayo.
- kabayo: kulay kayumanggi | kastanyas | itim | puti | abo; `guhit` (blaze), `medyas` (white socks), `kalesa: true`
  (collar, saddle pad, breast strap, blinkers, red plume, reins; P.hila()). 2.2 × 1.95 (2.6 rearing).
- baboy: kulay rosas | itim | batik. 1.45 × .9. biik: piglet (blush). .55 × .35.
- kambing: kulay kayumanggi | puti | itim | batik (beard, short horns). 1.1 × 1.05.
- daga: kulay abo | kayumanggi | puti. .4 × .15.
- unggoy: macaque; side on all fours, front sitting. .85 × .65.
- manok: hen, kulay kayumanggi | puti | itim | batik. .47 × .45. tandang: rooster. .66 × .62. sisiw: chick (blush). .16 × .12.
- pato: kulay puti | itik (brown, green head). .46 × .38.
- ibon: maya, .24 × .16; flies.  agila: Philippine eagle, perched 1 m tall, 2 m wings in flight.
- isda: `uri` 'tilapia' | 'bangus' | 'pulang'; origin at its middle, no blob; .3-.6 m long.
- kuhol: apple snail, .14 m. palaka: frog, .2 m. ahas: kulay berde | sawa | itim, 1.7 m (front view coils).
- butiki: house lizard seen from above, .12 m. patag by default: the card lies in the root's XY plane facing +z;
  rotate the root onto the wall (ceiling: rotation.x = PI / 2). 'gilid' crawls along +x, 'harap' crawls up.
- paniki: front view is the main one (wings spread, .7 m span); 'gilid' profile; `bitin`: origin at the feet, set
  root.y to the underside of the branch / wire. mukha { mata: 'pula' } for horror.

## Groups of tiny sprites (cheap, no per-animal canvas, not inked)
- `kawan({ n, uri 'ibon'|'tagak'|'paniki', kulay, laki (wingspan m, .5), lapad, taas, lalim, hugis 'V'|'ulap', galaw
  [vx,vy,vz], seed, flap })` → Group flying toward +x (rotate the group to aim). Call `g.userData.update(t, camera)` in
  the shot's update (main.js does not). Birds are drawn as seen from below: put them high (y 8-20 m).
- `panikian(o)` = kawan with uri 'paniki' (erratic swarm).
- `paaralan({ n, kulay, laki (.22), lapad, taas, lalim, ikot (true: mill in a ring; false: swim +x), bilis, seed })` →
  school of fish; `update(t, camera)` faces each sprite the way it swims on screen.
- `lukso(t, t0, dur, h)`: height of a hop at time t (0 outside t0..t0+dur), for root.position.y.

## Placing it, and gotchas
- Origin: on the ground under the middle of the body (fish, flying bats: the body's centre; bitin: the feet). Move
  root.position; do not move `card`.
- Walk without sliding: `yugto = distanceWalked / P.hakbang.lakad * 2π` (takbo: P.hakbang.takbo).
- 9:16 is narrow: at 4 m a 38° lens sees only ~1.5 m across. A carabao or horse broadside needs ~9-10 m with fov 34;
  a street with a dog and chickens fits with fov 48 from z 3.3 looking down the road (keep |z| < 4.3 in barangay()).
- A far camera (strips, wide fields) gets washed out by bayanStage fog; lower `scene.fog.density` for those.
- Stand an animal on something: set `P.lupa` to that height (the blob follows), and root.y to the same.
- Underwater recipe used in paaralan.png: hide `scene.userData.sky`, `scene.background` blue, FogExp2(0x1f6a86, .075),
  sand plane, additive planes with `T.sinag()` as light shafts, a `tint` return; fish cards plus `paaralan`.
- The card canvas clips: very tall poses fit inside each animal's box (the horse's box is tall for `tindig`).
- Riders: the person card is a child of the animal card, so give them `view: 'gilid'` (front view looks like
  standing on the back).

## Reference images (references/bayan-assets/hayop)
`<animal>.png`: side view in front next to a 1.6 m person, front view on a riser behind (small animals: the person's
legs only). Colour sheets: aso-kulay, pusa-kulay, manok-kulay (+ pato, itik), bukid-kulay (kalabaw, baka, baboy),
kabayo-kalesa, isda-bangus. Action strips: galaw-aso, galaw-pusa, galaw-manok, galaw-kalabaw, galaw-kabayo, galaw-ibon,
galaw-agila, galaw-paniki, galaw-iba (palaka, kuhol, daga, sisiw), galaw-ahas, galaw-unggoy, galaw-baboy (+ biik,
kambing). In context: konteksto-kalye, konteksto-bukid, kawan, panikian, paaralan. Contact sheets: _sheet.jpg,
_sheet2.jpg. The lab that made them: references/bayan-assets/_lab/hayop (src/shots.js, r.sh name... renders stills).
