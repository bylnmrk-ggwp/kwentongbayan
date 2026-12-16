// Props for "Ang aninong kumakaway": a small tiled bathroom at night with a pedestal sink and a mirror that really
// reflects (a mirrored twin of the room behind the glass, so the reflection can act on its own), a bare bulb, a high
// jalousie window, a toilet, a pail and dipper; the old photo tucked behind the mirror; an open coffin and funeral
// wreaths for the wake; and the 2D overlays for a phone video (player and recorder) and an old print.
import * as THREE from 'three';
import { mat, std, mesh, box, rod, T, wallWithHoles, ctex, glowSprite } from './bayan.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const PI = Math.PI;

// ---------------- the bathroom ----------------
// Room inside x -W/2..W/2, z Z0..Z1 (the mirror wall at Z0 faces +z), floor y 0. The mirror's hole is MX ± MW/2,
// MY..MY+MH. The twin room behind the mirror is the room reflected in the plane z = Z0.
export const BN = { W: 2.3, Z0: -1.2, Z1: 1.3, H: 2.5, MX: 0, MW: .78, MY: 1.08, MH: .98, SINK: .86, BULB: V(-.32, 2.3, -.95) };
BN.mir = p => V(p.x, p.y, 2 * BN.Z0 - p.z);                          // a point's image in the mirror

const tileTex = (a, b, n, key) => ctex(`banyo-tiles-${key}`, 256, 256, (g, w, h) => {
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = (i + j) % 2 ? a : b; g.fillRect(i * w / n, j * h / n, w / n, h / n); }
  g.strokeStyle = 'rgba(70,80,80,.45)'; g.lineWidth = 3;
  for (let k = 0; k <= n; k++) { g.beginPath(); g.moveTo(k * w / n, 0); g.lineTo(k * w / n, h); g.moveTo(0, k * h / n); g.lineTo(w, k * h / n); g.stroke(); }
  // a little grime low on the grout
  g.fillStyle = 'rgba(80,90,70,.06)'; for (let i = 0; i < 30; i++) g.fillRect((i * 97) % w, (i * 53) % h, 18, 6);
});
const wallM = () => mat('banyo-pader', () => std(0xffffff, { map: tileTex('#b9cfc4', '#abc3b7', 4, 'w'), roughness: .32 }));
const floorM = () => mat('banyo-sahig', () => std(0xffffff, { map: tileTex('#8fa7b3', '#7c95a2', 3, 'f'), roughness: .4 }));
const porselana = () => mat('porselana', () => std(0xf7f7f4, { roughness: .22 }));
const chrome = () => mat('chrome', () => std(0xd8d8d8, { metalness: .9, roughness: .25 }));

// a wall of length len with holes [[x, y, w, h]] (x along the wall from its middle), front face at local z = 0
function pader(len, holes, th = .1) { return wallWithHoles(len, BN.H, holes, th, wallM()); }

function lababo() {                         // a pedestal sink, back against z = 0, basin toward +z
  const G = new THREE.Group(); const w = porselana();
  const ped = mesh(new THREE.CylinderGeometry(.1, .14, BN.SINK - .1, 16), w); ped.position.set(0, (BN.SINK - .1) / 2, .2); G.add(ped);
  G.add(box(.6, .16, .46, w, 0, BN.SINK - .08, .23, { rounded: .05 }));
  const bowl = mesh(new THREE.CircleGeometry(.2, 24), mat('banyo-bowl', () => std(0xdfe4e6, { roughness: .2 })), false, false);
  bowl.rotation.x = -PI / 2; bowl.scale.set(1.2, .8, 1); bowl.position.set(0, BN.SINK + .001, .25); G.add(bowl);
  const drain = mesh(new THREE.CircleGeometry(.025, 12), chrome(), false, false); drain.rotation.x = -PI / 2; drain.position.set(0, BN.SINK + .003, .27); G.add(drain);
  // the faucet: up from the back, over the bowl
  G.add(rod(V(0, BN.SINK, .05), V(0, BN.SINK + .16, .05), .016, chrome()), rod(V(0, BN.SINK + .16, .05), V(0, BN.SINK + .13, .17), .014, chrome()));
  G.add(box(.07, .03, .03, chrome(), 0, BN.SINK + .07, .05));
  const drip = mesh(new THREE.SphereGeometry(.008, 8, 6), mat('patak', () => std(0xbfe6ff, { roughness: .05, metalness: .2, emissive: 0x2a5a7a, emissiveIntensity: .4 })), false, false);
  drip.position.set(0, BN.SINK + .11, .17); G.add(drip); G.userData.patak = drip;
  // a cup with toothbrushes, a bar of soap
  const cup = mesh(new THREE.CylinderGeometry(.035, .03, .1, 12), mat('tasa-sipilyo', () => std(0x4a9fd8, { roughness: .4 }))); cup.position.set(-.22, BN.SINK + .05, .1); G.add(cup);
  for (const [dx, col] of [[-.012, 0xe8505b], [.014, 0x3ab06a]]) { const b = rod(V(-.22 + dx, BN.SINK + .06, .1), V(-.22 + dx * 2.6, BN.SINK + .2, .1 + dx), .006, mat('sip-' + col, () => std(col, { roughness: .4 }))); G.add(b); }
  G.add(box(.08, .025, .05, mat('sabon', () => std(0xf3e1a4, { roughness: .6 })), .21, BN.SINK + .012, .12, { rounded: .01 }));
  return G;
}
function inidoro() {
  const g = new THREE.Group(); const w = porselana();
  const bowl = mesh(new THREE.CylinderGeometry(.19, .15, .4, 18), w); bowl.position.set(0, .2, .1); g.add(bowl);
  g.add(box(.42, .36, .18, w, 0, .62, -.13, { rounded: .03 }));
  const seat = mesh(new THREE.TorusGeometry(.17, .03, 8, 20), w); seat.rotation.x = PI / 2; seat.position.set(0, .41, .1); g.add(seat);
  return g;
}
function timba() {
  const g = new THREE.Group(); const m = mat('timba-b', () => std(0x2f7fd0, { roughness: .5, side: THREE.DoubleSide }));
  const b = mesh(new THREE.CylinderGeometry(.19, .15, .36, 18, 1, true), m); b.position.y = .18; g.add(b);
  const bot = mesh(new THREE.CircleGeometry(.15, 18), m); bot.rotation.x = -PI / 2; bot.position.y = .01; g.add(bot);
  const water = mesh(new THREE.CircleGeometry(.175, 18), mat('tubig-timba', () => std(0x7fb8d8, { roughness: .1, metalness: .2 }))); water.rotation.x = -PI / 2; water.position.y = .29; g.add(water);
  const tabo = new THREE.Group(); tabo.position.set(.06, .32, 0); g.add(tabo);
  tabo.add(mesh(new THREE.CylinderGeometry(.065, .055, .11, 12), mat('tabo', () => std(0xe24a3a, { roughness: .5 }))));
  const h = box(.14, .025, .03, mat('tabo', () => std(0xe24a3a, { roughness: .5 })), .12, .02, 0); h.rotation.z = .3; tabo.add(h);
  return g;
}
function bintanaJalousie(w, h) {            // a high window of frosted louvres, the night outside behind (front +z)
  const G = new THREE.Group();
  const fr = mat('jal-frame', () => std(0xb9c2c6, { metalness: .5, roughness: .4 }));
  G.add(box(w + .06, .03, .1, fr, 0, h / 2, 0), box(w + .06, .03, .1, fr, 0, -h / 2, 0), box(.03, h, .1, fr, -w / 2, 0, 0), box(.03, h, .1, fr, w / 2, 0, 0));
  const glass = mat('jal-glass', () => std(0x6f86a8, { roughness: .3, transparent: true, opacity: .75, emissive: 0x1a2440, emissiveIntensity: .6 }));
  const n = 6; for (let i = 0; i < n; i++) { const l = box(w - .02, h / n - .01, .006, glass, 0, -h / 2 + (i + .5) * h / n, 0, { cast: false }); l.rotation.x = -.45; G.add(l); }
  const out = mesh(new THREE.PlaneGeometry(w * 3, h * 3), new THREE.MeshBasicMaterial({ color: 0x0d1430, fog: false }), false, false);
  out.position.z = -.6; out.userData.noInk = true; G.add(out); G.userData.labas = out;
  return G;
}
function bombilya() {                       // a bare bulb on a cord from the ceiling, origin at the bulb
  const G = new THREE.Group();
  G.add(rod(V(0, .06, 0), V(0, BN.H - BN.BULB.y, 0), .006, mat('kordon', () => std(0x1d1d22))));
  G.add(box(.05, .06, .05, mat('socket', () => std(0xe9e6df)), 0, .07, 0, { cast: false }));
  const glass = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2d6, emissiveIntensity: 3 }); glass.userData = {};
  const b = mesh(new THREE.SphereGeometry(.045, 14, 10), glass, false, false); b.scale.y = 1.25; b.userData.own = true; G.add(b);
  G.userData.glass = glass;
  return G;
}

// one room; mirrored: the twin behind the glass (no mirror wall, no mirror)
function kwarto(o, mirrored) {
  const G = new THREE.Group(); const { W, Z0, Z1, H } = BN, D = Z1 - Z0, CZ = (Z0 + Z1) / 2;
  const R = { G };
  const fl = mesh(new THREE.BoxGeometry(W + .2, .06, D + .2), floorM()); fl.position.set(0, -.03, CZ); G.add(fl);
  fl.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * 2.6; });
  const ceil = mesh(new THREE.PlaneGeometry(W + .2, D + .2), mat('kisame-b', () => std(0xeeeae0, { side: THREE.DoubleSide })), true, false);
  ceil.rotation.x = PI / 2; ceil.position.set(0, H, CZ); G.add(ceil); R.kisame = ceil;
  if (!mirrored) {
    const back = pader(W + .2, [[BN.MX, BN.MY, BN.MW, BN.MH]], .02); back.position.set(0, 0, Z0); G.add(back); R.likod = back;
  }
  // the wall behind him (the shadow's wall), facing -z
  const front = pader(W + .2, []); front.rotation.y = PI; front.position.set(0, 0, Z1); G.add(front); R.harap = front;
  // the left wall with the high window (z .2 .. .8), facing +x
  const winZ = .25, left = pader(D + .2, [[-(winZ - CZ), 1.72, .62, .5]]); left.rotation.y = PI / 2; left.position.set(-W / 2, 0, CZ); G.add(left); R.kaliwa = left;
  const win = bintanaJalousie(.62, .5); win.rotation.y = PI / 2; win.position.set(-W / 2 - .05, 1.97, winZ); G.add(win); R.bintana = win;
  // the right wall with the door near the front (z .45 .. 1.15), facing -x
  const doorZ = .82, right = pader(D + .2, [[doorZ - CZ, 0, .72, 2.06]]); right.rotation.y = -PI / 2; right.position.set(W / 2, 0, CZ); G.add(right); R.kanan = right;
  const hinge = new THREE.Group(); hinge.position.set(W / 2 + .03, 0, doorZ + .35); G.add(hinge);
  hinge.add(box(.04, 2.04, .7, mat('pinto-banyo', () => std(0x7fa3b8, { roughness: .5 })), 0, 1.02, -.35));
  const knob = mesh(new THREE.SphereGeometry(.03, 10, 8), chrome()); knob.position.set(-.04, 1.0, -.62); hinge.add(knob);
  R.pinto = hinge;
  const trim = mat('trim-b', () => std(0xf4efe4, { roughness: .6 }));
  G.add(box(.06, .06, .86, trim, W / 2 - .01, 2.09, doorZ));
  // the sink against the mirror wall, the toilet in the back right, the pail and dipper front left
  const sink = lababo(); sink.position.set(BN.MX, 0, Z0); G.add(sink); R.lababo = sink;
  const ini = inidoro(); ini.position.set(.82, 0, Z0 + .42); ini.rotation.y = -PI / 2; G.add(ini);
  const tb = timba(); tb.position.set(-.78, 0, .95); G.add(tb);
  // a towel on a hook on the right wall, a small shelf with a bottle by the mirror
  const towel = box(.05, .62, .34, mat('tuwalya-b', () => std(0xc8574e, { roughness: .95 })), W / 2 - .04, 1.25, -.05, { rounded: .02 }); G.add(towel);
  G.add(box(.2, .02, .12, mat('istante', () => std(0xf2f2ee, { roughness: .4 })), -.68, 1.25, Z0 + .07));
  G.add(mesh(new THREE.CylinderGeometry(.025, .025, .14, 10), mat('shampoo', () => std(0x6a4fb3, { roughness: .4 }))).translateX(-.72).translateY(1.33).translateZ(Z0 + .07));
  // the bulb and its light
  const bulb = bombilya(); bulb.position.copy(BN.BULB); G.add(bulb); R.bulb = bulb;
  const pl = new THREE.PointLight(0xfff0d8, o.lakas ?? 5.5, 7, 1.25); pl.position.copy(BN.BULB).add(V(0, -.06, 0));
  pl.castShadow = true; pl.shadow.mapSize.set(512, 512); pl.shadow.bias = -.003; pl.shadow.radius = 4; pl.shadow.camera.near = .05; G.add(pl); R.ilaw = pl;
  // a dim cold fill (the window, the night) so the corners aren't black
  const fill = new THREE.PointLight(0x7f96e0, o.fill ?? .9, 5, 1.4); fill.position.set(-.6, 1.9, .3); G.add(fill); R.fill = fill;
  return R;
}

// banyo({ lakas, fill }): the bathroom and its twin. Returns { G, R (the room), M (the twin), salamin (the mirror on the
// wall: frame + glass, a group), salaminSet(on) (show or hide the reflection), ilaw(k, flicker) (both bulbs), mir(p) }
export function banyo(o = {}) {
  const G = new THREE.Group();
  const R = kwarto(o, false); G.add(R.G);
  const M = kwarto(o, true); M.G.scale.z = -1; M.G.position.z = 2 * BN.Z0; G.add(M.G);
  // the mirror: an aluminium frame round the hole, a faint glass with a streak of light
  const S = new THREE.Group(); S.position.set(BN.MX, BN.MY + BN.MH / 2, BN.Z0); G.add(S);
  const fm = mat('salamin-frame', () => std(0xb7bdc2, { metalness: .7, roughness: .35 }));
  const fw = .045, w = BN.MW, h = BN.MH;
  S.add(box(w + fw * 2, fw, .03, fm, 0, h / 2 + fw / 2, .015), box(w + fw * 2, fw, .03, fm, 0, -h / 2 - fw / 2, .015), box(fw, h, .03, fm, -w / 2 - fw / 2, 0, .015), box(fw, h, .03, fm, w / 2 + fw / 2, 0, .015));
  const streak = ctex('salamin-streak', 256, 256, (g, W2, H2) => {
    g.clearRect(0, 0, W2, H2);
    const gr = g.createLinearGradient(0, 0, W2, H2); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.42, 'rgba(255,255,255,0)'); gr.addColorStop(.47, 'rgba(255,255,255,.5)'); gr.addColorStop(.5, 'rgba(255,255,255,.1)'); gr.addColorStop(.56, 'rgba(255,255,255,.35)'); gr.addColorStop(.6, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, W2, H2);
    g.fillStyle = 'rgba(255,255,255,.25)'; for (let i = 0; i < 40; i++) { g.beginPath(); g.arc((i * 71) % W2, (i * 113) % H2, 1 + (i % 3), 0, 7); g.fill(); }   // toothpaste spots
  });
  const glass = mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: streak, color: 0xcfe2ea, transparent: true, opacity: .32, depthWrite: false, fog: false }), false, false);
  glass.position.z = .004; glass.userData.noInk = true; glass.renderOrder = 6; S.add(glass);
  const tint = mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: 0x0a1a22, transparent: true, opacity: .1, depthWrite: false, fog: false }), false, false);
  tint.position.z = .003; tint.userData.noInk = true; tint.renderOrder = 5; S.add(tint);
  // the wall behind the mirror (shown once it is taken down): a paler oblong where it hung, a nail
  const pm = mat('likod-salamin', () => std(0xffffff, { map: ctex('likod-salamin', 256, 320, (g, W2, H2) => {
    g.fillStyle = '#abc3b7'; g.fillRect(0, 0, W2, H2);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) { g.fillStyle = (i + j) % 2 ? '#d5e4dc' : '#cddcd4'; g.fillRect(i * 64, j * 64, 64, 64); }
    g.strokeStyle = 'rgba(70,80,80,.45)'; g.lineWidth = 3; for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo(k * 64, 0); g.lineTo(k * 64, H2); g.stroke(); } for (let k = 0; k <= 5; k++) { g.beginPath(); g.moveTo(0, k * 64); g.lineTo(W2, k * 64); g.stroke(); }
    g.fillStyle = 'rgba(120,110,80,.18)'; g.fillRect(0, 0, W2, 10); g.fillRect(0, H2 - 10, W2, 10);
    g.fillStyle = '#5a5048'; g.beginPath(); g.arc(W2 / 2, 30, 6, 0, 7); g.fill();
  }), roughness: .35 }));
  const plug = mesh(new THREE.PlaneGeometry(w, h), pm, false, true); plug.position.set(BN.MX, BN.MY + h / 2, BN.Z0 - .005); plug.visible = false; G.add(plug);
  const res = { G, R, M, salamin: S, glass, plug };
  res.salaminSet = on => { M.G.visible = on; plug.visible = !on; };
  res.ilaw = (k, lakas = o.lakas ?? 5.5) => { for (const r of [R, M]) { r.ilaw.intensity = k * lakas; r.bulb.userData.glass.emissiveIntensity = .2 + 3 * k; } };
  res.mir = BN.mir;
  return res;
}
// cards in the twin room: a card at p (a person's feet) has its image at mir(p); keep both in step
export const mirror = BN.mir;

// a card that is a flat shadow on a wall: it no longer turns to the camera; n: the wall's normal (facing the room)
export function sapader(p, at, n) {
  delete p.root.userData.harap;
  p.root.position.copy(at); p.root.lookAt(at.clone().add(n));
  p.root.children[1].visible = false;                                  // no contact shadow on the floor
  const m = p.card.material; m.transparent = true; m.opacity = .82; m.depthWrite = false; p.card.renderOrder = 2;
  m.emissiveIntensity = 0; m.color.set(0xffffff);
  return p;
}
// a person lying on their back (in a coffin, a bed): the card flat, face up; yaw PI/2: head toward -x, 0: toward -z
export function higa(p, yaw = PI / 2) {
  delete p.root.userData.harap;
  p.card.rotation.set(-PI / 2, 0, 0); p.root.rotation.y = yaw;
  p.root.children[1].visible = false;
  return p;
}

// ---------------- the wake ----------------
// kabaongBukas(): a white coffin on a draped stand, the head half of its lid open (hinged at the back, toward -z), a
// satin lining; the body lies at userData.higaan (head toward -x), the foot half closed over it
export function kabaongBukas() {
  const G = new THREE.Group();
  const wh = mat('kabaong-puti', () => std(0xf4f1ea, { roughness: .35 })), gd = mat('dyip-ginto', () => std(0xecbd52, { roughness: .4, metalness: .2 }));
  G.add(box(2.1, .62, .9, mat('kabaong-tela', () => std(0x3a2a40, { roughness: .9 })), 0, .31, 0));
  // the box: four walls round a satin bed
  const t = .05, L = 2.0, Wd = .66, y0 = .62, hh = .42;
  G.add(box(L, t, Wd, wh, 0, y0 + t / 2, 0));
  G.add(box(L, hh, t, wh, 0, y0 + hh / 2, Wd / 2 - t / 2), box(L, hh, t, wh, 0, y0 + hh / 2, -Wd / 2 + t / 2));
  G.add(box(t, hh, Wd, wh, L / 2 - t / 2, y0 + hh / 2, 0), box(t, hh, Wd, wh, -L / 2 + t / 2, y0 + hh / 2, 0));
  G.add(box(L + .04, .05, Wd + .04, gd, 0, y0 + .2, 0, { cast: false }));
  const satin = mat('satin', () => std(0xf3ece0, { roughness: .45, emissive: 0x2a2418, emissiveIntensity: .25 }));
  G.add(box(L - t * 2, .1, Wd - t * 2, satin, 0, y0 + .12, 0, { rounded: .03 }));
  const pillow = box(.28, .08, .4, satin, -L / 2 + .25, y0 + .2, 0, { rounded: .04 }); G.add(pillow);
  // the foot half's lid, closed; the head half's lid raised behind
  G.add(box(L / 2 + .02, .07, Wd + .02, wh, L / 4, y0 + hh + .035, 0, { rounded: .02 }));
  const hinge = new THREE.Group(); hinge.position.set(-L / 4, y0 + hh, -Wd / 2); hinge.rotation.x = -1.85; G.add(hinge);
  hinge.add(box(L / 2 - .02, .06, Wd, wh, 0, .03, Wd / 2, { rounded: .02 }));
  hinge.add(box(L / 2 - .08, .02, Wd - .08, satin, 0, -.005, Wd / 2));
  G.add(box(.12, .05, .02, gd, -.5, y0 + .3, Wd / 2 + .01), box(.12, .05, .02, gd, .5, y0 + .3, Wd / 2 + .01));
  G.userData.higaan = V(.05, y0 + .19, 0);
  return G;
}
// korona({ kulay }): a funeral wreath on a tripod stand, a ribbon across (front +z)
export function korona(o = {}) {
  const G = new THREE.Group(); const col = o.kulay ?? 0xf2f0ea;
  const st = mat('korona-stand', () => std(0x6b5a3a, { roughness: .8 }));
  for (const a of [-.35, .35]) { const l = rod(V(a * .5, 0, -.1), V(0, 1.2, 0), .012, st); G.add(l); }
  G.add(rod(V(0, 0, .25), V(0, 1.2, 0), .012, st));
  const ring = new THREE.Group(); ring.position.y = 1.35; G.add(ring);
  const cols = [col, col, 0xf6f4ee, o.kulay2 ?? 0xe7c7d6, 0x7aa36a];
  for (let i = 0; i < 26; i++) {
    const a = i / 26 * PI * 2, f = mesh(new THREE.IcosahedronGeometry(.075, 0), mat('korona-' + cols[i % 5], () => std(cols[i % 5], { roughness: .7, flatShading: true })));
    f.position.set(Math.cos(a) * .36, Math.sin(a) * .36, 0); ring.add(f);
  }
  const rib = box(.12, .7, .01, mat('laso-korona', () => std(0x7a1f2a, { roughness: .6 })), .05, -.12, .06, { cast: false }); rib.rotation.z = -.5; ring.add(rib);
  return G;
}
// a small framed picture on a stand (front +z); draw(g, w, h) paints it
export function kuwadro(draw, o = {}) {
  const G = new THREE.Group(); const w = o.w ?? .3, h = o.h ?? .4;
  const cv = document.createElement('canvas'); cv.width = 300; cv.height = Math.round(300 * h / w);
  draw(cv.getContext('2d'), cv.width, cv.height);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const pic = mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: .7, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: .12 }), false, false);
  pic.position.set(0, h / 2 + .04, .016); pic.userData.own = true; G.add(pic); G.userData.pic = pic;
  const fr = mat('kuwadro', () => std(0x3a2418, { roughness: .4 }));
  G.add(box(w + .06, .035, .03, fr, 0, .0375, 0), box(w + .06, .035, .03, fr, 0, h + .0425, 0), box(.035, h + .04, .03, fr, -w / 2 - .0125, h / 2 + .04, 0), box(.035, h + .04, .03, fr, w / 2 + .0125, h / 2 + .04, 0));
  if (o.laso) { const r = box(.03, .2, .005, mat('laso-itim', () => std(0x111111)), 0, h - .02, .035, { cast: false }); r.rotation.z = .7; G.add(r); const r2 = r.clone(); r2.rotation.z = -.7; G.add(r2); }
  return G;
}
// a loose old photo (a thin card, front +z, origin at its middle); draw(g, w, h) paints the picture inside a cream border
export function lumangLarawan(draw, o = {}) {
  const w = o.w ?? .15, h = o.h ?? .11;
  const cv = document.createElement('canvas'); cv.width = 600; cv.height = Math.round(600 * h / w);
  const g = cv.getContext('2d'); const W2 = cv.width, H2 = cv.height, b = W2 * .05;
  g.fillStyle = '#efe4c8'; g.fillRect(0, 0, W2, H2);
  g.save(); g.translate(b, b); draw(g, W2 - b * 2, H2 - b * 2); g.restore();
  g.fillStyle = 'rgba(150,110,50,.22)'; g.fillRect(0, 0, W2, H2);                 // yellowed
  g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 2; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo((i * 131) % W2, 0); g.lineTo((i * 131 + 60) % W2, H2); g.stroke(); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(w, h, 8, 1); const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, (p.getX(i) / w) ** 2 * .012);        // a slight curl
  geo.computeVertexNormals();
  const m = mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: .8, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: .18, side: THREE.DoubleSide }), false, false);
  m.userData.own = true;
  return m;
}

// ---------------- 2D overlays ----------------
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
const pad2 = n => String(Math.floor(n)).padStart(2, '0');
const oras = s => `${pad2(s / 60)}:${pad2(s % 60)}`;
// uiVideo(g, W, H, { k: progress 0..1, haba: seconds, rec: recording (a red dot and a timer instead of the player),
// glitch: 0..1 }): the picture seen as a phone video: a dark rounded bezel, the timer, the player bar
export function uiVideo(g, W, H, o = {}) {
  const m = 26, top = 150, bot = 230;
  g.save();
  g.beginPath(); g.rect(0, 0, W, H); g.roundRect(m, top, W - m * 2, H - top - bot, 34); g.fillStyle = '#07080b'; g.fill('evenodd');
  g.restore();
  // scan lines and a cold cast over the picture
  g.save(); rr(g, m, top, W - m * 2, H - top - bot, 34); g.clip();
  g.fillStyle = 'rgba(40,90,70,.10)'; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(0,0,0,.08)'; for (let y = top; y < H - bot; y += 4) g.fillRect(0, y, W, 1.5);
  if (o.glitch > 0) { const n = 6; for (let i = 0; i < n; i++) { const y = top + ((i * 173 + Math.floor(o.T * 30) * 61) % (H - top - bot)); g.fillStyle = `rgba(${i % 2 ? 255 : 120},${i % 3 ? 255 : 80},255,${.18 * o.glitch})`; g.fillRect(m, y, W - m * 2, 6 + (i * 7) % 18); } }
  g.restore();
  const s = (o.k ?? 0) * (o.haba ?? 15);
  g.font = '800 30px Cap, sans-serif'; g.textBaseline = 'middle';
  if (o.rec) {
    const on = Math.floor((o.T ?? 0) * 2) % 2 === 0;
    if (on) { g.fillStyle = '#ff3b30'; g.beginPath(); g.arc(W / 2 - 92, 100, 11, 0, 7); g.fill(); }
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(`00:${oras(s)}`, W / 2 + 10, 101);
  } else {
    // the player: play symbol, a bar with a dot, the times
    const y = H - 150, x0 = 110, x1 = W - 60;
    g.fillStyle = 'rgba(255,255,255,.28)'; rr(g, x0, y - 4, x1 - x0, 8, 4); g.fill();
    g.fillStyle = '#ffffff'; rr(g, x0, y - 4, (x1 - x0) * (o.k ?? 0), 8, 4); g.fill();
    g.beginPath(); g.arc(x0 + (x1 - x0) * (o.k ?? 0), y, 13, 0, 7); g.fill();
    g.beginPath(); g.moveTo(44, y - 18); g.lineTo(76, y); g.lineTo(44, y + 18); g.closePath(); g.fill();
    g.textAlign = 'left'; g.font = '800 26px Cap, sans-serif'; g.fillText(oras(s), x0, y + 42);
    g.textAlign = 'right'; g.fillText(oras(o.haba ?? 15), x1, y + 42);
    g.textAlign = 'center'; g.font = '800 28px Cap, sans-serif'; g.fillStyle = 'rgba(255,255,255,.8)'; g.fillText(o.pamagat ?? 'Ikatlong gabi', W / 2, 100);
  }
}
// uiLarawan(g, W, H, { k: 0..1 fade in, petsa: the date stamp, petsaK: 0..1 its glow }): the picture as an old print: a
// cream border (thicker below), worn corners, scratches and dust, and the orange date stamp of a film camera
export function uiLarawan(g, W, H, o = {}) {
  const k = o.k ?? 1; if (k <= 0) return;
  g.save(); g.globalAlpha = k;
  const L = 44, Tp = 150, R = 44, B = 250;
  g.beginPath(); g.rect(0, 0, W, H); g.rect(L, Tp, W - L - R, H - Tp - B); g.fillStyle = '#e9dcc0'; g.fill('evenodd');
  g.fillStyle = 'rgba(120,90,40,.18)'; for (let i = 0; i < 60; i++) g.fillRect((i * 97) % W, (i * 211) % H, 3, 3);
  // scratches and dust on the picture
  g.save(); g.beginPath(); g.rect(L, Tp, W - L - R, H - Tp - B); g.clip();
  g.strokeStyle = 'rgba(255,250,235,.35)'; g.lineWidth = 1.5;
  for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(L + (i * 89) % (W - 90), Tp); g.lineTo(L + (i * 89 + 30) % (W - 90), H - B); g.stroke(); }
  g.fillStyle = 'rgba(255,250,235,.35)'; for (let i = 0; i < 40; i++) { g.beginPath(); g.arc(L + (i * 137) % (W - 90), Tp + (i * 251) % (H - Tp - B), 1 + i % 3, 0, 7); g.fill(); }
  const gr = g.createRadialGradient(W / 2, H * .45, H * .2, W / 2, H * .45, H * .6); gr.addColorStop(0, 'rgba(60,30,10,0)'); gr.addColorStop(1, 'rgba(60,30,10,.45)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.restore();
  // worn corners
  g.fillStyle = '#000'; for (const [x, y, sx, sy] of [[0, 0, 1, 1], [W, 0, -1, 1], [0, H, 1, -1], [W, H, -1, -1]]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + sx * 26, y); g.quadraticCurveTo(x + sx * 6, y + sy * 6, x, y + sy * 26); g.closePath(); g.fill(); }
  if (o.petsa) {
    const pk = o.petsaK ?? 0;
    g.font = '900 44px "Courier New", monospace'; g.textAlign = 'right'; g.textBaseline = 'alphabetic';
    g.shadowColor = `rgba(255,120,30,${.5 + .5 * pk})`; g.shadowBlur = 10 + 26 * pk;
    g.fillStyle = '#ff8a2a'; g.fillText(o.petsa, W - R - 26, H - B - 30);
    g.shadowBlur = 0;
  }
  g.restore();
}
