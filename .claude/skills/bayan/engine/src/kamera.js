// Camera moves and framing for bayan reels (9:16, 720x1280, or 16:9, 1280x720: frame.js). Every move is a pure function of the shot's local time t
// (a render can start mid-shot) and returns a kuha, a camera setting:
//   { pos, look, fov, roll, up?, fp? (the subject, for focus), focus?, ap? (aperture: depth of field on), maxblur?, ui? }
// apply(camera, kuha) puts it on the camera and returns what update() hands back: return { ...apply(c, K), bloom: .6 }.
// Subjects (`who`) are people from tao(), { p, upo: true } for a seated one, Vector3 points, or an array of them.
// Measured grammar (references/claude-animated-shorts/references/reports/motion.md, the owner's reels 2026-12-16):
// moves ease in and out (no snaps), the camera is already moving when a shot starts and keeps creeping in on holds,
// impacts are 6-8 frame kicks that flip sign every frame, whips are short and smeared.
import * as THREE from 'three';
import { mat, std, mesh, rng } from './bayan.js';
import { uloNg } from './lakad.js';
import { W, H, Q, PAHIGA } from './frame.js';

export { W, H };
export const ASPECT = W / H;
// captions grow up to about y 875 (16:9: one line, from y 610): faces stay above this (px from the top)
export const CAP_TOP = PAHIGA ? 595 : 860;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, k) => a + (b - a) * k;
const range = (t, a, b) => clamp((t - a) / (b - a));
const smooth = k => { k = clamp(k); return k * k * (3 - 2 * k); };
const tanH = fov => Math.tan(fov * Math.PI / 360);
const pair = (v, d) => Array.isArray(v) ? v : [v ?? d, v ?? d];
const v3 = x => x == null ? V() : x.isVector3 ? x.clone() : Array.isArray(x) ? V(...x) : x.isObject3D ? x.getWorldPosition(V()) : V(x.x, x.y, x.z);
const call = (f, t) => typeof f === 'function' ? f(t) : f;

// ---------- eases ----------
// a soft move: it starts already moving at v0 of its mean speed and lands at v1 (0, 0 is smoothstep; 1, 1 linear). Past
// the end it keeps creeping a little (no dead stop); before the start it holds. A move that starts mid-shot wants v0 = 0.
export function glide(k, v0 = .5, v1 = .3) {
  if (k <= 0) return 0;
  if (k >= 1) { const tau = .35; return 1 + v1 * tau * (1 - Math.exp(-(k - 1) / tau)); }
  const a = v0 + v1 - 2, b = 3 - 2 * v0 - v1;
  return ((a * k + b) * k + v0) * k;
}
// overshoots by about 4% and settles (the end of a whip)
const outBack = k => { const x = clamp(k) - 1; return 1 + 2 * x * x * x + x * x; };
// a whip: speeds up hard, flies, lands with a little overshoot (speed matches at the middle)
const whipK = u => { u = clamp(u); return u < .5 ? .5 * (2 * u) ** 4 : .5 + .5 * outBack(2 * u - 1); };

// ---------- subjects ----------
// the centre of a card's head in the world; with `from` (a camera position) it follows the card's lean toward that camera
// (a card leans back about its feet toward a camera above its middle, up to p.maxTilt), as main.js will turn it.
// upo: how seated, true (or 1) seated, a fraction part way down or up (lakad.js upoTayo's k; the card drops .2 x upo of
// the height). o (kilos.js's at(t) gives all of these for a sequence): lean (rad, + forward) with papunta (the heading):
// the body bent forward at the hips, as a sit move leans; higa (0..1) with ulo (the head's heading, as tauhan.js set()):
// lying back about the hips, which sit on the surface (root.y = surface - upoTaas; upo, if given, is the pose under it:
// by default seated). Without higa, a person tauhan.js last drew lying (P.pose.higa) is read as drawn
export function face(p, from, upo, o = {}) {
  if (!p.root) return v3(p);
  return faceAt(p, p.root.getWorldPosition(V()), from, upo, o);
}
// face() for p standing at wp (their feet, a Vector3 it changes and returns), wherever the root is now. The head is the
// one the person's look draws (lakad.js uloNg: a tao()'s own P.uloTaas and P.uloR, a stand-in's look, else the older
// looks'); R, which a lying head rests on, is the radius with the hair (P.uloR: the back of the head on the mat is hair)
function faceAt(p, wp, from, upo, { higa, ulo, lean: yuko, papunta } = {}) {
  const T = p.taas, { gitna: H0, R } = uloNg(p);
  const drawn = typeof p.pose?.higa === 'number' ? p.pose : null;
  const hh = clamp(+(higa ?? drawn?.higa ?? 0) || 0);
  const u = upo === true ? 1 : clamp(+upo || 0), u0 = hh > 0 && upo == null ? 1 : u;
  const h = (H0 - .2 * u0) * T;
  let lean = V(0, h, 0);
  if (from) {
    const d = v3(from).sub(wp), hz = Math.hypot(d.x, d.z) || 1e-6;
    const th = clamp(Math.atan2(d.y - T * .5, hz), 0, p.maxTilt ?? .75);
    lean = V(-d.x / hz * h * Math.sin(th), h * Math.cos(th), -d.z / hz * h * Math.sin(th));
  }
  const hips = (p.upoTaas ?? .155 * T) + .2 * (1 - u0) * T, L = h - hips;
  // bent forward at the hips (tauhan.js draws a sit move's lean about them): the head goes forward and down
  if (yuko && Number.isFinite(papunta)) lean.add(V(Math.sin(papunta) * L * Math.sin(yuko), -L * (1 - Math.cos(yuko)), Math.cos(papunta) * L * Math.sin(yuko)));
  if (!(hh > 0)) return wp.add(lean);
  // lying: the body turns back about the hips by higa x 90 deg, the head toward ulo, and rests on the surface (its
  // centre about one head radius over it, as tauhan.js lies the big head on its back); the leans fade
  const a = (ulo ?? drawn?.ulo ?? Math.PI), e = hh * Math.PI / 2;
  const head = V(Math.sin(a) * L * Math.sin(e), hips + L * Math.cos(e) + R * Math.sin(e), Math.cos(a) * L * Math.sin(e));
  return wp.add(head.addScaledVector(lean.sub(V(0, h, 0)), 1 - hh));
}
const items = who => [].concat(who).map(w => w?.p?.root ? w : w?.root ? { p: w } : { pt: w });
// (exported for the debug output of main.js's check before the render, window.suri: where the camera aims)
export const headOf = (it, from) => it.p ? face(it.p, from, it.upo, it) : v3(call(it.pt));
// the head as a card draws it, for main.js's check: its centre on the card (ulo, card space: tauhan.js's P.gitnaUlo,
// with the seat drop, a lean, a stoop and a lying head; without it the standing head, lakad.js uloNg's, lowered by
// .2 x upo of the height and by bob), its drawn radius Rl (uloNg's R: P.uloR, with the hair, as the card draws it), and
// in the world its centre (gitna) and the point one radius from it along the card's width (gilid): the two projected
// give the head's size on screen wherever on the card the head is drawn
export function uloNgKard(P, upo = 0, bob = 0) {
  const T = P.taas, { taas: hl0, R: Rl } = uloNg(P);
  const ulo = P.gitnaUlo ? P.gitnaUlo.clone() : V(0, hl0 - (.2 * upo + bob) * T, 0);
  return { ulo, Rl, gitna: P.card.localToWorld(ulo.clone()), gilid: P.card.localToWorld(ulo.clone().add(V(Rl, 0, 0))) };
}
// a point to focus on or aim at: a person (their face), { p, upo, higa, ulo, lean, papunta } (as frame({ p, ...s.at(t) })
// for a kilos.js sequence s), a Vector3, [x, y, z] or an Object3D
export const point = x => x?.root ? face(x) : x?.p?.root ? face(x.p, null, x.upo, x) : v3(x);

// ---------- framing ----------
// frame height in metres at the subject for a 1.6 m adult (scaled to the person: head sizes by the head, the rest by
// height), and where the face centre sits on screen (0 top .. 1 bottom). Captions take y .68-.78.
export const SIZE = { ecu: .8, cu: 1.3, mcu: 1.9, ms: 2.6, fs: 3.4, ws: 7, ews: 16 };
export const FACE_Y = { ecu: .42, cu: .4, mcu: .37, ms: .35, fs: .3, ws: .36, ews: .4 };
const BYHEAD = { ecu: 1, cu: 1, mcu: 1 };
// a head size scales by the head as drawn, hair and all (uloNg's R), against the bare head of a 1.6 m adult in the same
// look: an adult's close-up is as wide as it was before the looks' heads were read (the hair adds 3-4%: a little room
// for a bun or curlers), a child's wider by its bigger head
function scaleOf(list, size) {
  let s = 0;
  for (const it of list) {
    if (!it.p) { s = Math.max(s, 1); continue; }
    s = Math.max(s, BYHEAD[size] ? uloNg(it.p).R / uloNg({ taas: 1.6, look: { estilo: it.p.look?.estilo } }).R : it.p.taas / 1.6);
  }
  return s || 1;
}
const sizeH = (who, size) => typeof size === 'number' ? size : SIZE[size] * scaleOf(items(who), size);

// place a camera so `who` fills the frame. o: size ('ecu' | 'cu' | 'mcu' | 'ms' | 'fs' | 'ws' | 'ews' or the frame
// height in metres at the subject), az (radians around the subject; 0 = camera on its +Z side, + toward +X), el (camera
// elevation seen from the face: + high angle, - low angle), fov, x (subject offset from the centre, -.5..+.5 of the
// width), y (face height on screen, 0..1; defaults keep faces above the captions), roll, d (force the distance), fill
// (how much of the width a group may take, .84). Two or more people widen the frame until all of them fit.
export function frame(who, o = {}) {
  const list = items(who);
  const fov = o.fov ?? 38, tf = tanH(fov);
  const az = o.az ?? 0, el = o.el ?? .05;
  const size = o.size ?? (list.length > 1 ? 'fs' : 'ms');
  let Hm = sizeH(who, size);
  const y = o.y ?? (typeof size === 'number' ? .42 : FACE_Y[size]), x = o.x ?? 0;
  const back = V(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  const right = V(Math.cos(az), 0, -Math.sin(az));
  let pos = null, A = null;
  for (let it = 0; it < 3; it++) {                 // the lean depends on the camera and the camera on the faces
    const F = list.map(i => headOf(i, pos));
    A = F.reduce((s, f) => s.add(f), V()).divideScalar(F.length);
    if (list.length > 1) {
      let lo = 0, hi = 0, ylo = 0, yhi = 0;
      for (const f of F) { const u = f.clone().sub(A).dot(right); lo = Math.min(lo, u); hi = Math.max(hi, u); ylo = Math.min(ylo, f.y - A.y); yhi = Math.max(yhi, f.y - A.y); }
      const body = .42 * scaleOf(list, 'fs');
      Hm = Math.max(Hm, (hi - lo + 2 * body) / (ASPECT * (o.fill ?? .84)), (yhi - ylo + .7) / .45);
    }
    const d = o.d ?? Hm / (2 * tf);
    pos = A.clone().addScaledVector(back, d);
    pos.y = Math.max(pos.y, o.floor ?? .12);
  }
  const f = A.clone().sub(pos).normalize(), r = f.clone().cross(UP).normalize(), u = r.clone().cross(f);
  const Hd = 2 * tf * A.distanceTo(pos);
  const look = A.clone().addScaledVector(u, -(.5 - y) * Hd).addScaledVector(r, -x * Hd * ASPECT);
  return { pos, look, fov, roll: o.roll ?? 0, fp: A, ap: o.ap, maxblur: o.maxblur, H: Hd };
}

// blend two kuha (positions, aims, fov, roll, focus)
export function mix(a, b, k) {
  const kk = clamp(k);
  return { ...(kk < .5 ? a : b), pos: a.pos.clone().lerp(b.pos, k), look: a.look.clone().lerp(b.look, k), fov: lerp(a.fov, b.fov, k),
    roll: lerp(a.roll || 0, b.roll || 0, k), fp: a.fp && b.fp ? a.fp.clone().lerp(b.fp, kk) : a.fp || b.fp,
    focus: a.focus != null && b.focus != null ? lerp(a.focus, b.focus, kk) : undefined };
}

// ---------- the general move ----------
// keys: [[time, { who, size, az, el, fov, x, y, roll }], ...]; a missing value carries over from the key before (y resets
// to the size's default when the size is a preset). Size (zoom) glides in log space, angles round the subject, so a
// change of az is an arc and a change of size a dolly in or out. A new `who` travels the aim from one subject to the next.
// The first segment starts already moving when its key is at t <= 0 (o.v0, .5), inner keys land softly, the last one
// lands at o.v1 (.3) and creeps on. o.creep (.03 a second) keeps pushing in slowly the whole shot. o.ap turns on focus.
export function move(t, keys, o = {}) {
  const ks = []; let cur = { size: 'ms', az: 0, el: .05, fov: 38, x: 0, roll: 0, y: null };
  for (const [tk, P] of keys) {
    const preset = P.size != null && typeof P.size !== 'number';
    cur = { ...cur, ...P };
    const y = P.y ?? (preset || cur.y == null ? (typeof cur.size === 'number' ? .42 : FACE_Y[cur.size]) : cur.y);
    cur.y = y;
    ks.push({ ...cur, t: tk, Hm: sizeH(cur.who, cur.size) });
  }
  let i = 0; while (i < ks.length - 2 && t >= ks[i + 1].t) i++;
  const a = ks[i], b = ks[Math.min(i + 1, ks.length - 1)];
  let k = 0;
  if (b !== a) {
    const v0 = i === 0 ? (o.v0 ?? (a.t <= 0 ? .5 : 0)) : 0, v1 = i + 1 === ks.length - 1 ? (o.v1 ?? .3) : 0;
    k = glide((t - a.t) / (b.t - a.t), v0, v1);
  }
  const L = p => lerp(a[p], b[p], k);
  const P = { az: L('az'), el: L('el'), fov: L('fov'), x: L('x'), y: L('y'), roll: L('roll'), floor: o.floor, ap: o.ap, maxblur: o.maxblur,
    size: Math.exp(lerp(Math.log(a.Hm), Math.log(b.Hm), k) - (o.creep ?? .03) * Math.max(0, t)) };
  const Ka = frame(a.who, P);
  return a.who === b.who ? Ka : mix(Ka, frame(b.who, P), k);
}

// ---------- named moves (thin wrappers on move; all take o.D the move's length, o.t0 its start, o.az / o.el / o.fov
// as a value or a [from, to] pair, o.x, o.y, o.roll, o.ap) ----------
function two(t, who, o, s0, s1, d) {
  const t0 = o.t0 ?? 0, D = o.D ?? 3, [a0, a1] = pair(o.az, d.az ?? 0), [e0, e1] = pair(o.el, d.el ?? .05), [f0, f1] = pair(o.fov, d.fov ?? 38);
  const base = { x: o.x ?? 0, roll: o.roll ?? 0, ...(o.y != null ? { y: o.y } : {}) };
  return move(t, [[t0, { ...base, who, size: s0, az: a0, el: e0, fov: f0 }], [t0 + D, { size: s1, az: a1, el: e1, fov: f1 }]], o);
}
// push in: from a framing to a tighter one (by .25 of the frame height by default)
export function pushIn(t, who, o = {}) {
  const from = o.from ?? o.size ?? 'ms';
  return two(t, who, o, from, o.to ?? sizeH(who, from) * (1 - (o.by ?? .25)), {});
}
// pull out: from close to wide; fast ones are reveals (D .6-1.2)
export function pullOut(t, who, o = {}) {
  const from = o.from ?? o.size ?? 'mcu';
  return two(t, who, o, from, o.to ?? sizeH(who, from) * (1 + (o.by ?? .6)), {});
}
// orbit round a subject or a group: az [from, to] or o.speed radians a second (.14 = 8 deg/s) from o.az
export function orbit(t, who, o = {}) {
  const D = o.D ?? 3, a0 = Array.isArray(o.az) ? o.az[0] : o.az ?? -.35;
  const az = Array.isArray(o.az) ? o.az : [a0, a0 + (o.speed ?? .14) * D];
  const s = o.size ?? (items(who).length > 1 ? 'fs' : 'ms');
  return two(t, who, { ...o, az, creep: o.creep ?? .015 }, s, sizeH(who, s) * (1 - (o.by ?? .05)), {});
}
// crane: the camera rises (el [low, high]) or falls, keeping its distance along the ground and its eyes on the subject
export function crane(t, who, o = {}) {
  const [e0, e1] = pair(o.el, null); const el = [e0 ?? -.08, e1 ?? .62];
  const s = o.size ?? 'fs', H0 = sizeH(who, s);
  return two(t, who, { ...o, el }, s, o.to ?? H0 * Math.cos(el[0]) / Math.cos(el[1]), {});
}
// low angle: from near the ground looking up (power, a crowd, a threat), with a slow push
export function lowAngle(t, who, o = {}) {
  const from = o.from ?? o.size ?? 'fs';
  return two(t, who, { ...o, y: o.y ?? .3 }, from, o.to ?? sizeH(who, from) * (1 - (o.by ?? .15)), { el: -.2 });
}
// high angle: looking down on someone (small, alone, caught), with a slow push
export function highAngle(t, who, o = {}) {
  const from = o.from ?? o.size ?? 'fs';
  return two(t, who, o, from, o.to ?? sizeH(who, from) * (1 - (o.by ?? .15)), { el: .62 });
}
// close-up on a face: a slow push from a 3/4 angle with the background soft. o.size 'cu' | 'ecu'. A seated person: { p, upo: true }
export function closeUp(t, who, o = {}) {
  const from = o.from ?? o.size ?? 'cu';
  return two(t, who, { ...o, ap: o.ap ?? .0045, maxblur: o.maxblur ?? .012 }, from, o.to ?? sizeH(who, from) * (1 - (o.by ?? .15)), { az: .2, el: .03, fov: 34 });
}

// over the shoulder: from behind a's head (a is big and soft at the frame's side: draw a with view 'likod') onto b's
// face. o.side 1 = a on the left of the frame, -1 on the right; o.size b's framing ('mcu'); o.back how far behind a's
// head (1.8 m: closer, a's head fills the 9:16 frame); o.ax where a's head centre lands across the frame (.78 of the
// width from the centre: its inner part shows, about a fifth of the frame; .38 in 16:9, where the head has room) or o.wide the side offset in metres; o.lift
// above a's head (0); o.by a push over o.D (.2 m). The fov follows (about 30: a long lens, like a real OTS). It sets
// a.maxTilt to .1 at most: a card leans back toward a camera above its middle, which swings a's head into the lens.
export function overShoulder(t, a, b, o = {}) {
  const s = o.side ?? 1, D = o.D ?? 3, t0 = o.t0 ?? 0;
  if (a.root) a.maxTilt = Math.min(a.maxTilt ?? .75, o.tilt ?? .1);
  const Fb = point(b), Fa = point(a), Hm = sizeH(b, o.size ?? 'mcu'), B = o.back ?? 1.8;
  const dir = Fa.clone().sub(Fb).setY(0), Dab = dir.length(); dir.normalize();   // from b toward a, flat
  const r = V(dir.z, 0, -dir.x);                                // camera right while looking at b (pointing -dir)
  const wide = o.wide ?? (o.ax ?? (PAHIGA ? .38 : .78)) * 2 * B * (Hm / (2 * (B + Dab))) * ASPECT * (B + Dab) / Math.max(.3, Dab);
  const k = glide((t - t0) / D, o.v0 ?? (t0 <= 0 ? .5 : 0), .3);
  const pos = Fa.clone().addScaledVector(dir, B - (o.by ?? .2) * k).addScaledVector(r, s * wide).add(V(0, o.lift ?? 0, 0));
  const dist = pos.distanceTo(Fb);
  const fov = clamp(2 * Math.atan(Hm / (2 * dist)) * 180 / Math.PI, 24, 50);
  const f = Fb.clone().sub(pos).normalize(), rr = f.clone().cross(UP).normalize(), u = rr.clone().cross(f), Hd = 2 * tanH(fov) * dist;
  const look = Fb.clone().addScaledVector(u, -(.5 - (o.y ?? .38)) * Hd).addScaledVector(rr, -(o.x ?? .14 * s) * Hd * ASPECT);
  return { pos, look, fov, roll: o.roll ?? 0, fp: Fb, ap: o.ap ?? .0045, maxblur: o.maxblur ?? .016 };
}

// follow something that moves: at(t) gives its position (any t, also before the shot). The camera trails it with a lag
// (an exponential average of where it was, so it is pure: it falls behind by about speed x lag) and pans to keep it in
// frame, o.lead (.12) of the width behind the centre so there is room ahead of it.
// o.off camera offset from the trailed point ([0, 1.4, 4.2]; stay inside the street), o.look aim offset ([0, 1, 0]), o.lag (s, .35)
export function follow(t, at, o = {}) {
  const lag = o.lag ?? .35, P = V(); let ws = 0;
  for (let i = 0; i < 12; i++) { const s = i * lag * .35, w = Math.exp(-s / lag); P.addScaledVector(v3(at(t - s)), w); ws += w; }
  const pos = P.divideScalar(ws).add(v3(o.off ?? [0, 1.4, 4.2])), fov = o.fov ?? 38;
  const now = v3(at(t)).add(v3(o.look ?? [0, 1, 0])), vel = v3(at(t + .05)).sub(v3(at(t - .05)));
  const f = now.clone().sub(pos).normalize(), r = f.clone().cross(UP).normalize(), side = Math.sign(vel.dot(r));
  const look = now.clone().addScaledVector(r, side * (o.lead ?? .12) * 2 * tanH(fov) * ASPECT * now.distanceTo(pos));
  return { pos, look, fov, roll: o.roll ?? 0, fp: now, ap: o.ap, maxblur: o.maxblur };
}

// ---------- walks ----------
// the walk shots' angles: az on the ground from the heading (0 = ahead of them) toward the walker's right (panig 1;
// left for -1 where the angle has a side), el the elevation seen from the face, or y the camera's height above their
// feet; lampas: the aim goes this far (m) past the face, along the same line (the picture is the same)
const LAKAD_KUHA = {
  salubong: { az: 0, el: .04 },                         // ahead on the path, about eye level: they walk at us
  sunod: { az: Math.PI, el: .14, lampas: 2 },           // behind, a little above, looking where they go
  pahilis: { az: Math.PI / 4, el: .06, panig: true },   // the front diagonal, 45 deg
  gilid: { az: Math.PI / 2, el: .05, panig: true },     // the side truck
  paa: { az: .3 * Math.PI, y: .25, panig: true },       // 54 deg, .25 m off the ground: the feet step past low
  taas: { az: 5 * Math.PI / 18, el: .7, panig: true },  // 50 deg round, 40 deg up: a high angle, tracking
};
// follow()'s trail is this many lags behind on average (its 12 weights): how far behind a steady walk it runs
const FOLLOW_DELAY = (() => { let a = 0, b = 0; for (let i = 0; i < 12; i++) { const w = Math.exp(-i * .35); a += i * .35 * w; b += w; } return a / b; })();
// a camera for a person walking with lakadSa (lakad.js): lakad is what it returned, so the shot knows where they are
// and where they head at any time and stays pure in t. It is follow() with the offset turned by the heading, run its
// own delay (.27 s at lag .35) ahead so the trail is centred on the walker: a steady walk holds the angle and the
// distance exactly, while a start, a stop and the surge of each stride are eased over the lag window (the camera
// starts easing about .27 s before they set off and settles after they stop). The heading is eased the same way over
// about 2 x lag, so a corner swings the camera round with them in about a second, centred on the corner.
// o: anggulo ('pahilis' | 'salubong' | 'sunod' | 'gilid' | 'paa' | 'taas'), size ('ms', as frame(): the distance),
// panig (1: the camera on the walker's right, so across the frame they walk left to right; -1 the other side; for
// pahilis, gilid, paa and taas), fov (38), lag (.35 s), lead (.12 of the width: room ahead as they cross the frame,
// eased in after a start and out after a stop), street (4: guard(); 0 for indoors), iwas (parked vehicles: iwasan()
// lifts the camera over them; give them here or to apply(), not both), roll, ap, maxblur. The face sits at
// FACE_Y[size] on screen, the card's lean toward the camera allowed for. lakad.at's points are read as world
// points: the walker's root sits in the scene, not in a moved group.
export function lakadKuha(t, lakad, o = {}) {
  const A = LAKAD_KUHA[o.anggulo ?? 'pahilis'];
  if (!A) throw new Error(`lakadKuha: unknown anggulo '${o.anggulo}' (${Object.keys(LAKAD_KUHA).join(', ')})`);
  const p = lakad.p, size = o.size ?? 'ms', fov = o.fov ?? 38, street = o.street ?? 4;
  const lag = Math.max(1e-3, o.lag ?? .35), dl = FOLLOW_DELAY * lag;
  const y0 = p.root.position.y, at = time => { const a = lakad.at(time); return V(a.x, y0, a.z); };
  // the heading: an exponential average over 4 x 2 lag in .04 s steps, run its own mean delay ahead (with follow()'s
  // 12 coarse samples a corner swung the camera .4 m a frame). A U-turn, where the headings cancel, takes the heading at t
  const tau = 2 * lag, n = Math.ceil(4 * tau / .04), W = [];
  let ws = 0, sw = 0, hx = 0, hz = 0;
  for (let i = 0; i <= n; i++) { const s = i * 4 * tau / n, w = Math.exp(-s / tau); W.push([s, w]); ws += w; sw += s * w; }
  for (const [s, w] of W) { const a = lakad.at(t + sw / ws - s).papunta; hx += Math.sin(a) * w; hz += Math.cos(a) * w; }
  if (Math.hypot(hx, hz) < .05 * ws) { const a = lakad.at(t).papunta; hx = Math.sin(a); hz = Math.cos(a); }
  const h = V(hx, 0, hz).normalize(), b = A.az * (A.panig && o.panig < 0 ? -1 : 1);
  const g = h.clone().multiplyScalar(Math.cos(b)).addScaledVector(V(-h.z, 0, h.x), Math.sin(b));  // toward the camera
  const d = sizeH(p, size) / (2 * tanH(fov)), y = typeof size === 'number' ? .42 : FACE_Y[size];
  // the camera's offset from the feet: d from the face, the face leaned toward it (3 passes, as frame())
  const now = at(t); let off = null;
  for (let it = 0; it < 3; it++) {
    const F = faceAt(p, now.clone(), off && now.clone().add(off)).sub(now);
    const up = A.y != null ? A.y - F.y : d * Math.sin(A.el), across = Math.sqrt(Math.max(d * d * .1, d * d - up * up));
    off = F.addScaledVector(g, across).add(V(0, up, 0));
  }
  const pos = follow(t + dl, at, { off, lag, fov, lead: 0 }).pos, eased = pos.clone().sub(off);
  // the aim: the eased walker's face at y (as frame()), so the camera glides and the body's surge over each planted
  // foot shows in the frame (aimed at the root itself the whole picture shook about 1 deg a step); then the lead, by
  // how fast the eased point moves across the frame (its lead over the plain trail is about speed x dl)
  const F = faceAt(p, eased.clone(), pos);
  const f = F.clone().sub(pos).normalize(), r = f.clone().cross(UP).normalize(), u = r.clone().cross(f);
  const Hd = 2 * tanH(fov) * F.distanceTo(pos), ahead = eased.sub(follow(t, at, { off: [0, 0, 0], lag, lead: 0 }).pos);
  const lead = (o.lead ?? .12) * clamp(ahead.dot(r) / dl / .8, -1, 1);   // full from .8 m/s across
  const look = F.clone().addScaledVector(u, -(.5 - y) * Hd).addScaledVector(r, lead * Hd * ASPECT);
  let K = { pos, look, fov, roll: o.roll ?? 0, fp: faceAt(p, now.clone(), pos), ap: o.ap, maxblur: o.maxblur };
  if (street) K = guard(K, street);
  if (o.iwas) K = iwasan(K, o.iwas);   // before the lampas, so its aim is laid from where the camera ends up
  if (A.lampas) K = { ...K, look: K.look.clone().sub(K.pos).multiplyScalar(1 + A.lampas / K.look.distanceTo(K.pos)).add(K.pos) };
  return K;
}

// a drone over the place: looks down at o.at (a point or a function of t) from o.h metres (15; keep it above the roofs,
// y > 9), tipped o.tilt from straight down (.3; at 0 the cards right below spin), turning o.spin rad/s (.05) from
// o.yaw, drifting o.drift [x, z] m/s and sinking o.sink m/s. Top-down cards lean back only to p.maxTilt: raise it to
// about 1.1 so people read from above.
export function aerial(t, o = {}) {
  const c = v3(call(o.at, t) ?? [0, 0, 0]), dr = o.drift ?? [0, 0];
  c.x += dr[0] * t; c.z += dr[1] * t;
  const h = (o.h ?? 15) - (o.sink ?? 0) * t, yaw = (o.yaw ?? 0) + (o.spin ?? .05) * t;
  const back = V(Math.sin(yaw), 0, Math.cos(yaw));
  const pos = c.clone().addScaledVector(back, h * Math.tan(o.tilt ?? .3)).add(V(0, h, 0));
  return { pos, look: c, fov: o.fov ?? 40, roll: o.roll ?? 0, up: back.negate() };
}

// ---------- modifiers: take a kuha, return a new one ----------
// truck: slide sideways (o.by metres, + = right) with the aim; o.pan 1 keeps the aim sliding too, 0 keeps it on the
// subject (a parallax arc). o.center (true) makes K the middle of the slide.
export function truck(K, t, o = {}) {
  const k = glide((t - (o.t0 ?? 0)) / (o.D ?? 3), o.v0 ?? .5, o.v1 ?? .3) - (o.center === false ? 0 : .5);
  const f = K.look.clone().sub(K.pos).setY(0).normalize(), r = V(-f.z, 0, f.x), s = (o.by ?? 1.5) * k;
  return { ...K, pos: K.pos.clone().addScaledVector(r, s), look: K.look.clone().addScaledVector(r, s * (o.pan ?? 1)) };
}
// dolly: travel forward along the ground (o.by metres, - = back) with the aim, like walking down the street
export function dolly(K, t, o = {}) {
  const k = glide((t - (o.t0 ?? 0)) / (o.D ?? 3), o.v0 ?? .5, o.v1 ?? .3) - (o.center === false ? 0 : .5);
  const f = K.look.clone().sub(K.pos).setY(0).normalize(), s = (o.by ?? 2) * k;
  return { ...K, pos: K.pos.clone().addScaledVector(f, s), look: K.look.clone().addScaledVector(f, s) };
}
// dutch: roll the frame (radians; .06-.14 for unease, glide it in over at least .6 s: dutch(K, .1 * glide(t / .8)))
export const dutch = (K, a) => ({ ...K, roll: (K.roll || 0) + a });
const basis = K => { const f = K.look.clone().sub(K.pos).normalize(), r = f.clone().cross(UP).normalize(); return { f, r, u: r.clone().cross(f), L: K.look.distanceTo(K.pos) }; };
// handheld: slow organic drift of the aim, the roll and the position (amp 1 = about .3 deg; the owner's reels have none
// on calm shots: keep it for fear, a chase, a found-footage look)
export function handheld(K, t, amp = 1, seed = 0) {
  const n = (s, f) => Math.sin(t * 1.9 * f + s) * .5 + Math.sin(t * 4.3 * f + s * 1.7) * .3 + Math.sin(t * 9.1 * f + s * 2.9) * .2;
  const { r, u, L } = basis(K), a = .0055 * amp * L;
  return { ...K, pos: K.pos.clone().addScaledVector(r, n(seed + 7, .8) * .012 * amp).addScaledVector(u, n(seed + 11, .9) * .01 * amp),
    look: K.look.clone().addScaledVector(r, n(seed, 1) * a).addScaledVector(u, n(seed + 3, 1.1) * a * .7), roll: (K.roll || 0) + n(seed + 5, .7) * .005 * amp };
}
// shock: a short kick on an impact, a scare or a slam (reference: the offset flips sign every frame, gone in 8 frames).
// hits: a time or a list of times / [time, strength]; amp 1 = about 5 px and .35 deg
export function shock(K, t, hits, amp = 1) {
  let a = 0;
  for (const h of [].concat(hits)) {
    const [t0, g] = Array.isArray(h) ? h : [h, 1], n = Math.floor((t - t0) * 30 + 1e-4);
    if (n >= 0 && n < 8) a += g * (n % 2 ? -1 : 1) * (1 - n / 8) ** 1.5;
  }
  if (!a) return K;
  const { r, u, L } = basis(K), m = (5 / 640) * tanH(K.fov) * L * a * amp;
  return { ...K, look: K.look.clone().addScaledVector(r, -m).addScaledVector(u, .6 * m), roll: (K.roll || 0) + a * amp * .006 };
}
// rack focus: the sharp plane travels from o.from to o.to (points, people or distances) over o.dur from o.t0.
// main.js's bokeh blurs by about .4 x min(|focus - depth| x ap, maxblur) of the frame width (maxblur .03 = 9 px): a rack
// needs ap .008-.012 and maxblur .03-.045 to read (the defaults here); a calm close-up .004 / .012.
export function rackFocus(K, t, o = {}) {
  const f = K.look.clone().sub(K.pos).normalize();
  const dist = x => typeof x === 'number' ? x : point(x).sub(K.pos).dot(f);
  const k = smooth(range(t, o.t0 ?? 0, (o.t0 ?? 0) + (o.dur ?? .6)));
  return { ...K, focus: lerp(dist(o.from), dist(o.to), k), ap: o.ap ?? .01, maxblur: o.maxblur ?? .04 };
}

// ---------- reveal from behind a foreground thing ----------
// The camera starts hidden behind o.fg (any Object3D standing on the ground, e.g. harang(): a bush or tall grass) and
// slides out sideways (o.dir 'side', o.side 1 = to the right) or rises (o.dir 'up') by o.by metres, its eyes on `who`,
// landing on the framing o.size / o.az / o.el / o.fov. o.fg (o.fgW wide, o.fgH tall, as built) is moved onto the first
// line of sight o.near metres from the camera, covering o.cover (.7) of the first frame from the side it will leave by.
// o.rack: focus starts on the foreground and racks to the subject.
export function reveal(t, who, o = {}) {
  const D = o.D ?? 3, t0 = o.t0 ?? 0, by = o.by ?? 1.6, s = o.side ?? 1, up = o.dir === 'up';
  const end = frame(who, { size: 'ms', ...o });
  const { r } = basis(end);
  const off = up ? V(0, -by, 0) : r.clone().multiplyScalar(-s * by);
  const k = glide((t - t0) / D, o.v0 ?? (t0 <= 0 ? .4 : 0), o.v1 ?? .3);
  const start = end.pos.clone().add(off), fgH = o.fgH ?? 1.9;
  if (o.fg) {
    const near = o.near ?? 1.1, n = end.look.clone().sub(start).normalize(), at = start.clone().addScaledVector(n, near);
    const cover = o.cover ?? .7, Hn = 2 * near * tanH(end.fov);
    if (up) {                                     // its top edge `cover` of the way up the first frame
      const top = at.y + (cover - .5) * Hn;
      o.fg.position.set(at.x, Math.min(0, top - fgH), at.z); o.fg.scale.y = Math.max(1, top / fgH);
    } else {                                      // its inner edge `cover` of the way across, on the side it leaves by
      const edge = (cover - .5) * Hn * ASPECT, c = edge - (o.fgW ?? 1.2) / 2;
      o.fg.position.set(at.x + r.x * s * c, 0, at.z + r.z * s * c);
    }
    o.fg.rotation.y = Math.atan2(-r.z, r.x);     // its width (local x) across the line of sight
  }
  const K = { ...end, pos: start.clone().addScaledVector(off, -k), ap: o.ap ?? .008, maxblur: o.maxblur ?? .035 };
  return o.rack && o.fg ? rackFocus(K, t, { from: o.fg.position.clone().add(V(0, up ? fgH * .9 : at0y(start, o), 0)), to: end.fp, t0: t0 + D * .15, dur: D * .5, ap: K.ap, maxblur: K.maxblur }) : K;
}
const at0y = (start, o) => Math.min(start.y, o.fgH ?? 1.9) * .9;
// a foreground bush (uri 'dahon', round blobs) or a tuft of tall grass ('damo') to hide the camera behind or frame a
// shot's edge; h, w metres (its width along local x); kulay a list of greens. Put it 0.3-0.5 x the focus distance from
// the camera with depth of field (reveal() places and turns it itself).
export function harang(o = {}) {
  const r = rng(o.seed ?? 7), G = new THREE.Group(), h = o.h ?? 1.9, w = o.w ?? 1.2;
  const greens = o.kulay ?? ['#3f8a4a', '#2f7a5a', '#4f9a48', '#2b6b4f'];
  const m = i => mat('harang-' + greens[i % greens.length], () => std(greens[i % greens.length], { roughness: .9 }));
  if ((o.uri ?? 'dahon') === 'dahon') {
    const n = Math.max(3, Math.round(w / .34)), rows = Math.max(2, Math.round(h / .4));   // a dense clump, rounder on top
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
      const top = j === rows - 1, rad = (.2 + r() * .1) * (top ? 1.15 : 1) * Math.min(1.4, Math.max(.7, h / 1.9));
      const u = n > 1 ? i / (n - 1) - .5 : 0, shrink = top ? .8 : 1;
      const b = mesh(new THREE.IcosahedronGeometry(rad, 2), m(i + j), false, false);
      b.position.set(u * (w - rad * 1.6) * shrink + (r() - .5) * .08, top ? h - rad * .95 : rad * .8 + j * (h - rad * 2) / (rows - 1) + (r() - .5) * .06, (r() - .5) * .3 * w);
      G.add(b);
    }
  } else {
    const geo = new THREE.ConeGeometry(.022, 1, 4); geo.translate(0, .5, 0);
    const n = o.n ?? 46, im = new THREE.InstancedMesh(geo, m(0), n), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let i = 0; i < n; i++) {
      e.set((r() - .5) * .5, r() * 6.3, (r() - .5) * .6); q.setFromEuler(e);
      M.compose(V((r() - .5) * w, 0, (r() - .5) * .35 * w), q, V(1 + r(), h * (.55 + r() * .45), 1 + r()));
      im.setMatrixAt(i, M); im.setColorAt(i, new THREE.Color(greens[i % greens.length]));
    }
    G.add(im);
  }
  return G;
}

// ---------- whips, flashes, blur ----------
// the screen motion of a move between two frames, as a smear for the ui layer (main.js draws the frame first, then the
// ui: this redraws the frame a few times along the motion, a directional blur). shutter .8 = strong, like the reference.
const _c0 = new THREE.PerspectiveCamera(), _c1 = new THREE.PerspectiveCamera();
function setCam(c, K) { c.fov = K.fov; c.aspect = ASPECT; c.position.copy(K.pos); c.up.copy(K.up || UP); c.lookAt(K.look); if (K.roll) c.rotateZ(K.roll); c.updateProjectionMatrix(); c.updateMatrixWorld(true); }
export function blurOf(at, t, shutter = .8) {
  const a = at(t - 1 / 60), b = at(t + 1 / 60);
  setCam(_c0, a); setCam(_c1, b);
  const d = b.look.distanceTo(b.pos), q = V(0, 0, -d).applyMatrix4(_c1.matrixWorld).project(_c0);
  return smearUI(q.x * W / 2 * shutter, -q.y * H / 2 * shutter);
}
// a box blur along (dx, dy) px of the rendered frame, drawn over it: repeated 50/50 blends of two shifted copies
// (2, 4, 8 … taps), which keeps 8-bit canvases from rounding the later copies away
let _pp = null;
export function smearUI(dx, dy) {
  const L = Math.hypot(dx, dy); if (!(L > 3)) return null;
  dx *= Q; dy *= Q;                              // on the drawn pixels
  const n = Math.min(6, Math.max(2, Math.ceil(Math.log2(L / 3))));
  return g => {
    const src = document.getElementById('stage')?.querySelector('canvas:not(#ui)'); if (!src) return;
    _pp ??= [0, 1].map(() => { const c = document.createElement('canvas'); c.width = W * Q; c.height = H * Q; return c.getContext('2d'); });
    let [a, b] = _pp;
    a.globalAlpha = 1; a.clearRect(0, 0, W * Q, H * Q); a.drawImage(src, 0, 0);
    for (let i = 0; i < n; i++) {
      const s = 2 ** i / 2 ** n;
      b.clearRect(0, 0, W * Q, H * Q); b.globalAlpha = 1; b.drawImage(a.canvas, -s * dx / 2, -s * dy / 2);
      b.globalAlpha = .5; b.drawImage(a.canvas, s * dx / 2, s * dy / 2);
      [a, b] = [b, a];
    }
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.drawImage(a.canvas, 0, 0); g.restore();
  };
}
// turn a view direction by yaw (about world up) and pitch (about the camera's right)
function turn(K, yaw, pitch) {
  const d = K.look.clone().sub(K.pos), r = d.clone().cross(UP).normalize();
  d.applyAxisAngle(UP, yaw); if (pitch) d.applyAxisAngle(r.applyAxisAngle(UP, yaw), pitch);
  return { ...K, look: K.pos.clone().add(d) };
}
// whip inside one shot, from framing A to framing B (kuha or functions of t) centred on o.t0, lasting o.dur (.35 s):
// a fast pan with a 4% overshoot, a little roll, and the smear. Use it to travel between two subjects in one place.
export function whip(t, A, B, o = {}) {
  const dur = o.dur ?? .35, t0 = o.t0 ?? 0;
  const at = tt => {
    const a = call(A, tt), b = call(B, tt), u = (tt - t0) / dur + .5;
    if (u <= 0) return a; if (u >= 1) return b;
    const k = whipK(u), kp = smooth(u);
    const da = a.look.clone().sub(a.pos), db = b.look.clone().sub(b.pos);
    const ya = Math.atan2(da.x, da.z), pa = Math.atan2(da.y, Math.hypot(da.x, da.z));
    let yb = Math.atan2(db.x, db.z); const pb = Math.atan2(db.y, Math.hypot(db.x, db.z));
    while (yb - ya > Math.PI) yb -= 2 * Math.PI; while (yb - ya < -Math.PI) yb += 2 * Math.PI;
    const y = lerp(ya, yb, k), p = lerp(pa, pb, k), len = lerp(da.length(), db.length(), kp);
    const pos = a.pos.clone().lerp(b.pos, kp);
    const dir = V(Math.cos(p) * Math.sin(y), Math.sin(p), Math.cos(p) * Math.cos(y));
    return { ...(u < .5 ? a : b), pos, look: pos.clone().addScaledVector(dir, len), fov: lerp(a.fov, b.fov, kp),
      roll: lerp(a.roll || 0, b.roll || 0, kp) + Math.sin(Math.PI * clamp(u)) * .05 * Math.sign(yb - ya || 1), ap: undefined };
  };
  const K = at(t), ui = Math.abs(t - t0) < dur * .75 ? blurOf(at, t, o.shutter) : null;
  return ui ? { ...K, ui } : K;
}
// a whip across a cut: whipOut in the last o.dur (.2 s) of shot A (pans away, speeding up), whipIn in the first o.dur of
// shot B (comes in from the same direction, slowing, a small overshoot). o.dir 1 = pan right, -1 left; o.tilt true
// for a vertical whip (1 = up); o.ang the swing (.6 rad each side)
export function whipOut(K, t, D, o = {}) {
  const dur = o.dur ?? .2, ang = (o.ang ?? .6) * (o.dir ?? 1);
  const at = tt => { const u = clamp((tt - (D - dur)) / dur); return u <= 0 ? K : turn(K, o.tilt ? 0 : -ang * u ** 4, o.tilt ? ang * u ** 4 : 0); };
  if (t < D - dur) return K;
  const ui = blurOf(at, Math.min(t, D - 1 / 60), o.shutter);
  return ui ? { ...at(t), ui } : at(t);
}
export function whipIn(K, t, o = {}) {
  const dur = o.dur ?? .2, ang = (o.ang ?? .6) * (o.dir ?? 1);
  const at = tt => { const u = clamp(tt / dur), w = 1 - outBack(u); return turn(K, o.tilt ? 0 : ang * w, o.tilt ? -ang * w : 0); };
  if (t > dur * 1.6) return K;
  const ui = blurOf(at, Math.max(t, 1 / 60), o.shutter);
  return ui ? { ...at(t), ui } : at(t);
}
// a white (or any rgb 'r,g,b') flash across a cut: flashOut at the end of shot A, flashIn at the start of shot B
const fillUI = (rgb, a) => a > .002 ? g => { g.save(); g.setTransform(Q, 0, 0, Q, 0, 0); g.fillStyle = `rgba(${rgb},${Math.min(1, a)})`; g.fillRect(0, 0, W, H); g.restore(); } : null;
export const flashIn = (t, o = {}) => fillUI(o.kulay ?? '255,255,255', (o.max ?? 1) * (1 - clamp(t / (o.dur ?? .28))) ** 2);
export const flashOut = (t, D, o = {}) => fillUI(o.kulay ?? '255,255,255', (o.max ?? 1) * clamp(1 - (D - t) / (o.dur ?? .1)) ** 2);
// draw several ui layers (null ones are skipped): ui: both(K.ui, flashIn(t), myScreen)
export const both = (...fs) => { const l = fs.filter(Boolean); return l.length ? (g, w, h, T) => { for (const f of l) { g.save(); f(g, w, h, T); g.restore(); } } : undefined; };

// ---------- split screen ----------
// two places side by side (they must be in the same scene: build the second one far off, e.g. x + 300). Call after
// apply(c, K) and apply(cam2, K2); return { ...split(c, { cam2, k }) } (merge its ui with both() if you have one).
// o.layout 'lr' (default: c on the left, cam2 on the right, each half the frame's width: in 9:16 one standing person
// fills a panel) or 'tb' (c on top, cam2 below, each half its height; the lower panel is under the captions). o.k 0..1 opens the split (a wipe
// with the divider sliding in). The main camera's optical centre moves to its panel's centre (setViewOffset) so
// frame() framings land in the panel; cam2's fov spans its panel's height. o.kulay the divider's glow.
export function split(c, o = {}) {
  const k = clamp(o.k ?? 1), lr = (o.layout ?? 'lr') === 'lr', s = 1 + .5 * k;
  const cx = lr ? W / 2 - W / 4 * k : W / 2, cy = lr ? H / 2 : H / 2 - H / 4 * k;
  c.fov = 2 * Math.atan(s * tanH(c.fov)) * 180 / Math.PI;
  c.setViewOffset(W * s, H * s, W / 2 * s - cx, H / 2 * s - cy, W, H);
  c.updateProjectionMatrix();
  if (k < .01 || !o.cam2) return {};
  const rect = lr ? [W - W / 2 * k, 0, W / 2 * k, H] : [0, H - H / 2 * k, W, H / 2 * k], col = o.kulay ?? '#ffd27a';
  const ui = g => {
    g.save(); g.setTransform(Q, 0, 0, Q, 0, 0); g.fillStyle = col; g.shadowColor = col;
    for (const b of [30, 12]) { g.shadowBlur = b; lr ? g.fillRect(rect[0] - 4, 0, 8, H) : g.fillRect(0, rect[1] - 4, W, 8); }
    g.shadowBlur = 0; g.fillStyle = '#fffdf2'; lr ? g.fillRect(rect[0] - 1.5, 0, 3, H) : g.fillRect(0, rect[1] - 1.5, W, 3);
    g.restore();
  };
  return { pip: { camera: o.cam2, rect }, ui };
}

// ---------- apply and check ----------
// keep a street camera out of the houses: below the roofs (y < roof) |z| must stay under `street` (the facades are at
// 4.3); a camera past it slides along its line toward the aim and widens its fov so the subject keeps its size
export function guard(K, street = 4, roof = 9) {
  if (K.pos.y >= roof || Math.abs(K.pos.z) <= street || Math.abs(K.look.z) >= street) return K;
  const s = (Math.sign(K.pos.z) * street - K.look.z) / (K.pos.z - K.look.z);
  const pos = K.look.clone().lerp(K.pos, s);
  const fov = Math.min(70, 2 * Math.atan(tanH(K.fov) / s) * 180 / Math.PI);
  return { ...K, pos, fov };
}
// keep a camera out of parked vehicles (harang: a list of Object3Ds, boxed where they are now, or Box3s; one hidden
// itself or under a hidden parent is skipped): each box grown by gilid, the camera rises toward gilid over its top as
// it comes within lambot of its footprint, all the way once over it, so it is never inside (for a lift up to a metre:
// below); the aim stays (a small crane over the vehicle) and so does the rest of K. Each lift is from the camera's own
// height, the highest wins.
// A lift over a metre would change the shot: from 1 m (IWAS_MAX) to 1.4 m (+ IWAS_FADE) of needed lift it fades out
// (smoothstep), so a camera craning down past a vehicle, or shaking at that height, glides instead of dropping a metre
// in one frame; from 1.4 m (a bus, a jeep, a paa camera by a motorcycle: 1.42 m) the camera stays and the render log
// says so, once per vehicle. It says so too when a camera over a vehicle is lifted only part way (in the fade) and
// is still inside it.
const IWAS_MAX = 1, IWAS_FADE = .4, iwasWarned = new WeakSet();
const iwasBabala = (h, b, need, sabi) => {
  if (iwasWarned.has(h)) return;
  iwasWarned.add(h);
  const c = b.getCenter(V());
  console.warn(`[kamera] iwas: the camera would have to rise ${need.toFixed(2)} m over the vehicle at x ${c.x.toFixed(1)}, z ${c.z.toFixed(1)}: ${sabi} (move the camera or the vehicle)`);
};
export function iwasan(K, harang, { gilid = .3, lambot = .8 } = {}) {
  const P = K.pos, kulang = []; let y = P.y;
  for (const h of [].concat(harang ?? [])) {
    let shown = !!h;
    for (let o = h; shown && o?.isObject3D; o = o.parent) shown = o.visible;
    if (!shown) continue;
    if (h.isObject3D) h.updateWorldMatrix(true, false);              // where it is now, even before the frame's update
    const b = h.isBox3 ? h.clone() : new THREE.Box3().setFromObject(h);
    if (b.isEmpty()) continue;
    b.expandByScalar(gilid);
    const d = Math.hypot(Math.max(b.min.x - P.x, 0, P.x - b.max.x), Math.max(b.min.z - P.z, 0, P.z - b.max.z));
    const top = b.max.y, need = top - P.y;
    let w = 1 - smooth(lambot > 0 ? d / lambot : d > 0 ? 1 : 0);
    if (!(w > 0) || !(need > 0)) continue;
    if (need >= IWAS_MAX + IWAS_FADE) { iwasBabala(h, b, need, 'it stays'); continue; }
    w *= 1 - smooth((need - IWAS_MAX) / IWAS_FADE);                  // 1 up to a metre, 0 at 1.4 m
    if (need > IWAS_MAX) kulang.push([h, b, need]);
    y = Math.max(y, w * top + (1 - w) * P.y);                        // w 1: exactly gilid over the top
  }
  for (const [h, b, need] of kulang) {                                // part way up, and still in the vehicle itself?
    if (b.clone().expandByScalar(-gilid).containsPoint(V(P.x, y, P.z))) iwasBabala(h, b, need, `it rises only ${(y - P.y).toFixed(2)} m and is still inside it`);
  }
  return y === P.y ? K : { ...K, pos: V(P.x, y, P.z) };
}
// main.js's depth of field reads a depth picture drawn with one plain material that knows nothing of see-through parts:
// a card person writes its whole rectangle (the background round them stays sharp), a grill its whole pane (whatever is
// behind it takes the grill's focus), a lamp's light beam its cone (a person under it blurs). Call dofFix(scene) at the
// end of a shot's build, after everything is added: in that depth picture only, cut-out things (alphaTest with a map or
// alphaMap) are cut by their own texture and see-through things that write no depth (beams, glows, shadow blobs) are
// left out. What you see is unchanged; a shot without dof is not touched.
export function dofFix(root) {
  root.traverse(o => {
    const m = o.material;
    if (!m || Array.isArray(m) || o.userData.dofFix) return;
    const skip = m.transparent && m.depthWrite === false, cut = !skip && m.alphaTest > 0 && !!(m.map || m.alphaMap);
    if (!skip && !cut) return;
    o.userData.dofFix = true;
    const b0 = o.onBeforeRender, a0 = o.onAfterRender; let saved = null;
    o.onBeforeRender = function (r, s, c, g, mat, grp) {
      if (s.overrideMaterial === mat && mat.isMeshDepthMaterial) {
        saved = { colorWrite: mat.colorWrite, depthWrite: mat.depthWrite, map: mat.map, alphaMap: mat.alphaMap, alphaTest: mat.alphaTest, side: mat.side };
        if (skip) { mat.colorWrite = false; mat.depthWrite = false; }
        else { Object.assign(mat, { map: m.map, alphaMap: m.alphaMap, alphaTest: m.alphaTest, side: m.side }); mat.needsUpdate = true; }
      }
      b0.call(this, r, s, c, g, mat, grp);
    };
    o.onAfterRender = function (r, s, c, g, mat, grp) {
      if (saved) { const prog = saved.map !== mat.map || saved.alphaMap !== mat.alphaMap || saved.alphaTest !== mat.alphaTest; Object.assign(mat, saved); if (prog) mat.needsUpdate = true; saved = null; }
      a0.call(this, r, s, c, g, mat, grp);
    };
  });
  return root;
}
// put a kuha on a camera; returns { dof?, ui? } for update's return. o.street (e.g. 4) runs guard() first, then
// o.iwas (parked vehicles, as iwasan(); not again for a lakadKuha given them) lifts the camera over them.
export function apply(c, K, o = {}) {
  let k = o.street ? guard(K, o.street, o.roof) : K;
  if (o.iwas) k = iwasan(k, o.iwas);
  if (c.view?.enabled) c.clearViewOffset();
  c.fov = k.fov; c.aspect = ASPECT;
  c.position.copy(k.pos); c.up.copy(k.up || UP); c.lookAt(k.look); if (k.roll) c.rotateZ(k.roll);
  c.updateProjectionMatrix(); c.updateMatrixWorld(true);
  const r = {};
  if (k.ap > 0) {
    const f = k.look.clone().sub(k.pos).normalize();
    r.dof = { focus: k.focus ?? (k.fp ? k.fp.clone().sub(k.pos).dot(f) : k.look.distanceTo(k.pos)), aperture: k.ap, maxblur: k.maxblur ?? .012 };
  }
  if (k.ui) r.ui = k.ui;
  return r;
}
// warn (once, in the render log) when a face is under the captions, cut by the frame or behind the camera
const warned = new Set();
export function checkFaces(c, who, tag = '') {
  c.updateMatrixWorld();
  for (const it of items(who)) {
    const f = headOf(it, c.position), q = f.clone().project(c), x = (q.x + 1) * W / 2, y = (1 - q.y) * H / 2;
    const bad = q.z > 1 ? 'is behind the camera' : y > CAP_TOP ? `is under the captions (y ${y | 0})` : y < 50 ? `is cut at the top (y ${y | 0})` : x < 40 || x > W - 40 ? `is cut at the side (x ${x | 0})` : null;
    const name = it.p?.root.name ?? 'point', key = tag + name + (bad || '').slice(0, 12);
    if (bad && !warned.has(key)) { warned.add(key); console.warn(`[kamera] ${tag} ${name}: the face ${bad}`); }
  }
}
// where a point lands on screen, in pixels from the top left (for labels and ui drawn over a person)
export function screen(c, p) { const q = point(p).project(c); return [(q.x + 1) * W / 2, (1 - q.y) * H / 2]; }
