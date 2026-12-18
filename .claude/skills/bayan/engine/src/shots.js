// THE EDIT. A worked example: 11 shots, 20.4 s, at night on one street ("Every midnight a motorcycle stops in front of the
// store..."). Replace CAPTIONS, DURATION and the shots with your reel's; keep the helpers you use.
// The camera work is kamera.js (read its header): every shot moves from its first frame, each one takes a new angle (a
// drone, a low follow, a crane, over a shoulder, through the grill, a high angle, close-ups), a new view every 1-3 s,
// and the beats land on the words (a white flash into the next day, a whip to the stranger, a kick when he turns).
import * as THREE from 'three';
import { bayanStage, barangay, motor, glowSprite, silid, sopa, tv, bentilador, altar, orasan, kalendaryo } from './bayan.js';
import { tao, LOOKS, POSES, lakad, bula, marka } from './tauhan.js';
import { kf, lerp, smooth, easeOut, easeInOut, range, clamp, V, cam, place, shake } from './anim.js';
import { WORDS, VO_END } from './words.js';
import { bibig } from './bibig.js';
import * as K from './kamera.js';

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
// end every build with return shot({ scene, camera, update }): dofFix makes the depth of field see the cut-outs (cards,
// grills) and skip the light beams; main.js runs it on every shot too, so a reel's own build needs nothing more
const shot = o => ({ ...o, scene: K.dofFix(o.scene) });
// a talking mouth follows the voice: mukha: { ..., ...bibig(T, line) } in update(t, T), T the reel's time (bibig.js)
// put a kuha (a camera setting from kamera.js) on the camera, keep it out of the houses (|z| < 4 on the street) and
// warn in the render log when a face is cut by the frame or under the captions
function film(c, k, who, tag = '') { const r = K.apply(c, k, { street: 4 }); if (who && !k.ui) K.checkFaces(c, who, tag); return r; }   // (not mid-whip)
// a fresh motorcycle with its light on, added to the scene (the street's parked one has its light off)
function bagongMotor(scene) { const b = motor({ kulay: 0x23252c, ilaw: true, plaka: 'NBX 0012' }); scene.add(b); return b; }
// where the motorcycle is on the street at reel time T, so shots 1-4 agree: 5.5 m/s, brakes from T 2.5, stops at T 3.7
const STOP = 3.7, BRAKE = 1.2, SPEED = 5.5, BIKE_Z = -1.3;
function bikeAt(st, T) {
  const u = Math.min(T, STOP) - (STOP - BRAKE), x0 = st + 1 - SPEED * BRAKE / 2;
  return V(u < 0 ? x0 + SPEED * u : x0 + SPEED * u - SPEED * u * u / (2 * BRAKE), 0, BIKE_Z);
}
function rideBike(scene, st, T0) {
  const bike = bagongMotor(scene), rider = tao({ ...LOOKS.rider, pangalan: 'rider' });
  rider.root.position.copy(bike.userData.upuan); bike.add(rider.root);
  bike.userData.headlight.intensity = 70;
  return { bike, rider, seat: { p: rider, upo: true }, at: t => bikeAt(st, T0 + t) };   // seat: his face, seated
}
// Aling Rosa behind her counter, and the store grill's plane (to focus on its bars)
const rosaAt = (scene, A) => put(scene, tao({ ...LOOKS.tindera, pangalan: 'rosa' }), A.tindahan.tindera);
function grillPoint(k, A) {             // where the line from the camera to the subject crosses the store's grill
  const z = A.tindahan.karatula.z, s = (z - k.pos.z) / (k.fp.z - k.pos.z);
  return k.pos.clone().lerp(k.fp, s);
}

// ============ 1 (hook): a drone over the street at midnight, a child plays piko ============
function shot1(D, T0) {
  const { scene, A } = lugar('gabi');
  const st = A.tindahan.x;
  const kid = put(scene, tao({ ...LOOKS.bata, pangalan: 'bata' }), A.piko.clone().add(V(0, 0, -.2)));
  const rosa = rosaAt(scene, A);
  kid.maxTilt = rosa.maxTilt = 1.1;                          // seen from above, cards lean back further to read
  const c = cam(40);
  return shot({
    scene, camera: c,
    update(t) {
      const hop = Math.abs(Math.sin(t * 5.5));
      kid.root.position.x = A.piko.x - .9 + (t * .45) % 1.9;
      kid.set({ t, view: 'gilid', flip: 1, pose: { arms: { L: [.7, .3], R: [.7, .3] }, legs: { L: [.05, 0], R: [.6, -1.6] } }, bob: -hop * .07, mukha: { bibig: 'tuwa' } });
      rosa.set({ t, pose: 'tayo', mukha: { mata: 'duda', tingin: [1, 0], bibig: 'seryoso' } });
      // high over the store and the piko, drifting along the street, turning and sinking a little
      return { ...film(c, K.aerial(t, { at: V(st + 2.5, 0, -.3), h: 14, tilt: .28, yaw: -.35, spin: .09, drift: [.5, 0], sink: .4 })), bloom: .6 };
    },
  });
}

// ============ 2: low beside the road, the camera trails the motorcycle as it brakes and stops at the store ============
function shot2(D, T0) {
  const { scene, A } = lugar('gabi');
  A.motor.visible = false;
  const st = A.tindahan.x;
  const rosa = rosaAt(scene, A);
  const { bike, rider, at } = rideBike(scene, st, T0);
  const c = cam(38);
  return shot({
    scene, camera: c,
    update(t) {
      bike.position.copy(at(t));
      rider.set({ t, pose: 'sakay', mukha: { bibig: 'seryoso', lingon: .45 } });
      rosa.set({ t, pose: 'tayo', mukha: { mata: 'duda', tingin: [1, 0] } });
      // ahead of it and low, toward the camera's side of the road; the lag makes the camera settle after the stop
      return { ...film(c, K.follow(t, at, { off: [4.4, .6, 2.6], look: [0, .95, 0], lag: .4 })), bloom: .7 };
    },
  });
}

// ============ 3: "sa tapat ng tindahan": the camera comes down in front of the rider until the store's sign rises behind
function shot3(D, T0) {
  const { scene, A } = lugar('gabi');
  A.motor.visible = false;
  const st = A.tindahan.x;
  const rosa = rosaAt(scene, A);
  const { bike, rider, seat, at } = rideBike(scene, st, T0);
  const c = cam(38);
  return shot({
    scene, camera: c,
    update(t) {
      bike.position.copy(at(t));
      rider.set({ t, pose: 'sakay', mukha: { bibig: 'seryoso', lingon: kf(t, [[0, .45], [.9, -.6]]) } });
      rosa.set({ t, pose: 'krus', mukha: { mata: 'duda', tingin: [1, 0] } });
      return { ...film(c, K.crane(t, seat, { D, el: [.5, -.12], az: .3, size: 'fs', y: .4 }), seat, 'crane'), bloom: .6 };
    },
  });
}

// ============ 4: over the rider's shoulder, the store: Aling Rosa behind the grill ============
function shot4(D, T0) {
  const { scene, A } = lugar('gabi');
  A.motor.visible = false;
  const st = A.tindahan.x;
  const rosa = rosaAt(scene, A);
  const { bike, rider, seat, at } = rideBike(scene, st, T0);
  rider.maxTilt = .1;                                        // overShoulder does this itself for a person, not for { p }
  const c = cam(30);
  return shot({
    scene, camera: c,
    update(t) {
      bike.position.copy(at(t));
      rider.set({ t, view: 'likod', pose: 'sakay' });
      rosa.set({ t, pose: 'krus', mukha: { mata: 'duda', tingin: [kf(t, [[0, -.4], [.8, .3]]), 0], bibig: 'seryoso', lingon: .2 } });
      return { ...film(c, K.overShoulder(t, seat, rosa, { D, side: 1, size: 'mcu' }), rosa, 'ots'), bloom: .6 };
    },
  });
}

// ============ 5: "Si Aling Rosa": the bars of the grill are sharp, then the focus racks onto her ============
function shot5(D, T0) {
  const { scene, A } = lugar('gabi');
  const rosa = rosaAt(scene, A);
  const c = cam(32);
  return shot({
    scene, camera: c,
    update(t) {
      rosa.set({ t, pose: 'krus', mukha: { mata: 'duda', tingin: [.8, 0], bibig: t > .9 ? 'ngisi' : 'seryoso', kilay: -.15, lingon: .25 } });
      // the grill is only a metre in front of her: a rack across one metre needs a wide aperture (ap .06) to read
      const base = K.truck(K.frame(rosa, { size: 'mcu', az: .2, el: .03, fov: 32 }), t, { D, by: .25, pan: .4 });
      const k = K.rackFocus(base, t, { from: grillPoint(base, A), to: rosa, t0: .3, dur: .7, ap: .06, maxblur: .04 });
      return { ...film(c, k, rosa, 'rack'), bloom: .5 };
    },
  });
}

// ============ 6: "nakasilip": her eyes, close, between the bars ============
function shot6(D, T0) {
  const { scene, A } = lugar('gabi');
  const rosa = rosaAt(scene, A);
  const c = cam(34);
  return shot({
    scene, camera: c,
    update(t) {
      const look = kf(t, [[0, .9], [.6, .9], [.8, -.3], [1.3, -.3], [1.45, .9]]);   // eyes dart away and back
      rosa.set({ t, pose: 'krus', mukha: { mata: 'duda', tingin: [look, 0], bibig: 'seryoso', kilay: -.2, lingon: .2 } });
      return { ...film(c, K.closeUp(t, rosa, { D, size: 'ecu', az: .35, by: .15, ap: .02, maxblur: .03 }), rosa, 'ecu'), bloom: .5 };
    },
  });
}

// ============ 7: inside, at night, from above: she can't sleep ============
function silidNiRosa() {
  const scene = bayanStage({ oras: 'gabi', laki: 8 });
  const room = silid({ oras: 'gabi', kulay: '#a9d3c6', ilaw: 'puti', lakas: 6 }); scene.add(room);
  const back = -room.userData.d / 2;
  const so = sopa({ kulay: 0x7a2e3a }); so.position.set(-.7, 0, back + .55); room.add(so);
  const fan = bentilador(); fan.position.set(1.0, 0, back + 1.5); fan.rotation.y = -.9; room.add(fan);
  const tele = tv({ kulay: 0x7fb4ff }); tele.position.set(-2.1, 0, 1.2); tele.rotation.y = 2.3; room.add(tele);
  const al = altar(); al.position.set(-2.3, 0, back + .5); al.rotation.y = .6; room.add(al);
  const clock = orasan(); clock.position.set(-.7, 2.2, back + .14); room.add(clock);
  const kal = kalendaryo(); kal.position.set(-1.9, 1.75, back + .14); room.add(kal);
  const rosa = tao({ ...LOOKS.tindera, pangalan: 'rosa' });
  put(scene, rosa, so.localToWorld(so.userData.upuan.clone()).add(V(.1, -rosa.upoTaas, .28)));   // hips on the seat, at its front edge
  const tick = T => { fan.userData.elisi.rotation.z = T * 25; clock.userData.oras.rotation.z = -Math.PI * 2; clock.userData.minuto.rotation.z = -T * .02; };
  return { scene, rosa, seated: { p: rosa, upo: true }, tick };
}
function shot7(D, T0) {
  const { scene, rosa, seated, tick } = silidNiRosa();
  const dots = marka('...', { laki: .5 }); scene.add(dots);
  const c = cam(42);
  return shot({
    scene, camera: c,
    update(t, T) {
      tick(T);
      const look = kf(t, [[0, 0], [.8, -1], [1.6, -1], [1.9, .6]]);
      rosa.set({ t, pose: 'upo', mukha: { mata: 'normal', tingin: [look, -.2], bibig: 'seryoso', kilay: .3, pawis: true } });
      dots.position.copy(K.face(seated.p, null, true)).add(V(.32, .4, 0)); dots.material.opacity = range(t, .3, .6);
      // a high angle (small, alone, awake) that slowly circles her; the room's ceiling is at 2.8 m: keep el low enough
      return { ...film(c, K.orbit(t, seated, { D, az: [-.15, .25], el: .42, size: 'ms', fov: 42 }), seated, 'room'), bloom: .5 };
    },
  });
}

// ============ 8: the gasp (she hears the motorcycle again): close, a kick on the gasp, a white flash out ============
function shot8(D, T0) {
  const { scene, rosa, seated, tick } = silidNiRosa();
  const ex = marka('!', { laki: .45 }); scene.add(ex);
  const c = cam(34);
  const HIT = .3;
  return shot({
    scene, camera: c,
    update(t, T) {
      tick(T);
      const g = t >= HIT;
      rosa.set({ t, pose: 'upo', mukha: { mata: g ? 'gulat' : 'normal', tingin: [.9, -.1], bibig: g ? 'o' : 'seryoso', kilay: g ? .5 : .3, pawis: true } });
      ex.position.copy(K.face(seated.p, null, true)).add(V(.3, .42, 0)); ex.material.opacity = g ? 1 : 0;
      const k = K.shock(K.closeUp(t, seated, { D, size: 'cu', az: .3, by: .2 }), t, HIT, 1.4);
      return { ...film(c, k, seated, 'gasp'), ui: K.flashOut(t, D), bloom: .5 };
    },
  });
}

// ============ 9: "Kinabukasan": the next morning, a slow circle round two neighbours whispering; whips away at the end =
function shot9(D, T0) {
  const { scene, A } = lugar('araw');
  const h = A.bahay.find(b => b.side === 'N' && b.gate) || A.bahay[0];
  const at = V(h.x, 0, A.kalye.bangketaN);
  const nanay = put(scene, tao({ ...LOOKS.nanay, pangalan: 'nanay' }), at.clone().add(V(-.45, .16, 0)));
  const lola = put(scene, tao({ ...LOOKS.lola, pangalan: 'lola' }), at.clone().add(V(.45, .16, .15)));
  const psst = bula('PSST!', { laki: .45 }); scene.add(psst);
  const c = cam(38);
  return shot({
    scene, camera: c,
    update(t, T) {
      // she says script line 3 ("bulungan na"): her lips move with its words (with no voice yet, they flap by themselves)
      nanay.set({ t, pose: 'bulong', flip: 1, mukha: { mata: 'duda', tingin: [1, 0], lingon: .5, ...bibig(T, 3, { sara: 'seryoso' }) } });
      lola.set({ t, pose: t > 1.0 ? 'takipBibig' : 'tayo', mukha: { mata: t > 1.0 ? 'gulat' : 'normal', tingin: [-1, 0], bibig: 'o', lingon: -.4 } });
      psst.position.copy(K.face(nanay)).add(V(-.1, .42, 0));
      psst.material.opacity = range(t, .2, .4) * (1 - range(t, 1.9, 2.1));
      const k = K.whipOut(K.orbit(t, [nanay, lola], { D, az: [-.45, .05], el: .1, size: 'fs' }), t, D, { dir: 1 });
      return { ...film(c, k, [nanay, lola], 'whisper'), ui: K.both(k.ui, K.flashIn(t)) };
    },
  });
}

// ============ 10: "Sino kaya": the whip lands on a stranger under the street lamp, from low ============
function stranger(scene, A) {
  const st = A.tindahan.x, lamp = V(st + 3.1, 0, 1.8);                 // under the lamp by the store (post at x 4, z 3.45)
  const bike = bagongMotor(scene); bike.position.set(lamp.x - 1.5, 0, lamp.z - .4); bike.rotation.y = .25;
  bike.userData.headlight.intensity = 0;
  const man = put(scene, tao({ ...LOOKS.rider, sombrero: null, buhok: 'maikli', pangalan: 'lalaki' }), lamp);
  return man;
}
function shot10(D, T0) {
  const { scene, A } = lugar('gabi');
  A.motor.visible = false;
  const man = stranger(scene, A);
  const c = cam(38);
  return shot({
    scene, camera: c,
    update(t) {
      man.set({ t, pose: 'tayo', mukha: { mata: 'normal', tingin: [0, .1], bibig: 'seryoso', lingon: .8 } });   // looking away
      const k = K.whipIn(K.lowAngle(t, man, { D, from: 'fs', az: Math.PI - .4, el: -.22 }), t, { dir: 1 });
      return { ...film(c, k, man, 'stranger'), bloom: .3 };                // his face is right under the lamp: less bloom
    },
  });
}

// ============ 11: "ang lalaking ito?": he turns to the camera (a kick), the '?' pops, a tilted push to his face ========
function shot11(D, T0) {
  const { scene, A } = lugar('gabi');
  A.motor.visible = false;
  const man = stranger(scene, A);
  const q = marka('?', { laki: .5 }); scene.add(q);
  const c = cam(34);
  const TURN = .35;
  return shot({
    scene, camera: c,
    update(t) {
      man.set({ t, pose: 'tayo', mukha: { mata: 'normal', tingin: [0, .1], bibig: 'seryoso', lingon: kf(t, [[TURN - .05, .8], [TURN + .2, 0]]) } });
      const k = K.shock(K.dutch(K.closeUp(t, man, { D, from: 'mcu', by: .25, az: Math.PI - .3 }), -.08), t, TURN + .1, 1.2);
      const r = film(c, k, man, 'cover');
      // the '?' at his head's top corner on the screen's right: offsets along the camera's own right and up stay in frame
      q.position.copy(K.face(man, c.position)).add(V(.3, .26, 0).applyQuaternion(c.quaternion));
      q.material.opacity = range(t, TURN + .2, TURN + .35);
      q.scale.setScalar(.3 * (1 + .25 * Math.max(0, 1 - (t - TURN - .2) / .25)));
      return { ...r, bloom: .3 };
    },
  });
}

// a shot list as [start, build]: each shot ends where the next starts and its build gets (its length, its start)
const SH = [[0, shot1], [1.9, shot2], [4.0, shot3], [5.5, shot4], [7.0, shot5], [8.6, shot6], [10.4, shot7], [12.3, shot8],
  [13.4, shot9], [15.9, shot10], [17.2, shot11]];
export const SHOTS = SH.map(([start, f], i) => {
  const end = SH[i + 1]?.[0] ?? DURATION;
  return { start, end, build: () => f(end - start, start) };
});
