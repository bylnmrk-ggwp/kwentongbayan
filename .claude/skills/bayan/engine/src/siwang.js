// Props for "Anak, sino ’yang nasa likod mo?": the rented unit in Pasig (bedroom, sala, kitchen, bathroom, the front
// door with two padlocks) whose lights switch on room by room, Mama's room in Dubai at dusk with towers in the window,
// a night map from Pasig to Dubai, the half face in the gap of the door, a phone with a live screen, and the 2D phone
// screens (the video call, the chat with the photo) drawn on the UI layer (main.js: a shot's update returns { ui }).
import * as THREE from 'three';
import { mat, std, mesh, box, rod, boxGeo, T, wallWithHoles, pinturaMat, ctex, glowSprite, kama, sopa, mesa, silya, tv, bentilador, ref, orasan, kalendaryo, silid } from './bayan.js';
import { OVERLAY } from './ink.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const INK = '#2a2130';
const own = m => { m.userData.own = true; return m; };
function canvasTex(w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  if (draw) draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.userData = { cv };
  return t;
}
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };

// ---------------- the unit ----------------
// Floor plan (metres, +Y up, +Z toward the street side):
//   kwarto (bedroom)  x -2.0..1.4  z -1.6..1.8     door to the sala in its back wall, x -0.05..0.9, hinge at x 0.9
//   sala              x -2.0..4.2  z -5.4..-1.6    front door in the west wall, z -4.45..-3.5
//   kusina            x  4.2..6.8  z -5.4..-1.6    wide opening to the sala
//   banyo             x  1.4..3.4  z -1.6..0.6     door from the sala, x 2.0..2.75
export const U = {
  H: 2.6, TH: .1,
  K: { x0: -2.0, x1: 1.4, z0: -1.6, z1: 1.8 },
  S: { x0: -2.0, x1: 4.2, z0: -5.4, z1: -1.6 },
  KU: { x0: 4.2, x1: 6.8, z0: -5.4, z1: -1.6 },
  B: { x0: 1.4, x1: 3.4, z0: -1.6, z1: .6 },
  pinto: { x0: -.05, x1: .9, z: -1.6 },                // the bedroom door
  kama: V(-.68, .52, -.51),                             // the bed (group origin; headboard against the back wall)
  upo: V(-.5, 0, -.6),                               // where he sits up in bed (x, z; y from the mattress)
  harap: { x: -2.0, z0: -4.45, z1: -3.5 },              // the front door
};
const tileTex = (a, b, n = 2, key = '') => ctex(`siwang-tiles-${a}-${b}-${n}${key}`, 256, 256, (g, w, h) => {
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = (i + j) % 2 ? a : b; g.fillRect(i * w / n, j * h / n, w / n, h / n); }
  g.strokeStyle = 'rgba(60,50,40,.3)'; g.lineWidth = 2;
  for (let k = 0; k <= n; k++) { g.beginPath(); g.moveTo(k * w / n, 0); g.lineTo(k * w / n, h); g.moveTo(0, k * h / n); g.lineTo(w, k * h / n); g.stroke(); }
});
// a wall between two points on a line of constant z (along x) or constant x (along z); holes in world coordinates
// [from, to, bottom, top] along the wall
function pader(G, a, b, holes, m, name) {
  const H = U.H, th = U.TH;
  const alongX = a[1] === b[1];
  const lo = alongX ? Math.min(a[0], b[0]) : Math.min(a[1], b[1]), hi = alongX ? Math.max(a[0], b[0]) : Math.max(a[1], b[1]);
  const w = hi - lo, c = (lo + hi) / 2;
  const hl = holes.map(([f, t, y0, y1]) => [alongX ? (f + t) / 2 - c : -((f + t) / 2 - c), y0, Math.abs(t - f), y1 - y0]);
  const wall = wallWithHoles(w, H, hl, th, m);
  if (alongX) wall.position.set(c, 0, a[1] + th / 2);
  else { wall.rotation.y = Math.PI / 2; wall.position.set(a[0] + th / 2, 0, c); }
  wall.name = name || ''; G.add(wall); return wall;
}
// a door leaf on a hinge; leaf extends toward -x of the hinge (rotate the hinge group: rotation.y > 0 opens toward +z)
function dahon(w, h, m) {
  const hinge = new THREE.Group();
  const leaf = box(w - .02, h, .04, m, -(w - .02) / 2, h / 2, 0);
  hinge.add(leaf);
  const knob = mesh(new THREE.SphereGeometry(.03, 12, 10), mat('knob', () => std(0xcfc6a0, { metalness: .85, roughness: .3 })));
  knob.position.set(-(w - .1), 1.0, .05); hinge.add(knob);
  const knob2 = knob.clone(); knob2.position.z = -.05; hinge.add(knob2);
  hinge.userData.leaf = leaf;
  return hinge;
}
function frameDoor(G, cx, z, w, h, alongX = true, col = '#f4efe4') {
  const tm = mat('trim-' + col, () => std(col, { roughness: .7 }));
  const parts = [box(w + .16, .08, U.TH + .04, tm, 0, h + .04, 0), box(.08, h, U.TH + .04, tm, -w / 2 - .04, h / 2, 0), box(.08, h, U.TH + .04, tm, w / 2 + .04, h / 2, 0)];
  const g = new THREE.Group(); parts.forEach(p => g.add(p));
  if (alongX) g.position.set(cx, 0, z); else { g.rotation.y = Math.PI / 2; g.position.set(z, 0, cx); }
  G.add(g); return g;
}
// a window opening's frame, grill and the night outside (a lit plane a little way out)
function bintanaN(G, cx, cy, w, h, wallPos, alongX, o = {}) {
  const g = new THREE.Group();
  const trim = mat('trim-f4efe4', () => std('#f4efe4', { roughness: .7 }));
  const f = .06;
  g.add(box(w + f * 2, f, U.TH + .04, trim, 0, h / 2 + f / 2, 0), box(w + f * 2, f, U.TH + .04, trim, 0, -h / 2 - f / 2, 0));
  g.add(box(f, h, U.TH + .04, trim, -w / 2 - f / 2, 0, 0), box(f, h, U.TH + .04, trim, w / 2 + f / 2, 0, 0));
  const gm = mat('rehas-siwang', () => std('#2a2a30', { alphaMap: T.rehas('kulot'), alphaTest: .5, side: THREE.DoubleSide, metalness: .3, roughness: .5 }));
  const gp = mesh(new THREE.PlaneGeometry(w, h), gm); gp.position.z = -U.TH * .3; g.add(gp);
  if (o.kurtina) {
    const cm = mat('kurtina-' + o.kurtina, () => std(0xffffff, { map: T.tela(o.kurtina), side: THREE.DoubleSide }));
    for (const sx of [-1, 1]) { const c = mesh(new THREE.PlaneGeometry(w * .3, h + .1), cm, false); c.position.set(sx * (w * .36), 0, U.TH / 2 + .05); g.add(c); }
  }
  // the outside: a dark city at night (o.labas: a texture key), lit a little
  const lab = mesh(new THREE.PlaneGeometry(w * 3.2, h * 2.6), new THREE.MeshBasicMaterial({ map: labasTex(o.labas ?? 'lungsod'), color: o.liwanag ?? 0x9aa6c8, fog: false }), false, false);
  lab.position.z = -1.6; lab.userData.noInk = true; g.add(lab);
  if (alongX) g.position.set(cx, cy, wallPos); else { g.rotation.y = Math.PI / 2; g.position.set(wallPos, cy, cx); }
  // the wall's outward normal: +z of the group points into the room for a wall whose room is on +z (alongX) or +x
  if (o.flip) g.rotation.y += Math.PI;
  G.add(g); return g;
}
// the city at night seen through a window: dark blue, buildings with a few warm windows, a street light's glow
const labasTex = (kind) => ctex('labas-' + kind, 512, 512, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0d1433'); gr.addColorStop(.6, '#1b2552'); gr.addColorStop(1, '#2a2f55'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 9; i++) {
    const bw = 50 + r() * 90, bh = 120 + r() * 260, bx = r() * w, by = h - bh;
    g.fillStyle = '#0a0d1f'; g.fillRect(bx, by, bw, bh);
    for (let y = by + 12; y < h - 10; y += 22) for (let x = bx + 8; x < bx + bw - 10; x += 18) if (r() < .18) { g.fillStyle = r() < .5 ? '#ffcf7a' : '#cfe0ff'; g.fillRect(x, y, 8, 10); }
  }
  if (kind === 'poste') { const rg = g.createRadialGradient(w * .7, h * .35, 4, w * .7, h * .35, 220); rg.addColorStop(0, 'rgba(255,190,110,.95)'); rg.addColorStop(.2, 'rgba(255,170,90,.35)'); rg.addColorStop(1, 'rgba(255,170,90,0)'); g.fillStyle = rg; g.fillRect(0, 0, w, h); }
});

// the tube light on a ceiling, with its point light (off: intensity 0)
function tubo(G, x, z, col = 0xe6f0ff) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xeaf4ff, emissiveIntensity: 0 }); m.userData = {};
  const tube = mesh(new THREE.CylinderGeometry(.025, .025, 1.0, 8), m, false, false); tube.userData.own = true;
  tube.rotation.z = Math.PI / 2; tube.position.set(x, U.H - .07, z); G.add(tube);
  const base = box(1.08, .03, .08, mat('tubebase', () => std(0xf2f2ee)), x, U.H - .03, z, { cast: false }); G.add(base);
  const pl = new THREE.PointLight(col, 0, 8, 1.3); pl.position.set(x, U.H - .3, z); G.add(pl);
  return { tube, base, pl, set(k, lakas = 7) { pl.intensity = k * lakas; m.emissiveIntensity = k * 5; } };
}
// a wall light switch (facing +z); userData.pindot: rotation.x of the toggle
export function suwits() {
  const g = new THREE.Group();
  g.add(box(.08, .12, .015, mat('switchplate', () => std(0xf6f4ee, { roughness: .4 })), 0, 0, 0, { cast: false }));
  const t = box(.022, .045, .02, mat('switchtoggle', () => std(0xe6e2d6, { roughness: .4 })), 0, 0, .012, { cast: false });
  g.add(t); g.userData.toggle = t;
  return g;
}
// a padlock through a hasp, on a door face (facing +z)
export function kandado(o = {}) {
  const g = new THREE.Group();
  const steel = mat('steel', () => std(0xb8bcc2, { metalness: .85, roughness: .35 }));
  const brass = mat('brass', () => std(0xd9a93b, { metalness: .8, roughness: .3, emissive: 0x3a2a08, emissiveIntensity: .3 }));
  g.add(box(.17, .05, .008, steel, -.05, 0, .004, { cast: false }));              // the hasp plate
  const st = mesh(new THREE.TorusGeometry(.016, .005, 8, 16, Math.PI), steel); st.position.set(.05, .0, .014); st.rotation.x = Math.PI / 2; g.add(st);
  const lock = new THREE.Group(); lock.position.set(.05, -.012, .03); g.add(lock);
  const sh = mesh(new THREE.TorusGeometry(.019, .005, 8, 18, Math.PI), steel); sh.position.y = -.004; lock.add(sh);
  lock.add(box(.06, .055, .024, brass, 0, -.034, 0, { rounded: .006 }));
  const kh = mesh(new THREE.CircleGeometry(.006, 10), mat('keyhole', () => std(0x1a1a1a))); kh.position.set(0, -.04, .0125); lock.add(kh);
  g.userData.lock = lock;
  return g;
}
// bathroom: toilet, bucket and dipper, shower curtain
function inidoro() {
  const g = new THREE.Group(); const w = mat('porselana', () => std(0xf7f7f4, { roughness: .25 }));
  const bowl = mesh(new THREE.CylinderGeometry(.19, .15, .4, 18), w); bowl.position.set(0, .2, .1); g.add(bowl);
  g.add(box(.42, .36, .18, w, 0, .62, -.13, { rounded: .03 }));
  const seat = mesh(new THREE.TorusGeometry(.17, .03, 8, 20), w); seat.rotation.x = Math.PI / 2; seat.position.set(0, .41, .1); g.add(seat);
  return g;
}
function timba(col = 0x2f7fd0) {
  const g = new THREE.Group(); const m = mat('timba-' + col, () => std(col, { roughness: .5, side: THREE.DoubleSide }));
  const b = mesh(new THREE.CylinderGeometry(.17, .13, .32, 18, 1, true), m); b.position.y = .16; g.add(b);
  const bot = mesh(new THREE.CircleGeometry(.13, 18), m); bot.rotation.x = -Math.PI / 2; bot.position.y = .01; g.add(bot);
  const water = mesh(new THREE.CircleGeometry(.155, 18), mat('tubig-timba', () => std(0x7fb8d8, { roughness: .1, metalness: .2 }))); water.rotation.x = -Math.PI / 2; water.position.y = .25; g.add(water);
  const tabo = mesh(new THREE.CylinderGeometry(.06, .05, .1, 12), mat('tabo', () => std(0xe24a3a, { roughness: .5 }))); tabo.position.set(.05, .3, 0); g.add(tabo);
  return g;
}
function kurtinaBanyo(w, h) {
  const tex = ctex('kurtina-banyo', 256, 256, (g, W, H) => { g.fillStyle = 'rgba(210,235,245,.75)'; g.fillRect(0, 0, W, H); g.fillStyle = 'rgba(80,150,200,.55)'; for (let y = 16; y < H; y += 48) for (let x = (y / 48 % 2) * 24 + 12; x < W; x += 48) { g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); } });
  const m = mat('kurtina-banyo', () => std(0xffffff, { map: tex, transparent: true, opacity: .92, side: THREE.DoubleSide, roughness: .6 }));
  const g = new THREE.Group();
  g.add(rod(V(-w / 2, h, 0), V(w / 2, h, 0), .012, mat('chrome', () => std(0xd8d8d8, { metalness: .9, roughness: .25 }))));
  const geo = new THREE.PlaneGeometry(w, h - .25, 24, 1); const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 22) * .035);
  geo.computeVertexNormals();
  const c = mesh(geo, m, false); c.position.y = (h - .25) / 2 + .2; g.add(c);
  return g;
}
// kitchen: counter with a sink and a two-burner stove, wall cabinets
function kusinaPuwesto(w) {
  const g = new THREE.Group();
  const cab = mat('kabinet', () => std(0xb98c5a, { map: T.kahoy(), roughness: .7 }));
  const top = mat('countertop', () => std(0xe9e6df, { roughness: .35 }));
  g.add(box(w, .86, .58, cab, 0, .43, 0), box(w + .04, .04, .62, top, 0, .88, 0));
  g.add(box(.5, .02, .38, mat('lababo', () => std(0xb8bcc2, { metalness: .8, roughness: .3 })), -w * .25, .9, .02, { cast: false }));
  g.add(rod(V(-w * .25, .9, -.22), V(-w * .25, 1.15, -.22), .015, mat('chrome', () => std(0xd8d8d8, { metalness: .9, roughness: .25 }))));
  g.add(rod(V(-w * .25, 1.15, -.22), V(-w * .25, 1.12, -.08), .013, mat('chrome', () => std(0xd8d8d8, { metalness: .9, roughness: .25 }))));
  const st = box(.6, .08, .4, mat('kalan', () => std(0x26262a, { roughness: .4 })), w * .22, .94, 0); g.add(st);
  for (const x of [-.14, .14]) { const ring = mesh(new THREE.TorusGeometry(.07, .012, 6, 18), mat('burner', () => std(0x111114))); ring.rotation.x = Math.PI / 2; ring.position.set(w * .22 + x, .99, 0); g.add(ring); }
  const pot = mesh(new THREE.CylinderGeometry(.12, .11, .14, 16), mat('kaldero', () => std(0x9aa0a8, { metalness: .7, roughness: .35 }))); pot.position.set(w * .22 - .14, 1.06, 0); g.add(pot);
  g.add(box(w, .6, .34, cab, 0, 1.85, -.12));
  return g;
}
// a stack of moving boxes (a rented room)
function karton(n = 3) {
  const g = new THREE.Group(); const m = mat('karton', () => std(0xc49a63, { roughness: .9 }));
  let y = 0; for (let i = 0; i < n; i++) { const w = .55 - i * .06, h = .32; const b = box(w, h, .42 - i * .03, m, (i % 2 ? .03 : -.02), y + h / 2, 0); b.rotation.y = (i - 1) * .12; g.add(b); y += h; }
  return g;
}
function lampara() {
  const g = new THREE.Group();
  const wood = mat('kahoy-m', () => std(0xffffff, { map: T.kahoy() }));
  g.add(box(.5, .05, .42, wood, 0, .62, 0), box(.46, .6, .38, wood, 0, .3, 0));
  g.add(rod(V(0, .64, 0), V(0, .9, 0), .012, mat('lampstem', () => std(0x3a3434))));
  const shade = mesh(new THREE.CylinderGeometry(.09, .15, .18, 18, 1, true), mat('lampshade', () => std(0xf3dfb8, { emissive: 0xffb466, emissiveIntensity: 1.2, side: THREE.DoubleSide })), false); shade.position.y = .95; g.add(shade);
  shade.userData.noInk = false;
  const bulb = glowSprite(0xffb870, .5, .7); bulb.position.y = .95; g.add(bulb);
  g.userData.bulb = V(0, .95, 0); g.userData.shade = shade; g.userData.glow = bulb;
  return g;
}

// yunit({ dilim }): the whole unit. Returns { G, ilaw: { kwarto, sala, kusina, banyo, lampara }, pinto (the bedroom
// door hinge: rotation.y), banyoPinto, kisame (ceiling: visible false for top shots), harapK (the bedroom's front wall:
// hide it to shoot the bedroom from outside), fan, lamp, suwits {kwarto, sala}, kandado [2], set(name, k) }
export function yunit(o = {}) {
  const G = new THREE.Group(); const R = {};
  const H = U.H;
  // floor: the bedroom in wood-look vinyl, the rest in tiles
  const fl = (x0, x1, z0, z1, m) => { const f = mesh(boxGeo(x1 - x0, .06, z1 - z0, .6), m); f.position.set((x0 + x1) / 2, -.03, (z0 + z1) / 2); G.add(f); return f; };
  fl(U.K.x0, U.K.x1, U.K.z0, U.K.z1, mat('sahig-k', () => std(0xffffff, { map: tileTex('#b98d62', '#c49a6e', 1, 'w'), roughness: .6 })));
  fl(U.S.x0, U.KU.x1, U.S.z0, U.S.z1, mat('sahig-s', () => std(0xffffff, { map: tileTex('#e9e4d8', '#d8d0bf'), roughness: .5 })));
  fl(U.B.x0, U.B.x1, U.B.z0, U.B.z1, mat('sahig-b', () => std(0xffffff, { map: tileTex('#dfe9ec', '#c3d6dc', 4), roughness: .4 })));
  // outside the unit: dark ground, so a top shot doesn't float
  const og = mesh(new THREE.PlaneGeometry(40, 40), mat('labas-lupa', () => std(0x15182a)), false, true); og.rotation.x = -Math.PI / 2; og.position.y = -.07; G.add(og);
  const mK = pinturaMat(o.kulayK ?? '#cfe0d0'), mS = pinturaMat('#ece0c4'), mB = mat('pader-banyo', () => std(0xffffff, { map: tileTex('#eef5f7', '#d3e5ea', 4, 'b'), roughness: .35 })), mKU = pinturaMat('#f1e7cf');
  R.walls = {};
  R.walls.N = pader(G, [U.S.x0 - .05, U.S.z0], [U.KU.x1 + .05, U.S.z0], [[-.8, .6, 1.0, 2.1], [5.0, 6.2, 1.25, 2.0]], mS, 'N');
  R.walls.harapK = pader(G, [U.K.x0 - .05, U.K.z1], [U.K.x1 + .05, U.K.z1], [], mK, 'harapK');
  R.walls.W = pader(G, [U.K.x0, U.S.z0 - .05], [U.K.x0, U.K.z1 + .05], [[U.harap.z0, U.harap.z1, 0, 2.12], [-.2, 1.0, 1.0, 2.1]], mS, 'W');
  R.walls.E = pader(G, [U.KU.x1, U.S.z0 - .05], [U.KU.x1, U.S.z1 + .05], [], mKU, 'E');
  R.walls.MK = pader(G, [U.K.x0, U.K.z0], [U.K.x1, U.K.z0], [[U.pinto.x0, U.pinto.x1, 0, 2.12]], mK, 'MK');
  R.walls.MS = pader(G, [U.K.x1, U.K.z0], [U.KU.x1, U.K.z0], [[2.0, 2.75, 0, 2.08]], mS, 'MS');
  R.walls.KB = pader(G, [U.K.x1, U.K.z0], [U.K.x1, U.K.z1 + .05], [], mK, 'KB');
  R.walls.BE = pader(G, [U.B.x1, U.B.z0], [U.B.x1, U.B.z1 + .05], [], mB, 'BE');
  R.walls.BS = pader(G, [U.B.x0, U.B.z1], [U.B.x1, U.B.z1], [[2.2, 2.8, 1.8, 2.2]], mB, 'BS');
  R.walls.D = pader(G, [U.KU.x0, U.S.z0], [U.KU.x0, U.S.z1], [[-4.7, -2.3, 0, 2.15]], mKU, 'D');
  // the bathroom's inside faces are tiled: a thin tiled lining on the walls around it
  const lining = (w, x, z, ry) => { const p = mesh(new THREE.PlaneGeometry(w, H), mB, false); p.position.set(x, H / 2, z); p.rotation.y = ry; G.add(p); };
  lining(U.B.x1 - U.B.x0 - .1, (U.B.x0 + U.B.x1) / 2, U.B.z1 - .06, Math.PI);
  lining(U.B.z1 - U.B.z0 - .1, U.B.x0 + .06, (U.B.z0 + U.B.z1) / 2, Math.PI / 2);
  lining(U.B.z1 - U.B.z0 - .1, U.B.x1 - .06, (U.B.z0 + U.B.z1) / 2, -Math.PI / 2);
  // skirting in the bedroom and sala
  const sk = mat('trim-f4efe4', () => std('#f4efe4', { roughness: .7 }));
  G.add(box(U.K.x1 - U.K.x0 - .1, .08, .02, sk, (U.K.x0 + U.K.x1) / 2, .04, U.K.z0 + .06, { cast: false }));
  // doors
  const dm = mat('pinto-kahoy', () => std(0xffffff, { map: T.kahoy(), roughness: .75 }));
  frameDoor(G, (U.pinto.x0 + U.pinto.x1) / 2, U.pinto.z, U.pinto.x1 - U.pinto.x0, 2.12);
  R.pinto = dahon(U.pinto.x1 - U.pinto.x0, 2.1, dm); R.pinto.position.set(U.pinto.x1 - .01, 0, U.pinto.z + U.TH / 2 + .03); G.add(R.pinto);
  frameDoor(G, 2.375, U.K.z0, .75, 2.08);
  R.banyoPinto = dahon(.75, 2.06, mat('pinto-banyo', () => std(0x8fb4c9, { roughness: .5 }))); R.banyoPinto.position.set(2.74, 0, U.K.z0 + U.TH / 2 + .03); G.add(R.banyoPinto);
  // the front door: steel-blue, closed, two padlocks on its inside face near the latch
  frameDoor(G, (U.harap.z0 + U.harap.z1) / 2, U.harap.x, U.harap.z1 - U.harap.z0, 2.12, false);
  const fd = box(.05, 2.1, U.harap.z1 - U.harap.z0 - .02, mat('pinto-harap', () => std(0x4f6f8f, { roughness: .45, metalness: .2 })), U.harap.x + .02, 1.05, (U.harap.z0 + U.harap.z1) / 2);
  G.add(fd); R.harapPinto = fd;
  const knob = mesh(new THREE.SphereGeometry(.035, 12, 10), mat('knob', () => std(0xcfc6a0, { metalness: .85, roughness: .3 }))); knob.position.set(U.harap.x + .08, 1.0, U.harap.z1 - .1); G.add(knob);
  R.kandado = [1.12, 1.52].map(y => { const k = kandado(); k.rotation.y = Math.PI / 2; k.position.set(U.harap.x + .05, y, U.harap.z1 - .14); G.add(k); return k; });
  G.add(box(.5, .015, .8, mat('basahan', () => std(0x8a3a3a, { roughness: 1 })), U.harap.x + .4, .01, (U.harap.z0 + U.harap.z1) / 2, { cast: false }));   // doormat
  // windows
  bintanaN(G, -.1, 1.55, 1.4, 1.1, U.S.z0, true, { labas: 'poste', kurtina: '#6b7fa8', liwanag: 0xb0b8d8 });
  bintanaN(G, 5.6, 1.62, 1.2, .75, U.S.z0, true, { labas: 'lungsod' });
  bintanaN(G, .4, 1.55, 1.2, 1.1, U.K.x0, false, { labas: 'lungsod', kurtina: '#c9a04a' });
  // ceiling
  const kis = mesh(new THREE.PlaneGeometry(U.KU.x1 - U.K.x0, U.K.z1 - U.S.z0), mat('kisame', () => std(0xf3efe6, { side: THREE.DoubleSide })), true, false);
  kis.rotation.x = Math.PI / 2; kis.position.set((U.K.x0 + U.KU.x1) / 2, H + .001, (U.S.z0 + U.K.z1) / 2); G.add(kis); R.kisame = kis;
  // lights
  R.ilaw = { kwarto: tubo(G, -.3, .1), sala: tubo(G, 1.1, -3.5), kusina: tubo(G, 5.5, -3.5), banyo: tubo(G, 2.4, -.5) };
  // ---- the bedroom ----
  const bed = kama({ kulay: '#7f9cc9' }); bed.scale.x = .75; bed.position.copy(U.kama).setY(0); G.add(bed); R.kama = bed;
  const lamp = lampara(); lamp.position.set(1.0, 0, 1.05); lamp.rotation.y = -.4; G.add(lamp); R.lamp = lamp;
  const lp = new THREE.PointLight(0xffb066, o.lampara ?? 3.2, 6.5, 1.5); lp.position.set(1.0, .98, 1.05); lp.castShadow = true;
  lp.shadow.mapSize.set(1024, 1024); lp.shadow.bias = -.003; lp.shadow.radius = 5; lp.shadow.camera.near = .1; G.add(lp); R.ilaw.lampara = lp;
  const fan = bentilador({ kulay: 0x3d7cc9 }); fan.position.set(.55, 0, -.45); fan.rotation.y = -2.0; G.add(fan); R.fan = fan;
  const kb = karton(3); kb.position.set(-1.6, 0, 1.35); G.add(kb);
  const bag = box(.32, .42, .18, mat('backpack', () => std(0x2f3a4f, { roughness: .8 })), -1.15, .21, 1.5, { rounded: .06 }); G.add(bag);
  const clock = orasan(); clock.position.set(-.75, 2.08, U.K.z0 + .06); G.add(clock); R.orasan = clock;
  const kal = kalendaryo('DISYEMBRE'); kal.position.set(-1.98 + .06, 1.6, -1.0); kal.rotation.y = Math.PI / 2; G.add(kal);
  const sw = suwits(); sw.position.set(-.25, 1.25, U.K.z0 + .06); G.add(sw);
  const sw2 = suwits(); sw2.position.set(1.05, 1.25, U.K.z0 - .06); sw2.rotation.y = Math.PI; G.add(sw2);
  R.suwits = { kwarto: sw, sala: sw2 };
  // a charger cable from the wall socket to the bed
  G.add(box(.07, .1, .015, mat('switchplate', () => std(0xf6f4ee, { roughness: .4 })), -1.45, .35, U.K.z0 + .06, { cast: false }));
  // ---- the sala ----
  const so = sopa({ kulay: 0x6f5a8a, haba: 1.8 }); so.position.set(-.1, 0, U.S.z0 + .5); G.add(so); R.sopa = so;
  const t = tv({ kulay: 0x5fa8ff, bukas: false }); t.position.set(-1.0, 0, U.K.z0 - .3); t.rotation.y = Math.PI; G.add(t);
  const cm = mesa({ haba: .8 }); cm.scale.set(1, .55, .7); cm.position.set(-.1, 0, -4.0); G.add(cm);
  const pl = new THREE.Group(); { const pot = mesh(new THREE.CylinderGeometry(.16, .12, .3, 14), mat('paso', () => std(0xb5653a))); pot.position.y = .15; pl.add(pot); for (let i = 0; i < 7; i++) { const lf = mesh(new THREE.SphereGeometry(.13, 8, 6), mat('dahon-h', () => std(0x3f7a45))); lf.scale.set(.6, 1.6, .3); lf.position.set(Math.cos(i) * .1, .5 + (i % 3) * .1, Math.sin(i) * .1); lf.rotation.z = Math.cos(i * 2) * .5; pl.add(lf); } }
  pl.position.set(1.4, 0, U.S.z0 + .4); G.add(pl);
  const rack = box(.35, .5, .9, mat('kahoy-m', () => std(0xffffff, { map: T.kahoy() })), -1.78, .25, -2.6); G.add(rack);
  // the sala at night: a little blue light from the street through the window
  const sl = new THREE.PointLight(0x7f96e0, o.salaGabi ?? 1.6, 6, 1.4); sl.position.set(-.1, 1.7, U.S.z0 + .6); G.add(sl); R.ilaw.salaGabi = sl;
  // ---- the kitchen ----
  const kp = kusinaPuwesto(2.2); kp.position.set(5.5, 0, U.S.z0 + .36); G.add(kp);
  const rf = ref(); rf.position.set(6.4, 0, -2.2); rf.rotation.y = -Math.PI / 2; G.add(rf);
  const km = mesa({ haba: 1.0 }); km.position.set(5.3, 0, -3.3); G.add(km);
  for (const [x, z, ry] of [[4.75, -3.3, Math.PI / 2], [5.85, -3.3, -Math.PI / 2]]) { const s = silya(); s.position.set(x, 0, z); s.rotation.y = ry; G.add(s); }
  // ---- the bathroom ----
  const ini = inidoro(); ini.position.set(1.85, 0, -.6); ini.rotation.y = Math.PI / 2; G.add(ini);
  const tb = timba(); tb.position.set(2.95, 0, -1.1); G.add(tb);
  const kur = kurtinaBanyo(1.3, 2.1); kur.position.set(2.7, 0, -.15); kur.rotation.y = Math.PI / 2; G.add(kur); R.kurtina = kur;
  G.add(box(.4, .5, .02, mat('salamin-b', () => std(0xbfd6e0, { metalness: .9, roughness: .05 })), 1.47, 1.55, -.6, { cast: false })).children;
  R.set = (name, k) => R.ilaw[name].set(k);
  R.G = G;
  return R;
}

// ---------------- Mama's room in Dubai ----------------
const bintanaTex = () => ctex('tore-bintana', 128, 256, (g, w, h) => {
  g.fillStyle = '#1b2033'; g.fillRect(0, 0, w, h);
  let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let y = 4; y < h; y += 10) for (let x = 4; x < w; x += 10) { g.fillStyle = r() < .32 ? (r() < .6 ? '#ffd58a' : '#e8f1ff') : '#20273d'; g.fillRect(x, y, 6, 7); }
});
export function skyline() {
  const G = new THREE.Group();
  const m = (k) => mat('tore-' + k, () => std(0xffffff, { map: bintanaTex(), emissive: 0xffffff, emissiveMap: bintanaTex(), emissiveIntensity: .55, roughness: .6, fog: true }));
  let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 26; i++) {
    const w = 6 + r() * 10, h = 30 + r() * 70, d = 6 + r() * 8;
    const b = mesh(new THREE.BoxGeometry(w, h, d), m(0), false, false);
    b.position.set(-70 + r() * 140, h / 2 - 2, -40 - r() * 70); G.add(b); b.userData.noInk = true;
    const uv = b.geometry.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * w / 12, uv.getY(k) * h / 24);
  }
  // one needle-thin tower far taller than the rest
  const tm = m(1); let y = 0;
  for (const [w, h] of [[14, 60], [11, 50], [8, 45], [5, 35], [3, 25]]) { const b = mesh(new THREE.BoxGeometry(w, h, w), tm, false, false); b.position.set(18, y + h / 2 - 2, -95); b.userData.noInk = true; G.add(b); y += h; }
  const sp = mesh(new THREE.CylinderGeometry(.3, 1.2, 40, 8), mat('spire', () => std(0x9aa3b8, { metalness: .6, roughness: .3 })), false, false); sp.position.set(18, y + 18, -95); sp.userData.noInk = true; G.add(sp);
  return G;
}
export function dubaiSilid() {
  const room = silid({ w: 3.6, d: 3.2, h: 2.7, kulay: '#e6d6b8', oras: 'hapon', ilaw: 'puti', lakas: 4, bintanaX: .55, kurtina: '#7b6a9a', pinto: false, sahig: ['#e2dccf', '#cfc6b4'] });
  // the plain sky plane behind its window would hide the towers
  const drop = []; room.traverse(o => { if (o.isMesh && o.material?.isMeshBasicMaterial && o.geometry?.parameters?.width > 3.3) drop.push(o); });
  drop.forEach(o => o.parent.remove(o));
  const back = -room.userData.d / 2;
  // a double-deck bed along the left wall, a small table, a framed picture of her son
  const wood = mat('bunk', () => std(0x8a6a4a, { map: T.kahoy() }));
  const bunk = new THREE.Group();
  for (const y of [.35, 1.45]) { bunk.add(box(.95, .12, 1.95, wood, 0, y, 0)); bunk.add(box(.88, .14, 1.88, mat('kutson-b', () => std(0xd9d4c8)), 0, y + .13, 0, { rounded: .04 })); }
  for (const x of [-.45, .45]) for (const z of [-.95, .95]) bunk.add(box(.06, 1.95, .06, wood, x, .975, z));
  bunk.add(box(.9, .22, .05, mat('kumot-b', () => std(0xffffff, { map: T.tela('#b5577a', 'bulaklak') })), 0, 1.75, -.9));
  bunk.position.set(-1.25, 0, back + 1.1); room.add(bunk);
  const pic = mesh(new THREE.PlaneGeometry(.32, .4), mat('larawan-anak', () => std(0xffffff, { map: ctex('larawan-anak', 128, 160, (g, w, h) => { g.fillStyle = '#6b4a2a'; g.fillRect(0, 0, w, h); g.fillStyle = '#bcd6e6'; g.fillRect(10, 10, w - 20, h - 20); g.fillStyle = '#d49a6a'; g.beginPath(); g.arc(w / 2, 62, 24, 0, 7); g.fill(); g.fillStyle = '#56708f'; g.fillRect(w / 2 - 30, 92, 60, 58); g.fillStyle = '#221a1f'; g.beginPath(); g.arc(w / 2, 52, 24, Math.PI, 0); g.fill(); }) })), false);
  pic.position.set(-.55, 1.65, back + .13); room.add(pic);
  return room;
}

// ---------------- the map ----------------
const LAND = [
  // Africa's north-east corner (Egypt, the Red Sea coast, the Horn)
  [[30, 31.5], [32, 31.2], [34.2, 31.3], [34.6, 29.5], [33.6, 27.6], [35.6, 23.9], [37.3, 21], [38.6, 18], [39.7, 15.5], [41.7, 13.3], [43.3, 12.4], [44, 10.5], [46, 10.8], [51.2, 11.8], [51, 10.4], [49.5, 6.5], [47.5, 4], [45, 1.6], [42, -1], [40.5, -2.5], [39.3, -5], [30, -5]],
  // Asia from Arabia round to Korea
  [[34.9, 29.5], [35.2, 28], [36.6, 26], [38, 24], [39.2, 21.5], [40.8, 19.2], [42.6, 16.5], [43.3, 13.3], [45, 13], [48.5, 14], [52, 15.8], [55, 17.3], [56.8, 18.3], [57.8, 20], [58.6, 21], [59.8, 22.4], [59, 23.4], [57, 24], [56.3, 24.9], [56.4, 26.3], [56, 26.1], [55.3, 25.3], [54.3, 24.3], [52.5, 24.1], [51.6, 24.2], [51.2, 26], [50.6, 25.4], [50.2, 26.3], [49.6, 27], [48.4, 28.5], [48, 29.9], [48.8, 30.3], [50, 30.1], [51.5, 27.9], [53.5, 26.8], [54.8, 26.5], [56.3, 27.2], [57.3, 25.8], [59.5, 25.4], [61.6, 25.2], [64, 25.3], [66.7, 25.4], [67.5, 24.2], [68.8, 23.3], [70.2, 22.7], [69, 22.3], [70.4, 20.9], [72.8, 21], [72.9, 19], [73.5, 16], [74.4, 14], [75, 12.4], [76, 10.2], [77, 8.3], [77.6, 8.1], [78.3, 9], [79.3, 10.3], [79.9, 12], [80.2, 13.6], [80.3, 15.9], [82.2, 16.6], [84, 18.3], [86.4, 19.9], [87, 21.5], [88.6, 21.7], [89.7, 22], [90.6, 22.5], [91.8, 22.5], [92.4, 20.7], [93.5, 19.4], [94.2, 18], [94.4, 16], [95.4, 15.8], [97, 16.5], [97.7, 15.3], [98.3, 13.4], [98.6, 11], [98.5, 8.4], [98.3, 7.9], [99.6, 6.6], [100.3, 5.2], [101.2, 2.9], [102.4, 2], [103.5, 1.3], [104.2, 1.4], [103.4, 3.4], [103.4, 4.8], [102.5, 6.1], [101.1, 6.9], [100.4, 7.4], [99.9, 9.2], [99.2, 10.4], [99.5, 12], [100, 13.4], [100.9, 13.5], [100.9, 12.6], [102, 12.2], [103, 11.2], [104.3, 10.5], [105.1, 8.6], [106.7, 9.9], [107, 10.4], [108.9, 11.3], [109.3, 12.6], [109.1, 15.2], [108.2, 16.3], [106.6, 17.8], [105.7, 18.8], [106.6, 20], [107.4, 21.3], [108.5, 21.7], [109.8, 21.4], [110.4, 20.3], [111.2, 21.4], [113, 22.1], [114.2, 22.3], [115.9, 22.8], [117.3, 23.6], [118.7, 24.6], [119.6, 25.5], [120.4, 26.9], [121.3, 28.2], [121.9, 29.9], [121.9, 31], [121, 32.3], [120.6, 33.4], [119.2, 34.7], [119.6, 35.5], [120.8, 36.6], [122.5, 37.3], [121.6, 37.5], [120, 37.4], [118.9, 37.4], [118, 38.2], [117.5, 38.7], [118.1, 39.2], [119.6, 39.9], [121, 40.8], [121.6, 40.1], [122.3, 40.4], [123, 40], [124.3, 39.9], [125.3, 39.5], [125.1, 38.6], [126.4, 37.1], [126.5, 35.1], [127.4, 34.5], [128.9, 35.1], [129.5, 36.5], [129.3, 37.9], [128.3, 38.6], [127.5, 39.7], [128.6, 40.2], [129.7, 40.9], [129.7, 41.6], [130.6, 42.4], [131, 46], [29, 46], [29, 36.3], [32, 36.2], [35, 36.7], [36, 36.6], [36, 35], [35, 33], [34.2, 31.3]],
  [[79.9, 6.1], [80.1, 9.8], [81.2, 8.6], [81.9, 7.2], [81.3, 6.2], [80.6, 5.9]],
  [[120.1, 23], [120.7, 22], [121, 22.6], [121.9, 24.6], [121.5, 25.3], [120.2, 23.6]],
  [[108.6, 19.2], [109.6, 18.2], [110.5, 18.7], [111, 19.7], [110.4, 20.1], [109.2, 19.9]],
  [[129.8, 32.7], [130.3, 31.2], [131.3, 31.4], [131.9, 33], [130.9, 33.9], [129.6, 33.4]],
  [[109, 1.5], [109.7, 2], [111, 1.5], [113, 3.2], [115.5, 5.3], [117, 7], [117.7, 6.4], [119.3, 5.2], [118, 4.4], [118.4, 1], [117.5, 0], [116.5, -1.5], [116.2, -3.3], [114.6, -4], [110.3, -3], [110, -1.5]],
  [[95.3, 5.6], [97.5, 5.2], [100.3, 2.2], [103.5, -.6], [106, -3.1], [105.8, -5.8], [104.5, -5.9], [102.3, -4], [100.6, -1.5], [98.6, 1.7], [96.2, 3.6]],
  [[119.4, -5], [119.5, -3.5], [118.8, -2.8], [119.8, .2], [120.8, 1.3], [123, 1], [125, 1.5], [124.5, .5], [121.5, .6], [120.3, .2], [120.8, -1.4], [123.4, -.9], [121.3, -1.9], [122.2, -3.6], [121, -5]],
  // the Philippines
  [[120.6, 18.5], [121.9, 18.3], [122.2, 17.3], [122.5, 16.2], [121.6, 15.9], [121.6, 14.4], [122.2, 14.1], [123.1, 13.8], [124.1, 13], [123.9, 12.6], [123.3, 13], [122.6, 13.4], [121.8, 13.9], [121.2, 13.7], [120.6, 14.2], [120.9, 14.6], [120.6, 14.8], [120, 14.9], [119.8, 16.3], [120.4, 16.5], [120.4, 17.6]],
  [[120.3, 13.5], [121.2, 13.4], [121.5, 12.6], [121.1, 12.2], [120.6, 12.5]],
  [[121.9, 11.9], [122.9, 11.8], [123.1, 11], [122.4, 10.6], [121.9, 10.5]],
  [[122.4, 10.9], [123.2, 10.9], [123.5, 9.5], [123.1, 9.1], [122.6, 9.6]],
  [[123.3, 11.2], [124.1, 10.4], [123.6, 9.7], [123.4, 9.9], [123.9, 10.6]],
  [[124.3, 12.5], [125.6, 12.3], [125.7, 11], [125, 10.1], [124.3, 10.8], [124.4, 11.5]],
  [[123.8, 10], [124.6, 10.1], [124.4, 9.6], [123.8, 9.6]],
  [[121.9, 7], [122.2, 7.8], [123.3, 7.8], [123.7, 8.6], [124.8, 8.9], [125.5, 9.8], [126.2, 9.3], [126.6, 7.3], [126.2, 6.3], [125.6, 5.7], [125.2, 6], [124.1, 6.4], [123.9, 7.5], [122.8, 7.4], [122, 6.9]],
  [[117.2, 8.4], [119.3, 10.4], [119.6, 11.3], [119.2, 10.1], [117.6, 8.2]],
];
const WATER = [
  [[30, 41.3], [33, 42], [36, 41.7], [38, 41], [41.5, 41.5], [41.7, 42.6], [39, 44.5], [37, 45], [33.5, 44.5], [30, 45]],
  [[47, 45.5], [47.5, 43.5], [49.5, 40.6], [49, 38.4], [50.3, 37.2], [53.9, 36.9], [53.9, 39.5], [52.9, 40.9], [52.5, 42.8], [51.4, 44.8], [53, 45.5]],
];
export const mapXZ = (lon, lat) => V((lon - 80) * .2, 0, (20 - lat) * .2);
export const PASIG = [121.08, 14.58], DUBAI = [55.27, 25.2];
export function mapa() {
  const G = new THREE.Group();
  const tex = ctex('mapa', 2048, 1024, (g, w, h) => {
    const P = ([lon, lat]) => [(lon - 30) / 100 * w, (45 - lat) / 50 * h];
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0a1030'); gr.addColorStop(1, '#101a46'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(120,140,220,.14)'; g.lineWidth = 2;
    for (let lon = 30; lon <= 130; lon += 10) { const [x] = P([lon, 0]); g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let lat = -5; lat <= 45; lat += 10) { const [, y] = P([0, lat]); g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    const poly = (pts, fill, stroke) => { g.beginPath(); pts.forEach((p, i) => { const [x, y] = P(p); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); g.fillStyle = fill; g.fill(); if (stroke) { g.lineWidth = 4; g.strokeStyle = stroke; g.lineJoin = 'round'; g.stroke(); } };
    LAND.forEach((p, i) => poly(p, i >= 9 ? '#c9a04a' : '#2f3c78', i >= 9 ? '#ffe7a0' : '#8a9be0'));
    WATER.forEach(p => poly(p, '#0e1640', '#7a8bd0'));
    // city lights: warm specks on land
    let s = 3; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 2600; i++) { const x = r() * w, y = r() * h; const d = g.getImageData(x | 0, y | 0, 1, 1).data; if (d[2] > 90 && d[0] < 60) { g.fillStyle = `rgba(255,${190 + r() * 50 | 0},120,${.25 + r() * .5})`; g.fillRect(x, y, 2 + r() * 2, 2 + r() * 2); } }
  });
  const plane = mesh(new THREE.PlaneGeometry(20, 10), mat('mapa', () => std(0xffffff, { map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: .7, roughness: .9 })), false, true);
  plane.rotation.x = -Math.PI / 2; G.add(plane); plane.userData.noInk = true;
  // the arc from Pasig to Dubai, dashed, revealed with setDrawRange
  const a = mapXZ(...PASIG), b = mapXZ(...DUBAI);
  const pts = []; for (let i = 0; i <= 120; i++) { const k = i / 120; pts.push(new THREE.Vector3().lerpVectors(a, b, k).setY(.03 + 2.1 * Math.sin(Math.PI * k))); }
  const curve = new THREE.CatmullRomCurve3(pts);
  const tg = new THREE.TubeGeometry(curve, 240, .045, 8, false);
  const dash = ctex('dash', 64, 8, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w * .6, h); });
  dash.repeat.set(60, 1);
  const tm = new THREE.MeshBasicMaterial({ color: 0xecbd52, alphaMap: dash, alphaTest: .5, toneMapped: false, fog: false });
  const tube = mesh(tg, tm, false, false); tube.userData.noInk = true; tube.userData.own = true; G.add(tube);
  const head = glowSprite(0xffe7a0, .7); G.add(head);
  G.userData.arc = k => { const n = tg.index.count; tg.setDrawRange(0, Math.floor(clamp01(k) * n / 6) * 6); head.position.copy(curve.getPoint(clamp01(k))); head.material.opacity = k > 0 && k < 1.02 ? 1 : 0; };
  // pins
  const pin = (p, col) => { const g = new THREE.Group(); const m = mat('pin-' + col, () => std(col, { emissive: col, emissiveIntensity: .4, roughness: .4 }));
    const c = mesh(new THREE.ConeGeometry(.12, .45, 14), m); c.rotation.x = Math.PI; c.position.y = .23; g.add(c);
    const s = mesh(new THREE.SphereGeometry(.18, 16, 12), m); s.position.y = .55; g.add(s);
    const gl = glowSprite(col, 1.1, .6); gl.position.y = .05; g.add(gl);
    g.position.copy(p); G.add(g); return g; };
  G.userData.pinA = pin(a, 0xd23a2e); G.userData.pinB = pin(b, 0xd23a2e);
  G.userData.a = a; G.userData.b = b; G.userData.curve = curve;
  return G;
}
const clamp01 = x => Math.max(0, Math.min(1, x));

// ---------------- the face in the gap ----------------
const mukhaTex = () => ctex('mukha-siwang', 1024, 1536, (g, w, h) => {
  g.scale(2, 2);
  const cx = 256, cy = 330;
  g.lineJoin = 'round'; g.lineCap = 'round';
  // hair behind, hanging long
  g.fillStyle = '#0d0b12'; g.beginPath(); g.moveTo(cx - 175, 768); g.lineTo(cx - 185, 300); g.quadraticCurveTo(cx - 170, 110, cx, 105); g.quadraticCurveTo(cx + 170, 110, cx + 185, 300); g.lineTo(cx + 175, 768); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(80,80,110,.5)'; g.lineWidth = 2; for (let i = 0; i < 15; i++) { const x = cx - 172 + i * 24.5; g.beginPath(); g.moveTo(x, 150 + (i % 3) * 20); g.quadraticCurveTo(x + 8, 400, x - 4, 760); g.stroke(); }
  // the face: pale, a little blue
  g.beginPath(); g.ellipse(cx, cy, 128, 168, 0, 0, Math.PI * 2);
  const sg = g.createRadialGradient(cx - 10, cy - 20, 20, cx, cy, 190); sg.addColorStop(0, '#e4e7ea'); sg.addColorStop(.7, '#c3c9d1'); sg.addColorStop(1, '#8f97a6');
  g.fillStyle = sg; g.fill(); g.lineWidth = 8; g.strokeStyle = '#141018'; g.stroke();
  // sunken eyes
  for (const x of [cx - 52, cx + 52]) {
    g.fillStyle = 'rgba(70,74,92,.55)'; g.beginPath(); g.ellipse(x, cy - 10, 50, 40, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f4f4f0'; g.beginPath(); g.ellipse(x, cy - 10, 33, 27, 0, 0, Math.PI * 2); g.fill(); g.lineWidth = 6; g.strokeStyle = '#141018'; g.stroke();
    g.fillStyle = '#0a0a0c'; g.beginPath(); g.arc(x, cy - 9, 9, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(160,40,50,.35)'; g.lineWidth = 2; for (const a of [.4, 2.6, 3.6]) { g.beginPath(); g.moveTo(x + Math.cos(a) * 30, cy - 10 + Math.sin(a) * 22); g.lineTo(x + Math.cos(a) * 16, cy - 10 + Math.sin(a) * 11); g.stroke(); }
  }
  // flat brows, a small nose, a thin mouth
  g.strokeStyle = '#141018'; g.lineWidth = 6;
  for (const x of [cx - 52, cx + 52]) { g.beginPath(); g.moveTo(x - 28, cy - 58); g.lineTo(x + 28, cy - 56); g.stroke(); }
  g.lineWidth = 5; g.beginPath(); g.moveTo(cx - 4, cy + 40); g.quadraticCurveTo(cx + 10, cy + 62, cx - 6, cy + 70); g.stroke();
  g.lineWidth = 6; g.beginPath(); g.moveTo(cx - 34, cy + 112); g.quadraticCurveTo(cx, cy + 116, cx + 34, cy + 112); g.stroke();
  // hair falling over the forehead and down both cheeks
  g.fillStyle = '#0d0b12';
  g.beginPath(); g.moveTo(cx - 150, 210); g.quadraticCurveTo(cx - 40, 150, cx + 40, 205); g.quadraticCurveTo(cx - 30, 205, cx - 80, 265); g.quadraticCurveTo(cx - 110, 330, cx - 128, 470); g.lineTo(cx - 170, 470); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(cx + 150, 200); g.quadraticCurveTo(cx + 60, 160, cx + 10, 200); g.quadraticCurveTo(cx + 95, 230, cx + 112, 330); g.quadraticCurveTo(cx + 120, 420, cx + 118, 520); g.lineTo(cx + 175, 520); g.closePath(); g.fill();
});
// mukhaSiwang(): the face, a card 0.36 x 0.54 m (origin at its middle). userData.mat: fade with opacity, tint with color.
export function mukhaSiwang() {
  const tex = mukhaTex();
  const m = new THREE.MeshBasicMaterial({ map: tex, alphaTest: .5, color: 0xb9bec8, side: THREE.DoubleSide, fog: false, transparent: false });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(.36, .54), m);
  p.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: .5 });
  p.userData.own = true;
  // a dark body below, so the gap under the face isn't empty
  const bt = ctex('mukha-katawan', 256, 512, (g, w, h) => {      // dark shoulders under long hair, fading at the edges
    g.fillStyle = '#050409'; g.beginPath(); g.moveTo(w * .5 - 60, 0); g.lineTo(w * .5 + 60, 0); g.quadraticCurveTo(w * .5 + 70, 60, w - 20, 120); g.lineTo(w - 10, h); g.lineTo(10, h); g.lineTo(20, 120); g.quadraticCurveTo(w * .5 - 70, 60, w * .5 - 60, 0); g.fill();
  });
  const body = mesh(new THREE.PlaneGeometry(.5, 1.0), new THREE.MeshBasicMaterial({ map: bt, transparent: true, depthWrite: false, fog: false }), false, false); body.position.y = -.72; body.userData.noInk = true;
  const G = new THREE.Group(); G.add(body, p); G.userData.mat = m; G.userData.face = p;
  return G;
}

// ---------------- a phone with a live screen ----------------
// telepono({ lapad }): a phone (screen toward +z, origin at its middle). userData.draw(fn): fn(g, W, H) repaints the screen.
export function telepono(o = {}) {
  const G = new THREE.Group();
  const W = 360, Hh = 760;
  G.add(box(.074, .155, .009, mat('phone-body', () => std(0x1f2430, { roughness: .35, metalness: .3 })), 0, 0, 0, { rounded: .007 }));
  const tex = canvasTex(W, Hh);
  const scr = own(mesh(new THREE.PlaneGeometry(.068, .146), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), false, false));
  scr.position.z = .0051; scr.userData.noInk = true; G.add(scr);
  G.userData.draw = fn => { const g = tex.userData.cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, Hh); fn(g, W, Hh); tex.needsUpdate = true; };
  G.userData.screen = scr;
  return G;
}

// ---------------- 2D: people drawn from their cards ----------------
// draws person P's head and shoulders (from its card canvas) to fill the box x, y, w, h; cy: the head's centre as a
// fraction of the card's height (about .21 standing, .38 seated; a crop set by eye, not the drawn head: a standing kinang
// head is at P.uloCy .238, so .21 leaves it a little low, near a round avatar's middle), zoom: the box shows the card's
// height / zoom
export function ulo(g, P, x, y, w, h, o = {}) {
  const cv = P.canvas; const z = o.zoom ?? 2.2, cy = o.cy ?? .21;
  const sh = cv.height / z, sw = sh * w / h;
  const sx = cv.width / 2 - sw / 2 + (o.dx ?? 0) * cv.width, sy = cv.height * cy - sh * .42;
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.drawImage(cv, sx, sy, sw, sh, x, y, w, h);
  g.restore();
}
// Mama's side of the call as a little picture: dusk window with towers, her head
export function dubaiBG(g, x, y, w, h) {
  const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#5a4f8f'); gr.addColorStop(.55, '#e88f70'); gr.addColorStop(1, '#f3c48a');
  g.fillStyle = '#d8c7a6'; g.fillRect(x, y, w, h);
  g.fillStyle = gr; g.fillRect(x + w * .12, y + h * .05, w * .76, h * .55);
  g.fillStyle = '#2a2740'; for (const [a, b, c] of [[.14, .36, .1], [.27, .25, .08], [.38, .42, .12], [.52, .12, .05], [.6, .3, .1], [.72, .38, .1]]) g.fillRect(x + w * a, y + h * (.05 + b), w * c, h * (.55 - b));
  g.fillStyle = '#efe6d2'; g.fillRect(x, y + h * .6, w, h * .4);
}
export function pasigBG(g, x, y, w, h) {
  g.fillStyle = '#8fa08f'; g.fillRect(x, y, w, h);
  g.fillStyle = '#5c6a5a'; g.fillRect(x + w * .68, y + h * .1, w * .32, h * .9);
  g.fillStyle = '#05050a'; g.fillRect(x + w * .66, y + h * .12, w * .05, h * .88);
}

// ---------------- 2D: the video call screen ----------------
// uiTawag(g, W, H, { pangalan, oras, pip(g, x, y, w, h), k })
export function uiTawag(g, W, H, o = {}) {
  const k = o.k ?? 1; g.globalAlpha = k;
  let gr = g.createLinearGradient(0, 0, 0, 240); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, 240);
  g.textAlign = 'center'; g.fillStyle = '#fff'; g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 8;
  g.font = '900 42px Cap, sans-serif'; g.fillText(o.pangalan ?? 'MAMA', W / 2, 96);
  g.font = '800 26px Cap, sans-serif'; g.fillStyle = 'rgba(255,255,255,.85)'; g.fillText(o.oras ?? '12:07', W / 2, 134);
  g.shadowBlur = 0;
  g.fillStyle = '#3ad06a'; g.beginPath(); g.arc(W / 2 - g.measureText(o.oras ?? '12:07').width / 2 - 18, 125, 7, 0, 7); g.fill();
  if (o.pip) {
    const x = W - 196, y = 170, w = 168, h = 280;
    g.save(); rr(g, x, y, w, h, 22); g.clip(); o.pip(g, x, y, w, h); g.restore();
    rr(g, x, y, w, h, 22); g.lineWidth = 4; g.strokeStyle = 'rgba(255,255,255,.9)'; g.stroke();
  }
  gr = g.createLinearGradient(0, H - 250, 0, H); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.55)'); g.fillStyle = gr; g.fillRect(0, H - 250, W, 250);
  const by = H - 92;
  const btn = (x, col) => { g.fillStyle = col; g.beginPath(); g.arc(x, by, 42, 0, 7); g.fill(); };
  btn(W / 2 - 160, 'rgba(255,255,255,.22)'); btn(W / 2, 'rgba(255,255,255,.22)'); btn(W / 2 + 160, '#e5413b');
  g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 5; g.lineCap = 'round';
  // mic
  rr(g, W / 2 - 170, by - 24, 20, 32, 10); g.fill(); g.beginPath(); g.arc(W / 2 - 160, by + 2, 17, .1, Math.PI - .1); g.stroke(); g.beginPath(); g.moveTo(W / 2 - 160, by + 19); g.lineTo(W / 2 - 160, by + 27); g.stroke();
  // camera
  rr(g, W / 2 - 24, by - 13, 32, 26, 5); g.fill(); g.beginPath(); g.moveTo(W / 2 + 10, by - 3); g.lineTo(W / 2 + 24, by - 12); g.lineTo(W / 2 + 24, by + 12); g.lineTo(W / 2 + 10, by + 3); g.closePath(); g.fill();
  // hang up: a handset turned down
  g.save(); g.translate(W / 2 + 160, by + 4); g.rotate(Math.PI * .75); g.lineWidth = 9; g.beginPath(); g.arc(0, 0, 18, Math.PI * .85, Math.PI * 2.15, false); g.stroke(); g.restore();
  g.globalAlpha = 1;
}
// uiChat(g, W, H, { k: 0..1 the photo's arrival, butas: { x, y, w, h, r } the hole the 3D picture shows through (the
// photo), ulo(g, x, y, w, h): the sender's avatar, pangalan: the sender ('Mama'), mensahe: the earlier messages, each
// [text, mine] (mine: true on the right) }): a chat; everything but the photo is drawn here
export function uiChat(g, W, H, o = {}) {
  const hole = o.butas;
  g.save();
  g.beginPath(); g.rect(0, 0, W, H);
  if (hole) g.roundRect(hole.x, hole.y, hole.w, hole.h, hole.r ?? 26);
  g.fillStyle = '#eef0f5'; g.fill('evenodd');
  g.restore();
  if (o.butas && o.lamang) return;            // only the photo and its frame
  // top bar
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, 150); g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(0, 150, W, 2);
  g.strokeStyle = '#3a6fd8'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(52, 82); g.lineTo(34, 100); g.lineTo(52, 118); g.stroke();
  g.save(); g.beginPath(); g.arc(112, 100, 34, 0, 7); g.clip(); g.fillStyle = '#e9c6a0'; g.fillRect(70, 60, 90, 90); if (o.ulo) o.ulo(g, 78, 66, 68, 68); g.restore();
  g.fillStyle = '#3ad06a'; g.beginPath(); g.arc(138, 126, 9, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke();
  g.fillStyle = '#16181d'; g.textAlign = 'left'; g.font = '900 36px Cap, sans-serif'; g.fillText(o.pangalan ?? 'Mama', 166, 112);
  // earlier messages
  const bub = (x, y, w, h, col, txt, tcol, right) => { rr(g, x, y, w, h, 30); g.fillStyle = col; g.fill(); g.fillStyle = tcol; g.font = '800 28px Cap, sans-serif'; g.textAlign = right ? 'right' : 'left'; g.fillText(txt, right ? x + w - 28 : x + 28, y + h / 2 + 10); };
  g.font = '800 28px Cap, sans-serif';
  (o.mensahe ?? [['Kumain ka na, anak?'], ['Opo, Ma.', true]]).forEach(([txt, mine], i) => { const w = g.measureText(txt).width + 56; bub(mine ? W - 40 - w : 40, 190 + i * 86, w, 66, mine ? '#3a6fd8' : '#ffffff', txt, mine ? '#ffffff' : '#16181d', mine); });
  if (hole) { rr(g, hole.x - 4, hole.y - 4, hole.w + 8, hole.h + 8, (hole.r ?? 26) + 3); g.lineWidth = 5; g.strokeStyle = '#ffffff'; g.stroke(); }
  // the box to type in
  g.fillStyle = '#ffffff'; g.fillRect(0, H - 120, W, 120); rr(g, 30, H - 98, W - 60, 70, 35); g.fillStyle = '#eef0f5'; g.fill();
}
// a notification card sliding down from the top: avatar, the sender (o.pangalan, 'Mama'), the line (o.teksto,
// 'nagpadala ng larawan')
export function uiAbiso(g, W, H, k, ulo, o = {}) {
  const y = -170 + 210 * k;
  g.save(); g.globalAlpha = Math.min(1, k * 1.5);
  g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 20; rr(g, 26, y, W - 52, 140, 34); g.fillStyle = 'rgba(250,250,252,.97)'; g.fill(); g.shadowBlur = 0;
  g.save(); g.beginPath(); g.arc(98, y + 70, 42, 0, 7); g.clip(); g.fillStyle = '#e9c6a0'; g.fillRect(56, y + 28, 84, 84); if (ulo) ulo(g, 56, y + 28, 84, 84); g.restore();
  g.fillStyle = '#16181d'; g.textAlign = 'left'; g.font = '900 34px Cap, sans-serif'; g.fillText(o.pangalan ?? 'Mama', 164, y + 62);
  g.fillStyle = '#4a4f5a'; g.font = '800 28px Cap, sans-serif'; g.fillText(o.teksto ?? 'nagpadala ng larawan', 164, y + 104);
  g.restore();
}
