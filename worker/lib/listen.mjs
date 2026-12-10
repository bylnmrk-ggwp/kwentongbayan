// Listens to the video at a link and writes down what is said, for a reel retold from it: voice/transcribe.py
// (yt-dlp for the sound, Whisper to write it down) in the voice's Python environment. No window opens. Answers null
// when the link has no video (transcribe.py exits with 2), so Claude can read that page itself. The script fetches
// untrusted pages, so it gets the PC's environment without the worker's Supabase keys, as Claude does.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join } from 'node:path';
import { childEnv } from './claude.mjs';

const run = promisify(execFile);
const TWENTY_MINUTES = 20 * 60_000;   // a few minutes of video takes about a minute; this only stops a hang

export async function listen(url, { root }) {
  const python = join(root, 'voice', '.venv', 'Scripts', 'python.exe');
  try {
    const { stdout } = await run(python, [join(root, 'voice', 'transcribe.py'), url], {
      windowsHide: true, timeout: TWENTY_MINUTES, maxBuffer: 1 << 24, env: { ...childEnv(), PYTHONIOENCODING: 'utf-8' },
    });
    return JSON.parse(stdout.trim().split('\n').pop());
  } catch (e) {
    if (e.code === 2) return null;
    // transcribe.py says why on its last stderr line; a crash or a timeout has only Node's message
    const reason = e.stderr?.trim().split('\n').pop()?.trim();
    throw new Error(reason || (e.killed ? 'listening took over 20 minutes' : e.message));
  }
}
