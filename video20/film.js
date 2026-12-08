/* « Vingt ans » : court-métrage d'animation 2D déterministe (canvas). renderAt(t) dessine l'image exacte au temps t.
   Exporte aussi la voix off (VO), les bruitages (SFX) et les repères musicaux (MUSIC) pour l'audio synchronisé. */

const TOTAL = 71.0;
const C = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const E = {
  lin: t => t,
  inQuad: t => t * t,
  outCubic: t => 1 - Math.pow(1 - t, 3),
  inOutCubic: t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  inOutSine: t => -(Math.cos(Math.PI * t) - 1) / 2,
  outExpo: t => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
};
const P = (t, s, d, e = 'outCubic') => E[e](C((t - s) / d));
const L = (a, b, p) => a + (b - a) * p;
const rnd = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/* ================= POSES (degrés) =================
   t: torse (0 = droit, + = penché en avant)   h: tête
   ua/fa: bras / avant-bras, th/sh: cuisse / tibia (0 = vers le bas, + = vers l'avant)
   L = membres côté lointain, R = côté proche */
const POSES = {
  stand:   { t: 2, h: 4, uaL: 6, faL: 10, uaR: -6, faR: -2, thL: 4, shL: 0, thR: -4, shR: -2 },
  tall:    { t: -1, h: -8, uaL: 4, faL: 6, uaR: -4, faR: -2, thL: 3, shL: 0, thR: -3, shR: -1 },
  tired:   { t: 26, h: 40, uaL: 14, faL: 20, uaR: 6, faR: 12, thL: 10, shL: -4, thR: -8, shR: -10 },
  crouch:  { t: 34, h: 12, uaL: -40, faL: -18, uaR: -52, faR: -30, thL: 78, shL: -16, thR: 66, shR: -26 },
  jump:    { t: 12, h: -4, uaL: 155, faL: 170, uaR: 145, faR: 160, thL: 38, shL: -22, thR: -12, shR: -45 },
  reach:   { t: 16, h: -12, uaL: 125, faL: 135, uaR: 105, faR: 115, thL: 22, shL: 0, thR: -25, shR: -45 },
  fallair: { t: -38, h: -30, uaL: 135, faL: 150, uaR: 70, faR: 100, thL: 45, shL: 12, thR: 65, shR: 30 },
  sitfall: { t: -24, h: -4, uaL: -38, faL: -42, uaR: -48, faR: -52, thL: 80, shL: 30, thR: 88, shR: 52 },
  lying:   { t: -88, h: -92, uaL: -100, faL: -112, uaR: -72, faR: -84, thL: 92, shL: 96, thR: 84, shR: 90 },
  kneel:   { t: 12, h: 10, uaL: 22, faL: 32, uaR: 30, faR: 42, thL: 82, shL: 0, thR: 0, shR: -86 },
  sit:     { t: 16, h: 44, uaL: 58, faL: 108, uaR: 50, faR: 102, thL: 118, shL: 18, thR: 110, shR: 10 },
};
const KEYS = Object.keys(POSES.stand);

function walkPose(ph) {
  const s = Math.sin(ph), s2 = Math.sin(ph + Math.PI);
  const knee = v => 30 * Math.max(0, Math.sin(v - 1.3));
  return {
    t: 7, h: 6,
    thL: 24 * s, shL: 24 * s - knee(ph), thR: 24 * s2, shR: 24 * s2 - knee(ph + Math.PI),
    uaL: -20 * s, faL: -20 * s + 20, uaR: -20 * s2, faR: -20 * s2 + 20,
  };
}
function getPose(name, ph, T) {
  if (name === 'walk') return walkPose(ph);
  const p = { ...POSES[name] };
  if (name === 'stand' || name === 'tired' || name === 'tall' || name === 'sit') {
    const b = Math.sin(T * 1.9 + ph);
    p.t += b * 1.2; p.h += b * 2; p.uaL += b; p.uaR -= b;
  }
  return p;
}
function lerpPose(a, b, w) { const o = {}; KEYS.forEach(k => { o[k] = L(a[k], b[k], w); }); return o; }

/* ================= ACTEURS ================= */
function prep(kfs) {
  let y = 0, face = 1;
  kfs.forEach(k => { if (k.y === undefined) k.y = y; else y = k.y; if (k.face === undefined) k.face = face; else face = k.face; });
  return kfs;
}
function actorAt(kfs, T) {
  if (T <= kfs[0].t) return { x: kfs[0].x, y: kfs[0].y, face: kfs[0].face, pose: getPose(kfs[0].p, kfs[0].x * 0.055, T) };
  const last = kfs[kfs.length - 1];
  if (T >= last.t) return { x: last.x, y: last.y, face: last.face, pose: getPose(last.p, last.x * 0.055, T) };
  let i = 0; while (kfs[i + 1].t < T) i++;
  const a = kfs[i], b = kfs[i + 1], p = (T - a.t) / (b.t - a.t);
  const walking = a.p === 'walk' && b.p === 'walk';
  const ease = b.e || (walking || b.arc ? 'lin' : (b.p === 'fallair' || a.p === 'fallair') ? 'inQuad' : 'inOutCubic');
  const q = E[ease](p);
  const x = L(a.x, b.x, q);
  let y = L(a.y, b.y, q) + (b.arc ? b.arc * 4 * p * (1 - p) : 0);
  const ph = x * 0.055 * a.face;
  const pa = getPose(a.p, ph, T), pb = getPose(b.p, ph, T);
  const pose = a.p === b.p ? pa : lerpPose(pa, pb, E.inOutSine(C(p * (b.quick ? 2.2 : 1.15))));
  return { x, y, face: b.face, pose };
}

const SEG = { torso: 48, neck: 10, head: 13, ua: 30, fa: 28, th: 35, sh: 35 };
const rad = d => d * Math.PI / 180;
function skeleton(pose, face) {
  const f = face;
  const down = (o, a, len) => ({ x: o.x + f * Math.sin(rad(a)) * len, y: o.y - Math.cos(rad(a)) * len });
  const up = (o, a, len) => ({ x: o.x + f * Math.sin(rad(a)) * len, y: o.y + Math.cos(rad(a)) * len });
  const hip = { x: 0, y: 0 };
  const neck = up(hip, pose.t, SEG.torso);
  const head = up(neck, pose.h, SEG.neck + SEG.head);
  const elL = down(neck, pose.uaL, SEG.ua), haL = down(elL, pose.faL, SEG.fa);
  const elR = down(neck, pose.uaR, SEG.ua), haR = down(elR, pose.faR, SEG.fa);
  const knL = down(hip, pose.thL, SEG.th), ftL = down(knL, pose.shL, SEG.sh);
  const knR = down(hip, pose.thR, SEG.th), ftR = down(knR, pose.shR, SEG.sh);
  const pts = { hip, neck, head, elL, haL, elR, haR, knL, ftL, knR, ftR };
  let minY = Infinity;
  [hip, neck, elL, haL, elR, haR, knL, ftL, knR, ftR].forEach(p => { minY = Math.min(minY, p.y - 3.5); });
  minY = Math.min(minY, head.y - SEG.head);
  Object.values(pts).forEach(p => { p.y -= minY; });
  return pts;
}

/* ================= CHORÉGRAPHIES ================= */
// Partie 1 : le sol (20 ans)
const HERO1 = prep([
  { t: 0, x: 300, y: 0, p: 'stand' }, { t: 1.6, x: 300, p: 'stand' },
  { t: 1.95, x: 306, p: 'walk' }, { t: 5.6, x: 556, p: 'walk' },
  { t: 5.9, x: 562, p: 'stand' }, { t: 6.3, x: 568, p: 'crouch' }, { t: 6.5, x: 570, p: 'crouch' },
  { t: 7.1, x: 648, y: 110, p: 'reach', arc: 70 }, { t: 7.35, x: 646, y: 100, p: 'reach', e: 'inQuad' },
  { t: 7.9, x: 586, y: 0, p: 'fallair' }, { t: 8.1, x: 576, y: 0, p: 'sitfall', e: 'outCubic' },
  { t: 9.3, x: 576, p: 'sitfall' }, { t: 9.9, x: 580, p: 'kneel' }, { t: 10.4, x: 584, p: 'stand' },
  { t: 10.7, x: 588, p: 'crouch' }, { t: 10.85, x: 588, p: 'crouch' },
  { t: 11.45, x: 650, y: 110, p: 'reach', arc: 70 }, { t: 11.75, x: 648, y: 102, p: 'reach', e: 'inQuad' },
  { t: 12.3, x: 600, y: 0, p: 'fallair' }, { t: 12.45, x: 588, y: 0, p: 'lying', e: 'outCubic' },
  { t: 13.7, x: 588, p: 'lying' }, { t: 14.3, x: 594, p: 'kneel' }, { t: 14.8, x: 600, p: 'stand' },
  { t: 15.1, x: 602, p: 'crouch' }, { t: 15.25, x: 602, p: 'crouch' },
  { t: 15.85, x: 690, y: 110, p: 'jump', arc: 80 }, { t: 16.15, x: 700, y: 110, p: 'stand' }, { t: 17.2, x: 700, p: 'stand' },
]);

// Partie 3 : l'escalier construit par les échecs
const stepPos = i => ({ x: 650 + i * 95 + 47, y: (i + 1) * 60 });
const N_STEPS = 12;
const STEP_AT = new Array(N_STEPS).fill(99);
const H3 = [
  { t: 28.4, x: 470, y: 0, p: 'stand' }, { t: 29.4, x: 470, p: 'stand' },
  { t: 29.65, x: 476, p: 'walk' }, { t: 30.6, x: 585, p: 'walk' }, { t: 30.8, x: 590, p: 'stand' },
  { t: 31.05, x: 592, p: 'crouch' }, { t: 31.2, x: 592, p: 'crouch' },
  { t: 31.75, x: 690, y: 150, p: 'reach', arc: 60 }, { t: 32.3, x: 610, y: 0, p: 'fallair' },
  { t: 32.45, x: 600, y: 0, p: 'sitfall', e: 'outCubic' }, { t: 33.3, x: 600, p: 'sitfall' },
  { t: 33.7, x: 605, p: 'kneel' }, { t: 34.1, x: 610, p: 'stand' }, { t: 34.3, x: 612, p: 'crouch' },
  { t: 34.8, x: 697, y: 60, p: 'jump', arc: 50 }, { t: 35.0, x: 697, y: 60, p: 'stand' },
  { t: 35.3, x: 699, p: 'crouch' }, { t: 35.45, x: 699, p: 'crouch' },
  { t: 36.0, x: 790, y: 210, p: 'reach', arc: 50 }, { t: 36.5, x: 705, y: 60, p: 'fallair' },
  { t: 36.65, x: 700, y: 60, p: 'sitfall', e: 'outCubic' }, { t: 37.2, x: 700, p: 'sitfall' },
  { t: 37.6, x: 703, p: 'kneel' }, { t: 37.9, x: 705, p: 'stand' }, { t: 38.1, x: 707, p: 'crouch' },
  { t: 38.5, x: 792, y: 120, p: 'jump', arc: 45 }, { t: 38.7, x: 792, y: 120, p: 'stand' },
  { t: 38.9, x: 794, p: 'crouch' }, { t: 39.0, x: 794, p: 'crouch' },
  { t: 39.4, x: 880, y: 260, p: 'reach', arc: 40 }, { t: 39.75, x: 800, y: 120, p: 'fallair' },
  { t: 39.9, x: 795, y: 120, p: 'sitfall', e: 'outCubic', quick: true }, { t: 40.3, x: 797, p: 'kneel', quick: true },
  { t: 40.6, x: 800, p: 'stand' }, { t: 40.75, x: 802, p: 'crouch', quick: true },
  { t: 41.1, x: 887, y: 180, p: 'jump', arc: 40 }, { t: 41.25, x: 887, y: 180, p: 'stand' },
];
STEP_AT[0] = 32.5; STEP_AT[1] = 36.7; STEP_AT[2] = 40.0;
function hopTo(arr, t0, a, b, dur) {
  arr.push({ t: t0, x: a.x, y: a.y, p: 'stand' }, { t: t0 + 0.16 * dur, x: a.x + 2, y: a.y, p: 'crouch', quick: true },
    { t: t0 + 0.26 * dur, x: a.x + 2, y: a.y, p: 'crouch' }, { t: t0 + 0.74 * dur, x: b.x, y: b.y, p: 'jump', arc: 38, quick: true },
    { t: t0 + dur, x: b.x, y: b.y, p: 'stand', quick: true });
}
for (let k = 3; k <= 6; k++) { const t0 = 41.25 + (k - 3) * 0.62; STEP_AT[k] = t0 + 0.02; hopTo(H3, t0 + 0.08, stepPos(k - 1), stepPos(k), 0.52); }
H3.push(
  { t: 43.8, x: 1267, y: 420, p: 'stand' }, { t: 44.0, x: 1269, p: 'crouch' }, { t: 44.1, x: 1269, p: 'crouch' },
  { t: 44.6, x: 1400, y: 600, p: 'reach', arc: 60 }, { t: 45.2, x: 990, y: 240, p: 'fallair', arc: 40 },
  { t: 45.35, x: 982, y: 240, p: 'lying', e: 'outCubic' }, { t: 46.6, x: 982, p: 'lying' },
  { t: 47.2, x: 985, p: 'kneel' }, { t: 47.7, x: 988, p: 'stand' },
  { t: 48.0, x: 995, y: 240, p: 'walk' }, { t: 48.45, x: 1077, y: 300, p: 'walk' }, { t: 48.9, x: 1172, y: 360, p: 'walk' },
  { t: 49.35, x: 1267, y: 420, p: 'walk' }, { t: 49.5, x: 1267, y: 420, p: 'stand' },
);
for (let k = 7; k <= 11; k++) { const t0 = 49.5 + (k - 7) * 0.62; STEP_AT[k] = t0; hopTo(H3, t0 + 0.08, stepPos(k - 1), stepPos(k), 0.52); }
H3.push(
  { t: 52.8, x: 1742, y: 720, p: 'stand' }, { t: 52.95, x: 1744, p: 'crouch' }, { t: 53.05, x: 1744, p: 'crouch' },
  { t: 53.4, x: 1830, y: 780, p: 'jump', arc: 40 }, { t: 53.6, x: 1832, y: 780, p: 'stand' },
  { t: 53.85, x: 1840, p: 'walk' }, { t: 55.0, x: 1985, p: 'walk' }, { t: 55.3, x: 1990, p: 'tall' },
  { t: 61.5, x: 1990, p: 'tall' }, { t: 61.8, x: 1996, p: 'walk' }, { t: 63.6, x: 2052, p: 'walk' }, { t: 64, x: 2052, p: 'tall' },
);
const HERO3 = prep(H3);
const PLATFORM = { x0: 1790, x1: 2230, y: 780 };
const DOOR = { x: 2052, y: 780, w: 112, h: 184, open: 55.0 };

// La foule qui attend (assise, téléphone en main)
const CROWD = [-640, -540, -420, -330, -215, -120, 0, 115, 230, 340].map((x, i) => ({
  x, face: i % 3 === 0 ? -1 : 1, pose: i % 4 === 2 ? 'tired' : 'sit', ph: i * 1.7, phone: i % 4 !== 2,
}));

/* ================= COMPTEURS ================= */
function stepVal(arr, t) { let v = arr[0][1], at = -9; for (const [tt, vv] of arr) if (t >= tt) { v = vv; at = tt; } return [v, at]; }
const CHUTES = [[0, 0], [8.1, 1], [12.45, 2]];
const ESSAIS = [[28.4, 3], [32.45, 4], [36.65, 5], [39.9, 6], [41.3, 7], [41.95, 8], [42.55, 9], [43.2, 10], [45.35, 11]];
for (let i = 0; i < 12; i++) ESSAIS.push([49.55 + i * 0.26, 12 + i]);
const AGE3 = [[28.4, 20], [40.0, 21], [43.2, 22], [47.7, 23], [50.5, 24], [52.6, 25]];

/* ================= VOIX OFF / SON ================= */
const VO_LINES = [
  [0.6, "À vingt ans, on a peur de tomber."],
  [3.3, "Comme si chaque chute allait tout nous coûter."],
  [6.3, "Regarde."],
  [8.4, "Il tombe…"],
  [9.6, "Il se relève."],
  [11.0, "Il retente."],
  [12.55, "À vingt ans, le sol est juste là."],
  [15.0, "Une chute ne coûte presque rien."],
  [17.6, "À quarante ans…"],
  [19.4, "la même chute vient de beaucoup plus haut."],
  [22.6, "Un crédit. Une famille. Moins de temps devant soi."],
  [26.3, "Là, se planter coûte cher."],
  [29.0, "Alors c’est maintenant qu’il faut essayer."],
  [32.6, "Chaque échec laisse une marche derrière lui."],
  [35.9, "Et ces marches… personne ne peut te les reprendre."],
  [39.3, "Pendant que d’autres attendent le bon moment…"],
  [42.2, "lui, il construit."],
  [45.4, "Il retombe. Mais plus jamais tout en bas."],
  [48.6, "Ses échecs le rattrapent."],
  [50.4, "Essai après essai…"],
  [53.2, "Et un jour…"],
  [55.1, "ça marche."],
  [57.4, "Te planter à vingt ans ne coûte presque rien."],
  [61.0, "Ne jamais essayer… ça, ça coûte tout."],
  [64.6, "Lance-toi maintenant."],
  [66.6, "Et ne lâche pas."],
];
const VO = VO_LINES.map(([t, text], i) => ({ t, text, limit: +(((VO_LINES[i + 1] || [TOTAL - 0.6])[0]) - 0.12 - t).toFixed(2) }));

const SFX = [];
const sfx = (t, type, g = 0.7) => SFX.push({ t: +t.toFixed(3), type, g });
for (let t = 2.1; t < 5.6; t += 0.52) sfx(t, 'step', 0.35);
sfx(6.5, 'whoosh', 0.45); sfx(7.35, 'slip', 0.5); sfx(8.1, 'thud', 0.7); sfx(8.25, 'tick', 0.4);
sfx(10.85, 'whoosh', 0.45); sfx(11.75, 'slip', 0.5); sfx(12.45, 'thud', 0.8); sfx(12.6, 'tick', 0.4);
sfx(15.25, 'whoosh', 0.45); sfx(16.15, 'land', 0.5);
sfx(17.0, 'boom', 0.8); sfx(19.0, 'whooshlong', 0.8); sfx(22.6, 'tick', 0.5); sfx(23.6, 'tick', 0.5); sfx(24.6, 'tick', 0.5);
sfx(25.3, 'pebble', 0.6); sfx(28.4, 'boom', 0.5);
for (let t = 29.75; t < 30.6; t += 0.5) sfx(t, 'step', 0.35);
[[31.2, 32.45, 0], [35.45, 36.65, 1], [39.0, 39.9, 2]].forEach(([j, f, s]) => { sfx(j, 'whoosh', 0.4); sfx(f, 'thud', 0.65); });
STEP_AT.forEach((t, i) => sfx(t, 'chime', i < 3 ? 0.75 : 0.5));
[34.8, 38.5, 41.1].forEach(t => sfx(t, 'land', 0.4));
sfx(44.1, 'whoosh', 0.6); sfx(45.35, 'thudbig', 1.0);
sfx(53.05, 'whoosh', 0.4); sfx(53.4, 'land', 0.45);
sfx(52.4, 'riser', 0.8); sfx(55.0, 'door', 1.0);
[57.4, 61.0, 64.6].forEach(t => sfx(t, 'boom', 0.55));
SFX.sort((a, b) => a.t - b.t);
const MUSIC = { dark: [17.0, 28.4], build: [49.5, 55.0], resolve: 55.0 };

if (typeof module !== 'undefined') module.exports = { TOTAL, VO, SFX, MUSIC };

/* ================= RENDU ================= */
if (typeof window !== 'undefined') {
  const cv = document.getElementById('c'), ctx = cv.getContext('2d');
  const W = 1920, H = 1080;
  let cam = { x: 0, y: 0, z: 1 };
  const toWorld = () => ctx.setTransform(cam.z, 0, 0, -cam.z, W / 2 - cam.x * cam.z, H / 2 + cam.y * cam.z);
  const toScreen = () => ctx.setTransform(1, 0, 0, 1, 0, 0);
  const W2S = (x, y) => ({ x: (x - cam.x) * cam.z + W / 2, y: H / 2 - (y - cam.y) * cam.z });

  function camAt(keys, t) {
    if (t <= keys[0].t) return { ...keys[0] };
    for (let i = 0; i < keys.length - 1; i++) {
      const a = keys[i], b = keys[i + 1];
      if (t <= b.t) {
        const q = E.inOutSine(C((t - a.t) / (b.t - a.t)));
        return { x: L(a.x, b.x, q), y: L(a.y, b.y, q), z: a.z * Math.pow(b.z / a.z, q) };
      }
    }
    return { ...keys[keys.length - 1] };
  }
  const CAM1 = [{ t: 0, x: 430, y: 95, z: 1.22 }, { t: 6, x: 520, y: 100, z: 1.34 }, { t: 12, x: 600, y: 105, z: 1.45 }, { t: 17.2, x: 665, y: 145, z: 1.56 }];
  const CAM2 = [{ t: 16.9, x: 0, y: 85, z: 2.3 }, { t: 19.0, x: 0, y: 72, z: 2.05 }, { t: 22.6, x: 40, y: -1720, z: 0.27 }, { t: 28.6, x: 40, y: -1760, z: 0.262 }];
  const CAM3 = [
    { t: 28.3, x: 520, y: 110, z: 1.5 }, { t: 31.0, x: 600, y: 150, z: 1.4 }, { t: 35.0, x: 700, y: 175, z: 1.3 },
    { t: 38.6, x: 790, y: 230, z: 1.12 }, { t: 40.0, x: 420, y: 260, z: 0.74 }, { t: 42.2, x: 620, y: 300, z: 0.8 },
    { t: 43.9, x: 1140, y: 420, z: 1.0 }, { t: 45.6, x: 1060, y: 330, z: 1.06 }, { t: 49.5, x: 1260, y: 470, z: 1.0 },
    { t: 52.8, x: 1650, y: 700, z: 1.05 }, { t: 55.0, x: 1960, y: 840, z: 1.16 }, { t: 56.8, x: 1965, y: 845, z: 1.18 },
    { t: 61.0, x: 820, y: 470, z: 0.42 }, { t: 71, x: 840, y: 455, z: 0.405 },
  ];

  /* ---------- décor ---------- */
  const STARS = Array.from({ length: 380 }, (_, i) => ({ x: rnd(i) * 2400, y: rnd(i + 999) * 1400, r: 0.6 + rnd(i + 77) * 1.6, tw: rnd(i + 5) * 6, a: 0.25 + rnd(i + 3) * 0.6 }));
  const DUST = Array.from({ length: 110 }, (_, i) => ({ x: rnd(i + 4000) * 2200, y: rnd(i + 5000) * 1300, r: 1 + rnd(i + 6000) * (i % 9 === 0 ? 9 : 2.6), s: 6 + rnd(i + 7000) * 16, a: 0.08 + rnd(i + 8000) * 0.3 }));

  function sky(T, warm) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0b1435'); g.addColorStop(0.55, '#070c22'); g.addColorStop(1, '#03050d');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // étoiles (parallaxe très lente)
    STARS.forEach(s => {
      const x = ((s.x - cam.x * 0.03) % 2400 + 2400) % 2400 - 240, y = ((s.y + cam.y * 0.04) % 1400 + 1400) % 1400 - 160;
      ctx.globalAlpha = s.a * (0.6 + 0.4 * Math.sin(T * 1.3 + s.tw));
      ctx.fillStyle = '#cfd8ff'; ctx.beginPath(); ctx.arc(x, y, s.r, 0, 7); ctx.fill();
    });
    ctx.globalAlpha = 1;
    // nébuleuse / brume
    [[0.25, 0.3, '70,90,190', 0.12], [0.75, 0.55, '90,70,170', 0.08], [0.5, 0.85, '40,70,160', 0.1]].forEach(([fx, fy, c, a], i) => {
      const x = W * fx + Math.sin(T * 0.07 + i) * 120 - cam.x * 0.02, y = H * fy + Math.cos(T * 0.05 + i) * 60;
      const r = ctx.createRadialGradient(x, y, 0, x, y, 800); r.addColorStop(0, `rgba(${c},${a})`); r.addColorStop(1, `rgba(${c},0)`);
      ctx.fillStyle = r; ctx.fillRect(0, 0, W, H);
    });
    if (warm > 0) {
      const g2 = ctx.createLinearGradient(0, H * 0.35, 0, H);
      g2.addColorStop(0, 'rgba(255,170,110,0)'); g2.addColorStop(1, `rgba(255,150,110,${0.28 * warm})`);
      ctx.fillStyle = g2; ctx.fillRect(0, 0, W, H);
      const g3 = ctx.createLinearGradient(0, 0, 0, H * 0.6);
      g3.addColorStop(0, `rgba(120,90,200,${0.25 * warm})`); g3.addColorStop(1, 'rgba(120,90,200,0)');
      ctx.fillStyle = g3; ctx.fillRect(0, 0, W, H);
    }
  }
  // architecture : colonnes et arches en parallaxe
  function arches(f, alpha) {
    const zl = 0.45 + 0.35 * Math.min(cam.z, 1.6), span = 420;
    const ox = W / 2 - cam.x * f * zl, oy = H / 2 + cam.y * f * zl;
    ctx.save(); ctx.globalAlpha = alpha;
    const i0 = Math.floor((-ox) / (span * zl)) - 1, i1 = i0 + Math.ceil(W / (span * zl)) + 3;
    for (let i = i0; i <= i1; i++) {
      const x = ox + i * span * zl, cw = 64 * zl;
      const g = ctx.createLinearGradient(x, 0, x + cw, 0);
      g.addColorStop(0, '#0d1638'); g.addColorStop(0.5, '#111c45'); g.addColorStop(1, '#0a1230');
      ctx.fillStyle = g; ctx.fillRect(x, -10, cw, H + 20);
      ctx.strokeStyle = 'rgba(130,150,230,0.10)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x + 1, 0); ctx.lineTo(x + 1, H); ctx.stroke();
      // arche
      const ay = oy - 520 * zl, r = (span * zl - cw) / 2;
      ctx.beginPath(); ctx.arc(x + cw + r, ay, r, Math.PI, 0); ctx.strokeStyle = 'rgba(120,140,220,0.13)'; ctx.lineWidth = 10 * zl; ctx.stroke();
      ctx.beginPath(); ctx.arc(x + cw + r, ay - 900 * zl, r, Math.PI, 0); ctx.stroke();
    }
    ctx.restore();
  }
  function dust(T, alphaMul = 1) {
    DUST.forEach(d => {
      const x = ((d.x - cam.x * 0.25 + Math.sin(T * 0.3 + d.s) * 20) % 2200 + 2200) % 2200 - 140;
      const y = ((d.y + T * d.s + cam.y * 0.25) % 1300 + 1300) % 1300 - 110;
      const g = ctx.createRadialGradient(x, y, 0, x, y, d.r * 2);
      g.addColorStop(0, `rgba(210,220,255,${d.a * alphaMul})`); g.addColorStop(1, 'rgba(210,220,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, d.r * 2, 0, 7); ctx.fill();
    });
  }
  function lamp(x, y, h, T, k = 1) {
    toWorld();
    ctx.strokeStyle = '#1a2348'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + h); ctx.stroke();
    const s = W2S(x, y + h + 12); toScreen();
    const fl = 0.92 + 0.08 * Math.sin(T * 7 + x);
    ctx.globalCompositeOperation = 'lighter';
    const r = 220 * cam.z * k;
    const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, r);
    g.addColorStop(0, `rgba(255,200,120,${0.45 * fl})`); g.addColorStop(0.25, `rgba(255,170,90,${0.14 * fl})`); g.addColorStop(1, 'rgba(255,150,80,0)');
    ctx.fillStyle = g; ctx.fillRect(s.x - r, s.y - r, r * 2, r * 2);
    ctx.globalCompositeOperation = 'source-over';
    const q = 22 * cam.z;
    ctx.shadowColor = 'rgba(255,190,110,1)'; ctx.shadowBlur = 30;
    ctx.fillStyle = '#ffd690'; ctx.fillRect(s.x - q / 2, s.y - q / 2, q, q);
    ctx.shadowBlur = 0;
  }
  function slab(x0, x1, top, th, alpha = 1, edge = 0.5) {
    toWorld();
    ctx.globalAlpha = alpha;
    const g = ctx.createLinearGradient(0, top, 0, top - th);
    g.addColorStop(0, '#1a2550'); g.addColorStop(1, '#0c1330');
    ctx.fillStyle = g; ctx.fillRect(x0, top - th, x1 - x0, th);
    ctx.strokeStyle = `rgba(170,188,255,${edge})`; ctx.lineWidth = 2.2 / cam.z;
    ctx.beginPath(); ctx.moveTo(x0, top); ctx.lineTo(x1, top); ctx.stroke();
    ctx.globalAlpha = 1;
  }

  /* ---------- personnages ---------- */
  function figure(st, style) {
    const sk = skeleton(st.pose, st.face);
    toWorld();
    ctx.save(); if (style.mirror) ctx.scale(1, -1); ctx.translate(st.x, st.y);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const segs = (pts, lw, col, alpha) => {
      ctx.globalAlpha = alpha; ctx.strokeStyle = col; ctx.lineWidth = lw;
      pts.forEach(seg => { ctx.beginPath(); ctx.moveTo(seg[0].x, seg[0].y); for (let i = 1; i < seg.length; i++) ctx.lineTo(seg[i].x, seg[i].y); ctx.stroke(); });
    };
    const far = [[sk.neck, sk.elL, sk.haL], [sk.hip, sk.knL, sk.ftL]];
    const near = [[sk.hip, sk.neck], [sk.neck, sk.elR, sk.haR], [sk.hip, sk.knR, sk.ftR]];
    const passes = style.glow ? [[style.glow, 0.9], [0, 1]] : [[0, 1]];
    passes.forEach(([blur, k]) => {
      ctx.shadowColor = style.glowColor || 'rgba(205,220,255,0.95)'; ctx.shadowBlur = blur;
      segs(far, style.lw, style.color, style.alpha * 0.82 * k);
      segs(near, style.lw, style.color, style.alpha * k);
      ctx.globalAlpha = style.alpha * k; ctx.fillStyle = style.color;
      ctx.beginPath(); ctx.arc(sk.head.x, sk.head.y, SEG.head, 0, 7); ctx.fill();
    });
    ctx.shadowBlur = 0; ctx.globalAlpha = 1;
    ctx.restore();
    return sk;
  }
  const HERO_STYLE = { color: '#ffffff', lw: 7, alpha: 1, glow: 26 };
  function heroPool(st, k = 1) {
    const s = W2S(st.x, st.y); toScreen();
    const r = 170 * cam.z;
    ctx.save(); ctx.translate(s.x, s.y); ctx.scale(1, 0.22);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, `rgba(190,205,255,${0.28 * k})`); g.addColorStop(1, 'rgba(190,205,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill(); ctx.restore();
  }
  function phoneGlow(sk, st) {
    const hx = st.x + (sk.haR.x + sk.haL.x) / 2, hy = st.y + (sk.haR.y + sk.haL.y) / 2;
    const s = W2S(hx, hy); toScreen();
    ctx.globalCompositeOperation = 'lighter';
    const r = 26 * cam.z, g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, r);
    g.addColorStop(0, 'rgba(120,170,255,0.35)'); g.addColorStop(1, 'rgba(120,170,255,0)');
    ctx.fillStyle = g; ctx.fillRect(s.x - r, s.y - r, 2 * r, 2 * r);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(190,215,255,0.8)'; ctx.fillRect(s.x - 3.5 * cam.z, s.y - 6 * cam.z, 7 * cam.z, 11 * cam.z);
  }

  /* ---------- textes ---------- */
  function hud(T, leftLab, leftVal, leftAt, rightLab, rightVal, rightAt, alpha = 1) {
    toScreen(); ctx.globalAlpha = alpha;
    const col = at => { const k = C(1 - (T - at) / 1.1); return `rgb(255,${Math.round(L(255, 160, k))},${Math.round(L(255, 100, k))})`; };
    ctx.textBaseline = 'alphabetic';
    ctx.font = '600 21px "JetBrains Mono"'; ctx.fillStyle = 'rgba(220,228,255,0.62)';
    ctx.letterSpacing = '6px';
    ctx.textAlign = 'left'; ctx.fillText(leftLab, 66, 76);
    if (rightLab) { ctx.textAlign = 'right'; ctx.fillText(rightLab, W - 60, 76); }
    ctx.letterSpacing = '0px';
    ctx.font = '700 88px "Inter Display"';
    ctx.textAlign = 'left'; ctx.fillStyle = col(leftAt); ctx.fillText(String(leftVal), 60, 166);
    if (rightLab) { ctx.textAlign = 'right'; ctx.fillStyle = col(rightAt); ctx.fillText(String(rightVal), W - 56, 166); }
    ctx.globalAlpha = 1;
  }
  function tag(text, x, y, a) {
    toScreen(); ctx.globalAlpha = a; ctx.font = '700 30px "JetBrains Mono"'; ctx.letterSpacing = '5px';
    ctx.textAlign = 'center'; ctx.fillStyle = '#ffd2a8'; ctx.shadowColor = 'rgba(0,0,20,0.8)'; ctx.shadowBlur = 12;
    ctx.fillText(text, x, y); ctx.shadowBlur = 0; ctx.letterSpacing = '0px'; ctx.globalAlpha = 1;
  }
  function subtitle(T) {
    const timing = window.VO_TIMING || VO.map(v => ({ t: v.t, d: Math.min(v.limit, 0.075 * v.text.length + 0.4), text: v.text }));
    toScreen();
    for (let i = 0; i < timing.length; i++) {
      const v = timing[i];
      if (v.t >= 57) continue;
      const end = Math.min(v.t + v.d + 0.35, timing[i + 1] ? timing[i + 1].t - 0.02 : 99);
      const a = C((T - v.t + 0.05) / 0.18) * C((end - T) / 0.16);
      if (a <= 0) continue;
      ctx.globalAlpha = a; ctx.font = '600 44px "Inter Display"'; ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0,0,15,0.9)'; ctx.shadowBlur = 18; ctx.fillStyle = '#ffffff';
      ctx.fillText(v.text, W / 2, 1000);
      ctx.shadowBlur = 0; ctx.globalAlpha = 1;
    }
  }
  function title(T, lines, start, end) {
    const a = C((T - start) / 0.7) * C((end - T) / 0.5);
    if (a <= 0) return;
    toScreen();
    lines.forEach(([txt, dt, col], i) => {
      const b = C((T - start - dt) / 0.8);
      if (b <= 0) return;
      ctx.save(); ctx.globalAlpha = a * b;
      ctx.filter = b < 1 ? `blur(${((1 - E.outCubic(b)) * 14).toFixed(1)}px)` : 'none';
      ctx.font = '800 70px "Inter Display"'; ctx.letterSpacing = '7px'; ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0,0,20,0.9)'; ctx.shadowBlur = 24; ctx.fillStyle = col || '#ffffff';
      ctx.fillText(txt, W / 2, 900 + i * 92 + (1 - E.outCubic(b)) * 18);
      ctx.restore();
    });
  }

  /* ---------- partie 1 : le sol ---------- */
  function part1(T) {
    cam = camAt(CAM1, T);
    sky(T, 0); arches(0.4, 0.9);
    toWorld();
    // sol + reflet
    const gy = W2S(0, 0).y; toScreen();
    const g = ctx.createLinearGradient(0, gy, 0, H);
    g.addColorStop(0, '#0e1636'); g.addColorStop(1, '#04060f');
    ctx.fillStyle = g; ctx.fillRect(0, gy, W, H - gy);
    ctx.strokeStyle = 'rgba(160,180,255,0.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();
    lamp(900, 0, 250, T);
    slab(640, 800, 110, 110, 1, 0.6);
    const st = actorAt(HERO1, T);
    heroPool(st);
    figure(st, { color: '#9fb0ff', lw: 7, alpha: 0.13, mirror: true }); // reflet au sol
    figure(st, HERO_STYLE);
    // étiquettes « coût »
    [[8.15, 576], [12.5, 588]].forEach(([t0, x]) => {
      const p = (T - t0) / 1.8; if (p < 0 || p > 1) return;
      const s = W2S(x, 150 + p * 50); tag('COÛT : PRESQUE RIEN', s.x, s.y, Math.sin(p * Math.PI));
    });
    const [ch, chAt] = stepVal(CHUTES, T);
    hud(T, 'ÂGE', 20, -9, 'CHUTES', ch, chAt);
  }

  /* ---------- partie 2 : le vide à 40 ans ---------- */
  function part2(T) {
    cam = camAt(CAM2, T);
    sky(T, 0); arches(0.25, 0.55);
    // brumes en contrebas
    toScreen();
    [-900, -1800, -2900].forEach((wy, i) => {
      const s = W2S(0, wy);
      const g = ctx.createLinearGradient(0, s.y - 160 * cam.z * 4, 0, s.y + 160 * cam.z * 4);
      g.addColorStop(0, 'rgba(80,100,190,0)'); g.addColorStop(0.5, `rgba(80,100,190,${0.10 + i * 0.03})`); g.addColorStop(1, 'rgba(80,100,190,0)');
      ctx.fillStyle = g; ctx.fillRect(0, s.y - 700 * cam.z * 4, W, 1400 * cam.z * 4);
    });
    // lumières de la ville tout en bas
    const gs = W2S(0, -3600);
    for (let i = 0; i < 260; i++) {
      const x = W2S(-3200 + rnd(i + 300) * 6400, 0).x, y = gs.y + rnd(i + 900) * 40 * cam.z * 4;
      ctx.globalAlpha = 0.35 + 0.5 * rnd(i + 11) * (0.7 + 0.3 * Math.sin(T * 2 + i));
      ctx.fillStyle = i % 3 ? '#ffcf8a' : '#9fc0ff'; ctx.fillRect(x, y, 2.5, 2.5);
    }
    ctx.globalAlpha = 1;
    // le pilier
    toWorld();
    const pg = ctx.createLinearGradient(-80, 0, 80, 0);
    pg.addColorStop(0, '#0e1638'); pg.addColorStop(0.45, '#25336a'); pg.addColorStop(1, '#0a1230');
    ctx.fillStyle = pg; ctx.beginPath(); ctx.moveTo(-62, 0); ctx.lineTo(62, 0); ctx.lineTo(95, -3700); ctx.lineTo(-95, -3700); ctx.fill();
    ctx.strokeStyle = 'rgba(170,190,255,0.5)'; ctx.lineWidth = 2.5 / cam.z;
    ctx.beginPath(); ctx.moveTo(-62, 0); ctx.lineTo(-95, -3700); ctx.moveTo(62, 0); ctx.lineTo(95, -3700); ctx.stroke();
    slab(-82, 82, 0, 18, 1, 0.55);
    // l'homme de 40 ans (halo pour le repérer de loin)
    { const hs0 = W2S(0, 80); toScreen(); ctx.globalCompositeOperation = 'lighter';
      const r = 260, g = ctx.createRadialGradient(hs0.x, hs0.y, 0, hs0.x, hs0.y, r);
      g.addColorStop(0, `rgba(150,170,255,${0.22 * (1 - C(cam.z / 2))})`); g.addColorStop(1, 'rgba(150,170,255,0)');
      ctx.fillStyle = g; ctx.fillRect(hs0.x - r, hs0.y - r, 2 * r, 2 * r); ctx.globalCompositeOperation = 'source-over'; }
    const sway = C((T - 24.8) / 0.4) * C((26.2 - T) / 0.4) * Math.sin((T - 24.8) * 9) * 7;
    const pose = getPose('tired', 0, T); pose.t += sway; pose.h += sway;
    const st = { x: 0, y: 0, face: 1, pose };
    const sk = figure(st, { color: '#c3cbef', lw: 7, alpha: 0.95, glow: 12, glowColor: 'rgba(170,185,240,0.8)' });
    // caillou qui tombe
    if (T > 25.3) {
      const dt = T - 25.3, py = -0.5 * 1500 * dt * dt;
      if (py > -3600) {
        const s = W2S(64 + dt * 22, py); toScreen();
        ctx.fillStyle = '#dfe5ff'; ctx.beginPath(); ctx.arc(s.x, s.y, Math.max(2.2, 5 * cam.z), 0, 7); ctx.fill();
      }
    }
    // étiquettes du poids
    const hs = W2S(st.x + sk.neck.x, st.y + sk.neck.y);
    ['UN CRÉDIT', 'UNE FAMILLE', 'MOINS DE TEMPS'].forEach((txt, i) => {
      const a = C((T - 22.6 - i) / 0.5) * C((28.2 - T) / 0.4);
      if (a <= 0) return;
      const tx = hs.x + 150, ty = hs.y + 70 + i * 62;
      toScreen(); ctx.globalAlpha = a * 0.5; ctx.strokeStyle = '#ffd2a8'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(hs.x + 8, hs.y + 6); ctx.lineTo(tx - 16, ty - 8); ctx.stroke();
      ctx.globalAlpha = a; ctx.fillStyle = '#ffd2a8'; ctx.beginPath(); ctx.arc(tx - 16, ty - 8, 5, 0, 7); ctx.fill();
      ctx.font = '600 26px "JetBrains Mono"'; ctx.letterSpacing = '5px'; ctx.textAlign = 'left'; ctx.fillText(txt, tx, ty);
      ctx.letterSpacing = '0px'; ctx.globalAlpha = 1;
    });
    hud(T, 'ÂGE', 40, 17.0, null);
  }

  /* ---------- partie 3 : l'escalier des échecs ---------- */
  function part3(T) {
    cam = camAt(CAM3, T);
    const warm = P(T, 55.0, 2.5);
    sky(T, warm); arches(0.4, 0.85);
    const gy = W2S(0, 0).y; toScreen();
    const g = ctx.createLinearGradient(0, gy, 0, H);
    g.addColorStop(0, '#0e1636'); g.addColorStop(1, '#04060f');
    ctx.fillStyle = g; ctx.fillRect(0, gy, W, Math.max(0, H - gy));
    ctx.strokeStyle = 'rgba(160,180,255,0.3)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();
    lamp(430, 0, 250, T); lamp(-300, 0, 250, T, 0.8);
    // lumière de la porte
    const ds = W2S(DOOR.x, DOOR.y + DOOR.h / 2);
    const op = P(T, DOOR.open, 1.3, 'inOutCubic');
    if (op > 0) {
      toScreen(); ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 9; i++) {
        const ang = Math.PI * (0.55 + i * 0.11) + Math.sin(T * 0.3 + i) * 0.03, len = 2600 * cam.z;
        const g2 = ctx.createRadialGradient(ds.x, ds.y, 0, ds.x, ds.y, len);
        g2.addColorStop(0, `rgba(255,215,160,${0.16 * op})`); g2.addColorStop(1, 'rgba(255,190,140,0)');
        ctx.fillStyle = g2; ctx.beginPath(); ctx.moveTo(ds.x, ds.y);
        ctx.lineTo(ds.x + Math.cos(ang - 0.035) * len, ds.y + Math.sin(ang - 0.035) * len);
        ctx.lineTo(ds.x + Math.cos(ang + 0.035) * len, ds.y + Math.sin(ang + 0.035) * len); ctx.fill();
      }
      const r = 900 * cam.z + 300, g3 = ctx.createRadialGradient(ds.x, ds.y, 0, ds.x, ds.y, r);
      g3.addColorStop(0, `rgba(255,220,170,${0.55 * op})`); g3.addColorStop(0.3, `rgba(255,190,140,${0.16 * op})`); g3.addColorStop(1, 'rgba(255,170,120,0)');
      ctx.fillStyle = g3; ctx.fillRect(ds.x - r, ds.y - r, 2 * r, 2 * r);
      ctx.globalCompositeOperation = 'source-over';
    }
    // marches
    for (let i = 0; i < N_STEPS; i++) {
      if (T < STEP_AT[i]) continue;
      const p = P(T, STEP_AT[i], 0.7), sp = stepPos(i), x0 = sp.x - 47;
      slab(x0, x0 + 95, sp.y, 24, p, 0.45 + 0.4 * warm);
      // éclat d'apparition
      const fl = 1 - P(T, STEP_AT[i], 0.9);
      if (fl > 0) {
        toWorld(); ctx.shadowColor = 'rgba(200,215,255,1)'; ctx.shadowBlur = 30; ctx.strokeStyle = `rgba(255,255,255,${fl})`;
        ctx.lineWidth = 5 / cam.z; ctx.beginPath(); ctx.moveTo(x0, sp.y); ctx.lineTo(x0 + 95, sp.y); ctx.stroke(); ctx.shadowBlur = 0;
        for (let k = 0; k < 7; k++) {
          const px = x0 + 8 + rnd(i * 10 + k) * 80, py = sp.y + (1 - fl) * (30 + rnd(k + i) * 50);
          ctx.fillStyle = `rgba(220,230,255,${fl * 0.9})`; ctx.beginPath(); ctx.arc(px, py, 2.4, 0, 7); ctx.fill();
        }
      }
      // numéros des essais (plan large)
      const la = P(T, 58.2 + i * 0.08, 0.8) * C((69 - T) / 1);
      if (la > 0) {
        const s = W2S(x0 + 47, sp.y - 46); toScreen(); ctx.globalAlpha = la * 0.7;
        ctx.font = '600 15px "JetBrains Mono"'; ctx.letterSpacing = '3px'; ctx.textAlign = 'center'; ctx.fillStyle = '#c9d4ff';
        ctx.fillText(`ESSAI ${[4, 5, 6, 7, 8, 9, 10, 13, 16, 19, 21, 23][i]}`, s.x, s.y); ctx.letterSpacing = '0px'; ctx.globalAlpha = 1;
      }
    }
    // plateforme + porte
    toWorld();
    ctx.fillStyle = '#0b1230'; ctx.fillRect(2120, 0, 60, PLATFORM.y - 30);
    slab(PLATFORM.x0, PLATFORM.x1, PLATFORM.y, 30, 1, 0.5 + 0.4 * warm);
    toWorld();
    const dx = DOOR.x - DOOR.w / 2, dyy = DOOR.y, dh = DOOR.h, dw = DOOR.w;
    const archPath = () => { ctx.beginPath(); ctx.moveTo(dx, dyy); ctx.lineTo(dx, dyy + dh - dw / 2); ctx.arc(DOOR.x, dyy + dh - dw / 2, dw / 2, Math.PI, 0, true); ctx.lineTo(dx + dw, dyy); ctx.closePath(); };
    ctx.fillStyle = '#060a1c'; ctx.strokeStyle = 'rgba(255,200,140,0.55)'; ctx.lineWidth = 4 / cam.z;
    archPath(); ctx.fill(); ctx.stroke();
    ctx.save(); archPath(); ctx.clip();
    const lg = ctx.createLinearGradient(0, dyy, 0, dyy + dh);
    lg.addColorStop(0, '#ffe3b0'); lg.addColorStop(1, '#fff6e2');
    ctx.fillStyle = lg; ctx.globalAlpha = 0.25 + 0.75 * op; ctx.fillRect(DOOR.x - (dw / 2) * Math.max(op, 0.04), dyy, dw * Math.max(op, 0.04), dh);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#0a1028';
    ctx.fillRect(dx, dyy, (dw / 2) * (1 - op), dh); ctx.fillRect(DOOR.x + (dw / 2) * op, dyy, (dw / 2) * (1 - op), dh);
    ctx.restore();
    lamp(PLATFORM.x0 + 30, PLATFORM.y, 160, T, 0.7);
    // la foule qui attend
    CROWD.forEach((c, i) => {
      const pose = getPose(c.pose, c.ph, T);
      const sk = figure({ x: c.x, y: 0, face: c.face, pose }, { color: '#9aa6cf', lw: 6, alpha: 0.5 });
      if (c.phone) phoneGlow(sk, { x: c.x, y: 0 });
    });
    // le héros
    const st = actorAt(HERO3, T);
    const fadeIn = 1 - P(T, 62.6, 1.4);
    heroPool(st, fadeIn);
    figure(st, { ...HERO_STYLE, alpha: fadeIn, glow: 26 + 20 * warm, glowColor: warm > 0 ? 'rgba(255,225,190,0.95)' : undefined });
    // compteurs
    const [ag, agAt] = stepVal(AGE3, T), [es, esAt] = stepVal(ESSAIS, T);
    hud(T, 'ÂGE', ag, agAt, 'ESSAIS', es, esAt, 1 - 0.45 * P(T, 57, 1));
  }

  function blackAlpha(T) {
    return Math.max(
      1 - P(T, 0.0, 1.4, 'inOutSine'),
      C((T - 16.55) / 0.45) * C((17.5 - T) / 0.5),
      C((T - 27.95) / 0.45) * C((28.9 - T) / 0.5),
      P(T, 69.4, 1.6, 'inOutSine'),
    );
  }

  window.renderAt = function (T) {
    toScreen(); ctx.clearRect(0, 0, W, H); ctx.globalAlpha = 1; ctx.filter = 'none';
    if (T < 17.0) part1(T); else if (T < 28.4) part2(T); else part3(T);
    toScreen(); dust(T, T >= 17 && T < 28.4 ? 0.6 : 1);
    // titres finaux
    title(T, [['TE PLANTER À 20 ANS', 0], ['NE COÛTE PRESQUE RIEN.', 0.9, '#ffd9b0']], 57.4, 60.75);
    title(T, [['NE JAMAIS ESSAYER,', 0], ['ÇA COÛTE TOUT.', 0.9, '#ffd9b0']], 61.0, 64.35);
    title(T, [['LANCE-TOI MAINTENANT.', 0], ['ET NE LÂCHE PAS.', 2.0, '#ffd9b0']], 64.6, 70.2);
    subtitle(T);
    // vignette + fondus
    toScreen();
    const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 1.05);
    v.addColorStop(0, 'rgba(0,0,10,0)'); v.addColorStop(1, 'rgba(0,0,10,0.55)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
    const b = blackAlpha(T);
    if (b > 0) { ctx.fillStyle = `rgba(2,3,8,${b})`; ctx.fillRect(0, 0, W, H); }
  };
  window.TOTAL = TOTAL;
}
