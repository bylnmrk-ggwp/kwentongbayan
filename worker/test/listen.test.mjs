// The real voice/transcribe.py (needs voice\.venv with yt-dlp and openai-whisper: voice\install-startup.ps1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { listen } from '../lib/listen.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));

test('listen says why a link cannot be read', async () => {
  await assert.rejects(listen('https://no-such-site.invalid/video/1', { root }), { message: /^could not get the video: / });
});

test('listen refuses anything but a web link', async () => {
  await assert.rejects(listen('--exec=calc', { root }), { message: /usage/ });
});

test('listen answers null for a page with no video, so Claude can read it instead', async () => {
  assert.equal(await listen('https://example.com/', { root }), null);
});
