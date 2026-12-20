// Real ffmpeg and real headless Chrome: needs ffmpeg on PATH and the animation kit installed (setup.ps1).
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { compress, still, duration, thumbnail, measureThumbnail, lookArgs, reframe, frameFilter, FRAMES, FEED_TOP, WATERMARK, VIDEO_KBPS } from '../lib/media.mjs';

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

test('compress sizes the logo to the frame: on a 16:9 video it sits on the 9:16 picture in the middle, as it would there', async () => {
  const s = join(dir, 'wide-black.mp4'), out = join(dir, 'wide-black-up.mp4');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=black:s=1920x1080:r=30:d=1', '-f', 'lavfi',
    '-i', 'anullsrc', '-shortest', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', s]);
  await compress(s, out);
  assert.equal(size(out), '1920,1080');
  const g = execFileSync('ffmpeg', ['-v', 'error', '-ss', '0.5', '-i', out, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'],
    { maxBuffer: 1 << 23 });
  const box = (x0, y0, x1, y1) => { let max = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) max = Math.max(max, g[y * 1920 + x]); return max; };
  const k = 1080 / 1920, w = Math.round(WATERMARK.width * k), top = Math.round(WATERMARK.top * k), x0 = (1920 - w) / 2;
  assert.ok(box(x0 + 8, top + 8, x0 + w - 8, top + w - 8) > 60, 'the logo, at 9/16 of its size');
  assert.ok(box(0, top + w + 10, 1920, 1080) < 16, 'nothing under it: the full-size logo would reach lower');
  assert.ok(box(0, 0, x0 - 10, 1080) < 16 && box(x0 + w + 10, 0, 1920, 1080) < 16, 'nor beside it');
});

test('compress keeps the full-size logo on a 4:5 video: it is the 9:16 picture at full width', async () => {
  const s = join(dir, 'feed-black.mp4'), out = join(dir, 'feed-black-up.mp4');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=black:s=1080x1350:r=30:d=1', '-f', 'lavfi',
    '-i', 'anullsrc', '-shortest', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', s]);
  await compress(s, out);
  assert.equal(size(out), '1080,1350');
  const g = execFileSync('ffmpeg', ['-v', 'error', '-ss', '0.5', '-i', out, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'],
    { maxBuffer: 1 << 23 });
  const { width, top } = WATERMARK, x0 = (1080 - width) / 2;
  let max = 0;
  for (let y = top + 10; y < top + width - 10; y++) for (let x = x0 + 10; x < x0 + width - 10; x++) max = Math.max(max, g[y * 1080 + x]);
  assert.ok(max > 60, `the logo fills its full-size box (brightest ${max})`);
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

test('reframe: a 16:9 video is 1920x1080, as long, with its sound, the whole 9:16 picture in the middle over a blur', async () => {
  const out = join(dir, 'wide.mp4');
  await reframe(src, out, '16:9');
  assert.equal(size(out), '1920,1080');
  assert.ok(Math.abs(await duration(out) - 3) < 0.15);
  const audio = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', out],
    { encoding: 'utf8' }).trim();
  assert.equal(audio, 'audio', 'the voice is kept');
  // A white frame with a black bar across its very top: the bar is still there, so nothing of the picture was cut.
  const bar = join(dir, 'bar.jpg'), wide = join(dir, 'bar-wide.jpg');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=white:s=1080x1920', '-vf', 'drawbox=y=0:w=1080:h=40:color=black:t=fill',
    '-frames:v', '1', bar]);
  await reframe(bar, wide, '16:9');
  assert.equal(size(wide), '1920,1080');
  const g = execFileSync('ffmpeg', ['-v', 'error', '-i', wide, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1 << 23 });
  const at = (x, y) => g[y * 1920 + x];
  assert.ok(at(960, 5) < 60, `the top of the picture is kept (${at(960, 5)})`);
  assert.ok(at(960, 600) > 200, `the middle is the picture (${at(960, 600)})`);
  assert.ok(at(100, 600) > 120 && at(100, 600) < 250, `the sides are a darker blur of it (${at(100, 600)})`);
});

test('reframe: 4:5 keeps the middle 1350 rows, the safe area with the captions, the logo and the title', async () => {
  const marked = join(dir, 'marked.jpg'), feed = join(dir, 'feed.jpg');
  // white rows just inside what 4:5 keeps (y FEED_TOP and FEED_TOP + 1349), black everywhere else
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=black:s=1080x1920', '-vf',
    `drawbox=y=${FEED_TOP}:w=1080:h=12:color=white:t=fill,drawbox=y=${FEED_TOP + 1350 - 12}:w=1080:h=12:color=white:t=fill`, '-frames:v', '1', marked]);
  await reframe(marked, feed, '4:5');
  assert.equal(size(feed), '1080,1350');
  const g = execFileSync('ffmpeg', ['-v', 'error', '-i', feed, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1 << 23 });
  assert.ok(g[4 * 1080 + 540] > 200, 'its first rows are the 9:16 picture\'s row FEED_TOP');
  assert.ok(g[1345 * 1080 + 540] > 200, 'its last rows are row FEED_TOP + 1349');
  assert.ok(g[675 * 1080 + 540] < 40);
  assert.ok(FEED_TOP <= 220 && FEED_TOP + 1350 >= 1500, 'the whole safe area (y 220 to 1500) stays');
  const vid = join(dir, 'feed.mp4');
  await reframe(src, vid, '4:5');
  assert.equal(size(vid), '1080,1350');
});

test('reframe: the frames on offer, and no other', async () => {
  assert.deepEqual(FRAMES, { '9:16': [1080, 1920], '16:9': [1920, 1080], '4:5': [1080, 1350] });
  assert.throws(() => frameFilter('1:1'), /no such frame/);
  assert.throws(() => frameFilter('9:16'), /no such frame/, 'a 9:16 reel is never reframed');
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
