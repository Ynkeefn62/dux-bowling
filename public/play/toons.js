/*
 * toons.js: the cast and the paint for the lane screens (show.js). Everything is drawn here in code, on a plain 2D canvas, so the same
 * pictures work on a phone, a TV or a real screen over a real lane.
 *
 * The look: a 1970s Saturday morning. Flat color, a thick ink line, and stripes that trail behind anything that moves. The pins are the
 * pins of the game being played: tall ones for tenpin, short ones for duckpin, a rubber ring where there is one, a crown on the king.
 *
 * Sizes are in stage units: the short side of the screen is always 1080.
 */
import { FORMS } from './forms.js';

export const INK = '#12172e', P = { night: '#141a30', navy: '#1f2a57', blue: '#1d5fa3', sky: '#3b8fd0', teal: '#149a8c', mint: '#86d6c4', cream: '#fbeed1', paper: '#efe2c4', sand: '#e6cf9f', yellow: '#f3c63f', gold: '#dc9a27', orange: '#e8834a', ember: '#d96a29', rust: '#a4451a', red: '#d8372c', pink: '#f2ab95', white: '#fffaf0', grass: '#4f9d57', wood: '#c98e4e' };
export const STRIPES = [P.rust, P.ember, P.orange, P.yellow];
export const SOLID = '"Dux Stripe Solid", ui-sans-serif, sans-serif', READ = 'Nunito, ui-sans-serif, system-ui, sans-serif';
const TAU = Math.PI * 2;

/* ------------------------------------------------------------------ time and chance */
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, u) => a + (b - a) * u;
/** How far through a beat we are: 0 before it starts at `a`, 1 once `len` seconds have gone by. */
export const beat = (t, a, len) => clamp((t - a) / len);
export const E = {
  out: (u) => 1 - (1 - u) ** 3, in: (u) => u ** 3, io: (u) => (u < 0.5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2), hop: (u) => 4 * u * (1 - u),
  back: (u, s = 2) => { const v = u - 1; return v * v * ((s + 1) * v + s) + 1; },
  spring: (u) => (u >= 1 ? 1 : 1 - Math.exp(-6 * u) * Math.cos(u * 15)),
  bounce: (u) => { const n = 7.5625, d = 2.75; return u < 1 / d ? n * u * u : u < 2 / d ? n * (u -= 1.5 / d) * u + 0.75 : u < 2.5 / d ? n * (u -= 2.25 / d) * u + 0.9375 : n * (u -= 2.625 / d) * u + 0.984375; },
};
/** The same "random" number for the same n, so every screen at a lane shows the same picture. */
export const chance = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/* ------------------------------------------------------------------ paper */
const make = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.ceil(w)), height: Math.max(1, Math.ceil(h)) });
const shelf = new Map(), BLANK = { cv: null }; let held = 0, later = null; const ROOM = 11e6; // about 44 MB of finished pictures
const store = (key, w, h, k, paint) => { const cv = make(w * k, h * k), c = cv.getContext('2d'); c.scale(k, k); paint(c); const s = { cv, w, h }; shelf.set(key, s); held += cv.width * cv.height; for (const [old, o] of shelf) { if (held < ROOM || old === key) break; held -= o.cv.width * o.cv.height; o.cv.width = o.cv.height = 0; shelf.delete(old); } return s; };
/** Draw something once and keep it. paint(c) works in the given size; k is pixels per unit. */
export function keep(key, w, h, k, paint) {
  key += '|' + k.toFixed(2); const s = shelf.get(key); if (s) { if (shelf.size > 40) { shelf.delete(key); shelf.set(key, s); } return s; }
  if (later) { if (!later.has(key)) later.set(key, () => { if (!shelf.has(key)) store(key, w, h, k, paint); }); return { cv: (BLANK.cv ||= make(1, 1)), w, h }; } return store(key, w, h, k, paint);
}
/** Run some drawing without doing it, and get back a list of the pictures it would have had to make first. */
export function gather(fn) { later = new Map(); try { fn(); } catch (e) { console.warn('[show]', e); } const q = [...later.values()]; later = null; return q; }
export const forget = () => { shelf.clear(); held = 0; };
/** Run a drawing somewhere: moved, turned and scaled. */
export function put(c, x, y, { r = 0, s = 1, sx = 1, sy = 1, a = 1, skew = 0 } = {}, fn) { if (s <= 0 || a <= 0) return; c.save(); c.translate(x, y); if (r) c.rotate(r); if (skew) c.transform(1, 0, skew, 1, 0, 0); c.scale(s * sx, s * sy); if (a < 1) c.globalAlpha *= a; fn(c); c.restore(); }
/** Fill a shape with a thick ink line around it. Several shapes together share one outline, so a head and a body read as one animal. */
export function cut(c, fill, w, ...shapes) { c.lineJoin = c.lineCap = 'round'; c.strokeStyle = INK; c.lineWidth = w * 2; for (const s of shapes) { c.beginPath(); s(c); c.stroke(); } for (const s of shapes) { c.beginPath(); s(c); c.fillStyle = fill; c.fill(); } }
export const circle = (x, y, r) => (c) => { c.moveTo(x + r, y); c.arc(x, y, r, 0, TAU); }, oval = (x, y, a, b, r = 0) => (c) => { c.moveTo(x + a * Math.cos(r), y + a * Math.sin(r)); c.ellipse(x, y, a, b, r, 0, TAU); };
export const slab = (x, y, w, h, r = 0) => (c) => c.roundRect(x, y, w, h, r), shape = (...p) => (c) => { p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
export function star(n, R, r, turn = 0) { return (c) => { for (let i = 0; i < n * 2; i++) { const a = turn + (i * Math.PI) / n - Math.PI / 2, q = i % 2 ? r : R; i ? c.lineTo(Math.cos(a) * q, Math.sin(a) * q) : c.moveTo(Math.cos(a) * q, Math.sin(a) * q); } c.closePath(); }; }
export const dab = (c, fill, s) => { c.beginPath(); s(c); c.fillStyle = fill; c.fill(); };
export const line = (c, col, w, s) => { c.beginPath(); s(c); c.strokeStyle = col; c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; c.stroke(); };

/* ------------------------------------------------------------------ lettering */
const LOOKS = {
  hero: { face: P.cream, deep: [P.yellow, P.orange, P.ember, P.rust] }, cool: { face: P.cream, deep: [P.mint, P.teal, P.blue, '#173a78'] }, hot: { face: P.yellow, deep: [P.orange, P.ember, P.red, '#8c1d1a'] },
  sad: { face: P.cream, deep: ['#8fa3cf', '#6579b0', '#46588f', '#2f3d6d'] }, gold: { face: '#ffe9a6', deep: [P.yellow, P.gold, '#b06f1b', '#7a4310'] }, green: { face: P.cream, deep: ['#b6dd8a', '#74b55a', P.grass, '#2f6b3d'] },
};
const ruler = { c: null }; const wide = (ch, size) => { ruler.c ||= make(4, 4).getContext('2d'); ruler.c.font = `${size}px ${SOLID}`; return ruler.c.measureText(ch).width; };
/**
 * One letter, cut from thick board, in two layers: `back` is the ink and the stripes down its side, `front` is its face. All the backs of
 * a word go down before the faces, so no letter covers its neighbor. Kept, so a whole word costs a few pictures a frame.
 */
function glyph(ch, size, look, k, front) {
  const L = LOOKS[look], d = size * 0.05, n = L.deep.length, w = wide(ch, size), pad = size * 0.24; return { pad, ...keep(`g${front ? 'f' : 'b'}${ch}${Math.round(size)}${look}`, w + pad * 2 + d * n, size * 1.34 + d * n, k, (c) => {
    c.font = `${size}px ${SOLID}`; c.textBaseline = 'alphabetic'; c.lineJoin = 'round'; const x = pad, y = size * 1.02; c.strokeStyle = INK;
    if (front) { c.lineWidth = size * 0.05; c.strokeText(ch, x, y); c.fillStyle = L.face; c.fillText(ch, x, y); return; }
    c.lineWidth = size * 0.15; for (let i = n; i >= 0; i--) c.strokeText(ch, x + d * i, y + d * i); for (let i = n; i > 0; i--) { c.fillStyle = L.deep[i - 1]; c.fillText(ch, x + d * i, y + d * i); c.fillText(ch, x + d * (i - 0.5), y + d * (i - 0.5)); }
  }) };
}
const GAP = 0.05, KERN = { LV: -0.13, LT: -0.11, LY: -0.12, AT: -0.06, TA: -0.06, AV: -0.07, PA: -0.05, TT: 0.01 }; // between letters, for the ink line; and pairs that would look too far apart
const nudge = (a, b) => KERN[a + b] || 0;
/** How wide a word is at size 1. */
export const span = (text) => [...String(text).toUpperCase()].reduce((a, ch, i, all) => a + wide(ch, 100) / 100 + GAP + nudge(ch, all[i + 1]), 0);
const LEAN = -Math.tan((12 * Math.PI) / 180); // the one slant everything on these screens uses
/**
 * A big word, centered on x, sitting on y. `t` is seconds since it began.
 * bare: center on the letters alone, for a letter that is a character.
 * how: 'slam' (each letter lands from far away), 'pop', 'drop' (falls and bounces), 'wave' (pop, then ripples), 'still'
 */
export function word(c, k, text, x, y, size, { look = 'hero', how = 'slam', t = 9, max = 1e9, step = 0.055, lean = LEAN, arc = 0, bare = false } = {}) {
  text = String(text).toUpperCase(); const full = span(text); size = Math.min(size, max / (full + 0.32)); const n = text.length, all = []; let at = x - ((full + (bare ? -GAP : 0.16)) * size) / 2; // the stripes hang off the right side, so balance them (bare: center the letter itself)
  [...text].forEach((ch, i) => {
    const w = wide(ch, size), T = t - i * step, mid = at + w / 2; at += w + size * (GAP + nudge(ch, text[i + 1])); if (ch === ' ' || T <= 0) return; let s = 1, dy = 0, r = 0, a = 1;
    if (how === 'slam') { const u = beat(T, 0, 0.17); s = lerp(3.4, 1, u * u); a = clamp(u * 2.4); if (u >= 1) s = 1 + 0.12 * Math.sin(beat(T, 0.17, 0.2) * Math.PI) * (1 - beat(T, 0.17, 0.2)); } else if (how === 'pop') s = E.back(beat(T, 0, 0.32), 3); else if (how === 'drop') { dy = -(1 - E.bounce(beat(T, 0, 0.62))) * size * 3.2; a = clamp(T * 8); } else if (how === 'wave') { s = E.back(beat(T, 0, 0.3), 3); dy = Math.sin(t * 7 - i * 0.75) * size * 0.07 * beat(T, 0.25, 0.3); r = Math.sin(t * 7 - i * 0.75 + 1) * 0.05; }
    const v = (i - (n - 1) / 2) / n, off = arc ? arc * v * v * size * 4 : 0; all.push({ ch, w, x: mid, y: y + dy + off - size * 0.36, o: { s, r: r + arc * v * 0.9, a, skew: lean } });
  });
  for (const front of [false, true]) for (const q of all) { const g = glyph(q.ch, size, look, k, front); put(c, q.x, q.y, q.o, () => c.drawImage(g.cv, -q.w / 2 - g.pad, -size * 0.66, g.w, g.h)); }
  return { size, width: full * size };
}
/** A line of reading under the big word, on a ribbon so it reads over anything. */
export function ribbon(c, text, x, y, size, { t = 9, max = 1e9, fill = P.night, ink = P.cream, tail = P.orange } = {}) {
  if (!text || t <= 0) return; const u = E.back(beat(t, 0, 0.3), 1.6); c.save(); c.font = `800 ${size}px ${READ}`; let w = c.measureText(text).width; if (w > max - size * 1.8) { size *= (max - size * 1.8) / w; c.font = `800 ${size}px ${READ}`; w = c.measureText(text).width; } const h = size * 1.7, q = h * 0.21, W = (w + size * 1.8) * u;
  if (W > 8) { c.translate(x, y); cut(c, tail, size * 0.1, shape([-W / 2 - q + size * 0.12, h * 0.62], [W / 2 - q + size * 0.12, h * 0.62], [W / 2 + q + size * 0.12, -h * 0.38], [-W / 2 + q + size * 0.12, -h * 0.38])); cut(c, fill, size * 0.1, shape([-W / 2 - q, h / 2], [W / 2 - q, h / 2], [W / 2 + q, -h / 2], [-W / 2 + q, -h / 2])); if (u > 0.55) { c.globalAlpha *= beat(u, 0.55, 0.3); c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'middle'; const k = Math.min(1, u); c.scale(k, k); c.fillText(text, 0, size * 0.06); } } c.restore(); // the words grow with it, so they never hang over the ends
}

/* ------------------------------------------------------------------ pins with faces */
const HEAD = { tenpin: 0.43, duckpin: 0.45, rbduck: 0.55, candlepin: 0.62, fivepin: 0.5, ninepin: 0.42, texas9: 0.43 }; // where a face goes, as a share of the height
/** The outline of one side as a smooth line: points a twentieth of the way apart instead of a dozen measured heights. */
const smooth = (o) => { const out = []; for (let i = 0; i < o.length - 1; i++) { const p = [o[Math.max(0, i - 1)], o[i], o[i + 1], o[Math.min(o.length - 1, i + 2)]]; for (let j = 0; j < 6; j++) { const u = j / 6, f = (n) => 0.5 * (2 * p[1][n] + (p[2][n] - p[0][n]) * u + (2 * p[0][n] - 5 * p[1][n] + 4 * p[2][n] - p[3][n]) * u * u + (3 * p[1][n] - p[0][n] - 3 * p[2][n] + p[3][n]) * u ** 3); out.push([f(0), Math.max(0, f(1))]); } } out.push(o[o.length - 1]); return out; };
const widest = (o) => Math.max(...o.map((q) => q[1])), at = (o, h) => { for (let i = 1; i < o.length; i++) if (o[i][0] >= h) { const [a, b] = [o[i - 1], o[i]]; return (a[1] + ((b[1] - a[1]) * (h - a[0])) / (b[0] - a[0] || 1)) / 2; } return 0; };
/** Any form's pin, 400 units tall, base at 0,0. look: 'plain' | 'king'. */
function pinBody(form, look, k) {
  const p = FORMS[form].pin, o = smooth(p.outline), u = 400 / p.h, R = (Math.max(widest(o), p.band ? p.band[2] * 2 : 0) / 2) * u, m = 26; return { R, ...keep(`pin${form}${look}`, R * 2 + m * 2, 400 + m * 2 + 60, k, (c) => {
    c.translate(R + m, 400 + m + 60); const body = (d = 0) => (q) => { o.forEach(([h, w], i) => (i ? q.lineTo((w / 2) * u + d, -h * u) : q.moveTo((w / 2) * u + d, -h * u))); for (let i = o.length - 1; i >= 0; i--) q.lineTo((-o[i][1] / 2) * u + d, -o[i][0] * u); q.closePath(); };
    const king = look === 'king', light = king ? '#e4483a' : '#fff8ea', dark = king ? '#a8261d' : '#e3cda0', red = king ? '#ffe39a' : P.ember, ring = (h0, h1, col) => { const a = at(o, h0) * u, b = at(o, h1) * u, s = 0.13; c.beginPath(); c.moveTo(-a - 9, -h0 * u); c.quadraticCurveTo(0, -h0 * u + a * s * 2, a + 9, -h0 * u); c.lineTo(b + 9, -h1 * u); c.quadraticCurveTo(0, -h1 * u + b * s * 2, -b - 9, -h1 * u); c.closePath(); c.fillStyle = col; c.fill(); };
    c.lineJoin = 'round'; c.strokeStyle = INK; c.lineWidth = 20; c.beginPath(); body()(c); c.stroke(); dab(c, dark, body()); c.save(); c.beginPath(); body()(c); c.clip(); dab(c, light, body(-R * 0.26)); c.globalAlpha = 0.5; dab(c, '#fff', oval(-R * 0.55, -p.h * 0.36 * u, R * 0.13, 400 * 0.1, 0.12)); c.globalAlpha = 1;
    const s = p.h / 15, nk = o.filter((q) => q[0] > p.h * 0.5 && q[0] < p.h * 0.85).reduce((a, b) => (b[1] < a[1] ? b : a))[0]; if (form === 'candlepin') { ring(3.1, 3.55, red); ring(12.3, 12.75, red); } else if (form === 'fivepin') ring(nk - 0.5, nk + 0.5, '#24305f'); else { ring(nk - 0.75 * s, nk - 0.12 * s, red); ring(nk + 0.3 * s, nk + 0.93 * s, red); } c.restore();
    if (p.band) { const [h, half, r] = p.band, y = -h * u, H = half * u * 1.15, q = r * u; cut(c, '#3b4056', 10, slab(-q, y - H, q * 2, H * 2, H * 0.8)); c.globalAlpha = 0.35; line(c, '#aeb6d6', 7, (z) => { z.moveTo(-q * 0.8, y - H * 0.4); z.lineTo(q * 0.4, y - H * 0.4); }); }
  }) };
}
/** Eyes, brows, mouth. s is about the width of an eye. look: [-1..1, -1..1] where the pupils point. */
export function face(c, s, mood = 'happy', look = [0, 0], blink = 0) {
  const wideEyed = mood === 'shock' || mood === 'yell', open = blink > 0.5 ? 0.08 : mood === 'smug' || mood === 'sleepy' ? 0.55 : 1, eh = s * (wideEyed ? 0.86 : 0.72) * open, gap = s * 0.56, w = s * 0.13;
  for (const d of [-1, 1]) {
    if (mood === 'dizzy') { line(c, INK, w * 1.2, (q) => { for (let a = 0; a < 15; a += 0.4) { const r = (a / 15) * s * 0.46; q.lineTo(d * gap + Math.cos(a * d) * r, Math.sin(a * d) * r); } }); continue; } if (mood === 'glee') { line(c, INK, w * 1.5, (q) => { q.moveTo(d * gap - s * 0.36, s * 0.14); q.quadraticCurveTo(d * gap, -s * 0.52, d * gap + s * 0.36, s * 0.14); }); continue; }
    cut(c, '#fff', w * 0.62, oval(d * gap, 0, s * (wideEyed ? 0.5 : 0.44), eh)); if (open > 0.2) { const r = s * (wideEyed ? 0.15 : 0.23), x = d * gap + look[0] * s * 0.17, y = look[1] * eh * 0.42; c.save(); c.beginPath(); oval(d * gap, 0, s * 0.5, eh)(c); c.clip(); dab(c, INK, oval(x, y, r, r * 1.25)); dab(c, '#fff', circle(x - r * 0.35, y - r * 0.5, r * 0.34)); c.restore(); }
    const by = -eh - s * 0.3, tilt = { worry: -0.3, sad: -0.32, shock: -0.12, angry: 0.36, smug: 0.12, yell: 0.3, focus: 0.24 }[mood]; if (tilt !== undefined) line(c, INK, w * 1.35, (q) => { q.moveTo(d * (gap - s * 0.38), by + tilt * s * 1.1); q.lineTo(d * (gap + s * 0.36), by - tilt * s * 0.5); });
  }
  const my = s * 1.12; c.lineCap = 'round';
  if (mood === 'happy' || mood === 'glee') cut(c, '#7c1f1d', w * 0.6, (q) => { q.moveTo(-s * 0.62, my - s * 0.1); q.quadraticCurveTo(0, my + s * 0.1, s * 0.62, my - s * 0.1); q.quadraticCurveTo(s * 0.44, my + s * 0.74, 0, my + s * 0.74); q.quadraticCurveTo(-s * 0.44, my + s * 0.74, -s * 0.62, my - s * 0.1); });
  else if (mood === 'shock') cut(c, '#7c1f1d', w * 0.6, oval(0, my + s * 0.26, s * 0.26, s * 0.36)); else if (mood === 'yell') cut(c, '#7c1f1d', w * 0.6, oval(0, my + s * 0.3, s * 0.52, s * 0.52));
  else if (mood === 'worry' || mood === 'dizzy') line(c, INK, w * 1.2, (q) => { q.moveTo(-s * 0.5, my + s * 0.2); for (let i = 1; i <= 4; i++) q.quadraticCurveTo(-s * 0.5 + (i - 0.5) * s * 0.25, my + s * (i % 2 ? -0.02 : 0.42), -s * 0.5 + i * s * 0.25, my + s * 0.2); });
  else if (mood === 'sad') line(c, INK, w * 1.2, (q) => { q.moveTo(-s * 0.42, my + s * 0.42); q.quadraticCurveTo(0, my - s * 0.12, s * 0.42, my + s * 0.42); }); else if (mood === 'smug') line(c, INK, w * 1.2, (q) => { q.moveTo(-s * 0.3, my + s * 0.18); q.quadraticCurveTo(s * 0.14, my + s * 0.36, s * 0.5, my - s * 0.08); }); else line(c, INK, w * 1.2, (q) => { q.moveTo(-s * 0.32, my + s * 0.14); q.lineTo(s * 0.32, my + s * 0.14); });
}
/** A noodle arm or leg. */
const noodle = (c, x0, y0, x1, y1, bend, w) => { const mx = (x0 + x1) / 2 + (y1 - y0) * bend, my = (y0 + y1) / 2 - (x1 - x0) * bend; line(c, INK, w, (q) => { q.moveTo(x0, y0); q.quadraticCurveTo(mx, my, x1, y1); }); };
/**
 * A pin, standing on 0,0 and `h` tall.
 * o: { mood, look: [x, y], blink, arms: [[x, y], [x, y]] where its hands are (in pin heights from the shoulder), walk: 0..1 stride, legs, hat, look2: 'king', squash }
 */
export function pin(c, k, form, h, o = {}) {
  const f = FORMS[form], s = h / 400, b = pinBody(form, o.king ? 'king' : 'plain', clamp(k * s * 1.25, 0.15, 2)), u = 400 / f.pin.h, legs = o.legs || o.walk !== undefined ? 62 : 0; c.save(); c.scale(s, s); if (o.squash) c.scale(1 + o.squash * 0.5, 1 - o.squash);
  if (legs) { const w = o.walk ?? null, R = at(f.pin.outline, 0.6) * u; for (const d of [-1, 1]) { const ph = w === null ? 0 : Math.sin((w + (d > 0 ? 0.5 : 0)) * TAU), lift = w === null ? 0 : Math.max(0, Math.cos((w + (d > 0 ? 0.5 : 0)) * TAU)) * 26, fx = d * (R * 0.7 + 8) + ph * 34, fy = -lift; noodle(c, d * R * 0.55, -legs - 8, fx, fy - 8, d * 0.12, 15); cut(c, P.rust, 8, oval(fx + 13, fy - 10, 30, 15)); } c.translate(0, -legs); }
  const shoulder = f.pin.h * u * (form === 'candlepin' ? 0.46 : 0.31), sr = at(f.pin.outline, shoulder / u) * u; if (o.arms) for (const [i, d] of [[0, -1], [1, 1]]) { const a = o.arms[i]; if (!a) continue; const x = d * sr * 0.86, y = -shoulder, hx = x + a[0] * 400, hy = y + a[1] * 400; noodle(c, x, y, hx, hy, -d * 0.22, 16); cut(c, '#fff8ea', 8, circle(hx, hy, 24)); }
  c.drawImage(b.cv, -b.R - 26, -486, b.R * 2 + 52, 512); const fh = HEAD[form], r = at(f.pin.outline, f.pin.h * fh) * u, fs = form === 'candlepin' ? 38 : clamp(r * 0.5, 34, 58);
  if (o.mood) { c.save(); c.translate(-r * 0.06, -400 * fh - fs * 0.35); face(c, fs, o.mood, o.look, o.blink); c.restore(); }
  if (o.sweat) for (let i = 0; i < 3; i++) { const v = (o.sweat * 1.6 + i / 3) % 1; c.globalAlpha = 1 - v; cut(c, '#9fd8f5', 5, (q) => { const x = (i - 1) * r * 1.5 + (i - 1) * v * 60, y = -400 * fh - 130 - v * 90; q.moveTo(x, y - 24); q.quadraticCurveTo(x + 17, y + 8, x, y + 14); q.quadraticCurveTo(x - 17, y + 8, x, y - 24); }); c.globalAlpha = 1; }
  const top = -400, hr = at(f.pin.outline, f.pin.h * 0.93) * u; if (o.king && o.crown !== false) { c.save(); c.translate(0, top + 16 - (o.crownUp || 0)); cut(c, P.yellow, 9, shape([-hr * 1.05, 0], [-hr * 1.35, -78], [-hr * 0.55, -38], [0, -96], [hr * 0.55, -38], [hr * 1.35, -78], [hr * 1.05, 0])); for (const x of [-1.35, 0, 1.35]) dab(c, P.red, circle(x * hr, x ? -80 : -98, 10)); c.restore(); }
  if (o.hat === 'party') { c.save(); c.translate(0, top + 20); c.rotate(0.16); cut(c, o.hatColor || P.teal, 9, shape([-hr * 0.95, 0], [0, -118], [hr * 0.95, 0])); for (const [x, y] of [[-0.3, -28], [0.28, -44], [-0.02, -76]]) dab(c, P.cream, circle(x * hr, y, 8)); cut(c, P.yellow, 6, circle(0, -122, 15)); c.restore(); }
  if (o.hat === 'visor') { c.save(); c.translate(0, top + 40); cut(c, P.white, 8, slab(-hr * 1.08, -16, hr * 2.16, 30, 12)); cut(c, P.teal, 8, (q) => { q.moveTo(-hr * 0.2, 8); q.quadraticCurveTo(hr * 1.6, -14, hr * 2.2, 26); q.quadraticCurveTo(hr * 1, 14, -hr * 0.2, 22); q.closePath(); }); c.restore(); }
  c.restore();
}

/* ------------------------------------------------------------------ the ball: yours */
/** ball: { a, b, finish, kind }. r is its radius, turn how far it has rolled. */
export function ball(c, k, skin, r, turn = 0, { mood, look, shades } = {}) {
  const s = keep(`ball${skin.a}${skin.b}${skin.finish}${skin.kind}`, 216, 216, clamp((k * r) / 100, 0.2, 2.4), (q) => {
    q.translate(108, 108); dab(q, INK, circle(0, 0, 107)); q.save(); q.beginPath(); circle(0, 0, 98)(q); q.clip(); dab(q, skin.a, circle(0, 0, 100)); q.strokeStyle = q.fillStyle = skin.b || P.cream; q.lineCap = 'round';
    if (skin.finish === 'swirl' || skin.finish === 'marble') for (let i = 0; i < 6; i++) { q.lineWidth = 9 + 12 * chance(i + 3); q.globalAlpha = 0.85; q.beginPath(); const a = i * 1.05 + chance(i) * 0.5; for (let j = 0; j <= 12; j++) { const e = a + j * 0.23, d = 16 + j * 7.4 + Math.sin(j * 0.9 + i) * 9; q.lineTo(Math.cos(e) * d, Math.sin(e) * d); } q.stroke(); }
    else if (skin.finish === 'sparkle' || skin.finish === 'speckle') for (let i = 0; i < 46; i++) { const a = chance(i) * TAU, d = Math.sqrt(chance(i + 60)) * 94; q.globalAlpha = 0.9; dab(q, skin.b || P.cream, circle(Math.cos(a) * d, Math.sin(a) * d, 2.5 + 5 * chance(i + 90))); } else if (skin.finish !== 'solid') { q.globalAlpha = 0.9; q.lineWidth = 26; q.beginPath(); q.moveTo(-100, 34); q.quadraticCurveTo(0, -30, 100, 30); q.stroke(); }
    q.globalAlpha = 1; if (skin.kind === 'tenpin') for (const [x, y, z] of [[-20, -48, 11], [18, -52, 11], [2, -12, 13]]) dab(q, INK, circle(x, y, z)); else { q.globalAlpha = 0.25; dab(q, INK, circle(38, -34, 7)); } q.restore();
  });
  put(c, 0, 0, { s: r / 98 }, () => { put(c, 0, 0, { r: turn }, () => c.drawImage(s.cv, -108, -108, 216, 216)); c.save(); c.beginPath(); circle(0, 0, 98)(c); c.clip(); c.globalAlpha = 0.26; dab(c, INK, (q) => { q.arc(0, 0, 104, -0.5, 2.2); q.arc(-34, -34, 118, 1.75, -0.1, true); }); c.globalAlpha = 0.75; dab(c, '#fff', oval(-42, -52, 26, 15, -0.7)); c.restore();
    if (shades) { cut(c, INK, 5, slab(-66, -34, 60, 40, 14), slab(6, -34, 60, 40, 14)); line(c, INK, 12, (q) => { q.moveTo(-10, -22); q.lineTo(10, -22); q.moveTo(-64, -24); q.lineTo(-92, -34); q.moveTo(64, -24); q.lineTo(92, -34); }); c.globalAlpha = 0.5; line(c, '#fff', 6, (q) => { q.moveTo(-54, -10); q.lineTo(-40, -26); q.moveTo(18, -10); q.lineTo(32, -26); }); c.globalAlpha = 1; line(c, INK, 9, (q) => { q.moveTo(-22, 34); q.quadraticCurveTo(6, 54, 34, 28); }); } else if (mood) { c.translate(0, -14); face(c, 38, mood, look); } });
}

/* ------------------------------------------------------------------ rubber ducks */
/** A bath duck, floating on 0,0 and `h` tall, facing right. o: { mood, look, hat, ring (painted target), flip } */
export function duck(c, k, h, o = {}) {
  const s = h / 200, col = o.color || P.yellow, art = keep(`duck${col}${o.ring ? 1 : 0}`, 260, 240, clamp(k * s * 1.2, 0.2, 2.2), (q) => {
    q.translate(122, 222); const body = (z) => { z.moveTo(-104, -112); z.quadraticCurveTo(-92, -84, -58, -88); z.quadraticCurveTo(-30, -92, 6, -96); z.lineTo(66, -96); z.quadraticCurveTo(100, -70, 94, -34); z.quadraticCurveTo(84, 4, 10, 4); z.quadraticCurveTo(-76, 6, -100, -44); z.quadraticCurveTo(-116, -80, -104, -112); }, head = circle(44, -138, 56);
    cut(q, P.orange, 9, (z) => { z.moveTo(88, -156); z.quadraticCurveTo(128, -164, 134, -140); z.quadraticCurveTo(130, -112, 90, -118); z.closePath(); }); line(q, INK, 6, (z) => { z.moveTo(96, -137); z.quadraticCurveTo(116, -133, 131, -141); }); cut(q, col, 10, body, head);
    q.save(); q.beginPath(); body(q); q.clip(); q.globalAlpha = 0.28; dab(q, P.rust, (z) => { z.moveTo(-120, -30); z.quadraticCurveTo(0, 6, 110, -46); z.lineTo(110, 20); z.lineTo(-120, 20); z.closePath(); }); q.restore(); if (o.ring) { cut(q, P.white, 6, circle(-8, -46, 34)); dab(q, P.red, circle(-8, -46, 24)); dab(q, P.white, circle(-8, -46, 13)); dab(q, P.red, circle(-8, -46, 6)); } else line(q, INK, 8, (z) => { z.moveTo(-52, -62); z.quadraticCurveTo(-26, -22, 34, -38); z.quadraticCurveTo(22, -58, 26, -66); });
    q.globalAlpha = 0.7; dab(q, '#fff', oval(20, -168, 15, 9, -0.6));
  });
  put(c, 0, 0, { s, sx: o.flip ? -1 : 1 }, () => { c.drawImage(art.cv, -122, -222, 260, 240); const m = o.mood || 'happy', L = o.look || [0.4, 0]; put(c, 58, -148, {}, () => { if (m === 'dizzy') line(c, INK, 5, (q) => { for (let a = 0; a < 14; a += 0.4) { const r = (a / 14) * 17; q.lineTo(Math.cos(a) * r, Math.sin(a) * r); } }); else if (m === 'glee') line(c, INK, 7, (q) => { q.moveTo(-15, 6); q.quadraticCurveTo(0, -18, 15, 6); }); else { cut(c, '#fff', 4, oval(0, 0, 16, m === 'smug' ? 10 : 20)); dab(c, INK, oval(L[0] * 6, L[1] * 8, 8, m === 'smug' ? 8 : 10)); dab(c, '#fff', circle(L[0] * 6 - 3, L[1] * 8 - 4, 3)); if (m === 'smug' || m === 'angry') line(c, INK, 7, (q) => { q.moveTo(-18, -20); q.lineTo(16, -12); }); } });
    if (o.hat === 'cap') { put(c, 40, -184, { r: -0.12 }, () => { cut(c, P.white, 7, oval(0, -6, 40, 17)); cut(c, P.blue, 7, slab(-34, -4, 68, 15, 5)); }); } if (o.hat === 'party') put(c, 34, -186, { r: -0.2 }, () => { cut(c, P.teal, 7, shape([-26, 4], [0, -72], [26, 4])); cut(c, P.cream, 5, circle(0, -74, 10)); }); if (o.hat === 'shades') { cut(c, INK, 3, slab(26, -166, 56, 26, 9)); c.globalAlpha = 0.5; line(c, '#fff', 5, (q) => { q.moveTo(36, -146); q.lineTo(48, -160); }); } });
}

/* ------------------------------------------------------------------ scenery and special effects */
/** Rays turning slowly behind something. */
export function rays(c, x, y, R, a, b, turn = 0, n = 14) { dab(c, a, (q) => q.rect(x - R, y - R, R * 2, R * 2)); c.beginPath(); for (let i = 0; i < n; i++) { const p = turn + (i * TAU) / n, w = Math.PI / n; c.moveTo(x, y); c.lineTo(x + Math.cos(p) * R * 1.5, y + Math.sin(p) * R * 1.5); c.lineTo(x + Math.cos(p + w) * R * 1.5, y + Math.sin(p + w) * R * 1.5); } c.closePath(); c.fillStyle = b; c.fill(); }
/** Rings of stripes spreading from a point, the way a record or a rainbow does. */
export function rainbow(c, x, y, r, w, cols = STRIPES, a0 = 0, a1 = TAU) { cols.forEach((col, i) => { const q = r - i * w; if (q > 0) { c.beginPath(); c.arc(x, y, q, a0, a1); c.strokeStyle = col; c.lineWidth = w + 1; c.lineCap = 'butt'; c.stroke(); } }); }
/** Three or four stripes painted along a path as far as `u` (0 to 1). pts: [[x, y], ...]. Returns the tip: [x, y, angle]. */
export function trail(c, pts, u, w, cols = STRIPES) {
  const seg = []; let L = 0; for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(d); L += d; } let go = L * clamp(u), n = 0; while (n < seg.length - 1 && go > seg[n]) go -= seg[n++]; const [a, b] = [pts[n], pts[n + 1]], q = clamp(go / seg[n]), tip = [lerp(a[0], b[0], q), lerp(a[1], b[1], q)], run = [...pts.slice(0, n + 1), tip], norm = run.map((p, i) => { const s = run[Math.max(0, i - 1)], e = run[Math.min(run.length - 1, i + 1)], l = Math.hypot(e[0] - s[0], e[1] - s[1]) || 1; return [-(e[1] - s[1]) / l, (e[0] - s[0]) / l]; });
  c.lineJoin = 'round'; c.lineCap = 'butt'; const paint = (off, W, col) => { c.beginPath(); run.forEach((p, i) => { const x = p[0] + norm[i][0] * off, y = p[1] + norm[i][1] * off; i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.strokeStyle = col; c.lineWidth = W; c.stroke(); }; if (u > 0) { paint(0, w * cols.length + 18, INK); cols.forEach((col, i) => paint((i - (cols.length - 1) / 2) * w, w + 1, col)); } return [...tip, Math.atan2(b[1] - a[1], b[0] - a[0])];
}
export const curve = (fn, n = 40) => Array.from({ length: n + 1 }, (_, i) => fn(i / n));
/** The flash of a hit: a spiky star that jumps out and is gone. */
export function pow(c, x, y, R, t, look = [P.white, P.yellow, P.orange]) { const u = beat(t, 0, 0.34); if (t <= 0 || u >= 1) return; put(c, x, y, { r: u * 0.3, a: 1 - beat(u, 0.65, 0.35) }, () => { [...look].reverse().forEach((col, i) => { const r = R * E.out(clamp(u * 1.6)) * (1 - i * 0.24); i ? dab(c, col, star(12, r, r * 0.6, i * 0.2)) : cut(c, col, 9, star(12, r, r * 0.6)); }); }); }
/** Little round clouds kicked up from a spot. */
export function puff(c, x, y, R, t, { col = P.cream, n = 7, up = 0.4 } = {}) { const u = beat(t, 0, 0.7); if (t <= 0 || u >= 1) return; const all = Array.from({ length: n }, (_, i) => { const a = Math.PI * (1 + (i + 0.5) / n), d = R * E.out(u) * (0.7 + 0.5 * chance(i + x)); return circle(x + Math.cos(a) * d * 1.5, y + Math.sin(a) * d * up, R * 0.34 * (1 - u) * (0.7 + 0.6 * chance(i * 3 + 1)) + 1); }); c.save(); c.globalAlpha *= 1 - u * u; cut(c, col, 6, ...all); c.restore(); }
/** Paper, pins and stars coming down. */
export function confetti(c, W, H, t, n = 60, seed = 1) { if (t <= 0) return; const cols = [P.yellow, P.orange, P.teal, P.cream, P.red, P.sky]; for (let i = 0; i < n; i++) { const q = chance(i * 7 + seed), v = 0.55 + 0.5 * chance(i * 3 + seed), x = W * (q + 0.05 * Math.sin(t * 2.4 + i)), y = -60 + (t * v * 0.75 - chance(i + seed * 5) * 0.55) * H; if (y < -50 || y > H + 40) continue; const f = Math.cos(t * (5 + 5 * q) + i), w = 14 + 12 * chance(i + 11); c.save(); c.translate(x, y); c.rotate(i + t * (q - 0.5) * 6); c.scale(1, f || 0.01); c.fillStyle = cols[i % 6]; if (i % 5 === 0) { c.beginPath(); star(5, w, w * 0.45)(c); c.fill(); } else if (i % 5 === 1) { c.beginPath(); c.arc(0, 0, w * 0.6, 0, TAU); c.fill(); } else c.fillRect(-w * 0.75, -w * 0.4, w * 1.5, w * 0.8); c.restore(); } }
/** Streaks of speed across the frame. dir 1 moves right. */
export function rush(c, W, H, t, col = 'rgba(251,238,209,.5)', n = 18, dir = 1) { c.fillStyle = col; for (let i = 0; i < n; i++) { const len = W * (0.14 + 0.24 * chance(i)), v = 2.2 + 2 * chance(i + 5), x = ((chance(i + 9) + t * v * 0.55) % 1.4) * (W + len) - len, y = H * chance(i + 21); c.fillRect(dir > 0 ? x : W - x - len, y, len, 3 + 7 * chance(i + 2)); } }
/** A row of rolling waves, filled down to the bottom. */
export function sea(c, W, y, H, t, col, { len = 220, high = 26, edge = P.cream } = {}) { const wave = (q) => { const o = ((t * 60) % len) - len; q.moveTo(o, y); for (let x = o; x < W + len; x += len) { q.quadraticCurveTo(x + len * 0.25, y - high, x + len * 0.5, y); q.quadraticCurveTo(x + len * 0.75, y + high * 0.5, x + len, y); } }; c.beginPath(); wave(c); c.lineTo(W + len, H); c.lineTo(-len, H); c.closePath(); c.fillStyle = col; c.fill(); line(c, INK, 18, wave); line(c, edge, 9, wave); }
export function cloud(c, x, y, s, col = P.white) { put(c, x, y, { s }, () => cut(c, col, 8, oval(0, 0, 92, 34), circle(-40, -22, 34), circle(12, -36, 46), circle(56, -14, 30))); }
/** A dusting of printed dots, so flat color never looks empty. */
export function dots(c, W, H, k, col = 'rgba(18,23,46,.09)') { const d = 26, s = keep(`dots${col}`, d, d, k, (q) => { dab(q, col, circle(d / 4, d / 4, 3.6)); dab(q, col, circle((d * 3) / 4, (d * 3) / 4, 3.6)); }); s.fill ||= c.createPattern(s.cv, 'repeat'); s.fill.setTransform?.(new DOMMatrix([d / s.cv.width, 0, 0, d / s.cv.height, 0, 0])); c.fillStyle = s.fill; c.fillRect(0, 0, W, H); }
