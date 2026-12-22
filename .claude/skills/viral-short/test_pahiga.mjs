// pahiga.mjs turns a copy of each engine to 16:9: run with  node --test .claude/skills/viral-short/test_pahiga.mjs
// (stick-figure and zach-d-films need claude-animation-skills, from setup.ps1)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { pahiga } from './pahiga.mjs';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url)), KIT = join(ROOT, 'claude-animation-skills');
const ENGINES = {
  bayan: join(ROOT, '.claude/skills/bayan/engine'), pinta: join(ROOT, '.claude/skills/pinta/engine'),
  'stick-figure': join(KIT, 'skills/stick-figure/engine/template'), 'zach-d-films': join(KIT, 'skills/zach-d-films/engine'),
};
const copy = name => {
  const dir = mkdtempSync(join(tmpdir(), 'kb-pahiga-'));
  cpSync(ENGINES[name], dir, { recursive: true, filter: f => !f.includes('node_modules') });
  return dir;
};
const load = (dir, f) => import(pathToFileURL(join(dir, f)).href);

for (const name of Object.keys(ENGINES)) {
  test(`${name}: turned once, then left as it is`, { skip: !existsSync(ENGINES[name]) }, () => {
    const dir = copy(name);
    assert.match(pahiga(dir), /now 16:9 \(1920x1080\)/);
    assert.match(pahiga(dir), /already 16:9/);
  });
}

test('the engines stay 9:16 until a reel is turned', async () => {
  for (const name of ['bayan', 'pinta']) {
    const f = await load(ENGINES[name], 'src/frame.js');
    assert.deepEqual([f.RATIO, f.W, f.H, f.Q, f.PAHIGA], ['9:16', 720, 1280, 1, false], name);
    const dir = copy(name); pahiga(dir);
    const w = await load(dir, 'src/frame.js');
    assert.deepEqual([w.W * w.Q, w.H * w.Q, w.PAHIGA], [1920, 1080, true], name);
  }
});

test('a file copied in from an older reel after the turn is turned by a second run', { skip: !existsSync(KIT) }, () => {
  const dir = copy('stick-figure'); pahiga(dir);
  cpSync(join(ENGINES['stick-figure'], 'web/main.js'), join(dir, 'web/main.js'));
  assert.match(pahiga(dir), /now 16:9/);
  assert.match(readFileSync(join(dir, 'web/main.js'), 'utf8'), /translate\(960, 950\)/);
});

test('a line that is not there stops it, and no file is changed', { skip: !existsSync(KIT) }, () => {
  const dir = copy('stick-figure'), env = join(dir, 'web/env.js'), lib = readFileSync(join(dir, 'web/lib.js'), 'utf8');
  writeFileSync(env, readFileSync(env, 'utf8').replace('(cam.x - 540)', '(cam.x - 500)'));
  assert.throws(() => pahiga(dir), /web\/env\.js: applyCam's middle/);
  assert.equal(readFileSync(join(dir, 'web/lib.js'), 'utf8'), lib);
  assert.throws(() => pahiga(mkdtempSync(join(tmpdir(), 'kb-pahiga-'))), /no engine/);
});

test('bayan in 16:9: a framed person keeps their size against the height, faces above the captions, two people fit', { skip: !existsSync(KIT) }, async () => {
  const dir = copy('bayan'); pahiga(dir);
  symlinkSync(join(KIT, 'kit/node_modules'), join(dir, 'node_modules'), 'junction');
  const K = await load(dir, 'src/kamera.js'), THREE = await load(dir, 'node_modules/three/build/three.module.js');
  const cam = new THREE.PerspectiveCamera();
  const a = new THREE.Vector3(-1.2, 1.4, 0), b = new THREE.Vector3(1.2, 1.4, 0);
  for (const size of Object.keys(K.SIZE)) {
    K.apply(cam, K.frame(a, { size }));
    const [x, y] = K.screen(cam, a);
    assert.ok(Math.abs(x - 640) < 1 && Math.abs(y - K.FACE_Y[size] * 720) < 1 && y < K.CAP_TOP, `${size}: ${x}, ${y}`);
  }
  K.apply(cam, K.frame([a, b], { size: 'ms' }));
  for (const p of [a, b]) { const [x, y] = K.screen(cam, p); assert.ok(x > 100 && x < 1180 && y < K.CAP_TOP, `${x}, ${y}`); }
});
