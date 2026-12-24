// node scripts/play/throws.test.mjs : flicks and swings, including messy ones
import { readFlick, readSwing, readTaps, sane, REACH } from '../../public/play/throws.js';
import { landing } from '../../public/play/sim.js';
let bad = 0, n = 0; const ok = (name, yes, got) => { n++; if (!yes) { bad++; console.log('FAIL', name, JSON.stringify(got)); } }, near = (a, b, e) => Math.abs(a - b) <= e;
/* flicks: path(u) gives x px for a flick `h` px tall over `ms` */
const flick = (h, ms, path = () => 0, o = {}) => { const p = []; for (let t = -120; t < 0; t += 16) p.push({ t, x: 0, y: 600 }); for (let t = 0; t <= ms; t += 16) p.push({ t, x: path(t / ms), y: 600 - (h * t) / ms }); return readFlick(p, { form: 'tenpin', x: 0, ...o }); };
let f = flick(260, 160); ok('straight flick', f && near(f.angle, 0, 1e-6) && f.side === 0 && f.speed > 14, f); const gentle = flick(160, 300), hard = flick(420, 140); ok('harder is faster', gentle.speed < f.speed && f.speed < hard.speed, [gentle.speed, f.speed, hard.speed]);
f = flick(260, 160, (u) => 60 * u); ok('flick right goes right', f.angle > 0.004 && Math.abs(f.side) < 0.1, f); f = flick(260, 160, (u) => 70 * u - 110 * u * u); ok('bend left hooks left, leaving to the right', f.angle > 0 && f.side < -0.2, f); f = flick(260, 160, (u) => 3 * Math.sin(u * 9)); ok('a shaky finger is still straight', near(f.angle, 0, 0.0009) && f.side === 0, f);
ok('a slow drag is not a throw', flick(120, 1200) === null); ok('a tap is not a throw', readFlick([{ t: 0, x: 0, y: 0 }, { t: 40, x: 1, y: 1 }], { form: 'tenpin' }) === null); ok('sideways is lining up', readFlick([0, 1, 2, 3, 4, 5].map((i) => ({ t: i * 16, x: i * 30, y: 600 - i * 6 })), { form: 'tenpin' }) === null); ok('down is not a throw', readFlick([0, 1, 2, 3, 4, 5].map((i) => ({ t: i * 16, x: 0, y: 600 + i * 30 })), { form: 'tenpin' }) === null);
/*
 * A pretend arm. Back for 0.6 s, forward for 0.42 s, thumb up near the bottom. `fast` peak deg/s forward, `drift` degrees the forward swing
 * strays from the back swing (+ right), `wrist` deg/s of twist near the end (- hooks left), `grip` degrees the phone is turned in the hand.
 */
const D = Math.PI / 180;
function swing({ fast = 420, drift = 0, wrist = 0, grip = 0, noise = 0, hz = 60, back = true, late = 0 } = {}) { const out = [], step = 1000 / hz; let turn = grip * D, r = 7; const rnd = () => ((r = (r * 48271) % 2147483647) / 2147483647 - 0.5) * 2 * noise;
  for (let t = back ? 0 : 600; t <= 960 + late; t += step) { const fwd = t > 600, w = fwd ? fast * Math.sin(Math.min(1, (t - 600) / 420) * Math.PI * 0.62) : -fast * 0.45 * Math.sin((t / 600) * Math.PI), d = fwd ? drift * D * Math.min(1, (t - 600) / 250) : 0, X = w * Math.cos(d), Z = -w * Math.sin(d), y = t > 780 ? wrist : 0; turn += y * D * (step / 1000); const c = Math.cos(turn), s = Math.sin(turn); out.push({ t, x: c * X - s * Z + rnd(), y: y + rnd(), z: s * X + c * Z + rnd() }); } return out; }
const read = (o, x = {}) => readSwing(swing(o), { form: 'duckpin', ...x });
let s = read(); ok('straight swing goes straight', near(s.angle, 0, 0.0004) && s.side === 0 && s.speed > 17, s); ok('faster arm, faster ball', read({ fast: 180 }).speed < s.speed && read({ fast: 700 }).speed > s.speed, [read({ fast: 180 }).speed, s.speed, read({ fast: 700 }).speed]);
for (const grip of [-60, -30, 20, 45, 80, 170]) { const g = read({ grip, noise: 14 }); ok('straight whatever the grip ' + grip, Math.abs(g.angle) < 0.003 && Math.abs(g.side) < 0.05, g); }
const R = read({ drift: 18 }), L = read({ drift: -18 }); ok('drift right goes right, left goes left', R.angle > 0.003 && L.angle < -0.003, [R.angle, L.angle]); ok('same with a turned grip', read({ drift: 18, grip: 35 }).angle > 0.003, read({ drift: 18, grip: 35 }));
s = read({ wrist: -260 }); ok('turning the wrist left hooks left', s.side < -0.4 && Math.abs(s.angle) < 0.004, s); s = read({ wrist: 260, noise: 14 }); ok('and right', s.side > 0.4 && Math.abs(s.angle) < 0.004, s); ok('mirror switch', read({ wrist: -260 }, { flip: true }).side > 0.4);
ok('30 readings a second is enough', near(read({ hz: 30 }).angle, 0, 0.002) && read({ hz: 30 }).speed > 15, read({ hz: 30 })); ok('no back swing still works', read({ back: false })?.speed > 15, read({ back: false })); ok('a late thumb still counts', read({ late: 90 }).speed > 17, read({ late: 90 }));
ok('holding still is not a throw', readSwing(Array.from({ length: 60 }, (_, i) => ({ t: i * 16, x: 3, y: -2, z: 1 })), { form: 'duckpin' }) === null); ok('a stray nudge is not a throw', read({ fast: 60 }) === null);
/* what that means at the pins */
const at = (b) => landing('duckpin', b).toFixed(1); console.log('at the pins: drift 6/12/18/25 deg ->', [6, 12, 18, 25].map((d) => at(read({ drift: d }))).join(' / '), 'in; wrist -120/-260/-400 ->', [-120, -260, -400].map((w) => at(read({ wrist: w }))).join(' / '), 'in; flick 5/10/20 deg ->', [5, 10, 20].map((a) => landing('tenpin', flick(260, 160, (u) => 260 * Math.tan(a * D) * u)).toFixed(1)).join(' / '), 'in');
ok('taps', near(readTaps('tenpin', { aim: 1, power: 1 }).speed, 21, 0.01)); { const b = sane('tenpin', { x: 1e9, angle: 'x', speed: NaN, side: -7 }); ok('nothing silly gets through', b.x < 21 && b.angle === 0 && b.speed === 10 && b.side === -1, b); }
console.log(bad ? `${bad} of ${n} FAILED` : `all ${n} throw checks pass`); process.exit(bad ? 1 : 0);
