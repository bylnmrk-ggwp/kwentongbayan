// The reel's frame, the one place that says it: main.js, render.mjs and the camera math all read it from here.
//   '9:16'  TikTok, Reels, Shorts: 720 x 1280 px, enlarged to 1080 x 1920 by the last ffmpeg line
//   '16:9'  YouTube: 1280 x 720 px drawn at 1.5 times, so every frame is a real 1920 x 1080
// A 16:9 reel is turned with `node "$VS/pahiga.mjs" <reel folder>` (viral-short's SKILL.md, "16:9"), never by hand.
export const RATIO = '9:16';

const LAKI = { '9:16': [720, 1280, 1], '16:9': [1280, 720, 1.5] };
if (!LAKI[RATIO]) throw new Error(`frame.js: no such frame "${RATIO}"`);
// W x H: the layout every pixel number in a reel counts in (captions, ui layers). Q: real pixels for each of them.
export const [W, H, Q] = LAKI[RATIO];
export const PAHIGA = W > H;
