// The camera's path through a painting, as plain math with no three.js, so it can be tested
// (../../test/galaw.test.mjs). pinta.js's shader does the same mapping for every pixel, with the picture's depth.
//
// Picture points are [x, y] from the top left, 0..1. Frame points too: [0, 0] is the frame's top left.
// A shot's move (`galaw`):
//   zoom      1 fills the frame; 1.3 is closer
//   look      the picture point at the frame's centre, [.5, .5] by default
//   parallax  [x, y]: how far near things slide against far ones (about .01 to .04), the camera moving sideways or up
//   dolly     the camera pushing in (> 0) or pulling out (< 0) through the depth: near things grow faster (about .1 to .3)
//   focus     the depth that stays put under parallax and dolly, 0 (far) .. 1 (near); .5 by default
//   roll      degrees the frame turns
//   shake     how far the camera shakes, in picture widths (.004 a tremor, .015 an earthquake)
// Each is a constant, [from, to] across the shot at a steady pace, keyframes [[t, value], ...] in shot seconds
// (eased), or a function of the shot's time. For look and parallax, a constant is [x, y] and from/to is
// [[x0, y0], [x1, y1]].
// The camera never shows past the picture's edge: it zooms in just enough for the parallax, dolly and roll asked for,
// and a look too near an edge slides only as far as the picture allows.

import { W, H } from './frame.js';

export const FRAME = W / H;   // the frame's width over its height

const isNum = v => typeof v === 'number';
const lerp = (a, b, k) => a + (b - a) * k;
const mix = (a, b, k) => (Array.isArray(a) ? a.map((x, i) => lerp(x, b[i], k)) : lerp(a, b, k));
const smooth = k => k * k * (3 - 2 * k);
const clamp = (k, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, k));

function keys(k, t) {
  if (t <= k[0][0]) return k[0][1];
  for (let i = 0; i < k.length - 1; i++) {
    if (t <= k[i + 1][0]) return mix(k[i][1], k[i + 1][1], smooth((t - k[i][0]) / (k[i + 1][0] - k[i][0])));
  }
  return k[k.length - 1][1];
}

// A value at shot time lt of a shot dur seconds long (see above). vec: the value is a point [x, y].
export function at(spec, lt, dur, vec = false) {
  if (spec == null) return undefined;
  if (typeof spec === 'function') return spec(lt);
  if (!Array.isArray(spec)) return spec;
  const steady = () => mix(spec[0], spec[1], clamp(lt / dur));
  if (!vec) return isNum(spec[0]) ? steady() : keys(spec, lt);
  if (isNum(spec[0])) return [...spec];
  return Array.isArray(spec[0][1]) ? keys(spec, lt) : steady();
}

// Picture heights in one frame height at zoom 1: the picture fills the frame (it may be cut at the sides, or at the
// top and bottom if it is narrower than the frame).
const fill = aspect => (aspect > FRAME ? 1 : aspect / FRAME);
// A tremor that is the same at the same moment, within -1..1.
const wobble = (t, k) => 0.6 * Math.sin(t * 31.7 + k * 1.3) + 0.4 * Math.sin(t * 47.3 + k * 2.9);

// The camera at shot time lt, for a picture `aspect` wide (its width over its height).
export function view(g = {}, lt = 0, dur = 1, aspect = FRAME) {
  const v = {
    zoom: at(g.zoom, lt, dur) ?? 1,
    look: at(g.look, lt, dur, true) ?? [0.5, 0.5],
    parallax: at(g.parallax, lt, dur, true) ?? [0, 0],
    dolly: clamp(at(g.dolly, lt, dur) ?? 0, -0.5, 0.5),
    focus: clamp(at(g.focus, lt, dur) ?? 0.5),
    roll: ((at(g.roll, lt, dur) ?? 0) * Math.PI) / 180,
  };
  // the frame's half size, turned by the roll, in picture widths and heights at zoom 1
  const s = fill(aspect), c = Math.abs(Math.cos(v.roll)), n = Math.abs(Math.sin(v.roll));
  const hx = ((FRAME / 2) * c + 0.5 * n) * s / aspect, hy = ((FRAME / 2) * n + 0.5 * c) * s;
  const m = Math.max(v.focus, 1 - v.focus);                     // the furthest any depth is from the focus
  const rx = 0.5 - Math.abs(v.parallax[0]) * m, ry = 0.5 - Math.abs(v.parallax[1]) * m;
  const slack = 1 - Math.abs(v.dolly) * m;                     // how much the dolly can shrink the zoom
  v.zoom = Math.max(v.zoom, hx / (rx * slack), hy / (ry * slack));
  const shake = at(g.shake, lt, dur) ?? 0;
  const kmin = v.zoom * slack, lx = Math.max(0, rx - hx / kmin), ly = Math.max(0, ry - hy / kmin);
  v.look = [clamp(v.look[0] + shake * wobble(lt, 1), 0.5 - lx, 0.5 + lx), clamp(v.look[1] + shake * wobble(lt, 2), 0.5 - ly, 0.5 + ly)];
  return v;
}

// The picture point a frame point shows, for a pixel at depth d (0 far .. 1 near).
export function toPicture(v, [fx, fy], d, aspect) {
  const s = fill(aspect), c = Math.cos(v.roll), n = Math.sin(v.roll);
  const ax = (fx - 0.5) * FRAME, ay = fy - 0.5;
  const px = ax * c - ay * n, py = ax * n + ay * c;
  const k = v.zoom * (1 + v.dolly * (d - v.focus));
  return [v.look[0] + (px * s) / aspect / k + v.parallax[0] * (d - v.focus), v.look[1] + (py * s) / k + v.parallax[1] * (d - v.focus)];
}

// The frame point that shows a picture point at depth d: where to draw a glow, a spark or a label on the picture.
export function toFrame(v, [x, y], d, aspect) {
  const s = fill(aspect), c = Math.cos(v.roll), n = Math.sin(v.roll);
  const k = v.zoom * (1 + v.dolly * (d - v.focus));
  const px = ((x - v.look[0] - v.parallax[0] * (d - v.focus)) * k * aspect) / s, py = ((y - v.look[1] - v.parallax[1] * (d - v.focus)) * k) / s;
  return [(px * c + py * n) / FRAME + 0.5, -px * n + py * c + 0.5];
}

// A moving picture (buhay.py) is a clip of 24 frames a second. The frame to show at shot time lt: rate .5 plays it at
// half speed, from (seconds into the clip) carries on a clip the last shot played, and past its end it holds the last
// frame.
export const CLIP_FPS = 24;
export const frameAt = (lt, count, rate = 1, from = 0) =>
  Math.min(count - 1, Math.max(0, Math.floor((from + lt * rate) * CLIP_FPS + 1e-9)));
