/*
 * sim.js: rolls one ball. Give it a form, the pins that are standing and how the ball left the hand; it returns the whole roll as
 * a recording, plus which pins fell. Everyone who runs the same roll gets the same answer on any device, so friends, TVs and the
 * other lanes only ever send each other the few numbers that describe the throw.
 *
 * Only + - * / and Math.sqrt are used outside the physics engine, because those give identical results in every browser.
 * Units: inches, pounds, seconds. z is 0 at the head pin; the foul line is at +720 (60 ft).
 */
import { FORMS, LANE, MPH, has } from './forms.js';

export const HZ = 60; // recorded frames a second
const SUB = 5, DT = 1 / (HZ * SUB), G = 386.09, HAND = 34; // the ball becomes a physics body this far in front of the head pin
const round = (v, k = 1e4) => Math.round(v * k) / k;

/* ------------------------------------------------------------------ down the lane */
const BEND = 2.0e-4; // a full-turn tenpin ball bends about 16 in, and arrives about 4 degrees off straight
/** How hard a turning ball bends at each part of the lane: a little in the oil, most of it at the dry end. */
const grip = (gone) => (gone < 0.58 ? 0.25 : gone < 0.7 ? 0.25 + ((gone - 0.58) / 0.12) * 0.75 : 1);

/** The ball from the foul line to the pins, one entry per step: [x, y, z, vx, vz, wx, wz]. side < 0 hooks left. */
function travel(form, ball, bumpers) {
  const f = FORMS[form], R = f.ball.r, foul = LANE.headFt * 12, edge = LANE.half, out = [], share = (ball.speed - f.speed[0]) / (f.speed[1] - f.speed[0]);
  const v0 = ball.speed * MPH, bend = ball.side * f.ball.hook * BEND * (1.25 - 0.5 * share), gut = edge + LANE.gutter / 2;
  let x = ball.x, z = foul - 4, slope = ball.angle, gutter = 0, y = R, vx = 0, vy = 0, vz = -v0, turned = 1;
  for (let n = 0; n < 40 * HZ * SUB; n++) {
    const gone = (foul - z) / foul;
    if (!gutter) {
      vz = -v0 * (1 - 0.13 * gone); slope += bend * turned * grip(gone) * -vz * DT;
      if (bumpers && ((x > edge - R && slope > 0) || (x < R - edge && slope < 0))) { slope *= -0.72; turned *= 0.3; }
      vx = slope * -vz; if (!bumpers && (x > edge || x < -edge)) gutter = x > 0 ? 1 : -1;
    } else {
      // Dropped off the side: settle into the channel and keep going, a little slower.
      const to = gutter * gut; vx = vx * (1 - 9 * DT) + (to - x) * 60 * DT; if ((x - to) * gutter > 1.6) { x = to + gutter * 1.6; vx *= -0.35; }
      vy -= G * DT; y += vy * DT; const floor = R - LANE.gutterDepth; if (y < floor) { y = floor; vy *= -0.18; }
      vz *= 1 - 0.1 * DT;
    }
    // It skids out of the hand and is rolling by the dry end. The leftover tilt is what you see on a hooking ball.
    const roll = 0.55 + 0.45 * (gone < 0.6 ? gone / 0.6 : 1); out.push([x, y, z, vx, vz, (vz / R) * roll, -ball.side * f.ball.hook * 9 * (gutter ? 0 : 1) - vx / R]);
    if (z <= HAND) break;
    x += vx * DT; z += vz * DT;
  }
  return { path: out, gutter };
}
/** Where a ball would cross the head pin's line, ignoring gutters. Used by aim lines and house bowlers. */
export function landing(form, ball) {
  const f = FORMS[form], foul = LANE.headFt * 12, share = (ball.speed - f.speed[0]) / (f.speed[1] - f.speed[0]), bend = ball.side * f.ball.hook * BEND * (1.25 - 0.5 * share);
  let x = ball.x, slope = ball.angle; for (let z = foul - 4; z > 0; z -= 6) { slope += bend * grip((foul - z) / foul) * 6; x += slope * 6; } return x;
}
/** The lane curve itself, for drawing: [x, z] every `step` inches until `until` inches from the head pin. */
export function track(form, ball, step = 24, until = 0) {
  const f = FORMS[form], foul = LANE.headFt * 12, share = (ball.speed - f.speed[0]) / (f.speed[1] - f.speed[0]), bend = ball.side * f.ball.hook * BEND * (1.25 - 0.5 * share), out = []; let x = ball.x, slope = ball.angle;
  for (let z = foul - 4, k = 0; z >= until; z -= 4, k += 4) { if (k % step === 0) out.push([x, z]); slope += bend * grip((foul - z) / foul) * 4; x += slope * 4; } return out;
}

/* ------------------------------------------------------------------ pins as physics bodies */
const ringed = new Map();
/** Points around a stack of rings: [height, radius]. Fixed tables of sine and cosine keep it identical everywhere. */
const C16 = [1, 0.9238795, 0.7071068, 0.3826834, 0, -0.3826834, -0.7071068, -0.9238795, -1, -0.9238795, -0.7071068, -0.3826834, 0, 0.3826834, 0.7071068, 0.9238795];
const rings = (rows) => { const p = new Float32Array(rows.length * 48); let i = 0; for (const [h, r] of rows) for (let a = 0; a < 16; a++) { p[i++] = r * C16[a]; p[i++] = h; p[i++] = r * C16[(a + 12) % 16]; } return p; };

/** Mass properties of a turned shape, spread evenly through it. */
function inertia(outline, lb, cg) {
  let m = 0, long = 0, across = 0;
  for (let i = 1; i < outline.length; i++) {
    const [y0, d0] = outline[i - 1], [y1, d1] = outline[i], h = y1 - y0; if (h <= 0) continue;
    const r = (d0 + d1) / 4, y = (y0 + y1) / 2 - cg, a = r * r * h; m += a; long += (a * r * r) / 2; across += a * ((r * r) / 4 + (h * h) / 12 + y * y);
  }
  return { across: (across / m) * lb, long: (long / m) * lb };
}

/** Collider pieces for a form's pin, with the pin's base at y = 0. Round parts are true spheres, so pins roll off each other smoothly. */
function pinPieces(R, form) {
  if (ringed.has(form)) return ringed.get(form);
  const p = FORMS[form].pin, o = p.outline, C = R.ColliderDesc, out = [], at = (h) => { for (let i = 1; i < o.length; i++) if (o[i][0] >= h) { const [a, b] = [o[i - 1], o[i]]; return (a[1] + ((b[1] - a[1]) * (h - a[0])) / (b[0] - a[0] || 1)) / 2; } return 0; };
  if (p.flat) out.push(() => C.convexHull(rings([0, 3.5, 7.875, 12.25, 15.75].map((h) => [h, at(h)]))));
  else {
    const belly = o.reduce((a, b) => (b[1] > a[1] ? b : a)), H = p.h, headAt = o[o.length - 5], neck = o.filter((q) => q[0] > belly[0] && q[0] < headAt[0]).reduce((a, b) => (b[1] < a[1] ? b : a));
    const top = headAt[1] / 2, low = Math.max(belly[0] - belly[1] / 2 + 0.05, belly[0] * 0.42);
    out.push(() => C.convexHull(rings([[0, o[0][1] / 2], [low, at(low)]])));
    out.push(() => C.ball(belly[1] / 2).setTranslation(0, belly[0], 0));
    out.push(() => C.convexHull(rings([[belly[0], belly[1] / 2 - 0.04], [belly[0] + (neck[0] - belly[0]) * 0.5, at(belly[0] + (neck[0] - belly[0]) * 0.5) - 0.02], [neck[0], neck[1] / 2]])));
    out.push(() => C.convexHull(rings([[neck[0] - 0.2, neck[1] / 2], [headAt[0], top * 0.96]])));
    out.push(() => C.ball(top).setTranslation(0, H - top, 0));
  }
  if (p.band) out.push(() => { const [h, half, r] = p.band; const c = C.roundCylinder(half - 0.16, r - 0.16, 0.16).setTranslation(0, h, 0); c.band = true; return c; });
  ringed.set(form, out); return out;
}

/* ------------------------------------------------------------------ the pin deck */
const PIN = 0x00010001, still = { x: 0, y: 0, z: 0, w: 1 };
function deckWorld(R, form) {
  const f = FORMS[form], w = new R.World({ x: 0, y: -G, z: 0 }), C = R.ColliderDesc, back = -f.deckBack, front = 60;
  w.timestep = DT; w.lengthUnit = 6; w.numSolverIterations = 6; w.maxCcdSubsteps = 2;
  const box = (x, y, z, X, Y, Z, bounce, slide) => w.createCollider(C.cuboid(X, Y, Z).setTranslation(x, y, z).setRestitution(bounce).setFriction(slide));
  const mid = (front + back) / 2, len = (front - back) / 2;
  box(0, -2, mid, LANE.half, 2, len, 0.35, 0.28); // the deck
  for (const s of [-1, 1]) {
    box(s * (LANE.half + LANE.gutter / 2 + 1), -LANE.gutterDepth - 1, mid, LANE.gutter / 2 + 1, 1, len, 0.2, 0.3); // gutters
    box(s * (LANE.kick + 2), 14, mid - 20, 2, 26, len + 20, 0.55, 0.22); // kickbacks
  }
  box(0, -11, back - 24, 34, 1, 24, 0.05, 0.9); // pit floor
  box(0, 20, back - 31, 34, 34, 2, 0.03, 0.9); // cushion
  box(0, 47, mid - 20, 34, 1, len + 30, 0.05, 0.4); // under the pinsetter
  return w;
}

function addPin(R, w, form, pos, rot) {
  const f = FORMS[form], p = f.pin, I = (p.inertia ||= inertia(p.outline, p.lb, p.cg));
  const b = w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(pos[0], pos[1], pos[2]).setRotation(rot || still).setAdditionalMassProperties(p.lb, { x: 0, y: p.cg, z: 0 }, { x: I.across, y: I.long, z: I.across }, still).setLinearDamping(0.05).setAngularDamping(0.25).setCcdEnabled(true).setCanSleep(false));
  for (const make of pinPieces(R, form)) { const c = make(); c.setDensity(0).setFriction(c.band ? 0.55 : p.slide).setRestitution(c.band ? p.bandBounce : p.bounce).setCollisionGroups(PIN); if (c.band) c.setRestitutionCombineRule(R.CoefficientCombineRule.Max); w.createCollider(c, b); }
  return b;
}

/** Straight up, on the deck, on its base. */
const upright = (r) => 1 - 2 * (r.x * r.x + r.z * r.z);

/*
 * roll({ form, set, ball, wood, bumpers })
 *   set   bits of the pins standing on their spots
 *   ball  { x inches from center at the foul line, angle as a slope (+ is right), speed mph, side -1 hook left .. 1 hook right }
 *   wood  candlepin only: where each pin is now, [pin, x, y, z, qx, qy, qz, qw], for pins that moved or fell and stayed
 * Returns { frames, stride, count, hz, standing, wood, gutter, hitAt, hits, first }.
 *   frames: ball then every pin, 7 numbers each (x y z, qx qy qz qw). A pin that is not on the lane sits at y = -999.
 */
export function roll(R, input) {
  const form = input.form, f = FORMS[form], n = f.n, b = input.ball;
  const ball = { x: round(b.x), angle: round(b.angle, 1e6), speed: round(b.speed), side: round(b.side) };
  const { path, gutter } = travel(form, ball, input.bumpers), stride = 7 * (n + 1), rec = [];
  const wood = new Map((input.wood || []).map((r) => [r[0], r]));
  const spot = (i) => [f.spots[i][0], 0, f.spots[i][1]];

  /* where the pins are before the ball arrives */
  const start = [];
  for (let i = 0; i < n; i++) { const m = wood.get(i); start.push(m ? { p: m.slice(1, 4), q: { x: m[4], y: m[5], z: m[6], w: m[7] } } : has(input.set, i) ? { p: spot(i), q: still } : null); }
  const put = (row, o, p, q) => { row[o] = p[0]; row[o + 1] = p[1]; row[o + 2] = p[2]; row[o + 3] = q.x; row[o + 4] = q.y; row[o + 5] = q.z; row[o + 6] = q.w; };
  let bq = { x: 0, y: 0, z: 0, w: 1 };
  const turn = (wx, wz, dt) => { const hx = wx * dt * 0.5, hz = wz * dt * 0.5, q = bq, r = { x: q.x + hx * q.w - hz * q.y, y: q.y + hz * q.x - hx * q.z, z: q.z + hz * q.w + hx * q.y, w: q.w - hx * q.x - hz * q.z }, l = Math.sqrt(r.x * r.x + r.y * r.y + r.z * r.z + r.w * r.w); bq = { x: r.x / l, y: r.y / l, z: r.z / l, w: r.w / l }; };
  const idle = new Float32Array(stride); for (let i = 0; i < n; i++) { const s = start[i]; if (s) put(idle, 7 * (i + 1), s.p, s.q); else idle[7 * (i + 1) + 1] = -999; }
  for (let k = 0; k < path.length; k++) { const s = path[k]; if (k % SUB === 0) { const row = idle.slice(); put(row, 0, [s[0], s[1], s[2]], bq); rec.push(row); } turn(s[5], s[6], DT); }

  /* gutter ball: it just rolls on into the pit */
  const last = path[path.length - 1], hits = [], arrive = rec.length;
  if (gutter) {
    let [x, y, z, , vz, wx] = last; vz = Math.min(vz, -60);
    for (let k = 0; k < 110; k++) { for (let s = 0; s < SUB; s++) { z += vz * DT; turn(wx, 0, DT); } if (z < -f.deckBack) { y -= 2.2; vz *= 0.9; } const row = idle.slice(); put(row, 0, [x, y, z], bq); rec.push(row); if (y < -30) break; }
    return done(rec, stride, { standing: standingNow(start, input.set, wood, f), wood: input.wood || [], gutter: true, hits: [{ t: (path.findIndex((s) => Math.abs(s[0]) > LANE.half) || 0) * DT, k: 'gutter', p: 0.6 }], hitAt: null, first: null });
  }

  /* the deck */
  const w = deckWorld(R, form), bodies = start.map((s) => (s ? addPin(R, w, form, s.p, s.q) : null));
  for (let k = 0; k < 6; k++) w.step(); // let everything touch down before the ball gets there
  const B = w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(last[0], f.ball.r, last[2]).setRotation(bq).setLinvel(last[3], 0, last[4]).setAngvel({ x: last[5], y: 0, z: last[6] }).setCcdEnabled(true).setCanSleep(false).setLinearDamping(0).setAngularDamping(0.05));
  const mass = f.ball.lb, bi = 0.4 * mass * f.ball.r * f.ball.r; w.createCollider(R.ColliderDesc.ball(f.ball.r).setDensity(0).setRestitution(0.5).setFriction(0.12), B); B.setAdditionalMassProperties(mass, { x: 0, y: 0, z: 0 }, { x: bi, y: bi, z: bi }, still, true);
  const was = bodies.map(() => [0, 0, 0]); let ballWas = [last[3], 0, last[4]], first = null, hitAt = null, quiet = 0, inPit = false;
  for (let frame = 0; frame < 9 * HZ; frame++) {
    for (let s = 0; s < SUB; s++) w.step();
    const row = new Float32Array(stride), t = (arrive + frame) / HZ, bp = B.translation(); let busy = 0;
    if (!inPit && bp.y < -6) { inPit = true; B.setLinearDamping(4); }
    put(row, 0, [bp.x, bp.y, bp.z], B.rotation());
    const bv = B.linvel(), kick = Math.sqrt((bv.x - ballWas[0]) ** 2 + (bv.z - ballWas[2]) ** 2); ballWas = [bv.x, bv.y, bv.z];
    for (let i = 0; i < n; i++) {
      const b1 = bodies[i], o = 7 * (i + 1); if (!b1) { row[o + 1] = -999; continue; }
      const p = b1.translation(), q = b1.rotation(), v = b1.linvel(), old = was[i], dv = Math.sqrt((v.x - old[0]) ** 2 + (v.y - old[1]) ** 2 + (v.z - old[2]) ** 2); was[i] = [v.x, v.y, v.z];
      put(row, o, [p.x, p.y, p.z], q);
      if (dv > 26) { if (hitAt === null) { hitAt = t; } if (first === null && kick > 2) first = i; hits.push({ t: round(t, 1e3), k: 'pin', p: round(Math.min(1, dv / 330), 1e2), x: round(p.x, 10) }); }
      const pit = p.y < -5.5; if (pit && !b1.slow) { b1.slow = true; b1.setLinearDamping(5); b1.setAngularDamping(6); }
      // A lying pin loses its roll on real wood, and the sweep is down about three seconds after the ball arrives.
      const since = hitAt === null ? 0 : t - hitAt; if (!pit && since > 1.3 && !b1.lying && upright(q) < 0.6) { b1.lying = true; b1.setLinearDamping(f.wood ? 2.2 : 1.6); b1.setAngularDamping(f.wood ? 3.4 : 2.6); }
      if (!pit) { const a = b1.angvel(); busy = Math.max(busy, Math.abs(v.x) + Math.abs(v.y) + Math.abs(v.z) + (Math.abs(a.x) + Math.abs(a.z)) * 3); }
    }
    rec.push(row);
    // Finished once the ball is away and nothing on the deck has moved for a third of a second.
    const away = bp.z < -f.deckBack - 4 || bp.y < -4 || Math.abs(bv.x) + Math.abs(bv.z) < 1.5;
    quiet = away && busy < 1.6 ? quiet + 1 : 0; const late = hitAt === null ? frame / HZ - 1.2 : t - hitAt; if (quiet > 16 || (away && late > (f.wood ? 4.6 : 3.1))) break;
  }

  /* what is left */
  let standing = 0; const left = [];
  for (let i = 0; i < n; i++) {
    const b1 = bodies[i]; if (!b1) continue; const p = b1.translation(), q = b1.rotation(), onDeck = p.y > -1 && p.z > -f.deckBack - 2, up = upright(q) > 0.95 && p.y > -0.4 && p.y < 0.6;
    if (up && Math.abs(p.x) < LANE.half + 1.2) standing |= 1 << i;
    if (f.wood && onDeck && p.z < 24) left.push([i, round(p.x, 1e3), round(Math.max(p.y, 0), 1e3), round(p.z, 1e3), round(q.x), round(q.y), round(q.z), round(q.w)]);
  }
  w.free();
  return done(rec, stride, { standing, wood: left, gutter: false, hits, hitAt, first });
}
/** Wood that is lying down never counts as standing. */
function standingNow(start, set, wood, f) { let m = 0; for (let i = 0; i < f.n; i++) if (start[i] && (!wood.has(i) ? has(set, i) : upright(start[i].q) > 0.95)) m |= 1 << i; return m; }
function done(rec, stride, extra) { const frames = new Float32Array(rec.length * stride); rec.forEach((r, i) => frames.set(r, i * stride)); return { frames, stride, count: rec.length, hz: HZ, ...extra }; }

/** Just the ball's way down the lane, worked out at once, so it can leave the hand while the pins are still being figured out. */
export function leadIn(input) {
  const f = FORMS[input.form], n = f.n, stride = 7 * (n + 1), b = input.ball, ball = { x: round(b.x), angle: round(b.angle, 1e6), speed: round(b.speed), side: round(b.side) }, { path } = travel(input.form, ball, input.bumpers), rows = [], idle = new Float32Array(stride), wood = new Map((input.wood || []).map((r) => [r[0], r]));
  for (let i = 0; i < n; i++) { const o = 7 * (i + 1), w = wood.get(i); if (w) idle.set(w.slice(1), o); else if (has(input.set, i)) idle.set([f.spots[i][0], 0, f.spots[i][1], 0, 0, 0, 1], o); else idle[o + 1] = -999; }
  let a = 0; for (let k = 0; k < path.length; k++) { if (k % SUB === 0) { const row = idle.slice(); row.set([path[k][0], path[k][1], path[k][2], Math.sin(a / 2), 0, 0, Math.cos(a / 2)], 0); rows.push(row); } a += path[k][5] * DT; }
  return done(rows, stride, { standing: input.set, wood: [], gutter: false, hits: [], hitAt: null, first: null });
}
/** Move a pin onto its spot for the next ball, or clear everything (null). Candlepin keeps its wood where it lies. */
export const nextSet = (form, result) => ({ set: result.standing, wood: FORMS[form].wood ? result.wood : [] });
