// Video work on the PC: shrink the reel for upload, grab a frame, make the thumbnail. Needs ffmpeg and ffprobe on PATH.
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

export async function compress(src, dst) {
  const { file, width, top, opacity } = WATERMARK;
  await ff(['-i', src, '-i', file, '-filter_complex',
    `[1:v]scale=${width}:-1,format=rgba,colorchannelmixer=aa=${opacity}[logo];[0:v][logo]overlay=(W-w)/2:${top}[v]`,
    '-map', '[v]', '-map', '0:a?', '-c:v', 'libx264', '-b:v', `${VIDEO_KBPS}k`, '-maxrate', `${Math.round(VIDEO_KBPS * 8 / 7)}k`,
    '-bufsize', `${Math.round(VIDEO_KBPS * 16 / 7)}k`,
    '-preset', 'medium', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', dst]);
}

export async function still(src, seconds, dst) {
  await ff(['-ss', String(seconds), '-i', src, '-frames:v', '1',
    '-vf', 'scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920', '-q:v', '2', dst]);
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
