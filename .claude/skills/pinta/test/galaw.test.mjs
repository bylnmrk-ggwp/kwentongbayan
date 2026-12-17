// The camera's path through a painting (engine/src/galaw.js): run with  node --test .claude/skills/pinta/test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { at, view, toFrame, toPicture, frameAt, FRAME } from '../engine/src/galaw.js';

const PIC = 768 / 1344;                                  // what paint.py paints
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`);
// every corner of the frame lands inside the picture, for any depth
const inside = (v, aspect = PIC) => {
  for (const fx of [0, 1]) for (const fy of [0, 1]) for (const d of [0, 0.5, 1]) {
    const [x, y] = toPicture(v, [fx, fy], d, aspect);
    assert.ok(x >= -1e-9 && x <= 1 + 1e-9 && y >= -1e-9 && y <= 1 + 1e-9, `corner ${fx},${fy} at depth ${d} sees ${x}, ${y}`);
  }
};

test('a value over a shot: a constant, from and to at a steady pace, keyframes, or a function', () => {
  assert.equal(at(1.1, 2, 4), 1.1);
  near(at([1, 1.2], 1, 4), 1.05);
  near(at([1, 1.2], 9, 4), 1.2);
  assert.equal(at([[0, 1], [2, 1.5], [4, 1.5]], 3, 4), 1.5);
  near(at([[0, 1], [2, 1.5]], 1, 4), 1.25);
  assert.equal(at(t => t * 2, 3, 4), 6);
  assert.deepEqual(at([0.4, 0.6], 1, 4, true), [0.4, 0.6], 'a point is a constant');
  assert.deepEqual(at([[0.5, 0.2], [0.5, 0.8]], 2, 4, true), [0.5, 0.5], 'two points: from and to');
  assert.deepEqual(at([[0, [0.5, 0.2]], [4, [0.5, 0.8]]], 2, 4, true), [0.5, 0.5], 'keyframes of points');
  assert.equal(at(undefined, 1, 4), undefined);
});

test('with no move the frame shows the middle of the picture, filled edge to edge', () => {
  const v = view({}, 0, 3, PIC);
  near(v.zoom, 1);
  assert.deepEqual(v.look, [0.5, 0.5]);
  const [x0, y0] = toPicture(v, [0, 0], 0.5, PIC), [x1, y1] = toPicture(v, [1, 1], 0.5, PIC);
  near(y0, 0); near(y1, 1);
  near(x1 - x0, FRAME / PIC);
});

test('a picture point and the frame point that shows it map back and forth, at any depth', () => {
  const v = view({ zoom: 1.3, look: [0.45, 0.6], parallax: [0.02, -0.01], dolly: 0.1, roll: 3 }, 1, 3, PIC);
  for (const d of [0, 0.3, 1]) {
    const p = [0.41, 0.66];
    const [x, y] = toPicture(v, toFrame(v, p, d, PIC), d, PIC);
    near(x, p[0], 1e-9); near(y, p[1], 1e-9);
  }
});

test('a camera move never shows past the edge of the picture: it zooms in just enough, and a look too far out stops at the edge', () => {
  inside(view({ zoom: 1, parallax: [0.03, 0.02] }, 0, 3, PIC));
  inside(view({ zoom: 1, dolly: 0.2 }, 0, 3, PIC));
  inside(view({ zoom: 1, roll: 6 }, 0, 3, PIC));
  inside(view({ zoom: 1.1, look: [0.05, 0.98], parallax: [0.02, 0], dolly: -0.15, roll: -4, shake: 0.01 }, 0.7, 3, PIC));
  inside(view({ zoom: 1.4, look: [0.9, 0.1] }, 0, 3, 1.2), 1.2);
  const v = view({ zoom: 1.5, look: [0.99, 0.5] }, 0, 3, PIC);
  near(v.zoom, 1.5);
  assert.ok(v.look[0] < 0.99 && v.look[0] > 0.5, 'the look slides as far right as the picture allows');
  near(view({ zoom: 1.2, look: [0.5, 0.45] }, 0, 3, PIC).look[1], 0.45);
});

test('a shake moves the camera a little, the same way at the same moment, so any frame can be drawn alone', () => {
  const a = view({ zoom: 1.2, shake: 0.01 }, 1.234, 3, PIC), b = view({ zoom: 1.2, shake: 0.01 }, 1.234, 3, PIC);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.look, [0.5, 0.5]);
  assert.ok(Math.abs(a.look[0] - 0.5) <= 0.01 && Math.abs(a.look[1] - 0.5) <= 0.01);
});

test('a moving picture shows the clip frame of the moment, slower or faster, and holds its last frame', () => {
  assert.equal(frameAt(0, 81), 0);
  assert.equal(frameAt(1, 81), 24);
  assert.equal(frameAt(1, 81, 0.5), 12);
  assert.equal(frameAt(10, 81), 80);
  assert.equal(frameAt(-1, 81), 0);
  assert.equal(frameAt(0.999, 81), 23);
});

test('a shot can carry on a clip the last shot played, from a second into it', () => {
  assert.equal(frameAt(0, 81, 1, 2), 48);
  assert.equal(frameAt(0.5, 81, 0.5, 2), 54);
  assert.equal(frameAt(0, 81, 1, 9), 80);
});
