// A classroom and school things (from the reel ang-tinderang-bumalik-sa-paaralan-sino-a-88c120): a classroom of armchairs (klasrum), a student's armchair, a fish held
// in the hand, a stack of books on a table and an open notebook. Built on bayan.js pieces.
import * as THREE from 'three';
import { mat, std, mesh, box, rod, T, silid } from './bayan.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const INK = '#2a2130';

// upuanEskwela({ kulay }): a school armchair facing +Z: a wooden seat and back on a steel frame, a writing tablet on its
// right (+X) side. userData.upuan: the seat top.
export function upuanEskwela(o = {}) {
  const G = new THREE.Group();
  const wood = mat('kahoy-m', () => std(0xffffff, { map: T.kahoy() }));
  const steel = mat('silya-bakal-' + (o.kulay ?? 0x2f5f8f), () => std(o.kulay ?? 0x2f5f8f, { metalness: .4, roughness: .5 }));
  G.add(box(.44, .03, .42, wood, 0, .45, 0), box(.44, .3, .03, wood, 0, .76, -.2));
  for (const x of [-.19, .19]) for (const z of [-.17, .17]) G.add(rod(V(x, 0, z), V(x, .45, z), .014, steel));
  for (const x of [-.19, .19]) G.add(rod(V(x, .45, -.19), V(x, .9, -.21), .012, steel));
  G.add(box(.26, .025, .46, wood, .3, .68, .04), rod(V(.22, .45, -.1), V(.3, .67, -.1), .012, steel));
  G.userData.upuan = V(0, .47, 0);
  return G;
}

// klasrum({ oras, kulay }): a classroom: three walls (back -Z with a window, a bulletin board and a small flag), the
// front open to the camera, rows of armchairs facing +Z. userData.upuan[]: the seat spots in world space (row r, col i:
// index r * 5 + i, row 0 at the back), userData.room the silid.
export function klasrum(o = {}) {
  const G = new THREE.Group();
  const room = silid({ w: 8, d: 7, h: 3.1, kulay: o.kulay ?? '#e9e3c9', sahig: ['#d8d2c2', '#c9c2b0'], oras: o.oras ?? 'araw', ilaw: o.ilaw ?? 'puti', lakas: o.lakas ?? 7, bintanaX: 2.2, kurtina: '#2f6b4a' });
  G.add(room);
  const back = -3.5 + .13;
  // a bulletin board with paper notes, and a row of letters along the top
  const tex = (() => {
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; const g = cv.getContext('2d');
    g.fillStyle = '#b98a55'; g.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(90,60,30,${Math.random() * .25})`; g.fillRect(Math.random() * 1024, Math.random() * 512, 4, 4); }
    const cols = ['#f6efe0', '#f2d16b', '#9fd18b', '#f2a6b4', '#8fc3e8'];
    for (let i = 0; i < 9; i++) {
      const x = 40 + (i % 5) * 196 + (i >= 5 ? 90 : 0), y = i < 5 ? 50 : 280, w = 150, h = 170;
      g.save(); g.translate(x + w / 2, y + h / 2); g.rotate((i % 3 - 1) * .05); g.fillStyle = cols[i % 5]; g.fillRect(-w / 2, -h / 2, w, h);
      g.fillStyle = 'rgba(40,40,60,.55)'; for (let k = 0; k < 5; k++) g.fillRect(-w / 2 + 16, -h / 2 + 30 + k * 26, w - 32 - (k % 2) * 30, 8);
      g.fillStyle = '#c0392b'; g.beginPath(); g.arc(0, -h / 2 + 10, 8, 0, 7); g.fill(); g.restore();
    }
    g.lineWidth = 16; g.strokeStyle = '#7a5530'; g.strokeRect(0, 0, 1024, 512);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const board = mesh(new THREE.PlaneGeometry(2.4, 1.2), new THREE.MeshStandardMaterial({ map: tex, roughness: .9 }), false);
  board.position.set(-1.6, 1.75, back + .01); G.add(board);
  // ABAKADA letters over the board
  const abc = (() => {
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 128; const g = cv.getContext('2d');
    const L = ['A', 'BA', 'KA', 'DA', 'E', 'GA', 'HA', 'I'], cs = ['#c0392b', '#2f6fb5', '#2e8b57', '#e8a33a'];
    L.forEach((l, i) => { g.fillStyle = cs[i % 4]; g.fillRect(i * 128 + 6, 6, 116, 116); g.fillStyle = '#fff'; g.font = '900 64px Cap, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(l, i * 128 + 64, 66); });
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const strip = mesh(new THREE.PlaneGeometry(3.2, .4), new THREE.MeshStandardMaterial({ map: abc, roughness: .8 }), false);
  strip.position.set(-1.6, 2.65, back + .01); G.add(strip);
  // a wall clock
  const clock = mesh(new THREE.CylinderGeometry(.2, .2, .04, 24), mat('orasan-puti', () => std(0xf6f2e8)), false); clock.rotation.x = Math.PI / 2; clock.position.set(.6, 2.45, back + .03); G.add(clock);
  G.add(box(.02, .14, .01, mat('ink', () => std(0x2a2130)), .6, 2.5, back + .06), box(.1, .02, .01, mat('ink', () => std(0x2a2130)), .64, 2.45, back + .06));
  // armchairs: 3 rows of 5
  const seats = [];
  for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) {
    const x = -2.4 + i * 1.2 + (r % 2 ? .15 : 0), z = -2.3 + r * 1.2;
    const ch = upuanEskwela({ kulay: [0x2f5f8f, 0x2e7b57, 0x8f3b3b][r] }); ch.position.set(x, 0, z); G.add(ch);
    seats.push(V(x, .47, z));
  }
  G.userData.upuan = seats; G.userData.room = room;
  return G;
}

// libroPatong(n, seed): a stack of n books lying on a table, top at y = n * .035
export function libroPatong(n = 4, seed = 1) {
  const G = new THREE.Group(); const cs = [0x2f6fb5, 0xc0392b, 0x2e8b57, 0xe8a33a, 0x7b4fa3];
  const page = mat('pahina', () => std(0xf4efe0, { roughness: .9 }));
  for (let i = 0; i < n; i++) {
    const b = new THREE.Group();
    b.add(box(.22, .032, .29, mat('aklat-' + cs[(i + seed) % 5], () => std(cs[(i + seed) % 5], { roughness: .7 }))), box(.2, .026, .27, page, .012, 0, 0));
    b.position.set((i % 2 - .5) * .02, .017 + i * .034, 0); b.rotation.y = ((i * 7 + seed) % 5 - 2) * .06; G.add(b);
  }
  return G;
}
// kuwadernoBukas(): an open notebook lying flat with lines of writing (.4 x .28 m), face up
export function kuwadernoBukas() {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 360; const g = cv.getContext('2d');
  g.fillStyle = '#fbf8ef'; g.fillRect(0, 0, 512, 360); g.fillStyle = '#d0d0c8'; g.fillRect(253, 0, 6, 360);
  g.strokeStyle = 'rgba(80,120,200,.35)'; g.lineWidth = 2; for (let y = 40; y < 360; y += 26) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
  g.strokeStyle = 'rgba(30,40,90,.75)'; g.lineWidth = 3;
  for (let y = 36; y < 330; y += 26) for (const x0 of [20, 276]) { let x = x0; while (x < x0 + 200) { const l = 14 + Math.random() * 40; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < l; k += 6) g.lineTo(x + k, y - 3 - Math.random() * 6); g.stroke(); x += l + 10; } }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const m = mesh(new THREE.PlaneGeometry(.4, .28), new THREE.MeshStandardMaterial({ map: t, roughness: .9 }), false, true);
  m.rotation.x = -Math.PI / 2; m.userData.own = true;
  return m;
}

// ---------- held in the hand (p.set({ hawak: ISDA })) ----------
// a fish held up by the tail end, head down
export function ISDA(c, sd) {
  c.rotate(-sd * 1.25); c.lineJoin = 'round';
  c.beginPath(); c.moveTo(.13, 0); c.quadraticCurveTo(.07, -.05, -.04, -.035); c.quadraticCurveTo(-.08, -.02, -.1, 0); c.quadraticCurveTo(-.08, .02, -.04, .035); c.quadraticCurveTo(.07, .05, .13, 0); c.closePath();
  c.fillStyle = '#9fb3c2'; c.fill(); c.lineWidth = .008; c.strokeStyle = INK; c.stroke();
  c.beginPath(); c.moveTo(.1, .012); c.quadraticCurveTo(.03, .03, -.07, .012); c.lineWidth = .012; c.strokeStyle = '#e8eef2'; c.stroke();
  c.beginPath(); c.moveTo(-.095, 0); c.lineTo(-.15, -.04); c.lineTo(-.14, 0); c.lineTo(-.15, .04); c.closePath(); c.fillStyle = '#7d93a4'; c.fill(); c.lineWidth = .007; c.strokeStyle = INK; c.stroke();
  c.beginPath(); c.moveTo(.02, -.04); c.lineTo(.05, -.065); c.lineTo(.07, -.042); c.fillStyle = '#7d93a4'; c.fill(); c.stroke();
  c.beginPath(); c.arc(.095, -.008, .01, 0, 6.3); c.fillStyle = '#fff'; c.fill(); c.beginPath(); c.arc(.097, -.008, .005, 0, 6.3); c.fillStyle = INK; c.fill();
  c.beginPath(); c.moveTo(.07, -.03); c.quadraticCurveTo(.08, 0, .07, .03); c.lineWidth = .005; c.strokeStyle = 'rgba(42,33,48,.6)'; c.stroke();
}
// a notebook and pen held to write on
export function KUWADERNO(c, sd) {
  c.rotate(-sd * .2); c.lineJoin = 'round';
  c.beginPath(); c.rect(-.09, -.06, .18, .1); c.fillStyle = '#fbf8ef'; c.fill(); c.lineWidth = .008; c.strokeStyle = INK; c.stroke();
  c.lineWidth = .003; c.strokeStyle = 'rgba(30,40,90,.6)'; for (let k = 0; k < 4; k++) { c.beginPath(); c.moveTo(-.075, -.04 + k * .02); c.lineTo(.06 - (k % 2) * .03, -.04 + k * .02); c.stroke(); }
  c.beginPath(); c.moveTo(0, -.06); c.lineTo(0, .04); c.lineWidth = .004; c.strokeStyle = '#b0aaa0'; c.stroke();
}
