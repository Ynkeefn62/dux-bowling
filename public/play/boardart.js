/*
 * boardart.js: the pictures for the two board games. Icons, buildings, the Road Trip map and the town of Duxville, all drawn in code with
 * the same paint as the lane screens (toons.js).
 *
 * Icons fill a box 100 units across, centered on 0,0. Buildings are about 100 wide and stand on y = 0.
 *   icon(c, name)            draw one; iconURL(name) is the same picture for a button
 *   tripPlan / drawTrip      where everything on the road map goes, and the map itself
 *   townPlan / drawTown      the same for Duxville
 * A plan answers questions like "what did they tap?", so nothing outside this file needs to know where things are.
 */
import { E, INK, P, READ, SOLID, STRIPES, chance, circle, cut, dab, duck, keep, line, oval, put, shape, slab, star } from './toons.js';
import { pinShape } from './theme.js';
import { REGIONS, STOPS, boss, cover } from './trip.js';
import { ACROSS, BLOCKS, CORNERS, DEPOTS, GOODS, HIGH, STREETS, WIDE, endsOf, owner, signed, spotOf } from './ville.js';

/** One color for each player, in seat order. */
export const TEAM = ['#f08a3c', '#4a97ee', '#ff9fd0', '#2c9c69', '#b99af5', '#ffd84a'];
const TAU = Math.PI * 2, shade = 'rgba(18,23,46,.18)', text = (c, t, x, y, size, col = P.cream, font = SOLID, weight = '') => { c.font = `${weight}${size}px ${font}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(t, x, y); };
const littlePin = (c, x, y, h) => { c.save(); c.lineJoin = 'round'; c.strokeStyle = INK; c.lineWidth = h * 0.16; pinShape(c, x, y, h, INK); c.stroke(); pinShape(c, x, y, h, P.cream); c.fillStyle = P.ember; c.fillRect(x - h * 0.1, y - h * 0.73, h * 0.2, h * 0.075); c.restore(); };
const coin = (c, x, y, r) => { cut(c, P.gold, r * 0.16, circle(x, y, r)); dab(c, P.yellow, circle(x - r * 0.08, y - r * 0.08, r * 0.76)); text(c, '$', x, y + r * 0.06, r * 1.3, P.rust); };

/* ------------------------------------------------------------------ icons */
const ICONS = {
  maple: (c) => [[-3, 27, -0.04, '#a9662f'], [3, 4, 0.05, '#c98a4b'], [-2, -20, -0.03, '#dfab6c']].forEach(([x, y, r, col]) => put(c, x, y, { r }, () => { cut(c, col, 5, slab(-41, -11, 82, 21, 4)); line(c, 'rgba(90,45,15,.5)', 3.4, (q) => { q.moveTo(-30, -3); q.lineTo(6, -4); q.moveTo(-4, 4); q.lineTo(30, 3); }); })),
  rubber: (c) => { cut(c, '#3b4056', 6, circle(0, 0, 41)); c.save(); c.setLineDash([9, 8]); line(c, '#565d7d', 7, circle(0, 0, 34)); c.restore(); cut(c, '#3f9b6b', 4, circle(0, 0, 21)); dab(c, '#86d6a8', circle(-6, -6, 7)); },
  steel: (c) => put(c, 0, 0, { r: -0.16 }, () => { cut(c, '#6b80a8', 6, shape([-34, -38], [34, -38], [34, -20], [12, -20], [12, 20], [34, 20], [34, 38], [-34, 38], [-34, 20], [-12, 20], [-12, -20], [-34, -20])); dab(c, '#aebddb', shape([-34, -38], [34, -38], [34, -31], [-34, -31])); dab(c, '#aebddb', shape([-12, -20], [-4, -20], [-4, 20], [-12, 20])); for (const [x, y] of [[-24, -27], [24, -27], [-24, 31], [24, 31]]) dab(c, INK, circle(x, y, 3.6)); }),
  neon: (c) => { put(c, 0, 3, {}, () => { c.globalAlpha = 0.35; dab(c, '#ff7dbb', star(5, 50, 28)); c.globalAlpha = 1; line(c, INK, 21, star(5, 37, 17)); line(c, '#ff5fa8', 12, star(5, 37, 17)); line(c, '#ffe3f0', 4.5, star(5, 37, 17)); }); },
  corn: (c) => put(c, 0, 4, { r: 0.22 }, () => { cut(c, P.yellow, 5, oval(0, -8, 20, 40)); c.save(); c.beginPath(); oval(0, -8, 20, 40)(c); c.clip(); for (let y = -44; y < 30; y += 11) for (let x = -14; x <= 14; x += 9.5) dab(c, (x + y) % 3 ? '#e0a52a' : '#ffe07a', oval(x + (y % 2 ? 3 : 0), y, 3.8, 4.4)); c.restore(); cut(c, P.grass, 5, (q) => { q.moveTo(-2, 42); q.quadraticCurveTo(-42, 20, -25, -18); q.quadraticCurveTo(-14, 14, 0, 40); }, (q) => { q.moveTo(2, 42); q.quadraticCurveTo(42, 20, 25, -18); q.quadraticCurveTo(14, 14, 0, 40); }); }),
  home: (c) => { cut(c, P.cream, 6, slab(-30, -10, 60, 46, 3)); cut(c, P.red, 6, shape([-44, -8], [0, -42], [44, -8])); cut(c, P.blue, 4, slab(-9, 8, 18, 28, 2)); dab(c, P.sky, slab(-25, 0, 12, 12, 2)); dab(c, P.sky, slab(13, 0, 12, 12, 2)); },
  mail: (c) => put(c, 0, 0, { r: -0.1 }, () => { cut(c, P.cream, 6, slab(-42, -29, 84, 58, 5)); dab(c, P.sky, (q) => { q.rect(-36, -23, 40, 46); }); dab(c, P.grass, (q) => { q.moveTo(-36, 23); q.lineTo(-36, 8); q.quadraticCurveTo(-18, -8, 4, 10); q.lineTo(4, 23); q.closePath(); }); dab(c, P.yellow, circle(-8, -10, 7)); cut(c, P.ember, 2, slab(18, -22, 18, 21, 2)); line(c, '#8b93b8', 4, (q) => { q.moveTo(12, 9); q.lineTo(35, 9); q.moveTo(12, 19); q.lineTo(30, 19); }); }),
  diner: (c) => { for (const x of [-12, 8]) line(c, 'rgba(251,238,209,.95)', 6, (q) => { q.moveTo(x, -22); q.quadraticCurveTo(x + 9, -30, x, -38); q.quadraticCurveTo(x - 8, -45, x, -51); }); line(c, INK, 19, (q) => { q.moveTo(24, -4); q.quadraticCurveTo(50, 2, 22, 22); }); line(c, P.cream, 9, (q) => { q.moveTo(24, -4); q.quadraticCurveTo(50, 2, 22, 22); }); cut(c, P.cream, 6, (q) => { q.moveTo(-32, -14); q.lineTo(28, -14); q.lineTo(23, 33); q.quadraticCurveTo(22, 38, 16, 38); q.lineTo(-20, 38); q.quadraticCurveTo(-26, 38, -27, 33); q.closePath(); }); dab(c, '#5b3420', oval(-2, -13, 27, 6)); dab(c, P.red, slab(-29, 6, 54, 11, 0)); },
  flat: (c) => { cut(c, '#3b4056', 6, (q) => { q.moveTo(-34, 36); q.quadraticCurveTo(-54, 34, -42, 10); q.arc(0, -4, 42, Math.PI * 0.93, TAU + 0.22); q.quadraticCurveTo(54, 34, 34, 36); q.closePath(); }); cut(c, '#c9d1ea', 4, circle(0, -4, 21)); dab(c, '#8b93b8', circle(0, -4, 8)); line(c, '#8b93b8', 6, (q) => { q.moveTo(30, 40); q.lineTo(20, 20); }); line(c, '#e2e7f6', 8, (q) => { q.moveTo(26, 42); q.lineTo(36, 38); }); },
  pot: (c) => { coin(c, -17, -20, 14); coin(c, 14, -24, 15); coin(c, -1, -30, 14); cut(c, '#2b2f42', 6, (q) => { q.moveTo(-36, -10); q.bezierCurveTo(-54, 44, -20, 42, 0, 42); q.bezierCurveTo(20, 42, 54, 44, 36, -10); q.closePath(); }, slab(-42, -18, 84, 15, 7)); dab(c, '#565d7d', oval(-22, 12, 6, 15, 0.2)); littlePin(c, 0, 34, 38); },
  trap: (c) => { cut(c, '#8b93b8', 6, slab(-38, 18, 76, 18, 5)); cut(c, P.red, 6, (q) => { q.moveTo(-26, 18); q.lineTo(-26, -8); q.arc(0, -8, 26, Math.PI, 0); q.lineTo(26, 18); q.closePath(); }); dab(c, '#ff9a8c', oval(-9, -12, 6, 13, 0.3)); for (const a of [-2.5, -1.95, -1.57, -1.19, -0.64]) line(c, P.yellow, 6, (q) => { q.moveTo(Math.cos(a) * 38, -8 + Math.sin(a) * 38); q.lineTo(Math.cos(a) * 48, -8 + Math.sin(a) * 48); }); },
  truck: (c) => { cut(c, P.cream, 6, slab(-46, -26, 58, 46, 4)); cut(c, P.ember, 6, (q) => { q.moveTo(12, -10); q.lineTo(30, -10); q.lineTo(46, 6); q.lineTo(46, 20); q.lineTo(12, 20); q.closePath(); }); dab(c, P.sky, shape([18, -4], [28, -4], [38, 6], [18, 6])); STRIPES.forEach((s, i) => dab(c, s, (q) => q.rect(-46, 0 + i * 4, 58, 4))); for (const x of [-26, 28]) { cut(c, '#2b2f42', 5, circle(x, 22, 11)); dab(c, '#c9d1ea', circle(x, 22, 5)); } },
  open: (c) => { put(c, 0, 2, { r: -0.5 }, () => { cut(c, '#dfab6c', 6, slab(-13, -44, 26, 88, 4)); line(c, 'rgba(90,45,15,.45)', 2.4, (q) => { q.moveTo(-4, -40); q.lineTo(-4, 40); q.moveTo(4, -40); q.lineTo(4, 40); }); for (const y of [-14, -2, 10]) dab(c, P.ember, shape([-5, y + 6], [0, y - 3], [5, y + 6], [0, y + 3])); }); cut(c, P.red, 5, (q) => { q.moveTo(0, 2); q.quadraticCurveTo(-34, -24, -36, 0); q.quadraticCurveTo(-34, 24, 0, 2); }, (q) => { q.moveTo(0, 2); q.quadraticCurveTo(34, -24, 36, 0); q.quadraticCurveTo(34, 24, 0, 2); }); cut(c, P.red, 4, circle(0, 2, 7)); },
  frame: (c) => { cut(c, P.orange, 6, circle(-6, 4, 34)); line(c, INK, 8, (q) => { for (let a = 0.6; a < 9; a += 0.4) q.lineTo(-6 + Math.cos(a) * a * 3.4, 4 + Math.sin(a) * a * 3.4); }); dab(c, 'rgba(255,255,255,.75)', oval(-18, -10, 7, 5, -0.6)); cut(c, P.cream, 5, circle(28, -26, 18)); line(c, P.ember, 7, (q) => { q.moveTo(28, -35); q.lineTo(28, -17); q.moveTo(19, -26); q.lineTo(37, -26); }); },
  duck: (c) => put(c, -4, 41, {}, () => duck(c, 1, 84, { mood: 'smug' })),
  trophy: (c) => { line(c, INK, 18, (q) => { q.moveTo(-24, -26); q.quadraticCurveTo(-52, -20, -22, 6); q.moveTo(24, -26); q.quadraticCurveTo(52, -20, 22, 6); }); line(c, P.gold, 8, (q) => { q.moveTo(-24, -26); q.quadraticCurveTo(-52, -20, -22, 6); q.moveTo(24, -26); q.quadraticCurveTo(52, -20, 22, 6); }); cut(c, P.gold, 6, slab(-9, 8, 18, 22, 2), slab(-24, 28, 48, 12, 3)); cut(c, P.yellow, 6, (q) => { q.moveTo(-28, -38); q.lineTo(28, -38); q.quadraticCurveTo(28, 12, 0, 14); q.quadraticCurveTo(-28, 12, -28, -38); }); littlePin(c, 0, 4, 34); },
  lane: (c) => put(c, 0, 0, { r: -0.42 }, () => { cut(c, '#dfab6c', 6, slab(-15, -44, 30, 88, 4)); line(c, 'rgba(90,45,15,.45)', 2.6, (q) => { q.moveTo(-5, -40); q.lineTo(-5, 40); q.moveTo(5, -40); q.lineTo(5, 40); }); for (const y of [-20, -4, 12]) dab(c, P.ember, shape([-6, y + 8], [0, y - 4], [6, y + 8], [0, y + 4])); }),
  alley: (c) => put(c, 0, 40, { s: 0.86 }, () => shack(c, P.orange, 1)), sign: (c) => put(c, 0, 42, { s: 0.8 }, () => shack(c, P.orange, 3)), flyer: (c) => { put(c, 5, 4, { r: 0.16 }, () => cut(c, P.paper, 5, slab(-26, -36, 52, 72, 3))); put(c, -4, 0, { r: -0.08 }, () => { cut(c, P.cream, 6, slab(-27, -38, 54, 76, 3)); dab(c, P.ember, (q) => q.rect(-27, -38, 54, 17)); littlePin(c, 0, 20, 36); line(c, '#8b93b8', 4, (q) => { q.moveTo(-17, 28); q.lineTo(17, 28); }); }); },
  coin: (c) => coin(c, 0, 0, 40),
  trade: (c) => { for (const [d, col] of [[-1, P.teal], [1, P.ember]]) put(c, 0, d * 17, { sx: d }, () => cut(c, col, 6, shape([-38, -9], [6, -9], [6, -24], [40, 0], [6, 24], [6, 9], [-38, 9]))); },
};
export const icon = (c, name, x = 0, y = 0, size = 100) => put(c, x, y, { s: size / 100 }, () => ICONS[name]?.(c));
const urls = new Map();
/** An icon as a picture for a button or a list. */
export function iconURL(name, px = 96, col) { const key = name + px + (col || ''); if (!urls.has(key)) { const cv = Object.assign(document.createElement('canvas'), { width: px, height: px }), c = cv.getContext('2d'); c.translate(px / 2, px / 2); c.scale(px / 116, px / 116); if (col && (name === 'alley' || name === 'sign')) put(c, 0, 42, { s: 0.82 }, () => shack(c, col, name === 'sign' ? 3 : 1)); else ICONS[name]?.(c); urls.set(key, cv.toDataURL()); } return urls.get(key); }

/** The same, as an <img>. */
export const pic = (name, size = 28, col) => Object.assign(new Image(size, size), { src: iconURL(name, 96, col), alt: '', draggable: false });

/* ------------------------------------------------------------------ buildings */
/** A bowling alley. level 0 is a road sign, 1 a building with more lanes, 2 adds the snack bar, 3 lights it up. lit: a slow blink, 0 to 1. */
export function shack(c, col, level = 1, lit = 1) {
  if (!level) { cut(c, '#8b93b8', 4, slab(-4, -40, 8, 40, 2)); cut(c, col, 6, circle(0, -58, 32)); cut(c, P.cream, 0, circle(0, -58, 25)); littlePin(c, 0, -39, 40); return; }
  if (level > 2) { c.globalAlpha = 0.3 + 0.25 * lit; dab(c, '#ffd7ea', circle(0, -62, 62)); c.globalAlpha = 1; }
  cut(c, col, 6, slab(-47, -46, 94, 46, 5)); dab(c, shade, (q) => q.rect(-47, -13, 94, 13)); for (const x of [-37, 21]) { dab(c, '#ffe6a6', slab(x, -35, 16, 17, 2)); line(c, INK, 2.6, (q) => { q.moveTo(x + 8, -35); q.lineTo(x + 8, -18); }); } cut(c, P.navy, 4, slab(-12, -29, 24, 29, 3)); dab(c, '#ffe6a6', circle(6, -13, 2.4));
  cut(c, P.cream, 6, (q) => { q.moveTo(-55, -44); q.quadraticCurveTo(0, -78, 55, -44); q.lineTo(55, -39); q.quadraticCurveTo(0, -66, -55, -39); q.closePath(); });
  if (level > 1) { for (let i = 0; i < 5; i++) dab(c, i % 2 ? P.cream : P.red, slab(17 + i * 6.4, -40, 6.6, 9, [0, 0, 3, 3])); cut(c, P.red, 3, slab(27, -27, 13, 13, 2)); dab(c, P.cream, circle(30, -29, 4), 0); dab(c, P.cream, circle(36, -30, 4)); }
  if (level > 2) { put(c, -28, -78, {}, () => { line(c, INK, 13, star(5, 17, 8)); line(c, lit > 0.5 ? '#ff5fa8' : '#b53a78', 7.5, star(5, 17, 8)); line(c, '#ffe3f0', 2.6, star(5, 17, 8)); }); put(c, 29, -76, { s: 0.72 }, () => { line(c, INK, 13, star(5, 17, 8)); line(c, lit > 0.5 ? '#3bd0e0' : '#2a8a9a', 7.5, star(5, 17, 8)); line(c, '#e3fbff', 2.6, star(5, 17, 8)); }); }
  littlePin(c, 0, -58, level > 2 ? 52 : 44);
}

/* ------------------------------------------------------------------ Road Trip: the map */
/** Where each stop is on a map four across and six down. On a wide screen the whole thing is turned on its side. */
const CELLS = [[0, 0], [1, 0], [2, 0], [3, 0], [3, 1], [2, 1], [2, 2], [3, 2], [3, 3], [3, 4], [3, 5], [2, 5], [2, 4], [2, 3], [1, 3], [1, 4], [1, 5], [0, 5], [0, 4], [0, 3], [0, 2], [1, 2], [1, 1], [0, 1]];
const ZONE = STOPS.map((_, i) => Math.min(4, Math.floor(i / 5))), LAND = ['#f6dfa6', '#f0cd6a', '#86c183', '#ec9f6d', '#6a57b5'], WATER = '#5fbdd4';
/** box: the part of the canvas the map may use, { x, y, w, h }. turned: six across instead of four. */
export function tripPlan(box, turned) {
  const cols = turned ? 6 : 4, rows = turned ? 4 : 6, cw = box.w / cols, ch = box.h / rows, u = Math.min(cw, ch) / 100, grid = CELLS.map(([x, y]) => (turned ? [y, x] : [x, y])), at = grid.map(([x, y]) => [box.x + (x + 0.5) * cw, box.y + (y + 0.5) * ch]);
  return { kind: 'trip', box, turned, cw, ch, u, grid, at, hit: (x, y) => { let best = -1, d = Math.max(cw, ch) * 0.62; at.forEach(([a, b], i) => { const q = Math.hypot(x - a, y - b); if (q < d) { d = q; best = i; } }); return best; } };
}
const SCENERY = {
  palm: (c) => { line(c, INK, 15, (q) => { q.moveTo(0, 0); q.quadraticCurveTo(-3, -30, 9, -56); }); line(c, '#a9662f', 8, (q) => { q.moveTo(0, 0); q.quadraticCurveTo(-3, -30, 9, -56); }); cut(c, P.grass, 4, ...[-2.9, -2.2, -0.9, -0.2, -1.55].map((a) => (q) => { const x = 9 + Math.cos(a) * 36, y = -56 + Math.sin(a) * 22 + 9; q.moveTo(9, -56); q.quadraticCurveTo(9 + Math.cos(a) * 22, -72 + Math.sin(a) * 14, x, y); q.quadraticCurveTo(9 + Math.cos(a) * 16, -55 + Math.sin(a) * 6, 9, -56); })); },
  umbrella: (c) => { line(c, INK, 7, (q) => { q.moveTo(0, 0); q.lineTo(6, -40); }); const dome = (q) => { q.moveTo(-26, -30); q.quadraticCurveTo(-14, -62, 12, -58); q.quadraticCurveTo(38, -50, 38, -20); q.closePath(); }; cut(c, P.red, 5, dome); c.save(); c.beginPath(); dome(c); c.clip(); dab(c, P.cream, shape([6, -60], [-10, -20], [4, -20], [10, -60])); dab(c, P.cream, shape([12, -60], [22, -18], [34, -16], [20, -60])); c.restore(); },
  corn: (c) => { for (const [x, h] of [[-14, 40], [0, 50], [14, 42]]) { line(c, INK, 10, (q) => { q.moveTo(x, 0); q.lineTo(x, -h); }); line(c, P.grass, 5, (q) => { q.moveTo(x, 0); q.lineTo(x, -h); }); cut(c, P.yellow, 3, oval(x + 5, -h * 0.58, 5, 10, 0.3)); } },
  barn: (c) => { cut(c, P.red, 5, slab(-25, -30, 50, 30, 2)); cut(c, P.rust, 5, shape([-31, -29], [-18, -49], [18, -49], [31, -29])); cut(c, P.cream, 3, slab(-9, -20, 18, 20, 1)); line(c, P.rust, 3, (q) => { q.moveTo(-8, -19); q.lineTo(8, -1); q.moveTo(8, -19); q.lineTo(-8, -1); }); },
  silo: (c) => { cut(c, '#c9d1ea', 5, slab(-11, -50, 22, 50, 2), (q) => { q.moveTo(-11, -49); q.arc(0, -49, 11, Math.PI, 0); q.closePath(); }); line(c, '#8b93b8', 3, (q) => { q.moveTo(-9, -32); q.lineTo(9, -32); q.moveTo(-9, -16); q.lineTo(9, -16); }); },
  pine: (c) => { cut(c, '#8a5327', 4, slab(-4, -11, 8, 11)); cut(c, '#23804f', 5, shape([-21, -9], [0, -36], [21, -9]), shape([-17, -25], [0, -51], [17, -25]), shape([-12, -41], [0, -65], [12, -41])); },
  peak: (c) => { cut(c, '#6b80a8', 5, shape([-38, 0], [-4, -58], [34, 0])); dab(c, P.white, shape([-4, -58], [-17, -36], [-8, -40], [-2, -33], [6, -40], [10, -36])); },
  mesa: (c) => { cut(c, '#c4472d', 5, (q) => { q.moveTo(-36, 0); q.lineTo(-25, -38); q.lineTo(20, -40); q.lineTo(34, 0); q.closePath(); }); line(c, '#8f2f1c', 5, (q) => { q.moveTo(-29, -23); q.lineTo(26, -25); }); line(c, '#ec9f6d', 4, (q) => { q.moveTo(-26, -34); q.lineTo(20, -35); }); },
  cactus: (c) => { const arm = (q) => { q.moveTo(0, 0); q.lineTo(0, -48); q.moveTo(0, -18); q.quadraticCurveTo(-17, -18, -16, -34); q.moveTo(0, -25); q.quadraticCurveTo(16, -25, 15, -41); }; line(c, INK, 20, arm); line(c, '#3f9b6b', 11, arm); },
  tower: (c) => { cut(c, P.navy, 5, slab(-27, -40, 18, 40, 2), slab(-9, -62, 20, 62, 2), slab(11, -46, 17, 46, 2)); for (let i = 0; i < 9; i++) dab(c, i % 4 === 2 ? '#ff7dbb' : '#ffe6a6', (q) => q.rect([-22, -4, 16][i % 3], [-33, -54, -39][i % 3] + Math.floor(i / 3) * 13, 7, 6)); line(c, '#3bd0e0', 4, (q) => { q.moveTo(1, -64); q.lineTo(1, -76); }); dab(c, '#ff5fa8', circle(1, -78, 4)); },
  moon: (c) => { cut(c, P.yellow, 5, (q) => { q.arc(0, -26, 21, 0.7, 5.3); q.quadraticCurveTo(-6, -32, 16, -13); q.closePath(); }); },
};
/** What grows where: [picture, column, row, size], measured in cells from the top left. */
const PLACES = [['umbrella', 0.98, 0.98, 0.62], ['palm', 1.98, 0.92, 0.72], ['palm', 3.06, 0.98, 0.6], ['silo', 2.9, 2.06, 0.62], ['barn', 3.0, 3.9, 0.68], ['corn', 3.0, 2.98, 0.6], ['corn', 2.03, 1.98, 0.5], ['pine', 2.06, 5.0, 0.62], ['pine', 1.94, 4.12, 0.7], ['peak', 3.0, 5.0, 0.66], ['pine', 2.0, 3.06, 0.5], ['cactus', 1.0, 4.98, 0.62], ['mesa', 0.98, 5.86, 0.6], ['cactus', 0.96, 3.96, 0.7], ['mesa', 0.12, 5.02, 0.44], ['tower', 1.0, 2.0, 0.62], ['tower', 1.06, 3.0, 0.5], ['moon', 0.94, 1.12, 0.0]];

/** The part of the map that never changes. Kept, because it takes a while to draw. */
function land(c, L, k) {
  const { box, cw, ch, u, grid, turned } = L, cell = (x, y) => [box.x + x * cw, box.y + y * ch], zoneAt = new Map(grid.map(([x, y], i) => [x + ',' + y, ZONE[i]])), gap = 5.5 * u, W = c.canvas.width / k, H = c.canvas.height / k;
  dab(c, WATER, (q) => q.rect(0, 0, W, H)); c.lineCap = 'round'; for (let i = 0; i < 90; i++) { const x = W * chance(i), y = H * chance(i + 200); line(c, 'rgba(255,255,255,.34)', 2.4 * u, (q) => { q.moveTo(x, y); q.quadraticCurveTo(x + 5 * u, y - 5 * u, x + 10 * u, y); q.quadraticCurveTo(x + 15 * u, y - 5 * u, x + 20 * u, y); }); }
  for (let z = 0; z < 5; z++) { const parts = []; for (const [x, y] of grid) { if (zoneAt.get(x + ',' + y) !== z) continue; const [a, b] = cell(x, y); parts.push(slab(a + gap, b + gap, cw - gap * 2, ch - gap * 2, 24 * u)); const r = zoneAt.get(x + 1 + ',' + y) === z, d = zoneAt.get(x + ',' + (y + 1)) === z; if (r) parts.push(slab(a + cw / 2, b + gap, cw, ch - gap * 2, 0)); if (d) parts.push(slab(a + gap, b + ch / 2, cw - gap * 2, ch, 0)); if (r && d && zoneAt.get(x + 1 + ',' + (y + 1)) === z) parts.push(slab(a + cw / 2, b + ch / 2, cw, ch, 0)); }
    c.save(); c.translate(0, 5 * u); cut(c, 'rgba(18,23,46,.25)', 3 * u, ...parts); c.restore(); cut(c, LAND[z], 3.2 * u, ...parts); c.save(); c.beginPath(); parts.forEach((s) => s(c)); c.clip('nonzero'); c.globalAlpha = 0.5; for (let i = 0; i < 500; i++) { const x = box.x + box.w * chance(i * 3 + z * 97), y = box.y + box.h * chance(i * 7 + z * 31); dab(c, ['#e6c67c', '#d9ae3f', '#5da565', '#d27f4c', '#7d6bc9'][z], oval(x, y, 3.4 * u, 1.7 * u)); } c.restore(); }
  // the road: one long ribbon with round corners, a bridge wherever it crosses the water
  const pts = L.at, n = pts.length, R = 25 * u, road = (q) => { const m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], s = m(pts[n - 1], pts[0]); q.moveTo(...s); for (let i = 0; i < n; i++) { const e = m(pts[i], pts[(i + 1) % n]); q.arcTo(pts[i][0], pts[i][1], e[0], e[1], R); q.lineTo(...e); } q.closePath(); };
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (ZONE[i] === ZONE[j]) continue; const [x, y] = [(pts[i][0] + pts[j][0]) / 2, (pts[i][1] + pts[j][1]) / 2], flat = Math.abs(pts[i][1] - pts[j][1]) < 2; put(c, x, y, { r: flat ? 0 : Math.PI / 2 }, () => cut(c, '#c98a4b', 3 * u, slab(-17 * u, -19 * u, 34 * u, 38 * u, 5 * u))); }
  line(c, INK, 30 * u, road); line(c, '#525a86', 24 * u, road); c.save(); c.setLineDash([8 * u, 8 * u]); c.lineCap = 'butt'; c.strokeStyle = 'rgba(251,238,209,.85)'; c.lineWidth = 2.6 * u; c.beginPath(); road(c); c.stroke(); c.restore();
  for (const [name, x, y, s] of PLACES) if (s) { const [a, b] = turned ? cell(y, x) : cell(x, y); put(c, a, b + 20 * u * s, { s: u * s }, () => { dab(c, shade, oval(0, 0, 32, 8)); SCENERY[name](c); }); }
}
/**
 * Draw the map. g is the game. o: { t, k (pixels a unit), glow: a list of stops to point at, names: write them out,
 * who: each player's first letter }
 * Tokens are drawn by whoever calls this, because they move.
 */
export function drawTrip(c, L, g, { t = 0, k = 1, glow = null, names = false, who = [] } = {}) {
  const { u, at, cw } = L, base = keep(`trip${Math.round(L.box.x)},${Math.round(L.box.y)},${Math.round(L.cw * 10)},${Math.round(L.ch * 10)},${c.canvas.width}`, c.canvas.width / k, c.canvas.height / k, k, (q) => land(q, L, k)); c.drawImage(base.cv, 0, 0, base.w, base.h);
  STOPS.forEach((s, i) => { const [x, y] = at[i], o = g.own[i], r = s.r === undefined ? null : REGIONS[s.r], lit = !!glow?.includes(i), pulse = lit ? 1 + 0.05 * Math.sin(t * 7) : 1;
    if (lit) { c.globalAlpha = 0.5 + 0.3 * Math.sin(t * 7); dab(c, P.white, circle(x, y - 4 * u, 41 * u)); c.globalAlpha = 1; }
    put(c, x, y, { s: u * pulse }, () => {
      if (s.k === 'alley') { cut(c, r.color, 4.5, circle(0, -4, 30)); cut(c, o >= 0 ? TEAM[o] : P.cream, 0, circle(0, -4, 25)); if (o >= 0 && g.up[i]) put(c, 0, 17, { s: 0.52 }, () => shack(c, TEAM[o], g.up[i], 0.5 + 0.5 * Math.sin(t * 3 + i))); else littlePin(c, 0, 15, 39); }
      else { cut(c, s.k === 'home' ? P.yellow : s.k === 'diner' ? (o >= 0 ? TEAM[o] : '#c4e6df') : '#dfe5f7', 4.5, slab(-28, -31, 56, 54, 15)); icon(c, s.k, 0, -4, s.k === 'pot' ? 50 : 46); }
      const tag = s.price ? (o < 0 ? '$' + s.price : '$' + cover(g, i, 1).toLocaleString('en-US') + (s.k === 'diner' ? '/pin' : '')) : s.k === 'pot' ? '$' + g.pot.toLocaleString('en-US') : ''; if (tag) { c.font = `800 14.5px ${READ}`; const tw = c.measureText(tag).width, mark = o >= 0 && who[o], w = tw + (mark ? 27 : 13), x0 = -w / 2; cut(c, o >= 0 ? TEAM[o] : s.k === 'pot' ? P.yellow : P.cream, 3, slab(x0, 21, w, 18.5, 9)); if (mark) { dab(c, INK, circle(x0 + 9.5, 30.2, 7.4)); text(c, mark, x0 + 9.5, 30.8, 10.5, TEAM[o]); } text(c, tag, mark ? 7 : 0, 30.8, 14.5, INK, READ, '800 '); }
      if (r && o >= 0 && boss(g, s.r) === o) put(c, -26, -27, {}, () => cut(c, P.yellow, 3.4, star(5, 12, 5.6)));
      if (names) { let f = 11.5, w; do { c.font = `700 ${f}px ${READ}`; w = c.measureText(s.name).width + 9; } while (w > cw / u - 4 && (f -= 0.5) > 7); const y1 = tag ? 41.5 : 25; c.globalAlpha = 0.86; dab(c, P.night, slab(-w / 2, y1, w, 15, 7)); c.globalAlpha = 1; text(c, s.name, 0, y1 + 8, f, P.cream, READ, '700 '); }
    });
  });
}
/** 1 to 6, on the next six stops. */
export function drawAhead(c, { at, u }, stops) { stops.forEach((i, n) => { const [x, y] = at[i]; put(c, x + 25 * u, y - 31 * u, { s: u }, () => { cut(c, P.ember, 3, circle(0, 0, 13)); text(c, String(n + 1), 0, 0.8, 17, P.cream); }); }); }
/** The way from stop a to b, u of the way there, with a little hop. */
export function along(L, a, b, u) { const p = L.at[a], q = L.at[b]; return [p[0] + (q[0] - p[0]) * E.io(u), p[1] + (q[1] - p[1]) * E.io(u) - E.hop(u) * 17 * L.u]; }

/* ------------------------------------------------------------------ Duxville: the town */
export function townPlan(box, turned) {
  const cols = turned ? HIGH : WIDE, rows = turned ? WIDE : HIGH, S = Math.min(box.w / (cols + 0.98), box.h / (rows + 0.94)), u = S / 100, x0 = box.x + (box.w - S * cols) / 2, y0 = box.y + (box.h - S * rows) / 2, P$ = (x, y) => (turned ? [x0 + y * S, y0 + x * S] : [x0 + x * S, y0 + y * S]);
  const corner = Array.from({ length: CORNERS }, (_, c) => P$(...spotOf(c))), block = Array.from({ length: BLOCKS }, (_, b) => P$((b % WIDE) + 0.5, Math.floor(b / WIDE) + 0.5)), street = Array.from({ length: STREETS }, (_, e) => { const [a, b] = endsOf(e).map((c) => corner[c]); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a, b]; });
  const near = (list, only, x, y, reach) => { let best = -1, d = reach; for (const i of only || list.keys()) { const q = Math.hypot(x - list[i][0], y - list[i][1]); if (q < d) { d = q; best = i; } } return best; };
  return { kind: 'ville', box, turned, S, u, x0, y0, cols, rows, corner, block, street, hit: (what, x, y, only) => (what === 'corner' ? near(corner, only, x, y, S * 0.52) : what === 'street' ? near(street, only, x, y, S * 0.5) : near(block, only, x, y, S * 0.6)) };
}
const GROUND = ['#8fbf6e', '#6fb58c', '#b9c4dd', '#d9a3cf', '#efd27a'], EDGE = ['#6fa552', '#4f9871', '#94a3c4', '#bd7fb2', '#d9b548'];
/** What stands on each kind of block. */
export const GOOD_ICON = ['maple', 'rubber', 'steel', 'neon', 'corn'];
const YARDS = [
  (c) => { for (const [x, y, s, col] of [[-24, -10, 1, '#d96a29'], [22, -16, 1.1, '#c4472d'], [2, -30, 0.9, '#e8a13c'], [28, 20, 0.8, '#d96a29']]) put(c, x, y, { s }, () => { cut(c, '#8a5327', 3, slab(-3, 0, 6, 13)); cut(c, col, 4, circle(-7, -3, 9), circle(7, -3, 9), circle(0, -12, 11)); }); icon(c, 'maple', -25, 25, 27); },
  (c) => { cut(c, P.cream, 4, slab(-34, -32, 40, 30, 2)); cut(c, '#2d7a55', 4, shape([-38, -31], [-38, -40], [-24, -31], [-24, -40], [-10, -31], [-10, -40], [10, -31])); for (const x of [-27, -12]) dab(c, P.sky, slab(x, -24, 9, 9, 1)); for (const [x, y, s] of [[22, -20, 27], [31, 4, 24], [-28, 22, 25], [25, 26, 26]]) icon(c, 'rubber', x, y, s); },
  (c) => { cut(c, '#6b80a8', 4, slab(-32, -26, 48, 28, 2)); cut(c, '#8fa2c8', 4, shape([-34, -25], [-34, -38], [-18, -25], [-18, -38], [-2, -25], [-2, -38], [18, -25])); cut(c, '#54658a', 4, slab(20, -44, 9, 46, 1)); dab(c, 'rgba(255,255,255,.75)', circle(27, -50, 6), 0); dab(c, 'rgba(255,255,255,.6)', circle(35, -55, 8)); for (const x of [-26, -12, 2]) dab(c, '#ffe6a6', slab(x, -16, 8, 9, 1)); icon(c, 'steel', -26, 24, 26); icon(c, 'steel', 28, 22, 28); },
  (c) => { cut(c, P.navy, 4, slab(-34, -34, 36, 34, 2)); for (let i = 0; i < 4; i++) dab(c, i % 2 ? '#3bd0e0' : '#ff7dbb', slab(-28 + (i % 2) * 14, -28 + Math.floor(i / 2) * 13, 10, 8, 1)); icon(c, 'neon', 24, -22, 40); icon(c, 'neon', -27, 24, 26); line(c, INK, 8, (q) => { q.moveTo(18, 24); q.lineTo(36, 24); q.lineTo(30, 18); q.moveTo(36, 24); q.lineTo(30, 30); }); line(c, '#3bd0e0', 4, (q) => { q.moveTo(18, 24); q.lineTo(36, 24); q.lineTo(30, 18); q.moveTo(36, 24); q.lineTo(30, 30); }); },
  (c) => { for (const [x, y] of [[-30, -10], [-16, -14], [30, -8], [-28, 32], [28, 32]]) put(c, x, y, { s: 0.55 }, () => SCENERY.corn(c)); put(c, 9, -10, { s: 0.66 }, () => SCENERY.barn(c)); },
];
function ground(c, L, g, k) {
  const { u, block, x0, y0, S, cols, rows } = L, W = c.canvas.width / k, H = c.canvas.height / k; dab(c, '#3d8f7c', (q) => q.rect(0, 0, W, H)); for (let i = 0; i < 260; i++) dab(c, i % 3 ? '#358371' : '#4a9f8a', oval(W * chance(i), H * chance(i + 300), 5 * u, 2.4 * u)); for (let i = 0; i < 34; i++) { const x = W * chance(i + 7), y = H * chance(i + 70); if (x > x0 - 24 * u && x < x0 + S * cols + 24 * u && y > y0 - 20 * u && y < y0 + S * rows + 46 * u) continue; put(c, x, y, { s: u * 0.62 }, () => SCENERY.pine(c)); }
  const all = slab(x0 - 15 * u, y0 - 15 * u, S * cols + 30 * u, S * rows + 30 * u, 22 * u); c.save(); c.translate(0, 6 * u); dab(c, 'rgba(18,23,46,.3)', all); c.restore(); cut(c, '#4c5480', 4 * u, all); c.save(); c.setLineDash([7 * u, 8 * u]); c.strokeStyle = 'rgba(251,238,209,.55)'; c.lineWidth = 2 * u; for (const [, , a, b] of L.street) { c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke(); } c.restore();
  g.land.forEach((l, b) => { const [x, y] = block[b]; put(c, x, y, { s: u }, () => { cut(c, 'rgba(18,23,46,.55)', 0, slab(-41, -38, 82, 82, 13)); cut(c, l.g < 0 ? '#8fbf6e' : EDGE[l.g], 3, slab(-41, -41, 82, 82, 13)); dab(c, l.g < 0 ? '#8fbf6e' : GROUND[l.g], slab(-37, -39, 74, 74, 10)); if (l.g < 0) { cut(c, WATER, 3.5, (q) => { q.moveTo(-32, -2); q.bezierCurveTo(-36, -34, 2, -36, 14, -30); q.bezierCurveTo(40, -24, 38, 14, 24, 26); q.bezierCurveTo(4, 38, -34, 30, -32, -2); }); for (const [a, d] of [[-14, -12], [12, 10], [-8, 17]]) line(c, 'rgba(255,255,255,.7)', 2.4, (q) => { q.moveTo(a, d); q.quadraticCurveTo(a + 5, d - 4, a + 10, d); }); for (const [a, d] of [[20, -14], [-20, 14]]) { cut(c, '#4f9d57', 2, circle(a, d, 6)); } return; } YARDS[l.g](c); }); });
}
/**
 * Draw the town. o: { t, k, corners / streets / blocks: numbers of the places they could pick now, hot: a set of the likely numbers,
 * lit: a number that just paid, duckAt: [x, y] while he is on his way, looks: Map of color by player }
 */
export function drawTown(c, L, g, { t = 0, k = 1, corners = null, streets = null, blocks = null, hot = null, lit = 0, duckAt = null, fresh = null } = {}) {
  const { u, corner, block, street } = L, pulse = 0.5 + 0.5 * Math.sin(t * 6), base = keep(`town${g.seed}${Math.round(L.x0)},${Math.round(L.y0)},${Math.round(L.S * 10)},${c.canvas.width}`, c.canvas.width / k, c.canvas.height / k, k, (q) => ground(q, L, g, k)); c.drawImage(base.cv, 0, 0, base.w, base.h);
  g.land.forEach((l, b) => { const [x, y] = block[b]; if (blocks?.includes(b)) put(c, x, y, { s: u }, () => { c.globalAlpha = 0.35 + 0.4 * pulse; line(c, P.white, 5, slab(-41, -41, 82, 82, 13)); c.globalAlpha = 1; }); if (!l.n) return; const on = lit === l.n, nap = b === g.duck; put(c, x - (nap ? 17 * u : 0), y + (nap ? -17 : 3) * u, { s: u * (nap ? 0.86 : on ? 1.12 + 0.1 * pulse : 1), a: nap ? 0.8 : 1 }, () => { if (on && !nap) { c.globalAlpha = 0.6; dab(c, P.yellow, circle(0, 0, 27)); c.globalAlpha = 1; } cut(c, on ? P.ember : '#232a4d', 3.4, circle(0, 0, 18)); c.globalAlpha = 0.5; dab(c, '#fff', oval(-7, -9, 5, 3, -0.6)); c.globalAlpha = 1; text(c, String(l.n), 0, 1.4, l.n > 9 ? 21 : 24, hot?.has(l.n) && !on ? P.yellow : P.cream); }); });
  const strip = (e, col, a = 1, w = 1) => { const [, , p, q] = street[e], len = Math.hypot(q[0] - p[0], q[1] - p[1]), r = Math.atan2(q[1] - p[1], q[0] - p[0]); put(c, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, { r, a, s: w }, () => { const m = len / 2 - 11 * u; cut(c, col, 2.8 * u, slab(-m, -7.6 * u, m * 2, 15.2 * u, 4 * u)); dab(c, '#e6b878', (z) => z.rect(-m, -4.4 * u, m * 2, 8.8 * u)); line(c, 'rgba(90,45,15,.35)', 1.1 * u, (z) => { z.moveTo(-m, -1.5 * u); z.lineTo(m, -1.5 * u); z.moveTo(-m, 1.5 * u); z.lineTo(m, 1.5 * u); }); for (const d of [-14, 0, 14]) dab(c, P.rust, shape([(d + 4) * u, 0], [(d - 3) * u, -3 * u], [(d - 1) * u, 0], [(d - 3) * u, 3 * u])); }); };
  g.lane.forEach((p, e) => { if (p >= 0) strip(e, TEAM[p], 1, fresh?.lane === e ? E.back(Math.min(1, fresh.t * 3), 2) : 1); }); if (streets) for (const e of streets) strip(e, P.white, 0.35 + 0.45 * pulse);
  for (let x = 0; x < CORNERS; x++) { const o = owner(g, x); if (o < 0) continue; const [a, b] = corner[x], big = signed(g, x); put(c, a, b + (big ? 17 : 14) * u, { s: u * (big ? 0.5 : 0.42) * (fresh?.corner === x ? E.back(Math.min(1, fresh.t * 3), 2.4) : 1) }, () => { dab(c, shade, oval(0, 0, 56, 12)); shack(c, TEAM[o], big ? 3 : 1, 0.5 + 0.5 * Math.sin(t * 3 + x)); }); }
  DEPOTS.forEach((d, i) => { const [x, y] = corner[d], dx = Math.abs(x - L.x0) < 1 ? -1 : Math.abs(x - L.x0 - L.S * L.cols) < 1 ? 1 : 0, dy = dx ? 0 : y < L.y0 + 1 ? -1 : 1; put(c, x + dx * 31 * u, y + dy * (dy < 0 ? 33 : 31) * u, { s: u }, () => { cut(c, GOODS[g.depots[i]].color, 3, slab(-17, -13, 34, 26, 7)); icon(c, GOOD_ICON[g.depots[i]], -5, 0, 20); text(c, '2', 10, 0.6, 15, INK); }); });
  if (corners) for (const x of corners) { const [a, b] = corner[x]; put(c, a, b, { s: u * (0.92 + 0.14 * pulse) }, () => { c.globalAlpha = 0.95; cut(c, P.white, 3, circle(0, 0, 13)); dab(c, P.ember, circle(0, 0, 8)); c.globalAlpha = 1; }); }
  { const [x, y] = duckAt || [block[g.duck][0], block[g.duck][1]]; put(c, x + (duckAt || g.duck === g.pond ? 0 : 7 * u), y + (duckAt || g.duck === g.pond ? 24 : 32) * u, { s: u * (duckAt || g.duck === g.pond ? 1 : 0.86) }, () => { dab(c, shade, oval(0, 0, 30, 6)); duck(c, k * u, 60, { mood: duckAt ? 'smug' : 'glee', hat: null }); if (!duckAt) for (let i = 0; i < 2; i++) { const v = (t * 0.45 + i * 0.5) % 1; c.globalAlpha = Math.sin(v * Math.PI); text(c, 'Z', 26 + v * 12, -52 - v * 20, 11 + v * 9, P.cream); c.globalAlpha = 1; } }); }
}
