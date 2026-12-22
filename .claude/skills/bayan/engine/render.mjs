// Usage:
//   node render.mjs stills 0.5,3,7.2 out_dir      -> PNG stills
//   node render.mjs video out.mp4 [fps] [from] [to] -> frames piped to ffmpeg (no audio)
//   node render.mjs suri [step]                     -> checks the planned reel every step s (0.25) without drawing:
//                                                      prints the problems, writes suri.json, exits 1 on any MALI and
//                                                      2 when the check itself fails (`suri: error: …`)
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { W, H, Q } from './src/frame.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url)); // decodes %20 etc., so paths with spaces work
const [mode, a, b, c, d, e] = process.argv.slice(2);
// suri: a check that breaks never reads as a bad reel. Whatever stops the check itself (a bad step, a browser or a page
// that never comes up, a main.js without the check, a broken suri.js, a file it cannot write) prints `suri: error: …`
// and exits 2; exit 1 is only ever a MALI. suri.js is loaded only here, so a broken one never stops stills or video.
const SURI = mode === 'suri';
const short = e => String(e?.message ?? e).replace(/^page\.\w+: /, '').split('\n')[0].replace(/https?:\/\/127\.0\.0\.1:\d+\//g, '');
const suriFail = why => { console.log(`suri: error: ${why}`); process.exit(2); };
let STEP, pagsamahin, buod;
if (SURI) {
  for (const ev of ['uncaughtException', 'unhandledRejection']) process.on(ev, e => suriFail(short(e)));
  STEP = Number(a || .25);
  if (!(STEP > 0)) suriFail(`the step must be a number of seconds above 0, not "${a}"`);
  ({ pagsamahin, buod } = await import('./src/suri.js').catch(e => suriFail(`src/suri.js could not be loaded: ${short(e)}`)));
}
const types = { '.html': 'text/html', '.js': 'text/javascript', '.woff2': 'font/woff2', '.m4a': 'audio/mp4' };
const server = http.createServer((req, res) => {
  let p;
  try { p = path.resolve(ROOT, '.' + path.posix.normalize('/' + decodeURIComponent(req.url.split('?')[0]))); } catch { res.writeHead(400); res.end(); return; }
  // only serve files inside the engine folder
  if (p.includes('\0') || (p !== ROOT && !p.startsWith(ROOT + path.sep))) { res.writeHead(403); res.end(); return; }
  fs.readFile(p, (e, d) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); res.end(d); });
}).listen(0, '127.0.0.1'); // loopback only: the render server never needs to be reachable from the network
if (!server.listening) await new Promise((ok, fail) => { server.once('listening', ok); server.once('error', fail); });
const port = server.address().port;

// GL=swiftshader forces software WebGL (slow, but works on machines without a usable GPU)
const GL = process.env.GL === 'swiftshader' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--enable-gpu'];
// On Windows use the installed Chrome, falling back to Playwright's Chromium when it isn't there.
// ANIM_BROWSER=msedge / chrome / bundled picks one (not BROWSER: many Linux shells already set that to e.g. firefox).
const BR = process.env.ANIM_BROWSER || (process.platform === 'win32' ? 'chrome' : 'bundled');
const launch = br => chromium.launch({ ...(br === 'bundled' ? {} : { channel: br }), args: [...GL, '--ignore-gpu-blocklist'] });
const browser = await launch(BR).catch(e => {
  if (process.env.ANIM_BROWSER || BR === 'bundled') throw e;
  console.log(`[render] could not start ${BR}; using Playwright's Chromium`);
  return launch('bundled');
});
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: Q });
// suri: errors seen while the page loads and during the pass are findings, not log lines (a failed load names its file;
// the browser's own favicon request is not the reel's)
const pageErrors = [];
const local = u => (u || '').replace(/^https?:\/\/127\.0\.0\.1:\d+\//, '');
page.on('console', m => {
  if (SURI) {
    const u = m.location()?.url;
    if (m.type() === 'error' && !/\/favicon\.ico$/.test(u || '')) pageErrors.push(m.text() + (/^Failed to load/.test(m.text()) && u ? ` (${local(u)})` : ''));
    return;
  }
  if (m.type() === 'error' || m.type() === 'warning') console.log('[page]', m.text());
});
page.on('pageerror', e => { if (SURI) pageErrors.push(e.message); else console.log('[pageerror]', e.message); });
await page.goto(`http://127.0.0.1:${port}/index.html?render=1`);
await page.waitForFunction(() => window.renderAt && window.ready).catch(e => {
  // suri kept them for the report: they say why the page never came up
  if (SURI) suriFail(`the page never came up: ${[...pageErrors, short(e)].join(' | ')}`);
  throw e;
});
await page.evaluate(() => window.ready);
const shot = () => page.screenshot({ clip: { x: 0, y: 0, width: W, height: H }, type: 'png' });

if (SURI) {
  if (await page.evaluate(() => typeof window.suri) !== 'function')
    suriFail("this reel's main.js has no check (copy main.js, kamera.js, suri.js, tauhan.js and render.mjs from the engine)");
  const step = STEP, dur = await page.evaluate(() => window.DURATION), samples = [];
  if (!(dur > 0)) suriFail(`the reel has no length (DURATION ${dur})`);
  const T0 = Date.now();
  let failed = 0;
  for (let i = 0; i * step < dur - 1e-9; i++) {
    const t = +(i * step).toFixed(4);
    const s = await page.evaluate(t => window.suri(t), t)   // the check itself broke here: say so, go on
      .catch(e => { failed++; return { t, shot: '?', findings: [{ check: 'suri', who: 'page', value: `the check failed here: ${e.message.replace(/^page\.evaluate: /, '').split('\n').slice(0, 2).map(l => l.trim()).join(' ').replace(/https?:\/\/127\.0\.0\.1:\d+\//g, '')}`, mali: false }] }; });
    for (const m of pageErrors.splice(0)) s.findings.push({ check: 'error', who: 'page', value: m, mali: true });
    samples.push(s);
  }
  await page.waitForTimeout(300);                       // a late one (a texture that failed to load) goes on the last moment
  for (const m of pageErrors.splice(0)) samples.at(-1)?.findings.push({ check: 'error', who: 'page', value: m, mali: true });
  // a pass that checked nothing is not a clean pass: every moment broke the check, or no moment that posed found anyone
  // (a tauhan.js without the mark, or a reel that really has no people). Its ranges are still reported, a MALI among
  // them still exits 1, and only then does the error exit 2.
  const posed = samples.filter(s => typeof s.tao === 'number');
  const none = failed === samples.length ? `the check failed at every moment (${samples[0]?.findings[0]?.value ?? 'no moments'})`
    : posed.length && !posed.some(s => s.tao > 0) ? 'no people found: if this reel really has none, that is fine (if it has, its tauhan.js is without the mark)'
    : null;
  const ranges = pagsamahin(samples, step);
  const mali = ranges.filter(r => r.level === 'MALI').length;
  try {
    fs.writeFileSync(path.join(ROOT, 'suri.json'), JSON.stringify({ step, duration: dur, mali, babala: ranges.length - mali, ranges }, null, 1) + '\n');
  } catch (e) { suriFail(`suri.json could not be written: ${short(e)}`); }
  console.log(buod(ranges));
  console.log(`(${samples.length} moments in ${((Date.now() - T0) / 1000).toFixed(1)} s)`);
  if (mali) process.exitCode = 1;
  else if (none) { console.log(`suri: error: ${none}`); process.exitCode = 2; }
} else if (mode === 'stills') {
  fs.mkdirSync(b, { recursive: true });
  for (const t of a.split(',').map(Number)) {
    const t0 = Date.now();
    await page.evaluate(t => window.renderAt(t), t);
    fs.writeFileSync(path.join(b, `t_${t.toFixed(2)}.png`), await shot());
    console.log('still', t, Date.now() - t0, 'ms');
  }
} else {
  const fps = Number(b || 30), dur = await page.evaluate(() => window.DURATION);
  const from = Number(c || 0), to = Math.min(Number(d || dur), dur);
  const n0 = Math.round(from * fps), n1 = Math.floor(to * fps);
  const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', a], { stdio: ['pipe', 'inherit', 'inherit'] });
  const T0 = Date.now();
  for (let n = n0; n < n1; n++) {
    await page.evaluate(t => window.renderAt(t), n / fps);
    const buf = await shot();
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (n % 30 === 0) console.log(`frame ${n}/${n1} ${((Date.now() - T0) / (n - n0 + 1)).toFixed(0)} ms/frame`);
  }
  ff.stdin.end();
  await new Promise(r => ff.on('close', r));
}
await browser.close();
server.close();
