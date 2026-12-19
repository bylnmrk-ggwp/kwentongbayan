import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { umupo, tumayo, humiga, bumangon, saKama } from '../src/kilos.js';
import { upoTayo, upoY, paaHarap, piliView, UPO_VIEWS, VIEWS, harapPaaLalim, HIGA_LALIM, HIGA_IKLI, kamaHalo } from '../src/lakad.js';
import * as lakad from '../src/lakad.js';

// a canvas stand-in (as in kama.test.mjs): gamit.js builds a banig in node, nothing is drawn
const wala = new Proxy(function () {}, {
  get: (_, k) => k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : wala,
  apply: () => wala, set: () => true,
});
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => wala }) };
const { banig } = await import('../src/gamit.js');

// a stand-in person as in lakad.test.mjs, seated hips .25 m over the root
const BINTI = .567;
const fake = (o = {}) => ({
  root: { position: { x: 0, y: .3, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } } },
  set(o) { this.last = o; },
  binti: BINTI, upoTaas: .25, ...o,
});
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m}: ${a} vs ${b}`);
// how seated a pose is: 0 standing, 1 seated (a pose name, or a pose object's upo: true or a fraction)
const upoNg = pose => typeof pose === 'object' ? (pose.upo === true ? 1 : +pose.upo || 0) : pose === 'upo' ? 1 : 0;
const dir = a => [Math.sin(a), Math.cos(a)];
// the forward offset of a seated person's feet from their standing spot: how far in front of a seat they stand
const fwd = k => paaHarap(upoTayo(k), 'L', BINTI), D0 = fwd(1) - fwd(0);

// a bangko's seat top at (2, .45, 1), seated facing +X; a papag's higaan at (0, .5, .1), the head toward -Z
const SEAT = [2, .45, 1], HARAP = Math.PI / 2, BED = [0, .5, .1], ULO = Math.PI;
// a banig on the floor: its higaan (the mat's top) at (0, .015, .1), the head toward -Z; and the same mat as a bed group
const MAT = [0, .015, .1], BANIG = banig();
BANIG.position.set(0, 0, .1);
const CASES = {
  umupo: [umupo, { daan: [[-2, -1], [0, -1], [1.2, 1]], upuan: SEAT, harap: HARAP, simula: .5 }],
  'umupo pasan, slow': [umupo, { daan: [[4, 4], [2.5, 2]], upuan: SEAT, harap: HARAP, istilo: 'pasan', bilis: .7 }],
  tumayo: [tumayo, { upuan: SEAT, harap: HARAP, daan: [[2.6, 1], [3, 3], [5, 3]], simula: .5 }],
  'tumayo in place': [tumayo, { upuan: SEAT, harap: HARAP, simula: 1 }],
  'tumayo pasan': [tumayo, { upuan: SEAT, harap: HARAP, daan: [[2.4, 1.4], [1.6, 3]], istilo: 'pasan', simula: .5 }],
  humiga: [humiga, { daan: [[3, 2], [1.4, .3]], higaan: BED, ulo: ULO, simula: .5 }],
  'humiga tagilid, fast': [humiga, { daan: [[-3, -1], [-1.4, .3]], higaan: BED, ulo: ULO, panig: 'tagilid', bilis: 1.5 }],
  bumangon: [bumangon, { higaan: BED, ulo: ULO, daan: [[1.4, .3], [3, 2]], simula: .5 }],
  'bumangon upo': [bumangon, { higaan: BED, ulo: ULO, wakas: 'upo', simula: .5 }],
  'humiga banig': [humiga, { daan: [[2, 2], [.5, 1.2]], higaan: MAT, ulo: ULO, simula: .5 }],
  'humiga banig, kama': [humiga, { kama: BANIG, simula: .5 }],
  'bumangon banig': [bumangon, { higaan: MAT, ulo: ULO, daan: [[.5, 1.2], [2, 2]], simula: .5 }],
  'bumangon banig, kama': [bumangon, { kama: BANIG, daan: [[-1.5, 1.5]], simula: .5 }],
};
// the arms of a set pose: { uri: 'swing' (angles) or 'fixed' (an arm pose by hand points, as pasan's load), v: numbers }
const braso = s => {
  const arms = typeof s.pose === 'object' ? s.pose.arms : s.pose === 'tayo' ? { L: [.13, -.1], R: [.13, -.1] } : null;
  if (!arms) return { uri: 'none', v: [] };
  if (Array.isArray(arms.L)) return { uri: 'swing', v: [...arms.L, ...arms.R] };
  return { uri: 'fixed', v: ['L', 'R'].flatMap(k => [...arms[k].ik, ...arms[k].ikGilid]) };
};
const snap = p => ({ set: p.last, pos: { x: p.root.position.x, y: p.root.position.y, z: p.root.position.z } });
// every 1/120 s from 1 s before the start to 1 s past the end: what the person is set to
function run(f, o, p = fake()) {
  const { tapos } = f(p, 0, o), out = [];
  for (let i = Math.floor(((o.simula ?? 0) - 1) * 120); i <= Math.ceil((tapos + 1) * 120); i++) {
    const t = i / 120, w = f(p, t, o);
    out.push({ t, w, ...snap(p) });
  }
  return { tapos, out };
}

test('kilos: every sequence is pure in t (t 5, 1, 5 set the same)', () => {
  for (const [name, [f, o]] of Object.entries(CASES)) {
    const p = fake();
    f(p, 5, o); const a = snap(p);
    f(p, 1, o); f(p, 9, { ...o, simula: 3 });
    f(p, 5, o); const b = snap(p);
    assert.deepEqual(b, a, name);
    // a person set by something else first (lying, another view) ends up the same
    const q = fake(); q.set({ higa: 1, ulo: 2, hihiga: true, panig: 'tagilid' }); f(q, 5, o);
    assert.deepEqual(snap(q), a, `${name}: a stale state is replaced`);
    // at(time) is where it puts the root
    for (const t of [0, 1, 2.5, 4, 7]) { const w = f(p, t, o); const at = w.at(t); near(at.x, p.root.position.x, 1e-12, `${name} at x`); near(at.y, p.root.position.y, 1e-12, `${name} at y`); near(at.z, p.root.position.z, 1e-12, `${name} at z`); assert.equal(at.papunta, p.last.papunta); assert.equal(at.lean, typeof p.last.pose === 'object' ? p.last.pose.lean || 0 : 0); assert.equal(at.higa, p.last.higa); }
  }
});

test('kilos: the joins are continuous (root, heading, upo, higa every 1/120 s)', () => {
  for (const [name, [f, o]] of Object.entries(CASES)) {
    const { out } = run(f, o);
    for (let i = 1; i < out.length; i++) {
      const a = out[i - 1], b = out[i], m = `${name} t ${b.t.toFixed(3)}`;
      const d = Math.hypot(b.pos.x - a.pos.x, b.pos.y - a.pos.y, b.pos.z - a.pos.z);
      assert.ok(d < .05, `${m}: the root moved ${d.toFixed(4)} m`);
      assert.ok(Math.abs(wrap(b.set.papunta - a.set.papunta)) < .1, `${m}: papunta ${a.set.papunta} to ${b.set.papunta}`);
      if (a.set.ulo != null && b.set.ulo != null) assert.ok(Math.abs(wrap(b.set.ulo - a.set.ulo)) < .1, `${m}: ulo`);
      assert.ok(Math.abs((b.set.higa ?? 0) - (a.set.higa ?? 0)) < .05, `${m}: higa ${a.set.higa} to ${b.set.higa}`);
      assert.ok(Math.abs(upoNg(b.set.pose) - upoNg(a.set.pose)) < .05, `${m}: upo ${upoNg(a.set.pose)} to ${upoNg(b.set.pose)}`);
      // the legs and arms too (a pose name stands for its own angles)
      const L = s => typeof s.pose === 'object' ? s.pose.legs.L : s.pose === 'tayo' ? [.05, 0] : null;
      if (L(a.set) && L(b.set)) for (const j of [0, 1]) assert.ok(Math.abs(L(b.set)[j] - L(a.set)[j]) < .12, `${m}: leg ${L(a.set)} to ${L(b.set)}`);
      // swinging arms stay swinging and a fixed arm pose (pasan's load) stays fixed, each moving only a little
      const [A, B] = [braso(a.set), braso(b.set)];
      assert.equal(B.uri, A.uri, `${m}: the arms change from ${A.uri} to ${B.uri}`);
      for (let j = 0; j < A.v.length; j++) assert.ok(Math.abs(B.v[j] - A.v[j]) < .12, `${m}: arm ${A.v} to ${B.v}`);
    }
  }
});

test('umupo / tumayo pasan: the load stays on from before the start to after the end (the turns and the standing too)', () => {
  for (const name of ['umupo pasan, slow', 'tumayo pasan']) {
    const [f, o] = CASES[name], { tapos, out } = run(f, o);
    assert.ok(out[0].t < (o.simula ?? 0) && out.at(-1).t > tapos, name);
    for (const x of out) assert.equal(braso(x.set).uri, 'fixed', `${name} t ${x.t.toFixed(3)}: arms ${JSON.stringify(x.set.pose.arms ?? x.set.pose)}`);
  }
  // and a style without a load swings its arms throughout
  for (const x of run(...CASES.umupo).out) assert.equal(braso(x.set).uri, 'swing', `umupo t ${x.t.toFixed(3)}`);
});

test('umupo: walks to the spot in front of the seat, turns, sits onto it facing harap, seated (upo 1) after', () => {
  const [f, o] = CASES.umupo, p = fake(), { tapos } = f(p, 0, o);
  for (const t of [tapos, tapos + .01, tapos + 9]) {
    f(p, t, o);
    near(p.root.position.x, SEAT[0], 1e-9, `x at ${t}`); near(p.root.position.z, SEAT[2], 1e-9, `z at ${t}`);
    near(p.root.position.y, SEAT[1] - p.upoTaas, 1e-12, `y at ${t}`);
    near(wrap(p.last.papunta - HARAP), 0, 1e-9, `facing harap at ${t}`);
    assert.equal(upoNg(p.last.pose), 1); assert.equal(p.last.higa, 0);
  }
  // before simula: standing at the walk's start, as lakadSa stands
  for (const t of [-3, 0, .49]) { f(p, t, o); near(p.root.position.x, -2, 1e-12, 'start x'); near(p.root.position.z, -1, 1e-12, 'start z'); near(p.root.position.y, 0, 1e-12, 'on the floor'); assert.equal(upoNg(p.last.pose), 0); }
  // the walk ends at the spot D0 in front of the seat (daan's last point was not it: the walk goes on to it)
  const { out } = run(f, o), first = out.find(s => upoNg(s.set.pose) > 0);
  const spot = [SEAT[0] + dir(HARAP)[0] * D0, SEAT[2] + dir(HARAP)[1] * D0];
  const before = out[out.indexOf(first) - 1];
  near(before.pos.x, spot[0], 1e-9, 'stood at the spot x'); near(before.pos.z, spot[1], 1e-9, 'stood at the spot z');
});

test('umupo / tumayo: the feet stay where they stand while the root goes back over the seat (and forward)', () => {
  for (const name of ['umupo', 'tumayo', 'umupo pasan, slow']) {
    const [f, o] = CASES[name], { out } = run(f, o);
    const moving = out.filter(s => { const u = upoNg(s.set.pose); return u > 0 && u < 1; });
    assert.ok(moving.length > 50, `${name}: ${moving.length} frames part way`);
    const foot = s => { const [hx, hz] = dir(s.set.papunta), d = paaHarap(s.set.pose, 'L', BINTI); return [s.pos.x + hx * d, s.pos.z + hz * d]; };
    const f0 = foot(moving[0]);
    for (const s of moving) { const q = foot(s); assert.ok(Math.hypot(q[0] - f0[0], q[1] - f0[1]) < 1e-9, `${name} t ${s.t}: the feet slid ${Math.hypot(q[0] - f0[0], q[1] - f0[1])} m`); }
  }
});

test('umupo / tumayo: the root height is upoY with the person passed (a child sits as a child)', () => {
  const kid = { binti: .315 * 1.1, taas: 1.1, hita: .16 * 1.1, upoTaas: .13 * 1.1 };
  for (const name of ['umupo', 'tumayo']) {
    const [f, o] = CASES[name], p = fake(kid), { out } = run(f, o, p);
    let n = 0;
    for (const s of out) {
      const k = upoNg(s.set.pose);
      if (k > 0 && k < 1) { n++; near(s.pos.y, upoY(p.binti, k, 0, SEAT[1], p.upoTaas, p), 1e-12, `${name} t ${s.t}`); }
    }
    assert.ok(n > 50);
    // without the person the height differs: the check above sees it
    assert.ok(Math.abs(upoY(p.binti, .5, 0, SEAT[1], p.upoTaas) - upoY(p.binti, .5, 0, SEAT[1], p.upoTaas, p)) > .005);
  }
});

test('umupo: k eases in and out (zero speed at the ends); the move lasts about .9 s over bilis', () => {
  for (const [name, bilis] of [['umupo', 1], ['umupo pasan, slow', .7]]) {
    const [f, o] = CASES[name], { out } = run(f, o);
    const sit = out.filter(s => { const u = upoNg(s.set.pose); return u > 0 && u < 1; });
    const dur = sit.at(-1).t - sit[0].t + 1 / 120;
    near(dur, .9 / bilis, 2 / 120, `${name}: how long`);
    assert.ok(upoNg(sit[0].set.pose) < 1e-3 && upoNg(sit[1].set.pose) < 2e-3, `${name}: starts at ${upoNg(sit[0].set.pose)}, ${upoNg(sit[1].set.pose)}`);
    assert.ok(1 - upoNg(sit.at(-1).set.pose) < 1e-3, `${name}: lands softly`);
  }
});

// the view a camera at cam ([x, z]) picks for a set person, as tauhan.js's automatic view does (piliAnyo): a sit move
// (upo a number) from where it stood, the pose's views, pahilis and pahilisDulo
function tanaw(x, cam) {
  const pose = x.set.pose, H = x.set.papunta;
  if (typeof pose !== 'object') return piliView(H, [cam[0] - x.pos.x, cam[1] - x.pos.z]).view;
  let d = 0;
  if (typeof pose.upo === 'number') d = paaHarap(upoTayo(pose.upo), 'L', BINTI) - paaHarap(upoTayo(0), 'L', BINTI);
  const sk = [cam[0] - x.pos.x - Math.sin(H) * d, cam[1] - x.pos.z - Math.cos(H) * d];
  return piliView(H, sk, { views: pose.views, pahilis: pose.pahilis, dulo: pose.pahilisDulo }).view;
}
test('umupo / tumayo: from any camera the drawing changes a view at a time (through a diagonal), never two at once', () => {
  // walks from eight sides to a seat and away to eight sides; cameras all round at 2.5 and 6 m (1.3 deg off the 5 deg
  // steps: a camera exactly on the edge of two views is a tie that rounding settles either way)
  const seq = [];
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 + .2, far = [SEAT[0] + 3 * Math.sin(a), SEAT[2] + 3 * Math.cos(a)];
    seq.push([`umupo from ${i * 45 + 11} deg`, umupo, { daan: [far], upuan: SEAT, harap: HARAP, simula: .5 }]);
    seq.push([`tumayo to ${i * 45 + 11} deg`, tumayo, { upuan: SEAT, harap: HARAP, daan: [far], simula: .5 }]);
    seq.push([`umupo fast from ${i * 45 + 11} deg`, umupo, { daan: [far], upuan: SEAT, harap: HARAP, bilis: 1.5 }]);
  }
  let jumps = 0; const seen = [];
  for (const [name, f, o] of seq) {
    const { out } = run(f, o), spot = [SEAT[0] + D0, SEAT[2]];
    for (let c = 0; c < 72; c++) for (const r of [2.5, 6]) {
      const az = (c * 5 + 1.3) * Math.PI / 180, cam = [spot[0] + r * Math.sin(az), spot[1] + r * Math.cos(az)];
      let prev = null;
      for (const x of out) {
        // kilos's own moves (a turn, a sit or rise) and their joins; a walk passing close by a camera is lakadSa's
        const v = tanaw(x, cam), kilos = typeof x.set.pose === 'object' && (x.set.pose.pahilis != null || typeof x.set.pose.upo === 'number');
        if (prev && (kilos || prev.kilos) && Math.abs(VIEWS.indexOf(v) - VIEWS.indexOf(prev.v)) > 1) { jumps++; if (seen.length < 6) seen.push(`${name}, camera ${c * 5 + 1.3} deg ${r} m, t ${x.t.toFixed(3)}: ${prev.v} > ${v}`); }
        prev = { v, kilos };
      }
    }
  }
  assert.equal(jumps, 0, seen.join('; '));
});

test('umupo / tumayo: a seated pose never takes a diagonal; the turn before and after narrows them away', () => {
  for (const name of ['umupo', 'tumayo']) {
    const [f, o] = CASES[name], { out } = run(f, o);
    for (const s of out) {
      if (typeof s.set.pose !== 'object' || upoNg(s.set.pose) === 0 && s.set.pose.upo === undefined) continue;
      if (typeof s.set.pose.upo === 'number') assert.deepEqual(s.set.pose.views, UPO_VIEWS, `${name} t ${s.t}: views`);
    }
    // the turn: its pahilis goes 1 -> 0 into the seat (umupo), 0 -> 1 out of it (tumayo), and joins the seated views
    const turn = out.filter(s => typeof s.set.pose === 'object' && s.set.pose.pahilis != null);
    assert.ok(turn.length > 10, `${name}: a turn`);
    const ws = turn.map(s => s.set.pose.pahilis);
    for (let i = 1; i < ws.length; i++) assert.ok(name === 'umupo' ? ws[i] <= ws[i - 1] + 1e-12 : ws[i] >= ws[i - 1] - 1e-12, `${name}: pahilis ${ws[i - 1]} to ${ws[i]}`);
    const seatSide = name === 'umupo' ? ws.at(-1) : ws[0], walkSide = name === 'umupo' ? ws[0] : ws.at(-1);
    assert.ok(seatSide < .01 && walkSide > .99, `${name}: pahilis ${ws[0]} .. ${ws.at(-1)}`);
  }
});

test('tumayo: leans first, stands, turns, walks daan; on the floor at its end after', () => {
  const [f, o] = CASES.tumayo, p = fake(), { tapos } = f(p, 0, o);
  for (const t of [-2, .5]) { f(p, t, o); near(p.root.position.x, SEAT[0], 1e-9, 'seated x'); near(p.root.position.y, SEAT[1] - .25, 1e-12, 'seated y'); assert.equal(upoNg(p.last.pose), 1); }
  // the first .25 s: still seated, leaning forward more and more
  const leans = [.55, .6, .7].map(t => { f(p, t, o); assert.equal(upoNg(p.last.pose), 1); return p.last.pose.lean; });
  assert.ok(leans[0] < leans[1] && leans[1] < leans[2] && leans[2] > .1, `leans ${leans}`);
  for (const t of [tapos, tapos + 3]) {
    f(p, t, o);
    near(p.root.position.x, 5, 1e-9, 'end x'); near(p.root.position.z, 3, 1e-9, 'end z'); near(p.root.position.y, 0, 1e-12, 'on the floor');
    assert.equal(upoNg(p.last.pose), 0);
  }
  // without daan: standing at the spot, facing as seated
  const [g, o2] = CASES['tumayo in place'], q = fake(), w = g(q, 0, o2);
  g(q, w.tapos + 1, o2);
  near(q.root.position.x, SEAT[0] + D0, 1e-9, 'stood at the spot'); near(q.root.position.y, 0, 1e-12, 'on the floor');
  near(wrap(q.last.papunta - HARAP), 0, 1e-12, 'facing harap'); assert.equal(upoNg(q.last.pose), 0);
  near(w.tapos, 1 + .25 + 1, 1e-9, 'lean .25 s + rise 1 s');
});

test('humiga: sits on the edge, swings the legs up along the bed, lies back: higa 1 toward ulo, the head clear of the rail', () => {
  for (const name of ['humiga', 'humiga tagilid, fast']) {
    const [f, o] = CASES[name], p = fake(), { tapos } = f(p, 0, o), { out } = run(f, o);
    for (const t of [tapos, tapos + 5]) {
      f(p, t, o);
      assert.equal(p.last.higa, 1); assert.equal(p.last.ulo, ULO); assert.equal(p.last.panig, o.panig ?? 'tihaya');
      near(p.root.position.y, BED[1] - p.upoTaas, 1e-12, `${name}: the hips on the bed`);
      near(p.root.position.x, BED[0], 1e-9, `${name}: on the bed's middle line`);
      // the head (a stand-in without P.uloLayo / P.uloR: kamera.js face's, its centre .836 of the height up seated less
      // .2, from the hips; its top 1.004 of it) on the pillow, .74 m from higaan, its top within .95 m: this one's head
      // is big for the bed, the top decides
      const taas = BINTI / .35, toHead = (p.root.position.z - BED[2]) * -dir(ULO)[1], L = (.836 - .2) * taas - p.upoTaas;
      const top = L + (1.004 - .836) * taas - toHead;
      near(top, .95, 1e-9, `${name}: the head's top past higaan`);
      assert.ok(L - toHead < .74 && p.root.position.z > BED[2], `${name}: the hips moved toward the foot end`);
    }
    // the pillow's height goes to tauhan; 0 for a banig
    assert.equal(p.last.unan, .12);
    f(p, tapos, { ...o, unan: 0 }); assert.equal(p.last.unan, 0);
    // seated on the edge (beside the middle line by half the width and .05 more: the card in front of the bed's side)
    // before the legs come up
    const edge = out.find(s => upoNg(s.set.pose) === 1 && !(s.set.higa > 0));
    near(Math.abs(edge.pos.x - BED[0]), .6 + .05, 1e-9, `${name}: the edge`);
    // just before it lies back the view is the lying one's (hihiga: picked from where it will lie, the hips' point),
    // and it stays so as higa starts
    const i = out.findIndex(s => s.set.higa > 0), hips = [out[i].pos.x, out[i].pos.z];
    assert.deepEqual(out[i - 1].set.hihiga, hips, `${name}: hihiga before lying`); assert.equal(out[i - 1].set.higa, 0);
    // on the edge the legs come up first, then the hips move in (a card behind the bed's side showed the hanging legs
    // under the bed): while the legs hang the root is on the edge, and while it moves in the legs are along the bed;
    // hihiga is the hips' point whenever it is on
    const E = edge.pos;
    for (const x of out.filter(x => upoNg(x.set.pose) === 1 && !(x.set.higa > 0))) {
      const lumipat = Math.hypot(x.pos.x - E.x, x.pos.z - E.z) > 1e-9, up = x.set.pose.legs.L[1] > -.02;
      assert.ok(!lumipat || up, `${name} t ${x.t.toFixed(3)}: the hips move in with the legs at ${x.set.pose.legs.L}`);
      if (x.set.hihiga) assert.deepEqual(x.set.hihiga, hips, `${name} t ${x.t.toFixed(3)}: hihiga`);
    }
    // the legs are along the bed when it lies back (the sample before: up to 1/120 s before the turn's end, eased)
    out[i - 1].set.pose.legs.L.forEach((a, j) => near(a, [Math.PI / 2, 0][j], 3e-3, `${name}: leg ${j}`));
    assert.deepEqual(out[i].set.pose.legs.L, [Math.PI / 2, 0]);
    // the side it sits on: the one the walk comes from
    assert.equal(Math.sign(edge.pos.x - BED[0]), Math.sign(o.daan.at(-1)[0] - BED[0]));
  }
  // usog 0: the hips at higaan
  const p = fake(), [f, o] = CASES.humiga, { tapos } = f(p, 0, { ...o, usog: 0 }); f(p, tapos, { ...o, usog: 0 });
  near(p.root.position.z, BED[2], 1e-9, 'usog 0');
  // a child (a look edad 'bata': its face .804 of the height up, its head .2 of it across): the hips toward the head
  // end, the head's centre toward .74 m from higaan as far as its top allows, on a papag's pillow (.62 to .92 m)
  const kid = fake({ binti: .315 * 1.12, taas: 1.12, upoTaas: .13 * 1.12, look: { edad: 'bata' } }), w = f(kid, 0, o);
  f(kid, w.tapos, o);
  const toHead = (kid.root.position.z - BED[2]) * -dir(ULO)[1], gitna = (.804 - .2) * 1.12 - kid.upoTaas - toHead;
  near(gitna, Math.min(.74, .95 - (1.004 - .804) * 1.12), 1e-9, 'the child\'s head');
  assert.ok(gitna > .62 && gitna < .92, `the child's head on the pillow: ${gitna}`);
  assert.ok(kid.root.position.z < BED[2], 'the child lies toward the head end');
  // a person drawn by tauhan.js says where its head is (P.uloLayo: its centre from the hips, P.uloR: its radius with
  // the hair): the centre on the pillow (.74 m from higaan: papag's pillow .62 to .92, kama's .525 to .875) as far as
  // the top stays .95 m from higaan (papag's head rail is .97 away, kama's headboard .96)
  for (const [uloLayo, uloR, gitna] of [[.7, .3, .65], [.6, .2, .74], [.75, .35, .6]]) {
    const q = fake({ uloLayo, uloR }), w2 = f(q, 0, o); f(q, w2.tapos, o);
    const toHead2 = (q.root.position.z - BED[2]) * -dir(ULO)[1];
    near(uloLayo - toHead2, gitna, 1e-9, `the head (centre ${uloLayo} from the hips, radius ${uloR}): its centre past higaan`);
  }
});

test('usod: the hips slide across the bed no faster than a slow shuffle, from rest to rest, in a time that fits the way', () => {
  for (const name of ['humiga', 'humiga tagilid, fast', 'bumangon']) {
    const [f, o] = CASES[name], b = o.bilis ?? 1, { out } = run(f, o);
    // the samples seated with the legs along the bed, not lying: the hips on the edge, sliding, or where they lie
    const along = out.filter(x => upoNg(x.set.pose) === 1 && !(x.set.higa > 0) && x.set.pose.legs.L[1] > -1e-9);
    const v = along.slice(1).map((x, i) => Math.hypot(x.pos.x - along[i].pos.x, x.pos.z - along[i].pos.z) * 120);
    const moving = v.map((s, i) => [s, i]).filter(([s]) => s > 1e-9);
    const D = Math.hypot(along.at(-1).pos.x - along[0].pos.x, along.at(-1).pos.z - along[0].pos.z);
    near(D, .65, 2e-3, `${name}: from the edge to the middle line`);
    const peak = Math.max(...v), haba = (moving.at(-1)[1] - moving[0][1] + 1) / 120;
    assert.ok(peak <= .76 * b, `${name}: the hips peak at ${peak.toFixed(3)} m/s (a slow shuffle: .75 m/s at bilis 1)`);
    near(haba, D / .4 / b, 1 / 60, `${name}: the slide's time, .4 m/s on average`);
    assert.ok(moving[0][0] < .02 * b && moving.at(-1)[0] < .02 * b, `${name}: from rest to rest (${moving[0][0]}, ${moving.at(-1)[0]} m/s)`);
  }
});

test('bumangon: sits up, legs down, then stands and walks away (or stays seated on the edge)', () => {
  const [f, o] = CASES.bumangon, p = fake(), { tapos } = f(p, 0, o);
  for (const t of [-1, .5]) { f(p, t, o); assert.equal(p.last.higa, 1); assert.equal(p.last.ulo, ULO); }
  f(p, tapos + 1, o);
  assert.equal(p.last.higa, 0); assert.equal(upoNg(p.last.pose), 0);
  near(p.root.position.x, 3, 1e-9, 'end x'); near(p.root.position.z, 2, 1e-9, 'end z'); near(p.root.position.y, 0, 1e-12, 'floor');
  // wakas 'upo': seated on the edge, facing out from the bed
  const [g, o2] = CASES['bumangon upo'], q = fake(), w = g(q, 0, o2);
  for (const t of [w.tapos, w.tapos + 4]) {
    g(q, t, o2);
    assert.equal(q.last.higa, 0); assert.equal(q.last.hihiga, false); assert.equal(upoNg(q.last.pose), 1);
    near(q.root.position.y, BED[1] - q.upoTaas, 1e-12, 'on the bed');
    near(Math.abs(q.root.position.x - BED[0]), .65, 1e-9, 'on the edge, its hips just past the side');
    assert.deepEqual(q.last.pose.legs.L, upoTayo(1).legs.L, 'the legs down');
    const out = Math.sign(q.root.position.x - BED[0]);
    near(wrap(q.last.papunta - Math.atan2(out, 0)), 0, 1e-9, 'facing out');
  }
  // a kama, 1.5 m wide: just past its side too
  g(q, w.tapos + 1, { ...o2, lapad: 1.5 }); near(Math.abs(q.root.position.x - BED[0]), .75 + .05, 1e-9, 'kama: just past its side');
  near(w.tapos, .5 + 1.1 + .65 / .4 + .5, 1e-9, 'lying up 1.1 s + to the edge .65 m at .4 m/s + legs down .5 s');
});

test('kilos: wrong options throw', () => {
  assert.throws(() => umupo(fake(), 0, { harap: 0 }), /upuan/);
  assert.throws(() => umupo(fake(), 0, { upuan: SEAT }), /harap/);
  assert.throws(() => umupo({ ...fake(), binti: undefined }, 0, { upuan: SEAT, harap: 0 }), /binti/);
  assert.throws(() => umupo({ ...fake(), upoTaas: undefined }, 0, { upuan: SEAT, harap: 0 }), /upoTaas/);
  assert.throws(() => humiga(fake(), 0, { higaan: BED, ulo: ULO, panig: 'dapa' }), /panig/);
  assert.throws(() => humiga(fake(), 0, { ulo: ULO }), /higaan/);
  assert.throws(() => bumangon(fake(), 0, { higaan: BED, ulo: ULO, wakas: 'lakad' }), /wakas/);
  assert.throws(() => umupo(fake(), 0, { upuan: SEAT, harap: 0, istilo: 'sayaw', daan: [[0, 0], [1, 1]] }), /istilo/);
});

test('humiga / bumangon: dako is 1 or -1 (0 used to seat them on the middle line, 2 twice as far out); a wrong one throws', () => {
  for (const f of [humiga, bumangon]) for (const dako of [0, 2, -.5, NaN, '1', true]) {
    assert.throws(() => f(fake(), 0, { higaan: BED, ulo: ULO, dako }), /dako/, `${f.name} dako ${String(dako)}`);
  }
  // 1 and -1 are the two edges, just past the bed's sides (a papag 1.2 m wide: .65 m from its middle line); unset: 1.
  // humiga seated on the edge (sat down by .9 s, turning along it until 1.4 s), bumangon seated there at the end
  const edge = (f, dako) => {
    const p = fake(), o = { higaan: BED, ulo: ULO, wakas: 'upo', ...(dako === undefined ? {} : { dako }) };
    const { tapos } = f(p, 0, o); f(p, f === humiga ? 1 : tapos + 1, o);
    return p.root.position.x - BED[0];
  };
  for (const f of [humiga, bumangon]) {
    const a = edge(f, 1), b = edge(f, -1);
    near(Math.abs(a), .65, 1e-9, `${f.name} dako 1`); near(b, -a, 1e-9, `${f.name} dako -1: the other side`);
    near(edge(f, undefined), a, 1e-12, `${f.name}: no dako (and no daan) is 1`);
  }
});

test('humiga / bumangon: seen from the front, the feet come up with the legs (harapPaaLalim), no jump, onto lying\'s start', () => {
  // tauhan.js lifts the hips (angat) seated with hihiga, as the shins come up from half way (a thigh's half thickness:
  // .07 m here); the front view's foot is harapPaaLalim's, with the stand-in's thigh .18 of its .35 leg
  const sm = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
  const ANGAT = .07, hita = BINTI * .18 / .35;
  const angat = s => s.hihiga && upoNg(s.pose) > 0 ? ANGAT * sm(2 * (1 + s.pose.legs.L[1] / 1.45) - 1) : 0;
  const lalim = s => harapPaaLalim(s.pose.legs, upoNg(s.pose), { hita, binti: BINTI, angat: angat(s), hihiga: s.hihiga, sahig: s.pose.sahig });
  // the lying legs at higa 0, as tauhan.js draws them flat (straight down the card, turned out .05)
  const higa0 = Math.cos(.05) * BINTI * Math.min(HIGA_IKLI, (ANGAT + HIGA_LALIM) / BINTI);
  // (on a banig the floor sit's own legs, projected: kneeling and sitting back the feet go up from standing's to about
  // the hips' height, then over to lying's as on a bed)
  for (const name of ['humiga', 'humiga tagilid, fast', 'bumangon', 'bumangon upo', 'humiga banig', 'bumangon banig']) {
    const [f, o] = CASES[name], { out } = run(f, o);
    // seated (or part way), not lying: each frame and the one before
    const upo = s => typeof s.pose === 'object' && upoNg(s.pose) > 0 && !(s.higa > 0);
    let pares = 0;
    for (let i = 1; i < out.length; i++) {
      const a = out[i - 1].set, b = out[i].set;
      if (upo(a) && upo(b)) {
        pares++;
        const d = Math.abs(lalim(b) - lalim(a));
        // (the turn's second half: up to about 2.2 cm a frame, bilis times faster)
        assert.ok(d < .025 * (o.bilis ?? 1), `${name} t ${out[i].t.toFixed(3)}: the foot steps ${d.toFixed(4)} m in 1/120 s`);
      }
      // where lying begins or ends, the seated feet are lying's at higa 0: what the lying legs start from
      if (upo(a) !== upo(b) && (a.higa > 0 || b.higa > 0)) {
        // (on a banig the sit's last frame is 1/120 s short of the legs out, its ease flat there: under a micrometre)
        near(lalim(upo(a) ? a : b), higa0, name.includes('banig') ? 1e-6 : 1e-12, `${name} t ${out[i].t.toFixed(3)}: seated next to lying`);
        assert.ok(higa0 <= ANGAT + HIGA_LALIM, `${name}: within HIGA_LALIM of the surface`);
      }
    }
    assert.ok(pares > 100, `${name}: ${pares} seated frame pairs`);
  }
});

// ---- the raised beds and seats as they were: every frame (1/120 s) of today's sequences, by a hash of its values ----
// (keys sorted, so only the values count, as deepEqual's). A change here is a change to a reel already made: if it is
// meant, print the new hashes (DATI_PRINT=1 node --test test/kilos.test.mjs) and say why in the commit
const kanon = v => v === undefined ? '<undefined>' : Array.isArray(v) ? v.map(kanon)
  : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, kanon(v[k])])) : v;
const hashNg = (f, o) => {
  const { out } = run(f, o), h = createHash('sha256');
  for (const x of out) h.update(JSON.stringify(kanon({ t: x.t, set: x.set, pos: x.pos, at: x.w.at(x.t), papunta: x.w.papunta, tapos: x.w.tapos })));
  return h.digest('hex');
};
const KAMA = [0, .52, 0];
const DATI_CASES = {
  ...Object.fromEntries(['umupo', 'umupo pasan, slow', 'tumayo', 'tumayo in place', 'tumayo pasan', 'humiga', 'humiga tagilid, fast', 'bumangon', 'bumangon upo'].map(n => [n, CASES[n]])),
  'humiga dako -1, usog 0': [humiga, { higaan: BED, ulo: ULO, dako: -1, usog: 0, simula: .2 }],
  'humiga kama': [humiga, { daan: [[2, 2], [1, .4]], higaan: KAMA, ulo: 0, lapad: 1.5, simula: .3 }],
  'bumangon kama': [bumangon, { higaan: KAMA, ulo: 0, lapad: 1.5, daan: [[1, .4], [2, 2]], simula: .3 }],
  'bumangon kama upo, unan 0': [bumangon, { higaan: KAMA, ulo: 0, lapad: 1.5, wakas: 'upo', unan: 0 }],
};
const DATI = {
  'umupo': '6bce3d2dda254d5ccb06de61eda8212895c8d57fb28802485ec7cc12ac589d33',
  'umupo pasan, slow': '47ee1650b447ffdf119f4bd39ef2a3bea4a656e2a1a1f580ad2b00408ec00432',
  'tumayo': 'bf49e53a7a8e32ef0cffa67648a1fa7df72e1ab24b8370e38b9d38e8ef1c7c21',
  'tumayo in place': 'bce99a7ea0a96ffbd634d42848de41fe8c94241786681390b40e03fc13d8281e',
  'tumayo pasan': '9a3507b0640a540b06a0b2a44ca674f652c364a95010f1e63ec7d6d09ccc82c8',
  'humiga': 'e4db3a577c45a90db067b2ba712089be671ffb782ba2d0869e2de02a189ece79',
  'humiga tagilid, fast': '569c1a7a077c9ef02e690b44991dcf07225db8fdf96006323592d02560651245',
  'bumangon': 'bd0e75bb887176e18281adc9dc44b9781f8bc9d7eb75cab763abb210b7560d95',
  'bumangon upo': 'e76326dd9d8685dc2641f2e9f60c7778d0bc2b7c34475eb010435a088b23e97e',
  'humiga dako -1, usog 0': 'c939e7db81e9a29456e5f39481748506e6e33cc02247a122afcfd5a9e9303d07',
  'humiga kama': '2993c66dd77316d1013c677e67506540a2443a35a01fd738fd18d86fad2e10ac',
  'bumangon kama': '348649ea16e2f079c554dcb5f70f18a19d289bcdc72157abb361dc7398b96fec',
  'bumangon kama upo, unan 0': 'd24656f6f90979467cdf134e1f5a7c74bec79ca4293cc4440d6e5ef2965ffb1c',
};
test('the raised beds and seats move exactly as before (papag, kama, bangko: every frame\'s values)', () => {
  const now = Object.fromEntries(Object.entries(DATI_CASES).map(([n, [f, o]]) => [n, hashNg(f, o)]));
  if (process.env.DATI_PRINT) console.log(JSON.stringify(now, null, 2));
  for (const n of Object.keys(DATI_CASES)) assert.equal(now[n], DATI[n], `${n}: its frames changed`);
});

// ---- A: lying down on and getting up from a banig on the floor ----
const TAAS = BINTI / .35;
// the hips over the root as tauhan.js draws a pose: upoTaas seated, .2 of the height more standing, less a walk's bob
const balakang = (p, pose) => p.upoTaas + (.2 * (1 - upoNg(pose)) - (pose.bobSa?.gilid ?? pose.bob ?? 0)) * TAAS;
const poseNg = pose => typeof pose === 'object' ? pose : { legs: { L: [.05, 0], R: [.05, 0] } };   // 'tayo'
const BANIG_CASES = ['humiga banig', 'humiga banig, kama', 'bumangon banig', 'bumangon banig, kama'];
const sahigNg = s => typeof s.pose === 'object' && s.pose.sahig === true;   // a set() of the floor's poses

test('on a banig the drawn knees and feet never go under the floor, and once down the hips never under the mat', () => {
  for (const name of BANIG_CASES) {
    const [f, o] = CASES[name], p = fake(), { out } = run(f, o, p);
    let paraan = 0, baba = 0;
    for (const x of out) {
      const pose = poseNg(x.set.pose), hips = x.pos.y + balakang(p, pose), m = `${name} t ${x.t.toFixed(3)}`;
      const paa = hips - lakad.paaLalim(pose, p);
      assert.ok(paa >= -1e-3, `${m}: the lowest knee or foot at ${paa.toFixed(4)} m (the floor at 0)`);
      if (x.set.hihiga || upoNg(pose) === 1) { baba++; assert.ok(hips >= MAT[1] - 1e-9, `${m}: the hips at ${hips} under the mat`); }
      if (upoNg(pose) > 0 && upoNg(pose) < 1) paraan++;
      assert.equal(x.set.sahig, 0, `${m}: the floor goes to tauhan.js`);
    }
    assert.ok(paraan > 100 && baba > 100, `${name}: ${paraan} frames part way down, ${baba} down`);
  }
});

test('humiga on a banig: kneels, sits back, the legs out, lies back on the mat where a bed would have the hips (higa 1, unan 0)', () => {
  for (const name of ['humiga banig', 'humiga banig, kama']) {
    const [f, o] = CASES[name], p = fake(), { tapos } = f(p, 0, o), { out } = run(f, o);
    // the hips' point a papag at the same place lies them at (the bed's height does not move it)
    const q = fake(), bed = { higaan: [MAT[0], .5, MAT[2]], ulo: ULO }; humiga(q, humiga(q, 0, bed).tapos, bed);
    const hips = [q.root.position.x, q.root.position.z];
    for (const t of [tapos, tapos + 3]) {
      f(p, t, o);
      near(p.root.position.x, hips[0], 1e-9, `${name}: x`); near(p.root.position.z, hips[1], 1e-9, `${name}: z`);
      near(p.root.position.y, MAT[1] - p.upoTaas, 1e-12, `${name}: the hips on the mat`);
      assert.equal(p.last.higa, 1); assert.equal(p.last.unan, 0, `${name}: no pillow on a banig`); near(wrap(p.last.ulo - ULO), 0, 1e-12, `${name}: ulo`);
      p.last.hihiga.forEach((v, j) => near(v, hips[j], 1e-12, `${name}: hihiga`)); assert.deepEqual(p.last.pose.legs.L, [Math.PI / 2, 0]);
    }
    f(p, tapos, { ...o, unan: .05 }); assert.equal(p.last.unan, .05, `${name}: a given unan still wins`);
    // the sit move (the floor's poses, not yet lying): from standing (on the floor) facing the foot end, 1.6 s long
    const sit = out.filter(x => sahigNg(x.set) && !(x.set.higa > 0));
    near(sit.findLast(x => x.set.pose.upo < 1).t - sit.find(x => x.set.pose.upo > 0).t + 1 / 120, 1.6, 1.5 / 120, `${name}: the sit lasts 1.6 s`);
    for (const x of sit) near(wrap(x.set.papunta - (ULO + Math.PI)), 0, 1e-9, `${name} t ${x.t}: facing the foot end`);
    // never to an edge: from the sit on the root is on the mat's middle line, and no turn on the mat (baling)
    for (const x of out.slice(out.indexOf(sit[0]))) near(x.pos.x, MAT[0], 1e-9, `${name} t ${x.t.toFixed(3)}: on the middle line`);
    // half way the kneel (POSES.luhod's legs); the feet stay where they stand until the hips are down, then slide out
    const kalahati = sit.reduce((a, x) => Math.abs(x.set.pose.upo - .5) < Math.abs(a.set.pose.upo - .5) ? x : a);
    near(kalahati.set.pose.upo, .5, 1 / 300, `${name}: half way`); kalahati.set.pose.legs.L.forEach((a, j) => near(a, [.9, -2.2][j], .02, `${name}: kneeling half way`));
    const paa = x => x.pos.z + paaHarap(x.set.pose, 'L', BINTI);   // facing +z (ulo -z)
    const tapak = sit.filter(x => !x.set.hihiga), f0 = paa(tapak[0]);
    for (const x of tapak) near(paa(x), f0, 1e-9, `${name} t ${x.t.toFixed(3)}: the feet slid`);
    // hihiga (the hips' point) from when the hips are down: on the mat within 1 cm, the knees up and the shins no more
    // than half way up, so tauhan.js's turn onto it changes nothing drawn but the view pick (no rise onto the thighs yet,
    // no legs over to lying's yet); from there the root stays on the hips' point
    const i = out.findIndex(x => x.set.hihiga), a = out[i].set, legs = a.pose.legs.L;
    a.hihiga.forEach((v, j) => near(v, hips[j], 1e-12, `${name}: hihiga, the hips' point`)); assert.equal(out[i - 1].set.hihiga, false);
    assert.ok(out[i].pos.y + p.upoTaas + .2 * (1 - a.pose.upo) * TAAS - MAT[1] < .01, `${name}: the hips down when hihiga turns on`);
    assert.ok(legs[0] > Math.PI / 2 && kamaHalo(legs) === 0 && legs[1] <= -.725, `${name}: the legs ${legs} when hihiga turns on`);
    for (const x of out.slice(i)) { near(x.pos.x, hips[0], 1e-12, `${name}: x after`); near(x.pos.z, hips[1], 1e-12, `${name}: z after`); }
  }
});

test('bumangon on a banig: sits up, draws the legs in, gets up onto the feet and walks daan (or stays seated on the mat)', () => {
  const [f, o] = CASES['bumangon banig'], p = fake(), { tapos } = f(p, 0, o);
  for (const t of [-1, .5]) { f(p, t, o); assert.equal(p.last.higa, 1); assert.equal(p.last.unan, 0); near(p.root.position.y, MAT[1] - p.upoTaas, 1e-12, 'lying on the mat'); }
  f(p, tapos + 1, o);
  assert.equal(p.last.higa, 0); assert.equal(upoNg(p.last.pose), 0); assert.equal(p.last.hihiga, false);
  near(p.root.position.x, 2, 1e-9, 'end x'); near(p.root.position.z, 2, 1e-9, 'end z'); near(p.root.position.y, 0, 1e-12, 'on the floor');
  // the reverse of humiga's sit: up 1.1 s, then the floor sit backward 1.6 s; on the middle line until standing
  const { out } = run(f, o), up = out.filter(x => sahigNg(x.set));
  near(out.find(x => x.t > o.simula && !sahigNg(x.set)).t - o.simula, 1.1 + 1.6, 1.5 / 120, 'lying up 1.1 s + getting up 1.6 s');
  for (const x of up) near(x.pos.x, MAT[0], 1e-9, `t ${x.t.toFixed(3)}: on the middle line`);
  // wakas 'upo': seated on the mat, the legs out along it
  const q = fake(), o2 = { higaan: MAT, ulo: ULO, wakas: 'upo' }, w = bumangon(q, 0, o2);
  near(w.tapos, 1.1, 1e-12, 'sitting up 1.1 s');
  bumangon(q, w.tapos + 1, o2);
  assert.equal(q.last.higa, 0); assert.equal(upoNg(q.last.pose), 1); assert.deepEqual(q.last.pose.legs.L, [Math.PI / 2, 0]);
  near(q.root.position.y, MAT[1] - q.upoTaas, 1e-12, 'seated on the mat');
});

test('the floor path: a banig\'s higaan under .2 m over sahig, or a bed group marked sahig (kama: banig()); a raised floor too', () => {
  // kama: banig() is the same motion as its values by hand
  for (const [f, extra] of [[humiga, { daan: [[2, 2], [.5, 1.2]] }], [bumangon, { daan: [[.5, 1.2], [2, 2]] }]]) {
    // (the unturned mat's head heading reads -PI, the same as PI: the turns go the same way, papunta by 2 PI apart)
    const K = saKama(BANIG), hand = { higaan: K.higaan, ulo: K.ulo, simula: .5, ...extra }, viaBed = { kama: BANIG, simula: .5, ...extra };
    assert.deepEqual(K.higaan, MAT); near(wrap(K.ulo - ULO), 0, 1e-12, 'its head toward -z');
    const a = run(f, hand).out, b = run(f, viaBed).out;
    assert.equal(b.length, a.length, `${f.name}: as long`);
    for (const [i, x] of a.entries()) assert.deepEqual([b[i].set, b[i].pos], [x.set, x.pos], `${f.name} t ${x.t.toFixed(3)}: kama: banig() as by hand`);
  }
  // a floor .3 m up (a house on posts): a mat on it lies on it, the feet never under it
  const p = fake(), o = { higaan: [0, .315, .1], ulo: ULO, sahig: .3 }, { tapos, out } = run(humiga, o, p);
  humiga(p, tapos, o); near(p.root.position.y, .315 - p.upoTaas, 1e-12, 'on the raised mat');
  for (const x of out) assert.ok(x.pos.y + balakang(p, poseNg(x.set.pose)) - lakad.paaLalim(poseNg(x.set.pose), p) >= .3 - 1e-3, `t ${x.t}: under the raised floor`);
  assert.ok(out.some(x => sahigNg(x.set)), 'the floor path');
  // .2 m and more over the floor is a raised bed: its edge seat as before (no floor sit)
  assert.ok(!run(humiga, { higaan: [0, .5, .1], ulo: ULO, sahig: .3 }).out.some(x => sahigNg(x.set)), 'a bed .2 m over a raised floor');
});
