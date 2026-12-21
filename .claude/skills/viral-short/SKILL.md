---
name: viral-short
description: Makes a finished, narrated vertical short (9:16, 30 to 40 s) from a topic or a niche - a hook-first script, a voiceover in the user's own cloned voice from Voicebox, captions timed word by word, an animated explainer (2D stick-figure, 3D cartoon, a 3D barangay with 2D people, or painted pictures that move) and a post kit (titles, caption, hashtags). Use when the user runs /viral-short or asks for a viral short, reel or TikTok with a voiceover.
---

# /viral-short

```
topic ─▶ hook + script ─▶ Voicebox voiceover ─▶ word timings ─▶ animated shots ─▶ mp4 + post.md
         (you write)      (voicebox_tts.py)     (engine align)  (stick-figure / zach-d-films / bayan / pinta)
```

This skill drives two engines from `claude-animation-skills`, and the channel's own `bayan` and `pinta` engines (`$ROOT/.claude/skills/bayan`, `$ROOT/.claude/skills/pinta`), and swaps their voice for Voicebox. The engines' own `SKILL.md` files are the authority on shots, stills and rendering: read the one you pick and follow it, with the paths and voice below.

## Paths (Git Bash on Windows; run once per session)
This skill's folder is the "Base directory" Claude Code shows when it loads it.
```bash
VS="<base directory of this skill>"                        # .../.claude/skills/viral-short
ROOT=$(cd "$VS/../../.." && pwd)                            # the project folder
ANIM="$ROOT/claude-animation-skills"; KIT="$ANIM/kit"
PY="$KIT/.venv/Scripts/python.exe"; [ -x "$PY" ] || PY="$KIT/.venv/bin/python"
export NODE_PATH="$KIT/node_modules"
CH="C:/Program Files/Google/Chrome/Application/chrome.exe"; [ -f "$CH" ] && export CHROME="$CH"
MPY="$LOCALAPPDATA/KwentongBayan/musika/ACE-Step-1.5/.venv/Scripts/python.exe"   # a Drama's music maker (install-musika.ps1)
[ -x "$PY" ] && [ -d "$KIT/models" ] && [ -d "$KIT/node_modules/playwright" ] || echo "not set up: run  powershell -ExecutionPolicy Bypass -File \"$ROOT/setup.ps1\""
```
Use these instead of the engines' own "First use" blocks (those assume macOS: `python3`, `ln -s`). Python is `python`, not `python3`. Reels go in `$ROOT/reels/<slug>`.

## Steps

### 1. Voice
`"$PY" "$VS/voicebox_tts.py" --list` shows the voices. Use the voice the user named, else `$VOICEBOX_VOICE`, else ask once (their cloned profile first; presets like `kokoro:am_michael` work with no cloning). If Voicebox isn't reachable, tell the user to open the app, and offer the engines' free Kokoro voice instead.

### 2. Topic and engine
- Given a niche instead of a topic: propose 5 topics, ranked by curiosity gap and by how easily they can be drawn, and let the user pick.
- **`stick-figure`** (default): 2D cartoon world, fast to render. Good for history, psychology, "why do people…", everyday mysteries.
- **`zach-d-films`**: 3D cartoon with slow-motion impacts. Good for physical "could X stop Y" or "what happens if" topics. Renders are slower.
- **`bayan`**: a 3D Filipino barangay of today (street, houses with grilled windows, sari-sari store, posts and wires, motorcycles, tricycles, rooms) acted by 2D cartoon people. Good for everyday stories: neighbours, gossip, family, the store, barangay life, a folk belief happening on a street today.
- **`pinta`**: painted pictures that move, like a dark, epic storybook: each shot a painting made on this PC whose people, fire and smoke really move, that the camera glides through in depth, with glowing light, embers, mist and smoke, and one painting turning into the next. Good for solemn legends of gods, mountains, volcanoes, the sea and the sky, and myths of long ago.
- Topics that fit the props an engine already has (stick-figure: sea, ships, deck, barrels, cannon; zach-d-films: people, armour, guns, swords, arrows, stands) need the least new drawing code.

### 3. Script (the part that makes it travel)
Draft it, check it against every rule, then show the user the hook options and the script. Wait for their OK unless they asked you to run straight through.
These rules come from viral story shorts measured frame by frame (`$ROOT/references/README.md`).
- **Hook = sentence 1**, 10 words or fewer and spoken inside 2 s. The strongest: someone does something that sounds foolish or impossible, with the surprising words saved for the end of the line ("Ibinenta niya ang kalabaw niya… para sa isang sirang radyo."). Also: a common belief flipped, high stakes, a startling number. Write 3 hooks, use the strongest, and show the other two.
- No greeting, no "in this video", no setup before the hook. Frame 1 is already in motion.
- **A story** (most reels): hook → who and where in 1 or 2 short lines (a name, a place, a small exact number) → the doubters, quoted: 2 to 4 short lines in a row ("Nababaliw ka na ba?" "Sayang lang 'yan!") → it gets worse, in threes ("Isang araw. Isang buwan. Isang buong taon.") → the turn on "Kasi…" ("You see," in English): the real reason in 1 or 2 sentences, through something everyone knows (a rice cooker, a jeepney that fills up), the result first and then the reason → the payoff, which throws the doubters' words back at them or twists the hook.
  Quote only the doubt, mockery or warning the story really has (in a legend: the village that laughs, the elder who warns). A true story never gets an invented event.
- **Voices (Tagalog).** A line a character says sits on its own line, starting with their voice tag: `[lolo]`, `[lola]`, `[batang-lalaki]`, `[batang-babae]`, `[babae]` (a woman), `[ginoo]` (a man), or a `-2` of each for a second character of the same kind (`[lola-2]`): `"[lola] Sino ’yan? Anong oras na, ah!"`. Give each character line an acting note in English after a bar, as ElevenLabs' characters act their lines: `"[lola|scared, trembling, whispering] Sino ’yan? Anong oras na, ah!"`; the PC's voice acts it that way (VoxCPM2's Controllable Cloning, through the voice server's `instructions`), in a take of its own. English notes are followed; Tagalog ones barely (tried 2026-12-21). The narrator's lines have no tag. The tag and its note are never read aloud or captioned. A real person says only words a source shows they said.
- **Five more shapes that travel on Pinoy pages** (measured 2026-12-16, 12-18 and 12-19, `$ROOT/references/bayan-assets/STUDY.md`; take the shape, never the story):
  - *Folk horror, told low and slow* (a 25-minute serial with a 425K-view teaser): very short sentences and fragments ("Mahabang biyahe, mga bukid, palayan."), time jumps as lines of their own ("Lumipas ang mga araw."), escalation by the hour ("Hapon pa nang mawala siya. Gabi na, wala pa rin siya."), a beat of silence before the reveal (end the line before it with "…"), the reveal said plainly.
  - *The strange act and the doubter* (14M views): hook = the strange act ("Nagpakawala si Mang Pedro ng daan-daang isda… sa palayan niya."), the doubter's line at once, "Pero, may plano si …", the method in plain steps, the name of it, and the doubter's own punchline as the last line ("Ha? Puwede pala 'yon!").
  - *First person, a rule or a stake* (4.2M and 1M views): the narrator is "ako"; the hook states an absurd rule of their world or a stake with a number ("Sa lugar namin, bawal pumalakpak." "Limang segundo na lang ang natitira sa akin."), the rule's warning, one night it happens, the sound or sign repeated in threes, and a cliffhanger last line on the moment before the reveal (a door opening) for a series.
  - *Ako, the small thing and the name of it* (the talking-cartoon reel the owner asked to copy on 2026-12-18, 2M views; the bayan look `kinang` and the narrator `voxcpm:kuwentista` were made for it): the narrator is "ako", one of the people on screen, telling a friend what just happened. The hook is a big reaction to a small thing ("Bigla akong sinigawan ng asawa ko… dahil lang sa isang basang tuwalya."), then what "ako" thought ("Akala ko, maarte lang siya."), "ako"'s own small reactions as lines of their own ("Grabe." "Simpleng bagay lang, 'di ba?"), the details "ako" then noticed in threes, the moment "ako" remembers what they did, the name of the thing in one line ("Sa sikolohiya, tinatawag itong…") shown through one everyday picture (a glass that fills drop by drop and spills), and a last word to the viewer as "ikaw": what not to say and what to ask instead. Spoken sentences of 3 to 10 words, everyday words; in a pure Tagalog reel, Tagalog for every one of them.
  - *Drama: a sad story told by "ako", like a letter* (the owner asked on 2026-12-19 for this voice-over, from a 733K-view TikTok story reel, and chose the radio "letter" style the same day; the website's Uri **Drama**): "ako" is the one it happened to, telling the listener ("Kabayan") what happened, in the order it happened. The hook asks the viewer whether it has happened to them ("Naranasan mo na bang …?") and "ako" answers at once ("Ako, oo."); who and where in 2 lines with an exact year, an age and a real place in the Philippines; the small signs, each one the other person's own words on a voiced line; what "ako" gave up, with its cost as a number; the day it happens, told plainly, with one short beat where it breaks ("Gumuho ang mundo ko."); the hurt said plainly by the other person; at each turn "ako" speaks to the listener ("Pero Kabayan, …" or "At dahil dito, Kabayan, …"), 2 or 3 times and never on the hook; "ako" keeps quiet; what "ako" said is quoted inside the narrator's own line with a tag ("Kumusta na kayo? tanong ko pa sa kanya."); a time jump on its own line ("Kinaumagahan, …"); one quiet act that brings back a thing from early on; the line before the ending ends with "…" (the voice holds a beat there); 2 or 3 quiet last lines, the last a sting that ties back to the hook. Sentences of 5 to 12 words with a short beat of 2 to 4 only where the story turns, no lesson said aloud, no happy fix. It reads at about 2.1 words a second with its long rests, so it takes fewer words (the script prompt gives them).
- **An explainer** (no story): hook → the common belief → a turn on "But" → examples that build → one sentence that shows the mechanism → payoff.
- Re-hook at the midpoint ("But here's the strange part…").
- One idea per sentence, 15 words or fewer (3 to 10 read best in Tagalog), concrete nouns and numbers that can be drawn.
- **85 to 110 words** (30 to 40 s at speed 1.1); a Tagalog everyday story, read at the quick pace below (about 3.3 words a second), takes **100 to 125 words** (the script prompt gives the count for other lengths), and a scary Tagalog story, read with the slow pauses at about 2.9 words a second, takes fewer: **90 to 110** for a short one (the prompt gives them for the other lengths).
- **The last line ends the video.** Keep it short: the callback, the twist, or a one-line aral or question that leads back into the hook. The payoff answers the hook in plain words.
- Check every claim with a web search and hedge theories ("scientists think"). Leave out what is weakly sourced. Never write a hook the video doesn't pay off.

### 4. Reel folder and voiceover
- stick-figure: `cp -r "$ANIM/skills/stick-figure/engine/template" "$ROOT/reels/<slug>"`, then `rm -f audio/*` in it (that includes `words_ref.json`: a new script needs new timing).
- zach-d-films: `cp -R "$ANIM/skills/zach-d-films/engine" "$ROOT/reels/<slug>"`, then link the packages (a junction needs no admin rights):
  `powershell -NoProfile -Command "New-Item -ItemType Junction -Path '$(cygpath -w "$ROOT/reels/<slug>/node_modules")' -Target '$(cygpath -w "$KIT/node_modules")'"`.
- bayan: `cp -R "$ROOT/.claude/skills/bayan/engine" "$ROOT/reels/<slug>"`, then link the packages the same way.
- pinta: `cp -R "$ROOT/.claude/skills/pinta/engine" "$ROOT/reels/<slug>"`, link the packages the same way, then paint the pictures and bring them to life (`/pinta` step 2, about an hour) before recording the voice: the voice holds the graphics card for 10 minutes after its last line.
- A **Drama** (music ON): make its music now, before the voice, for the same reason: `"$MPY" "$VS/musika.py" <mood> <seconds> audio/musika.wav` (ACE-Step 1.5 on this PC writes a real-sounding instrumental: piano, guitar, strings, soft drums; about a minute). <seconds> is the longest the take may run plus 15 (the render prompt's Background music line gives the number). If `$MPY` is missing (run `install-musika.ps1` once) or it fails, go on without it: step 5 then uses `music.py`'s own music.
- Write `script.json` (a list of sentences; add `captions.json` for swaps such as `{"twenty five": "25"}`).
- From the reel folder: `"$PY" "$VS/voicebox_tts.py" "<voice>"` (the narrator; tagged lines get their character's voice from `voice/voices`, and the narrator reads several lines per take so it flows with its own pauses and breaths) (also `--hinto`, `--speed`, and `--instructions "fast, curious, punchy"` for Qwen voices) writes `audio/vo_voicebox.wav`. Then `ffmpeg -v error -y -i audio/vo_voicebox.wav -ac 1 -ar 44100 audio/vo.wav`. With `ELEVENLABS_API_KEY` set (worker/.env), a Tagalog reel's grown-up characters are read by ElevenLabs' default voices instead (the narrator, `[lola]`, `[babae]` and the children stay on the PC), and `audio/lines.json` says which voice read each line (`elevenlabs:lolo`, `voxcpm:kuwentista`, …): to re-read one line, run `voicebox_tts.py` on a one-line `script.json` so the same voice reads it, never the PC's voice server directly.
- **Acted lines.** When a character line has an acting note, run `"$ROOT/voice/.venv/Scripts/python.exe" "$ROOT/voice/check_acted.py"` in the reel folder after the voiceover: Whisper hears each acted line the PC read, and the tool lists any that blurred a word (crying and whispering do, now and then) and exits 1. Read each listed line again (`voicebox_tts.py` on a one-line `script.json` holding that tagged line, the same flags) and put it in the take in place of the blurred one, the rest of the take untouched, so ElevenLabs' lines are not paid for twice; then run the check again. After 3 tries for a line, keep its clearest take.
- **Pace (Tagalog narrator).** Run it `--hinto mabilis --speed 1.15`: the quicker, tighter delivery (0.18 to 0.32 s between sentences, about 3.3 words a second) the owner chose on 2026-12-18 for every everyday story. The one exception is a scary story told for dread (horror, aswang, multo and the like): it keeps `--hinto kuwento --speed 1.1`, the slow pauses (0.4 to 0.7 s) the owner chose from horror narrators on 2026-12-16, and its script has the smaller word count the script prompt gives it. A **Drama** has its own: `--hinto drama --speed 0.95` (0.9 s between sentences, about 1.3 s before a time jump, 1.6 s after the line that ends with "…"; measured from the radio drama the owner chose on 2026-12-19: 2.35 words a second overall, 0.9 s median rest). If its words at that pace would run past the reel's seconds window (a scary script written with the everyday count), voice it at the quick pace instead. English keeps the default.
- If the take is over 40 s, cut words from the script. Don't push the speed past 1.2, including after any atempo.

### 5. Animate and render
Read the engine's `SKILL.md` (`$ANIM/skills/<engine>/SKILL.md`; for bayan and pinta `$ROOT/.claude/skills/<engine>/SKILL.md`) and follow it from its timing step to the render, with `audio/vo.wav` as the voice:
- stick-figure: `"$PY" "$ANIM/skills/stick-figure/engine/tools/align.py" audio/vo.wav` for word times, then shots, stills, sound, and `bash "$ANIM/skills/stick-figure/engine/make.sh" "$ROOT/reels/<slug>"` (no voice argument: it keeps `audio/vo.wav`).
- zach-d-films: `"$PY" "$KIT/words.py" audio/vo.wav script.json`, then `python captions.py audio/vo.words.json`, shots, stills, `node render.mjs …` and the ffmpeg mux it gives.
- bayan: `"$PY" tl_timing.py` (Tagalog and English), then `python captions.py audio/vo.words.json`, shots, stills, `node render.mjs …` and the ffmpeg mux it gives.
- pinta: the same as bayan, with the pictures already painted and brought to life.
Always look at the stills before a full render.
- **Background music** (the render prompt's "Background music" line; on unless it says OFF). It is always the channel's own, from `music.py` (a Drama's made by `musika.py` in step 4), never a song or a recording from anywhere else. Leave out the engine's own music bed (stick-figure's `audio.py`: keep its sound effects, write no score). With music ON, once the voice and its effects are in `audio/mix.wav` (bayan without effects: `cp audio/vo.wav audio/mix.wav`), run `"$PY" "$VS/music.py" <mood> audio/mix.wav audio/mix.wav` before the final mux, and mux `audio/mix.wav`; for stick-figure put that call at the end of `audio.py`, since `make.sh` muxes right after it. Moods: `pamilya` (a sad family story: piano and strings), `pag-ibig` (a sad story of a couple, sweethearts or husband and wife: guitar), `kaba` (fear, suspense), `pag-asa` (hope, a happy ending). It sits 14 dB under the voice and dips to 20 dB under it while someone speaks. A **Drama** adds `--drama` and its music from step 4, `--track audio/musika.wav`: 6 dB under the voice, dipping only 1 dB under the words, the song's own swells evened out so it is heard from the hook to the end, as in the reels the owner sent ("may background music talaga", 2026-12-19). Without `audio/musika.wav`, `--drama` alone puts `music.py`'s own music there at that level; say so in `post.md`. With music OFF there is no music at all.
- **The ending:** the picture stops 0.5 s after the last word (the engine's `DURATION` or `DUR` = the voice's end + 0.5), with no hold, fade to black, end card or goodbye, so a replay runs straight into the hook. This holds even when the engine's guide, or a reel you copied files from, holds longer. Make the last shot a striking one: the cover is grabbed from it.

### 6. Check
- `"$PY" "$VS/suri_video.py" <mp4> --out "$ROOT/reels/<slug>"` (any engine; standard library and ffmpeg only). It writes `audit_sheet.jpg` (up to 16 frames, each with its time and percent, the red frame is the safe area) and `audit.json`, checks the picture and sound (size, audio, black or frozen picture, loudness and true peak, how the voice starts and ends) and prints one line each, `MALI` first, then `BABALA`:
  ```
  MALI   black: black picture t 0.00-0.30 touches the start or the end
  BABALA loudness: integrated -16.5 LUFS, outside -16 to -12
  suri_video: 1 MALI, 1 BABALA (audit_sheet.jpg, audit.json in ...)
  ```
  It exits 1 on any `MALI`. Exit 2 means the tool failed, not the reel (`suri_video: error: ...`): read the message; when check lines were printed above it, only the sheet failed and they still count (they are in `audit.json` too); if it cannot be fixed, go on without the audit and say so in `post.md`. A planned dip to black in the middle of the reel is only a `BABALA`; with music under the voice the start and end of the voice are not judged.
- Look at `audit_sheet.jpg` with this list: the hook's subject is in the first frame; faces, props and captions are inside the red frame and above the captions; nobody floats, is cut, doubled or inside a wall; no picture is broken or blank; the last frame is a striking picture.
- Fix every `MALI` and whatever the list finds, and run `suri_video.py` again; stop after the 3rd re-audit (3 fix rounds at most). A sound or size `MALI` (true peak, no audio, the picture size) or a length mismatch is fixed by a re-mux only: run the engine's own ffmpeg line again on `silent.mp4` (stick-figure's is at the end of `make.sh`), with a lower `TP` (`loudnorm=I=-14:TP=-2.5`, or `alimiter=limit=0.8` before it) for a true peak. Render again only for a picture `MALI` (black at the start or the end) or something clearly broken in the sheet. A `BABALA` is fixed only when the sheet shows something wrong. Stop the rounds early when the time left (the render prompt's "Time:" line gives the whole job's) is less than the next fix needs plus about 15 minutes: a re-mux needs only those 15 minutes; a re-render as long as the first render took (note the clock before and after it, or take its frames times the seconds a frame its log showed), and for pinta also about 6 minutes for each clip brought to life again. What is still `MALI` when the rounds stop goes in `post.md` under "Hindi naayos" with its time, and the reel still ships.
- `ffprobe -v error -show_entries format=duration -of csv=p=0 <mp4>` is 30 to 45 s, and the captions match the voice.
- The video ends 0.3 to 0.7 s after the last word, on a picture (not black).

### 7. Post kit and handover
Write `$ROOT/reels/<slug>/post.md`:
- 3 titles, 60 characters or fewer, that restate the hook's curiosity gap without giving the answer away.
- A caption: 1 to 2 lines that end in a question people will want to answer in the comments.
- 3 to 5 hashtags: specific to the topic, plus one broad one.
- A cover frame: the time in seconds of the most striking still, and the 2 to 4 words to put on it. Pick a moment with no caption on screen (the thumbnail's title covers the caption band): after the last caption ends, 0.3 to 0.45 s after the last word.
- "Hindi naayos": what `suri_video.py` (or, for bayan, `node render.mjs suri`) still reported as `MALI`, or what the list in step 6 still found wrong, when the rounds stopped, each with its time; and a check that failed (exit 2), but not bayan's "no people found" on a reel that has no people. Leave the section out when nothing is left.
- **Kanta (idagdag sa app pagpo-post)**: only when the render prompt has a "Song:" line; write it as that line gives it.

Hand over the mp4 path, `audit_sheet.jpg`, `post.md` and the duration.

## Channel: Kwentong Bayan
The default channel is **Kwentong Bayan**: Filipino stories and culture for YouTube Shorts and Facebook Reels.
- Topics: alamat (origin legends), mito, pabula, and folk creatures (aswang, kapre, tikbalang, diwata, engkanto, the bakunawa), plus customs and history, and true stories of Filipinos: above all an underdog who looked foolish and turned out right (an inventor, a doctor, a teacher, a hero), fact-checked, and preferably one that isn't already a popular short. Say where a story comes from (region, people), and when versions differ, say so ("sa isang bersyon…").
- In the `bayan` style the stories are of barangay life today: your own story with new characters (the store owner, the neighbour who sees everything, the tricycle driver, the new family on the street), or a folk belief that plays out on a street today. It still needs a real turn and a lesson or question at the end. Don't present an invented story as a real event.
- Narration is **Taglish**, voiced through Voicebox. Voicebox has no Filipino engine yet, so Tagalog words come out accented: keep the Tagalog sentences short and common, and put names in `captions.json` if the captions misspell them. The word-timing model is English-only: check the captions on the Tagalog lines in the stills.
- Story shape: step 3's story, with the hook on the strangest moment of the tale. The last line is the payoff itself, or a one-line "aral" (lesson) or question right after it that leads back to the hook.
- Brand art is in `$ROOT/brand/`: the logo, the profile icon, the reel background, the YouTube banner and the Facebook cover (`brand.html` draws them, and `node render.js` re-saves them). Use the same palette in new props: night indigo, moon cream, gold `#ecbd52`, weave red `#93302a`.
- `post.md` is written in Taglish, with `#kwentongbayan` among the hashtags.

## Rules
- Nothing goes on screen as an em dash. The music and sound effects are made in code by the engines, so the audio is safe to post.
- Facts are checked. A hook that the video doesn't pay off loses the viewer's trust, and the algorithm's.
