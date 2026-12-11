// Real ffmpeg and real headless Chrome: needs ffmpeg on PATH and the animation kit installed (setup.ps1).
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { compress, still, duration, thumbnail, measureThumbnail, WATERMARK, videoKbps } from '../lib/media.mjs';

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

// One frame as 8-bit gray, 1080 x 1920.
const grayFrame = f => execFileSync('ffmpeg', ['-v', 'error', '-ss', '0.5', '-i', f, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'],
  { maxBuffer: 1 << 23 });
const region = (frame, x0, y0, x1, y1) => {
  let min = 255, max = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const v = frame[y * 1080 + x];
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return { min, max };
};

test('compress marks the top of the video with the logo, see-through, and leaves the rest alone', async () => {
  const { width, top } = WATERMARK, x0 = (1080 - width) / 2;
  const plain = async color => {
    const s = join(dir, `${color}.mp4`), out = join(dir, `${color}-up.mp4`);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `color=c=${color}:s=1080x1920:r=30:d=1`, '-f', 'lavfi',
      '-i', 'anullsrc', '-shortest', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', s]);
    await compress(s, out);
    return grayFrame(out);
  };
  const black = await plain('black'), white = await plain('white');
  const logo = f => region(f, x0 + 10, top + 10, x0 + width - 10, top + width - 10);
  assert.ok(logo(black).max > 60, `the logo shows at the top (brightest ${logo(black).max})`);
  assert.ok(region(black, 0, 960, 1080, 1920).max < 16, 'the rest of the frame is untouched');
  assert.ok(logo(white).min > 60 && logo(white).min < 230, `the logo is see-through on white (darkest ${logo(white).min})`);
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

test('a short reel keeps the full bitrate; a long one gets less, so it stays under the 50 MB upload limit', () => {
  assert.equal(videoKbps(35), 3500);
  assert.equal(videoKbps(90), 3500);
  for (const s of [100, 150, 180, 240]) {
    const kbps = videoKbps(s);
    assert.ok(kbps < 3500, `${s} s`);
    assert.ok(((kbps + 128) * 1000 / 8) * s <= 45e6, `${s} s fits in 45 MB`);
  }
  assert.equal(videoKbps(180), 1872);
});

test('compress shrinks a long reel to the bitrate its length allows', async () => {
  const out = join(dir, 'long.mp4');
  await compress(src, out, 3 * 100);                // 3 s of test video, sized as if it ran 300 s
  const bits = statSync(out).size * 8;
  assert.ok(bits / 3 < 1.6 * (videoKbps(300) + 128) * 1000, `${Math.round(bits / 3000)} kbps`);
});
