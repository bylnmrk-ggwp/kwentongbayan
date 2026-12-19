# sasakyan.js: vehicles and aircraft

`import { kotse, mobilPulis, suv, van, ambulansya, pickup, bus, BUS, trak, bisikleta, padyak, kalesa, bangka, alon, lantsa, eroplano, maliitNaEroplano, helikopter, paliparan, gulong, karatulaTex } from './sasakyan.js'`

Real sizes in metres. Every vehicle faces +X with its origin on the ground under its middle. The exceptions: the jet's origin is under its main wheels, and boats float with their waterline at y = 0. Each vehicle is a group G with the body in `G.userData.katawan` (K). Parent seated cards to K so they move with it. Uses only `bayan.js` helpers (`mat std mesh box rod ctex glowSprite rng T`). Everything is made in code: no files, and every logo and name is our own.

Shared userData (where it applies):
- `gulong[]` the wheels: roll each with `w.rotation.z = -distance / w.userData.r`.
- `upuan(row, side)` a seat top (local). Seat a card there with `p.root.position.set(u.x, u.y - p.upoTaas, u.z)`, `p.maxTilt = 0`, and add it to `userData.katawan`. Rows count from the front. Side -1 is left (-Z, the driver's side) and 1 is right (+Z).
- `tsuper` the driver's seat.
- `pinto[]` the door groups; `buksan(k, i)` opens door i (or every door) by k 0..1. Option `pinto: true | k | [k0, k1, ...]` opens them at build.
- `headlight` the SpotLight (only when `ilaw: true`); `preno(k)` brake lights 0..1.
- `ilaw(t, on)` flashing or blinking lights (police and ambulance bars, aircraft). Call it every frame; on is 0..1.
- `haba lapad taas` the size.

## Road vehicles
- `kotse({ kulay, ilaw, pinto, plaka, taxi, pangalan, numero, kulayRim, kulayUpuan })`: a sedan, 4.5 × 1.76 × 1.6 m. Rows: 0 has two seats, 1 has three. `taxi: true` gives a white taxi with a blue band, BAYAN TAXI and a lit TAXI roof sign; pass `kulay: '#f2c230'` for the old yellow kind. `pangalan` is the company and `numero` the body number.
- `mobilPulis(o)` = `kotse({ pulis: true })`: a white car with a blue band, PULIS and PATROL, and a roof light bar. `userData.ilaw(t, on)` flashes it red and blue and lights the street at night (2 PointLights).
- `suv({ kulay, ilaw, pinto })`: a seven-seater, 4.8 × 1.86 m. It has three rows (the last a bench), roof rails and black fender flares.
- `van({ kulay, ilaw, pinto, ruta, guhit, guhit2, plaka })`: an Asian high-roof commuter van, 5.3 × 1.9 × 2.25 m.
  - It has a sliding door on the right; the `pinto[]` order is front-left, front-right, sliding.
  - Rows run 0 (driver) to 3.
  - `ruta` sets the route card on the dashboard ('CUBAO • ANTIPOLO').
- `ambulansya(o)`: the van with blind rear windows, red and orange bands, AMBULANSYA and BAYAN RESCUE, a mirrored hood word, a star of life, a stretcher inside and a red and white bar (`userData.ilaw`).
- `pickup({ kulay, ilaw, pinto, karga, plaka })`: a double-cab pickup, 5.3 m. `userData.kama` is the bed floor middle (local); `karga: true` adds boxes.
- `trak({ kulay, karga: 'trapal' | 'bukas' | 'kahon', kulayTrapal, pangalan, ilaw, pinto, plaka })`: a cab-over cargo truck, 7.4 m, with rear dual wheels.
  - `'bukas'` is a bed with wooden sides, `'trapal'` the same under a canvas tarp with ropes, and `'kahon'` a closed aluminium box with `pangalan` painted on it.
  - `userData.kama` is the bed floor middle; `upuan(0, side)` is the cab bench.
- `bus({ kulay, guhit, guhit2, pangalan, numero, ruta, ilaw, loob, aircon, salamin, hiwa, bubong, pinto, kulayUpuan })`: a provincial bus, 12 × 2.5 × 3.3 m (3.5 m with the aircon unit).
  - Layout: the door is at the front right, and the floor at y 1.1 (`userData.sahig`). Inside are 12 rows of 2 + 2 seats with white headrest cloths, a back bench of 5, luggage racks and the driver at the front left.
  - Seats: `upuan(row, side, k)` takes row 0..11, or 12 for the back bench (k 0..4 across). k is 0 for the window seat and 1 for the aisle seat.
  - Windows: `salamin` (.4) is the glass opacity; keep it light so seated cards show through. `aircon: false` opens the windows and removes the roof unit.
  - Cut-aways: `hiwa: true` removes the right wall above the floor, and `bubong: false` removes the roof.
  - Other options: `loob: true` turns on the interior lamps and 3 PointLights. `ruta` is the lit route sign ('MAYNILA – BATANGAS'). `pinto` slides the door back along the body.
  - `BUS` exports the layout constants.
- `bisikleta({ kulay, basket, ilaw })`: a bicycle, 1.7 m.
  - `userData.upuan` is the saddle top. Seat a rider with pose 'sakay', view 'gilid' and root.y = upuan.y - upoTaas.
  - Also: `userData.manibela`, `userData.pedal` (the crank, rotation.z) and `userData.padyak(t)`, which turns the crank (pedals stay level); roll the wheels yourself.
- `padyak({ kulay, kulay2, kulayBisikleta, pangalan, ilaw })`: a bicycle with a covered sidecar on its right (+Z). `pangalan` is painted on the sidecar ('PADYAK NI MANG ITO'). `userData.upuanSidecar` is the passenger seat.
- `kalesa({ kulay, kulay2, kulayBubong, ilaw })`: a two-wheeled horse carriage with a canopy, brass lamps and rails, and shafts reaching to x 3.3 at harness height (1.1).
  - `userData.kabayo` is the spot where the horse stands (V(2.35, 0, 0), facing +X). The horse itself comes from the animals module.
  - `userData.kutsero` is the driver's seat, `upuan(i)` the bench (i 0 left, 1 right), and the wheel radius is .78.

## Water
- `bangka({ haba, kulay, guhit, guhit2, kulayLoob, pangalan, makina, kulayMakina, bubong })`: a wooden outrigger boat, 7.6 m, floating at y 0.
  - It has bamboo outriggers (floats at z ±2.35) on three arched crossbeams.
  - `upuan[]` are 4 plank seats, bow to stern (i 0..3; [3] is by the engine).
  - `makina` adds a long-tail engine; spin `userData.elisi.rotation.x`.
  - `bubong` adds a light roof.
  - `userData.tumba(t)` rocks it; call it every frame.
- `alon({ haba, lapad, n, bilis, abot, lakas })`: white ripple rings spreading around a floating thing. Put it at water height + .02 and call `userData.update(t)` each frame.
- `lantsa({ kulay, guhit, pangalan, ilaw })`: a small passenger ferry, 13 m.
  - It has a cabin with open windows and benches (`upuan(row, side)`, rows 0..5), an open upper deck with rails and life rings, a wheelhouse, and a mast with a flag (`userData.bandila`).
  - `tumba(t)` rocks it.
- For water use `tubig({ y: 0 })` from `ifugao.js`.

## Air
- `eroplano({ kulay, guhit, guhit2, pangalan, gulong, ilaw, laki, lakas })`: a twin-engine passenger jet at real size, 37.5 m long, 34 m span, 11.7 m tall.
  - The fuselage is a lathe with a painted livery: belly grey, cheatline, windows, doors, cockpit glass and the `pangalan` ('BAYAN AIR') above the windows. The fin carries the mark.
  - Its origin is under the main wheels, so `rotation.z` pitches it nose-up for a take-off.
  - `gulong: false` (or `userData.gear(k)`, 1 down .. 0 up) folds the gear.
  - `userData.elisi[]` holds the two fans; `ikot(t, bilis)` spins them.
  - `ilaw(t, on)` runs the red and green nav lights, the red beacons top and bottom, and the white wingtip strobes. `ilaw: true` also turns on the landing-light glows and a SpotLight down the runway (`headlight`).
  - `laki` scales it, but keep 1 if it should look real next to people.
- `maliitNaEroplano({ kulay, guhit, guhit2, rehistro, ilaw })`: a four-seat high-wing propeller plane, 8.3 m, 11 m span, on fixed wheels with wheel fairings. The default `rehistro` is 'RP-C 4512'.
  - `userData.elisi` is the propeller (rotation.x).
  - `ikot(t, bilis)` spins it; above bilis ~.85 the blades hide and a blur disc shows.
  - `upuan(row, side)` gives the 4 seats; `ilaw(t, on)`.
- `helikopter({ kulay, guhit, rehistro, ilaw, lakas })`: a light helicopter with a rotor 10.7 m across.
  - `userData.elisi` is the main rotor (rotation.y) and `elisiLikod` the tail rotor (rotation.z).
  - `ikot(t, bilis)` spins both; at bilis ≥ .85 the blades hide behind dark blur discs. Hover it by raising `position.y`.
  - `upuan(0, side)` puts a pilot card visible through the bubble.
  - `ilaw: true` adds a searchlight (`headlight`).
- `paliparan({ haba, ilaw, pangalan })`: a small airport.
  - Runway: 900 × 30 m along X at z 0. Markings: threshold stripes, 09 and 27, centre dashes, aiming and touchdown blocks, edge lines.
  - Taxiway: along z -55 with three links to the runway, plus an apron and a terminal with glass and a 'PALIPARAN NG BAYAN' sign.
  - Also: a control tower with a beacon, a windsock, and 3.3 km of grass.
  - Lights: white runway edges (amber on the last 180 m), green threshold at 09, red at 27, approach bars, blue taxiway lights. `ilaw: true` turns them all on for dusk or night.
  - `userData.anchors`: `runway {x0, x1, z, lapad}`, `simula` (take-off start, x -390, facing +X), `taxiway` (z), `apron`, `terminal`, `tore`, `windsock`. `update(t)` pulses the tower beacon.
  - A take-off: the jet rolls from `simula` along +X, lifts off near x -50..0 with rotation.z .15-.2, then `gear(k)` goes to 0.

## Parts
- `gulong(r, w, { kulayRim, rim, butas })`: a tyre with rim, hub and slots, axle along Z; `userData.r`.
- `karatulaTex(text, bg, ink, w, h, { border })`: a cached sign texture; use '\n' for two lines.

## Gotchas
- Seated cards are tall: the head top is about 1.06 m above the seat top. The cars lower their seats to fit (sedan seat top .45, under a 1.57 m roof).
  - Put a driver in a car whose windshield faces the camera. The glass is translucent, and an empty cabin seen low at dusk looks roofless.
- A card in view 'gilid' faces its own right. If the camera sees the vehicle's -Z side (the front points to screen-left), use `flip: -1`.
- `cam()` defaults to near .005 and far 300. For the airport or a jet more than ~80 m away, set `near` .1-.3 and `far` 2000-3000 (then `updateProjectionMatrix()`). Otherwise the runway z-fights with the grass and far things are clipped.
- Fog: `bayanStage`'s day fog (.012) washes out anything 60 m or more away. Pass `fog: .0015-.003` for jet and airport shots, and ~.006 for the small plane and helicopter.
- In 9:16 a long vehicle needs distance: the bus fits at a 3/4 view (yaw ~.42). The jet fits whole from a fence ~120 m away at fov 44.
- Headlights pointing into the lens flood the frame through bloom. Film a police car's flashing bar with `ilaw` off, from the front 3/4 off-axis.
- Seen from every angle (`$ROOT/references/bayan-assets/sasakyan/ikot/`):
  - At night a car's headlight (`ilaw: true`) blows a card nearby to white (a walker in `kalye/sunod-gabi`, `taas-gabi`): keep walkers out of the beam or leave `ilaw` off.
  - The motor's and the tricycle's rear plates are partly covered by the fender. The tricycle's `upuanSidecar` anchor exists but is buried inside the sidecar's solid body box, so seat nobody in it.
  - The kalesa has shafts and no horse (3 m of shafts reach the camera from the front): add a horse or film it from behind.
  - The bus door is only on its +Z side (`az` 90 in the strip); the other side has none.
- In `barangay()` the south houses start at z 4.3. Street cameras stay at |z| < 4.1, or the camera ends up inside a house or a post.
  - The parked motor at (store x + 4.4, -2.3) blocks north-lane cameras; move `B.anchors.motor`.
- The aircraft lights are sprites (no ink outline). A strobe flashes twice every ~1.2 s, so a still may catch it off.

## Images (references/bayan-assets/sasakyan)
- Every vehicle is shown on a neutral stage at 3/4 with a person card for scale: kotse, kotse-taxi, kotse-pinto, mobilPulis, suv, van (sliding door open), ambulansya, pickup, bus (door open, lola), bus-hiwa (cut-away), bus-aircon-wala, trak (trapal), trak-bukas, trak-kahon, bisikleta, bisikleta-walang-sakay, padyak, kalesa, bangka, bangka-bubong, lantsa.
- Aircraft: eroplano, eroplano-malapit, eroplano-lipad (gear up), maliitNaEroplano, maliitNaEroplano-ikot (prop blur), helikopter, helikopter-ikot (rotor blur), paliparan.
- In context: ctx-kalye-takipsilim (car and van, dusk, headlights), ctx-pulis-gabi, ctx-bus-probinsya, ctx-bus-bintana (seated passenger through the window), ctx-kalesa-kalye, ctx-bangka-takipsilim, ctx-eroplano-lipad (take-off at dusk), ctx-helikopter-bayan.
- Contact sheets: `_sheet.jpg` (1-24) and `_sheet2.jpg` (25-37).
- Every vehicle from every angle: `$ROOT/references/bayan-assets/sasakyan/ikot/<name>.png` for kotse, suv, van, pickup, bus, trak, bisikleta, padyak, kalesa, motor and traysikel, with `_sheet.jpg`. Each is a 5×2 grid of 10 views of a camera orbiting it (az 0 front, then every 45° counter-clockwise at 1.5 m: the first 8 tiles; then a low view at .25 m and a high one at 50°). Code: `_lab/kamera/ikot_shots.js` (`ikot.sh`).
- The code for every shot, as a usage example, is in `references/bayan-assets/_lab/sasakyan/src/shots.js`.
