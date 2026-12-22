// Turns a reel folder to 16:9 (YouTube): its engine then draws every frame at a real 1920 x 1080, with the camera and the
// captions laid out for a wide picture. Run it once, right after the engine is copied into the folder:
//
//   node pahiga.mjs <reel folder>
//
// bayan and pinta read their frame from src/frame.js, so only that changes. stick-figure and zach-d-films come from
// claude-animation-skills and know only 9:16: their copies in the reel folder are changed line by line. A line that is not
// there (a main.js copied from an older reel, an engine updated since) stops it with that line's name, and then no file is
// changed. A line already turned is left as it is, so run it again after copying files in from an older reel.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

// [file, what the line is, what to find, what it becomes (also how a line already turned is known)]
const FRAME_JS = [['src/frame.js', 'the frame', /RATIO = '9:16'/, "RATIO = '16:9'"]];

// a canvas of 1920 x 1080 whose world is the same size: its middle is (960, 540)
const STICK = [
  ['web/lib.js', 'the canvas size', /const W = 1080, H = 1920,/, 'const W = 1920, H = 1080,'],
  ['web/env.js', "applyCam's middle", /-\(540 \+ \(cam\.x - 540\) \* depth\), -\(960 \+ \(cam\.y - 960\) \* depth\)/,
    '-(960 + (cam.x - 960) * depth), -(540 + (cam.y - 540) * depth)'],
  ['web/main.js', "the captions' place", /ctx\.translate\(540, 13\d\d\)/, 'ctx.translate(960, 950)'],
  ['web/main.js', 'the vignette', /createRadialGradient\(540, 900, 500, 540, 960, 1250\)/, 'createRadialGradient(960, 520, 620, 960, 540, 1300)'],
];

const ZACH = [
  ['src/main.js', 'the frame size', /const W = 720, H = 1280;/, 'const W = 1280, H = 720;'],
  ['src/main.js', 'the pixel ratio', /renderer\.setPixelRatio\(1\);/, 'renderer.setPixelRatio(1.5);'],
  ['src/main.js', 'the composer', /const composer = new EffectComposer\(renderer, rt\);(?! composer\.setSize)/,
    'const composer = new EffectComposer(renderer, rt); composer.setSize(W, H);'],
  ['src/main.js', 'the vignette', /q\.x \*= 0\.5625;/, 'q.y *= 0.5625;'],
  // the blur is measured in frame widths: a wide frame takes less of it for the same softness
  ['src/main.js', 'the lens', /aperture\.value = dof\.aperture;/, 'aperture.value = dof.aperture * .3164;'],
  ['src/main.js', "the blur's limit", /maxblur\.value = dof\.maxblur \?\? 0\.012;/, 'maxblur.value = (dof.maxblur ?? 0.012) * .3164;'],
  ['render.mjs', 'the page size', /viewport: \{ width: 720, height: 1280 \}/, 'viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5'],
  ['render.mjs', 'the screenshot size', /width: 720, height: 1280 \}, type/, 'width: 1280, height: 720 }, type'],
  ['index.html', 'the stage size', /width: 720px; height: 1280px;/, 'width: 1280px; height: 720px;'],
  ['index.html', "the captions' place", /top: 968px;/, 'top: 608px;'],
  ['index.html', 'the time label', /left: 730px;/, 'left: 1290px;'],
];

export function pahiga(dir) {
  const at = f => join(dir, f);
  const read = f => readFileSync(at(f), 'utf8');
  const engine = existsSync(at('src/frame.js')) ? ['bayan or pinta', FRAME_JS]
    : existsSync(at('web/lib.js')) ? ['stick-figure', STICK]
    : existsSync(at('src/main.js')) ? ['zach-d-films', ZACH] : null;
  if (!engine) throw new Error(`no engine in ${dir}: copy it there first`);
  const [name, changes] = engine;
  const files = new Map();
  for (const [file, what, find, put] of changes) {
    const text = files.get(file) ?? read(file);
    if (!find.test(text) && text.includes(put)) continue;
    if (!find.test(text)) throw new Error(`${file}: ${what} is not where it was (${find}); nothing was changed. Set it for 1920x1080 by hand`);
    files.set(file, text.replace(find, put));
  }
  if (!files.size) return `${name}: already 16:9`;
  for (const [file, text] of files) writeFileSync(at(file), text);
  return `${name}: now 16:9 (1920x1080)`;
}

if (basename(process.argv[1] ?? '') === 'pahiga.mjs') {
  if (!process.argv[2]) { console.error('usage: node pahiga.mjs <reel folder>'); process.exit(2); }
  try { console.log(pahiga(process.argv[2])); } catch (e) { console.error(`pahiga: ${e.message}`); process.exit(1); }
}
