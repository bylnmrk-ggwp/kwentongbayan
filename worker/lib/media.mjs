// Video work on the PC: put the reel in the frame the owner picked, shrink it for upload, grab a frame, make the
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
export const WATERMARK = { file: join(ROOT, 'brand', 'kwentong-bayan-logo.png'), width: 170, top: 110, opacity: 0.6 };

// About 15 MB for a 35 s reel (about 27 MB a minute), fine for YouTube and Facebook. Every reel gets it, however long:
// a video too big for one Supabase upload goes up in pieces (lib/pieces.mjs) instead of being squeezed.
export const VIDEO_KBPS = 3500;

// The logo is sized to the 9:16 picture inside the frame (WATERMARK is for 1080x1920): a tall frame (9:16, or 4:5, cut
// from it) is that picture's full width, so the logo is as on any reel; on a 16:9 one, the picture stands in the middle
// at the frame's height, and the logo sits on it at that scale, as it would there.
export async function compress(src, dst) {
  const { file, width, top, opacity } = WATERMARK;
  const [w, h] = await frameSize(src), k = w < h ? w / 1080 : h / 1920;
  await ff(['-i', src, '-i', file, '-filter_complex',
    `[1:v]scale=${Math.round(width * k)}:-1,format=rgba,colorchannelmixer=aa=${opacity}[logo];[0:v][logo]overlay=(W-w)/2:${Math.round(top * k)}[v]`,
    '-map', '[v]', '-map', '0:a?', '-c:v', 'libx264', '-b:v', `${VIDEO_KBPS}k`, '-maxrate', `${Math.round(VIDEO_KBPS * 8 / 7)}k`,
    '-bufsize', `${Math.round(VIDEO_KBPS * 16 / 7)}k`,
    '-preset', 'medium', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', dst]);
}

// The frames a reel can be posted in (reels.ratio, picked on the website: web/lib/reel.ts RATIOS), as width x height.
// Every engine makes 1080x1920; reframe() turns the finished video, or its thumbnail, into the picked frame.
export const FRAMES = { '9:16': [1080, 1920], '16:9': [1920, 1080], '4:5': [1080, 1350] };
// 4:5 keeps the middle 1350 rows, centred on the skills' safe area (y 220 to 1500 of 1920, where the faces, the
// captions and the thumbnail's logo and title are), so all of it stays with 35 px to spare above and below.
export const FEED_TOP = 185;
// 16:9 puts the whole 9:16 picture in the middle at full height, over a blurred, slightly darker copy of itself that
// fills the sides: nothing is cut. The blur is done small, which is quick and looks the same.
export function frameFilter(ratio) {
  const tall = '[0:v]scale=1080:1920,setsar=1';
  if (ratio === '4:5') return `${tall},crop=1080:1350:0:${FEED_TOP}[v]`;
  if (ratio === '16:9') {
    return `${tall},split[a][b];[a]scale=480:270:force_original_aspect_ratio=increase,crop=480:270,boxblur=10:2,`
      + 'scale=1920:1080,eq=brightness=-0.08[bg];[b]scale=-2:1080[fg];[bg][fg]overlay=(W-w)/2:0,setsar=1[v]';
  }
  throw new Error(`reframe: no such frame "${ratio}"`);
}

// A finished video (.mp4, at the engines' quality, the sound as it is) or a picture (.jpg) in another frame.
export async function reframe(src, dst, ratio) {
  const out = /\.mp4$/i.test(dst)
    ? ['-map', '0:a?', '-c:v', 'libx264', '-crf', '17', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-c:a', 'copy', '-movflags', '+faststart']
    : ['-frames:v', '1', '-q:v', '2'];
  await ff(['-i', src, '-filter_complex', frameFilter(ratio), '-map', '[v]', ...out, dst]);
}

export async function still(src, seconds, dst) {
  await ff(['-ss', String(seconds), '-i', src, '-frames:v', '1',
    '-vf', 'scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920', '-q:v', '2', dst]);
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
