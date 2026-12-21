<p align="center"><img src="brand/kwentong-bayan-logo.png" width="200" alt="Kwentong Bayan logo"></p>

# Kwentong Bayan: viral shorts system

Filipino stories, alamat and mito, made into YouTube Shorts and Facebook Reels. Make them from your phone at the online studio, or type `/viral-short <topic>` in Claude Code in this folder. Either way you get a finished 9:16 short:

```
topic ─▶ hook-first script ─▶ your cloned voice ─▶ word-timed captions ─▶ animated explainer ─▶ mp4 + post.md
          (Claude, fact-checked)   (Voicebox)        (Parakeet, local)    (stick-figure 2D / 3D cartoon)
```

Everything runs on this computer: no API keys and no paid services. The music and sound effects are made in code, so nothing is copyrighted.

## Online studio: https://kwentongbayan.vercel.app

Sign in with your email and password (change the password under **Account**). Then:

1. **Bagong reel**: write a topic, or only a prompt such as *gumawa ka ng nakakatakot na alamat na pang-1M views*. Given only a prompt, Claude picks a specific story that the channel hasn't made yet (it sees your past reels); with the style left on **Ikaw na ang bahala** (the default) it also picks the style that suits it. You see the story, the style and the script before you approve, and can change the style there. Choose the voiceover language (**Tagalog lang**, the default, or **English**), add notes if you like. **Sukat ng video** picks the frame it is posted in: **9:16** (TikTok, Reels, Shorts; the default), **16:9** (YouTube, lying down: the whole picture in the middle, over a blurred copy of itself at the sides, so nothing is cut) or **4:5** (an Instagram or Facebook feed post: the middle of the picture, where the faces and the captions are). Every reel is still made 9:16; the PC puts the finished video and its thumbnail in the frame picked before it uploads them (`reframe`, `worker/lib/media.mjs`), and keeps the 9:16 video beside it in `reels/<name>/` as `<name>-9x16.mp4`. A next episode keeps its story's frame. **Uri ng kwento** (optional) sets the kind of story and how it is read: **Araw-araw**, **Misteryo** and **Paliwanag** at the quick pace, **Nakakatakot** slow; **Drama** is a sad story told by "ako" like a letter ("Pero Kabayan, …", exact years and amounts), read slowly with long rests. Its song is picked in the **Kanta** field, a search bar that suggests songs with their covers as you type, with a link to hear the one you picked on YouTube. The song itself never goes in the video (a real song gets the reel muted for copyright): the video comes with no music, and the reel page and post kit name the song (with a Copy button and the steps for each app) for you to add in the Facebook or TikTok app when posting, at the chorus. Left blank, the video comes with its own background music, made on your PC (see *Drama music* below). With **Ikaw na ang bahala** it is made in stick-figure. The script, captions, titles and caption all follow that language. Leave the voice blank for the channel's voice: Tagalog reels are read by the Tagalog storyteller voice below, English reels by your Voicebox voice.
   **Your own script**: paste it in **Script (opsyonal)** and the video is made from it word for word, with no script to approve. One spoken line per line; section and time marks such as `[0:00–0:08 | HOOK]`, `(0:25-0:50)`, `HOOK:` or `Scene 1` are left out, and a voice tag at the start of a line (`[lola] …`, `[batang-babae] …`) picks the character who says it. The topic may be left empty (the first line is used), and the length comes from the words (the form shows about how many seconds). Notes still shape the pictures and the style, never the words. Leave Script empty for Claude to write one, as above.
2. **Approve the script**: about 2 to 5 minutes later the script appears. Every script is written to hold viewers to the end: a first line that stops the scroll, a question early that only the ending answers, a turn the story really has, and an ending people want to answer in the comments (your notes and feedback come first). Pick one of the 3 hooks, edit any line, then press **Approve and make the video**, or ask for a rewrite.
3. **Watch it being made**: the reel page shows each step (voice, animation, drawing the video, titles, logo and upload), a progress bar and about how long is left, and moves on by itself; the reels list shows a thin bar.
4. **Download**: about 15 to 45 minutes later you get the video, the thumbnail, 3 titles, the caption and the hashtags, each with a copy button. The video carries the channel logo, see-through, at the top centre, so a copy re-uploaded by someone else still shows it is Kwentong Bayan's (`brand/kwentong-bayan-logo.png`; size and placement in `WATERMARK`, `worker/lib/media.mjs`).

**Nakalimutan ang password?** The link under **Sign in** asks for your email and sends a link to it. The page gives the same answer whatever happens (no such account, or asked too often), so nobody can use it to find your email; if no link comes, wait a few minutes and ask again. The link signs that browser in and opens **Bagong password**: type the new one twice (12 characters or more) within 15 minutes of opening the link, and the studio opens, signed in with the new password. A link that is old, already used, or opened in another browser goes back to the form with *Hindi gumana o luma na ang link*. Only a session that came from the email link, in its first 15 minutes, can set a password there: Supabase signs how a session was started into it, so a browser can't fake that. A studio left open on your phone gets no form there, only the way to **Account** (which asks for the current password) or to sign out and ask for a link. Set up once, in the Supabase dashboard:

- **Authentication → URL Configuration:** Site URL `https://kwentongbayan.vercel.app`; Redirect URLs `https://kwentongbayan.vercel.app/auth/confirm**`, plus `http://localhost:3000/**` for testing on this PC. For an address not on that list Supabase still sends the email, but its link opens the Site URL instead of **Bagong password**, and nothing changes.
- **Authentication → Email Templates**, the **Reset password** template: keep its default `{{ .ConfirmationURL }}` link. It works only in the browser that asked for it; on Android, Gmail opens links in Chrome, so ask for the link from Chrome. Don't switch it to a `{{ .TokenHash }}` link while the next setting is on: Supabase counts a token_hash session as a code sign-in, not a password recovery, so it asks for the current password and **Bagong password** fails. (/auth/confirm still takes a token_hash link, for a project with that setting off.)
- **Authentication → Sign In / Providers → Email:** turn on **Require current password when changing password**. **Account** already asks for it, but without this setting an open session could change the password straight through the Supabase API. A session from the default email link doesn't need it: Supabase marks it as a password recovery.
- Supabase's built-in email sender is rate-limited to a few emails an hour.

**On your phone** (Android, Chrome):

- **Abiso sa phone.** Tap **I-on ang abiso sa phone** (once, on the reel list or under **Account**) and allow notifications. Your phone then tells you when a script is ready to approve, when a video is done, and when a reel fails, even with the studio closed; tapping one opens the reel. **Subukan ang abiso** sends a test. Each phone or browser is turned on separately.
- **I-share sa Facebook.** On a finished reel, this hands the video straight to your phone's share sheet: pick Facebook (or Reels). The caption and hashtags are copied first, so you only paste them. On a computer the button isn't there; use **Download video**.
- **Your videos live on the PC.** Every finished reel is copied to **Kwentong Bayan Videos** inside this folder (never outside it), named by the day it was made and its story (`2026-12-10 Ang Kapre.mp4`, full quality), with its thumbnail (`2026-12-10 Ang Kapre.jpg`) and its caption, hashtags and titles (`2026-12-10 Ang Kapre - caption.txt`). The PC never overwrites or deletes anything in that folder; move or delete files there yourself as you like. `reels/<name>/` keeps its own copy too.
- **The cloud is only a drop box.** The free Supabase plan holds 1 GB, so the website keeps only the newest videos, for watching, downloading and sharing on your phone. The PC takes a video out of the cloud a day after you download or share it (pick 1, 3 or 7 days under **Account**), and keeps all the cloud's videos under 700 MB, taking the oldest out first, downloaded or not. The thumbnail, caption and script stay. A reel whose video is only on the PC says **Nasa PC mo ang video na ito**; **Kunin mula sa PC** sends it back within a few minutes, while the PC is on, and it is a fresh drop again. The reel list marks those reels **Nasa PC**, and shows the cloud (with a warning from 80%) and the PC folder (videos, size and free space, with a warning under 10 GB free).

**Code: change the studio from your phone.** The **Code** page in the menu is Claude Code from anywhere. Type what to change, small or big (*gawing mas malaki ang button na Bagong reel sa phone*, a new page, a fix), and attach up to 10 files of any kind (📎 File: a screenshot of what is wrong, a video, a ZIP of code, a document; 50 MB each, 100 MB in all). The phone puts them straight in the cloud with a progress bar, so a video never goes through the website. Claude can send files back too (a picture it made, a video, a ZIP): it saves them in its message's outbox on the PC, and the page shows each under **Mga file mula kay Claude**, a picture or video to see right there, each with its download. The page then shows Claude working on the PC live, the way its terminal does: each file it reads or edits and each command it runs, a spinner with what it is doing now and for how long, and its answer at the end. **Ihinto** stops it. Reply in the same conversation to carry on (*ayusin mo ang test na pumalya*); Claude remembers it. A new message on the Code page starts a new conversation. Your phone is told when one is done or failed. **Bagong web app** (the second choice above the box) asks for the code of a web app of your own instead (*gumawa ng to-do list app na may dark mode*): Claude makes it in a folder of its own on the PC (`%LOCALAPPDATA%\KwentongBayan\apps\<conversation>`), apart from the studio, pushes nothing, and the page gives **I-download ang code (ZIP)** after each message (without `node_modules`, `.git` or `.env` files). Reply to change the app; a short snippet in Claude's answer has its own **Kopyahin** button.

- **Where it works:** in its own copy of the repo (a git worktree in `%LOCALAPPDATA%\KwentongBayan\code`, at `origin/main`), never in this folder, so a reel being made is never disturbed. Your files go beside it (`…\KwentongBayan\files\<message>`), and what Claude sends you is in `…\KwentongBayan\outbox\<message>`, never in git.
- **Files and the cloud:** the free plan's cloud is 1 GB in all, mostly for the reels' videos, so three days after a message ends the PC takes its files out of the cloud (hourly, with the other cleanup) and the page says so; the PC keeps them in the folders above. A file uploaded for a message that was never sent goes after a day.
- **What goes to main:** when Claude finishes, the PC commits whatever is left, puts the change on top of the newest `main`, runs the checks (`web/`: `npm test` and `npm run build`; `worker/`: `npm test`), applies a new migration in `supabase/migrations` with `supabase db push`, and pushes to `main`. Vercel deploys the website a minute or two later. Nothing is pushed if Claude didn't finish, you pressed Ihinto, a check failed (the page shows why; reply and Claude fixes it), or a migration would delete or rename something (`drop table`, `drop column`, `truncate`, `delete from`, `rename`): do those at the PC.
- **This folder follows:** once nothing is being made, the PC brings this folder up to `main` (`git merge --ff-only`), so the skills and the worker use the new code. A change to `worker/` restarts the worker (the logon task starts the new one within 5 minutes). If this folder is on another branch or has changes of its own in the way, it is left alone and the conversation says so.
- **No internet, or the PC stops:** nothing fails for that. When the PC loses the internet, the step it was on (getting `main`, `npm ci`, a picture, the database, the push, Claude itself) waits and tries again by itself (after 15 s, 30 s, 1 and 2 minutes, then every 5 minutes, for up to a day), and the page says *Walang internet; susubukan ulit…*; Ihinto still stops it. A failed test or a refused push is not retried: those still fail at once. When the PC stops halfway (a brownout, a restart), the message goes back in line as the worker starts again and carries on in the same copy and Claude session; one already pushed is just marked done, and one the PC has stopped on 3 times fails instead.
- It runs with full rights (`bypassPermissions`), like a render, and takes only messages from your own account. Each message may take up to 2 hours.

**Your PC must be on.** The website runs on Vercel and keeps your reels in Supabase, but the reels themselves are made on this PC (Claude Code, Voicebox, ffmpeg, Chrome). The studio shows **PC online** or **PC offline, last seen …**. Reels you queue while it's off wait and start when it's back. Keep Voicebox open too.

The worker that makes them starts by itself, with no window, every time you sign in to Windows (after a restart or after turning the PC on). Every 5 minutes Windows also checks it is still running and starts it again if it has stopped. The Tagalog voice below works the same way.

```powershell
powershell -ExecutionPolicy Bypass -File worker\install-startup.ps1           # install (done once already; safe to repeat)
powershell -ExecutionPolicy Bypass -File worker\install-startup.ps1 -Remove   # stop starting it
```

**Phone notifications need a key pair on the PC**, made once: `cd worker`, `node scripts/vapid.mjs`, and paste the two lines it prints into `worker\.env`, then restart the worker. The worker publishes the public key for the website itself, so nothing else changes. Without the keys the worker runs as before and logs `no VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY in worker/.env: no phone notifications`. New keys mean each phone turns notifications on again (the website does it by itself when the studio next opens there).

To see what it's doing, open `worker\worker.log`. Only one worker runs at a time: to run it in a window instead, first run `install-startup.ps1 -Remove`, then double-click `worker\start.cmd`. A second copy refuses to start, and the logon task takes over again a minute after the other one stops. The worker only ever takes reels from your own account (`OWNER_ID` in `worker\.env`).

**Where the keys live** (never in git; this repo is public):

| File | Holds |
|---|---|
| `worker\.env` | Supabase URL and **secret key**, and the VAPID keys for phone notifications (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, optional `VAPID_SUBJECT`). Optional: `VIDEO_FOLDER` (where the videos are copied; **Kwentong Bayan Videos** inside this folder unless set, and a relative one is inside this folder too) and `CLOUD_VIDEO_BUDGET_MB` (the most video the cloud keeps, 700 unless set). Only the worker on this PC uses it |
| `web\.env.local` | Supabase URL and publishable key, for running the website locally. The same two values are set on Vercel |
| `.env.local` | Supabase database password, for `supabase db push` |

| Online part | What |
|---|---|
| `web/` | The website (Next.js on Vercel, project `kwentongbayan`, Root Directory `web`) |
| `worker/` | Runs on this PC: takes queued reels, runs Claude Code, uploads the video, thumbnail and post kit; makes the Code page's changes and pushes them to main (`worker/lib/code.mjs`) |
| `supabase/` | Database table `reels`, storage bucket `reels` (private), auth settings. Only your account can sign in |
| `brand/thumbnail.html` | The thumbnail: the reel's best frame, the title in gold and the logo. **Settings → Thumbnail** turns the logo off and picks the title's colour, font and place for the next reels (`web/lib/thumbnail.ts`); untouched, it is this look |

## What's here

| Path | What |
|---|---|
| `.claude/skills/viral-short/SKILL.md` | The system: what Claude follows, from topic to post kit, including the hook and script rules |
| `.claude/skills/viral-short/voicebox_tts.py` | Voices `script.json` line by line through Voicebox and writes `audio/vo_voicebox.wav` |
| `.claude/skills/viral-short/test_voicebox_tts.py` | Its test, against a fake Voicebox (`python test_voicebox_tts.py`) |
| `.claude/skills/<name>` | The 11 animation skills (`/stick-figure`, `/zach-d-films`, `/graph`, `/map-route` …), linked to `claude-animation-skills/skills` |
| `.claude/skills/bayan` | The channel's own style, `/bayan`: a 3D Filipino barangay (street, houses, sari-sari store, posts and wires, motorcycles, tricycles, rooms) acted by 2D cartoon people |
| `.claude/skills/pinta` | The painted style, `/pinta`: painted pictures that move, like a dark, epic storybook (the camera glides through each painting in depth, with glowing light, embers, mist and smoke, and one painting turning into the next). `paint.py` paints the pictures on this PC (below) |
| `claude-animation-skills/` | The animation engines ([artemnovitckii/claude-animation-skills](https://github.com/artemnovitckii/claude-animation-skills), MIT) |
| `reels/` | Your shorts, one folder each |
| `setup.ps1` | One-time setup (already run). Safe to run again |

## Last step: Voicebox (about 10 minutes, once)

1. Install Voicebox for Windows from [voicebox.sh](https://voicebox.sh/download/windows) ([jamiepine/voicebox](https://github.com/jamiepine/voicebox), MIT) and open it. Your RTX 5060 Ti runs the CUDA build.
2. In **Models**, download a voice engine. **Qwen3-TTS** gives the best cloning; **LuxTTS** is lighter.
3. Create a **voice profile** from 10 to 30 seconds of your own clean speech (record it in the app or upload a file). Give it a name, for example `Me`.
4. Keep Voicebox open while you make shorts. Its API is `http://127.0.0.1:17493`.
5. Optional: run `setx VOICEBOX_VOICE Me` so `/viral-short` doesn't ask which voice to use.

You don't have a clone yet? Voicebox's preset voices work too, for example `kokoro:am_michael`.

## The painted style (pinta)

Pick **Pinta (gumagalaw na painting)** as the style on **Bagong reel** (or leave it to Claude, which picks it for solemn legends of gods, mountains, volcanoes, the sea and the sky). Each beat of the story becomes a painting, painted on this PC; its people, animals, water, fire and smoke then really move (a god raising his arms, smoke billowing from a volcano), and the video moves the camera through it in depth, with glowing light, embers, mist and smoke, lightning, and one painting turning into the next (a man into a mountain, say).

- **The painter is free and runs on this PC**: [DreamShaper XL Turbo](https://huggingface.co/Lykon/dreamshaper-xl-v2-turbo) (openrail++: what it paints may be used commercially) and [Depth Anything V2 Small](https://huggingface.co/depth-anything/Depth-Anything-V2-Small-hf) (Apache-2.0) for the depth. About 8 seconds a picture on the graphics card.
- **The movement is free and runs on this PC too**: [Wan 2.2 TI2V 5B](https://huggingface.co/Wan-AI/Wan2.2-TI2V-5B-Diffusers) (Apache-2.0) turns each painting into a short clip that starts from it (`buhay.py`). It is slow on this card: about 6 minutes a clip, so a painted reel takes about an hour longer than the other styles (the worker gives it three times as long). It needs about 20 GB of the PC's memory while it runs, so avoid games on the PC then.
- **Installed once** (about 41 GB, done already on 2026-12-17): `powershell -ExecutionPolicy Bypass -File .claude\skills\pinta\install.ps1`. It keeps its own Python in `%LOCALAPPDATA%\KwentongBayan\pinta` (apart from the voice's) and the models in the Hugging Face cache. A painted reel runs it by itself if it is missing.

## Drama music

A **Drama** with no song picked in its **Kanta** field has its music inside the video, as follows. With a song picked it has none: a real song can't go inside it because of copyright, so you add that song in the Facebook or TikTok app when posting, where it is licensed, and the reel page and post kit name it.

A Drama reel's music is made on this PC by [ACE-Step 1.5](https://github.com/ace-step/ACE-Step-1.5) (MIT: what it makes may be used commercially): a new instrumental each time, piano, guitar, strings and soft drums in the story's mood, with no singing and nobody's song in it (`.claude/skills/viral-short/musika.py`). It is made before the voice, because the voice holds the graphics card while it reads; a three-minute piece takes about a minute. `music.py --drama --track` then lays it 6 dB under the voice, hardly dipping under the words, with the song's quiet and loud parts evened out so it is heard from the first second to the end.

- **Installed once** (about 16 GB, done already on 2026-12-19): `powershell -ExecutionPolicy Bypass -File .claude\skills\viral-short\install-musika.ps1`. It keeps its own Python and models in `%LOCALAPPDATA%\KwentongBayan\musika`. Safe to run again.
- Without it a Drama still has music: `music.py`'s own, made in code, at the same level.

## Retell a story from a link

Put a link to a public video in the topic or the notes, for example *gayahin mo ang kwentong ito https://youtube.com/shorts/… pero ibang tauhan*. Before writing the script, your PC listens to the video and Claude writes a **new version**: it keeps the story's core (the legend, the lesson, the twist) and makes everything else new, with new characters and names, a new setting detail, its own opening, scene order and ending, and lines written from scratch. It never reuses the original's sentences, title or hook, and a translation counts as reuse. Only traditional stories are retold (folk tales, legends, myths, real events). If the video tells a creator's own story (a drama or a skit they made up), Claude doesn't retell it: it writes an original story of its own that shares only the theme and the feeling, with no character, scene or twist from the video. A link to a page with no video (an article, say) is read by Claude as before.

- **How it listens:** `voice/transcribe.py` fetches only the sound with [yt-dlp](https://github.com/yt-dlp/yt-dlp) (public domain; YouTube, Facebook, TikTok and most sites; on TikTok the video with its own sound, since TikTok's sound-only download is the music track it uses) and writes down what is said with [Whisper](https://github.com/openai/whisper) (MIT, the `turbo` model, about 1.5 GB, downloaded on first use; it knows Tagalog). A short video takes about a minute. The text is kept on the PC in `reels/_sources/` so a rewrite doesn't listen again.
- **One public video, up to 15 minutes.** Playlists, channels and live streams are refused. A dropped connection is retried for about 3 minutes. If the PC still can't get the video (private, deleted, or a Facebook video that needs a login), the reel stops with the reason; to retell it anyway, make a new reel without the link and paste the story in its notes.
- `voice\install-startup.ps1` installs both tools and updates yt-dlp each time you run it (for YouTube, yt-dlp also runs a little JavaScript with the Node already on the PC). If links from a site stop working, run it again.
- Retell, don't copy: folk tales belong to everyone, but another creator's own words, characters and look are theirs, and the platforms stop paying for reused content.

## The Tagalog voice

Tagalog reels are read by **VoxCPM2** ([openbmb/VoxCPM2](https://huggingface.co/openbmb/VoxCPM2), Apache-2.0, free for commercial use), a voice model trained on Tagalog among 30 languages, so it sounds like a Tagalog speaker rather than an English voice reading Tagalog. It runs on this PC (`voice/`):

- **The channel voice** is `voxcpm:kuwentista`, a young Filipino man telling his own story to a friend: since 2026-12-21 a warm voice that says every word fully, the owner's pick, made on the PC with `voice/design_voice.py` (VoxCPM2's Voice Design from a description, nobody's voice cloned), paced to read as quickly as the one before (about 2.9 words a second): `voice/voices/kuwentista.wav` plus its words in `kuwentista.txt`. The same day every character got a new voice made the same way (the owner's picks): `[lola]` and `[babae]` first, then the children (`[batang-lalaki]`, `[batang-babae]` and their `-2`), `[lolo]`, `[lolo-2]`, `[lola-2]`, `[babae-2]`, `[ginoo]` and `[ginoo-2]`. The voices before them are kept as `<name>-dati` (e.g. `voxcpm:lolo-dati`), plus `kuwentista-kaswal` (ran words together) and `kuwentista-dati` (the lively one from 2026-12-18). Hear each at `/sample/boses-<name>.mp3` (e.g. `boses-kuwentista.mp3`, `boses-lola-dati.mp3`); `/sample/boses-elevenlabs.mp3` is the ElevenLabs cast. A **Drama** keeps the same voice, read slower, matched to the radio drama the owner chose on 2026-12-19 (`--hinto drama --speed 0.95`: 0.9 s between sentences, about 1.3 s before a time jump, 1.6 s after the line that ends with "…", about 2.76 words a second while speaking, with those rests). The calm narrator before it is `voxcpm:lalaki`. Every line of every reel is cloned from that clip, so the channel always sounds like the same person. To use your own voice, record 10 to 30 seconds of yourself speaking Tagalog as `voice/voices/<name>.wav`, write its exact words in `<name>.txt`, and type `voxcpm:<name>` in the voice field.
- **Make a new voice on the PC (Voice Design, free, no limit):** `voice\.venv\Scripts\python.exe voice\design_voice.py <name> "<who the voice is, in English>" --like kuwentista` makes 8 voices from the description alone (nobody's voice cloned), has Whisper check that every word is heard, clones the 3 clearest on 6 story lines the way a reel does, and keeps the clearest, most expressive one as `voice/voices/<name>.wav`, paced like `--like`. Reels can use it at once as `voxcpm:<name>`, or as a `[<name>]` tag. Every try and a `sample.mp3` of the winner stay in `voice/designs/<name>/` to listen to. An existing voice is replaced only with `--replace`, and the old one is kept as `<name>-dati`. The voice server must be running. A voice's `<name>.json` holds its own settings, as ElevenLabs keeps them per voice: `pace` (its speed) and `cfg` (how steady it reads, 1.0 to 3.5, default 2.0: higher is steadier and closer to its clip, lower is freer and more expressive).
- **ElevenLabs voices (optional, paid):** paste your ElevenLabs API key on **Settings → ElevenLabs** (make one at https://elevenlabs.io/app/developers/api-keys, or in the ElevenLabs sidebar: **MCP and API → API Keys**; leave every permission on and the expiry at Never). The PC takes it within seconds, checks it, writes it into `worker/.env` as `ELEVENLABS_API_KEY` and deletes it from the database; the website never shows it again. From then on a Tagalog reel's grown-up characters are read by ElevenLabs' own default voices (`eleven_multilingual_v2`, which speaks Filipino): `[lolo]` Bill, `[lolo-2]` George, `[lola-2]` Matilda, `[babae-2]` Bella, `[ginoo]` Brian, `[ginoo-2]` Adam (`ELEVEN_CAST` in `voicebox_tts.py`). The narrator always reads with the PC's voice, and so do `[lola]` and `[babae]` (the owner picked the PC's new voices for them on 2026-12-21) and the children, since ElevenLabs has no child's voice. The free plan can only use these default voices through the API: ElevenLabs' library voices (Filipino ones too) and voices it designs need a paid plan. Nothing is added to your ElevenLabs account. The card shows the plan and the characters used this month. A reel's characters are read wholly by ElevenLabs or wholly by the PC, never half and half: when the month's characters left can't cover it, or ElevenLabs refuses a line (a wrong key, no internet), the PC's own voices read the whole reel and it is still made. **Alisin ang key** takes it out of `worker/.env`. A key typed into `worker/.env` at the PC works too, from the worker's next pass (20 s), without a restart. The free plan is for personal use: a monetized page needs a paid plan.
- **It starts by itself** at logon, with no window, next to the worker: run `powershell -ExecutionPolicy Bypass -File voice\install-startup.ps1` once (it downloads PyTorch and the model, several GB). `-Remove` uninstalls it. Its log is `voice\voice.log`.
- **It leaves your graphics card free.** The model (about 6 GB of graphics memory) loads when a reel needs a voice and unloads after 10 minutes of quiet. The first line of a reel waits about 30 seconds for it to load.
- It listens on `127.0.0.1:17494` with Voicebox's API, so it never clashes with Voicebox (17493). `voicebox_tts.py` sends every `voxcpm:*` voice there by itself.

## Use in Claude Code

Open a **new** terminal (so it picks up ffmpeg), `cd` here, start `claude`, then:

```
/viral-short why did pirates wear eye patches?
/viral-short could a medieval shield stop a bullet? 3d, voice Me
/viral-short niche: weird history          (proposes 5 topics first)
```

Claude shows you 3 hooks and the script. When you say go, it records the voiceover, times every word, writes the shots, checks stills, renders, checks the safe area and writes `post.md` (titles, caption, hashtags and a cover frame). A stick-figure short takes about a working session; the 3D style takes longer to render.

You can also make silent clips for cutaways with the quick skills, for example `/graph 0 to 100K followers in 9 months` or `/map-route home to the gym, 2.8 km`.

## Notes

- Your user PATH holds `%USERPROFILE%\AppData\Local\Microsoft\WindowsApps` unexpanded, so terminals can't find `winget`. `setup.ps1` works around it. To fix it for good, open *Edit environment variables for your account* and change that entry to `C:\Users\user1\AppData\Local\Microsoft\WindowsApps`.
- GitHub social preview: upload `brand/kwentong-bayan-github-social-1280x640.png` in the repo's **Settings → General → Social preview**.
- To update the animation engines: `cd claude-animation-skills; git pull`, then run `setup.ps1` again.
- Tooling makes the video polished; what makes a short travel is the hook and the topic. That's where the skill spends its rules.
