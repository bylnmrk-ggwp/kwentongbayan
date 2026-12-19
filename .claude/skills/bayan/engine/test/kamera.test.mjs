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

// a stand-in for a tao() person: what lakadSa and lakadKuha read; its look the default, kinang (lakad.js uloNg: its face
// .804 of the height up, as tauhan.js draws it)
const walker = () => ({ root: new THREE.Group(), taas: 1.62, binti: .567, look: { estilo: 'kinang' }, set() {} });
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
// a stand-in for a tao() person at (1, .2, -2): an adult of 1.7 m (hips upoTaas over the root when seated) in the
// default look, kinang. The camera aims at the head that look draws (Part 3 D2): its centre H0 = 1.004 - .2 of the height
// up and its radius R0 = .2 of it (lakad.js ULO_HR.kinang; before D2 every look got the older dati .836 and .168)
const H0 = .804, R0 = .2;
const tao7 = (o = {}) => { const root = new THREE.Group(); root.position.set(1, .2, -2); root.updateMatrixWorld(true); return { root, taas: 1.7, upoTaas: (.355 - .2) * 1.7, look: { estilo: 'kinang' }, ...o }; };
const at3 = (v, x, y, z, m) => { for (const [a, b, n] of [[v.x, x, 'x'], [v.y, y, 'y'], [v.z, z, 'z']]) assert.ok(Math.abs(a - b) < 1e-9, `${m} ${n}: ${a} vs ${b}`); };
test('face: part way down, the head drops by .2 x upo of the height (true is 1); headOf and point read it', () => {
  const p = tao7();
  for (const [upo, drop] of [[undefined, 0], [false, 0], [0, 0], [.25, .05], [.5, .1], [1, .2], [true, .2]]) {
    // (H0, was .836: the kinang head as drawn, D2)
    at3(K.face(p, null, upo), 1, .2 + (H0 - drop) * 1.7, -2, `upo ${upo}`);
    at3(K.headOf({ p, upo }), 1, .2 + (H0 - drop) * 1.7, -2, `headOf upo ${upo}`);
    at3(K.point({ p, upo }), 1, .2 + (H0 - drop) * 1.7, -2, `point upo ${upo}`);
  }
  // leaned toward a camera above, by the same rule as standing, at the dropped height (H0, was .836: D2)
  const from = new THREE.Vector3(1, 3, 1), h = (H0 - .1) * 1.7, f = K.face(p, from, .5);
  assert.ok(Math.abs(f.distanceTo(p.root.position) - h) < 1e-9, 'the lean keeps the height from the feet');
  assert.ok(f.z < -2 && f.y < .2 + h, 'leaned back, away from the camera');
});
test('face: lying, the head goes back about the hips toward ulo and rests about a head radius over the surface', () => {
  // (H0 and R0, were .836 and 1.004 - .836: the kinang head as drawn lies further down the body and is bigger, D2)
  const p = tao7(), hips = .2 + p.upoTaas, L = (H0 - .2) * 1.7 - p.upoTaas, R = R0 * 1.7;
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
  at3(K.face(q, null, undefined, { higa: 0 }), 1, .2 + H0 * 1.7, -2, 'higa 0 given: upright, standing');   // (H0, was .836: D2)
  // an older reel's mark (higa: true on a pose) is not a lying drawing: upright as before (H0, was .836: D2)
  at3(K.face(tao7({ pose: { higa: true } })), 1, .2 + H0 * 1.7, -2, 'a boolean mark');
});
test('face: a lean (with the heading) bends the head forward about the hips; headOf and point read a kilos at(t)', () => {
  // (H0, was .836: the kinang head as drawn, D2)
  const p = tao7(), hips = .2 + p.upoTaas + .2 * .5 * 1.7, L = (H0 - .1) * 1.7 - (p.upoTaas + .1 * 1.7), a = .4;
  for (const papunta of [0, Math.PI / 2, -2]) {
    const want = [1 + Math.sin(papunta) * L * Math.sin(a), hips + L * Math.cos(a), -2 + Math.cos(papunta) * L * Math.sin(a)];
    at3(K.face(p, null, .5, { lean: a, papunta }), ...want, `papunta ${papunta}`);
    at3(K.headOf({ p, upo: .5, lean: a, papunta }), ...want, `headOf ${papunta}`);
    at3(K.point({ p, upo: .5, lean: a, papunta }), ...want, `point ${papunta}`);
  }
  // no heading, no lean: upright
  at3(K.face(p, null, .5, { lean: a }), 1, .2 + (H0 - .1) * 1.7, -2, 'no heading');   // (H0, was .836: D2)
});
const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m}: ${a} vs ${b}`);
test('uloNgKard: the head\'s radius point is one drawn radius from the drawn centre along the card, wherever the head is', () => {
  // a 1.7 m card (feet at its origin) on a root turned and moved, its head drawn off the card's middle (a lying profile
  // head, a lean) or not given (a stand-in: its look's standing head). The head's height and radius are the person's own,
  // as tao() sets them (P.uloTaas, P.uloR: with the hair), else the look's (D2: before it the radius came from
  // P.uloCy's height, 1.004 - that, without the hair, and a stand-in without P.uloCy got the dati head)
  const root = new THREE.Group(), card = new THREE.Mesh(new THREE.PlaneGeometry(.9, 1.7).translate(0, .85, 0));
  root.add(card); root.position.set(1, .2, -2); root.rotation.y = .7; card.rotation.x = -.3; root.updateMatrixWorld(true);
  const xAxis = new THREE.Vector3(1, 0, 0).transformDirection(card.matrixWorld), look = { estilo: 'kinang' };
  for (const [own, hl0, Rl] of [[{ uloTaas: 1.53, uloR: .35 }, 1.53, .35], [{}, H0 * 1.7, R0 * 1.7]]) for (const gitnaUlo of [new THREE.Vector3(.8, .4, 0), new THREE.Vector3(-.8, 1.2, 0), new THREE.Vector3(.1, 1.3, 0), null]) {
    const P = { card, taas: 1.7, look, gitnaUlo, ...own }, u = K.uloNgKard(P, .5, .01);
    const want = gitnaUlo ?? new THREE.Vector3(0, hl0 - (.2 * .5 + .01) * 1.7, 0), m = `${own.uloR ? 'its own' : 'the look\'s'} head at ${want.x}, ${want.y}`;
    assert.ok(u.ulo.distanceTo(want) < 1e-6, `${m}: ulo ${u.ulo.toArray()}`);
    assert.ok(u.gitna.distanceTo(card.localToWorld(want.clone())) < 1e-6, `${m}: centre`);
    near(u.Rl, Rl, 1e-6, `${m}: Rl`);
    near(u.gilid.distanceTo(u.gitna), Rl, 1e-9, `${m}: the radius point is Rl from the centre`);
    near(u.gilid.clone().sub(u.gitna).normalize().dot(xAxis), 1, 1e-9, `${m}: along the card's width`);
  }
});

// ---- the head the look draws (Part 3 D2) ----
// any property is a no-op function that returns another; as a number it is 0 (tao() in node: its canvas draws nothing)
const wala = new Proxy(function () {}, {
  get: (_, k) => k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : wala, apply: () => wala, set: () => true,
});
const ULO = { kinang: [.804, .2], bilog: [.826, .178], dati: [.836, .168] };   // the adult head: centre up, radius (x height)
// lakad.js ULO_HR: the bare head's radius (x height), adult or child
const uloHR = (estilo, edad) => ({ kinang: [.2, .228], bilog: [.178, .212], dati: [.168, .2] })[estilo][edad ? 1 : 0];
test('face aims at the head the look draws: its centre 1.004 - its radius up; a tao()\'s own numbers first', async () => {
  for (const [estilo, [up, r]] of Object.entries(ULO)) {
    const p = tao7({ look: { estilo } });
    at3(K.face(p), 1, .2 + up * 1.7, -2, `${estilo} standing`);
    at3(K.face(p, null, true), 1, .2 + (up - .2) * 1.7, -2, `${estilo} seated`);
    const hips = .2 + p.upoTaas, L = (up - .2) * 1.7 - p.upoTaas;
    at3(K.face(p, null, undefined, { higa: 1, ulo: 0 }), 1, hips + r * 1.7, -2 + L, `${estilo} lying`);
  }
  // a child: its bigger head lower (kinang .228, bilog .212, dati .2 of the height)
  for (const [estilo, r] of [['kinang', .228], ['bilog', .212], ['dati', .2]])
    at3(K.face(tao7({ look: { estilo, edad: 'bata' } })), 1, .2 + (1.004 - r) * 1.7, -2, `${estilo} child`);
  // no look at all (a reel's own stand-in, an older reel's person): the older looks' head, as before
  at3(K.face(tao7({ look: undefined })), 1, .2 + .836 * 1.7, -2, 'no look');
  // a person drawn by tao(): its own head (P.uloTaas, and P.uloR, with the hair, for a lying head), whatever the look
  // says, and in every look the camera's point is that drawn centre
  const q = tao7({ uloTaas: 1.3, uloR: .4, uloLayo: .6 });
  at3(K.face(q), 1, .2 + 1.3, -2, 'its own standing head');
  at3(K.face(q, null, undefined, { higa: 1, ulo: 0 }), 1, .2 + q.upoTaas + .4, -2 + (1.3 - .2 * 1.7 - q.upoTaas), 'its own lying head');
  globalThis.document ??= { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => wala }) };
  const { tao, LOOKS } = await import('../src/tauhan.js');
  for (const estilo of Object.keys(ULO)) for (const edad of [undefined, 'bata']) {
    const P = tao({ ...LOOKS.tatay, estilo, edad }), at = `tao() ${estilo} ${edad ?? 'adult'}`;
    P.root.position.set(-1, .16, 2); P.root.updateMatrixWorld(true);
    at3(K.face(P), -1, .16 + P.uloTaas, 2, at);
    assert.ok(Math.abs(P.uloTaas - (1.004 - uloHR(estilo, edad)) * P.taas) < 1e-12, `${at}: the drawn centre (tauhan.js HY)`);
  }
});
test('close-up sizes scale with the head as drawn, hair and all, against a 1.6 m adult\'s bare head in the same look', async () => {
  const H = (p, size) => K.frame(p, { size }).H;
  for (const estilo of Object.keys(ULO)) {
    // a stand-in of the look without its own radius: an adult's close-ups as wide as before D2, the rest by its height
    const a = tao7({ taas: 1.6, look: { estilo } });
    for (const [size, h] of Object.entries(K.SIZE)) near(H(a, size), h, 1e-9, `${estilo} adult 1.6 m ${size}`);
    // a child of 1.1 m: wider by its bigger head (before D2: by dati's .2 / .168 whatever the look)
    const k = tao7({ taas: 1.1, look: { estilo, edad: 'bata' } });
    near(H(k, 'cu'), K.SIZE.cu * uloHR(estilo, 'bata') * 1.1 / (uloHR(estilo) * 1.6), 1e-9, `${estilo} child cu`);
    near(H(k, 'ms'), K.SIZE.ms * 1.1 / 1.6, 1e-9, `${estilo} child ms: by the height`);
  }
  // no look: the older looks' head, as before
  near(H(tao7({ taas: 1.6, look: undefined }), 'mcu'), K.SIZE.mcu, 1e-9, 'no look');
  // a person drawn by tao(): P.uloR, the radius with the hair (3-4% over the bare head), widens its close-ups that much
  globalThis.document ??= { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => wala }) };
  const { tao, LOOKS } = await import('../src/tauhan.js');
  for (const estilo of Object.keys(ULO)) {
    const P = tao({ ...LOOKS.tatay, estilo }), hair = P.uloR / (uloHR(estilo) * P.taas);
    assert.ok(hair > 1.03 && hair < 1.04, `${estilo}: the hair adds ${((hair - 1) * 100).toFixed(1)}%`);
    for (const size of ['ecu', 'cu', 'mcu']) near(H(P, size), K.SIZE[size] * hair * P.taas / 1.6, 1e-9, `tao() ${estilo} ${size}`);
    near(H(P, 'fs'), K.SIZE.fs * P.taas / 1.6, 1e-9, `tao() ${estilo} fs: by the height`);
  }
});

// ---- parked vehicles (Part 3 C): iwas lifts a walk camera over them ----
const v = (x, y, z) => new THREE.Vector3(x, y, z);
// the template street's parked tricycle and motorcycle as barangay() puts them at seed 4 (Box3.setFromObject)
const TRIKE = new THREE.Box3(v(-9.95, 0, .07), v(-7.97, 1.85, 1.99)), MOTOR = new THREE.Box3(v(4.44, 0, -2.8), v(6.34, 1.37, -1.92));
const SASAKYAN = [TRIKE, MOTOR];
// strictly inside (on the grown box's top face is .3 m clear of the vehicle: where a lift puts the camera)
const loob = (b, p) => p.x > b.min.x && p.x < b.max.x && p.y > b.min.y && p.y < b.max.y && p.z > b.min.z && p.z < b.max.z;
const lumaki = b => b.clone().expandByScalar(.3);
// the sweep: [what, path, the root's y (the sidewalks are .16 up), lakadKuha's options]. The first five put today's
// camera inside the tricycle; paa passes beside the motorcycle, low (lifting it would take 1.42 m: over the 1 m cap)
const IKOT = [
  ['south sidewalk +x pahilis ms panig -1', [[-18, 3.65], [-4, 3.65]], .16, { anggulo: 'pahilis', size: 'ms', panig: -1 }],
  ['north sidewalk +x gilid fs', [[-18, -3.65], [-4, -3.65]], .16, { anggulo: 'gilid', size: 'fs' }],
  ...['mcu', 'ms', 'fs'].map(size => [`road z 1 -x salubong ${size}`, [[2, 1], [-7, 1]], 0, { anggulo: 'salubong', size }]),
  ['road -x paa ms past the motor', [[12, -.4], [0, -.4]], 0, { anggulo: 'paa', size: 'ms' }],
];
// every frame of a sweep walk at 30 fps, from before the start to after the stop
function ikot(daan, y0, o) {
  const p = walker(), out = []; p.root.position.y = y0;
  const end = Math.hypot(daan[1][0] - daan[0][0], daan[1][1] - daan[0][1]) / BILIS + 1.5;
  for (let f = -15; f <= end * 30; f++) {
    const t = f / 30, lak = lakadSa(p, t, { daan, bilis: BILIS }), k = K.lakadKuha(t, lak, o);
    const cam = new THREE.PerspectiveCamera(k.fov, 720 / 1280); K.apply(cam, k);
    out.push({ t, k, cam, w: p.root.position.clone(), p });
  }
  return out;
}
const tahimik = f => { const w = console.warn, said = []; console.warn = (...a) => said.push(a.join(' ')); try { return [f(), said]; } finally { console.warn = w; } };
test('iwas: no frame of the sweep puts the camera inside a parked vehicle, it moves smoothly, the face stays framed', () => {
  for (const [what, daan, y0, o] of IKOT) {
    const today = ikot(daan, y0, o), paa = o.anggulo === 'paa';
    const near = Math.min(...today.map(({ k }) => {
      const b = lumaki(MOTOR); return Math.hypot(Math.max(b.min.x - k.pos.x, 0, k.pos.x - b.max.x), Math.max(b.min.z - k.pos.z, 0, k.pos.z - b.max.z));
    }));
    if (paa) assert.ok(near < .8 && near > 0, `${what}: today the camera passes beside the motorcycle (${near.toFixed(2)} m)`);
    else assert.ok(today.some(({ k }) => loob(lumaki(TRIKE), k.pos)), `${what}: today the camera goes inside the tricycle`);
    const [now] = tahimik(() => ikot(daan, y0, { ...o, iwas: SASAKYAN }));
    let prev = null, most = 0;
    for (const [i, { t, k, cam, w, p }] of now.entries()) {
      const at = `${what} t ${t.toFixed(2)}`;
      for (const b of SASAKYAN) assert.ok(!loob(lumaki(b), k.pos), `${at}: the camera ${k.pos.toArray().map(x => x.toFixed(2))} is inside a vehicle`);
      if (prev) most = Math.max(most, k.pos.distanceTo(prev));
      prev = k.pos;
      // only the height changes: the aim, the lens and the ground position are today's
      const k0 = today[i].k;
      assert.ok(k.look.equals(k0.look) && k.fov === k0.fov && k.pos.x === k0.pos.x && k.pos.z === k0.pos.z && k.pos.y >= k0.pos.y, `${at}: only the height changes`);
      if (paa) assert.ok(k.pos.y < .5, `${at}: paa stays low (${k.pos.y.toFixed(3)})`);
      // the face on screen above the captions, upright and leaned as the card turns (the root back where it was then)
      p.root.position.copy(w);
      const [hx, hy] = K.screen(cam, w.clone().add(v(0, .9 * p.taas, 0)));
      assert.ok(hx > 0 && hx < 720 && hy > 0 && hy < K.CAP_TOP, `${at}: head at ${hx.toFixed(1)}, ${hy.toFixed(1)}`);
      const [lx, ly] = K.screen(cam, leanedHead(p, cam));
      assert.ok(lx > 0 && lx < 720 && ly > 0 && ly < K.CAP_TOP, `${at}: leaned head at ${lx.toFixed(1)}, ${ly.toFixed(1)}`);
    }
    assert.ok(most < .15, `${what}: the camera moves at most ${most.toFixed(3)} m a frame`);
    if (!paa) assert.ok(now.some(({ k }, i) => k.pos.y > today[i].k.pos.y + .2), `${what}: it rose over the tricycle`);
  }
});

test('iwas: without it, with an empty list, a box 20 m away or hidden vehicles, the camera is today\'s', () => {
  // the vehicles as Object3Ds, hidden themselves (a reel's A.motor.visible = false) or under a hidden parent (its street)
  const kahon = (w, h, d, x, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d)); m.position.set(x, h / 2, z); return m; };
  const trike = () => kahon(1.98, 1.85, 1.92, -8.96, 1.03), motor = () => kahon(1.9, 1.37, .88, 5.39, -2.36);
  const own = [trike(), motor()], street = new THREE.Group();
  for (const m of own) m.visible = false;
  street.add(trike(), motor()); street.visible = false;
  const far = new THREE.Box3(v(-30, 0, 20), v(-28, 1.9, 22));
  for (const [what, daan, y0, o] of IKOT) {
    const today = ikot(daan, y0, o);
    for (const [kind, iwas] of [['none', undefined], ['empty', []], ['far', [far]], ['hidden', own], ['hidden parent', street.children]]) {
      const [now, said] = tahimik(() => ikot(daan, y0, { ...o, iwas }));
      for (const [i, { k }] of now.entries()) assert.deepEqual(k, today[i].k, `${what} ${kind} t ${today[i].t.toFixed(2)}`);
      assert.deepEqual(said, [], `${what} ${kind}: no warning`);
    }
    // shown again: the camera rises over the tricycle (and paa warns by the motorcycle), an Object3D boxed where it is
    for (const shown of [own, [street]]) {
      for (const m of shown) m.visible = true;
      const [seen, said] = tahimik(() => ikot(daan, y0, { ...o, iwas: shown === own ? own : street.children })), [boxed] = tahimik(() => ikot(daan, y0, { ...o, iwas: SASAKYAN }));
      for (const [i, { k }] of seen.entries()) assert.ok(Math.abs(k.pos.y - boxed[i].k.pos.y) < 1e-6, `${what} t ${seen[i].t.toFixed(2)}: as the boxes`);
      if (o.anggulo === 'paa') assert.equal(said.length, 1, `${what}: the motorcycle is too high to go over`);
      for (const m of shown) m.visible = false;
    }
  }
  // apply: the same camera with or without a far list
  const k = K.lakadKuha(4, lakadSa(walker(), 4, { daan: DAAN, bilis: BILIS }), { anggulo: 'gilid' });
  const a = new THREE.PerspectiveCamera(), b = new THREE.PerspectiveCamera();
  assert.deepEqual(K.apply(a, k, { street: 4 }), K.apply(b, k, { street: 4, iwas: [far] }));
  assert.ok(a.matrixWorld.equals(b.matrixWorld) && a.projectionMatrix.equals(b.projectionMatrix), 'apply: the same camera');
});

test('iwasan: inside the grown footprint the camera goes over the top by gilid, softly near it, not at all past lambot', () => {
  const box = new THREE.Box3(v(0, 0, 0), v(2, 1.8, 1)), look = v(-3, 1.4, -3);
  const at = (x, y, z) => ({ pos: v(x, y, z), look: look.clone(), fov: 38, roll: 0, fp: v(-3, 1.5, -3) });
  const over = K.iwasan(at(1, 1.5, .5), [box]);
  assert.equal(over.pos.y, 1.8 + .3, 'inside: gilid over the top');
  assert.ok(over.pos.x === 1 && over.pos.z === .5 && over.look.equals(look) && over.fov === 38 && over.fp.equals(v(-3, 1.5, -3)), 'only the height');
  assert.equal(K.iwasan(at(2.2, 1.5, .5), [box]).pos.y, 2.1, 'on the grown footprint (within gilid of the side): all the way');
  // between: d = .4 past the grown side, half of lambot .8: smoothstep(.5) = .5
  near(K.iwasan(at(2 + .3 + .4, 1.5, .5), [box]).pos.y, 1.5 + .5 * .6, 1e-12, 'half way out: half the lift');
  for (const [x, y] of [[3.2, 1.5], [3.5, 1.5], [1, 2.5], [1, 2.1]]) {
    const K0 = at(x, y, .5);
    assert.equal(K.iwasan(K0, [box]), K0, `x ${x} y ${y}: untouched, the same kuha`);
  }
  // an Object3D in a moved group (a second street built far off) before anything has updated its matrices: where it is
  const g = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(2, 1.8, 1));
  g.position.set(300, 0, 0); m.position.set(1, .9, .5); g.add(m);
  near(K.iwasan(at(301, 1.5, .5), [m]).pos.y, 2.1, 1e-6, 'in a moved group');
  const K1 = at(1, 1.5, .5);
  assert.equal(K.iwasan(K1, [m]), K1, 'not where it would be in an unmoved group');
  // options: a wider margin, a longer fade
  assert.equal(K.iwasan(at(1, 1.5, .5), [box], { gilid: .5 }).pos.y, 2.3);
  assert.ok(K.iwasan(at(3.3, 1.5, .5), [box], { lambot: 1.6 }).pos.y > 1.5, 'lambot reaches further');
  // several vehicles: each lift is from the camera's own height and the highest wins (no lift on top of another):
  // the same box twice lifts as once, and a lower one inside the same footprint changes nothing
  near(K.iwasan(at(2.7, 1.5, .5), [box, box]).pos.y, 1.8, 1e-12, 'one box twice');
  const low = new THREE.Box3(v(0, 0, 0), v(2, 1.4, 1));
  assert.equal(K.iwasan(at(1, 1.5, .5), [low, box]).pos.y, 2.1);
  assert.equal(K.iwasan(at(1, 1.5, .5), [box, low]).pos.y, 2.1);
});

test('iwasan: a lift over 1 m (a bus, a paa camera by a motorcycle) leaves the camera and warns once per vehicle', () => {
  const bus = new THREE.Box3(v(0, 0, 0), v(10, 3.2, 2.5)), K0 = { pos: v(5, 1.7, 1), look: v(5, 1.4, 6), fov: 38, roll: 0 };
  const [[a, b], said] = tahimik(() => [K.iwasan(K0, [bus]), K.iwasan(K0, [bus])]);
  assert.equal(a, K0); assert.equal(b, K0);
  assert.equal(said.length, 1, `one warning: ${said.join(' | ')}`);
  assert.match(said[0], /iwas/);
  // the same camera beside a car it can go over still rises
  const car = new THREE.Box3(v(-3, 0, 0), v(-1, 1.5, 2));
  const [c, said2] = tahimik(() => K.iwasan({ ...K0, pos: v(-2, 1.4, 1) }, [bus, car]));
  assert.equal(c.pos.y, 1.8); assert.deepEqual(said2, []);
});

test('iwasan: from 1 to 1.4 m of needed lift the lift fades out, so a camera craning down or shaking there glides', () => {
  // the band itself, over a fresh box (top 1.8, grown 2.1): the full lift up to 1 m, half at 1.2, none from 1.4
  const kahon = () => new THREE.Box3(v(0, 0, 0), v(2, 1.8, 1)), at = y => ({ pos: v(1, y, .5), look: v(-3, 1.4, -3), fov: 38, roll: 0 });
  const box = kahon(), K69 = at(.69);
  const [[full, half, low, stays], said] = tahimik(() => [K.iwasan(at(1.1), [box]), K.iwasan(at(.9), [box]), K.iwasan(at(.71), [box]), K.iwasan(K69, [box])]);
  assert.equal(full.pos.y, 2.1, 'need 1 m: all the way');
  near(half.pos.y, .9 + .5 * 1.2, 1e-12, 'need 1.2 m: half of it');
  assert.ok(low.pos.y > .71 && low.pos.y - .71 < .005, `need 1.39 m: next to nothing (${(low.pos.y - .71).toFixed(5)})`);
  assert.equal(stays, K69, 'need 1.41 m: the camera stays, the same kuha');
  assert.equal(said.length, 1, `one warning for the box: ${said.join(' | ')}`);
  // need 1.42 m, a paa camera's by the motorcycle (a fresh box): it stays and says so
  const paa = kahon(), Kp = at(2.1 - 1.42), [p1, s0] = tahimik(() => K.iwasan(Kp, [paa]));
  assert.equal(p1, Kp); assert.equal(s0.length, 1); assert.match(s0[0], /it stays/);
  // beside it in the band (not inside): no warning; over it part way up and still inside: a warning, once
  const [, s1] = tahimik(() => K.iwasan({ ...at(.9), pos: v(2.5, .9, .5) }, [kahon()]));
  assert.deepEqual(s1, [], 'beside it: no warning');
  const over = kahon(), [[o1, o2], s2] = tahimik(() => [K.iwasan(at(.9), [over]), K.iwasan(at(.9), [over])]);
  assert.ok(o1.pos.y < 1.8 && o2.pos.y === o1.pos.y, `part way: ${o1.pos.y}`);
  assert.equal(s2.length, 1); assert.match(s2[0], /still inside/);
  // the reviewer's crane: down from 2.2 m to .2 m over 4 s at 30 fps over the street's motorcycle, .3 m past its side and
  // beside the tricycle. The hard cut dropped the camera 1.015 m (.963 by the tricycle) in one frame
  for (const [what, box2, x, z] of [['over the motorcycle', MOTOR, 5.4, -2.36], ['.3 m past its side', MOTOR, 5.4, -1.62], ['beside the tricycle', TRIKE, -9, 2.4]]) {
    const ys = tahimik(() => Array.from({ length: 121 }, (_, i) => K.iwasan({ pos: v(x, 2.2 - 2 * i / 120, z), look: v(0, 1, -3), fov: 38, roll: 0 }, [box2]).pos.y))[0];
    const most = Math.max(...ys.slice(1).map((y, i) => Math.abs(y - ys[i])));
    assert.ok(most < .15, `${what}: the camera moves at most ${most.toFixed(3)} m a frame`);
    assert.ok(Math.max(...ys) > box2.max.y && Math.abs(ys.at(-1) - .2) < 1e-9, `${what}: it goes over, then down to the crane's own .2 m`);
  }
  // handheld shake of +-1 cm at the band's start (1.15 m beside the tricycle: need 1.0) and in its middle (.95: 1.2)
  for (const y0 of [1.15, .95]) {
    const ys = Array.from({ length: 8 }, (_, i) => K.iwasan({ pos: v(-9, y0 + (i % 2 ? .01 : -.01), 2.2), look: v(0, 1, 3), fov: 38, roll: 0 }, [TRIKE]).pos.y);
    const most = Math.max(...ys.slice(1).map((y, i) => Math.abs(y - ys[i])));
    assert.ok(most < (y0 > 1 ? .02 : .15), `shaking at ${y0} m: ${ys.map(y => y.toFixed(3)).join(' ')}`);
  }
});

test('iwas: apply lifts any kuha (after the street guard); lakadKuha lifts before the lampas aim', () => {
  const box = new THREE.Box3(v(-1, 0, 3), v(1, 1.85, 5)), k = { pos: v(0, 1.5, 4.5), look: v(0, 1.3, 0), fov: 38, roll: 0 };
  const c = new THREE.PerspectiveCamera();
  K.apply(c, k, { iwas: [box] });
  assert.ok(Math.abs(c.position.y - 2.15) < 1e-12 && c.position.z === 4.5, `apply: lifted to ${c.position.y}`);
  K.apply(c, k, { street: 4, iwas: [box] });           // the guard slides it to z 4 first, still over the box
  assert.ok(Math.abs(c.position.z - 4) < 1e-12 && Math.abs(c.position.y - 2.15) < 1e-12, `apply with street: ${c.position.toArray()}`);
  // sunod, behind a walker on the road setting off by the tricycle: the camera starts inside it
  const p = walker(), daan = [[-6, 1], [2, 1]], o = { anggulo: 'sunod' };
  const lak = lakadSa(p, 1, { daan, bilis: BILIS }), k0 = K.lakadKuha(1, lak, o), k1 = K.lakadKuha(1, lak, { ...o, iwas: SASAKYAN });
  assert.ok(loob(lumaki(TRIKE), k0.pos) && k1.pos.y > k0.pos.y + .1, `lifted: ${k0.pos.toArray().map(x => x.toFixed(2))} to y ${k1.pos.y.toFixed(3)}`);
  // the lampas (2 m past the face along the line) is laid from the lifted camera: the aim before it is today's
  const before = k => k.look.clone().sub(k.pos).setLength(k.look.distanceTo(k.pos) - 2).add(k.pos);
  assert.ok(before(k1).distanceTo(before(k0)) < 1e-9, 'the face aim is the same');
  assert.ok(k1.look.distanceTo(k0.look) > .01, 'the lampas point follows the new line');
});
