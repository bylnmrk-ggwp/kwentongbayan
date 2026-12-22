// Video work on the PC: cut a 4:5 reel to its frame, shrink it for upload, grab a frame, make the
// thumbnail. Needs ffmpeg and ffprobe on PATH.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const run = promisify(execFile);
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const ff = args => run('ffmpeg', ['-v', 'error', '-y', ...args], { windowsHide: true, maxBuffer: 1 << 24 });

// The channel logo on every uploaded video: centred near the top, where the platforms' buttons don't sit, and
// see-through so it marks the video as Kwentong Bayan's without covering the scene. A re-upload by someone else
// still carries it.
export const WATERMARK = { file: join(ROOT, 'brand', 'kwentong-bayan-logo.png'), width: 170, top: 110, opacity: 0.6,
  // on a 16:9 video (YouTube): the top right corner, as TV channels do, clear of the captions and the faces in the middle
  wide: { width: 130, top: 40, right: 48 } };

// About 15 MB for a 35 s reel (about 27 MB a minute), fine for YouTube and Facebook. Every reel gets it, however long:
// a video too big for one Supabase upload goes up in pieces (lib/pieces.mjs) instead of being squeezed.
export const VIDEO_KBPS = 3500;

// WATERMARK is for a 1080 px wide tall frame (9:16, or 4:5, cut from it) and, in `wide`, for a 1920 px wide 16:9 one: a
// larger or smaller video scales it.
export async function compress(src, dst) {
  const { file, opacity, wide } = WATERMARK;
  const [w, h] = await frameSize(src), pahiga = w > h, k = w / (pahiga ? 1920 : 1080);
  const { width, top } = pahiga ? wide : WATERMARK, x = pahiga ? `W-w-${Math.round(wide.right * k)}` : '(W-w)/2';
  await ff(['-i', src, '-i', file, '-filter_complex',
    `[1:v]scale=${Math.round(width * k)}:-1,format=rgba,colorchannelmixer=aa=${opacity}[logo];[0:v][logo]overlay=${x}:${Math.round(top * k)}[v]`,
    '-map', '[v]', '-map', '0:a?', '-c:v', 'libx264', '-b:v', `${VIDEO_KBPS}k`, '-maxrate', `${Math.round(VIDEO_KBPS * 8 / 7)}k`,
    '-bufsize', `${Math.round(VIDEO_KBPS * 16 / 7)}k`,
    '-preset', 'medium', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', dst]);
}

// The frame a reel is posted in is picked on the website (reels.ratio: web/lib/reel.ts RATIOS). The engines draw 9:16
// (1080x1920) and 16:9 (1920x1080) themselves (viral-short's SKILL.md, "16:9"); a 4:5 reel is made
// 9:16, and reframe() cuts the finished video, and its thumbnail, to it.
// 4:5 keeps the middle 1350 rows, centred on the skills' safe area (y 220 to 1500 of 1920, where the faces, the
// captions and the thumbnail's logo and title are), so all of it stays with 35 px to spare above and below.
export const FEED_TOP = 185;
export function frameFilter(ratio) {
  if (ratio === '4:5') return `[0:v]scale=1080:1920,setsar=1,crop=1080:1350:0:${FEED_TOP}[v]`;
  throw new Error(`reframe: nothing is cut to "${ratio}"`);
}

// A finished video (.mp4, at the engines' quality, the sound as it is) or a picture (.jpg) in another frame.
export async function reframe(src, dst, ratio) {
  const out = /\.mp4$/i.test(dst)
    ? ['-map', '0:a?', '-c:v', 'libx264', '-crf', '17', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-c:a', 'copy', '-movflags', '+faststart']
    : ['-frames:v', '1', '-q:v', '2'];
  await ff(['-i', src, '-filter_complex', frameFilter(ratio), '-map', '[v]', ...out, dst]);
}

// One frame at full size: 1080x1920, or 1920x1080 of a 16:9 video.
export async function still(src, seconds, dst) {
  const [w, h] = await frameSize(src), size = w > h ? '1920:1080' : '1080:1920';
  await ff(['-ss', String(seconds), '-i', src, '-frames:v', '1',
    '-vf', `scale=${size}:force_original_aspect_ratio=increase,crop=${size}`, '-q:v', '2', dst]);
}

// A video's or picture's [width, height].
export async function frameSize(file) {
  const { stdout } = await run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file],
    { windowsHide: true });
  const [w, h] = stdout.trim().split(',').map(Number);
  if (!(w > 0 && h > 0)) throw new Error(`could not read the size of ${file}`);
  return [w, h];
}

export async function duration(file) {
  const { stdout } = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { windowsHide: true });
  const s = Number(stdout.trim());
  if (!Number.isFinite(s)) throw new Error(`could not read the length of ${file}`);
  return s;
}

function brand(args) {
  return run(process.execPath, [join(ROOT, 'brand', 'thumbnail.js'), ...args], {
    windowsHide: true, timeout: 120000,
    env: { ...process.env, NODE_PATH: join(ROOT, 'claude-animation-skills', 'kit', 'node_modules') },
  });
}

// The owner's thumbnail look (studio_settings, picked on the website's Settings page: web/lib/thumbnail.ts) as
// thumbnail.js takes it. Only what differs from the default is passed: nothing saved, or a choice the database holds
// that isn't a short plain word, draws the default look, the logo on and the title in gold Lora at the bottom.
const WORD = /^[a-z]{1,20}$/;
export function lookArgs(look) {
  if (!look) return [];
  const args = look.thumb_logo === false ? ['logo=0'] : [];
  for (const k of ['kulay', 'font', 'puwesto']) if (WORD.test(look[`thumb_${k}`] ?? '')) args.push(`${k}=${look[`thumb_${k}`]}`);
  return args;
}

export async function thumbnail(frame, text, dst, look = null) {
  await brand([frame, text, dst, ...lookArgs(look)]);
}

export async function measureThumbnail(frame, text, look = null) {
  return JSON.parse((await brand([frame, text, '--measure', ...lookArgs(look)])).stdout);
}
