/*
 * registry.js — every option, slider and rule for a Dux bowler. Pure data and logic: no three.js, no DOM, so it also runs
 * in Node, a Supabase edge function or a Next.js route handler.
 *
 * REGISTRY is the single source of truth: it drives defaults, validation, the JSON schema, migration and the creator UI.
 * Add a part by adding it to its table; the rest follows.
 */
export const RECIPE_VERSION = 2;

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const opts = (table) => Object.entries(table).map(([id, v]) => [id, v.label]);

/* ------------------------------------------------------------------ colors */
export const PALETTES = {
  skin: ['#fbe4d5', '#f6d3bb', '#eec1a0', '#e3ad86', '#d69b72', '#c68760', '#b3744f', '#9f6341', '#8a5236', '#74422b', '#5f3423', '#4b281b', '#391e15', '#2a1610',
    '#86d1c6', '#f2a35c', '#b49fe0', '#a2cf6e', '#83b4ef', '#f094b4', '#b3bac5'],
  hair: ['#15100e', '#2b1d16', '#45301f', '#634429', '#86603c', '#a97c4b', '#caa063', '#e3c587', '#f0e3c0', '#6d2d1b', '#963d1f', '#bd5a28', '#d98545', '#8b8b89', '#c9c9c7', '#f2f1ee',
    '#2f6fd6', '#e0589b', '#1fa394', '#7b4fd1', '#4fae57', '#e4422f'],
  eyes: ['#1f130d', '#3a2316', '#5a3822', '#7d5630', '#8a7733', '#5a7f42', '#2f7d70', '#3c74b8', '#6fa3d8', '#77858f', '#b47c2b', '#7a58b2'],
  fabric: ['#1b2a4e', '#1d5fa3', '#57a8e4', '#149a8c', '#23804f', '#93bd3a', '#f3c63f', '#ff7a2f', '#d8372c', '#7c1d2a', '#e5669f', '#6a3da0',
    '#17181b', '#3a3e47', '#969ca5', '#f5f3ee', '#eee3cc', '#c5a272', '#69482f', '#39598b'],
  lips: ['#c8606c', '#b52a32', '#7d2143', '#e07459', '#bf8570', '#5d2b4b', '#dc7c9d', '#2a1f22'],
  liner: ['#17110f', '#3a291f', '#1f3b73', '#1d6b5c', '#5b2a7a'],
  shadow: ['#c78a74', '#ad769d', '#8497c8', '#74b094', '#d6a154', '#e288a0', '#757575'],
  frames: ['#17181b', '#573722', '#8c5b2c', '#cda444', '#b7bcc5', '#d8372c', '#1d5fa3', '#f5f3ee', '#e5669f', '#149a8c'],
  metal: ['#dcb455', '#c6cad1', '#b87333', '#17181b', '#e5669f', '#3c74b8'],
  aid: ['#c9b29b', '#8a8f98', '#26272a', '#3c74b8', '#d8372c', '#e5669f', '#149a8c'],
  ball: ['#ff7a2f', '#6a2fa0', '#1d5fa3', '#d8372c', '#149a8c', '#17181b', '#23804f', '#e5669f', '#f3c63f', '#f5f3ee', '#7c1d2a', '#57a8e4'],
};

/* ------------------------------------------------------------------ face tables: offsets from an average face (±1 = strong) */
export const FACE_SHAPES = {
  oval: { label: 'Oval' },
  round: { label: 'Round', width: 0.45, length: -0.55, cheeks: 0.55, jaw: 0.25, square: -0.3, chin: -0.35, chin_w: 0.2 },
  square: { label: 'Square', width: 0.25, jaw: 0.8, square: 0.9, chin: 0.15, chin_w: 0.7, cheeks: -0.1 },
  heart: { label: 'Heart', forehead: 0.7, bones: 0.4, jaw: -0.75, chin: 0.1, chin_w: -0.8, cheeks: 0.1 },
  diamond: { label: 'Diamond', forehead: -0.6, bones: 1, jaw: -0.45, chin_w: -0.7, cheeks: -0.35 },
  long: { label: 'Long', width: -0.45, length: 0.9, chin: 0.35, cheeks: -0.2 },
  pear: { label: 'Pear', forehead: -0.6, jaw: 0.95, cheeks: 0.8, square: -0.1, chin: -0.1, chin_w: 0.6 },
  slim: { label: 'Slim', width: -0.65, cheeks: -0.9, bones: 0.55, jaw: -0.4, length: 0.3 },
  full: { label: 'Full', width: 0.85, cheeks: 1, jaw: 0.6, double_chin: 0.55, chin: -0.3, chin_w: 0.3 },
  rugged: { label: 'Rugged', width: 0.2, jaw: 0.75, square: 0.7, ridge: 0.9, chin: 0.75, chin_w: 0.6, bones: 0.4, cheeks: -0.45 },
};
/** Eye opening in head units: w width, t height above the corner line, b below it, in/out corner heights, tilt in degrees. */
export const EYE_SHAPES = {
  almond: { label: 'Almond', w: 0.182, t: 0.058, b: 0.035, in: -0.006, out: 0.004, peak: 0.45, round: 0.82, tilt: 3 },
  round: { label: 'Round', w: 0.174, t: 0.07, b: 0.046, peak: 0.5, round: 0.68, tilt: 1 },
  big: { label: 'Big', w: 0.2, t: 0.077, b: 0.047, peak: 0.47, round: 0.72, tilt: 2, scale: 1.09 },
  monolid: { label: 'Monolid', w: 0.188, t: 0.049, b: 0.031, in: -0.008, peak: 0.52, round: 0.75, flat: 0.55, tilt: 5, crease: 0 },
  hooded: { label: 'Hooded', w: 0.184, t: 0.045, b: 0.035, out: -0.006, peak: 0.42, round: 0.7, flat: 0.9, tilt: 0, crease: 0.35, deep: 0.35 },
  downturned: { label: 'Downturned', w: 0.184, t: 0.057, b: 0.034, in: 0.004, out: -0.017, peak: 0.4, tilt: -4 },
  upturned: { label: 'Upturned', w: 0.186, t: 0.054, b: 0.034, in: -0.008, out: 0.015, peak: 0.6, tilt: 6 },
  narrow: { label: 'Narrow', w: 0.19, t: 0.037, b: 0.024, peak: 0.48, round: 0.85, tilt: 3, crease: 0.6 },
  deepset: { label: 'Deep-set', w: 0.174, t: 0.05, b: 0.034, peak: 0.45, tilt: 1, crease: 1, deep: 1.2 },
  sleepy: { label: 'Sleepy', w: 0.186, t: 0.036, b: 0.039, peak: 0.5, round: 0.6, flat: 1, tilt: -1, crease: 1 },
  smiling: { label: 'Smiling', w: 0.184, t: 0.056, b: 0.013, peak: 0.5, tilt: 2, crease: 0.7 },
  button: { label: 'Small', w: 0.138, t: 0.05, b: 0.036, peak: 0.5, round: 0.66, tilt: 0, scale: 0.84, iris: 0.6, crease: 0.4 },
};
export const BROWS = {
  soft: { label: 'Soft', arch: 1, th: [1, 0.72] },
  straight: { label: 'Straight', arch: 0.2, th: [1.02, 0.85], tilt: 0.1 },
  arched: { label: 'Arched', arch: 2, th: [0.92, 0.5], peak: 0.66 },
  rounded: { label: 'Rounded', arch: 1.9, th: [0.82, 0.62], peak: 0.5 },
  thick: { label: 'Thick', arch: 0.85, th: [1.75, 1.3] },
  thin: { label: 'Thin', arch: 1.5, th: [0.5, 0.36] },
  angled: { label: 'Angled', arch: 1.7, th: [1.15, 0.6], peak: 0.72, tilt: 0.55, sharp: true },
  bushy: { label: 'Bushy', arch: 0.7, th: [1.65, 1.45], rough: 1 },
  sloped: { label: 'Sloped', arch: 0.7, th: [1.05, 0.7], tilt: -0.85 },
  short: { label: 'Short', arch: 0.7, th: [1.3, 0.9], len: -2 },
  uni: { label: 'Unibrow', arch: 0.6, th: [1.45, 1], uni: true, rough: 0.6 },
  none: { label: 'None', th: null },
};
export const NOSES = {
  soft: { label: 'Soft' },
  button: { label: 'Button', size: -0.35, w: -0.6, l: -0.6, tip: 0.35, out: 0.15, up: 0.8, bridge: -0.5 },
  straight: { label: 'Straight', bridge: 0.8, l: 0.2, tip: -0.25 },
  wide: { label: 'Wide', w: 1.05, bridge_w: 0.5, bridge: -0.5, tip: 0.45 },
  narrow: { label: 'Narrow', w: -0.85, bridge_w: -0.8, bridge: 0.6, tip: -0.5 },
  roman: { label: 'Roman', hump: 1, bridge: 0.95, l: 0.4 },
  hooked: { label: 'Hooked', hump: 0.85, l: 0.75, up: -1.1, bridge: 0.6, tip: -0.1 },
  bulb: { label: 'Round', tip: 1.15, size: 0.2, w: 0.4 },
  snub: { label: 'Upturned', up: 1.4, l: -0.5, tip: 0.15, w: -0.35 },
  long: { label: 'Long', l: 1.15, out: 0.3, bridge: 0.3 },
  pointed: { label: 'Pointed', tip: -0.95, out: 1, w: -0.5 },
  flat: { label: 'Flat', bridge: -1.1, out: -0.85, w: 0.55, tip: 0.1 },
  big: { label: 'Big', size: 1.15, w: 0.5, l: 0.5, bridge: 0.5 },
};
export const EARS = {
  round: { label: 'Regular' }, lobes: { label: 'Long lobes', lobe: 2.2, h: 1.08 }, attached: { label: 'Small lobes', lobe: 0, h: 0.95 },
  stickout: { label: 'Stick-out', out: 30, w: 1.06 }, flat: { label: 'Close-set', out: -16 }, pointed: { label: 'Pointed', tip: 1 },
};
export const LIPS = {
  natural: { label: 'Natural' }, thin: { label: 'Thin', lips: -1.25, bow: 0.5 }, full: { label: 'Full', lips: 1.45, bow: 1.1 },
  bow: { label: 'Bow', bow: 2.4, lips: 0.45 }, lower: { label: 'Full lower', lip_top: -1.1, lips: 0.8 }, heart: { label: 'Heart', bow: 2.1, lips: 1.2, w: -0.7 },
};
/** Resting mouths. smile: corners, open: 0..1, teeth 1 = upper row, 2 = fills the opening. */
export const MOUTHS = {
  smile: { label: 'Smile', m: { smile: 0.7 } }, grin: { label: 'Grin', m: { smile: 1, open: 0.36, teeth: 2, w: 1.18, rise: 0.34 } }, bigsmile: { label: 'Big smile', m: { smile: 1, open: 0.56, teeth: 1, w: 1.14 } },
  calm: { label: 'Calm', m: { smile: 0.16 } }, smirk: { label: 'Smirk', m: { smile: 0.42, skew: 1.1 } }, serious: { label: 'Serious', m: { smile: -0.3, w: 0.96 } },
  pout: { label: 'Pout', m: { smile: -0.05, w: 0.78 } }, tongue: { label: 'Tongue out', m: { smile: 0.8, tongue: true } },
};
export const HAIRLINES = {
  natural: { label: 'Natural' }, high: { label: 'High', up: 7 }, low: { label: 'Low', up: -6 }, receding: { label: 'Receding', corner: 20, up: 4 },
  widow: { label: "Widow's peak", peak: 7, corner: 6 }, rounded: { label: 'Rounded', round: 8, up: 2 },
};

/* ------------------------------------------------------------------ hair. Lengths and thicknesses in head units, angles in degrees. */
const taper = (lo, hi, a, b) => (t, y, p) => t * (lo + (hi - lo) * smooth(a, b, p));
const topOnly = (line, soft = 5) => (t, y, p) => { const L = line(Math.abs(y)); return p > L + soft ? -0.014 : t * smooth(L + soft, L - 2, p) - 0.004 * smooth(L, L + soft, p); };
const front = (n, w, y0, y1, f) => Array.from({ length: n }, (_, i) => f(y0 + (y1 - y0) * i / (n - 1), i / (n - 1), i));
export const HAIR_GROUPS = [['short', 'Short'], ['medium', 'Medium'], ['long', 'Long'], ['curly', 'Curls & coils'], ['up', 'Tied up'], ['thin', 'Thinning']];
export const HAIR = {
  bald: { label: 'Bald', group: 'thin', none: true },
  buzz: { label: 'Buzz cut', group: 'short', vol: { base: 0.0085 }, depth: 0.05, clumps: 60, bump: 2.6, tips: 0, edge: 0.012, gloss: 0.1 },
  crew: { label: 'Crew cut', group: 'short', vol: { base: 0.026, lobes: [[0, 62, 34, 0.034], [180, 82, 46, 0.012]] }, pole: [180, 66], clumps: 34, depth: 0.24, tips: 0.5, shape: taper(0.55, 1, 12, 46) },
  fade: { label: 'High top fade', group: 'short', vol: { base: 0.085, lobes: [[0, 66, 30, 0.03]] }, pole: [180, 60], clumps: 30, depth: 0.3, tips: 0.3, shape: taper(0.07, 1, 34, 56) },
  sidepart: { label: 'Side part', group: 'short', vol: { base: 0.034, lobes: [[-12, 52, 30, 0.062], [-46, 44, 28, 0.026]] }, pole: [-128, 2], part: 0.52, clumps: 30, depth: 0.32, tips: 0.8, gloss: 0.7, shape: taper(0.62, 1, 8, 42) },
  slick: { label: 'Slicked back', group: 'short', vol: { base: 0.036, lobes: [[0, 58, 30, 0.026]] }, pole: [180, -14], clumps: 36, depth: 0.32, gloss: 1, shape: taper(0.7, 1, 8, 40) },
  pompadour: { label: 'Pompadour', group: 'short', vol: { base: 0.03, lobes: [[0, 50, 25, 0.15], [0, 76, 32, 0.055]] }, pole: [180, 4], clumps: 28, depth: 0.32, gloss: 0.9, shape: taper(0.5, 1, 14, 44) },
  quiff: { label: 'Quiff', group: 'short', vol: { base: 0.03, lobes: [[-10, 50, 24, 0.09], [0, 74, 30, 0.04]] }, pole: [168, 10], clumps: 26, depth: 0.34, shape: taper(0.4, 1, 16, 44),
    extras: [['locks', { rows: front(6, 1, -30, 26, (y, t, i) => [y, 43 + 4 * Math.sin(t * 3.1), 18 - 6 * t, 34, 0.055 + 0.02 * Math.sin(i * 2.1), 0.05, 0.026, 0.07]) }]] },
  crop: { label: 'Textured crop', group: 'short', vol: { base: 0.036, lobes: [[0, 66, 36, 0.03]] }, pole: [180, 58], fringe: [29, 40], clumps: 24, depth: 0.36, tips: 2.4, uneven: 0.24, shape: taper(0.42, 1, 14, 46) },
  messy: { label: 'Messy', group: 'short', vol: { base: 0.05, lobes: [[0, 68, 40, 0.03]] }, pole: [160, 66], clumps: 19, depth: 0.42, tips: 2.6, uneven: 0.4, wave: 5, fringe: [31, 44, -6],
    extras: [['locks', { rows: [[-34, 54, -14, -27, 0.02, 0.052], [-10, 57, -16, -33, 0.026, 0.056], [14, 55, -16, -35, 0.05, 0.056, 0.024, 0.022], [38, 52, 8, -26, 0.02, 0.05], [72, 48, 10, -26, 0.02, 0.05], [-72, 48, -10, -26, 0.02, 0.05], [140, 70, 40, 4, 0.05, 0.04], [-150, 66, -40, 6, 0.045, 0.036], [176, 50, 10, -30, 0.02, 0.056], [122, 42, 10, -28, 0.02, 0.05], [-122, 42, -10, -28, 0.02, 0.05]] }]] },
  spiky: { label: 'Spiky', group: 'short', vol: { base: 0.026 }, clumps: 30, depth: 0.3, extras: [['spikes', { n: 92, len: 0.15, w: 0.034, up: 0.5, fwd: 0.03 }]] },
  undercut: { label: 'Undercut', group: 'short', vol: { base: 0.075, lobes: [[-14, 54, 30, 0.06]] }, pole: [-124, 12], part: 0.62, clumps: 24, depth: 0.36, gloss: 0.7, tips: 1, shape: taper(0.1, 1, 33, 50),
    extras: [['locks', { rows: [[22, 50, -46, -10, 0.07, 0.05, 0.026, 0.03], [8, 48, -50, -16, 0.07, 0.05, 0.026, 0.03], [30, 58, -70, -14, 0.085, 0.052, 0.026, 0.03]] }]] },
  flattop: { label: 'Flat top', group: 'short', vol: { base: 0.03 }, clumps: 44, depth: 0.12, bump: 2.2, tips: 0, gloss: 0.15, shape: (t, y, p, d, R) => { const side = 0.012 + 0.03 * smooth(20, 44, p); const w = Math.sqrt(Math.max(1e-4, 1 - d.y * d.y)); return d.y > 0.45 ? Math.max(side, Math.min(0.585 / d.y - R, 0.415 / w - R + 0.03 * smooth(0.45, 0.8, d.y), 0.24)) : side; } },
  mohawk: { label: 'Mohawk', group: 'short', vol: { base: 0.01 }, pole: [180, -10], clumps: 30, depth: 0.2, tips: 0.4, shape: (t, y, p, d) => 0.008 + 0.21 * smooth(0.16, 0.07, Math.abs(d.x)) * Math.pow(smooth(0.42, 0.75, d.y + 0.28 * smooth(0, -1, d.z)), 0.8), fine: true },
  fauxhawk: { label: 'Faux hawk', group: 'short', vol: { base: 0.02 }, pole: [180, 6], clumps: 26, depth: 0.34, shape: (t, y, p, d) => 0.016 + 0.105 * Math.exp(-((d.x / 0.2) ** 2)) * smooth(0.36, 0.72, d.y), extras: [['spikes', { n: 60, len: 0.1, w: 0.03, up: 0.85 }]] },
  pixie: { label: 'Pixie', group: 'short', vol: { base: 0.046, lobes: [[180, 66, 40, 0.024]] }, pole: [150, 60], fringe: [21, 38, -12], clumps: 23, depth: 0.34, tips: 2.2, gloss: 0.7,
    extras: [['locks', { rows: [[30, 56, -46, -28, 0.02, 0.054, 0.02], [14, 57, -50, -31, 0.024, 0.056, 0.02], [36, 48, 16, -28, 0.016, 0.044, 0.018], [-50, 40, -10, -30, 0.014, 0.04, 0.016], [60, 38, 8, -32, 0.014, 0.038, 0.016]] }]] },
  curtains: { label: 'Curtains', group: 'medium', flow: 'part', part: 0, vol: { base: 0.05, lobes: [[24, 52, 24, 0.03], [-24, 52, 24, 0.03]] }, clumps: 34, depth: 0.34, fall: { len: 0.1, from: 34, soft: 16, vol: 0.075, curl: 0.2 }, tips: 1.4, gloss: 0.6 },
  shag: { label: 'Shag', group: 'medium', flow: 'part', part: 0.1, vol: { base: 0.06 }, fringe: [20, 40], clumps: 26, depth: 0.42, uneven: 0.3, fall: { len: 0.42, from: 42, soft: 18, vol: 0.09, wave: 0.012, flare: 0.06 }, tips: 3 },
  mullet: { label: 'Mullet', group: 'medium', flow: 'part', part: 0.2, vol: { base: 0.045, lobes: [[0, 62, 30, 0.03]] }, fringe: [31, 36], clumps: 28, depth: 0.36, fall: { len: 0.46, from: 104, soft: 12, vol: 0.07, wave: 0.014, split: false }, tips: 2 },
  bob: { label: 'Bob', group: 'medium', flow: 'part', part: 0.46, vol: { base: 0.052, lobes: [[180, 40, 50, 0.02]] }, clumps: 38, depth: 0.24, fall: { len: 0.33, from: 38, soft: 14, vol: 0.09, curl: 0.55, split: false }, tips: 0.7, gloss: 0.9 },
  bobbangs: { label: 'Bob with bangs', group: 'medium', flow: 'part', part: 0, vol: { base: 0.054 }, fringe: [16.5, 47], clumps: 40, depth: 0.24, fall: { len: 0.33, from: 48, soft: 10, vol: 0.09, curl: 0.5, split: false }, tips: 0.8, gloss: 0.9 },
  lob: { label: 'Wavy lob', group: 'medium', flow: 'part', part: 0.4, vol: { base: 0.056 }, clumps: 26, depth: 0.36, wave: 7, fall: { len: 0.5, from: 40, soft: 14, vol: 0.095, wave: 0.02, waveF: 1.3, split: false }, tips: 1.6, gloss: 0.7 },
  bouffant: { label: 'Bouffant', group: 'medium', pole: [180, 70], vol: { base: 0.115, lobes: [[0, 58, 32, 0.05], [180, 60, 50, 0.04]] }, clumps: 17, depth: 0.3, wave: 9, waveF: 1.5, tips: 0.4, edge: 0.16, gloss: 0.55, fall: { len: 0.07, from: 66, soft: 12, vol: 0.11, curl: 0.7, split: false } },
  setcurls: { label: 'Salon set', group: 'medium', vol: { base: 0.075, lobes: [[0, 64, 40, 0.02]] }, clumps: 14, depth: 0.3, edge: 0.14, extras: [['curls', { n: 150, r: 0.055, tr: 0.031, edge: 1 }]] },
  long: { label: 'Long straight', group: 'long', flow: 'part', part: 0, vol: { base: 0.046 }, clumps: 44, depth: 0.22, fall: { len: 0.96, from: 42, soft: 13, vol: 0.07, frontLen: 0.84 }, tips: 1, gloss: 1 },
  longside: { label: 'Long side part', group: 'long', flow: 'part', part: 0.5, vol: { base: 0.05, lobes: [[-20, 52, 26, 0.03]] }, clumps: 38, depth: 0.26, wave: 3, fall: { len: 0.92, from: 38, soft: 14, vol: 0.08, wave: 0.01, curl: 0.2, frontLen: 0.8 }, tips: 1.2, gloss: 0.9 },
  wavy: { label: 'Long wavy', group: 'long', flow: 'part', part: 0.34, vol: { base: 0.06 }, clumps: 24, depth: 0.4, wave: 9, fall: { len: 0.9, from: 40, soft: 14, vol: 0.1, wave: 0.024, waveF: 1.15, frontLen: 0.76 }, tips: 1.8, gloss: 0.7 },
  longbangs: { label: 'Long with bangs', group: 'long', flow: 'part', part: 0, vol: { base: 0.048 }, fringe: [16.5, 46], clumps: 44, depth: 0.22, fall: { len: 0.94, from: 48, soft: 10, vol: 0.072, frontLen: 0.8 }, tips: 1, gloss: 1 },
  rocker: { label: 'Long and loose', group: 'long', flow: 'part', part: 0.1, vol: { base: 0.04 }, clumps: 24, depth: 0.44, wave: 5, uneven: 0.3, fall: { len: 0.74, from: 44, soft: 16, vol: 0.06, wave: 0.012, frontLen: 0.6 }, tips: 3, gloss: 0.4 },
  curly: { label: 'Short curls', group: 'curly', vol: { base: 0.05, lobes: [[0, 70, 44, 0.03]] }, clumps: 14, depth: 0.3, edge: 0.1, extras: [['curls', { n: 300, r: 0.047, tr: 0.022, edge: 1 }]] },
  curlytop: { label: 'Curly top fade', group: 'curly', vol: { base: 0.075, lobes: [[0, 60, 30, 0.02]] }, clumps: 14, depth: 0.2, shape: taper(0.1, 1, 32, 46), extras: [['curls', { n: 460, r: 0.05, tr: 0.0235, top: 37, edge: -1 }]] },
  coils: { label: 'Short coils', group: 'curly', vol: { base: 0.052 }, cells: 24, cellDepth: 0.75, depth: 0, fine: true, edge: 0.05, gloss: 0.15 },
  afro: { label: 'Afro', group: 'curly', vol: { base: 0.2, lobes: [[180, 40, 70, 0.03]] }, cells: 17, cellDepth: 0.5, depth: 0, fine: true, edge: 0.2, gloss: 0.12, tips: 0 },
  puffs: { label: 'Two puffs', group: 'curly', flow: 'part', part: 0, vol: { base: 0.026 }, clumps: 40, depth: 0.3, extras: [['bun', { at: [62, 48], r: 0.15, pair: true, curly: 120 }]], ties: [[62, 47, 0.085, 0.03], [-62, 47, 0.085, 0.03]] },
  puff: { label: 'High puff', group: 'curly', pole: [180, 70], vol: { base: 0.026 }, clumps: 36, depth: 0.3, extras: [['bun', { at: [180, 68], r: 0.2, curly: 170 }]], ties: [[180, 68, 0.11, 0.03]] },
  cornrows: { label: 'Cornrows', group: 'curly', pole: [180, -18], vol: { base: 0.0062 }, clumps: 60, depth: 0.1, bump: 1.6, tips: 0, uneven: 0, edge: 0.012, gloss: 0.3, scalp: 0.6, extras: [['rows', { n: 13, side: 66, r: 0.026, tail: 0.13 }]] },
  twists: { label: 'Twists', group: 'curly', vol: { base: 0.02 }, clumps: 24, depth: 0.4, extras: [['ropes', { n: 30, rings: 8, len: 21, r: 0.027, out: 0.05, turns: 2.6 }]] },
  locs: { label: 'Locs', group: 'curly', flow: 'part', part: 0, vol: { base: 0.02 }, clumps: 24, depth: 0.4, extras: [['hang', { lanes: 8, layers: 3, back: 12, len: 0.3, r: 0.027 }]] },
  longlocs: { label: 'Long locs', group: 'curly', flow: 'part', part: 0, vol: { base: 0.02 }, clumps: 24, depth: 0.4, extras: [['hang', { lanes: 8, layers: 3, back: 12, len: 0.78, r: 0.026 }]] },
  boxbraids: { label: 'Box braids', group: 'curly', flow: 'part', part: 0, vol: { base: 0.007 }, clumps: 50, depth: 0.1, bump: 1.4, tips: 0, uneven: 0, edge: 0.012, gloss: 0.3, scalp: 0.6, extras: [['hang', { lanes: 9, layers: 3, back: 13, len: 0.86, r: 0.0215, plait: true }]] },
  longcurls: { label: 'Long curls', group: 'curly', flow: 'part', part: 0.3, vol: { base: 0.075 }, clumps: 20, depth: 0.35, wave: 9, fall: { len: 0.34, from: 46, soft: 14, vol: 0.09, split: false }, tips: 1.5, extras: [['ringlets', { n: 54, len: 0.56, r: 0.03, tr: 0.0185, turns: 6.5, from: 48 }], ['curls', { n: 120, r: 0.044, tr: 0.02, top: 26 }]] },
  ponytail: { label: 'High ponytail', group: 'up', pole: [180, 62], vol: { base: 0.03 }, clumps: 40, depth: 0.26, tips: 0.3, gloss: 0.9, extras: [['tail', { at: [178, 62], r: 0.092, path: [[0.03, 0.12, -0.05], [0.13, 0.15, -0.17], [0.27, -0.04, -0.24], [0.33, -0.36, -0.2], [0.29, -0.66, -0.12]] }]], ties: [[178, 62, 0.062, 0.06]] },
  lowpony: { label: 'Low ponytail', group: 'up', pole: [180, -14], vol: { base: 0.032 }, clumps: 38, depth: 0.26, tips: 0.3, gloss: 0.8, extras: [['tail', { at: [180, -12], r: 0.07, path: [[0, -0.06, -0.07], [0, -0.3, -0.07], [0, -0.62, 0.02]] }]], ties: [[180, -12, 0.05, 0.05]] },
  colonial: { label: 'Colonial', group: 'up', pole: [180, 4], clumps: 30, depth: 0.32, tips: 0.3, vol: { base: 0.055, lobes: [[86, -2, 17, 0.085], [-86, -2, 17, 0.085], [0, 62, 34, 0.03]] }, extras: [['tail', { at: [180, -14], r: 0.07, path: [[0, -0.12, -0.08], [0, -0.34, -0.1], [0, -0.58, -0.05]] }]], ties: [[180, -14, 0.055, 0.04]] },
  braid: { label: 'Side braid', group: 'up', flow: 'part', part: 0.4, vol: { base: 0.042 }, clumps: 32, depth: 0.3, extras: [['tail', { at: [118, -16], r: 0.075, braid: true, path: [[0.07, -0.1, 0.06], [0.03, -0.3, 0.32], [-0.04, -0.62, 0.45]] }]] },
  braids: { label: 'Two braids', group: 'up', flow: 'part', part: 0, vol: { base: 0.036 }, clumps: 36, depth: 0.28, extras: [['tail', { at: [112, -12], r: 0.062, braid: true, pair: true, path: [[0.06, -0.1, 0.06], [0.03, -0.32, 0.3], [-0.01, -0.62, 0.42]] }]] },
  pigtails: { label: 'Pigtails', group: 'up', flow: 'part', part: 0, vol: { base: 0.036 }, clumps: 36, depth: 0.28, extras: [['tail', { at: [98, 22], r: 0.07, pair: true, n: 6, path: [[0.1, 0.03, -0.02], [0.17, -0.12, -0.02], [0.16, -0.38, 0.02]] }]], ties: [[98, 22, 0.05, 0.05], [-98, 22, 0.05, 0.05]] },
  bun: { label: 'High bun', group: 'up', pole: [180, 66], vol: { base: 0.03 }, clumps: 38, depth: 0.26, tips: 0.3, gloss: 0.8, extras: [['bun', { at: [180, 66], r: 0.15 }]], ties: [[180, 66, 0.095, 0.03]] },
  lowbun: { label: 'Low bun', group: 'up', pole: [180, -6], vol: { base: 0.034 }, part: 0, clumps: 38, depth: 0.26, tips: 0.3, gloss: 0.8, extras: [['bun', { at: [180, -8], r: 0.125 }]] },
  spacebuns: { label: 'Space buns', group: 'up', flow: 'part', part: 0, vol: { base: 0.034 }, clumps: 36, depth: 0.28, extras: [['bun', { at: [54, 54], r: 0.115, pair: true }]] },
  halfup: { label: 'Half up', group: 'up', pole: [180, 46], vol: { base: 0.034 }, clumps: 34, depth: 0.28, fall: { len: 0.72, from: 58, soft: 12, vol: 0.075, wave: 0.012, frontLen: 0.55 }, tips: 1.4, gloss: 0.9, extras: [['bun', { at: [180, 50], r: 0.1 }]] },
  recede: { label: 'Receding', group: 'thin', vol: { base: 0.024, lobes: [[0, 66, 34, 0.014]] }, pole: [180, 40], clumps: 34, depth: 0.26, tips: 0.5, lineUp: (y) => 26 * Math.exp(-(((y - 32) / 15) ** 2)) + 7 * smooth(60, 40, y) },
  horseshoe: { label: 'Horseshoe', group: 'thin', vol: { base: 0.042 }, pole: [180, -6], clumps: 34, depth: 0.3, tips: 0.4, shape: topOnly((y) => 18 + 24 * smooth(66, 150, y)), lineUp: (y) => 60 * smooth(66, 50, y) },
  combover: { label: 'Comb-over', group: 'thin', vol: { base: 0.036 }, pole: [180, -6], clumps: 34, depth: 0.3, tips: 0.4, shape: topOnly((y) => 24 + 20 * smooth(66, 150, y)), lineUp: (y) => 60 * smooth(62, 46, y), extras: [['across', { n: 9, w: 0.03 }]] },
  longsides: { label: 'Long sides', group: 'thin', vol: { base: 0.05 }, pole: [180, 20], clumps: 30, depth: 0.34, tips: 1.5, wave: 0.6, shape: topOnly((y) => 30 + 22 * smooth(66, 150, y)), lineUp: (y) => 60 * smooth(66, 50, y), fall: { len: 0.34, from: 72, soft: 10, vol: 0.075, wave: 0.02, curl: 0.25 } },
  wispy: { label: 'Thin on top', group: 'thin', sparse: 1, vol: { base: 0.016 }, pole: [180, 30], clumps: 30, depth: 0.78, bump: 1.6, tips: 1.8, uneven: 0.5, shape: taper(1.7, 0.6, 18, 52), lineUp: (y) => 9 * smooth(60, 30, y) },
};
export const FACIAL_HAIR = {
  none: { label: 'None', none: true },
  stubble: { label: 'Stubble', none: true, stubble: 1 },
  mustache: { label: 'Mustache', must: {} },
  chevron: { label: 'Thick mustache', must: { h: 0.042, lw: 0.021, th: 1.35, drop: 0.018, blunt: 0.7 } },
  handlebar: { label: 'Handlebar', must: { w: 1.02, curl: 0.05, th: 0.95, lw: 0.0145 } },
  walrus: { label: 'Walrus', must: { h: 0.05, lw: 0.024, th: 1.7, drop: 0.036, blunt: 0.9, w: 1.12, n: 5 } },
  pencil: { label: 'Pencil', must: { n: 1, lw: 0.0065, th: 0.42, y: -0.012, drop: 0.008 } },
  biker: { label: 'Biker', must: { down: 0.165, th: 1.05, lw: 0.0165, w: 1.16, in: 0.96, h: 0.024 } },
  soul: { label: 'Soul patch', soul: 0.02 },
  goatee: { label: 'Goatee', must: { th: 0.8 }, goatee: 0.032, ext: 0.02, extW: 0.09, stubble: 0.35 },
  circle: { label: 'Circle beard', circle: 0.024, must: { th: 0.75, w: 1.05 }, stubble: 0.3 },
  vandyke: { label: 'Van Dyke', must: { curl: 0.022, th: 0.8 }, goatee: 0.03, ext: 0.075, extW: 0.07, point: 0.5 },
  strap: { label: 'Chin strap', strap: 0.02, stubble: 0.2 },
  curtain: { label: 'No mustache', beard: 0.055, low: true, ext: 0.055, extW: 0.17 },
  short: { label: 'Short beard', beard: 0.024, must: { th: 0.8, h: 0.03, w: 1.12, drop: 0.024 }, stubble: 0.5 },
  full: { label: 'Full beard', beard: 0.05, must: { th: 1.35, h: 0.036, drop: 0.034, w: 1.16, lw: 0.019 }, ext: 0.04, stubble: 0.4 },
  long: { label: 'Long beard', beard: 0.056, must: { th: 1.45, h: 0.04, drop: 0.038, w: 1.18, lw: 0.02 }, ext: 0.2, extW: 0.16, point: 0.2, stubble: 0.4 },
  wizard: { label: 'Very long', beard: 0.06, must: { th: 1.55, h: 0.04, drop: 0.046, w: 1.2, lw: 0.021 }, ext: 0.42, extW: 0.17, point: 0.55, stubble: 0.4 },
  burns: { label: 'Sideburns', burns: 0.02, burnLow: -24 },
  chops: { label: 'Mutton chops', burns: 0.05, chops: true, must: { th: 1.05, w: 1.12, drop: 0.02 } },
};

/* ------------------------------------------------------------------ things to wear and hold */
export const GLASSES = {
  none: { label: 'None' }, round: { label: 'Round', a: 0.112, b: 0.112, n: 2, t: 0.0085 }, wire: { label: 'Thin wire', a: 0.114, b: 0.098, n: 2.3, t: 0.0045, metal: true }, square: { label: 'Square', a: 0.124, b: 0.098, n: 4, t: 0.0145 },
  rect: { label: 'Narrow', a: 0.126, b: 0.072, n: 4.5, t: 0.011 }, browline: { label: 'Browline', a: 0.122, b: 0.092, n: 3, t: 0.006, brow: 0.017, metal: true }, aviator: { label: 'Aviator', a: 0.126, b: 0.108, n: 2.5, t: 0.0055, drop: true, metal: true, double: true },
  cateye: { label: 'Cat-eye', a: 0.124, b: 0.09, n: 3, t: 0.014, wing: true }, big: { label: 'Oversized', a: 0.146, b: 0.124, n: 3, t: 0.0135 }, thick: { label: 'Thick frames', a: 0.126, b: 0.104, n: 3.6, t: 0.022 },
  half: { label: 'Readers', a: 0.112, b: 0.058, n: 4, t: 0.0075, half: true, dy: -0.062, dz: 0.03 }, sport: { label: 'Sport wrap', a: 0.31, b: 0.084, n: 3.6, t: 0.011, single: true }, pince: { label: 'Pinch-nose', a: 0.09, b: 0.084, n: 2.1, t: 0.0042, metal: true, arms: false },
};
export const LENSES = { clear: { label: 'Clear', color: '#e8f1f6', opacity: 0.1 }, sky: { label: 'Sky tint', color: '#7fb7e8', opacity: 0.36 }, rose: { label: 'Rose tint', color: '#f0a3b5', opacity: 0.36 }, amber: { label: 'Amber', color: '#e0a03a', opacity: 0.46 }, dark: { label: 'Dark', color: '#15181d', opacity: 0.9 }, mirror: { label: 'Mirror', color: '#5aa9e6', opacity: 0.88, mirror: true } };
export const HATS = {
  none: { label: 'None' }, cap: { label: 'Ball cap' }, backcap: { label: 'Backwards cap' }, trucker: { label: 'Trucker cap' }, beanie: { label: 'Beanie' }, visor: { label: 'Visor' }, bucket: { label: 'Bucket hat' }, flatcap: { label: 'Flat cap' },
  fedora: { label: 'Fedora' }, headband: { label: 'Sweatband' }, wrap: { label: 'Hijab' }, turban: { label: 'Turban' }, bonnet: { label: 'Head wrap' }, cowboy: { label: 'Western' }, stovepipe: { label: 'Top hat' }, crown: { label: 'Crown' }, duck: { label: 'Duck cap' }, pin: { label: 'Foam pin' },
};
export const TOPS = {
  bowling: { label: 'Bowling shirt', sleeve: 'short', collar: 'camp' }, jersey: { label: 'League jersey', sleeve: 'short', collar: 'v' }, polo: { label: 'Polo', sleeve: 'short', collar: 'polo' }, tee: { label: 'T-shirt', sleeve: 'short', collar: 'crew' },
  hoodie: { label: 'Hoodie', sleeve: 'long', collar: 'hood' }, quarterzip: { label: 'Quarter-zip', sleeve: 'long', collar: 'zip' }, flannel: { label: 'Flannel', sleeve: 'long', collar: 'camp' }, cardigan: { label: 'Cardigan', sleeve: 'long', collar: 'v' },
  jacket: { label: 'Varsity jacket', sleeve: 'long', collar: 'rib' }, vest: { label: 'Sweater vest', sleeve: 'short', collar: 'camp' }, suit: { label: 'Suit', sleeve: 'long', collar: 'suit' }, tank: { label: 'Tank top', sleeve: 'none', collar: 'scoop' },
};
export const BOTTOMS = { slacks: { label: 'Slacks' }, jeans: { label: 'Jeans' }, joggers: { label: 'Joggers' }, shorts: { label: 'Shorts' }, skirt: { label: 'Skirt' }, longskirt: { label: 'Long skirt' } };
export const SHOES = { bowling: { label: 'Bowling shoes' }, sneakers: { label: 'Sneakers' }, hightops: { label: 'High-tops' } };
export const BALLS = { duckpin: { label: 'Duckpin', r: 0.195 }, candlepin: { label: 'Candlepin', r: 0.175 }, fivepin: { label: 'Five-pin', r: 0.195 }, tenpin: { label: 'Tenpin', r: 0.285, holes: true }, none: { label: 'No ball', r: 0 } };
export const FINISHES = { swirl: { label: 'Swirl' }, solid: { label: 'Solid' }, sparkle: { label: 'Sparkle' }, marble: { label: 'Marble' } };
export const BACKDROPS = {
  lane: { label: 'Lane', stops: ['#f7e4c0', '#dba968'], boards: true }, burst: { label: 'Burst', stops: ['#ff9a4d', '#f0602a'], rays: true }, deck: { label: 'Pin deck', stops: ['#2a3a63', '#10182d'], pins: true }, teal: { label: 'Teal', stops: ['#33c0b2', '#0f766b'] },
  night: { label: 'Night', stops: ['#2c3277', '#0c1230'], stars: true }, sky: { label: 'Sky', stops: ['#a9dcff', '#4c9fe0'] }, cream: { label: 'Cream', stops: ['#fbf6ec', '#eee0c8'] }, none: { label: 'Clear' },
};
/**
 * Poses. Angles in degrees for one arm: sh [forward, out, twist], el = elbow bend; hand = relaxed | open | fist | thumb | grip | point.
 * expr: eyes (open 0..1.3, squint, arc), mouth, brows. clip = the animation it belongs to (motion.js).
 */
const E = (open = 1, squint = 0, arc) => ({ open, squint, arc });
export const POSES = {
  stand: { label: 'Stand', L: { sh: [2, 9], el: 14 }, R: { sh: [2, 9], el: 14 } },
  hip: { label: 'Hand on hip', spine: [0, -3, 3], head: [0, 6, -5], L: { sh: [-8, 44, -84], el: 98, hand: 'fist' }, R: { sh: [2, 8], el: 12 }, hips: -5, expr: { mouth: { smile: 0.75, skew: 0.5 } } },
  wave: { label: 'Wave', head: [0, 0, 7], spine: [0, 0, 2], L: { sh: [2, 9], el: 14 }, R: { sh: [16, 112, 0], el: 66, up: true, hand: 'open' }, expr: { mouth: { smile: 1, open: 0.52, teeth: 1, w: 1.12 }, brow: [0.8, 0.8] } },
  ready: { label: 'Ready', spine: [5, 0, 0], head: [2, 0, 0], L: { sh: [30, 2, -34], el: 92, hand: 'grip' }, R: { sh: [30, 2, -34], el: 92, hand: 'grip' }, ball: 'chest', expr: { mouth: { smile: 0.25 }, eyes: E(0.86), brow: [-0.3, -0.3] } },
  roll: { label: 'Roll', spine: [30, 0, 0], head: [-20, 0, 0], drop: 0.1, L: { sh: [6, 72, 0], el: 14, hand: 'open' }, R: { sh: [46, 4, 0], el: 6, hand: 'grip' }, legL: [34, 0, 40], legR: [-38, 8, 26], ball: 'hand', expr: { mouth: { smile: 0.1, w: 0.72, open: 0.16, oval: true, teeth: 0 }, eyes: E(1.06), gaze: [0, 4] } },
  strike: { label: 'Strike!', lift: 0.1, spine: [-7, 0, 0], head: [-9, 0, 0], L: { sh: [18, 142, 0], el: 26, hand: 'fist' }, R: { sh: [18, 142, 0], el: 26, hand: 'fist' }, legL: [8, 14, 22], legR: [-6, 14, 34], expr: { mouth: { smile: 1, open: 1, teeth: 1, w: 1.24 }, eyes: E(0, 0, 1), brow: [1.1, 1.1] } },
  spare: { label: 'Spare', spine: [2, 8, -4], head: [0, -6, 4], L: { sh: [4, 10], el: 24, hand: 'fist' }, R: { sh: [34, 16, -8], el: 128, hand: 'fist' }, legL: [8, 4, 10], legR: [-4, 4, 6], expr: { mouth: { smile: 1, open: 0.36, teeth: 2, w: 1.18, rise: 0.34 }, eyes: E(0.92, 0.5), brow: [-0.2, 0.9] } },
  gutter: { label: 'Gutter', spine: [17, 0, 3], head: [5, 0, 8], L: { sh: [22, 3], el: 6 }, R: { sh: [22, 3], el: 6 }, legL: [8, 2, 14], legR: [8, 2, 14], expr: { mouth: { smile: -0.9, wave: true, w: 0.95 }, eyes: E(0.72, 0, 0), gaze: [0, -12], sad: 1 } },
  thinking: { label: 'Thinking', head: [-3, 10, 8], L: { sh: [26, 4, -52], el: 86 }, R: { sh: [44, 2, -34], el: 126, hand: 'fist' }, expr: { mouth: { smile: 0.05, skew: 0.9, w: 0.86 }, gaze: [14, 14], brow: [1.1, -0.2] } },
  turkey: { label: 'Turkey!', spine: [6, 0, 6], head: [-4, 0, -7], hips: -7, L: { sh: [6, 80, -86], el: 142, hand: 'fist' }, R: { sh: [6, 80, -86], el: 142, hand: 'fist' }, legL: [16, 7, 30], legR: [2, 6, 6], expr: { mouth: { smile: 1, open: 0.36, teeth: 2, w: 1.18, rise: 0.34 }, eyes: E(0, 0, 1), brow: [0.8, 0.8] } },
  thumbs: { label: 'Thumbs up', head: [0, 0, 5], L: { sh: [2, 9], el: 14 }, R: { sh: [50, 20, -10], el: 66, hand: 'thumb' }, expr: { mouth: { smile: 1, open: 0.36, teeth: 2, w: 1.16, rise: 0.34 }, eyesL: E(1), eyesR: E(0, 0, 1), brow: [0.7, 0] } },
  shrug: { label: 'Shrug', head: [0, 0, 9], L: { sh: [14, 38, 38], el: 92, hand: 'open' }, R: { sh: [14, 38, 38], el: 92, hand: 'open' }, expr: { mouth: { smile: -0.1, skew: 0.7 }, brow: [1.3, 1.3], sad: 0.3 } },
  crossed: { label: 'Arms crossed', spine: [-2, 0, 0], head: [-2, 0, 0], L: { sh: [34, 6, -62], el: 100, hand: 'fist' }, R: { sh: [42, 6, -58], el: 96, hand: 'fist' }, expr: { mouth: { smile: 0.45, skew: 0.7 }, eyes: E(0.84, 0.2), brow: [-0.3, 0.6] } },
  flex: { label: 'Flex', spine: [-4, 0, 0], L: { sh: [4, 88, 0], el: 118, up: true, hand: 'fist' }, R: { sh: [4, 88, 0], el: 118, up: true, hand: 'fist' }, expr: { mouth: { smile: 1, open: 0.36, teeth: 2, w: 1.16, rise: 0.34 }, eyes: E(0.9, 0.5), brow: [-0.4, -0.4] } },
  cheer: { label: 'Cheer', lift: 0.14, spine: [-5, 0, 0], head: [-7, 0, 0], L: { sh: [10, 156, 0], el: 10, hand: 'open' }, R: { sh: [10, 156, 0], el: 10, hand: 'open' }, legL: [0, 22, 12], legR: [0, 22, 12], expr: { mouth: { smile: 1, open: 0.95, teeth: 1, w: 1.2 }, eyes: E(1.12), brow: [1.2, 1.2] } },
};

/* ------------------------------------------------------------------ sections */
const S = (key, label, type, def, extra = {}) => ({ key, label, type, default: def, ...extra });
const slider = (key, label, ends, extra = {}) => S(key, label, 'slider', 0, { min: -1, max: 1, step: 0.05, ends, ...extra });
const amount = (key, label, ends, def = 0, extra = {}) => S(key, label, 'slider', def, { min: 0, max: 1, step: 0.05, ends, ...extra });
/**
 * Four groups, each with a few parts. type: color | options | slider | toggle | text. hl = tile part to color, frame = tile framing.
 * `pad: n` puts two sliders on one drag pad: same n = same pad, first is left-right, second is up-down (`down: true` = more is lower,
 * so hair, noses and faces get longer by pulling down).
 */
export const REGISTRY = [
  { id: 'face', label: 'Face', parts: [
    { id: 'skin', label: 'Skin', sections: [
      S('skin.tone', 'Skin tone', 'color', '#c68760', { palette: 'skin' }),
      S('skin.freckles', 'Freckles', 'options', 'none', { options: [['none', 'None'], ['light', 'A few'], ['medium', 'Some'], ['lots', 'Lots']], hl: 'paint', frame: 'face' }),
      S('skin.blush', 'Rosy cheeks', 'options', 'none', { options: [['none', 'None'], ['soft', 'Soft'], ['rosy', 'Rosy']], hl: 'paint', frame: 'face' }),
      S('skin.mole', 'Beauty mark', 'options', 'none', { options: [['none', 'None'], ['cheek-l', 'Left cheek'], ['cheek-r', 'Right cheek'], ['lip-l', 'Left lip'], ['lip-r', 'Right lip'], ['chin', 'Chin'], ['nose-l', 'By the nose'], ['brow-r', 'Forehead']], hl: 'paint', frame: 'face' }),
      S('skin.patch', 'Marks', 'options', 'none', { options: [['none', 'None'], ['vitiligo', 'Vitiligo'], ['birthmark-l', 'Birthmark left'], ['birthmark-r', 'Birthmark right'], ['age-spots', 'Age spots'], ['scar-cheek', 'Cheek scar'], ['scar-brow', 'Brow scar']], hl: 'paint', frame: 'face' }),
    ] },
    { id: 'shape', label: 'Shape', sections: [
      S('face.shape', 'Face shape', 'options', 'oval', { options: opts(FACE_SHAPES), hl: 'head', frame: 'head' }),
      amount('face.age', 'Age', ['Kid', 'Senior'], 0.4, { step: 0.02 }),
      slider('face.width', 'Width', ['Narrow', 'Wide'], { pad: 1 }), slider('face.length', 'Length', ['Short', 'Long'], { pad: 1, down: true }),
      slider('face.jaw', 'Jaw', ['Narrow', 'Wide'], { pad: 2 }), slider('face.chin', 'Chin', ['Small', 'Strong'], { pad: 2 }),
      slider('face.cheeks', 'Cheeks', ['Lean', 'Full']), slider('face.bones', 'Cheekbones', ['Soft', 'High']), slider('face.forehead', 'Forehead', ['Low', 'Tall']),
      amount('face.doubleChin', 'Double chin', ['None', 'Full']), amount('face.lines', 'Wrinkles', ['Smooth', 'Deep'], 0.5),
      S('face.dimples', 'Dimples', 'toggle', false), S('face.cleft', 'Cleft chin', 'toggle', false),
      amount('face.boost', 'Turn it up', ['Natural', 'Cartoon'], 0.25, { help: 'Exaggerates whatever makes this face different, like a caricature artist would.' }),
    ] },
    { id: 'eyes', label: 'Eyes', sections: [
      S('eyes.shape', 'Eye shape', 'options', 'almond', { options: opts(EYE_SHAPES), hl: 'eyes', frame: 'eyes', turn: -0.1 }),
      S('eyes.color', 'Eye color', 'color', '#5a3822', { palette: 'eyes' }),
      slider('eyes.spacing', 'Spacing', ['Closer', 'Wider'], { pad: 1 }), slider('eyes.height', 'Height', ['Lower', 'Higher'], { pad: 1 }),
      slider('eyes.size', 'Size', ['Smaller', 'Bigger'], { pad: 2 }), slider('eyes.tilt', 'Tilt', ['Down', 'Up'], { pad: 2 }),
      S('eyes.lashes', 'Lashes', 'options', 'none', { options: [['none', 'Natural'], ['short', 'Short'], ['long', 'Long']], hl: 'eyes', frame: 'eyes', turn: -0.1 }),
      S('eyes.liner', 'Liner', 'color', null, { palette: 'liner', nullable: true, nullLabel: 'None' }), S('eyes.shadow', 'Eye shadow', 'color', null, { palette: 'shadow', nullable: true, nullLabel: 'None' }),
      amount('eyes.bags', 'Under-eye lines', ['None', 'Deep']), S('eyes.color2', 'Second eye color', 'color', null, { palette: 'eyes', nullable: true, nullLabel: 'Match' }),
    ] },
    { id: 'brows', label: 'Brows', sections: [
      S('brows.style', 'Brow shape', 'options', 'soft', { options: opts(BROWS), hl: 'brows', frame: 'eyes', turn: -0.1 }),
      slider('brows.spacing', 'Spacing', ['Closer', 'Wider'], { pad: 1 }), slider('brows.height', 'Height', ['Lower', 'Higher'], { pad: 1 }),
      slider('brows.thickness', 'Thickness', ['Thin', 'Thick'], { pad: 2 }), slider('brows.angle', 'Angle', ['Soft', 'Sharp'], { pad: 2 }),
      S('brows.color', 'Brow color', 'color', null, { palette: 'hair', nullable: true, nullLabel: 'Match hair' }),
    ] },
    { id: 'nose', label: 'Nose', sections: [
      S('nose.style', 'Nose shape', 'options', 'soft', { options: opts(NOSES), hl: 'nose', frame: 'face', turn: -0.55 }),
      slider('nose.width', 'Width', ['Narrow', 'Wide'], { pad: 1 }), slider('nose.length', 'Length', ['Short', 'Long'], { pad: 1, down: true }),
      slider('nose.size', 'Size', ['Smaller', 'Bigger'], { pad: 2 }), slider('nose.height', 'Position', ['Lower', 'Higher'], { pad: 2 }),
    ] },
    { id: 'mouth', label: 'Mouth', sections: [
      S('mouth.style', 'Everyday look', 'options', 'smile', { options: opts(MOUTHS), hl: 'mouth', frame: 'face' }),
      S('mouth.lips', 'Lip shape', 'options', 'natural', { options: opts(LIPS), hl: 'mouth', frame: 'face' }),
      slider('mouth.width', 'Width', ['Narrow', 'Wide'], { pad: 1 }), slider('mouth.height', 'Position', ['Lower', 'Higher'], { pad: 1 }), slider('mouth.fullness', 'Lip fullness', ['Thin', 'Full']),
      S('mouth.lip', 'Lip color', 'color', null, { palette: 'lips', nullable: true, nullLabel: 'Natural' }),
      S('mouth.teeth', 'Teeth', 'options', 'regular', { options: [['regular', 'Regular'], ['gap', 'Gap'], ['braces', 'Braces'], ['gold', 'Gold tooth'], ['missing', 'Missing one']], hl: 'mouth', frame: 'face', preview: { 'mouth.style': 'bigsmile' } }),
    ] },
    { id: 'ears', label: 'Ears', sections: [
      S('ears.style', 'Ear shape', 'options', 'round', { options: opts(EARS), hl: 'ears', frame: 'ear' }),
      slider('ears.size', 'Size', ['Smaller', 'Bigger'], { pad: 1 }), slider('ears.out', 'Stick out', ['Flat', 'Out'], { pad: 1 }),
      S('extras.earrings', 'Earrings', 'options', 'none', { options: [['none', 'None'], ['studs', 'Studs'], ['hoops', 'Hoops'], ['bighoops', 'Big hoops'], ['drops', 'Drops']], hl: 'extras', frame: 'ear' }), S('extras.earringColor', 'Earring color', 'color', '#dcb455', { palette: 'metal' }),
      S('extras.hearingAid', 'Hearing aids', 'options', 'none', { options: [['none', 'None'], ['left', 'Left'], ['right', 'Right'], ['both', 'Both']], hl: 'extras', frame: 'ear', turns: { right: 1.75, both: -2 }, turn: -1.75 }), S('extras.hearingAidColor', 'Hearing aid color', 'color', '#c9b29b', { palette: 'aid' }),
      S('extras.noseStud', 'Nose stud', 'toggle', false),
    ] },
  ] },
  { id: 'hair', label: 'Hair', parts: [
    { id: 'hairstyle', label: 'Hairstyle', sections: [
      S('hair.style', 'Hairstyle', 'options', 'sidepart', { options: opts(HAIR), hl: 'hair', frame: 'hair', groups: HAIR_GROUPS, groupOf: (id) => HAIR[id].group }),
      S('hair.color', 'Hair color', 'color', '#45301f', { palette: 'hair' }),
      slider('hair.volume', 'Volume', ['Flat', 'Big'], { pad: 1 }), slider('hair.length', 'Length', ['Shorter', 'Longer'], { pad: 1, down: true }), S('hair.flip', 'Swap sides', 'toggle', false),
    ] },
    { id: 'haircolor', label: 'Color', sections: [
      S('hair.gray', 'Gray', 'slider', 0, { min: 0, max: 1, step: 0.05, ends: ['None', 'All'] }),
      S('hair.highlight', 'Highlights', 'color', null, { palette: 'hair', nullable: true, nullLabel: 'None' }),
      S('hair.highlightStyle', 'Highlight style', 'options', 'streaks', { options: [['streaks', 'Streaks'], ['front', 'Face-framing'], ['ombre', 'Ombré'], ['tips', 'Tips']], hl: 'hair', frame: 'hair', preview: { 'hair.style': 'bob', 'hair.highlight': '#ffffff' } }),
    ] },
    { id: 'hairline', label: 'Hairline', sections: [S('hair.line', 'Hairline', 'options', 'natural', { options: opts(HAIRLINES), hl: 'hair', frame: 'hair', preview: { 'hair.style': 'slick' } }), slider('hair.lineHeight', 'Height', ['Lower', 'Higher'])] },
    { id: 'beard', label: 'Beard', sections: [
      S('facialHair.style', 'Facial hair', 'options', 'none', { options: opts(FACIAL_HAIR), hl: 'facialHair', frame: 'face' }),
      S('facialHair.color', 'Color', 'color', null, { palette: 'hair', nullable: true, nullLabel: 'Match hair' }), S('facialHair.gray', 'Gray', 'slider', 0, { min: 0, max: 1, step: 0.05, ends: ['None', 'All'] }),
    ] },
  ] },
  { id: 'outfit', label: 'Outfit', parts: [
    { id: 'shirt', label: 'Shirt', sections: [
      S('top.style', 'Shirt', 'options', 'bowling', { options: opts(TOPS), hl: 'top', frame: 'torso' }), S('top.color', 'Main color', 'color', '#1d5fa3', { palette: 'fabric' }), S('top.color2', 'Second color', 'color', '#f5f3ee', { palette: 'fabric' }), S('top.color3', 'Accent color', 'color', '#ff7a2f', { palette: 'fabric' }),
      S('top.name', 'Name on shirt', 'text', '', { max: 12, pattern: "^[A-Z\u00C0-\u00D6\u00D8-\u00DD0-9 .'\\-]*$", upper: true }), S('top.number', 'Number', 'text', '', { max: 2, pattern: '^[0-9]*$' }),
    ] },
    { id: 'glasses', label: 'Glasses', sections: [S('glasses.style', 'Frames', 'options', 'none', { options: opts(GLASSES), hl: 'glasses', frame: 'face' }), S('glasses.frame', 'Frame color', 'color', '#17181b', { palette: 'frames' }), S('glasses.lens', 'Lenses', 'options', 'clear', { options: opts(LENSES), hl: 'glasses', frame: 'face', preview: { 'glasses.style': 'square' } })] },
    { id: 'hat', label: 'Hat', sections: [S('hat.style', 'Hat', 'options', 'none', { options: opts(HATS), hl: 'hat', frame: 'hat' }), S('hat.color', 'Main color', 'color', '#1d5fa3', { palette: 'fabric' }), S('hat.color2', 'Second color', 'color', '#f5f3ee', { palette: 'fabric' })] },
    { id: 'pants', label: 'Pants', sections: [S('bottom.style', 'Bottoms', 'options', 'slacks', { options: opts(BOTTOMS), hl: 'bottom', frame: 'legs' }), S('bottom.color', 'Color', 'color', '#3a3e47', { palette: 'fabric' })] },
    { id: 'shoes', label: 'Shoes', sections: [S('shoes.style', 'Shoes', 'options', 'bowling', { options: opts(SHOES), hl: 'shoes', frame: 'feet', turn: -0.5 }), S('shoes.color', 'Main color', 'color', '#d8372c', { palette: 'fabric' }), S('shoes.color2', 'Second color', 'color', '#1b2a4e', { palette: 'fabric' })] },
  ] },
  { id: 'bowler', label: 'Bowler', parts: [
    { id: 'body', label: 'Body', sections: [slider('body.build', 'Build', ['Slim', 'Broad'], { pad: 1 }), slider('body.height', 'Height', ['Short', 'Tall'], { pad: 1 }), slider('body.shoulders', 'Shoulders', ['Narrow', 'Wide']), slider('body.belly', 'Belly', ['Flat', 'Round']), amount('body.chest', 'Chest', ['Flat', 'Full']), amount('body.hips', 'Hips', ['Straight', 'Curvy'])] },
    { id: 'ball', label: 'Ball', sections: [S('gear.ball', 'Your game', 'options', 'duckpin', { options: opts(BALLS), hl: 'gear', frame: 'torso', previewPose: 'ready' }), S('gear.finish', 'Finish', 'options', 'swirl', { options: opts(FINISHES), hl: 'gear', frame: 'torso', previewPose: 'ready' }), S('gear.ballColor', 'Ball color', 'color', '#ff7a2f', { palette: 'ball' }), S('gear.ballColor2', 'Second color', 'color', '#17181b', { palette: 'ball' })] },
    { id: 'gear', label: 'Gear', sections: [S('gear.wrist', 'Wrist support', 'options', 'none', { options: [['none', 'None'], ['left', 'Left'], ['right', 'Right']], hl: 'gear', frame: 'hands' }), S('gear.towel', 'Towel', 'toggle', false), S('gear.glove', 'Bowling glove', 'toggle', false)] },
  ] },
];
/** The Pose step. */
export const FINISH_SECTIONS = [S('pose', 'Pose', 'options', 'stand', { options: opts(POSES), hl: 'pose', frame: 'full' }), S('backdrop', 'Backdrop', 'options', 'lane', { options: opts(BACKDROPS) })];
export const allSections = () => REGISTRY.flatMap((g) => g.parts.flatMap((p) => p.sections.map((s) => ({ ...s, group: g.id, part: p.id })))).concat(FINISH_SECTIONS.map((s) => ({ ...s, group: 'finish', part: 'finish' })));

/**
 * "Dial it in": one-tap comparison questions, most useful for recognition first. Each answer moves one slider on the avatar itself.
 * lo/hi = the words on the outer buttons; the middle one is always "About right".
 */
export const DIAL_QUESTIONS = [
  { key: 'face.length', ask: 'My face is', lo: 'Shorter', hi: 'Longer' }, { key: 'face.width', ask: 'My face is', lo: 'Narrower', hi: 'Wider' }, { key: 'face.cheeks', ask: 'My cheeks are', lo: 'Leaner', hi: 'Fuller' },
  { key: 'brows.thickness', ask: 'My brows are', lo: 'Thinner', hi: 'Thicker' }, { key: 'brows.height', ask: 'My brows sit', lo: 'Lower', hi: 'Higher' }, { key: 'eyes.size', ask: 'My eyes are', lo: 'Smaller', hi: 'Bigger' }, { key: 'eyes.spacing', ask: 'My eyes are', lo: 'Closer together', hi: 'Farther apart' },
  { key: 'nose.size', ask: 'My nose is', lo: 'Smaller', hi: 'Bigger' }, { key: 'nose.width', ask: 'My nose is', lo: 'Narrower', hi: 'Wider' }, { key: 'mouth.width', ask: 'My mouth is', lo: 'Smaller', hi: 'Wider' }, { key: 'mouth.fullness', ask: 'My lips are', lo: 'Thinner', hi: 'Fuller' },
  { key: 'face.jaw', ask: 'My jaw is', lo: 'Narrower', hi: 'Wider' }, { key: 'face.chin', ask: 'My chin is', lo: 'Smaller', hi: 'Stronger' }, { key: 'face.forehead', ask: 'My forehead is', lo: 'Lower', hi: 'Taller' }, { key: 'ears.out', ask: 'My ears', lo: 'Lie flatter', hi: 'Stick out more' },
];

/* ------------------------------------------------------------------ recipes */
export const getPath = (o, path) => path.split('.').reduce((a, k) => (a == null ? undefined : a[k]), o);
export function setPath(o, path, v) { const ks = path.split('.'); let a = o; for (let i = 0; i < ks.length - 1; i++) { if (a[ks[i]] == null || typeof a[ks[i]] !== 'object') a[ks[i]] = {}; a = a[ks[i]]; } a[ks[ks.length - 1]] = v; return o; }
const cleanText = (s, v) => { let t = String(v); if (s.upper) t = t.toUpperCase(); return t.replace(s.key === 'top.number' ? /[^0-9]/g : /[^A-Z\u00C0-\u00D6\u00D8-\u00DD\u00E0-\u00F6\u00F8-\u00FD0-9 .'\-]/gi, '').slice(0, s.max); };
export function checkValue(s, v) {
  if (s.type === 'color') return (v === null && !!s.nullable) || (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v));
  if (s.type === 'options') return s.options.some((o) => o[0] === v);
  if (s.type === 'slider') return typeof v === 'number' && Number.isFinite(v) && v >= s.min && v <= s.max;
  if (s.type === 'toggle') return typeof v === 'boolean';
  return s.type === 'text' && typeof v === 'string' && v.length <= s.max && new RegExp(s.pattern).test(v);
}
export function defaultRecipe() { const r = { v: RECIPE_VERSION }; for (const s of allSections()) setPath(r, s.key, s.default); return r; }
/** The gray clay figure used for option tiles. It never shows a bowler's own choices. */
export function mannequinRecipe() { const r = defaultRecipe(); r.hair.style = 'bald'; r.top.style = 'tee'; r.face.boost = 0; return r; }

/** Version 1 recipes (the first Dux creator) keep loading: same person, new sculpt. */
const V1 = {
  shape: { softsquare: 'oval', wide: 'full' }, eyes: { bean: 'round', bright: 'big', smiley: 'smiling' }, brows: { worried: 'sloped' }, nose: { bean: 'bulb', tiny: 'button', round: 'bulb', pointy: 'pointed', upturned: 'snub', dots: 'button' },
  ears: { small: 'round', big: 'round', wide: 'stickout', pointy: 'pointed' }, mouth: { flat: 'calm', open: 'bigsmile', cat: 'smile' }, hair: { bangs: 'bobbangs', receding: 'recede' }, beard: { chinstrap: 'strap', sideburns: 'burns' }, marks: { 'mole-l': 'cheek-l', 'mole-r': 'cheek-r' },
};
function migrate(input) {
  if (input.v !== 1 && !(input.head && !input.face)) return input;
  const o = JSON.parse(JSON.stringify(input)), h = o.head || {}, m = (t, k) => (V1[t][k] || k);
  o.v = 2; o.face = { shape: m('shape', h.shape), age: h.age, width: h.width, length: h.length, jaw: typeof h.jaw === 'number' ? -h.jaw : undefined, chin: h.chin, cheeks: h.cheeks }; delete o.head;
  if (o.skin?.marks) { const k = o.skin.marks; if (V1.marks[k]) o.skin.mole = V1.marks[k]; else if (k !== 'none') o.skin.patch = k; delete o.skin.marks; }
  for (const [obj, key, t] of [[o.eyes, 'shape', 'eyes'], [o.brows, 'style', 'brows'], [o.nose, 'style', 'nose'], [o.mouth, 'style', 'mouth'], [o.hair, 'style', 'hair'], [o.facialHair, 'style', 'beard']]) if (obj?.[key]) obj[key] = m(t, obj[key]);
  if (o.ears?.style) { const e = o.ears.style; if (e === 'small') o.ears.size = Math.max(-1, (o.ears.size || 0) - 0.6); if (e === 'big') o.ears.size = Math.min(1, (o.ears.size || 0) + 0.8); o.ears.style = m('ears', e); }
  return o;
}
/** Fill gaps, clamp sliders, clean text, upgrade old versions; anything invalid falls back to its default. Never throws. */
export function normalizeRecipe(input) {
  const out = defaultRecipe(); if (!input || typeof input !== 'object') return out; const src = migrate(input);
  for (const s of allSections()) {
    const v = getPath(src, s.key); if (v === undefined) continue;
    if (checkValue(s, v)) setPath(out, s.key, v);
    else if (s.type === 'slider' && typeof v === 'number' && Number.isFinite(v)) setPath(out, s.key, clamp(v, s.min, s.max));
    else if (s.type === 'text' && typeof v === 'string') setPath(out, s.key, cleanText(s, v));
    else if (s.type === 'color' && typeof v === 'string' && /^#[0-9a-f]{3}$/i.test(v)) setPath(out, s.key, '#' + v.slice(1).split('').map((c) => c + c).join(''));
  }
  return out;
}
export function validateRecipe(r) {
  if (!r || typeof r !== 'object') return { ok: false, errors: ['recipe must be an object'] };
  const errors = r.v === RECIPE_VERSION ? [] : [`v: expected ${RECIPE_VERSION}`];
  for (const s of allSections()) { const v = getPath(r, s.key); if (v === undefined) errors.push(`${s.key}: missing`); else if (!checkValue(s, v)) errors.push(`${s.key}: invalid ${JSON.stringify(v)}`); }
  return { ok: errors.length === 0, errors };
}
/** JSON Schema (draft 2020-12) generated from REGISTRY. */
export function recipeSchema() {
  const root = { $schema: 'https://json-schema.org/draft/2020-12/schema', $id: 'https://duxbowling.com/schemas/avatar-recipe-v2.json', title: 'Dux bowler avatar recipe v2', type: 'object', required: ['v'], properties: { v: { const: RECIPE_VERSION } }, additionalProperties: false };
  for (const s of allSections()) {
    const ks = s.key.split('.'); let node = root;
    for (const k of ks.slice(0, -1)) { node.properties[k] ??= { type: 'object', properties: {}, required: [], additionalProperties: false }; if (!node.required.includes(k)) node.required.push(k); node = node.properties[k]; }
    const leaf = ks[ks.length - 1]; let sch;
    if (s.type === 'color') sch = { type: s.nullable ? ['string', 'null'] : 'string', pattern: '^#[0-9a-fA-F]{6}$' };
    else if (s.type === 'options') sch = { enum: s.options.map((o) => o[0]) }; else if (s.type === 'slider') sch = { type: 'number', minimum: s.min, maximum: s.max };
    else if (s.type === 'toggle') sch = { type: 'boolean' }; else sch = { type: 'string', maxLength: s.max, pattern: s.pattern };
    sch.title = s.label; sch.default = s.default; node.properties[leaf] = sch; node.required.push(leaf);
  }
  return root;
}

/* ------------------------------------------------------------------ recipe -> face numbers */
/**
 * Resolve presets + sliders into the numbers face.js and hair.js use. 0 is an average face. `boost` multiplies every
 * difference from average, which is how a caricature makes someone easier to recognize.
 */
export function faceNumbers(r) {
  const fs = FACE_SHAPES[r.face.shape] || {}, es = EYE_SHAPES[r.eyes.shape] || EYE_SHAPES.almond, ns = NOSES[r.nose.style] || {}, lp = LIPS[r.mouth.lips] || {}, br = BROWS[r.brows.style] || BROWS.soft;
  const g = 1 + 0.9 * r.face.boost, age = r.face.age, n = (a = 0, b = 0) => clamp((a + b) * g, -1.9, 1.9), kid = 1 - smooth(0.04, 0.34, age), old = smooth(0.56, 1, age), sz = 1.1 * (1 + 0.2 * clamp(r.eyes.size * g, -1.3, 1.5) + 0.12 * kid - 0.05 * old);
  return {
    kid, old, width: n(fs.width, r.face.width), length: n(fs.length, r.face.length), forehead: n(fs.forehead, 0.35 * r.face.forehead), brow_h: n(0, r.face.forehead), bones: n(fs.bones, r.face.bones), cheeks: n(fs.cheeks, r.face.cheeks), cheek_lift: 0,
    jaw: n(fs.jaw, r.face.jaw), square: clamp((fs.square || 0) * g + 0.2 * r.face.jaw, -1, 1.2), chin: n(fs.chin, r.face.chin), chin_w: clamp((fs.chin_w || 0) * g, -1, 1.3), cleft: r.face.cleft ? 0.9 : 0, double_chin: clamp((fs.double_chin || 0) + r.face.doubleChin, 0, 1.2), ridge: n(fs.ridge, 0),
    eye_x: n(0, r.eyes.spacing), eye_y: n(0, r.eyes.height), eye_scale: Math.max((es.scale || 1) * (0.5 + 0.5 * sz), es.w * sz / 0.172), eye_deep: (es.deep || 0) * g * 0.8 + 0.3 * old, eye_w: es.w * sz, eye_t: es.t * sz * (1 - 0.16 * old), eye_b: es.b * sz, eye_in: es.in || 0, eye_out: (es.out || 0) - 0.006 * old, eye_peak: es.peak ?? 0.47, eye_low: 0.55,
    eye_round: es.round ?? 0.8, eye_flat: clamp((es.flat || 0) + 0.35 * old, 0, 1), eye_tilt: (es.tilt ?? 2) + 9 * clamp(r.eyes.tilt * g, -1.5, 1.5) - 2 * old, crease: es.crease ?? 0.8, iris: (es.iris ?? 0.5) * (1 + 0.1 * kid), bags: clamp(r.eyes.bags + 0.6 * old * r.face.lines * 2, 0, 1),
    nose_size: n(ns.size, r.nose.size), nose_w: n(ns.w, r.nose.width), nose_l: n(ns.l, r.nose.length), nose_y: -n(0, r.nose.height), nose_bridge: n(ns.bridge, 0), nose_bridge_w: n(ns.bridge_w, 0.3 * r.nose.width), nose_hump: n(ns.hump, 0), nose_tip: n(ns.tip, 0), nose_up: n(ns.up, 0), nose_out: n(ns.out, 0),
    mouth_w: n(lp.w, r.mouth.width), mouth_y: -n(0, r.mouth.height), mouth_curl: 0, lips: n(lp.lips, r.mouth.fullness), lip_top: lp.lip_top || 0, bow: lp.bow ?? 1, dimples: r.face.dimples ? 0.9 : 0, folds: 0, lines: 2 * r.face.lines,
    brow: br, brow_x: n(0, r.brows.spacing), brow_y: n(0, r.brows.height), brow_tilt: n(0, r.brows.angle), brow_th: clamp(r.brows.thickness * g, -1.4, 1.9) + 0.15 * old,
    ear: EARS[r.ears.style] || {}, ear_s: (1 + 0.32 * clamp(r.ears.size * g, -1.2, 1.6)) * (1 + 0.1 * old), ear_out: n(0, r.ears.out), ear_y: 0,
    hairline: HAIRLINES[r.hair.line] || {}, hair_line_y: r.hair.lineHeight, hair_vol: r.hair.volume, hair_len: r.hair.length, hair_flip: r.hair.flip,
  };
}

/* ------------------------------------------------------------------ telling bowlers apart */
function lab(hex) { // OKLab
  const f = (i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }, r = f(1), g = f(3), b = f(5);
  const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0514 * b), m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b), s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.6300 * b);
  return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
}
export const colorDistance = (a, b) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
const effHair = (r) => { const c = lab(r.hair.color), k = r.hair.gray; return [c[0] + (0.88 - c[0]) * k, c[1] * (1 - k), c[2] * (1 - k)]; };
/** How different two bowlers look, 0 = twins, ~1 = nobody would mix them up. Weights follow what people notice first. */
export function lookDistance(a, b) {
  const A = faceNumbers(a), B = faceNumbers(b), d = (k) => Math.abs((A[k] || 0) - (B[k] || 0)); let s = 0;
  const hatA = a.hat.style, hatB = b.hat.style, ha = effHair(a), hb = effHair(b), bald = (r) => HAIR[r.hair.style]?.none;
  s += a.hair.style === b.hair.style ? 0 : HAIR[a.hair.style]?.group === HAIR[b.hair.style]?.group ? 0.16 : 0.28;
  if (!bald(a) && !bald(b)) s += Math.min(0.24, 0.55 * Math.hypot(ha[0] - hb[0], ha[1] - hb[1], ha[2] - hb[2]));
  s += Math.min(0.28, 0.75 * colorDistance(a.skin.tone, b.skin.tone));
  s += hatA === hatB ? (hatA === 'none' ? 0 : Math.min(0.1, 0.3 * colorDistance(a.hat.color, b.hat.color))) : 0.2; s += a.glasses.style === b.glasses.style ? 0 : a.glasses.style === 'none' || b.glasses.style === 'none' ? 0.15 : 0.07;
  s += a.facialHair.style === b.facialHair.style ? 0 : a.facialHair.style === 'none' || b.facialHair.style === 'none' ? 0.17 : 0.09;
  s += 0.05 * (d('width') + d('length')) + 0.028 * (d('jaw') + d('cheeks') + d('chin')) + 0.14 * Math.abs(a.face.age - b.face.age) + (a.brows.style === b.brows.style ? 0 : 0.045) + 0.035 * (d('brow_th') + d('brow_y')) + (a.eyes.shape === b.eyes.shape ? 0 : 0.045) + 0.03 * (d('eye_x') + 2 * Math.abs(a.eyes.size - b.eyes.size)) + (a.nose.style === b.nose.style ? 0 : 0.04) + 0.03 * (d('nose_size') + d('nose_w')) + 0.02 * (d('mouth_w') + d('lips')) + (a.mouth.style === b.mouth.style ? 0 : 0.03);
  s += a.top.style === b.top.style ? 0 : 0.05; s += Math.min(0.1, 0.22 * colorDistance(a.top.color, b.top.color)); s += 0.04 * (Math.abs(a.body.build - b.body.build) + Math.abs(a.body.height - b.body.height)) / 2;
  return 1 - Math.exp(-1.1 * s); // 0 = twins, under 0.2 = easy to mix up on a leaderboard, typical strangers 0.55 to 0.75
}
/** Closest look-alikes among others (same league, same center). list: [{ id, recipe }]. Below ~0.2 people get confused. */
export function lookAlikes(recipe, list, max = 0.2) { return list.map((o) => ({ id: o.id, distance: lookDistance(recipe, normalizeRecipe(o.recipe)) })).filter((o) => o.distance < max).sort((x, y) => x.distance - y.distance); }
/** Friendly ideas for standing out, given how the bowler looks now. */
export function standOutIdeas(r) {
  const t = []; if (r.hat.style === 'none') t.push({ part: 'hat', text: 'Add a hat' }); if (r.glasses.style === 'none') t.push({ part: 'glasses', text: 'Try some glasses' });
  if (!r.top.name) t.push({ part: 'shirt', text: 'Put your name on your shirt' }); if (r.face.boost < 0.6) t.push({ part: 'shape', text: 'Turn up your features' }); if (!r.hair.highlight && !HAIR[r.hair.style]?.none) t.push({ part: 'haircolor', text: 'Add highlights' }); t.push({ part: 'shirt', text: 'Pick a bolder shirt color' }); return t.slice(0, 3);
}

/* ------------------------------------------------------------------ random bowlers and starters */
function rng(seed) { let s = (seed >>> 0) || 1; const n = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 1000003) / 1000003; }; for (let i = 0; i < 8; i++) n(); return n; }
const NATURAL_HAIR = PALETTES.hair.slice(0, 13);
/** A believable random bowler. */
export function randomRecipe(seed = 1) {
  const R = rng(Math.imul(seed + 11, 2654435761)), pick = (a) => a[Math.floor(R() * a.length)], bell = (k = 1) => Math.round((R() + R() + R() - 1.5) / 1.5 * k * 20) / 20, r = defaultRecipe(), si = Math.floor(R() * 14), age = Math.round((0.12 + 0.86 * R()) * 50) / 50, fem = R() < 0.5, coily = si > 7 ? R() < 0.72 : R() < 0.08;
  r.skin.tone = PALETTES.skin[si]; if (R() < 0.18 && si < 6) r.skin.freckles = pick(['light', 'medium', 'lots']); if (R() < 0.2) r.skin.blush = 'soft'; if (R() < 0.12) r.skin.mole = pick(['cheek-l', 'cheek-r', 'lip-l', 'lip-r', 'chin']);
  Object.assign(r.face, { shape: pick(Object.keys(FACE_SHAPES)), age, width: bell(0.6), length: bell(0.6), jaw: bell(0.5) - (fem ? 0.15 : 0), chin: bell(0.6), cheeks: bell(0.6), bones: bell(0.5), forehead: bell(0.5), boost: 0.25, dimples: R() < 0.1, cleft: R() < 0.07 });
  Object.assign(r.eyes, { shape: pick(Object.keys(EYE_SHAPES).filter((k) => k !== 'button')), color: si < 5 ? pick(PALETTES.eyes.slice(1, 10)) : pick(PALETTES.eyes.slice(0, 4)), size: bell(0.6), spacing: bell(0.6), height: bell(0.4), tilt: bell(0.5), lashes: fem ? pick(['short', 'long']) : 'none' });
  Object.assign(r.brows, { style: pick(Object.keys(BROWS).filter((k) => !['none', 'uni'].includes(k))), thickness: bell(0.6) - (fem ? 0.2 : 0), height: bell(0.6), spacing: bell(0.4), angle: bell(0.5) });
  Object.assign(r.nose, { style: pick(Object.keys(NOSES)), size: bell(0.5), width: bell(0.5), length: bell(0.5) }); Object.assign(r.mouth, { style: pick(['smile', 'smile', 'grin', 'bigsmile', 'calm', 'smirk']), lips: pick(Object.keys(LIPS)), width: bell(0.6), fullness: bell(0.6) }); if (fem && R() < 0.3) r.mouth.lip = pick(PALETTES.lips.slice(0, 6));
  Object.assign(r.ears, { style: pick(['round', 'round', 'lobes', 'attached', 'stickout', 'flat']), size: bell(0.5), out: bell(0.5) });
  const g = (id) => HAIR[id].group, all = Object.keys(HAIR), pool = age < 0.2 ? all.filter((k) => !['thin'].includes(g(k)) && !['bouffant', 'setcurls'].includes(k)) : fem ? all.filter((k) => ['medium', 'long', 'up'].includes(g(k)) || k === 'pixie') : all.filter((k) => ['short'].includes(g(k)) || ['curtains', 'mullet', 'rocker', 'lowpony', 'shag'].includes(k) || (age > 0.45 && g(k) === 'thin'));
  r.hair.style = coily ? pick(all.filter((k) => g(k) === 'curly' && (fem || !['puffs', 'puff', 'longcurls'].includes(k))).concat(fem ? ['bun'] : ['buzz', 'fade', 'bald'])) : pick(pool.filter((k) => k !== 'mohawk' || R() < 0.3)); if (fem && age > 0.72 && R() < 0.5) r.hair.style = pick(['setcurls', 'bouffant', 'bob', 'pixie', 'lowbun']);
  r.hair.color = si > 7 ? pick(NATURAL_HAIR.slice(0, 3)) : pick(NATURAL_HAIR); if (R() < 0.05) r.hair.color = pick(PALETTES.hair.slice(16)); r.hair.gray = age > 0.62 ? Math.round(clamp((age - 0.55) * 2.4 * R() * 1.4, 0, 1) * 20) / 20 : 0; r.hair.volume = bell(0.6); r.hair.length = bell(0.7); r.hair.flip = R() < 0.4; if (!fem && age > 0.4 && R() < 0.3) r.hair.line = pick(['high', 'receding', 'widow']); if (R() < 0.12) { r.hair.highlight = pick(PALETTES.hair); r.hair.highlightStyle = pick(['streaks', 'front', 'ombre', 'tips']); }
  if (!fem && age > 0.28 && R() < 0.55) r.facialHair.style = pick(Object.keys(FACIAL_HAIR).filter((k) => k !== 'none' && k !== 'wizard')); r.facialHair.gray = r.hair.gray;
  if (R() < 0.3 + 0.25 * age) { r.glasses.style = pick(Object.keys(GLASSES).filter((k) => !['none', 'pince', 'sport'].includes(k))); r.glasses.frame = pick(PALETTES.frames); } if (R() < 0.2) { r.hat.style = pick(['cap', 'backcap', 'trucker', 'beanie', 'visor', 'bucket', 'flatcap', 'headband']); r.hat.color = pick(PALETTES.fabric); r.hat.color2 = pick(PALETTES.fabric); }
  if (fem && R() < 0.5) { r.extras.earrings = pick(['studs', 'hoops', 'bighoops', 'drops']); r.extras.earringColor = pick(PALETTES.metal); } if (age > 0.8 && R() < 0.3) r.extras.hearingAid = pick(['left', 'right', 'both']);
  Object.assign(r.top, { style: pick(Object.keys(TOPS).filter((k) => k !== 'suit' && k !== 'tank')), color: pick(PALETTES.fabric), color2: pick(PALETTES.fabric), color3: pick(PALETTES.fabric) }); r.bottom.style = pick(fem ? Object.keys(BOTTOMS) : ['slacks', 'jeans', 'joggers', 'shorts']); r.bottom.color = pick(['#3a3e47', '#1b2a4e', '#39598b', '#c5a272', '#17181b', '#69482f']);
  r.shoes.style = pick(Object.keys(SHOES)); r.shoes.color = pick(PALETTES.fabric); r.shoes.color2 = pick(PALETTES.fabric); Object.assign(r.body, { height: bell(0.9), build: bell(0.9), shoulders: bell(0.6) - (fem ? 0.25 : 0), belly: bell(0.9), chest: fem && age > 0.25 ? Math.round((0.3 + 0.5 * R()) * 20) / 20 : 0, hips: fem && age > 0.25 ? Math.round((0.3 + 0.5 * R()) * 20) / 20 : 0 });
  Object.assign(r.gear, { ball: pick(['duckpin', 'duckpin', 'candlepin', 'fivepin', 'tenpin']), ballColor: pick(PALETTES.ball), ballColor2: pick(PALETTES.ball), finish: pick(Object.keys(FINISHES)) }); return normalizeRecipe(r);
}
/** Merge a partial recipe onto the defaults. */
export function fromPartial(p) { const m = (a, b) => { for (const k of Object.keys(b)) { if (b[k] && typeof b[k] === 'object') m((a[k] ??= {}), b[k]); else a[k] = b[k]; } return a; }; return normalizeRecipe(m(defaultRecipe(), JSON.parse(JSON.stringify(p)))); }

/* ------------------------------------------------------------------ starter bowlers: finished people to begin from, never a blank face */
export const STARTERS = {
  league: { label: 'League night', recipe: { skin: { tone: '#dba07a' }, hair: { style: 'sidepart', color: '#45301f' }, facialHair: { style: 'stubble' }, top: { style: 'bowling', name: 'ACE' } } },
  champ: { label: 'Champ', recipe: { skin: { tone: '#74422b' }, face: { shape: 'round', age: 0.32 }, eyes: { shape: 'big', color: '#3d2617' }, nose: { style: 'wide' }, mouth: { lips: 'full', style: 'grin' }, hair: { style: 'curlytop', color: '#15100e' }, top: { style: 'jersey', color: '#d8372c', color2: '#f5f3ee', color3: '#1b2a4e', name: 'CHAMP', number: '12' }, bottom: { style: 'shorts', color: '#1b2a4e' }, shoes: { style: 'sneakers', color: '#d8372c', color2: '#f5f3ee' } } },
  sunny: { label: 'Sunny', recipe: { skin: { tone: '#f3cdb2', freckles: 'light' }, face: { shape: 'heart', age: 0.34 }, eyes: { shape: 'smiling', color: '#3c74b8', lashes: 'long' }, brows: { style: 'arched' }, nose: { style: 'button' }, mouth: { style: 'bigsmile' }, hair: { style: 'ponytail', color: '#caa063' }, body: { shoulders: -0.5, chest: 0.45, hips: 0.5 }, top: { style: 'polo', color: '#149a8c', color3: '#f3c63f' }, bottom: { style: 'skirt', color: '#1b2a4e' }, shoes: { style: 'sneakers', color: '#f3c63f', color2: '#f5f3ee' }, gear: { ballColor: '#149a8c', ballColor2: '#f5f3ee' } } },
  oldschool: { label: 'Old school', recipe: { skin: { tone: '#eabf9f' }, face: { shape: 'pear', age: 0.88 }, eyes: { shape: 'hooded', color: '#5b7f9c' }, nose: { style: 'bulb' }, ears: { style: 'lobes', size: 0.5 }, hair: { style: 'horseshoe', color: '#6b4a32', gray: 0.95 }, facialHair: { style: 'chevron', gray: 0.95 }, brows: { style: 'bushy' }, glasses: { style: 'square', frame: '#573722' }, body: { belly: 0.7, height: -0.3 }, top: { style: 'cardigan', color: '#7c1d2a', color2: '#eee3cc', color3: '#c5a272' } } },
  captain: { label: 'Captain', recipe: { skin: { tone: '#8f5735' }, face: { shape: 'heart', age: 0.42 }, eyes: { shape: 'upturned', color: '#3d2617', lashes: 'long' }, brows: { style: 'rounded', height: 0.3 }, nose: { style: 'wide', size: -0.3 }, mouth: { style: 'bigsmile', lips: 'full', lip: '#a32035' }, hair: { style: 'afro', color: '#17120f' }, extras: { earrings: 'bighoops' }, body: { shoulders: -0.3, chest: 0.6, hips: 0.7 }, top: { style: 'bowling', color: '#6a3da0', color2: '#f3c63f', color3: '#f5f3ee', name: 'QUEEN' }, bottom: { style: 'jeans', color: '#24344f' }, gear: { ballColor: '#6a3da0', ballColor2: '#f3c63f' } } },
  chill: { label: 'Chill', recipe: { skin: { tone: '#5f3423' }, face: { shape: 'long', age: 0.36 }, eyes: { shape: 'sleepy' }, nose: { style: 'wide' }, mouth: { style: 'smirk' }, hair: { style: 'longlocs', color: '#2b1d14' }, facialHair: { style: 'short' }, top: { style: 'hoodie', color: '#3a3e47', color2: '#ff7a2f', color3: '#ff7a2f' }, bottom: { style: 'joggers', color: '#17181b' }, shoes: { style: 'hightops', color: '#f5f3ee', color2: '#ff7a2f' } } },
  bright: { label: 'Bright', recipe: { skin: { tone: '#e8b48c' }, face: { shape: 'round', age: 0.3 }, eyes: { shape: 'monolid', color: '#2d1c12' }, brows: { style: 'straight' }, nose: { style: 'flat' }, mouth: { style: 'grin' }, hair: { style: 'bobbangs', color: '#17120f' }, glasses: { style: 'round', frame: '#d8372c' }, body: { shoulders: -0.5, height: -0.3 }, top: { style: 'tee', color: '#ff7a2f', color2: '#f5f3ee', color3: '#1d5fa3' }, bottom: { style: 'jeans', color: '#39598b' }, shoes: { style: 'sneakers', color: '#f5f3ee', color2: '#1d5fa3' } } },
  lumber: { label: 'Big swing', recipe: { skin: { tone: '#efc3a4' }, face: { shape: 'square', age: 0.42 }, eyes: { shape: 'deepset', color: '#4f7a4a' }, brows: { style: 'thick' }, nose: { style: 'roman' }, hair: { style: 'slick', color: '#8a3f1d' }, facialHair: { style: 'full' }, body: { build: 0.8, height: 0.7, shoulders: 0.6 }, top: { style: 'flannel', color: '#b3202a', color2: '#17181b', color3: '#f5f3ee' }, bottom: { style: 'jeans', color: '#39598b' }, gear: { ball: 'tenpin', ballColor: '#b3202a' } } },
  charm: { label: 'Lucky charm', recipe: { skin: { tone: '#c68a5e' }, face: { shape: 'full', age: 0.84 }, eyes: { shape: 'downturned', color: '#4a2d1a', lashes: 'short' }, brows: { style: 'thin' }, nose: { style: 'soft', size: 0.3 }, mouth: { lip: '#c23a4b' }, hair: { style: 'setcurls', color: '#6b4a32', gray: 0.8 }, glasses: { style: 'cateye', frame: '#7c1d2a' }, extras: { earrings: 'drops' }, body: { height: -0.7, build: 0.3, chest: 0.6, hips: 0.6, belly: 0.3 }, top: { style: 'cardigan', color: '#d95f8c', color2: '#f5f3ee', color3: '#f3c63f' }, bottom: { style: 'longskirt', color: '#3a3e47' } } },
  sharp: { label: 'Sharp shooter', recipe: { skin: { tone: '#d8a27c' }, face: { shape: 'oval', age: 0.36 }, eyes: { shape: 'almond', color: '#4a2d1a', lashes: 'long' }, brows: { style: 'arched' }, nose: { style: 'straight' }, hat: { style: 'wrap', color: '#149a8c' }, body: { shoulders: -0.4, chest: 0.3, hips: 0.3 }, top: { style: 'quarterzip', color: '#1b2a4e', color2: '#ff7a2f', color3: '#f5f3ee' }, bottom: { style: 'longskirt', color: '#1b2a4e' }, gear: { ball: 'candlepin', ballColor: '#149a8c', ballColor2: '#f5f3ee' } } },
  closer: { label: 'Closer', recipe: { skin: { tone: '#b57a4e' }, face: { shape: 'long', age: 0.46 }, eyes: { shape: 'almond', color: '#3d2617' }, brows: { style: 'thick' }, nose: { style: 'hooked' }, hat: { style: 'turban', color: '#ff7a2f', color2: '#e5641c' }, hair: { color: '#17120f' }, facialHair: { style: 'full' }, top: { style: 'polo', color: '#1b2a4e', color2: '#f5f3ee', color3: '#ff7a2f' } } },
  kid: { label: 'Bumper boss', recipe: { skin: { tone: '#f3cdb2', freckles: 'medium' }, face: { shape: 'round', age: 0.05 }, eyes: { shape: 'round', color: '#3c74b8' }, nose: { style: 'snub' }, mouth: { style: 'grin', teeth: 'missing' }, hair: { style: 'messy', color: '#a9562a' }, body: { height: -0.8 }, top: { style: 'tee', color: '#f3c63f', color2: '#1d5fa3', color3: '#d8372c' }, bottom: { style: 'jeans', color: '#39598b' }, shoes: { style: 'sneakers', color: '#d8372c', color2: '#f5f3ee' }, gear: { ball: 'duckpin', ballColor: '#1d5fa3', ballColor2: '#f3c63f' } } },
};
export const starterRecipe = (id) => (STARTERS[id] ? fromPartial(STARTERS[id].recipe) : defaultRecipe());
