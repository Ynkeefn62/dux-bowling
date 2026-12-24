/*
 * sound.js: everything you hear, made from scratch with Web Audio. No recordings, so nothing to download or license.
 * Browsers only allow sound after a tap, so call wake() from one.
 */
let ctx = null, out = null, on = true, packs = {}, rolling = null, room = null;
const rnd = (a, b) => a + Math.random() * (b - a);
const make = (sec, fill) => { const b = ctx.createBuffer(1, Math.max(1, Math.round(ctx.sampleRate * sec)), ctx.sampleRate), d = b.getChannelData(0), S = ctx.sampleRate; fill(d, S); return b; };
/** A wooden knock: a few ringing tones that die quickly, plus the click of contact. */
const knock = (tones, sec, click, body = 1) => make(sec, (d, S) => { const p = tones.map(([f, a, k]) => [f * rnd(0.97, 1.03), a * rnd(0.7, 1.2), k, rnd(0, 6)]); for (let i = 0; i < d.length; i++) { const t = i / S; let v = 0; for (const [f, a, k, h] of p) v += a * Math.sin(6.2832 * f * t + h) * Math.exp(-t / k); d[i] = body * v * Math.min(1, t * 2600) + click * (Math.random() * 2 - 1) * Math.exp(-t / 0.0045); } });
const PINS = { tenpin: [[640, 0.5, 0.05], [1180, 0.42, 0.035], [1990, 0.22, 0.02], [330, 0.3, 0.05]], duckpin: [[980, 0.5, 0.034], [1720, 0.42, 0.024], [2650, 0.2, 0.014], [520, 0.22, 0.035]], candlepin: [[1240, 0.5, 0.042], [2080, 0.42, 0.03], [3260, 0.24, 0.02], [700, 0.2, 0.035]], fivepin: [[860, 0.5, 0.03], [1500, 0.36, 0.02], [2300, 0.16, 0.012], [420, 0.34, 0.045]] };
PINS.rbduck = PINS.fivepin; PINS.ninepin = PINS.texas9 = PINS.tenpin;

export const sound = {
  get on() { return on; },
  set(v) { on = v; if (out) out.gain.setTargetAtTime(on ? 0.9 : 0, ctx.currentTime, 0.05); },
  wake() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    ctx = new A({ latencyHint: 'interactive' }); const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -12; lim.ratio.value = 5; lim.attack.value = 0.003; lim.release.value = 0.16; lim.connect(ctx.destination); out = ctx.createGain(); out.gain.value = on ? 0.9 : 0; out.connect(lim);
    const hall = ctx.createConvolver(); hall.buffer = make(0.9, (d, S) => { let last = 0; for (let i = 0; i < d.length; i++) { const t = i / S; last = last * 0.62 + (Math.random() * 2 - 1) * 0.38; d[i] = last * Math.exp(-t / 0.2) * (t > 0.012 ? 1 : 0); } }); room = ctx.createGain(); room.gain.value = 0.55; room.connect(hall); hall.connect(out);
  },
  play(buf, { gain = 1, rate = 1, pan = 0, at = 0, wet = 0.3, low = 0 } = {}) {
    if (!ctx || !on || ctx.state !== 'running') return null; const s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null; s.buffer = buf; s.playbackRate.value = rate; g.gain.value = gain; let n = s; if (low) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = low; n.connect(f); n = f; } n.connect(g); let e = g; if (p) { p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); e = p; } e.connect(out); if (wet) { const w = ctx.createGain(); w.gain.value = wet; e.connect(w); w.connect(room); } s.start(ctx.currentTime + at); return { s, g };
  },
  /** One pin being hit. p is how hard, 0 to 1; x where, in inches; far: on another lane. */
  pin(form, p, x = 0, far = 0) { if (!ctx) return; const k = (packs[form] ||= Array.from({ length: 6 }, () => knock(PINS[form] || PINS.tenpin, 0.22, 0.5))); this.play(k[(Math.random() * 6) | 0], { gain: (0.1 + 0.62 * p) * (far ? 0.2 : 1), rate: rnd(0.9, 1.13), pan: x / 50, wet: far ? 0.8 : 0.35, low: far ? 1500 : 0 }); },
  /** The rumble of a ball on wood, until stop(). share is speed, 0 to 1. */
  roll(sec, share, heavy, far = 0) {
    if (!ctx || !on || ctx.state !== 'running') return { stop() {} }; packs.roll ||= make(2, (d) => { let a = 0, b = 0; for (let i = 0; i < d.length; i++) { a = a * 0.985 + (Math.random() * 2 - 1) * 0.12; b = b * 0.8 + a * 0.2; d[i] = b * (0.8 + 0.25 * Math.sin(i * 0.0031) * Math.sin(i * 0.00071)); } for (let i = 0; i < 4000; i++) { const u = i / 4000; d[i] = d[i] * u + d[d.length - 4000 + i] * (1 - u); } });
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime, k = far ? 0.12 : 1; s.buffer = packs.roll; s.loop = true; s.loopEnd = 2 - 4000 / ctx.sampleRate; s.playbackRate.value = 0.7 + share * 0.6; f.type = 'lowpass'; f.frequency.value = (heavy ? 260 : 420) + share * 260; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime((heavy ? 1.5 : 1.05) * k, t + 0.07); g.gain.linearRampToValueAtTime((heavy ? 1.1 : 0.75) * k, t + sec); s.connect(f); f.connect(g); g.connect(out); s.start();
    if (!far) this.play((packs.set ||= knock([[120, 0.9, 0.05], [210, 0.4, 0.03]], 0.2, 0.16)), { gain: heavy ? 0.8 : 0.5 }); const live = { stop(fade = 0.12) { try { g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(0.0001, ctx.currentTime, fade); s.stop(ctx.currentTime + fade * 6); } catch {} } }; if (!far) rolling = live; return live;
  },
  hush() { rolling?.stop(0.2); rolling = null; },
  gutter() { if (ctx) this.play((packs.gut ||= knock([[88, 1, 0.09], [150, 0.6, 0.06], [260, 0.3, 0.03]], 0.4, 0.2)), { gain: 0.95 }); },
  pit() { if (ctx) this.play((packs.pit ||= knock([[70, 1, 0.08], [120, 0.5, 0.05]], 0.35, 0.12)), { gain: 0.8 }); },
  sweep() { if (ctx) this.play((packs.sweep ||= make(0.5, (d, S) => { let a = 0; for (let i = 0; i < d.length; i++) { const t = i / S; a = a * 0.93 + (Math.random() * 2 - 1) * 0.07; d[i] = a * Math.sin(Math.min(1, t / 0.5) * Math.PI) * 1.6; } })), { gain: 0.35 }); },
  tap() { if (ctx) this.play((packs.tap ||= knock([[1500, 0.5, 0.012], [900, 0.3, 0.015]], 0.06, 0.2)), { gain: 0.22, wet: 0 }); },
  /** Small tunes. Notes are [semitones above A4, start, length]. */
  notes(list, { type = 'triangle', gain = 0.16 } = {}) { if (!ctx || !on || ctx.state !== 'running') return; for (const [n, at, len] of list) { const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at; o.type = type; o.frequency.value = 440 * 2 ** (n / 12); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g); g.connect(out); g.connect(room); o.start(t); o.stop(t + len + 0.05); } },
  strike(row = 1) { const up = Math.min(row, 5) - 1; this.notes([[-5, 0, 0.18], [0, 0.09, 0.18], [4, 0.18, 0.2], [7, 0.27, 0.5], [12, 0.27, 0.6]].map(([n, a, l]) => [n + up, a, l])); this.clap(Math.min(1, 0.5 + row * 0.18)); },
  spare() { this.notes([[0, 0, 0.16], [4, 0.1, 0.16], [7, 0.2, 0.42]]); this.clap(0.35); }, win() { this.notes([[-5, 0, 0.2], [0, 0.14, 0.2], [4, 0.28, 0.2], [7, 0.42, 0.3], [4, 0.62, 0.2], [7, 0.76, 0.2], [12, 0.9, 0.9]]); this.clap(1); },
  prize() { this.notes([[12, 0, 0.14], [16, 0.08, 0.14], [19, 0.16, 0.4]], { type: 'sine', gain: 0.13 }); }, no() { this.notes([[-9, 0, 0.18], [-12, 0.14, 0.34]], { type: 'sine', gain: 0.12 }); },
  /** A small crowd clapping. */
  clap(level) { if (!ctx) return; packs.clap ||= Array.from({ length: 4 }, () => make(0.07, (d, S) => { let l = 0; for (let i = 0; i < d.length; i++) { const t = i / S, w = Math.random() * 2 - 1; l = l * 0.35 + w * 0.65; d[i] = (l - (d[i - 1] || 0) * 0.2) * Math.exp(-t / 0.011); } })); const n = Math.round(26 * level); for (let i = 0; i < n; i++) this.play(packs.clap[i % 4], { gain: rnd(0.05, 0.2) * level, rate: rnd(0.7, 1.2), pan: rnd(-0.9, 0.9), at: 0.12 + rnd(0, 1.5) * (0.6 + 0.4 * Math.random()), wet: 0.4 }); },
};
for (const k of ['play', 'pin', 'roll', 'gutter', 'pit', 'sweep', 'tap', 'notes', 'clap', 'strike', 'spare', 'win', 'prize', 'no']) { const f = sound[k]; sound[k] = function (...a) { try { return f.apply(this, a); } catch (e) { console.warn('[sound]', e); return k === 'roll' ? { stop() {} } : null; } }; } // never worth stopping a game for
/** A short buzz, where phones allow it. */
export const buzz = (p) => { try { if (navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(p); } catch {} };
