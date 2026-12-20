// Real ffmpeg and real headless Chrome: needs ffmpeg on PATH and the animation kit installed (setup.ps1).
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { compress, still, duration, thumbnail, measureThumbnail, lookArgs, WATERMARK, VIDEO_KBPS } from '../lib/media.mjs';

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

test("lookArgs: the owner's saved look as thumbnail.js takes it; nothing saved is the default look", () => {
  assert.deepEqual(lookArgs(null), []);
  assert.deepEqual(lookArgs(undefined), []);
  assert.deepEqual(lookArgs({ thumb_logo: true, thumb_kulay: null, thumb_font: null, thumb_puwesto: null }), []);
  assert.deepEqual(lookArgs({ thumb_logo: false, thumb_kulay: 'puti', thumb_font: 'makapal', thumb_puwesto: 'gitna' }),
    ['logo=0', 'kulay=puti', 'font=makapal', 'puwesto=gitna']);
  assert.deepEqual(lookArgs({ thumb_logo: null }), [], 'only a saved false turns the logo off');
  assert.deepEqual(lookArgs({ thumb_kulay: 'Puti; rm', thumb_font: '', thumb_puwesto: 5 }), [], 'never a value thumbnail.js would refuse');
});

test('the default thumbnail is the same with no look, an empty one, or the defaults named', async () => {
  await still(src, 1, join(dir, 'cover.jpg'));
  const plain = await measureThumbnail(join(dir, 'cover.jpg'), 'Alamat ng Pinya');
  assert.deepEqual(plain, { left: plain.left, right: plain.right, top: plain.top, bottom: plain.bottom, lines: 2, fontSize: 150,
    band: [1000, 1500], logo: true, kulay: 'ginto', font: 'klasiko' });
  assert.deepEqual(await measureThumbnail(join(dir, 'cover.jpg'), 'Alamat ng Pinya', {}), plain);
  assert.deepEqual(await measureThumbnail(join(dir, 'cover.jpg'), 'Alamat ng Pinya',
    { thumb_logo: true, thumb_kulay: 'ginto', thumb_font: 'klasiko', thumb_puwesto: 'ibaba' }), plain);
  assert.deepEqual(await measureThumbnail(join(dir, 'cover.jpg'), 'Alamat ng Pinya', { thumb_kulay: 'lila' }), plain,
    'a colour no longer offered draws as gold');
});

test('the logo can be turned off: the top of the thumbnail is the frame alone', async () => {
  const black = join(dir, 'black.jpg');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=black:s=1080x1920', '-frames:v', '1', black]);
  const on = join(dir, 'logo-on.jpg'), off = join(dir, 'logo-off.jpg');
  await thumbnail(black, 'Kapre', on);
  await thumbnail(black, 'Kapre', off, { thumb_logo: false });
  const gray = f => execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1 << 23 });
  const logoBox = f => region(gray(f), 440, 260, 640, 460);
  assert.ok(logoBox(on).max > 100, `the logo shows (brightest ${logoBox(on).max})`);
  assert.ok(logoBox(off).max < 20, `no logo (brightest ${logoBox(off).max})`);
  assert.equal((await measureThumbnail(black, 'Kapre', { thumb_logo: false })).logo, false);
});

test('a title in the middle, in the bold font, stays inside its band under the logo', async () => {
  await still(src, 1, join(dir, 'cover.jpg'));
  const m = await measureThumbnail(join(dir, 'cover.jpg'), 'Ang Alamat ng Bakunawa na Kumain ng Buwan at Señora',
    { thumb_font: 'makapal', thumb_puwesto: 'gitna', thumb_kulay: 'pula' });
  assert.deepEqual([m.band, m.font, m.kulay], [[700, 1220], 'makapal', 'pula']);
  assert.ok(m.left >= 100 && m.right <= 980, JSON.stringify(m));
  assert.ok(m.top >= 700 && m.bottom <= 1220, JSON.stringify(m));
  assert.ok(m.lines <= 3, JSON.stringify(m));
  const short = await measureThumbnail(join(dir, 'cover.jpg'), 'Kapre', { thumb_puwesto: 'gitna' });
  assert.equal(short.fontSize, 150);
  assert.ok(short.top >= 700 && short.bottom <= 1220, JSON.stringify(short));
});

test('every reel gets the full bitrate, however long: a video too big for one upload goes up in pieces instead', async () => {
  assert.equal(VIDEO_KBPS, 3500);
  assert.equal(compress.length, 2, 'compress is not told the length, so nothing squeezes a long reel');
  const out = join(dir, 'full.mp4');
  await compress(src, out);
  const kbps = statSync(out).size * 8 / 3 / 1000;
  // The old squeeze gave a 5-minute reel about 1070k; the full bitrate is about 3500k plus the 128k sound.
  assert.ok(kbps > 2500 && kbps < 1.6 * (VIDEO_KBPS + 128), `${Math.round(kbps)} kbps`);
});
