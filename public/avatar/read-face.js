/*
 * read-face.js — one face in, one premade bowler out. Pure math on numbers and pixels already in memory: no camera, no DOM, no
 * network, no storage. camera.js feeds it; creator.html shows the result.
 *
 *   alignFace(points, w, h)          478 face points -> the same points with the head turned straight, plus how it was turned
 *   measureFace(aligned)             straight distances and proportions
 *   readPixels(chip, hair, aligned)  colors, and small grids of light and dark for hair, beard and glasses
 *   toRecipe(readings, choices)      numbers -> slider values and options, as a partial recipe
 *
 * What it does NOT do, on purpose: it never works out who someone is, never guesses
 * age, gender or ethnicity, never sorts expressions, never compares the face with stored faces or avatars, and never offers a
 * choice of several results. Every slider is set straight from a measured proportion. Nothing it computes outlives the call
 * except the recipe.
 */
import { EYE_SHAPES, FACE_SHAPES, LIPS, NOSES, PALETTES } from './registry.js';
import { STATS, NEAR, MAP, TONE, EYE, NETS } from './read-face-data.js';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), mean = (a) => a.reduce((s, v) => s + v, 0) / (a.length || 1);
export const median = (a) => { const b = [...a].sort((x, y) => x - y), n = b.length; return n ? (n % 2 ? b[(n - 1) / 2] : (b[n / 2 - 1] + b[n / 2]) / 2) : NaN; };

/* ------------------------------------------------------------------ head pose */
/** The average adult face, as [point, x, y, z] / 10000 face widths: x to the picture's right, y up, z toward the camera, 0 between the eyes. */
const AVERAGE = [[10,0,3546,-108], [151,0,2424,87], [9,0,1298,196], [8,0,663,60], [168,0,0,0], [6,0,-640,276], [197,0,-1186,608], [195,0,-1676,964], [5,0,-2200,1333], [4,0,-2810,1468], [1,0,-3258,1284], [2,0,-3671,138], [98,-1194,-3496,-429], [327,1194,-3496,-429],
  [129,-1467,-2981,-656], [358,1467,-2981,-656], [33,-3235,-81,-1582], [133,-1241,-273,-1199], [362,1241,-273,-1199], [263,3235,-81,-1582], [127,-5064,-130,-5191], [356,5064,-130,-5191], [234,-5000,-1136,-5589], [454,5000,-1136,-5589], [93,-4901,-2195,-5698], [323,4901,-2195,-5698], [162,-4999,906,-4390], [389,4999,906,-4390],
  [21,-4770,1732,-3403], [251,4770,1732,-3403], [54,-4328,2477,-2470], [284,4328,2477,-2470], [103,-3627,3031,-1513], [332,3627,3031,-1513], [67,-2562,3371,-694], [297,2562,3371,-694], [109,-1380,3522,-224], [338,1380,3522,-224], [116,-4557,-1273,-2577], [345,4557,-1273,-2577], [117,-3806,-1359,-1678], [346,3806,-1359,-1678],
  [118,-3250,-1567,-1277], [347,3250,-1567,-1277], [50,-3475,-2568,-1322], [280,3475,-2568,-1322], [101,-2470,-2066,-930], [330,2470,-2066,-930], [205,-2847,-3221,-986], [425,2847,-3221,-986], [122,-411,-725,97], [351,411,-725,97], [193,-527,-26,-296], [417,527,-26,-296]];

/**
 * Turn a face straight. points: [{ x, y, z }] as fractions of the picture (x, z of its width, y of its height).
 * Returns points in face widths (x right, y up, z to camera), the turn in degrees, and where the face sits in the picture.
 */
export function alignFace(points, w, h) {
  const P = points.map((p) => [p.x * w, -p.y * h, -p.z * w]), n = AVERAGE.length, ca = [0, 0, 0], cb = [0, 0, 0];
  for (const [i, ...q] of AVERAGE) for (let k = 0; k < 3; k++) { ca[k] += P[i][k] / n; cb[k] += q[k] / 1e4 / n; }
  const S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; let va = 0; // S[i][j] = sum a_i b_j, then Horn's closed form for the best turn
  for (const [i, ...q] of AVERAGE) for (let r = 0; r < 3; r++) { const a = P[i][r] - ca[r]; va += a * a; for (let c = 0; c < 3; c++) S[r][c] += a * (q[c] / 1e4 - cb[c]); }
  const [[xx, xy, xz], [yx, yy, yz], [zx, zy, zz]] = S, N = [[xx + yy + zz, yz - zy, zx - xz, xy - yx], [yz - zy, xx - yy - zz, xy + yx, zx + xz], [zx - xz, xy + yx, -xx + yy - zz, yz + zy], [xy - yx, zx + xz, yz + zy, -xx - yy + zz]];
  const shift = N.reduce((s, r) => s + Math.hypot(...r), 0); let q = [1, 0.01, 0.01, 0.01]; for (let it = 0; it < 90; it++) { const v = N.map((r, i) => r[0] * q[0] + r[1] * q[1] + r[2] * q[2] + r[3] * q[3] + shift * 0.25 * q[i]), l = Math.hypot(...v); q = v.map((x) => x / l); }
  const [a, b, c, d] = q, R = [[a * a + b * b - c * c - d * d, 2 * (b * c - a * d), 2 * (b * d + a * c)], [2 * (b * c + a * d), a * a - b * b + c * c - d * d, 2 * (c * d - a * b)], [2 * (b * d - a * c), 2 * (c * d + a * b), a * a - b * b - c * c + d * d]];
  let top = 0; for (const [i, ...m] of AVERAGE) for (let k = 0; k < 3; k++) top += (R[k][0] * (P[i][0] - ca[0]) + R[k][1] * (P[i][1] - ca[1]) + R[k][2] * (P[i][2] - ca[2])) * (m[k] / 1e4 - cb[k]);
  const s = top / va, A = P.map((p) => [0, 1, 2].map((k) => s * (R[k][0] * (p[0] - ca[0]) + R[k][1] * (p[1] - ca[1]) + R[k][2] * (p[2] - ca[2])) + cb[k]));
  const deg = 180 / Math.PI, yaw = Math.atan2(-R[2][0], R[2][2]) * deg, pitch = Math.asin(clamp(-R[2][1], -1, 1)) * deg, up = [R[1][0], R[1][1]], roll = Math.atan2(up[0], up[1]) * deg;
  return { points: A, yaw, pitch, roll, unit: 1 / s, center: [P[168][0], -P[168][1]] }; // unit = pixels per face width
}

/* ------------------------------------------------------------------ proportions */
const EYES = [{ under: [229, 230, 231, 23, 24], cheek: [118, 119, 120, 100], out: 33, in: 133, top: [160, 159, 158], low: [144, 145, 153], iris: 468, brow: { up: [70, 63, 105, 66, 107], low: [46, 53, 52, 65, 55] } }, { under: [449, 450, 451, 253, 254], cheek: [347, 348, 349, 329], out: 263, in: 362, top: [387, 386, 385], low: [373, 374, 380], iris: 473, brow: { up: [300, 293, 334, 296, 336], low: [276, 283, 282, 295, 285] } }];
/** Straight distances on the turned-straight face. All are ratios, so camera distance and picture size drop out. */
export function measureFace({ points: A, yaw, pitch }) {
  const d = (a, b) => Math.hypot(A[a][0] - A[b][0], A[a][1] - A[b][1]), Y = (i) => A[i][1], Z = (i) => A[i][2], ln = Math.log, open = Math.max(0, Y(13) - Y(14)), wide = d(234, 454), tall = Y(168) - Y(152) - 0.85 * open, s = Math.sqrt(wide * tall), each = (f) => (f(EYES[0], -1) + f(EYES[1], 1)) / 2;
  const eyeY = each((e) => (Y(e.in) + Y(e.out)) / 2), eyeW = each((e) => d(e.out, e.in)), lipY = (Y(13) + Y(14)) / 2;
  return {
    aspect: ln(wide / tall), jaw: ln((d(172, 397) + d(136, 365)) / 2 / wide), low: ln((d(58, 288) + d(132, 361)) / 2 / wide), chinW: ln((d(148, 377) + d(176, 400)) / 2 / wide), chinH: ln((Y(17) - Y(152)) / tall), temple: ln((d(54, 284) + d(21, 251)) / 2 / wide), brow2top: ln((Y(10) - each((e) => mean(e.brow.up.map(Y)))) / tall), chinZ: Z(152) - Z(2),
    eyeW: ln(eyeW / s), eyeOpen: ln(each((e) => Math.max(0.004, mean(e.top.map(Y)) - mean(e.low.map(Y)))) / eyeW), eyeGap: ln(d(468, 473) / wide), eyeTilt: each((e, k) => Math.atan2(Y(e.out) - Y(e.in), k * (A[e.out][0] - A[e.in][0])) * 57.3), eyeH: ln((eyeY - Y(152)) / (Y(10) - eyeY)),
    browY: (each((e) => mean(e.brow.low.map(Y))) - eyeY) / s, browTilt: each((e) => Math.atan2(Y(e.brow.up[0]) + Y(e.brow.low[0]) - Y(e.brow.up[4]) - Y(e.brow.low[4]), 2 * d(e.brow.up[0], e.brow.up[4])) * 57.3), browArch: each((e) => (Y(e.brow.up[2]) - (Y(e.brow.up[0]) + Y(e.brow.up[4])) / 2) / d(e.brow.up[0], e.brow.up[4])), browGap: ln(d(55, 285) / wide),
    noseW: ln(d(129, 358) / wide), noseL: ln((Y(168) - Y(2)) / tall), noseTip: ln(d(45, 275) / d(129, 358)), noseBridge: Z(6) - (Z(133) + Z(362)) / 2, noseOut: Z(4) - (Z(129) + Z(358)) / 2, noseUp: (Y(4) - Y(2)) / tall,
    mouthW: ln(d(61, 291) / wide), lipTop: ln(Math.max(0.004, Y(0) - Y(13)) / tall), lipLow: ln(Math.max(0.004, Y(14) - Y(17)) / tall), bow: (Y(37) + Y(267)) / 2 - Y(0), mouthY: (Y(2) - lipY) / tall, philtrum: (Y(2) - Y(0)) / tall,
    corner: ((Y(61) + Y(291)) / 2 - lipY) / tall, open: open / tall, yaw: Math.abs(yaw) / 45, pitch: pitch / 45, // not features: what the ones above are corrected for
  };
}

/* ------------------------------------------------------------------ the chip: an upright, same-size crop every pixel reading works on */
/** 144 pixels per face width; the point between the eyes sits at 180, 194. */
export const CHIP = { width: 360, height: 448, unit: 144, x: 180, y: 194 };
/** Canvas transform [a, b, c, d, e, f] that draws the picture onto the chip with the head upright. */
export function chipTransform({ unit, roll, center: [cx, cy] }) { const k = CHIP.unit / unit, r = roll * Math.PI / 180, a = k * Math.cos(r), c = k * Math.sin(r); return [a, -c, c, a, CHIP.x - a * cx - c * cy, CHIP.y + c * cx - a * cy]; }
export const toChip = (points, w, h, [a, b, c, d, e, f]) => points.map((p) => [a * p.x * w + c * p.y * h + e, b * p.x * w + d * p.y * h + f]);

/**
 * Up close, the hair, ears and sides of the face tuck in behind the nose. near = face width / distance. Gives two maps between the chip
 * as taken and the chip a portrait from across the room would give: to(x, y) and from(x, y), for a head of ordinary depth.
 */
export function acrossTheRoom(near, points) {
  const d = 1 / clamp(near, 0.1, 0.5), u = CHIP.unit, cx = CHIP.x, cy = CHIP.y + 0.2 * u, pull = (x, y) => { const z = 0.66 * Math.min(1, Math.hypot(x / 0.52, y / (y < 0 ? 1.1 : 0.85)) ** 3); return d * (10 + z) / (10 * (d + z)); };
  const out = (x, y) => { x = (x - cx) / u; y = (y - cy) / u; let a = x, b = y; for (let i = 0; i < 9; i++) { const s = pull(a, b); a = x / s; b = y / s; } return [a, b]; };
  let was = 0, is = 0; for (const [i] of AVERAGE) { const [x, y] = points[i], [a, b] = out(x, y); was += ((x - cx) / u) ** 2 + ((y - cy) / u) ** 2; is += a * a + b * b; } const k = Math.sqrt(was / is); // same size of face as before
  return { to: (x, y) => { const [a, b] = out(x, y); return [cx + a * k * u, cy + b * k * u]; }, from: (x, y) => { const a = (x - cx) / u / k, b = (y - cy) / u / k, s = pull(a, b); return [cx + a * s * u, cy + b * s * u]; } };
}

const LIN = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const luma = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const mid3 = (list) => [0, 1, 2].map((k) => median(list.map((c) => c[k])));
export const toHex = (lin) => '#' + lin.map((v) => { const c = clamp(v, 0, 1), s = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; return Math.round(s * 255).toString(16).padStart(2, '0'); }).join('');
export const fromHex = (hex) => [1, 3, 5].map((i) => LIN[parseInt(hex.slice(i, i + 2), 16)]);
export function oklab([r, g, b]) { const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0514 * b), m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b), s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b); return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s]; }
export function fromOklab([L, a, b]) { const l = (L + 0.3963 * a + 0.2158 * b) ** 3, m = (L - 0.1056 * a - 0.0639 * b) ** 3, s = (L - 0.0895 * a - 1.2914 * b) ** 3; return [4.0767 * l - 3.3077 * m + 0.231 * s, -1.2685 * l + 2.6098 * m - 0.3413 * s, -0.0042 * l - 0.7034 * m + 1.7076 * s]; }

/** Everything the pixels can tell: colors, brow thickness, and small grids of light and dark. hair: 0-255 per chip pixel. */
export function readPixels(chip, hair, P) {
  const { width: W, height: H, data } = chip, at = (x, y) => { const i = (clamp(Math.round(y), 0, H - 1) * W + clamp(Math.round(x), 0, W - 1)) * 4; return data[i + 3] < 128 ? null : [LIN[data[i]], LIN[data[i + 1]], LIN[data[i + 2]]]; }, hairAt = (x, y) => hair[clamp(Math.round(y), 0, H - 1) * W + clamp(Math.round(x), 0, W - 1)] / 255;
  const patch = (x, y, r = 5, step = 2) => { const l = []; for (let dy = -r; dy <= r; dy += step) for (let dx = -r; dx <= r; dx += step) { const c = at(x + dx, y + dy); if (c) l.push(c); } return l; };
  // skin: the whole face from the hairline to the mouth, without eyes, brows and nostrils, sorted from shadow to shine
  const oval = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109].map((i) => P[i]), inside = (x, y) => { let c = false; for (let i = 0, j = oval.length - 1; i < oval.length; j = i++) { const [a, b] = oval[i], [e, f] = oval[j]; if ((b > y) !== (f > y) && x < (e - a) * (y - b) / (f - b) + a) c = !c; } return c; };
  const u = CHIP.unit, skip = [...EYES.map((e) => { const x = [P[e.out], P[e.in], P[e.brow.up[0]], P[e.brow.up[4]]].map((p) => p[0]), y = [...e.brow.up, ...e.low].map((i) => P[i][1]); return [Math.min(...x) - 0.02 * u, Math.min(...y) - 0.02 * u, Math.max(...x) + 0.02 * u, Math.max(...y) + 0.05 * u]; }), [P[129][0], P[4][1] - 0.02 * u, P[358][0], P[2][1] + 0.05 * u]], face = [];
  for (let y = P[10][1] + 0.03 * u; y < P[13][1] - 0.03 * u; y += 4) for (let x = P[234][0] + 0.05 * u; x < P[454][0] - 0.05 * u; x += 4) { if (hairAt(x, y) > 0.25 || !inside(x, y) || skip.some(([a, b, c, d]) => x > a && x < c && y > b && y < d)) continue; const c = at(x, y); if (c) face.push(c); }
  face.sort((a, b) => luma(a) - luma(b)); const pick = (lo, hi) => { const k = face.slice(Math.floor(face.length * lo), Math.max(1, Math.ceil(face.length * hi))); return k.length ? [0, 1, 2].map((i) => mean(k.map((c) => c[i]))) : [0.4, 0.25, 0.18]; }, levels = [0.12, 0.28, 0.44, 0.6, 0.76, 0.92].map((q) => pick(q - 0.07, q + 0.07)), skin = pick(0.35, 0.65), dark = luma(levels[0]) / luma(skin);
  // the whites of the eyes tell how bright and how tinted the light is; irises are read against them
  const whites = [], irises = [], beside = [], pupils = [];
  for (const e of EYES) {
    const own = [];
    const c = P[e.iris], rr = [1, 2, 3, 4].map((k) => Math.hypot(P[e.iris + k][0] - c[0], P[e.iris + k][1] - c[1])), r = mean(rr), rim = [e.out, ...e.top, e.in, ...e.low], cx = mean(rim.map((i) => P[i][0])), cy = mean(rim.map((i) => P[i][1])), lid = (x, up) => { const l = (up ? e.top : e.low).map((i) => P[i]).concat([P[e.out], P[e.in]]).sort((a, b) => a[0] - b[0]); for (let i = 1; i < l.length; i++) if (x <= l[i][0]) { const t = (x - l[i - 1][0]) / (l[i][0] - l[i - 1][0] || 1); return l[i - 1][1] + t * (l[i][1] - l[i - 1][1]); } return cy; };
    const x0 = Math.min(P[e.out][0], P[e.in][0]), x1 = Math.max(P[e.out][0], P[e.in][0]); for (let x = x0 + 2; x <= x1 - 2; x++) { const t = lid(x, true), b = lid(x, false); for (let y = t + 1.2; y <= b - 1; y++) { const q = Math.hypot(x - c[0], y - c[1]), px = at(x, y); if (!px) continue; if (q > r * 1.15) { whites.push(px); own.push(px); } else if (q < r * 0.38) pupils.push(px); else if (q > r * 0.42 && q < r * 0.86 && y > c[1] - r * 0.55) irises.push(px); } }
    // each white next to the skin just below it: the same light falls on both, so the comparison survives shadows, dim rooms and colored bulbs
    own.sort((a, b) => luma(b) - luma(a)); const under = e.under.map((i) => patch(P[i][0], P[i][1], 3, 1)).filter((l) => l.length > 20).map(mid3), cheek = e.cheek.map((i) => patch(P[i][0], P[i][1], 5)).filter((l) => l.length > 20).map(mid3);
    if (own.length > 8 && under.length > 1 && cheek.length > 1) beside.push([mid3(own.slice(Math.floor(own.length * 0.06), Math.ceil(own.length * 0.34))), mid3(under), mid3(cheek)]);
  }
  pupils.sort((a, b) => luma(a) - luma(b)); const pupil = pupils.length > 5 ? mid3(pupils.slice(0, Math.ceil(pupils.length * 0.3))) : null; // the one thing in every face that is truly black: whatever light it shows is haze or a smudged lens
  whites.sort((a, b) => luma(b) - luma(a)); irises.sort((a, b) => luma(a) - luma(b)); const white = whites.length > 12 ? mid3(whites.slice(Math.floor(whites.length * 0.08), Math.ceil(whites.length * 0.4))) : null, iris = irises.length > 12 ? mid3(irises.slice(Math.floor(irises.length * 0.25), Math.ceil(irises.length * 0.8))) : null;
  // hair color: well inside the hair, without the highlights
  const strands = []; for (let y = 4; y < H - 4; y += 3) for (let x = 4; x < W - 4; x += 3) if (hairAt(x, y) > 0.85 && hairAt(x - 4, y) > 0.6 && hairAt(x + 4, y) > 0.6 && hairAt(x, y - 4) > 0.6 && y < CHIP.y + CHIP.unit * 0.9) { const c = at(x, y); if (c) strands.push(c); }
  strands.sort((a, b) => luma(a) - luma(b)); const band = strands.slice(Math.floor(strands.length * 0.25), Math.ceil(strands.length * 0.72)), tone = (l) => (l.length > 14 ? [0, 1, 2].map((k) => mean(l.map((c) => c[k]))) : null), hairColor = band.length > 40 ? tone(band) : null, hairDeep = tone(strands.slice(Math.floor(strands.length * 0.06), Math.ceil(strands.length * 0.3)));
  // brows: how tall the dark band is, and its color
  const ls = Math.log(luma(skin) + 0.004), browRows = [], browPx = []; for (const e of EYES) for (let k = 1; k < 10; k++) { const f = k / 10 * 4, i = Math.min(3, Math.floor(f)), t = f - i, U = [0, 1].map((j) => P[e.brow.up[i]][j] * (1 - t) + P[e.brow.up[i + 1]][j] * t), L = [0, 1].map((j) => P[e.brow.low[i]][j] * (1 - t) + P[e.brow.low[i + 1]][j] * t), h = L[1] - U[1], col = []; for (let y = U[1] - h * 0.7; y <= L[1] + h * 0.55; y += 0.5) { const c = at((U[0] + L[0]) / 2, y); if (c && hairAt((U[0] + L[0]) / 2, y) < 0.6) col.push([ls - Math.log(luma(c) + 0.004), c]); } if (col.length < 10) continue; const peak = Math.max(...col.map((c) => c[0])); if (peak > 0.16) { const on = col.filter((c) => c[0] > Math.max(0.1, peak * 0.5)); browRows.push(on.length * 0.5 / CHIP.unit); browPx.push(...on.filter((c) => c[0] > peak * 0.7).map((c) => c[1])); } else browRows.push(0); }
  const chin = [148, 377, 176, 400, 171, 396, 175, 199, 32, 262, 208, 428, 140, 369].map((i) => patch(P[i][0], P[i][1], 4)).filter((l) => l.length > 8).map(mid3).sort((a, b) => luma(a) - luma(b)), chinColor = chin.length > 5 ? mid3(chin.slice(1, 9)) : null;
  const rise = [-0.12, -0.06, 0, 0.06, 0.12].map((dx) => { const x = P[151][0] + dx * u; for (let y = P[9][1]; y > 2; y--) if (!at(x, y)) return NaN; else if (hairAt(x, y) > 0.5) return (P[9][1] - y) / u; return NaN; }).filter((v) => v === v), forehead = rise.length > 3 ? median(rise) : null; // brows to where the skin ends
  const lips = [0, 17, 37, 267, 84, 314, 39, 269, 181, 405].map((i) => P[i]).map(([x, y], i) => patch(x, y + (i % 2 ? -2 : 2), 2, 1)).filter((l) => l.length > 8).map(mid3);
  const room = []; for (let y = 0; y < H; y += 6) for (let x = 0; x < W; x += 6) { const c = at(x, y); if (c) room.push(Math.cbrt(luma(c))); } room.sort((a, b) => a - b); const scene = [0.1, 0.5, 0.9, 0.98].map((q) => room[Math.floor(q * (room.length - 1))] ?? 0.5); // how bright the whole picture is
  const cut = [-0.3, 0, 0.3].filter((dx) => { const x = CHIP.x + dx * u; for (let y = CHIP.y - 0.4 * u; y > 2; y--) if (!at(x, y)) return hairAt(x, y + 3) > 0.5; return false; }).length > 1; // hair runs into the top edge of the picture
  return { skin, levels, scene, dark, white, beside, pupil, iris, hairColor, hairDeep, cut, hairShare: strands.length, brow: browRows.length ? median(browRows) : 0, browColor: browPx.length > 30 ? mid3(browPx) : null, lips: lips.length ? mid3(lips) : null, chinColor, forehead, grids: readGrids(chip, hair, skin, P) };
}

/** Coarse grids, a few numbers per square: hair cover, light and dark, and how busy each square is. */
function readGrids({ width: W, height: H, data }, hair, skin, P) {
  const G = new Float32Array(W * H), sL = Math.log(luma(skin) + 0.01), sc = oklab(skin); for (let i = 0; i < W * H; i++) G[i] = data[i * 4 + 3] < 128 ? NaN : Math.log(0.2126 * LIN[data[i * 4]] + 0.7152 * LIN[data[i * 4 + 1]] + 0.0722 * LIN[data[i * 4 + 2]] + 0.01) - sL;
  const box = (x0, y0, x1, y1, f, step = 1) => { let s = 0, n = 0; for (let y = Math.max(1, Math.round(y0)); y < Math.min(H - 1, Math.round(y1)); y += step) for (let x = Math.max(1, Math.round(x0)); x < Math.min(W - 1, Math.round(x1)); x += step) { const v = f(y * W + x); if (v === v) { s += v; n++; } } return n ? s / n : NaN; };
  const grid = (cols, rows, x0, y0, cw, ch, f, fill = 0) => { const o = []; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const v = box(x0 + c * cw, y0 + r * ch, x0 + (c + 1) * cw, y0 + (r + 1) * ch, f); o.push(v === v ? v : fill); } return o; };
  const u = CHIP.unit, gx = (i) => Math.min(1, Math.abs(G[i + 1] - G[i - 1])), gy = (i) => Math.min(1, Math.abs(G[i + W] - G[i - W])), lum = (i) => clamp(G[i], -3, 2), tint = (i) => { const c = oklab([LIN[data[i * 4]], LIN[data[i * 4 + 1]], LIN[data[i * 4 + 2]]]); return Math.min(0.4, Math.hypot(c[1] - sc[1], c[2] - sc[2])) * 4; };
  const seen = (i) => (data[i * 4 + 3] < 128 ? NaN : hair[i] / 255), cover = grid(16, 20, 0, 0, W / 16, H / 20, seen, -1);
  for (let c = 0; c < 16; c++) { for (let r = 10; r >= 0; r--) if (cover[r * 16 + c] < 0) cover[r * 16 + c] = cover[(r + 1) * 16 + c]; for (let r = 11; r < 20; r++) if (cover[r * 16 + c] < 0) cover[r * 16 + c] = cover[(r - 1) * 16 + c]; } for (let i = 0; i < 320; i++) if (cover[i] < 0) cover[i] = 0; // the picture ends here: carry on with what was last seen
  const weave = []; for (const s of [1, 2, 4]) { let xx = 0, yy = 0, xy = 0, coh = 0, busy = 0, n = 0; for (let y = 12; y < H - 12; y += 12) for (let x = 12; x < W - 12; x += 12) { xx = yy = xy = 0; let m = 0; for (let dy = -6; dy < 6; dy += 2) for (let dx = -6; dx < 6; dx += 2) { const i = (y + dy) * W + x + dx; if (hair[i] < 200) continue; const a = G[i + s] - G[i - s], b = G[i + s * W] - G[i - s * W]; if (a !== a || b !== b) continue; xx += a * a; yy += b * b; xy += a * b; m++; } if (m < 24) continue; const t = xx + yy + 1e-5; coh += Math.hypot(xx - yy, 2 * xy) / t; busy += Math.sqrt(t / m); n++; } weave.push(n ? coh / n : 0.5, n ? Math.min(1.5, busy / n) : 0); }
  // the lower face, stretched to this face: rows run from the nose down past the chin, columns from jaw edge to jaw edge
  const rim = (list) => (y) => { const l = list.map((i) => P[i]); if (y <= l[0][1]) return l[0][0]; for (let i = 1; i < l.length; i++) if (y <= l[i][1]) { const t = (y - l[i - 1][1]) / (l[i][1] - l[i - 1][1] || 1); return l[i - 1][0] + t * (l[i][0] - l[i - 1][0]); } return l[l.length - 1][0]; }, left = rim([234, 93, 132, 58, 172, 136, 150, 149]), right = rim([454, 323, 361, 288, 397, 365, 379, 378]), y0 = P[2][1], drop = P[152][1] - y0;
  const lower = (f) => { const o = []; for (let r = 0; r < 9; r++) for (let c = 0; c < 10; c++) { let s = 0, n = 0; for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) { const y = y0 + drop * (-0.06 + (r + (j + 0.5) / 5) * 0.155), l = left(y), q = right(y), x = l + (q - l) * (0.02 + 0.96 * (c + (i + 0.5) / 5) / 10), k = Math.round(y) * W + Math.round(x); if (y < 1 || y >= H - 1 || x < 1 || x >= W - 1) continue; const v = f(k); if (v === v) { s += v; n++; } } o.push(n ? s / n : 0); } return o; };
  return { cover, weave, face: [lum, gx, gy, tint].flatMap(lower), eyes: [lum, gx, gy].flatMap((f) => grid(16, 9, CHIP.x - 0.52 * u, CHIP.y - 0.16 * u, 0.065 * u, 0.06 * u, f)), crown: [lum, tint].flatMap((f) => grid(10, 8, CHIP.x - 0.6 * u, CHIP.y - 1.3 * u, 0.12 * u, 0.13 * u, f)) };
}

/** Several looks at one face -> one steady reading: middle values, colors from the straightest looks, depth from the turned ones. */
export function combine(list) {
  const front = list.filter((r) => Math.abs(r.yaw) < 14 && Math.abs(r.pitch) < 20), use = front.length >= 5 ? front : [...list].sort((a, b) => Math.abs(a.yaw) - Math.abs(b.yaw)).slice(0, Math.max(1, Math.ceil(list.length / 3))), side = list.filter((r) => Math.abs(r.yaw) >= 16 && Math.abs(r.yaw) < 48), m = {}; for (const k of Object.keys(list[0].m)) m[k] = median(use.map((r) => r.m[k]));
  if (side.length >= 6) for (const k of ['noseOut', 'noseBridge', 'noseUp', 'chinZ']) m[k] = 0.4 * m[k] + 0.6 * median(side.map((r) => r.m[k]));
  const px = list.filter((r) => r.pixels).map((r) => r.pixels), one = px[Math.floor(px.length / 2)], all = (f) => { const v = px.map(f).filter(Boolean); return v.length ? mid3(v) : null; }, avg = (a) => a[0].map((_, i) => mean(a.map((x) => x[i])));
  const pixels = px.length > 1 ? { ...one, skin: all((p) => p.skin), white: all((p) => p.white), pupil: all((p) => p.pupil), iris: all((p) => p.iris), hairColor: all((p) => p.hairColor), hairDeep: all((p) => p.hairDeep), browColor: all((p) => p.browColor), lips: all((p) => p.lips), beside: px.flatMap((p) => p.beside || []), dark: median(px.map((p) => p.dark)), levels: one.levels.map((_, i) => mid3(px.map((p) => p.levels[i]))), scene: one.scene.map((_, i) => median(px.map((p) => p.scene[i]))), brow: median(px.map((p) => p.brow)), grids: Object.fromEntries(Object.keys(one.grids).map((k) => [k, avg(px.map((p) => p.grids[k]))])) } : one;
  return { m, pixels, yaw: median(use.map((r) => r.yaw)), pitch: median(use.map((r) => r.pitch)), size: median(use.map((r) => r.size)), px: median(use.map((r) => r.px)), looks: list.length, turned: side.length };
}

/* ------------------------------------------------------------------ colors: from the light in the room to the bowler's own */
const SKIN = PALETTES.skin.slice(0, 14), NATURAL_HAIR = PALETTES.hair.slice(0, 16), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const nearest = (c, list) => list.map((h) => [dist(c, oklab(fromHex(h))), h]).sort((a, b) => a[0] - b[0])[0], snap = (c, list, far) => { const [d, h] = nearest(c, list); return d < far ? h : toHex(fromOklab(c)); };
/** Gains that undo part of a dim or tinted room, judged by the whites of the eyes. */
function roomLight({ white, skin }) { if (!white) return [1, 1, 1]; const w = luma(white), g = Math.min(clamp((0.3 / w) ** 0.4, 0.85, 1.4), Math.max(1, 0.62 / luma(skin))); return white.map((v) => clamp((w / v) ** 0.45, 0.82, 1.22) * g); }
const lit = (c, g) => c.map((v, i) => v * g[i]);
const ln = (c) => c.map((v) => Math.log(Math.max(v, 0) + 0.002)), lg = (c) => Math.log(luma(c) + 0.002), less = (a, b) => a.map((v, i) => v - b[i]), three = [0, 1, 2];
/** A very small network: numbers in, numbers out, averaged over a few copies trained separately. */
function think(N, x) {
  N.ready ??= N.nets.map((net) => net.map(([k, data]) => { const raw = atob(data); return Float32Array.from({ length: raw.length }, (_, i) => ((raw.charCodeAt(i) << 24) >> 24) * k); })); x = x.map((v, i) => clamp(((Number.isFinite(v) ? v : 0) - N.mu[i]) / N.sd[i], -4, 4));
  return N.ready.map((net) => net.reduce((a, m, l) => { const n = N.size[l], o = N.size[l + 1]; return Array.from({ length: o }, (_, c) => { let z = m[n * o + c]; for (let i = 0; i < n; i++) z += a[i] * m[i * o + c]; return l < net.length - 1 ? Math.tanh(z) : z; }); }, x));
}
/** Skin compared with everything around it, as logs, so brighter or dimmer light changes nothing. */
function clues(p) {
  const s = p.skin, b = lg(s), lv = p.levels.map(lg), w = p.white || s, ir = p.iris || [0.04, 0.03, 0.02], ls = ln(s), lw = ln(w), S = oklab(s), W = oklab(w), B = p.beside || [];
  let eyes = Array(13).fill(0); if (B.length) { const u = B.map((e) => less(ln(e[0]), ln(e[1]))), c = B.map((e) => less(ln(e[0]), ln(e[2]))), avg = (l) => three.map((k) => mean(l.map((v) => v[k]))), j = B.reduce((m, e, i) => (luma(e[0]) > luma(B[m][0]) ? i : m), 0); eyes = [...avg(u), ...avg(c), ...u[j], mean(less(u[0], u[u.length - 1]).map(Math.abs)), ...less(ln(B[j][1]), ln(B[j][2]))]; }
  return [b, lg(w) - b, lv[5] - b, lv[4] - b, lv[1] - b, lv[0] - b, ...less(ls, lw), ...less(ls, ln(p.lips || [s[0] * 0.8, s[1] * 0.55, s[2] * 0.6])), ls[0] - ls[1], ls[2] - ls[1], lw[0] - lw[1], lw[2] - lw[1], lg(p.hairDeep || [0.03, 0.025, 0.02]) - b, lg(p.browColor || s.map((v) => v * 0.35)) - b, lg(ir) - b, lg(ir) - lg(w),
    ...p.scene, 3 * Math.log(p.scene[3] + 0.05) - b, Math.hypot(S[1], S[2]), Math.hypot(S[1] - W[1], S[2] - W[2]), S[1], S[2], p.white ? 1 : 0, ...eyes, B.length ? 1 : 0];
}
/** Which of the 14 skin tones, and how many tones off that guess tends to be. Colors only, compared with each other: a face in a dim or
 * tinted room is dark next to the wall behind it but not next to its own eye whites. Then all of it again with the pupil taken as true
 * black, because haze and a smudged lens lift every color alike. It never looks at the shape of a face, and it was trained on every tone
 * in every light: reading brightness alone turned pale people brown in the dark. */
export function skinGuess(p) {
  const T = TONE, k = p.pupil ? p.pupil.map((v) => v * 0.92) : [0, 0, 0], off = (c) => c && c.map((v, i) => Math.max(v - k[i], 0.0004)), q = clues({ ...p, skin: off(p.skin), white: off(p.white), iris: off(p.iris), hairDeep: off(p.hairDeep), browColor: off(p.browColor), lips: off(p.lips), levels: p.levels.map(off), beside: (p.beside || []).map((e) => e.map(off)) });
  const out = think(T, [...clues(p), ...q.slice(1, 12), ...q.slice(16, 20), ...q.slice(30, 43), lg(k), lg(k) - lg(p.skin), lg(k) - lg(p.white || p.skin), lg(p.hairDeep || [0.03, 0.025, 0.02]) - lg(k), Math.cbrt(luma(k)), p.pupil ? 1 : 0]), avg = (i) => mean(out.map((o) => o[i])) * 2;
  return { tone: clamp(T.pivot + (avg(0) - T.pivot) * T.stretch, 0, 13), miss: avg(1) };
}
/** Hair and beards. Low color and light = gray or white. */
export function hairTone(color, p, list = PALETTES.hair) {
  if (!color) return null; const c = oklab(lit(color, roomLight(p).map(Math.sqrt))), k = Math.hypot(c[1], c[2]), gray = k < 0.03 && c[0] > 0.48, L = clamp(c[0], 0.17, 0.95);
  if (!gray && L > 0.5 && c[2] > 0.031 && c[2] < 0.055 && Math.abs(c[1]) < c[2]) return snap([L, c[1] * 0.8 + 0.004, Math.max(c[2] * 1.4, 0.06)], list.filter((_, i) => i < 13 || i > 15), 0.045); // blond in a dull room is still blond, not gray
  return snap([L, c[1] * (gray ? 0.4 : 1.08), c[2] * (gray ? 0.4 : 1.08)], list, 0.05);
}
/** Irises: brown, light brown, green or blue first, then which shade. Judged by where the iris sits between the black of the pupil and the
 * eye white, color by color, and against the skin and hair around it. Leans brown when unsure. */
export function eyeTone(p, tone = skinGuess(p).tone) {
  const E = PALETTES.eyes; if (!p.iris || !p.white) return E[2]; const N = EYE, ir = ln(p.iris), w = less(ir, ln(p.white)), s = less(ir, ln(p.skin)), B = p.beside || [], by = B.length ? less(ir, ln(three.map((k) => mean(B.map((e) => e[1][k]))))) : s, hd = p.hairDeep && ln(p.hairDeep), ls = lg(p.skin);
  const k = p.pupil || p.iris.map((v) => v * 0.4), f = p.iris.map((v, i) => clamp((v - k[i]) / Math.max(p.white[i] - k[i], 0.004), 0, 1.5)), m = mean(f) + 0.05;
  const out = think(N, [...w, ...s, ...by, w[0] - w[1], w[2] - w[1], s[0] - s[1], s[2] - s[1], ir[0] - ir[1], ir[2] - ir[1], lg(p.iris), lg(p.white) - ls, hd ? lg(p.hairDeep) - ls : -2, hd ? hd[0] - hd[2] : 0.5, ...oklab(p.iris), ls, ...f.map(Math.sqrt), f[2] - f[0], f[1] - f[0], (f[2] - f[0]) / m, (f[1] - (f[0] + f[2]) / 2) / m, lg(k) - lg(p.white)]);
  const rare = clamp(1.2 - tone * 0.15, 0.06, 1), odds = [0, 1, 2, 3].map( // light eyes are rare with deeper skin, so there the picture has to be clear
    (c) => mean(out.map((z) => { const top = Math.max(...z), e = z.map((v) => Math.exp(v - top)); return e[c] / e.reduce((a, v) => a + v); })) * (c === 0 ? N.lean : c > 1 ? rare : 1)), kind = odds.indexOf(Math.max(...odds));
  const W = luma(p.white), c = oklab(lit(p.iris, p.white.map((v) => clamp((W / v) ** 0.6, 0.75, 1.35)))), gray = Math.hypot(c[1], c[2]) < 0.01;
  return kind === 0 ? (c[0] < 0.25 ? E[1] : E[2]) : kind === 1 ? (c[2] > 0.08 ? E[10] : E[3]) : kind === 2 ? E[5] : gray ? E[9] : c[0] > 0.44 ? E[8] : E[7];
}

/* ------------------------------------------------------------------ small guesses from the coarse grids */
let nets = null; const unpack = () => (nets ??= Object.fromEntries(Object.entries(NETS).map(([id, n]) => { const b = atob(n.w), a = new Int16Array(b.length / 2); for (let i = 0; i < a.length; i++) a[i] = b.charCodeAt(2 * i) | (b.charCodeAt(2 * i + 1) << 8); return [id, { ...n, a }]; })));
const COLS = { cover: 16, face: 10, eyes: 16, crown: 10 }, mirror = (g) => Object.fromEntries(Object.entries(g).map(([k, v]) => { const n = COLS[k]; if (!n) return [k, v]; const o = []; for (let i = 0; i < v.length; i += n) o.push(...[...v.slice(i, i + n)].reverse()); return [k, o]; }));
/** Average light, texture and tint above the lip, on the chin, along the jaw, under the chin and under the lip, against the cheeks. */
function areas(g, skin) {
  const at = (m, r, c) => g.face[m * 90 + r * 10 + c], over = (rows, cols) => [0, 1, 2, 3].map((m) => mean(rows.flatMap((r) => cols.map((c) => at(m, r, c))))), cheeks = over([0, 1], [0, 1, 8, 9]);
  const v = [over([1], [2, 3, 4, 5, 6, 7]), over([4, 5, 6], [3, 4, 5, 6]), over([2, 3, 4, 5], [0, 1, 2, 7, 8, 9]), over([7, 8], [3, 4, 5, 6]), over([4], [4, 5])].flatMap((a) => a.map((v, i) => v - cheeks[i] * 0.5)), pale = [0, 1, 2]; // the last two groups let gray and white beards count: lighter than the skin, but busier and less colorful
  return v.concat(cheeks, Math.log(luma(skin) + 0.01), pale.map((i) => v[4 * i + 3] * (v[4 * i + 1] + v[4 * i + 2]) * 8), pale.map((i) => Math.max(0, v[4 * i]) * v[4 * i + 3] * 4));
}
function guess(id, g) {
  const n = unpack()[id], run = (src) => { const x = n.f.flatMap((k) => [...src[k]]), z = n.b.map((b, c) => { let t = b; const o = c * x.length, s = n.s[c]; for (let i = 0; i < x.length; i++) t += x[i] * n.a[o + i] * s; return t; }); if (z.length === 1) return [1 / (1 + Math.exp(-z[0]))]; const m = Math.max(...z), e = z.map((v) => Math.exp(v - m)), q = e.reduce((a, b) => a + b); return e.map((v) => v / q); };
  const a = run(g), b = run(g.flip), p = a.map((v, i) => (v + b[i]) / 2); return p.length === 1 ? p[0] : Object.fromEntries(n.k.map((k, i) => [k, p[i]]));
}
const top = (o) => Object.entries(o).sort((a, b) => b[1] - a[1])[0];

/** Chances of straight, wavy, curly and coily hair. */
export const hairOdds = (g) => guess('texture', { ...g, flip: mirror(g) });
/** A starting hairstyle from the hair picture: how long, bangs or not, how tall, what texture. The bowler always gets to confirm it. */
function hairGuess(g) {
  const len = guess('length', g), [n, sure] = top(len), bangs = guess('bangs', g) > 0.5, up = guess('tall', g), tx = guess('texture', g), t = tx.k > 0.42 ? 'k' : tx.c + tx.k > 0.5 ? 'c' : tx.w > tx.s ? 'w' : 's', spot = (rows, cols) => mean(rows.flatMap((r) => cols.map((c) => g.cover[r * 16 + c]))), crown = spot([2, 3, 4, 5], [5, 6, 7, 8, 9, 10]), sides = spot([6, 7, 8, 9], [3, 4, 11, 12]), jaw = spot([11, 12, 13], [2, 3, 4, 11, 12, 13]), tilt = spot([3, 4, 5, 6], [4, 5, 6]) - spot([3, 4, 5, 6], [9, 10, 11]); let style;
  const n2 = n === '0' && (crown > 0.45 || sides > 0.3) ? '1' : n; // hair that thick is not a buzz cut, whatever its color
  if (n2 === '0') style = crown < 0.14 ? (sides > 0.12 ? 'horseshoe' : 'bald') : 'buzz';
  else if (n2 === '1') style = t === 'k' ? (up > 0.5 ? (sides > 0.3 ? 'afro' : 'curlytop') : 'coils') : t === 'c' ? (up > 0.5 && sides < 0.3 ? 'curlytop' : 'curly') : bangs ? (t === 'w' ? 'messy' : jaw > 0.1 ? 'pixie' : 'crop') : up > 0.78 && sides < 0.3 ? 'quiff' : up > 0.5 ? (sides < 0.3 ? 'undercut' : 'messy') : t === 'w' ? 'slick' : 'sidepart';
  else if (n2 === '2') style = bangs ? (t === 's' ? 'bobbangs' : t === 'k' ? 'afro' : 'shag') : t === 'k' ? 'locs' : t === 'c' ? 'longcurls' : t === 'w' ? 'lob' : jaw > 0.3 ? 'bob' : 'curtains';
  else style = t === 'k' ? 'longlocs' : t === 'c' ? 'longcurls' : bangs ? 'longbangs' : t === 'w' ? 'wavy' : Math.abs(tilt) > 0.12 ? 'longside' : 'long';
  return { style, sure, flip: tilt > 0.07, bangs, length: Number(n2) };
}
/** Chances of hair above the lip, on the chin and along the jaw, and of any roughness at all. */
export function beardOdds(g, skin) { const a = { areas: areas(g, skin) }; a.flip = a; return { lip: guess('lip', a), chin: guess('chin', a), jaw: guess('jaw', a), rough: guess('stubble', a), m: a.areas }; }
function beardGuess(g, skin, open) {
  const { lip, chin, jaw, rough, m } = beardOdds(g, skin);
  if (open > 0.05 ? (jaw > 0.6 && chin > 0.6) || (jaw > 0.4 && lip > 0.8) : jaw > 0.6 || (jaw > 0.42 && (chin > 0.75 || lip > 0.7))) return lip > 0.35 ? (m[8] < -1.15 || m[12] < -1.35 || (m[8] > -0.3 && jaw > 0.9) ? 'full' : 'short') : 'curtain';
  if (open > 0.08) return rough > 0.75 ? 'stubble' : 'none'; // an open mouth throws shadows that look like whiskers
  if (jaw < 0.4 && chin > 0.6) return lip > 0.35 ? 'circle' : 'goatee';
  // a mustache alone needs a clean chin and jaw to match: with whiskers there too it is a short beard caught badly, and stubble is the kinder miss
  if (rough > 0.6 && jaw < 0.1 && (lip > 0.95 ? chin < 0.4 : lip > 0.8 && chin < 0.18)) return m[0] < -0.75 ? 'chevron' : 'mustache';
  return rough > 0.68 || lip + chin + jaw > 1.3 ? 'stubble' : 'none'; // when in doubt, a clean face
}

/* ------------------------------------------------------------------ the bowler */
const step = (v, lo = -1, hi = 1) => Math.round(clamp(v, lo, hi) * 20) / 20;
/** How far each proportion is from average, in usual spreads, after taking out smile, open mouth, turn and tilt. */
export function fromAverage(m) {
  const z = {}, c = clamp(m.near || 0, 0.1, 0.5), close = ([a, b]) => a * (c - 0.1) + b * (c * c - 0.01);
  for (const [k, [avg, sd, ...b]] of Object.entries(STATS)) z[k] = clamp((m[k] - (b[0] * m.corner + b[1] * m.open + b[2] * m.yaw + b[3] * m.pitch) - avg) / sd - (NEAR[k] ? close(NEAR[k]) : 0), -3, 3); return z;
}
/** The preset that already does most of the job; the sliders make up the rest. */
function preset(table, want, slide) { let best = null, low = Infinity; for (const [id, p] of Object.entries(table)) { let c = 0; for (const k of Object.keys(want)) c += (want[k] - (p[k] || 0)) ** 2 * (slide[k] ? 0.45 : 1); if (c < low) { low = c; best = id; } } return best; }

/**
 * One reading -> { recipe (partial), notes }. notes: { hairSure 0..1, tips: [ids] } where tips are things that would make another photo
 * better: 'back', 'closer', 'straight', 'light', 'shades', 'hat', 'eyes', 'mouth'.
 */
export function toRecipe({ m, pixels: p, yaw, pitch, px }, { age = 0.4, boost = 0.35 } = {}) {
  const z = fromAverage(m), v = {}; for (const [key, row] of Object.entries(MAP)) v[key] = Object.entries(row).reduce((s, [k, g]) => s + g * z[k], 0); v['face.jaw'] *= 0.78;
  const grids = { ...p.grids }; grids.flip = mirror(p.grids); const hair = hairGuess(grids), beard = beardGuess(p.grids, p.skin, m.open), lens = guess('glasses', grids), shades = lens[2] > 0.5, specs = !shades && lens[1] > 0.5, scalp = [4, 5].flatMap((r) => [3, 4, 5, 6].map((c) => [p.grids.crown[r * 10 + c], p.grids.crown[80 + r * 10 + c]])), bare = scalp.filter(([l, t]) => l > -0.9 && l < 0.75 && t < 0.26).length >= 6, hat = guess('hat', grids) > 0.6 || (['bald', 'horseshoe'].includes(hair.style) && !bare), bearded = ['short', 'full', 'circle', 'goatee', 'curtain'].includes(beard);
  if (hat && !hair.length) { hair.style = 'sidepart'; hair.length = 1; } // hair under a hat: start from something ordinary and ask
  if (bearded) for (const k of ['face.jaw', 'face.chin', 'face.cheeks']) v[k] *= 0.35; if (shades) for (const k of Object.keys(v)) if (/^eyes|^brows/.test(k)) v[k] = 0; // hidden parts stay average
  if (p.forehead && !hair.bangs && !hat && hair.length) v['face.forehead'] = 0.5 * v['face.forehead'] + 0.42 * clamp((p.forehead - 0.42) / 0.075, -2.5, 2.5);
  const shut = z.eyeOpen < -2.2; if (shut) { v['eyes.size'] -= (MAP['eyes.size'].eyeOpen || 0) * z.eyeOpen; z.eyeOpen = 0; } v['brows.angle'] = clamp(v['brows.angle'], -0.6, 0.3); v['brows.height'] = Math.max(v['brows.height'], -0.55);
  // face, nose and lips: pick the preset nearest the numbers, then slide the difference
  const face = { width: v['face.width'], length: v['face.length'], jaw: v['face.jaw'], chin: v['face.chin'], cheeks: v['face.cheeks'], bones: v['face.bones'], forehead: 0.35 * v['face.forehead'], chin_w: bearded ? 0 : 0.42 * z.chinW, square: bearded ? 0 : 0.2 * z.jaw + 0.15 * z.chinW }, shape = preset(FACE_SHAPES, face, { width: 1, length: 1, jaw: 1, chin: 1, cheeks: 1, bones: 1 }), fs = FACE_SHAPES[shape], rest = (k) => step(face[k] - (fs[k] || 0));
  const nose = { size: v['nose.size'], w: v['nose.width'], l: v['nose.length'], tip: 0.42 * z.noseTip, up: 0.4 * z.noseUp, bridge: 0.32 * z.noseBridge, out: 0.32 * z.noseOut }, ns = preset(NOSES, nose, { size: 1, w: 1, l: 1 }), np = NOSES[ns], lips = z.lipTop < -0.9 && z.lipLow < -0.9 ? 'thin' : z.lipTop > 0.9 && z.lipLow > 0.9 ? 'full' : z.lipLow - z.lipTop > 1.5 ? 'lower' : 'natural';
  const eyes = shades ? 'almond' : z.eyeOpen > 1 && z.eyeW > 0.6 ? 'big' : z.eyeOpen > 1.1 ? 'round' : z.eyeOpen < -1.5 ? 'narrow' : z.eyeTilt > 1.1 ? 'upturned' : z.eyeTilt < -1.1 ? 'downturned' : z.eyeOpen < -0.8 ? 'hooded' : z.eyeW < -1.6 ? 'button' : 'almond';
  // brows: thickness from the pixels, shape from arch and slope
  const r = p.brow > 0.004 && !shades ? clamp(p.brow / 0.052, 0.45, 2) : 1, style = r > 1.36 ? 'thick' : r < 0.7 ? 'thin' : z.browTilt < -1.4 ? 'sloped' : z.browArch > 1 ? (z.browTilt > 1.6 && m.corner < 0.02 ? 'angled' : 'arched') : z.browArch < -0.9 ? 'straight' : 'soft', thick = Math.log(r / (style === 'thick' ? 1.6 : style === 'thin' ? 0.6 : 1)) / 0.42;
  const L = (c) => (c ? oklab(c)[0] : 1), crop = ['buzz', 'coils', 'horseshoe'].includes(hair.style), strand = crop ? (L(p.hairDeep) < 0.62 && L(p.browColor) < L(p.hairDeep) ? p.browColor : p.hairDeep) : p.hairColor; // close-cropped hair shows scalp: trust its dark part, or the brows
  const color = hat || hair.style === 'bald' ? null : hairTone(strand, p), dyed = color && nearest(oklab(fromHex(color)), PALETTES.hair)[1] && PALETTES.hair.indexOf(nearest(oklab(fromHex(color)), PALETTES.hair)[1]) >= 16, browL = p.browColor && oklab(p.browColor)[0], hairL = color ? oklab(fromHex(color))[0] : 0, brow = p.browColor && (dyed || hairL - browL > 0.17) ? hairTone(p.browColor, p, NATURAL_HAIR) : null;
  const chin = !['none', 'stubble', 'mustache', 'chevron'].includes(beard) && p.chinColor && oklab(p.chinColor), top = color ? oklab(fromHex(color)) : null, whiskers = chin && (Math.hypot(chin[1], chin[2]) < 0.045 || !top || Math.hypot(chin[1] - top[1], chin[2] - top[2]) < 0.045) ? hairTone(p.chinColor, p, NATURAL_HAIR) : null; // a gray beard under dark hair counts; a tongue does not
  const ls = oklab(p.skin), ll = p.lips && oklab(p.lips), made = ll && (ll[1] - ls[1] > 0.075 || (ll[1] - ls[1] > 0.045 && ls[0] - ll[0] > 0.17));
  const skin = skinGuess(shades ? { ...p, white: null, beside: [], iris: null, pupil: null } : p), recipe = {
    skin: { tone: SKIN[Math.round(skin.tone)] }, face: { shape, age, boost, width: rest('width'), length: rest('length'), jaw: rest('jaw'), chin: rest('chin'), cheeks: rest('cheeks'), bones: rest('bones'), forehead: step(v['face.forehead']) },
    eyes: { shape: eyes, color: shades ? PALETTES.eyes[2] : eyeTone(p, skin.tone), size: step(v['eyes.size'] - (eyes === 'big' ? 0.4 : eyes === 'button' ? -0.6 : 0)), spacing: step(v['eyes.spacing']), height: step(v['eyes.height']), tilt: step(v['eyes.tilt'] - ((EYE_SHAPES[eyes].tilt ?? 2) - 3) / 9) },
    brows: { style, thickness: step(thick), height: step(v['brows.height']), spacing: step(v['brows.spacing']), angle: step(v['brows.angle'] - (style === 'angled' ? 0.5 : style === 'sloped' ? -0.8 : 0)), color: brow },
    nose: { style: ns, size: step(nose.size - (np.size || 0)), width: step(nose.w - (np.w || 0)), length: step(nose.l - (np.l || 0)), height: step(v['nose.height']) },
    mouth: { style: 'smile', lips, width: step(v['mouth.width']), height: step(v['mouth.height']), fullness: step(v['mouth.fullness'] - 0.7 * (LIPS[lips].lips || 0)), lip: made ? snap([ll[0], ll[1], ll[2]], PALETTES.lips, 0.06) : null },
    hair: { style: hair.style, flip: hair.flip, lineHeight: hair.bangs || !hair.length ? 0 : step(0.6 * v['face.forehead']), ...(color ? { color } : {}) }, facialHair: { style: beard, ...(whiskers ? { color: whiskers } : {}) },
    glasses: specs ? { style: p.grids.eyes.slice(48, 96).reduce((s, x) => s + x, 0) / 48 < -0.62 ? 'square' : 'wire' } : { style: 'none' },
  };
  const w = p.white ? luma(p.white) : 0.1, tips = []; if (p.cut) tips.push('back'); else if (px < 95) tips.push('closer'); if (Math.abs(yaw) > 20 || Math.abs(pitch) > 22) tips.push('straight'); if (luma(p.skin) < 0.045 || (luma(p.skin) < 0.09 && w < 0.03) || p.dark < 0.12) tips.push('light'); if (shades) tips.push('shades'); if (hat) tips.push('hat'); if (!shades && shut) tips.push('eyes'); if (m.open > 0.09) tips.push('mouth');
  return { recipe, notes: { hairSure: hair.sure, skinSure: skin.miss < 0.95, tips } };
}
