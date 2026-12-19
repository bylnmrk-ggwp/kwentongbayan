# Drama told like a letter, the song added in the app: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Drama reel is written as a letter told by "ako", read with long rests, made with no music inside the video, and its post kit names the song for the owner to add in the Facebook or TikTok app.

**Architecture:** Three independent layers.
- The voice tool (`voicebox_tts.py`) owns the rests between sentences.
- The worker's prompts (`worker/lib/reel.mjs`) own what Claude writes and how it voices and packs the reel.
- The website (`web/lib/reel.ts`) owns what a queued reel carries (`music`) and the read-time estimate.

**Tech Stack:** Python 3 (unittest), Node ESM (`node --test`), TypeScript run by `node --test` (type stripping).

**Spec:** `docs/superpowers/specs/2026-12-19-drama-liham-design.md`

## Global Constraints

- **No real song or recording, ever.** Never put a real song, a part of one, or any recording from elsewhere into a reel. A song is only *named* in post.md, for the owner to add in the app.
- **No real host.** Never name or imitate the reference radio drama's host or his catchphrases in prompts, docs, tests or comments. The listener is addressed as "Kabayan".
- **Voice unchanged.** The narrator stays `voxcpm:kuwentista`. A Drama is read at `--hinto drama --speed 0.95`, with the retake at `--speed 1.05`, and never past 1.2.
- **Only Drama changes.** Every other Uri, and a reel with no Uri, keeps its prompts, pace and music exactly as now.
- **Comments.** Comments say why, with the owner's decision and its date (2026-12-19), in the style of the surrounding code.
- **Public repo.** No personal paths, emails or ids in committed files.
- **Commits** end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **A Drama queued before this change with `music: true`** (still in the queue, or re-made after feedback) keeps today's ACE-Step music line and gets no "Song:" line. Task 2 test.
2. **An English Drama.**
   - It gets the letter shape and "Kabayan", but none of the Tagalog radio words (those live only in the Tagalog spoken rule).
   - Its post kit gets the song section, since its music is off too.
   - Task 2 test.
3. **A Drama told in episodes** keeps the letter shape across episodes, and only the episode's last line may end with "…". Task 2 test.
4. **A Drama from the owner's own script with the style left to Claude** gets the stick-figure line too (the own-script prompt shares `styleLine`). Task 2 test.
5. **The approval screen's too long / too short mark for a short Drama draft** of about 80 words in about 16 lines stays inside 30 to 45 s with the new rests. Task 3 test.

---

### Task 1: The voice rests a Drama like the letter reference

**Files:**
- Modify: `.claude/skills/viral-short/voicebox_tts.py`:
  - `drama_pause`, lines 145-160;
  - the module docstring's `drama` paragraph, lines 17-20;
  - the `--hinto` help text, lines 373-376.
- Modify: `.claude/skills/viral-short/SKILL.md`, line 72 (the **Drama** part of "Pace (Tagalog narrator)").
- Test: `.claude/skills/viral-short/test_voicebox_tts.py`, class `DramaPauses`, lines 268-306.

**Interfaces:**
- Consumes: nothing.
- Produces: `drama_pause(prev, nxt, jitter, new_voice=False) -> float`. Its signature is unchanged; only the values change. `pause_before` and `line_rest` keep their signatures and jitter.

- [ ] **Step 1: Rewrite the `DramaPauses` tests for the new rests.** Each check runs over `i in range(1, 30)` (60 for the first), on both `pause_before(..., hinto='drama')` and `line_rest(..., hinto='drama')`, through the existing `both()` helper.

```python
def test_sentences_rest_about_nine_tenths_of_a_second_a_little_unevenly(self):
    # every p from both('Rider ako.', 'Siya, bagong pasok sa opisina.', i): .86 <= p <= .94; more than 3 distinct values
def test_a_question_another_voice_and_a_turn_rest_longer(self):
    # question ('Boyfriend mo?') > plain; new voice >= .96; a turn ('Pero sa kanto lang.') >= .96
def test_a_time_jump_rests_about_a_second_and_a_third(self):
    # the same 4 jump lines as now, plus 'Makalipas ang isang taon, umuwi siya.': 1.26 <= p <= 1.34
    # 'Isa pa.' after 'Rider ako.' stays < .96 ('not every "isa"')
def test_a_trailing_ellipsis_holds_the_beat_before_the_quiet_ending(self):
    # both endings ('…' and '...'): 1.56 <= p <= 1.64
```

Keep `test_between_takes_the_edges_quiet_counts_and_the_other_styles_are_unchanged` as it is. Update the class docstring: these are the rests of the letter-style radio drama the owner chose on 2026-12-19 (median 0.9 s between sentences, 90th percentile 1.34 s).

- [ ] **Step 2: Run the tests and watch the new ones fail.**
  - Run, from `.claude/skills/viral-short`: `"$PY" -m unittest test_voicebox_tts.DramaPauses -v`.
  - `$PY` is the kit Python of the main checkout: `<main checkout>/claude-animation-skills/kit/.venv/Scripts/python.exe`. The worktree has no kit of its own.
  - Expected: FAIL, because the values are still about .5, about 1.0 and 1.4.

- [ ] **Step 3: Change `drama_pause`.**
  - Base `.9`.
  - `+.06` after `?` or `!`.
  - At least `1.0` when `new_voice` is set or the next line matches `TURN`.
  - At least `1.3` when the next line matches `JUMP`.
  - At least `1.6` after a trailing `…` or `...`.
  - Then `+ jitter`, rounded to 3 places, as now.
  - Rewrite its docstring, the module docstring's `drama` paragraph and the `--hinto` help to these numbers. Say they come from the radio drama the owner chose on 2026-12-19, and keep its name out. Drop "with music under it" from the module docstring.

- [ ] **Step 4: Run the whole voice test file and watch it pass.**
  - Run: `"$PY" -m unittest test_voicebox_tts -v`.
  - Expected: every test OK, the other pause styles included.

- [ ] **Step 5: Update SKILL.md line 72.** In the Drama sentence, write: "0.9 s between sentences, about 1.3 s before a time jump, 1.6 s after the line that ends with "…"; measured from the radio drama the owner chose on 2026-12-19: 2.35 words a second overall, 0.9 s median rest". Leave the rest of the line as it is.

- [ ] **Step 6: Commit.**

```bash
git add .claude/skills/viral-short/voicebox_tts.py .claude/skills/viral-short/test_voicebox_tts.py .claude/skills/viral-short/SKILL.md
git commit -m "feat(voice): a Drama rests 0.9 s between sentences, like a letter read on the radio"
```

---

### Task 2: The worker writes a Drama as a letter, with no music, and names the song in the post kit

**Files:**
- Modify `worker/lib/reel.mjs`:
  - `styleLine`, lines 272-274;
  - `drama()`, lines 362-365;
  - `SPOKEN`, lines 375-379;
  - the pace comment and the Drama `paceLine` branch, lines 389-405;
  - the words comment, lines 38-41;
  - the music comment, lines 430-434;
  - a new `songLine` beside `musicLine`;
  - its use in `renderPrompt`, line 469.
- Modify `.claude/skills/viral-short/SKILL.md`:
  - line 55, the Drama shape;
  - step 7, lines 99-104: a new bullet.
- Test: `worker/test/reel.test.mjs`. Update the Drama tests at lines 663-696 and add new ones beside them.

**Interfaces:**
- Consumes: `reel.music` and `reel.uri` as the website queues them. After Task 3, a new Drama has `music: false`.
- Produces: `songLine(reel) => string`, a module-private function. It returns the "Song:" line for a Drama with `music === false`, else `''`.

- [ ] **Step 1: Write the failing tests.**

```js
test('a Drama is told like a letter by "ako", speaking to the listener as Kabayan, with exact numbers', () => {
  const p = scriptPrompt({ ...URI_BASE, language: 'tagalog', uri: 'drama' }, 'd.json');
  // the existing parts, kept:
  // /told by "ako"/, /never present it as a real event/, /Naranasan mo na bang/,
  // /each one the other person's own words on a voiced line/, /a time jump that starts its own line/,
  // /never revenge or shouting/, /the line before the ending ends with "…"/, /No lesson said aloud/
  // new:
  // /like a letter/, /in the order it happened/, /"Pero Kabayan, …"/, /2 or 3 times/, /never on the hook/,
  // /an exact year/, /a real place in the Philippines/, /Kumusta na kayo\? tanong ko pa sa kanya/
  // the Tagalog spoken rule: /sentences of 5 to 12 words/, /nang mga panahong iyon/, /makalipas ang isang taon/
  // doesNotMatch /fragments of 2 to 8 words/, doesNotMatch /as if to a friend/
});
test('an English Drama has the letter shape and Kabayan but not the Tagalog radio words', () => {
  // scriptPrompt english drama: matches /like a letter/ and /Kabayan/; doesNotMatch /nang mga panahong iyon/
});
test('a Drama left to Claude is made in stick-figure unless the notes ask for another style', () => {
  // scriptPrompt({ ...URI_BASE, engine: 'auto', language: 'tagalog', uri: 'drama' }) matches
  //   /Style: "stick-figure" \(stick people in a 2D cartoon: the stickman drama look the owner wants for a Drama\), unless the owner's notes ask for another style/
  // the same for the own-script prompt of an auto Drama (whatever function builds it today, line 318)
  // an auto 'araw-araw' reel still matches /Style: yours to choose/
  // a Drama with engine 'bayan' still matches /Style \(engine\): bayan/
});
test('a Drama has no music in the video, and its post kit names the song to add in the app', () => {
  const base = { id: ID, slug: 's', engine: 'stick-figure', notes: '', voice: '', script: ['Isa.'], language: 'tagalog', uri: 'drama' };
  const p = renderPrompt({ ...base, music: false }, 'reels/s');
  // matches /Background music: OFF/, doesNotMatch /musika|music\.py/
  // matches /## Kanta \(idagdag sa app pagpo-post\)/, /"Ako Ang Bagyo" ni SHEAN/, /the song named in the owner's notes/,
  //   /piliin ang chorus/, /kanta 15–20%, boses 100%/, /never put a song, a part of one, or any recording/
  // renderPrompt({ ...base, music: true }) still matches /Background music: ON, because the owner picked Drama/ and has no /## Kanta/
  // renderPrompt({ ...base, language: 'english', music: false }) matches /## Kanta/
  // renderPrompt({ ...base, uri: 'misteryo', music: false }) has no /## Kanta|Song:/
});
```

In the existing test "the render prompt: a Drama is read with the drama pauses at speed 0.95…", add `assert.match(p, /about 0\.9 s between sentences, about 1\.3 s before a time jump, about 1\.6 s after the line that ends with "…"/)`.

- [ ] **Step 2: Run the tests and watch the new ones fail.**
  - Run, from `worker`: `node --test test/reel.test.mjs`. If a module is missing, run `npm ci` there first.
  - Expected: the new tests FAIL; the rest pass.

- [ ] **Step 3: Make the changes in `worker/lib/reel.mjs`.**
  - **`drama(episodes)`:**
    - Replace "as if to a friend" with the letter framing: "like a letter to the listener, in the order it happened".
    - Add: at each turn "ako" speaks to the listener, "Pero Kabayan, …" or "At dahil dito, Kabayan, …", 2 or 3 times, never on the hook line.
    - The "who and where" beat names an exact year, an age, and a real place in the Philippines.
    - What "ako" said is quoted inside the narrator's own line with a tag: "Kumusta na kayo? tanong ko pa sa kanya."
    - Keep every other beat, and the episodes branch, as they are.
  - **`SPOKEN`, the Drama branch**, takes this exact text in place of today's opening and sentence rule:

    `Spoken Tagalog: storytelling Tagalog read like a letter on the radio, talking to the viewer as "Kabayan": a little formal ("lamang", "noon", "nang mga panahong iyon", "sa kabilang banda", "makalipas ang isang taon", "gumuho ang mundo ko"), contractions still fine; sentences of 5 to 12 words, and a short beat of 2 to 4 words only where the story turns ("Gumuho ang mundo ko.")`

    Keep the episode and ending tail. Every other Uri keeps today's text byte for byte.
  - **`paceLine`, the Drama branch:** the parenthesis becomes "the drama pauses: about 0.9 s between sentences, about 1.3 s before a time jump, about 1.6 s after the line that ends with "…"; about 2.1 words a second in all". Update the comment above it to the same numbers, from the radio drama the owner chose on 2026-12-19.
  - **The words comment (lines 38-41):** the 2026-12-19 sample at the new rests (107 words in 12 sentences) ran 2.19 words a second overall, so the drama tables, made for about 2.1, stay.
  - **`styleLine`:** when `reel.engine === 'auto'` and `uriOf(reel) === 'drama'`, return exactly:

    `Style: "stick-figure" (stick people in a 2D cartoon: the stickman drama look the owner wants for a Drama), unless the owner's notes ask for another style; then the one they ask for: "zach-d-films", "bayan" or "pinta".`

    Every other case is unchanged.
  - **`songLine(reel)`:** returns `''` unless `uriOf(reel) === 'drama' && reel.music === false`. Then it returns this exact text, starting with a newline:

    ```
    Song: the owner adds the song in the Facebook or TikTok app when posting, from the app's licensed music library, so the video has no song in it: never put a song, a part of one, or any recording from elsewhere in the reel (even a short clip is caught as copyright, which mutes or blocks the reel). Add this section to post.md, in Tagalog, naming the song named in the owner's notes if they name one, else "Ako Ang Bagyo" ni SHEAN:
    ## Kanta (idagdag sa app pagpo-post)
    - Kanta: <the song>
    - Bahagi: piliin ang chorus, ang pinakamalungkot at pinakabuong bahagi.
    - Haba ng clip: <the video's length in whole seconds> segundo, kasinghaba ng video.
    - Lakas: kanta 15–20%, boses 100%. Iisa ang lakas ng kanta sa buong video, kaya panatilihing mahina.
    - Walang kanta sa loob ng video para hindi ma-copyright. Kung wala sa music library ang kantang ito, pumili ng ibang malungkot na OPM na nauuso.
    ```

    In `renderPrompt`, put it right after `${musicLine(reel)}`.
  - **The music comment (lines 430-434):** say a new Drama is queued with music off since 2026-12-19, when the owner chose to add a real song in the app (licensed there) over the channel's own. `dramaMusicLine` stays for a Drama queued before with music on.

- [ ] **Step 4: Update SKILL.md.**
  - **Line 55:** rewrite the Drama shape to the letter style, matching `drama()` and `SPOKEN`. Its title becomes "*Drama: a sad story told by "ako", like a letter*". The pace remark says "about 2.1 words a second with its long rests".
  - **Step 7:** add a bullet after "Hindi naayos": "**Kanta (idagdag sa app pagpo-post)**: only when the render prompt has a "Song:" line; write it as that line gives it."

- [ ] **Step 5: Run the whole worker suite and watch it pass.**
  - Run, from `worker`: `npm test`.
  - Expected: every test passes, and the pass count rises by the new tests.

- [ ] **Step 6: Commit.**

```bash
git add worker/lib/reel.mjs worker/test/reel.test.mjs .claude/skills/viral-short/SKILL.md
git commit -m "feat(worker): a Drama told like a letter, no music inside, the song named in the post kit"
```

---

### Task 3: The website queues a Drama with no music and estimates its long rests

**Files:**
- Modify `web/lib/reel.ts`:
  - the `music` field comment, line 37;
  - the `newReel` comment and body, lines 143-149;
  - the Drama `hint`, line 155;
  - `queuedReel`'s comment, line 172;
  - the `DRAMA_READ` comment and value, lines 309-312.
- Test: `web/lib/reel.test.ts`. Update lines 21-38, 241-247 and 553-554, and the hint assertion at line 544.
- Modify `README.md`, the owner's guide:
  - line 18, the **Drama** sentence of "Bagong reel";
  - lines 99-104, the "Drama music" section;
  - line 119, the Drama pace in "The channel voice".

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `newReel(fields)` gives `music: false` for every reel, a Drama included;
  - `readSeconds`, `estimateSeconds`, `estimateSlowSeconds` and `scriptLength` keep their signatures.

- [ ] **Step 1: Update the tests to the new values.**

```ts
// in 'a Tagalog Drama is read slower, with longer rests…':
// the old take (96 words, 15 lines): readSeconds/estimateSeconds/estimateSlowSeconds === 48
// a take shaped like the 2026-12-19 sample (11 lines of 9 words and 1 of 8: 107 words, 12 lines): readSeconds === 49 (it ran 48.9 s)
// scriptLength(take, 'tagalog', 'drama') === '60s'
// scriptLength(long, 'tagalog', 'drama') === '210s'   // 400 words in 40 lines: 145 s of words and 37 s of rests, 182.5 s
// short (16 lines of 5 words): estimateSlowSeconds >= 28 && estimateSeconds <= 45   (it is 43)
// rename: 'every new reel is made with no background music, a Drama too'
//   newReel({ topic: 'T', uri: 'drama' }).music === false; newReel({ topic: 'T', uri: 'drama', music: true }).music === false
// queuedReel({ ...NEW, length: '90s', uri: 'drama' }) deep-equals the same object with music: false
// the Drama hint: matches /liham/ and /kanta sa app/; doesNotMatch /sariling musika/
```

- [ ] **Step 2: Run the tests and watch them fail.**
  - Run, from `web`: `node --test lib/reel.test.ts`. If a module is missing, run `npm ci` there first.
  - Expected: FAIL on 46 ≠ 48, on `'180s'` and on `music: true`.

- [ ] **Step 3: Make the changes.**
  - **`newReel`:** returns `({ ...fields, music: false })`. Its comment says that since 2026-12-19 a Drama has none either: the owner adds a real song in the app when posting, and the post kit names it (worker `songLine`).
  - **`DRAMA_READ`:** becomes `{ wps: 2.75, pause: 0.95 }`. Its comment cites the 2026-12-19 sample at the new rests: 2.76 words a second while speaking, 0.9 s between sentences, about 1.3 s on a time jump.
  - **The Drama hint**, exactly: `Malungkot na kwento ng “ako”, parang liham na binabasa; mabagal ang basa. Ikaw ang maglalagay ng kanta sa app pagpo-post.`
  - **The comments at lines 37 and 172:** say no new reel has music.

- [ ] **Step 4: Run the website suite and its type check, and watch them pass.**
  - Run, from `web`: `npm test`, then `npx tsc --noEmit`.
  - Expected: all tests pass, and no type errors.

- [ ] **Step 5: Update README.md to match.**
  - **Line 18:** a **Drama** is a sad story told by "ako" like a letter ("Pero Kabayan, …", exact years and amounts), read slowly with long rests. It comes with no music inside the video: its post kit names the song (by default "Ako Ang Bagyo" ni SHEAN, or the one you name in the notes) to add in the Facebook or TikTok app when posting, at the chorus, so the reel is never muted for copyright. With "Ikaw na ang bahala" it is made in stick-figure.
  - **Lines 99-104, "Drama music":**
    - Open with a short paragraph: since 2026-12-19 a new Drama has no music in the video, and you add the song in the app.
    - Keep the ACE-Step text as what a Drama queued before that date (with music on) still gets.
  - **Line 119:** the Drama pace becomes "0.9 s between sentences, about 1.3 s before a time jump, 1.6 s after the line that ends with "…"".

- [ ] **Step 6: Commit.**

```bash
git add web/lib/reel.ts web/lib/reel.test.ts README.md
git commit -m "feat(web): a Drama is queued with no music, and its long rests are counted"
```
