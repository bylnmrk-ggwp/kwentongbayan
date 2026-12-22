---
name: pinta
description: Makes a 9:16 reel of painted pictures that move, like a dark, epic storybook - each shot a painting (painted on this PC by a free local model) whose people, animals, water and fire really move (brought to life by a free local video model), that the camera glides through in depth, with glowing light, embers, dust, mist and smoke, lightning, and one painting turning into the next. Use for the "pinta" style of the Kwentong Bayan studio, or when asked for a painted, cinematic legend (gods, mountains, volcanoes, the sea and the sky, myths of long ago).
---

# /pinta: painted pictures that move

```
┌──────────────────────┐
│   ☁ ☁   ✦    ☁       │  a painting per beat, painted on this PC (paint.py); its people, fire and smoke really move (buhay.py)
│      ▲ ~smoke~       │  the camera glides through it in depth (near things move against far ones)
│     ▲▲▲  ✺ glow      │  light, embers, dust, mist, smoke and lightning move over it
│   ▲▲▲▲▲▲  · ·  ·     │  one painting burns or melts into the next
│     big caption      │  big white captions with a black outline, popping in
└──────────────────────┘
```

The owner asked for this look on 2026-12-17 from a "shoot plan" of the legend of Kanlaon (dark, painterly pictures of a
god, an altar and a volcano). The pictures are painted on this PC by **DreamShaper XL Turbo** (openrail++: free, and
what it paints may be used commercially; its licence forbids harmful uses), about 8 s each, with a depth map from
**Depth Anything V2 Small** (Apache-2.0), so nothing is paid for and no picture comes from anywhere else. Its people,
animals, water and fire then really move: **Wan 2.2 TI2V 5B** (Apache-2.0) turns each painting into a short clip that
starts from it (the owner asked the same day: "bakit hindi gumagalaw ang mga tao", and chose real movement even if a
reel takes longer). The engine is
three.js, with the renderer, captions and timeline of the bayan engine (`render.mjs`, `captions.py`, `captions_tl.py`
and `tl_timing.py` are its files; MIT, see `engine/LICENSE-zach-d-films`).

## Paths (Git Bash on Windows)
```bash
ROOT=<the project folder>; PINTA="$ROOT/.claude/skills/pinta"; KIT="$ROOT/claude-animation-skills/kit"
PY="$KIT/.venv/Scripts/python.exe"; export NODE_PATH="$KIT/node_modules"
PINTA_PY="$(cygpath -u "$LOCALAPPDATA")/KwentongBayan/pinta/.venv/Scripts/python.exe"
CH="C:/Program Files/Google/Chrome/Application/chrome.exe"; [ -f "$CH" ] && export CHROME="$CH"
[ -x "$PINTA_PY" ] || powershell -NoProfile -ExecutionPolicy Bypass -File "$(cygpath -w "$PINTA/install.ps1")"   # once per PC, about an hour
```

## Steps
**16:9 (YouTube):** when the reel is for YouTube, turn the folder with `pahiga.mjs` right after step 1 and follow `/viral-short`'s "16:9 (YouTube)" section; the numbers below are for 9:16.

1. **Reel folder.** `cp -R "$PINTA/engine" "$ROOT/reels/<slug>"`, then link the packages:
   `powershell -NoProfile -Command "New-Item -ItemType Junction -Path '$(cygpath -w "$ROOT/reels/<slug>/node_modules")' -Target '$(cygpath -w "$KIT/node_modules")'"`.
2. **Pictures, and their movement, before the voice.** Write `pinta.json` (the engine's is the Kanlaon example; replace it) and paint:
   `"$PINTA_PY" "$PINTA/paint.py" pinta.json` writes `pics/<name>.png` (768 x 1344; 1344 x 768 in a 16:9 folder, and its clips 832 x 480) and `pics/<name>.depth.png`.
   Paint before recording: the Tagalog voice holds about 6 GB of the graphics card for 10 minutes after its last line,
   and paint.py waits for it (up to 15 minutes) before it paints slowly in parts.
   - One picture per beat of the story: 6 to 9 for a 30 to 45 s reel (a new picture every 3 to 5 s; a picture may
     carry two shots with different moves), more for a longer one. Name them in lowercase (`kamay`, `bulkan-ngayon`).
   - `istilo` is the look of the whole reel, added to every prompt; `iwas` what no picture may have. For a dark, epic
     legend: `"dark epic fantasy oil painting, visible brush strokes, painterly illustration, cinematic dramatic
     lighting, muted earthy tones"` with `iwas` `"photo, photorealistic, modern clothes, buildings, cars, cartoon, anime,
     3d render"`. For a gentle tale: `"warm storybook oil painting, soft golden light, painterly illustration"`.
   - A prompt says, in English, what is in the picture: who (with the same words for the same person in every
     picture: `"an old Visayan woman with white hair in a bun and a faded red baro"`), what they do, where, the light and
     the time of day, and the framing (`"close-up of"`, `"full body"`, `"wide view of"`, `"seen from behind"`). The
     model reads only about 75 words of prompt and istilo together (the rest is cut): keep a prompt under about 45 words.
     Filipino things it knows: `bahay kubo`, `salakot`, `bahag` (say "woven loincloth"), `baro't saya`, `carabao`,
     `rice terraces`, `nipa palm`, `banca`, `bamboo`, a named volcano or place.
   - The model doesn't remember a face from one picture to the next: show a recurring person from behind, far, in
     silhouette or by their hands, and their face close up only once, or describe them identically and pick seeds
     that agree. Never ask for text, signs or letters (it can't write).
   - Look at every picture before going on: tile them with
     `ffmpeg -i pics/a.png -i pics/b.png … -filter_complex "[0]scale=384:672[a];[1]scale=384:672[b];…;[a][b]…hstack=N" sheet_pics.jpg`.
     Paint a bad one again with a new `seed` (bad hands or faces, extra limbs, letters, the wrong thing). For the
     picture points the shots use (a glow on a crater, embers from a fire), draw a 10 x 10 grid over it:
     `ffmpeg -i pics/a.png -vf "scale=384:672,drawgrid=w=38.4:h=67.2:t=1:c=white@0.5" grid_a.jpg` (each cell is 0.1).
   **Bring them to life, also before the voice.** Every picture with a person, an animal, or something that should
   move (water, fire, lava, smoke, cloth, hair, leaves) gets `"kilos"` in `pinta.json`: one plain English sentence of
   what moves and how, slowly, ending in `static camera` (the engine moves the camera): `"he slowly raises both arms to
   the sky, his long hair and loincloth blowing in the wind, dust swirling at his feet, static camera"`, `"she turns her
   head toward the volcano and her eyes widen, static camera"`, `"lava flows down the slopes and smoke billows from the
   crater, static camera"`. One clear action per clip: big actions (running, fighting, a hand close up doing something
   fine) warp. `"segundo"` (1 to 5, 3.4 by default) is how long the clip runs: as long as the shot that shows it (or play
   it slower with `rate`). Then `"$PINTA_PY" "$PINTA/buhay.py" pinta.json` (in the background, with the 2-hour timeout:
   about 3 minutes to start, then about 6 minutes a 3.4 s clip, longer for a longer one, so keep to about 15 moving
   pictures a reel; if it is stopped, run it again: it carries on with the clips not made yet). It writes `pics/<name>/0000.jpg …` and `pics/<name>.kilos.json`; a clip is made again only when its
   movement, seed, length or painting changes. Look at each clip's first, middle and last frames
   (`ffmpeg -i pics/a/0000.jpg -i pics/a/0040.jpg -i pics/a/0080.jpg -filter_complex "[0][1][2]hstack=3" clip_a.jpg`):
   a face, hand or body that melts or a person who turns into someone else gets a new `seed` or a simpler movement, or
   no `kilos` (it stays a still painting).
3. **Voice.** As `/viral-short` step 4 says (`voicebox_tts.py` writes `audio/vo_voicebox.wav` and `audio/lines.json`; convert to `audio/vo.wav`).
4. **Timing.** From the reel folder: `"$PY" tl_timing.py` (Tagalog and English). It writes `audio/vo.words.json` and `src/words.js`.
5. **Captions.** `python captions.py audio/vo.words.json` (English) or `PYTHONUTF8=1 python captions_tl.py` (Tagalog)
   prints `CAPTIONS` and `DURATION`; paste them over the ones in `src/shots.js`. Keep that `DURATION` (the last word's
   end + 0.5 s) and no fade at the end.
6. **Shots.** Rewrite `SH` in `src/shots.js` for the script (the worked example shows every tool). A new view every
   2 to 4 s, cut on caption beats and timed from the words with `LS(line)` and `WS(line, k)`. Every shot moves from its
   first frame and has something alive on it. Show every line literally: what a line names is on screen when it is
   said. The last shot is the striking one: the cover is grabbed from it. `update` depends only on time.
7. **Stills.** `node render.mjs stills 1.5,4.2,… stills` (one or two per shot) and look at each: the subject is above
   the captions and inside the frame, glows and embers sit where they should on the painting.
8. **Render.** `node render.mjs video silent.mp4 30` (about 0.45 s a frame: a 35 s reel takes about 8 minutes), then:
   ```bash
   ffmpeg -i silent.mp4 -i audio/mix.wav -map 0:v -map 1:a -vf scale=1080:1920:flags=lanczos -c:v libx264 -crf 17 -pix_fmt yuv420p -af "apad,loudnorm=I=-14:TP=-1.5" -c:a aac -b:a 192k -shortest <name>.mp4
   ```
   `audio/mix.wav` is the voice with the music from `/viral-short` step 5 when it is ON (a legend of gods and fire
   suits `kaba`), else a copy of `audio/vo.wav`.

## The edit: `src/shots.js`
`SH` is a list of `[start, build, options]`; each shot runs until the next starts. `options.in` opens a shot with
`'fade'` (the last shot melts into it, 0.5 s), `'white'` (a flash, for a reveal or a curse) or `'black'`; `inLen` sets
how long. Cut (no `in`) on a hard beat.

**`painting(name, { galaw, layers, rate, from, bright, tint, bloom, vig, sat, exposure })`** (`src/pinta.js`): the painting
fills the frame and the camera moves through it. Picture points are `[x, y]` from its top left, 0..1. A picture with a
`kilos` plays its clip from the shot's start (`rate` .5 plays it at half speed; past its end it holds the last frame);
`from: 2.3` starts it 2.3 s in, so a shot that shows the same picture again carries on the movement the last one showed
(`from` past the clip's end holds its last frame: arms still raised).
The clip's depth is its painting's, so on a moving picture keep `parallax` and `dolly` small (under .01 and .05) and
move the camera with `zoom`, `look` and `roll`.
- `galaw`, the camera (`src/galaw.js` has the exact rules): `zoom` (1 fills the frame), `look` (the picture point at
  the frame's centre), `parallax` `[x, y]` (near things slide against far ones: .01 to .04, a camera moving sideways),
  `dolly` (a push in through the depth, .05 to .2; negative pulls out), `focus` (the depth that stays still, 0 far .. 1
  near), `roll` (degrees), `shake` (.004 a tremor, .015 an earthquake). Each is a constant, `[from, to]` across the
  shot at a steady pace, keyframes `[[t, value], …]` in shot seconds, or a function of the shot's time; for `look` and
  `parallax` a constant is `[x, y]` and from/to is `[[x0, y0], [x1, y1]]`. The camera never shows past the edge: it
  zooms in just enough for the parallax, dolly and roll, and a look near an edge stops where the picture ends.
  Good moves: a slow push (`zoom: [1.05, 1.2]`), a push through depth (`dolly: [0, .15]`), a sideways glide past a
  figure (`parallax: [[-.025, 0], [.025, 0]]` with `zoom: 1.12`), a tilt up a mountain (`look: [[.5, .7], [.5, .4]]`),
  a pull out for a reveal (`zoom: [1.5, 1.05]`). About .1 to .2 of zoom per 3 s; faster reads as a jolt.
- Two names turn one painting into the other: `painting(['tao', 'bundok'], { change: { from, to, way, edge } })`
  (shot seconds; `way`: `'noise'` everywhere at once, `'up'` from the bottom up, `'down'`, `'out'` from the middle;
  `edge`: the colour of the burning edge, e.g. `'#ff8a30'` fire, `'#9fd8ff'` water or spirit). Paint both pictures
  with the same framing words so the change reads as one thing becoming another (a man into a mountain, a seed into a
  tree, an altar splitting).
- `bright` (a value over the shot, 1 as painted: dim for night, or light coming up), `tint` (`[r, g, b]`), and what
  main.js uses: `bloom` (glow around bright parts, .35 default; .6 to .9 with lava or magic), `vig` (vignette, .4),
  `sat` (colour, 1), `exposure`.

**`layers`**, drawn over the painting in order; each sits on the painting (it follows the camera's move and the
picture's depth at its point):
- `glow({ at, size, color, strength, pulse })`: light on the painting (magic between hands, lava, a fire, the sun).
  `size` in frame heights; `strength` a value over the shot (past 1 it blooms); `pulse` how much it flickers (.1 a
  candle, .3 a fire). `at` may move (from/to or keyframes).
- `particles(kind, { count, colors, strength, speed, size, from, spread, rise })`: `'dust'` (motes in the light, the
  whole frame), `'embers'` (rising from `from` over `spread` frame heights, up to `rise`), `'sparkles'` (twinkling round
  `from`: magic, a blessing), `'fireflies'`, `'ash'` (falling grey flakes), `'rain'` (slanting streaks).
- `mist({ kind, color, strength, speed, h, at, width })`: `'low'` ground fog up to `h` of the frame, `'all'` a haze,
  `'plume'` smoke rising from the picture point `at` (`width` at its foot, up to `h`).
- `flash({ times, color, strength })`: lightning, the whole frame flashing twice at each shot time in `times`.
- An `update` may also return `ui(g, W, H, t)` to draw in 2D over the picture and under the captions (a title, a map line).

## Framing and look
- Captions sit at about 0.7 to 0.78 of the frame's height (16:9: 0.85 to 0.93, so 0.8 in place of 0.65): keep faces and the key thing above about 0.65, and pick a
  `look` that puts them there (a look below the picture's middle raises its subject in the frame).
- People move: every shot of a person or a creature uses a picture with a `kilos`, so the owner sees them act, not
  a still painting with the camera moving over it.
- Each shot moves one or two ways at once (a push plus a little parallax), never all of them; a still painting with a
  move and a living layer reads as animation, a fast or jerky move reads as a slideshow.
- Hit the beats: a white flash and a `shake` on a curse, a blow or a reveal; a `change` across the line that says
  something becomes something else; embers and a pulsing glow for fire; a `fade` between quiet beats, a cut on loud ones.
- The hook's picture is the strangest moment of the story, already moving at frame 0 (and not the ending: the
  surprise is revealed on its word).
- Story sense: legends, gods and myths of long ago, told with weight: where the story is from (region, people), and
  when versions differ, say so.

## Checks
The camera math and which pictures get painted and brought to life have tests: `node --test "$PINTA/test"`,
`python "$PINTA/test/test_paint.py"` and `python "$PINTA/test/test_buhay.py"` (none needs the graphics card). Run them
after changing `galaw.js`, `paint.py` or `buhay.py`.
