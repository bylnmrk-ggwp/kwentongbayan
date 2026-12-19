// tauhan.js's card bookkeeping in node: no browser, so the canvas is a stand-in whose 2D context takes every call and
// draws nothing (what is drawn is checked in the lab, references/bayan-assets/_lab/tauhan); this checks what harap()
// does to the card and its contact shadow
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

// any property is a no-op function that returns another; as a number it is 0
const wala = new Proxy(function () {}, {
  get: (_, k) => k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : wala,
  apply: () => wala, set: () => true,
});
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => wala }) };
const { tao, LOOKS, POSES } = await import('../src/tauhan.js');

// a papag's mat .5 m up; the camera beside it, a little above
const SURFACE = .5, cam = new THREE.PerspectiveCamera(40, 9 / 16, .1, 100);
cam.position.set(0, 1.2, 3); cam.lookAt(0, .5, 0); cam.updateMatrixWorld();
const PAA = { arms: POSES.upo.arms, legs: { L: [Math.PI / 2, 0], R: [Math.PI / 2, 0] }, upo: true };   // legs along the bed

function tao0(look = LOOKS.tatay) {
  const P = tao({ ...look }), scene = new THREE.Scene(); scene.add(P.root);
  const anino = P.root.children.find(o => o.geometry?.type === 'CircleGeometry');
  assert.ok(anino, 'the contact shadow (a circle on the root)');
  return { P, scene, anino, harap: () => { scene.updateMatrixWorld(true); P.root.userData.harap(cam); } };
}

test('the contact shadow hides while seated on a bed (hihiga: the root, and the shadow, are under it) and comes back', () => {
  for (const look of [LOOKS.tatay, LOOKS.bata, LOOKS.bidaButil, LOOKS.lola]) {
    const { P, anino, harap } = tao0(look);
    P.root.position.set(0, 0, 0); P.set({ t: .3, pose: 'tayo', papunta: 0 }); harap();
    assert.equal(anino.visible, true, 'standing on the floor: shown');
    // on the bed's edge, the legs hanging: the feet near the floor, the shadow stays
    P.root.position.set(0, SURFACE - P.upoTaas, .65); P.set({ pose: 'upo', papunta: Math.PI / 2 }); harap();
    assert.equal(anino.visible, true, 'seated on the edge, the legs hanging: shown');
    // the legs up along the bed (kilos.js sets hihiga from halfway through the turn) and the hips moving in
    for (const [hihiga, z] of [[true, .65], [[0, 0], .3], [true, 0]]) {
      P.root.position.set(0, SURFACE - P.upoTaas, z); P.set({ pose: PAA, papunta: Math.PI / 2, hihiga, higa: 0, ulo: -Math.PI / 2 }); harap();
      assert.equal(anino.visible, false, `seated on the bed, hihiga ${JSON.stringify(hihiga)}: hidden`);
    }
    // lying, then sitting up again: still hidden
    P.set({ higa: .5 }); harap(); assert.equal(anino.visible, false, 'lying: hidden');
    P.set({ higa: 0 }); harap(); assert.equal(anino.visible, false, 'sat up, still on the bed: hidden');
    // off the bed: back as it was
    P.root.position.set(0, 0, 1); P.set({ pose: 'tayo', hihiga: false, higa: 0, papunta: 0 }); harap();
    assert.equal(anino.visible, true, 'standing again: shown');
  }
});

test('the shadow comes back as the reel left it: one the reel hid stays hidden; a person who never lies is untouched', () => {
  const { P, anino, harap } = tao0();
  anino.visible = false;   // a reel's own choice
  P.root.position.set(0, SURFACE - P.upoTaas, 0); P.set({ t: .3, pose: PAA, papunta: Math.PI / 2, hihiga: true }); harap();
  assert.equal(anino.visible, false);
  P.root.position.set(0, 0, 1); P.set({ pose: 'tayo', hihiga: false, papunta: 0 }); harap();
  assert.equal(anino.visible, false, 'the reel hid it: still hidden after the bed');
  anino.visible = true; harap();
  assert.equal(anino.visible, true, 'shown again by the reel: harap() leaves it');
  // seated on a bench (no hihiga): never touched
  const b = tao0();
  b.P.root.position.set(0, .45 - b.P.upoTaas, 0); b.P.set({ t: .3, pose: 'upo', papunta: 0 }); b.harap();
  assert.equal(b.anino.visible, true);
  b.anino.visible = false; b.harap();
  assert.equal(b.anino.visible, false, 'a hidden shadow on a bench stays hidden');
});

test('seated on a bed seen from its foot end (the front view), the legs coming up along it and slid in: drawn, harap', () => {
  // the body along z, the head toward -z, the camera at +z: along the body, so lying's start view is the front. The
  // front drawing's legs go over to lying's (kamaPaa) as they come up: a smoke test (the canvas here draws nothing; the
  // depth is lakad.js harapPaaLalim's, tested in lakad.test.mjs, and the drawing in the stills)
  for (const look of [LOOKS.tatay, LOOKS.bidaButil, LOOKS.nanay, LOOKS.bata]) {
    const { P, harap } = tao0(look);
    P.root.position.set(0, SURFACE - P.upoTaas, 0);
    for (const w of [0, .5, .6, .8, 1]) {
      const legs = { L: [1.45 + (Math.PI / 2 - 1.45) * w, -1.45 * (1 - w)], R: [1.45 + (Math.PI / 2 - 1.45) * w, -1.45 * (1 - w)] };
      for (const pose of [{ ...PAA, legs }, { ...PAA, legs, upo: 1, lakad: true, views: ['harap', 'gilid', 'likod'] }]) {
        P.set({ t: .3, pose, papunta: 0, hihiga: w >= .5 ? [0, 0] : false, higa: 0, ulo: Math.PI }); harap();
        assert.equal(P.anyo.view, 'harap', `${look.damit} legs ${w} of the way up`);
      }
    }
    P.set({ higa: .01 }); harap(); assert.equal(P.anyo.higa, 'flat', 'lying back from there: flat');
  }
});

// ---- G and H: the shadow lies on the floor (sahig) and fades as the legs go up ----
const { humiga, bumangon } = await import('../src/kilos.js');
const BED = { higaan: [0, SURFACE, 0], ulo: -Math.PI / 2, lapad: 1.2, unan: .12 };
const worldY = (P, anino) => { P.root.parent.updateMatrixWorld(true); return anino.getWorldPosition(new THREE.Vector3()).y; };
const effective = a => a.material.opacity * (a.visible ? 1 : 0);

test('through humiga on a .52 bed the shadow lies on the floor (y .012) while seated with the legs hanging', () => {
  const { P, scene, anino, harap } = tao0(), bed = { ...BED, higaan: [0, .52, 0] };
  const m = humiga(P, 0, { ...bed, sahig: 0 });
  let seen = 0;
  for (let t = 0; t <= m.tapos; t += 1 / 60) {
    humiga(P, t, { ...bed, sahig: 0 }); harap();
    if (anino.visible && P.root.position.y > .1) { seen++; assert.ok(Math.abs(worldY(P, anino) - .012) < 1e-9, `t ${t}: shadow at ${worldY(P, anino)}, root ${P.root.position.y}`); }
  }
  assert.ok(seen > 20, 'the shadow was shown, with the root up, for a while');
});

test('the floor is the reel\'s sahig: a raised floor lifts the shadow with it', () => {
  const { P, anino, harap } = tao0();
  P.root.position.set(0, 1.5, 0); P.set({ t: .3, pose: 'tayo', papunta: 0, sahig: 1.2 }); harap();
  assert.ok(Math.abs(worldY(P, anino) - 1.212) < 1e-9);
});

test('standing, and a hand-seated person (no sahig), keep the shadow at the root', () => {
  const { P, anino, harap } = tao0();
  P.root.position.set(0, 0, 0); P.set({ t: .3, pose: 'tayo', papunta: 0 }); harap();
  assert.equal(anino.position.y, .012);
  P.root.position.set(0, SURFACE - P.upoTaas, 0); P.set({ pose: 'upo', papunta: Math.PI / 2 }); harap();
  assert.equal(anino.position.y, .012, 'seated by hand: .012 above the root, as ever');
  const k = tao0(); humiga(k.P, 0, { ...BED, sahig: 0 }); k.harap();
  assert.equal(k.anino.position.y, .012, 'kilos.js standing at the start: root on the floor, unchanged');
});

test('after a kilos.js sequence, a lakadSa walk on the .16 m sidewalk puts the shadow .012 over the root, not on kilos\'s floor', async () => {
  const { tumayo } = await import('../src/kilos.js'), { lakadSa } = await import('../src/lakad.js');
  const daan = [[0, 3.65], [5, 3.65]];
  for (const [what, seq] of [
    ['tumayo from a bench at floor 0', (P, t) => tumayo(P, t, { upuan: [0, .45, 2], harap: 0, simula: 0 })],
    ['bumangon off a bed at floor 0', (P, t) => bumangon(P, t, { ...BED, sahig: 0, daan: [[1, 0], [2, 0]] })],
  ]) {
    const { P, anino, harap } = tao0(), end = seq(P, 0).tapos + .5;
    seq(P, end); harap();
    assert.ok(Math.abs(worldY(P, anino) - .012) < 1e-9 && P.root.position.y === 0, `${what}: standing on the floor, the shadow on it`);
    P.root.position.y = .16;
    for (const t of [end, end + .5, end + 1]) {
      lakadSa(P, t, { daan, simula: end }); harap();
      assert.ok(Math.abs(worldY(P, anino) - .172) < 1e-9, `${what}, walking at ${t}: the shadow at ${worldY(P, anino).toFixed(3)} (the sidewalk is .16)`);
    }
  }
});

test('through humiga and bumangon at 120 fps the shadow never changes by more than a .25 s fade', () => {
  const step = .38 / (.25 * 120) + 1e-9;
  for (const [name, move] of [['humiga', humiga], ['bumangon', bumangon]]) {
    for (const camPos of [[0, 1.2, 3], [2.6, .9, 0], [0, 1.2, -3]]) {
      cam.position.set(...camPos); cam.lookAt(0, .5, 0); cam.updateMatrixWorld();
      const { P, anino, harap } = tao0(), bed = { ...BED, sahig: 0 };
      const m = move(P, 0, bed);
      let prev = null, max = 0, hid = false;
      for (let t = 0; t <= m.tapos + .2; t += 1 / 120) {
        move(P, t, bed); harap();
        const e = effective(anino); if (e === 0 && P.root.position.y > .1) hid = true;
        if (prev !== null) max = Math.max(max, Math.abs(e - prev));
        prev = e;
      }
      assert.ok(max <= step, `${name} from ${camPos}: the shadow changed by ${max} in a frame (limit ${step})`);
      assert.ok(hid, `${name}: it was hidden (lying)`);
    }
  }
  cam.position.set(0, 1.2, 3); cam.lookAt(0, .5, 0); cam.updateMatrixWorld();
});

test('hidden while lying, back at the reel\'s opacity once standing again', () => {
  const { P, anino, harap } = tao0(), bed = { ...BED, sahig: 0 }, op = anino.material.opacity;
  const m = humiga(P, 0, bed);
  humiga(P, m.tapos, bed); harap();
  assert.equal(anino.visible, false, 'lying');
  const u = bumangon(P, 0, bed); bumangon(P, u.tapos + 1, bed); harap();
  assert.equal(anino.visible, true, 'standing');
  assert.equal(anino.material.opacity, op, 'opacity restored');
});

test('a shadow the reel hid stays hidden through the fade, and its opacity is the reel\'s after', () => {
  const { P, anino, harap } = tao0(), bed = { ...BED, sahig: 0 };
  anino.material.opacity = .2; anino.visible = false;
  const m = humiga(P, 0, bed);
  for (let t = 0; t <= m.tapos; t += 1 / 120) { humiga(P, t, bed); harap(); assert.equal(anino.visible, false); }
  const u = bumangon(P, 0, bed);
  for (let t = 0; t <= u.tapos + 1; t += 1 / 120) { bumangon(P, t, bed); harap(); assert.equal(anino.visible, false); }
  assert.equal(anino.material.opacity, .2, 'the reel\'s own opacity after');
  anino.visible = true; harap();
  assert.equal(anino.material.opacity, .2);
});

// ---- A: down onto a banig on the floor and up again ----
const MAT = { higaan: [0, .015, 0], ulo: Math.PI };   // a banig at the world's middle, the head toward -z
// every camera round the mat at 5 deg steps (2.5 and 5 m out, a little above), each run through fn
const ikot = fn => {
  for (let c = 0; c < 72; c++) for (const r of [2.5, 5]) {
    const az = (c * 5 + 1.3) * Math.PI / 180;
    cam.position.set(r * Math.sin(az), 1.2, r * Math.cos(az)); cam.lookAt(0, .3, 0); cam.updateMatrixWorld();
    fn(`camera ${c * 5 + 1.3} deg ${r} m`);
  }
  cam.position.set(0, 1.2, 3); cam.lookAt(0, .5, 0); cam.updateMatrixWorld();
};
// the drawn view of each frame (1/120 s) of move on the mat until it ends, with the frame's state
const tanaw = (move, o = MAT) => {
  const { P, harap } = tao0(), m = move(P, 0, o), out = [];
  for (let i = 0; i <= Math.round((m.tapos + .2) * 120); i++) {
    const t = i / 120, s = move(P, t, o).at?.(t); harap();
    out.push({ t, v: `${P.anyo.view} ${P.anyo.flip} ${P.anyo.higa ?? ''}`, upo: P.pose.upo, higa: P.pose.higa ?? 0, sahig: P.pose.sahig === true, s });
  }
  return out;
};
test('down onto a banig and up: the floor sit keeps the view it stood in; it changes once at most as the hips come down onto the mat', () => {
  const bad = [];
  ikot(where => {
    for (const move of [humiga, bumangon]) {
      // the floor sit only (not lying back or getting up from lying: the lying pick's own changes, as on a bed)
      const xs = tanaw(move).filter(x => x.sahig && !(x.higa > 0));
      let n = 0; for (let i = 1; i < xs.length; i++) if (xs[i].v !== xs[i - 1].v) n++;
      if (n > 1) bad.push(`${move.name} ${where}: ${n} changes (${[...new Set(xs.map(x => x.v))].join(', ')})`);
    }
  });
  assert.deepEqual(bad, []);
});

test('through humiga and bumangon on a banig at 120 fps the card never jumps while seated and the shadow fades no faster than over .25 s', () => {
  // the most the card moves in a frame while seated (lying moves it about the hips, as on a bed), the most the shadow
  // changes, and whether it stayed on the floor
  const run = (move, look, o) => {
    const { P, anino, harap } = tao0(look), m = move(P, 0, o);
    let prev = null, prevE = null, maxY = 0, maxE = 0;
    for (let i = 0; i <= Math.round((m.tapos + .2) * 120); i++) {
      const t = i / 120; move(P, t, o); harap();
      const y = P.pose.higa > 0 ? null : P.card.position.y, e = effective(anino);
      if (prev !== null && y !== null) maxY = Math.max(maxY, Math.abs(y - prev));
      if (prevE !== null) maxE = Math.max(maxE, Math.abs(e - prevE));
      assert.ok(Math.abs(worldY(P, anino) - .012) < 1e-9, `t ${t}: the shadow at ${worldY(P, anino)}, on the floor`);
      prev = y; prevE = e;
    }
    return { maxY, maxE };
  };
  const KAMA = { higaan: [0, .52, 0], ulo: Math.PI, lapad: 1.5, sahig: 0 };
  for (const [name, move] of [['humiga', humiga], ['bumangon', bumangon]]) {
    for (const look of [LOOKS.tatay, LOOKS.bata, LOOKS.bidaButil, LOOKS.lola]) for (const camPos of [[0, 1.3, 2.3], [2.5, 1.2, 0], [0, 2.5, .6], [0, 1.2, -2.5]]) {
      cam.position.set(...camPos); cam.lookAt(0, .3, 0); cam.updateMatrixWorld();
      const m2 = `${name} ${look.damit ?? ''} from ${camPos}`, banig = run(move, look, MAT), kama = run(move, look, KAMA);
      // the card rises onto the thighs (angat, about 6 cm on an adult; more seen from above, the lean's share) as the
      // legs go out: over about a fifth of a second (a bed's turn: a quarter), not in a frame
      assert.ok(banig.maxY < 1.5 * kama.maxY + 1e-4, `${m2}: the card moved ${banig.maxY.toFixed(4)} m in a frame (a bed's turn ${kama.maxY.toFixed(4)})`);
      assert.ok(banig.maxE <= .38 / (.25 * 120) + 1e-9, `${m2}: the shadow changed by ${banig.maxE} in a frame`);
    }
  }
  cam.position.set(0, 1.2, 3); cam.lookAt(0, .5, 0); cam.updateMatrixWorld();
});

test('on a banig too, a shadow the reel hid stays hidden, and its opacity is the reel\'s after', () => {
  const { P, anino, harap } = tao0();
  anino.material.opacity = .2; anino.visible = false;
  const m = humiga(P, 0, MAT);
  for (let t = 0; t <= m.tapos; t += 1 / 120) { humiga(P, t, MAT); harap(); assert.equal(anino.visible, false); }
  const u = bumangon(P, 0, MAT);
  for (let t = 0; t <= u.tapos + 1; t += 1 / 120) { bumangon(P, t, MAT); harap(); assert.equal(anino.visible, false); }
  assert.equal(anino.material.opacity, .2);
  anino.visible = true; harap(); assert.equal(anino.material.opacity, .2);
});

const { SAHIG_UPO } = await import('../src/lakad.js');
test('sitting down on a banig seen from above, the card leans about the floor: what touches it is not taken under it', () => {
  const { P, harap } = tao0(), m = humiga(P, 0, MAT);
  for (const [pos, c0] of [[[0, 1.2, 3], null], [[0, 3, .8], Math.cos(.75)]]) {
    cam.position.set(...pos); cam.lookAt(0, .3, 0); cam.updateMatrixWorld();
    let seen = 0;
    for (let t = 0; t < m.tapos; t += 1 / 60) {
      const s = humiga(P, t, MAT).at(t); harap();
      if (s.higa > 0 || s.upo >= SAHIG_UPO) continue;   // until the hips are down (hihiga): no rise onto the thighs yet
      const lalim = Math.max(0, -P.root.position.y), wp = P.root.getWorldPosition(new THREE.Vector3());
      const d = cam.position.clone().sub(wp), p = Math.min(.75, Math.max(0, Math.atan2(d.y - P.taas * .5, Math.hypot(d.x, d.z))));
      assert.ok(Math.abs(P.card.position.y - lalim * (1 - Math.cos(p))) < 1e-12, `t ${t}: the card at ${P.card.position.y}, ${lalim} under the floor`);
      if (c0 != null && lalim > .1) { seen++; assert.ok(Math.abs(Math.cos(p) - c0) < .05, `t ${t}: from above`); }
    }
    if (c0 != null) assert.ok(seen > 10, 'seen from above, the root well under the floor');
  }
  // standing (k 0) the card is on the root
  humiga(P, 0, MAT); harap(); assert.equal(P.card.position.y, 0);
  cam.position.set(0, 1.2, 3); cam.lookAt(0, .5, 0); cam.updateMatrixWorld();
});
