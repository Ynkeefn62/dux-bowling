// node scripts/play/pins.test.mjs : pins behave like pins, in every form of bowling
import fs from 'node:fs';
import { loadRapier } from '../../public/play/vendor/rapier.js';
import { HZ, roll } from '../../public/play/sim.js';
import { FORMS, FORM_KEYS, count, has } from '../../public/play/forms.js';
import { botThrow } from '../../public/play/bots.js';
const R = await loadRapier(fs.readFileSync(new URL('../../public/play/vendor/rapier.wasm', import.meta.url)));
let bad = 0, n = 0; const ok = (name, yes, got) => { n++; if (!yes) { bad++; console.log('FAIL', name, got === undefined ? '' : JSON.stringify(got)); } };
let seed = 7; const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
/** How upright pin k is in frame j: 1 standing straight, 0 on its side. */
const up = (r, j, k) => { const o = j * r.stride + 7 * (k + 1); return 1 - 2 * (r.frames[o + 3] ** 2 + r.frames[o + 5] ** 2); }, at = (r, j, k) => [0, 1, 2].map((i) => r.frames[j * r.stride + 7 * (k + 1) + i]);
/** The middle of the pin, [x, height, depth]. A pin hanging over the edge of the pit has its middle past the edge. */
const middle = (r, j, k, h) => { const o = j * r.stride + 7 * (k + 1), [x, y, z, w] = [3, 4, 5, 6].map((i) => r.frames[o + i]), v = [x * y - w * z, 0.5 - x * x - z * z, y * z + w * x]; return at(r, j, k).map((a, i) => a + v[i] * h); };
/** The farthest pin k ever gets from where it started, in inches, and the most it ever leans. */
const stir = (r, k) => { const a = at(r, 0, k); let far = 0, lean = 1; for (let j = 0; j < r.count; j++) { far = Math.max(far, Math.hypot(...at(r, j, k).map((v, i) => v - a[i]))); lean = Math.min(lean, up(r, j, k)); } return [far, lean]; };

for (const form of FORM_KEYS) {
  const f = FORMS[form], mid = (f.speed[0] + f.speed[1]) / 2, fast = f.speed[1];
  // 1. Pins nobody touches do not move. Not a shiver, not from a ball in the gutter, and not from a ball going by.
  for (const [angle, speed] of [[0.05, mid], [-0.05, fast]]) { const r = roll(R, { form, set: f.all, wood: [], ball: { x: 0, angle, side: 0, speed } }); ok(`${form}: a gutter ball leaves every pin standing`, r.gutter && r.standing === f.all, r.standing); for (let k = 0; k < f.n; k++) { const [far, lean] = stir(r, k); ok(`${form}: pin ${k + 1} is still when nothing touches it`, far < 1e-6 && lean > 1 - 1e-6, [far, lean]); } }
  const right = f.spots.reduce((b, s, i) => (s[0] > f.spots[b][0] ? i : b), 0); { const r = roll(R, { form, set: 1 << right, wood: [], ball: { x: -8, angle: 0, side: 0, speed: fast } }), [far] = stir(r, right); ok(`${form}: a ball on the other side of the lane is a miss`, r.standing === 1 << right && far < 1e-6, far); }

  // 2. When it is over it is over: every pin is standing straight or down flat, and none of them is still on the move.
  for (let t = 0; t < 10; t++) {
    const last = t % 2 === 1, r = roll(R, { form, set: f.all, wood: [], ball: botThrow(form, f.all, t % 3 ? 'good' : 'easy', rnd), clear: last }), z = r.count - 1;
    for (let k = 0; k < f.n; k++) {
      const y = at(r, z, k)[1], [, my, mz] = middle(r, z, k, f.pin.h); if (my < -3 || mz < -f.deckBack) continue; const u = up(r, z, k), moved = Math.hypot(...at(r, z, k).map((v, i) => v - at(r, z - 6, k)[i]));
      if (has(r.standing, k)) ok(`${form}: a pin that counts as standing is upright on the deck`, u > 0.998 && Math.abs(y) < 0.05, [u, y]); else ok(`${form}: a pin that fell is not left half up`, u < 0.5, [t, k + 1, u]); ok(`${form}: the roll ends with the pins at rest`, moved < 0.05, moved);
    }
    // 3. The bar takes everything that fell, and on the last ball everything that didn't.
    const s = r.sweep, any = Array.from({ length: f.n }, (_, k) => k).filter((k) => !has(r.standing, k)).some((k) => { const [, y, d] = middle(r, z, k, f.pin.h); return d > -f.deckBack && y > -3; }); if (!s) { ok(`${form}: fallen pins on the deck get swept`, f.wood && !last ? true : !any && !(last && r.standing), [t, r.standing]); continue; }
    for (let k = 0; k < f.n; k++) { if (has(r.standing, k) && !last) continue; const o = (s.count - 1) * r.stride + 7 * (k + 1), y = s.frames[o + 1], depth = s.frames[o + 2]; ok(`${form}: the sweep leaves nothing behind`, y < -3 || depth < -f.deckBack, [t, k + 1, y, depth]); }
  }
  // 4. The same throw always gives the same answer. Devices only send each other the throw.
  const b = botThrow(form, f.all, 'pro', rnd), p = roll(R, { form, set: f.all, wood: [], ball: b }), q = roll(R, { form, set: f.all, wood: [], ball: b }); ok(`${form}: the same throw twice`, p.standing === q.standing && p.count === q.count && p.frames.every((v, i) => v === q.frames[i]));
  ok(`${form}: a good ball knocks some down, and it does not take all day`, count(f.all & ~p.standing) > 0 && p.count / HZ < 12, [p.standing, p.count / HZ]);
}
console.log(bad ? `${bad} of ${n} pin checks failed` : `all ${n} pin checks passed`); process.exit(bad ? 1 : 0);
