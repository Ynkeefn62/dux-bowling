/*
 * bots.js: house bowlers. One set of brains for the ones you play against (their balls go through the real physics), and a quick
 * guess at the pins for the ones on far lanes, where nobody could tell the difference and a phone shouldn't have to work it out.
 */
import { FORMS, has, list } from './forms.js';
import { landing } from './sim.js';
import { REACH } from './throws.js';

const bell = (r) => (r() + r() + r() + r() - 2) * 1.05; // roughly a normal spread
export const SKILLS = { easy: { name: 'Easygoing', miss: 8.5, pace: 0.36 }, good: { name: 'League night', miss: 3.3, pace: 0.55 }, pro: { name: 'Sharpshooter', miss: 1.5, pace: 0.62 } };
const HARDER = { duckpin: 1.1, rbduck: 1.15, candlepin: 0.9, fivepin: 2.5, ninepin: 1.15 }; // how much wider they miss, so their averages come out like a real league sheet
export const HOUSE = ['Gus', 'Marge', 'Dot', 'Earl', 'Peg', 'Lou', 'Rosie', 'Hank', 'Fern', 'Otis', 'Vi', 'Sal', 'Bea', 'Walt', 'Nell', 'Ray', 'Ida', 'Chet', 'June', 'Moe', 'Trudy', 'Art', 'Wanda', 'Biff'];

/** Where to send the ball for these pins: at the front one, a little to the side that sweeps the rest. */
export function target(form, set) {
  const f = FORMS[form], up = list(set).sort((a, b) => f.spots[b][1] - f.spots[a][1]); if (!up.length) return 0; const first = f.spots[up[0]], touch = f.ball.r + f.pin.r; let best = first[0], most = -1;
  for (let k = -5; k <= 5; k++) for (const p of up.slice(0, 3)) { const x = f.spots[p][0] + (k / 5) * touch * 0.8, n = up.filter((i) => Math.abs(f.spots[i][0] - x) < touch * 0.92).length + (Math.abs(k) === 1 ? 0.2 : 0) - Math.abs(k) * 0.03; if (n > most) { most = n; best = x; } }
  return set === f.all ? (f.key === 'fivepin' ? 1.6 : 2.3) : best;
}
/** A throw at those pins, with a human wobble. */
export function botThrow(form, set, skill, rand = Math.random) {
  const f = FORMS[form], s = SKILLS[skill] || SKILLS.good, share = Math.min(1, Math.max(0.12, s.pace + bell(rand) * 0.09)), ball = { x: 0, angle: 0, speed: f.speed[0] + (f.speed[1] - f.speed[0]) * share, side: set === f.all && skill !== 'easy' ? -0.35 + bell(rand) * 0.06 : 0 };
  const want = target(form, set) + bell(rand) * s.miss * (HARDER[form] || 1); ball.x = Math.max(-14, Math.min(14, want * -0.35 + (ball.side ? 5 : 0))); let a = 0; for (let i = 0; i < 4; i++) { a += (want - landing(form, { ...ball, angle: a })) / 716; } ball.angle = Math.max(-REACH, Math.min(REACH, a)); return ball;
}
/** Which pins a ball would leave, near enough, for a lane across the room. */
export function guess(form, set, ball, rand = Math.random) {
  const f = FORMS[form], x = landing(form, ball); if (Math.abs(x) > 21) return set; const touch = f.ball.r + f.pin.r, heavy = f.ball.lb / f.pin.lb, down = new Set(), go = (i, dx, k) => { if (down.has(i) || !has(set, i)) return; down.add(i); const [px, pz] = f.spots[i]; for (const j of list(set)) { if (down.has(j)) continue; const [qx, qz] = f.spots[j], d = Math.hypot(qx - px, qz - pz); if (d > 23 || qz > pz + 3) continue; const want = Math.atan2(qx - px, pz - qz), off = Math.abs(want - dx), chance = (d < 13 ? 0.78 : 0.4) * Math.exp(-off * 1.25) * k * (f.pin.r / 2.2); if (rand() < chance) go(j, want * 0.7 + (rand() - 0.5) * 0.9, k * 0.86); } };
  let px = x; const slope = ball.angle + ball.side * f.ball.hook * 0.05; for (const i of list(set).sort((a, b) => f.spots[b][1] - f.spots[a][1])) { const [qx, qz] = f.spots[i], at = px + slope * -qz, gap = qx - at; if (Math.abs(gap) < touch) { go(i, Math.asin(Math.max(-1, Math.min(1, gap / touch))), 1); if (heavy < 2) px -= gap * 0.5; else px -= gap * 0.1; } }
  let left = 0; for (const i of list(set)) if (!down.has(i)) left |= 1 << i; return left;
}
