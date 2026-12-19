// A person's moves as one smooth sequence each, driven by t: walk to a seat and sit down, stand up and walk away, walk
// to a bed and lie down, get up from it. Pure in t: every call works the whole sequence out from its options and sets
// the person for that moment, keeping nothing between calls, so a render can start anywhere. Call it in update(t)
// before the camera; each returns { tapos (when it ends), at(time) -> { x, y, z, papunta, upo, higa, ulo, lean }, papunta,
// p }: where the root is, how seated or lying and bent forward, for a camera that frames the face (kamera.js:
// frame({ p, ...s.at(t) }) at the same t, as the person is set).
//
//   umupo(p, t, { daan, upuan: [x, y, z], harap })      walk daan to the seat, turn round, sit: upuan is where the hips
//                                                       go on the seat's top (a seat seen from the front hides a card
//                                                       at its middle: give its front edge, a little past it, as reels
//                                                       seat people), harap the way the seated person faces (as
//                                                       papunta: 0 = +Z)
//   tumayo(p, t, { upuan, harap, daan })                 lean forward, stand up, turn to daan and walk it (optional)
//   humiga(p, t, { daan, higaan: [x, y, z], ulo })       walk to a bed, sit on its edge (just past its side), swing the
//                                                       legs up along it, move the hips in, lie back: higaan is the
//                                                       bed's userData.higaan (in the world), ulo the head's heading
//                                                       (an engine bed with its head at its -z: bed.rotation.y + PI)
//   bumangon(p, t, { higaan, ulo, daan, wakas })         the reverse: sit up, out to the edge, legs down, then stand and
//                                                       walk daan (wakas 'tayo', the default) or stay seated ('upo')
//   on a banig (higaan under .2 m over sahig, or        no edge: walk to the mat's middle line a step toward the
//   kama: a bed group marked userData.sahig)            foot end, face it, kneel, sit back, the legs out, lie back
//                                                       (unan 0); bumangon the reverse, then turn to daan, walk
//
// Common options: simula (when it starts, s; before it the person is in the start state, after tapos in the end one),
// istilo (the walk style: also the steps, the sitting lean and a load), bilis (1: every move's length is divided by it,
// and the walk goes at the style's speed times it; 0 or less is 1, not lakadSa's standing still), sahig (the floor's
// height, 0). The places (upuan, higaan, daan) and headings (harap, ulo) are in the root's parent's space: kilos.js sets
// root.position itself, so put the root straight in the scene and they are world points.
// The contract with tauhan.js (keep it): a seated person's root is at root.y = the seat's (or the bed's) surface -
// p.upoTaas, the hips on the surface; part way down root.y = lakad.js upoY(p.binti, k, sahig, seat, p.upoTaas, p) (on a
// banig: sahigY, the pose upoSahig's, marked sahig), and lying keeps the seated root while the card turns about the
// hips. Each frame sets pose, papunta, higa, panig, ulo, unan, hihiga and sahig (tauhan.js lays the contact shadow on
// that floor, not at the root: a bed's edge is 27-39 cm up), so nothing from an earlier call stays.
import { lakadSa, lakad, daanSa, upoTayo, upoY, paaHarap, ISTILO, UPO_VIEWS, uloNg, upoSahig, sahigY, SAHIG_UPO } from './lakad.js';

const PIHIT = .5;            // a turn in place: seconds per half turn
const PIHIT_MIN = .2;        // a turn next to a walk lasts at least this: the arms and legs settle between the two
const PIHIT_K = .35;         // the small steps of a turn (lakad's k), for a quarter turn or more
const PIHIT_W = 10;          // nobody turns round faster than this at the turn's middle (rad/s): a high bilis stops here
const UPO = .9;              // sitting down (s)
const HILIG = .25;           // standing up: the forward lean before rising (s)
const HILIG_K = .2;          // how far it leans then (rad), over the sit move's own lean
const TAYO = 1;              // rising (s)
const BALING = .5;           // on a bed's edge: turning along it with the legs up (s)
const USOD = .4;             // then moving the hips in from the edge to where they lie: .4 m/s on average (a slow
                             // shuffle, its peak .75 m/s: smoother's 1.875 times), at least .35 s
const HIGA = 1.1;            // lying back (s)
const UPO_SAHIG = 1.6;       // sitting down on the floor (a banig): kneel .8 s, sit back .32 s, the legs out .48 s
const SAHIG_TAAS = .2;       // a bed whose top is under this over the floor is a mat on it (m)
const PAA = [Math.PI / 2, 0];    // the legs straight out along the bed
// on a bed's edge the root (under the hips) goes this far past the bed's side (m): a card is flat, so seated over the
// mat its seat and legs were drawn behind the bed's side pole and showed under the bed; just past it they are in front,
// as a bench's or chair's seat point is given at its front edge (a card leaning back toward a camera above moves its
// hips back about .05 m)
const LAMPAS = .05;
// lying, the head's centre goes UNAN_LAYO from higaan along ulo (the engine beds' pillows: papag's .62 to .92 m, its
// middle .77; kama's .525 to .875, .7) and its top no further than ABOT (papag's head rail is .97 m away, 2 cm clear,
// and its head corner posts' faces .958, .8 cm clear: at x +-.55, at the bed's sides, they overlap the head only on
// screen; kama's headboard .96, 1 cm: the beds were made for smaller heads), so a tall person's hips go toward the foot
// end and a child's toward the head end (usog); the beds' anchors stay as they are. A head over .33 m across its radius
// (kinang adults over about 1.6 m, the 1.95 m nilalang in every look) has its top at ABOT and its centre short of
// papag's pillow
const ABOT = .95, UNAN_LAYO = .74;
const UNAN = .12;            // the pillow's height (m): papag's and kama's; 0 for a banig or papag({ unan: false })

const clamp01 = x => Math.min(1, Math.max(0, x));
// how far through a move from t0 lasting haba: 0 before it, exactly 1 from its end on (as gawin() moves on to the next)
const bahagi = (time, t0, haba) => (time >= t0 + haba ? 1 : clamp01((time - t0) / haba));
const smooth = x => { x = clamp01(x); return x * x * (3 - 2 * x); };
// zero speed at both ends (and no jerk): the sit move's k, whose side-view thigh rises like the square root of k near 0
const smoother = x => { x = clamp01(x); return x * x * x * (x * (6 * x - 15) + 10); };
const wrap = a => a - 2 * Math.PI * Math.ceil((a - Math.PI) / (2 * Math.PI));
const dir = a => [Math.sin(a), Math.cos(a)];
const lerp = (a, b, s) => a + (b - a) * s;
const lerp2 = (a, b, s) => [lerp(a[0], b[0], s), lerp(a[1], b[1], s)];
const bothLegs = l => ({ L: [...l], R: [...l] });

function suriin(p, sino, istilo) {
  if (!(p?.binti > 0)) throw new Error(`${sino}: p.binti (the leg length in metres) is missing`);
  if (!Number.isFinite(p.upoTaas)) throw new Error(`${sino}: p.upoTaas (the seated hips over the root, m) is missing`);
  if (!ISTILO[istilo]) throw new Error(`${sino}: unknown istilo '${istilo}'`);
}
const punto = (v, sino, ano) => {
  if (!Array.isArray(v) || v.length < 3 || !v.slice(0, 3).every(Number.isFinite)) throw new Error(`${sino}: ${ano} is a point [x, y, z]`);
  return v;
};
const anggulo = (a, sino, ano) => { if (!Number.isFinite(a)) throw new Error(`${sino}: ${ano} is a heading in radians (as papunta)`); return a; };
// the side of a bed to sit on: 1 or -1 (0 would seat them on its middle line, 2 twice as far out); unset or null: none
const suriinDako = (d, sino) => {
  if (d != null && d !== 1 && d !== -1) throw new Error(`${sino}: dako is 1 or -1 (the side of the bed to sit on: 1 its own +x), not ${String(d)}`);
  return d;
};
// bilis 0 (or below, or unset) is the normal speed, 1: unlike lakadSa's, where 0 stands still
const bilisNg = b => (b > 0 ? b : 1);

// the feet's forward offset from the root at sit move k (the root is under the hips)
const fwd = (p, k) => paaHarap(upoTayo(k), 'L', p.binti);
// where a person stands to sit on a seat point facing harap: in front of it by as far as the feet go forward when seated
// (the feet stay put while the root goes back onto the seat)
function tayuan(p, upuan, harap) {
  const d0 = fwd(p, 1) - fwd(p, 0), [hx, hz] = dir(harap);
  return [upuan[0] + hx * d0, upuan[2] + hz * d0];
}
// a path that ends (dulo) or starts at a point: the point added, or put in place of a path's end within 1 cm of it
function hanggang(daan, pt, dulo) {
  if (!daan?.length) return null;
  const q = dulo ? daan.at(-1) : daan[0], malapit = Math.hypot(q[0] - pt[0], q[1] - pt[1]) <= .01;
  if (dulo) return malapit ? [...daan.slice(0, -1), pt] : [...daan, pt];
  return malapit ? [pt, ...daan.slice(1)] : [pt, ...daan];
}

// a walk as lakadSa walks it (at the style's speed times b), on a stand-in so the times and at() never touch p:
// sa(time) -> the state at time; before simula at the start in the walk's first pose (about to walk), after tapos at
// the end in its last (just stopped). lakadSa stands in a named pose there, whose arms (and a load, pasan's) the walk's
// do not join
function lakaran(p, daan, simula, istilo, b, sahig) {
  const multo = { root: { position: { y: 0, set() {} } }, set(o) { this.huli = o; }, binti: p.binti, taas: p.taas, hita: p.hita, hilig: p.hilig };
  const o = { daan, istilo, simula, bilis: ISTILO[istilo].bilis * b };
  const { tapos } = lakadSa(multo, simula, o);
  const sa = time => {
    const a = lakadSa(multo, time, o).at(time), q = time < simula ? simula : time >= tapos ? tapos - 1e-9 : time;
    if (q !== time) lakadSa(multo, q, o);
    return { x: a.x, y: sahig, z: a.z, papunta: a.papunta, pose: multo.huli.pose, upo: 0 };
  };
  return { tapos, sa, lumakad: tapos > simula };
}

// a pose's angles and body, for blending: { legs, arms, lean, bob, bobSa }
const katawan = pose => ({ legs: pose.legs, arms: pose.arms, lean: pose.lean || 0, bob: pose.bob || 0, bobSa: pose.bobSa });
// standing still in a style (its load too: pasan's arms), as a sit move starts and a rise ends
const tayoNg = istilo => katawan(upoTayo(0, { istilo }));

// a turn in place from heading mula to mula + wrap(hanggang - mula), about PIHIT a half turn (at least minimo), with
// small steps (lakad at k up to PIHIT_K, its phase from the angle turned: a stride a half turn); the legs and arms go
// from A's to B's (the rest of a walk to tayo's, or back), so it joins both. papasok: into a seat, the diagonals narrow
// away as it turns (pahilis 1 to 0: a seated pose never takes one); otherwise they come back. Only on the side of the
// camera's angle off the seated heading (pahilisDulo: lakad.js piliView's dulo), so a view changes one at a time
function pihit({ t0, x, y, z, mula, hanggang, A, B, istilo, b, papasok, minimo = 0 }) {
  const d = wrap(hanggang - mula), upoH = papasok ? mula + d : mula, haba = Math.max(minimo / b, PIHIT * Math.abs(d) / Math.PI / b, 1.5 * Math.abs(d) / PIHIT_W);
  const sa = time => {
    const q = bahagi(time, t0, haba), s = smooth(q);
    const kS = PIHIT_K * Math.sin(Math.PI * q) * Math.min(1, Math.abs(d) / (Math.PI / 4)), ph = 2 * Math.abs(d) * s;
    const S = lakad(ph, kS, istilo), R = lakad(ph, 0, istilo);
    const halo = (s0, r, a, bb) => [0, 1].map(i => s0[i] + (a[i] - r[i]) * (1 - s) + (bb[i] - r[i]) * s);
    const legs = { L: halo(S.legs.L, R.legs.L, A.legs.L, B.legs.L), R: halo(S.legs.R, R.legs.R, A.legs.R, B.legs.R) };
    // swinging arms blend; a fixed arm pose (pasan's load) stays as it is: A and B are one style's, so it is both's
    const arms = [S.arms, A.arms, B.arms].every(a => Array.isArray(a.L))
      ? { L: halo(S.arms.L, R.arms.L, A.arms.L, B.arms.L), R: halo(S.arms.R, R.arms.R, A.arms.R, B.arms.R) }
      : A.arms;
    const bobSa = A.bobSa || B.bobSa ? Object.fromEntries(Object.keys(A.bobSa || B.bobSa).map(v => [v, lerp(A.bobSa?.[v] ?? A.bob, B.bobSa?.[v] ?? B.bob, s)])) : null;
    const pose = { legs, arms, lean: lerp(A.lean, B.lean, s), bob: lerp(A.bob, B.bob, s), ...(bobSa ? { bobSa } : {}), lakad: true, istilo, pahilis: papasok ? 1 - s : s, pahilisDulo: upoH };
    return { x, y, z, papunta: mula + d * s, pose, upo: 0 };
  };
  return { t0, t1: t0 + haba, sa, wakas: mula + d };
}

// a sit move's pose at k: upoTayo, seen only in harap, gilid and likod (at k 0 too, so its start joins the turn)
const upoPose = (k, istilo, lean = 0) => { const u = upoTayo(k, { istilo }); return { ...u, lean: u.lean + lean, views: [...UPO_VIEWS] }; };
// the root at sit move k: back from the spot by as far as the feet have gone forward (they stay where they stand), its
// height from upoY with the person passed (a child's, a bean's or an old person's own legs)
function upoUgat(p, k, spot, harap, sahig, upuanY) {
  const g = fwd(p, k) - fwd(p, 0), [hx, hz] = dir(harap);
  return { x: spot[0] - hx * g, y: upoY(p.binti, k, sahig, upuanY, p.upoTaas, p), z: spot[1] - hz * g };
}

// walk daan to a spot and turn round to harap there (into a seat: the diagonals narrow away): the moves from simula, when
// they end and the heading they end facing. Without daan (or a walk of nothing) no moves: standing at the spot facing harap
function lumapit(p, simula, { daan, spot, harap, istilo, b, sahig }) {
  const moves = [], ruta = hanggang(daan, spot, true), w = ruta && lakaran(p, ruta, simula, istilo, b, sahig);
  if (!w?.lumakad) return { moves, t0: simula, H: harap };
  moves.push({ t0: simula, t1: w.tapos, sa: w.sa });
  const A = katawan(w.sa(w.tapos - 1e-9).pose), mula = w.sa(w.tapos).papunta;
  const turn = pihit({ t0: w.tapos, x: spot[0], y: sahig, z: spot[1], mula, hanggang: harap, A, B: tayoNg(istilo), istilo, b, papasok: true, minimo: PIHIT_MIN });
  moves.push(turn);
  return { moves, t0: turn.t1, H: turn.wakas };
}
// standing at a spot facing H: turn to daan's first heading and walk it (daan starts at the spot: it is added). The moves
// from t0 and when they end (no daan: none, at t0)
function paalis(p, t0, { spot, H, daan, istilo, b, sahig }) {
  const ruta = hanggang(daan, spot, false);
  if (ruta && ruta.length > 1) {
    const hanggangH = daanSa(ruta, 0).papunta;
    // the turn's length comes from the headings, so the walk's start (and its first pose, the turn's end) is known
    const draft = pihit({ t0, x: spot[0], y: sahig, z: spot[1], mula: H, hanggang: hanggangH, A: tayoNg(istilo), B: tayoNg(istilo), istilo, b, papasok: false, minimo: PIHIT_MIN });
    const w = lakaran(p, ruta, draft.t1, istilo, b, sahig);
    if (w.lumakad) {
      const turn = pihit({ t0, x: spot[0], y: sahig, z: spot[1], mula: H, hanggang: hanggangH, A: tayoNg(istilo), B: katawan(w.sa(draft.t1).pose), istilo, b, papasok: false, minimo: PIHIT_MIN });
      return { moves: [turn, { t0: turn.t1, t1: w.tapos, sa: w.sa }], tapos: w.tapos };
    }
  }
  return { moves: [], tapos: t0 };
}

// walk daan to the spot in front of a seat, turn round, sit: the moves from simula, and the heading it ends facing
function paupo(p, simula, { daan, upuan, harap, istilo, b, sahig }) {
  const spot = tayuan(p, upuan, harap), { moves, t0, H } = lumapit(p, simula, { daan, spot, harap, istilo, b, sahig });
  const D = UPO / b, t1 = t0 + D, start = t0;
  moves.push({ t0, t1, sa: time => {
    const k = smoother(bahagi(time, start, D));
    return { ...upoUgat(p, k, spot, harap, sahig, upuan[1]), papunta: H, pose: upoPose(k, istilo), upo: k };
  } });
  return { moves, tapos: t1, H };
}

// from seated on a seat facing harap (the heading H, the same way): lean forward, stand up on the spot in front, then
// turn to daan's first heading and walk it (daan starts at the spot: it is added). The moves from simula
function patayo(p, simula, { upuan, harap, H = harap, daan, istilo, b, sahig }) {
  const spot = tayuan(p, upuan, harap), seat = upoUgat(p, 1, spot, harap, sahig, upuan[1]), moves = [];
  const L = HILIG / b, D = TAYO / b, t1 = simula + L, t2 = t1 + D;
  moves.push({ t0: simula, t1, sa: time => ({ ...seat, papunta: H, pose: upoPose(1, istilo, HILIG_K * smooth(bahagi(time, simula, L))), upo: 1 }) });
  moves.push({ t0: t1, t1: t2, sa: time => {
    // the lean before rising stays until the rise is under way, then gives way to the sit move's own
    const x = bahagi(time, t1, D), k = 1 - smoother(x);
    return { ...upoUgat(p, k, spot, harap, sahig, upuan[1]), papunta: H, pose: upoPose(k, istilo, HILIG_K * (1 - smooth((x - .2) / .4))), upo: k };
  } });
  const alis = paalis(p, t2, { spot, H, daan, istilo, b, sahig });
  return { moves: [...moves, ...alis.moves], tapos: alis.tapos };
}

// ---- on the floor (a banig) ----
// a floor sit's pose at k (lakad.js upoSahig), seen only in harap, gilid and likod (at k 0 too, as upoPose)
const sahigPose = (k, istilo) => ({ ...upoSahig(k, { istilo }), views: [...UPO_VIEWS] });
// the feet's forward offset from the root at floor sit k
const fwdSahig = (p, k) => paaHarap(upoSahig(k), 'L', p.binti);
// where a person stands to sit down on the floor with the hips going to hips, facing harap: in front of them by as far as
// the feet go forward by the time the hips are down (SAHIG_UPO): a step toward the foot end
function tayuanSahig(p, hips, harap) {
  const d = fwdSahig(p, SAHIG_UPO) - fwdSahig(p, 0), [hx, hz] = dir(harap);
  return [hips[0] + hx * d, hips[1] + hz * d];
}
// the root at floor sit k: until the hips are down the feet stay where they stand (the root back from the spot by as far
// as they have gone forward), then on the hips' point while the feet slide out; its height lakad.js sahigY's, with the
// person passed
function sahigUgat(p, k, spot, hips, harap, sahig, surface) {
  const y = sahigY(p.binti, k, sahig, surface, p.upoTaas, p);
  if (k >= SAHIG_UPO) return { x: hips[0], y, z: hips[1] };
  const g = fwdSahig(p, k) - fwdSahig(p, 0), [hx, hz] = dir(harap);
  return { x: spot[0] - hx * g, y, z: spot[1] - hz * g };
}
// the floor sit move from t0 (UPO_SAHIG s / b), k from 0 to 1 (pabalik: 1 to 0, getting up), linear in time (upoSahig
// eases each stretch between its keys); facing H, the foot end (harap the same heading, as the root's path reads it).
// hihiga (the hips' point) once the hips are down: tauhan.js's lying pick, the rise onto the thighs and the front legs'
// turn to lying's all start there with nothing yet to show
function upoSahigMove({ t0, b, p, spot, hips, H, harap, istilo, sahig, surface, higa, pabalik }) {
  const D = UPO_SAHIG / b;
  return { t0, t1: t0 + D, sa: time => {
    const q = bahagi(time, t0, D), k = pabalik ? 1 - q : q;
    return { ...sahigUgat(p, k, spot, hips, harap, sahig, surface), papunta: H, pose: sahigPose(k, istilo), upo: k, higa: 0, hihiga: k >= SAHIG_UPO ? [...hips] : false, ...higa };
  } };
}

// a bed: the hips' point (higaan moved usog toward the foot end), the edge on side dako (1: the bed's own +x side, for an
// engine bed with its head at its -z: just past its side, LAMPAS) and the heading of someone seated there facing out
function kamaNg(p, { higaan, ulo, usog, lapad = 1.2 }) {
  const [ax, az] = dir(ulo), nx = -Math.cos(ulo), nz = Math.sin(ulo);
  const taas = p.taas > 0 ? p.taas : p.binti / .35;
  // the lying head: its centre L from the hips, R its radius with the hair, as tauhan.js draws it (P.uloLayo, P.uloR);
  // a stand-in without them: lakad.js uloNg's (the face's height seated, less the hips')
  const { layo: L, R } = uloNg(p);
  const u = usog ?? Math.max(L - UNAN_LAYO, L + R - ABOT);
  const hips = [higaan[0] - ax * u, higaan[2] - az * u], e = lapad / 2 + LAMPAS;
  return {
    hips,
    gilid: s => [hips[0] + s * nx * e, hips[1] + s * nz * e],
    harap: s => Math.atan2(s * nx, s * nz),
    dakoNg: pt => Math.sign(nx * (pt[0] - hips[0]) + nz * (pt[1] - hips[1])) || 1,
  };
}
// a bed read by duck typing (no three.js here): where it lies in the world (userData.higaan through its matrix), the head's
// heading (its local -z), its width as drawn (userData.lapad, or a papag's 1.2, times how far its x is scaled), the
// pillow's height, and whether it is a floor mat (banig: sahig)
export function saKama(bed, sino = 'saKama') {
  const u = bed?.userData;
  if (!u?.higaan) throw new Error(`${sino}: kama has no userData.higaan to lie on (a rolled banig, banig({ rolyo: true }), or not a bed group)`);
  bed.updateWorldMatrix(true, false);
  const e = bed.matrixWorld.elements, h = u.higaan.clone();
  bed.localToWorld(h);
  return { higaan: [h.x, h.y, h.z], ulo: Math.atan2(-e[8], -e[10]), lapad: (u.lapad ?? 1.2) * Math.hypot(e[0], e[1], e[2]), unan: u.unan, sahig: u.sahig === true };
}
// kama: bed fills in what the call left out (explicit higaan, ulo, lapad, unan win), and whether the bed says it is a
// floor mat (kamaSahig); a call without it is as before
function saKamaO(o, sino) {
  if (!o.kama) return o;
  const K = saKama(o.kama, sino);
  return { ...o, higaan: o.higaan ?? K.higaan, ulo: o.ulo ?? K.ulo, lapad: o.lapad ?? K.lapad, unan: o.unan ?? K.unan, kamaSahig: K.sahig };
}
const PANIG = ['tihaya', 'tagilid'];
// the lying options; banig: on the floor (a mat: its top under SAHIG_TAAS over the floor, or a bed group marked sahig),
// where the pillow is 0 unless given
function higaOpts(o, sino, sahig) {
  punto(o.higaan, sino, 'higaan'); anggulo(o.ulo, sino, 'ulo');
  const panig = o.panig ?? 'tihaya';
  if (!PANIG.includes(panig)) throw new Error(`${sino}: unknown panig '${panig}' (tihaya, tagilid)`);
  const banig = o.kamaSahig === true || o.higaan[1] - sahig < SAHIG_TAAS;
  return { panig, unan: o.unan ?? (banig ? 0 : UNAN), banig };
}
// lying back (HIGA s) from seated on the bed or the mat at the hips' point, facing H (the foot end), the legs along it
// (pose(): a fresh pose each frame); and sitting up from lying (pabalik)
function higaMove({ t0, b, hips, y, H, pose, higa, pabalik }) {
  const D = HIGA / b;
  return { t0, t1: t0 + D, sa: time => {
    const h = smoother(bahagi(time, t0, D));
    return { x: hips[0], y, z: hips[1], papunta: H, pose: pose(), upo: 1, higa: pabalik ? 1 - h : h, hihiga: [...hips], ...higa };
  } };
}
// on a bed's edge at E facing out (H0): the turn along the bed with the legs swinging up (or back: down), the root on the
// edge (in front of the bed's side, so the hanging legs are drawn in front of it, not under the bed). From halfway the
// view is lying's start view (hihiga), picked from where it will lie (hips: lying back then never snaps the view, and a
// camera near the edge of the lying forms does not see the pick change as the hips move in)
function baling({ t0, b, E, hips, y, H0, H1, istilo, higa, pabalik }) {
  const haba = BALING / b;
  return { t0, t1: t0 + haba, sa: time => {
    const q = bahagi(time, t0, haba), s = smooth(q), w = pabalik ? 1 - s : s, qq = pabalik ? 1 - q : q;
    const pose = { ...upoPose(1, istilo), legs: bothLegs(lerp2(upoTayo(1).legs.L, PAA, w)) };
    return { x: E[0], y, z: E[1], papunta: lerp(H0, H1, s), pose, upo: 1, higa: 0, hihiga: qq >= .5 ? [...hips] : false, ...higa };
  } };
}
// with the legs along the bed, the hips moving in from the edge E to where they lie (or back out: pabalik), at USOD m/s
// on average, from rest to rest
function usod({ t0, b, E, hips, y, H, istilo, higa, pabalik }) {
  const haba = Math.max(.35, Math.hypot(hips[0] - E[0], hips[1] - E[1]) / USOD) / b, pose = { ...upoPose(1, istilo), legs: bothLegs(PAA) };
  return { t0, t1: t0 + haba, sa: time => {
    const r = smoother(pabalik ? 1 - bahagi(time, t0, haba) : bahagi(time, t0, haba));
    return { x: lerp(E[0], hips[0], r), y, z: lerp(E[1], hips[1], r), papunta: H, pose, upo: 1, higa: 0, hihiga: [...hips], ...higa };
  } };
}

// runs the moves (each { t0, t1, sa(time) }, back to back): sets p for t and returns the sequence
function gawin(p, t, moves, sahig) {
  const kalagayan = time => {
    if (time < moves[0].t0) return moves[0].sa(time);
    for (const m of moves) if (time < m.t1) return m.sa(time);
    return moves.at(-1).sa(time);
  };
  const k = kalagayan(t);
  p.root.position.set(k.x, k.y, k.z);
  p.set({ t, pose: k.pose, papunta: k.papunta, higa: k.higa ?? 0, panig: k.panig, ulo: k.ulo, unan: k.unan, hihiga: k.hihiga || false, sahig });
  const at = time => {
    const s = kalagayan(time);
    return { x: s.x, y: s.y, z: s.z, papunta: s.papunta, upo: s.upo, higa: s.higa ?? 0, ulo: s.ulo, lean: s.pose.lean || 0 };
  };
  return { tapos: moves.at(-1).t1, at, papunta: k.papunta, p };
}

// walk daan (optional) to the spot in front of upuan, turn round to harap, sit down (~.9 s) onto it. daan ends at the
// spot (about .26 m in front of the seat for an adult, where the feet stay while the root goes back): if its last point
// is elsewhere the walk goes on to it. Without daan the person stands at the spot facing harap
export function umupo(p, t, o = {}) {
  const { daan, upuan, harap, simula = 0, istilo = 'karaniwan', bilis, sahig = 0 } = o;
  suriin(p, 'umupo', istilo); punto(upuan, 'umupo', 'upuan'); anggulo(harap, 'umupo', 'harap');
  return gawin(p, t, paupo(p, simula, { daan, upuan, harap, istilo, b: bilisNg(bilis), sahig }).moves, sahig);
}

// from seated on upuan facing harap: lean forward (.25 s), rise (~1 s) onto the spot in front, turn to daan's first
// heading and walk daan from the spot (optional; it is added as daan's first point)
export function tumayo(p, t, o = {}) {
  const { upuan, harap, daan, simula = 0, istilo = 'karaniwan', bilis, sahig = 0 } = o;
  suriin(p, 'tumayo', istilo); punto(upuan, 'tumayo', 'upuan'); anggulo(harap, 'tumayo', 'harap');
  return gawin(p, t, patayo(p, simula, { upuan, harap, daan, istilo, b: bilisNg(bilis), sahig }).moves, sahig);
}

// walk daan (optional) to a bed, sit on its edge (as umupo), turn along it with the legs up (~.5 s), move the hips in
// (.4 m/s: ~1.6 s on a papag), lie back (~1.1 s) to higa 1, the head toward ulo. Options: panig ('tihaya' on the back,
// 'tagilid' on the side), unan (the pillow's height
// for tauhan.js: .12, 0 for a banig or papag({ unan: false })), lapad (the bed's width: papag's 1.2, kama's 1.5; the
// root sits .05 m past its side, the seat and legs drawn in front of it), usog (how far the hips lie toward the foot end
// from higaan, - toward the head; by default the head's centre lies .74 m from higaan, on an engine bed's pillow, its top
// no further than .95 m), dako (1 or -1: which side to sit on, 1 the bed's own +x; by default the side daan ends on,
// else 1), kama (a bed group: its userData.higaan, heading, width and pillow fill in higaan, ulo, lapad, unan, which
// still win when given; engine beds carry them, see saKama).
// On the floor (a banig: higaan under .2 m over sahig, or kama a bed group marked userData.sahig) there is no edge: walk
// daan to a spot on the mat's middle line a step toward the foot end from the hips' point (about .39 m for an adult),
// turn to face the foot end, sit down on the floor (1.6 s: kneel, sit back with the knees up, the legs out; the root
// goes back onto the hips' point), lie back (1.1 s). unan defaults to 0 there; lapad and dako do not apply
export function humiga(p, t, o = {}) {
  o = saKamaO(o, 'humiga');
  const { daan, higaan, ulo, simula = 0, istilo = 'karaniwan', bilis, sahig = 0 } = o;
  suriin(p, 'humiga', istilo);
  const { panig, unan, banig } = higaOpts(o, 'humiga', sahig), b = bilisNg(bilis), K = kamaNg(p, o);
  const dako = suriinDako(o.dako, 'humiga'), higa = { panig, ulo, unan }, y = higaan[1] - p.upoTaas;
  if (banig) {
    const harap = ulo + Math.PI, spot = tayuanSahig(p, K.hips, harap);
    const { moves, t0, H } = lumapit(p, simula, { daan, spot, harap, istilo, b, sahig });
    const upo = upoSahigMove({ t0, b, p, spot, hips: K.hips, H, harap, istilo, sahig, surface: higaan[1], higa });
    return gawin(p, t, [...moves, upo, higaMove({ t0: upo.t1, b, hips: K.hips, y, H, pose: () => sahigPose(1, istilo), higa })], sahig);
  }
  const s = dako ?? (daan?.length ? K.dakoNg(daan.at(-1)) : 1), E = K.gilid(s);
  const { moves, tapos, H } = paupo(p, simula, { daan, upuan: [E[0], higaan[1], E[1]], harap: K.harap(s), istilo, b, sahig });
  const H1 = H + wrap(ulo + Math.PI - H);
  const turn = baling({ t0: tapos, b, E, hips: K.hips, y, H0: H, H1, istilo, higa });
  const loob = usod({ t0: turn.t1, b, E, hips: K.hips, y, H: H1, istilo, higa });
  const lie = higaMove({ t0: loob.t1, b, hips: K.hips, y, H: H1, pose: () => ({ ...upoPose(1, istilo), legs: bothLegs(PAA) }), higa });
  return gawin(p, t, [...moves, turn, loob, lie], sahig);
}

// lying on a bed (higa 1, the head toward ulo, as humiga leaves a person): sit up (~1.1 s), move the hips out to the
// edge (.4 m/s), turn to face out with the legs down (~.5 s), then wakas 'tayo' (the default) stand up and walk daan
// as tumayo, or 'upo' stay seated on the edge.
// The side: dako, or the one daan starts on, else 1. Options as humiga's. On the floor (a banig, as humiga's): sit up,
// get up as humiga sat down backward (1.6 s: the legs in, up onto the knees, stand) onto the spot a step toward the foot
// end, then turn to daan's first heading and walk it; wakas 'upo' stays seated on the mat, the legs out along it
export function bumangon(p, t, o = {}) {
  o = saKamaO(o, 'bumangon');
  const { higaan, ulo, daan, wakas = 'tayo', simula = 0, istilo = 'karaniwan', bilis, sahig = 0 } = o;
  suriin(p, 'bumangon', istilo);
  if (wakas !== 'tayo' && wakas !== 'upo') throw new Error(`bumangon: unknown wakas '${wakas}' ('tayo', 'upo')`);
  const { panig, unan, banig } = higaOpts(o, 'bumangon', sahig), b = bilisNg(bilis), K = kamaNg(p, o);
  const dako = suriinDako(o.dako, 'bumangon'), y = higaan[1] - p.upoTaas, higa = { panig, ulo, unan }, H0 = ulo + Math.PI;
  if (banig) {
    const spot = tayuanSahig(p, K.hips, H0), up = higaMove({ t0: simula, b, hips: K.hips, y, H: H0, pose: () => sahigPose(1, istilo), higa, pabalik: true });
    if (wakas === 'upo') return gawin(p, t, [up], sahig);
    const tayo = upoSahigMove({ t0: up.t1, b, p, spot, hips: K.hips, H: H0, harap: H0, istilo, sahig, surface: higaan[1], higa, pabalik: true });
    return gawin(p, t, [up, tayo, ...paalis(p, tayo.t1, { spot, H: H0, daan, istilo, b, sahig }).moves], sahig);
  }
  const s = dako ?? (daan?.length ? K.dakoNg(daan[0]) : 1), E = K.gilid(s), harap = K.harap(s);
  const up = higaMove({ t0: simula, b, hips: K.hips, y, H: H0, pose: () => ({ ...upoPose(1, istilo), legs: bothLegs(PAA) }), higa, pabalik: true });
  const H1 = H0 + wrap(harap - H0);
  const labas = usod({ t0: up.t1, b, E, hips: K.hips, y, H: H0, istilo, higa, pabalik: true });
  const turn = baling({ t0: labas.t1, b, E, hips: K.hips, y, H0, H1, istilo, higa, pabalik: true });
  if (wakas === 'upo') return gawin(p, t, [up, labas, turn], sahig);
  return gawin(p, t, [up, labas, turn, ...patayo(p, turn.t1, { upuan: [E[0], higaan[1], E[1]], harap, H: H1, daan, istilo, b, sahig }).moves], sahig);
}
