import test from 'node:test';
import assert from 'node:assert/strict';
import { umupo, tumayo, humiga, bumangon } from '../src/kilos.js';
import { upoTayo, upoY, paaHarap, piliView, UPO_VIEWS, VIEWS, harapPaaLalim, HIGA_LALIM, HIGA_IKLI } from '../src/lakad.js';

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
  const lalim = s => harapPaaLalim(s.pose.legs, upoNg(s.pose), { hita, binti: BINTI, angat: angat(s), hihiga: s.hihiga });
  // the lying legs at higa 0, as tauhan.js draws them flat (straight down the card, turned out .05)
  const higa0 = Math.cos(.05) * BINTI * Math.min(HIGA_IKLI, (ANGAT + HIGA_LALIM) / BINTI);
  for (const name of ['humiga', 'humiga tagilid, fast', 'bumangon', 'bumangon upo']) {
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
        near(lalim(upo(a) ? a : b), higa0, 1e-12, `${name} t ${out[i].t.toFixed(3)}: seated next to lying`);
        assert.ok(higa0 <= ANGAT + HIGA_LALIM, `${name}: within HIGA_LALIM of the surface`);
      }
    }
    assert.ok(pares > 100, `${name}: ${pares} seated frame pairs`);
  }
});
