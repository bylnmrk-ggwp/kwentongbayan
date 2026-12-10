# Viral shorts system

Type `/viral-short <topic>` in Claude Code in this folder and get back a finished 9:16 short:

```
topic ─▶ hook-first script ─▶ your cloned voice ─▶ word-timed captions ─▶ animated explainer ─▶ mp4 + post.md
          (Claude, fact-checked)   (Voicebox)        (Parakeet, local)    (stick-figure 2D / 3D cartoon)
```

Everything runs on this computer: no API keys and no paid services. The music and sound effects are made in code, so nothing is copyrighted.

## What's here

| Path | What |
|---|---|
| `.claude/skills/viral-short/SKILL.md` | The system: what Claude follows, from topic to post kit, including the hook and script rules |
| `.claude/skills/viral-short/voicebox_tts.py` | Voices `script.json` line by line through Voicebox and writes `audio/vo_voicebox.wav` |
| `.claude/skills/viral-short/test_voicebox_tts.py` | Its test, against a fake Voicebox (`python test_voicebox_tts.py`) |
| `.claude/skills/<name>` | The 11 animation skills (`/stick-figure`, `/zach-d-films`, `/graph`, `/map-route` …), linked to `claude-animation-skills/skills` |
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

## Use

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
- To update the animation engines: `cd claude-animation-skills; git pull`, then run `setup.ps1` again.
- Tooling makes the video polished; what makes a short travel is the hook and the topic. That's where the skill spends its rules.
