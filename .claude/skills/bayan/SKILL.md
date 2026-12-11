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
`src/bayan.js` (the barangay), `src/tauhan.js` (the people) and `src/shots.js` (the edit: a worked 20 s example).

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
4. **Captions.** `python captions.py audio/vo.words.json` prints `CAPTIONS` and `DURATION`; paste them over the ones in `src/shots.js`. Give the ending room: `DURATION` = the last word's end + 1.5 to 2.5 s, and a fade (`FADES`) over the last 0.6 s.
5. **Shots.** Rewrite `src/shots.js` for the script, keeping its helpers (`lugar`, `put`, `talk`, `LS`, `WS`). A new shot every 2 to 4 s, cut on caption beats; time them from the words with `LS(line)` (when script line `line` starts) and `WS(line, k)` so they follow the voice. Every `update(t)` depends only on `t` (a render can start mid-shot).
6. **Stills.** `node render.mjs stills 1.5,4.2,… stills` (one or two per shot) and look at every one before rendering: faces and key props sit above the captions and inside the frame, nobody stands inside a wall, the camera is not inside a house.
7. **Render.** `node render.mjs video silent.mp4 30` (about 0.2 to 0.4 s a frame), then:
   ```bash
   ffmpeg -i silent.mp4 -i audio/vo.wav -map 0:v -map 1:a -vf scale=1080:1920:flags=lanczos -c:v libx264 -crf 17 -pix_fmt yuv420p -af "apad,loudnorm=I=-14:TP=-1.5" -c:a aac -b:a 192k -shortest <name>.mp4
   ```

## The world: `src/bayan.js` (metres, +Y up)
- `bayanStage({ oras, sentro, laki })`: scene with sky, fog, sky light and the sun or moon casting shadows over `laki` m around `sentro`. `oras`: `'araw'` day, `'hapon'` dusk, `'gabi'` night (stars, moon, lamps on, warm windows).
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
- Signs: `bula('PSST!', { laki, isip })` (speech or thought bubble sprite: set `.position`, fade with `.material.opacity`), `marka('!' | '?' | '...' | 'puso' | 'galit')`.

## Framing and look
- The street is narrow: between the facades z is −4.3 to 4.3. Keep cameras inside that (z −4 to 4) at street level, or above the roofs (y > 9) for top shots: anywhere else the camera is inside a house.
- Top-down at night is the signature establishing shot (lamps pooling light on the road, wires across the frame). Then street level, the store window, a window from inside a house, a room.
- At 9:16, fov 34 to 42. A person 1.6 m tall fills the frame from about 4 m away; for two people side by side stand back 4.5 to 5 m.
- Captions sit at y 940 to 1060 of 1280: keep faces above about y 880. Faces read best from the front or at `lingon` ±0.5; use `gilid` for walking across the frame.
- Night: `bloom` .5 to .7. Day: .3. A little depth of field (`dof: { focus: distance to the face, aperture: .003 }`) on close shots.
- Story sense: everyday Filipino life: the store, gossip, neighbours, family, the barangay; a turn the story really has, and a last line people answer in the comments.
- Copied files: `render.mjs`, `src/anim.js`, `captions.py` and the renderer in `src/main.js` come from the zach-d-films engine (MIT, see `engine/LICENSE-zach-d-films`).
