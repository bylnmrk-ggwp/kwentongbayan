// beds carry their own width (userData.lapad, unan, higaan, sahig) and humiga/bumangon read them through kama: bed
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

// a canvas stand-in as in tauhan.test.mjs: builders run in node, nothing is drawn
const wala = new Proxy(function () {}, {
  get: (_, k) => k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : wala,
  apply: () => wala, set: () => true,
});
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => wala }) };
const { papag, banig } = await import('../src/gamit.js');
const { kama } = await import('../src/bayan.js');
const { ospitalSilid } = await import('../src/oras.js');
const { humiga, bumangon, saKama } = await import('../src/kilos.js');

const fake = () => ({
  root: { position: { x: 0, y: .3, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } } },
  set(o) { this.last = o; }, binti: .567, upoTaas: .25,
});
const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m}: ${a} vs ${b}`);
// the whole motion of a plan, every 1/30 s
const frames = (f, p, o, tapos) => { const out = []; for (let t = -1; t <= tapos + 1; t += 1 / 30) out.push(f(p, t, o).at(t)); return out; };

test('builders set their own width, pillow height and floor flag', () => {
  const p = papag(); assert.equal(p.userData.lapad, 1.2); assert.equal(p.userData.unan, .12);
  assert.equal(papag({ lapad: 1 }).userData.lapad, 1);
  assert.equal(papag({ unan: false }).userData.unan, 0);
  assert.equal(kama().userData.lapad, 1.5); assert.equal(kama().userData.unan, .12);
  const h = ospitalSilid().userData.kama;   // the room keeps its bed group in userData.kama
  assert.equal(h.userData.lapad, 1); assert.equal(h.userData.unan, .12);
  near(h.userData.higaan.y, .74, 1e-12, 'hospital bed higaan'); assert.equal(h.userData.higaan.x, 0);
  const b = banig(); assert.equal(b.userData.sahig, true); assert.equal(b.userData.unan, 0); assert.equal(b.userData.lapad, 1.5);
  assert.equal(banig({ lapad: 1.1 }).userData.lapad, 1.1);
  assert.notEqual(p.userData.sahig, true);
});

test('saKama reads the bed: higaan in the world, ulo from the head at local -z, width scaled', () => {
  const bed = papag(); bed.position.set(3, 0, -2); bed.rotation.y = .7; bed.scale.x = .75;
  const K = saKama(bed);
  const w = bed.userData.higaan.clone(); bed.localToWorld(w);
  near(K.higaan[0], w.x, 1e-9, 'x'); near(K.higaan[1], w.y, 1e-9, 'y'); near(K.higaan[2], w.z, 1e-9, 'z');
  // the head (-z) points at (-sin .7, -cos .7); ulo = heading of the head as dir(a) = [sin a, cos a]
  near(Math.sin(K.ulo), -Math.sin(.7), 1e-9, 'ulo x'); near(Math.cos(K.ulo), -Math.cos(.7), 1e-9, 'ulo z');
  near(K.lapad, 1.2 * .75, 1e-9, 'scaled width'); assert.equal(K.unan, .12); assert.equal(K.sahig, false);
  assert.equal(saKama(banig()).sahig, true);
});

test('humiga/bumangon with kama: bed give the same motion as the same values by hand', () => {
  const p = fake();
  const beds = [];
  const a = papag(); a.position.set(1, 0, 2); a.rotation.y = .7; beds.push(a);
  const b = kama(); b.position.set(-2, 0, 1); b.scale.x = .75; beds.push(b);
  for (const bed of beds) for (const [f, extra] of [[humiga, { daan: [[4, 4], [bed.position.x + .5, bed.position.z + 1]], simula: .5 }], [bumangon, { simula: .5, daan: [[bed.position.x + 1, bed.position.z + 1], [5, 5]] }]]) {
    const K = saKama(bed), hand = { higaan: K.higaan, ulo: K.ulo, lapad: K.lapad, unan: K.unan, ...extra };
    const viaBed = { kama: bed, ...extra };
    const { tapos } = f(p, 0, hand);
    assert.equal(f(p, 0, viaBed).tapos, tapos);
    assert.deepEqual(frames(f, p, viaBed, tapos), frames(f, p, hand, tapos));
  }
});

test('with wakas upo the edge seat is half the bed\'s width + .05 from the middle, also for a scaled or turned bed', () => {
  for (const [bed, w] of [[papag(), 1.2], [kama(), 1.5], [ospitalSilid().userData.kama, 1]]) {
    bed.position.set(0, 0, 0); bed.updateWorldMatrix(true, false);
    const K = saKama(bed), p = fake(), o = { kama: bed, wakas: 'upo' }, tapos = bumangon(p, 0, o).tapos;
    bumangon(p, tapos + 1, o);
    near(Math.abs(p.root.position.x - K.higaan[0]), w / 2 + .05, 1e-9, `width ${w}`);
  }
  // a bed turned .7 rad: the seat is across its middle line, not the world x
  const bed = papag(); bed.rotation.y = .7; bed.position.set(2, 0, 1);
  const K = saKama(bed), p = fake(), o = { kama: bed, wakas: 'upo' }, tapos = bumangon(p, 0, o).tapos;
  bumangon(p, tapos + 1, o);
  const nx = Math.cos(.7), nz = -Math.sin(.7);   // the bed's own +x in the world
  const across = (p.root.position.x - 2) * nx + (p.root.position.z - 1) * nz;
  near(Math.abs(across), .6 + .05, 1e-9, 'rotated papag edge');
  // a kama scaled .75 in x: 1.5 * .75
  const k = kama(); k.scale.x = .75; k.updateWorldMatrix(true, false);
  const q = fake(), o2 = { kama: k, wakas: 'upo' }; bumangon(q, bumangon(q, 0, o2).tapos + 1, o2);
  near(Math.abs(q.root.position.x), 1.5 * .75 / 2 + .05, 1e-9, 'scaled kama edge');
  void K;
});

test('an explicit lapad (higaan, ulo, unan) beats the bed\'s; neither gives 1.2', () => {
  const bed = kama(), p = fake();
  bumangon(p, bumangon(p, 0, { kama: bed, lapad: 1, wakas: 'upo' }).tapos + 1, { kama: bed, lapad: 1, wakas: 'upo' });
  near(Math.abs(p.root.position.x), .55, 1e-9, 'explicit 1');
  const q = fake(), o = { higaan: [0, .5, 0], ulo: Math.PI, wakas: 'upo' };
  bumangon(q, bumangon(q, 0, o).tapos + 1, o);
  near(Math.abs(q.root.position.x), .65, 1e-9, 'old call: 1.2');
  // explicit higaan wins over the bed's
  const r = fake(), o3 = { kama: bed, higaan: [5, .5, 0], wakas: 'upo' };
  bumangon(r, bumangon(r, 0, o3).tapos + 1, o3);
  near(Math.abs(r.root.position.x - 5), .8, 1e-9, 'explicit higaan, bed width');
});

test('a bed group without userData.lapad is a papag\'s 1.2 wide (times its scale), not NaN; a rolled banig says so', () => {
  const bed = papag(); delete bed.userData.lapad; bed.scale.x = .5;
  near(saKama(bed).lapad, .6, 1e-12, 'no lapad: 1.2 times the scale');
  const p = fake(), o = { kama: bed, wakas: 'upo' };
  bumangon(p, bumangon(p, 0, o).tapos + 1, o);
  near(Math.abs(p.root.position.x), .3 + .05, 1e-9, 'its edge seat');
  // a rolled banig has no higaan: a clear error, not a TypeError from inside
  for (const f of [humiga, bumangon]) {
    assert.throws(() => f(fake(), 0, { kama: banig({ rolyo: true }) }), e => !(e instanceof TypeError) && /higaan/.test(e.message) && /rolyo/.test(e.message) && e.message.startsWith(f.name), f.name);
  }
});

test('kama: banig() lies on the floor: a turned or moved mat gives the same motion as its values by hand', () => {
  const p = fake(), mat = banig(); mat.position.set(1, 0, -2); mat.rotation.y = .7; mat.updateWorldMatrix(true, false);
  const K = saKama(mat);
  assert.equal(K.sahig, true); assert.equal(K.unan, 0); near(K.higaan[1], .015, 1e-12, 'its top');
  for (const [f, extra] of [[humiga, { daan: [[4, 4], [2, 0]], simula: .5 }], [bumangon, { simula: .5, daan: [[2, 0], [4, 4]] }]]) {
    const hand = { higaan: K.higaan, ulo: K.ulo, ...extra }, viaBed = { kama: mat, ...extra };
    const { tapos } = f(p, 0, hand);
    assert.equal(f(p, 0, viaBed).tapos, tapos);
    assert.deepEqual(frames(f, p, viaBed, tapos), frames(f, p, hand, tapos));
    // lying, on the mat
    f(p, f === humiga ? tapos + 1 : -1, viaBed);
    near(p.root.position.y, .015 - p.upoTaas, 1e-12, `${f.name}: on the mat`); assert.equal(p.last.higa, 1); assert.equal(p.last.unan, 0);
  }
});
