import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { STEPS, renderStep } from '../lib/progress.mjs';

const SLUG = 'ang-alamat-ng-bakunawa-1085af';
let dir;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'kb-progress-')); });
const file = (...p) => { mkdirSync(join(dir, ...p.slice(0, -1)), { recursive: true }); writeFileSync(join(dir, ...p), 'x'); };

test('the steps, in order', () => {
  assert.deepEqual(STEPS, ['voice', 'animation', 'frames', 'post', 'upload']);
});

test('an empty or missing folder is still recording the voice', () => {
  assert.equal(renderStep(dir, SLUG), 'voice');
  assert.equal(renderStep(join(dir, 'not-yet'), SLUG), 'voice');
});

test("the template's own audio files don't count as a recorded voice", () => {
  file('audio', 'vo_kokoro.wav');
  file('audio', 'words_ref.json');
  assert.equal(renderStep(dir, SLUG), 'voice');
});

test('a recorded voice moves it to the animation', () => {
  file('audio', 'lines.json');
  assert.equal(renderStep(dir, SLUG), 'animation');
});

test('video pieces or the silent video mean the frames are being drawn', () => {
  file('audio', 'lines.json');
  mkdirSync(join(dir, 'seg'));
  assert.equal(renderStep(dir, SLUG), 'frames');
  const other = mkdtempSync(join(tmpdir(), 'kb-progress-'));
  writeFileSync(join(other, 'silent.mp4'), 'x');
  assert.equal(renderStep(other, SLUG), 'frames');
});

test('the finished video moves it to the titles and caption', () => {
  file('audio', 'lines.json');
  mkdirSync(join(dir, 'seg'));
  file(`${SLUG}.mp4`);
  assert.equal(renderStep(dir, SLUG), 'post');
});
