import test from 'node:test';
import assert from 'node:assert/strict';
import {
  limbPts, lakad, takbo, walkLimb, ISTILO, PSI, hakbangHaba, paaHarap, VIEWS, piliView, daanSa, lakadSa, bobSagad,
  WALK_KALIM, upoTayo, upoY, upoHarap, higaAnyo, higaTanaw, higaBinti, harapPaaLalim, HIGA_LALIM,
} from '../src/lakad.js';

// oracle: the old tauhan.js bodies
function oldLakad(p, k = 1) {
  const s = Math.sin(p), c = Math.cos(p);
  const leg = (s, c) => [.42 * s * k, -.85 * Math.max(0, c) * k];
  return { legs: { L: leg(s, c), R: leg(-s, -c) }, arms: { L: [-.45 * s * k, .3], R: [.45 * s * k, .3] },
    bob: (1 - Math.cos(.42 * k * Math.max(Math.abs(s), 0))) * .33 };
}
function oldTakbo(p, k = 1) {
  const s = Math.sin(p), c = Math.cos(p);
  const leg = (s, c) => [.72 * s * k, -1.5 * Math.max(0, c) * k - .2];
  return { legs: { L: leg(s, c), R: leg(-s, -c) }, arms: { L: [-.85 * s * k, 1.3], R: [.85 * s * k, 1.3] },
    bob: (1 - Math.cos(.72 * k * Math.abs(s))) * .3 - .02 * Math.abs(c), lean: .12 * k };
}
const close = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-12, `${m}: ${a} vs ${b}`);
const pair = (a, b, m) => { close(a[0], b[0], m); close(a[1], b[1], m); };
const phases = []; for (let p = 0; p <= 2 * Math.PI; p += .1) phases.push(p);

test('lakad matches the old formula', () => {
  for (const k of [1, .6]) for (const p of phases) {
    const n = lakad(p, k), o = oldLakad(p, k);
    for (const s of ['L', 'R']) { pair(n.legs[s], o.legs[s], 'leg'); pair(n.arms[s], o.arms[s], 'arm'); }
    close(n.bob, o.bob, 'bob'); close(n.lean, 0, 'lean');
    assert.equal(n.lakad, true); assert.equal(n.istilo, 'karaniwan');
  }
});
test('takbo matches the old formula', () => {
  for (const k of [1, .6]) for (const p of phases) {
    const n = takbo(p, k), o = oldTakbo(p, k);
    for (const s of ['L', 'R']) { pair(n.legs[s], o.legs[s], 'leg'); pair(n.arms[s], o.arms[s], 'arm'); }
    close(n.bob, o.bob, 'bob'); close(n.lean, o.lean, 'lean');
  }
});
test('walkLimb at gilid equals limbPts', () => {
  for (let a1 = -1.5; a1 <= 1.5; a1 += .25) for (let a2 = -2; a2 <= 1; a2 += .25) {
    const n = walkLimb(0, -.355, a1, a2, .18, .17, Math.PI / 2), o = limbPts(0, -.355, 1, a1, a2, .18, .17);
    for (let i = 0; i < 3; i++) pair(n[i], o[i], 'pt'); close(n[3], o[3], 'b');
  }
});
test('walkLimb at harap: x stays, forward swing shortens the limb', () => {
  const [h, k, f] = walkLimb(.05, -.355, .6, -.3, .18, .17, PSI.harap);
  for (const q of [h, k, f]) close(q[0], .05, 'x');
  close(k[1], -.355 + Math.cos(.6) * .18, 'knee y');
  const down = walkLimb(.05, -.355, 0, 0, .18, .17, PSI.harap);
  assert.ok(f[1] < down[2][1], 'foot higher');
  assert.ok(f[1] - h[1] < .35, 'shorter');
});
test('walkLimb kalim: 0 gives the old points, gilid ignores it, harap lowers forward points and likod raises them', () => {
  for (let a1 = -1.5; a1 <= 1.5; a1 += .25) for (let a2 = -2; a2 <= 1; a2 += .25) for (const psi of Object.values(PSI)) {
    assert.deepEqual(walkLimb(.05, -.355, a1, a2, .18, .17, psi, 0), walkLimb(.05, -.355, a1, a2, .18, .17, psi));
    if (psi !== PSI.gilid) continue;
    const n = walkLimb(0, -.355, a1, a2, .18, .17, psi, .22), o = limbPts(0, -.355, 1, a1, a2, .18, .17);
    for (let i = 0; i < 3; i++) pair(n[i], o[i], 'gilid pt'); close(n[3], o[3], 'b');
  }
  // a forward thigh (f .18 sin .5) and a foot further forward: down by f cos(psi) kalim
  const f1 = .18 * Math.sin(.5), f2 = f1 + .17 * Math.sin(.3);
  const flat = walkLimb(.05, -.355, .5, -.2, .18, .17, PSI.harap);
  const front = walkLimb(.05, -.355, .5, -.2, .18, .17, PSI.harap, .22), back = walkLimb(.05, -.355, .5, -.2, .18, .17, PSI.likod, .22);
  close(front[0][1], flat[0][1], 'hip stays'); close(front[1][1] - flat[1][1], f1 * .22, 'harap knee lower');
  close(front[2][1] - flat[2][1], f2 * .22, 'harap foot lower'); close(back[2][1] - flat[2][1], -f2 * .22, 'likod foot higher');
  for (let i = 0; i < 3; i++) close(front[i][0], flat[i][0], 'x unchanged');
});
test('every style is finite', () => {
  const fin = v => typeof v === 'object' ? Object.values(v).every(fin) : Number.isFinite(v);
  for (const name of Object.keys(ISTILO)) for (const p of phases) {
    const w = lakad(p, 1, name);
    assert.ok(fin(w.legs) && fin(w.arms) && fin(w.bob) && fin(w.lean), `${name} ${p}`);
    assert.ok(ISTILO[name].bilis > 0);
  }
  assert.deepEqual(Object.keys(ISTILO).sort(), ['karaniwan', 'mabagal', 'masaya', 'pagod', 'pasan', 'takbo', 'takot']);
});
test('hakbangHaba', () => {
  const b = .567, h = hakbangHaba('karaniwan', 1, b);
  close(h, 2 * (paaHarap(lakad(Math.PI / 2), 'L', b) - paaHarap(lakad(3 * Math.PI / 2), 'L', b)), 'stride');
  assert.ok(h > .8 && h < 1.1, `stride ${h}`);
});

const DEG = Math.PI / 180;
const at = a => [Math.sin(a), Math.cos(a)];
const angleDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) < tol, `${m}: ${a} vs ${b}`);

test('piliView: the view thresholds', () => {
  assert.deepEqual(VIEWS, ['harap', 'pahilis', 'gilid', 'pahilisLikod', 'likod']);
  const table = [[22.4, 'harap'], [22.6, 'pahilis'], [67.4, 'pahilis'], [67.6, 'gilid'], [112.4, 'gilid'],
    [112.6, 'pahilisLikod'], [157.4, 'pahilisLikod'], [157.6, 'likod']];
  for (const [deg, view] of table) for (const side of [1, -1]) {
    assert.equal(piliView(0, at(side * deg * DEG)).view, view, `${side * deg} deg`);
  }
});
test('piliView: flip from the side; harap and likod keep the given flip', () => {
  assert.deepEqual(piliView(Math.PI / 2, [0, 1]), { view: 'gilid', flip: 1 });
  assert.deepEqual(piliView(Math.PI / 2, [0, -1]), { view: 'gilid', flip: -1 });
  assert.deepEqual(piliView(0, at(-45 * DEG), { flip: -1 }), { view: 'pahilis', flip: 1 });
  assert.deepEqual(piliView(0, at(135 * DEG), { flip: 1 }), { view: 'pahilisLikod', flip: -1 });
  assert.deepEqual(piliView(0, [0, 1], { flip: -1 }), { view: 'harap', flip: -1 });
  assert.deepEqual(piliView(0, [0, -1], { flip: -1 }), { view: 'likod', flip: -1 });
  assert.deepEqual(piliView(0, [0, -1]), { view: 'likod', flip: 1 });
});
test('piliView: the angle wraps', () => {
  assert.equal(piliView(179 * DEG, at(-179 * DEG)).view, 'harap');
  assert.equal(piliView(-179 * DEG, at(179 * DEG)).view, 'harap');
  assert.equal(piliView(4 * Math.PI, [0, -1]).view, 'likod');
});
test('piliView: overhead uses the look direction reversed', () => {
  assert.deepEqual(piliView(0, [0, 0], { tingin: [0, -1] }), { view: 'harap', flip: 1 });
  assert.deepEqual(piliView(0, [.01, -.02], { tingin: [0, 1] }), { view: 'likod', flip: 1 });
  assert.deepEqual(piliView(Math.PI / 2, [0, 0], { tingin: [0, -1] }), { view: 'gilid', flip: 1 });
  for (const tingin of [[0, 0], null]) {
    assert.deepEqual(piliView(1, [0, 0], { tingin, flip: -1 }), { view: 'harap', flip: -1 });
  }
});
test('piliView: restricted views take the nearest', () => {
  const views = ['harap', 'gilid', 'likod'];
  assert.equal(piliView(0, at(40 * DEG), { views }).view, 'harap');
  assert.equal(piliView(0, at(50 * DEG), { views }).view, 'gilid');
  assert.equal(piliView(0, at(140 * DEG), { views }).view, 'likod');
  for (let deg = -180; deg <= 180; deg += 5) {
    assert.equal(piliView(0, at(deg * DEG), { views: ['gilid'] }).view, 'gilid', `${deg} deg`);
  }
});
test('piliView: pahilis narrows the diagonals (1 or unset: as before, 0: none), for a turn into a seat', () => {
  const D3 = ['harap', 'gilid', 'likod'];
  for (let deg = -180; deg <= 180; deg += 2.5) {
    const s = at(deg * DEG), m = `${deg} deg`;
    assert.deepEqual(piliView(0, s, { pahilis: 1 }), piliView(0, s), `${m}: 1 is the old pick`);
    assert.deepEqual(piliView(0, s, { pahilis: 2 }), piliView(0, s), `${m}: over 1 too`);
    assert.deepEqual(piliView(0, s, { pahilis: 0 }), piliView(0, s, { views: D3 }), `${m}: 0 drops them`);
    // half: a diagonal only within 11.25 deg of its own 45 or 135 deg
    const off = Math.min(Math.abs(Math.abs(deg) - 45), Math.abs(Math.abs(deg) - 135));
    const v = piliView(0, s, { pahilis: .5 }).view;
    if (off <= 11.25) assert.ok(v === 'pahilis' || v === 'pahilisLikod', `${m}: ${v}`);
    else assert.equal(v, piliView(0, s, { views: D3 }).view, m);
  }
  // as it narrows at a fixed angle the view changes once, from the diagonal to the nearer of the others
  const seen = []; for (let w = 1; w >= 0; w -= .01) { const v = piliView(0, at(30 * DEG), { pahilis: w }).view; if (seen.at(-1) !== v) seen.push(v); }
  assert.deepEqual(seen, ['pahilis', 'harap']);
  // a list of diagonals only keeps them
  assert.equal(piliView(0, at(10 * DEG), { views: ['pahilis'], pahilis: 0 }).view, 'pahilis');
});

test('daanSa: a straight path', () => {
  const d = daanSa([[0, 0], [4, 0]], 2);
  near(d.x, 2, 1e-12, 'x'); near(d.z, 0, 1e-12, 'z'); near(d.papunta, Math.PI / 2, 1e-12, 'papunta');
  const a = daanSa([[0, 0], [4, 0]], -1), b = daanSa([[0, 0], [4, 0]], 9);
  near(a.x, 0, 1e-12, 'clamped start'); near(b.x, 4, 1e-12, 'clamped end');
});
test('daanSa: the heading eases round a corner, the position stays on the path', () => {
  const daan = [[0, 0], [4, 0], [4, 4]];
  for (const kanto of [undefined, .15 * 1.2]) {
    let prev = daanSa(daan, 3, kanto);
    for (let s = 3.02; s <= 5; s += .02) {
      const d = daanSa(daan, s, kanto);
      assert.ok(angleDiff(d.papunta, prev.papunta) < .15, `jump at ${s}: ${d.papunta} vs ${prev.papunta}`);
      if (s <= 4) { near(d.z, 0, 1e-9, 'on the first leg'); near(d.x, s, 1e-9, 'x'); }
      else { near(d.x, 4, 1e-9, 'on the second leg'); near(d.z, s - 4, 1e-9, 'z'); }
      prev = d;
    }
  }
  near(daanSa(daan, 3.7).papunta, Math.PI / 2, 1e-12, 'before the corner');
  near(daanSa(daan, 4.3).papunta, 0, 1e-12, 'past the corner');
  near(daanSa(daan, 4).papunta, Math.PI / 4, 1e-12, 'halfway at the corner');
});

const BINTI = .567;
const fake = () => ({
  root: { position: { x: 0, y: .3, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } } },
  set(o) { this.last = o; },
  binti: BINTI,
});
const stanceBend = istilo => -ISTILO[istilo].yuko;

// walks a fake person along [[0, 0], [layo, 0]] in frames of 1/120 s; each walking frame goes to check(pose, phase).
// The planted foot is R while cos(phase) > 0, else L; its ground x is root x + paaHarap. Returns the worst ground
// movement of a foot through one stance, and the number of stances.
function walkStraight(istilo, layo, bilis, k = 1, check = () => {}) {
  const daan = [[0, 0], [layo, 0]];
  const n = Math.max(1, Math.ceil(2 * layo / hakbangHaba(istilo, k, BINTI))), stride = 2 * layo / n;
  const p = fake(), runs = [];
  let tapos = Infinity, lastX = -Infinity;
  for (let i = 0; i / 120 < tapos; i++) {
    const t = i / 120;
    ({ tapos } = lakadSa(p, t, { daan, bilis, istilo, k }));
    assert.equal(p.root.position.y, .3, 'y kept');
    near(p.root.position.z, 0, 1e-12, 'z on the path');
    assert.ok(p.root.position.x >= lastX - 1e-12, `${istilo}: the root went back at t ${t}`);
    lastX = p.root.position.x;
    const phase = 2 * Math.PI * Math.min(bilis * t, layo) / stride, leg = Math.cos(phase) > 0 ? 'R' : 'L';
    check(p.last.pose, phase);
    const x = p.root.position.x + paaHarap(p.last.pose, leg, BINTI) * Math.sin(p.last.papunta);
    const run = runs.at(-1);
    if (run?.leg === leg) { run.min = Math.min(run.min, x); run.max = Math.max(run.max, x); }
    else runs.push({ leg, min: x, max: x });
  }
  return { worst: Math.max(...runs.map(r => r.max - r.min)), stances: runs.length, n };
}

test('lakadSa: the stance foot stays planted, every style', () => {
  for (const istilo of Object.keys(ISTILO)) {
    const { worst, stances, n } = walkStraight(istilo, 10, 1.2);
    assert.ok(worst < .01, `${istilo}: a stance foot moved ${worst} m`);
    assert.equal(stances, n + 1, `${istilo}: stances`);
  }
});
test('lakadSa: short walks keep the feet planted and never go past the style at the caller\'s k', () => {
  for (const istilo of Object.keys(ISTILO)) for (const [k, step] of [[1, .05], [.6, .25]]) {
    // the style's widest values at k: swing and bob peak at phase PI/2, the knee lift at phase 0
    const tuktok = lakad(Math.PI / 2, k, istilo), una = lakad(0, k, istilo);
    const swing = Math.abs(tuktok.legs.L[0]), knee = Math.abs(una.legs.L[1]);
    const over = (v, max, m) => assert.ok(Math.abs(v) <= Math.abs(max) + 1e-9, `${m}: ${v} past ${max}`);
    for (let i = 0; .3 + i * step <= 4 + 1e-9; i++) {
      const layo = .3 + i * step, m = `${istilo} k ${k} on ${layo.toFixed(2)} m`;
      const { worst } = walkStraight(istilo, layo, ISTILO[istilo].bilis, k, (pose, phase) => {
        for (const leg of ['L', 'R']) {
          over(pose.legs[leg][0], swing, `${m} ${leg} swing`);
          over(pose.legs[leg][1], knee, `${m} ${leg} knee`);
        }
        const arms = ['L', 'R'].flatMap(side => [0, 1].map(q => [side, q]));
        if (!Array.isArray(pose.arms.L)) assert.deepEqual(pose.arms, tuktok.arms, `${m} arms`); // pasan's fixed arms
        else for (const [side, q] of arms) over(pose.arms[side][q], tuktok.arms[side][q], `${m} ${side} arm`);
        assert.ok(pose.bob <= tuktok.bob + 1e-9, `${m} bob ${pose.bob}`);
        over(pose.lean, una.lean, `${m} lean`);
        // only the swing is fitted: knees (but for the eased swing knee), arms and lean are the caller's k; the bob is
        // the caller's k's, capped in each view by bobSagad (this person has no taas: an adult's leg), and pose.bob is
        // the lowest of those
        const ref = lakad(phase, k, istilo), stance = Math.cos(phase) > 0 ? 'R' : 'L';
        near(pose.legs[stance][1], ref.legs[stance][1], 1e-9, `${m} stance knee`);
        assert.deepEqual([pose.arms, pose.lean], [ref.arms, ref.lean], `${m} arms and lean`);
        const sagad = bobSagad(pose);
        assert.deepEqual(Object.keys(pose.bobSa), VIEWS, `${m} bobSa views`);
        for (const v of VIEWS) near(pose.bobSa[v], Math.min(ref.bob, sagad[v]), 1e-12, `${m} bob in ${v}`);
        near(pose.bob, Math.min(...VIEWS.map(v => pose.bobSa[v])), 1e-12, `${m} bob`);
      });
      assert.ok(worst < .01, `${m}: a stance foot moved ${worst} m`);
    }
  }
});
test('lakadSa: stands before and after the walk, and ends on both feet', () => {
  const daan = [[0, 0], [3, 0], [3, 2]], simula = 1;
  for (const istilo of Object.keys(ISTILO)) {
    const p = fake(), o = { daan, istilo, simula };
    const w = lakadSa(p, .5, o);
    near(w.layo, 5, 1e-12, 'layo');
    near(w.tapos, simula + 5 / ISTILO[istilo].bilis, 1e-12, 'tapos');
    assert.equal(w.p, p);
    // sahig null: a floor kilos.js left on the person does not hold the shadow there (docs/tauhan.md, "Taking over")
    assert.deepEqual(Object.keys(p.last).sort(), ['papunta', 'pose', 'sahig', 't']);
    assert.equal(p.last.pose, 'tayo'); assert.equal(p.last.t, .5); assert.equal(p.last.sahig, null);
    near(p.root.position.x, 0, 1e-12, 'start x'); near(p.root.position.z, 0, 1e-12, 'start z');
    near(p.last.papunta, Math.PI / 2, 1e-12, 'first heading');
    lakadSa(p, w.tapos + 1, o);
    assert.equal(p.last.pose, 'tayo');
    near(p.root.position.x, 3, 1e-12, 'end x'); near(p.root.position.z, 2, 1e-12, 'end z');
    near(p.last.papunta, 0, 1e-12, 'last heading');
    for (const t of [w.tapos - 1e-6, w.tapos]) {
      lakadSa(p, t, o);
      const gap = Math.hypot(p.root.position.x - 3, p.root.position.z - 2);
      assert.ok(gap < .005, `${istilo}: ${gap} m from the end at ${t}, tapos ${w.tapos}`);
    }
    for (const t of [simula, (Math.ceil(w.tapos * 120) - 1) / 120]) {
      lakadSa(p, t, o);
      assert.equal(typeof p.last.pose, 'object', `${istilo}: walking at ${t}`);
      for (const leg of ['L', 'R']) {
        near(p.last.pose.legs[leg][1], stanceBend(istilo), .05, `${istilo} ${leg} knee at ${t}`);
      }
    }
    lakadSa(p, (simula + w.tapos) / 2, o);
    assert.equal(p.last.pose.lakad, true); assert.equal(p.last.pose.istilo, istilo);
  }
  const p = fake();
  lakadSa(p, 0, { daan, simula, pose: 'kaway' });
  assert.equal(p.last.pose, 'kaway');
});
test('lakadSa is pure in t, and at(time) is where it puts the root', () => {
  const o = { daan: [[0, 0], [3, 0], [3, 2], [-1, 2]], istilo: 'masaya', simula: .4 };
  const p = fake(), snap = () => ({ set: p.last, pos: { ...p.root.position } });
  const a = lakadSa(p, 3, o), A = snap();
  lakadSa(p, 1, o);
  const b = lakadSa(p, 3, o), B = snap();
  assert.deepEqual(B, A);
  assert.deepEqual(b.at(2.2), a.at(2.2));
  for (const t of [0, .4, 1, 2.5, 3.33, a.tapos - .01, a.tapos, 9]) {
    const w = lakadSa(p, t, o);
    assert.deepEqual(w.at(t), { x: p.root.position.x, z: p.root.position.z, papunta: p.last.papunta });
    assert.equal(w.papunta, p.last.papunta);
  }
});
test('lakadSa: degenerate paths stand at the point', () => {
  const cases = [
    [{ daan: [[2, 3]] }, [2, 3]],
    [{ daan: [[0, 0], [0, 0]] }, [0, 0]],
    [{ daan: [[2, 3], [5, 3]], bilis: 0 }, [2, 3]],
  ];
  for (const [o, [x, z]] of cases) for (const t of [0, 1, 5]) {
    const p = fake(), w = lakadSa(p, t, { ...o, simula: 1, pose: 'kaway' });
    assert.equal(w.tapos, 1);
    assert.equal(p.last.pose, 'kaway');
    assert.equal(p.root.position.x, x); assert.equal(p.root.position.z, z);
    const a = w.at(t);
    for (const v of [w.layo, w.papunta, p.last.papunta, a.x, a.z, a.papunta]) {
      assert.ok(Number.isFinite(v), JSON.stringify(o));
    }
  }
});
test('lakadSa: k <= 0 (or not a number) is no walk: standing at the start, as bilis 0', () => {
  for (const k of [0, -.5, NaN]) for (const t of [0, 1, 5]) {
    const p = fake(), w = lakadSa(p, t, { daan: [[2, 3], [8, 3]], simula: 1, pose: 'kaway', k });
    assert.equal(w.tapos, 1, `k ${k}`); assert.equal(w.layo, 6);
    assert.equal(p.last.pose, 'kaway', `k ${k} t ${t}`);
    assert.equal(p.root.position.x, 2); assert.equal(p.root.position.z, 3);
    near(p.last.papunta, Math.PI / 2, 1e-12, 'faces along the path');
  }
  // a small k still walks, in many short steps
  const p = fake(); lakadSa(p, 2, { daan: [[0, 0], [6, 0]], k: .05 });
  assert.equal(typeof p.last.pose, 'object'); assert.ok(p.root.position.x > 0);
});
test("lakad('pasan') hands out a copy of its fixed arms", () => {
  const before = JSON.stringify(ISTILO.pasan.arms), a = lakad(1, 1, 'pasan');
  assert.deepEqual(a.arms, ISTILO.pasan.arms);
  a.arms.L.ik[0] = 9; a.arms.R.ikGilid = [0, 0]; a.arms.L = [0, 0];
  assert.equal(JSON.stringify(ISTILO.pasan.arms), before, 'the table is unchanged');
  assert.deepEqual(lakad(2, 1, 'pasan').arms, ISTILO.pasan.arms, 'the next call too');
  assert.notEqual(lakad(1, 1, 'pasan').arms.L.ik, lakad(1, 1, 'pasan').arms.L.ik, 'a new array each call');
});

// the feet as tauhan.js draws a walk, independently of bobSagad: gilid with limbPts and the whole lean about the
// ground point; harap and likod with walkLimb's depth cue (only lifting, as the legs take it) and each vertical run by
// cos .05. Points: the ankle, and in gilid the sole .035 ahead of it. Returns the lowest point's y (body units, + down)
const HIP = -.355, TH = .18, SH = .17;
function paaY(pose, view, bob) {
  let lo = -Infinity;
  for (const k of ['L', 'R']) {
    const [a1, a2] = pose.legs[k];
    if (view === 'gilid') {
      const [x, y] = limbPts(0, HIP, 1, a1, a2, TH, SH)[2], l = pose.lean || 0;
      for (const px of [x, x + .035]) lo = Math.max(lo, bob + px * Math.sin(l) + y * Math.cos(l));
    } else {
      const flat = walkLimb(0, HIP, a1, a2, TH, SH, PSI[view])[2];
      const cue = walkLimb(0, HIP, a1, a2, TH, SH, PSI[view], WALK_KALIM)[2];
      lo = Math.max(lo, bob + HIP + Math.cos(.05) * (Math.min(flat[1], cue[1]) - HIP));
    }
  }
  return lo;
}
const TAYO_Y = { L: [.05, 0], R: [.05, 0] };
test('bobSagad: a lakadSa walk never puts a foot below tayo\'s, in gilid, harap or likod, and lands on it', () => {
  // tayo is not a walk: every view draws its legs with limbPts, the ankle at HIP + .35 cos .05
  const tayo = paaY({ legs: TAYO_Y }, 'gilid', 0);
  near(tayo, HIP + .35 * Math.cos(.05), 1e-12, 'tayo\'s ankle');
  for (const istilo of Object.keys(ISTILO)) for (const view of ['gilid', 'harap', 'likod']) {
    const p = { ...fake(), taas: 1.62, binti: .35 * 1.62, hita: .18 * 1.62 }, o = { daan: [[0, 0], [6, 0]], istilo };
    const { tapos } = lakadSa(p, 0, o);
    let lowest = -Infinity;
    for (let t = 0; t < tapos; t += 1 / 120) {
      lakadSa(p, t, o); const pose = p.last.pose; if (typeof pose !== 'object') continue;
      const y = paaY(pose, view, pose.bobSa[view]) - tayo;
      assert.ok(y <= 1e-9, `${istilo} ${view} t ${t.toFixed(3)}: a foot ${(y * 162).toFixed(2)} cm into the road`);
      lowest = Math.max(lowest, y);
    }
    // where the cap acts the lowest foot lands on tayo's: karaniwan, masaya and takbo bounce enough to reach it in
    // every view (likod too: there the depth cue lifts the forward foot, and the cap allows for it rather than float)
    if (['karaniwan', 'masaya', 'takbo'].includes(istilo)) near(lowest, 0, 1e-9, `${istilo} ${view} lands`);
  }
  // the check sees a dip: lakad's own bob sinks masaya's foot (the gilid sole and the harap ankle) over 1.5 cm
  for (const view of ['gilid', 'harap']) {
    let raw = -Infinity;
    for (const ph of phases) { const w = lakad(ph, 1, 'masaya'); raw = Math.max(raw, paaY(w, view, w.bob) - tayo); }
    assert.ok(raw * 162 > 1.5, `masaya ${view}: lakad's bob sank the foot only ${(raw * 162).toFixed(2)} cm`);
  }
});
test('bobSagad: the lean lowers the cap only as far as the view is side-on; an old body\'s own lean counts', () => {
  const pose = lakad(1.2, 1, 'takbo'), noLean = { ...pose, lean: 0 }, a = bobSagad(pose), b = bobSagad(noLean);
  assert.ok(a.gilid < b.gilid - .01, `gilid ${a.gilid} vs ${b.gilid}`);
  assert.ok(a.pahilis < b.pahilis && b.pahilis - a.pahilis < b.gilid - a.gilid, 'pahilis less than gilid');
  close(a.harap, b.harap, 'harap: no lean'); close(a.likod, b.likod, 'likod: no lean');
  const lolo = bobSagad(pose, { hilig: .05 });
  assert.ok(lolo.gilid < a.gilid, 'an old person\'s stoop lowers the gilid cap');
  // a bean body's shorter thigh (P.hita) changes where a bent knee puts the foot
  const bean = bobSagad(pose, { binti: .32, hita: .15 }), sameShare = bobSagad(pose, { binti: .32 });
  assert.notEqual(bean.gilid, sameShare.gilid);
  // lakad() itself carries no per-view bob: old callers draw as before
  assert.equal(lakad(1.3).bobSa, undefined); assert.equal(takbo(2).bobSa, undefined);
});
test('lakadSa: an unknown style or an empty path throws', () => {
  assert.throws(() => lakadSa(fake(), 0, { daan: [[0, 0], [1, 0]], istilo: 'sayaw' }), /istilo/);
  assert.throws(() => lakadSa(fake(), 0, { daan: [] }), /daan/);
});

// ---- sitting down and standing up (Task 7A) ----
// POSES.tayo's and POSES.upo's legs and arms (tauhan.js), copied
const TAYO_POSE = { legs: { L: [.05, 0], R: [.05, 0] }, arms: { L: [.13, -.1], R: [.13, -.1] } };
const UPO_POSE = { legs: { L: [1.45, -1.45], R: [1.45, -1.45] }, arms: { L: [.25, -.5], R: [.25, -.5] } };
const KS = Array.from({ length: 101 }, (_, i) => i / 100);
// the side view's leg height, hip to foot (body units, the adult's thigh .18 and shin .17)
const legTaas = ([a1, a2]) => .18 * Math.cos(a1) + .17 * Math.cos(a1 + a2);
test('upoTayo: k 0 is tayo, k 1 is upo, and the move is marked for draw()', () => {
  const a = upoTayo(0), b = upoTayo(1);
  assert.deepEqual(a.legs, TAYO_POSE.legs); assert.deepEqual(b.legs, UPO_POSE.legs);
  assert.deepEqual(a.arms, TAYO_POSE.arms); assert.deepEqual(b.arms, UPO_POSE.arms);
  assert.equal(a.upo, 0); assert.equal(b.upo, 1); assert.equal(upoTayo(.4).upo, .4);
  for (const k of [0, .4, 1]) assert.equal(upoTayo(k).lakad, true);
  // out of range or not a number: held at the ends
  assert.deepEqual(upoTayo(-.5), a); assert.deepEqual(upoTayo(NaN), a); assert.deepEqual(upoTayo(1.5), b);
  // the two legs move together, and a caller that changes one does not change the other or the next call
  for (const k of KS) assert.deepEqual(upoTayo(k).legs.L, upoTayo(k).legs.R, `k ${k}`);
  const c = upoTayo(.5); c.legs.L[0] = 9; assert.notEqual(c.legs.R[0], 9); assert.notEqual(upoTayo(.5).legs.L[0], 9);
  assert.throws(() => upoTayo(.5, { istilo: 'sayaw' }), /istilo/);
});
test('piliView: with dulo (the seated heading) the diagonals narrow only on the side where the camera is off dulo', () => {
  // the camera 50 deg off dulo (0): pahilis narrows on its far side (over 45 deg) and stays whole on the near side
  const dulo = 0, cam = at(50 * DEG);
  for (const [heading, pahilis, want] of [
    [20 * DEG, .1, 'pahilis'],      // 30 deg off the heading: the whole side, under 45 (22.5 .. 45)
    [5 * DEG, .1, 'pahilis'],       // 45 deg: the diagonal itself
    [3 * DEG, .1, 'pahilis'],       // 47 deg: within .1 x 22.5 = 2.25 deg past it
    [2 * DEG, .1, 'gilid'],         // 48 deg: past that
    [0, 0, 'gilid'],                // at dulo, pahilis 0: no diagonal (the camera's side is the narrowed one)
    [30 * DEG, 0, 'harap'],         // 20 deg: harap, as always
  ]) assert.equal(piliView(heading, cam, { pahilis, dulo }).view, want, `heading ${heading / DEG} pahilis ${pahilis}`);
  // without dulo both sides narrow: 30 deg off is harap at pahilis .1
  assert.equal(piliView(20 * DEG, cam, { pahilis: .1 }).view, 'harap');
  // a turn from heading 140 deg to dulo, the camera from 90 deg off on one side through the front to 50 deg on the
  // other: gilid, pahilis, harap, pahilis, gilid, one view at a time, the last pahilis a sixth of the turn (narrowed on
  // both sides it was 1 % of it: a turn sampled by frames went from harap straight to gilid)
  const seen = []; for (let s = 0; s <= 1; s += .001) { const v = piliView((140 - 140 * s) * DEG, cam, { pahilis: 1 - s, dulo }).view; if (seen.at(-1) !== v) seen.push(v); }
  assert.deepEqual(seen, ['gilid', 'pahilis', 'harap', 'pahilis', 'gilid']);
  let last = 0; for (let s = .5; s <= 1; s += .0001) if (piliView((140 - 140 * s) * DEG, cam, { pahilis: 1 - s, dulo }).view === 'pahilis') last += .0001;
  assert.ok(last > .15, `the last pahilis: ${last.toFixed(3)} of the turn`);
  // pahilis 1 (or unset) with dulo: the old pick
  for (let deg = -180; deg <= 180; deg += 5) assert.deepEqual(piliView(0, at(deg * DEG), { dulo: 1 }), piliView(0, at(deg * DEG)), `${deg} deg`);
});

test('upoTayo: once part way down, only harap, gilid and likod (a seated pose never takes a diagonal)', () => {
  assert.equal(upoTayo(0).views, undefined, 'standing: every view, as tayo');
  for (const k of [1e-9, .01, .5, .99, 1]) assert.deepEqual(upoTayo(k).views, ['harap', 'gilid', 'likod'], `k ${k}`);
  // a copy each call
  const a = upoTayo(.5); a.views.push('pahilis'); assert.deepEqual(upoTayo(.5).views, ['harap', 'gilid', 'likod']);
});
test('upoTayo: the lean is 0 at k 0 and k 1 and peaks between k .3 and .7', () => {
  assert.equal(upoTayo(0).lean, 0); assert.equal(upoTayo(1).lean, 0);
  let best = 0; for (const k of KS) if (upoTayo(k).lean > upoTayo(best).lean) best = k;
  assert.ok(best >= .3 && best <= .7, `peak at k ${best}`);
  assert.ok(upoTayo(best).lean > .15, `peak lean ${upoTayo(best).lean}`);
  for (const k of KS) assert.ok(upoTayo(k).lean >= 0, `k ${k} leans back`);
  // a tired walk style leans more
  assert.ok(upoTayo(.5, { istilo: 'pagod' }).lean > upoTayo(.5).lean);
});
test('upoTayo: the foot\'s height under the hip changes smoothly, and only down to the seated one', () => {
  for (let i = 1; i < KS.length; i++) {
    const h0 = legTaas(upoTayo(KS[i - 1]).legs.L), h1 = legTaas(upoTayo(KS[i]).legs.L);
    assert.ok(Math.abs(h1 - h0) <= .01, `k ${KS[i]}: a jump of ${(h1 - h0).toFixed(4)}`);
    assert.ok(h1 < h0 + 1e-12, `k ${KS[i]}: the foot drops away from the hip (${h0} to ${h1})`);
  }
  // finer: no jump hidden between the samples (the angle's own continuity, too)
  for (let i = 1; i <= 1000; i++) {
    const p = upoTayo((i - 1) / 1000).legs.L, q = upoTayo(i / 1000).legs.L;
    assert.ok(Math.abs(legTaas(q) - legTaas(p)) < .002, `k ${i / 1000}`);
    assert.ok(Math.abs(q[0] - p[0]) < .05 && Math.abs(q[1] - p[1]) < .05, `k ${i / 1000}: angles ${p} to ${q}`);
  }
});
test('upoHarap: the front view\'s knees and thigh; while on the feet the side view\'s leg is as tall', () => {
  assert.deepEqual(upoHarap(0), [.05, 1]); assert.deepEqual(upoHarap(1), [.12, .35]);
  // the leg's height in the front view (limbPts: spread buka, the thigh hita of .18, the shin .17 at the same angle)
  for (const k of KS.filter(k => k <= .7)) {
    const [buka, hita] = upoHarap(k);
    near(legTaas(upoTayo(k).legs.L), Math.cos(buka) * (.18 * hita + .17), 1e-9, `k ${k}`);
  }
});

// a person's drawn foot (the side view's) in the card at k, metres below the root: the seat drop (.2 u of the height),
// the hip (HIP), the leg (thigh hita, shin binti - hita), all turned by the body's own lean h about the ground point
const paaSaCard = (k, { binti, taas, hita, HIP, hilig = 0 }) => {
  const p = upoTayo(k), [a1, a2] = p.legs.L, f = hita * Math.sin(a1) + (binti - hita) * Math.sin(a1 + a2);
  const y = HIP * taas + hita * Math.cos(a1) + (binti - hita) * Math.cos(a1 + a2);
  return .2 * p.upo * taas + f * Math.sin(hilig) + y * Math.cos(hilig);
};
// the front, back and diagonal views' drawn foot, the same way: the knees apart and the thigh coming toward us
// (upoHarap; limbPts with the thigh's share of hita and the shin at the same angle)
const paaSaHarap = (k, { binti, taas, hita, HIP, hilig = 0 }) => {
  const [buka, bahagi] = upoHarap(k);
  return .2 * k * taas + (HIP * taas + Math.cos(buka) * (hita * bahagi + binti - hita)) * Math.cos(hilig);
};
// how far the root rises at k for the lower of the two drawn feet to stay where it stood at k 0
const baba = (k, m) => Math.max(paaSaCard(k, m) - paaSaCard(0, m), paaSaHarap(k, m) - paaSaHarap(0, m));
const ADULT = { binti: BINTI, taas: BINTI / .35, hita: BINTI * .18 / .35, HIP: -.355 };
const UPOTAAS = (.355 - .2) * BINTI / .35;
test('upoY: on the floor at k 0, on the seat at k 1, continuous', () => {
  // a chair, a high stool (just under the standing hips, .575 m), a chair on a sidewalk, low benches, and seats above
  // the hips (climbed onto)
  for (const [sahig, upuan] of [[0, .47], [0, .56], [.16, .62], [0, .3], [0, .4], [0, .7], [.16, 1]]) {
    assert.equal(upoY(BINTI, 0, sahig, upuan, UPOTAAS), sahig, `${upuan}: k 0`);
    assert.equal(upoY(BINTI, 1, sahig, upuan, UPOTAAS), upuan - UPOTAAS, `${upuan}: k 1`);
    assert.equal(upoY(BINTI, -1, sahig, upuan, UPOTAAS), sahig); assert.equal(upoY(BINTI, 2, sahig, upuan, UPOTAAS), upuan - UPOTAAS);
    let prev = sahig;
    for (let i = 1; i <= 1000; i++) {
      const y = upoY(BINTI, i / 1000, sahig, upuan, UPOTAAS);
      assert.ok(Number.isFinite(y) && Math.abs(y - prev) < .003, `${upuan} k ${i / 1000}: ${prev} to ${y}`);
      prev = y;
    }
  }
});
test('upoY: the feet stay on the floor until the hips are on the seat, then the hips stay on it', () => {
  // a child (thigh .16, shin .155 of 1.1 m), an old person (stooped .05), a bean (the thigh .03 shorter)
  const KID = { binti: .315 * 1.1, taas: 1.1, hita: .16 * 1.1, HIP: -.33 }, OLD = { ...ADULT, hilig: .05 };
  const BEAN = { binti: .32 * 1.62, taas: 1.62, hita: .15 * 1.62, HIP: -.355 };
  // seats a person of that size sits down on (below the standing hips: an adult's .575 m, a child's .363 m), down to
  // the lowest each seated drawing's feet still clear the floor on
  const SEATS = { adult: [[0, .39], [0, .42], [0, .47], [.16, .55]], kid: [[0, .3], [.16, .44]], old: [[0, .42], [0, .47], [.16, .55]], bean: [[0, .42], [0, .47]] };
  for (const [who, m, sukat] of [['adult', ADULT, undefined], ['kid', KID, KID], ['old', OLD, { hilig: .05 }], ['bean', BEAN, BEAN]]) {
    const upoTaas = (-m.HIP - .2) * m.taas;
    for (const [sahig, upuan] of SEATS[who]) {
      let onSeat = false, contact = null;
      for (const k of KS) {
        const y = upoY(m.binti, k, sahig, upuan, upoTaas, sukat), u = upoTayo(k).upo;
        // the side view's foot and the front, back and diagonal views' foot; the lower of them carries the weight
        const gilid = y - (paaSaCard(k, m) - paaSaCard(0, m)), harap = y - (paaSaHarap(k, m) - paaSaHarap(0, m));
        const foot = Math.min(gilid, harap), hip = y + (-m.HIP - .2 * u) * m.taas;
        near(foot, y - baba(k, m), 1e-12, `${who} ${upuan} k ${k}`);
        for (const [view, f] of [['side', gilid], ['front', harap]])
          assert.ok(f > sahig - 1e-9, `${who} ${upuan} k ${k}: the ${view} view's foot ${(sahig - f) * 100} cm into the floor`);
        assert.ok(hip > upuan - 1e-9, `${who} ${upuan} k ${k}: the hips ${(upuan - hip) * 100} cm into the seat`);
        if (!onSeat && hip - upuan < 1e-9) { onSeat = true; contact = k; }
        if (!onSeat) near(foot, sahig, 1e-9, `${who} ${upuan} k ${k}: the feet on the floor`);
        else near(hip, upuan, 1e-9, `${who} ${upuan} k ${k}: the hips on the seat`);
      }
      // a chair's height (.47 m over the floor) takes the weight while the side and front views still agree
      if (upuan - sahig > .45) assert.ok(contact > .3 && contact <= .7, `${who} ${upuan}: the seat at k ${contact}`);
    }
  }
});
test('upoY: a seat too low for the seated legs is reached by sinking over the last half only', () => {
  // the seated legs need the hips about .33 m over the floor (an adult of 1.62 m); a .25 m stool is too low
  const lo = k => upoY(BINTI, k, 0, .25, UPOTAAS);
  for (const k of KS.filter(k => k <= .5)) near(lo(k), baba(k, ADULT), 1e-9, `k ${k}`);
  assert.equal(lo(1), .25 - UPOTAAS);
});
test('upoY: a seat above the standing hips (a child on a chair) is climbed onto over the first half', () => {
  const KID = { taas: 1.1, hita: .16 * 1.1 }, binti = .315 * 1.1, upoTaas = .13 * 1.1, y = k => upoY(binti, k, 0, .47, upoTaas, KID);
  assert.equal(y(0), 0); assert.equal(y(1), .47 - upoTaas);
  for (let i = 1; i <= 1000; i++) assert.ok(Math.abs(y(i / 1000) - y((i - 1) / 1000)) < .003, `k ${i / 1000}`);
  // from k .5 on, the hips are on the seat
  for (const k of KS.filter(k => k >= .5)) near(y(k), .47 - upoTaas - .2 * (1 - k) * 1.1, 1e-9, `k ${k}`);
});

// ---- lying down (Task 7B) ----
// a camera at ground angle deg from the head's heading ulo, r metres out on the ground, up metres above the body
const saKam = (ulo, deg, r = 3) => { const a = ulo + deg * Math.PI / 180; return [r * Math.sin(a), r * Math.cos(a)]; };
const taasSa = (deg, r = 3) => r * Math.tan(deg * Math.PI / 180);   // the height that puts the camera at deg elevation
test('higaAnyo: from beside the body and low, profile; along the body or from high above, flat', () => {
  for (const ulo of [0, Math.PI / 2, Math.PI, -2.3]) {
    // beside (90 deg either side), low and a little up
    for (const deg of [90, -90, 60, -120]) for (const up of [0, .5, taasSa(40)])
      assert.equal(higaAnyo(ulo, saKam(ulo, deg), up), 'profile', `ulo ${ulo} ${deg} deg, ${up} m up`);
    // along the body, at the head end or the foot end
    for (const deg of [10, -10, 170, -170, 0, 180]) assert.equal(higaAnyo(ulo, saKam(ulo, deg), .3), 'flat', `ulo ${ulo} ${deg} deg`);
    // high above, even from beside
    for (const deg of [90, -90, 45]) assert.equal(higaAnyo(ulo, saKam(ulo, deg), taasSa(70)), 'flat', `ulo ${ulo} ${deg} deg at 70 deg up`);
  }
});
test('higaAnyo: the limits, 55 deg up and 30 deg off the body\'s axis', () => {
  assert.equal(higaAnyo(0, saKam(0, 90), taasSa(54)), 'profile');
  assert.equal(higaAnyo(0, saKam(0, 90), taasSa(56)), 'flat');
  for (const [deg, anyo] of [[29, 'flat'], [31, 'profile'], [151, 'flat'], [149, 'profile'], [-29, 'flat'], [-151, 'flat'], [-149, 'profile']])
    assert.equal(higaAnyo(0, saKam(0, deg), .2), anyo, `${deg} deg`);
});
test('higaAnyo: the angle wraps at +-180 deg', () => {
  const D = Math.PI / 180;
  // the head toward 179 deg, the camera at -179 deg (2 deg away across the wrap): along the body
  assert.equal(higaAnyo(179 * D, saKam(0, -179), .2), 'flat');
  // the head toward -170 deg, the camera at 170 deg (20 deg away), and at 175 deg the camera at -95 deg (90 deg away)
  assert.equal(higaAnyo(-170 * D, saKam(0, 170), .2), 'flat');
  assert.equal(higaAnyo(175 * D, saKam(0, -95), .2), 'profile');
  // a heading given past +-PI is the same heading
  assert.equal(higaAnyo(3 * Math.PI, saKam(0, 5), .2), 'flat');
  assert.equal(higaAnyo(3 * Math.PI, saKam(0, 95), .2), 'profile');
});
test('higaAnyo: right overhead (no ground direction) is flat; never a NaN pick', () => {
  assert.equal(higaAnyo(1, [0, 0], 3), 'flat');
  assert.equal(higaAnyo(1, [0, 0], 0), 'flat');
  assert.equal(higaAnyo(NaN, [1, 0], .2), 'flat');
});
test('higaTanaw: the drawing for each form; on the side the body turns between them', () => {
  for (const h of [.01, .3, .6, 1]) {
    assert.equal(higaTanaw(h, 'tihaya', 'profile'), 'gilid', `tihaya profile ${h}`);
    assert.equal(higaTanaw(h, 'tihaya', 'flat', true), 'harap', `tihaya flat ${h}`);
    assert.equal(higaTanaw(h, 'tihaya', 'flat', false), 'likod', `tihaya flat, seen from behind ${h}`);
    assert.equal(higaTanaw(h, undefined, 'profile'), 'gilid', 'panig: tihaya is the default');
  }
  // tagilid, seen from beside: sitting up seen from the side, then turning onto the side toward the camera
  assert.deepEqual([.05, .25, .3, .5, .7, .75, .9, 1].map(h => higaTanaw(h, 'tagilid', 'profile')),
    ['gilid', 'gilid', 'pahilis', 'pahilis', 'pahilis', 'harap', 'harap', 'harap']);
  // seen from above or along the body: sitting up seen from the front (or the back), lying on the side seen side-on
  assert.deepEqual([.05, .3, .5, .7, .75, 1].map(h => higaTanaw(h, 'tagilid', 'flat', true)), ['harap', 'pahilis', 'pahilis', 'pahilis', 'gilid', 'gilid']);
  assert.deepEqual([.05, .3, .5, .75, 1].map(h => higaTanaw(h, 'tagilid', 'flat', false)), ['likod', 'pahilisLikod', 'pahilisLikod', 'gilid', 'gilid']);
  assert.throws(() => higaTanaw(.5, 'dapa', 'profile'), /panig/);
});
test('higaBinti: the side view\'s legs stay along the bed while the body rolls back by higa x 90 deg', () => {
  for (let i = 0; i <= 100; i++) {
    const h = i / 100, [a1, a2] = higaBinti(h, 'tihaya');
    near(a1, (1 - h) * Math.PI / 2, 1e-12, `tihaya a1 at ${h}`); assert.equal(a2, 0);
    // turned with the body (h x 90 deg back), the thigh lies flat: 90 deg from straight down
    near(a1 + h * Math.PI / 2, Math.PI / 2, 1e-12, `the thigh along the bed at ${h}`);
    // on the side the knees bend, up to .4 rad lying; the shin stays along the bed too
    const [b1, b2] = higaBinti(h, 'tagilid');
    near(b2, -.4 * h, 1e-12, `tagilid knee at ${h}`); near(b1 + b2, a1, 1e-12, `tagilid shin at ${h}`);
  }
  assert.deepEqual(higaBinti(0, 'tagilid'), higaBinti(0, 'tihaya'));
  near(higaBinti(1, 'tagilid')[0], .4, 1e-12, 'lying on the side, the thigh .4 forward'); near(higaBinti(1, 'tagilid')[1], -.4, 1e-12, 'the knee bent .4');
  // out of range or not a number: held at the ends
  assert.deepEqual(higaBinti(-1, 'tihaya'), higaBinti(0, 'tihaya')); assert.deepEqual(higaBinti(2, 'tihaya'), higaBinti(1, 'tihaya'));
  assert.deepEqual(higaBinti(NaN, 'tihaya'), higaBinti(0, 'tihaya'));
});

// ---- the front view's feet, seated on a bed (harapPaaLalim) ----
// the front and back views' foot under the hips as tauhan.js drew it before the bed blend (draw()'s seated front legs:
// limbPts from the hip, upoHarap's spread and short thigh, the shin at the same angle), metres
const harapNgayon = (u, hita, binti) => {
  const [buka, bahagi] = upoHarap(u);
  return limbPts(0, 0, 1, buka, 0, hita * bahagi, binti - hita)[2][1];
};
const BANGKO = [1.45, -1.45], KAMA = [Math.PI / 2, 0];
const legsOf = l => ({ L: [...l], R: [...l] });
// three bodies as tauhan.js measures them (P.hita, P.binti, m), and the seated foot's depth it drew for each (pinned
// from the code before the blend: tauhan.js limbPts(hipX, HIP, sd, .12, 0, .35 th, SH), times the height): an adult
// (tatay, 1.7 m), a bean (bidaButil, 1.66 m: its thigh .03 of the height shorter), a child (bata, 1.12 m)
const KATAWAN = {
  tatay: { hita: .18 * 1.7, binti: .35 * 1.7, ngayon: 0.39325150066171644 },
  bidaButil: { hita: .15 * 1.66, binti: .32 * 1.66, ngayon: 0.3666938696526255 },
  bata: { hita: .16 * 1.12, binti: .315 * 1.12, ngayon: 0.23462053682498568 },
};
const sm = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
test('harapPaaLalim: seated on a bench (or on a bed\'s edge, the legs hanging) as far under the hips as tauhan.js drew it', () => {
  for (const [name, { hita, binti, ngayon }] of Object.entries(KATAWAN)) {
    near(harapNgayon(1, hita, binti), ngayon, 1e-12, `${name}: the oracle`);
    near(harapPaaLalim(legsOf(BANGKO), 1, { hita, binti }), ngayon, 1e-12, name);
    // hihiga (from halfway through the turn onto a bed), the legs not yet half way up: the same
    for (const hihiga of [false, true, [0, .1]]) {
      near(harapPaaLalim(legsOf(BANGKO), 1, { hita, binti, angat: .05, hihiga }), ngayon, 1e-12, `${name} hihiga ${hihiga}`);
    }
  }
});
test('harapPaaLalim: the legs along a bed (hihiga): at most HIGA_LALIM under its surface, as lying back starts', () => {
  assert.equal(HIGA_LALIM, .02);
  for (const [name, { hita, binti, ngayon }] of Object.entries(KATAWAN)) {
    for (const angat of [0, .03, .07, .12, .5]) {
      for (const hihiga of [true, [0, .1]]) {
        const d = harapPaaLalim(legsOf(KAMA), 1, { hita, binti, angat, hihiga });
        assert.ok(d > 0 && d <= angat + HIGA_LALIM + 1e-12, `${name} angat ${angat}: ${d} under the hips`);
        // the lying legs at higa 0 as tauhan.js draws them flat: straight down the card, turned out .05 as tayo's,
        // no longer than reaches HIGA_LALIM under the surface and at most .35 of their length
        near(d, Math.cos(.05) * binti * Math.min(.35, (angat + HIGA_LALIM) / binti), 1e-12, `${name} angat ${angat}: lying's start`);
      }
      // without hihiga (a pose set by hand) nothing changes
      near(harapPaaLalim(legsOf(KAMA), 1, { hita, binti, angat }), ngayon, 1e-12, `${name} angat ${angat}: no hihiga`);
    }
  }
});
test('harapPaaLalim: through kilos.js\'s turn onto a bed and off it, as before until half way, then no jump at 120 fps', () => {
  // baling (.5 s): the legs from the bench's to along the bed by s (smooth of the time), hihiga from the turn's middle;
  // angat as tauhan.js lifts the hips then (the thighs' half thickness, tatay's, as the shins come up from half way)
  const HITA = .041 * 1.7, BALING = .5;
  const depths = (fps, pabalik, hita, binti) => Array.from({ length: Math.round(BALING * fps) + 1 }, (_, i) => {
    const q = i / (BALING * fps), s = sm(q), w = pabalik ? 1 - s : s, qq = pabalik ? 1 - q : q;
    const leg = BANGKO.map((a, j) => a + (KAMA[j] - a) * w), angat = qq >= .5 ? HITA * sm(2 * (1 + leg[1] / -BANGKO[1]) - 1) : 0;
    return { w, d: harapPaaLalim(legsOf(leg), 1, { hita, binti, angat, hihiga: qq >= .5 ? [0, .1] : false }) };
  });
  const hakbang = xs => Math.max(...xs.slice(1).map((x, i) => Math.abs(x.d - xs[i].d)));
  for (const pabalik of [false, true]) for (const [name, { hita, binti, ngayon }] of Object.entries(KATAWAN)) {
    const m = `${name}${pabalik ? ' (getting up)' : ''}`, xs = depths(120, pabalik, hita, binti);
    for (const { w, d } of xs) if (w <= .5) near(d, ngayon, 1e-12, `${m}: legs ${w.toFixed(3)} of the way up`);
    // up: on to lying's start; down: from it
    const higa0 = Math.cos(.05) * binti * Math.min(.35, (HITA + HIGA_LALIM) / binti);
    near(xs.at(pabalik ? 0 : -1).d, higa0, 1e-12, `${m}: the legs along the bed`);
    // the feet come up over the turn's second half (a quarter second): no frame steps more than 2.5 cm (a 1.7 m adult's
    // biggest is 2.2), and ten times the frames step about ten times less: a ramp, not a jump
    const h120 = hakbang(xs), h1200 = hakbang(depths(1200, pabalik, hita, binti));
    assert.ok(h120 < .025, `${m}: a step of ${h120.toFixed(4)} m in 1/120 s`);
    assert.ok(h1200 < h120 / 5, `${m}: ${h1200.toFixed(5)} m in 1/1200 s against ${h120.toFixed(5)} in 1/120 s`);
  }
});
test('harapPaaLalim: a sit move (upoTayo k) as tauhan.js drew it, hihiga or not (umupo, tumayo unchanged)', () => {
  for (const [name, { hita, binti }] of Object.entries(KATAWAN)) for (const k of KS) {
    const legs = upoTayo(k).legs, d = harapNgayon(k, hita, binti);
    near(harapPaaLalim(legs, k, { hita, binti }), d, 1e-12, `${name} k ${k}`);
    near(harapPaaLalim(legs, k, { hita, binti, angat: .05, hihiga: true }), d, 1e-12, `${name} k ${k}, hihiga`);
  }
});

test('kamaAnino: the shadow share is 1 until mid-turn, 0 along the bed, linear in the turn\'s time (smoothstep legs)', async () => {
  const { kamaAnino, upoTayo } = await import('../src/lakad.js');
  const [h0, h1] = upoTayo(1).legs.L, sm = x => x * x * (3 - 2 * x);
  const at = q => kamaAnino([h0 + (Math.PI / 2 - h0) * sm(q), h1 * (1 - sm(q))]);
  assert.equal(at(0), 1); assert.ok(Math.abs(at(.5) - 1) < 1e-9); assert.equal(at(1), 0);
  for (const q of [.55, .6, .75, .9]) assert.ok(Math.abs(at(q) - (2 - 2 * q)) < 1e-9, `q ${q}`);
  assert.equal(kamaAnino([Math.PI / 2, 0]), 0);
});

// uloNg: the one place that knows how big the drawn head is and where it sits (tauhan.js draws from ULO_HR; kilos and kamera ask)
test('uloNg gives what tao() draws, for every look estilo, adult and child', async () => {
  const wala = new Proxy(function () {}, {
    get: (_, k) => k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : wala, apply: () => wala, set: () => true,
  });
  globalThis.document ??= { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => wala }) };
  const { tao, LOOKS } = await import('../src/tauhan.js');
  const { uloNg, ULO_HR } = await import('../src/lakad.js');
  for (const estilo of ['kinang', 'bilog', 'dati']) {
    for (const edad of [undefined, 'bata']) {
      const P = tao({ ...LOOKS.tatay, estilo, edad });
      const u = uloNg(P);
      assert.equal(u.layo, P.uloLayo, `${estilo} ${edad}: layo`);
      assert.equal(u.R, P.uloR, `${estilo} ${edad}: R`);
      assert.equal(u.taas, P.uloTaas, `${estilo} ${edad}: the standing centre's height`);
      assert.ok(Math.abs(u.gitna * P.taas - P.uloTaas) < 1e-9, `${estilo} ${edad}: gitna is taas as a fraction`);
      assert.ok(Math.abs(ULO_HR[estilo][edad ? 1 : 0] - (1.004 - u.gitna)) < 1e-12, `${estilo} ${edad}: ULO_HR`);
    }
  }
  // without the person's own numbers (deleted from a built one) the look's give the same head; R is the hairless HR * T
  for (const estilo of ['kinang', 'bilog', 'dati']) {
    for (const edad of [undefined, 'bata']) {
      const P = tao({ ...LOOKS.tatay, estilo, edad }), own = uloNg(P);
      delete P.uloTaas; delete P.uloR; delete P.uloLayo;
      const u = uloNg(P);
      assert.ok(Math.abs(u.taas - own.taas) < 1e-9 && Math.abs(u.gitna - own.gitna) < 1e-9, `${estilo} ${edad}: taas, gitna from the look`);
      assert.ok(Math.abs(u.R - ULO_HR[estilo][edad ? 1 : 0] * P.taas) < 1e-12, `${estilo} ${edad}: R is HR * T`);
      assert.ok(Math.abs(u.layo - own.layo) < 1e-9, `${estilo} ${edad}: layo from the hips' height`);
    }
  }
  // a stand-in with no look: today's dati numbers (kamera.js .836 / .804, 1.004 - that for the radius)
  const T = 1.6, s = { taas: T, upoTaas: .155 * T };
  const a = uloNg(s), k = uloNg({ ...s, look: { edad: 'bata' } });
  assert.ok(Math.abs(a.gitna - .836) < 1e-12 && Math.abs(k.gitna - .804) < 1e-12);
  assert.ok(Math.abs(a.R - .168 * T) < 1e-12 && Math.abs(k.R - .2 * T) < 1e-12);
  assert.ok(Math.abs(a.layo - ((.836 - .2) * T - s.upoTaas)) < 1e-12);
  // a stand-in's own numbers win
  assert.deepEqual(uloNg({ ...s, uloLayo: .5, uloR: .3, uloTaas: 1.2 }), { taas: 1.2, gitna: 1.2 / T, R: .3, layo: .5 });
});

// ---- A: sitting down on the floor (a banig) ----
const L = () => import('../src/lakad.js');
const SAHIG_KID = { binti: .315 * 1.1, taas: 1.1, hita: .16 * 1.1, upoTaas: .13 * 1.1 };
const SAHIG_ADULT = { binti: BINTI, upoTaas: UPOTAAS };   // no taas or hita: an adult's
test('upoSahig: standing at k 0, kneeling (POSES.luhod\'s legs) at .5, the knees up as the hips come down, the legs out at 1', async () => {
  const { upoSahig, SAHIG_UPO, kamaHalo } = await L();
  assert.deepEqual(upoSahig(0).legs, { L: [.05, 0], R: [.05, 0] });
  assert.deepEqual(upoSahig(.5).legs, { L: [.9, -2.2], R: [.9, -2.2] });
  assert.deepEqual(upoSahig(1).legs, { L: [Math.PI / 2, 0], R: [Math.PI / 2, 0] });
  assert.deepEqual(upoSahig(-1), upoSahig(0)); assert.deepEqual(upoSahig(2), upoSahig(1));
  for (const k of [...KS, SAHIG_UPO]) {
    const s = upoSahig(k), u = upoTayo(k);
    // a sit move as upoTayo's (the seat drop with k, its arms, lean and views), its own legs, marked sahig
    assert.equal(s.sahig, true); assert.equal(s.upo, k); assert.equal(s.lakad, true);
    assert.deepEqual({ ...s, legs: null, sahig: null }, { ...u, legs: null, sahig: null }, `k ${k}`);
    assert.deepEqual(s.legs.R, s.legs.L);
  }
  // the hips come down onto the floor at SAHIG_UPO with the knees up, the feet about as low as the hips, and the shins no
  // more than half way up and bent more than half the seat's: tauhan.js's rise onto the thighs (angat) and the front
  // legs going over to lying's (kamaHalo) both start there, after it
  const [a1, a2] = upoSahig(SAHIG_UPO).legs.L;
  assert.ok(a1 > Math.PI / 2 + .5, `the knee over the hip: ${a1}`);
  assert.equal(kamaHalo([a1, a2]), 0); assert.ok(a2 < -1.45 / 2, `the shin: ${a2}`);
  const lalim = (.18 * Math.cos(a1) + .17 * Math.cos(a1 + a2)) / .35;   // the foot under the hips, of the leg's length
  assert.ok(lalim > 0 && lalim < .03, `the foot ${lalim} of the leg under the hips`);
  // continuous: every 1/1000 of k the legs move less than .03 rad
  let prev = upoSahig(0).legs.L;
  for (let i = 1; i <= 1000; i++) {
    const l = upoSahig(i / 1000).legs.L;
    assert.ok(Math.abs(l[0] - prev[0]) < .03 && Math.abs(l[1] - prev[1]) < .03, `k ${i / 1000}: ${prev} to ${l}`);
    prev = l;
  }
  assert.throws(() => upoSahig(.5, { istilo: 'sayaw' }), /istilo/);
  assert.ok(!Array.isArray(upoSahig(.5, { istilo: 'pasan' }).arms.L), 'pasan keeps its load');
});
test('paaLalim: the lowest drawn knee or foot under the hips (side view, and the front of a seated pose)', async () => {
  const { paaLalim, upoSahig } = await L();
  const hita = BINTI * .18 / .35, shin = BINTI - hita, legs = l => ({ legs: { L: [...l], R: [...l] } });
  near(paaLalim(legs([.05, 0]), { binti: BINTI }), BINTI * Math.cos(.05), 1e-12, 'standing');
  near(paaLalim(legs([Math.PI / 2, 0]), { binti: BINTI }), 0, 1e-12, 'the legs straight out');
  near(paaLalim(legs([.9, -2.2]), { binti: BINTI }), hita * Math.cos(.9) + shin * Math.cos(-1.3), 1e-12, 'kneeling: the foot');
  near(paaLalim(legs([2.4, -.5]), { binti: BINTI }), hita * Math.cos(2.4), 1e-12, 'the knee and the foot over the hips: the knee the lower');
  near(paaLalim(legs([1.2, 1]), { binti: BINTI }), hita * Math.cos(1.2), 1e-12, 'the knee lower than the foot');
  // the lower leg of two
  near(paaLalim({ legs: { L: [.3, -.6], R: [-.2, 0] } }, { binti: BINTI }), BINTI * Math.cos(.2), 1e-12, 'the lower leg');
  // seated on a chair the front drawing's shins hang (upoHarap): lower than the side view's
  const u1 = upoTayo(1), [buka, bahagi] = upoHarap(1);
  near(paaLalim(u1, { binti: BINTI }), Math.cos(buka) * (hita * bahagi + shin), 1e-12, 'seated: the front view');
  // a floor sit's front view is its side legs projected, turned out .05 (never lower than the side view)
  for (const k of KS) { const s = upoSahig(k); near(paaLalim(s, { binti: BINTI }), paaLalim({ legs: s.legs }, { binti: BINTI }), 1e-12, `k ${k}`); }
  // the body's stoop turns the legs (an old person's .05): the forward foot goes down
  near(paaLalim(legs([Math.PI / 2, 0]), { binti: BINTI, hilig: .05 }), BINTI * Math.sin(.05), 1e-12, 'stooped');
  // the person's own thigh
  near(paaLalim(legs([.9, -2.2]), { binti: 1, hita: .6 }), .6 * Math.cos(.9) + .4 * Math.cos(-1.3), 1e-12, 'own thigh');
  assert.throws(() => paaLalim(legs([0, 0]), {}), /binti/);
});
test('sahigY: k 0 the floor, k 1 the mat less upoTaas; continuous; the drawn knees and feet never under the floor, the hips never under the mat', async () => {
  const { sahigY, upoSahig, paaLalim, SAHIG_UPO } = await L();
  for (const [who, m] of [['adult', SAHIG_ADULT], ['kid', SAHIG_KID]]) {
    const taas = m.taas ?? m.binti / .35;
    for (const [sahig, surface] of [[0, .015], [.3, .315], [0, .06]]) {
      const y = k => sahigY(m.binti, k, sahig, surface, m.upoTaas, m), msg = `${who} ${sahig}/${surface}`;
      assert.equal(y(0), sahig, `${msg}: k 0`); assert.equal(y(1), surface - m.upoTaas, `${msg}: k 1`);
      assert.equal(y(-1), sahig); assert.equal(y(2), surface - m.upoTaas);
      let prev = sahig, down = null;
      for (let i = 1; i <= 1000; i++) {
        const k = i / 1000, r = y(k), hips = r + m.upoTaas + .2 * (1 - k) * taas, paa = hips - paaLalim(upoSahig(k), m);
        assert.ok(Number.isFinite(r) && Math.abs(r - prev) < .005, `${msg} k ${k}: ${prev} to ${r}`);
        assert.ok(paa >= sahig - 1e-9, `${msg} k ${k}: the lowest knee or foot ${((sahig - paa) * 100).toFixed(2)} cm under the floor`);
        assert.ok(hips >= surface - 1e-9, `${msg} k ${k}: the hips ${((surface - hips) * 100).toFixed(2)} cm under the mat`);
        if (down == null && hips - surface < .01) down = k;
        prev = r;
      }
      // the hips come down on the mat about where the legs have the knees up (SAHIG_UPO), not before the kneel
      if (surface - sahig < .03) assert.ok(down > .5 && down <= SAHIG_UPO + 1e-9, `${msg}: the hips down at k ${down}`);
    }
  }
});
test('harapPaaLalim: a floor sit (sahig) as tauhan.js draws it: its legs projected, turned out .05; with hihiga onto lying\'s', async () => {
  const { upoSahig, SAHIG_UPO } = await L();
  for (const [name, { hita, binti }] of Object.entries(KATAWAN)) for (const k of KS) {
    const { legs } = upoSahig(k), [a1, a2] = legs.L;
    const d = Math.cos(.05) * (hita * Math.cos(a1) + (binti - hita) * Math.cos(a1 + a2));
    near(harapPaaLalim(legs, k, { hita, binti, sahig: true }), d, 1e-12, `${name} k ${k}`);
    // hihiga turns on as the hips come down (SAHIG_UPO): from there the feet go over to lying's start, as on a bed
    if (k >= SAHIG_UPO) {
      const angat = .05, w = sm((a1 + a2 - Math.PI / 4) / (Math.PI / 4)), higa = Math.cos(.05) * binti * Math.min(.35, (angat + HIGA_LALIM) / binti);
      near(harapPaaLalim(legs, k, { hita, binti, angat, hihiga: [0, .1], sahig: true }), d + (higa - d) * w, 1e-12, `${name} k ${k} hihiga`);
    }
  }
});
