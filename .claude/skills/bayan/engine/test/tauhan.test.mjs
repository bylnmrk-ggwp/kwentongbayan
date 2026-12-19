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
