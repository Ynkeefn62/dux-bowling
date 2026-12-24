/*
 * controls.js: three ways to bowl. Flick the ball up the screen, swing your phone, or stop two moving bars with taps (or the space bar).
 * It watches fingers, keys and the phone's rotation sensor, and hands a finished throw to the game. throws.js does the math.
 */
import { h, icon } from './dom.js';
import { FORMS } from './forms.js';
import { readFlick, readSwing, readTaps, room } from './throws.js';
import { buzz, sound } from './sound.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const WAYS = { swipe: { name: 'Flick', line: 'Slide to line up, then flick the ball up the lane. Bend the flick to hook it.', icon: 'swipe' }, swing: { name: 'Swing', line: 'Your phone is the ball. Hold the button, swing your arm, and lift your thumb to let go.', icon: 'swing' }, tap: { name: 'Tap', line: 'Stop the arrow, then stop the power bar. Works with one finger or the space bar.', icon: 'tap' } };
export const canSwing = () => typeof DeviceMotionEvent !== 'undefined' && matchMedia('(pointer: coarse)').matches;

/** iPhones ask the first time, and only right after a tap. */
export async function askMotion() { try { if (typeof DeviceMotionEvent?.requestPermission === 'function') return (await DeviceMotionEvent.requestPermission()) === 'granted'; return typeof DeviceMotionEvent !== 'undefined'; } catch { return false; } }

export class Controls {
  /** on: { aim({x, angle, side, power}), wind(), back(why), bowl(throw, how), ask(way) } ; prefs: { control, strong, flip, seenHow } */
  constructor(stage, box, prefs, on) {
    this.stage = stage; this.box = box; this.prefs = prefs; this.on = on; this.live = false; this.x = 0; this.form = 'duckpin'; this.spin = 0;
    stage.addEventListener('pointerdown', (e) => this.down(e)); stage.addEventListener('pointermove', (e) => this.move(e)); for (const k of ['pointerup', 'pointercancel']) stage.addEventListener(k, (e) => this.up(e)); this.keys = (e) => this.key(e); addEventListener('keydown', this.keys); this.motion = (e) => this.feel(e);
  }
  get way() { return this.prefs.control; }
  start({ form, x = 0, color = '#ff7a2f', color2 = '#17181b' }) { this.live = true; this.form = form; this.x = x; this.spin = 0; this.aim = 0; this.power = 0; this.color = [color, color2]; this.step = 0; this.draw(); this.on.aim({ x }); }
  stop() { this.live = false; this.pts = null; this.hold(false); cancelAnimationFrame(this.raf); this.step = 0; this.box.replaceChildren(); this.box.hidden = true; }
  setWay(way) { this.prefs.control = way; if (way !== 'swing') this.hold(false); if (this.live) { this.step = 0; cancelAnimationFrame(this.raf); this.draw(); this.on.aim({ x: this.x }); } }
  slide(x) { const r = room(this.form); this.x = clamp(x, -r, r); this.on.aim({ x: this.x }); }
  send(t, how) { if (!this.live || !t) return; this.stop(); this.on.bowl(t, how); }

  draw() {
    this.box.hidden = false; const way = this.way, side = (d) => { let t; const go = () => { this.slide(this.x + d * 0.7); }, end = () => clearInterval(t); return h('button', { class: 'nudge', type: 'button', 'aria-label': d < 0 ? 'Move left' : 'Move right', onpointerdown: (e) => { e.preventDefault(); go(); t = setInterval(go, 45); }, onpointerup: end, onpointerleave: end, onpointercancel: end, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.stopPropagation(); e.preventDefault(); go(); } } }, icon(d < 0 ? 'left' : 'right', 26)); };
    if (way === 'swipe') { this.puck = h('div', { class: 'puck', style: `--a:${this.color[0]};--b:${this.color[1]}` }, icon('swipe', 30)); this.box.replaceChildren(h('div', { class: 'flick' }, this.puck, h('p', { class: 'tip' }, 'Slide to line up. Flick up to bowl.'))); }
    else if (way === 'swing') {
      this.pad = h('button', { class: 'hold', type: 'button', 'aria-label': 'Hold, swing, and let go', style: `--a:${this.color[0]};--b:${this.color[1]}` }, h('b', {}, 'Hold'), h('span', {}, 'swing, let go')); const p = this.pad;
      p.addEventListener('pointerdown', (e) => { e.preventDefault(); try { p.setPointerCapture(e.pointerId); } catch {} this.hold(true); }); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) p.addEventListener(k, () => this.letGo()); p.addEventListener('contextmenu', (e) => e.preventDefault());
      this.box.replaceChildren(h('div', { class: 'swingbox' }, side(-1), p, side(1)), h('p', { class: 'tip' }, 'Hold it like a TV remote. Keep a tight grip.'));
    } else {
      const go = h('button', { class: 'cta tapgo', type: 'button', onclick: () => this.tap() }, 'Set your aim'); this.bar = h('i', {}); this.tapgo = go; const spin = h('input', { type: 'range', min: -100, max: 100, step: 5, value: String(this.spin * 100), 'aria-label': 'Hook: left to right', oninput: (e) => { this.spin = e.target.value / 100; this.show(); } });
      this.box.replaceChildren(h('div', { class: 'tapbox' }, h('div', { class: 'power', role: 'img', 'aria-label': 'Power' }, this.bar), h('div', { class: 'taprow' }, side(-1), go, side(1)), h('label', { class: 'spin' }, h('span', {}, 'Hook left'), spin, h('span', {}, 'right'))));
    }
  }

  /* ---- flick */
  down(e) { if (!this.live || this.way !== 'swipe' || this.pts || (e.pointerType === 'mouse' && e.button)) return; sound.wake(); try { this.stage.setPointerCapture(e.pointerId); } catch {} this.id = e.pointerId; this.pts = [{ t: e.timeStamp, x: e.clientX, y: e.clientY }]; this.x0 = this.x; this.lift = false; }
  move(e) {
    if (!this.pts || e.pointerId !== this.id) return; for (const c of e.getCoalescedEvents?.() || [e]) this.pts.push({ t: c.timeStamp, x: c.clientX, y: c.clientY }); if (this.pts.length > 240) this.pts.splice(0, 80);
    const a = this.pts[0], now = this.pts.at(-1), k = (room(this.form) * 2) / Math.min(innerWidth * 0.8, 420); if (!this.lift && this.rise() > 26) this.lift = true; if (!this.lift) this.slide(this.x0 + (now.x - a.x) * k); if (this.puck) this.puck.style.transform = `translate(${clamp(now.x - a.x, -90, 90) * 0.6}px, ${clamp(now.y - a.y, -140, 26)}px)`;
  }
  rise() { const p = this.pts, end = p.at(-1); let i = p.length - 1; while (i > 0 && end.t - p[i - 1].t < 160) i--; return p[i].y - end.y; }
  up(e) {
    if (!this.pts || e.pointerId !== this.id) return; const pts = this.pts; this.pts = null; if (e.type === 'pointerup') pts.push({ t: e.timeStamp, x: e.clientX, y: e.clientY }); const t = e.type === 'pointerup' && this.live ? readFlick(pts, { form: this.form, x: this.x }) : null;
    if (t) { this.puck?.classList.add('gone'); this.send(t, 'swipe'); } else if (this.puck) { this.puck.style.transform = ''; if (this.lift) this.on.back('soft'); }
  }

  /* ---- swing: the rotation sensor, and the moment the thumb comes up. Nothing else. */
  hold(on) {
    if (on === !!this.held || (on && !this.live)) return; this.held = on;
    if (on) { sound.wake(); buzz(12); this.rates = []; this.since = performance.now(); addEventListener('devicemotion', this.motion); this.pad?.classList.add('on'); this.pad?.querySelector('b').replaceChildren('Swing'); this.on.wind(); } else { removeEventListener('devicemotion', this.motion); this.pad?.classList.remove('on'); this.pad?.querySelector('b').replaceChildren('Hold'); }
  }
  feel(e) { const r = e.rotationRate; if (!r || r.alpha === null) return; this.rates.push({ t: performance.now(), x: r.alpha, y: r.beta, z: r.gamma }); if (this.rates.length > 900) this.rates.splice(0, 300); }
  letGo() {
    if (!this.held) return; const long = performance.now() - this.since, s = this.rates; this.hold(false); if (!this.live) return; if (long > 700 && s.length < 3) return this.on.back('nosensor');
    const t = s.length ? readSwing(s, { form: this.form, x: this.x, strong: this.prefs.strong || 520, flip: !!this.prefs.flip }) : null; if (!t) return this.on.back('noswing'); buzz([18, 40, 30]); this.prefs.strong = clamp((this.prefs.strong || 520) * 0.86 + clamp(t.peak * 1.35, 280, 950) * 0.14, 300, 900); this.send({ x: t.x, angle: t.angle, speed: t.speed, side: t.side }, 'swing'); // learns how hard you usually swing
  }

  /* ---- two taps, or the space bar */
  tap() {
    if (!this.live) return; sound.wake(); sound.tap(); if (this.step) this.sweep(); if (this.step === 0) { this.step = 1; this.tapgo?.replaceChildren('Stop the arrow'); this.t0 = performance.now(); this.spinArrow(); } else if (this.step === 1) { this.step = 2; this.t0 = performance.now(); this.tapgo?.replaceChildren('Stop the power'); } else if (this.step === 2) { const t = readTaps(this.form, { x: this.x, aim: this.aim, power: this.power, spin: this.spin }); this.on.wind(); this.send(t, 'tap'); }
  }
  /** Where the arrow or the bar is at this very moment. */
  sweep() { const t = (performance.now() - this.t0) / 1000; if (this.step === 1) this.aim = Math.sin(t * 2.1); else { this.power = 0.5 - 0.5 * Math.cos(t * 3.1); if (this.bar) this.bar.style.width = this.power * 100 + '%'; } }
  spinArrow() { cancelAnimationFrame(this.raf); const go = () => { if (!this.live || !this.step) return; this.sweep(); this.show(); this.raf = requestAnimationFrame(go); }; go(); }
  show() { const [lo, hi] = FORMS[this.form].speed; this.on.aim({ x: this.x, angle: (this.aim || 0) * 0.036 * (this.step ? 1 : 0), side: this.spin, speed: (lo + hi) / 2 }); }
  key(e) {
    if (!this.live || e.target.closest?.('.slip, input, textarea, select')) return; const k = e.key; if (k === 'ArrowLeft' || k === 'ArrowRight') { e.preventDefault(); this.slide(this.x + (k === 'ArrowLeft' ? -0.8 : 0.8)); if (this.step) this.show(); }
    else if (k === 'ArrowUp' || k === 'ArrowDown') { e.preventDefault(); this.spin = clamp(this.spin + (k === 'ArrowUp' ? -0.1 : 0.1), -1, 1); this.show(); const s = this.box.querySelector('.spin input'); if (s) s.value = this.spin * 100; } else if ((k === ' ' || k === 'Enter') && !(e.target.closest?.('button') && this.way === 'tap')) { if (e.target.closest?.('button, a')) return; e.preventDefault(); if (e.repeat) return; this.keyTap(); }
  }
  /** The space bar bowls whatever way is picked. */
  keyTap() { if (this.way !== 'tap' && this.step === 0) { const way = this.prefs.control; this.prefs.control = 'tap'; this.draw(); this.prefs.control = way; } this.tap(); }
  dispose() { this.stop(); removeEventListener('keydown', this.keys); }
}
