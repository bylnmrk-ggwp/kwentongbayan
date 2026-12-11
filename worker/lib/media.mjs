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

// About 15 MB for a 35 s reel, fine for YouTube and Facebook. Supabase takes files up to 50 MB, so a reel over about
// 90 s gets a lower video bitrate that keeps it near 45 MB with the 128k sound. A 3-minute reel gets about 1900k,
// where flat cartoon pictures still look sharp.
const AUDIO_KBPS = 128, MAX_KBPS = 3500, MAX_BYTES = 45e6;
export const videoKbps = seconds =>
  Math.max(800, Math.min(MAX_KBPS, Math.floor((MAX_BYTES * 8) / 1000 / Math.max(1, seconds || 0) - AUDIO_KBPS)));

export async function compress(src, dst, seconds = 0) {
  const { file, width, top, opacity } = WATERMARK;
  const kbps = seconds > 0 ? videoKbps(seconds) : MAX_KBPS;
  await ff(['-i', src, '-i', file, '-filter_complex',
    `[1:v]scale=${width}:-1,format=rgba,colorchannelmixer=aa=${opacity}[logo];[0:v][logo]overlay=(W-w)/2:${top}[v]`,
    '-map', '[v]', '-map', '0:a?', '-c:v', 'libx264', '-b:v', `${kbps}k`, '-maxrate', `${Math.round(kbps * 8 / 7)}k`,
    '-bufsize', `${Math.round(kbps * 16 / 7)}k`,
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

export async function thumbnail(frame, text, dst) {
  await brand([frame, text, dst]);
}

export async function measureThumbnail(frame, text) {
  return JSON.parse((await brand([frame, text, '--measure'])).stdout);
}
