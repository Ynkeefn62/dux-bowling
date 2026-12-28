/*
 * people.js: the bowlers. Yours is the real 3D avatar with a four-step approach. Bowlers on the other lanes are cutouts: the same
 * avatars, filmed once from behind into a small strip of pictures, so eleven of them cost less than one real one.
 *
 * On-screen bowlers always play set moves. Nothing here ever follows a phone's movement: the game says when a move starts, and when
 * the ball leaves the hand.
 */
import * as THREE from '../avatar/vendor/three.js';
import { CLIPS, POSES, buildAvatar, normalizeRecipe } from '../avatar/engine.js';
import { FORMS } from './forms.js';
import { FOUL } from './alley.js';

const v = new THREE.Vector3(), q = new THREE.Quaternion(), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;

/* ------------------------------------------------------------------ the approach: four steps and a slide, in time with the arm */
Object.assign(POSES, {
  gamePush: { spine: [7, 0, 0], head: [-3, 0, 0], L: { sh: [52, 4, -20], el: 40, hand: 'grip' }, R: { sh: [56, 2, -14], el: 30, hand: 'grip' }, legR: [28, 1, 24], legL: [-14, 2, 16], ball: 'hand', expr: POSES.ready.expr },
  gameDown: { spine: [14, 0, 0], head: [-9, 0, 0], L: { sh: [22, 34, 0], el: 20, hand: 'open' }, R: { sh: [2, 7, 0], el: 4, hand: 'grip' }, legL: [30, 1, 26], legR: [-20, 3, 24], ball: 'hand', expr: POSES.ready.expr },
  gameBack: { spine: [27, 0, 0], head: [-21, 0, 0], L: { sh: [26, 56, 0], el: 16, hand: 'open' }, R: { sh: [-64, 8, 0], el: 4, hand: 'grip' }, legR: [34, 1, 40], legL: [-24, 3, 30], ball: 'hand', expr: POSES.ready.expr },
  gameFollow: { spine: [24, 5, 0], head: [-19, 0, 0], L: { sh: [-4, 76, 0], el: 14, hand: 'open' }, R: { sh: [134, 4, -8], el: 30, hand: 'open' }, legL: [42, 0, 54], legR: [-46, 16, 30], expr: POSES.roll.expr },
});
CLIPS.approach = { label: 'Approach', dur: 1.75, ball: true, release: 1.12, keys: [{ t: 0, p: 'ready', f: 'focus' }, { t: 0.24, p: 'gamePush', f: 'focus' }, { t: 0.5, p: 'gameDown', f: 'focus' }, { t: 0.8, p: 'gameBack', f: 'focus' }, { t: 1.12, p: 'roll', f: 'effort', e: 'in' }, { t: 1.36, p: 'gameFollow', f: 'hope', e: 'out' }, { t: 1.75, p: 'gameFollow', f: 'hope' }] };
const TOP = 0.8, LET = CLIPS.approach.release; // the top of the backswing, and the moment the ball leaves
const WALK = [[0, 78], [0.24, 67], [0.5, 47], [0.8, 26], [1.12, 4], [1.75, 0]]; // inches still to go before the release spot
const togo = (t) => { let i = 1; while (i < WALK.length - 1 && WALK[i][0] < t) i++; const [a, b] = [WALK[i - 1], WALK[i]]; return lerp(a[1], b[1], clamp((t - a[0]) / (b[0] - a[0]), 0, 1)); };
export const TALL = 66, START = FOUL + 98; // an average bowler's height in inches, and where the approach begins

/** The avatar engine plants feet using world units, so pose at natural size and then scale. */
function posed(a, how) { const up = a.parent, k = a.scale.x; a.parent = null; a.scale.setScalar(1); how(a.userData); a.scale.setScalar(k); a.parent = up; }
const dress = (recipe, form) => { const r = normalizeRecipe(recipe); r.gear.ball = 'none'; return r; };

/* ------------------------------------------------------------------ your bowler */
export class Bowler {
  constructor(alley, { quality = 0.6 } = {}) { this.alley = alley; this.quality = quality; this.root = new THREE.Group(); this.root.rotation.y = Math.PI; this.root.userData.spot = 30; alley.actors.add(this.root); this.mode = 'off'; this.t = 0; this.x = 0; this.hand = v.clone(); this.root.visible = false; this.cast = new Map(); }
  /** Build someone, or find them if they have been up before. Do it early and nobody waits when their turn comes. */
  make(id, recipe, form) {
    const key = id + JSON.stringify(recipe); let a = this.cast.get(key); if (a) return [key, a]; a = buildAvatar(dress(recipe, form), { pose: 'ready', quality: this.quality }); a.userData.prepare('approach'); a.scale.setScalar((TALL / 2.86)); a.userData.rig.carryBall = (w, after) => { this.held = after > 0 ? null : this.hand.copy(a.userData.rig.ballAt(w)); }; a.visible = false; this.root.add(a); this.cast.set(key, a); for (const [old, o] of this.cast) if (this.cast.size > 6 && o !== a && o !== this.a) { this.root.remove(o); o.userData.dispose(); this.cast.delete(old); } return [key, a];
  }
  /** Run someone through their walk-up before their first turn, out of sight: hands, faces and pictures all get made now. */
  rehearse(id, recipe, form) { const [, a] = this.make(id, recipe, form), seen = a.visible; for (const t of [0, LET * 0.6, LET]) posed(a, (u) => u.setTime('approach', t)); if (a !== this.a) { a.visible = true; this.alley.renderer.compile(a, this.alley.camera, this.alley.scene); a.traverse((m) => { for (const x of [m.material].flat()) for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap', 'alphaMap']) if (x?.[k]?.isTexture) this.alley.renderer.initTexture(x[k]); }); } a.visible = seen; }
  /** Put this bowler on the approach. */
  set(id, recipe, form) {
    this.form = form; const [key, a] = this.make(id, recipe, form); if (this.key !== key) { if (this.a) this.a.visible = false; a.visible = true; this.a = a; this.key = key; this.off = null; }
    this.r = FORMS[form].ball.r; if (!this.off) { this.clip$('approach', LET); const { let: at } = this.a.userData.rig; this.off = [at.x * this.a.scale.x, at.z * this.a.scale.x]; } this.root.visible = true;
  }
  clip$(clip, t) { posed(this.a, (u) => u.setTime(clip, t)); }
  /** Stand at the start of the approach, lined up at x inches from the middle. */
  ready(x = this.x) { this.x = x; this.mode = 'ready'; this.t = 0; this.pose(0); }
  aim(x) { this.x = x; }
  /** Walk up and stop at the top of the backswing until let() is called. */
  wind() { if (this.mode !== 'ready') return; this.mode = 'wind'; this.t = 0; }
  /** Finish the move. done([x, y, z]) is called as the ball leaves the hand. pace 1 is a relaxed walk. */
  let(done, pace = 1.2) { const wound = this.mode === 'wind'; if (!wound) this.t = 0; this.mode = 'go'; this.pace = !wound ? pace : this.t >= TOP - 0.01 ? 1.15 : 1.9; this.done = done; }
  react(clip) { this.mode = 'react'; this.clip = CLIPS[clip] ? clip : 'wave'; this.t = 0; this.a.userData.prepare(this.clip); }
  hide() { this.mode = 'off'; this.root.visible = false; }
  pose(t) {
    this.clip$('approach', t); this.root.position.set(this.x + this.off[0], 0, FOUL - 2 + togo(t) + this.off[1]);
    if (this.held) { this.root.updateMatrixWorld(true); const p = this.a.localToWorld(v.copy(this.held)); this.alley.lane.ballAt(p.x, Math.max(p.y, this.r + 0.4), p.z, q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -t * 1.4)); this.at = [p.x, Math.max(p.y, this.r + 0.4), p.z]; }
  }
  step(dt) {
    if (!this.a || this.mode === 'off') return; const c = this.alley.camera.position; this.root.visible = c.z - this.root.position.z > 74; // out of the way while the camera flies past
    if (this.mode === 'ready') { this.t += dt; this.pose(0.02 + 0.012 * Math.sin(this.t * 2.1)); if (!this.root.visible) this.alley.lane.ballOff(); return; }
    if (this.mode === 'wind') { this.t = Math.min(TOP, this.t + dt * 1.25); this.pose(this.t < TOP ? this.t : TOP - 0.02 + 0.02 * Math.sin(performance.now() / 300)); return; }
    if (this.mode === 'go') { const was = this.t; this.t = Math.min(CLIPS.approach.dur, this.t + dt * (this.t < LET ? this.pace : 1)); if (was < LET && this.t >= LET) { this.pose(LET); const at = this.at; this.done?.(at); this.done = null; } this.pose(this.t); return; }
    if (this.mode === 'react') { this.t += dt; const c = CLIPS[this.clip]; this.clip$(this.clip, c.loop ? this.t : Math.min(this.t, c.dur)); }
  }
  /** Face the camera for a celebration, a few steps back from the line. */
  turn(on) { this.root.rotation.y = on ? 0.35 : Math.PI; if (on) this.root.position.set(this.x * 0.5 - 8, 0, FOUL + 40); }
  dispose() { this.cast.forEach((a) => a.userData.dispose()); this.root.removeFromParent(); }
}

/* ------------------------------------------------------------------ your bowler as a paper cut-out, for the lane screens */
/** The lights every little studio here uses. Same kinds as the alley's, so nothing has to be prepared twice. */
function studio(s) { s.add(new THREE.HemisphereLight(0xfff1de, 0x7a5a48, 1.35)); const k = new THREE.DirectionalLight(0xfff2df, 2.1); k.position.set(60, 190, 210); s.add(k); const r = new THREE.DirectionalLight(0xffc79a, 0.75); r.position.set(-140, 120, -240); s.add(r); return s; }
export class Sticker {
  constructor(alley, bowler) { this.alley = alley; this.bowler = bowler; this.set = studio(new THREE.Scene()); this.cam = new THREE.PerspectiveCamera(16, 1, 10, 1200); [this.pic, this.edge, this.flat] = [0, 1, 2].map(() => document.createElement('canvas')); this.key = ''; }
  /** A new cartoon: draw whoever is up now. hold: keep showing the last picture, while the next bowler takes their place. */
  begin() { this.key = ''; this.hold = false; }
  /** Draw it once, tiny and unseen, so the first real one doesn't stutter. Do it before the alley draws, like the real thing. */
  warm() { if (!this.bowler.a) return; this.begin(); this.draw((this.dot ||= Object.assign(document.createElement('canvas'), { width: 16, height: 16 }).getContext('2d')), 0.01, 'strike', 0, 700, 1400, 1000); this.begin(); }
  /** The faces a move needs, as a list of small jobs to do ahead of time. */
  ready(clip) { return this.bowler.a?.userData.faces(clip) || []; }
  /** Draw it on canvas c with its feet at x, y, `h` units tall, t seconds into a move. k is pixels a unit. */
  draw(c, k, clip, t, x, y, h) {
    const a = this.bowler.a, r = this.alley.renderer, gl = r.domElement; if (!a || t < 0 || y - h * 1.6 > c.canvas.height / k || (this.hold && !this.key)) return; const TOP = 1.56, WIDE = 1.5, q = Math.min(1, gl.height / (TOP * h * k), gl.width / (WIDE * h * k)), H = Math.max(8, Math.floor(TOP * h * k * q)), W = Math.max(8, Math.floor(WIDE * h * k * q)), clock = CLIPS[clip].loop ? t : Math.min(t, CLIPS[clip].dur), key = [this.bowler.key, clip, Math.floor(clock * 30), W].join();
    if (key !== this.key && !this.hold) {
      this.key = key; const up = a.parent, seen = a.visible, pr = r.getPixelRatio(), was = r.getRenderTarget(), color = r.getClearColor(new THREE.Color()).clone(), alpha = r.getClearAlpha(), tall = TALL * TOP, d = tall / 2 / Math.tan((8 * Math.PI) / 180), m = this.cam; this.set.environment = this.alley.env; this.set.environmentIntensity = 0.8; this.set.add(a); a.visible = true; a.userData.prepare(clip); posed(a, (u) => u.setTime(clip, clock)); a.rotation.y = 0.12;
      m.aspect = W / H; m.position.set(0, tall * 0.5 + 6, d); m.lookAt(0, tall * 0.5 - TALL * 0.05, 0); m.updateProjectionMatrix(); r.setRenderTarget(null); r.setViewport(0, 0, W / pr, H / pr); r.setScissor(0, 0, W / pr, H / pr); r.setScissorTest(true); r.setClearColor(0, 0); r.render(this.set, m); r.setScissorTest(false); r.setViewport(0, 0, gl.width / pr, gl.height / pr); r.setClearColor(color, alpha); r.setRenderTarget(was); a.rotation.y = 0; a.visible = seen; up.add(a);
      const { pic, edge, flat } = this, w2 = Math.ceil(W / 2), h2 = Math.ceil(H / 2); for (const [cv, w, z] of [[pic, W, H], [edge, w2, h2], [flat, w2, h2]]) if (cv.width !== w || cv.height !== z) { cv.width = w; cv.height = z; } const p = pic.getContext('2d'), e = edge.getContext('2d'), f = flat.getContext('2d'); p.globalCompositeOperation = 'copy'; p.drawImage(gl, 0, gl.height - H, W, H, 0, 0, W, H);
      e.clearRect(0, 0, w2, h2); for (const [col, R, n] of [['#12172e', 17, 14], ['#fffaf0', 10, 12]]) { f.globalCompositeOperation = 'copy'; f.drawImage(pic, 0, 0, w2, h2); f.globalCompositeOperation = 'source-in'; f.fillStyle = col; f.fillRect(0, 0, w2, h2); const z = (R * k * q) / 2; for (let i = 0; i < n; i++) e.drawImage(flat, Math.cos((i / n) * 6.2832) * z, Math.sin((i / n) * 6.2832) * z); }
    }
    const w = WIDE * h, z = TOP * h, x0 = x - w / 2, y0 = y - z * 0.955; c.drawImage(this.edge, x0, y0, w, z); c.drawImage(this.pic, x0, y0, w, z);
  }
}

/* ------------------------------------------------------------------ cutouts for the other lanes */
const SHOTS = [0, 0.14, 0.28, 0.42, 0.56, 0.7, 0.82, 0.96, 1.12, 1.24, 1.4].map((t) => ['approach', t]).concat([['stand'], ['strike', 0.62], ['strike', 1.2], ['spare', 0.96], ['gutter', 2]]), COLS = 8, ROWS = 2;
const AT = { stand: 11, cheerA: 12, cheerB: 13, yes: 14, no: 15 };
export class Cutouts {
  constructor(alley) {
    this.alley = alley; this.line = []; this.made = new Map(); this.busy = 0; this.set = studio(new THREE.Scene()); this.cam = new THREE.PerspectiveCamera(16, 1, 10, 900);
    this.copy = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { map: { value: null } }, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform sampler2D map; varying vec2 u; void main(){ gl_FragColor = texture2D(map, u); }' })); this.flat = new THREE.Scene(); this.flat.add(this.copy); this.eye = new THREE.Camera();
  }
  /** Ask for a bowler's strip. Made one at a time, a picture a frame, whenever nobody is bowling; `then` gets it when it is ready. */
  get(recipe, form, skin, dx, then) { const near = Math.abs(dx) < 150, key = JSON.stringify([recipe, FORMS[form].ball.kind, skin.a, skin.b, skin.finish, near, Math.round(dx / 66)]); const m = this.made.get(key); if (m) { m.used = this.alley.time; return then(m); } this.line.push({ key, recipe, form, skin, dx, near, then }); }
  step(dt) {
    this.busy -= dt; if (this.wait) return; if (!this.reel) { if (this.busy > 0 || !this.line.length) return; const j = (this.job = this.line.shift()), m = this.made.get(j.key); if (m) { m.used = this.alley.time; return j.then(m); } this.reel = this.film(j); }
    const { done, value: m } = this.reel.next(); if (!done) return; const j = this.job; this.reel = null; this.busy = 0.1; this.made.set(j.key, m); m.used = this.alley.time; j.then(m);
    if (this.made.size > 30) for (const [k, o] of this.made) if (o.users === 0 && this.alley.time - o.used > 30) { o.target.dispose(); this.made.delete(k); if (this.made.size <= 24) break; }
  }
  /** One bowler's strip. Call next() once a frame: it draws a single picture each time, so nobody feels it. */
  *film({ recipe, form, skin, dx, near }) {
    const w = near ? 176 : 96, h = near ? 256 : 140, r = this.alley.renderer, opt = { colorSpace: THREE.SRGBColorSpace }, scratch = (this[near ? 'big' : 'small'] ||= new THREE.WebGLRenderTarget(w * COLS, h * ROWS, { ...opt, samples: 4 }));
    const kind = FORMS[form].ball.kind, rec = normalizeRecipe(recipe); Object.assign(rec.gear, { ball: kind === 'ninepin' ? 'duckpin' : kind, ballColor: skin.a, ballColor2: skin.b, finish: skin.finish }); const a = buildAvatar(normalizeRecipe(rec), { pose: 'stand', quality: near ? 0.5 : 0.35, oneFace: true }); a.scale.setScalar(TALL / 2.86); yield; // we only ever see their backs
    const yaw = Math.atan2(dx, 250), tall = 92, d = tall / 2 / Math.tan((8 * Math.PI) / 180), c = this.cam;
    const draw = (f) => { // everything else uses this renderer between our pictures, so put it back each time
      const was = r.getRenderTarget(), color = r.getClearColor(new THREE.Color()).clone(), alpha = r.getClearAlpha(), view = r.getViewport(new THREE.Vector4()), auto = r.autoClear; c.aspect = w / h; c.near = 10; c.position.set(-Math.sin(yaw) * d, 40 + d * 0.13, -Math.cos(yaw) * d); c.lookAt(0, 40, 0); c.updateProjectionMatrix(); this.set.environment = this.alley.env; this.set.environmentIntensity = 0.8; this.set.add(a); r.setClearColor(0, 0); r.autoClear = false;
      f(); this.set.remove(a); r.autoClear = auto; r.setRenderTarget(was); r.setClearColor(color, alpha); r.setViewport(view);
    };
    for (const [i, [clip, t]] of SHOTS.entries()) { draw(() => { r.setRenderTarget(scratch); if (!i) { scratch.viewport.set(0, 0, w * COLS, h * ROWS); r.setRenderTarget(scratch); r.clear(); } posed(a, (u) => { if (clip === 'stand') u.setPose('stand'); else { u.setTime(clip, t); if (clip === 'approach' && t >= LET) u.rig.setBall(null); } }); a.updateMatrixWorld(true); scratch.viewport.set((i % COLS) * w, (ROWS - 1 - Math.floor(i / COLS)) * h, w, h); r.setRenderTarget(scratch); r.render(this.set, c); }); yield; }
    const out = new THREE.WebGLRenderTarget(w * COLS, h * ROWS, { ...opt, depthBuffer: false, generateMipmaps: false }); draw(() => { scratch.viewport.set(0, 0, w * COLS, h * ROWS); this.copy.material.uniforms.map.value = scratch.texture; r.setRenderTarget(out); r.clear(); r.render(this.flat, this.eye); });
    this.last?.userData.dispose(); this.last = a; // kept until the next one: letting go of the only avatar lets go of its shaders too, and those are slow to make
    return { target: out, map: out.texture, tall, wide: (tall * w) / h, users: 0, used: 0 };
  }
  /** A small picture of someone's face for the menus, drawn by the same renderer. */
  face(recipe, size = 128) {
    const key = JSON.stringify(recipe); this.faces ||= new Map(); if (this.faces.has(key)) return this.faces.get(key); const r = this.alley.renderer, t = (this.tiny ||= new THREE.WebGLRenderTarget(size, size, { colorSpace: THREE.SRGBColorSpace, samples: 4 })), a = buildAvatar(recipe, { pose: 'stand', quality: 0.5 }), y = a.userData.anchors.headY, was = r.getRenderTarget(), color = r.getClearColor(new THREE.Color()).clone(), alpha = r.getClearAlpha(); a.rotation.y = 0.3; this.set.add(a); this.set.environment = this.alley.env; this.set.environmentIntensity = 0.8;
    const c = this.cam; c.aspect = 1; c.near = 0.5; c.position.set(0, y + 0.3, 5.6); c.lookAt(0, y + 0.04, 0); c.updateProjectionMatrix(); r.setRenderTarget(t); r.setClearColor('#26305a', 1); r.clear(); r.render(this.set, c); const px = new Uint8Array(size * size * 4); r.readRenderTargetPixels(t, 0, 0, size, size, px); r.setRenderTarget(was); r.setClearColor(color, alpha); c.near = 10; this.set.remove(a); a.userData.dispose();
    const cv = Object.assign(document.createElement('canvas'), { width: size, height: size }), x = cv.getContext('2d'), im = x.createImageData(size, size); for (let j = 0; j < size; j++) im.data.set(px.subarray((size - 1 - j) * size * 4, (size - j) * size * 4), j * size * 4); x.putImageData(im, 0, 0); const url = cv.toDataURL('image/jpeg', 0.88); this.faces.set(key, url); return url;
  }
  /** Someone's whole picture, cut out like a cardboard stand-up: a canvas `tall` pixels high with their feet at the bottom middle. */
  figure(recipe, { tall = 230, clip = 'stand', t = 0 } = {}) {
    const key = JSON.stringify([recipe, tall, clip, t]); this.figures ||= new Map(); if (this.figures.has(key)) return this.figures.get(key); const wide = Math.round(tall * (clip === 'stand' ? 0.66 : 1)), r = this.alley.renderer, to = new THREE.WebGLRenderTarget(wide, tall, { colorSpace: THREE.SRGBColorSpace, samples: 4 }), a = buildAvatar(dress(recipe), { pose: 'stand', quality: 0.45 }), c = this.cam;
    if (CLIPS[clip]) { a.userData.prepare(clip); posed(a, (u) => u.setTime(clip, t)); } a.rotation.y = 0.16; const H = 3.42, d = H / 2 / Math.tan((8 * Math.PI) / 180), was = r.getRenderTarget(), color = r.getClearColor(new THREE.Color()).clone(), alpha = r.getClearAlpha(); this.set.add(a); this.set.environment = this.alley.env; this.set.environmentIntensity = 0.8;
    c.aspect = wide / tall; c.near = 0.5; c.position.set(0, H / 2 + 0.35, d); c.lookAt(0, H / 2 - 0.11, 0); c.updateProjectionMatrix(); r.setRenderTarget(to); r.setClearColor(0, 0); r.clear(); r.render(this.set, c); const px = new Uint8Array(wide * tall * 4); r.readRenderTargetPixels(to, 0, 0, wide, tall, px); r.setRenderTarget(was); r.setClearColor(color, alpha); c.near = 10; this.set.remove(a); a.userData.dispose(); to.dispose();
    const sheet = () => Object.assign(document.createElement('canvas'), { width: wide, height: tall }), pic = sheet(), p = pic.getContext('2d'), im = p.createImageData(wide, tall); for (let j = 0; j < tall; j++) im.data.set(px.subarray((tall - 1 - j) * wide * 4, (tall - j) * wide * 4), j * wide * 4); p.putImageData(im, 0, 0);
    const out = sheet(), o = out.getContext('2d'), flat = sheet(), f = flat.getContext('2d'); for (const [col, w] of [['#12172e', 0.028], ['#fffaf0', 0.016]]) { f.globalCompositeOperation = 'copy'; f.drawImage(pic, 0, 0); f.globalCompositeOperation = 'source-in'; f.fillStyle = col; f.fillRect(0, 0, wide, tall); for (let i = 0; i < 14; i++) o.drawImage(flat, Math.cos((i / 14) * 6.2832) * w * tall, Math.sin((i / 14) * 6.2832) * w * tall); } o.drawImage(pic, 0, 0); this.figures.set(key, out); return out;
  }
  dispose() { this.made.forEach((m) => m.target.dispose()); this.last?.userData.dispose(); this.big?.dispose(); this.small?.dispose(); this.tiny?.dispose(); }
}

const SHADE = { v: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', f: `uniform sampler2D map; uniform float a, b, k, dim; varying vec2 u; vec4 at(float i){ return texture2D(map, vec2((mod(i, 8.) + u.x) / 8., (1. - floor(i / 8.) + u.y) / 2.)); }
  void main(){ vec4 c = mix(at(a), at(b), k); if (c.a < .45) discard; gl_FragColor = vec4(c.rgb / max(c.a, .001) * dim, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }` };
const plane = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);

/** One bowler on another lane. */
export class Extra {
  constructor(alley, cutouts, lane) { this.alley = alley; this.cutouts = cutouts; this.lane = lane; this.m = new THREE.Mesh(plane, new THREE.ShaderMaterial({ uniforms: { map: { value: null }, a: { value: 11 }, b: { value: 11 }, k: { value: 0 }, dim: { value: 1 } }, vertexShader: SHADE.v, fragmentShader: SHADE.f })); this.m.visible = false; this.m.userData.spot = 26; alley.actors.add(this.m); this.mode = 'idle'; this.t = 0; this.x = 0; this.wait = 0; }
  wear(recipe, form, skin) { const id = (this.id = {}); this.cutouts.get(recipe, form, skin, this.alley.laneX(this.lane), (strip) => { if (this.id !== id || this.gone) return; if (this.strip) this.strip.users--; strip.users++; this.strip = strip; this.m.material.uniforms.map.value = strip.map; this.m.scale.set(strip.wide, strip.tall, 1); this.m.visible = !this.hidden; }); }
  show(on) { this.hidden = !on; this.m.visible = on && !!this.strip; }
  /** Walk up and roll. go() is called as the ball leaves. */
  bowl(x, go) { this.mode = 'bowl'; this.t = 0; this.x = x; this.go = go; }
  cheer(kind) { this.mode = kind; this.t = 0; }
  rest() { this.mode = 'idle'; this.t = 0; }
  step(dt) {
    if (!this.m.visible) { if (this.mode === 'bowl') { this.t += dt * 1.15; if (this.t >= LET) { this.go?.(); this.go = null; this.mode = 'idle'; } } return; }
    const u = this.m.material.uniforms, c = this.alley.camera.position; this.t += dt * (this.mode === 'bowl' ? 1.15 : 1); let a = AT.stand, b = AT.stand, k = 0, z = START + 10;
    if (this.mode === 'bowl') { const t = this.t; let i = 0; while (i < 10 && SHOTS[i + 1][1] <= t) i++; a = i; b = Math.min(10, i + 1); k = b > a ? clamp((t - SHOTS[a][1]) / (SHOTS[b][1] - SHOTS[a][1]), 0, 1) : 0; k = k * k * (3 - 2 * k); z = FOUL + 12 + togo(t); if (t >= LET && this.go) { this.go(); this.go = null; } }
    else if (this.mode === 'strike') { const p = (this.t * 2.4) % 1; a = p < 0.5 ? AT.cheerA : AT.cheerB; b = a; z = FOUL + 30; if (this.t > 2.2) this.rest(); } else if (this.mode === 'spare') { a = b = AT.yes; z = FOUL + 30; if (this.t > 1.8) this.rest(); } else if (this.mode === 'gutter') { a = b = AT.no; z = FOUL + 30; if (this.t > 1.8) this.rest(); } else if (this.mode === 'ready') { a = b = 0; }
    u.a.value = a; u.b.value = b; u.k.value = k; this.m.position.set(this.alley.laneX(this.lane) + this.x - 7, (this.mode === 'strike' ? Math.abs(Math.sin(this.t * 7.5)) * 5 : 0) - 5.4, z); this.m.rotation.y = Math.atan2(c.x - this.m.position.x, c.z - this.m.position.z);
  }
  remove() { this.gone = true; if (this.strip) this.strip.users--; this.m.removeFromParent(); this.m.material.dispose(); }
}
