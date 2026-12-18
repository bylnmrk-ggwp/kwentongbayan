import test from 'node:test';
import assert from 'node:assert/strict';
import { limbPts, lakad, takbo, walkLimb, ISTILO, PSI, hakbangHaba, paaHarap } from '../src/lakad.js';

// oracle: the old tauhan.js bodies
function oldLakad(p, k = 1) {
  const s = Math.sin(p), c = Math.cos(p);
  const leg = (s, c) => [.42 * s * k, -.85 * Math.max(0, c) * k];
  return { legs: { L: leg(s, c), R: leg(-s, -c) }, arms: { L: [-.45 * s * k, .3], R: [.45 * s * k, .3] },
    bob: (1 - Math.cos(.42 * k * Math.max(Math.abs(s), 0))) * .33 };
}
function oldTakbo(p, k = 1) {
  const s = Math.sin(p), c = Math.cos(p);
  const leg = (s, c) => [.72 * s * k, -1.5 * Math.max(0, c) * k - .2];
  return { legs: { L: leg(s, c), R: leg(-s, -c) }, arms: { L: [-.85 * s * k, 1.3], R: [.85 * s * k, 1.3] },
    bob: (1 - Math.cos(.72 * k * Math.abs(s))) * .3 - .02 * Math.abs(c), lean: .12 * k };
}
const close = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-12, `${m}: ${a} vs ${b}`);
const pair = (a, b, m) => { close(a[0], b[0], m); close(a[1], b[1], m); };
const phases = []; for (let p = 0; p <= 2 * Math.PI; p += .1) phases.push(p);

test('lakad matches the old formula', () => {
  for (const k of [1, .6]) for (const p of phases) {
    const n = lakad(p, k), o = oldLakad(p, k);
    for (const s of ['L', 'R']) { pair(n.legs[s], o.legs[s], 'leg'); pair(n.arms[s], o.arms[s], 'arm'); }
    close(n.bob, o.bob, 'bob'); close(n.lean, 0, 'lean');
    assert.equal(n.lakad, true); assert.equal(n.istilo, 'karaniwan');
  }
});
test('takbo matches the old formula', () => {
  for (const k of [1, .6]) for (const p of phases) {
    const n = takbo(p, k), o = oldTakbo(p, k);
    for (const s of ['L', 'R']) { pair(n.legs[s], o.legs[s], 'leg'); pair(n.arms[s], o.arms[s], 'arm'); }
    close(n.bob, o.bob, 'bob'); close(n.lean, o.lean, 'lean');
  }
});
test('walkLimb at gilid equals limbPts', () => {
  for (let a1 = -1.5; a1 <= 1.5; a1 += .25) for (let a2 = -2; a2 <= 1; a2 += .25) {
    const n = walkLimb(0, -.355, a1, a2, .18, .17, Math.PI / 2), o = limbPts(0, -.355, 1, a1, a2, .18, .17);
    for (let i = 0; i < 3; i++) pair(n[i], o[i], 'pt'); close(n[3], o[3], 'b');
  }
});
test('walkLimb at harap: x stays, forward swing shortens the limb', () => {
  const [h, k, f] = walkLimb(.05, -.355, .6, -.3, .18, .17, PSI.harap);
  for (const q of [h, k, f]) close(q[0], .05, 'x');
  close(k[1], -.355 + Math.cos(.6) * .18, 'knee y');
  const down = walkLimb(.05, -.355, 0, 0, .18, .17, PSI.harap);
  assert.ok(f[1] < down[2][1], 'foot higher');
  assert.ok(f[1] - h[1] < .35, 'shorter');
});
test('every style is finite', () => {
  const fin = v => typeof v === 'object' ? Object.values(v).every(fin) : Number.isFinite(v);
  for (const name of Object.keys(ISTILO)) for (const p of phases) {
    const w = lakad(p, 1, name);
    assert.ok(fin(w.legs) && fin(w.arms) && fin(w.bob) && fin(w.lean), `${name} ${p}`);
    assert.ok(ISTILO[name].bilis > 0);
  }
  assert.deepEqual(Object.keys(ISTILO).sort(), ['karaniwan', 'mabagal', 'masaya', 'pagod', 'pasan', 'takbo', 'takot']);
});
test('hakbangHaba', () => {
  const b = .567, h = hakbangHaba('karaniwan', 1, b);
  close(h, 2 * (paaHarap(lakad(Math.PI / 2), 'L', b) - paaHarap(lakad(3 * Math.PI / 2), 'L', b)), 'stride');
  assert.ok(h > .8 && h < 1.1, `stride ${h}`);
});
