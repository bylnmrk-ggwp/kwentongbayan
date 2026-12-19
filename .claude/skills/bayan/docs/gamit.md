# gamit.js: props and furniture that stand in the world

`engine/src/gamit.js` (about 1,800 lines). It holds 3D props in chunky toon, at real sizes in metres, with +Y up and fronts facing +Z. Hand props drawn on cards are another module's job.

```js
import * as GM from './gamit.js';            // or: import { kaban, gasera, fishball } from './gamit.js';
const k = GM.kaban({ bukas: .6, laman: 'ginto', kinang: 1 }); k.position.set(x, 0, z); scene.add(k);
// in update(t): k.userData.bukas(kf(t, ...)); lamp.userData.apoy(t); cart.userData.update(t)
```

## Rules for every builder

- Every builder returns a `THREE.Group`.
- The origin is on the floor at the middle of the footprint. Things that hang on a wall have their back at z = 0 and stand out toward +Z, so put them at the wall's front face. Where the origin is somewhere else, the export's line below says so.
- Moving parts, light handles and spots for people are kept in `userData`. A spot is a local `Vector3`. To get the world position, use `spot.clone().applyAxisAngle(Y, obj.rotation.y).add(obj.position)`.
- A seated card goes at `root.y = seat.y - p.upoTaas` (`seat` is a `userData.upuan` spot).
- Shared materials use bayan's `mat()`. Materials made for one prop alone (a canvas screen or sign, a flame, a glow) are marked `userData.own`, and so are the meshes that use them, so `main.js`'s dropFar frees them with the shot.
- Flames, glows and steam are sprites with `noInk`, so they never get an ink line.

## Old-time and province things

| export | options (defaults) | userData / placement |
|---|---|---|
| `duyan` | `uri:'bar'\|'spring'`, `kulay`, `disenyo`, `taas` (2.3 for spring), `biga` (true), `sanggol` (false), `lakas` | `ugoy(t)` sways it (bar) or bounces it (spring). `ugoyG` is the swinging group, `loob` the spot in the cloth (inside ugoyG), `tulak` where the mother stands. 'bar' is a 1.55 m A-frame. 'spring' hangs from a beam at `taas`; `biga:false` hangs it from your own ceiling. |
| `banig` | `lapad` 1.5, `haba` 2, `kulay:'makulay'\|'payak'\|'asul'\|[4]`, `rolyo` | A flat woven mat, its head at -Z. `rolyo:true` makes a 1.5 m roll along X (`higaan` null: `kama:` it throws). `userData`: `higaan` (0, .015, 0), near where the hips lie (`humiga` lies them `usog` along the mat from it: `docs/tauhan.md`), `lapad` its width, `unan` 0, `sahig: true`, so `humiga(p, t, { kama: mat })` / `bumangon` take the floor path: kneel, sit back, lie down on it (`docs/tauhan.md`). |
| `papag` | `lapad` 1.2, `haba` 1.9, `taas` .45, `banig`, `unan`, `kulambo` | A bamboo bed with its head at -Z, like `kama()`. `higaan` is for lying, `upuan` for sitting on the foot end; `userData.lapad` its width and `unan` .12 (0 with `unan: false`): `humiga(p, t, { kama: bed })` reads them, its heading and `higaan` (`bayan.js` `kama()` carries the same: 1.5 wide). The kulambo (mosquito net) is a see-through mesh with depthWrite off, so it gets no ink; `userData.kulambo` is the net group. |
| `banga` | `laki`, `kulay`, `takip` (true), `tabo` | A 0.63 m clay jar with water inside. `takip` is the lid; lift it. |
| `palayok` | `kalan:'putik'\|false`, `sindi`, `usok`, `lakas` 2.2 | A clay pot on a wood-fired clay stove. `kalan:false` gives the 0.22 m pot alone; put it on `kalan().userData.burner[i]`. `apoy(t,k)`, `usok(t,k)`, `takip`, `ilaw`. |
| `kalanUling` | `ihaw`, `baga` | A charcoal bucket stove. `ihaw:true` adds a grill of barbecue. `baga(t,k)` (alias `apoy`), `usok(t,k)`, `ilaw`. |
| `poso` | `kulay`, `timba` | A hand pump on a concrete base, with the trough at +Z. `bomba(t,k)` pumps it and runs the water. `hawakan` is the handle hinge (rotation.x), `tubig(k)` the water stream alone, `tao` the spot for whoever pumps (at -Z). |
| `batya` | `kulay` (a colour gives plastic, the default is zinc), `damit`, `bula` | A 0.78 m washbasin with clothes and suds. `bula(t)` moves the suds. |
| `palupalo` | – | A 0.5 m laundry paddle standing on its handle. To lay it down: `rotation.z = PI/2`, `y = .013`. `hawak` is the grip. |
| `bilao` | `laman:'bigas'\|'mangga'\|'saging'\|'kakanin'\|'isda'\|'kamatis'\|null`, `laki` | A 0.6 m woven tray. `laman` is the contents group. |
| `tiklis` | `laman:'kamatis'\|'mangga'\|'gulay'\|'saging'\|null` | A 0.3 m open basket, heaped full. |
| `kaban` | `bukas` 0..1, `laman:'tela'\|'liham'\|'ginto'\|null`, `kinang`, `kulay` | An old chest, 0.9 × 0.45 × 0.5 m. A false floor at 0.2 m keeps the contents visible over the rim. `bukas(k)` opens it, `takip` is the lid hinge, `kinang(k)` is a warm glow and light from inside. |
| `kabangBato` | `lubog` .4, `liwanag`, `kulay` (teal) | A stone chest half buried in a mound of earth. `takip` is the lid; slide it on position.x / rotation.y. `liwanag(k)` gives an eerie light from the gap. |
| `gasera` | `uri:'lata'\|'salamin'`, `sindi`, `lakas` 2.5, `abot` 7, `anino` | A tin wick lamp (0.16 m) or a hurricane lamp (0.32 m). `apoy(t,k)`, `ilaw`. `anino:true` casts shadows; use it on one lamp per shot. |
| `suloTayo` | `taas`, `lakas` 9, `anino` | A bamboo torch on a pole, 1.7 m to the flame. `apoy(t,k)`, `ilaw`, `dulo`. |
| `parol` | `kulay`, `kulay2`, `laki` (0.8 m), `sindi` (true), `bilog`, `buntot`, `lakas` 3 | A star lantern. Its origin is at the star's centre: hang it from `userData.sabit` about 2.4 m up. `kislap(t,k)` twinkles it, `ugoy(t)` swings the tails, `ilaw`. |
| `krus` | `uri:'tayo'\|'pader'`, `taas` | 'tayo' is a 1.35 m cross in an earth mound. 'pader' is a 0.38 m wall crucifix with its back at z = 0. |
| `santo` | `kulay` (blue robe), `simboryo` (true) | A generic 0.36 m saint under a glass dome. Set it on a table at y .8. |
| `rosaryoNakasabit` | `kulay` | A 0.42 m rosary hanging from a nail. The nail is at the origin and the beads hang below. `ugoy(t)`. |
| `salakotSabit` | – | A 0.52 m salakot on a wall nail at the origin. |
| `lubidDuyan` | `taas`, `puno` (false), `kulay` | A rope swing. Its origin is at the branch, and the seat is 0.45 m above the ground. `puno:true` builds a whole tree, and the origin moves to the ground below the swing. `ugoy(t,k)` swings it along Z. `upuanG` is the group a sitting card is parented to (`root.y = -p.upoTaas`). |

## Modern home

| export | options (defaults) | userData / placement |
|---|---|---|
| `kalan` | `mesa` (true), `tangke` (true), `kulay`, `kulayTangke`, `sindi:[1,0]\|k` | A two-burner stove on a table, with an LPG tank and hose. `apoy(i,k)`, `update(t)` (flickers the blue flames), `burner[i]` (local pot spot, see `_kusina`), `tangke`. With `mesa:false` the origin is at the stove's feet. |
| `ricecooker` | `bukas`, `kulay`, `ilaw:'luto'\|'init'\|false`, `usok` | A 0.28 m cooker with its lid hinged at the back; open, it shows the rice. `bukas(k)`, `takip`, `ilaw(mode)`, `usok(t,k)`. |
| `radyo` | `uri:'transistor'\|'luma'`, `kulay`, `bukas`, `antena` 0..1 | A 0.34 m transistor radio (the dial glows when on) or an old wooden table radio. `antena`: rotation.z tilts it. |
| `aparador` | `bukas`, `bukasKanan`, `kulay`, `salamin` (true) | A 1.0 × 1.9 m two-door wardrobe with clothes inside. `bukas(l, r=l)`, `pinto[l,r]` (rotation.y), `taguan` (a hiding spot inside). |
| `tokador` | `kulay`, `silya` (true), `kulaySilya` | A 0.9 m vanity with a tall arched mirror and a stool. `upuan` is the stool seat, `salamin` the mirror's centre. The mirror is a plain material, not a real reflection; use banyo.js for one that reflects. |
| `computer` | `bukas`, `ekran`, `kulaySilya`, `kulayLED`, `ikotSilya`, `lakas` | A desk with a monitor, a tower with an LED strip and an office chair at +Z. `ekran` takes an EKRAN name or `(g,W,H)=>…`. `draw(fn)`, `screen`, `ilaw` (a glow on the user's face), `upuan`, `silya`. A chair facing the desk hides the screen from the front: turn it with `ikotSilya` ±1.1. |
| `laptop` | `bukas` 1, `ekran`, `kulay`, `lakas` | A 0.34 m laptop. `bukas(k)`, `takip` (rotation.x), `draw(fn)`, `ilaw`. |
| `washing` | `bukas`, `bukasSpin`, `kulay`, `ikot` | A twin-tub washer, 0.78 × 0.9 m. `bukas(kWash, kSpin)`, `takip[2]`, `ikot(t)` swirls the clothes. |
| `sabitan` | `uri:'pader'\|'tayo'` | 'pader' is a 0.9 m peg board (towel, caps, bag, umbrella) with its back at z = 0. 'tayo' is a 1.75 m coat rack with a hooded jacket. |
| `poster` | `teksto`, `kulay`, `kulay2`, `larawan:'bituin'\|'bola'\|'bundok'\|'puso'\|'gitara'\|null`, `lapad` .5, `taas` .7 | A taped paper poster, back at z = 0. Its text breaks on `\n`. |
| `karatulaBahay` | `teksto` ('GOD BLESS OUR HOME'), `kulay` | A framed 0.62 × 0.26 m sign hung by a string. The nail is at the origin and the frame hangs below it. |
| `alarmClock` | `oras` ('6:00'), `kulay` | A 0.15 m clock with red digits. `oras(text)`, `kurap(t, flash)`. Set it on top of furniture; measure the top without sprites (`Box3.setFromObject` counts glow sprites). |
| `duffel` | `kulay`, `kulay2` | A 0.6 m sports bag lying down, with its strap beside it. |
| `cupcake` | `kandila` (true), `kulay`, `lakas` .5 | A 0.09 m cupcake with one candle. `apoy(t,k)`. For a whole cake, use oras.js `keyk`. |
| `pintoGate` | `bukas`, `kulay`, `lapad` 2.6, `taas` 1.8, `bakod` (true) | A sliding steel gate between pillars. Its origin is the middle of the opening and the street side is +Z. `bukas(k)` slides the leaf toward -X behind the wall; `dahon` is the leaf. |
| `cctv` | `kulay` | A 0.3 m camera on a wall bracket. `ulo` is the head (rotation.y pans it, rotation.x tilts it). `kurap(t)` blinks the red light. |
| `aircon` | `bukas`, `kulay`, `laso` (true) | A window aircon set in the wall: a 0.6 × 0.42 m face. Its origin is at the bottom middle, on the wall plane. The body sticks out 0.5 m at -Z. `update(t)` moves the louvres and ribbons; `bukas(on)`. |

## Street and town

| export | options (defaults) | userData / placement |
|---|---|---|
| `payong` | `kulay:[panels]`, `laki` 2.2, `taas` 2.3, `base:'gulong'\|'timba'\|false`, `tagilid` | A market umbrella. `bubong` is the canopy (rotation.z tilts it). |
| `tent` | `kulay`, `kulay2`, `teksto`, `lapad` 3 | A 3 × 3 m pop-up canopy with printed valances on all sides. `loob` is the floor centre. |
| `atm` | `teksto`, `kulay`, `ekran`, `pera` | A 0.8 × 1.75 m ATM. `draw(fn)`, `pera(k)` pushes bills out, `tayuan` is where the user stands. |
| `jeepStop` | `teksto` ('JEEPNEY STOP'), `teksto2`, `kulay` | A 2.6 m pole sign with a jeepney pictogram and a plate under it. |
| `waitingShed` | `teksto`, `handog`, `kulay`, `kulay2`, `lapad` 3 | A 3 × 1.6 m concrete shed, 2.7 m tall, with a back bench. `upuan[3]` are seat spots facing +Z (see `_kanto-dapithapon`). |
| `karatula` | `teksto`, `kulay`, `ink`, `uri:'poste'\|'pader'\|'tayo'`, `lapad`, `taas`, `seed` | A hand-painted plank sign with drips. 'poste' is on a 1.6 m stake. 'pader': back at z = 0, middle at the origin. 'tayo' is an A-frame board. |
| `paskil` | `pamagat` ('PAALALA'), `pader` (false), `papel:[{teksto,kulay}]` | A 1.2 × 0.9 m cork notice board on two posts. `pader:true` puts it on a wall instead, with its origin at the bottom middle. |
| `kioskLotto` | `teksto` ('LOTTO'), `teksto2`, `kulay`, `lakas` | A 1.4 × 1.1 m ticket booth with a counter window and a roof sign. The text is generic; use any game or shop name. `tindera` is the seller spot inside, behind the window; `bintana` is the window's middle. |
| `hollowBlocks` | `n` 30, `ayos:'patong'\|'kalat'`, `seed` | Concrete blocks, each 0.4 × 0.2 × 0.15 m. 'patong' stacks them in layers of 10, crossed at 90°; 'kalat' scatters them. The pile is one InstancedMesh, so any number is cheap. |
| `buhangin` | `laki` 1.6, `pala` (true), `graba` | A sand pile with a shovel. `graba:true` adds gravel. `pala` is the shovel group. |
| `fishball` | `ilaw` (false), `payong` (true), `teksto`, `kulayPayong`, `lakas` | A 1.3 m cart (counter at 0.9 m) with oil, balls, sauces, a glass case, LPG, an umbrella and a bulb. `update(t)` bubbles the oil. `tindero` (at -Z) and `bibili` (at +Z) are spots; `ilaw` is the light. |
| `taho` | `pasan` (true), `taas` 1.08, `ugoy` | Two buckets on a shoulder pole along X. Stand a card at the same x/z, side view ('gilid') reads best, and put the load at z + .03. `pasan:false` sets the load on the ground. `ugoy(t,k)` swings the buckets, `balikat` is the shoulder point. |

## Extras

- `TG` holds the canvas textures, cached by key: apoy, usok, kawayan, banig(pal), banigRolyo, lala, tiklis, yantok, putik(col, band, uling), bigas, bato, ukit, salakot, salamin, karatula(text, bg, ink, w, h, seed). `TG.karatula` draws hand-painted lettering on any plank.
- `EKRAN` holds screen pictures (`itim`, `desktop`, `laro`, `chat`), each `(g, W, H) => …`. To draw your own, use `obj.userData.draw((g, W, H) => …)`.

## Gotchas

- **Never put a non-function on `userData.harap`.** `main.js` calls `o.userData.harap(cam)` on every object that has one, so the ATM's spot is named `tayuan`.
- **Decals: thin planes on a box face.** Screens, sign faces and posters lie 0.5 mm in front of their backing. Opaque meshes draw in material-id order and depth is LessEqual, so at a few metres a plane that close loses the depth tie and the box shows through. The local `decal()` (polygonOffset -1/-4) in `pl()`, `plano()` and `iskrin()` fixes this. Use it for any new face plane.
- **Lights.** These props each carry one PointLight, even when it is set to 0: palayok (with stove), kalanUling, gasera, suloTayo, parol, kaban, kabangBato, cupcake (with candle), computer, laptop, fishball, kioskLotto. Each light in the scene adds shader cost. When a shot has many lit props, remove the lights you do not need: `obj.traverse(o => o.isLight && list.push(o))`, then `removeFromParent()` each. A light at intensity 0 still costs.
- **Shadows.** `gasera({anino:true})` and `suloTayo({anino:true})` cast point-light shadows, which costs six extra passes. Use one per shot.
- **Ropes.** Ropes and strings thinner than 4 mm are inked almost black at a distance. That is fine for strings, but give a rope you want seen a radius of 8 mm or more.
- **Bounds.** `Box3.setFromObject` counts glow sprites, so measure a prop's top from its meshes only.
- **Rotating spots.** Spots in `userData` are local. Rotate them with the object's `rotation.y` before adding `position`.
- **Signs.** Each sign, poster and screen canvas is a `ctex` cached by its text and colours. A new text makes a new canvas, so build signs once per shot, not per frame.

## Reference images (720 × 1280, card for scale)

Each prop: `<prop>.png`, with variants as `<prop>-<variant>.png`:
`aircon alarmClock aparador atm banga banig batya` (with palupalo), `bilao buhangin cctv computer computer-gabi cupcake duffel duyan duyan-spring fishball fishball-gabi gasera gasera-gabi hollowBlocks jeepStop kaban kaban-ginto kaban-liham kabangBato kabangBato-gabi kalan kalanUling karatula` (poste + tayo), `karatula-pader karatulaBahay kioskLotto krus krus-pader` (with rosary), `laptop lubidDuyan palayok palayok-gabi papag papag-kulambo parol parol-gabi paskil payong` (with tiklis), `pintoGate pintoGate-bukas poso poster radyo ricecooker rosaryoNakasabit sabitan` (pader + tayo), `salakotSabit santo suloTayo suloTayo-gabi taho` (carried + set down), `tent tiklis tokador waitingShed washing`.

Groups in context:
- `_kubo-gabi`: a nipa-hut corner at night with a papag, banig, banga, kaban and a gasera casting shadows, salakot, crucifix and rosary.
- `_kusina`: a kitchen with kalan + palayok, ricecooker, radyo, bilao, ref, karatulaBahay.
- `_kanto-dapithapon`: a street corner at dusk with waitingShed (a seated card), jeepStop, a lit fishball cart, kioskLotto with its seller, the taho vendor and a post light.
- `_lumang-silid`: an old wooden room with aparador, santos, crucifix, rosary, a capiz window, a parol, an open kaban of letters and a gasera.
- `_kwarto-gabi`: a teen's room at night with computer (chat), a laptop on the bed, posters, alarmClock and cupcake on a chest, duffel and a coat rack.
- `_bakuran`: a yard with poso, batya, palupalo, sampayan, bilao of fish, buhangin and hollowBlocks.

Contact sheets: `_sheet.jpg`, `_sheet2.jpg`, `_sheet3.jpg` (the props in name order, then the groups).
