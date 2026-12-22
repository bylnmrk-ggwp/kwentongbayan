---
name: bayan
description: Makes a 9:16 reel of an everyday Filipino story set in a 3D barangay (a street with houses, grilled windows, steel gates, a sari-sari store, electric posts with tangled wires, street lamps, motorcycles, tricycles, rooms inside the houses) acted by 2D cartoon people standing in it like paper cut-outs. three.js, all in code. Use for the "bayan" style of the Kwentong Bayan studio, or when asked for a 3D barangay / neighbourhood story with 2D characters.
---

# /bayan: 3D na barangay, 2D na tauhan

```
┌──────────────────────┐
│ ~~~ wires ~~~ ☾  ✦   │  a 3D street at day, dusk or night: lamps pool warm light,
│ ▓▓▓ ╔═╗ TINDAHAN ▓▓▓ │  windows glow, wires sag between posts
│ ▓▓▓ ║☺║ [###]    ▓▓▓ │  2D cartoon people on cards that face the camera
│      ☺  🛵        ·  │  (paper standees), with faces that act
│     big caption      │  big white captions with a black outline, popping in
└──────────────────────┘
```

The engine is a copy of the zach-d-films engine (renderer, post, render.mjs, captions.py; MIT) with its own world:
`src/bayan.js` (the barangay), `src/tauhan.js` (the people), `src/ifugao.js` (a world of long ago), `src/ink.js` (the
outlines), `src/kamera.js` (camera moves) and `src/shots.js` (the edit: a worked 25 s example), plus the modules under
"More of the world" below (vehicles, buildings, animals, nature, props).
It already holds everything earlier reels added (new skies, poses, Ifugao people and clothes, props, memory freeing for
long reels): start every reel from the engine, never by copying an older reel's engine files over it. When a reel adds
something reusable to `bayan.js`, `tauhan.js` or `main.js`, bring it back into the engine afterwards.

## Paths (Git Bash on Windows)
```bash
ROOT=<the project folder>; BAYAN="$ROOT/.claude/skills/bayan"; KIT="$ROOT/claude-animation-skills/kit"
PY="$KIT/.venv/Scripts/python.exe"; export NODE_PATH="$KIT/node_modules"
CH="C:/Program Files/Google/Chrome/Application/chrome.exe"; [ -f "$CH" ] && export CHROME="$CH"
```

## Steps
**16:9 (YouTube):** when the reel is for YouTube, turn the folder with `pahiga.mjs` right after step 1 and follow `/viral-short`'s "16:9 (YouTube)" section; the numbers below are for 9:16.

1. **Reel folder.** `cp -R "$BAYAN/engine" "$ROOT/reels/<slug>"`, then link the packages:
   `powershell -NoProfile -Command "New-Item -ItemType Junction -Path '$(cygpath -w "$ROOT/reels/<slug>/node_modules")' -Target '$(cygpath -w "$KIT/node_modules")'"`.
2. **Voice.** As `/viral-short` step 4 says (`voicebox_tts.py` writes `audio/vo_voicebox.wav` and `audio/lines.json`; convert to `audio/vo.wav`).
3. **Timing.** From the reel folder: `"$PY" tl_timing.py`. It works for Tagalog and English (the English-only aligners fail on Tagalog) and writes `audio/vo.words.json` and `src/words.js` (every word with `s`, `e` and its script `line`, and `LAKAS`, the voice's loudness every 10 ms for the mouths).
4. **Captions.** `python captions.py audio/vo.words.json` prints `CAPTIONS` and `DURATION`; paste them over the ones in `src/shots.js`. Keep the `DURATION` it prints (the last word's end + 0.5 s) and no fade at the end: the reel stops on its last shot and the replay starts on the hook (`/viral-short` step 3). `FADES` is only for a dip to black inside the reel, such as a jump in time.
   For a Tagalog script use `python captions_tl.py` instead (same output, from `src/words.js`): it never ends a caption on a particle (`ng`, `sa`, `ang`, `mga`, `na`…) and never joins two script lines.
5. **Shots.** Write `storyboard.md` first (`/viral-short` step 5, "Storyboard first"), then rewrite `src/shots.js` for it, row by row, keeping its helpers (`lugar`, `put`, `LS`, `WS`) and `bibig` (`src/bibig.js`). A new shot every 1 to 4 s, cut on caption beats; time them from the words with `LS(line)` (when script line `line` starts) and `WS(line, k)` so they follow the voice. Every `update(t)` depends only on `t` (a render can start mid-shot).
   **Walking** (`lakad.js`; `docs/kamera.md`, "Walking"; the template's shots 9 to 11):
   - Walks use `lakadSa` with `K.lakadKuha`. When several cuts show one walk, run it in the reel's time so they agree.
   - A walk that ends in a `kilos.js` sit or lie is framed on `{ p, ...s.at(t) }` instead (shot 7): `lakadKuha` would swing round with the turn into the seat, and a U-turn flips it.
   - A side walk (`gilid`) is only one shot among others: never two in a row, and never the only walk angle in a reel.
   - Prefer `salubong` and `pahilis` for arriving, `sunod` for leaving or going into a place, and `paa` for tension.
   - Parked vehicles: the template's `film()` passes the street's `A.sasakyan` (its motorcycle and tricycle) as `iwas`, so a walk camera that comes to one rises over it; push a reel's own parked vehicles into `A.sasakyan`, and give `iwas` to `K.apply` yourself in a shot that skips `film()`. It goes over nothing more than a metre above the camera (the lift fades out between 1 and 1.4 m; a jeep, a bus; any vehicle for `paa`), and the render log says `[kamera] iwas: …` when it stays: keep those off the camera's path or move them, and check the stills (the street guard keeps only |z| < 4).

   **Sitting and lying** (`kilos.js`; `docs/tauhan.md`, "Sitting, lying"; the template's shots 7 and 8):
   - Someone who sits, stands, lies down or gets up uses `umupo`, `tumayo`, `humiga` or `bumangon`, never a pose snap.
   - A shot that takes a person over from a sequence with its own `set()` passes `higa: 0, hihiga: false, sahig: null` too.
   - In bed for the whole shot: `humiga` with a `simula` early enough that its `tapos` comes before the shot (5 s or more before it, with no `daan`: the whole sequence is about 4.1 s on a papag).
   - Lying on a bed (`papag`, `kama`) or a `banig` on the floor uses `humiga` and `bumangon`: pass `kama: bed` (the bed group: its width, pillow, `higaan` and heading come from it; `ospitalSilid`'s bed is `room.userData.kama`). On a `banig` the person walks to the mat's foot half, kneels, sits back and lies down (about 2.7 s with no `daan`), and gets up the same way backward (`docs/tauhan.md`, "Sitting, lying").
   - Known: for about .1 s just after the middle of the turn onto a bed (and before the middle of the turn off it), where the drawing switches to lying's view, the shins still hang at the bed's side, so from either end of the bed they show below its frame. Film that moment from beside the bed, or cut past it.

   Show every line literally: what a line names (the prop, the face, the place) is on screen when its word is said. Each doubter's quoted line gets a quick shot of that person talking or a speech bubble (`bula`). A line spoken in a character's voice (its `voice` in `audio/lines.json` is not the narrator's) shows that character talking, matched to the voice: a `lola` line is an old woman, a `batang-lalaki` line a boy.
   **Mouths follow the voice** (`src/bibig.js`, from the owner's 2026-12-18 reference): whoever says a line on screen moves their lips with its words, `mukha: { mata: 'normal', ...bibig(T, line) }` in `update(t, T)` (`T` is the reel's time, main.js's second argument; spread it last). One opening per syllable shaped by its vowel (a wide, e/i flat with teeth, o/u round), the lips shut on m, b, p and in the voice's pauses (the loudness `LAKAS` that tl_timing.py writes into `src/words.js`), and a small smile between the words. `bibig(T, [2, 3])` for several lines; `{ sigla: -1 }` for sad talk (corners down, shuts to a frown), `{ sigla: 0 }` a flat line, `{ sara: 'o' }` any shut mouth. When the narrator tells the story as "ako" (first person), the narrator is that character: give the narration lines to their mouth in the shots where they face the camera. Never `buka` from a sine: a mouth that flaps out of time with the voice looks wrong. The last shot is the striking one: the cover is grabbed from it.
6. **Stills.** `node render.mjs stills 1.5,4.2,… stills` (one or two per shot) and look at every one before rendering, next to its storyboard row: faces and key props sit above the captions and inside the frame, nobody stands inside a wall, the camera is not inside a house, nor inside or behind a parked vehicle (`iwas` lifts it over the ones in `A.sasakyan`, not over a jeep or a bus, and a vehicle in front of it still blocks the view).
   Then the check: `node render.mjs suri` (a few seconds, draws nothing). It poses every shot each 0.25 s and prints what it finds, `MALI` first (`shot N` counts from 1: the first entry of `SH` is shot 1), and writes `suri.json`:
   ```
   MALI   t 3.25-4.50  shot 2  nanay: the face is under the captions (y 912)
   BABALA t 9.00-9.25  shot 4  tatay: floating 0.11 m
   suri: 1 MALI, 1 BABALA (suri.json)
   ```
   Exit 1 = a `MALI`. Exit 2 (`suri: error: …`) = the check failed, not the reel: note it in `post.md` and render. A reel with no people at all (a story told on phone screens, animals only) ends with `suri: error: no people found: if this reel really has none, that is fine`: just render, with nothing under "Hindi naayos". A reel made before 2026-12-18 has no check (no `src/suri.js`; its own render.mjs reads `suri` as a video render): skip the check.
   Take a still (`node render.mjs stills 3.5,9.1 stills`) at every `MALI`; for the `BABALA`, one per shot and person, and none for `side` (a face at the frame's edge as someone walks in or out). In later rounds, take stills only for ranges that are new. Look at each.
   Fix every `MALI` in the shots. If the still shows it is staged on purpose (a jump, a ghost that floats, a face behind a held-up book), mark it instead of changing the shot (a pose with `lipad: true`, e.g. `{ ...POSES.tayo, lipad: true }`, or `p.root.userData.suri = false` with the reason in a comment); that counts as fixed. A pose that is a function gets the mark inside it (`t => ({ ...POSES.kaway(t), lipad: true })`); `suri = false` set in `build` holds for the whole shot, set in `update` for a part of it (`p.root.userData.suri = !(t > 2 && t < 3)`, t the shot's own time). A `BABALA` is fixed only when its still looks wrong (someone walking in from the side, a person behind a door who has left the room, feet hidden by a pew are fine).
   Then run the check again: at most 3 rounds, then render. Stop the rounds early when the time left (the render prompt's "Time:" line gives the whole job's) is less than the render needs (about 0.3 s a frame: 6 minutes for 40 s) plus about 15 minutes. What is still `MALI` when the rounds stop goes in `post.md` under "Hindi naayos" with its time, and the reel still ships.
   It finds people by tauhan.js's mark, and skips what is staged on purpose: the face checks for someone seen from behind (`likod`); floating, sinking and two-people-inside-each-other for anyone not straight in the scene (riding, carried, inside a jeepney), laid down (banyo.js's `higa`, `sapader`) or in a pose marked `sakay`, `higa` or `lipad`; two-people-inside-each-other for a pose marked `yakap`. Give a pose of your own those marks.
7. **Render.** `node render.mjs video silent.mp4 30` (about 0.2 to 0.4 s a frame), then:
   ```bash
   ffmpeg -i silent.mp4 -i audio/mix.wav -map 0:v -map 1:a -vf scale=1080:1920:flags=lanczos -c:v libx264 -crf 17 -pix_fmt yuv420p -af "apad,loudnorm=I=-14:TP=-1.5" -c:a aac -b:a 192k -shortest <name>.mp4
   ```
   `audio/mix.wav` is the voice with any sound effects (no background music: the owner wants none); with no effects, it is a copy of `audio/vo.wav`.

## The world: `src/bayan.js` (metres, +Y up)
- `bayanStage({ oras, sentro, laki, langit })`: scene with sky, fog, sky light and the sun or moon casting shadows over `laki` m around `sentro`. `oras`: `'araw'` day, `'hapon'` dusk, `'gabi'` night (stars, moon, lamps on, warm windows), `'madaling'` dawn, `'bagyo'` storm, `'tuyo'` a hot drought day. `langit: { ... }` overrides any value of the sky preset (`SKIES` is exported; `moonDir: [x, y, z]` moves the moon).
- `barangay({ oras, seed, tindahan: 'TINDAHAN NI ALING ROSA', piko, trike: 'TODA', kulayTindahan })` → `{ group, anchors }`: a 56 m street along X centred on z = 0 (road z −3 to 3, sidewalks to ±4.3), houses on both sides (the store on the north side, z < 0), houses closing both ends, posts with wires and lamps on the south side, a parked motorcycle (`anchors.motor`), a tricycle (`anchors.traysikel`), a tree, a basketball ring, a chalk hopscotch near the store (`anchors.piko`).
  - `anchors.tindahan`: `harap` (sidewalk in front), `tindera` (behind the counter: a person there shows from the chest up through the grill), `bangko` (bench seat), `karatula`, `storeCenter`, `pinto`, `x`, `group`.
  - `anchors.bahay[]` (north row, then south row): `x`, `side` ('N' | 'S'), `harap`, `pinto`, `gate` (if fenced), `bintana[]` (`pos`: where someone inside stands to look out through that window, `center`, `floor` 0 | 1, `lit`), `group` (`group.userData.door` and `.gate[0..1]` swing open with `rotation.y`).
  - `anchors.kalye`: `bangketaN`, `bangketaS` (sidewalk z), `lapad`. `anchors.poste[]`: lamp positions.
- Pieces to build your own places: `bahay({ w, d, floors, kulay, kulay2, trim, gate, bubong: 'yero' | 'patag', bakod, bakuran, ilaw, seed })` (front faces +Z, origin at the front of the lot), `tindahan({ karatula })`, `kalye`, `poste`, `kable(a, b, sag)`, `ilaw(pos, { lakas, kulay, tutok })` (street light with a soft beam), `motor({ kulay, ilaw, plaka })` (faces +X; `userData.upuan` seat for a rider, `userData.headlight`), `traysikel({ kulay, kulay2, pangalan })`, `puno`, `halaman`, `bangko`, `kahon` (crate of bottles), `basurahan`, `ring`, `sampayan(a, b)` (clothesline), `piko()`, `glowSprite(color, size)`.
- Inside a house: `silid({ w, d, h, kulay, sahig, oras, bintana, pinto, ilaw: 'puti' | 'dilaw' })` (three walls, the front open to the camera, origin at the floor's middle, back wall at z = −d/2, a window to the outside and a door that opens: `userData.door`) and furniture: `sopa` (`userData.upuan`), `mesa`, `silya` (monobloc), `tv({ kulay, bukas })`, `bentilador` (spin `userData.elisi.rotation.z`), `ref`, `kama` (`userData.higaan`), `altar({ sindi })`, `orasan` (`userData.oras`, `userData.minuto` hands), `kalendaryo(text)`.

## The people: `src/tauhan.js`
- **Since 2026-12-18 every person is drawn in `estilo: 'kinang'`** (the look of a talking-cartoon reel the owner sent): bilog's body and hair with a bigger head (about 2.5 heads tall, a child 2.2), a face in a lighter cartoon skin, small ears (hidden by long hair and hoods), big glossy brown eyes (a brown iris, a dark pupil, two white catchlights, a heavy upper lash line; a woman's two lashes: `pilikmata` overrides), thin arched brows, pink blush, a mouth that shapes each vowel (bibig.js), round hands in the skin colour. `estilo: 'bilog'` (2026-12-16 to 12-17: a big round warm-white face whatever the skin, ring eyes, white round hands; the look of the Pinoy 2D-in-3D horror and story channels the owner studies, `$ROOT/references/bayan-assets/STUDY.md`) and `estilo: 'dati'` (the first look) draw exactly as before. Everything in this section works in all three; `docs/tauhan.md` lists what is new: 32 more looks (`magsasaka`, `magsasakaSalakot`, `mangingisda`, `dalagangBukid`, `binatangBukid`, `lolaDuster`, `lolongTungkod`, `pari`, `madre`, `albularyo`, `pulis`, `doktor`, `nars`, `guro`, `estudyanteLalaki`, `estudyanteBabae`, `tsuper`, `tinderaPalengke`, `kargador`, `engkanto`, `nilalang` (a shadow creature, red eyes), `ikakasal`, `nobyo`, `inaKarga` (mother with a baby), `sundalo`, `tanod`, `pulubi`, `donya`, and the bean-bodied `bidaButil`, `nanayButil`, `tatayButil`, `trabahador`), clothes (`kamisa`, `baro`, `sotana`, `coat`, `uniporme`, `terno`, `saya`, salakot, buntal, panyo, belo…), `hugis: 'butil'` (bean body), `mataHugis: 'tuldok'` (dot eyes), emote marks (`kislap`, `ugat`, `tanong`), poses `karga` and `sigaw`, 14 more `hawak` props (maso, pala, itak, lambat, tungkod, sanggol, kandila, flashlight, bayong, rosaryo, bulaklak, gasera, timba, salakotHawak) and `lugarTaas` for raised props. Reference sheets: `$ROOT/references/bayan-assets/tauhan/` (`looks.png`, `mukha.png`, `pose.png`, `hawak.png`).
- `tao({ ...LOOKS.tindera, pangalan })` → a person. Looks: `tindera` (duster, curlers), `tambay` (sando, towel), `lola`, `lolo`, `bata`, `batang_babae`, `dalaga`, `binata`, `nanay`, `tatay`, `rider` (helmet), `kapitan` (barong), `misteryosa`. Or build one: `balat` (maputi, kayumanggi, morena, moreno, maitim), `buhok` (maikli, kalbo, kulot, spiky, bun, curlers, mahaba, bob, pigtails), `kulayBuhok`, `damit` (tshirt, sando, polo, barong, blusa, jacket, duster, bestida) + `kulay` + `disenyo` (guhit, bulaklak, tuldok, numero, `camo`: a soldier's camouflage, `tsaleko`: an orange safety vest with reflective bands over the shirt), `ibaba` (shorts, pantalon, palda) + `kulayIbaba`, `edad` ('bata' | 'matanda'), `katawan` ('payat' | 'mataba'), `taas` (metres), `salamin`, `bigote`, `tuwalya`, `sombrero` ('cap' | 'helmet' | 'hardhat': a construction hard hat, keep it yellow since white blooms under stage lights | 'toga': a graduation cap with a gold tassel; with `damit: 'bestida', kulay: '#1d1a24'` for the gown | 'sarado': a closed full-face helmet with a dark visor that hides the face, for a rider nobody should recognise yet), `apron` (its colour), `sapatos`.
- `scene.add(p.root); p.root.position.set(x, y, z)`: the feet go there; the card turns to the camera by itself.
- In `update(t)`: `p.set({ t, pose, view, papunta, flip, mukha, hawak, alpha, lean, bob })`.
  - `pose`: `tayo`, `baywang` (hands on hips), `turo` / `turoTaas` (point), `gulat` (hands up), `takipBibig`, `bulong` (whisper), `isip` (hand on chin), `krus` (arms crossed), `dasal`, `hawakUlo`, `kaway`, `upo` (sit), `sakay` (ride), or `{ arms, legs }` angles, or a function of t. `flip: -1` faces the other way.
  - `view`: `harap` (front, default), `pahilis` (three-quarter front), `gilid` (side profile), `pahilisLikod` (three-quarter back), `likod` (back). Or give `papunta` (the heading on the ground: 0 = +Z, π/2 = +X) instead, and each camera picks the view and flip by itself (`docs/tauhan.md`, "Views").
  - `mukha`: `mata` (normal, masaya, pikit, gulat, duda, antok, galit, x, itim: all black, not human), `tingin: [x, y]` (where the eyes look, −1..1), `kilay` (> 0 worried or sad, < 0 angry), `bibig` (ngiti, tuwa, seryoso, simangot, o, ngisi, ngisiLaki: a wide toothy grin that is wrong, salita + `buka` 0..1, sigaw), `sipilyo` (a toothbrush in the mouth: its colour), `bulaBibig` (0..1 toothpaste foam), `lingon` (−1..1 turns the face), `pawis`, `luha`, `galit` (anger mark), `pula` (0..1 red rising), `harina` (0..1 flour on the face: patches, past .4 the whole face white), `pisngi` (blush), `tilt`.
  - `hawak` (right hand): `telepono`, `walis`, `plastik`, `tasa`, `pera`, `payong`.
  - Talking: `mukha: { ...bibig(T, line) }` (above); by hand `bibig: 'salita'` + `buka` 0..1 + `patinig` ('a' | 'e' | 'o') + `sigla` (< 0 sad). `bibig: 'kulot'` is a nervous wavy shut mouth. Seated: `root.y = seat height − p.upoTaas`.
- **Walking** (since 2026-12-18): `lakadSa(p, t, { daan, istilo, simula })` (`src/lakad.js`) walks a person along a path of `[x, z]` points, in any direction and pure in t. It sets the root's x and z, the walk pose and `papunta`, and the planted foot does not slide. `istilo`: `karaniwan`, `mabagal`, `pagod`, `masaya`, `takot`, `pasan`, `takbo` (running). Film it with `K.lakadKuha` and follow the walk rule in step 5; `docs/tauhan.md`, "Walking", has the rest.
- **Sitting, standing, lying, getting up** (since 2026-12-18): `kilos.js` moves the person through the whole act (`umupo`, `tumayo`, `humiga`, `bumangon`), with the rules in step 5 and the API in `docs/tauhan.md`, "Sitting, lying". Someone seated for the whole shot just takes `pose: 'upo'`.
- Ifugao and other people of long ago: looks `ifugaoLalaki`, `ifugaoBabae`, `ifugaoMatanda`, `wigan`, `bugan`, `maknongan`; or build them with `damit: 'wala'` (bare chest), `ibaba: 'bahag'` (loincloth) or `'tapis'` (woven wrap skirt), `disenyo: 'habi'` / `'habiPuti'` (woven bands), `buhok: 'bao'` (bowl cut), `yapak` (barefoot), `pudong` (headband colour), `balbas` (long beard colour). More poses: `iyak` (crying into the hands), `tanaw` (shading the eyes), `tiyan` (hands on the belly), `lamig` (hugging himself, cold), `yakap` (hug, side view), `luhod` (kneeling, side view), `upoYakap` (seated, hugging the knees), `palakpak` (clapping, a function of `t`: `POSES.palakpak(t)`). More `hawak`: `tulos` (a staff, `state.tulosAng`), `sulo` (torch), `kawayan` (bamboo tube), `prutas`, `patpat` (stick).
- **Light on people and animals** (`src/liwanag.js`, since 2026-12-22): a card is shaded like a rounded body, warm on the side of the stage's sun and cool on the other, and shadows of houses, grills, trees and furniture fall across it. It works by itself from `bayanStage`'s key light; at night the moon only tints a little and the lamps light people evenly. To show it, put the sun to one side of the camera (`langit: { dir: [x, y, z] }`), not straight behind it. A reel that copies an older `tauhan.js` or `hayop.js` keeps the flat look: use the engine's.
- A shadow or a dark figure: `p.set({ anino: 0..1, kulayAnino, matangAnino: 0..1, kulayMata })` darkens the whole card to a silhouette that keeps its outline; `matangAnino` opens two pale eyes in its head (they follow `mukha.tilt` and `lingon`).
- Eyes blink by themselves every 0.5 to 2.3 s (4 frames: half, shut, shut, half), each person on their own rhythm; `mukha.kurap` (0, .5, 1) overrides.
- Signs: `bula('PSST!', { laki, isip })` (speech or thought bubble sprite: set `.position`, fade with `.material.opacity`; it hangs from its tail, 24% from its left edge, so place it left of where it should centre; long lines shrink to fit), `marka('!' | '?' | '...' | 'puso' | 'galit')`.

## A world of long ago: `src/ifugao.js`
From the Ifugao flood reel, for legends set before towns: `lupaPatag` (flat land with a river: `RIVER(x)`, `RW`), `lupaLambak` and `bundok` (valleys and mountains, rice terraces), `gubat` / `pino` (pine forest), `kawayanan` (bamboo), `damuhan` (grass tufts), `bale` and `nayon` (a village of houses on posts), `tubig`, `bitak` (cracked drought ground), `ulan` (rain: `userData.update(t, centre)`), `kidlat` (lightning), `ulapan` (storm clouds), `apoy` (fire), `bulwak` (a spring bursting out), `batoMalaki`, `kawayanBigas`, `tatak` (a floating label; its canvas is a fixed 1400 px, so past about 11 capitals the text is clipped: for longer labels, and to hold a label in frame while the camera moves, copy `label2` and `hud` from `reels/si-efren-penaflorida-ang-ganti-ng-batang-cac1c4/src/shots.js`). Read the file's exports for their options.

## The street school: `src/eskwela.js`
From the Efren Peñaflorida reel (the kariton classroom): `kariton({ laman, kulay, kulay2, sulat })` (a wooden pushcart on two
bicycle wheels, handles toward +X; `laman`: `'pisara'` blackboard, `'libro'` shelf of books, `'mesa'`, `'upuan'` stacked
stools, `'basura'` a scavenger's load; `userData.laman[name]` scales from 0 to pop each in, `userData.gulong` wheels roll
with `rotation.z`), `bangkito` (child's stool, `userData.upuan`), `mesita`, `pisara({ sulat })` (blackboard on an A-frame),
`pisaraTex(lines)` (chalk writing), `tambakan({ w, d, taas })` (a garbage mountain; `userData.taas(x, z)` its height),
`barongBarong` (a shanty), `puwesto` / `palengke` (market stalls and a covered market lane), `nitso`, `apartment`,
`kandila`, `sementeryo` (tombs, a wall of niches, candles), `entablado({ teksto, taon })` (an award stage with a screen,
truss and confetti: call `userData.update(t, on)`), `watawat({ guhit, taas, lapad })` (a waving flag), and `HAWAK.libro`,
`HAWAK.tropeo`, `HAWAK.tisa`, `HAWAK.mangkok`, `HAWAK.gamot`, `HAWAK.medalya` (hand props: `p.set({ hawak: HAWAK.libro })`).
From the second Efren reel: kariton `laman` `'panulat'` (a cup of pencils), `supot({ libro })` (a plastic bag of books),
`kaldero()` (a pot, lid `userData.takip`), `mangkok`, `kahonGamot` (a first-aid box) and `mukhaPader({ cols, rows, laki, bida })`
(a wall of portrait tiles: `userData.tile(k)` a tile's spot, `userData.update(out, T)` darkens tile k after `out[k]`,
gold rings on the tiles in `userData.piling`, `userData.hero` the hero's big tile).

## A classroom: `src/eskwelahan.js`
From the reel of the fish vendor who went back to school: `klasrum({ oras })` (three walls with a window, a bulletin
board, ABAKADA letters and a clock, the front open to the camera, 3 rows of 5 armchairs facing +Z; `userData.upuan[]`
the seat spots, row 0 at the back: seat a card at the spot + 0.2 m in z, `root.y = seat - p.upoTaas`; leave the seat
in front of your lead empty or a classmate hides her), `upuanEskwela()` (a school armchair), `libroPatong(n)` (a stack
of books), `kuwadernoBukas()` (an open notebook lying flat), and hand props `ISDA` (a fish) and `KUWADERNO` (a notebook).
A group of four on a stage at 9:16: two in front and two on a 0.5 m riser behind (that reel's `APAT`, `riser` in
shots.js), or the back row's faces hide behind the front row's big heads and toga caps.

## A bakery: `src/panaderya.js`
From the reel of the husband who rode pillion every night (reels/ang-babae-sa-motor-saan-pumupunta-ang-as-6d1268):
`panaderya()` (the bakery's work room at night: a brick oven with a glowing mouth on the back wall, the kneading table
with flour dust and a roll of dough, racks of trays, flour sacks; `userData.mesaP` where the baker stands behind the
table, `pugon.userData.apoy` the fire light, `sako[]` the sacks), `pugon`, `masaMesa`, `estante`, `bandeha({ puno })` (a
tray of pandesal), `pandesal()`, `sako({ sulat })`, `garapon({ sulat })` (a jar of savings with a label; `userData.laman`
scales the money inside), `supotPan()` (a paper bag of pandesal), `harinaUsok()` (a puff of flour: `userData.update(k)`),
and `HAWAK2` hand props (`helmet(kulay)`, `pandesal`, `supot`, `pala`, `garapon`). A store sign takes two lines with
`\n` (`tindahan: 'PANADERYA NI\nLOLA SENYANG'`); one long line shrinks to fit but reads small. Two riders on one
`motor`: driver at seat x .06, pillion at x -.62 (any closer and his big head hides behind her helmet), both at
`y = .93 - p.upoTaas`; that reel's `riders()` in shots.js turns them to side or front view for the camera. A sack on a
shoulder reads best as a 3D `sako` behind the card's head.

## Phones, a rented unit, far away: `src/siwang.js`
From the video-call horror reel (reels/anak-sino-yang-nasa-likod-mo-ang-mukha-s-304a71): `yunit()` (a rented unit with
walls all round: bedroom, sala, kitchen, bathroom, the front door with two padlocks; floor plan in `U`; tube lights that
switch on room by room with `set(name, k)`, a bedside lamp whose shadow-casting light throws the fan's shadow on the
door, `pinto` the bedroom door hinge, `kisame` the ceiling and `walls.harapK` to hide for top or outside shots),
`dubaiSilid()` + `skyline()` (a room abroad at dusk with towers in the window), `mapa()` (a night map from lon 30 to 130:
the Philippines in gold, `userData.arc(k)` draws a dashed arc Pasig to Dubai, `mapXZ(lon, lat)`), `mukhaSiwang()` (a pale
half-face card to peek from behind a door jamb), `telepono()` (a 3D phone whose screen you repaint each frame with
`userData.draw((g, W, H) => …)`), `kandado()`, `suwits()`, and 2D phone screens for the `ui` layer: `uiTawag` (a video
call with a corner picture), `uiChat` (a chat whose photo is a hole the 3D frame shows through; `pangalan` the sender,
`mensahe` the earlier messages), `uiAbiso` (a notification; its last argument `{ pangalan, teksto }`), `ulo(g, P, x, y, w, h)` (a person's head from their card, for those screens).
- **The `ui` layer** (`index.html` `#ui`, `main.js`): `update` may return `ui(g, W, H)` to draw crisp 2D over the picture
  and under the captions (phone screens, chats, a white flash). A photo that zooms like a still: keep the camera fixed and
  call `camera.setViewOffset(w, h, -x, -y, W, H)` with the photo's rect on screen; that reel's `foto()` in shots.js.
- A card's head is about 0.56 m across: a selfie camera has to stand about 0.9 m off the face (fov 78) to show the room
  behind. Cards lean back toward a camera above their middle: set `p.maxTilt` to about .2 for close shots at face height.

## A jeepney: `src/dyip.js`
From the ghost-passenger reel (reels/ang-huling-pasahero-ni-mang-tonyo-sino-a-98fe6b): `dyip({ kulay, guhit, kulay3,
ruta, pangalan, ilaw, loob, loobLakas, neon, neonLakas })` (a jeepney facing +X with an open back, two benches, a neon
tube under the roof, headlights and brake lights; `DY` its sizes: floor `FL`, seat `SEAT`, `TSUPER` / `TABI` the
driver's and front passenger's seats; `userData.upuan(side, x)` a bench spot, `likod(side)` the last spot on a bench,
`gulong` wheels, `preno(k)` brake lights, `salamin` the rear-view mirror, `rosaryo` swinging from it, `estribo` the back
step). Seat a card at a spot with `root.y = spot.y - p.upoTaas`; parent riders to the jeep so they move with it. Also
`barya({ n })` (coins in a palm, `userData.lamig(k)` frosts them), `usok()` (mist, steam or exhaust:
`userData.update(t, k)`), `kabaong`, `kandilaPatayan` (a wake), `chip(text, …)` (a small label for the `ui` layer).
- **A second view in a window** (`main.js`): `update` may return `pip: { camera, rect: [x, y, w, h] }` (frame pixels from
  the top left) and that camera's view of the same scene is drawn into the rect, with no post: a rear-view mirror, a
  screen, a window.
- Iron gate leaves open into the yard with `gate[0].rotation.y = +a`, `gate[1].rotation.y = -a`. A talking mouth
  (`bibig: 'salita'`) opens into a grin: for someone quiet, sad or scared, talk with `bibig(T, line, { sigla: -1 })`.

## A bathroom with a real mirror, a wake: `src/banyo.js`
From the shadow-that-waves reel (reels/ang-aninong-kumakaway-sino-ang-lalaking-4e9532): `banyo({ lakas, fill })` (a small
tiled bathroom, x ±`BN.W`/2, z `BN.Z0` (the mirror wall) to `BN.Z1` (the wall behind him); a pedestal sink with a drip
`R.lababo.userData.patak`, toilet, pail and dipper, a high jalousie window, a door, a bare bulb whose light casts
shadows: `ilaw(k)` dims or flickers it). The mirror really reflects: a twin room (`M`, `scale.z = -1`) stands behind a
hole in the wall, so for each card at p put a twin card at `BN.mir(p)` with the view turned round (`harap` <-> `likod`):
then the reflection can act on its own (stop brushing, grin, go dark) while he does not. `salaminSet(false)` swaps the
reflection for the bare wall (the mirror taken down: move `salamin`). For a shot from the mirror's side hide `R.likod`,
`salamin` and `M.G` and stand the camera behind the wall (z about -3.5, fov 32 to 38: him and the wall behind both fit).
Also `sapader(p, at, n)` (a card laid flat on a wall as a shadow: set `anino`; give its mirror twin `flip: -1`),
`higa(p, yaw)` (a card laid flat face up: for a body in a coffin only; someone in a bed lies with `kilos.js`, step 5), `kabaongBukas()` (an open coffin, `userData.higaan`), `korona()` (a funeral
wreath), `kuwadro(draw, { w, h, laso })` (a framed photo, a black ribbon), `lumangLarawan(draw, { w, h })` (an old
curled print), and 2D `ui` screens `uiVideo(g, W, H, { k, haba, rec, glitch, T, pamagat })` (a phone recording or its
playback) and `uiLarawan(g, W, H, { k, petsa, petsaK })` (an old print's border, scratches and orange date stamp).
- Cards lean back toward a camera above them, about their feet: with a camera close and high the head swings back
  behind the sink or the wall in front of them. Set `p.maxTilt` to .1 to .2 for those.

## Time stopping, a park, a hospital: `src/oras.js`
From the time-stops reel (reels/huminto-ang-oras-maliban-kay-ethan-sino-3537db): `patak({ n, area, seed })` (rain that
can hang in the air: `userData.update(tau, centre, stretch, cam)`, where tau is the world's own clock (hold it and the
drops stop), stretch 0 = round hanging drops, 1 = falling streaks), `talsik()` (a splash stopped mid-air),
`kalapati({ pakpak })` (a pigeon), `parke()` (a city plaza of radius 7 with paths along ±x and ±z, benches
`anchors.bangko[]`, lamps, hedges, trees past radius 11, towers far off; and in the middle `malakingOrasan()`, a clock
tower whose face sits at y 5.7 facing +z, hands at 10:10, with a lit board at y 3.6: `userData.panel('10/10')`),
`kainan()` (an expensive restaurant room), `ospitalSilid({ oras, lakas })` (a hospital room: bed, IV stand, a monitor
whose green line is `userData.beat(t, bpm, spike)`, a stool `userData.upuanBata`), `lobo({ kulay })` (a balloon:
`userData.tali(handPoint, t)` hangs its string), `banderitas(a, b)`, `keyk()` (ten candles, `userData.apoy(k)`),
`bola()`, and 2D `ui` screens `uiRelo` (a wristwatch), `uiTunog` (how a voice travels through the air, the air
stopping, a red X: pass `ulo1`/`ulo2` head drawers from siwang's `ulo`) and `uiKalendaryo` (a month page, a day ringed).
- A stopped world: people stopped in time get a fixed `t` and `mukha.kurap: 0`; return `{ sat: .66, tint: [.95, .99, 1.06] }`
  from `update` to drain and cool the picture while the world is stopped.
- Someone in the hospital bed lies down and gets up with `humiga` and `bumangon` with `kama: room.userData.kama` (step 5); frame the
  face with `K.frame({ p, ...s.at(t) })` (`docs/kamera.md`).
- A card standing behind a window leans back toward the camera too and its head slips behind the dark backing: set
  `p.maxTilt = 0` for people at windows.

## More of the world (2026-12-16): one module each, documented in `docs/`
Each is its own file in `engine/src` (import only what a reel uses). Every one has a guide with all its options and
gotchas in `docs/<name>.md` and reference images in `$ROOT/references/bayan-assets/<name>/` (`_sheet.jpg` shows them all):
read the guide before using a module.
- **`kamera.js`** (`docs/kamera.md`): the camera grammar. `frame(who, { size: 'ecu'…'ews', az, el })` frames people above the captions; moves `pushIn`, `pullOut`, `orbit`, `crane`, `truck`, `dolly`, `follow`, `aerial`, `overShoulder`, `lowAngle`, `highAngle`, `dutch`, `handheld`, `shock`, `rackFocus`, `reveal`, `closeUp`, `whip` / `whipOut`-`whipIn`, `flashOut`-`flashIn`, `split` (split screen); `apply(c, kuha, { street: 4 })` keeps the camera out of the houses; `checkFaces` warns in the render log when a face is cut or under the captions. The template `src/shots.js` (14 shots in 25 s, with a walk cut three ways and a sit) uses it in every shot: copy its patterns. `docs/kamera.md` ends with which move fits which story beat and how long to hold it. main.js runs `dofFix` on every shot, so depth of field treats cards and grills by their cut-out.
- **`sasakyan.js`** (`docs/sasakyan.md`): `kotse` (`taxi`), `mobilPulis` (flashing lights), `suv`, `van`, `ambulansya`, `pickup`, `trak`, `bus` (passengers through the windows, cut-away), `bisikleta`, `padyak`, `kalesa`, `bangka` (outrigger), `alon` (ripples), `lantsa` (ferry), `eroplano` (jet, at real size), `maliitNaEroplano`, `helikopter`, `paliparan` (airport; set the camera's near/far and a low fog). The kalesa's horse: `const h = hayop('kabayo', { kalesa: true }); const at = k.userData.kabayo; h.root.position.set(at.x, 0, at.z); k.add(h.root);` and each frame `h.set({ t, gawa: 'lakad', view: 'gilid', flip: 1 })` (film it from the side).
- **`gusali.js`** (`docs/gusali.md`): `kubo` and `kuboLoob` (inside), `bahayNaBato` and `lumangSala` (capiz windows, altar), `simbahan` (bells swing, doors open), `kapilya`, `munisipyo`, `barangayHall`, `paaralan`, `ospital`, `gasolinahan`, `kort`, `mall`, `condo`, `mansyon`, `kalyeBato`, `farol`, `bandila`, `kampana`, `gasera`, `lumangUpuan`. Wide buildings are small in 9:16: film a part of them. A building's stand spot is `userData.harapan`.
- **`hayop.js`** (`docs/hayop.md`): 24 animals drawn like the people, on cards with ring eyes, blinking and actions (`gawa`: lakad, takbo, kain, tahol, tilaok…): aso, tuta, pusa, kuting, kalabaw (rideable: `P.isakay(person)`), baka, kabayo, baboy, biik, kambing, daga, unggoy, manok, tandang, sisiw, pato, ibon, agila, isda, kuhol, palaka, butiki, ahas, paniki; flocks `kawan`, bat swarms `panikian`, fish schools `paaralan`.
- **`kalikasan.js`** (`docs/kalikasan.md`): `balete` (hanging roots, a hollow, a rope swing, fireflies), `niyog`, `saging`, `mangga`, `akasya`, `punoGubat`, `kawayanKumpol`, `gubat2` (jungle, balete forest, coconut grove), `kagubatanGabi`, `palayan` (seedlings, green, golden; walkable dikes) and `palayanCrossSection`, `ilog2` (a river) and `alon`, `bundok2` (hills and a volcano, five palettes: put it at the camera's x and z), `damo2`, `bato`, `batuhan`, `alitaptap`, `sinagLiwanag` (light shafts), `suloKawayan`. These groups move only when the reel calls `group.userData.update(t)` in its shot's update.
- **`gamit.js`** (`docs/gamit.md`): 3D props. Province and old times: `duyan` (sways, a baby), `banig`, `papag` (mosquito net), `banga`, `palayok` (on a wood fire), `kalanUling`, `poso` (pumps, water runs), `batya` + `palupalo`, `bilao`, `tiklis`, `kaban` (opens: clothes, letters or gold), `kabangBato` (glows from the gap), `gasera` (lights the room), `suloTayo`, `parol`, `krus`, `santo`, `rosaryoNakasabit`, `salakotSabit`, `lubidDuyan`. Home: `kalan` (LPG), `ricecooker`, `radyo`, `aparador`, `tokador`, `computer` and `laptop` (screens you can repaint), `washing`, `sabitan`, `poster`, `karatulaBahay`, `alarmClock`, `duffel`, `cupcake`, `pintoGate`, `cctv`, `aircon`. Street: `payong`, `tent`, `atm`, `jeepStop`, `waitingShed`, `karatula`, `paskil`, `kioskLotto`, `hollowBlocks`, `buhangin`, `fishball`, `taho`. Twelve props carry a point light: drop the ones a shot doesn't need.
- **`userData.harap` is only for the card-turn function**: main.js calls it on every object that has it, so a stand spot in front of something is named `harapan` or `tayuan`.

## Framing and look
- The street is narrow: between the facades z is −4.3 to 4.3. Keep cameras inside that (z −4 to 4) at street level, or above the roofs (y > 9) for top shots: anywhere else the camera is inside a house.
- Top-down at night is the signature establishing shot (lamps pooling light on the road, wires across the frame). Then street level, the store window, a window from inside a house, a room.
- At 9:16, fov 34 to 42. A person 1.6 m tall fills the frame from about 4 m away; for two people side by side stand back 4.5 to 5 m. At fov 34 the frame sees only about 10° either side of where the camera looks, so a second person or prop a little off-axis is already out of frame: check every two-shot in a still.
- Captions end at y 1000 of 1280 and a second line grows upward (to about y 875): keep faces above about y 860 (`K.CAP_TOP`; in 16:9 one line ends at y 668 of 720: above 595). Faces read best from the front or at `lingon` ±0.5; a walker's view comes from their heading (`papunta`) and the camera.
- Night: `bloom` .5 to .7. Day: .3. A little depth of field (`dof: { focus: distance to the face, aperture: .003 }`) on close shots.
- **Ink outlines** (`src/ink.js`, the look of the viral 2D-people-in-a-3D-world shorts, measured in `$ROOT/references/`): every solid thing in the world gets a black line on its silhouette and sharp creases, thinner far away, fading into the fog like the thing itself; tiny things (far grass, grains) get none. People cards hide the lines behind them and keep their own drawn outline. Sprites, rain, glows and anything that doesn't write depth get no lines. `update` may return `{ ink: 0..1 }` to soften them (0 = off); `obj.userData.noInk = true` leaves one object out. Speech bubbles and marks (`bula`, `marka`) are drawn after the lines (layer `OVERLAY`), so a line never crosses them.
- More returns from `update`: `sepia` (0..1, a warm memory or flashback look), `sat` (colour, default 1.08; 0 is grey), `tint` (`[r, g, b]` multipliers, a colour wash), `vig` (vignette, default .32), `exposure`, `bloom`, `dof`, `ink`. A stage's `userData.env` sets its reflection strength.
- Story sense: everyday Filipino life: the store, gossip, neighbours, family, the barangay; a turn the story really has, and a last line people answer in the comments.
- Copied files: `render.mjs`, `src/anim.js`, `captions.py` and the renderer in `src/main.js` come from the zach-d-films engine (MIT, see `engine/LICENSE-zach-d-films`). `src/ink.js` is ported from the cartoon-3d-short skill's `ink.ts` (mromidev/claude-animated-shorts, MIT).
