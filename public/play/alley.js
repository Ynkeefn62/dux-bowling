/*
 * alley.js: the Dux house in 3D. Twelve lanes, pins for any form on any lane, balls, sweeps, screens and cameras.
 *
 * It only draws. It knows nothing about rules, bowlers' accounts or the network: game.js and house.js tell it what to show.
 * Inches, same axes as sim.js. Your own lane is always centered on x = 0; the others sit 66 in apart on either side.
 *
 * The polished lanes are real reflections: everything that should shine in the wood is drawn a second time upside down under the
 * floor, and the lane is slightly see-through at low angles, the way varnish is.
 */
import * as THREE from '../avatar/vendor/three.js';
import { ballTexture } from '../avatar/body.js';
import { FORMS, LANE, has } from './forms.js';
import { HZ, PUSH, barAt, track } from './sim.js';
import { C, THEMES, approachWood, canvas, carpet, drawAd, drawMonitor, laneWood, maskArt, neonSign, numberTag, pinPaint, softSpot, texture } from './theme.js';

export const LANES = 12, FOUL = LANE.headFt * 12, P = LANE.pitch;
const MASK = { z: 16, low: 24, high: 64 }, SCREEN = { z: 455, low: 126, w: 46, h: 26 }, CEIL = 182, BACK = 1230, WALL = 46;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, ease = (u) => u * u * (3 - 2 * u);
const col = new THREE.Color(), m4 = new THREE.Matrix4(), v3 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), q4 = new THREE.Quaternion();

/* ------------------------------------------------------------------ flat-lit pieces of the building, merged into one mesh */
class Pieces {
  constructor(light) { this.p = []; this.c = []; this.i = []; this.light = light; }
  /** A four-sided patch a b c d (counterclockwise seen from its front), split into nu by nv so the painted light can vary across it. */
  quad(a, b, c, d, hex, { nu = 1, nv = 1, glow = 0 } = {}) {
    const at = this.p.length / 3, base = col.set(hex).clone(), n = v3.set(0, 0, 0).crossVectors(new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), new THREE.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2])).normalize().clone();
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, q = [0, 1, 2].map((k) => lerp(lerp(a[k], b[k], u), lerp(d[k], c[k], u), v)), L = glow || this.light(q[0], q[1], q[2], n); this.p.push(...q); this.c.push(base.r * L, base.g * L, base.b * L); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = at + j * (nu + 1) + i, w = nu + 1; this.i.push(k, k + 1, k + w + 1, k, k + w + 1, k + w); }
    return this;
  }
  box(x, y, z, w, h, d, hex, o = {}) {
    const [x0, x1, y0, y1, z0, z1] = [x - w / 2, x + w / 2, y - h / 2, y + h / 2, z - d / 2, z + d / 2], nz = o.nz || 1;
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], hex, o); this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], hex, { ...o, nv: nz });
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], hex, { ...o, nu: nz }); this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], hex, { ...o, nu: nz });
    if (o.under) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], hex, { ...o, nv: nz }); return this;
  }
  /** flip draws it upside down under the floor, for the reflections. */
  mesh(flip) { const g = new THREE.BufferGeometry(), p = flip ? this.p.map((v, k) => (k % 3 === 1 ? -v : v)) : this.p; g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ toneMapped: false, vertexColors: true, side: flip ? THREE.BackSide : THREE.FrontSide })); }
}

/* ------------------------------------------------------------------ pins */
const smooth = (outline, rows) => { // round off the straight steps between measured heights
  const pts = outline.map(([h, d]) => new THREE.Vector2(d / 2, h)), curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p.x, p.y, 0)), false, 'centripetal'), out = [new THREE.Vector2(0, 0)];
  for (let i = 0; i <= rows; i++) { const p = curve.getPoint(i / rows); out.push(new THREE.Vector2(Math.max(0, p.x), clamp(p.y, 0, outline.at(-1)[0]))); } out.at(-1).x = 0; return out;
};
function pinGeometry(form, rows, around) { const o = FORMS[form].pin.outline, g = new THREE.LatheGeometry(smooth(o, rows), around), y = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < y.count; i++) uv.setY(i, y.getY(i) / FORMS[form].pin.h); return g; }
const flipped = (g) => { const f = g.clone(), p = f.attributes.position, n = f.attributes.normal, ix = f.index.array.slice(); for (let i = 0; i < p.count; i++) { p.setY(i, -p.getY(i)); n.setY(i, -n.getY(i)); } for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]]; f.setIndex(new THREE.BufferAttribute(ix, 1)); return f; };
const MAXPINS = LANES * 10;
/** Reflections only show in the wood: never above the floor, never over a gutter. */
const inWood = (mat, mine) => { mat.onBeforeCompile = (s) => { s.uniforms.shift = { value: 0 }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 seen;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 sw = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nsw = instanceMatrix * sw;\n#endif\nseen = (modelMatrix * sw).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 seen;').replace('#include <clipping_planes_fragment>', `if (seen.y > 0. || abs(mod(seen.x + ${(P / 2).toFixed(1)}, ${P.toFixed(1)}) - ${(P / 2).toFixed(1)}) > ${LANE.half.toFixed(2)}) discard;`); }; return mat; };

/** Every pin of one form, on every lane that uses it, in four draws: close up, far away, reflected, and kings. */
class PinKit {
  constructor(scene, form, look, fine) {
    const paint = pinPaint(form, look), near = pinGeometry(form, fine ? 46 : 34, fine ? 32 : 24), far = pinGeometry(form, 16, 10), mk = (geo, mat, order) => { const m = new THREE.InstancedMesh(geo, mat, MAXPINS); m.frustumCulled = false; m.count = 0; m.renderOrder = order; scene.add(m); return m; };
    this.mats = [new THREE.MeshStandardMaterial({ map: paint, roughness: 0.24, envMapIntensity: 0.55 }), new THREE.MeshLambertMaterial({ map: paint }), inWood(new THREE.MeshBasicMaterial({ toneMapped: false, map: paint, color: '#b9a58c' }))];
    this.near = mk(near, this.mats[0], 0); this.far = mk(far, this.mats[1], 0); this.back = mk(flipped(far), this.mats[2], 0); this.paint = paint;
  }
  begin() { this.near.count = this.far.count = this.back.count = 0; }
  add(x, y, z, qx, qy, qz, qw, close) { q4.set(qx, qy, qz, qw); m4.compose(v3.set(x, y, z), q4, one); const m = close ? this.near : this.far; m.setMatrixAt(m.count++, m4); if (y > -1 && y < 9) { q4.set(-qx, qy, -qz, qw); m4.compose(v3.set(x, -y, z), q4, one); this.back.setMatrixAt(this.back.count++, m4); } }
  end() { for (const m of [this.near, this.far, this.back]) { m.instanceMatrix.needsUpdate = true; m.visible = m.count > 0; } }
  dispose() { for (const m of [this.near, this.far, this.back]) { m.removeFromParent(); m.geometry.dispose(); m.dispose(); } this.mats.forEach((m) => m.dispose()); this.paint.dispose(); }
}

/* ------------------------------------------------------------------ one lane */
const GONE = -999, G = 386;
class Lane {
  constructor(alley, i) { this.alley = alley; this.i = i; this.x = (i - alley.mine) * P; this.form = 'duckpin'; this.pins = new Float32Array(70); this.shown = new Uint8Array(10); this.lift = 0; this.sweep = null; this.play = null; this.cycle = null; this.fly = null; this.look = 'plain'; this.rack(FORMS.duckpin.all, []); }
  get f() { return FORMS[this.form]; }
  put(k, x, y, z, qx = 0, qy = 0, qz = 0, qw = 1) { const o = k * 7, p = this.pins; p[o] = x; p[o + 1] = y; p[o + 2] = z; p[o + 3] = qx; p[o + 4] = qy; p[o + 5] = qz; p[o + 6] = qw; this.shown[k] = y > -30 ? 1 : 0; }
  setForm(form) { if (form !== this.form) { this.form = form; this.shown.fill(0); const p = this.alley.wide.attributes.position; p.setZ(this.i * 4 + 2, -this.f.deckBack); p.setZ(this.i * 4 + 3, -this.f.deckBack); p.needsUpdate = true; const s = this.alley.skins?.[this.i]; if (s) this.alley.setBall(this.i, s, form); } this.lift = 0; this.play = this.fly = null; this.park(); this.ballOff(); }
  /** Stand these pins on their spots at once. wood: candlepins left lying on the lane. */
  rack(set, wood = []) { const s = this.f.spots; this.shown.fill(0); for (let k = 0; k < this.f.n; k++) if (has(set, k)) this.put(k, s[k][0], 0, s[k][1]); for (const w of wood) this.put(...w); this.set = set; this.wood = wood; this.lift = 0; }
  ballOff() { const b = this.alley.balls[this.i]; if (b) b.visible = b.userData.back.visible = false; }
  ballAt(x, y, z, q) { const b = this.alley.balls[this.i], r = this.f.ball.r, k = b.userData.back; b.visible = true; b.position.set(this.x + x, y, z); if (q) b.quaternion.copy(q); b.scale.setScalar(r); k.visible = y > r - 1 && y < 60 && z < FOUL; k.position.set(this.x + x, -y, z); k.quaternion.set(-b.quaternion.x, b.quaternion.y, -b.quaternion.z, b.quaternion.w); k.scale.set(r, r, r); b.userData.h = y - r; }

  /* ---- a full recording from sim.js, played frame by frame */
  roll(rec, on = {}, t = 0) { this.play = { rec, on, t, hit: 0, from: on.from || null, hold: !!on.hold }; this.park(); return rec.count / HZ; }
  /** The full recording is ready: carry on from the same moment. */
  swap(rec) { if (this.play) { this.play.rec = rec; this.play.hold = false; } }
  sample(rec, t) {
    const n = rec.count - 1, f = clamp(t * HZ, 0, n), a = Math.floor(f), b = Math.min(n, a + 1), u = f - a, S = rec.stride, F = rec.frames, A = a * S, B = b * S;
    const mixQ = (o) => { let d = 0; for (let i = 3; i < 7; i++) d += F[A + o + i] * F[B + o + i]; const s = d < 0 ? -1 : 1; q4.set(lerp(F[A + o + 3], s * F[B + o + 3], u), lerp(F[A + o + 4], s * F[B + o + 4], u), lerp(F[A + o + 5], s * F[B + o + 5], u), lerp(F[A + o + 6], s * F[B + o + 6], u)).normalize(); return q4; };
    const pos = (o, i) => lerp(F[A + o + i], F[B + o + i], u);
    this.ball = [pos(0, 0), pos(0, 1), pos(0, 2)]; mixQ(0); let y = this.ball[1]; const from = this.play?.from;
    if (from && t < 0.2) { const k = ease(t / 0.2); this.ball[0] = lerp(from[0], this.ball[0], k); y = lerp(from[1], y, k); this.ball[2] = lerp(from[2], this.ball[2], k); }
    if (this.ball[1] < -22) this.ballOff(); else this.ballAt(this.ball[0], y, this.ball[2], q4);
    for (let k = 0; k < this.f.n; k++) { const o = 7 * (k + 1); if (F[A + o + 1] < -30) { this.shown[k] = 0; continue; } mixQ(o); this.put(k, pos(o, 0), pos(o, 1), pos(o, 2), q4.x, q4.y, q4.z, q4.w); }
  }

  /* ---- a quick stand-in for lanes that are far away: the same ball path, and pins that simply fly back */
  quick({ ball, set, standing, wood }, on = {}) {
    const pts = track(this.form, ball, 12), gut = pts.findIndex((p) => Math.abs(p[0]) > LANE.half); let t = 0; const v0 = ball.speed * 17.6, line = pts.map(([x, z], k) => { const g = (FOUL - z) / FOUL; if (k) t += 12 / (v0 * (1 - 0.13 * g)); return [t, gut >= 0 && k >= gut ? Math.sign(pts[gut][0]) * (LANE.half + LANE.gutter / 2) : x, gut >= 0 && k >= gut ? -1 : 0, z]; });
    this.fly = { t: 0, line, set, standing, wood, on, spin: 0, pins: null, v: v0 * 0.87 }; this.park(); return t + 2.2;
  }
  stepQuick(dt) {
    const f = this.fly, r = this.f.ball.r, L = f.line, end = L.at(-1), was = f.t; f.t += dt; f.spin += (f.v / r) * dt; q4.setFromAxisAngle(v3.set(-1, 0, 0), f.spin % 6.2832);
    if (f.t < end[0]) { let k = 1; while (L[k][0] < f.t) k++; const a = L[k - 1], b = L[k], u = (f.t - a[0]) / (b[0] - a[0]); this.ballAt(lerp(a[1], b[1], u), r + lerp(a[2], b[2], u) * LANE.gutterDepth, lerp(a[3], b[3], u), q4); return; }
    const s = f.t - end[0], z = -s * f.v; if (z > -60) this.ballAt(end[1], z < -this.f.deckBack ? r - 10 * (-this.f.deckBack - z) / 25 : r + end[2] * LANE.gutterDepth, z, q4); else this.ballOff();
    if (was < end[0]) {
      const down = f.set & ~f.standing; f.pins = []; for (let k = 0; k < this.f.n; k++) if (has(down, k)) { const [x, pz] = this.f.spots[k], j = Math.sin(k * 7.3 + ball0(f)) , side = clamp((x - end[1]) * 9, -90, 90) + j * 34; f.pins.push({ k, x, y: 0, z: pz, at: -pz / f.v + Math.abs(x - end[1]) / 150, vx: side, vy: 30 + 44 * Math.abs(j), vz: -(95 + 120 * Math.abs(Math.cos(k * 3.1))), a: 0, w: 7 + 6 * Math.abs(j), ax: new THREE.Vector3(-1, 0, -side / 120).normalize() }); }
      if (f.pins.length) f.on.hit?.(Math.min(1, 0.35 + f.pins.length / 12));
    }
    for (const p of f.pins) { if (s < p.at) continue; if (p.z < -58 || p.gone) { this.shown[p.k] = 0; continue; } p.vy -= G * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const floor = p.z < -this.f.deckBack ? -8 : 0.9; if (p.y < floor && p.a > 0.8) { p.y = floor; p.vy = Math.abs(p.vy) * 0.3; } else if (p.y < 0) p.y = 0; if (Math.abs(p.x) > 27) p.vx *= -0.5; p.a = Math.min(p.a + p.w * dt, 1.52 + p.k * 0.02); q4.setFromAxisAngle(p.ax, p.a); this.put(p.k, p.x, p.y, p.z, q4.x, q4.y, q4.z, q4.w); }
    if (s > 1.7) { const d = f.on.done; this.fly = null; this.ballOff(); d?.(); }
  }

  /** Put the machine away. */
  park() { if (!this.cycle) return; this.cycle = null; this.alley.sweeps[this.i].visible = this.alley.tables[this.i].visible = false; }
  /*
   * ---- clear the deck and set the next rack, in the order a real machine does it: a bar drops in front of the pins, the table comes down
   * and lifts whatever is still standing, the bar pushes the rest into the pit, and the table sets the pins back down.
   * next: { set, keep (standing pins to lift and put back), wood }. sweep: how the fallen pins went, from sim.js. Without it they are just pushed.
   * wait(): true while nobody is looking, so the machine lifts away as the lane comes back into view. Then it resolves as soon as the pins are standing.
   */
  reset(next, { sweep = null, wait = null } = {}) {
    this.play = this.fly = null; this.ballOff(); const keep = next.keep || 0, down = Array.from({ length: this.f.n }, (_, k) => k).some((k) => this.shown[k] && !has(keep, k));
    if (next.wood?.length || (!down && keep === next.set)) { this.rack(next.set, next.wood || []); return Promise.resolve(); } // candlepin leaves its wood, and nothing down means nothing to do
    const push = keep ? 0.62 : 0.22, set = push + PUSH + 0.04; return new Promise((ok) => { this.cycle = { t: 0, next, keep, sweep, push, set, end: set + 0.8, from: sweep?.from || 18, done: ok, wait, hit: [] }; });
  }
  stepCycle(dt) {
    const c = this.cycle, f = this.f; c.t += dt; if (c.wait && c.t >= c.set + 0.5) { c.done?.(); c.done = null; if (c.wait()) c.t = c.set + 0.5; }
    const t = c.t, bar = this.alley.sweeps[this.i], table = this.alley.tables[this.i], go = (a, len) => ease(clamp((t - a) / len, 0, 1)), n = f.n, head = f.pin.h * 0.79, HIGH = 32;
    const z = t < c.push + PUSH ? barAt(this.form, c.from, t - c.push) : lerp(barAt(this.form, c.from, PUSH), 18, go(c.push + PUSH, 0.3)); bar.visible = true; bar.position.set(this.x, lerp(30, 4.9, go(0, 0.2)) + 25 * go(c.set + 0.56, 0.2), z);
    // the table: down for the pins that are standing, then down again with the next rack
    const first = c.keep ? go(0.1, 0.26) - go(0.4, 0.24) : 0, second = go(c.set, 0.44) - go(c.set + 0.5, 0.26), y = HIGH * (1 - Math.max(first, second)); table.visible = y < HIGH - 0.1; table.position.set(this.x, y + head + 2.6, -(f.deckBack - 3) / 2); table.scale.z = (f.deckBack + 8) / 42;
    if (!c.set2) {
      const k60 = (t - c.push) * HZ; for (let k = 0; k < n; k++) {
        if (!this.shown[k]) continue; const o = k * 7, p = this.pins; if (has(c.keep, k)) { if (t > 0.4) p[o + 1] = y; continue; } if (k60 < 0) continue;
        if (c.sweep) { const a = Math.min(c.sweep.count - 1, Math.floor(k60)), F = c.sweep.frames, q = (a * (n + 1) + k + 1) * 7; if (F[q + 1] < -30 || a >= c.sweep.count - 1) this.shown[k] = 0; else for (let i = 0; i < 7; i++) p[o + i] = F[q + i]; } // the real thing
        else if (p[o + 2] > z - 2.4) { const h = (c.hit[k] ||= { t, y: p[o + 1], flat: 1 - 2 * (p[o + 3] ** 2 + p[o + 5] ** 2) < 0.7, at: [p[o + 3], p[o + 4], p[o + 5], p[o + 6]] }); p[o + 2] = z - 2.4; if (!h.flat) { const a = Math.min(1.5, (t - h.t) * 7) / 2; p[o + 3] = -Math.sin(a); p[o + 4] = p[o + 5] = 0; p[o + 6] = Math.cos(a); p[o + 1] = Math.sin(a * 2) * 1.6; } if (z < 2 - f.deckBack) { p[o + 1] -= 60 * dt; if (p[o + 1] < -9) this.shown[k] = 0; } }
      }
      if (t >= c.set) { c.set2 = true; this.rack(c.next.set, []); }
    }
    if (c.set2) for (let k = 0; k < n; k++) if (this.shown[k]) this.pins[k * 7 + 1] = t < c.set + 0.44 ? y : 0;
    if (t >= c.end) { const ok = c.done; this.park(); ok?.(); }
  }
  step(dt) {
    if (this.play) { const p = this.play, was = p.t, T = p.rec.count / HZ; p.t = p.hold ? Math.min(p.t + dt, T - 0.001) : p.t + dt; while (p.hit < p.rec.hits.length && p.rec.hits[p.hit].t <= p.t) { p.on.hit?.(p.rec.hits[p.hit]); p.hit++; } this.sample(p.rec, p.t); if (p.t >= T && was < T) { this.play = null; this.ballOff(); p.on.done?.(); } }
    else if (this.fly) this.stepQuick(dt); if (this.cycle) this.stepCycle(dt);
  }
}
const ball0 = (f) => f.line[2][1] * 3 + f.v;

/* ------------------------------------------------------------------ the house */
export class Alley {
  /** opts: { mine (which lane is yours, 0 to 11), theme, big (TV or desktop), pixelRatio, ads: { mask: [ad, ad], wall: [ad, ad], lane: ad } } */
  constructor(cv, { mine = 5, theme = 'classic', big = false, pixelRatio, ads = {}, preserve = false } = {}) {
    this.mine = mine; this.theme = theme; this.big = big; this.ads = ads; this.kits = new Map(); this.time = 0; this.shake = 0; this.busyUntil = 0; this.calm = false;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: preserve })); r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1; r.setClearColor('#05070f');
    this.maxRatio = Math.min(2, pixelRatio || devicePixelRatio || 1); this.ratio = this.maxRatio; r.setPixelRatio(this.ratio);
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(40, 1, 4, 4000); this.eye = { p: new THREE.Vector3(0, 120, 1150), t: new THREE.Vector3(0, 30, 200), fov: 40 }; this.shot = { name: 'house', k: 1.4 };
    this.house = new THREE.Group(); this.scene.add(this.house); this.actors = new THREE.Group(); this.scene.add(this.actors);
    this.wood = laneWood(); this.boards = approachWood(); this.rug = carpet(); this.spot = softSpot();
    this.balls = []; this.sweeps = []; this.tables = []; this.screens = []; this.lanes = [];
    this.build(); for (let i = 0; i < LANES; i++) this.lanes.push(new Lane(this, i));
  }
  laneX(i) { return (i - this.mine) * P; }
  get lane() { return this.lanes[this.mine]; }

  /* ---- put it all up. Called again when the lighting or your lane number changes. */
  build() {
    const S = this.house, T = THEMES[this.theme], X0 = this.laneX(0) - P / 2, X1 = this.laneX(LANES - 1) + P / 2, W0 = X0 - WALL, W1 = X1 + WALL, mid = (X0 + X1) / 2, cosmic = this.theme === 'cosmic';
    this.clear(); this.X0 = X0; this.X1 = X1; const add = (m, o = {}) => { Object.assign(m, o); S.add(m); return m; };

    /* lights for the pins, balls and bowlers */
    add(new THREE.HemisphereLight(T.sky, T.ground, T.hemi)); const key = add(new THREE.DirectionalLight(cosmic ? 0xffd9f2 : 0xfff2df, T.key)); key.position.set(60, 190, 210); const rim = add(new THREE.DirectionalLight(cosmic ? 0x6be8ff : 0xffc79a, cosmic ? 1.1 : 0.75)); rim.position.set(-140, 120, -240);
    if (!this.env) { const pm = new THREE.PMREMGenerator(this.renderer), s = new THREE.Scene(), panel = (hex, k, w, h, p) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ toneMapped: false, color: new THREE.Color(hex).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(0, 0, 0); s.add(m); }; s.background = new THREE.Color('#2a2f4a'); for (let i = -2; i <= 2; i++) panel('#fff0d8', 5, 14, 0.8, [0, 7, i * 4 - 1]); panel('#ffe3bd', 2.2, 16, 4, [0, 1, -14]); panel('#c98d52', 0.9, 30, 30, [0, -5, 0]); panel('#ff9a5c', 1.2, 2, 7, [-13, 2, 2]); panel('#8aa0ff', 1, 2, 7, [13, 2, 2]); this.env = pm.fromScene(s, 0.03).texture; pm.dispose(); }
    this.scene.environment = this.env; this.scene.environmentIntensity = cosmic ? 0.5 : 0.8;

    /* the painted light: bright over the pins, warm pools from the ceiling, dim down the middle of the lanes */
    const K = T.light, pools = (z) => 0.5 + 0.5 * Math.cos(((z - 90) / 150) * Math.PI * 2);
    const light = (x, y, z, n) => { const deck = 1.25 * Math.exp(-Math.max(0, Math.abs(z + 8) - 14) / 70) * (y < 40 ? 1 : 0.35), top = n.y > 0.5 ? 0.3 : 0, face = 0.16 * Math.max(0, n.z) + 0.1 * Math.abs(n.x); const near = Math.abs(((z - 90 + 75) % 150 + 150) % 150 - 75), up = n.y < -0.5 ? 0.5 + 1.5 * Math.exp(-near / 17) : 0, wash = y > MASK.high - 2 && z < 40 ? 1.7 * Math.exp(-(y - MASK.high) / 26) : 0, high = y > 60 && n.y > -0.5 ? 0.22 : 0; return K * (0.4 + top + face + up + high + 0.13 * pools(z) * (z > 60 ? 1 : 0)) + wash * 0.55 + deck; };
    const A = new Pieces(light), M = new Pieces(light); // M is also drawn upside down

    /* caps between lanes, gutters, the pit */
    const edge = LANE.half, out = edge + LANE.gutter, end = -50, nz = 26;
    for (let i = 0; i < LANES; i++) {
      const x = this.laneX(i), dep = LANE.gutterDepth, rows = 6;
      for (const s of [-1, 1]) { // half-round gutters
        for (let k = 0; k < rows; k++) { const a0 = (k / rows) * Math.PI, a1 = ((k + 1) / rows) * Math.PI, gx = (a) => x + s * (edge + LANE.gutter / 2) + (LANE.gutter / 2) * -Math.cos(a) * 1, gy = (a) => -dep * Math.sin(a) - 0.05, hex = `#${col.set(T.gutter).multiplyScalar(0.55 + 0.75 * Math.abs(Math.cos((a0 + a1) / 2 + 0.5))).getHexString()}`; A.quad([gx(a0), gy(a0), FOUL], [gx(a1), gy(a1), FOUL], [gx(a1), gy(a1), end], [gx(a0), gy(a0), end], hex, { nv: nz }); }
        A.box(x + s * (edge - 0.25), -0.5, (FOUL - 34) / 2, 0.5, 0.98, FOUL + 34, '#6b4320', { nz }); // lane edge
      }
      // Low walls between pin decks, and the pit behind them.
      for (const s of [-1, 1]) A.quad(...(s < 0 ? [[x - 30.2, -6, MASK.z - 2], [x - 30.2, -6, -66], [x - 30.2, 40, -66], [x - 30.2, 40, MASK.z - 2]] : [[x + 30.2, -6, -66], [x + 30.2, -6, MASK.z - 2], [x + 30.2, 40, MASK.z - 2], [x + 30.2, 40, -66]]), cosmic ? '#2c1f63' : '#444d70', { nu: 4 });
      for (const Q of [A, M]) Q.quad([x - 30, -10, -64], [x + 30, -10, -64], [x + 30, 42, -64], [x - 30, 42, -64], cosmic ? '#160c3a' : '#1d2646', { nu: 2, nv: 3 });
      A.quad([x - 30, -9, -34], [x + 30, -9, -34], [x + 30, -9, -64], [x - 30, -9, -64], '#0a0d18');
    }
    for (let i = 0; i <= LANES; i++) { const x = X0 + i * P, near = i === this.mine || i === this.mine + 1; A.box(x, -0.2, (FOUL + end) / 2, P - out * 2, 1.9, FOUL - end, T.cap, { nz }); A.box(x, 1.05, (FOUL + 10) / 2, 0.9, 0.6, FOUL - 14, near ? T.mine : T.other, { glow: near ? 1.08 : cosmic ? 1 : 0.6 }); }
    for (const s of [0, 1]) { const a = s ? X1 + 3 : W0, b = s ? W1 : X0 - 3; A.quad([a, 0.4, FOUL], [b, 0.4, FOUL], [b, 0.4, MASK.z], [a, 0.4, MASK.z], T.cap, { nv: nz }); } // side aisles

    /* back wall, light under the panels, ceiling, side walls */
    for (const Q of [A, M]) {
      Q.box(mid, MASK.low - 0.6, MASK.z - 3, W1 - W0, 1.6, 2.4, T.deck, { glow: cosmic ? 1.9 : 2.1, under: true });
      Q.quad([W0, MASK.high, MASK.z - 6], [W1, MASK.high, MASK.z - 6], [W1, CEIL, MASK.z - 6], [W0, CEIL, MASK.z - 6], T.wall, { nu: 24, nv: 4 });
      Q.box(mid, MASK.high + 1.2, MASK.z - 1, W1 - W0, 1.4, 3, T.mine, { glow: cosmic ? 1.3 : 1.05 });
      Q.quad([W0, CEIL, 0], [W1, CEIL, 0], [W1, CEIL, BACK], [W0, CEIL, BACK], T.ceiling, { nu: 4, nv: 98 });
      for (let z = 90; z < BACK; z += 150) { Q.box(mid, CEIL - 5, z, W1 - W0, 10, 7, mix2(T.ceiling, T.wall, 0.8), { under: true }); Q.box(mid, CEIL - 10.6, z, W1 - W0 - 30, 1.2, 3.2, T.strip, { glow: T.stripK, under: true }); }
    }
    for (const s of [-1, 1]) { sideWall(s, s < 0 ? W0 : W1, [A, M], T, cosmic); const a = s < 0 ? W0 : X1, b = s < 0 ? X0 : W1; for (const Q of [A, M]) { Q.quad([a, 0, MASK.z - 1], [b, 0, MASK.z - 1], [b, MASK.high, MASK.z - 1], [a, MASK.high, MASK.z - 1], T.wall, { nv: 6 }); (cosmic ? ['#7a35e0', '#ff5fa8', '#22d3c5'] : [C.rust, C.orange, C.cream]).forEach((h, i) => Q.quad([a, 18 + i * 4.4, MASK.z - 0.6], [b, 18 + i * 4.4, MASK.z - 0.6], [b, 21.6 + i * 4.4, MASK.z - 0.6], [a, 21.6 + i * 4.4, MASK.z - 0.6], h)); } }

    /* approach, foul line, the step and carpet behind */
    A.box(mid, 0.3, FOUL + 1.2, X1 - X0, 0.5, 2.2, '#11141f'); A.box(mid, 0.56, FOUL + 3.1, X1 - X0, 0.3, 0.7, T.mine, { glow: 1.05 });
    const fl = (map, z0, z1, y, k, rx, rz) => { const g = new THREE.PlaneGeometry(W1 - W0, z1 - z0, 24, 12); g.rotateX(-Math.PI / 2); const p = g.attributes.position, uv = g.attributes.uv, c = []; for (let i = 0; i < p.count; i++) { const x = p.getX(i) + mid, z = p.getZ(i) + (z0 + z1) / 2, L = k * K * (0.62 + 0.3 * pools(z)) * (1 - 0.35 * clamp((Math.abs(x - mid) - 330) / 160, 0, 1)); p.setXYZ(i, x, y, z); uv.setXY(i, x / rx, z / rz); c.push(L, L, L); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ toneMapped: false, map, vertexColors: true }))); };
    fl(this.boards, FOUL, FOUL + 196, 0, cosmic ? 0.7 : 0.98, 96, 96); fl(this.rug, FOUL + 196, BACK, 0, 1.1, 110, 110); A.box(mid, 0.4, FOUL + 197, X1 - X0, 0.9, 2.4, '#10152b');
    add(A.mesh()); add(M.mesh(true));

    /* the lanes themselves: wood you can see a little way into */
    const g = (this.wide = new THREE.BufferGeometry()), pos = [], uv = [], ix = []; for (let i = 0; i < LANES; i++) { const x = this.laneX(i), k = i * 4, far = -(this.lanes[i]?.f.deckBack || LANE.deckBack); pos.push(x - edge, 0, FOUL, x + edge, 0, FOUL, x + edge, 0, far, x - edge, 0, far); uv.push(0, 0, 1, 0, 1, 6.3, 0, 6.3); ix.push(k, k + 1, k + 2, k, k + 2, k + 3); } g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
    add(new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, toneMapped: false, depthWrite: true, uniforms: { map: { value: this.wood }, tint: { value: new THREE.Color(T.lane) }, k: { value: K } }, vertexShader: 'varying vec2 u; varying vec3 w; void main(){ u = uv; w = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform sampler2D map; uniform vec3 tint; uniform float k; varying vec2 u; varying vec3 w;
        void main(){ vec3 V = normalize(cameraPosition - w); float low = pow(1. - clamp(V.y, 0., 1.), 4.); vec3 c = texture2D(map, u).rgb * tint;
          float pool = .5 + .5 * cos((w.z - 90.) / 150. * 6.2832); float deck = exp(-max(0., w.z - 6.) / 85.);
          c *= k * (.50 + .10 * pool + .16 * smoothstep(430., 720., w.z)) + 1.05 * deck; gl_FragColor = vec4(c, mix(.95, .66, low));
          #include <colorspace_fragment>
        }` })), { renderOrder: 2 });
    this.addMarks(add); this.addReturns(add, T);

    /* panels over the pins, lane numbers, the sign, screens */
    const plane = (w, h, map, x, y, z, o = {}) => { const m = add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ toneMapped: false, map, ...o.mat }))); m.position.set(x, y, z); if (o.ry) m.rotation.y = o.ry; return m; }, twin = (m) => { const b = m.clone(); b.scale.y = -1; b.position.y = -m.position.y; b.material = m.material.clone(); b.material.side = THREE.DoubleSide; add(b); return b; };
    for (let i = 0; i < LANES; i++) {
      const ad = this.ads.mask?.[i === this.mine - 1 ? 0 : i === this.mine + 1 ? 1 : -1], cv = canvas(384, 232), c = cv.getContext('2d'); if (ad) { drawAd(c, 384, 232, ad); const s = c.createLinearGradient(0, 0, 0, 232); s.addColorStop(0, 'rgba(0,0,0,.34)'); s.addColorStop(0.4, 'rgba(0,0,0,0)'); c.fillStyle = s; c.fillRect(0, 0, 384, 232); } else maskArt(c, 384, 232, i, LANES, this.theme);
      twin(plane(P, MASK.high - MASK.low, texture(cv), this.laneX(i), (MASK.high + MASK.low) / 2, MASK.z));
      const t = canvas(96, 64); numberTag(t.getContext('2d'), 96, 64, i + 1, i === this.mine, this.theme); plane(10, 6.6, texture(t), this.laneX(i), MASK.low + 4.1, MASK.z + 0.4);
    }
    const sign = plane(208, 78, neonSign(this.theme), 0, 102, MASK.z - 4, { mat: { transparent: true, depthWrite: false } }); sign.renderOrder = 1; this.sign = sign; const st = twin(sign); st.renderOrder = 1; st.material.color.set('#8a8a8a');
    for (const [i, ad] of (this.ads.wall || []).entries()) { const cv = canvas(384, 512); drawAd(cv.getContext('2d'), 384, 512, ad); for (const z of [330, 610]) plane(72, 96, texture(cv), i ? W1 - 0.6 : W0 + 0.6, 78, z + (i ? 0 : 0), { ry: i ? -Math.PI / 2 : Math.PI / 2 }); }
    this.screens = []; for (let i = 0; i < LANES; i++) { const cv = canvas(320, 180), t = texture(cv, { aniso: 8 }), m = plane(SCREEN.w, SCREEN.h, t, this.laneX(i), SCREEN.low + SCREEN.h / 2, SCREEN.z); m.rotation.x = 0.1; const back = new THREE.Mesh(new THREE.BoxGeometry(SCREEN.w + 2, SCREEN.h + 2, 2), new THREE.MeshBasicMaterial({ toneMapped: false, color: '#0a0d1a' })); back.position.z = -1.2; m.add(back); const pole = new THREE.Mesh(new THREE.BoxGeometry(1.4, CEIL - SCREEN.low - SCREEN.h, 1.4), back.material); pole.position.set(0, (CEIL - SCREEN.low) / 2, -1.4); m.add(pole); this.screens.push({ cv, t, m }); this.setScreen(i, this.shown?.[i] || { idle: true }); }

    /* balls, sweeps, and the dark spots under things */
    this.balls = []; this.sweeps = []; this.tables = []; const sphere = (this.sphere ||= new THREE.SphereGeometry(1, 36, 24));
    for (let i = 0; i < LANES; i++) { const b = add(new THREE.Mesh(sphere, new THREE.MeshStandardMaterial({ roughness: 0.09, envMapIntensity: 1.15 }))), k = add(new THREE.Mesh(sphere, inWood(new THREE.MeshBasicMaterial({ toneMapped: false, color: '#9a8a78' })))); b.visible = k.visible = false; b.userData = { back: k }; this.balls.push(b); this.setBall(i, this.skins?.[i] || { a: '#ff7a2f', b: '#17181b', finish: 'swirl' }); const s = add(new THREE.Mesh(new THREE.BoxGeometry(P - 8, 9, 1.6), new THREE.MeshLambertMaterial({ color: '#2b3354' }))); s.visible = false; const lip = new THREE.Mesh(new THREE.BoxGeometry(P - 8, 1.2, 1.8), new THREE.MeshBasicMaterial({ toneMapped: false, color: T.mine })); lip.position.y = -2.6; s.add(lip); this.sweeps.push(s);
      const t = add(new THREE.Mesh(new THREE.BoxGeometry(LANE.half * 2 + 7, 5.2, 42), new THREE.MeshLambertMaterial({ color: '#222a4c' }))), edge = new THREE.Mesh(new THREE.BoxGeometry(LANE.half * 2 + 7.2, 0.7, 42.2), new THREE.MeshLambertMaterial({ color: '#39456f' })); edge.position.y = -2.5; t.add(edge); t.visible = false; this.tables.push(t); }
    const spot = new THREE.PlaneGeometry(1, 1); spot.rotateX(-Math.PI / 2); this.spots = add(new THREE.InstancedMesh(spot, new THREE.MeshBasicMaterial({ toneMapped: false, map: this.spot, transparent: true, depthWrite: false }), MAXPINS + LANES * 2)); this.spots.frustumCulled = false; this.spots.renderOrder = 4; this.addGuide(add);
  }
  clear() { for (const o of [...this.house.children]) { this.house.remove(o); o.traverse((m) => { if (m.geometry && m.geometry !== this.sphere) m.geometry.dispose(); const mt = m.material; if (mt) { if (mt.map && ![this.wood, this.boards, this.rug, this.spot].includes(mt.map)) mt.map.dispose(); mt.dispose(); } if (m.isInstancedMesh) m.dispose(); }); } }

  /** Arrows, dots and the approach spots: real positions, Dux colors. */
  addMarks(add) {
    const p = [], ix = [], tri = (...v) => { const k = p.length / 3; for (const q of v) p.push(...q); ix.push(k, k + 1, k + 2); }, dot = (x, z, r, y) => { for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.2832, b = ((i + 1) / 10) * 6.2832; tri([x, y, z], [x + Math.cos(b) * r, y, z + Math.sin(b) * r], [x + Math.cos(a) * r, y, z + Math.sin(a) * r]); } }, board = LANE.half / 19.5;
    for (let i = 0; i < LANES; i++) { const x = this.laneX(i); for (let k = -3; k <= 3; k++) { const ax = x + k * 5 * board, z = FOUL - (190 - Math.abs(k) * 13), w = 1.35; tri([ax, 0.06, z - 6.4], [ax - w, 0.06, z], [ax, 0.06, z - 1.5]); tri([ax, 0.06, z - 6.4], [ax, 0.06, z - 1.5], [ax + w, 0.06, z]); } for (const k of [3, 5, 8, 11, 14]) for (const s of [-1, 1]) dot(x + s * (LANE.half - k * board), FOUL - 84, 0.42, 0.06); for (const z of [4, 144, 180]) for (let k = -3; k <= 3; k++) dot(x + k * 5 * board, FOUL + z + 2, 0.55, 0.12); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ toneMapped: false, color: this.theme === 'cosmic' ? '#4fe3d6' : '#7a2f10', side: THREE.DoubleSide, transparent: true, opacity: 0.86, depthWrite: false })), { renderOrder: 3 });
  }
  /** The ball returns between pairs of lanes: a rounded table with a hood, and house balls waiting on it. */
  addReturns(add, T) {
    const n = LANES / 2, body = new THREE.MeshStandardMaterial({ color: this.theme === 'cosmic' ? '#2a1a63' : '#24305e', roughness: 0.4, envMapIntensity: 0.6 }), top = new THREE.MeshStandardMaterial({ color: '#efe2c4', roughness: 0.35, envMapIntensity: 0.6 }), trim = new THREE.MeshBasicMaterial({ toneMapped: false, color: T.mine });
    const hood = new THREE.CylinderGeometry(7.6, 7.6, 15, 28, 1, false, Math.PI / 2, Math.PI); hood.rotateX(Math.PI / 2); hood.translate(0, 20.5, -19);
    const parts = [[slab(11, 40, 17, 4, 0.8), body], [slab(18, 62, 3.4, 8, 1.2).translate(0, 16.6, 0), top], [slab(18.7, 62.7, 0.9, 8, 0.3).translate(0, 16.2, 0), trim], [hood, body], [new THREE.TorusGeometry(7.65, 0.55, 8, 28, Math.PI).translate(0, 20.5, -11.4), trim]];
    const z = FOUL + 134; for (const [g, m] of parts) { const k = add(new THREE.InstancedMesh(g, m, n)); for (let i = 0; i < n; i++) k.setMatrixAt(i, m4.makeTranslation(this.laneX(i * 2) + P / 2, 0, z)); k.frustumCulled = false; }
    const each = 7, colors = ['#ff7a2f', '#1d5fa3', '#17181b', '#149a8c', '#d8372c', '#f3c63f', '#6a2fa0', '#f5f3ee', '#23804f'], b = add(new THREE.InstancedMesh(this.sphere ||= new THREE.SphereGeometry(1, 36, 24), new THREE.MeshStandardMaterial({ roughness: 0.1, envMapIntensity: 1.1 }), n * each)); b.frustumCulled = false;
    for (let i = 0; i < n; i++) for (let k = 0; k < each; k++) { const r = (i + k) % 3 ? 2.6 : 3.9, two = k > 0 && k < 6; b.setMatrixAt(i * each + k, m4.makeScale(r, r, r).setPosition(this.laneX(i * 2) + P / 2 + (two ? (k % 2 ? -3.9 : 3.9) : 0), 20 + r, z - 5 + k * 5.1)); b.setColorAt(i * each + k, col.set(colors[(i * 4 + k * 5) % 9])); }
  }
  addGuide(add) { const n = 26, s = new THREE.Shape(); s.moveTo(0, 3.1); s.lineTo(2.6, -1.4); s.lineTo(1.7, -2.4); s.lineTo(0, 0.6); s.lineTo(-1.7, -2.4); s.lineTo(-2.6, -1.4); s.closePath(); const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); this.guide = add(new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ toneMapped: false, color: '#ffffff', transparent: true, opacity: 0.92, depthWrite: false }), n)); this.guide.renderOrder = 5; this.guide.frustumCulled = false; this.guide.visible = false; for (let i = 0; i < n; i++) this.guide.setColorAt(i, col.set('#fff')); }

  /* ---- what is on the walls, screens and lanes */
  setTheme(theme) { if (theme === this.theme) return; this.theme = theme; this.build(); }
  setMine(i) { if (i === this.mine) return; this.mine = i; for (const l of this.lanes) l.x = this.laneX(l.i); this.build(); }
  setAds(ads) { this.ads = ads; this.build(); }
  setScreen(i, data) { (this.shown ||= [])[i] = data; const s = this.screens[i]; if (!s) return; drawMonitor(s.cv.getContext('2d'), 320, 180, { n: i + 1, mine: i === this.mine, theme: this.theme, ad: this.ads.screens?.[i % (this.ads.screens?.length || 1)], ...data }); s.t.needsUpdate = true; }
  /** Paint something of your own on the screen over lane i, until the next setScreen. */
  paintScreen(i, draw) { const s = this.screens[i]; if (!s) return; draw(s.cv.getContext('2d'), 320, 180); s.t.needsUpdate = true; }
  /** Where the screen over your lane is in the picture: [left, top, width, height] in page pixels. */
  screenRect() { const s = this.screens[this.mine], c = this.camera, [W, H] = this.size; if (!s) return null; c.updateMatrixWorld(); s.m.updateMatrixWorld(); const X = [], Y = []; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { s.m.localToWorld(v3.set((a * SCREEN.w) / 2, (b * SCREEN.h) / 2, 0)).project(c); X.push(((v3.x + 1) / 2) * W); Y.push(((1 - v3.y) / 2) * H); } const x = Math.min(...X), y = Math.min(...Y); return [x, y, Math.max(...X) - x, Math.max(...Y) - y]; }
  /** skin: { kind, finish, a, b } */
  setBall(i, skin, form) { (this.skins ||= [])[i] = skin; const b = this.balls[i]; if (!b) return; const map = this.skinMap(skin, FORMS[form || this.lanes[i]?.form || 'duckpin'].ball.kind); b.material.map = map; b.userData.back.material.map = map; b.material.emissive.set(skin.glow || '#000000'); b.material.emissiveMap = skin.glow ? map : null; b.material.emissiveIntensity = skin.glow ? 0.55 : 0; b.material.metalness = skin.metal || 0; b.material.needsUpdate = b.userData.back.material.needsUpdate = true; }
  skinMap(s, kind) { const k = `${kind}${s.finish}${s.a}${s.b}`; this.maps ||= new Map(); if (!this.maps.has(k)) { if (this.maps.size > 40) { const [old, t] = this.maps.entries().next().value; if (!this.balls.some((b) => b.material.map === t)) { t.dispose(); this.maps.delete(old); } } this.maps.set(k, ballTexture(kind === 'ninepin' ? 'duckpin' : kind, s.finish, s.a, s.b)); } return this.maps.get(k); }
  /** Show where the ball is headed: the first part of its path, as chevrons on the lane. Pass null to hide. */
  setGuide(ball, reach = 0.55, form = this.lane.form) {
    const g = this.guide; if (!ball) { g.visible = false; return; } const pts = track(form, ball, 18, FOUL * (1 - reach)), n = Math.min(26, pts.length); g.count = n; g.visible = true;
    for (let i = 0; i < n; i++) { const [x, z] = pts[i], nx = pts[Math.min(i + 1, pts.length - 1)], a = nx[1] === z ? 0 : Math.atan2(nx[0] - x, z - nx[1]), k = 0.8 + 0.2 * Math.sin(this.time * 7 - i * 0.7), off = Math.abs(x) > LANE.half; m4.makeRotationY(-a).scale(v3.set(k, 1, k)).setPosition(x, 0.16, z); g.setMatrixAt(i, m4); g.setColorAt(i, col.set(off ? '#ff5a3c' : '#fff6e4').multiplyScalar(1 - 0.55 * (i / n))); }
    g.instanceMatrix.needsUpdate = true; g.instanceColor.needsUpdate = true;
  }

  /* ---- cameras */
  /** name: house | aim | walk | follow | pins | wide | cheer | board (the screen over your lane, closing in). k is how quickly the camera gets there. */
  look(name, o = {}) { this.shot = { name, k: 3.2, ...o }; if (o.cut) this.aimCamera(0, true); }
  want() {
    const s = this.shot, a = this.camera.aspect, tall = a < 0.8, b = this.lane?.ball || [0, 4, FOUL], x = s.x || 0, slow = this.calm ? 0 : 1;
    switch (s.name) {
      case 'aim': return tall ? { p: [x * 0.66 + 11, 98, FOUL + 262], t: [x * 0.36 + 2, 30, 200], h: 19.5, v: 34 } : { p: [x * 0.6 + 24, 88, FOUL + 262], t: [x * 0.3 + 4, 26, 250], h: 38, v: 31 };
      case 'walk': return tall ? { p: [x * 0.6 + 9, 88, FOUL + 222], t: [x * 0.3 + 1, 22, 180], h: 19.5, v: 34 } : { p: [x * 0.6 + 20, 78, FOUL + 214], t: [x * 0.3 + 3, 22, 200], h: 38, v: 31 };
      case 'follow': { const z = Math.max(b[2] + 170, tall ? 184 : 172), u = clamp((z - 200) / 560, 0, 1); return { p: [b[0] * 0.55 * u + 5 * u, lerp(tall ? 46 : 38, 60, u), z], t: [b[0] * 0.5 * u, 9 + 6 * u, Math.min(b[2] - 60, 40) - 30], h: lerp(17.5, 20, u), v: 29 }; }
      case 'pins': return { p: [slow * Math.sin(this.time * 0.35) * 9, tall ? 42 : 36, tall ? 180 : 152], t: [0, 9, -14], h: 17.5, v: 29 };
      case 'cheer': return tall ? { p: [x * 0.5 + 34, 62, FOUL + 232], t: [x * 0.5 - 6, 40, FOUL + 40], h: 19, v: 34 } : { p: [x * 0.5 + 52, 60, FOUL + 218], t: [x * 0.5 - 2, 44, FOUL + 40], h: 38, v: 30 };
      case 'board': { const y = SCREEN.low + SCREEN.h / 2, u = ease(clamp((this.time - (s.at ??= this.time)) / 0.5, 0, 1)); return { p: [tall ? 0 : lerp(15, 6, u), y - lerp(20, 9, u), SCREEN.z + (tall ? lerp(158, 112, u) : lerp(150, 92, u))], t: [0, y - 1, SCREEN.z], h: tall ? 29 : 44, v: 29 }; }
      case 'over': return { p: [0, 92, 66], t: [0, 0, -17], h: 22, v: 44 };
      case 'wide': return { p: [30, 92, FOUL + 430], t: [0, 44, 120], h: 34, v: 38 };
      default: { const w = slow * Math.sin(this.time * 0.09), m = (this.X0 + this.X1) / 2; return tall ? { p: [m * 0.5 + w * 150, 126, FOUL + 420], t: [m * 0.6 + w * 210, 60, 120], h: 30, v: 40 } : { p: [m * 0.7 + w * 170, 116, FOUL + 400], t: [m * 0.8 + w * 60, 58, 120], h: 52, v: 38 }; }
    }
  }
  aimCamera(dt, cut) {
    const w = this.want(), e = this.eye, u = cut ? 1 : 1 - Math.exp(-this.shot.k * dt), rad = Math.PI / 180, fov = Math.max(w.v, (2 * Math.atan(Math.tan((w.h / 2) * rad) / this.camera.aspect)) / rad);
    e.p.lerp(v3.set(...w.p), u); e.t.lerp(v3.set(...w.t), u); e.fov = lerp(e.fov, Math.min(74, fov), u); const c = this.camera; c.position.copy(e.p); if (this.shake > 0.01 && !this.calm) { c.position.x += Math.sin(this.time * 91) * this.shake; c.position.y += Math.cos(this.time * 77) * this.shake; this.shake *= Math.exp(-7 * dt); }
    const [w0, h0] = this.size || [1, 1], o = this.off, g = this.pad; if (g) { o[0] += (g[0] - o[0]) * u; o[1] += (g[1] - o[1]) * u; if (Math.abs(o[0]) + Math.abs(o[1]) > 0.5) c.setViewOffset(w0, h0, o[0], o[1], w0, h0); else c.clearViewOffset(); }
    c.fov = e.fov; c.lookAt(e.t); c.updateProjectionMatrix();
  }
  /** px of the screen covered at the top and bottom, so the picture centers in what is left. */
  setSize(w, h, cover) { if (!w || !h) return; this.size = [w, h]; this.renderer.setSize(w, h, false); this.camera.aspect = w / h; if (cover) this.cover(cover); this.aimCamera(0, true); }
  cover({ top = 0, bottom = 0, left = 0, right = 0 }) { this.pad = [(right - left) / 2, (bottom - top) / 2]; this.off ||= [...this.pad]; }

  /** Which lane is at this point of the picture (0 to 1 across and down), or null. */
  laneAt(u, w) { const o = this.camera.position, d = v3.set(u * 2 - 1, 1 - w * 2, 0.5).unproject(this.camera).sub(o).normalize(); if (d.y > -0.004) { const t = (SCREEN.z - o.z) / d.z, y = o.y + d.y * t; if (t < 0 || y < SCREEN.low || y > SCREEN.low + SCREEN.h) return null; const i = Math.round((o.x + d.x * t) / P) + this.mine; return i >= 0 && i < LANES ? i : null; } const t = -o.y / d.y, i = Math.round((o.x + d.x * t) / P) + this.mine; return i >= 0 && i < LANES ? i : null; }

  /* ---- every frame */
  step(dt) { this.time += dt; for (const l of this.lanes) l.step(dt); this.aimCamera(dt); }
  draw() {
    for (const k of this.kits.values()) k.begin(); let n = 0; const spot = (x, z, r, y = 0.1) => { m4.makeScale(r, 1, r).setPosition(x, y, z); this.spots.setMatrixAt(n++, m4); };
    for (const l of this.lanes) {
      const f = l.f, kit = this.kit(l.form, l.look), kings = f.redKing ? this.kit(l.form, 'king') : null, p = l.pins, close = l.i === this.mine || (this.big && Math.abs(l.i - this.mine) < 2);
      for (let k = 0; k < f.n; k++) { if (!l.shown[k]) continue; const o = k * 7; if (l.x + p[o] < this.X0 - 40) continue; (kings && k === f.king ? kings : kit).add(l.x + p[o], p[o + 1], p[o + 2], p[o + 3], p[o + 4], p[o + 5], p[o + 6], close); if (p[o + 1] > -1 && p[o + 1] < 8 && p[o + 2] > -f.deckBack) spot(l.x + p[o], p[o + 2] - 0.5, f.pin.r * (4.2 - p[o + 1] * 0.2)); }
      const b = this.balls[l.i]; if (b.visible && b.position.y > 0) spot(b.position.x, b.position.z - 0.8, f.ball.r * Math.max(1.2, 3.1 - (b.userData.h || 0) * 0.05), b.position.z > FOUL ? 0.7 : 0.1);
    }
    for (const a of this.actors.children) if (a.visible && a.userData.spot) spot(a.position.x, a.position.z, a.userData.spot, 0.72);
    this.spots.count = n; this.spots.instanceMatrix.needsUpdate = true; for (const k of this.kits.values()) k.end(); this.renderer.render(this.scene, this.camera);
  }
  kit(form, look = 'plain') { const k = form + look; if (!this.kits.has(k)) { const kit = new PinKit(this.scene, form, look, this.big); kit.begin(); this.kits.set(k, kit); } return this.kits.get(k); }
  /** Keep it smooth: give up a little sharpness when a phone falls behind, and take it back when it can. */
  pace(ms) { this.slow = (this.slow || 16) * 0.95 + Math.min(120, ms) * 0.05; if (this.time < this.busyUntil) return; const r = this.slow > 24 ? Math.max(0.9, this.ratio * 0.85) : this.slow < 17.4 && this.ratio < this.maxRatio ? Math.min(this.maxRatio, this.ratio * 1.08) : this.ratio; if (r !== this.ratio) { this.ratio = r; this.renderer.setPixelRatio(r); const [w, h] = this.size; this.renderer.setSize(w, h, false); } this.busyUntil = this.time + 2.5; }
  dispose() { this.clear(); for (const k of this.kits.values()) k.dispose(); this.env?.dispose(); for (const t of [this.wood, this.boards, this.rug, this.spot]) t.dispose(); this.maps?.forEach((t) => t.dispose()); this.sphere?.dispose(); this.renderer.dispose(); }
}
const mix2 = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
/** Side walls: navy, with three retro stripes that run the length of the room. */
function sideWall(s, x, both, T, cosmic) {
  const strip = (y0, y1, hex, off, o = {}) => { const X = x - s * off, a = [X, y0, 0], b = [X, y0, BACK], c = [X, y1, BACK], d = [X, y1, 0]; for (const Q of both) (s < 0 ? Q.quad(b, a, d, c, hex, { nu: 40, ...o }) : Q.quad(a, b, c, d, hex, { nu: 40, ...o })); };
  strip(0, CEIL, T.wall, 0, { nv: 3 }); (cosmic ? ['#7a35e0', '#ff5fa8', '#22d3c5'] : [C.rust, C.orange, C.cream]).forEach((h, i) => strip(18 + i * 4.4, 21.6 + i * 4.4, h, 0.4, cosmic ? { glow: 1 } : {}));
}
/** A flat rounded slab, lying on the floor, for the ball returns. */
function slab(w, d, h, r, bevel) { const s = new THREE.Shape(), x = w / 2 - bevel, y = d / 2 - bevel; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y); const g = new THREE.ExtrudeGeometry(s, { depth: h - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 6 }); g.rotateX(-Math.PI / 2); g.translate(0, bevel, 0); return g; }
