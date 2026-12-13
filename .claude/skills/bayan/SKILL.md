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
outlines) and `src/shots.js` (the edit: a worked 20 s example).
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
1. **Reel folder.** `cp -R "$BAYAN/engine" "$ROOT/reels/<slug>"`, then link the packages:
   `powershell -NoProfile -Command "New-Item -ItemType Junction -Path '$(cygpath -w "$ROOT/reels/<slug>/node_modules")' -Target '$(cygpath -w "$KIT/node_modules")'"`.
2. **Voice.** As `/viral-short` step 4 says (`voicebox_tts.py` writes `audio/vo_voicebox.wav` and `audio/lines.json`; convert to `audio/vo.wav`).
3. **Timing.** From the reel folder: `"$PY" tl_timing.py`. It works for Tagalog and English (the English-only aligners fail on Tagalog) and writes `audio/vo.words.json` and `src/words.js` (every word with `s`, `e` and its script `line`).
4. **Captions.** `python captions.py audio/vo.words.json` prints `CAPTIONS` and `DURATION`; paste them over the ones in `src/shots.js`. Keep the `DURATION` it prints (the last word's end + 0.5 s) and no fade at the end: the reel stops on its last shot and the replay starts on the hook (`/viral-short` step 3). `FADES` is only for a dip to black inside the reel, such as a jump in time.
   For a Tagalog script use `python captions_tl.py` instead (same output, from `src/words.js`): it never ends a caption on a particle (`ng`, `sa`, `ang`, `mga`, `na`…) and never joins two script lines.
5. **Shots.** Rewrite `src/shots.js` for the script, keeping its helpers (`lugar`, `put`, `talk`, `LS`, `WS`). A new shot every 2 to 4 s, cut on caption beats; time them from the words with `LS(line)` (when script line `line` starts) and `WS(line, k)` so they follow the voice. Every `update(t)` depends only on `t` (a render can start mid-shot).
   Show every line literally: what a line names (the prop, the face, the place) is on screen when its word is said. Each doubter's quoted line gets a quick shot of that person talking (`talk(t)`) or a speech bubble (`bula`). A line spoken in a character's voice (its `voice` in `audio/lines.json` is not the narrator's) shows that character talking, matched to the voice: a `lola` line is an old woman, a `batang-lalaki` line a boy. The last shot is the striking one: the cover is grabbed from it.
6. **Stills.** `node render.mjs stills 1.5,4.2,… stills` (one or two per shot) and look at every one before rendering: faces and key props sit above the captions and inside the frame, nobody stands inside a wall, the camera is not inside a house.
7. **Render.** `node render.mjs video silent.mp4 30` (about 0.2 to 0.4 s a frame), then:
   ```bash
   ffmpeg -i silent.mp4 -i audio/mix.wav -map 0:v -map 1:a -vf scale=1080:1920:flags=lanczos -c:v libx264 -crf 17 -pix_fmt yuv420p -af "apad,loudnorm=I=-14:TP=-1.5" -c:a aac -b:a 192k -shortest <name>.mp4
   ```
   `audio/mix.wav` is the voice with any sound effects and, when the render prompt says Background music: ON, the music from `/viral-short` step 5 (`music.py`); with neither, it is a copy of `audio/vo.wav`.

## The world: `src/bayan.js` (metres, +Y up)
- `bayanStage({ oras, sentro, laki, langit })`: scene with sky, fog, sky light and the sun or moon casting shadows over `laki` m around `sentro`. `oras`: `'araw'` day, `'hapon'` dusk, `'gabi'` night (stars, moon, lamps on, warm windows), `'madaling'` dawn, `'bagyo'` storm, `'tuyo'` a hot drought day. `langit: { ... }` overrides any value of the sky preset (`SKIES` is exported; `moonDir: [x, y, z]` moves the moon).
- `barangay({ oras, seed, tindahan: 'TINDAHAN NI ALING ROSA', piko, trike: 'TODA', kulayTindahan })` → `{ group, anchors }`: a 56 m street along X centred on z = 0 (road z −3 to 3, sidewalks to ±4.3), houses on both sides (the store on the north side, z < 0), houses closing both ends, posts with wires and lamps on the south side, a parked motorcycle (`anchors.motor`), a tricycle (`anchors.traysikel`), a tree, a basketball ring, a chalk hopscotch near the store (`anchors.piko`).
  - `anchors.tindahan`: `harap` (sidewalk in front), `tindera` (behind the counter: a person there shows from the chest up through the grill), `bangko` (bench seat), `karatula`, `storeCenter`, `pinto`, `x`, `group`.
  - `anchors.bahay[]` (north row, then south row): `x`, `side` ('N' | 'S'), `harap`, `pinto`, `gate` (if fenced), `bintana[]` (`pos`: where someone inside stands to look out through that window, `center`, `floor` 0 | 1, `lit`), `group` (`group.userData.door` and `.gate[0..1]` swing open with `rotation.y`).
  - `anchors.kalye`: `bangketaN`, `bangketaS` (sidewalk z), `lapad`. `anchors.poste[]`: lamp positions.
- Pieces to build your own places: `bahay({ w, d, floors, kulay, kulay2, trim, gate, bubong: 'yero' | 'patag', bakod, bakuran, ilaw, seed })` (front faces +Z, origin at the front of the lot), `tindahan({ karatula })`, `kalye`, `poste`, `kable(a, b, sag)`, `ilaw(pos, { lakas, kulay, tutok })` (street light with a soft beam), `motor({ kulay, ilaw, plaka })` (faces +X; `userData.upuan` seat for a rider, `userData.headlight`), `traysikel({ kulay, kulay2, pangalan })`, `puno`, `halaman`, `bangko`, `kahon` (crate of bottles), `basurahan`, `ring`, `sampayan(a, b)` (clothesline), `piko()`, `glowSprite(color, size)`.
- Inside a house: `silid({ w, d, h, kulay, sahig, oras, bintana, pinto, ilaw: 'puti' | 'dilaw' })` (three walls, the front open to the camera, origin at the floor's middle, back wall at z = −d/2, a window to the outside and a door that opens: `userData.door`) and furniture: `sopa` (`userData.upuan`), `mesa`, `silya` (monobloc), `tv({ kulay, bukas })`, `bentilador` (spin `userData.elisi.rotation.z`), `ref`, `kama` (`userData.higaan`), `altar({ sindi })`, `orasan` (`userData.oras`, `userData.minuto` hands), `kalendaryo(text)`.

## The people: `src/tauhan.js`
- `tao({ ...LOOKS.tindera, pangalan })` → a person. Looks: `tindera` (duster, curlers), `tambay` (sando, towel), `lola`, `lolo`, `bata`, `batang_babae`, `dalaga`, `binata`, `nanay`, `tatay`, `rider` (helmet), `kapitan` (barong), `misteryosa`. Or build one: `balat` (maputi, kayumanggi, morena, moreno, maitim), `buhok` (maikli, kalbo, kulot, spiky, bun, curlers, mahaba, bob, pigtails), `kulayBuhok`, `damit` (tshirt, sando, polo, barong, blusa, jacket, duster, bestida) + `kulay` + `disenyo` (guhit, bulaklak, tuldok, numero), `ibaba` (shorts, pantalon, palda) + `kulayIbaba`, `edad` ('bata' | 'matanda'), `katawan` ('payat' | 'mataba'), `taas` (metres), `salamin`, `bigote`, `tuwalya`, `sombrero` ('cap' | 'helmet'), `sapatos`.
- `scene.add(p.root); p.root.position.set(x, y, z)`: the feet go there; the card turns to the camera by itself.
- In `update(t)`: `p.set({ t, pose, view, flip, mukha, hawak, alpha, lean, bob })`.
  - `pose`: `tayo`, `baywang` (hands on hips), `turo` / `turoTaas` (point), `gulat` (hands up), `takipBibig`, `bulong` (whisper), `isip` (hand on chin), `krus` (arms crossed), `dasal`, `hawakUlo`, `kaway`, `upo` (sit), `sakay` (ride), or `{ arms, legs }` angles, or a function of t. Walking: `view: 'gilid'` with `pose: lakad(phase)` (or `takbo(phase)` running); phase = distance walked / .55 * PI. `flip: -1` faces the other way.
  - `view`: `harap` (front, default), `gilid` (side profile, for walking), `likod` (back).
  - `mukha`: `mata` (normal, masaya, pikit, gulat, duda, antok, galit, x), `tingin: [x, y]` (where the eyes look, −1..1), `kilay` (> 0 worried or sad, < 0 angry), `bibig` (ngiti, tuwa, seryoso, simangot, o, ngisi, salita + `buka` 0..1, sigaw), `lingon` (−1..1 turns the face), `pawis`, `luha`, `galit` (anger mark), `pula` (0..1 red rising), `pisngi` (blush), `tilt`.
  - `hawak` (right hand): `telepono`, `walis`, `plastik`, `tasa`, `pera`, `payong`.
  - Talking: `mukha: { bibig: 'salita', buka: talk(t) }`. Seated: `root.y = seat height − p.upoTaas`.
- Ifugao and other people of long ago: looks `ifugaoLalaki`, `ifugaoBabae`, `ifugaoMatanda`, `wigan`, `bugan`, `maknongan`; or build them with `damit: 'wala'` (bare chest), `ibaba: 'bahag'` (loincloth) or `'tapis'` (woven wrap skirt), `disenyo: 'habi'` / `'habiPuti'` (woven bands), `buhok: 'bao'` (bowl cut), `yapak` (barefoot), `pudong` (headband colour), `balbas` (long beard colour). More poses: `iyak` (crying into the hands), `tanaw` (shading the eyes), `tiyan` (hands on the belly), `lamig` (hugging himself, cold), `yakap` (hug, side view), `luhod` (kneeling, side view), `upoYakap` (seated, hugging the knees), `palakpak` (clapping, a function of `t`: `POSES.palakpak(t)`). More `hawak`: `tulos` (a staff, `state.tulosAng`), `sulo` (torch), `kawayan` (bamboo tube), `prutas`, `patpat` (stick).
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

## Framing and look
- The street is narrow: between the facades z is −4.3 to 4.3. Keep cameras inside that (z −4 to 4) at street level, or above the roofs (y > 9) for top shots: anywhere else the camera is inside a house.
- Top-down at night is the signature establishing shot (lamps pooling light on the road, wires across the frame). Then street level, the store window, a window from inside a house, a room.
- At 9:16, fov 34 to 42. A person 1.6 m tall fills the frame from about 4 m away; for two people side by side stand back 4.5 to 5 m.
- Captions end at y 1000 of 1280 and a second line grows upward (to about y 875): keep faces above about y 860. Faces read best from the front or at `lingon` ±0.5; use `gilid` for walking across the frame.
- Night: `bloom` .5 to .7. Day: .3. A little depth of field (`dof: { focus: distance to the face, aperture: .003 }`) on close shots.
- **Ink outlines** (`src/ink.js`, the look of the viral 2D-people-in-a-3D-world shorts, measured in `$ROOT/references/`): every solid thing in the world gets a black line on its silhouette and sharp creases, thinner far away, fading into the fog like the thing itself; tiny things (far grass, grains) get none. People cards hide the lines behind them and keep their own drawn outline. Sprites, rain, glows and anything that doesn't write depth get no lines. `update` may return `{ ink: 0..1 }` to soften them (0 = off); `obj.userData.noInk = true` leaves one object out. Speech bubbles and marks (`bula`, `marka`) are drawn after the lines (layer `OVERLAY`), so a line never crosses them.
- More returns from `update`: `sepia` (0..1, a warm memory or flashback look), `vig` (vignette, default .32), `exposure`, `bloom`, `dof`, `ink`. A stage's `userData.env` sets its reflection strength.
- Story sense: everyday Filipino life: the store, gossip, neighbours, family, the barangay; a turn the story really has, and a last line people answer in the comments.
- Copied files: `render.mjs`, `src/anim.js`, `captions.py` and the renderer in `src/main.js` come from the zach-d-films engine (MIT, see `engine/LICENSE-zach-d-films`). `src/ink.js` is ported from the cartoon-3d-short skill's `ink.ts` (mromidev/claude-animated-shorts, MIT).
