import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as K from '../src/kamera.js';
import { lakadSa, piliView } from '../src/lakad.js';

const ANGGULO = ['salubong', 'sunod', 'pahilis', 'gilid', 'paa', 'taas'];
const DAAN = [[-6, 0], [6, 0]];
const BILIS = 1.2;
const TIMES = []; for (let i = 0; i <= 14; i++) TIMES.push(1 + i * .5);   // 1 .. 8 s, step .5
const deg = r => r * 180 / Math.PI;

// a stand-in for a tao() person: what lakadSa and lakadKuha read
const walker = () => ({ root: new THREE.Group(), taas: 1.62, binti: .567, set() {} });
// the heading as a ground vector (0 = +Z, PI/2 = +X)
const dir = a => new THREE.Vector3(Math.sin(a), 0, Math.cos(a));

// one frame: walk p to time t, take the shot, put it on a 9:16 camera
function kuha(p, t, o = {}, daan = DAAN) {
  const lak = lakadSa(p, t, { daan, bilis: BILIS });
  const k = K.lakadKuha(t, lak, o);
  const cam = new THREE.PerspectiveCamera(k.fov, 720 / 1280);
  K.apply(cam, k);
  return { lak, k, cam, w: p.root.position.clone(), h: dir(lak.papunta) };
}
// the head as tauhan's root.userData.harap(camera) leans the card: back about the feet toward a camera above its
// middle, up to maxTilt (.75)
function leanedHead(p, cam) {
  const wp = p.root.position, d = cam.position.clone().sub(wp);
  const pitch = Math.atan2(d.y - p.taas * .5, Math.hypot(d.x, d.z));
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.min(.75, Math.max(0, pitch)), Math.atan2(d.x, d.z), 0, 'YXZ'));
  return wp.clone().add(new THREE.Vector3(0, .9 * p.taas, 0).applyQuaternion(q));
}
// the angle on the ground between the camera (seen from the walker) and the heading, in degrees
const groundAngle = (pos, w, h) => { const g = pos.clone().sub(w).setY(0).normalize(); return deg(Math.acos(Math.min(1, g.dot(h)))); };

for (const anggulo of ANGGULO) {
  test(`lakadKuha ${anggulo}: head in frame above the captions, the camera where the angle puts it`, () => {
    const p = walker();
    for (const t of TIMES) {
      const { k, cam, w, h } = kuha(p, t, { anggulo });
      const at = `${anggulo} t ${t}`;
      for (const v of [k.pos, k.look]) assert.ok([v.x, v.y, v.z].every(Number.isFinite), `${at}: finite`);
      // the head point, upright (as the brief gives it) and leaned the way the card turns
      const [hx, hy] = K.screen(cam, w.clone().add(new THREE.Vector3(0, .9 * p.taas, 0)));
      assert.ok(hx > 0 && hx < 720, `${at}: head x ${hx.toFixed(1)}`);
      assert.ok(hy < K.CAP_TOP, `${at}: head y ${hy.toFixed(1)} under the captions`);
      const [lx, ly] = K.screen(cam, leanedHead(p, cam));
      assert.ok(lx > 0 && lx < 720 && ly > 0 && ly < K.CAP_TOP, `${at}: leaned head at ${lx.toFixed(1)}, ${ly.toFixed(1)}`);
      // where the camera is, against the heading
      const g = k.pos.clone().sub(w).setY(0), a = groundAngle(k.pos, w, h);
      if (anggulo === 'salubong') assert.ok(g.dot(h) > 0, `${at}: camera ahead (${g.dot(h).toFixed(3)})`);
      if (anggulo === 'sunod') assert.ok(g.dot(h) < 0, `${at}: camera behind (${g.dot(h).toFixed(3)})`);
      if (anggulo === 'pahilis') assert.ok(a >= 30 && a <= 60, `${at}: ${a.toFixed(1)} deg`);
      if (anggulo === 'gilid') assert.ok(a >= 75 && a <= 105, `${at}: ${a.toFixed(1)} deg`);
      if (anggulo === 'paa') {
        assert.ok(k.pos.y < .5, `${at}: camera y ${k.pos.y.toFixed(3)}`);
        const [fx, fy] = K.screen(cam, w);
        assert.ok(fx > 0 && fx < 720 && fy > 0 && fy < 1280, `${at}: feet at ${fx.toFixed(1)}, ${fy.toFixed(1)}`);
      }
      if (anggulo === 'taas') assert.ok(k.pos.y > 3, `${at}: camera y ${k.pos.y.toFixed(3)}`);
      // the street guard, on by default
      assert.ok(Math.abs(k.pos.z) <= 4.001, `${at}: |z| ${k.pos.z.toFixed(3)}`);
    }
  });
}

test('lakadKuha is pure in t: the same t gives the same camera before and after other times, wherever the root is', () => {
  for (const anggulo of ANGGULO) {
    const p = walker(), a = kuha(p, 3, { anggulo }).k;
    for (const t of [7, 1.5, 9.5, 0]) kuha(p, t, { anggulo });
    const b = kuha(p, 3, { anggulo }).k;
    assert.ok(a.pos.equals(b.pos) && a.look.equals(b.look), `${anggulo}: pos and look`);
    assert.equal(a.fov, b.fov);
    // the walk object of t 3 with the root left at another time (lakadSa moved it): lakadKuha reads lakad.at, not the root
    const q = walker(), lak = lakadSa(q, 3, { daan: DAAN, bilis: BILIS });
    lakadSa(q, 6.5, { daan: DAAN, bilis: BILIS });
    const c = K.lakadKuha(3, lak, { anggulo });
    assert.ok(a.pos.equals(c.pos) && a.look.equals(c.look), `${anggulo}: a stale root`);
  }
});

test('lakadKuha: the face (leaned as the card turns) at FACE_Y; salubong and sunod centred, sunod aims past the walker', () => {
  const p = walker();
  for (const anggulo of ANGGULO) for (const size of ['ms', 'fs', 'mcu']) for (const t of TIMES) {
    const { k, cam, w, h } = kuha(p, t, { anggulo, size }), at = `${anggulo} ${size} t ${t}`;
    const [fx, fy] = K.screen(cam, K.face(p, k.pos));            // face(p, from) leans like root.userData.harap
    assert.ok(Math.abs(fy - K.FACE_Y[size] * 1280) < 25, `${at}: face y ${fy.toFixed(1)}, FACE_Y ${K.FACE_Y[size] * 1280}`);
    if (anggulo === 'salubong' || anggulo === 'sunod') assert.ok(Math.abs(fx - 360) < 2, `${at}: face x ${fx.toFixed(2)} centred`);
    if (anggulo === 'sunod') assert.ok(k.look.clone().sub(w).setY(0).dot(h) > 1, `${at}: the aim is past the walker`);
  }
});

test('lakadKuha: panig picks the side, the walker leads into the frame, size sets the distance', () => {
  const p = walker();
  const r = kuha(p, 4, { anggulo: 'gilid' }), l = kuha(p, 4, { anggulo: 'gilid', panig: -1 });
  assert.ok(r.k.pos.z > 2 && l.k.pos.z < -2, `panig 1 on the walker's right (+Z for a +X walk), -1 on the left: ${r.k.pos.z.toFixed(2)}, ${l.k.pos.z.toFixed(2)}`);
  // walking across the frame they sit behind the middle, with room ahead (left of centre going right, and mirrored)
  const [rx] = K.screen(r.cam, K.face(p, r.k.pos)), [lx] = K.screen(l.cam, K.face(p, l.k.pos));
  assert.ok(rx < 330 && lx > 390, `room ahead: ${rx.toFixed(1)}, ${lx.toFixed(1)}`);
  for (const anggulo of ['salubong', 'sunod']) {
    const a = kuha(p, 4, { anggulo }), b = kuha(p, 4, { anggulo, panig: -1 });
    assert.ok(a.k.pos.equals(b.k.pos), `${anggulo} has no side`);
  }
  // a closer size is a closer camera, a wider fov too
  const ms = kuha(p, 4, { anggulo: 'pahilis' }).k, cu = kuha(p, 4, { anggulo: 'pahilis', size: 'cu' }).k;
  const wide = kuha(p, 4, { anggulo: 'pahilis', fov: 50 }).k, F = K.face(p);
  assert.ok(cu.pos.distanceTo(F) < ms.pos.distanceTo(F) - 1 && wide.pos.distanceTo(F) < ms.pos.distanceTo(F) - .5, 'size and fov set the distance');
  assert.equal(wide.fov, 50);
  assert.throws(() => K.lakadKuha(4, lakadSa(p, 4, { daan: DAAN, bilis: BILIS }), { anggulo: 'harap' }), /anggulo/);
});

test('lakadKuha: the street guard keeps a side camera out of the houses; street 0 turns it off', () => {
  const p = walker(), daan = [[-6, 1.5], [6, 1.5]];          // walking 1.5 m toward the +Z facades
  const on = kuha(p, 4, { anggulo: 'gilid' }, daan).k, off = kuha(p, 4, { anggulo: 'gilid', street: 0 }, daan).k;
  assert.ok(off.pos.z > 4.3, `unguarded the camera is in the house: z ${off.pos.z.toFixed(2)}`);
  assert.ok(Math.abs(on.pos.z) <= 4.001 && on.fov > off.fov, `guarded: z ${on.pos.z.toFixed(3)}, fov ${on.fov.toFixed(1)}`);
  assert.deepEqual(K.guard(on), on, 'what comes out is already guarded');
});

test('lakadKuha: round a corner the camera swings with the walker, smoothly, and settles after a stop', () => {
  const p = walker(), daan = [[-4, 0], [0, 0], [0, 3]], dt = 1 / 30;  // 4 m along +X, then 3 m along +Z
  for (const anggulo of ANGGULO) {
    let prev = null, most = 0;
    for (let t = 0; t <= 8; t += dt) {
      const k = K.lakadKuha(t, lakadSa(p, t, { daan, bilis: BILIS }), { anggulo, street: 0 });
      if (prev) most = Math.max(most, k.pos.distanceTo(prev));
      prev = k.pos;
    }
    assert.ok(most < .25, `${anggulo}: the camera moves at most ${most.toFixed(3)} m a frame`);
  }
  // long after the stop the camera holds still, at the angle it keeps to the last heading (+Z)
  const a = kuha(p, 9, { anggulo: 'gilid', street: 0 }, daan), b = kuha(p, 9.5, { anggulo: 'gilid', street: 0 }, daan);
  assert.ok(a.k.pos.distanceTo(b.k.pos) < 1e-9 && a.k.look.distanceTo(b.k.look) < 1e-9, 'still after the stop');
  const ga = groundAngle(a.k.pos, a.w, dir(0));
  assert.ok(Math.abs(ga - 90) < 1, `gilid to the last heading: ${ga.toFixed(2)} deg`);
});

test('lakadKuha: a steady walk holds the angle and the camera glides; no style flips the view at ms', () => {
  const p = walker(), daan = [[-20, 0], [20, 0]], NOM = { salubong: 0, sunod: 180, pahilis: 45, gilid: 90, paa: 54, taas: 50 };
  for (const anggulo of ANGGULO) {
    let yaw0 = null, wob = 0;
    for (let t = 8; t <= 16; t += 1 / 30) {                    // mid-walk: 40 m at 1.2 m/s
      const { k, w, h } = kuha(p, t, { anggulo }, daan), a = groundAngle(k.pos, w, h);
      assert.ok(Math.abs(a - NOM[anggulo]) < 3, `${anggulo} t ${t.toFixed(2)}: ${a.toFixed(2)} deg`);
      const d = k.look.clone().sub(k.pos), yaw = Math.atan2(d.x, d.z);
      yaw0 ??= yaw; wob = Math.max(wob, Math.abs(yaw - yaw0));
    }
    assert.ok(deg(wob) < .1, `${anggulo}: the aim turns ${deg(wob).toFixed(3)} deg over a steady walk (the stride's surge shows in frame, not as a shake)`);
  }
  for (const istilo of ['karaniwan', 'mabagal', 'pagod', 'masaya', 'takot', 'pasan', 'takbo']) for (const anggulo of ANGGULO) {
    const seen = [];
    for (let t = -1; t <= 14; t += 1 / 30) {
      const lak = lakadSa(p, t, { daan: DAAN, istilo }), k = K.lakadKuha(t, lak, { anggulo }), w = p.root.position;
      const v = piliView(lak.papunta, [k.pos.x - w.x, k.pos.z - w.z]).view;
      if (seen.at(-1) !== v) seen.push(v);
    }
    assert.equal(seen.length, 1, `${istilo} ${anggulo}: ${seen.join(' > ')}`);
  }
});

// ---- a seated or lying face (Task 7C) ----
// a stand-in for a tao() person at (1, .2, -2): an adult of 1.7 m (hips upoTaas over the root when seated)
const tao7 = (o = {}) => { const root = new THREE.Group(); root.position.set(1, .2, -2); root.updateMatrixWorld(true); return { root, taas: 1.7, upoTaas: (.355 - .2) * 1.7, ...o }; };
const at3 = (v, x, y, z, m) => { for (const [a, b, n] of [[v.x, x, 'x'], [v.y, y, 'y'], [v.z, z, 'z']]) assert.ok(Math.abs(a - b) < 1e-9, `${m} ${n}: ${a} vs ${b}`); };
test('face: part way down, the head drops by .2 x upo of the height (true is 1); headOf and point read it', () => {
  const p = tao7();
  for (const [upo, drop] of [[undefined, 0], [false, 0], [0, 0], [.25, .05], [.5, .1], [1, .2], [true, .2]]) {
    at3(K.face(p, null, upo), 1, .2 + (.836 - drop) * 1.7, -2, `upo ${upo}`);
    at3(K.headOf({ p, upo }), 1, .2 + (.836 - drop) * 1.7, -2, `headOf upo ${upo}`);
    at3(K.point({ p, upo }), 1, .2 + (.836 - drop) * 1.7, -2, `point upo ${upo}`);
  }
  // leaned toward a camera above, by the same rule as standing, at the dropped height
  const from = new THREE.Vector3(1, 3, 1), h = (.836 - .1) * 1.7, f = K.face(p, from, .5);
  assert.ok(Math.abs(f.distanceTo(p.root.position) - h) < 1e-9, 'the lean keeps the height from the feet');
  assert.ok(f.z < -2 && f.y < .2 + h, 'leaned back, away from the camera');
});
test('face: lying, the head goes back about the hips toward ulo and rests about a head radius over the surface', () => {
  const p = tao7(), hips = .2 + p.upoTaas, L = (.836 - .2) * 1.7 - p.upoTaas, R = (1.004 - .836) * 1.7;
  for (const ulo of [0, Math.PI / 2, -2.4]) {
    at3(K.face(p, null, undefined, { higa: 1, ulo }), 1 + Math.sin(ulo) * L, hips + R, -2 + Math.cos(ulo) * L, `ulo ${ulo} flat`);
    // part way: on the circle about the hips, a radius' share up
    const e = .3 * Math.PI / 2;
    at3(K.face(p, null, undefined, { higa: .3, ulo }), 1 + Math.sin(ulo) * L * Math.sin(e), hips + L * Math.cos(e) + R * Math.sin(e), -2 + Math.cos(ulo) * L * Math.sin(e), `ulo ${ulo} .3`);
    // higa 0+ joins the seated head, leaned toward a camera too
    const from = new THREE.Vector3(3, 2.5, 2);
    assert.ok(K.face(p, from, undefined, { higa: 1e-6, ulo }).distanceTo(K.face(p, from, 1)) < 1e-4, `ulo ${ulo}: higa 0+ is seated`);
  }
  // the head toward -Z when no ulo is known (the engine's beds have their pillows there)
  at3(K.face(p, null, undefined, { higa: 1 }), 1, hips + R, -2 - L, 'default ulo');
  // a person tauhan last drew lying: read as drawn when the call says nothing; a call's own higa wins
  const q = tao7({ pose: { upo: 0, higa: 1, ulo: Math.PI / 2 } });
  at3(K.face(q), 1 + L, hips + R, -2, 'read from P.pose');
  at3(K.headOf({ p: q }), 1 + L, hips + R, -2, 'headOf reads it too');
  at3(K.face(q, null, undefined, { higa: 0 }), 1, .2 + .836 * 1.7, -2, 'higa 0 given: upright, standing');
  // an older reel's mark (higa: true on a pose) is not a lying drawing: upright as before
  at3(K.face(tao7({ pose: { higa: true } })), 1, .2 + .836 * 1.7, -2, 'a boolean mark');
});
test('face: a lean (with the heading) bends the head forward about the hips; headOf and point read a kilos at(t)', () => {
  const p = tao7(), hips = .2 + p.upoTaas + .2 * .5 * 1.7, L = (.836 - .1) * 1.7 - (p.upoTaas + .1 * 1.7), a = .4;
  for (const papunta of [0, Math.PI / 2, -2]) {
    const want = [1 + Math.sin(papunta) * L * Math.sin(a), hips + L * Math.cos(a), -2 + Math.cos(papunta) * L * Math.sin(a)];
    at3(K.face(p, null, .5, { lean: a, papunta }), ...want, `papunta ${papunta}`);
    at3(K.headOf({ p, upo: .5, lean: a, papunta }), ...want, `headOf ${papunta}`);
    at3(K.point({ p, upo: .5, lean: a, papunta }), ...want, `point ${papunta}`);
  }
  // no heading, no lean: upright
  at3(K.face(p, null, .5, { lean: a }), 1, .2 + (.836 - .1) * 1.7, -2, 'no heading');
});
const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m}: ${a} vs ${b}`);
test('uloNgKard: the head\'s radius point is one drawn radius from the drawn centre along the card, wherever the head is', () => {
  // a 1.7 m card (feet at its origin) on a root turned and moved, its head drawn off the card's middle (a lying profile
  // head, a lean) or not given (the older looks)
  const root = new THREE.Group(), card = new THREE.Mesh(new THREE.PlaneGeometry(.9, 1.7).translate(0, .85, 0));
  root.add(card); root.position.set(1, .2, -2); root.rotation.y = .7; card.rotation.x = -.3; root.updateMatrixWorld(true);
  const uloCy = .1, hl0 = 1.7 - uloCy * 1.7, Rl = Math.min(.3, Math.max(.12, 1.004 - hl0 / 1.7)) * 1.7;
  const xAxis = new THREE.Vector3(1, 0, 0).transformDirection(card.matrixWorld);
  for (const gitnaUlo of [new THREE.Vector3(.8, .4, 0), new THREE.Vector3(-.8, 1.2, 0), new THREE.Vector3(.1, 1.3, 0), null]) {
    const P = { card, taas: 1.7, uloCy, gitnaUlo }, u = K.uloNgKard(P, .5, .01);
    const want = gitnaUlo ?? new THREE.Vector3(0, hl0 - (.2 * .5 + .01) * 1.7, 0), m = `head at ${want.x}, ${want.y}`;
    assert.ok(u.ulo.distanceTo(want) < 1e-6, `${m}: ulo ${u.ulo.toArray()}`);   // (the card's box is float32)
    assert.ok(u.gitna.distanceTo(card.localToWorld(want.clone())) < 1e-6, `${m}: centre`);
    near(u.Rl, Rl, 1e-6, `${m}: Rl`);
    near(u.gilid.distanceTo(u.gitna), Rl, 1e-9, `${m}: the radius point is Rl from the centre`);
    near(u.gilid.clone().sub(u.gitna).normalize().dot(xAxis), 1, 1e-9, `${m}: along the card's width`);
  }
});
