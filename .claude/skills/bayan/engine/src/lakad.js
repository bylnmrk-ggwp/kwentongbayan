// Walk math for the 2D card people: no imports, no DOM.
// A walk phase p is in radians (one stride per 2 PI); k 0..1 is how hard.

// one limb in the side view: a1 from straight down at the shoulder or hip, a2 the bend; side is +1 or -1
export function limbPts(ox, oy, side, a1, a2, l1, l2) {
  const ex = ox + side * Math.sin(a1) * l1, ey = oy + Math.cos(a1) * l1;
  const b = a1 + a2; const hx = ex + side * Math.sin(b) * l2, hy = ey + Math.cos(b) * l2;
  return [[ox, oy], [ex, ey], [hx, hy], b];
}

// the drawn head's size, the one copy (tauhan.js draws from it; kilos and kamera ask uloNg): its radius as a
// fraction of the body's height, [adult, child], per look estilo. The centre stands 1.004 - radius up (tauhan.js HY)
export const ULO_HR = { kinang: [.2, .228], bilog: [.178, .212], dati: [.168, .2] };
// the head of person (or stand-in) p: taas its standing centre's height (m), gitna the same as a fraction of the body's
// height, R its radius (m), layo the centre's distance from the hips lying (m). R is p.uloR, the drawn radius with the
// hair, when the person carries it; else the hairless HR * T the old kilos and kamera copies used. A tao()'s own numbers
// (P.uloTaas, P.uloR, P.uloLayo) come first, else its look's, else the older look's (a stand-in with no look)
export function uloNg(p) {
  const T = p.taas > 0 ? p.taas : p.binti / .35;
  const est = p.look?.estilo, i = p.look?.edad === 'bata' ? 1 : 0;
  const HR = ULO_HR[est === 'kinang' ? 'kinang' : est && est !== 'dati' ? 'bilog' : 'dati'][i];
  const taas = p.uloTaas ?? (1.004 - HR) * T;
  return { taas, gitna: taas / T, R: p.uloR ?? HR * T, layo: p.uloLayo ?? taas - .2 * T - p.upoTaas };
}

// the walk styles. haba: leg swing (rad); tuhod: swing knee bend; yuko: constant knee bend; braso: arm swing;
// siko: elbow bend; bob = (1 - cos(haba k |sin p|)) bobK - bobC |cos p|; lean: lean x k; bilis: default speed (m/s);
// arms: a fixed arm pose (hands near the shoulders, body units, y negative is up)
export const ISTILO = {
  karaniwan: { haba: .42, tuhod: .85, yuko: 0, braso: .45, siko: .3, bobK: .33, bobC: 0, lean: 0, bilis: 1.2 },
  mabagal: { haba: .3, tuhod: .6, yuko: .1, braso: .22, siko: .25, bobK: .25, bobC: 0, lean: .06, bilis: .7 },
  pagod: { haba: .28, tuhod: .5, yuko: .14, braso: .14, siko: .2, bobK: .2, bobC: .015, lean: .12, bilis: .6 },
  masaya: { haba: .48, tuhod: 1, yuko: 0, braso: .72, siko: .55, bobK: .5, bobC: 0, lean: 0, bilis: 1.4 },
  takot: { haba: .3, tuhod: .7, yuko: .35, braso: .1, siko: 1.1, bobK: .2, bobC: 0, lean: .08, bilis: 1.5 },
  pasan: {
    haba: .36, tuhod: .75, yuko: .08, braso: 0, siko: 0, bobK: .25, bobC: 0, lean: .1, bilis: .9,
    arms: { L: { ik: [-.1, -.68], ikGilid: [.14, -.68] }, R: { ik: [.1, -.68], ikGilid: [.12, -.7] } },
  },
  takbo: { haba: .72, tuhod: 1.5, yuko: .2, braso: .85, siko: 1.3, bobK: .3, bobC: .02, lean: .12, bilis: 3 },
};

const kopya = arm => Object.fromEntries(Object.entries(arm).map(([key, v]) => [key, Array.isArray(v) ? [...v] : v]));
export function lakad(p, k = 1, istilo = 'karaniwan') {
  const st = ISTILO[istilo];
  if (!st) throw new Error(`lakad: unknown istilo '${istilo}'`);
  const s = Math.sin(p), c = Math.cos(p);
  const leg = (s, c) => [st.haba * s * k, -st.tuhod * Math.max(0, c) * k - st.yuko];
  return {
    legs: { L: leg(s, c), R: leg(-s, -c) },
    // pasan's fixed arms are a copy: a caller that changes them does not change the table
    arms: st.arms ? { L: kopya(st.arms.L), R: kopya(st.arms.R) }
      : { L: [-st.braso * s * k, st.siko], R: [st.braso * s * k, st.siko] },
    bob: (1 - Math.cos(st.haba * k * Math.abs(s))) * st.bobK - st.bobC * Math.abs(c),
    lean: st.lean * k, lakad: true, istilo,
  };
}
export const takbo = (p, k = 1) => lakad(p, k, 'takbo');

// a limb seen from any direction: psi is the angle between the view and the walk, 0 front (harap), PI/2 side, PI back.
// u sideways (L -, R +, as harap and likod draw them), f forward, y down; the shoulder or hip at (ox, oy).
// kalim (0 = off) is a depth cue, as perspective from a camera a little above shows it: each point moves down the screen
// by its forward distance f times cos(psi) times kalim, so in harap a forward foot or hand sits lower and a back one
// higher, in likod the opposite, and in gilid nothing moves
export function walkLimb(ox, oy, a1, a2, l1, l2, psi, kalim = 0) {
  const f1 = Math.sin(a1) * l1, y1 = oy + Math.cos(a1) * l1, b = a1 + a2;
  const f2 = f1 + Math.sin(b) * l2, y2 = y1 + Math.cos(b) * l2;
  const X = f => ox * Math.abs(Math.cos(psi)) + f * Math.sin(psi), d = Math.cos(psi) * kalim;
  return [[X(0), oy], [X(f1), y1 + f1 * d], [X(f2), y2 + f2 * d], b];
}

export const PSI = { harap: 0, pahilis: Math.PI / 4, gilid: Math.PI / 2, pahilisLikod: 3 * Math.PI / 4, likod: Math.PI };

// the adult thigh and shin proportions; a child's ratio is the same within 2%
const TH = .18, SH = .17;
// the foot's forward offset in metres; leg is 'L' or 'R', binti the leg length in metres
export function paaHarap(pose, leg, binti) {
  const [a1, a2] = pose.legs[leg];
  return (Math.sin(a1) * TH + Math.sin(a1 + a2) * SH) / (TH + SH) * binti;
}
// the depth cue tauhan.js draws a walk's limbs with in the front and back views (walkLimb's kalim)
export const WALK_KALIM = .3;

// for each view, the largest bob (body units, + is down) at which no foot of the pose is drawn below the same person
// standing (tayo, legs [.05, 0]): { harap, pahilis, gilid, pahilisLikod, likod }. Over the height: binti the leg
// (P.binti / P.taas; .35 an adult's), hita its thigh (P.hita / P.taas; by default the adult's share); hilig the body's
// own lean, which tayo has too (P.hilig: an old person's .05).
// As tauhan.js draws it: the legs hang from the hip just above the ground point (at -(binti + .005)); the body turns
// by its lean, times sin(psi) of the view, about the ground point, so a leaning body's forward foot goes down by its
// forward offset times that; the sole (TOE ahead of the ankle, by sin(psi)) turns with it. Seen from front or back,
// each leg also hangs from a hip HIPX out (R on +x; the widest body's R, the narrowest L), turned out .05 as tayo's,
// its vertical run by cos .05 and the depth cue only lifting a foot
const TAYO = .05, TOE = .035, HIPX = { L: .04, R: .077 };
export function bobSagad(pose, { binti: legLen = TH + SH, hita = legLen * TH / (TH + SH), hilig = 0 } = {}) {
  const th = hita, sh = legLen - hita, hip = -(legLen + .005), lean = pose.lean || 0;
  // the lowest of the points [x, y below the hip], turned by a about the ground point
  const baba = (pts, a) => Math.max(...pts.map(([x, y]) => x * Math.sin(a) + (hip + y) * Math.cos(a)));
  const legs = ['L', 'R'].map(k => {
    const [a1, a2] = pose.legs[k];
    const f = Math.sin(a1) * th + Math.sin(a1 + a2) * sh, y = Math.cos(a1) * th + Math.cos(a1 + a2) * sh;
    return { k, sd: k === 'R' ? 1 : -1, f, y };
  });
  const tx = legLen * Math.sin(TAYO), ty = legLen * Math.cos(TAYO), sagad = {};
  for (const v of VIEWS) {
    const sn = Math.sin(PSI[v]), cs = Math.abs(Math.cos(PSI[v])), d = Math.cos(PSI[v]) * WALK_KALIM;
    if (v === 'gilid') {   // limbPts as before: no hips apart, no turn-out, no cue
      const paa = legs.flatMap(({ f, y }) => [[f, y], [f + TOE, y]]);
      sagad.gilid = baba([[tx, ty], [tx + TOE, ty]], hilig) - baba(paa, lean + hilig);
      continue;
    }
    const tayo = baba(legs.flatMap(({ k, sd }) => {
      const x = cs * sd * HIPX[k] + sd * tx;
      return [[x, ty], [x + sn * TOE, ty]];
    }), hilig);
    sagad[v] = tayo - baba(legs.flatMap(({ k, sd, f, y }) => {
      const x = cs * (sd * HIPX[k] + sd * Math.sin(TAYO) * y) + sn * f, yv = Math.cos(TAYO) * (y + Math.min(0, f * d));
      return [[x, yv], [x + sn * TOE, yv]];
    }), sn * lean + hilig);
  }
  return sagad;
}

// metres per stride (one full 2 PI cycle): the foot travels the swing from front to back, twice
export function hakbangHaba(istilo, k, binti) {
  return 2 * (paaHarap(lakad(Math.PI / 2, k, istilo), 'L', binti) - paaHarap(lakad(3 * Math.PI / 2, k, istilo), 'L', binti));
}

// ---- the view pick ----

export const VIEWS = ['harap', 'pahilis', 'gilid', 'pahilisLikod', 'likod'];
// the views that mirror by side; harap and likod keep the flip they are given
const SA_GILID = new Set(['pahilis', 'gilid', 'pahilisLikod']);
const DIAGONAL = new Set(['pahilis', 'pahilisLikod']);
// the views a seated person draws in (and a sit move once it has begun): no diagonal
export const UPO_VIEWS = ['harap', 'gilid', 'likod'];
const wrap = a => a - 2 * Math.PI * Math.ceil((a - Math.PI) / (2 * Math.PI)); // into (-PI, PI]
const smooth = u => { const v = Math.min(1, Math.max(0, u)); return v * v * (3 - 2 * v); };

// papunta: the heading (0 = +Z, PI/2 = +X); saKamera [dx, dz]: the camera minus the person on the ground;
// tingin [fx, fz]: the camera's look on the ground, used reversed when the camera is right overhead; pahilis (0..1, 1):
// how far round a diagonal reaches, a share of its own +-22.5 deg (0: no diagonal), so a turn into a seat (which never
// takes one) can narrow them away as it turns and ends without a snap; dulo (a heading, the seat's): narrowed only on
// the side where the camera is off dulo, the other side whole, so the turn still passes through a diagonal on its way
// (never harap straight to gilid) and ends out of it
export function piliView(papunta, saKamera, { views = VIEWS, flip = 1, tingin = null, pahilis = 1, dulo = null } = {}) {
  let [dx, dz] = saKamera;
  const overhead = Math.hypot(dx, dz) < .05 && tingin && Math.hypot(tingin[0], tingin[1]) > 1e-9;
  if (overhead) [dx, dz] = [-tingin[0], -tingin[1]];
  const walangDireksyon = Math.hypot(dx, dz) < 1e-9;
  const a = walangDireksyon ? 0 : wrap(Math.atan2(dx, dz) - papunta), abs = Math.abs(a);
  const af = dulo == null || walangDireksyon ? null : Math.abs(wrap(Math.atan2(dx, dz) - dulo));
  const abot = v => {
    const d = abs - PSI[v], kitid = af == null || (af < PSI[v] ? d <= 0 : d >= 0);
    return Math.abs(d) < (kitid ? pahilis : 1) * Math.PI / 8;
  };
  const malapit = !(pahilis < 1) ? views : views.filter(v => !DIAGONAL.has(v) || abot(v));
  // the nearest allowed view; a tie goes to the later view, so exactly 22.5 deg is pahilis ('under 22.5' is harap)
  const view = (malapit.length ? malapit : views).reduce((best, v) => (Math.abs(PSI[v] - abs) <= Math.abs(PSI[best] - abs) ? v : best));
  return { view, flip: walangDireksyon || !SA_GILID.has(view) ? flip : a < 0 ? 1 : -1 };
}

// ---- paths: daan is a list of [x, z] ground points ----

// the points without zero-length legs, the distance to each point, and each leg's heading
function sukatin(daan) {
  if (!daan?.length) throw new Error('daan needs at least one [x, z] point');
  const pts = [daan[0]];
  for (const q of daan) { const a = pts.at(-1); if (Math.hypot(q[0] - a[0], q[1] - a[1]) > 1e-9) pts.push(q); }
  const layoSa = [0], papunta = [];
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i][0] - pts[i - 1][0], dz = pts[i][1] - pts[i - 1][1];
    layoSa.push(layoSa[i - 1] + Math.hypot(dx, dz)); papunta.push(Math.atan2(dx, dz));
  }
  return { pts, layoSa, papunta, layo: layoSa.at(-1) };
}

// the point and heading at distance s; the heading eases round each corner over +-kanto metres (smoothstep),
// kanto shrunk to half the shorter leg so the zones never overlap; the position stays on the polyline
function sa({ pts, layoSa, papunta }, s, kanto) {
  if (!papunta.length) return { x: pts[0][0], z: pts[0][1], papunta: 0 };
  s = Math.min(layoSa.at(-1), Math.max(0, s || 0));
  let i = 0; while (i < papunta.length - 1 && s > layoSa[i + 1]) i++;
  const u = (s - layoSa[i]) / (layoSa[i + 1] - layoSa[i]);
  const x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * u, z = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * u;
  let h = papunta[i];
  for (const c of [i, i + 1]) {
    if (c < 1 || c > papunta.length - 1) continue; // corner c is point c, between legs c - 1 and c
    const w = Math.min(kanto, (layoSa[c] - layoSa[c - 1]) / 2, (layoSa[c + 1] - layoSa[c]) / 2);
    if (w > 0 && Math.abs(s - layoSa[c]) < w) {
      h = papunta[c - 1] + wrap(papunta[c] - papunta[c - 1]) * smooth((s - layoSa[c] + w) / (2 * w));
    }
  }
  return { x, z, papunta: wrap(h) };
}

// the default corner zone is +-.15 s at the karaniwan speed: +-.18 m
export const daanSa = (daan, s, kanto = .15 * ISTILO.karaniwan.bilis) => sa(sukatin(daan), s, kanto);

// ---- walking a person along a path ----

// p: a person (p.root.position, p.set, p.binti the leg length in metres; p.taas the height, p.hita the thigh in metres
// and p.hilig the body's own lean for the bob's cap). Sets p for time t and returns the walk: { tapos, layo, papunta,
// at(time) -> { x, z, papunta }, p }. Pure in t: nothing is kept between calls. k in (0, 1]: k <= 0 (or not a number)
// is no walk, standing at the start as bilis 0 does (a zero swing would need one stride the whole path long). The
// root's y is kept: on a sidewalk set it yourself
export function lakadSa(p, t, { daan, bilis, istilo = 'karaniwan', simula = 0, pose = 'tayo', k = 1 } = {}) {
  const st = ISTILO[istilo];
  if (!st) throw new Error(`lakadSa: unknown istilo '${istilo}'`);
  if (bilis === undefined) bilis = st.bilis;
  const daanan = sukatin(daan), layo = daanan.layo, kanto = .15 * bilis;
  const lumalakad = bilis > 0 && layo > 0 && k > 0;
  const tapos = lumalakad ? simula + layo / bilis : simula;

  let kalagayan; // time -> { x, z, papunta, pose }
  if (!lumalakad) {
    const d = sa(daanan, 0, kanto);
    kalagayan = () => ({ ...d, pose });
  } else {
    const binti = p.binti;
    if (!(binti > 0)) throw new Error('lakadSa: p.binti (the leg length in metres) is missing');
    // the leg over the height, for the bob's cap (a person without taas: an adult's)
    const sukat = !(p.taas > 0) ? {}
      : { binti: binti / p.taas, hita: p.hita > 0 ? p.hita / p.taas : undefined, hilig: p.hilig || 0 };
    // a whole number n of half strides, rounded up so a step is never longer than the style's own
    const H = hakbangHaba(istilo, k, binti);
    const n = H > 0 ? Math.max(1, Math.ceil(2 * layo / H)) : 1, stride = 2 * layo / n;
    // the leg swing is fitted to that stride, or the drawn foot would slide by (1 - scale) of each stance (2.6 cm
    // for takbo on 10 m): hakbangHaba is Hmax sin(haba k), so the swing strength kk that fits comes from asin.
    // Only the swing (each leg's a1) takes kk; knees, arms, bob and lean keep the caller's k.
    const Hmax = hakbangHaba(istilo, Math.PI / 2 / st.haba, binti);
    const kk = Math.asin(Math.min(1, stride / Hmax)) / st.haba;
    // the foot offset scaled so the anchors match the stride: 1 up to rounding, over 1 only past the widest swing
    const scale = stride / hakbangHaba(istilo, kk, binti);
    const gitna = paaHarap(lakad(0, kk, istilo), 'R', binti); // the stance foot at the middle of its stance
    const dulo = n * Math.PI;
    kalagayan = time => {
      if (time < simula || time >= tapos) return { ...sa(daanan, time < simula ? 0 : layo, kanto), pose };
      const s = Math.min(layo, Math.max(0, bilis * (time - simula))), phase = 2 * Math.PI * s / stride;
      const anyo = lakad(phase, k, istilo), swing = lakad(phase, kk, istilo).legs;
      const lakadPose = { ...anyo, legs: { L: [swing.L[0], anyo.legs.L[1]], R: [swing.R[0], anyo.legs.R[1]] } };
      // stance R while cos(phase) > 0, else L; half step j's stance is centred on phase j PI
      const tapakR = Math.cos(phase) > 0, tapak = tapakR ? 'R' : 'L', hakbang = tapakR ? 'L' : 'R';
      const j = tapakR ? 2 * Math.round(phase / (2 * Math.PI)) : 2 * Math.floor(phase / (2 * Math.PI)) + 1;
      // the stance foot's ground point (anchor j) stays put: r = 0 at phase 0 and layo at the end
      const r = j * stride / 2 + scale * (gitna - paaHarap(lakadPose, tapak, binti));
      // the swing knee eases in over the first quarter cycle and out over the last: both feet down at the ends
      const e = smooth(phase / (Math.PI / 2)) * smooth((dulo - phase) / (Math.PI / 2));
      const [a1, a2] = lakadPose.legs[hakbang];
      const legs = { ...lakadPose.legs, [hakbang]: [a1, -st.yuko + (a2 + st.yuko) * e] };
      // the bob capped so the lower foot stays on the road (lakad's bob alone lets it sink 2-9 cm at mid-stride): per
      // view in bobSa, which tauhan.js draws (a lean lowers the forward foot only as far as the view is side-on), and
      // in bob the lowest of them, for readers that do not know the view
      const sagad = bobSagad({ legs, lean: lakadPose.lean }, sukat);
      const bobSa = Object.fromEntries(VIEWS.map(v => [v, Math.min(lakadPose.bob, sagad[v])]));
      return { ...sa(daanan, r, kanto), pose: { ...lakadPose, legs, bob: Math.min(...Object.values(bobSa)), bobSa } };
    };
  }

  const now = kalagayan(t);
  p.root.position.set(now.x, p.root.position.y, now.z);
  // sahig: null, so a floor kilos.js left on the person (a tumayo at floor 0) does not hold the contact shadow there
  // while this walk takes the root elsewhere (onto the .16 m sidewalk): it is .012 over the root again
  p.set({ t, pose: now.pose, papunta: now.papunta, sahig: null });
  const at = time => { const { x, z, papunta } = kalagayan(time); return { x, z, papunta }; };
  return { tapos, layo, papunta: now.papunta, at, p };
}

// ---- sitting down and standing up ----

// POSES.tayo's and POSES.upo's legs and arms (tauhan.js): a sit move starts and ends on them
const TAYO_BINTI = [.05, 0], UPO_BINTI = [1.45, -1.45], TAYO_BRASO = [.13, -.1], UPO_BRASO = [.25, -.5];
// the front and back views of a person at upo u (0 standing, 1 seated): the knees' spread, tayo's .05 to the seated .12,
// and the thigh's share of its length as it comes toward us, all of it to .35. tauhan.js draws these; at u 1 they are
// the seated drawing's own numbers
export const upoHarap = u => [.05 * (1 - u) + .12 * u, 1 - .65 * u];
const UPO_TIKLOP = .7;                 // from this k the side view's thigh folds on to the seated angle
const UPO_HILIG = .3, UPO_TUHOD = .2;  // the lean at mid-move (rad); how far the shin tips forward then (rad)
const UPO_ABOT = [.5, .2];             // the arms' reach forward at mid-move (upper arm, elbow; rad)
const umbok = k => (4 * k * (1 - k)) ** 2;   // 0 at k 0 and 1, flat there, 1 at k .5

// a sit move at k (0 standing, tayo; 1 seated, upo), to pass as a pose; standing up is the same move backward,
// upoTayo(1 - k). Its legs are front-to-back swings (lakad: true). In the side view the thigh swings forward and the
// shin stays near upright, tipped forward a little mid-move; until k .7 the leg is as tall as the front view draws it
// (upoHarap), so on a chair-height seat one root height (upoY) keeps the feet on the floor in every view while they
// carry the weight. After it the thigh folds on to the seated angle, and the side view's foot rises above the front
// view's (upoY follows the lower one: on a low seat the side view's foot leaves the floor a little early). The body leans forward about the hips, most at k .5, and the arms reach forward (tauhan.js draws
// the lean at the hips, not the legs). istilo: a walk style's own lean adds to the lean (tired, old: more), and pasan
// keeps its load. The legs do not depend on it, so upoY needs no style. Once k > 0 its views are UPO_VIEWS (a seated
// person never takes a diagonal: end the turn before it in one, as kilos.js does); at k 0 it stands as tayo, every view.
// The caller eases k (kilos.js: zero speed at the ends; the side view's thigh rises like the square root of k near 0)
export function upoTayo(k, { istilo = 'karaniwan' } = {}) {
  const st = ISTILO[istilo];
  if (!st) throw new Error(`upoTayo: unknown istilo '${istilo}'`);
  k = Math.min(1, Math.max(0, +k || 0));
  let leg = k === 0 ? TAYO_BINTI : k === 1 ? UPO_BINTI : null;
  if (!leg) {
    // the shin's angle from straight down: tayo's .05 to upright, tipped forward mid-move; the thigh's from the front
    // view's leg height (cos(buka) times the shortened thigh and the shin), then folded on to the seated 1.45
    const shin = .05 * (1 - k) + UPO_TUHOD * umbok(k), [buka, hita] = upoHarap(k);
    const harap = Math.cos(buka) * (TH * hita + SH);
    const tugma = Math.acos(Math.min(1, Math.max(-1, (harap - SH * Math.cos(shin)) / TH)));
    const w = smooth((k - UPO_TIKLOP) / (1 - UPO_TIKLOP)), a1 = tugma * (1 - w) + UPO_BINTI[0] * w;
    leg = [a1, shin - a1];
  }
  const b = umbok(k), braso = i => TAYO_BRASO[i] * (1 - k) + UPO_BRASO[i] * k + UPO_ABOT[i] * b;
  return {
    legs: { L: [...leg], R: [...leg] },
    arms: st.arms ? { L: kopya(st.arms.L), R: kopya(st.arms.R) } : { L: [braso(0), braso(1)], R: [braso(0), braso(1)] },
    lean: (UPO_HILIG + st.lean) * b, upo: k, lakad: true, istilo, ...(k > 0 ? { views: [...UPO_VIEWS] } : {}),
  };
}

// the root's y for a sit move at k (upoTayo) by a person with legs binti metres long (P.binti), from the floor sahig
// onto a seat whose top is at upuan, its hips upoTaas over the root when seated (P.upoTaas). The higher of:
// - the feet on the floor: the card lowers the body .2 u of its height (the seat drop) and the bent leg lifts the foot
//   toward the hip; the lower of the two drawn feet stays on sahig: the side view's, and the front, back and diagonal
//   views' (upoHarap's spread and short thigh). They agree until k .7; after it the front view's is the lower;
// - the hips on the seat: they do not go below upuan.
// A seat too low for the seated legs (their feet would end under the floor) is reached by sinking over the last half
// of the move; a seat above the standing hips (a child on a grown-up's chair) by climbing over the first half. k 0
// gives sahig, k 1 upuan - upoTaas, and it is continuous.
// sukat: the person's measures, as lakadSa reads them: taas (P.taas), hita (P.hita), hilig (P.hilig, an old person's
// stoop, which turns the legs too); without them an adult's
export function upoY(binti, k, sahig, upuan, upoTaas, sukat = {}) {
  const { taas = binti / (TH + SH), hita = binti * TH / (TH + SH), hilig = 0 } = sukat;
  k = Math.min(1, Math.max(0, +k || 0));
  if (k === 0) return sahig;
  if (k === 1) return upuan - upoTaas;
  // how far the lower drawn foot is below where it stands at k 0 (metres, + down): the seat drop, then each view's leg
  // turned by hilig (the front view's foot moves sideways too, which tilts it under a millimetre: left out)
  const sh = binti - hita;
  const gilid = q => {
    const [a1, a2] = upoTayo(q).legs.L;
    const f = hita * Math.sin(a1) + sh * Math.sin(a1 + a2), y = hita * Math.cos(a1) + sh * Math.cos(a1 + a2);
    return f * Math.sin(hilig) + y * Math.cos(hilig);
  };
  const harap = q => { const [buka, bahagi] = upoHarap(q); return Math.cos(buka) * (hita * bahagi + sh) * Math.cos(hilig); };
  const g0 = gilid(0), h0 = harap(0);
  const paa = q => .2 * q * taas + Math.max(gilid(q) - g0, harap(q) - h0);
  const saSahig = q => sahig + paa(q);                             // the root with the feet on the floor
  const saUpuan = q => upuan - upoTaas - .2 * (1 - q) * taas;     // the root with the hips on the seat
  const lubog = Math.max(0, saSahig(1) - saUpuan(1));             // how far a low seat is below the seated feet
  const akyat = Math.max(0, saUpuan(0) - sahig);                  // how far a high seat is above the standing hips
  return Math.max(saSahig(k) - lubog * smooth((k - .5) / .5), saUpuan(k) - akyat * (1 - smooth(k / .5)));
}

// how far under the hips the lowest drawn knee or foot of a pose is (metres, + down), as tauhan.js draws its legs: the
// side view's, turned by the body's stoop (sukat.hilig) and by a pose's lean where it turns the legs too (not a sit
// move's: that one bends at the hips); and the front and back views' where they hang lower: a seated pose's (upo > 0 or
// a sit move: upoHarap's spread and short thigh, the shins hanging), a floor sit's (sahig: its side legs projected,
// turned out .05 as tayo's). sukat: binti (P.binti, the whole leg), hita (P.hita; by default an adult's share), hilig
export function paaLalim(pose, { binti, hita, hilig = 0 } = {}) {
  if (!(binti > 0)) throw new Error('paaLalim: sukat.binti (the leg length in metres) is missing');
  hita ??= binti * TH / (TH + SH);
  const sh = binti - hita, u = pose.upo === true ? 1 : +pose.upo || 0, galaw = !!pose.lakad && typeof pose.upo === 'number';
  const a = hilig + (galaw ? 0 : pose.lean || 0), sa = Math.sin(a), ca = Math.cos(a);
  let lalim = -Infinity;
  for (const k of ['L', 'R']) {
    const [a1, a2] = pose.legs[k], tf = hita * Math.sin(a1), ty = hita * Math.cos(a1), y = ty + sh * Math.cos(a1 + a2);
    lalim = Math.max(lalim, tf * sa + ty * ca, (tf + sh * Math.sin(a1 + a2)) * sa + y * ca);
    if (pose.sahig) lalim = Math.max(lalim, Math.cos(TAYO) * Math.max(ty, y) * Math.cos(hilig));
  }
  if (!pose.sahig && (u > 0 || galaw)) { const [buka, bahagi] = upoHarap(u); lalim = Math.max(lalim, Math.cos(buka) * (hita * bahagi + sh) * Math.cos(hilig)); }
  return lalim;
}

// ---- sitting down on the floor ----

// a floor sit (a banig: kilos.js humiga and bumangon on one) by its keys: standing (tayo), a kneel (POSES.luhod's legs)
// at k .5, sat back on the floor with the knees up at SAHIG_UPO (the hips are down), the long sit at 1 (the legs straight
// out along the mat, as on a bed). Down to SAHIG_UPO the hips go in a straight line as seen from the feet between two
// keys, from rest to rest (smoothstep), the knees bending as they must (the adult's thigh and shin): the hips never rise
// on the way down. After it only the legs move, the hips on the mat: their angles go straight to the long sit's
// (smoothstep), so the shins come down along the mat evenly (as a bed's turn swings them), not all at the end as a
// straightening leg's would, the feet no lower than at SAHIG_UPO. There the shins are no more than half way up and bent
// more than half the seat's, so tauhan.js's rise onto the thighs and its front legs' turn to lying's (hihiga) start
// after it, where kilos.js turns hihiga on
export const SAHIG_UPO = .7;
const LUHOD = [.9, -2.2], TUHOD_TAAS = [2.27, -1.49], HABA = [Math.PI / 2, 0];
const SAHIG_SUSI = [[0, TAYO_BINTI], [.5, LUHOD], [SAHIG_UPO, TUHOD_TAAS], [1, HABA]];
const HITA_B = TH / (TH + SH), BINTI_B = SH / (TH + SH);   // the thigh and the shin, of the leg's length
// the foot from the hip [forward, down], of the leg's length; and back: the legs with the knee forward (the shin folds
// back under the thigh, a2 <= 0)
const paaMula = ([a1, a2]) => [HITA_B * Math.sin(a1) + BINTI_B * Math.sin(a1 + a2), HITA_B * Math.cos(a1) + BINTI_B * Math.cos(a1 + a2)];
const acos1 = x => Math.acos(Math.min(1, Math.max(-1, x)));
function bintiMula([f, y]) {
  const L = Math.min(1, Math.max(Math.abs(HITA_B - BINTI_B), Math.hypot(f, y))), phi = Math.atan2(f, y);
  const al = acos1((HITA_B * HITA_B + L * L - BINTI_B * BINTI_B) / (2 * HITA_B * L));
  const be = acos1((BINTI_B * BINTI_B + L * L - HITA_B * HITA_B) / (2 * BINTI_B * L));
  return [phi + al, -(al + be)];
}
// a floor sit at k (0 standing, 1 sat on the floor with the legs out), to pass as a pose: upoTayo's (the seat drop with
// k, its lean, arms, a load, its views) with the floor's legs, marked sahig (tauhan.js draws its front and back views'
// legs projected from the side's). Getting up is the same move backward, upoSahig(1 - k). The caller times k (kilos.js:
// linearly; each key's stretch eases itself)
export function upoSahig(k, { istilo = 'karaniwan' } = {}) {
  const u = upoTayo(k, { istilo });
  k = u.upo;
  const j = SAHIG_SUSI.findIndex(([q]) => q >= k), [q1, b] = SAHIG_SUSI[j];
  let leg = b;
  if (q1 !== k) {
    const [q0, a] = SAHIG_SUSI[j - 1], s = smooth((k - q0) / (q1 - q0)), pa = paaMula(a), pb = paaMula(b);
    leg = q0 >= SAHIG_UPO ? a.map((x, i) => x + (b[i] - x) * s) : bintiMula([pa[0] + (pb[0] - pa[0]) * s, pa[1] + (pb[1] - pa[1]) * s]);
  }
  return { ...u, legs: { L: [...leg], R: [...leg] }, sahig: true };
}

// the root's y at k of a floor sit (upoSahig) by a person with legs binti metres long (P.binti), from the floor sahig
// down onto a mat whose top is at surface, its hips upoTaas over the root when seated (P.upoTaas). The higher of:
// - the lowest drawn knee or foot (paaLalim, every view) where it stands at k 0: on the floor;
// - the hips on the mat: never under surface.
// k 0 gives sahig, k 1 surface - upoTaas (upoY's contract), and it is continuous: a person whose seated legs would end
// under the floor (an old person's stoop turns the legs out along it down) sinks onto the mat after SAHIG_UPO, where
// kilos.js has hihiga on and tauhan.js lays the legs on the mat. sukat as upoY's: taas, hita, hilig (the person, P)
export function sahigY(binti, k, sahig, surface, upoTaas, sukat = {}) {
  const { taas = binti / (TH + SH) } = sukat, m = { binti, hita: sukat.hita, hilig: sukat.hilig };
  k = Math.min(1, Math.max(0, +k || 0));
  if (k === 0) return sahig;
  if (k === 1) return surface - upoTaas;
  const L0 = paaLalim(upoSahig(0), m);
  const saSahig = q => sahig + .2 * q * taas + paaLalim(upoSahig(q), m) - L0;   // the knees and feet on the floor
  const saBanig = q => surface - upoTaas - .2 * (1 - q) * taas;                  // the hips on the mat
  const lubog = Math.max(0, saSahig(1) - saBanig(1)), akyat = Math.max(0, saBanig(0) - sahig);
  return Math.max(saSahig(k) - lubog * smooth((k - SAHIG_UPO) / (1 - SAHIG_UPO)), saBanig(k) - akyat * (1 - smooth(k / .5)));
}

// ---- lying down ----

// A lying person (tauhan.js set({ higa, panig, ulo })) is drawn one of two ways, picked from the camera:
// - 'profile': seen from beside the body, the drawing rolled back about the hips in a card standing on the body's axis;
// - 'flat': seen from high above (over HIGA_TAAS) or along the body (within HIGA_GUHIT of its axis, either end), the card
//   laid face up, as banyo.js's higa().
// ulo: the head's heading on the ground (as papunta: 0 = +Z, PI/2 = +X); saKamera [dx, dz]: the camera minus the person on
// the ground; taasKamera: how far the camera is above the body (metres). Right overhead (no ground direction) is flat.
export const HIGA_TAAS = 55 * Math.PI / 180, HIGA_GUHIT = 30 * Math.PI / 180;
export function higaAnyo(ulo, saKamera, taasKamera = 0) {
  const [dx, dz] = saKamera, layo = Math.hypot(dx, dz);
  if (!(layo > 1e-9) || !Number.isFinite(ulo) || Math.atan2(taasKamera, layo) > HIGA_TAAS) return 'flat';
  const a = Math.abs(wrap(Math.atan2(dx, dz) - ulo));
  return Math.min(a, Math.PI - a) < HIGA_GUHIT ? 'flat' : 'profile';
}

// the view a lying person is drawn in at higa h. On the back (tihaya, the default): the side view in profile, the front
// in flat (harapNgTao false: the camera sees the body from behind, the back view). On the side (tagilid) the body turns
// as it lies: in profile from the side view (sitting up, seen from beside) through pahilis to the front (lying on the
// side, facing the camera); in flat from the front (or the back) through the three-quarter view to the side view
export function higaTanaw(h, panig = 'tihaya', anyo = 'profile', harapNgTao = true) {
  if (panig !== 'tihaya' && panig !== 'tagilid') throw new Error(`higa: unknown panig '${panig}' (tihaya, tagilid)`);
  if (panig === 'tihaya') return anyo === 'profile' ? 'gilid' : harapNgTao ? 'harap' : 'likod';
  const gilid = anyo === 'profile' ? 1 - h : h;   // how side-on the drawing is
  return gilid >= .75 ? 'gilid' : gilid > .25 ? (harapNgTao ? 'pahilis' : 'pahilisLikod') : harapNgTao ? 'harap' : 'likod';
}

// the side view's legs of a person lying at higa h (0 sitting up, 1 flat): the body rolls back h x 90 deg about the
// hips, so the legs swing forward (1 - h) x 90 deg against it and stay along the bed. On the side (tagilid) the knees
// bend, TAGILID_TUHOD lying, the thigh forward and the shin along the bed
export const TAGILID_TUHOD = .4;
export function higaBinti(h, panig = 'tihaya') {
  h = Math.min(1, Math.max(0, +h || 0));
  const a1 = (1 - h) * Math.PI / 2, b = panig === 'tagilid' ? TAGILID_TUHOD * h : 0;
  return b ? [a1 + b, -b] : [a1, 0];
}

// lying back flat (tauhan.js), the legs come toward the camera as the card lies back: drawn down the card they are
// HIGA_IKLI of their length as it starts (higa 0, the legs pointing at the camera), all of it lying, and never longer
// than reaches HIGA_LALIM (m) under the bed's surface (the bed hides that much)
export const HIGA_LALIM = .02, HIGA_IKLI = .35;
// seated on a bed (tauhan.js set({ hihiga }): kilos.js from halfway through the turn onto it) and seen from the front or
// the back, how far the legs [a1, a2] have come up along it: 0 until the shin (a1 + a2 from straight down) is half way
// up, where kilos.js's turn sets hihiga, smoothly to 1 along the bed
export const kamaHalo = ([a1, a2]) => smooth((a1 + a2 - Math.PI / 4) / (Math.PI / 4));
// the contact shadow's share of its opacity (1 as the reel has it, 0 gone) while seated on a bed with the legs coming
// up (hihiga): kilos.js swings them by a smoothstep of the turn's time (a1 + a2 from 0 to a quarter turn), so this
// inverts it: the fade is linear in time over the turn's second half (.25 s) - kamaHalo's own w would do it in .21 s,
// and fastest at the middle. 1 until the shin is half way up, 0 along the bed
export const kamaAnino = ([a1, a2]) => {
  const y = Math.min(1, Math.max(0, (a1 + a2) / (Math.PI / 2)));
  return Math.min(1, Math.max(0, 2 - 2 * (.5 - Math.sin(Math.asin(1 - 2 * y) / 3))));   // 2 - 2q, q the time, y = smooth(q)
};
// the front and back views' foot under the hips of a person seated (u, 0..1, as upoTayo) as tauhan.js draws it, in
// metres, as are hita (the thigh, P.hita), binti (the whole leg, P.binti) and angat (how far the thighs raise the hips
// over a bed's surface: tauhan.js's angat times the height). Seated: the knees apart and the thighs coming toward us
// (upoHarap), the shins hanging whatever the pose's legs, so on a bed they went 33-40 cm into it. With hihiga (and u > 0)
// the legs go over by kamaHalo (of legs.L: kilos.js swings both alike, and tauhan.js's angat reads L too) to lying's at
// higa 0: straight down the card, turned out .05 as tayo's, HIGA_IKLI of their length or as short as reaches
// HIGA_LALIM under the surface. tauhan.js draws the foot this far down. A floor sit (sahig: upoSahig's pose) is drawn
// from the front with its own legs projected, turned out .05, not the seated drawing's hanging shins
export function harapPaaLalim(legs, u, { hita, binti, angat = 0, hihiga = false, sahig = false } = {}) {
  const [buka, bahagi] = upoHarap(u), [a1, a2] = legs.L;
  const upo = sahig ? Math.cos(TAYO) * (hita * Math.cos(a1) + (binti - hita) * Math.cos(a1 + a2)) : Math.cos(buka) * (hita * bahagi + binti - hita);
  const w = hihiga && u > 0 ? kamaHalo(legs.L) : 0;
  if (!(w > 0)) return upo;
  const higa = Math.cos(.05) * binti * Math.min(HIGA_IKLI, (angat + HIGA_LALIM) / binti);
  return upo + (higa - upo) * w;
}
