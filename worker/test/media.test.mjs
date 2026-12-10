// Real ffmpeg and real headless Chrome: needs ffmpeg on PATH and the animation kit installed (setup.ps1).
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { compress, still, duration, thumbnail, measureThumbnail } from '../lib/media.mjs';

const dir = mkdtempSync(join(tmpdir(), 'kb-media-'));
const src = join(dir, 'src.mp4');
const width = f => Number(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height',
  '-of', 'csv=p=0', f], { encoding: 'utf8' }).trim().split(',')[0]);
const size = f => execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height',
  '-of', 'csv=p=0', f], { encoding: 'utf8' }).trim();

before(() => {
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=1080x1920:r=30:d=3', '-f', 'lavfi', '-i', 'sine=d=3',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', src]);
});

test('compress keeps the video playable at the same length', async () => {
  const out = join(dir, 'upload.mp4');
  await compress(src, out);
  assert.ok(statSync(out).size > 0);
  assert.ok(Math.abs(await duration(out) - 3) < 0.15);
});

test('duration reads seconds', async () => {
  assert.ok(Math.abs(await duration(src) - 3) < 0.15);
});

test('still saves one full-size frame', async () => {
  const out = join(dir, 'cover.jpg');
  await still(src, 1, out);
  assert.equal(width(out), 1080);
});

test('thumbnail is a 1080x1920 JPEG', async () => {
  await still(src, 1, join(dir, 'cover.jpg'));
  const out = join(dir, 'thumb.jpg');
  await thumbnail(join(dir, 'cover.jpg'), 'Alamat ng Pinya', out);
  assert.ok(existsSync(out));
  assert.equal(size(out), '1080,1920');
});

test('a long accented title wraps and shrinks to stay inside the safe area', async () => {
  await still(src, 1, join(dir, 'cover.jpg'));
  const m = await measureThumbnail(join(dir, 'cover.jpg'), 'Ang Alamat ng Bakunawa na Kumain ng Buwan at Señora');
  assert.ok(m.left >= 100 && m.right <= 980, JSON.stringify(m));
  assert.ok(m.top >= 1000 && m.bottom <= 1500, JSON.stringify(m));
  assert.ok(m.lines <= 3, JSON.stringify(m));
  assert.ok(m.fontSize >= 48 && m.fontSize < 150, JSON.stringify(m));
});

test('a short title stays big', async () => {
  await still(src, 1, join(dir, 'cover.jpg'));
  const m = await measureThumbnail(join(dir, 'cover.jpg'), 'Kapre');
  assert.equal(m.fontSize, 150);
});
