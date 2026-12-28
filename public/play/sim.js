/*
 * sim.js: rolls one ball. Give it a form, the pins that are standing and how the ball left the hand; it returns the whole roll as
 * a recording, plus which pins fell. Everyone who runs the same roll gets the same answer on any device, so friends, TVs and the
 * other lanes only ever send each other the few numbers that describe the throw.
 *
 * Only + - * / and Math.sqrt are used outside the physics engine, because those give identical results in every browser.
 * Units: inches, pounds, seconds. z is 0 at the head pin; the foul line is at +720 (60 ft).
 */
import { FORMS, LANE, MPH, count, has } from './forms.js';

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
const ringed = new Map(), FOOT = 0.6;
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

/**
 * Collider pieces for a form's pin, with the pin's base at y = 0. Round parts are true spheres, so pins roll off each other smoothly.
 * The base is a true flat disc (a candlepin has one at each end): a many-sided base makes a pin shiver on the spot until it falls.
 */
function pinPieces(R, form) {
  if (ringed.has(form)) return ringed.get(form);
  const p = FORMS[form].pin, o = p.outline, C = R.ColliderDesc, out = [], at = (h) => { for (let i = 1; i < o.length; i++) if (o[i][0] >= h) { const [a, b] = [o[i - 1], o[i]]; return (a[1] + ((b[1] - a[1]) * (h - a[0])) / (b[0] - a[0] || 1)) / 2; } return 0; };
  const foot = (y) => out.push(() => { const c = C.cylinder(FOOT / 2, o[0][1] / 2).setTranslation(0, y, 0); c.foot = true; return c; }); foot(FOOT / 2);
  if (p.flat) { foot(p.h - FOOT / 2); out.push(() => C.convexHull(rings([FOOT / 2, 3.5, 7.875, 12.25, p.h - FOOT / 2].map((h) => [h, at(h)])))); }
  else {
    const belly = o.reduce((a, b) => (b[1] > a[1] ? b : a)), H = p.h, headAt = o[o.length - 5], neck = o.filter((q) => q[0] > belly[0] && q[0] < headAt[0]).reduce((a, b) => (b[1] < a[1] ? b : a));
    const top = headAt[1] / 2, low = Math.max(belly[0] - belly[1] / 2 + 0.05, belly[0] * 0.42);
    out.push(() => C.convexHull(rings([[FOOT / 2, at(FOOT / 2)], [low, at(low)]])));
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
  box(0, -8.5, back + 1, 34, 4.4, 1, 0.05, 0.9); // the end of the lane, so nothing slides back under it
  box(0, 20, back - 31, 34, 34, 2, 0.03, 0.9); // cushion
  box(0, 47, mid - 20, 34, 1, len + 30, 0.05, 0.4); // under the pinsetter
  return w;
}

function addPin(R, w, form, i, pos, rot) {
  const p = FORMS[form].pin, I = (p.inertia ||= inertia(p.outline, p.lb, p.cg)), parts = [];
  const b = w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(pos[0], pos[1], pos[2]).setRotation(rot || still).setAdditionalMassProperties(p.lb, { x: 0, y: p.cg, z: 0 }, { x: I.across, y: I.long, z: I.across }, still).setLinearDamping(0.05).setAngularDamping(0.25).setCcdEnabled(true).setCanSleep(false));
  for (const make of pinPieces(R, form)) { const c = make(); c.setDensity(0).setFriction(c.band ? 0.55 : p.slide).setRestitution(c.band ? p.bandBounce : p.bounce).setCollisionGroups(PIN); if (c.band) c.setRestitutionCombineRule(R.CoefficientCombineRule.Max); parts.push(w.createCollider(c, b)); }
  return { i, b, parts, energy: null, up: 1, rising: false, still: 0, stuck: 0, slips: 0, held: null, pit: false, vel: [0, 0, 0] };
}

/** Put the pins out. They start asleep, so nothing moves until something hits it. (One step without gravity lets the engine see them first.) */
function stand(R, w, form, start, awake) { const pins = start.map((s, i) => (s ? addPin(R, w, form, i, s.p, s.q) : null)).filter(Boolean); if (!awake) { w.gravity = { x: 0, y: 0, z: 0 }; w.step(); w.gravity = { x: 0, y: -G, z: 0 }; for (const p of pins) p.b.sleep(); } return pins; }

/** 1 is straight up, 0 is flat on its side. */
const upright = (r) => 1 - 2 * (r.x * r.x + r.z * r.z), size = (v) => Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z), times = (v, k) => ({ x: v.x * k, y: v.y * k, z: v.z * k });

/* ------------------------------------------------------------------ looking after the pins */
/*
 * The engine is good at collisions, but left alone it gets two things about wood wrong. A pin rocking on its base gains energy from
 * nowhere, so one that was only brushed swings wider and wider until it falls over. And a pin on its side never quite stops, because
 * nothing slows its rolling. So:
 *   - a pin rocking with nothing against it can only lose energy, and loses a share each time its base slaps down (steady);
 *   - a pin on its side is slowed by the wood until it stops, and one that ends up leaning on something slides off it (settle);
 *   - a pin that has stopped is held where it is until something hits it (hold).
 * Every pin a roll leaves behind is therefore either standing dead straight or lying down.
 *
 * (The engine can put pins to sleep, but only a pin nobody has touched: one that has been in a collision keeps sinking in its sleep.)
 */
const NONE = { x: 0, y: 0, z: 0 }, SLAP = 0.93, STRAIGHT = 0.99998, LYING = 0.36, DRAG = 0.055;

/** Is the ball, or a pin that is still moving, against this one? */
function pushed(w, pin, by) { let yes = false; for (const c of pin.parts) { w.contactPairsWith(c, (o) => { const b = !yes && o.parent(); if (b && !by.get(b.handle)?.held) w.contactPair(c, o, (m) => { if (m.numSolverContacts() > 0) yes = true; }); }); if (yes) break; } return yes; }

/** Off the deck: in a gutter, or over the edge of one. */
const astray = (t) => t.y < -0.4 || Math.abs(t.x) > LANE.half + 1.2;
/** Stop a pin where it is. `straight` stands it up properly first: it was a hair off. */
function hold(pin, straight) { const b = pin.b; let q = b.rotation(), t = b.translation(); if (straight) { const l = Math.sqrt(q.y * q.y + q.w * q.w); q = { x: 0, y: q.y / l, z: 0, w: q.w / l }; t = { x: t.x, y: 0, z: t.z }; } pin.held = { t, q }; pin.still = 0; pin.energy = null; keep(pin); }
function keep(pin) { const b = pin.b; b.setTranslation(pin.held.t, false); b.setRotation(pin.held.q, false); b.setLinvel(NONE, false); b.setAngvel(NONE, false); }

/** After each step of the engine: a held pin stays put unless it was really hit, and a pin on its feet rocks the way wood does. */
function steady(w, pin, p, by) {
  const b = pin.b; if (pin.held) { if (size(b.linvel()) < 1.6 && size(b.angvel()) < 0.6) return keep(pin); pin.held = null; }
  const q = b.rotation(), up = upright(q); if (up < 0.85) { pin.energy = null; pin.up = up; pin.rising = false; return; }
  const v = b.linvel(), a = b.angvel(), I = p.inertia, turn = a.x * 2 * (q.x * q.y - q.w * q.z) + a.y * up + a.z * 2 * (q.y * q.z + q.w * q.x), all = a.x * a.x + a.y * a.y + a.z * a.z;
  const moving = 0.5 * (p.lb * (v.x * v.x + v.y * v.y + v.z * v.z) + I.across * (all - turn * turn) + I.long * turn * turn), height = p.lb * G * (b.translation().y + p.cg * up), alone = !pushed(w, pin, by); let k = 1;
  if (alone) {
    if (pin.energy !== null && moving + height > pin.energy) k = moving > 0 && pin.energy > height ? Math.sqrt((pin.energy - height) / moving) : 0;
    if (pin.rising && up < pin.up) k *= SLAP;
    if (k < 1) { b.setLinvel(times(v, k), false); b.setAngvel(times(a, k), false); } pin.energy = height + moving * k * k;
  } else { pin.energy = null; if (moving < 10 * p.lb) { k = 0.985; b.setLinvel(times(v, k), false); b.setAngvel(times(a, k), false); } } // nudged by something slow: it still loses a little
  if (up !== pin.up) pin.rising = up > pin.up; pin.up = up;
  pin.still = up > STRAIGHT && moving * k * k < 0.5 * p.lb ? pin.still + (alone ? 5 : 1) : 0; if (pin.still > 50 && !astray(b.translation())) hold(pin, true);
}

/** Once a frame, for a pin that is no longer standing straight. */
function settle(R, pin, f) {
  const p = f.pin, b = pin.b, q = b.rotation(), up = upright(q); if (pin.held) return;
  if (up > 0.85) {
    const off = astray(b.translation()), slow = size(b.linvel()) < 0.9 && size(b.angvel()) < 0.35, rocks = off && up > 0.99; pin.stuck = rocks || slow ? pin.stuck + 1 : 0;
    if (rocks && pin.stuck > 24 && pin.slips < 6) { pin.stuck = 0; pin.slips++; pin.energy = null; b.setLinvel({ x: 0, y: 18, z: -30 }, false); b.setAngvel({ x: -6, y: 0, z: 0 }, false); return; } // on its feet in the gutter: over it goes, toward the pit
    if (!slow || pin.stuck < 10) return; if (!off && up > 0.9985) return hold(pin, true); pin.still = 9; // a hair off straight because something lies against it: that is a pin still standing
  }
  const t = b.translation(), low = t.y + p.cg * up < (p.band ? p.band[2] : p.r) + 0.7, x = 2 * (q.x * q.y - q.w * q.z), z = 2 * (q.y * q.z + q.w * q.x), l = Math.sqrt(x * x + z * z) || 1, dx = x / l, dz = z / l;
  if (low) { const v = b.linvel(), a = b.angvel(), s = size(v), r = size(a), k = (DRAG * G) / HZ, j = k / p.r; b.setLinvel(times(v, s > k ? 1 - k / s : 0), false); b.setAngvel(times(a, r > j ? 1 - j / r : 0), false); }
  const v = b.linvel(), a = b.angvel(); pin.still = size(v) < 0.9 && size(a) < 0.35 ? pin.still + 1 : 0;
  // A banded pin can balance on its rubber and the edge of its base. Real ones roll on over it.
  if (p.band && pin.still > 1 && up > 0.42 && up < 0.75 && t.y > 0.2) { const w = 5; b.setAngvel({ x: dz * w, y: 0, z: -dx * w }, false); b.setLinvel({ x: dx * w * 2.6, y: 0, z: dz * w * 2.6 }, false); pin.still = 0; return; }
  if (pin.still < 7) return; if (up < LYING || pin.slips > 5) return hold(pin);
  // Propped up against something: take away the grip under it and let it go down.
  pin.slips++; pin.still = pin.stuck = 0; pin.energy = null; for (const c of pin.parts) { c.setFriction(0.01); c.setFrictionCombineRule(R.CoefficientCombineRule.Min); }
  if (t.y < -1 || t.z < 1 - f.deckBack) return b.setLinvel({ x: -dx * 8, y: 26 + 8 * pin.slips, z: -30 }, false); // caught in a gutter or on the last edge: off you go
  const side = x > 0 ? -1 : 1, push = 5 * pin.slips; b.setLinvel({ x: (-dx - side * dz) * push, y: 0, z: (-dz + side * dx) * push }, false);
}

/* ------------------------------------------------------------------ clearing the deck */
export const PUSH = 0.75; // seconds the bar takes to go from the front of the deck to the pit
/** Where the bar is, `t` seconds after it sets off. */
export const barAt = (form, from, t) => { const u = t <= 0 ? 0 : t >= PUSH ? 1 : t / PUSH; return from + (-FORMS[form].deckBack - 5 - from) * u * u * (3 - 2 * u); };
/** The sweep pushes everything still in `w` into the pit. Real wood: pins roll, turn and pile up in front of it. */
function sweepUp(R, w, form, pins, lifted, stride) {
  const f = FORMS[form], left = pins.filter((p) => !has(lifted, p.i)), rec = []; for (const p of pins) if (has(lifted, p.i)) w.removeRigidBody(p.b); if (!left.length) return null; let from = 18;
  for (const p of left) { const t = p.b.translation(), q = p.b.rotation(), tip = t.z + 2 * (q.y * q.z + q.w * q.x) * f.pin.h; p.b.wakeUp(); for (const c of p.parts) { c.setRestitution(0); c.setRestitutionCombineRule(R.CoefficientCombineRule.Min); } // pushed, not bounced
    if (t.y > -4 && Math.max(t.z, tip) + 4 > from) from = Math.min(46, Math.max(t.z, tip) + 4); }
  const bar = w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 0, from)), add = (x, y, X, Y) => w.createCollider(R.ColliderDesc.cuboid(X, Y, 0.8).setTranslation(x, y, 0).setFriction(0.3).setRestitution(0), bar); add(0, 4.9, 29.7, 4.6); add(25.4, -1.4, 4.2, 1.7); add(-25.4, -1.4, 4.2, 1.7);
  for (let k = 0; k < PUSH * HZ + 14; k++) {
    for (let s = 1; s <= SUB; s++) { bar.setNextKinematicTranslation({ x: 0, y: 0, z: barAt(form, from, (k + s / SUB) / HZ) }); w.step(); }
    const row = new Float32Array(stride); for (let i = 0; i <= f.n; i++) row[7 * i + 1] = -999;
    for (const p of left) { const t = p.b.translation(), q = p.b.rotation(), o = 7 * (p.i + 1); if (t.y < -5.5 && !p.pit) { p.pit = true; p.b.setLinearDamping(5); p.b.setAngularDamping(6); } row[o] = t.x; row[o + 1] = t.y; row[o + 2] = t.z; row[o + 3] = q.x; row[o + 4] = q.y; row[o + 5] = q.z; row[o + 6] = q.w; } rec.push(row);
  }
  return { frames: flat(rec, stride), count: rec.length, from };
}
const flat = (rec, stride) => { const out = new Float32Array(rec.length * stride); rec.forEach((r, i) => out.set(r, i * stride)); return out; };

/*
 * roll({ form, set, ball, wood, bumpers, clear })
 *   set   bits of the pins standing on their spots
 *   ball  { x inches from center at the foul line, angle as a slope (+ is right), speed mph, side -1 hook left .. 1 hook right }
 *   wood  candlepin only: where each pin is now, [pin, x, y, z, qx, qy, qz, qw], for pins that moved or fell and stayed
 *   clear true on the last ball at a rack: the sweep then takes the standing pins too. A number does that only if this many or fewer are left
 * Returns { frames, stride, count, hz, standing, wood, gutter, hitAt, hits, first, sweep }.
 *   sweep: { frames, count, from }, the fallen pins being pushed into the pit afterwards by a bar that starts at z = from
 *   frames: ball then every pin, 7 numbers each (x y z, qx qy qz qw). A pin that is not on the lane sits at y = -999.
 */
const clears = (c, standing) => c === true || (Number.isInteger(c) && count(standing) <= c);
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
    let sweep = null; if (clears(input.clear, standingNow(start, input.set, wood, f)) && start.some(Boolean)) { const w = deckWorld(R, form), pins = stand(R, w, form, start); sweep = sweepUp(R, w, form, pins, 0, stride); w.free(); }
    return done(rec, stride, { sweep, standing: standingNow(start, input.set, wood, f), wood: input.wood || [], gutter: true, hits: [{ t: (path.findIndex((s) => Math.abs(s[0]) > LANE.half) || 0) * DT, k: 'gutter', p: 0.6 }], hitAt: null, first: null });
  }

  /* the deck */
  const w = deckWorld(R, form), pins = stand(R, w, form, start, input.awake), by = new Map(pins.map((p) => [p.b.handle, p]));
  const B = w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(last[0], f.ball.r, last[2]).setRotation(bq).setLinvel(last[3], 0, last[4]).setAngvel({ x: last[5], y: 0, z: last[6] }).setCcdEnabled(true).setCanSleep(false).setLinearDamping(0).setAngularDamping(0.05));
  const mass = f.ball.lb, bi = 0.4 * mass * f.ball.r * f.ball.r; w.createCollider(R.ColliderDesc.ball(f.ball.r).setDensity(0).setRestitution(0.5).setFriction(0.12), B); B.setAdditionalMassProperties(mass, { x: 0, y: 0, z: 0 }, { x: bi, y: bi, z: bi }, still, true);
  let ballWas = [last[3], last[4]], first = null, hitAt = null, quiet = 0, inPit = false;
  for (let frame = 0; frame < 12 * HZ; frame++) {
    const awake = pins.filter((p) => !p.pit && !p.b.isSleeping());
    for (let s = 0; s < SUB; s++) { w.step(); for (const p of awake) steady(w, p, f.pin, by); }
    const row = idle.slice(), t = (arrive + frame) / HZ, bp = B.translation(), bv = B.linvel(), kick = Math.sqrt((bv.x - ballWas[0]) ** 2 + (bv.z - ballWas[1]) ** 2); ballWas = [bv.x, bv.z];
    if (!inPit && bp.y < -6) { inPit = true; B.setLinearDamping(4); } put(row, 0, [bp.x, bp.y, bp.z], B.rotation()); let busy = false;
    for (const pin of pins) {
      const b1 = pin.b, p = b1.translation(), v = b1.linvel(), old = pin.vel, dv = Math.sqrt((v.x - old[0]) ** 2 + (v.y - old[1]) ** 2 + (v.z - old[2]) ** 2);
      if (dv > 26) { if (hitAt === null) { hitAt = t; } if (first === null && kick > 2) first = pin.i; hits.push({ t: round(t, 1e3), k: 'pin', p: round(Math.min(1, dv / 330), 1e2), x: round(p.x, 10) }); }
      if (!pin.pit && p.y < -5.5) { pin.pit = true; b1.setLinearDamping(5); b1.setAngularDamping(6); } if (pin.pit) busy ||= p.y > -25 && size(v) > 6; else if (!b1.isSleeping()) { settle(R, pin, f); busy ||= !pin.held; }
      const n1 = b1.linvel(); pin.vel = [n1.x, n1.y, n1.z]; const at = b1.translation(); put(row, 7 * (pin.i + 1), [at.x, at.y, at.z], b1.rotation());
    }
    rec.push(row);
    // Finished once the ball is away and every pin on the deck has come to rest.
    const away = bp.z < -f.deckBack - 4 || bp.y < -4 || Math.abs(bv.x) + Math.abs(bv.z) < 1.5; quiet = away && !busy ? quiet + 1 : 0; if (quiet > 8 || (away && (hitAt === null ? frame / HZ : t - hitAt) > 8.5)) break;
  }

  /* what is left */
  let standing = 0; const left = [];
  for (const { i, b: b1 } of pins) {
    const p = b1.translation(), q = b1.rotation(), up = upright(q) > 0.998 && p.y > -0.4 && p.y < 0.4 && Math.abs(p.x) < LANE.half + 1.2;
    if (up) standing |= 1 << i; if (f.wood && p.y > -5 && p.z > -f.deckBack - 2 && p.z < 24) left.push([i, round(p.x, 1e3), round(p.y, 1e3), round(p.z, 1e3), round(q.x), round(q.y), round(q.z), round(q.w)]);
  }
  const sweep = sweepUp(R, w, form, pins, clears(input.clear, standing) ? 0 : standing, stride); w.free();
  return done(rec, stride, { standing, wood: left, gutter: false, hits, hitAt, first, sweep });
}
/** Wood that is lying down never counts as standing. */
function standingNow(start, set, wood, f) { let m = 0; for (let i = 0; i < f.n; i++) if (start[i] && (!wood.has(i) ? has(set, i) : upright(start[i].q) > 0.998 && start[i].p[1] > -0.4)) m |= 1 << i; return m; }
const done = (rec, stride, extra) => ({ frames: flat(rec, stride), stride, count: rec.length, hz: HZ, ...extra });

/** Just the ball's way down the lane, worked out at once, so it can leave the hand while the pins are still being figured out. */
export function leadIn(input) {
  const f = FORMS[input.form], n = f.n, stride = 7 * (n + 1), b = input.ball, ball = { x: round(b.x), angle: round(b.angle, 1e6), speed: round(b.speed), side: round(b.side) }, { path } = travel(input.form, ball, input.bumpers), rows = [], idle = new Float32Array(stride), wood = new Map((input.wood || []).map((r) => [r[0], r]));
  for (let i = 0; i < n; i++) { const o = 7 * (i + 1), w = wood.get(i); if (w) idle.set(w.slice(1), o); else if (has(input.set, i)) idle.set([f.spots[i][0], 0, f.spots[i][1], 0, 0, 0, 1], o); else idle[o + 1] = -999; }
  let a = 0; for (let k = 0; k < path.length; k++) { if (k % SUB === 0) { const row = idle.slice(); row.set([path[k][0], path[k][1], path[k][2], Math.sin(a / 2), 0, 0, Math.cos(a / 2)], 0); rows.push(row); } a += path[k][5] * DT; }
  return done(rows, stride, { standing: input.set, wood: [], gutter: false, hits: [], hitAt: null, first: null });
}
/** Move a pin onto its spot for the next ball, or clear everything (null). Candlepin keeps its wood where it lies. */
export const nextSet = (form, result) => ({ set: result.standing, wood: FORMS[form].wood ? result.wood : [] });
