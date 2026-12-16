// Props for "Ang babae sa motor": a bakery inside (a brick oven with a fire, the kneading table, racks of trays of
// pandesal, flour sacks), pandesal, a jar of savings with a label, a paper bag of pandesal, a puff of flour, and 2D
// hand props for a card's hawak (a full-face helmet, one pandesal, a paper bag, a baker's peel, a jar).
import * as THREE from 'three';
import { mat, std, mesh, box, rod, ctex, glowSprite, silid, rng } from './bayan.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const INK = '#2a2130';
const own = o => { o.userData.own = true; return o; };

// ---------------- textures ----------------
const ladrilyo = () => ctex('ladrilyo', 512, 512, (g, w, h) => {        // old red bricks with pale mortar
  const r = rng(21); g.fillStyle = '#d9cbb5'; g.fillRect(0, 0, w, h);
  const bh = 42, bw = 120;
  for (let y = 0, row = 0; y < h; y += bh, row++) for (let x = -(row % 2) * bw / 2; x < w; x += bw) {
    const k = r(); g.fillStyle = `rgb(${150 + k * 50 | 0},${62 + k * 26 | 0},${44 + k * 18 | 0})`; g.fillRect(x + 4, y + 4, bw - 8, bh - 8);
    g.fillStyle = 'rgba(40,10,0,.18)'; g.fillRect(x + 4, y + bh - 12, bw - 8, 8);
  }
  for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${r() < .5 ? '255,255,255' : '30,10,0'},${r() * .12})`; g.fillRect(r() * w, r() * h, 2, 2); }
});
const mumo = () => ctex('mumo-pandesal', 256, 256, (g, w, h) => {      // the bread's crumb coat: brown with pale specks
  const r = rng(8); const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#b06a2c'); gr.addColorStop(.6, '#cf8d47'); gr.addColorStop(1, '#e7c48d');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) { g.fillStyle = r() < .6 ? `rgba(245,225,185,${.4 + r() * .5})` : `rgba(120,60,20,${r() * .4})`; g.fillRect(r() * w, r() * h * .75, 2 + r() * 2, 2 + r() * 2); }
});
const sakoTex = (sulat) => ctex('sako-' + sulat, 256, 320, (g, w, h) => {
  const r = rng(3); g.fillStyle = '#efe9dc'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(150,135,110,.35)'; g.lineWidth = 1; for (let i = 0; i < w; i += 5) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); } for (let j = 0; j < h; j += 5) { g.beginPath(); g.moveTo(0, j); g.lineTo(w, j); g.stroke(); }
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(255,255,255,${r() * .5})`; g.fillRect(r() * w, r() * h, 3, 3); }
  g.fillStyle = '#2f5fa8'; g.fillRect(0, h * .3, w, h * .32);
  g.fillStyle = '#fff'; g.font = '900 54px Cap, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(sulat, w / 2, h * .46);
  g.fillStyle = '#c0392b'; g.fillRect(0, h * .66, w, 10);
});

// ---------------- pandesal ----------------
const PAN_GEO = (() => { const g = new THREE.SphereGeometry(.045, 12, 9); g.scale(1.3, .7, 1); g.translate(0, .028, 0); g.userData.keep = true; return g; })();
const panMat = () => mat('pandesal', () => std(0xffffff, { map: mumo(), roughness: .85 }));
export function pandesal() { return mesh(PAN_GEO, panMat()); }
// bandeha({ cols, rows, puno }): an aluminium tray of pandesal in rows (puno 0..1: how many are on it), origin at the
// tray's middle; userData.n: the count
export function bandeha(o = {}) {
  const G = new THREE.Group(); const cols = o.cols ?? 6, rows = o.rows ?? 4, r = rng(o.seed ?? 5);
  const W = cols * .105 + .06, D = rows * .095 + .06;
  G.add(box(W, .012, D, mat('aluminyo-b', () => std(0xc9ccd0, { metalness: .7, roughness: .35 })), 0, .006, 0, { cast: false }));
  for (const [x, z, w, d] of [[0, -D / 2, W, .01], [0, D / 2, W, .01], [-W / 2, 0, .01, D], [W / 2, 0, .01, D]]) G.add(box(w, .025, d, mat('aluminyo-b', () => std(0xc9ccd0, { metalness: .7, roughness: .35 })), x, .0125, z, { cast: false }));
  const n = Math.round(cols * rows * (o.puno ?? 1));
  const im = new THREE.InstancedMesh(PAN_GEO, panMat(), Math.max(1, n)); im.castShadow = true;
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = V(1, 1, 1);
  for (let i = 0; i < n; i++) {
    const c = i % cols, rr = Math.floor(i / cols);
    q.setFromEuler(new THREE.Euler(0, (r() - .5) * .5, 0)); s.setScalar(.92 + r() * .14);
    M.compose(V(-W / 2 + .085 + c * .105, .012, -D / 2 + .078 + rr * .095), q, s); im.setMatrixAt(i, M);
  }
  if (n) G.add(im);
  G.userData.n = n; G.userData.w = W; G.userData.d = D;
  return G;
}
// estante({ patong }): a steel rack of trays (patong: how many shelves), front toward +Z
export function estante(o = {}) {
  const G = new THREE.Group(); const n = o.patong ?? 5; const steel = mat('estante', () => std(0x9aa0a6, { metalness: .6, roughness: .4 }));
  for (const x of [-.4, .4]) for (const z of [-.25, .25]) G.add(rod(V(x, 0, z), V(x, 1.75, z), .015, steel));
  for (let i = 0; i < n; i++) { const y = .2 + i * .33; G.add(box(.84, .02, .54, steel, 0, y, 0, { cast: false })); const b = bandeha({ seed: 10 + i, puno: o.puno ?? 1 }); b.position.set(0, y + .012, 0); G.add(b); }
  return G;
}

// ---------------- the bakery ----------------
// pugon({ w }): a brick oven against a wall, front toward +Z, its mouth glowing (userData.apoy: the fire light;
// userData.bibig: the mouth's centre). Origin at the floor, at the oven's front middle.
export function pugon(o = {}) {
  const G = new THREE.Group(); const w = o.w ?? 1.9, h = 1.55, d = 1.1;
  const bm = mat('ladrilyo', () => std(0xffffff, { map: ladrilyo(), roughness: .95 }));
  const body = box(w, h, d, bm, 0, h / 2, -d / 2); G.add(body);
  const top = mesh(new THREE.CylinderGeometry(w / 2, w / 2, d, 24, 1, false, -Math.PI / 2, Math.PI), bm); top.rotation.x = Math.PI / 2; top.scale.y = 1; top.scale.set(1, 1, .42); top.position.set(0, h, -d / 2); G.add(top);
  // the mouth: a dark arch with the fire inside
  const mouthTex = ctex('pugon-bibig', 256, 192, (g, W, H) => {
    g.fillStyle = '#120806'; g.beginPath(); g.moveTo(0, H); g.lineTo(0, H * .45); g.quadraticCurveTo(W / 2, -H * .2, W, H * .45); g.lineTo(W, H); g.closePath(); g.fill();
    const gr = g.createRadialGradient(W / 2, H * .95, 8, W / 2, H * .9, W * .55); gr.addColorStop(0, 'rgba(255,236,170,1)'); gr.addColorStop(.35, 'rgba(255,150,50,.95)'); gr.addColorStop(.8, 'rgba(150,40,10,.6)'); gr.addColorStop(1, 'rgba(40,10,5,0)');
    g.save(); g.clip(); g.fillStyle = gr; g.fillRect(0, 0, W, H); g.restore();
  });
  const mouth = mesh(new THREE.PlaneGeometry(.72, .54), new THREE.MeshBasicMaterial({ map: mouthTex, transparent: true, toneMapped: false }), false, false);
  mouth.position.set(0, .82, .006); mouth.userData.noInk = true; G.add(mouth);
  G.add(box(.9, .07, .25, mat('bakal-itim', () => std(0x2a2a2e, { metalness: .5, roughness: .5 })), 0, .52, .1));     // the iron ledge
  const gl = glowSprite(0xffa040, 1.4); gl.position.set(0, .8, .15); G.add(gl);
  const fire = new THREE.PointLight(0xff9a40, o.lakas ?? 4, 6, 1.6); fire.position.set(0, .85, .6); G.add(fire);
  G.userData.apoy = fire; G.userData.glow = gl; G.userData.bibig = V(0, .82, 0);
  // a chimney going up
  G.add(box(.4, 1.6, .4, bm, w * .3, h + .8, -d * .7));
  return G;
}
// sako({ sulat }): a full sack of flour standing, label toward +Z
export function sako(o = {}) {
  const t = o.sulat ?? 'HARINA';
  const s = box(.42, .6, .28, mat('sako-' + t, () => std(0xffffff, { map: sakoTex(t), roughness: .95 })), 0, .3, 0, { rounded: .08 });
  const G = new THREE.Group(); G.add(s);
  const tie = mesh(new THREE.ConeGeometry(.07, .12, 8), mat('sako-tali', () => std(0xe9e2d2, { roughness: .95 }))); tie.position.set(0, .64, 0); G.add(tie);
  return G;
}
// masaMesa({ haba }): the kneading table: thick wood, flour dusted on top, a long roll of dough and cut pieces.
// userData.ibabaw: the top's height; userData.masa: the dough roll (scale it); userData.piraso: the cut pieces
export function masaMesa(o = {}) {
  const G = new THREE.Group(); const L = o.haba ?? 2.2, D = .9;
  const wood = mat('kahoy-m', () => std(0xffffff, { map: (() => { const t = ctex('kahoy-mesa', 256, 256, (g, w, h) => { const r = rng(4); g.fillStyle = '#b88a5a'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(90,55,25,.35)'; for (let i = 0; i < 40; i++) { g.lineWidth = 1 + r() * 2; g.beginPath(); const y = r() * h; g.moveTo(0, y); g.bezierCurveTo(w * .3, y + (r() - .5) * 20, w * .6, y + (r() - .5) * 20, w, y); g.stroke(); } }); return t; })() }));
  G.add(box(L, .08, D, wood, 0, .84, 0));
  for (const x of [-L / 2 + .1, L / 2 - .1]) for (const z of [-D / 2 + .08, D / 2 - .08]) G.add(box(.08, .8, .08, wood, x, .4, z));
  const dust = mesh(new THREE.PlaneGeometry(L * .8, D * .75), own(new THREE.MeshStandardMaterial({ map: ctex('harina-alikabok', 256, 128, (g, w, h) => { const r = rng(9); for (let i = 0; i < 70; i++) { const x = r() * w, y = r() * h, rr = 8 + r() * 30; const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); } }), transparent: true, depthWrite: false, roughness: 1 })), false, true);
  dust.rotation.x = -Math.PI / 2; dust.position.y = .882; dust.userData.noInk = true; G.add(dust);
  const dm = mat('masa', () => std(0xf3e6cc, { roughness: .9 }));
  const roll = mesh(new THREE.CapsuleGeometry(.07, .9, 6, 14), dm); roll.rotation.z = Math.PI / 2; roll.position.set(-.15, .95, .05); G.add(roll);
  const pcs = [];
  for (let i = 0; i < 8; i++) { const p = mesh(new THREE.SphereGeometry(.04, 10, 8), dm); p.scale.set(1.2, .8, 1); p.position.set(.45 + (i % 4) * .11, .91, -.12 + Math.floor(i / 4) * .14); G.add(p); pcs.push(p); }
  G.userData.ibabaw = .88; G.userData.masa = roll; G.userData.piraso = pcs; G.userData.haba = L;
  return G;
}
// panaderya(): the bakery's work room at night: warm walls, the oven on the back wall (left), the table in the middle,
// racks of trays on the right, sacks of flour, a bare warm bulb. userData: pugon, mesa, estante, sako[], back (z of the back
// wall), and the points mesaP (where the baker stands behind the table), pugonP (in front of the oven's mouth)
export function panaderya(o = {}) {
  const room = silid({ w: 6.0, d: 4.4, h: 2.9, kulay: '#e6cfa2', oras: 'gabi', ilaw: 'dilaw', lakas: o.lakas ?? 7, bintana: false, pinto: false, sahig: ['#b9a58a', '#a8937a'] });
  const back = -room.userData.d / 2;
  const pg = pugon(); pg.position.set(-1.65, 0, back + 1.25); room.add(pg);
  const ms = masaMesa(); ms.position.set(.35, 0, back + 2.35); room.add(ms);
  const es = estante({ patong: 5 }); es.position.set(2.35, 0, back + .55); room.add(es);
  const es2 = estante({ patong: 4, puno: .5 }); es2.position.set(1.35, 0, back + .45); room.add(es2);
  const r = rng(7);
  const sakos = [];
  for (const [x, z, ry] of [[-.35, .4, .2], [.1, .38, -.15], [-.12, .55, .05], [2.55, 1.6, -.4]]) { const s = sako(); s.position.set(x, 0, back + z); s.rotation.y = ry; room.add(s); sakos.push(s); }
  const s3 = sako(); s3.position.set(-.12, .6, back + .45); s3.rotation.set(0, .3, .05); room.add(s3); sakos.push(s3);
  const tr = bandeha({ seed: 31 }); tr.position.set(-.45, .88, back + 2.35); room.add(tr);
  room.userData.sako = sakos;
  room.userData.pugon = pg; room.userData.mesa = ms; room.userData.estante = es; room.userData.back = back;
  room.userData.mesaP = V(.35, 0, back + 1.75); room.userData.pugonP = V(-1.65, 0, back + 2.1);
  return room;
}

// ---------------- savings ----------------
// garapon({ sulat }): a glass jar of savings: rolled bills and coins inside, a red lid, a paper label. userData.laman:
// the contents (scale.y 0..1 fills it); userData.takip: the lid
export function garapon(o = {}) {
  const G = new THREE.Group(); const r = rng(o.seed ?? 12);
  const glass = own(new THREE.MeshStandardMaterial({ color: 0xdfeef0, transparent: true, opacity: .28, roughness: .08, metalness: 0, depthWrite: false }));
  const jar = mesh(new THREE.CylinderGeometry(.11, .11, .3, 28, 1, true), glass, false, false); jar.position.y = .15; jar.renderOrder = 3; G.add(jar);
  const bottom = mesh(new THREE.CircleGeometry(.11, 28), glass, false, false); bottom.rotation.x = -Math.PI / 2; bottom.position.y = .002; G.add(bottom);
  const lam = new THREE.Group(); G.add(lam);
  const bills = [0x7fbf7a, 0x5c8fd6, 0xe39b56, 0xd8b84a, 0xb97ac9];
  for (let i = 0; i < 44; i++) {
    const a = r() * 6.28, rr = r() * .06, y = .02 + i * .0055;
    const b = mesh(new THREE.BoxGeometry(.1, .004, .05), mat('papel-' + i % 5, () => std(bills[i % 5], { roughness: .8 })));
    b.position.set(Math.cos(a) * rr, y, Math.sin(a) * rr); b.rotation.set((r() - .5) * .9, r() * 3, (r() - .5) * .9); lam.add(b);
  }
  for (let i = 0; i < 14; i++) { const cn = mesh(new THREE.CylinderGeometry(.014, .014, .004, 14), mat('barya', () => std(0xd9b44a, { metalness: .8, roughness: .3 }))); cn.position.set((r() - .5) * .14, .01 + r() * .2, (r() - .5) * .14); cn.rotation.set(r() * 3, 0, r() * 3); lam.add(cn); }
  const lid = mesh(new THREE.CylinderGeometry(.118, .118, .04, 28), mat('takip-pula', () => std(0xc0392b, { roughness: .4, metalness: .3 }))); lid.position.y = .32; G.add(lid);
  if (o.sulat) {
    const lines = o.sulat.split('\n');
    const lab = mesh(new THREE.CylinderGeometry(.1125, .1125, .12, 28, 1, true, -Math.PI * .4, Math.PI * .8), mat('label-' + o.sulat, () => std(0xffffff, { map: ctex('label-' + o.sulat, 512, 200, (g, w, h) => {
      g.fillStyle = '#fbf6e8'; g.fillRect(0, 0, w, h); g.strokeStyle = '#93302a'; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16);
      g.fillStyle = '#2a2130'; g.textAlign = 'center'; g.textBaseline = 'middle'; const fs = lines.length > 1 ? 64 : 84; g.font = `900 ${fs}px Cap, sans-serif`;
      lines.forEach((l, i) => g.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * fs * 1.05));
    }), roughness: .9 })), false);
    lab.position.y = .15; G.add(lab);
  }
  G.userData.laman = lam; G.userData.takip = lid;
  return G;
}
// supotPan(): a brown paper bag of pandesal standing on a counter, open at the top with buns showing
export function supotPan() {
  const G = new THREE.Group();
  const pm = mat('papel-supot', () => std(0xc8955a, { roughness: .95 }));
  G.add(box(.16, .24, .1, pm, 0, .12, 0));
  for (const [x, z] of [[-.035, 0], [.04, .01], [0, -.02]]) { const p = pandesal(); p.position.set(x, .2, z); p.rotation.y = x * 20; G.add(p); }
  return G;
}

// ---------------- a puff of flour ----------------
// harinaUsok({ n, laki }): white flour dust bursting out of a point; userData.update(k): k 0..1 the puff's life
export function harinaUsok(o = {}) {
  const n = o.n ?? 220, L = o.laki ?? .6, r = rng(o.seed ?? 2);
  const pos = new Float32Array(n * 3), dir = [];
  for (let i = 0; i < n; i++) { const v = V(r() - .5, (r() - .2) * .9, r() - .5).normalize().multiplyScalar(.3 + r() * .7); dir.push(v); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const tex = ctex('usok-tuldok', 64, 64, (g, w, h) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.4, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  const m = own(new THREE.PointsMaterial({ size: o.sukat ?? .09, map: tex, transparent: true, depthWrite: false, color: 0xfbf8f0, opacity: 1 }));
  const pts = new THREE.Points(geo, m); pts.renderOrder = 4; pts.frustumCulled = false; pts.userData.own = true;
  pts.userData.update = (k) => {
    const e = 1 - (1 - Math.min(1, k)) ** 3;
    for (let i = 0; i < n; i++) { const d = dir[i]; pos[i * 3] = d.x * L * e; pos[i * 3 + 1] = d.y * L * e - k * k * .15; pos[i * 3 + 2] = d.z * L * e; }
    geo.attributes.position.needsUpdate = true; m.opacity = k <= 0 ? 0 : Math.max(0, 1 - k) * .9; m.size = (o.sukat ?? .09) * (1 + k * 1.5);
  };
  pts.userData.update(0);
  return pts;
}

// ---------------- 2D hand props (a card's hawak) ----------------
function shape(c, fill, lw = .011) { c.fillStyle = fill; c.fill(); c.lineWidth = lw; c.strokeStyle = INK; c.stroke(); }
export const HAWAK2 = {
  // a full-face helmet held by the chin bar
  helmet: (col = '#d24b6a') => (c, sd) => { c.save(); c.translate(sd * .02, -.13); c.beginPath(); c.ellipse(0, 0, .2, .19, 0, 0, Math.PI * 2); shape(c, col); c.beginPath(); c.roundRect(-.13 * sd - (sd > 0 ? 0 : .02), -.07, .17, .11, .04); shape(c, '#141826'); c.beginPath(); c.ellipse(-.06, -.12, .06, .02, -.3, 0, 7); c.fillStyle = 'rgba(255,255,255,.35)'; c.fill(); c.restore(); },
  pandesal: (c) => { c.beginPath(); c.ellipse(0, -.015, .045, .03, -.2, 0, 7); shape(c, '#c98a4a'); c.fillStyle = 'rgba(245,225,185,.8)'; for (const [x, y] of [[-.02, -.03], [.01, -.035], [.02, -.02], [-.005, -.02]]) c.fillRect(x, y, .006, .006); },
  supot: (c) => { c.beginPath(); c.moveTo(-.06, -.03); c.lineTo(.06, -.03); c.lineTo(.065, .15); c.lineTo(-.065, .15); c.closePath(); shape(c, '#c8955a'); for (const x of [-.03, .025]) { c.beginPath(); c.ellipse(x, -.035, .032, .02, 0, Math.PI, 0); shape(c, '#c07a38', .008); } },
  // a baker's peel: a long wooden pole held out toward the card's front, a flat blade at its end
  pala: (c, sd) => { c.save(); c.rotate(sd * 1.42); c.beginPath(); c.moveTo(0, .05); c.lineTo(0, -.75); c.lineWidth = .026; c.strokeStyle = INK; c.stroke(); c.lineWidth = .016; c.strokeStyle = '#b88a5a'; c.stroke(); c.beginPath(); c.roundRect(-.07, -.95, .14, .22, .03); shape(c, '#c99b66'); c.restore(); },
  garapon: (c) => { c.beginPath(); c.roundRect(-.055, -.16, .11, .15, .02); shape(c, 'rgba(210,235,240,.75)'); c.fillStyle = '#7fbf7a'; c.fillRect(-.042, -.1, .084, .08); c.fillStyle = '#e39b56'; c.fillRect(-.03, -.12, .05, .03); c.beginPath(); c.roundRect(-.06, -.18, .12, .03, .01); shape(c, '#c0392b', .008); },
};
