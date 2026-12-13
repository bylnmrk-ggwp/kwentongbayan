// THE EDIT. A worked example: 5 shots, 17 s, at night on one street ("Every midnight a motorcycle stops in front of the
// store..."). Replace CAPTIONS, DURATION and the shots with your reel's; keep the helpers you use.
import * as THREE from 'three';
import { bayanStage, barangay, motor, glowSprite, silid, sopa, tv, bentilador, altar, orasan, kalendaryo } from './bayan.js';
import { tao, LOOKS, POSES, lakad, bula, marka } from './tauhan.js';
import { kf, lerp, smooth, easeOut, easeInOut, range, clamp, V, cam, place, shake } from './anim.js';
import { WORDS, VO_END } from './words.js';

export const DURATION = 20.4;
// [start, text, end?]
export const CAPTIONS = [
  [0.2, 'Tuwing'], [0.7, 'hatinggabi'], [1.9, 'may motor'], [2.8, 'na humihinto'], [4.0, 'sa tapat'], [4.6, 'ng tindahan'],
  [7.2, 'Si Aling Rosa'], [8.2, 'laging'], [8.7, 'nakasilip'], [10.6, 'Hindi na siya'], [11.5, 'makatulog'],
  [13.6, 'Kinabukasan'], [14.4, 'bulungan na'], [16.3, 'Sino kaya'], [17.2, 'ang lalaking ito?', 19.8],
];
// [fadeInStart, fullStart, fullEnd, fadeOutEnd] to black, for a dip inside the reel. None at the end: the reel stops
// on its last shot 0.5 s after the last word, so the replay runs straight into the hook.
export const FADES = [];

// When tl_timing.py has run, time shots from the words: LS(line) = when script line `line` starts, WS(line, k) = its
// k-th word. The fallback is used while words.js is empty (this example).
export const LS = (line, fb) => WORDS.find(w => w.line === line)?.s ?? fb;
export const WS = (line, k, fb) => WORDS.filter(w => w.line === line)[k]?.s ?? fb;

// ---------- helpers ----------
// one street, one hour. Every shot builds its own (textures and materials are shared, so it is quick).
function lugar(oras = 'gabi', o = {}) {
  const scene = bayanStage({ oras, sentro: o.sentro ?? [0, 0, 0], laki: o.laki ?? 26 });
  const B = barangay({ oras, seed: 4, tindahan: 'TINDAHAN NI ALING ROSA', ...o });
  scene.add(B.group);
  return { scene, B, A: B.anchors };
}
function put(scene, p, pos) { p.root.position.copy(pos); scene.add(p.root); return p; }
const talk = (t, on = 1) => on * (.35 + .65 * Math.abs(Math.sin(t * 13) * Math.sin(t * 5.3)));   // mouth while talking

// ============ 1: from above, the street at midnight, a child plays piko ============
function shot1() {
  const { scene, A } = lugar('gabi');
  const st = A.tindahan.x;
  const kid = put(scene, tao({ ...LOOKS.bata, pangalan: 'bata' }), A.piko.clone().add(V(0, 0, -.2)));
  const rosa = put(scene, tao({ ...LOOKS.tindera }), A.tindahan.tindera);
  const c = cam(40);
  return {
    scene, camera: c,
    update(t) {
      const hop = Math.abs(Math.sin(t * 5.5));
      kid.root.position.x = A.piko.x - .9 + (t * .45) % 1.9;
      kid.set({ t, view: 'gilid', flip: 1, pose: { arms: { L: [.7, .3], R: [.7, .3] }, legs: { L: [.05, 0], R: [.6, -1.6] } }, bob: -hop * .07, mukha: { bibig: 'tuwa' } });
      rosa.set({ t, pose: 'tayo', mukha: { mata: 'duda', tingin: [1, 0], bibig: 'seryoso' } });
      const k = easeInOut(t / 3.6);
      place(c, [lerp(st + 6, st + 4, k), lerp(18, 10, k), lerp(4.2, 3.2, k)], [lerp(st + 2.5, st + 2.2, k), 0, lerp(-1.2, -1.8, k)]);
      return { bloom: .6 };
    },
  };
}

// ============ 2: a motorcycle comes down the street with its light on and stops at the store ============
function shot2() {
  const { scene, A } = lugar('gabi', { kulayMotor: 0x2f62b8 });
  A.motor.visible = false;                                   // the parked one would be in the way
  const st = A.tindahan.x;
  const bike = barangayMotor(scene, A);
  const rider = tao({ ...LOOKS.rider });
  rider.root.position.copy(bike.userData.upuan); bike.add(rider.root);
  const c = cam(38);
  return {
    scene, camera: c,
    update(t) {
      const x = kf(t, [[0, st - 16], [2.4, st + .2], [3.2, st + 1.3]], easeOut);
      bike.position.set(x, 0, -1.3);
      rider.set({ t, view: 'harap', pose: 'sakay', mukha: { bibig: 'seryoso', lingon: .45 } });
      bike.userData.headlight.intensity = 70;
      const s = shake(t, 1.5);
      place(c, [x + 5.2 + s[0], .9 + s[1], 2.5], [x - .2, 1.0, -1.4]);
      return { bloom: .7, dof: { focus: 6.4, aperture: .003, maxblur: .008 } };
    },
  };
}
// a fresh motorcycle with its light on, added to the scene (the street's parked one has its light off)
function barangayMotor(scene, A) { const b = motor({ kulay: 0x23252c, ilaw: true, plaka: 'NBX 0012' }); scene.add(b); return b; }

// ============ 3: Aling Rosa behind the store's grill, watching ============
function shot3() {
  const { scene, A } = lugar('gabi');
  const rosa = put(scene, tao({ ...LOOKS.tindera }), A.tindahan.tindera);
  const c = cam(30);
  const p = A.tindahan.tindera;
  return {
    scene, camera: c,
    update(t) {
      const look = kf(t, [[0, -.2], [1.2, 1], [3, 1]]);
      rosa.set({ t, pose: 'krus', mukha: { mata: 'duda', tingin: [look, 0], bibig: t > 1.6 ? 'ngisi' : 'seryoso', kilay: -.15, lingon: .25 } });
      const k = easeInOut(t / 3.5);
      place(c, [p.x + lerp(1.2, .6, k), lerp(1.55, 1.45, k), p.z + lerp(4.6, 3.2, k)], [p.x, 1.25, p.z]);
      return { dof: { focus: lerp(4.7, 3.3, k), aperture: .004, maxblur: .01 } };
    },
  };
}

// ============ 4: inside, at night: she can't sleep ============
function shot4() {
  const scene = bayanStage({ oras: 'gabi', laki: 8 });
  const room = silid({ oras: 'gabi', kulay: '#a9d3c6', ilaw: 'puti', lakas: 6 }); scene.add(room);
  const back = -room.userData.d / 2;
  const so = sopa({ kulay: 0x7a2e3a }); so.position.set(-.7, 0, back + .55); room.add(so);
  const fan = bentilador(); fan.position.set(1.0, 0, back + 1.5); fan.rotation.y = -.9; room.add(fan);
  const tele = tv({ kulay: 0x7fb4ff }); tele.position.set(-2.1, 0, 1.2); tele.rotation.y = 2.3; room.add(tele);
  const al = altar(); al.position.set(-2.3, 0, back + .5); al.rotation.y = .6; room.add(al);
  const clock = orasan(); clock.position.set(-.7, 2.2, back + .14); room.add(clock);
  const kal = kalendaryo(); kal.position.set(-1.9, 1.75, back + .14); room.add(kal);
  const rosa = tao({ ...LOOKS.tindera });
  put(scene, rosa, so.localToWorld(so.userData.upuan.clone()).add(V(.1, -rosa.upoTaas, .28)));   // hips on the seat, at its front edge
  const dots = marka('...', { laki: .5 }); scene.add(dots);
  const c = cam(42);
  return {
    scene, camera: c,
    update(t, T) {
      fan.userData.elisi.rotation.z = T * 25;
      clock.userData.oras.rotation.z = -Math.PI * 2 * (12 / 12); clock.userData.minuto.rotation.z = -T * .02;
      const look = kf(t, [[0, 0], [1, -1], [2.2, -1], [2.6, .9]]);
      rosa.set({ t, pose: 'upo', mukha: { mata: t > 2.4 ? 'gulat' : 'normal', tingin: [look, -.2], bibig: t > 2.4 ? 'o' : 'seryoso', kilay: .3, pawis: true } });
      dots.position.copy(rosa.root.position).add(V(.25, 1.45, 0)); dots.material.opacity = range(t, .3, .6);
      const k = easeInOut(t / 3.2);
      place(c, [lerp(1.1, .5, k), lerp(1.45, 1.3, k), lerp(4.4, 3.3, k)], [-.15, 1.0, back + .5]);
      return { dof: { focus: lerp(5, 3.9, k), aperture: .0025, maxblur: .008 }, bloom: .5 };
    },
  };
}

// ============ 5: the next morning, two neighbours whisper on the sidewalk ============
function shot5() {
  const { scene, A } = lugar('araw');
  const h = A.bahay.find(b => b.side === 'N' && b.gate) || A.bahay[0];
  const at = V(h.x, 0, A.kalye.bangketaN);
  const nanay = put(scene, tao({ ...LOOKS.nanay }), at.clone().add(V(-.45, .16, 0)));
  const lola = put(scene, tao({ ...LOOKS.lola }), at.clone().add(V(.45, .16, 0)));
  const psst = bula('PSST!', { laki: .45 }); scene.add(psst);
  const c = cam(36);
  return {
    scene, camera: c,
    update(t) {
      nanay.set({ t, pose: 'bulong', flip: 1, mukha: { mata: 'duda', tingin: [1, 0], bibig: 'salita', buka: talk(t, t < 2.2), lingon: .5 } });
      lola.set({ t, pose: t > 1.3 ? 'takipBibig' : 'tayo', mukha: { mata: t > 1.3 ? 'gulat' : 'normal', tingin: [-1, 0], bibig: 'o', lingon: -.4 } });
      psst.position.copy(nanay.root.position).add(V(-.1, 1.75, 0));
      psst.material.opacity = range(t, .2, .4) * (1 - range(t, 2.2, 2.4));
      const k = easeInOut(t / 2.6);
      place(c, [at.x + lerp(.8, .3, k), 1.35, at.z + lerp(5, 4.3, k)], [at.x, 1.0, at.z]);
      return { dof: { focus: lerp(5, 4.3, k), aperture: .003, maxblur: .01 } };
    },
  };
}

// ============ 6: the stranger under the street lamp ============
function shot6() {
  const { scene, A } = lugar('gabi');
  const st = A.tindahan.x;
  const bike = barangayMotor(scene, A); bike.position.set(st - 1.6, 0, -1.2); bike.rotation.y = .25;
  bike.userData.headlight.intensity = 0;
  const man = put(scene, tao({ ...LOOKS.rider, sombrero: null, buhok: 'maikli' }), V(st + .2, 0, -1.9));
  const q = marka('?', { laki: .55 }); scene.add(q);
  const c = cam(36);
  return {
    scene, camera: c,
    update(t) {
      man.set({ t, pose: 'tayo', mukha: { mata: 'normal', tingin: [0, .1], bibig: 'seryoso', lingon: kf(t, [[0, .8], [1.2, 0]]) } });
      q.position.copy(man.root.position).add(V(.35, 1.85, 0));
      q.material.opacity = range(t, 1.2, 1.5);
      q.scale.setScalar(.55 * (1 + .25 * Math.max(0, 1 - (t - 1.2) / .25)));
      const k = easeInOut(t / 3.6);
      place(c, [st + lerp(1.6, .7, k), lerp(.8, 1.25, k), lerp(3.9, 2.4, k)], [man.root.position.x, 1.15, man.root.position.z]);
      return { dof: { focus: lerp(5.9, 4.3, k), aperture: .003, maxblur: .01 }, bloom: .6 };
    },
  };
}

export const SHOTS = [
  { start: 0, end: 3.6, build: shot1 },
  { start: 3.6, end: 7.0, build: shot2 },
  { start: 7.0, end: 10.4, build: shot3 },
  { start: 10.4, end: 13.4, build: shot4 },
  { start: 13.4, end: 16.0, build: shot5 },
  { start: 16.0, end: 21.0, build: shot6 },
];
