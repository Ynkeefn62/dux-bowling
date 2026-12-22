/*
 * motion.js — poses, and celebration clips built from key poses.
 * Clips are for lane displays, results screens and stickers. The creator never plays one while a bowler is editing.
 */
import * as THREE from './vendor/three.js';
import { DEG, clamp, lerp } from './sculpt.js';
import { POSES } from './registry.js';

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), q1 = new THREE.Quaternion();
const eul = (q, x, y, z) => q.setFromEuler(new THREE.Euler(x * DEG, y * DEG, z * DEG, 'YXZ'));
/** Turn a pose entry into bone rotations: { Bone: Quaternion, lift, hands, ball }. Angles in degrees; see POSES in registry.js. */
export function poseRotations(p, D) {
  const out = {}, set = (n) => (out[n] = new THREE.Quaternion()), sp = p.spine || [0, 0, 0], hd = p.head || [0, 0, 0], st = D.stoop;
  eul(set('Hips'), 0, p.turn || 0, p.hips || 0); eul(set('Spine'), sp[0] * 0.5 + st * 0.5, sp[1] * 0.5, sp[2] * 0.5); eul(set('Spine2'), sp[0] * 0.5 + st * 0.5, sp[1] * 0.5, sp[2] * 0.5); eul(set('Neck'), hd[0] * 0.4 - st * 0.4, hd[1] * 0.4, hd[2] * 0.4); eul(set('Head'), hd[0] * 0.6 - st * 0.6, hd[1] * 0.6, hd[2] * 0.6);
  for (const [k, n, s] of [['L', 'Left', 1], ['R', 'Right', -1]]) {
    const a = p[k] || { sh: [2, 9], el: 14 }, [f, o, tw = 0] = a.sh, q = set(n + 'Arm'); // swing out, then forward, then twist about the arm
    q.setFromAxisAngle(Z, s * o * DEG).multiply(q1.setFromAxisAngle(X, -f * DEG)).multiply(q1.setFromAxisAngle(Y, s * (tw + (a.up ? 90 : 0)) * DEG));
    set(n + 'ForeArm').setFromAxisAngle(X, -(a.el || 0) * DEG); const w = a.wr || [0, 0, 0]; eul(set(n + 'Hand'), w[0], s * w[1], s * w[2]);
    const g = p['leg' + k] || [0, 2, 0]; set(n + 'UpLeg').setFromAxisAngle(Z, s * (g[1] || 0) * DEG).multiply(q1.setFromAxisAngle(X, -g[0] * DEG)); set(n + 'Leg').setFromAxisAngle(X, (g[2] || 0) * DEG); eul(set(n + 'Foot'), g[3] ?? clamp(g[0] - (g[2] || 0), -40, 50), 0, -s * (g[1] || 0));
  }
  out.lift = p.lift || 0; out.hands = { Left: p.L?.hand, Right: p.R?.hand }; out.ball = p.ball || null; return out;
}
/** Lowest foot height, so a grounded pose always keeps a foot on the lane. */
function footDrop(rig) { const v = new THREE.Vector3(); let m = 9; rig.B.Hips.updateMatrixWorld(true); const base = rig.B.Hips.parent.getWorldPosition(new THREE.Vector3()).y; for (const n of ['LeftFoot', 'RightFoot']) { rig.B[n].getWorldPosition(v); m = Math.min(m, v.y - base - rig.D.ankle); } return m; }
export function applyRotations(rig, R) { for (const n in rig.B) if (R[n]) rig.B[n].quaternion.copy(R[n]); rig.B.Hips.position.copy(rig.rest); rig.B.Hips.position.y += R.lift - footDrop(rig); }
export function applyPose(rig, p) { const R = poseRotations(p, rig.D); applyRotations(rig, R); rig.setHands(R.hands); rig.setBall(R.ball); }

/* ------------------------------------------------------------------ celebration clips */
const open = (o, sq = 0, arc = -1) => ({ open: o, squint: sq, arc });
/** In-between poses that only exist inside clips. */
const MOVES = {
  crouch: { spine: [20, 0, 0], head: [-10, 0, 0], L: { sh: [-34, 16], el: 34, hand: 'fist' }, R: { sh: [-34, 16], el: 34, hand: 'fist' }, legL: [44, 8, 82], legR: [44, 8, 82] },
  land: { spine: [10, 0, 0], head: [-8, 0, 0], L: { sh: [16, 116, 0], el: 62, up: true, hand: 'fist' }, R: { sh: [16, 116, 0], el: 62, up: true, hand: 'fist' }, legL: [30, 10, 54], legR: [30, 10, 54] },
  windup: { spine: [4, -10, 3], head: [0, 6, -3], L: { sh: [6, 12], el: 40, hand: 'fist' }, R: { sh: [62, 30, 0], el: 96, up: false, hand: 'fist' }, legL: [10, 6, 16], legR: [2, 6, 10] },
  pump: { spine: [12, 12, -5], head: [2, -8, 5], L: { sh: [-6, 16], el: 60, hand: 'fist' }, R: { sh: [-10, 20, -6], el: 122, hand: 'fist' }, legL: [40, 5, 52], legR: [4, 6, 20] },
  push: { spine: [8, 0, 0], head: [-4, 0, 0], L: { sh: [58, 6, -20], el: 30, hand: 'grip' }, R: { sh: [58, 2, -16], el: 26, hand: 'grip' }, legL: [4, 2, 8], legR: [22, 2, 26], ball: 'hand' },
  back: { spine: [30, 0, 0], head: [-24, 0, 0], L: { sh: [30, 50, 0], el: 20, hand: 'open' }, R: { sh: [-62, 8, 0], el: 4, hand: 'grip' }, legL: [30, 2, 34], legR: [-14, 4, 24], ball: 'hand' },
  follow: { spine: [22, 6, 0], head: [-18, 0, 0], L: { sh: [-6, 74, 0], el: 14, hand: 'open' }, R: { sh: [138, 4, -10], el: 34, hand: 'open' }, legL: [36, 0, 44], legR: [-44, 12, 26] },
  leanA: { spine: [2, 0, -13], head: [0, 0, -9], hips: 4, L: { sh: [8, 40], el: 24, hand: 'open' }, R: { sh: [10, 24], el: 50, hand: 'open' }, legL: [0, 7, 4], legR: [6, 7, 14] },
  leanB: { spine: [4, 0, -24], head: [0, 0, -16], hips: 7, L: { sh: [10, 74], el: 22, hand: 'open' }, R: { sh: [14, 32], el: 66, hand: 'open' }, legL: [0, 13, 2], legR: [14, 5, 30] },
  noL: { ...POSES.gutter, head: [8, 20, 7] }, noR: { ...POSES.gutter, head: [8, -20, 7] },
  waveB: { ...POSES.wave, head: [0, 0, 4], R: { sh: [16, 112, 0], el: 32, up: true, hand: 'open' } },
  flapUp: { spine: [6, 0, 6], head: [-4, 0, -7], hips: -7, L: { sh: [8, 98, -88], el: 140, hand: 'fist' }, R: { sh: [8, 98, -88], el: 140, hand: 'fist' }, legL: [16, 7, 30], legR: [2, 6, 6] },
  flapDown: { spine: [12, 0, 0], head: [2, 0, 0], L: { sh: [4, 24, -70], el: 144, hand: 'fist' }, R: { sh: [4, 24, -70], el: 144, hand: 'fist' }, legL: [26, 7, 46], legR: [26, 7, 46] },
  flapUp2: { spine: [6, 0, -6], head: [-4, 0, 7], hips: 7, L: { sh: [8, 98, -88], el: 140, hand: 'fist' }, R: { sh: [8, 98, -88], el: 140, hand: 'fist' }, legL: [2, 6, 6], legR: [16, 7, 30] },
};
const FACES = {
  focus: { mouth: { smile: 0.1 }, eyes: open(0.84, 0.2), brow: [-0.5, -0.5] }, effort: { mouth: { smile: 0.1, w: 0.8, teeth: 2, open: 0.2 }, eyes: open(0.8, 0.4), brow: [-0.7, -0.7] }, hope: { mouth: { smile: 0.1, w: 0.7, open: 0.24, oval: true, teeth: 0 }, eyes: open(1.16), brow: [1.1, 1.1], sad: 0.5, gaze: [-12, 0] },
  joy: POSES.strike.expr, wow: { mouth: { smile: 0.8, open: 0.7, teeth: 1, w: 1.1 }, eyes: open(1.18), brow: [1.1, 1.1] }, yes: POSES.spare.expr, sad: POSES.gutter.expr, hi: POSES.wave.expr, fun: { mouth: { smile: 1, open: 0.36, teeth: 2, w: 1.18, rise: 0.34 }, eyes: open(0, 0, 1), brow: [0.8, 0.8] },
};
/** keys: t seconds, p pose, f face, lift jump height, e easing into this key. */
export const CLIPS = {
  strike: { label: 'Strike', dur: 2.6, keys: [{ t: 0, p: 'stand' }, { t: 0.32, p: 'crouch', f: 'wow' }, { t: 0.62, p: 'strike', f: 'joy', lift: 0.44, e: 'out' }, { t: 0.9, p: 'land', f: 'joy', e: 'in' }, { t: 1.2, p: 'strike', f: 'joy', lift: 0.32, e: 'out' }, { t: 1.46, p: 'land', f: 'joy', e: 'in' }, { t: 1.78, p: 'strike', f: 'joy', lift: 0 }, { t: 2.6, p: 'strike', f: 'joy', lift: 0 }] },
  spare: { label: 'Spare', dur: 1.9, keys: [{ t: 0, p: 'stand' }, { t: 0.32, p: 'windup', f: 'focus' }, { t: 0.5, p: 'pump', f: 'yes', e: 'out' }, { t: 0.78, p: 'windup', f: 'yes' }, { t: 0.96, p: 'pump', f: 'yes', e: 'out' }, { t: 1.35, p: 'spare', f: 'yes' }, { t: 1.9, p: 'spare', f: 'yes' }] },
  turkey: { label: 'Turkey', dur: 1.12, loop: true, keys: [{ t: 0, p: 'flapDown', f: 'fun' }, { t: 0.28, p: 'flapUp', f: 'fun', lift: 0.03 }, { t: 0.56, p: 'flapDown', f: 'fun' }, { t: 0.84, p: 'flapUp2', f: 'fun', lift: 0.03 }, { t: 1.12, p: 'flapDown', f: 'fun' }] },
  gutter: { label: 'Gutter', dur: 3, keys: [{ t: 0, p: 'stand', f: 'focus' }, { t: 0.42, p: 'leanA', f: 'hope' }, { t: 0.95, p: 'leanB', f: 'hope' }, { t: 1.2, p: 'leanB', f: 'hope' }, { t: 1.65, p: 'gutter', f: 'sad' }, { t: 1.95, p: 'noL', f: 'sad' }, { t: 2.25, p: 'noR', f: 'sad' }, { t: 2.6, p: 'gutter', f: 'sad' }, { t: 3, p: 'gutter', f: 'sad' }] },
  roll: { label: 'Roll', dur: 2.5, ball: true, release: 1.34, keys: [{ t: 0, p: 'ready', f: 'focus' }, { t: 0.42, p: 'push', f: 'focus' }, { t: 0.98, p: 'back', f: 'focus' }, { t: 1.34, p: 'roll', f: 'effort', e: 'in' }, { t: 1.62, p: 'follow', f: 'hope', e: 'out' }, { t: 2.5, p: 'follow', f: 'hope' }] },
  wave: { label: 'Wave', dur: 0.9, loop: true, keys: [{ t: 0, p: 'wave', f: 'hi' }, { t: 0.45, p: 'waveB', f: 'hi' }, { t: 0.9, p: 'wave', f: 'hi' }] },
  cheer: { label: 'Cheer', dur: 0.96, loop: true, keys: [{ t: 0, p: 'land', f: 'wow' }, { t: 0.4, p: 'cheer', f: 'wow', lift: 0.26, e: 'out' }, { t: 0.8, p: 'land', f: 'wow', e: 'in' }, { t: 0.96, p: 'land', f: 'wow' }] },
};
const EASE = { io: (u) => u * u * (3 - 2 * u), out: (u) => 1 - (1 - u) * (1 - u), in: (u) => u * u };
const poseOf = (k) => MOVES[k.p] || POSES[k.p] || POSES.stand;
export const clipExpressions = (c) => [...new Map((c?.keys || []).map((k) => [k.f || 'rest', FACES[k.f]]))];
/** Put the rig at time t (seconds) of clip c. */
export function sampleClip(rig, c, t) {
  t = c.loop ? ((t % c.dur) + c.dur) % c.dur : clamp(t, 0, c.dur); const K = c.keys; let i = 0; while (i < K.length - 1 && K[i + 1].t <= t) i++;
  const a = K[i], b = K[Math.min(i + 1, K.length - 1)], u = b.t > a.t ? EASE[b.e || 'io']((t - a.t) / (b.t - a.t)) : 0; rig.cache ||= new Map();
  const rot = (k) => { if (!rig.cache.has(k)) { const R = poseRotations(poseOf(k), rig.D); R.lift = k.lift ?? 0; rig.cache.set(k, R); } return rig.cache.get(k); }, A = rot(a), B = rot(b), M = { lift: lerp(A.lift, B.lift, u) };
  for (const n in rig.B) if (A[n] && B[n]) M[n] = A[n].clone().slerp(B[n], u); applyRotations(rig, M);
  const near = u < 0.5 ? a : b, H = rot(near).hands; rig.setHands(H); rig.show(near.f || 'rest', FACES[near.f]);
  if (c.ball) { if (!rig.let) { applyRotations(rig, rot(K.find((k) => k.t === c.release))); rig.let = rig.ballAt(1); applyRotations(rig, M); } const w = (R) => (R.ball === 'hand' ? 1 : 0); rig.carryBall(t < c.release ? lerp(w(A), w(B), u) : 1, Math.max(0, t - c.release)); } else rig.setBall(null);
}
