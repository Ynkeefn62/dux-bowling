/*
 * forms.js: the seven forms of bowling, as numbers a game can use. Inches, pounds, seconds.
 *
 * Pin outlines, spots and ball sizes match scripts/graphics/bsg_kit.py and app/lib/games.ts, which cite the governing bodies.
 * No 3D and no browser here: the physics, the score sheet, the 3D alley and the server all read this file.
 *
 * Lane axes: x to the bowler's right, y up, z back toward the bowler. The head pin stands at x 0, z 0; the pit is at negative z.
 */
const cap = (top, r) => [0, 35, 65, 85, 90].map((a) => [top - r + r * SIN[a], 2 * r * COS[a]]);
const SIN = { 0: 0, 35: 0.573576, 65: 0.906308, 85: 0.996195, 90: 1 }, COS = { 0: 1, 35: 0.819152, 65: 0.422618, 85: 0.087156, 90: 0 };

/** Pin outlines: [height above the base, diameter]. */
const TEN = [[0, 2.031], [0.75, 2.828], [2.25, 3.906], [3.375, 4.51], [4.5, 4.766], [5.875, 4.563], [7.25, 3.703], [8.625, 2.472], [9.375, 1.965], [10, 1.797], [10.875, 1.87], [11.75, 2.094], [12.625, 2.406], ...cap(15, 1.273)];
const remap = (h, d, base) => TEN.map(([y, w], i) => [h(y), base && i === 0 ? base : base && i === 1 ? (w * d + base) / 2 + 0.15 : w * d]);
const DUCK = remap((y) => (y * 9.5) / 15, 4.125 / 4.766, 1.375);
const FIVE = [[0, 1.625], [1, 2.844], [2, 4], [3, 4.188], [4, 4.063], [5, 3.625], [6, 2.969], [7, 2.188], [8.5, 1.5], [10, 1.781], ...cap(12.5, 1.031)];
const CANDLE = [0, 1.5, 3.5, 5.5, 7.875, 10.25, 12.25, 14.25, 15.75].map((y) => [y, 1.75 + 1.187 * (1 - ((y - 7.875) / 7.875) ** 2)]);
const NINE = remap((y) => (y <= 4.5 ? (y / 4.5) * 3.54 : 3.54 + ((y - 4.5) / 10.5) * 12.21), 4.33 / 4.766);

const ROW = 10.3923; // 12 in * sqrt(3) / 2
const TRIANGLE = []; for (let r = 0; r < 4; r++) for (let c = 0; c <= r; c++) TRIANGLE.push([c * 12 - r * 6, -r * ROW]);
const VEE = [[-18, -31.177], [-9, -15.588], [0, 0], [9, -15.588], [18, -31.177]];
const DIAMOND = [[0, 0], [-9.8425, -9.8425], [9.8425, -9.8425], [-19.685, -19.685], [0, -19.685], [19.685, -19.685], [-9.8425, -29.5275], [9.8425, -29.5275], [0, -39.37]];

/** Shared lane, from the USBC and C5PBA lane specs. */
export const LANE = { half: 20.75, gutter: 9.25, gutterDepth: 3.4, kick: 30.0625, headFt: 60, deckBack: 34.1875, pitch: 66 };
export const MPH = 17.6; // inches a second in one mile an hour

/*
 * Each form. ball: r radius, lb weight, hook how much side turn bends it (1 = about 16 in). speed: mph from a gentle roll to a hard one.
 * pin: lb weight, cg height, bounce (restitution) and slide (friction). band: [height, half height, radius].
 */
export const FORMS = {
  tenpin: { name: 'Tenpin', spots: TRIANGLE, pin: { outline: TEN, lb: 3.5, cg: 5.78, bounce: 0.62, slide: 0.2, stripes: [9.05, 9.75] }, ball: { r: 4.25, lb: 15, kind: 'tenpin', hook: 1 }, speed: [10, 21], balls: 2, full: 10 },
  duckpin: { name: 'Duckpin', spots: TRIANGLE, pin: { outline: DUCK, lb: 1.5, cg: 3.7, bounce: 0.6, slide: 0.22 }, ball: { r: 2.5, lb: 3.7, kind: 'duckpin', hook: 0.55 }, speed: [12, 24], balls: 3, full: 10 },
  rbduck: { name: 'Rubber band duckpin', short: 'Rubber band', spots: TRIANGLE, pin: { outline: DUCK, lb: 1.85, cg: 3.6, bounce: 0.6, slide: 0.22, band: [2.85, 0.45, 2.5], bandBounce: 0.86 }, ball: { r: 2.5, lb: 3.7, kind: 'duckpin', hook: 0.55 }, speed: [12, 24], balls: 2, full: 10 },
  candlepin: { name: 'Candlepin', spots: TRIANGLE, pin: { outline: CANDLE, lb: 2.45, cg: 7.875, bounce: 0.55, slide: 0.24, flat: true }, ball: { r: 2.25, lb: 2.44, kind: 'candlepin', hook: 0.4 }, speed: [13, 26], balls: 3, full: 10, wood: true },
  fivepin: { name: 'Five-pin', spots: VEE, values: [2, 3, 5, 3, 2], pin: { outline: FIVE, lb: 2.47, cg: 4.62, bounce: 0.6, slide: 0.22, band: [3, 0.5, 2.5], bandBounce: 0.82 }, ball: { r: 2.5, lb: 3.6, kind: 'fivepin', hook: 0.55 }, speed: [12, 24], balls: 3, full: 15 },
  ninepin: { name: 'Nine-pin', spots: DIAMOND, king: 4, pin: { outline: NINE, lb: 3.65, cg: 6.3, bounce: 0.6, slide: 0.2 }, ball: { r: 3.15, lb: 6.3, kind: 'ninepin', hook: 0.6 }, speed: [12, 24], balls: 1, full: 9, deckBack: 49.2 },
  texas9: { name: 'Texas nine-pin', short: 'Texas 9-pin', spots: DIAMOND, king: 4, redKing: true, pin: { outline: TEN, lb: 3.5, cg: 5.78, bounce: 0.62, slide: 0.2 }, ball: { r: 4.25, lb: 15, kind: 'tenpin', hook: 1 }, speed: [10, 21], balls: 2, full: 9, deckBack: 49.2 },
};
Object.setPrototypeOf(FORMS, null); // so a made-up name like "constructor" is simply not a form
export const FORM_KEYS = Object.keys(FORMS);
for (const k of FORM_KEYS) {
  const f = FORMS[k];
  f.key = k; f.short ||= f.name; f.n = f.spots.length; f.all = (1 << f.n) - 1; f.deckBack ||= LANE.deckBack;
  f.pin.h = f.pin.outline[f.pin.outline.length - 1][0]; f.pin.r = Math.max(...f.pin.outline.map((p) => p[1])) / 2;
}

/* ------------------------------------------------------------------ pins as bits: pin i is bit i */
export const has = (mask, i) => (mask >> i) & 1;
export const count = (mask) => { let n = 0; for (let m = mask; m; m &= m - 1) n++; return n; };
export const list = (mask) => { const out = []; for (let i = 0; mask >> i; i++) if (has(mask, i)) out.push(i); return out; };
export const maskOf = (pins) => pins.reduce((m, i) => m | (1 << i), 0);
/** What a set of fallen pins is worth. Every pin is 1, except in five-pin. */
export const worth = (form, mask) => { const v = FORMS[form].values; return v ? list(mask).reduce((s, i) => s + v[i], 0) : count(mask); };
/** Pin names as bowlers say them: 1 to 10, or L2 L3 5 R3 R2 in five-pin. */
export const pinName = (form, i) => (form === 'fivepin' ? ['L2', 'L3', '5', 'R3', 'R2'][i] : FORMS[form].king === i ? 'K' : String(i + 1));

/* ------------------------------------------------------------------ leaves */
const T = (...pins) => maskOf(pins.map((n) => n - 1)), TRI_LEAVES = [
  ['The 7-10 split', [7, 10]], ['Big four', [4, 6, 7, 10]], ['Big five', [2, 4, 6, 7, 10], [3, 4, 6, 7, 10]], ['Greek church', [4, 6, 7, 8, 10], [4, 6, 7, 9, 10]], ['Spread eagle', [2, 3, 4, 6, 7, 10]], ['The Lily', [5, 7, 10]],
  ['Christmas tree', [2, 7, 10], [3, 7, 10]], ['Cincinnati', [7, 9], [8, 10]], ['Dime store', [5, 7], [5, 10]], ['Baby split', [2, 7], [3, 10]], ['Sleeper', [2, 8], [3, 9]], ['Bucket', [2, 4, 5, 8], [3, 5, 6, 9]],
  ['Picket fence', [1, 2, 4, 7], [1, 3, 6, 10]], ['Washout', [1, 2, 10], [1, 2, 4, 10], [1, 3, 7], [1, 3, 6, 7]],
].flatMap(([name, ...sets]) => sets.map((pins) => [name, T(...pins)]));
export const leafName = (form, mask) => (FORMS[form].spots === TRIANGLE ? TRI_LEAVES.find((l) => l[1] === mask)?.[0] : FORMS[form].king !== undefined && mask === 1 << 4 ? 'Just the king' : null) || null;
/** A split: the head pin is down and two standing pins have a gap between them with nothing in it. */
export function isSplit(form, mask) {
  const s = FORMS[form].spots; if (s !== TRIANGLE || has(mask, 0) || count(mask) < 2) return false;
  const up = list(mask).sort((a, b) => s[a][0] - s[b][0]);
  for (let i = 1; i < up.length; i++) if (s[up[i]][0] - s[up[i - 1]][0] > 11) return true;
  return false;
}
/** Racks offered in Practice and S.P.A.R.E., easiest first. */
export const RACKS = {
  tri: [['Head pin', T(1)], ['Corner pin', T(10)], ['Other corner', T(7)], ['Front three', T(1, 2, 3)], ['Front five', T(1, 2, 3, 4, 5)], ['Bucket', T(2, 4, 5, 8)], ['Picket fence', T(1, 2, 4, 7)], ['Sleeper', T(2, 8)], ['Baby split', T(3, 10)], ['Christmas tree', T(3, 7, 10)], ['The Lily', T(5, 7, 10)], ['Big four', T(4, 6, 7, 10)], ['The 7-10 split', T(7, 10)], ['Full rack', 1023]],
  vee: [['Head pin', 4], ['Right side', 24], ['Left side', 3], ['Head and three', 12], ['Corners', 17], ['The threes', 10], ['All but the head', 27], ['Full rack', 31]],
  dia: [['Front pin', 1], ['King', 16], ['Front three', 7], ['Right side', 164], ['Left side', 74], ['Corners', 40], ['Back three', 448], ['Ring around the king', 495], ['Full rack', 511]],
};
export const racksFor = (form) => RACKS[FORMS[form].spots === TRIANGLE ? 'tri' : FORMS[form].spots === VEE ? 'vee' : 'dia'];
