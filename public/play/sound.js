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

/* ---- the two things every cartoon noise is made of */
/** A note that slides. path is [hz, hz] or [[share of the way, hz], ...]; wob and rate make it wobble; through is a filter, for voices. */
function tone(path, len, { type = 'sine', gain = 0.2, at = 0, wob = 0, rate = 0, through = 0, q = 3 } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at, steps = Array.isArray(path[0]) ? path : [[0, path[0]], [1, path[1] ?? path[0]]]; o.type = type; steps.forEach(([u, hz], i) => (i ? o.frequency.exponentialRampToValueAtTime(hz, t + u * len) : o.frequency.setValueAtTime(hz, t)));
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.014, len * 0.25)); g.gain.exponentialRampToValueAtTime(0.0001, t + len); if (wob) { const l = ctx.createOscillator(), d = ctx.createGain(); l.frequency.value = rate; d.gain.value = wob; l.connect(d); d.connect(o.frequency); l.start(t); l.stop(t + len); }
  let n = o; if (through) { const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = through; f.Q.value = q; n.connect(f); n = f; } n.connect(g); g.connect(out); g.connect(room); o.start(t); o.stop(t + len + 0.03);
}
/** A rush of air that slides from pitch to pitch. swell is how far in it is loudest. */
function air(path, len, { type = 'bandpass', gain = 0.3, at = 0, q = 1, swell = 0.2, pan = 0 } = {}) {
  packs.air ||= make(1, (d) => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }); const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime + at; s.buffer = packs.air; s.loop = true; f.type = type; f.Q.value = q; path.forEach((hz, i) => (i ? f.frequency.exponentialRampToValueAtTime(hz, t + (len * i) / (path.length - 1)) : f.frequency.setValueAtTime(hz, t)));
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + Math.max(0.004, len * swell)); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(f); f.connect(g); let e = g; if (pan && ctx.createStereoPanner) { e = ctx.createStereoPanner(); e.pan.value = pan; g.connect(e); } e.connect(out); e.connect(room); s.start(t, Math.random() * 0.8); s.stop(t + len + 0.03);
}
const each = (n, f) => { for (let i = 0; i < n; i++) f(i); };
const FX = {
  whoosh: () => air([380, 2600, 500], 0.46, { gain: 0.55, q: 1.3, swell: 0.55 }), slam: () => { tone([170, 52], 0.24, { gain: 0.55 }); air([1400, 240], 0.13, { type: 'lowpass', gain: 0.4, swell: 0.03 }); }, thud: () => { tone([125, 46], 0.2, { gain: 0.5 }); air([500, 140], 0.1, { type: 'lowpass', gain: 0.35, swell: 0.03 }); },
  crash: () => { const k = (packs.duckpin ||= Array.from({ length: 6 }, () => knock(PINS.duckpin, 0.22, 0.5))); each(11, (i) => sound.play(k[i % 6], { gain: rnd(0.16, 0.42), rate: rnd(0.75, 1.15), pan: rnd(-0.7, 0.7), at: i * 0.03 + rnd(0, 0.02), wet: 0.4 })); tone([140, 60], 0.18, { gain: 0.35 }); },
  cheer: () => { sound.clap(0.85); air([620, 1050, 800], 1.3, { gain: 0.16, q: 2.4, swell: 0.28 }); air([1300, 2100, 1500], 1.2, { gain: 0.08, q: 3, swell: 0.3, pan: 0.3 }); }, tick: () => tone([1850, 1650], 0.045, { type: 'square', gain: 0.17 }), click: () => { tone([2400, 1500], 0.03, { type: 'square', gain: 0.14 }); air([3000, 2000], 0.03, { gain: 0.4 }); }, snap: () => { air([5200, 2800], 0.035, { gain: 0.5, swell: 0.05 }); air([3600, 2000], 0.05, { gain: 0.4, at: 0.07, swell: 0.05 }); },
  fall: () => tone([[0, 1450], [1, 360]], 0.56, { gain: 0.22, wob: 14, rate: 7 }), splash: () => { air([3000, 650], 0.55, { gain: 0.5, q: 0.6, swell: 0.05 }); each(3, (i) => tone([360 + i * 120, 760 + i * 150], 0.07, { gain: 0.07, at: 0.2 + i * 0.07 })); }, bubble: () => each(4, (i) => tone([280 + i * 80, 620 + i * 120], 0.07, { gain: 0.13, at: i * 0.09 })), pop: () => tone([380, 940], 0.08, { gain: 0.42 }), gulp: () => tone([[0, 320], [0.45, 150], [1, 430]], 0.2, { gain: 0.4 }),
  quack: () => tone([[0, 340], [0.25, 310], [1, 200]], 0.18, { type: 'sawtooth', gain: 1.1, through: 1150, q: 2.2 }), gobble: () => each(9, (i) => tone([680 - i * 26, 430 - i * 18], 0.058, { type: 'sawtooth', gain: 0.32, at: i * 0.06, through: 980, q: 1.8 })), boing: () => tone([[0, 170], [0.12, 430], [1, 250]], 0.55, { type: 'triangle', gain: 0.3, wob: 75, rate: 15 }),
  step: () => { air([420, 170], 0.06, { type: 'lowpass', gain: 0.9, swell: 0.06 }); tone([200, 110], 0.07, { gain: 0.36 }); }, slap: () => { air([2400, 1300], 0.07, { gain: 0.8, q: 0.7, swell: 0.03 }); tone([420, 200], 0.05, { gain: 0.16 }); }, stamp: () => { tone([150, 44], 0.26, { gain: 0.6 }); air([1900, 260], 0.12, { type: 'lowpass', gain: 0.5, swell: 0.02 }); },
  launch: () => { air([130, 1100, 700], 1.4, { type: 'lowpass', gain: 0.6, q: 0.5, swell: 0.35 }); tone([55, 150], 1.1, { type: 'sawtooth', gain: 0.08 }); }, hiss: () => air([6200, 4200], 0.5, { gain: 0.16, q: 0.8, swell: 0.1 }), honk: () => each(2, (i) => { for (const hz of [392, 494]) tone([hz], i ? 0.24 : 0.12, { type: 'square', gain: 0.11, at: i * 0.17, through: 900, q: 1 }); }), vroom: () => tone([[0, 62], [0.35, 190], [0.5, 120], [1, 260]], 0.95, { type: 'sawtooth', gain: 0.4, through: 420, q: 1 }),
  zip: () => { tone([[0, 480], [1, 2700]], 0.26, { type: 'sawtooth', gain: 0.05, wob: 180, rate: 70 }); air([1600, 5200], 0.26, { gain: 0.24, swell: 0.7 }); }, wind: () => air([420, 860, 380], 1.5, { gain: 0.36, q: 3.5, swell: 0.4 }), party: () => { tone([[0, 290], [0.12, 450], [0.85, 430], [1, 300]], 0.6, { type: 'sawtooth', gain: 0.3, wob: 24, rate: 30, through: 1300, q: 1.4 }); tone([[0, 300], [0.12, 460], [1, 440]], 0.55, { type: 'triangle', gain: 0.1, wob: 24, rate: 30 }); sound.clap(0.4); },
  fanfare: () => sound.notes([[-5, 0, 0.12], [-5, 0.13, 0.12], [-5, 0.26, 0.12], [0, 0.39, 0.5], [4, 0.39, 0.5]], { type: 'sawtooth', gain: 0.05 }), clang: () => { tone([1840, 1830], 0.4, { type: 'triangle', gain: 0.18 }); tone([2790, 2780], 0.26, { gain: 0.08 }); air([4000, 2500], 0.025, { gain: 0.35, swell: 0.05 }); }, tap: () => { tone([1350, 820], 0.05, { gain: 0.4 }); air([2500, 1500], 0.02, { gain: 0.6, swell: 0.05 }); }, cup: () => [0, 0.1, 0.17].forEach((at, i) => tone([640 - i * 40, 470], 0.07, { gain: 0.26 - i * 0.06, at })), alarm: () => each(2, (i) => tone([[0, 520], [0.5, 900], [1, 520]], 0.42, { type: 'triangle', gain: 0.17, at: i * 0.44 })),
};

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
  /** Cartoon noises, for the screen over the lane. */
  fx(name) { if (ctx && on && ctx.state === 'running') FX[name]?.(); },
  /** A small crowd clapping. */
  clap(level) { if (!ctx) return; packs.clap ||= Array.from({ length: 4 }, () => make(0.07, (d, S) => { let l = 0; for (let i = 0; i < d.length; i++) { const t = i / S, w = Math.random() * 2 - 1; l = l * 0.35 + w * 0.65; d[i] = (l - (d[i - 1] || 0) * 0.2) * Math.exp(-t / 0.011); } })); const n = Math.round(26 * level); for (let i = 0; i < n; i++) this.play(packs.clap[i % 4], { gain: rnd(0.05, 0.2) * level, rate: rnd(0.7, 1.2), pan: rnd(-0.9, 0.9), at: 0.12 + rnd(0, 1.5) * (0.6 + 0.4 * Math.random()), wet: 0.4 }); },
};
for (const k of ['play', 'pin', 'roll', 'gutter', 'pit', 'sweep', 'tap', 'notes', 'clap', 'strike', 'spare', 'win', 'prize', 'no', 'fx']) { const f = sound[k]; sound[k] = function (...a) { try { return f.apply(this, a); } catch (e) { console.warn('[sound]', e); return k === 'roll' ? { stop() {} } : null; } }; } // never worth stopping a game for
/** A short buzz, where phones allow it. */
export const buzz = (p) => { try { if (navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(p); } catch {} };
