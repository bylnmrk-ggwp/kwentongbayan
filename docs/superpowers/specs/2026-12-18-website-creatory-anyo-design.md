# The studio website in the creatory.cc manner, and a voice that talks like theirs

## Why

On 2026-12-18 the owner pointed at creatory.cc ("ito ang pinaka the best na gayahin mo") and asked to copy how its
story maker looks and how each video is made, and how its voice-overs talk, onto the studio website and the reels it
makes. They picked: a near-black site with our gold kept on headings and key words ("Itim, may ginto"), and allowed
downloading two of its sample videos to study the voice (`references/creatory/`, gitignored).

We take the shape (the layout, the flow, the pacing), never their brand, logo, names or words: the site stays
Kwentong Bayan, in our own Tagalog.

## What creatory.cc does (studied 2026-12-18)

- **Story maker card**: a card with a sparkle and a title about making a story (ours: ✦ Gumawa ng kwento), with a language select at the top
  right; a topic text field beside a kind selector (a segmented row: daily life, mystery, scary, true explainer); a
  free-text box for what the owner wants, whose helper text changes with the kind (daily life: a laugh, then heart or
  a twist; explainer: a true why or how, with real facts, stated as a question); length chips 1, 1½, 2, 3 min; a white
  pill button with a sparkle that writes the story. Under it three small cards showing the steps from idea to script to finished video (ours: Sabihin ang idea, Basahin
  ang script, Gagawin ng PC ang video).
- **Pipeline**: a card per reel with a step counter out of 9 and a thin bar, a status pill saying the studio is busy,
  and numbered rows (a check when done, a spinner now, a number in a ring next), each with a one-line note and a
  badge: Auto, or You for the one step the owner approves. Beside it what you type and what you get (MP4, captions,
  thumbnail, title and post).
- **Look**: background #09090b, text #f4f4f6, Plus Jakarta Sans, cards #18181b-ish with a 1 px white/10 border and
  large radius, white pill primary buttons with dark text, dark pill secondary buttons, gold gradient on one or two
  words of a heading.
- **Voice** (two sample videos, measured with the PC's Whisper): it starts on the first frame; 2.8 and 3.6 words a
  second including pauses (our last bayan reel: 2.27); pauses between sentences 0.15 to 0.34 s (ours: 0.40 to 0.70 s,
  44 of them over 0.25 s in one reel); a music bed under everything, loudness steady (LRA 2 to 3 LU), −14 LUFS, peak
  −0.9 dB. The words: spoken everyday Tagalog with contractions, talking straight to the viewer, particles for facts heard
  second-hand, and a short spoken connector ("so here's the thing") before the explanation; sentences of 4 to
  10 words; the hook is a surprising claim, then a question, within the first 3 to 6 s; lists in a run of three or
  four; the ending ties back to the hook and hands it to the viewer.

## Goals

1. **The look**, site-wide, by changing the theme tokens and the button and card utilities in `web/app/globals.css`
   (every page follows): near-black background without the blue glows, light text, Plus Jakarta Sans (next/font,
   OFL) for text, gold kept for headings' key words, progress bars and links; `btn-gold` becomes the white pill primary
   button, `btn-ghost` the dark pill. The logo and the name stay.
2. **The story maker** (`NewReelForm`), laid out like their card, in Tagalog:
   - header "✦ Gumawa ng kwento", language select (Tagalog, English) at the right;
   - **Topic** beside **Uri**, a segmented row: Araw-araw, Misteryo, Nakakatakot, Paliwanag (totoo);
   - **Gusto mo** (today's Notes) with a helper line per Uri;
   - length chips: 30–45 s (first, chosen by default: the page's best length), 1 min, 1½ min, 2 min, 3 min, and Iba
     (opens the minutes box `LengthField` has today);
   - the white pill "✦ Isulat ang kwento";
   - folded under "Iba pang ayos": the own-script box (with everything it does today), Style, Voice, and Isang kwento /
     May episodes. Nothing the form does today is lost;
   - under the card, three small cards: Sabihin ang idea, Basahin ang script, Gagawin ng PC ang video.
3. **Uri reaches the PC.** A nullable `uri` column on `reels` (`araw-araw`, `misteryo`, `nakakatakot`, `paliwanag`;
   older reels have none). The script prompt gets one line per Uri: Araw-araw a relatable everyday story, a laugh then
   heart or a twist; Misteryo a question held to the end; Nakakatakot dread that builds; Paliwanag a true why or how
   with real facts only, never invented, and a line in the post kit saying where the facts come from.
4. **The pipeline on each reel page** (`RenderProgress` and the reel page), in their manner: "n / N" and a thin gold
   bar, a status pill, numbered rows with a done check, a spinner now, a ring number next, a one-line note each and a
   badge, Auto or Ikaw. The rows are the reel's real steps: Script isinulat (Auto), Inaprubahan mo (Ikaw), Boses,
   Mga eksena, Video, Pamagat at caption, Na-upload (Auto). Times taken and the minutes left stay. When the check and
   audit of the "suri ng reel" plan land, they become rows too.
5. **The voice talks like theirs**, for new reels:
   - `voicebox_tts.py --hinto mabilis`: pauses between sentences 0.18 to 0.32 s (the same small unevenness as today,
     a turn word or a question gets the top of the range); `--hinto kuwento` keeps today's 0.40 to 0.70 s and stays
     the default, so nothing else changes.
   - The render prompt passes `--hinto mabilis` for every Uri except Nakakatakot (the slow pauses came from the horror
     narrators the owner studied on 2026-12-16), and speed 1.15 for the narrator.
   - Script rules for every Uri, in the script prompt: spoken everyday Tagalog with contractions, talking to the
     viewer, sentences of 4 to 10 words, the hook a surprising claim then a question within the first 2 lines, an
     ending that ties back to the hook; for Paliwanag, "daw" only where a fact is reported, never to hide a made-up
     one.
   - Before the default changes, a 20 s A/B sample (the same lines, today's pacing and the new) is put in the
     videos folder for the owner to hear.

## Non-goals

- No storyboard approval step (creatory's one manual step): the owner already approves the script; a second approval
  would slow every reel. It can come later if the owner asks.
- No change to the reel engines, no 4K export, no .srt file.
- No copy of creatory's text, logo, names, images or videos in the repo or on the site.

## Approaches

- **Chosen: theme tokens plus two rebuilt components.** Changing the tokens and utilities recolors every page at once;
  only the form and the pipeline are rebuilt. Small, and every page keeps working.
- Only the form, keeping the blue and gold: the owner chose the dark look.
- Copy creatory's page wholesale: their brand and words, not ours, and most of their page sells an app we don't sell.

## Constraints

- Next.js in `web/` has breaking changes from what Claude knows: read `web/node_modules/next/dist/docs/` first
  (`web/AGENTS.md`).
- Phone first: tap targets 44 px (`touch:` variant), fields at 16 px.
- The database change is one migration in `supabase/migrations/`, nullable, with a check constraint like
  `reels_engine_check`.
- The worker runs from `$ROOT` and restarts on `worker/` changes (Code page): its prompt change is backward
  compatible (no Uri, no new line).

## Left to the builder

- Exact greys, radii and shadows within the look above; icon choices from lucide-react (Sparkles for the sparkle).
- The helper line wording per Uri, in Tagalog, short.
- How the chips are built (radio inputs styled as chips, so the form still posts plain values).
