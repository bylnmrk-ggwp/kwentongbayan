// How far a video has got, read from the files each step leaves in the reel folder while Claude makes it. The website
// turns the step into a progress bar (web/lib/reel.ts renderProgress). The worker sets the last step, upload, itself.
import { existsSync } from 'node:fs';
import { join } from 'node:path';

export const STEPS = ['voice', 'animation', 'frames', 'post', 'upload'];

// The furthest step the folder shows. The folder is emptied when a render starts, and the skill empties the
// template's audio/ before recording, so only this run's files count.
export function renderStep(dir, slug) {
  if (existsSync(join(dir, `${slug}.mp4`))) return 'post';                                     // the video exists
  if (existsSync(join(dir, 'seg')) || existsSync(join(dir, 'silent.mp4'))) return 'frames';    // stick-figure / 3D
  if (existsSync(join(dir, 'audio', 'lines.json'))) return 'animation';                        // voicebox_tts.py wrote it
  return 'voice';
}

export const later = (a, b) => STEPS.indexOf(b) > STEPS.indexOf(a);
