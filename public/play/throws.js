/*
 * throws.js: turns what a person did (a flick, a swing, two taps) into how a ball leaves the hand.
 * A throw is { x: inches from the middle, angle: slope (+ right), speed: mph, side: -1 hooks left .. 1 hooks right }.
 * Plain math, no screen: scripts/play/throws.test.mjs checks it.
 */
import { FORMS, LANE } from './forms.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), DEG = Math.PI / 180;
export const REACH = 0.04; // a 45 degree flick or swing leaves the hand this far off straight
export const room = (form) => LANE.half - FORMS[form].ball.r * 0.6; // how far over you can line up
const speedAt = (form, share) => { const [a, b] = FORMS[form].speed; return a + (b - a) * clamp(share || 0, 0, 1); };
/** Small wobbles are nobody's fault: ignore them, then ease in. */
const soft = (v, dead) => Math.sign(v) * Math.max(0, Math.abs(v) - dead);

/**
 * A flick. pts: [{ t ms, x px, y px }], oldest first, ending when the finger lifted. It leaves the way the flick started, and bends the
 * way the flick bent, so you draw the line you want. Returns null when it was not a flick (too slow, too short, or not upward).
 */
export function readFlick(pts, { form, x = 0 }) {
  const end = pts.at(-1); if (!end) return null; let i = pts.length - 1; while (i > 0 && end.t - pts[i - 1].t < 260 && pts[i - 1].y > pts[i].y - 1.5) i--; const p = pts.slice(i); if (p.length < 3) return null;
  const a = p[0], dy = a.y - end.y, dx = end.x - a.x, ms = Math.max(8, end.t - a.t), len = Math.hypot(dx, dy); if (dy < 28 || Math.abs(dx) > dy * 1.4) return null;
  // speed over the last part of the flick, so a slow start doesn't count against you
  let j = p.length - 1; while (j > 0 && end.t - p[j - 1].t < 90) j--; const k = p[Math.min(j, p.length - 2)], v = Math.hypot(end.x - k.x, end.y - k.y) / Math.max(8, end.t - k.t), quick = Math.max(v, len / ms); if (quick < 0.28) return null;
  const at = (u) => { const want = a.y - dy * u; let n = 1; while (n < p.length - 1 && p[n].y > want) n++; const [q, r] = [p[n - 1], p[n]], f = q.y === r.y ? 0 : clamp((q.y - want) / (q.y - r.y), 0, 1); return q.x + (r.x - q.x) * f; };
  const mid = at(0.5), out = Math.atan2(mid - a.x, dy / 2) / DEG, back = Math.atan2(end.x - mid, dy / 2) / DEG, bend = soft(back - out, 9), aim = soft(bend ? out : (out + back) / 2, 1.2);
  return { x, angle: Math.tan(clamp(aim, -50, 50) * DEG) * REACH, speed: speedAt(form, Math.pow(clamp((quick - 0.35) / 2.6, 0, 1), 0.62)), side: clamp(bend / 48, -1, 1) };
}

/**
 * A swing. s: [{ t ms, x, y, z }], the phone's turning rate in degrees a second about its own axes while the thumb was down,
 * ending when the thumb lifted. Hold the phone like a remote: arm hanging, screen facing the pins.
 *   speed: how fast the arm was turning as the thumb came up
 *   side:  how fast the wrist was twisting
 *   angle: how far the release strayed from the line of that same swing, so however you hold the phone, straight is straight
 * Returns null when there was no swing.
 */
export function readSwing(s, { form, x = 0, strong = 520, flip = false }) {
  if (s.length < 4) return null; const end = s.at(-1).t, u = []; let turn = 0;
  for (let i = 0; i < s.length; i++) { const dt = i ? Math.min(60, s[i].t - s[i - 1].t) / 1000 : 0; turn += s[i].y * dt * DEG; const c = Math.cos(turn), n = Math.sin(turn); u.push({ t: s[i].t, a: c * s[i].x + n * s[i].z, b: -n * s[i].x + c * s[i].z, y: s[i].y, dt: dt || 0.016 }); } // undo the twist, so the arm's own path is left
  const late = u.filter((q) => end - q.t <= 220), size = (q) => Math.hypot(q.a, q.b), peak = Math.max(...late.map(size)); if (peak < 75) return null;
  const last = u.filter((q) => end - q.t <= 110 && size(q) > peak * 0.35), go = (last.length ? last : late).reduce((m, q) => [m[0] + q.a, m[1] + q.b], [0, 0]);
  let xx = 0, xy = 0, yy = 0; for (const q of u) if (end - q.t > 110) { const w = q.dt; xx += q.a * q.a * w; xy += q.a * q.b * w; yy += q.b * q.b * w; } // the line this arm has been swinging along
  let off = 0; if (xx + yy > 120) { const th = 0.5 * Math.atan2(2 * xy, xx - yy); let p = [Math.cos(th), Math.sin(th)]; if (p[0] * go[0] + p[1] * go[1] < 0) p = [-p[0], -p[1]]; off = Math.atan2(p[0] * go[1] - p[1] * go[0], p[0] * go[0] + p[1] * go[1]) / DEG; }
  const wrist = late.filter((q) => end - q.t <= 130), twist = wrist.reduce((m, q) => m + q.y, 0) / Math.max(1, wrist.length), way = flip ? -1 : 1;
  return { x, angle: -way * Math.tan(clamp(soft(off, 4) * 0.8, -48, 48) * DEG) * REACH, speed: speedAt(form, Math.pow(clamp((peak - 90) / (strong - 90), 0, 1), 0.8)), side: way * clamp(soft(twist, 55) / 330, -1, 1), peak };
}

/** Two taps: aim -1..1 where the arrow was, power 0..1 where the bar was, spin -1..1. */
export const readTaps = (form, { x = 0, aim, power, spin = 0 }) => ({ x, angle: aim * 0.036, speed: speedAt(form, power), side: clamp(spin, -1, 1) });

/** Keep any throw, including one that came over the network, inside what an arm can do. */
export function sane(form, b) { const n = (v, d = 0) => (Number.isFinite(+v) ? +v : d), [lo, hi] = FORMS[form].speed, r = room(form); return { x: clamp(n(b?.x), -r, r), angle: clamp(n(b?.angle), -0.06, 0.06), speed: clamp(n(b?.speed, lo), lo, hi), side: clamp(n(b?.side), -1, 1) }; }
