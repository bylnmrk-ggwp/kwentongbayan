# Drama: told like a letter, the song added in the app (design, 2026-12-19)

## Intent

The owner wants a Drama reel (the website's Uri) to sound like the radio dramas they like: a "liham" (a letter) told by
"ako", in time order, speaking to the listener at each turn, with slow, long pauses. They also want sad OPM music like
the trending stickman dramas (their example: SHEAN's 2026 song "Ako Ang Bagyo"), dropping while someone speaks and
rising in the pauses, clipped to the right part.

A real song can't be put inside the video: Facebook recognises even a short clip, which mutes or blocks the reel and
can strike the page. So the owner chose (2026-12-19) to add the song themselves in the Facebook or TikTok app when
posting, where the music library is licensed. The video carries no song; the post kit says which song, which part
(the chorus) and how loud.

## Goals

- A Drama script is written in the letter style, measured from the owner's reference (a radio drama, 1:24 to 6:00):
  - "ako" tells their life in order, like a letter;
  - at each turn they speak to the listener: "Pero Kabayan, …", "At dahil dito, Kabayan, …" (2 or 3 times, never on
    the hook line). "Kabayan" is the channel's own address; never the reference host's name or catchphrases;
  - radio-storytelling words: "lamang", "noon", "nang mga panahong iyon", "sa kabilang banda", "makalipas ang isang
    taon", "gumuho ang mundo ko";
  - exact numbers: a year, an age, an amount, years together, and a real place in the Philippines;
  - the hook question and "Ako, oo." stay as the first two lines (a reel needs its hook); the other person's words stay
    on their own voiced lines (no "sabi niya" after them, as now); what "ako" said is quoted inside the narrator's own
    line with a tag ("Kumusta na kayo? tanong ko pa sa kanya.");
  - a time jump, a quiet ending, no lesson said aloud.
- A Drama is read with longer rests: about 0.9 s between sentences (the reference: median 0.9 s, 90th percentile
  1.34 s, 2.35 words a second overall), about 1.3 s before a time jump, about 1.6 s after the line that ends with "…".
  The Drama word counts are checked against a real take at that pace (the 2026-12-19 sample: 107 words in 12
  sentences, 2.76 words a second while speaking, 48.9 s in all, 2.19 words a second overall): the worker's tables
  (about 2.1 words a second overall) stay; the website's estimate counts 2.75 words a second plus 0.95 s a rest.
- A new Drama is made with no background music (like every other new reel since 2026-12-16). Its post.md gets a
  "Kanta (idagdag sa app pagpo-post)" section: the song (default "Ako Ang Bagyo" by SHEAN, or the song named in the
  owner's notes), "piliin ang chorus", the clip length (the reel's length), "kanta 15–20%, boses 100%", and one line
  that the song is never put inside the video because of copyright.
- A Drama already queued with music (music = true, from before this change) keeps today's ACE-Step path unchanged.
- A Drama whose style the owner left to Claude ("Ikaw na ang bahala") is made in stick-figure, the trending stickman
  drama look, unless the owner's notes ask for another.

## Non-goals

- Downloading, clipping or embedding any real song, ever.
- Changing the ACE-Step Drama music or music.py's ducking: the website has no Music switch, so no new Drama reaches it
  (the sample's 6/14 dB ducking with 0.15 s down and 0.6 s up is in references/drama-sample/report.md for later).
- Changing any Uri other than Drama, or the narrator's voice (`voxcpm:kuwentista` stays).

## Anti-goals

- A reel that names or imitates the reference radio host.
- A Drama that runs past its length window because the longer pauses weren't counted.

## Approaches

1. **Song added in the app, video without music (picked by the owner).** No copyright risk from us; the owner picks
   the part in the app. Cost: the app plays the song at one level, so it can't drop under the words — hence the low
   15–20% advice.
2. The owner's own licensed song file, cut at the chorus and ducked by the worker. Not picked now.
3. The channel's own ACE-Step song (today's Drama). Not picked; its code stays for Dramas already queued with music.

## Where it lands

- `worker/lib/reel.mjs`: the Drama script shape (`drama()`, `SPOKEN`), the Drama pace line, the post.md "Kanta" line
  for a Drama with music off, and the stick-figure pick for an auto-style Drama; tests in `worker/test/reel.test.mjs`.
- `web/lib/reel.ts`: `newReel` gives a Drama no music; `DRAMA_READ` from the new pace; the Drama hint text; tests in
  `web/lib/reel.test.ts`.
- `.claude/skills/viral-short/voicebox_tts.py`: `drama_pause` at the new rests; `test_voicebox_tts.py`.
- `.claude/skills/viral-short/SKILL.md`: the Drama shape, the Drama pace line, and step 7's "Kanta" section.

## Left to the builder

The exact jitter of the rests, the wording of the prompt lines, and how the word counts are rounded.
