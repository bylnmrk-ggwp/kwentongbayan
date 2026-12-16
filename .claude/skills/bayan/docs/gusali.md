# gusali.js: houses and buildings

`src/gusali.js`. Houses, public buildings and city buildings in the bayan toon style with ink outlines, plus the small
pieces they share. Metres, +Y up. A building's front faces +Z and its origin is at the front of its lot, on the ground.
The two interiors (`kuboLoob`, `lumangSala`) have their origin at the middle of the floor with the front open to the
camera, like `silid`.

```js
import { kubo, kuboLoob, bahayNaBato, lumangSala, simbahan, kapilya, munisipyo, barangayHall, paaralan, ospital,
  gasolinahan, kort, mall, condo, mansyon, kalyeBato, farol, bandila, kampana, gasera, lumangUpuan } from './gusali.js';
const k = kubo({ oras: 'hapon' }); k.position.set(0, 0, -6); scene.add(k); k.updateMatrixWorld(true);
const lola = tao(LOOKS.lola); lola.root.position.copy(k.localToWorld(k.userData.harapan.clone()));
k.userData.buksanPinto(.8);                       // in update(t) to animate
```

## How every builder works

- **Lit windows.** Pass `oras` ('araw' | 'hapon' | 'gabi' | 'madaling' | 'bagyo'). The building then lights the share
  of its windows that `bahay` lights at that hour: gabi .72, bagyo .45, hapon .4, madaling .25, araw 0. To set the share
  yourself, pass `ilaw` (a number from 0 to 1, or true/false). `seed` picks which windows are lit. Floodlights, lamp posts and
  signs come on with the windows (`oras: 'gabi'`, or `ilaw` above .3).
- **`userData.sindi(k)`** dims every light of the building: lit windows, lamps, lit signs, PointLights and SpotLights.
  0 is off and 1 is as built. Use it to switch the lights off in a brownout or to fade them up.
- **Spots** (`harapan`, `loob`, `upuan`...) are Vector3s **local to the group**. Call `g.updateMatrixWorld(true)`
  after placing the group, then `g.localToWorld(g.userData.harapan.clone())`. Seats give the seat height, so for a
  seated person set `p.root.position.y = seat.y - p.upoTaas`.
- **Doors.** `buksanPinto(k)` takes k from 0 (shut) to 1 (open) and is safe to call every frame. Groups you can turn
  yourself are in `userData.pinto`.
- **`userData.update(t)`** waves a flag or blinks a red light. Call it from the shot's update if the building has it.
- `userData.taas` is the building's height, for framing. `userData.w` (and `d`) give its size where it is not
  fixed.

## Exports

### kubo({ seed, oras, ilaw, w, d, sahig, taasPader, taasBubong, bakuran, bintana, pinto, anino })
A nipa hut on bamboo stilts. It has sawali walls on a bamboo frame, a steep hip roof of thatch with a ragged fringe
and a small porch with rails. A bamboo ladder leads to the door and three windows are propped open with sticks. Under
the floor (the silong) are a clay jar and firewood. Size: w 4.4, d 3.6. The floor (`sahig`) is 1.3 m up, the walls
(`taasPader`) are 2.0 m and the roof's top is about 6 m. The hut stands `bakuran` (2.2 m) behind the origin. `bintana`
(default 1) and `pinto` (default 0) set how far the shutters and the door start open. At night a warm light inside
shows through the door and the windows.
- userData:
  - `pinto` is the door hinge (rotation.y opens it inward) and `bintana[]` are the shutter hinges.
  - `buksanPinto(k)` opens the door. `buksanBintana(k)` props the shutters (0 shut, 1 propped).
  - `sindi(k)` dims the light inside. `sahig` is the floor height, `w` the width, `taas` the height.
- Spots:
  - `harapan`: the ground in front of the ladder.
  - `hagdan { baba, taas }`: the ladder's foot and top. Lerp a card between them to climb, and lerp y as well.
  - `balkonahe`: the porch at the door. `loob`: just inside the door.
  - `silong`: under the floor. `bintanaLoob`: inside, at the front window.

### kuboLoob({ oras, w, d, taas, bintana, sindi })
Inside a kubo. It has a floor of bamboo slats, sawali walls on the back, left and right, and the underside of the roof
with its rafters. On the back wall are a window and a shutter propped open from outside; the view through it changes
with `oras`. The room holds:
- a banig with pillows and a folded blanket;
- an altar shelf on the back wall (a crucifix, a Santo Niño, a candle, a photo);
- a low table with a `gasera`, a bench along the left wall and a clay jar;
- a door in the right wall.

The gasera is lit at 'gabi'. Pass `sindi: false` to start with it off.
- userData:
  - `gasera` (the lamp group) and `pinto` (the door hinge; rotation.y < 0 opens it).
  - `buksanBintana(k)` opens the shutter. `sindi(k)` dims the lamp and candle. `apoy(t)` flickers them; call it
    every frame. `w`, `d`, `h` give the room's size.
- Spots:
  - `banig`: kneel or lie here. `upuan`: the bench's seat. `altar`: stand here to pray, facing -z.
  - `bintana`: at the window. `pintoLoob`: inside the door. `gitna`: the middle of the room.
- To frame the room, put the camera about 5.8 m in front of the middle, about 1.5 m up. There is ground 1.3 m below
  the floor, so a low camera shows earth under the front edge rather than a void.

### bahayNaBato({ seed, oras, ilaw, w, d, bato, tabing, kulay, kahoy, pintoX, bukas, ventanilla })
A two-storey house of the Spanish era. Size: w 12 x d 10 m, about 10.4 m to the ridge.
- Ground floor: thick stone (`bato` is its colour). It has a big arched double door (the zaguan) under a capiz
  fanlight at `pintoX` (default -0.2·w), barred windows and an iron lantern on a bracket.
- Upper floor: wooden (`tabing` is the board colour; `kulay` paints it instead, e.g. '#e9dcb4'). It overhangs the
  street by 0.7 m on carved brackets. The whole front is sliding capiz windows over ventanillas behind wooden
  balusters. The roof is clay tile.
- `bukas` (0..1) sets how far the front capiz panels start slid open, and `ventanilla` (0..1) does the same for the
  low panels. Lit capiz glows warm, from 'hapon' on.
- userData:
  - `pinto [L, R]` and `buksanPinto(k)` for the door leaves.
  - `capiz[]` (the panel groups) and `buksan(k)`, which slides the front windows open.
  - `ventanilla(k)` and `sindi(k)`. `sahig2` is the upper floor's height.
- Spots:
  - `harapan`: the street at the door. `loob`: inside the zaguan.
  - `bintana[]`: one `{ pos, center }` per front window. `pos` is where someone upstairs stands to look out.
    Set `p.maxTilt = 0` so the card does not lean through the sill.

### kalyeBato({ haba, lapad })
A cobbled street along X, centred on z = 0, with stone gutters and slab sidewalks. `haba` defaults to 60 and `lapad`
to 7. userData: `haba`, `lapad`, `bangketa` (the sidewalks' z, ±).
- For an old street, put `bahayNaBato`s at z = -(lapad/2 + 1.2) facing +z, and at +(lapad/2 + 1.2) with
  rotation.y = PI, about 13 m apart. Add `farol({ sindi: true })` on the sidewalks, each with a PointLight of about
  6 at 3.4 m. See `ctx-kalye-bato-dapithapon.png`.

### lumangSala({ oras, w, d, h, bukas, pader })
The upstairs sala of a bahay na bato. Size: w 7 x d 5.6 x h 3.4. It has wide old floorboards, wooden walls (`pader` is
their colour) and a beamed ceiling. The room holds:
- On the back wall: three sliding capiz windows that glow with the light outside (`bukas` sets how far they are open,
  default .3), ventanillas behind balusters, and soft beams of light at 'araw' and 'hapon'.
- An old cane sala set: a sofa with its back to the windows, two chairs and a table with a doily and a vase.
- On the left wall, an altar table: a crucifix, a Santo Niño, the Virgin, two candles, a photo, flowers, and a holy
  picture with two portraits above.
- On the right wall, a glass cabinet of plates and a doorway under a fretwork panel.
- A chandelier, lit at 'gabi'.
- userData:
  - `capiz[]` and `buksan(k)` for the windows.
  - `sindi(k)` dims the candles and the chandelier. `apoy(t)` flickers the candles; call it every frame.
  - `w`, `d`, `h` give the room's size.
- Spots:
  - `upuan[]`: sofa left, middle and right, then chair left and chair right. These are seat points.
  - `altar`: stand here to pray, facing -x. `bintana`: at the middle window. `pinto`: the doorway. `gitna`.

### lumangUpuan({ haba })
An old sala chair (`haba` .7) or a sofa (1.8): dark wood with a woven cane seat and back, front +z.
userData: `upuan` (the seat), and `seats[]` on a sofa (left, middle, right).

### simbahan({ seed, oras, ilaw, plaza, bato })
An old stone church and its plaza. The cross on the bell tower is about 21.9 m up.
- The facade is 17 m wide and 14 m to the cornice, with a curved pediment and a cross at about 19.5 m. It has stepped
  buttresses and a deep arched doorway with big double doors under a carved fanlight. Above the door are a choir
  window and a round window, and two niches hold saints.
- The nave behind it is 30 m long, with arched windows between buttresses and a tile roof. Inside it is dark, with
  pews and a gilded retablo that you see when the doors open.
- The bell tower on the right has three stages, the bells in open arches and a dome.
- It all stands on a 0.36 m stone atrium, behind a paved plaza `plaza` m deep (default 18). The plaza has a stone
  cross, four iron lamp posts, benches and trees. The facade is at z = -(plaza + 2.4).
- At night floodlights wash the facade and the tower, and the windows glow.
- userData:
  - `pinto [L, R]` and `buksanPinto(k)`.
  - `kampana[]` (the bell groups) and `ugoy(t, k)`, which swings them (k from 0 to 1).
  - `sindi(k)`. `atrio` is the atrium's height (stand people at that y).
- Spots: `harapan` (the atrium at the door), `loob` (inside), `plaza` (the plaza in front of the cross), `krus`.
- The whole lot is about 48 x 55 m. Use `bayanStage({ laki: 40-45, sentro: [4, 0, -20] })` so shadows cover it, and
  a low fog (about .002) for the wide shot.

### kapilya({ seed, oras, ilaw, kulay, trim, kulayBubong, pangalan, bakuran })
A small barrio chapel, 6.4 x 11 m and about 8.6 m to its cross. It has whitewashed walls (`kulay`) with blue trim
(`trim`), a gable front with a round window, an arched double door under a plaque (`pangalan`, default 'KAPILYA NG
STO. NIÑO'), three arched windows down each side and an iron roof. On the front gable is a small belfry with a bell
and a cross. A porch, a path and a bulb by the door complete it. The front stands `bakuran` (3 m) behind the origin.
- userData: `pinto [L, R]` + `buksanPinto(k)`, `kampana` + `ugoy(t, k)`, `sindi(k)`.
- Spots: `harapan`, `loob`.

### munisipyo({ seed, oras, ilaw, plaza, pangalan, kulay })
An American-era town hall: a block of 26 x 14 m, two storeys and 9 m high, painted cream (`kulay`), on a 0.9 m
plinth.
- Tall windows sit between pilasters, under a parapet and a low red roof.
- The middle has a portico of four tall columns. Its entablature carries the name (`pangalan`, default 'MUNISIPYO NG
  SAN ISIDRO') and its pediment holds a made-up town seal.
- Wide steps lead down to a paved plaza `plaza` m deep (default 10). The plaza has grass beds, lamp posts, benches,
  trees, and the flag on a 12 m pole at the left.
- At night the windows, the portico and two floodlights are lit.
- userData: `pinto [L, R]` + `buksanPinto(k)`, `bandila` and `update(t)` (waves the flag), `sindi(k)`.
- Spots: `harapan` (the top of the steps at the door), `hagdan` (the foot of the steps), `loob`, `plaza`,
  `bandilaPaa` (in front of the flagpole).

### barangayHall({ seed, oras, ilaw, pangalan, kulay, bakuran })
A one-storey barangay hall, 9 x 7 m, of painted concrete (`kulay`) on a raised floor. 'BARANGAY HALL' and the name
(`pangalan`, default 'BRGY. SAN ROQUE') are on the parapet with a seal. It has a blue dado, a steel door, grilled
windows and an iron canopy on two posts. A bulletin board, a bench and a bulb are on the front, and the flag stands at
the left. The front stands `bakuran` (2.5 m) behind the origin.
- userData: `pinto` (the door hinge) + `buksanPinto(k)`, `bandila`, `update(t)`, `sindi(k)`.
- Spots: `harapan` (under the canopy at the door, on the 0.3 m floor), `loob`, `upuan` (the bench's seat),
  `bandilaPaa`.

### paaralan({ seed, oras, ilaw, patyo, silid, pangalan, kulay, trim })
A two-storey public school, about 9.7 m high.
- A row of classrooms (`silid` per floor, default 4, each 7 m wide) stands behind an open 2.4 m corridor with square
  columns.
- Upstairs, the corridor's parapet carries the name (`pangalan`, default 'PAARALANG ELEMENTARYA NG SAN ISIDRO').
- Walls are cream (`kulay`) with green trim (`trim`). Each classroom has one door and two windows. The roof is red
  iron.
- A concrete stair climbs the outside of the right end wall to a landing at the end of the upper corridor.
- In front are a lawn `patyo` m deep (default 14), a walk, and the flag on a round stage.
- userData:
  - `pinto[]` are the door hinges: the ground floor left to right, then upstairs.
  - `buksanPinto(k, i?)` opens all the doors, or only door i.
  - `bandila`, `update(t)`, `sindi(k)`.
- Spots:
  - `silid[]`: on the corridor in front of each door, in the order of `pinto`. The ground floor is at y 0.2 and
    upstairs at 3.4.
  - `hagdan { baba, taas }`: the stair's foot (back) and top (landing). It climbs along -z to +z.
  - `harapan`: the walk at the corridor. `bandilaPaa`: in front of the flag stage, for a flag ceremony.

### ospital({ seed, oras, ilaw, palapag, pangalan, harap })
A provincial hospital: a white block 30 x 16 m with `palapag` floors (default 5) of 3.6 m each.
- Ribbon windows of tinted glass run between sunshades and are lit cool white at night. A teal stair tower stands at
  the left end.
- The name (`pangalan`, default 'OSPITAL NG BAYAN') and a red cross are on the roof, lit at night.
- The main entrance in the middle has a canopy and a 'PASUKAN' sign.
- On the right is a one-storey emergency wing with a driveway canopy, a glowing EMERGENCY sign and sliding glass doors.
- An asphalt driveway runs in front. The front stands `harap` (10 m) behind the origin.
- userData: `pinto [L, R]` (the ER's sliding panels) + `buksanPinto(k)`, which slides them apart; `sindi(k)`.
- Spots: `harapan` (under the ER canopy at its doors), `pasukan` (the main entrance), `loob` (inside the ER),
  `ambulansya` (where an ambulance stops under the canopy, facing -x).

### gasolinahan({ seed, oras, ilaw, pangalan, kulay })
A roadside gas station of a made-up brand (`pangalan`, default 'BAYAN GAS'; `kulay` is the brand colour, default
teal). The station is lit at 'hapon' as well as 'gabi'.
- A 16 x 10 m canopy stands 5.2 m up on four columns. It has a branded band and a lit ceiling.
- Two pump islands run along X with four pumps, which have screens, nozzles and hoses.
- A price sign stands on a pylon at the front right.
- Behind is a small shop, BAYAN MART, with a lit shop window.
- A concrete apron spreads from the origin (the road edge) back about 24 m. Cars drive along X under the canopy.
- userData: `sindi(k)`.
- Spots:
  - `bomba[]`: where the attendant stands at each pump.
  - `kotse[]`: lane points beside the pumps where a car stops, facing +x. The lanes are at z -3, -7 and -11.
  - `harapan`: the shop's door. `tindahan`: inside the shop.

### kort({ seed, oras, ilaw, pangalan, bakuran })
A barangay covered basketball court. The court runs along X, and the roof's top is about 10.5 m up.
- A painted 28 x 15 m court sits on a slab.
- A curved iron roof covers it on ten blue columns 7 m tall, with curved trusses.
- Two bayan `ring()`s stand at the ends.
- Three tiers of concrete bleachers line the back, with a 'LIGA NG BARANGAY' tarpaulin above them.
- The name (`pangalan`, default 'BRGY. SAN ROQUE COVERED COURT') is on the front beam.
- Floodlights under the roof come on at night.
- The court's front edge is `bakuran` (2 m) behind the origin.
- userData: `sindi(k)`.
- Spots: `gitna` (the centre circle), `ring[]` (the free-throw line of each ring: left, then right), `upuan[]`
  (bleacher seats, a few per tier), `harapan` (the middle of the court's front edge).

### mall({ seed, oras, ilaw, pangalan, w, d, harap })
A city mall: a box of w 48 x d 30 x 16 m in light cladding.
- A glass atrium in the middle of the front sits under a dark band with the name (`pangalan`, default 'BAYAN MALL').
- Lit shop windows with small signs run along the ground floor under a long canopy.
- Sliding glass doors sit under an entrance canopy.
- There is a 'BIG SALE' billboard, cyan LED strips along the edges (lit at night), AC units on the roof and plant
  boxes on the apron.
- The front stands `harap` (8 m) behind the origin. Pass `harap: 0` to put it right on a sidewalk.
- userData: `pinto [L, R]` + `buksanPinto(k)`, `sindi(k)`.
- Spots: `harapan` (outside the doors), `loob`, `tindahan[]` (in front of each shop window).

### condo({ seed, oras, ilaw, palapag, pangalan, simple, w, d, harap, kulay })
A residential tower. Its top is at 10 + (palapag - 3)·3.1 + 3.2 m, with a mast about 3.5 m above that.
- The podium is three floors: a glass lobby with the name (`pangalan`, default 'THE BAYAN RESIDENCES') and a louvred
  parking screen above it.
- Above it rises a w 20 x d 16 tower, `palapag` floors in all (default 28) at 3.1 m each. Its windows are a texture on
  each face. `seed` picks which windows are lit at night and the wall colour (`kulay` overrides it).
- Balconies with glass rails run down the front.
- At the top is a crown with a lit band and a red light that blinks.
- `simple: true` leaves out the balconies, the louvres and the sign, for skylines far away.
- The front stands `harap` (6 m) behind the origin.
- userData:
  - `sindi(k)`.
  - `update(t)` blinks the red light.
  - `balkonahe(f)` returns a spot on floor f's balcony (0 is the lowest tower floor). It is local, like every spot.
- Spots: `harapan` (outside the lobby).

### mansyon({ seed, oras, ilaw, kulay })
A modern rich family's house on a 22 x 20 m lot, about 7 m high.
- A white front wall stands on the lot front (z = 0). It has a wide slatted gate for the car (at x -7), a small gate
  beside it and a house number.
- A lawn and a drive lie inside.
- The house is two storeys of flat-roofed white boxes (`kulay`) with big glass walls. The wood-clad upper floor is
  cantilevered over the carport and the entrance.
- A tall wooden pivot door stands beside a stone panel. Upstairs is a balcony with a glass rail.
- At night the glass, the downlights and the wall lamps glow warm.
- userData:
  - `gate [L, R]` (the hinges) + `buksanGate(k)`; the gates swing in.
  - `pinto` (the pivot door) + `buksanPinto(k)`.
  - `sindi(k)`.
- Spots: `harapan` (the street at the gate), `bakuran` (just inside it), `pintuan` (at the front door), `balkonahe`,
  `garahe` (where the car parks, facing +z), `sala` (inside the glass wall).

### farol({ sindi, taas })
A black iron lamp post with a lantern on top (`taas` default 3.6), for plazas and old streets. `sindi: true` lights
the glass and its halo. It adds no light of its own: put a PointLight at `userData.lamp` if it should light the
ground.

### bandila({ taas, lapad })
The Philippine flag on a white pole with a gold ball (`taas` default 8). `userData.update(t)` waves it; call it every
frame.

### kampana({ laki })
A bronze bell under a wooden yoke. Its origin is at the pivot, so hang it from a beam. `userData.ugoy(t, k)` swings
it; k from 0 to 1 sets how wide.

### gasera({ lakas, anino })
A small tin kerosene lamp with a flame and a PointLight that casts shadows. `anino: false` turns the shadow off and
`lakas` sets the light's intensity (default 2.6). Its origin is at its foot.
- userData: `ilaw` (the light), `apoy(t)` (flickers it; call it every frame), `sindi(k)` (turns it down; 0 is out).

## Pictures (all in this folder)
- `_sheet.jpg` and `_sheet2.jpg` are the contact sheets, in this order.
- Each building on the neutral stage from a 3/4 view, with a person at its door for scale. The plain name is day and
  `-gabi` is night:
  - `kubo`, `bahay-na-bato`, `simbahan`, `kapilya`, `munisipyo`, `barangay-hall`, `paaralan`, `ospital`
  - `gasolinahan`, `kort`, `mall`, `condo`, `mansyon`
- Closer views: `simbahan-pinto` (the church door half open, showing the dark nave and pews).
- Interiors with a person inside:
  - `kubo-loob` (night, praying at the banig) and `kubo-loob-araw`.
  - `lumang-sala` (sitting on the sofa) and `lumang-sala-gabi` (praying at the altar).
- In context:
  - `ctx-kubo-takipsilim`: a kubo among coconut palms at sunset.
  - `ctx-kalye-bato-dapithapon`: a cobbled street of bahay na bato at dusk, with the capiz glowing.
  - `ctx-plaza-araw` and `ctx-plaza-gabi`: the church plaza.
  - `ctx-lungsod-gabi`: a city street of the mall and condos at night.
- `gamit-gusali`: the small pieces (`farol`, `bandila`, `lumangUpuan` sofa and chair, `kampana` on a stand, `gasera`).

## Gotchas
- `userData.harap` is taken. main.js calls `o.userData.harap(cam)` on every object to turn the paper people, so a
  Vector3 there crashes the render. The front spot here is called `harapan`.
- Thin signs and panes z-fight from far away. The camera's near plane is 0.005, so at 100 m the depth buffer cannot
  tell apart surfaces about 0.1 m apart. For wide shots of whole buildings, set `camera.near` to about 1% of the
  distance (and call `updateProjectionMatrix()`).
- Big buildings in 9:16. The frame is narrow (about 21° across at fov 36), so to see a whole 30 m building the camera
  must stand 60 to 100 m back. Expect sky above and ground below. For a story, frame the part that matters (a door, a
  window, a sign) rather than the whole building.
- Shadows. The default `bayanStage` shadow box is ±22 m. Pass `laki` (40 to 50) and a `sentro` near the building's
  middle for the church, the school, the mall or a city street. Lower `fog` (.002 to .006) for long views.
- Bright day shots of white buildings look hazy with the default bloom (.3). Use about .15.
- People at upstairs windows (`bahayNaBato` `bintana[]`, condo `balkonahe(f)`): set `p.maxTilt = 0`.
- Timing. The first frame of a shot builds its canvas textures. That takes 0.8 to 1.5 s once for the busy scenes
  (the street of nine bahay na bato, the church at night). After that every frame renders in about 0.25 s in the
  lab, even with all the plaza and street lights on.
- City street recipe (see `ctx-lungsod-gabi`):
  - `kalye({ haba: 160, lapad: 8, bangketa: 2 })` from bayan.js.
  - North side: a `mall({ harap: 0 })` and `condo({ harap: 0 })`s at z -6.
  - South side: condos at z +6 with rotation.y = PI.
  - A back row of `condo({ simple: true })` at z -50 to -65, and bayan `poste()`s every 15 m.
  - Camera on the street, looking along it.
- Not here: vehicles, the people's props and the street furniture of other categories. The coconut palm in the
  context shots is made in the lab's `shots.js`, not in gusali.js.
