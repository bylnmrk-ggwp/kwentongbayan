// Houses and buildings: a bahay kubo and its inside, a bahay na bato and its upstairs sala, an old stone church with a
// bell tower and a plaza, a chapel, a town hall, a barangay hall, a school, a hospital, a gas station, a covered court,
// a mall, condos, a rich family's house; and the small pieces they share (a flag, a bell, a kerosene lamp, an iron lamp
// post, old cane chairs, a cobbled street). Built on bayan.js pieces.
// Metres, +Y up. A building's front faces +Z with its origin at the front of its lot on the ground; the interiors
// (kuboLoob, lumangSala) have their origin at the middle of the floor, the front open to the camera, like silid.
// Lit windows glow at 'gabi' (some at 'hapon') like bahay's: pass oras, or ilaw (0..1: how many windows are lit).
// Moving parts and spots are in group.userData; spots are LOCAL to the group: g.localToWorld(g.userData.harapan.clone()). userData.harap is taken (main.js turns cards with it).
//
//   const k = kubo({ oras: 'hapon' }); scene.add(k);  k.userData.buksanBintana(1); k.userData.hagdan.baba
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { T, mat, std, mesh, box, rod, rng, glowSprite, ctex, pinturaMat, puno, halaman, bangko, ring } from './bayan.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const PI = Math.PI;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

// ---------- canvas helpers ----------
function tono(hex, k = 1, j = 0) {          // an sRGB hex colour scaled by k (plus j), as a canvas fill
  const n = parseInt(hex.slice(1), 16), f = c => Math.max(0, Math.min(255, Math.round(c * k + j)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
function blot(g, w, h, n, r, col, r0, r1) {
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, rad = r0 + r() * (r1 - r0);
    const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
}
function butil(g, w, h, n, r, a = .1) {
  for (let i = 0; i < n; i++) { g.fillStyle = (r() < .5 ? 'rgba(255,255,255,' : 'rgba(0,0,0,') + (a * (.4 + r() * .8)) + ')'; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
}

// ---------- textures (cached; UVs in metres unless noted) ----------
const pawidTex = () => ctex('g-pawid', 256, 256, (g, w, h) => {          // nipa thatch, 1 m: rows of dry fronds, v up the slope
  const r = rng(31), rows = 4, rh = h / rows;
  for (let i = 0; i < rows; i++) {
    const y0 = i * rh;
    const gr = g.createLinearGradient(0, y0, 0, y0 + rh); gr.addColorStop(0, '#6b4f2c'); gr.addColorStop(.3, '#9c7b48'); gr.addColorStop(1, '#c2a067');
    g.fillStyle = gr; g.fillRect(0, y0, w, rh);
    for (let k = 0; k < 130; k++) {
      const x = r() * w, y = y0 + rh * (.05 + r() * .25), len = rh * (.55 + r() * .4), c = 150 + r() * 75;
      g.strokeStyle = `rgba(${c | 0},${c * .8 | 0},${c * .52 | 0},${.3 + r() * .45})`; g.lineWidth = 1.5 + r() * 2.5;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - .5) * 5, y + len); g.stroke();
    }
    g.fillStyle = 'rgba(62,42,20,.9)'; for (let x = 0; x < w; x += 3) g.fillRect(x, y0, 3, 2 + r() * 7);   // the ragged tips of the row above
  }
});
const palawitTex = () => ctex('g-palawit', 256, 64, (g, w, h) => {       // the ragged hanging edge of thatch (alpha cut-out, UV 0..1)
  const r = rng(33); g.clearRect(0, 0, w, h);
  for (let x = 0; x < w; x += 2.5) { const len = h * (.35 + r() * .65), c = 120 + r() * 70; g.strokeStyle = `rgb(${c | 0},${c * .78 | 0},${c * .5 | 0})`; g.lineWidth = 3 + r() * 3; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (r() - .5) * 4, len); g.stroke(); }
});
const sawaliTex = () => ctex('g-sawali', 256, 256, (g, w, h) => {        // woven split bamboo, a herringbone twill (tile .6 m)
  const r = rng(41), n = 16, s = w / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const a = Math.floor(i / 4) % 2 ? i + j : j - i + 400, hor = a % 4 < 2, x = i * s, y = j * s, k = .9 + r() * .18;
    const gr = hor ? g.createLinearGradient(0, y, 0, y + s) : g.createLinearGradient(x, 0, x + s, 0);
    gr.addColorStop(0, tono(hor ? '#a98448' : '#9c7840', k)); gr.addColorStop(.5, tono(hor ? '#dcbd7e' : '#ceb06e', k)); gr.addColorStop(1, tono(hor ? '#9a763e' : '#8c6c38', k));
    g.fillStyle = gr; g.fillRect(x, y, s, s);
    g.fillStyle = 'rgba(55,36,14,.5)'; if (hor) g.fillRect(x, y, s, 1.5); else g.fillRect(x, y, 1.5, s);
  }
});
const kawayanTex = () => ctex('g-kawayan', 64, 256, (g, w, h) => {      // a bamboo pole (v along it): 4 nodes
  const r = rng(43); g.fillStyle = '#c4aa5e'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(${r() < .5 ? '255,240,190' : '120,95,40'},${.15 + r() * .2})`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 20 + r() * 60); }
  for (let k = 0; k < 4; k++) { const y = (k + .5) * h / 4; g.fillStyle = 'rgba(92,70,28,.85)'; g.fillRect(0, y - 3, w, 5); g.fillStyle = 'rgba(245,230,170,.6)'; g.fillRect(0, y + 2, w, 3); }
});
const slatTex = () => ctex('g-slat', 256, 256, (g, w, h) => {          // a floor of split bamboo slats with dark gaps, 1 m
  const r = rng(51), n = 10, s = w / n; g.fillStyle = '#24180c'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    const x = i * s + 2, k = .85 + r() * .22, gr = g.createLinearGradient(x, 0, x + s - 5, 0);
    gr.addColorStop(0, tono('#a3864a', k)); gr.addColorStop(.5, tono('#d4b876', k)); gr.addColorStop(1, tono('#977a40', k));
    g.fillStyle = gr; g.fillRect(x, 0, s - 5, h);
    for (let y = r() * 90; y < h; y += 80 + r() * 70) { g.fillStyle = 'rgba(95,68,28,.65)'; g.fillRect(x, y, s - 5, 3); }
  }
});
const batoTex = (c = '#c8b28a') => ctex('g-bato-' + c, 512, 512, (g, w, h) => {   // cut stone blocks in pale mortar, 2 m
  const r = rng(61); g.fillStyle = tono(c, 1.1, 8); g.fillRect(0, 0, w, h);
  const rows = 5, rh = h / rows;
  for (let j = 0; j < rows; j++) {
    let x = r() * 120;
    const x0 = x;
    while (x < w + x0) {
      const bw = Math.min(110 + r() * 120, w + x0 - x), k = .8 + r() * .22;
      for (const ox of [0, -w]) { g.fillStyle = tono(c, k); g.beginPath(); g.roundRect(x + ox + 3, j * rh + 3, bw - 6, rh - 6, 7); g.fill(); }
      x += bw;
    }
  }
  blot(g, w, h, 40, r, 'rgba(70,60,45,.16)', 20, 80); blot(g, w, h, 14, r, 'rgba(60,80,40,.14)', 30, 90);
  butil(g, w, h, 9000, r, .12);
});
const tisaTex = () => ctex('g-tisa', 256, 256, (g, w, h) => {          // clay barrel tiles, 1 m (v up the slope)
  const r = rng(71), cols = 5, rows = 3, cw = w / cols, rh = h / rows;
  g.fillStyle = '#4a1d12'; g.fillRect(0, 0, w, h);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = i * cw, y = j * rh, k = .85 + r() * .25, gr = g.createLinearGradient(x, 0, x + cw, 0);
    gr.addColorStop(0, tono('#7a3220', k)); gr.addColorStop(.35, tono('#cf7352', k)); gr.addColorStop(.62, tono('#b65a3c', k)); gr.addColorStop(1, tono('#6a2a1a', k));
    g.fillStyle = gr; g.beginPath(); g.roundRect(x + 1, y + 1, cw - 2, rh - 1, [4, 4, cw * .35, cw * .35]); g.fill();
    g.fillStyle = 'rgba(30,10,5,.45)'; g.fillRect(x, y, cw, 6);                 // the shadow under the tile above
  }
  blot(g, w, h, 12, r, 'rgba(40,30,20,.18)', 15, 50);
});
const tablaTex = (c = '#6e4426') => ctex('g-tabla-' + c, 512, 512, (g, w, h) => {   // wide old floor boards along v, 2 m
  const r = rng(81), n = 6, s = w / n;
  for (let i = 0; i < n; i++) {
    let y = -r() * 200;
    while (y < h) {
      const len = 300 + r() * 320, k = .9 + r() * .16;
      g.fillStyle = tono(c, k); g.fillRect(i * s, y, s, len);
      g.strokeStyle = 'rgba(30,15,5,.18)'; g.lineWidth = 1.5;
      for (let q = 0; q < 7; q++) { const x = i * s + 6 + r() * (s - 12); g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 5, y + len * .3, x - 5, y + len * .6, x + 2, y + len); g.stroke(); }
      g.fillStyle = 'rgba(20,10,4,.75)'; g.fillRect(i * s, y, s, 3);
      y += len;
    }
    g.fillStyle = 'rgba(20,10,4,.8)'; g.fillRect(i * s, 0, 3, h); g.fillRect(i * s, 0, s, 3);
  }
  g.fillStyle = 'rgba(255,240,220,.06)'; for (let i = 0; i < n; i++) g.fillRect(i * s + 8, 0, 10, h);
});
const tabingTex = (c = '#6b4126') => ctex('g-tabing-' + c, 256, 256, (g, w, h) => {   // horizontal wall boards, 1 m
  const r = rng(83), rows = 5, rh = h / rows;
  for (let j = 0; j < rows; j++) {
    const y = j * rh, k = .86 + r() * .2, gr = g.createLinearGradient(0, y, 0, y + rh);
    gr.addColorStop(0, tono(c, k * 1.12)); gr.addColorStop(1, tono(c, k * .88)); g.fillStyle = gr; g.fillRect(0, y, w, rh);
    g.fillStyle = 'rgba(15,8,3,.6)'; g.fillRect(0, y + rh - 4, w, 4);
  }
  butil(g, w, h, 2500, r, .07);
});
const capizTex = (emit = false) => ctex('g-capiz' + (emit ? '-e' : ''), 256, 512, (g, w, h) => {   // a capiz panel (UV 0..1)
  const r = rng(91), fr = 20, cols = 7, rows = 14, cw = (w - 2 * fr) / cols, ch = (h - 2 * fr) / rows, bar = 5;
  g.fillStyle = emit ? '#000' : '#4a2c18'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const x = fr + i * cw + bar / 2, y = fr + j * ch + bar / 2, k = .9 + r() * .1;
    if (emit) g.fillStyle = `rgba(255,255,255,${.72 + r() * .28})`;
    else { const gr = g.createRadialGradient(x + cw * .35, y + ch * .35, 1, x + cw / 2, y + ch / 2, cw * .8); gr.addColorStop(0, tono('#fbf6ea', k)); gr.addColorStop(1, tono('#d6c9ac', k)); g.fillStyle = gr; }
    g.fillRect(x, y, cw - bar, ch - bar);
  }
  g.fillStyle = emit ? '#000' : '#4a2c18'; g.fillRect(0, h / 2 - 5, w, 10);          // the middle rail
});
const solihiyaTex = () => ctex('g-solihiya', 128, 128, (g, w, h) => {   // woven cane (UV 0..1 on a seat): small holes in a star weave
  g.fillStyle = '#d9bd80'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(120,85,35,.55)'; g.lineWidth = 2;
  for (let k = -h; k < w + h; k += 10) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + h, h); g.stroke(); g.beginPath(); g.moveTo(k, h); g.lineTo(k + h, 0); g.stroke(); }
  g.fillStyle = '#3a2512'; for (let y = 5; y < h; y += 10) for (let x = 5; x < w; x += 10) { g.beginPath(); g.arc(x, y, 2.2, 0, 7); g.fill(); }
});
const banigTex = () => ctex('g-banig', 512, 384, (g, w, h) => {        // a woven sleeping mat with coloured bands (UV 0..1)
  const r = rng(95); g.fillStyle = '#d8bf86'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 6) for (let y = 0; y < h; y += 6) { g.fillStyle = ((x + y) / 6) % 2 ? 'rgba(120,90,40,.16)' : 'rgba(255,245,210,.12)'; g.fillRect(x, y, 6, 6); }
  const cols = ['#b8322f', '#2f7a4a', '#6a3a8a', '#e0a53a'];
  const band = (y, bh, c) => { g.fillStyle = c; g.fillRect(24, y, w - 48, bh); };
  band(30, 14, cols[0]); band(52, 8, cols[3]); band(h - 44, 14, cols[0]); band(h - 60, 8, cols[3]);
  for (let i = 0; i < 9; i++) {                                         // a row of diamonds down the middle
    const cx = 52 + i * (w - 104) / 8, cy = h / 2; g.fillStyle = cols[i % 3]; g.beginPath(); g.moveTo(cx, cy - 46); g.lineTo(cx + 26, cy); g.lineTo(cx, cy + 46); g.lineTo(cx - 26, cy); g.closePath(); g.fill();
    g.fillStyle = '#f2e6c4'; g.beginPath(); g.moveTo(cx, cy - 18); g.lineTo(cx + 10, cy); g.lineTo(cx, cy + 18); g.lineTo(cx - 10, cy); g.closePath(); g.fill();
  }
  g.strokeStyle = '#7a5a2a'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
  butil(g, w, h, 3000, r, .08);
});
const baldosaTex = (c = '#b9ad98') => ctex('g-baldosa-' + c, 512, 512, (g, w, h) => {   // big square paving stones, 2 m
  const r = rng(97); g.fillStyle = tono(c, .62); g.fillRect(0, 0, w, h);
  const n = 4, s = w / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = tono(c, .88 + r() * .2); g.fillRect(i * s + 3, j * s + 3, s - 6, s - 6); }
  blot(g, w, h, 30, r, 'rgba(70,60,50,.12)', 20, 70); butil(g, w, h, 8000, r, .1);
});
const damoTex = () => ctex('g-damo', 512, 512, (g, w, h) => {           // mown grass, 4 m
  const r = rng(99); g.fillStyle = '#6d9a45'; g.fillRect(0, 0, w, h);
  blot(g, w, h, 60, r, 'rgba(60,100,35,.35)', 20, 90); blot(g, w, h, 30, r, 'rgba(160,170,80,.25)', 20, 70);
  for (let i = 0; i < 9000; i++) { const c = r() < .5 ? 'rgba(140,180,80,.35)' : 'rgba(40,80,30,.35)'; g.fillStyle = c; g.fillRect(r() * w, r() * h, 1.5, 3 + r() * 3); }
});
const glowTex = () => ctex('g-ilaw', 128, 128, (g, w, h) => {           // a lit window seen from outside (UV 0..1): curtains at the sides
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#bcbcbc'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(0,0,0,.42)';
  g.beginPath(); g.moveTo(0, 0); g.lineTo(w * .24, 0); g.bezierCurveTo(w * .2, h * .4, w * .08, h * .6, w * .12, h); g.lineTo(0, h); g.fill();
  g.beginPath(); g.moveTo(w, 0); g.lineTo(w * .76, 0); g.bezierCurveTo(w * .8, h * .4, w * .92, h * .6, w * .88, h); g.lineTo(w, h); g.fill();
}, { srgb: false });
const salaminTex = () => ctex('g-salamin', 128, 128, (g, w, h) => {      // window glass (UV 0..1): sky reflected, two light streaks
  const gr = g.createLinearGradient(0, 0, w * .4, h); gr.addColorStop(0, '#9cc0d6'); gr.addColorStop(1, '#3f5b6c'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.moveTo(w * .15, h); g.lineTo(w * .45, h); g.lineTo(w * .95, 0); g.lineTo(w * .65, 0); g.fill();
  g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.moveTo(w * .55, h); g.lineTo(w * .62, h); g.lineTo(w * 1.1, 0); g.lineTo(w * 1.03, 0); g.fill();
});
const sulatTex = (text, W, H, o = {}) => ctex(`g-sulat-${text}-${W}x${H}-${o.bg}-${o.ink}-${o.gilid}`, W, H, (g, w, h) => {   // a sign's lettering
  g.fillStyle = o.bg ?? '#f6efe0'; g.fillRect(0, 0, w, h);
  if (o.gilid) { g.strokeStyle = o.gilid; g.lineWidth = h * .07; g.strokeRect(h * .07, h * .07, w - h * .14, h - h * .14); }
  g.fillStyle = o.ink ?? '#1d3f8f'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const lines = text.split('\n'); let size = h * (o.laki ?? .62) / lines.length;
  g.font = `900 ${size}px Cap, sans-serif`;
  const mw = Math.max(...lines.map(l => g.measureText(l).width)); if (mw > w * .9) { size *= w * .9 / mw; g.font = `900 ${size}px Cap, sans-serif`; }
  lines.forEach((l, i) => g.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.1 + size * .06));
});

// ---------- materials ----------
const kawayanM = () => mat('g-kawayan', () => std(0xffffff, { map: kawayanTex(), roughness: .6 }));
const sawaliM = () => mat('g-sawali', () => std(0xffffff, { map: sawaliTex(), roughness: .9 }));
const pawidM = () => mat('g-pawid', () => std(0xffffff, { map: pawidTex(), roughness: 1 }));
const palawitM = () => mat('g-palawit', () => std(0xffffff, { map: palawitTex(), alphaTest: .5, side: THREE.DoubleSide, roughness: 1 }));
const slatM = () => mat('g-slat', () => std(0xffffff, { map: slatTex(), roughness: .8 }));
const batoM = (c = '#c8b28a') => mat('g-bato-' + c, () => std(0xffffff, { map: batoTex(c), roughness: .95 }));
const tisaM = () => mat('g-tisa', () => std(0xffffff, { map: tisaTex(), roughness: .8 }));
const tablaM = (c) => mat('g-tabla-' + c, () => std(0xffffff, { map: tablaTex(c), roughness: .55 }));
const tabingM = (c) => mat('g-tabing-' + c, () => std(0xffffff, { map: tabingTex(c), roughness: .75 }));
const kahoyM = (c = 0x5e3a22) => mat('g-kahoy-' + c, () => std(c, { map: T.kahoy(), roughness: .7 }));
const trimM = (c = '#f4efe4') => mat('g-trim-' + c, () => std(c, { roughness: .7 }));
const salaminM = () => mat('g-salamin', () => std(0xffffff, { map: salaminTex(), roughness: .12, metalness: .35 }));
const tintedM = () => mat('g-salamin-asul', () => std(0x46677c, { roughness: .32, metalness: .25 }));      // plain tinted glass of big modern buildings
const sementoM = () => mat('semento-m', () => std(0xb9b4a9, { map: T.semento() }));
const bakalM = (c = 0x2a2c30) => mat('g-bakal-' + c, () => std(c, { metalness: .5, roughness: .45 }));
const loobM = () => mat('g-loob', () => std(0x2a211c, { roughness: 1 }));
const yeroM = (c = 0xb04a3a) => mat('yero-' + c, () => std(c, { map: T.yero(), metalness: .35, roughness: .55 }));
const damoM = () => mat('g-damo', () => std(0xffffff, { map: damoTex(), roughness: 1 }));
const baldosaM = (c) => mat('g-baldosa-' + c, () => std(0xffffff, { map: baldosaTex(c), roughness: .9 }));

// ---------- window lights ----------
// Every building makes its own window-light materials, so userData.sindi(k) can dim or switch off just its windows.
const ILAW = { gabi: .72, hapon: .4, madaling: .25, bagyo: .45 };
function ilawan(o, r, kulay = 0xffb45e, glass = salaminM) {
  const frac = typeof o.ilaw === 'number' ? o.ilaw : o.ilaw === true ? 1 : o.ilaw === false ? 0 : (ILAW[o.oras] ?? 0);
  const base = [1.7, 1.05];
  const mats = base.map(k => std(0x231a16, { emissive: kulay, emissiveMap: glowTex(), emissiveIntensity: k, roughness: .9 }));
  const extra = [];
  const L = {
    frac, night: o.oras === 'gabi' || (o.oras == null && frac > .5), mats,
    pick: (p = frac) => r() < p ? mats[r() < .55 ? 0 : 1] : glass(),
    lit: () => mats[0],
    add: (thing, k) => { extra.push([thing, k]); return thing; },          // more to dim with sindi: a light, an emissive material
    sindi: k => {
      mats.forEach((m, i) => { m.emissiveIntensity = base[i] * k; });
      for (const [t, b] of extra) { if (t.isLight) t.intensity = b * k; else if (t.isSprite) t.material.opacity = b * k; else t.emissiveIntensity = b * k; }
    },
  };
  return L;
}

// ---------- geometry helpers ----------
const rectGeo = (w, h) => new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0);          // origin at the bottom middle
function holePath(x, y, w, h, kind) {
  const p = new THREE.Path();
  if (kind === 'bilog') { p.absarc(x, y + h / 2, w / 2, 0, PI * 2, false); return p; }
  if (kind) { const rr = w / 2, yc = y + h - rr; p.moveTo(x - rr, y); p.lineTo(x + rr, y); p.lineTo(x + rr, yc); p.absarc(x, yc, rr, 0, PI, false); p.lineTo(x - rr, y); }
  else { p.moveTo(x - w / 2, y); p.lineTo(x + w / 2, y); p.lineTo(x + w / 2, y + h); p.lineTo(x - w / 2, y + h); p.lineTo(x - w / 2, y); }
  return p;
}
function paneGeo(w, h, kind) {                                       // fills a hole; origin at the hole's bottom middle, UV 0..1
  if (kind === 'bilog') return new THREE.CircleGeometry(w / 2, 28).translate(0, h / 2, 0);
  if (!kind) return rectGeo(w, h);
  const s = new THREE.Shape(), rr = w / 2, yc = h - rr; s.moveTo(-rr, 0); s.lineTo(rr, 0); s.lineTo(rr, yc); s.absarc(0, yc, rr, 0, PI, false); s.lineTo(-rr, 0);
  const g = new THREE.ShapeGeometry(s, 14), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + .5, p.getY(i) / h);
  return g;
}
// a wall in the XY plane, outside face at z = 0, inside at z = -th, holes [x, y, w, h, kind] (kind true: an arched top,
// 'bilog': round), UVs in metres / tile. gable > 0 adds a triangle that high on top (a gable end).
function pader(w, h, holes, th, m, tile = 1, gable = 0) {
  const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); if (gable) s.lineTo(0, h + gable); s.lineTo(-w / 2, h); s.lineTo(-w / 2, 0);
  for (const hl of holes) s.holes.push(holePath(...hl));
  const g = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: false, curveSegments: 12 });
  g.translate(0, 0, -th);
  const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) { const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i)); uv.setXY(i, (nx > .5 ? pos.getZ(i) : pos.getX(i)) / tile, (ny > .5 ? pos.getZ(i) : pos.getY(i)) / tile); }
  return mesh(g, m);
}
// a roof solid: an eave rectangle w x d at y = 0 with a skirt th thick under it (thick thatch, a fascia), sloping up to
// a ridge h high along the longer side; gable: the ridge runs the whole length, the ends are upright triangles
function bubongGeo(w, d, h, th = .2, tile = 1, gable = false) {
  let swap = false; if (d > w) { [w, d] = [d, w]; swap = true; }
  const hw = w / 2, hd = d / 2, rx = gable ? hw : hw - hd, sl = Math.hypot(hd, h), t = tile;
  const P = [], U = [];
  const tri = (a, b, c, ua, ub, uc, out) => {
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
    if (n.dot(out) < 0) { [b, c] = [c, b]; [ub, uc] = [uc, ub]; }
    P.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z); U.push(...ua, ...ub, ...uc);
  };
  const quad = (a, b, c, e, ua, ub, uc, ue, out) => { tri(a, b, c, ua, ub, uc, out); tri(a, c, e, ua, uc, ue, out); };
  for (const s of [1, -1]) quad(V(-hw * s, 0, hd * s), V(hw * s, 0, hd * s), V(rx * s, h, 0), V(-rx * s, h, 0), [-hw / t, 0], [hw / t, 0], [rx / t, sl / t], [-rx / t, sl / t], V(0, 1, s));
  for (const s of [1, -1]) tri(V(hw * s, 0, hd * s), V(hw * s, 0, -hd * s), V(rx * s, h, 0), [-hd / t, 0], [hd / t, 0], [0, (gable ? h : sl) / t], V(s, gable ? 0 : 1, 0));
  const c = [V(-hw, 0, hd), V(hw, 0, hd), V(hw, 0, -hd), V(-hw, 0, -hd)];
  if (th > 0) {
    for (let i = 0; i < 4; i++) {
      const a = c[i], b = c[(i + 1) % 4], len = a.distanceTo(b), out = a.clone().add(b).setY(0).normalize();
      quad(V(a.x, -th, a.z), V(b.x, -th, b.z), b, a, [0, 0], [len / t, 0], [len / t, th / t], [0, th / t], out);
    }
    quad(V(-hw, -th, hd), V(hw, -th, hd), V(hw, -th, -hd), V(-hw, -th, -hd), [0, 0], [w / t, 0], [w / t, d / t], [0, d / t], V(0, -1, 0));
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.computeVertexNormals();
  if (swap) g.rotateY(PI / 2);
  return g;
}
// a gable roof of two slabs, the ridge along X (length L), slopes down to z = ±span / 2 over a rise of h
function bubongDalawa(L, span, h, m, t = .12, tile = 1.5) {
  const G = new THREE.Group(), run = span / 2, sl = Math.hypot(run, h), a = Math.atan2(h, run);
  for (const s of [-1, 1]) { const b = box(L, t, sl + .04, m, 0, 0, 0, { tile }); b.position.set(0, h / 2, s * run / 2); b.rotation.x = s * a; G.add(b); }
  return G;
}
// four walls of one storey (w x d, h high, th thick) round x = 0, z = 0 (front face at z = d / 2), with window holes per
// face (harap +z, kanan +x, likod -z, kaliwa -x; [x, y, w, h, kind] in that face's coordinates seen from outside) and
// panes in them, door holes left open (o.pinto[face]); o.walang: faces to leave out; o.gable: gable-end height on the
// front and back. userData.panig[face] is each face's group (local x along it, its outside at z = 0).
function apatNaPader(o, L, po = {}) {
  const { w, d, h, th = .25, m, tile = 2 } = o, G = new THREE.Group();
  const faces = [['harap', 0, V(0, 0, d / 2), w], ['kanan', PI / 2, V(w / 2, 0, 0), d - 2 * th + .04], ['likod', PI, V(0, 0, -d / 2), w], ['kaliwa', -PI / 2, V(-w / 2, 0, 0), d - 2 * th + .04]];
  for (const [k, ry, at, len] of faces) {
    if (o.walang?.includes(k)) continue;
    const win = o[k] ?? [], doors = o.pinto?.[k] ?? [];
    const F = new THREE.Group(); F.rotation.y = ry; F.position.copy(at); G.add(F);
    F.add(pader(len, h, [...win, ...doors], th, m, tile, (k === 'harap' || k === 'likod') ? (o.gable ?? 0) : 0));
    if (po.salamin !== false) salaminan(F, win, th, po.pick ?? (() => L.pick()), po);
    (G.userData.panig ??= {})[k] = F;
  }
  return G;
}
// panes for window holes in a wall whose outside face is z = 0: a lit window or glass set back in the hole, bars
// (hati: [columns, rows]) and a sill
function salaminan(F, holes, th, pick, o = {}) {
  const fm = o.frameM ?? trimM(o.frame ?? '#f4efe4'), z = -th * (o.lalim ?? .55), [nc, nr] = o.hati ?? [2, 2];
  for (const [x, y, w, h, kind] of holes) {
    const p = mesh(paneGeo(w, h, kind), pick(), false, true); p.position.set(x, y, z); F.add(p);
    if (kind === 'bilog') { F.add(box(w, .05, .04, fm, x, y + h / 2, z + .025, { cast: false }), box(.05, h, .04, fm, x, y + h / 2, z + .025, { cast: false })); continue; }
    const bh = kind ? h - w / 2 : h;
    for (let i = 1; i < nc; i++) F.add(box(.05, (kind ? h - .05 : bh), .04, fm, x - w / 2 + i * w / nc, y + (kind ? h - .05 : bh) / 2, z + .025, { cast: false }));
    for (let j = 1; j < nr; j++) F.add(box(w, .05, .04, fm, x, y + j * bh / nr, z + .025, { cast: false }));
    if (o.pasamano !== false) F.add(box(w + .16, .07, th * .5 + .1, o.sillM ?? fm, x, y - .035, -th * .25 + .05));
  }
}
// a horizontal pole along a face (face-local x), broken where it would cross a doorway [x0, x1]
function riles(F, len, y, z, r, m, gaps = []) {
  let a = -len / 2; const segs = [];
  for (const [g0, g1] of [...gaps].sort((p, q) => p[0] - q[0])) { if (g0 > a) segs.push([a, g0]); a = Math.max(a, g1); }
  if (a < len / 2) segs.push([a, len / 2]);
  for (const [s0, s1] of segs) if (s1 - s0 > .05) F.add(rod(V(s0, y, z), V(s1, y, z), r, m, 8));
}
// a sign: lettering on a board, front +z, centred at (x, y, z); glow 0..1 lights it from within (at night)
function karatula(G, text, w, h, x, y, z, o = {}) {
  const tex = sulatTex(text, 1024, Math.max(48, Math.round(1024 * h / w)), o);
  const k = .06 + (o.ilaw ?? 0);
  const m = std(0xffffff, { map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: k, roughness: .7 });
  const s = box(w, h, o.kapal ?? .06, [o.gilidM ?? trimM(o.bg ?? '#f6efe0'), o.gilidM ?? trimM(o.bg ?? '#f6efe0'), trimM(o.bg ?? '#f6efe0'), trimM(o.bg ?? '#f6efe0'), m, trimM(o.bg ?? '#f6efe0')], x, y, z, { cast: false });
  s.geometry = new THREE.BoxGeometry(w, h, o.kapal ?? .06);      // plain UVs: the lettering spans the board
  G.add(s); s.userData.m = m; s.userData.k = k;
  return s;
}
// a unit pole between two points that can be moved every frame (a prop stick, a hose)
function setPole(o, a, b) { const d = b.clone().sub(a), len = d.length(); o.position.copy(a).addScaledVector(d, .5); o.scale.set(1, len, 1); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); }
// merge the plain meshes of a group (no moving parts) into one mesh per material, to save draw calls
function bake(G) {
  G.updateMatrixWorld(true);
  const inv = G.matrixWorld.clone().invert(), by = new Map(), drop = [];
  G.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || Array.isArray(o.material) || o.material.transparent || o.children.length || o.userData.keep) return;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!g.attributes.normal) g.computeVertexNormals();
    g.applyMatrix4(inv.clone().multiply(o.matrixWorld));
    const k = o.material.uuid + o.castShadow + o.receiveShadow;
    if (!by.has(k)) by.set(k, { m: o.material, c: o.castShadow, rc: o.receiveShadow, list: [] });
    by.get(k).list.push(g); drop.push(o);
  });
  for (const o of drop) o.parent.remove(o);
  for (const { m, c, rc, list } of by.values()) G.add(mesh(mergeGeometries(list, false), m, c, rc));
  return G;
}

// ---------- small shared pieces ----------
// bandila({ taas, lapad }): the Philippine flag on a white pole with a gold ball; userData.update(t) waves it
const bandilaTex = () => ctex('g-bandila', 512, 256, (g, w, h) => {
  g.fillStyle = '#1446a0'; g.fillRect(0, 0, w, h / 2); g.fillStyle = '#ce1126'; g.fillRect(0, h / 2, w, h / 2);
  g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(0, 0); g.lineTo(h * .866, h / 2); g.lineTo(0, h); g.closePath(); g.fill();
  const sx = h * .29, sy = h / 2; g.fillStyle = '#fcd116';
  for (let i = 0; i < 8; i++) { const a = i * PI / 4; g.beginPath(); g.moveTo(sx + Math.cos(a - .12) * 22, sy + Math.sin(a - .12) * 22); g.lineTo(sx + Math.cos(a) * 52, sy + Math.sin(a) * 52); g.lineTo(sx + Math.cos(a + .12) * 22, sy + Math.sin(a + .12) * 22); g.fill(); }
  g.beginPath(); g.arc(sx, sy, 22, 0, 7); g.fill();
  const star = (x, y, rr) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -PI / 2 + i * PI / 5, q = i % 2 ? rr * .42 : rr; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fill(); };
  star(20, 22, 13); star(20, h - 22, 13); star(h * .866 - 30, h / 2, 13);
});
export function bandila(o = {}) {
  const G = new THREE.Group(), H = o.taas ?? 8, fw = o.lapad ?? H * .2;
  G.add(rod(V(0, 0, 0), V(0, H, 0), .05, trimM('#f2f0ea'), 10));
  const ball = mesh(new THREE.SphereGeometry(.1, 12, 8), mat('gold', () => std(0xe0b84a, { metalness: .8, roughness: .3 }))); ball.position.y = H + .08; G.add(ball);
  const geo = new THREE.PlaneGeometry(fw, fw / 2, 16, 4); geo.translate(fw / 2, 0, 0);
  const base = Float32Array.from(geo.attributes.position.array);
  const flag = mesh(geo, mat('g-bandila', () => std(0xffffff, { map: bandilaTex(), side: THREE.DoubleSide, roughness: .8 })), true, false);
  flag.position.set(.05, H - fw / 4 - .1, 0); G.add(flag);
  G.userData.update = t => {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = base[i * 3]; p.setZ(i, Math.sin(x * 3.2 - t * 5) * .1 * x); p.setY(i, base[i * 3 + 1] - x * x * .02); }
    p.needsUpdate = true; geo.computeVertexNormals();
  };
  G.userData.update(0);
  return G;
}
// kampana({ laki }): a bronze bell hanging from a yoke; origin at the pivot. userData.ugoy(t, k) swings it (k 0..1)
export function kampana(o = {}) {
  const s = o.laki ?? .6, G = new THREE.Group(), B = new THREE.Group(); G.add(B);
  const pts = [[.001, 0], [.3, 0], [.4, -.08], [.44, -.3], [.5, -.62], [.62, -.86], [.7, -.95], [.66, -.98], [.56, -.9], [.38, -.62], [.34, -.3], [.25, -.1], [.001, -.08]].map(([x, y]) => new THREE.Vector2(x * s, y * s - .12 * s));
  B.add(mesh(new THREE.LatheGeometry(pts, 20), mat('g-tanso', () => std(0x9a7432, { metalness: .75, roughness: .35 }))));
  B.add(box(s * .9, s * .14, s * .2, kahoyM(0x4a2c18), 0, -.05 * s, 0));
  const cl = mesh(new THREE.SphereGeometry(s * .1, 10, 8), bakalM()); cl.position.y = -.86 * s; B.add(cl);
  B.add(rod(V(0, -.2 * s, 0), V(0, -.8 * s, 0), s * .025, bakalM(), 6));
  G.userData.ugoy = (t, k = 1) => { B.rotation.x = Math.sin(t * 3.1) * .55 * k; };
  return G;
}
// gasera(): a small tin kerosene lamp with a flame (sits on a table; origin at its foot). userData.ilaw: its light,
// userData.apoy(t) flickers it, userData.sindi(k) turns it down (0 off)
export function gasera(o = {}) {
  const G = new THREE.Group(), tin = mat('g-lata', () => std(0x8d8f8a, { metalness: .6, roughness: .4 }));
  const body = mesh(new THREE.CylinderGeometry(.05, .06, .11, 14), tin); body.position.y = .055; G.add(body);
  const neck = mesh(new THREE.CylinderGeometry(.012, .016, .05, 8), tin); neck.position.y = .135; G.add(neck);
  const flame = mesh(new THREE.ConeGeometry(.014, .05, 8), mat('g-apoy', () => std(0xffffff, { emissive: 0xffa030, emissiveIntensity: 4 })), false, false); flame.position.y = .19; G.add(flame);
  const glow = glowSprite(0xffa040, .55, .95); glow.position.y = .19; G.add(glow);
  const glow2 = glowSprite(0xfff0c0, .12, 1); glow2.position.y = .185; G.add(glow2);
  const lt = new THREE.PointLight(0xffa452, o.lakas ?? 2.6, 7, 1.6); lt.position.y = .3;
  if (o.anino !== false) { lt.castShadow = true; lt.shadow.mapSize.set(512, 512); lt.shadow.bias = -.002; lt.shadow.radius = 3; }
  G.add(lt);
  let on = 1; const base = lt.intensity;
  G.userData = { ilaw: lt, apoy: t => { const f = .88 + .08 * Math.sin(t * 17) + .05 * Math.sin(t * 29 + 1); lt.intensity = base * f * on; flame.scale.set(1, .9 + .2 * f, 1); glow.material.opacity = .95 * f * on; },
    sindi: k => { on = k; lt.intensity = base * k; flame.visible = k > .05; glow.material.opacity = .95 * k; glow2.material.opacity = k; } };
  return G;
}
// farol({ sindi, taas }): a black iron lamp post with a lantern on top (plazas, a church yard, an old street); sindi:
// lit (glowing glass and a halo; add your own PointLight at userData.lamp if it should light the ground)
export function farol(o = {}) { return poste2(!!o.sindi, o.taas ?? 3.6); }
function poste2(lit, h = 3.6) {
  const G = new THREE.Group(), iron = bakalM(0x1d2024);
  G.add(box(.3, .3, .3, iron, 0, .15, 0, { rounded: .04 }));
  G.add(rod(V(0, .3, 0), V(0, h, 0), .06, iron, 10));
  const glass = mat('g-parol-' + (lit ? 1 : 0), () => std(0xfff4d8, { emissive: 0xffc070, emissiveIntensity: lit ? 2.2 : .05, roughness: .4 }));
  G.add(box(.34, .42, .34, glass, 0, h + .25, 0));
  for (const [x, z] of [[-.17, -.17], [.17, -.17], [-.17, .17], [.17, .17]]) G.add(box(.04, .46, .04, iron, x, h + .25, z));
  const cap = mesh(new THREE.ConeGeometry(.3, .26, 4), iron); cap.rotation.y = PI / 4; cap.position.y = h + .6; G.add(cap);
  if (lit) { const gl = glowSprite(0xffc070, 1.8, .9); gl.position.y = h + .25; G.add(gl); }
  G.userData.lamp = V(0, h + .25, 0);
  return G;
}

// ====================================================================================================================
// BAHAY KUBO
// ====================================================================================================================
// kubo({ seed, oras, ilaw, w, d, sahig, bintana, pinto }): a nipa hut on bamboo stilts: woven sawali walls on a bamboo
// frame, a steep thatched roof, a small porch and a bamboo ladder at the door, windows propped open with a stick, the
// open space under the floor (silong) with a clay jar and firewood. ~4.4 m wide, the floor 1.3 m up, the roof's top ~6 m.
// userData: sahig (floor height), pinto (door hinge: rotation.y opens it inward), bintana[] (shutter hinges: rotation.x
// < 0 opens), buksanPinto(k), buksanBintana(k) (0 shut .. 1 propped open), sindi(k) (the light inside at night);
// spots: harapan (the ground in front of the ladder), hagdan { baba, taas } (the ladder's foot and top: lerp a card up
// it), balkonahe (the porch at the door), loob (inside the door), silong (under the floor), bintanaLoob (inside, at
// the front window).
export function kubo(o = {}) {
  const r = rng(o.seed ?? 1), L = ilawan(o, r, 0xffa64a);
  const w = o.w ?? 4.4, d = o.d ?? 3.6, F = o.sahig ?? 1.3, H = o.taasPader ?? 2.0;
  const front = -(o.bakuran ?? 2.2), back = front - d, zc = front - d / 2;
  const G = new THREE.Group();
  const kw = kawayanM(), saw = sawaliM(), slat = slatM(), paw = pawidM();
  const stone = mat('g-batong-tuntungan', () => std(0x8f897c, { roughness: 1 }));
  const dx = -w * .2, wx = w * .22;                                   // the door and the front window
  // stilts and the frame: the corner and wall-middle poles run up to the eaves
  for (const x of [-w / 2, 0, w / 2]) for (const z of [front, zc, back]) {
    const up = !(x === 0 && z === zc);
    G.add(rod(V(x, 0, z), V(x, up ? F + H : F, z), x === 0 || z === zc ? .065 : .08, kw, 10));
    G.add(box(.32, .08, .32, stone, x, .04, z, { rounded: .03 }));
  }
  for (const z of [front, zc, back]) G.add(rod(V(-w / 2 - .25, F - .17, z), V(w / 2 + .25, F - .17, z), .07, kw));
  for (const x of [-w / 2, w / 2]) G.add(rod(V(x, F - .06, front + .25), V(x, F - .06, back - .25), .055, kw));
  G.add(box(w + .16, .1, d + .16, slat, 0, F - .05, zc, { tile: 1 }));
  // walls: sawali on the frame, horizontal bamboo poles outside
  const face = (x, z, ry, len, holes) => { const Fg = new THREE.Group(); Fg.position.set(x, F, z); Fg.rotation.y = ry; G.add(Fg); Fg.add(pader(len, H, holes, .05, saw, .6)); return Fg; };
  const fW = face(0, front, 0, w, [[dx, .002, .8, 1.75], [wx, .8, 1.1, .75]]);
  const sW = face(w / 2, zc, PI / 2, d, [[-.15, .8, 1.1, .75]]);
  const bW = face(0, back, PI, w, [[.7, .8, 1.0, .7]]);
  const lW = face(-w / 2, zc, -PI / 2, d, []);
  const door = [[dx - .42, dx + .42]];
  for (const y of [.07, .78, 1.57]) riles(fW, w, y, .045, .038, kw, door);
  for (const [Fg, len] of [[sW, d], [bW, w], [lW, d]]) for (const y of [.07, .78, 1.57]) riles(Fg, len, y, .045, .038, kw);
  for (const [Fg, len] of [[fW, w], [sW, d], [bW, w], [lW, d]]) riles(Fg, len, H - .07, .05, .05, kw);
  for (const sx of [-1, 1]) fW.add(rod(V(dx + sx * .43, 0, .045), V(dx + sx * .43, 1.8, .045), .04, kw));
  fW.add(rod(V(dx - .5, 1.78, .045), V(dx + .5, 1.78, .045), .04, kw));
  // the door: a sawali leaf in a bamboo frame, hinged on its left, opening inward
  const pinto = new THREE.Group(); pinto.position.set(dx - .4, 0, -.025); fW.add(pinto);
  pinto.add(box(.78, 1.73, .035, saw, .39, .87, 0));
  for (const y of [.08, .87, 1.66]) pinto.add(rod(V(.02, y, .03), V(.76, y, .03), .025, kw, 6));
  // windows: a woven shutter hinged at the top outside, propped open with a stick
  const shutters = [];
  const tukod = (Fg, x, y, ww, hh) => {
    const hinge = new THREE.Group(); hinge.position.set(x, y + hh + .04, .075); Fg.add(hinge);
    hinge.add(box(ww + .14, hh + .1, .035, saw, 0, -(hh + .1) / 2, 0));
    for (const yy of [-.03, -(hh + .07)]) hinge.add(rod(V(-ww / 2 - .1, yy, .03), V(ww / 2 + .1, yy, .03), .025, kw, 6));
    for (const xx of [-ww / 2 - .06, ww / 2 + .06]) hinge.add(rod(V(xx, 0, .03), V(xx, -(hh + .1), .03), .025, kw, 6));
    const stick = mesh(new THREE.CylinderGeometry(.02, .02, 1, 6), kw); Fg.add(stick);
    const foot = V(x + ww * .3, y - .01, .07);
    const set = k => {
      const a = -k * 1.0; hinge.rotation.x = a;
      const tip = V(ww * .3, -(hh + .08), .02).applyAxisAngle(V(1, 0, 0), a).add(hinge.position);
      setPole(stick, foot, tip); stick.visible = k > .08;
    };
    shutters.push({ hinge, set });
  };
  tukod(fW, wx, .8, 1.1, .75); tukod(sW, -.15, .8, 1.1, .75); tukod(bW, .7, .8, 1.0, .7);
  // the porch at the door and the ladder down to the yard
  const pd = .95, pw = 1.7;
  G.add(box(pw, .1, pd, slat, dx, F - .05, front + pd / 2 + .02, { tile: 1 }));
  G.add(rod(V(dx - pw / 2 - .12, F - .16, front + pd), V(dx + pw / 2 + .12, F - .16, front + pd), .065, kw));
  for (const sx of [-1, 1]) {
    G.add(rod(V(dx + sx * pw / 2, 0, front + pd), V(dx + sx * pw / 2, F + .88, front + pd), .06, kw));
    G.add(box(.28, .07, .28, stone, dx + sx * pw / 2, .035, front + pd, { rounded: .03 }));
    for (const y of [.42, .84]) G.add(rod(V(dx + sx * pw / 2, F + y, front + .03), V(dx + sx * pw / 2, F + y, front + pd), .032, kw));
  }
  const lz0 = front + pd + .62, lz1 = front + pd - .02, slope = (lz1 - lz0) / F;
  for (const sx of [-1, 1]) G.add(rod(V(dx + sx * .25, 0, lz0), V(dx + sx * .25, F + .5, lz1 + .5 * slope), .045, kw));
  for (let i = 1; i < 5; i++) { const y = F * i / 5; G.add(rod(V(dx - .27, y, lz0 + y * slope), V(dx + .27, y, lz0 + y * slope), .03, kw, 6)); }
  // the thatched roof
  const ov = .6, ovF = 1.2, rh = o.taasBubong ?? 2.6;
  const roof = mesh(bubongGeo(w + 2 * ov, d + ov + ovF, rh, .26, 1), paw); roof.position.set(0, F + H + .07, zc + (ovF - ov) / 2); G.add(roof);
  { // the ragged fringe of thatch hanging under the eaves
    const rw = w + 2 * ov, rd = d + ov + ovF, y = F + H + .07 - .26, cz = zc + (ovF - ov) / 2;
    for (const [len, x, z, ry] of [[rw, 0, cz + rd / 2, 0], [rw, 0, cz - rd / 2, PI], [rd, rw / 2, cz, PI / 2], [rd, -rw / 2, cz, -PI / 2]]) {
      const g = new THREE.PlaneGeometry(len, .26); g.attributes.uv.array.forEach((v, i, a) => { if (i % 2 === 0) a[i] = v * len / 1.2; });
      const f = mesh(g, palawitM(), true, false); f.position.set(x, y - .12, z); f.rotation.y = ry; f.rotateX(-.12); f.translateZ(.012); G.add(f);
    }
  }
  const top = mesh(new THREE.ConeGeometry(.26, .5, 8), mat('g-pawid-tuktok', () => std(0x6b5030, { roughness: 1 }))); top.position.set(0, F + H + .07 + rh + .02, zc + (ovF - ov) / 2); G.add(top);
  // under the floor: a clay jar, a pile of firewood
  const banga = mesh(new THREE.LatheGeometry([[.001, 0], [.16, .02], [.24, .18], [.22, .36], [.12, .46], [.13, .52], [.001, .52]].map(([x, y]) => new THREE.Vector2(x, y)), 16), mat('g-palayok', () => std(0xa4573a, { roughness: .85 })));
  banga.position.set(w * .25, 0, zc + .3); G.add(banga);
  const kahoyP = mat('g-panggatong', () => std(0x7a5636, { roughness: 1 }));
  for (let i = 0; i < 7; i++) { const lg = mesh(new THREE.CylinderGeometry(.06, .06, 1.1, 7), kahoyP); lg.rotation.x = PI / 2; lg.position.set(-w * .3 + (i % 4) * .13 + (i >= 4 ? .065 : 0), .06 + (i >= 4 ? .11 : 0), zc - .3); G.add(lg); }
  // the light inside at night: a lamp whose light spills out of the door and the windows
  if (L.frac > .2) {
    const lt = new THREE.PointLight(0xffa452, 3.2, 8, 1.5); lt.position.set(.2, F + 1.5, zc - .2);
    if (o.anino !== false) { lt.castShadow = true; lt.shadow.mapSize.set(512, 512); lt.shadow.bias = -.003; lt.shadow.radius = 3; }
    G.add(lt); L.add(lt, 3.2);
  }
  const U = G.userData;
  U.sahig = F; U.pinto = pinto; U.bintana = shutters.map(s => s.hinge);
  U.buksanPinto = k => { pinto.rotation.y = k * 1.45; };
  U.buksanBintana = k => shutters.forEach(s => s.set(k));
  U.sindi = L.sindi;
  U.harapan = V(dx, 0, lz0 + .7); U.hagdan = { baba: V(dx, 0, lz0 + .15), taas: V(dx, F, front + .5) };
  U.balkonahe = V(dx, F, front + .5); U.loob = V(dx + .3, F, front - .9); U.silong = V(0, 0, zc); U.bintanaLoob = V(wx, F, front - .45);
  U.w = w; U.taas = F + H + rh;
  U.buksanBintana(o.bintana ?? 1); U.buksanPinto(o.pinto ?? 0);
  return G;
}

// kuboLoob({ oras, w, d, sindi }): inside a nipa hut: a floor of bamboo slats, sawali walls on three sides (the front
// open to the camera) under the thatch and its bamboo rafters, a window in the back wall propped open on the yard, a
// door in the right wall, a woven banig with pillows on the floor, a small altar shelf (a crucifix, a Santo Niño, a
// candle, a photo), a low table with a gas lamp (gasera), a bamboo bench, a clay water jar. Origin at the middle of the
// floor, the back wall at z = -d / 2. At 'gabi' the gas lamp lights the room (it casts shadows).
// userData: upuan (the bench seat), banig (the middle of the mat: a card sits or lies there), gasera (the lamp group:
// .userData.apoy(t), .sindi(k)), altar (stand here to pray), bintana (stand here to look out), pinto (door hinge in the
// right wall: rotation.y < 0 opens it inward), pintoLoob (inside the door), buksanBintana(k), sindi(k), apoy(t).
export function kuboLoob(o = {}) {
  const w = o.w ?? 4.4, d = o.d ?? 3.6, H = o.taas ?? 2.1, oras = o.oras ?? 'gabi', night = oras === 'gabi';
  const G = new THREE.Group();
  const kw = kawayanM(), saw = sawaliM(), paw = pawidM();
  G.add(box(w, .1, d, slatM(), 0, -.05, 0, { tile: 1 }));
  G.add(box(w + 2, .02, d + 2, loobM(), 0, -.25, 0));                 // the dark under the slats
  G.add(box(w + .3, .14, .14, kw, 0, -.12, d / 2 + .02), box(w + 6, .02, 6, mat('g-lupa-gabi', () => std(0x3a3428, { map: T.lupa(), roughness: 1 })), 0, -1.3, d / 2 + 2));   // the front beam, the ground below
  const face = (x, z, ry, len, holes) => { const Fg = new THREE.Group(); Fg.position.set(x, 0, z); Fg.rotation.y = ry; G.add(Fg); Fg.add(pader(len, H, holes, .05, saw, .6)); return Fg; };
  const bx = .7;
  const bW = face(0, -d / 2 + .05, 0, w, [[bx, .8, 1.15, .78]]);
  const lW = face(-w / 2 + .05, 0, PI / 2, d, []);
  const rW = face(w / 2 - .05, 0, -PI / 2, d, [[.35, .002, .8, 1.78]]);
  for (const [Fg, len, gaps] of [[bW, w, []], [lW, d, []], [rW, d, [[-.07, .77]]]]) {
    for (const y of [.07, H - .07]) riles(Fg, len, y, .03, .045, kw, y < 1 ? gaps : []);
    riles(Fg, len, 1.6, .03, .035, kw, gaps);
  }
  for (const [x, z] of [[-w / 2 + .08, -d / 2 + .08], [w / 2 - .08, -d / 2 + .08], [-w / 2 + .08, d / 2 - .08], [w / 2 - .08, d / 2 - .08], [0, -d / 2 + .08]]) G.add(rod(V(x, 0, z), V(x, H + .1, z), .07, kw, 10));
  // the outside through the window
  const sky = { araw: 0xbfe0f6, hapon: 0xf0a070, gabi: 0x1a2550, madaling: 0xf2b890 }[oras] ?? 0xbfe0f6;
  const view = ctex('g-tanaw-' + oras, 256, 128, (g, W, Hh) => {
    const gr = g.createLinearGradient(0, 0, 0, Hh); gr.addColorStop(0, '#' + new THREE.Color(sky).getHexString()); gr.addColorStop(1, night ? '#2a3560' : '#fff2d6'); g.fillStyle = gr; g.fillRect(0, 0, W, Hh);
    g.fillStyle = night ? '#0e1426' : '#3f6e3a'; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(i * 32 + 10, Hh * .78, 22 + (i % 3) * 8, 0, 7); g.fill(); }
    g.fillRect(0, Hh * .8, W, Hh * .2);
    if (night) { g.fillStyle = '#f4f0d8'; g.beginPath(); g.arc(W * .7, Hh * .25, 9, 0, 7); g.fill(); }
  });
  const out = mesh(new THREE.PlaneGeometry(4, 2), new THREE.MeshBasicMaterial({ map: view, fog: false }), false, false);
  out.position.set(bx, 1.2, -d / 2 - 1.6); out.userData.noInk = true; G.add(out);
  // the shutter outside, propped open
  const hinge = new THREE.Group(); hinge.position.set(bx, .8 + .78 + .04, .075); bW.add(hinge);
  hinge.add(box(1.29, .88, .035, saw, 0, -.44, 0));
  const stick = mesh(new THREE.CylinderGeometry(.02, .02, 1, 6), kw); bW.add(stick);
  // bW is turned to face +z (into the room) so "outside" is its -z: the shutter swings out toward -z
  hinge.position.z = -.09;
  const setWin = k => { const a = k * 1.0; hinge.rotation.x = a; setPole(stick, V(bx + .35, .79, -.09), V(.35, -.86, -.02).applyAxisAngle(V(1, 0, 0), a).add(hinge.position)); stick.visible = k > .08; };
  // the roof inside: the back and side slopes of thatch on bamboo rafters (the front one left off for the camera)
  const rh = 1.7, rx = .4, ex = w / 2 + .15, ez = d / 2 + .15;
  const P = [-ex, H, -ez, ex, H, -ez, rx, H + rh, 0, -ex, H, -ez, rx, H + rh, 0, -rx, H + rh, 0, -ex, H, ez, -ex, H, -ez, -rx, H + rh, 0, ex, H, -ez, ex, H, ez, rx, H + rh, 0];
  const sl = Math.hypot(ez, rh), Uv = [-ex, 0, ex, 0, rx, sl, -ex, 0, rx, sl, -rx, sl, -ez, 0, ez, 0, 0, sl, -ez, 0, ez, 0, 0, sl];
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(Uv, 2)); rg.computeVertexNormals();
  G.add(mesh(rg, mat('g-pawid-loob', () => std(0xc9b48c, { map: pawidTex(), roughness: 1, side: THREE.DoubleSide }))));
  G.add(rod(V(-rx - .2, H + rh - .05, 0), V(rx + .2, H + rh - .05, 0), .06, kw));
  for (let i = 0; i <= 6; i++) { const x = -ex + i * 2 * ex / 6; G.add(rod(V(x, H - .02, -ez + .05), V(x * rx / ex, H + rh - .08, 0), .04, kw, 6)); }
  for (const sx of [-1, 1]) for (let i = 1; i < 4; i++) { const z = -ez + i * 2 * ez / 4; G.add(rod(V(sx * (ex - .05), H - .02, z), V(sx * rx, H + rh - .08, 0), .04, kw, 6)); }
  for (const [x0, z0, x1, z1] of [[-ex, -d / 2 + .1, ex, -d / 2 + .1], [-w / 2 + .1, -ez, -w / 2 + .1, ez], [w / 2 - .1, -ez, w / 2 - .1, ez]]) G.add(rod(V(x0, H, z0), V(x1, H, z1), .06, kw));
  // the door in the right wall
  const pinto = new THREE.Group(); pinto.position.set(-.05, 0, -.025); rW.add(pinto);
  pinto.add(box(.78, 1.75, .035, saw, .39, .88, 0));
  // a banig with two pillows and a folded blanket
  const bn = mesh(new THREE.BoxGeometry(1.9, .015, 1.25), mat('g-banig', () => std(0xffffff, { map: banigTex(), roughness: .9 })), false, true); bn.position.set(-.35, .008, .55); G.add(bn);
  for (const x of [-.95, -.45]) G.add(box(.42, .1, .26, mat('unan', () => std(0xfaf8f2, { roughness: .95 })), x, .065, .1, { rounded: .045 }));
  G.add(box(.5, .08, .36, mat('kumot-g', () => std(0xffffff, { map: T.tela('#7fa7d9', 'bulaklak'), roughness: .95 })), .3, .05, .2, { rounded: .03 }));
  // the altar shelf on the left wall: a crucifix above, a Santo Niño, a candle, a photo
  const al = new THREE.Group(); al.position.set(-.75, 0, -d / 2 + .1); G.add(al);
  const wood = kahoyM(0x6b4528);
  al.add(box(.7, .04, .26, wood, 0, 1.35, .13), box(.05, .14, .2, wood, -.25, 1.27, .1), box(.05, .14, .2, wood, .25, 1.27, .1));
  al.add(box(.05, .42, .03, wood, 0, 1.78, .03), box(.26, .05, .03, wood, 0, 1.86, .03));
  const fig = mat('balat-santo', () => std(0xe8c39a)); al.add(box(.03, .17, .02, fig, 0, 1.82, .055), box(.18, .025, .02, fig, 0, 1.86, .055));
  const robe = mesh(new THREE.ConeGeometry(.06, .22, 12), mat('robe', () => std(0xb3261e, { roughness: .6 }))); robe.position.set(-.12, 1.48, .14); al.add(robe);
  const hd = mesh(new THREE.SphereGeometry(.03, 10, 8), fig); hd.position.set(-.12, 1.61, .14); al.add(hd);
  const crown = mesh(new THREE.CylinderGeometry(.026, .02, .035, 8), mat('gold', () => std(0xe0b84a, { metalness: .8, roughness: .3 }))); crown.position.set(-.12, 1.645, .14); al.add(crown);
  const cand = mesh(new THREE.CylinderGeometry(.018, .018, .12, 8), mat('kandila', () => std(0xf6f0e0))); cand.position.set(.13, 1.43, .14); al.add(cand);
  const cf = glowSprite(0xffb050, .2, night ? 1 : .6); cf.position.set(.13, 1.52, .14); al.add(cf);
  const photo = mesh(new THREE.PlaneGeometry(.13, .17), mat('g-larawan-luma', () => std(0xffffff, { map: ctex('g-larawan-luma', 64, 84, (g, W, Hh) => { g.fillStyle = '#3a2416'; g.fillRect(0, 0, W, Hh); g.fillStyle = '#d8c39a'; g.fillRect(6, 6, W - 12, Hh - 12); g.fillStyle = '#7a6040'; g.beginPath(); g.arc(W / 2, 34, 12, 0, 7); g.fill(); g.fillRect(W / 2 - 16, 48, 32, 30); }) })), false);
  photo.position.set(.3, 1.45, .07); photo.rotation.x = -.15; al.add(photo);
  // a low table with the gas lamp
  const tbl = new THREE.Group(); tbl.position.set(.95, 0, .75); G.add(tbl);
  tbl.add(box(.7, .04, .5, wood, 0, .34, 0)); for (const [x, z] of [[-.3, -.2], [.3, -.2], [-.3, .2], [.3, .2]]) tbl.add(rod(V(x, 0, z), V(x, .33, z), .025, kw, 6));
  const lamp = gasera({ lakas: night ? 2.8 : 0 }); lamp.position.set(.12, .36, 0); tbl.add(lamp);
  if (!night) lamp.userData.sindi(.25);
  const tasa = mesh(new THREE.CylinderGeometry(.04, .035, .07, 12), mat('g-tasa', () => std(0xf2efe6, { roughness: .4 }))); tasa.position.set(-.15, .395, .05); tbl.add(tasa);
  // a bamboo bench on the back wall, a water jar in the corner
  const bench = new THREE.Group(); bench.position.set(-w / 2 + .42, 0, -.1); bench.rotation.y = PI / 2; G.add(bench);
  for (let i = 0; i < 6; i++) bench.add(rod(V(-.65, .42, -.15 + i * .06), V(.65, .42, -.15 + i * .06), .03, kw, 6));
  for (const x of [-.55, .55]) for (const z of [-.15, .15]) bench.add(rod(V(x, 0, z), V(x, .4, z), .035, kw, 6));
  const banga = mesh(new THREE.LatheGeometry([[.001, 0], [.13, .02], [.2, .15], [.18, .3], [.1, .38], [.11, .43], [.001, .43]].map(([x, y]) => new THREE.Vector2(x, y)), 16), mat('g-palayok', () => std(0xa4573a, { roughness: .85 })));
  banga.position.set(w / 2 - .4, 0, -d / 2 + .4); G.add(banga);
  // light: at night the lamp; by day a soft fill from the open front and the window
  const fill = new THREE.PointLight(night ? 0x6a7ab8 : 0xfff0d8, night ? .6 : 3.2, 9, 1.2); fill.position.set(0, 1.9, d / 2 + .6); G.add(fill);
  if (!night) { const sun = new THREE.PointLight(0xffe2b0, 1.6, 5, 1.5); sun.position.set(bx, 1.3, -d / 2 + .5); G.add(sun); }
  const U = G.userData;
  U.upuan = V(-w / 2 + .42, .44, -.1); U.banig = V(-.35, 0, .55); U.gasera = lamp; U.altar = V(-.75, 0, -d / 2 + .75);
  U.bintana = V(bx, 0, -d / 2 + .55); U.pinto = pinto; U.pintoLoob = V(w / 2 - .6, 0, .3); U.gitna = V(0, 0, 0);
  U.buksanBintana = setWin; U.w = w; U.d = d; U.h = H;
  U.sindi = k => { lamp.userData.sindi(k); cf.material.opacity = k; };
  U.apoy = t => { lamp.userData.apoy(t); cf.material.opacity = (.85 + .15 * Math.sin(t * 13)) * (night ? 1 : .6); };
  setWin(o.bintana ?? 1);
  if (o.sindi === false) U.sindi(0);
  return G;
}

// ====================================================================================================================
// BAHAY NA BATO
// ====================================================================================================================
const balusterGeo = (h) => { const g = new THREE.LatheGeometry([[.001, 0], [.032, 0], [.032, .05], [.018, .1], [.036, h * .45], [.018, h * .78], [.03, h - .05], [.03, h], [.001, h]].map(([x, y]) => new THREE.Vector2(x, y)), 8); g.userData.keep = true; return g; };
// bahayNaBato({ seed, oras, ilaw, w, d, bato, kahoy, tabing, kulay, pintoX, bukas, ventanilla }): a two-storey house of
// the Spanish era. Ground floor of thick stone (bato: its colour) with a big arched double door (the zaguan) under a capiz
// fanlight, barred windows and an iron lantern; the wooden upper floor (tabing: its boards' colour, or kulay: painted)
// overhangs the street on carved brackets, with sliding capiz windows across the whole front, ventanillas (low panels
// behind wooden balusters) under them, and a hipped roof of clay tiles. ~12 m wide, 10 m deep, ~10.4 m to the ridge.
// The stone front is the lot front (z = 0); the upper floor overhangs to z = +.7.
// userData: pinto [L, R] (door leaves) + buksanPinto(k), capiz[] (the sliding panels) + buksan(k) (slides the front
// windows open, 0..1), ventanilla(k), sindi(k) (window lights); spots: harapan (the street at the door), loob (inside
// the zaguan), sahig2 (the upper floor's height), bintana[] ({ pos: where someone upstairs stands to look out of that
// window (set p.maxTilt = 0), center: the window's middle }).
export function bahayNaBato(o = {}) {
  const r = rng(o.seed ?? 2), L = ilawan(o, r, 0xffb45e);
  const W = o.w ?? 12, D = o.d ?? 10, h1 = 3.8, h2 = 3.4, ov = .7, th1 = .5, up0 = h1 + .22;
  const G = new THREE.Group();
  const stone = batoM(o.bato ?? '#c9b48c'), wood = kahoyM(o.kahoy ?? 0x5e3a22), dark = kahoyM(0x3a2414);
  const upperM = o.kulay ? pinturaMat(o.kulay) : tabingM(o.tabing ?? '#6b4126');
  // capiz: a lit material of this house's own (sindi dims it) and the day one
  const capizK = 1.45;
  const capizLit = std(0xffffff, { map: capizTex(), emissive: 0xffc27a, emissiveMap: capizTex(true), emissiveIntensity: capizK, roughness: .6 });
  const capizDay = mat('g-capiz-araw', () => std(0xffffff, { map: capizTex(), emissive: 0xfff2dc, emissiveMap: capizTex(true), emissiveIntensity: .12, roughness: .6 }));
  L.add(capizLit, capizK);
  const capizPick = (p = L.frac) => r() < p ? capizLit : capizDay;
  // ---- ground floor: thick stone, the zaguan door, barred windows
  const dx = o.pintoX ?? -W * .2;
  const gW = [[W * .08, 1.3, 1.0, 1.35], [W * .32, 1.3, 1.0, 1.35]], sW = [[-D * .25, 1.3, 1.0, 1.35], [D * .25, 1.3, 1.0, 1.35]];
  const base = apatNaPader({ w: W, d: D, h: h1, th: th1, m: stone, tile: 2, harap: gW, kanan: sW, kaliwa: sW, likod: [], pinto: { harap: [[dx, .002, 2.4, 3.3, true]] } }, L, { pick: () => L.pick(L.frac * .5), hati: [1, 1], pasamano: false });
  base.position.z = -D / 2; G.add(base);
  for (const [k, list] of [['harap', gW], ['kanan', sW], ['kaliwa', sW]]) {
    const F = base.userData.panig[k];
    for (const [x, y, w, h] of list) {
      for (let i = 1; i < 6; i++) F.add(rod(V(x - w / 2 + i * w / 6, y, -.14), V(x - w / 2 + i * w / 6, y + h, -.14), .022, bakalM(), 6));
      F.add(box(w + .34, .12, .2, stone, x, y - .06, .03), box(w + .34, .14, .2, stone, x, y + h + .07, .03));
    }
  }
  G.add(box(W + .14, .5, .1, stone, 0, .25, .02));                                  // the plinth
  G.add(box(W - 1, .02, D - 1, mat('g-sahig-bato', () => std(0x8a8072, { map: batoTex('#9a9080'), roughness: .9 })), 0, .01, -D / 2));
  for (let i = 0; i < 6; i++) G.add(box(1.4, .18 * (i + 1), .3, stone, -W / 2 + 1.6, .09 * (i + 1), -D + 1.4 + (5 - i) * .3));   // the grand stair, far inside
  // the door: two heavy leaves hinged at the jambs, a capiz fanlight in the arch over them
  const lw = 1.2, lh = 2.1, pinto = [];
  for (const sx of [-1, 1]) {
    const hg = new THREE.Group(); hg.position.set(dx + sx * lw, 0, -th1 * .5); G.add(hg);
    const cx = -sx * lw / 2;
    hg.add(box(lw - .03, lh, .09, wood, cx, lh / 2, 0));
    for (const yy of [.55, 1.5]) hg.add(box(lw * .64, .66, .05, dark, cx, yy, .06));
    const kn = mesh(new THREE.TorusGeometry(.07, .016, 6, 16), mat('gold', () => std(0xe0b84a, { metalness: .8, roughness: .3 }))); kn.position.set(-sx * (lw - .22), 1.22, .1); hg.add(kn);
    pinto.push(hg);
  }
  const fan = mesh(new THREE.CircleGeometry(lw, 24, 0, PI), capizPick(L.frac * .6), false); fan.position.set(dx, lh, -th1 * .5); G.add(fan);
  for (let i = 1; i < 6; i++) { const a = i * PI / 6, bar = box(.05, lw, .04, dark, dx + Math.cos(a) * lw / 2, lh + Math.sin(a) * lw / 2, -th1 * .5 + .03, { cast: false }); bar.rotation.z = a - PI / 2; G.add(bar); }
  G.add(box(2 * lw + .02, .1, .12, dark, dx, lh + .03, -th1 * .5));
  G.add(box(2.7, .16, .5, stone, dx, .08, .2));                                     // the step
  // an iron lantern on a bracket beside the door
  const night = L.frac > 0;
  const far = new THREE.Group(); far.position.set(dx + 1.8, 2.75, 0); G.add(far);
  far.add(box(.05, .05, .4, bakalM(), 0, .26, .2), box(.03, .26, .03, bakalM(), 0, .14, .38));
  const fg = mat('g-parol-' + (night ? 1 : 0), () => std(0xfff4d8, { emissive: 0xffc070, emissiveIntensity: night ? 2.2 : .05, roughness: .4 }));
  far.add(box(.24, .32, .24, fg, 0, -.1, .38));
  const fc = mesh(new THREE.ConeGeometry(.22, .18, 4), bakalM()); fc.rotation.y = PI / 4; fc.position.set(0, .15, .38); far.add(fc);
  if (night) { const gl = glowSprite(0xffc070, 1.4, .9); gl.position.set(0, -.1, .4); far.add(gl); L.add(gl, .9); const pl = new THREE.PointLight(0xffb060, 3, 7, 1.6); pl.position.set(0, -.2, .7); far.add(pl); L.add(pl, 3); }
  // ---- the upper floor, overhanging the street on brackets
  const U = new THREE.Group(); U.position.y = up0; G.add(U);
  U.add(box(W + .3, .34, D + ov + .15, dark, 0, -.17, (ov - D) / 2 + .07));
  const n = Math.max(2, Math.round((W - .6) / 2.3)), sp = (W - .6) / n, ww = sp - .55, wy = .92, wh = 1.85, vy = .2, vh = .52;
  const bays = Array.from({ length: n }, (_, i) => -W / 2 + .3 + (i + .5) * sp);
  const bs = new THREE.Shape(); bs.moveTo(0, -1.0); bs.lineTo(0, -.34); bs.lineTo(ov + .08, -.34); bs.lineTo(ov + .08, -.5); bs.quadraticCurveTo(ov * .3, -.52, 0, -1.0);
  const bg = new THREE.ExtrudeGeometry(bs, { depth: .16, bevelEnabled: false, curveSegments: 6 }); bg.translate(0, 0, -.08);
  for (let i = 0; i <= n; i++) { const b = mesh(bg, dark); b.rotation.y = -PI / 2; b.position.set(-W / 2 + .3 + i * sp, 0, 0); U.add(b); }
  const sideUp = [[-(D + ov) * .25, wy, 1.4, wh], [(D + ov) * .25, wy, 1.4, wh]];
  const up = apatNaPader({ w: W, d: D + ov, h: h2, th: .15, m: upperM, tile: 1, walang: ['harap'], kanan: sideUp, kaliwa: sideUp, likod: [] }, L, { pick: () => capizPick(), hati: [1, 1], frameM: dark, sillM: dark });
  up.position.set(0, 0, (ov - D) / 2); U.add(up);
  const Fr = new THREE.Group(); Fr.position.z = ov; U.add(Fr);
  Fr.add(pader(W, h2, bays.flatMap(bx => [[bx, wy, ww, wh], [bx, vy, ww, vh]]), .15, upperM, 1));
  for (const x of [-W / 2 + .3, ...bays.map(b => b + sp / 2)]) Fr.add(box(.16, h2, .06, dark, x, h2 / 2, .03));   // posts between the bays
  for (const y of [wy - .05, wy + wh + .05, vy - .04, vy + vh + .04]) Fr.add(box(W + .1, .08, .14, dark, 0, y, .06));   // the rails
  // behind the front: a shallow room, its back wall lit or dark per window
  const cav = 1.5, lit = bays.map(() => r() < L.frac);
  bays.forEach((bx, i) => { const bk = mesh(new THREE.PlaneGeometry(sp + .02, h2), lit[i] ? L.lit() : mat('g-loob-mainit', () => std(0x5a3c28, { roughness: 1 })), false); bk.position.set(bx, h2 / 2, ov - .15 - cav); U.add(bk); });
  U.add(box(W - .3, .04, cav, tablaM('#6e4426'), 0, .02, ov - .15 - cav / 2), box(W - .3, .04, cav, loobM(), 0, h2 - .02, ov - .15 - cav / 2));
  // the sliding capiz panels (two per window, on two tracks in front of the wall) and the ventanillas
  const capiz = [], slide = [], vent = [], bal = balusterGeo(vh);
  bays.forEach((bx, i) => {
    const m = lit[i] ? capizLit : capizDay;
    for (const s of [-1, 1]) {
      const pg = new THREE.Group(); const x0 = bx + s * ww / 4; pg.position.set(x0, wy + wh / 2, ov + (s < 0 ? .085 : .04)); U.add(pg);
      pg.add(mesh(new THREE.BoxGeometry(ww / 2 + .05, wh + .08, .035), [dark, dark, dark, dark, m, m]));
      capiz.push(pg); slide.push([pg, x0, s]);
      const vp = box(ww / 2, vh, .03, wood, bx + s * ww / 4, vy + vh / 2, ov - .1); U.add(vp); vent.push([vp, bx + s * ww / 4, s]);
    }
    for (let k = 1; k < 8; k++) { const b = mesh(bal, dark); b.position.set(bx - ww / 2 + k * ww / 8, vy, ov - .04); U.add(b); }
  });
  // the roof
  U.add(box(W + .3, .22, D + ov + .3, dark, 0, h2 + .11, (ov - D) / 2));
  const roof = mesh(bubongGeo(W + 1.4, D + ov + 1.4, 2.9, .16, 1), tisaM()); roof.position.set(0, h2 + .22 + .16, (ov - D) / 2); U.add(roof);
  const UD = G.userData;
  UD.pinto = pinto; UD.capiz = capiz;
  UD.buksanPinto = k => { pinto[0].rotation.y = 1.35 * k; pinto[1].rotation.y = -1.35 * k; };
  UD.buksan = k => slide.forEach(([pg, x0, s]) => { pg.position.x = x0 + s * k * (ww / 2 + .02); });
  UD.ventanilla = k => vent.forEach(([p, x0, s]) => { p.position.x = x0 + s * k * Math.min(ww / 2, .5); });
  UD.sindi = L.sindi;
  UD.harapan = V(dx, 0, 1.4); UD.loob = V(dx, 0, -2); UD.sahig2 = up0;
  UD.bintana = bays.map(bx => ({ pos: V(bx, up0, ov - .75), center: V(bx, up0 + wy + wh / 2, ov) }));
  UD.w = W; UD.taas = up0 + h2 + .38 + 2.9;
  UD.buksan(o.bukas ?? 0); UD.ventanilla(o.ventanilla ?? 0);
  return G;
}

// kalyeBato({ haba, lapad }): a cobbled street along X for old towns (centred on z = 0) with stone gutters and narrow
// sidewalks of slabs to ±(lapad / 2 + 1.2)
const batoKalyeTex = () => ctex('g-cobble', 512, 512, (g, w, h) => {
  const r = rng(101); g.fillStyle = '#5c5248'; g.fillRect(0, 0, w, h);
  for (let j = 0; j < 12; j++) for (let i = 0; i < 9; i++) {
    const x = i * w / 9 + (j % 2) * w / 18 + (r() - .5) * 6, y = j * h / 12 + (r() - .5) * 4, k = .8 + r() * .3;
    g.fillStyle = tono('#9a8c78', k); g.beginPath(); g.ellipse(x, y + h / 24, w / 20, h / 28, (r() - .5) * .3, 0, 7); g.fill();
    if (x > w - w / 18) { g.beginPath(); g.ellipse(x - w, y + h / 24, w / 20, h / 28, 0, 0, 7); g.fill(); }
  }
  butil(g, w, h, 6000, r, .1);
});
export function kalyeBato(o = {}) {
  const Lh = o.haba ?? 60, Wd = o.lapad ?? 7, G = new THREE.Group();
  const g = new THREE.PlaneGeometry(Lh, Wd); g.attributes.uv.array.forEach((v, i, a) => { a[i] = v * (i % 2 ? Wd : Lh) / 2.5; });
  const road = mesh(g, mat('g-cobble', () => std(0xffffff, { map: batoKalyeTex(), roughness: .85 })), false, true); road.rotation.x = -PI / 2; road.position.y = .01; G.add(road);
  for (const s of [-1, 1]) {
    G.add(box(Lh, .12, 1.2, baldosaM('#a89c88'), 0, .06, s * (Wd / 2 + .6), { tile: 2 }));
    G.add(box(Lh, .14, .16, batoM('#8f8576'), 0, .07, s * (Wd / 2 + .02)));
  }
  G.userData = { haba: Lh, lapad: Wd, bangketa: Wd / 2 + .6 };
  return G;
}

// ====================================================================================================================
// THE UPSTAIRS SALA
// ====================================================================================================================
const plateraTex = () => ctex('g-platera', 256, 384, (g, w, h) => {      // plates and glasses behind a cabinet's glass (UV 0..1)
  g.fillStyle = '#2a1a10'; g.fillRect(0, 0, w, h);
  for (let s = 0; s < 4; s++) {
    const y = 20 + s * 92; g.fillStyle = '#4a2e1a'; g.fillRect(0, y + 78, w, 8);
    for (let i = 0; i < 5; i++) { const x = 28 + i * 50; if (s % 2) { g.fillStyle = '#eef0f2'; g.beginPath(); g.arc(x, y + 44, 30, 0, 7); g.fill(); g.strokeStyle = '#3a6ab0'; g.lineWidth = 4; g.beginPath(); g.arc(x, y + 44, 24, 0, 7); g.stroke(); } else { g.fillStyle = 'rgba(200,225,235,.8)'; g.fillRect(x - 12, y + 30, 24, 46); g.fillStyle = '#e8d5a0'; g.fillRect(x - 12, y + 60, 24, 16); } }
  }
  g.fillStyle = 'rgba(255,255,255,.14)'; g.beginPath(); g.moveTo(0, h); g.lineTo(w * .35, h); g.lineTo(w, h * .3); g.lineTo(w, 0); g.lineTo(w * .7, 0); g.fill();
});
const caladoTex = () => ctex('g-calado', 512, 192, (g, w, h) => {        // a fretwork panel over a doorway (alpha cut-out)
  g.fillStyle = '#4a2c18'; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 8; i++) { const cx = 32 + i * 64; g.beginPath(); g.ellipse(cx, h / 2, 20, 52, 0, 0, 7); g.fill(); g.beginPath(); g.arc(cx + 32, 36, 12, 0, 7); g.fill(); g.beginPath(); g.arc(cx + 32, h - 36, 12, 0, 7); g.fill(); }
  g.globalCompositeOperation = 'source-over'; g.fillStyle = '#4a2c18'; for (let i = 0; i < 8; i++) g.fillRect(28 + i * 64, 0, 8, h);
  g.strokeStyle = '#4a2c18'; g.lineWidth = 16; g.strokeRect(0, 0, w, h);
});
const larawanTex = (kind) => ctex('g-larawan-' + kind, 128, 160, (g, w, h) => {   // an old portrait, or a holy picture
  if (kind === 'santo') {
    const gr = g.createRadialGradient(w / 2, 50, 4, w / 2, 60, 110); gr.addColorStop(0, '#f6d98a'); gr.addColorStop(1, '#5a3a1c'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#f2e2b0'; g.beginPath(); g.arc(w / 2, 48, 26, 0, 7); g.fill();
    g.fillStyle = '#d9a37a'; g.beginPath(); g.arc(w / 2, 50, 15, 0, 7); g.fill();
    g.fillStyle = '#7a1f1f'; g.beginPath(); g.moveTo(w / 2 - 34, h); g.lineTo(w / 2 - 22, 70); g.lineTo(w / 2 + 22, 70); g.lineTo(w / 2 + 34, h); g.fill();
    g.fillStyle = '#2f4f8f'; g.beginPath(); g.moveTo(w / 2 - 34, h); g.lineTo(w / 2 - 26, 80); g.lineTo(w / 2 - 12, 92); g.lineTo(w / 2 - 14, h); g.fill();
    g.fillStyle = '#e8283a'; g.beginPath(); g.arc(w / 2, 100, 7, 0, 7); g.fill();
  } else {
    g.fillStyle = '#cdb489'; g.fillRect(0, 0, w, h); g.fillStyle = '#6e5232'; g.beginPath(); g.ellipse(w / 2, 66, 22, 27, 0, 0, 7); g.fill();
    g.fillStyle = '#3a2a1a'; g.beginPath(); g.ellipse(w / 2, 50, 24, 16, 0, PI, 0); g.fill(); g.fillStyle = '#4a3626'; g.fillRect(w / 2 - 34, 100, 68, 60);
  }
  g.strokeStyle = 'rgba(40,25,10,.5)'; g.lineWidth = 10; g.strokeRect(0, 0, w, h);
});
// lumangUpuan({ haba }): an old sala chair (haba .7) or sofa (1.8) of dark wood with woven cane seat and back, front +z.
// userData.upuan: the seat (or seats[] for a sofa: left, middle, right)
export function lumangUpuan(o = {}) {
  const Lh = o.haba ?? .7, G = new THREE.Group(), wood = kahoyM(0x3e2414), cane = mat('g-solihiya', () => std(0xffffff, { map: solihiyaTex(), roughness: .8 }));
  G.add(box(Lh, .08, .56, wood, 0, .42, 0), box(Lh - .1, .02, .48, cane, 0, .465, .01, { tile: .3 }));
  const nb = Lh > 1.2 ? 3 : 1, bw = (Lh - .1) / nb;
  for (let i = 0; i <= nb; i++) G.add(box(.06, .62, .06, wood, -Lh / 2 + .05 + i * bw, .76, -.25));
  for (let i = 0; i < nb; i++) { const p = box(bw - .08, .4, .02, cane, -Lh / 2 + .05 + (i + .5) * bw, .74, -.25, { tile: .3 }); p.rotation.x = -.08; G.add(p); }
  G.add(box(Lh + .04, .08, .08, wood, 0, 1.06, -.26, { rounded: .03 }));
  const crest = mesh(new THREE.TorusGeometry(.16, .035, 6, 14, PI), wood); crest.position.set(0, 1.08, -.26); G.add(crest);
  for (const sx of [-1, 1]) {
    G.add(box(.07, .05, .52, wood, sx * (Lh / 2 - .03), .68, .0, { rounded: .02 }));
    G.add(rod(V(sx * (Lh / 2 - .04), .42, .22), V(sx * (Lh / 2 - .04), .68, .2), .025, wood, 8));
    for (const z of [-.24, .23]) G.add(rod(V(sx * (Lh / 2 - .05), 0, z + Math.sign(z) * .02), V(sx * (Lh / 2 - .05), .42, z), .028, wood, 8));
  }
  G.userData.upuan = V(0, .47, .03);
  if (nb > 1) G.userData.seats = [-1, 0, 1].map(i => V(i * bw, .47, .03));
  return G;
}
// lumangSala({ oras, w, d, h, bukas }): the upstairs sala of a bahay na bato. Wide old floor boards, wooden walls and a
// beamed ceiling; along the back wall three sliding capiz windows glowing with the light outside (bukas: how far they
// are slid open, default .3) with ventanillas behind balusters under them and soft beams of light at 'araw' / 'hapon';
// a sala set (a sofa with its back to the windows, two chairs, a table with a doily); an altar table on the left wall
// (a crucifix, a Santo Niño, the Virgin, two candles, an old photo, flowers, a holy picture and two portraits above);
// a glass cabinet of plates and a doorway with a fretwork panel on the right wall; a chandelier (lit at 'gabi').
// Origin at the middle of the floor, the front open to the camera, the back wall at z = -d / 2.
// userData: upuan[] (sofa left, middle, right, chair left, chair right), altar (stand here to pray, facing -x), bintana
// (at the middle window), pinto (the doorway), gitna; capiz[], buksan(k), sindi(k) (candles and chandelier), apoy(t).
export function lumangSala(o = {}) {
  const w = o.w ?? 7, d = o.d ?? 5.6, h = o.h ?? 3.4, oras = o.oras ?? 'araw', night = oras === 'gabi';
  const G = new THREE.Group();
  const dark = kahoyM(0x3a2414), wood = kahoyM(0x5e3a22), wallM = tabingM(o.pader ?? '#7a4a2a');
  G.add(box(w, .08, d, tablaM('#6a3f22'), 0, -.04, 0, { tile: 2 }));
  // the outside light behind the back wall
  const skyC = { araw: 0xfff3d8, hapon: 0xffb070, gabi: 0x1a2550, madaling: 0xffc89a }[oras] ?? 0xfff3d8;
  const outside = mesh(new THREE.PlaneGeometry(w + 2, h + 1), new THREE.MeshBasicMaterial({ color: skyC, fog: false, toneMapped: night }), false, false);
  outside.position.set(0, h / 2, -d / 2 - .8); outside.userData.noInk = true; G.add(outside);
  // the back wall: three windows of sliding capiz over ventanillas
  const back = new THREE.Group(); back.position.z = -d / 2 + .12; G.add(back);
  const sp = 2.15, ww = 1.6, wy = .78, wh = 1.95, vy = .12, vh = .5, bays = [-sp, 0, sp];
  back.add(pader(w, h, bays.flatMap(bx => [[bx, wy, ww, wh], [bx, vy, ww, vh]]), .12, wallM, 1));
  const glowK = { araw: .4, hapon: .6, gabi: .16, madaling: .5 }[oras] ?? .4, glowC = { araw: 0xfff0d6, hapon: 0xffad68, gabi: 0x8ea2d8, madaling: 0xffc89a }[oras] ?? 0xfff0d6;
  const cm = std(0xffffff, { map: capizTex(), emissive: glowC, emissiveMap: capizTex(true), emissiveIntensity: glowK, roughness: .6 });
  const capiz = [], slide = [], bal = balusterGeo(vh);
  for (const bx of bays) {
    for (const s of [-1, 1]) {
      const x0 = bx + s * ww / 4, pg = new THREE.Group(); pg.position.set(x0, wy + wh / 2, s < 0 ? .06 : .025); back.add(pg);
      pg.add(mesh(new THREE.BoxGeometry(ww / 2 + .05, wh + .08, .03), [dark, dark, dark, dark, cm, cm]));
      capiz.push(pg); slide.push([pg, x0, s]);
    }
    for (let k = 1; k < 8; k++) { const b = mesh(bal, dark); b.position.set(bx - ww / 2 + k * ww / 8, vy, -.06); back.add(b); }
    for (const y of [wy - .05, wy + wh + .05]) back.add(box(ww + .5, .08, .1, dark, bx, y, .05));
  }
  // soft beams of light through the windows by day
  if (!night) {
    const bm = new THREE.MeshBasicMaterial({ map: T.sinag(), color: oras === 'hapon' ? 0xffa860 : 0xfff0d0, transparent: true, opacity: .07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    for (const bx of bays) {
      const top = V(bx + .25, wy + wh * .7, -d / 2 + .2), bot = V(bx + .9, 0, -d / 2 + 2.2), yA = top.clone().sub(bot), len = yA.length(); yA.normalize();
      const xA = V(1, 0, 0).addScaledVector(yA, -yA.x).normalize(), zA = new THREE.Vector3().crossVectors(xA, yA);
      const b = mesh(new THREE.PlaneGeometry(ww * .55, len), bm, false, false); b.matrixAutoUpdate = true;
      b.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xA, yA, zA)); b.position.copy(top).add(bot).multiplyScalar(.5); b.userData.noInk = true; G.add(b);
    }
  }
  // the side walls: a doorway with a fretwork panel over it on the right
  const lW = new THREE.Group(); lW.position.x = -w / 2 + .12; lW.rotation.y = PI / 2; G.add(lW); lW.add(pader(d, h, [], .12, wallM, 1));
  const rW = new THREE.Group(); rW.position.x = w / 2 - .12; rW.rotation.y = -PI / 2; G.add(rW); rW.add(pader(d, h, [[1.5, .002, 1.1, 3.05]], .12, wallM, 1));
  const cal = mesh(new THREE.PlaneGeometry(1.1, .62), mat('g-calado', () => std(0xffffff, { map: caladoTex(), alphaTest: .5, side: THREE.DoubleSide, roughness: .8 })), false); cal.position.set(1.5, 2.73, -.06); rW.add(cal);
  rW.add(box(1.1, .08, .14, dark, 1.5, 2.38, -.06), box(1.3, .1, .06, dark, 1.5, 3.08, .02));
  for (const s of [-1, 1]) rW.add(box(.1, 3.1, .06, dark, 1.5 + s * .6, 1.55, .02));
  const nxt = mesh(new THREE.PlaneGeometry(2, 3.2), mat('g-kabilang', () => std(0x4a3020, { emissive: 0x3a2010, emissiveIntensity: night ? .2 : .5, roughness: 1 })), false); nxt.position.set(1.5, 1.6, -1.2); rW.add(nxt);
  // skirting and a rail round the walls, the beamed ceiling
  for (const [F, len] of [[back, w], [lW, d], [rW, d]]) { F.add(box(len, .14, .04, dark, 0, .07, .02)); }
  G.add(box(w, .06, d, tablaM('#5a3520'), 0, h + .03, 0, { tile: 2 }));
  for (const z of [-d / 3, 0, d / 3]) G.add(box(w, .2, .16, dark, 0, h - .1, z));
  // the sala set round a small table
  const sofa = lumangUpuan({ haba: 1.8 }); sofa.position.set(0, 0, -d / 2 + 1.25); G.add(sofa);
  const chL = lumangUpuan(); chL.position.set(-1.45, 0, -.35); chL.rotation.y = PI / 2 - .25; G.add(chL);
  const chR = lumangUpuan(); chR.position.set(1.45, 0, -.35); chR.rotation.y = -PI / 2 + .25; G.add(chR);
  const tb = new THREE.Group(); tb.position.set(0, 0, -.45); G.add(tb);
  tb.add(box(1.0, .05, .55, dark, 0, .45, 0, { rounded: .02 })); for (const [x, z] of [[-.42, -.2], [.42, -.2], [-.42, .2], [.42, .2]]) tb.add(rod(V(x, 0, z), V(x, .43, z), .03, dark, 8));
  const doily = mesh(new THREE.CircleGeometry(.24, 20), mat('g-encaje', () => std(0xf6f2e8, { roughness: .9 })), false); doily.rotation.x = -PI / 2; doily.position.y = .477; tb.add(doily);
  const vase = mesh(new THREE.LatheGeometry([[.001, 0], [.06, 0], [.08, .08], [.04, .2], [.05, .24], [.001, .24]].map(([x, y]) => new THREE.Vector2(x, y)), 14), mat('g-banga-asul', () => std(0x2f5f9f, { roughness: .3 }))); vase.position.y = .475; tb.add(vase);
  // the altar table on the left wall (its front, +z, faces into the room)
  const AT = new THREE.Group(); AT.position.set(-w / 2 + .45, 0, 1.0); AT.rotation.y = PI / 2; G.add(AT);
  AT.add(box(1.7, .06, .55, dark, 0, .9, 0), box(1.62, .18, .5, dark, 0, .78, 0));
  for (const x of [-.78, .78]) for (const z of [-.22, .22]) AT.add(box(.06, .78, .06, dark, x, .39, z));
  AT.add(box(1.76, .012, .6, mat('g-encaje', () => std(0xf6f2e8, { roughness: .9 })), 0, .937, 0, { cast: false }));
  AT.add(box(1.7, .22, .012, mat('g-encaje', () => std(0xf6f2e8, { roughness: .9 })), 0, .83, .3, { cast: false }));
  const skin = mat('balat-santo', () => std(0xe8c39a)), gold = mat('gold', () => std(0xe0b84a, { metalness: .8, roughness: .3 }));
  AT.add(box(.16, .1, .12, dark, 0, .99, -.12), box(.05, .62, .04, dark, 0, 1.33, -.12), box(.32, .05, .04, dark, 0, 1.5, -.12));      // the crucifix
  AT.add(box(.035, .24, .02, skin, 0, 1.4, -.095), box(.22, .03, .02, skin, 0, 1.5, -.095));
  const nino = (x, robeC, veil) => {
    const rb = mesh(new THREE.ConeGeometry(.08, .34, 14), mat('robe-' + robeC, () => std(robeC, { roughness: .6 }))); rb.position.set(x, 1.11, -.05); AT.add(rb);
    const hd = mesh(new THREE.SphereGeometry(.04, 10, 8), skin); hd.position.set(x, 1.31, -.05); AT.add(hd);
    if (veil) { const v = mesh(new THREE.ConeGeometry(.06, .14, 12), mat('g-belo', () => std(0xf4f2ee))); v.position.set(x, 1.32, -.055); AT.add(v); }
    else { const c = mesh(new THREE.CylinderGeometry(.034, .026, .05, 8), gold); c.position.set(x, 1.36, -.05); AT.add(c); }
  };
  nino(-.42, 0xb3261e, false); nino(.42, 0x2f5f9f, true);
  const candles = [];
  for (const x of [-.22, .22]) {
    const holder = mesh(new THREE.CylinderGeometry(.03, .05, .12, 10), gold); holder.position.set(x, 1.0, .1); AT.add(holder);
    const c = mesh(new THREE.CylinderGeometry(.02, .02, .3, 8), mat('kandila', () => std(0xf6f0e0))); c.position.set(x, 1.21, .1); AT.add(c);
    const f = glowSprite(0xffb050, .26, 1); f.position.set(x, 1.4, .1); AT.add(f);
    const l = new THREE.PointLight(0xffa040, night ? 1.2 : 0, 4, 1.6); l.position.set(x, 1.45, .25); AT.add(l);
    candles.push([f, l]);
  }
  const ph = mesh(new THREE.BoxGeometry(.22, .28, .02), [dark, dark, dark, dark, mat('g-larawan-tao', () => std(0xffffff, { map: larawanTex('tao') })), dark]); ph.position.set(.68, 1.08, .12); ph.rotation.x = -.2; AT.add(ph);
  for (const [x, c] of [[-.68, 0xf4f2ee], [-.62, 0xe8435a], [-.74, 0xf4f2ee]]) { const fl = mesh(new THREE.IcosahedronGeometry(.045, 0), mat('bulaklak-' + c, () => std(c, { roughness: .6, flatShading: true }))); fl.position.set(x, 1.13 + (x === -.62 ? .04 : 0), .12); AT.add(fl); }
  const fv = mesh(new THREE.CylinderGeometry(.04, .05, .16, 10), mat('g-banga-asul', () => std(0x2f5f9f, { roughness: .3 }))); fv.position.set(-.68, 1.02, .12); AT.add(fv);
  const pic = (x, y, pw, phh, kind) => { const f = mesh(new THREE.BoxGeometry(pw, phh, .04), [dark, dark, dark, dark, mat('g-larawan-' + kind, () => std(0xffffff, { map: larawanTex(kind) })), dark]); f.position.set(x, y, -.25); AT.add(f); };
  pic(0, 2.15, .62, .78, 'santo'); pic(-.62, 2.05, .3, .38, 'tao'); pic(.62, 2.05, .3, .38, 'tao');
  // the glass cabinet of plates on the right wall
  const CB = new THREE.Group(); CB.position.set(w / 2 - .4, 0, -1.0); CB.rotation.y = -PI / 2; G.add(CB);
  CB.add(box(1.3, 2.0, .44, dark, 0, 1.15, 0), box(1.46, .12, .54, dark, 0, 2.21, 0), box(1.4, .1, .5, dark, 0, .2, 0));
  for (const x of [-.6, .6]) CB.add(box(.08, .15, .08, dark, x, .075, .16));
  for (const s of [-1, 1]) { const dg = mesh(new THREE.PlaneGeometry(.56, 1.45), mat('g-platera', () => std(0xffffff, { map: plateraTex(), roughness: .2, metalness: .1 })), false); dg.position.set(s * .3, 1.38, .225); CB.add(dg); CB.add(box(.06, 1.5, .03, dark, 0, 1.38, .23)); }
  CB.add(box(1.24, .4, .02, wood, 0, .5, .225));
  // the chandelier
  const ch = new THREE.Group(); ch.position.set(0, h - .95, -.4); G.add(ch);
  ch.add(rod(V(0, .35, 0), V(0, .95, 0), .015, gold, 6));
  const ringC = mesh(new THREE.TorusGeometry(.34, .025, 8, 28), gold); ringC.rotation.x = PI / 2; ch.add(ringC);
  const bod = mesh(new THREE.SphereGeometry(.1, 12, 10), gold); bod.position.y = .05; ch.add(bod);
  const bulbs = [];
  for (let i = 0; i < 6; i++) { const a = i * PI / 3, x = Math.cos(a) * .34, z = Math.sin(a) * .34; ch.add(rod(V(0, .3, 0), V(x, 0, z), .01, gold, 4)); const cnd = mesh(new THREE.CylinderGeometry(.015, .015, .1, 6), mat('kandila', () => std(0xf6f0e0))); cnd.position.set(x, .06, z); ch.add(cnd); const f = glowSprite(0xffd08a, .3, night ? 1 : 0); f.position.set(x, .14, z); ch.add(f); bulbs.push(f); }
  const chl = new THREE.PointLight(0xffc27a, night ? 7 : 0, 10, 1.3); chl.position.set(0, -.15, 0);
  if (night) { chl.castShadow = true; chl.shadow.mapSize.set(1024, 1024); chl.shadow.bias = -.002; chl.shadow.radius = 4; }
  ch.add(chl);
  // light from the windows
  const wl = { araw: [0xfff0d8, 3.4], hapon: [0xffb070, 3.4], gabi: [0x8090c0, .5], madaling: [0xffc89a, 3.5] }[oras] ?? [0xfff0d8, 5];
  for (const x of [-2, 2]) { const l = new THREE.PointLight(wl[0], wl[1] * .7, 8, 1.3); l.position.set(x, 1.9, -d / 2 + 2.0); G.add(l); }
  const fill = new THREE.PointLight(night ? 0x6a78b0 : 0xfff2e0, night ? .5 : 1.6, 10, 1.2); fill.position.set(0, 2.2, d / 2 + 1.2); G.add(fill);
  const UD = G.userData;
  sofa.updateMatrixWorld(true); chL.updateMatrixWorld(true); chR.updateMatrixWorld(true);
  UD.upuan = [...sofa.userData.seats.map(v => sofa.localToWorld(v.clone())), chL.localToWorld(chL.userData.upuan.clone()), chR.localToWorld(chR.userData.upuan.clone())];
  UD.altar = V(-w / 2 + 1.35, 0, 1.0); UD.bintana = V(0, 0, -d / 2 + .7); UD.pinto = V(w / 2 - .5, 0, 1.5); UD.gitna = V(0, 0, 0);
  UD.capiz = capiz; UD.w = w; UD.d = d; UD.h = h;
  UD.buksan = k => slide.forEach(([pg, x0, s]) => { pg.position.x = x0 + s * k * (ww / 2 + .02); });
  UD.sindi = k => { candles.forEach(([f, l]) => { f.material.opacity = k; l.intensity = 1.2 * k; }); bulbs.forEach(f => { f.material.opacity = k; }); chl.intensity = 7 * k; };
  UD.apoy = t => candles.forEach(([f], i) => { f.scale.setScalar(.26 * (.9 + .1 * Math.sin(t * 15 + i * 2))); });
  UD.buksan(o.bukas ?? .3);
  if (!night) candles.forEach(([f]) => { f.material.opacity = .7; });
  return G;
}

// ====================================================================================================================
// THE OLD STONE CHURCH AND ITS PLAZA
// ====================================================================================================================
const retabloTex = () => ctex('g-retablo', 512, 512, (g, w, h) => {     // a gilded altarpiece far inside (UV 0..1)
  g.fillStyle = '#2a1a0e'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
    const x = 70 + i * 140, y = 80 + j * 190;
    g.fillStyle = '#c8962e'; g.fillRect(x - 8, y - 8, 116, 176); g.fillStyle = '#3a2412'; g.beginPath(); g.moveTo(x, y + 160); g.lineTo(x, y + 50); g.arc(x + 50, y + 50, 50, PI, 0); g.lineTo(x + 100, y + 160); g.fill();
    g.fillStyle = j ? '#f2e6d0' : '#b3261e'; g.beginPath(); g.moveTo(x + 50, y + 60); g.lineTo(x + 30, y + 158); g.lineTo(x + 70, y + 158); g.fill(); g.fillStyle = '#e8c39a'; g.beginPath(); g.arc(x + 50, y + 60, 12, 0, 7); g.fill();
  }
  g.fillStyle = '#e0b84a'; g.fillRect(0, 0, w, 24); g.fillRect(0, h - 40, w, 40); g.fillRect(0, 0, 24, h); g.fillRect(w - 24, 0, 24, h);
});
// simbahan({ seed, oras, ilaw, plaza, bato }): an old stone church of the Spanish era and its plaza. A wide baroque
// facade (14 m to the cornice, a pediment and a cross to ~19.5 m) with massive stepped buttresses, a deep arched doorway
// with big wooden double doors under a carved fanlight, a choir window, a round window and two niches with saints; the
// nave behind it (30 m long, arched windows between buttresses, a tiled gable roof); a bell tower of three stages on the
// right (~18 m to the dome, ~21 m to its cross) with bells in its open arches. It stands on a raised stone atrium in
// front of a paved plaza (plaza: its depth, default 18) with a stone cross, lamp posts, benches and trees. At night
// floodlights wash the facade and the tower and the windows glow. Origin: the plaza's front edge in front of the door.
// userData: pinto [L, R] + buksanPinto(k), kampana[] (bell groups) + ugoy(t, k) swings them, sindi(k); spots:
// harapan (the atrium at the door), loob (inside the doors), plaza (the plaza in front of the cross), krus (the cross),
// atrio (the atrium's height).
export function simbahan(o = {}) {
  const r = rng(o.seed ?? 3), L = ilawan(o, r, 0xffb45e);
  const P = o.plaza ?? 18, zF = -P - 2.4, NW = 14, NL = 30, NH = 11, FW = 17, FH = 14, FT = 1.5, plat = .36;
  const night = L.frac > .3, G = new THREE.Group(), C = new THREE.Group(); C.position.y = plat; G.add(C);
  const stone = batoM(o.bato ?? '#ada189'), stoneD = batoM('#8f8473'), puti = mat('g-batong-puti', () => std(0xe8e2d4, { roughness: .8 }));
  const doorWood = kahoyM(0x4a2c18), dark = kahoyM(0x2e1c10);
  // the nave
  const wins = []; for (let z = -NL / 2 + 4; z <= NL / 2 - 4; z += 5.2) wins.push([z, 5.4, 1.5, 3.3, true]);
  const nave = apatNaPader({ w: NW, d: NL, h: NH, th: .9, m: stone, tile: 2, walang: ['harap'], kanan: wins, kaliwa: wins, likod: [] }, L, { hati: [1, 2], pick: () => L.pick(L.frac > 0 ? .95 : 0), frameM: dark, sillM: stone });
  const nz = zF - FT - NL / 2; nave.position.z = nz; C.add(nave);
  for (let z = -NL / 2 + 1.4; z < NL / 2 - 1; z += 5.2) for (const sx of [-1, 1]) { C.add(box(1.3, NH - 2, 1.6, stone, sx * (NW / 2 + .6), (NH - 2) / 2, nz + z)); C.add(box(.9, 2, 1.2, stone, sx * (NW / 2 + .4), NH - 1, nz + z)); }
  const roof = mesh(bubongGeo(NW + 1.6, NL + .8, 4.6, .3, 1, true), tisaM()); roof.position.set(0, NH + .3, nz); C.add(roof);
  const bg = pader(NW, .01, [], .9, stone, 2, 4.6); bg.position.set(0, NH, nz - NL / 2); bg.rotation.y = PI; C.add(bg);
  // inside: a dark nave with pews and a gilded altarpiece at the far end (seen when the doors open)
  C.add(box(NW - 1.8, .03, NL - .5, stoneD, 0, .015, nz));
  const pews = new THREE.Group(); C.add(pews);
  for (let z = zF - FT - 3; z > zF - FT - NL + 7; z -= 1.3) for (const sx of [-1, 1]) { pews.add(box(4.4, .1, .45, dark, sx * 3.1, .45, z), box(4.4, .55, .06, dark, sx * 3.1, .75, z - .22), box(.08, .45, .45, dark, sx * 3.1 - 2.1, .22, z), box(.08, .45, .45, dark, sx * 3.1 + 2.1, .22, z)); }
  bake(pews);
  const ret = mesh(new THREE.PlaneGeometry(8, 8), std(0xffffff, { map: retabloTex(), emissive: 0xffd9a0, emissiveMap: retabloTex(), emissiveIntensity: night ? 1.1 : .35, roughness: .5 }), false);
  ret.position.set(0, 4.5, zF - FT - NL + 1.2); C.add(ret); L.add(ret.material, night ? 1.1 : .35);
  const inl = new THREE.PointLight(0xffc27a, night ? 30 : 8, NL * .6, 1.4); inl.position.set(0, 6, nz - 4); C.add(inl); L.add(inl, inl.intensity);
  // the facade
  const Fc = new THREE.Group(); Fc.position.z = zF; C.add(Fc);
  const doorW = 3.4, doorH = 5.8;
  Fc.add(pader(FW, FH, [[0, .002, doorW, doorH, true], [0, 7.6, 1.8, 3.0, true], [0, 11.2, 1.9, 1.9, 'bilog'], [-4.6, 6.9, 1.2, 2.4, true], [4.6, 6.9, 1.2, 2.4, true]], FT, stone, 2));
  salaminan(Fc, [[0, 7.6, 1.8, 3.0, true], [0, 11.2, 1.9, 1.9, 'bilog']], FT, () => L.pick(L.frac > 0 ? 1 : 0), { hati: [2, 3], lalim: .35, pasamano: false, frameM: dark });
  for (const sx of [-1, 1]) {
    const nb = mesh(paneGeo(1.2, 2.4, true), stoneD, false); nb.position.set(sx * 4.6, 6.9, -.5); Fc.add(nb);
    Fc.add(box(.9, .25, .5, puti, sx * 4.6, 7.02, -.3));
    const rb = mesh(new THREE.ConeGeometry(.3, 1.4, 12), puti); rb.position.set(sx * 4.6, 7.85, -.3); Fc.add(rb);
    const hd = mesh(new THREE.SphereGeometry(.16, 10, 8), puti); hd.position.set(sx * 4.6, 8.65, -.3); Fc.add(hd);
    // the stepped buttresses at the corners, pilasters framing the middle
    Fc.add(box(1.8, 7, 3.0, stone, sx * (FW / 2 + .3), 3.5, .1), box(1.5, 4.5, 2.2, stone, sx * (FW / 2 + .2), 9.25, -.2), box(1.2, 2.8, 1.4, stone, sx * (FW / 2 + .1), 12.9, -.5));
    for (const px of [2.75, 6.3]) Fc.add(box(.9, FH - .5, .4, stone, sx * px, (FH - .5) / 2, .2));
    const fin = mesh(new THREE.SphereGeometry(.32, 12, 10), puti); fin.position.set(sx * 6.1, FH + .55, -.4); Fc.add(fin); Fc.add(box(.6, .3, .6, stone, sx * 6.1, FH + .15, -.4));
  }
  for (const y of [6.3, FH - .25]) Fc.add(box(FW + 1, .5, .45, stoneD, 0, y, .2));
  const ped = new THREE.Shape(); ped.moveTo(-5.6, 0); ped.lineTo(5.6, 0); ped.quadraticCurveTo(3.2, .6, 2.4, 2.4); ped.lineTo(0, 3.9); ped.lineTo(-2.4, 2.4); ped.quadraticCurveTo(-3.2, .6, -5.6, 0);
  const pg = new THREE.ExtrudeGeometry(ped, { depth: .9, bevelEnabled: false, curveSegments: 8 }); pg.translate(0, 0, -.9);
  const pm = mesh(pg, stone); pm.position.y = FH; Fc.add(pm);
  Fc.add(box(.28, 1.8, .28, puti, 0, FH + 3.9 + .9, -.45), box(1.05, .26, .26, puti, 0, FH + 3.9 + 1.25, -.45));
  const arch = mesh(new THREE.TorusGeometry(doorW / 2 + .18, .16, 8, 24, PI), stoneD); arch.position.set(0, doorH - doorW / 2, .08); Fc.add(arch);
  for (const sx of [-1, 1]) Fc.add(box(.34, doorH - doorW / 2, .3, stoneD, sx * (doorW / 2 + .18), (doorH - doorW / 2) / 2, .08));
  // the doors: two big leaves under a carved fanlight
  const lw = doorW / 2, lh = doorH - lw, pinto = [];
  for (const sx of [-1, 1]) {
    const hg = new THREE.Group(); hg.position.set(sx * lw, 0, -FT * .6); Fc.add(hg);
    const cx = -sx * lw / 2;
    hg.add(box(lw - .03, lh, .12, doorWood, cx, lh / 2, 0));
    for (const yy of [.8, 2.05, 3.3]) hg.add(box(lw * .66, .95, .05, dark, cx, yy, .08));
    pinto.push(hg);
  }
  const fan = mesh(new THREE.CircleGeometry(lw, 24, 0, PI), doorWood, false); fan.position.set(0, lh, -FT * .6); Fc.add(fan);
  for (let i = 1; i < 8; i++) { const a = i * PI / 8, b = box(.08, lw, .06, dark, Math.cos(a) * lw / 2, lh + Math.sin(a) * lw / 2, -FT * .6 + .05, { cast: false }); b.rotation.z = a - PI / 2; Fc.add(b); }
  // the bell tower
  const TX = FW / 2 + 3.6, TZ = zF - 2.75, kampana_ = [];
  const t1 = apatNaPader({ w: 5.5, d: 5.5, h: 9, th: .6, m: stone, tile: 2, harap: [[0, 4.6, .9, 1.8, true]], kanan: [[0, 4.6, .9, 1.8, true]], kaliwa: [[0, 4.6, .9, 1.8, true]], likod: [] }, L, { hati: [1, 1], pick: () => L.pick(L.frac * .5), pasamano: false, frameM: dark });
  t1.position.set(TX, 0, TZ); C.add(t1);
  const stages = [[4.9, 9.5, 4.2, .55, [0, .5, 2.0, 3.2, true], .8], [3.8, 14.15, 3.0, .45, [0, .35, 1.4, 2.25, true], .55]];
  C.add(box(6.2, .5, 6.2, stoneD, TX, 9.25, TZ));
  for (const [sw, y0, sh, th, hole, bell] of stages) {
    const st = apatNaPader({ w: sw, d: sw, h: sh, th, m: stone, tile: 2, harap: [hole], kanan: [hole], kaliwa: [hole], likod: [hole] }, L, { salamin: false });
    st.position.set(TX, y0, TZ); C.add(st);
    C.add(box(sw + .6, .45, sw + .6, stoneD, TX, y0 + sh + .22, TZ));
    for (const [cx, cz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const u = mesh(new THREE.SphereGeometry(.22, 10, 8), puti); u.position.set(TX + cx * (sw / 2 + .1), y0 + sh + .65, TZ + cz * (sw / 2 + .1)); C.add(u); }
    C.add(box(sw - 2 * th, .2, .2, dark, TX, y0 + sh - .25, TZ));
    const k = kampana({ laki: bell }); k.position.set(TX, y0 + sh - .35, TZ); C.add(k); kampana_.push(k);
  }
  const dome = mesh(new THREE.SphereGeometry(1.75, 20, 10, 0, PI * 2, 0, PI / 2), stoneD); dome.scale.y = 1.15; dome.position.set(TX, 17.6, TZ); C.add(dome);
  const lant = mesh(new THREE.CylinderGeometry(.38, .42, .9, 10), stone); lant.position.set(TX, 19.9, TZ); C.add(lant);
  const lc = mesh(new THREE.ConeGeometry(.5, .6, 10), stoneD); lc.position.set(TX, 20.65, TZ); C.add(lc);
  C.add(box(.16, 1.1, .16, dark, TX, 21.4, TZ), box(.62, .14, .14, dark, TX, 21.6, TZ));
  // the atrium, its steps, the plaza
  const ax0 = -FW / 2 - 2.2, ax1 = TX + 4, zA = zF + 2.2, zB = zF - FT - NL - 1.5;
  G.add(box(ax1 - ax0, plat, zA - zB, stone, (ax0 + ax1) / 2, plat / 2, (zA + zB) / 2));
  G.add(box(ax1 - ax0 + .8, plat / 2, .5, stone, (ax0 + ax1) / 2, plat / 4, zA + .25));
  const pcx = 2.5, PW = 48;
  G.add(box(PW, .04, P + 2.4, baldosaM('#b9ad98'), pcx, .02, -(P + 2.4) / 2, { tile: 2 }));
  const kx = 0, kz = -P * .42;
  G.add(box(1.8, .5, 1.8, stone, kx, .25, kz), box(1.2, 1.0, 1.2, stone, kx, 1.0, kz), box(.38, 3.2, .38, puti, kx, 3.1, kz), box(1.5, .34, .34, puti, kx, 3.9, kz));
  for (const [x, z] of [[-9, -4], [-9, -13], [14, -4], [14, -13]]) { const lp = poste2(night); lp.position.set(x, 0, z); G.add(lp); if (night) { const l = new THREE.PointLight(0xffc070, 18, 14, 1.6); l.position.set(x, 3.6, z); G.add(l); L.add(l, 18); } }
  for (const [x, z, ry] of [[-11.5, -8.5, PI / 2], [16.5, -8.5, -PI / 2]]) { const b = bangko({ haba: 2 }); b.position.set(x, 0, z); b.rotation.y = ry; b.add(box(2, .32, .05, kahoyM(0x6b4528), 0, .8, -.17)); G.add(b); }
  for (const [x, z, s] of [[-17, -5, 1.1], [-18, -15, 1.25], [22, -5, 1.1], [23, -15, 1.2]]) { const t = puno({ seed: (x * 3 + z) | 0, laki: s }); t.position.set(x, 0, z); G.add(t); }
  // at night floodlights wash the facade and the tower
  if (night) {
    for (const [x, tx, ty, I] of [[-5, -2, 9, 420], [5, 2, 9, 420], [TX + 1, TX, 13, 380]]) {
      const s = new THREE.SpotLight(0xffd9a0, I, 40, .5, .8, 1.5); s.position.set(x, .5, zF + 9); s.target.position.set(tx, ty, zF); G.add(s, s.target); L.add(s, I);
    }
  }
  const UD = G.userData;
  UD.pinto = pinto; UD.kampana = kampana_; UD.sindi = L.sindi; UD.atrio = plat;
  UD.buksanPinto = k => { pinto[0].rotation.y = 1.4 * k; pinto[1].rotation.y = -1.4 * k; };
  UD.ugoy = (t, k = 1) => kampana_.forEach((b, i) => b.userData.ugoy(t + i * .7, k));
  UD.harapan = V(0, plat, zF + 1.4); UD.loob = V(0, plat, zF - FT - 2.5); UD.plaza = V(0, 0, kz + 2.2); UD.krus = V(kx, 0, kz);
  UD.taas = 21.9;
  return G;
}

// kapilya({ seed, oras, ilaw, kulay, trim, pangalan, bakuran }): a small barrio chapel: whitewashed walls with blue trim
// (kulay, trim), a gable front with a round window, an arched double door under a plaque (pangalan, default 'KAPILYA NG
// STO. NIÑO'), three arched windows down each side, an iron roof, a little open belfry with one bell and a cross on the
// front gable, a porch. ~6.4 m wide, 11 m deep, ~8.6 m to the cross. Its front stands bakuran (3 m) behind the origin.
// userData: pinto [L, R] + buksanPinto(k), kampana + ugoy(t, k), sindi(k); spots: harapan, loob.
export function kapilya(o = {}) {
  const r = rng(o.seed ?? 4), L = ilawan(o, r, 0xffb45e);
  const W = 6.4, D = 11, H = 4.4, gb = 2.4, yard = o.bakuran ?? 3, zF = -yard, night = L.frac > .3, G = new THREE.Group();
  const paint = pinturaMat(o.kulay ?? '#f4f1e8'), trimC = o.trim ?? '#2f6fb5', trim = trimM(trimC), wood = kahoyM(0x5e3a22), dark = kahoyM(0x3a2414);
  const side = [[-3, 1.3, 1.0, 2.1, true], [0, 1.3, 1.0, 2.1, true], [3, 1.3, 1.0, 2.1, true]];
  const walls = apatNaPader({ w: W, d: D, h: H, th: .2, m: paint, tile: 2, harap: [[0, H + .5, 1.0, 1.0, 'bilog']], kanan: side, kaliwa: side, likod: [], gable: gb, pinto: { harap: [[0, .002, 1.8, 2.9, true]] } }, L, { hati: [1, 2], frameM: trim, sillM: trim, pick: () => L.pick(L.frac > 0 ? .85 : 0) });
  walls.position.z = zF - D / 2; G.add(walls);
  // trim: corner pilasters, a band at the eaves, the door's surround
  for (const sx of [-1, 1]) G.add(box(.34, H, .3, trim, sx * (W / 2 - .1), H / 2, zF - .1));
  G.add(box(W + .2, .2, .3, trim, 0, H + .02, zF - .1));
  const arch = mesh(new THREE.TorusGeometry(1.0, .1, 6, 20, PI), trim); arch.position.set(0, 2.0, zF + .04); G.add(arch);
  for (const sx of [-1, 1]) G.add(box(.2, 2.0, .16, trim, sx * 1.0, 1.0, zF + .04));
  // the roof: two iron slabs over the gables, ridge front to back
  const ov = .45, run = W / 2 + ov, rise = gb * run / (W / 2);
  const roof = bubongDalawa(D + .9, W + 2 * ov, rise, yeroM(o.kulayBubong ?? 0x9aa3a9), .1); roof.rotation.y = PI / 2; roof.position.set(0, H - ov * gb / (W / 2) + .08, zF - D / 2 + .1); G.add(roof);
  // the belfry on the front gable, a cross on it
  const bf = new THREE.Group(); bf.position.set(0, H + gb - .35, zF - .35); G.add(bf);
  bf.add(box(1.4, .35, .9, paint, 0, .17, 0));
  for (const sx of [-1, 1]) bf.add(box(.2, 1.15, .7, paint, sx * .55, .92, 0));
  bf.add(box(1.5, .2, 1.0, trim, 0, 1.6, 0));
  const bfr = bubongDalawa(1.0, 1.6, .45, yeroM(o.kulayBubong ?? 0x9aa3a9), .06); bfr.rotation.y = PI / 2; bfr.position.y = 1.7; bf.add(bfr);
  const bell = kampana({ laki: .36 }); bell.position.set(0, 1.45, 0); bf.add(bell);
  bf.add(box(.1, .8, .1, trim, 0, 2.55, 0), box(.45, .1, .1, trim, 0, 2.7, 0));
  // the doors, a plaque, a bulb
  const lw = .9, lh = 2.0, pinto = [];
  for (const sx of [-1, 1]) { const hg = new THREE.Group(); hg.position.set(sx * lw, 0, zF - .1); G.add(hg); hg.add(box(lw - .02, lh, .06, wood, -sx * lw / 2, lh / 2, 0)); for (const yy of [.55, 1.45]) hg.add(box(lw * .6, .6, .03, dark, -sx * lw / 2, yy, .04)); pinto.push(hg); }
  const fan = mesh(new THREE.CircleGeometry(lw, 20, 0, PI), wood, false); fan.position.set(0, lh, zF - .1); G.add(fan);
  karatula(G, o.pangalan ?? 'KAPILYA NG STO. NIÑO', 2.8, .42, 0, 3.45, zF + .05, { bg: '#f6f3ea', ink: trimC, gilid: trimC, ilaw: night ? .4 : 0 });
  G.add(box(.16, .12, .2, bakalM(), 1.7, 3.0, zF + .1));
  if (night) { const gl = glowSprite(0xffd090, 1.2, .9); gl.position.set(1.7, 2.9, zF + .25); G.add(gl); L.add(gl, .9); const pl = new THREE.PointLight(0xffc27a, 4, 8, 1.6); pl.position.set(1.7, 2.8, zF + .6); G.add(pl); L.add(pl, 4); }
  // the porch and a path
  G.add(box(3.6, .15, 1.6, sementoM(), 0, .075, zF + .8), box(3.6, .075, .4, sementoM(), 0, .0375, zF + 1.8));
  const UD = G.userData;
  UD.pinto = pinto; UD.kampana = bell; UD.sindi = L.sindi;
  UD.buksanPinto = k => { pinto[0].rotation.y = 1.4 * k; pinto[1].rotation.y = -1.4 * k; };
  UD.ugoy = (t, k = 1) => bell.userData.ugoy(t, k);
  UD.harapan = V(0, 0, zF + 2.2); UD.loob = V(0, 0, zF - 1.8); UD.taas = H + gb + 2.8;
  return G;
}

// ====================================================================================================================
// THE TOWN HALL, THE BARANGAY HALL, THE SCHOOL
// ====================================================================================================================
const selyoTex = (text) => ctex('g-selyo-' + text, 256, 256, (g, w, h) => {      // a made-up town seal (UV 0..1)
  g.fillStyle = '#f2ead2'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#1d4f9a'; g.beginPath(); g.arc(w / 2, h / 2, 124, 0, 7); g.fill();
  g.fillStyle = '#f2ead2'; g.beginPath(); g.arc(w / 2, h / 2, 84, 0, 7); g.fill();
  g.fillStyle = '#f0c419'; g.font = '900 22px Cap, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const chars = [...text], span = Math.min(PI * 1.5, chars.length * .2);
  chars.forEach((c, i) => { const a = -PI / 2 - span / 2 + (i + .5) * span / chars.length; g.save(); g.translate(w / 2 + Math.cos(a) * 104, h / 2 + Math.sin(a) * 104); g.rotate(a + PI / 2); g.fillText(c, 0, 0); g.restore(); });
  g.fillStyle = '#f0c419'; g.beginPath(); g.arc(w / 2, h / 2 + 8, 34, PI, 0); g.fill();
  for (let i = 0; i < 9; i++) { const a = PI + i * PI / 8; g.fillRect(w / 2 + Math.cos(a) * 44 - 3, h / 2 + 8 + Math.sin(a) * 44 - 3, 6, 6); }
  g.fillStyle = '#2f7d4a'; g.fillRect(w / 2 - 60, h / 2 + 10, 120, 16); g.fillStyle = '#1d4f9a'; g.fillRect(w / 2 - 60, h / 2 + 28, 120, 12);
});
const tablonTex = () => ctex('g-tablon', 256, 160, (g, w, h) => {      // a cork board with notices pinned on it (UV 0..1)
  const r = rng(77); g.fillStyle = '#b98a56'; g.fillRect(0, 0, w, h); butil(g, w, h, 1500, r, .2);
  for (let i = 0; i < 9; i++) { const x = 10 + (i % 4) * 60 + r() * 10, y = 10 + Math.floor(i / 4) * 52 + r() * 8; g.fillStyle = ['#ffffff', '#fff3a6', '#d8ecff', '#ffffff'][i % 4]; g.fillRect(x, y, 44, 40); g.fillStyle = 'rgba(40,40,60,.55)'; for (let k = 0; k < 5; k++) g.fillRect(x + 5, y + 8 + k * 6, 20 + r() * 14, 2); g.fillStyle = '#d23a2f'; g.beginPath(); g.arc(x + 22, y + 3, 3, 0, 7); g.fill(); }
  g.strokeStyle = '#5a3a1c'; g.lineWidth = 12; g.strokeRect(0, 0, w, h);
});
// two door leaves hinged at x0 - w and x0 + w (local), each w wide and h high; returns { G, leaves, open(k) }
function dalawangPinto(x0, w, h, m, panel, z = 0, swing = 1.35) {
  const G = new THREE.Group(), leaves = [];
  for (const sx of [-1, 1]) {
    const hg = new THREE.Group(); hg.position.set(x0 + sx * w, 0, z); G.add(hg);
    hg.add(box(w - .02, h, .07, m, -sx * w / 2, h / 2, 0));
    if (panel) for (const yy of [h * .28, h * .7]) hg.add(box(w * .62, h * .3, .03, panel, -sx * w / 2, yy, .05));
    leaves.push(hg);
  }
  return { G, leaves, open: k => { leaves[0].rotation.y = swing * k; leaves[1].rotation.y = -swing * k; } };
}

// munisipyo({ seed, oras, ilaw, plaza, pangalan, kulay }): a town hall of the American era: a long two-storey block
// (26 x 14 m, 9 m high on a .9 m plinth) painted cream (kulay), tall windows between pilasters, a parapet over a low
// tiled roof, a portico of four tall columns in the middle under an entablature with the name (pangalan, default
// 'MUNISIPYO NG SAN ISIDRO') and a pediment with a seal, wide steps down to a paved plaza (plaza: its depth, default
// 10 m) with grass beds, lamp posts, benches and the flag on a tall pole (left). Lit at night: windows, the portico,
// floodlights. Origin: the plaza's front edge in front of the steps; ~12.4 m to the pediment's top.
// userData: pinto [L, R] + buksanPinto(k), bandila (the flag; update(t) waves it), sindi(k); spots: harapan (top of the
// steps at the door), hagdan (the foot of the steps), loob (inside the door), plaza (the middle of the plaza),
// bandilaPaa (the foot of the flagpole); update(t).
export function munisipyo(o = {}) {
  const r = rng(o.seed ?? 6), L = ilawan(o, r, 0xffc27a);
  const P = o.plaza ?? 10, W = 26, D = 14, H = 9, plinth = .9, zF = -P - 5.6, night = L.frac > .3, G = new THREE.Group();
  const paint = pinturaMat(o.kulay ?? '#efe6cf'), trim = trimM('#fbf7ee'), stoneB = batoM('#bdb3a0'), dark = kahoyM(0x4a2c18);
  const C = new THREE.Group(); C.position.y = plinth; G.add(C);
  const bx = [-11, -8.2, -5.4, 5.4, 8.2, 11], up = [...bx, -2.5, 0, 2.5];
  const front = [...bx.map(x => [x, 1.0, 1.5, 2.3]), ...up.map(x => [x, 5.4, 1.5, 2.6, true])];
  const side = [-4, 0, 4].flatMap(z => [[z, 1.0, 1.5, 2.3], [z, 5.4, 1.5, 2.6, true]]);
  const walls = apatNaPader({ w: W, d: D, h: H, th: .3, m: paint, tile: 2, harap: front, kanan: side, kaliwa: side, likod: [], pinto: { harap: [[0, .002, 2.6, 3.6]] } }, L, { hati: [2, 3], frameM: trimM('#ffffff'), sillM: trim, pick: () => L.pick() });
  walls.position.z = zF - D / 2; C.add(walls);
  G.add(box(W + .4, plinth, D + .4, stoneB, 0, plinth / 2, zF - D / 2));
  for (const x of [-W / 2, -12.6, -9.6, -6.8, -4, 4, 6.8, 9.6, 12.6, W / 2]) C.add(box(.5, H, .14, trim, Math.sign(x) * Math.min(Math.abs(x), W / 2 - .25), H / 2, zF + .07));
  C.add(box(W + .3, .3, .3, trim, 0, 4.45, zF + .1), box(W + .5, .5, D + .5, trim, 0, H + .1, zF - D / 2));
  C.add(box(W + .3, .9, .25, paint, 0, H + .8, zF + .05), box(W + .4, .14, .35, trim, 0, H + 1.28, zF + .05));
  for (const sx of [-1, 1]) C.add(box(.25, .9, D, paint, sx * (W / 2 + .03), H + .8, zF - D / 2));
  C.add(box(W + .3, .9, .25, paint, 0, H + .8, zF - D - .05));
  const roof = mesh(bubongGeo(W - .6, D - .6, 2.0, 0, 1.5), yeroM(0x9c3b2e)); roof.position.set(0, H + .35, zF - D / 2); C.add(roof);
  // the portico: platform, columns, entablature with the name, a pediment with the seal
  const pw = 11.4, pd = 3.6;
  G.add(box(pw, plinth, pd, stoneB, 0, plinth / 2, zF + pd / 2));
  for (let i = 0; i < 5; i++) G.add(box(pw - .4, plinth - i * .18, .4, stoneB, 0, (plinth - i * .18) / 2, zF + pd + .2 + i * .4));
  for (const x of [-4.2, -1.4, 1.4, 4.2]) {
    const col = mesh(new THREE.CylinderGeometry(.3, .36, 7.6, 18), trim); col.position.set(x, 3.8 + .2, zF + pd - .5); C.add(col);
    C.add(box(.9, .2, .9, trim, x, .1, zF + pd - .5), box(.86, .22, .86, trim, x, 7.91, zF + pd - .5));
  }
  C.add(box(pw + .2, 1.0, pd + .1, trim, 0, 8.52, zF + pd / 2 - .05));
  karatula(C, o.pangalan ?? 'MUNISIPYO NG SAN ISIDRO', pw - 1, .62, 0, 8.52, zF + pd + .04, { bg: '#fbf7ee', ink: '#3a3328', ilaw: night ? .35 : 0, kapal: .04 });
  const ps = new THREE.Shape(); ps.moveTo(-(pw + .2) / 2, 0); ps.lineTo((pw + .2) / 2, 0); ps.lineTo(0, 2.2); ps.lineTo(-(pw + .2) / 2, 0);
  const pg = new THREE.ExtrudeGeometry(ps, { depth: pd + .1, bevelEnabled: false }); pg.translate(0, 0, -(pd + .1));
  const ped = mesh(pg, trim); ped.position.set(0, 9.02, zF + pd); C.add(ped);
  const seal = mesh(new THREE.CircleGeometry(.62, 28), mat('g-selyo', () => std(0xffffff, { map: selyoTex('BAYAN NG SAN ISIDRO'), roughness: .6 })), false); seal.position.set(0, 9.75, zF + pd + .02); C.add(seal);
  const dr = dalawangPinto(0, 1.3, 3.0, kahoyM(0x5e3a22), dark, zF - .15); C.add(dr.G);
  C.add(box(2.6, .6, .06, salaminM(), 0, 3.3, zF - .15));
  // the plaza
  const PW = W + 12;
  G.add(box(PW, .04, P + 1, baldosaM('#c2b8a4'), 0, .02, -(P + 1) / 2, { tile: 2 }));
  for (const sx of [-1, 1]) G.add(box(8, .18, P - 3, damoM(), sx * 7.5, .09, -P / 2 - .5, { tile: 4 }));
  const flag = bandila({ taas: 12 }); flag.position.set(-7.5, .18, -P / 2 - .5); G.add(flag);
  G.add(box(1.4, .4, 1.4, sementoM(), -7.5, .2, -P / 2 - .5));
  for (const [x, z] of [[-3, -2], [3, -2], [-3, -P + 1], [3, -P + 1]]) { const lp = poste2(night); lp.position.set(x, 0, z); G.add(lp); if (night) { const l = new THREE.PointLight(0xffc070, 10, 12, 1.6); l.position.set(x, 3.6, z); G.add(l); L.add(l, 10); } }
  for (const x of [-12.4, 12.4]) { const b = bangko({ haba: 2 }); b.position.set(x, 0, -P / 2 - .5); b.rotation.y = x < 0 ? PI / 2 : -PI / 2; G.add(b); }
  for (const [x, s] of [[-W / 2 - 2.2, 1.1], [W / 2 + 2.2, 1.15]]) { const t = puno({ seed: (x | 0) + 9, laki: s }); t.position.set(x, 0, -P / 2 - 1); G.add(t); }
  if (night) {
    const pl = new THREE.PointLight(0xffd9a0, 8, 12, 1.4); pl.position.set(0, plinth + 7.6, zF + 1.8); G.add(pl); L.add(pl, 8);
    for (const x of [-9, 9]) { const s = new THREE.SpotLight(0xffe2b0, 140, 40, .5, .8, 1.5); s.position.set(x * .6, .4, zF + 12); s.target.position.set(x, 4, zF); G.add(s, s.target); L.add(s, 140); }
  }
  const UD = G.userData;
  UD.pinto = dr.leaves; UD.buksanPinto = dr.open; UD.bandila = flag; UD.update = t => flag.userData.update(t); UD.sindi = L.sindi;
  UD.harapan = V(0, plinth, zF + 1.6); UD.hagdan = V(0, 0, zF + pd + 2.6); UD.loob = V(0, plinth, zF - 1.5);
  UD.plaza = V(0, 0, -P / 2); UD.bandilaPaa = V(-7.5, .4, -P / 2 + .4); UD.taas = plinth + 9.02 + 2.2;
  return G;
}

// barangayHall({ seed, oras, ilaw, pangalan, kulay, bakuran }): a small one-storey barangay hall (9 x 7 m) of painted
// concrete (kulay) on a raised floor: 'BARANGAY HALL' and the barangay's name (pangalan, default 'BRGY. SAN ROQUE') on
// the parapet, a steel door, grilled windows, an iron canopy on two posts over the front, a bulletin board, a bench and
// the flag on a pole at the left. Its front stands bakuran (2.5 m) behind the origin.
// userData: pinto + buksanPinto(k), bandila (update(t) waves it), sindi(k); spots: harapan (under the canopy at the
// door), loob, upuan (the bench's seat), bandilaPaa; update(t).
export function barangayHall(o = {}) {
  const r = rng(o.seed ?? 7), L = ilawan(o, r, 0xfff0d0);
  const W = 9, D = 7, H = 3.6, fl = .3, zF = -(o.bakuran ?? 2.5), night = L.frac > .3, G = new THREE.Group();
  const paint = pinturaMat(o.kulay ?? '#f1ede0'), blue = trimM('#2f5fa8'), yellow = trimM('#f0c419');
  const C = new THREE.Group(); C.position.y = fl; G.add(C);
  const wins = [[1.0, 1.0, 1.5, 1.2], [3.2, 1.0, 1.5, 1.2]], sw = [[0, 1.0, 1.5, 1.2]];
  const walls = apatNaPader({ w: W, d: D, h: H, th: .2, m: paint, tile: 2, harap: wins, kanan: sw, kaliwa: sw, likod: [], pinto: { harap: [[-2.2, .002, 1.0, 2.2]] } }, L, { hati: [1, 1], frameM: blue, sillM: blue, pick: () => L.pick() });
  walls.position.z = zF - D / 2; C.add(walls);
  G.add(box(W + .3, fl, D + .3, sementoM(), 0, fl / 2, zF - D / 2), box(2.0, fl / 2, .5, sementoM(), -2.2, fl / 4, zF + 2.4));
  G.add(box(W + .3, fl, 2.3, sementoM(), 0, fl / 2, zF + 1.15));
  C.add(box(W + .04, .9, .03, blue, 0, .45, zF + .016));                         // the blue dado
  for (const sx of [-1, 1]) C.add(box(.03, .9, D, blue, sx * (W / 2 + .016), .45, zF - D / 2));
  // grills over the windows
  const grill = mat('rehas-kulot#3b3b40', () => std(0x3b3b40, { alphaMap: T.rehas('kulot'), alphaTest: .5, side: THREE.DoubleSide, metalness: .3, roughness: .5 }));
  for (const [x, y, w, h] of wins) { const gm = mesh(new THREE.PlaneGeometry(w, h), grill, true, false); gm.position.set(x, y + h / 2, zF + .04); C.add(gm); }
  // the parapet with the sign
  C.add(box(W + .2, 1.4, .25, paint, 0, H + .7, zF + .02), box(W + .3, .12, .35, blue, 0, H + 1.42, zF + .02));
  for (const sx of [-1, 1]) C.add(box(.2, .5, D, paint, sx * (W / 2), H + .25, zF - D / 2));
  C.add(box(W, .2, D, sementoM(), 0, H + .1, zF - D / 2));
  karatula(C, 'BARANGAY HALL\n' + (o.pangalan ?? 'BRGY. SAN ROQUE'), 6.6, 1.1, .3, H + .72, zF + .16, { bg: '#2f5fa8', ink: '#ffffff', gilid: '#f0c419', ilaw: night ? .5 : 0, kapal: .04 });
  const seal = mesh(new THREE.CircleGeometry(.5, 24), mat('g-selyo-brgy', () => std(0xffffff, { map: selyoTex(o.pangalan ?? 'BRGY. SAN ROQUE'), roughness: .6 })), false); seal.position.set(-3.75, H + .72, zF + .16); C.add(seal);
  // the steel door
  const dg = new THREE.Group(); dg.position.set(-2.7, 0, zF - .1); C.add(dg);
  const steel = mat('g-bakal-asul', () => std(0x6a8fb8, { metalness: .4, roughness: .5 }));
  dg.add(box(.98, 2.18, .05, steel, .49, 1.09, 0)); for (const y of [.5, 1.1, 1.7]) dg.add(box(.8, .05, .03, trimM('#3e5f86'), .49, y, .04));
  // the canopy: iron sheet on two posts and a beam
  const cv = new THREE.Group(); cv.position.set(0, H - .45, zF); C.add(cv);
  const cs = box(W + .4, .05, 2.5, yeroM(0x8fa7b8), 0, 0, 1.2, { tile: 1.2 }); cs.rotation.x = .14; cv.add(cs);
  cv.add(box(W + .4, .12, .12, bakalM(0x3b3b40), 0, -.42, 2.2));
  for (const x of [-W / 2 + .2, W / 2 - .2]) C.add(rod(V(x, 0, zF + 2.2), V(x, H - .93, zF + 2.2), .05, bakalM(0x3b3b40), 8));
  // the bulletin board, a bench, a bulb
  const bb = mesh(new THREE.BoxGeometry(1.3, .8, .04), [blue, blue, blue, blue, mat('g-tablon', () => std(0xffffff, { map: tablonTex(), roughness: .9 })), blue]); bb.position.set(-3.75, 1.65, zF + .03); C.add(bb);
  const bench = bangko({ haba: 1.8 }); bench.position.set(2.1, 0, zF + .5); C.add(bench); bench.add(box(1.8, .3, .04, kahoyM(0x6b4528), 0, .75, -.16));
  C.add(box(.12, .1, .14, bakalM(), -1.3, 2.75, zF + .06));
  if (night) { const gl = glowSprite(0xfff0c8, 1.1, .9); gl.position.set(-1.3, 2.65, zF + .22); C.add(gl); L.add(gl, .9); const pl = new THREE.PointLight(0xfff0d0, 5, 8, 1.5); pl.position.set(-1.3, 2.5, zF + .9); C.add(pl); L.add(pl, 5); }
  const flag = bandila({ taas: 6.5 }); flag.position.set(-W / 2 - 1.4, 0, zF + 1.8); G.add(flag);
  G.add(box(.8, .3, .8, sementoM(), -W / 2 - 1.4, .15, zF + 1.8));
  const UD = G.userData;
  UD.pinto = dg; UD.buksanPinto = k => { dg.rotation.y = 1.4 * k; }; UD.bandila = flag; UD.update = t => flag.userData.update(t); UD.sindi = L.sindi;
  UD.harapan = V(-2.2, fl, zF + 1.2); UD.loob = V(-2.2, fl, zF - 1.4); UD.upuan = V(2.1, fl + .45, zF + .5); UD.bandilaPaa = V(-W / 2 - 1.4, 0, zF + 2.5);
  UD.taas = fl + H + 1.5;
  return G;
}

// paaralan({ seed, oras, ilaw, patyo, silid, pangalan, kulay, trim }): a two-storey public school: a row of classrooms
// (silid per floor, default 4, 7 m wide each) behind an open corridor with square columns and a parapet upstairs that
// carries the school's name (pangalan, default 'PAARALANG ELEMENTARYA NG SAN ISIDRO'); cream walls with green trim
// (kulay, trim), a door and two windows per classroom, a red iron hip roof, a concrete stair up the right end, a lawn in
// front (patyo: its depth, default 14 m) with a walk and the flagpole on a small stage. Origin: the lawn's front edge.
// userData: pinto[] (door hinges: ground floor left to right, then upstairs) + buksanPinto(k, i?) (all, or door i),
// bandila (update(t)), sindi(k); spots: silid[] (the corridor in front of each door, in the order of pinto), hagdan
// { baba, taas }, harapan (the walk at the corridor), bandilaPaa (in front of the flag stage); update(t).
export function paaralan(o = {}) {
  const r = rng(o.seed ?? 8), L = ilawan(o, r, 0xfff2d8);
  const N = o.silid ?? 4, Lb = N * 7, cor = 2.4, rd = 7, fh = 3.4, zF = -(o.patyo ?? 14), zR = zF - cor, night = L.frac > .3, G = new THREE.Group();
  const paint = pinturaMat(o.kulay ?? '#f1e8c8'), green = trimM(o.trim ?? '#2f7d4a'), sem = sementoM();
  const xs = Array.from({ length: N }, (_, i) => -Lb / 2 + 3.5 + i * 7);
  const fr = [], drs = [];
  for (const [f, y0] of [[0, .2], [1, fh]]) for (const x of xs) { fr.push([x + .3, y0 + .95, 1.7, 1.35], [x + 2.3, y0 + .95, 1.7, 1.35]); drs.push([x - 2.2, y0 + .002, 1.0, 2.2]); }
  const back = [0, 1].flatMap(f => xs.map(x => [x, f * fh + 1.6, 2.4, .9]));
  const walls = apatNaPader({ w: Lb, d: rd, h: 2 * fh, th: .2, m: paint, tile: 2, harap: fr, likod: back, kanan: [], kaliwa: [], pinto: { harap: drs } }, L, { hati: [3, 1], frameM: green, sillM: green, pick: () => L.pick(L.frac * .5) });
  walls.position.z = zR - rd / 2; G.add(walls);
  G.add(box(Lb + .6, .2, rd + cor + .4, sem, 0, .1, zR - rd / 2 + cor / 2));
  G.add(box(Lb + .12, .26, rd + cor, sem, 0, fh - .13, zR - rd / 2 + cor / 2));
  G.add(box(Lb + .12, .3, rd + cor + .1, paint, 0, 2 * fh + .15, zR - rd / 2 + cor / 2));
  G.add(box(Lb + .04, .9, .03, green, 0, .65, zR + .016), box(Lb + .04, .9, .03, green, 0, fh + .45, zR + .016));
  // the corridor: columns, beams, the parapet upstairs with the name
  for (let i = 0; i <= 2 * N; i++) { const x = -Lb / 2 + .15 + i * (Lb - .3) / (2 * N); G.add(box(.32, 2 * fh, .32, green, x, fh, zF + .16)); }
  for (const y of [fh - .25, 2 * fh - .2]) G.add(box(Lb + .1, .4, .25, paint, 0, y, zF + .13));
  G.add(box(Lb, 1.0, .15, paint, 0, fh + .5, zF + .1), box(Lb + .1, .1, .25, green, 0, fh + 1.03, zF + .1));
  karatula(G, o.pangalan ?? 'PAARALANG ELEMENTARYA NG SAN ISIDRO', Math.min(Lb - 4, 16), .62, 0, fh + .5, zF + .2, { bg: '#f7f2de', ink: '#1f5a36', gilid: '#2f7d4a', ilaw: night ? .3 : 0, kapal: .03 });
  // the doors (hinged at the left jamb, opening in)
  const pinto = [], silid = [];
  for (const [x, y] of drs.map(d => [d[0], d[1]])) {
    const hg = new THREE.Group(); hg.position.set(x - .5, y, zR - .12); G.add(hg);
    hg.add(box(.98, 2.18, .05, kahoyM(0x7a4a26), .49, 1.09, 0)); hg.add(box(.6, .5, .03, salaminM(), .49, 1.6, .03));
    pinto.push(hg); silid.push(V(x, y < 1 ? .2 : fh, zF - 1.0));
  }
  // the roof
  const roof = mesh(bubongGeo(Lb + 1.8, rd + cor + 1.8, 2.4, .22, 1.2), yeroM(0x9c3b2e)); roof.position.set(0, 2 * fh + .3 + .22, zR - rd / 2 + cor / 2); G.add(roof);
  // the stair up the right end: a landing at the corridor's end, one flight down along the end wall
  const xS = Lb / 2 + .85, nS = 20, rise = fh / nS, run = .28, z0 = zR - nS * run;
  const st = new THREE.Group(); G.add(st);
  st.add(box(1.7, .26, cor + .1, sem, xS, fh - .13, zF - cor / 2));
  for (let i = 0; i < nS; i++) st.add(box(1.4, rise * (i + 1), run, sem, xS, rise * (i + 1) / 2, z0 + i * run + run / 2));
  st.add(box(.32, fh, .32, green, Lb / 2 + 1.55, fh / 2, zF + .16));
  bake(st);
  const rail = bakalM(0x2f5a3a);
  G.add(rod(V(xS + .66, .95, z0), V(xS + .66, fh + .95, zR), .03, rail, 6), rod(V(xS + .66, fh + .95, zR), V(xS + .66, fh + .95, zF + .1), .03, rail, 6));
  for (let i = 0; i <= 5; i++) { const z = z0 + i * (zR - z0) / 5, y = rise * ((z - z0) / run); G.add(rod(V(xS + .66, y, z), V(xS + .66, y + .95, z), .02, rail, 6)); }
  // the lawn, the walk, the flag on its stage
  const P = -zF;
  G.add(box(Lb + 24, .06, P, damoM(), 0, .03, -P / 2, { tile: 4 }));
  G.add(box(2.4, .08, P, sem, 0, .04, -P / 2, { tile: 1.2 }), box(Lb + .6, .08, 1.6, sem, 0, .04, zF + .8, { tile: 1.2 }));
  const fz = -P * .42;
  const stage = mesh(new THREE.CylinderGeometry(2.2, 2.3, .45, 28), sem); stage.position.set(0, .225, fz); G.add(stage);
  const flag = bandila({ taas: 9 }); flag.position.set(0, .45, fz); G.add(flag);
  for (const [x, z, s] of [[-Lb / 2 - 4, -P * .5, 1.2], [Lb / 2 + 5, -P * .35, 1.1], [-Lb / 2 + 2, -2.5, .9]]) { const t = puno({ seed: (x | 0) + 21, laki: s }); t.position.set(x, 0, z); G.add(t); }
  if (night) for (const x of [-Lb / 4, Lb / 4]) { const l = new THREE.PointLight(0xfff2d8, 6, 10, 1.5); l.position.set(x, fh - .6, zF - 1.2); G.add(l); L.add(l, 6); const g2 = glowSprite(0xfff0c8, .9, .9); g2.position.set(x, fh - .5, zF - 1.2); G.add(g2); L.add(g2, .9); }
  const UD = G.userData;
  UD.pinto = pinto; UD.silid = silid; UD.bandila = flag; UD.update = t => flag.userData.update(t); UD.sindi = L.sindi;
  UD.buksanPinto = (k, i) => pinto.forEach((p, j) => { if (i == null || i === j) p.rotation.y = 1.45 * k; });
  UD.hagdan = { baba: V(xS, 0, z0 - .5), taas: V(xS, fh, zR + .3) };
  UD.harapan = V(0, .2, zF + 1.0); UD.bandilaPaa = V(0, 0, fz + 3.2); UD.taas = 2 * fh + 2.9;
  return G;
}

// ====================================================================================================================
// THE HOSPITAL, THE GAS STATION, THE COVERED COURT
// ====================================================================================================================
// ospital({ seed, oras, ilaw, palapag, pangalan, harap }): a provincial hospital: a white block (30 x 16 m, palapag
// floors of 3.6 m, default 5) with ribbon windows between sunshades (lit cool white at night), a teal stair tower, the
// name and a red cross on the roof (lit at night), a main entrance with a canopy in the middle, and on the right a
// one-storey emergency wing with a driveway canopy, a glowing EMERGENCY sign and sliding glass doors. Its front stands
// harap (10 m) behind the origin, with a driveway in front.
// userData: pinto [L, R] (the ER's sliding panels) + buksanPinto(k), sindi(k); spots: harapan (under the ER canopy
// at its doors), pasukan (the main entrance), loob (inside the ER doors), ambulansya (where an ambulance stops under the
// canopy, facing -x).
export function ospital(o = {}) {
  const r = rng(o.seed ?? 9), L = ilawan(o, r, 0xe6f0ff, tintedM);
  const nF = o.palapag ?? 5, fh = 3.6, W = 30, D = 16, H = nF * fh, zF = -(o.harap ?? 10), night = L.frac > .3, G = new THREE.Group();
  const white = trimM('#f3f4f2'), grey = trimM('#c9ccc8'), teal = trimM('#2a9a94'), sem = sementoM();
  const F = new THREE.Group(); G.add(F);
  F.add(box(W, H + .6, D, white, 0, (H + .6) / 2, zF - D / 2));
  // ribbon windows and sunshades round the block (the ground floor's front is the lobby)
  const faces = [[0, V(0, 0, zF), W], [PI / 2, V(W / 2, 0, zF - D / 2), D], [-PI / 2, V(-W / 2, 0, zF - D / 2), D]];
  for (const [ry, at, len] of faces) {
    const Fc = new THREE.Group(); Fc.rotation.y = ry; Fc.position.copy(at); F.add(Fc);
    const nb = Math.round(len / 3), bw = len / nb;
    for (let f = 0; f < nF; f++) {
      const y0 = f * fh;
      for (let i = 0; i < nb; i++) {
        const x = -len / 2 + (i + .5) * bw;
        if (ry === 0 && f === 0 && Math.abs(x) < 5) continue;
        const p = mesh(new THREE.PlaneGeometry(bw - .14, 1.9), f === 0 && ry === 0 ? L.pick(L.frac > 0 ? .9 : 0) : L.pick(), false); p.position.set(x, y0 + 2.05, .02); Fc.add(p);
        Fc.add(box(.14, 1.9, .1, grey, x - bw / 2, y0 + 2.05, .05, { cast: false }));
      }
      Fc.add(box(len + .02, .1, .7, grey, 0, y0 + 3.15, .35), box(len + .02, .12, .1, grey, 0, y0 + 1.05, .05));
    }
  }
  bake(F);
  // the stair tower on the left end, a parapet, the name and the cross on the roof
  G.add(box(4, H + 2.4, 4, teal, -W / 2 + 2.6, (H + 2.4) / 2, zF + .6));
  for (let f = 0; f < nF; f++) G.add(box(.9, 2.2, .05, tintedM(), -W / 2 + 2.6, f * fh + 1.9, zF + 2.63));
  G.add(box(W + .1, .8, .2, white, 0, H + 1.0, zF + .0), box(.2, .8, D, white, W / 2, H + 1.0, zF - D / 2), box(.2, .8, D, white, -W / 2, H + 1.0, zF - D / 2), box(W, .8, .2, white, 0, H + 1.0, zF - D));
  karatula(G, o.pangalan ?? 'OSPITAL NG BAYAN', 15, 1.7, 2.5, H + 2.4, zF - .9, { bg: '#ffffff', ink: '#1d5fa8', ilaw: night ? .8 : 0, kapal: .2 });
  const crossM = mat('g-pula-' + (night ? 1 : 0), () => std(0xd8282e, { emissive: 0xff2a2a, emissiveIntensity: night ? 1.6 : .05, roughness: .5 }));
  G.add(box(2.6, 2.6, .25, white, 12.4, H + 2.4, zF - .9));
  G.add(box(.7, 2.0, .1, crossM, 12.4, H + 2.4, zF - .72), box(2.0, .7, .1, crossM, 12.4, H + 2.4, zF - .72));
  for (const x of [-4, 9, 12.4]) G.add(box(.15, 1.6, .15, bakalM(), x, H + 1.2, zF - 1.1));
  // the main entrance: glass doors under a canopy
  G.add(box(10, 3.2, .1, salaminM(), 0, 1.6, zF + .03));
  for (let i = -2; i <= 2; i++) G.add(box(.1, 3.2, .14, grey, i * 2.5, 1.6, zF + .07));
  G.add(box(9, .4, 4, white, 0, 3.6, zF + 2), box(9.1, .1, 4.1, grey, 0, 3.4, zF + 2));
  for (const x of [-4.2, 4.2]) G.add(box(.35, 3.4, .35, white, x, 1.7, zF + 3.7));
  karatula(G, 'PASUKAN', 3.2, .5, 0, 4.05, zF + 4.03, { bg: '#1d5fa8', ink: '#ffffff', ilaw: night ? .6 : 0, kapal: .04 });
  // the emergency wing, its canopy and sign, the sliding doors
  const ex = W / 2 + 5.5;
  G.add(box(11, 4.6, 12, white, ex, 2.3, zF - 6), box(11.2, .4, 12.2, grey, ex, 4.6, zF - 6));
  G.add(box(4.2, 2.6, .08, salaminM(), ex, 1.3, zF + .02));
  const er = [], erM = mat('g-er-pinto', () => std(0xaad0e0, { roughness: .1, metalness: .2, transparent: true, opacity: .55, depthWrite: false }));
  for (const sx of [-1, 1]) { const pn = new THREE.Group(); pn.position.set(ex + sx * .6, 0, zF + .12); G.add(pn); pn.add(box(1.2, 2.4, .05, erM, 0, 1.2, 0, { cast: false }), box(1.24, .08, .08, grey, 0, 2.4, 0), box(.06, 2.4, .08, grey, sx * .6, 1.2, 0)); er.push([pn, sx]); }
  G.add(box(13, .5, 7, white, ex, 4.25, zF + 3.4), box(13.1, .1, 7.1, grey, ex, 3.97, zF + 3.4));
  for (const x of [ex - 6, ex + 6]) G.add(box(.4, 4, .4, white, x, 2, zF + 6.6));
  karatula(G, 'EMERGENCY', 6, .9, ex, 4.25, zF + 6.97, { bg: '#ffffff', ink: '#d8282e', gilid: '#d8282e', ilaw: night ? 1.2 : .25, kapal: .1 });
  if (night) {
    for (const [x, z] of [[ex - 3, zF + 3.4], [ex + 3, zF + 3.4], [0, zF + 2]]) { const pl = new THREE.PointLight(0xeef4ff, 12, 12, 1.5); pl.position.set(x, 3.4, z); G.add(pl); L.add(pl, 12); }
    const rl = new THREE.PointLight(0xff3030, 6, 10, 1.6); rl.position.set(ex, 4.3, zF + 8); G.add(rl); L.add(rl, 6);
  }
  // the driveway
  const dw = new THREE.PlaneGeometry(W + 26, -zF); dw.attributes.uv.array.forEach((v, i, a) => { a[i] = v * (i % 2 ? -zF : W + 26) / 4; });
  const asp = mesh(dw, mat('aspalto-m', () => std(0xffffff, { map: T.aspalto(), roughness: .95 })), false, true); asp.rotation.x = -PI / 2; asp.position.set(5, .01, zF / 2); G.add(asp);
  G.add(box(W + 26, .12, 1.6, sem, 5, .06, zF + .8, { tile: 1.2 }));
  const UD = G.userData;
  UD.pinto = er.map(e => e[0]); UD.buksanPinto = k => er.forEach(([pn, sx]) => { pn.position.x = ex + sx * (.6 + 1.15 * k); }); UD.sindi = L.sindi;
  UD.harapan = V(ex, 0, zF + 2.2); UD.pasukan = V(0, 0, zF + 2.4); UD.loob = V(ex, 0, zF - 1.5); UD.ambulansya = V(ex, 0, zF + 4.6);
  UD.taas = H + 3.3;
  return G;
}

// gasolinahan({ seed, oras, ilaw, pangalan, kulay }): a roadside gas station of our own brand (pangalan, default 'BAYAN
// GAS'; kulay: the brand colour, default teal): a 16 x 10 m canopy 5.2 m up on four columns with a lit ceiling, two
// pump islands along X (four pumps, nozzles and hoses), a price sign on a pylon, a small shop (BAYAN MART) behind, a
// concrete apron. Cars drive along X under the canopy; the origin is the apron's front edge (the road).
// userData: sindi(k); spots: bomba[] (where the attendant stands at each pump, facing +z), kotse[] (lane points
// beside the pumps where a car stops, facing +x: front lane at z -3, middle -7, back -11), harapan (the shop's door),
// tindahan (inside the shop).
const presyoTex = (name, kulay) => ctex('g-presyo-' + name + kulay, 256, 640, (g, w, h) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.fillStyle = kulay; g.fillRect(0, 0, w, 190);
  g.fillStyle = '#ffffff'; g.font = '900 52px Cap, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  name.split(' ').forEach((l, i, a) => g.fillText(l, w / 2, 95 + (i - (a.length - 1) / 2) * 56));
  const rows = [['DIESEL', '58.50'], ['UNLEADED', '62.10'], ['PREMIUM', '66.80']];
  rows.forEach(([n, p], i) => { const y = 230 + i * 135; g.fillStyle = '#1a1c20'; g.fillRect(14, y, w - 28, 112); g.fillStyle = '#ffd23a'; g.font = '900 30px Cap, sans-serif'; g.fillText(n, w / 2, y + 26); g.fillStyle = '#ff5a3a'; g.font = '900 52px Cap, sans-serif'; g.fillText(p, w / 2, y + 76); });
});
const bandaTex = (name, kulay) => ctex('g-banda-' + name + kulay, 1024, 64, (g, w, h) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.fillStyle = kulay; g.fillRect(0, h * .62, w, h * .38); g.fillStyle = '#f08a24'; g.fillRect(0, h * .52, w, h * .1);
  g.fillStyle = kulay; g.font = `900 ${h * .44}px Cap, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, w / 2, h * .28);
});
export function gasolinahan(o = {}) {
  const r = rng(o.seed ?? 10), L = ilawan(o, r, 0xfff2d8);
  const name = o.pangalan ?? 'BAYAN GAS', kc = o.kulay ?? '#14857f', night = L.frac > .3 || o.oras === 'hapon', G = new THREE.Group();
  const white = trimM('#f4f4f2'), brand = trimM(kc), sem = sementoM(), cz = -7;
  G.add(box(34, .06, 24, sem, 0, .03, -12, { tile: 1.5 }));
  // the canopy
  const band = std(0xffffff, { map: bandaTex(name, kc), emissive: 0xffffff, emissiveMap: bandaTex(name, kc), emissiveIntensity: night ? .5 : .05, roughness: .6 });
  const ceil = std(0xffffff, { emissive: 0xfff8ec, emissiveIntensity: night ? 1.2 : .25, roughness: .7 });
  L.add(band, .5); L.add(ceil, 1.2);
  const can = mesh(new THREE.BoxGeometry(16, .9, 10), [band, band, white, ceil, band, band]); can.position.set(0, 5.65, cz); G.add(can);
  for (const [x, z] of [[-2.9, -5], [2.9, -5], [-2.9, -9], [2.9, -9]]) G.add(box(.45, 5.2, .45, white, x, 2.6, z), box(.47, .9, .47, brand, x, .45, z));
  // the islands and pumps
  const bomba = [], kotse = [];
  const pumpM = trimM('#f7f7f5'), screen = std(0x111418, { emissive: 0x8fe0ff, emissiveIntensity: night ? 1.2 : .5, roughness: .3 }); L.add(screen, 1.2);
  for (const z of [-5, -9]) {
    G.add(box(6.6, .22, 1.2, sem, 0, .11, z), box(6.7, .06, 1.3, brand, 0, .22, z));
    for (const x of [-1.5, 1.5]) {
      const P = new THREE.Group(); P.position.set(x, .25, z); G.add(P);
      P.add(box(.8, 1.75, .45, pumpM, 0, .875, 0, { rounded: .04 }), box(.82, .3, .47, brand, 0, 1.62, 0, { rounded: .03 }));
      for (const s of [-1, 1]) { P.add(box(.42, .26, .02, screen, 0, 1.18, s * .235)); P.add(box(.12, .22, .1, bakalM(), s * .3, .8, s * .26)); P.add(rod(V(s * .3, .7, s * .3), V(s * .42, .05, s * .4), .02, bakalM(0x1a1a1a), 6)); }
      for (const s of [-1, 1]) { bomba.push(V(x + .9, 0, z + s * 1.0)); kotse.push(V(x, 0, z + s * 2)); }
    }
  }
  // the price pylon
  const py = new THREE.Group(); py.position.set(11.5, 0, -1.2); G.add(py);
  py.add(box(.3, 2, .3, bakalM(), -.6, 1, 0), box(.3, 2, .3, bakalM(), .6, 1, 0));
  const pm = std(0xffffff, { map: presyoTex(name, kc), emissive: 0xffffff, emissiveMap: presyoTex(name, kc), emissiveIntensity: night ? .7 : .04, roughness: .5 }); L.add(pm, .7);
  py.add(mesh(new THREE.BoxGeometry(2, 5, .4), [brand, brand, brand, brand, pm, pm])); py.children[py.children.length - 1].position.y = 4.5;
  // the shop
  const zs = -16;
  G.add(box(12, 3.6, 6, white, -3, 1.8, zs - 3), box(12.3, .7, 6.3, brand, -3, 3.95, zs - 3));
  karatula(G, 'BAYAN MART', 5, .55, -3, 3.95, zs + .19, { bg: kc, ink: '#ffffff', ilaw: night ? .6 : 0, kapal: .04 });
  const shopGlass = std(0xffffff, { map: tindahanTex(5), emissive: 0xffffff, emissiveMap: tindahanTex(5), emissiveIntensity: night ? .9 : .35, roughness: .3 });
  L.add(shopGlass, night ? .9 : .35);
  G.add(box(9, 2.6, .06, shopGlass, -3.5, 1.4, zs + .02));
  for (const x of [-8, -5.5, -3, -.5, 1.5]) G.add(box(.1, 2.6, .1, bakalM(0x3a3d42), x, 1.4, zs + .05));
  G.add(box(1.8, 2.3, .04, mat('g-er-pinto', () => std(0xaad0e0, { roughness: .1, metalness: .2, transparent: true, opacity: .55, depthWrite: false })), 1.95 + .5, 1.15, zs + .06));
  if (night) {
    for (const [x, z] of [[-4, cz], [4, cz]]) { const pl = new THREE.PointLight(0xfff6e8, 30, 16, 1.4); pl.position.set(x, 5, z); G.add(pl); L.add(pl, 30); }
    const sp = new THREE.PointLight(0xfff0d8, 6, 9, 1.5); sp.position.set(-3, 2.5, zs + 1.5); G.add(sp); L.add(sp, 6);
  }
  const UD = G.userData;
  UD.sindi = L.sindi; UD.bomba = bomba; UD.kotse = kotse; UD.harapan = V(2.4, 0, zs + 1.2); UD.tindahan = V(-3, 0, zs - 2.5);
  UD.taas = 7.2;
  return G;
}

// kort({ seed, oras, ilaw, pangalan, bakuran }): a barangay covered basketball court: a painted concrete court (28 x 15 m)
// under a curved iron roof on ten blue columns with curved trusses, two rings, three tiers of concrete bleachers along
// the back, a tarpaulin of the barangay league, the name on the front beam (pangalan, default 'BRGY. SAN ROQUE COVERED
// COURT'), floodlights under the roof (on at night). The court runs along X; its front edge is bakuran (2 m) behind the
// origin; the roof's top is ~10.5 m up.
// userData: sindi(k); spots: gitna (centre circle), ring[] (the free-throw line in front of each ring: left, right),
// upuan[] (bleacher seats, a few per tier), harapan (the court's front edge in the middle).
const kortTex = () => ctex('g-kort', 1024, 548, (g, w, h) => {
  const s = w / 28; g.fillStyle = '#2f7a5a'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#c4573a'; g.fillRect(0, h / 2 - 2.45 * s, 5.8 * s, 4.9 * s); g.fillRect(w - 5.8 * s, h / 2 - 2.45 * s, 5.8 * s, 4.9 * s);
  g.beginPath(); g.arc(w / 2, h / 2, 1.8 * s, 0, 7); g.fill();
  g.strokeStyle = '#f4f2ea'; g.lineWidth = .08 * s; g.strokeRect(g.lineWidth / 2, g.lineWidth / 2, w - g.lineWidth, h - g.lineWidth);
  g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke(); g.beginPath(); g.arc(w / 2, h / 2, 1.8 * s, 0, 7); g.stroke();
  for (const sd of [0, 1]) {
    const x0 = sd ? w : 0, d = sd ? -1 : 1, hx = x0 + d * 1.575 * s;
    g.strokeRect(sd ? w - 5.8 * s : 0, h / 2 - 2.45 * s, 5.8 * s, 4.9 * s);
    g.beginPath(); g.arc(x0 + d * 5.8 * s, h / 2, 1.8 * s, 0, 7); g.stroke();
    g.beginPath(); g.moveTo(x0, h / 2 - 6.6 * s); g.lineTo(x0 + d * 2.99 * s, h / 2 - 6.6 * s); g.stroke(); g.beginPath(); g.moveTo(x0, h / 2 + 6.6 * s); g.lineTo(x0 + d * 2.99 * s, h / 2 + 6.6 * s); g.stroke();
    const a = Math.acos(6.6 / 6.75); g.beginPath(); if (sd) g.arc(hx, h / 2, 6.75 * s, PI / 2 + a, PI * 1.5 - a); else g.arc(hx, h / 2, 6.75 * s, -PI / 2 + a, PI / 2 - a); g.stroke();
  }
  butil(g, w, h, 4000, rng(5), .06);
});
const tarpTex = (text) => ctex('g-tarp-' + text, 768, 192, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#1d3f8f'); gr.addColorStop(1, '#3a7bd5'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = '#f0c419'; g.beginPath(); g.moveTo(0, h); g.lineTo(w * .3, h); g.lineTo(w * .2, h * .7); g.lineTo(0, h * .75); g.fill();
  g.fillStyle = '#ffffff'; g.font = '900 64px Cap, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  text.split('\n').forEach((l, i, a) => g.fillText(l, w / 2, h / 2 + (i - (a.length - 1) / 2) * 70));
  g.fillStyle = '#f08a24'; g.beginPath(); g.arc(w - 90, h / 2, 50, 0, 7); g.fill(); g.strokeStyle = '#3a1a0a'; g.lineWidth = 5; g.beginPath(); g.arc(w - 90, h / 2, 50, 0, 7); g.moveTo(w - 140, h / 2); g.lineTo(w - 40, h / 2); g.moveTo(w - 90, h / 2 - 50); g.lineTo(w - 90, h / 2 + 50); g.stroke();
});
export function kort(o = {}) {
  const r = rng(o.seed ?? 11), L = ilawan(o, r, 0xfff6e8);
  const zc = -(o.bakuran ?? 2) - 9.5, night = L.frac > .3, G = new THREE.Group();
  const sem = sementoM(), blue = trimM('#2f5fa8'), Wc = 32, sp = 9.8, colH = 7;
  G.add(box(Wc, .2, 19.6, sem, 0, .1, zc, { tile: 1.5 }));
  const court = mesh(new THREE.PlaneGeometry(28, 15), mat('g-kort', () => std(0xffffff, { map: kortTex(), roughness: .7 })), false, true); court.rotation.x = -PI / 2; court.position.set(0, .205, zc); G.add(court);
  // columns, beams, the curved roof and its trusses
  const xs = [-14, -7, 0, 7, 14];
  for (const x of xs) for (const s of [-1, 1]) G.add(box(.45, colH, .45, blue, x, colH / 2, zc + s * sp));
  for (const s of [-1, 1]) G.add(box(Wc + .4, .5, .3, blue, 0, colH - .25, zc + s * sp));
  const chord = 2 * sp + 1.6, rise = 3.5, R = (chord * chord / 4 + rise * rise) / (2 * rise), th = 2 * Math.asin(chord / 2 / R), cy = colH + rise - R;
  // a cylinder strip about X, its arc's middle straight up; the iron's ridges run down the curve
  const rg = new THREE.CylinderGeometry(R, R, Wc + 1.4, 40, 1, true, -th / 2, th);
  const ruv = rg.attributes.uv; for (let i = 0; i < ruv.count; i++) { const u = ruv.getX(i), v = ruv.getY(i); ruv.setXY(i, v * (Wc + 1.4) / 1.2, u * th * R / 1.2); }
  rg.rotateZ(-PI / 2); rg.rotateX(-PI / 2);
  const roofM = mat('g-yero-kort', () => std(0x9aa6ae, { map: T.yero(), metalness: .35, roughness: .55, side: THREE.DoubleSide }));
  const roof = mesh(rg, roofM); roof.position.set(0, cy, zc); G.add(roof);
  for (const x of xs) { const tr = mesh(new THREE.TorusGeometry(R - .3, .09, 6, 40, th), blue); tr.rotation.set(0, PI / 2, PI / 2 - th / 2); tr.position.set(x, cy, zc); G.add(tr); }
  // the rings
  const rings = [];
  for (const s of [-1, 1]) { const rr = ring(); rr.position.set(s * 14.9, .2, zc); rr.rotation.y = -s * PI / 2; G.add(rr); rings.push(V(s * (14 - 5.8 + .3), .2, zc)); }
  // the bleachers along the back, a tarpaulin over them, the name on the front beam
  const upuan = [];
  for (let i = 0; i < 3; i++) { G.add(box(26, .45 * (i + 1), .7, sem, 0, .2 + .45 * (i + 1) / 2, zc - 7.9 - i * .7)); for (const x of [-8, -3, 2, 7]) upuan.push(V(x + i, .2 + .45 * (i + 1), zc - 7.9 - i * .7)); }
  const tarp = mesh(new THREE.PlaneGeometry(9, 2.25), mat('g-tarp-liga', () => std(0xffffff, { map: tarpTex('LIGA NG BARANGAY\n2026'), roughness: .8, side: THREE.DoubleSide })), false); tarp.position.set(0, 4.4, zc - sp - .3); G.add(tarp);
  G.add(rod(V(-4.6, 5.55, zc - sp - .3), V(4.6, 5.55, zc - sp - .3), .015, bakalM(), 4));
  karatula(G, o.pangalan ?? 'BRGY. SAN ROQUE COVERED COURT', 14, 1.0, 0, colH - .95, zc + sp + .2, { bg: '#f7f2de', ink: '#1d3f8f', gilid: '#2f5fa8', ilaw: night ? .4 : 0, kapal: .05 });
  // floodlights under the roof
  const fm = mat('g-flood-' + (night ? 1 : 0), () => std(0xffffff, { emissive: 0xfff6e8, emissiveIntensity: night ? 2.5 : .05 }));
  for (const x of [-10.5, -3.5, 3.5, 10.5]) for (const s of [-1, 1]) { const f = box(.6, .25, .4, fm, x, colH + .5, zc + s * 4.5, { cast: false }); G.add(f); }
  if (night) for (const x of [-8, 0, 8]) { const pl = new THREE.PointLight(0xfff6e8, 40, 22, 1.3); pl.position.set(x, colH, zc); G.add(pl); L.add(pl, 40); }
  const UD = G.userData;
  UD.sindi = L.sindi; UD.gitna = V(0, .2, zc); UD.ring = rings; UD.upuan = upuan; UD.harapan = V(0, .2, zc + 7.9);
  UD.taas = colH + rise;
  return G;
}

// ====================================================================================================================
// THE CITY: MALL AND CONDO; THE RICH FAMILY'S HOUSE
// ====================================================================================================================
const panelTex = (c) => ctex('g-panel-' + c, 256, 256, (g, w, h) => {      // cladding panels, 4 m: thin joints
  g.fillStyle = c; g.fillRect(0, 0, w, h); butil(g, w, h, 1500, rng(3), .05);
  g.strokeStyle = 'rgba(0,0,0,.16)'; g.lineWidth = 3; for (const k of [0, .5]) { g.beginPath(); g.moveTo(k * w, 0); g.lineTo(k * w, h); g.moveTo(0, k * h); g.lineTo(w, k * h); g.stroke(); }
});
const panelM = (c) => mat('g-panel-' + c, () => std(0xffffff, { map: panelTex(c), roughness: .6 }));
const kurtinaTex = (lit) => ctex('g-kurtina-' + (lit ? 1 : 0), 256, 256, (g, w, h) => {   // a glass curtain wall, 4 m: mullions
  if (lit) { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ffe0a8'); gr.addColorStop(1, '#ffb866'); g.fillStyle = gr; }
  else { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#8fb3c8'); gr.addColorStop(.6, '#3d5e72'); gr.addColorStop(1, '#2c4656'); g.fillStyle = gr; }
  g.fillRect(0, 0, w, h);
  if (!lit) { g.fillStyle = 'rgba(255,255,255,.16)'; g.beginPath(); g.moveTo(0, h * .7); g.lineTo(w * .7, 0); g.lineTo(w, 0); g.lineTo(0, h); g.fill(); }
  g.fillStyle = lit ? '#3a3026' : '#cfd6da'; for (let i = 0; i <= 4; i++) { g.fillRect(i * w / 4 - 3, 0, 6, h); g.fillRect(0, i * h / 4 - 3, w, 6); }
});
const tindahanTex = (k) => ctex('g-paninda-' + k, 256, 192, (g, w, h) => {      // a lit shop window: racks of goods (UV 0..1)
  const r = rng(40 + k), base = ['#fff3e0', '#eef6ff', '#fff0f4', '#f2ffe8'][k % 4]; g.fillStyle = base; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(0, h * .78, w, h * .22);
  for (let s = 0; s < 3; s++) { const y = 24 + s * 52; g.fillStyle = '#c9c2b8'; g.fillRect(8, y + 38, w - 16, 5); for (let i = 0; i < 9; i++) { g.fillStyle = ['#d8434a', '#2f6fb5', '#f0b429', '#3f9b5a', '#8a5cc2', '#f07f3c'][(i + s + k) % 6]; const bw = 14 + r() * 8; g.fillRect(14 + i * 26, y + 38 - (20 + r() * 16), bw, 20 + r() * 16); } }
  g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.moveTo(w * .1, h); g.lineTo(w * .3, h); g.lineTo(w * .55, 0); g.lineTo(w * .35, 0); g.fill();
});
const adTex = (text, c1, c2) => ctex('g-ad-' + text, 512, 256, (g, w, h) => {      // a made-up billboard (UV 0..1)
  const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, c1); gr.addColorStop(1, c2); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,.18)'; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(w * .85, h * .5, 30 + i * 34, 0, 7); g.fill(); }
  g.fillStyle = '#ffffff'; g.font = '900 72px Cap, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
  text.split('\n').forEach((l, i, a) => { g.font = `900 ${i ? 44 : 84}px Cap, sans-serif`; g.fillText(l, 36, h / 2 + (i - (a.length - 1) / 2) * 86); });
  g.strokeStyle = '#ffffff'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
});
// mall({ seed, oras, ilaw, pangalan, w, d, harap }): a city mall: a big box (w 48 x d 30 x 16 m) clad in light panels
// with a glass atrium in the middle of the front under a dark band carrying the name (pangalan, default 'BAYAN MALL'),
// lit shop windows with small signs along the ground floor under a long canopy, sliding glass doors under an entrance
// canopy, a billboard, LED strips along the edges (on at night), plant boxes on the front apron. Its front stands harap
// (8 m) behind the origin.
// userData: pinto [L, R] (the sliding panels) + buksanPinto(k), sindi(k); spots: harapan (outside the doors), loob
// (inside), tindahan[] (in front of each shop window).
export function mall(o = {}) {
  const r = rng(o.seed ?? 12), L = ilawan(o, r, 0xffe8c8, tintedM);
  const W = o.w ?? 48, D = o.d ?? 30, Hm = 16, zF = -(o.harap ?? 8), night = L.frac > .3, G = new THREE.Group();
  const clad = panelM('#e4e2dc'), darkP = panelM('#3a3f46'), sem = sementoM();
  const B = new THREE.Group(); G.add(B);
  B.add(box(W, Hm, D, clad, 0, Hm / 2, zF - D / 2, { tile: 4 }));
  B.add(box(W + .3, .8, D + .3, darkP, 0, Hm + .4, zF - D / 2, { tile: 4 }));
  for (const [x, z, w, d, h] of [[-12, -8, 6, 4, 2.2], [10, -18, 8, 5, 3], [16, -10, 4, 4, 1.8]]) B.add(box(w, h, d, trimM('#b9bcbf'), x, Hm + .8 + h / 2, zF + z));
  // the atrium
  const glass = std(0xffffff, { map: kurtinaTex(false), roughness: .15, metalness: .3 });
  const glassLit = std(0xffffff, { map: kurtinaTex(true), emissive: 0xffffff, emissiveMap: kurtinaTex(true), emissiveIntensity: 1.1, roughness: .3 });
  L.add(glassLit, 1.1);
  const atM = night ? glassLit : glass;
  const at = box(14, 12.3, 4, atM, 0, 6.15, zF + 2, { tile: 4 }); B.add(at);
  B.add(box(14.4, 2.6, 4.4, darkP, 0, 13.6, zF + 2, { tile: 4 }));
  karatula(B, o.pangalan ?? 'BAYAN MALL', 12, 1.9, 0, 13.6, zF + 4.25, { bg: '#3a3f46', ink: '#ffd23a', ilaw: night ? 1.2 : .15, kapal: .04 });
  // shop windows along the ground floor, small signs, the long canopy
  const names = ['DAMIT', 'SAPATOS', 'KAPEHAN', 'GADYET', 'PANSITERYA', 'LIBRO', 'PABANGO', 'LARUAN'], tindahan = [];
  let k = 0;
  for (const side of [-1, 1]) for (let x = 8.5; x + 4.6 < W / 2; x += 5.6) {
    const cx = side * (x + 2.3), sm = std(0xffffff, { map: tindahanTex(k), emissive: 0xffffff, emissiveMap: tindahanTex(k), emissiveIntensity: night ? 1.0 : .45, roughness: .3 });
    L.add(sm, night ? 1.0 : .45);
    B.add(box(4.6, 3.2, .1, sm, cx, 1.7, zF + .05, { cast: false }));
    B.add(box(.3, 3.6, .3, darkP, cx + 2.45, 1.8, zF + .15));
    karatula(B, names[k % names.length], 3.4, .55, cx, 3.75, zF + .14, { bg: ['#d8434a', '#2f6fb5', '#3f9b5a', '#8a5cc2'][k % 4], ink: '#ffffff', ilaw: night ? .8 : .1, kapal: .04 });
    tindahan.push(V(cx, 0, zF + 1.4)); k++;
  }
  B.add(box(W, .45, 1.8, darkP, 0, 4.45, zF + .9, { tile: 4 }));
  // the entrance: sliding doors, a canopy over them
  const doorM = mat('g-er-pinto', () => std(0xaad0e0, { roughness: .1, metalness: .2, transparent: true, opacity: .55, depthWrite: false }));
  const pinto = [];
  for (const sx of [-1, 1]) { const pn = new THREE.Group(); pn.position.set(sx * .8, 0, zF + 4.12); B.add(pn); pn.add(box(1.6, 2.7, .05, doorM, 0, 1.35, 0, { cast: false }), box(1.64, .08, .08, bakalM(), 0, 2.7, 0)); pinto.push([pn, sx]); }
  B.add(box(4, 3.0, .06, mat('g-loob-mall', () => std(0x2a2622, { emissive: 0xffd9a8, emissiveIntensity: .6 })), 0, 1.5, zF + 4.03));
  B.add(box(9, .35, 3, darkP, 0, 3.5, zF + 5.5), box(9.1, .06, 3.1, mat('g-ilaw-kisame', () => std(0xffffff, { emissive: 0xfff2dc, emissiveIntensity: .8 })), 0, 3.31, zF + 5.5));
  for (const x of [-4.2, 4.2]) B.add(rod(V(x, 0, zF + 6.8), V(x, 3.4, zF + 6.8), .1, bakalM(0x3a3f46), 10));
  // a billboard on the facade, LED strips
  const ad = std(0xffffff, { map: adTex('BIG SALE\n50% OFF SA LAHAT', '#e0245e', '#f08a24'), emissive: 0xffffff, emissiveMap: adTex('BIG SALE\n50% OFF SA LAHAT', '#e0245e', '#f08a24'), emissiveIntensity: night ? .9 : .05, roughness: .6 });
  L.add(ad, .9);
  B.add(box(13, 6.5, .3, darkP, 15.5, 10.5, zF + .2)); const adP = mesh(new THREE.PlaneGeometry(12.4, 6.0), ad, false); adP.position.set(15.5, 10.5, zF + .36); B.add(adP);
  const led = mat('g-led-' + (night ? 1 : 0), () => std(0x7fe8ff, { emissive: 0x5fd8ff, emissiveIntensity: night ? 2.4 : 0, roughness: .4 }));
  B.add(box(W + .4, .12, .12, led, 0, Hm + .82, zF + .18, { cast: false }));
  for (const sx of [-1, 1]) B.add(box(.12, 12.3, .12, led, sx * 7.06, 6.15, zF + 4.06, { cast: false }));
  // the apron and plant boxes
  G.add(box(W + 10, .08, -zF, sem, 0, .04, zF / 2, { tile: 1.5 }));
  for (const x of [-18, -12, 12, 18]) { G.add(box(2.4, .6, 1.2, trimM('#8a8f96'), x, .3, zF / 2)); const h1 = halaman({ seed: x + 30 }); h1.position.set(x - .5, .3, zF / 2); h1.scale.setScalar(1.6); G.add(h1); const h2 = halaman({ seed: x + 31 }); h2.position.set(x + .5, .3, zF / 2); h2.scale.setScalar(1.4); G.add(h2); }
  if (night) for (const x of [-14, 0, 14]) { const pl = new THREE.PointLight(0xfff0dc, 18, 16, 1.4); pl.position.set(x, 4, zF + 3); G.add(pl); L.add(pl, 18); }
  const UD = G.userData;
  UD.pinto = pinto.map(p => p[0]); UD.buksanPinto = k2 => pinto.forEach(([pn, sx]) => { pn.position.x = sx * (.8 + 1.5 * k2); }); UD.sindi = L.sindi;
  UD.harapan = V(0, 0, zF + 6); UD.loob = V(0, 0, zF + 1.5); UD.tindahan = tindahan; UD.taas = Hm + 3.8;
  return G;
}

// condo({ seed, oras, ilaw, palapag, pangalan, simple, w, d, harap, kulay }): a residential tower: a podium of three
// floors (a glass lobby with the name, pangalan, default 'THE BAYAN RESIDENCES', and a parking screen above it) under a
// tower of palapag floors in all (default 28, 3.1 m each) whose windows are a texture per face (seed: which are lit at
// night), balconies down the front (simple: none, for far skylines), a crown with a lit band and a red light that
// blinks. The podium's front stands harap (6 m) behind the origin; ~(10 + (palapag - 3) * 3.1 + 4) m high.
// userData: sindi(k), update(t) (the red light), balkonahe(f) (a spot on floor f's balcony, 0 = the lowest tower
// floor; local, like every spot), harapan (outside the lobby), taas.
const toreTex = (cols, rows, kulay, seed, lit, emit) => ctex(`g-tore-${cols}x${rows}-${kulay}-${seed}-${emit ? Math.round(lit * 100) : 'm'}`, cols * 24, rows * 32, (g, w, h) => {
  const r = rng(seed * 7 + cols), cw = 24, chh = 32;
  g.fillStyle = emit ? '#000000' : kulay; g.fillRect(0, 0, w, h);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = i * cw + 3, y = j * chh + 7, ww = cw - 6, hh = chh - 12, on = r() < lit, warm = r();
    if (emit) { if (on) { g.fillStyle = warm < .7 ? '#ffd9a0' : warm < .9 ? '#fff2dc' : '#cfe4ff'; g.fillRect(x, y, ww, hh); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x + ww * (r() < .5 ? 0 : .6), y, ww * .4, hh); } }
    else { const gr = g.createLinearGradient(x, y, x + ww, y + hh); gr.addColorStop(0, '#6f8fa3'); gr.addColorStop(1, '#2c3e4c'); g.fillStyle = gr; g.fillRect(x, y, ww, hh); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x, y + hh, ww, 2); }
  }
});
export function condo(o = {}) {
  const seed = o.seed ?? 13, r = rng(seed), L = ilawan(o, r, 0xffe0b0, tintedM);
  const W = o.w ?? 20, D = o.d ?? 16, nT = Math.max(2, (o.palapag ?? 28) - 3), fh = 3.1, Hp = 10, Ht = nT * fh, zF = -(o.harap ?? 6), night = L.frac > .3, G = new THREE.Group();
  const kulay = o.kulay ?? ['#d9d4ca', '#c9ced3', '#e2d8c6', '#bfc6c9'][seed % 4];
  const wall = panelM(kulay), darkP = panelM('#3a3f46');
  // the podium
  const PW = W + 6, PD = D + 6;
  G.add(box(PW, Hp - 4.2, PD, panelM('#8e949a'), 0, 4.2 + (Hp - 4.2) / 2, zF - PD / 2, { tile: 4 }));
  const lobby = night || L.frac > 0 ? std(0x231a16, { emissive: 0xffe2b8, emissiveMap: kurtinaTex(true), emissiveIntensity: 1.0 }) : std(0xffffff, { map: kurtinaTex(false), roughness: .15, metalness: .3 });
  if (lobby.emissiveMap) L.add(lobby, 1.0);
  G.add(box(PW - .4, 4.2, PD - .4, lobby, 0, 2.1, zF - PD / 2, { tile: 4 }));
  G.add(box(PW + .2, .5, PD + .2, darkP, 0, 4.35, zF - PD / 2));
  if (!o.simple) {
    const louv = new THREE.Group(); G.add(louv);
    for (let y = 5; y < Hp - .3; y += .5) louv.add(box(PW + .1, .12, .3, darkP, 0, y, zF + .05, { cast: false }));
    bake(louv);
    karatula(G, o.pangalan ?? 'THE BAYAN RESIDENCES', 10, .9, 0, 3.4, zF + .1, { bg: '#2a2d33', ink: '#e8d3a0', ilaw: night ? .9 : .1, kapal: .05 });
    G.add(box(8, .3, 2.6, darkP, 0, 3.1, zF + 1.3));
  }
  // the tower
  const tz = zF - 3 - D / 2, frac = L.frac * .75;
  const colsF = Math.round(W / 2.6), colsS = Math.round(D / 2.6);
  const tm = (cols) => std(0xffffff, { map: toreTex(cols, nT, kulay, seed, frac, false), emissive: 0xffffff, emissiveMap: toreTex(cols, nT, kulay, seed, frac, true), emissiveIntensity: night ? 1.2 : 0, roughness: .55 });
  const fM = tm(colsF), sM = tm(colsS); L.add(fM, night ? 1.2 : 0); L.add(sM, night ? 1.2 : 0);
  const tower = mesh(new THREE.BoxGeometry(W, Ht, D), [sM, sM, wall, wall, fM, fM]); tower.position.set(0, Hp + Ht / 2, tz); G.add(tower);
  // balconies down the front
  if (!o.simple) {
    const bal = new THREE.Group(); G.add(bal);
    for (let f = 1; f < nT; f++) bal.add(box(W - 2, .14, 1.3, wall, 0, Hp + f * fh, tz + D / 2 + .65, { cast: false }), box(W - 2, .06, .06, bakalM(), 0, Hp + f * fh + 1.0, tz + D / 2 + 1.27, { cast: false }));
    bake(bal);
    const rail = mesh(new THREE.BoxGeometry(W - 2, .9, .03), mat('g-rail-salamin', () => std(0x9fc4d4, { transparent: true, opacity: .35, roughness: .1, depthWrite: false })), false, false);
    for (let f = 1; f < nT; f++) { const rr = rail.clone(); rr.position.set(0, Hp + f * fh + .55, tz + D / 2 + 1.28); G.add(rr); }
  }
  // the crown and its red light
  const top = Hp + Ht;
  G.add(box(W + .6, 3.2, D + .6, darkP, 0, top + 1.6, tz, { tile: 4 }));
  const band = mat('g-led-ginto-' + (night ? 1 : 0), () => std(0xffe0a0, { emissive: 0xffc870, emissiveIntensity: night ? 2.2 : 0, roughness: .4 }));
  G.add(box(W + .7, .25, D + .7, band, 0, top + 2.6, tz, { cast: false }));
  G.add(rod(V(W / 2 - 2, top + 3.2, tz), V(W / 2 - 2, top + 6.5, tz), .06, bakalM(), 6));
  const red = std(0xff2020, { emissive: 0xff2020, emissiveIntensity: 2 }); const rl = mesh(new THREE.SphereGeometry(.15, 10, 8), red, false); rl.position.set(W / 2 - 2, top + 6.6, tz); G.add(rl);
  const rg = glowSprite(0xff3030, 1.6, .9); rg.position.copy(rl.position); G.add(rg);
  const UD = G.userData;
  UD.sindi = L.sindi; UD.taas = top + 6.7; UD.harapan = V(0, 0, zF + 2);
  UD.update = t => { const on = (t % 1.6) < .7 ? 1 : .08; red.emissiveIntensity = 2 * on; rg.material.opacity = .9 * on; };
  UD.balkonahe = f => V(-W / 4, Hp + (f + 1) * fh, tz + D / 2 + .7);
  return G;
}

// mansyon({ seed, oras, ilaw, kulay }): a modern rich family's house on a 22 x 20 m lot: a white front wall with a
// wide slatted gate for the car and a small gate beside it, a lawn, a two-storey house of flat-roofed white boxes (kulay)
// with big glass walls, the wood-clad upper floor cantilevered over the carport and the entrance, a tall pivot door
// beside a stone panel, an upstairs balcony with a glass rail. Lit warm at night (glass, downlights, wall lights).
// The front wall stands on the lot front (z = 0); ~7 m high.
// userData: gate [L, R] (hinges) + buksanGate(k) (they swing in), pinto (the pivot door) + buksanPinto(k), sindi(k);
// spots: harapan (the street at the gate), bakuran (just inside it), pintuan (at the front door), balkonahe (on the
// balcony), garahe (where the car parks, facing +z), sala (inside the glass wall).
export function mansyon(o = {}) {
  const r = rng(o.seed ?? 14), L = ilawan(o, r, 0xffd8a0, tintedM);
  const night = L.frac > .3, G = new THREE.Group(), zH = -9.5;
  const white = pinturaMat(o.kulay ?? '#f4f3ef'), grey = trimM('#3d4045'), wood = mat('g-kahoy-cladding', () => std(0xffffff, { map: tabingTex('#8a5a34'), roughness: .7 })), sem = sementoM();
  const glassLit = std(0x231a16, { emissive: 0xffd8a0, emissiveMap: glowTex(), emissiveIntensity: 1.25, roughness: .3 }); L.add(glassLit, 1.25);
  const glass = L.frac > 0 ? glassLit : tintedM();
  const railM = mat('g-rail-salamin', () => std(0x9fc4d4, { transparent: true, opacity: .35, roughness: .1, depthWrite: false }));
  // the front wall, its posts, the gates
  for (const [x0, x1] of [[-11, -9.65], [-4.35, -1.15], [.15, 11]]) G.add(box(x1 - x0, 2.2, .25, white, (x0 + x1) / 2, 1.1, -.12), box(x1 - x0 + .04, .1, .35, grey, (x0 + x1) / 2, 2.25, -.12));
  for (const x of [-9.5, -4.5, -1, 0]) G.add(box(.3, 2.5, .4, grey, x, 1.25, -.12));
  for (const sx of [-1, 1]) G.add(box(.25, 2.2, 20, white, sx * 11, 1.1, -10));
  const slats = (Gr, w, h, s = 1) => { for (let y = .1; y < h; y += .16) Gr.add(box(w, .1, .05, wood, s * w / 2, y + .05, 0, { cast: false })); Gr.add(box(.06, h, .07, grey, s * .03, h / 2, 0), box(.06, h, .07, grey, s * (w - .03), h / 2, 0), box(w, .06, .07, grey, s * w / 2, h, 0)); };
  const gate = [];
  for (const [hx, sx] of [[-9.35, 1], [-4.65, -1]]) { const hg = new THREE.Group(); hg.position.set(hx, 0, -.12); G.add(hg); slats(hg, 2.33, 2.0, sx); gate.push([hg, sx]); }
  const ped = new THREE.Group(); ped.position.set(-.85, 0, -.12); G.add(ped); slats(ped, .7, 2.0);
  karatula(G, `${(o.seed ?? 14) * 7 + 21}`, .5, .3, 1.2, 1.7, .02, { bg: '#3d4045', ink: '#f4f3ef', kapal: .03 });
  // the yard: lawn, the drive, stepping stones
  G.add(box(21.6, .05, 19.7, damoM(), 0, .025, -10, { tile: 4 }), box(5, .08, 12, sem, -7, .045, -6, { tile: 1.2 }));
  for (let i = 0; i < 8; i++) G.add(box(.9, .07, .55, sem, -.5 - i * .23, .045, -1 - i * 1.05));
  for (const [x, z] of [[9.5, -2], [6, -1.4], [10, -18]]) { const h = halaman({ seed: Math.round(Math.abs(x * 3)) }); h.position.set(x, 0, z); h.scale.setScalar(1.5); G.add(h); }
  // the ground floor: a white box with a glass wall, a stone panel and the pivot door
  G.add(box(13, 3.4, 9, white, 2, 1.7, zH - 4.5));
  G.add(box(9.2, 2.9, .06, glass, 3.6, 1.55, zH + .03));
  for (const x of [-1, 1.3, 3.6, 5.9, 8.2]) G.add(box(.07, 2.9, .1, grey, x, 1.55, zH + .06));
  G.add(box(1.5, 3.4, .3, mat('g-bato-slate', () => std(0xffffff, { map: batoTex('#6f6a64'), roughness: .9 })), -3.75, 1.7, zH + .15));
  const pv = new THREE.Group(); pv.position.set(-2.85, 0, zH + .05); G.add(pv);
  pv.add(box(1.4, 2.9, .08, wood, .7, 1.45, 0), box(.05, 1.2, .06, grey, 1.2, 1.3, .07));
  // the upper floor over the carport and the door, wood-clad, a band of glass, a balcony
  const uz = zH - 3.8;
  G.add(box(16, 3.2, 9.5, white, -1.5, 5.0, uz));
  G.add(box(16.04, 3.2, .06, wood, -1.5, 5.0, uz + 4.78));
  G.add(box(8, 2.4, .06, glass, -1, 5.0, uz + 4.82));
  for (const x of [-5, -3, -1, 1, 3]) G.add(box(.07, 2.4, .1, grey, x, 5.0, uz + 4.85));
  G.add(box(16.6, .3, 10.1, white, -1.5, 6.75, uz), box(16.7, .08, 10.2, grey, -1.5, 6.94, uz));
  G.add(box(8, .2, 1.6, white, -1, 3.5, uz + 5.55));
  G.add(box(8, 1.0, .03, railM, -1, 4.1, uz + 6.33, { cast: false }), box(8, .05, .06, grey, -1, 4.62, uz + 6.33));
  for (const x of [-9.2, -5]) G.add(box(.22, 3.4, .22, grey, x, 1.7, uz + 4.4));
  // lights: downlights under the overhang, wall lamps on the front wall
  const dl = mat('g-downlight', () => std(0xffffff, { emissive: 0xfff0d0, emissiveIntensity: night ? 2.2 : .2 }));
  for (const x of [-8, -6, -2.2, 1, 4]) G.add(box(.18, .02, .18, dl, x, 3.38, uz + (x < -4 ? 2 : 4.5), { cast: false }));
  for (const x of [-10.6, -5.8, 3, 10.6]) G.add(box(.14, .3, .1, grey, x, 1.6, .06));
  if (night) {
    for (const [x, y, z, I] of [[3.6, 2.6, zH + 1.8, 8], [-2.2, 2.9, zH + 1.0, 5], [-7, 2.8, zH - 1, 6], [-1, 4.6, uz + 6, 6]]) { const pl = new THREE.PointLight(0xffd8a0, I, 9, 1.5); pl.position.set(x, y, z); G.add(pl); L.add(pl, I); }
    for (const x of [-10.6, -5.8, 3, 10.6]) { const gl = glowSprite(0xffd090, .8, .8); gl.position.set(x, 1.6, .2); G.add(gl); L.add(gl, .8); }
  }
  const UD = G.userData;
  UD.gate = gate.map(g2 => g2[0]); UD.buksanGate = k => gate.forEach(([hg, sx]) => { hg.rotation.y = sx * 1.45 * k; });
  UD.pinto = pv; UD.buksanPinto = k => { pv.rotation.y = 1.3 * k; }; UD.sindi = L.sindi;
  UD.harapan = V(-7, 0, 1.6); UD.bakuran = V(-7, 0, -1.4); UD.pintuan = V(-2.1, 0, zH + 1.3);
  UD.balkonahe = V(-1, 3.6, uz + 5.7); UD.garahe = V(-7, 0, zH - 2); UD.sala = V(3.6, 0, zH - 1.5); UD.taas = 6.95;
  return G;
}
