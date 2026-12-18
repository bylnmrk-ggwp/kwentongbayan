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
// u sideways (L -, R +, as harap and likod draw them), f forward, y down; the shoulder or hip at (ox, oy)
export function walkLimb(ox, oy, a1, a2, l1, l2, psi) {
  const f1 = Math.sin(a1) * l1, y1 = oy + Math.cos(a1) * l1, b = a1 + a2;
  const f2 = f1 + Math.sin(b) * l2, y2 = y1 + Math.cos(b) * l2;
  const X = f => ox * Math.abs(Math.cos(psi)) + f * Math.sin(psi);
  return [[X(0), oy], [X(f1), y1], [X(f2), y2], b];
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
