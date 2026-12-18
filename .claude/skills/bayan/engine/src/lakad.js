// Walk math for the 2D card people: no imports, no DOM.
// A walk phase p is in radians (one stride per 2 PI); k 0..1 is how hard.

// one limb in the side view: a1 from straight down at the shoulder or hip, a2 the bend; side is +1 or -1
export function limbPts(ox, oy, side, a1, a2, l1, l2) {
  const ex = ox + side * Math.sin(a1) * l1, ey = oy + Math.cos(a1) * l1;
  const b = a1 + a2; const hx = ex + side * Math.sin(b) * l2, hy = ey + Math.cos(b) * l2;
  return [[ox, oy], [ex, ey], [hx, hy], b];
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

export function lakad(p, k = 1, istilo = 'karaniwan') {
  const st = ISTILO[istilo];
  if (!st) throw new Error(`lakad: unknown istilo '${istilo}'`);
  const s = Math.sin(p), c = Math.cos(p);
  const leg = (s, c) => [st.haba * s * k, -st.tuhod * Math.max(0, c) * k - st.yuko];
  return {
    legs: { L: leg(s, c), R: leg(-s, -c) },
    arms: st.arms || { L: [-st.braso * s * k, st.siko], R: [st.braso * s * k, st.siko] },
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
// metres per stride (one full 2 PI cycle): the foot travels the swing from front to back, twice
export function hakbangHaba(istilo, k, binti) {
  return 2 * (paaHarap(lakad(Math.PI / 2, k, istilo), 'L', binti) - paaHarap(lakad(3 * Math.PI / 2, k, istilo), 'L', binti));
}

// ---- the view pick ----

export const VIEWS = ['harap', 'pahilis', 'gilid', 'pahilisLikod', 'likod'];
// the views that mirror by side; harap and likod keep the flip they are given
const SA_GILID = new Set(['pahilis', 'gilid', 'pahilisLikod']);
const wrap = a => a - 2 * Math.PI * Math.ceil((a - Math.PI) / (2 * Math.PI)); // into (-PI, PI]
const smooth = u => { const v = Math.min(1, Math.max(0, u)); return v * v * (3 - 2 * v); };

// papunta: the heading (0 = +Z, PI/2 = +X); saKamera [dx, dz]: the camera minus the person on the ground;
// tingin [fx, fz]: the camera's look on the ground, used reversed when the camera is right overhead
export function piliView(papunta, saKamera, { views = VIEWS, flip = 1, tingin = null } = {}) {
  let [dx, dz] = saKamera;
  const overhead = Math.hypot(dx, dz) < .05 && tingin && Math.hypot(tingin[0], tingin[1]) > 1e-9;
  if (overhead) [dx, dz] = [-tingin[0], -tingin[1]];
  const walangDireksyon = Math.hypot(dx, dz) < 1e-9;
  const a = walangDireksyon ? 0 : wrap(Math.atan2(dx, dz) - papunta), abs = Math.abs(a);
  // the nearest allowed view; a tie goes to the later view, so exactly 22.5 deg is pahilis ('under 22.5' is harap)
  const view = views.reduce((best, v) => (Math.abs(PSI[v] - abs) <= Math.abs(PSI[best] - abs) ? v : best));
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

// p: a person (p.root.position, p.set, p.binti the leg length in metres). Sets p for time t and returns the walk:
// { tapos, layo, papunta, at(time) -> { x, z, papunta }, p }. Pure in t: nothing is kept between calls.
export function lakadSa(p, t, { daan, bilis, istilo = 'karaniwan', simula = 0, pose = 'tayo', k = 1 } = {}) {
  const st = ISTILO[istilo];
  if (!st) throw new Error(`lakadSa: unknown istilo '${istilo}'`);
  if (bilis === undefined) bilis = st.bilis;
  const daanan = sukatin(daan), layo = daanan.layo, kanto = .15 * bilis;
  const lumalakad = bilis > 0 && layo > 0;
  const tapos = lumalakad ? simula + layo / bilis : simula;

  let kalagayan; // time -> { x, z, papunta, pose }
  if (!lumalakad) {
    const d = sa(daanan, 0, kanto);
    kalagayan = () => ({ ...d, pose });
  } else {
    const binti = p.binti;
    if (!(binti > 0)) throw new Error('lakadSa: p.binti (the leg length in metres) is missing');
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
      return { ...sa(daanan, r, kanto), pose: { ...lakadPose, legs } };
    };
  }

  const now = kalagayan(t);
  p.root.position.set(now.x, p.root.position.y, now.z);
  p.set({ t, pose: now.pose, papunta: now.papunta });
  const at = time => { const { x, z, papunta } = kalagayan(time); return { x, z, papunta }; };
  return { tapos, layo, papunta: now.papunta, at, p };
}
