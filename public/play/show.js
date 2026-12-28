/*
 * show.js: what the screen over the lane plays after a ball. The same thing you'd look up at in a real bowling center: a short cartoon
 * about what just happened, with your name and score along the bottom.
 *
 *   headline(events, state, name)   the words: { e, title, sub, tune }
 *   cue(events, before, after, ..)  picks a cartoon (scenes.js) and gathers what it needs to know
 *   new Show(element)               plays them on top of the game
 *   still(c, w, h, D)               one frame, for the small monitors over the other lanes
 *
 * It needs nothing but a 2D canvas, so it can run on the screen over a real lane too.
 */
import { FORMS, count, isSplit, pinName, list } from './forms.js';
import { GOLF_LIMIT, board, framed, golfName, money } from './rules.js';
import { SCENES } from './scenes.js';
import { says } from './words.js';
import { E, INK, P, READ, SOLID, STRIPES, beat, clamp, gather, lerp, shape } from './toons.js';

/* ------------------------------------------------------------------ the words */
const again = (s) => (s.need === 'zero' ? 'Bowl again, or take a number' : ''), IN_A_ROW = ['', 'Strike!', 'Double!', 'Turkey!'], WORDS = {
  strike: (e) => [IN_A_ROW[e.row] || `${e.row} in a row!`, e.near ? `${e.near} down counts` : e.row === 3 ? 'Three in a row' : e.row === 2 ? 'Two in a row' : '', ['strike', e.row || 1]], spare: (e) => ['Spare!', e.leaf || (e.near ? `${e.near} down counts` : ''), ['spare']], ten: (e, s) => [FORMS[s.form].full === 15 ? 'Fifteen!' : 'All ten!', e.near ? `${e.near} down counts` : 'It took all three balls', ['spare']],
  split: (e) => [String(e.n), e.leaf || 'Split'], count: (e, s, left) => [String(e.n), e.leaf || (count(left) === 1 && s.mode !== 'practice' ? `Just the ${/^\d/.test(pinName(s.form, list(left)[0])) ? pinName(s.form, list(left)[0]) + ' pin' : { K: 'king', L2: 'left two', R2: 'right two', L3: 'left three', R3: 'right three' }[pinName(s.form, list(left)[0])]}` : count(left) ? `${count(left)} left` : '')],
  gutter: (e, s) => ['Gutter', again(s)], nothing: (e, s) => ['Missed', again(s)], nine: () => ['All nine!', '', ['strike', 1]], twelve: () => ['Twelve!', 'Only the king is left', ['strike', 2]], cleared: () => ['Cleared!', 'Fresh rack', ['spare']], made: () => ['Made it!', '', ['spare']], missed: (e) => [e.n ? `${e.n} of ${e.of}` : 'Missed', ''],
  hits: (e) => [`+${e.pts.toLocaleString('en-US')}`, e.clear ? 'Clean' : '', e.clear ? ['prize'] : null], away: () => ['Missed', ''], perfect: (e, s, left, all) => { const r = all.find((x) => x.k === 'round'); return ['Perfect round!', `+${e.pts.toLocaleString('en-US')}${r ? `, and on to round ${r.round + 1}` : ''}`, ['strike', 3]]; }, round: (e) => [`On to round ${e.round + 1}`, `${e.hits} of 10`], done: (e) => ['Out', `${e.hits} of 10. You needed ${e.need}`, ['no']],
  called: () => ['Called!', 'Now everyone has to match it', ['spare']], void: () => ['No good', 'Nobody has to match that one'], matched: () => ['Matched!', '', ['spare']], letter: (e, s, left, all, who) => [e.out ? 'S.P.A.R.E.' : e.letter, e.out ? `${says(who, 'is')} out` : `${says(who, 'has')} ${'SPARE'.slice(0, 'SPARE'.indexOf(e.letter) + 1).split('').join('.')}`, ['no']],
  sudden: () => ['Sudden death', 'One ball each. Strike to stay in'], again: () => ['Again!', 'Still tied'], holed: (e) => [golfName(e.got, e.par), `${e.got} ${e.got === 1 ? 'roll' : 'rolls'}, par ${e.par}`, e.got <= e.par ? ['spare'] : ['tap']], pickup: (e) => ['Pick up', `${GOLF_LIMIT} rolls is the most. Score ${e.got}`],
  drive: (e) => [String(e.n), e.n === 1 ? 'Drive one stop' : `Drive ${e.n} stops`], allsix: (e) => ['All six!', `${money(e.n)} for gas, and 6 stops`, ['spare']], fixed: () => ['Fixed!', 'Back on the road', ['spare']], tow: (e) => ['Missed', `That’s a ${money(e.n)} tow`], jackpot: (e) => ['Jackpot!', `${money(e.n)} from the strike pot`, ['strike', 3]], scraps: (e) => [String(e.pins), 'No strike, so the pot stays'], nopot: () => ['Missed', 'The pot stays where it is'],
  half: (e) => [String(e.n), 'One more ball'], sum: (e) => [String(e.n), e.a === e.b ? 'Same again! That wakes the Big Duck' : `Blocks with a ${e.n} pay out`, e.a === e.b ? ['spare'] : null],
};
/** The one thing worth saying about a ball. A round ending, a tie or a letter matters more than the pins that caused it. */
const LOUD = { jackpot: 9, allsix: 8, fixed: 8, tow: 8, scraps: 8, nopot: 8, sum: 8, half: 8, drive: 7, perfect: 9, round: 8, done: 8, sudden: 8, again: 8, letter: 7, void: 7, called: 7, matched: 7, holed: 7, pickup: 7, made: 6, missed: 6, away: 1, nothing: 0 };
export function headline(events, s, who = 'You') { const all = events.filter((e) => WORDS[e.k]), e = all.reduce((a, b) => (a && (LOUD[a.k] ?? 5) >= (LOUD[b.k] ?? 5) ? a : b), null); if (!e) return null; const [title, sub, tune] = WORDS[e.k](e, s, s.last?.left ?? s.set, events, who); return { e, title, sub, tune }; }

/* ------------------------------------------------------------------ which cartoon */
const turns = {}, next = (kind, names) => { const n = (turns[kind] = (turns[kind] ?? Math.floor(Math.random() * names.length)) + 1); return names[n % names.length]; }; // take turns, so the same one never plays twice running
/** Balls worth a cartoon even when someone has asked for big moments only. */
export const isBig = (k) => !['count', 'nothing', 'hits', 'away', 'missed', 'matched', 'void', 'made', 'drive', 'allsix', 'fixed', 'tow', 'scraps', 'nopot', 'half', 'sum'].includes(k);
/** Everything a scene needs, or null when there is nothing to show. `skin` is the ball, `name` the bowler. */
export function cue(events, before, after, { skin = {}, name = '', only } = {}) {
  const h = headline(events, after, name); if (!h) return null; const { e } = h, k = e.k, form = after.form, f = FORMS[form], last = after.last || {}, left = last.left ?? 0, one = count(left) === 1; let scene;
  if (k === 'strike') scene = e.row === 2 ? 'double' : e.row === 3 ? 'turkey' : e.row > 3 ? 'rocket' : next('strike', ['stripes', 'photo', 'splash']); else if (k === 'nine') scene = next('strike', ['splash', 'stripes', 'photo']); else if (k === 'spare') scene = isSplit(form, before.set) ? 'zipper' : next('spare', ['tire', 'slash']); else if (k === 'cleared') scene = next('spare', ['slash', 'tire']); else if (k === 'jackpot') scene = next('strike', ['splash', 'stripes', 'photo']);
  else scene = { ten: 'crate', split: 'canyon', count: one ? 'lonely' : 'tally', missed: one ? 'lonely' : 'tally', gutter: next('gutter', ['river', 'party']), nothing: 'breeze', twelve: 'crown', made: next('made', ['slash', 'buddies']), hits: 'gallery', away: 'gallery', perfect: 'gallery', round: 'gallery', done: 'gallery', called: 'buddies', matched: 'buddies', void: 'buddies', letter: 'letters', sudden: 'siren', again: 'siren', holed: 'green', pickup: 'green', drive: 'road', allsix: 'road', fixed: 'tire', tow: 'breeze', nopot: 'breeze', scraps: 'tally', half: 'town', sum: 'town' }[k];
  if (only) scene = only; const perfect = k === 'strike' && e.row >= 12, who = before.turn, hit = events.find((x) => x.k === 'hits');
  return { scene, kind: k, form, ball: { a: '#ff7a2f', b: '#17181b', finish: 'swirl', ...skin, kind: f.ball.kind === 'ninepin' ? 'duckpin' : f.ball.kind }, before: before.set, left, down: last.down ?? before.set & ~left, a: e.a ?? e.n, b: e.b, n: k === 'allsix' ? 6 : e.n ?? count(last.down ?? 0), row: e.row || 1, title: perfect ? 'Perfect game!' : k === 'letter' && !e.out ? `That's ${e.letter === 'P' ? 'a' : 'an'} ${e.letter}` : k === 'split' && h.sub !== 'Split' ? h.sub : k === 'split' ? 'Split!' : h.title, sub: k === 'split' ? (/7-10/.test(h.sub) ? 'Mind the gap' : `${list(left).map((i) => pinName(form, i)).join(', ')} left`) : h.sub, hits: hit?.n || 0, each: hit ? (hit.pts / hit.n).toLocaleString('en-US') : '500', letters: after.p[who]?.letters || 1, out: !!e.out, got: e.got || 0, vs: k === 'pickup' ? 9 : (e.got || 0) - (e.par || 0), strip: strip$(after, who), name, tune: h.tune };
}
/** The bowler's line of the score sheet. */
function strip$(s, who) { const b = board(s), r = b.rows[who] || b.rows[0]; return { name: r.name, total: r.letters !== undefined ? r.letters || '0' : r.total?.toLocaleString?.('en-US') ?? String(r.total), cells: (framed(s.mode) && s.form !== 'ninepin') || s.mode === 'golf' ? r.cells.map((c, i) => ({ top: s.mode === 'golf' ? (c.sum ?? '') : c.marks.join(' '), low: s.mode === 'golf' ? '' : (c.sum ?? ''), n: i + 1, now: c.marks.length > 0 || (s.mode === 'golf' && c.sum != null) })) : [], tail: r.sub || (r.letters === undefined ? r.cells.slice(-10).map((c) => c.marks?.[0]).filter(Boolean).join('  ') : '') }; }

/* ------------------------------------------------------------------ the stage */
/** Measure up a canvas: w x h in pixels. The short side is always 1080 units. inset: pixels hidden at the bottom of a phone. */
export function stage(c, w, h, { strip = true, inset = 0, calm = false, lite = false } = {}) {
  const k = Math.min(w, h) / 1080, W = w / k, H = h / k, tall = H > W * 1.1, sh = strip ? (tall ? 168 : 116) + inset / k : 0, base = H - sh, ratio = W / base;
  return { c, k, W, H, tall, cx: W / 2, base, sh, inset: inset / k, calm, lite, t: 0, tY: tall ? base * 0.29 : base * 0.42, tS: tall ? 290 : Math.min(290, 175 * ratio), tM: W * (tall ? 0.95 : 0.84), tX: tall ? W / 2 : W * 0.4, meX: tall ? W / 2 : W * 0.83, sideM: W * (tall ? 0.95 : 0.7) }; // tX, meX, sideM: the word beside the bowler on a wide screen, above on a tall one
}
/** The sounds of scene D, as [seconds, name]. */
const cuesOf = (D) => { const q = SCENES[D.scene].cues; return [...(typeof q === 'function' ? q(D) : q)]; };
/** How long a phone that isn't showing it should wait for one that is. */
export const lasts = (D) => PUSH + GROW + SCENES[D.scene].dur + WIPE;
/** Draw scene D at t seconds. */
export function paint(S, D, t) { const { c, k } = S; S.t = t; c.setTransform(k, 0, 0, k, 0, 0); c.globalAlpha = 1; c.save(); SCENES[D.scene].draw(S, t, D); c.restore(); if (S.sh) drawStrip(S, D.strip, t); }
/** A picture for the screen over somebody else's lane. what: strike, spare or gutter. set: the pins they were aiming at. */
export function poster(c, w, h, { form, what, set, ball }) { const f = FORMS[form], n = count(set); still(c, w, h, { scene: next('poster' + what, { strike: ['stripes', 'splash', 'photo'], spare: ['tire', 'slash'], gutter: ['river', 'party'] }[what]), kind: what, form, ball: { ...ball, kind: f.ball.kind === 'ninepin' ? 'duckpin' : f.ball.kind }, before: set, left: what === 'gutter' ? set : 0, down: what === 'gutter' ? 0 : set, n, row: 1, title: { strike: f.n === 9 ? 'All nine!' : 'Strike!', spare: 'Spare!', gutter: 'Gutter' }[what], sub: '', hits: 0, letters: 1, vs: 0, got: 0, strip: null, name: '' }); }
/** The picture that says it all, on its own. */
export function still(c, w, h, D) { const S = stage(c, w, h, { strip: false, lite: true }); paint(S, { ...D, me: null }, SCENES[D.scene].hero); c.setTransform(1, 0, 0, 1, 0, 0); }

function drawStrip(S, r, t) {
  const { c, W, H, sh, tall, inset } = S, y = H - sh, h = sh - inset, slide = (1 - E.out(beat(t, 0, 0.3))) * h, pad = tall ? 34 : 40; c.save(); c.translate(0, slide); c.fillStyle = P.night; c.fillRect(0, y, W, sh + 4); STRIPES.forEach((col, i) => { c.fillStyle = col; c.fillRect(0, y + i * 6, W, 7); });
  const fit = (txt, size, max, font) => { do { c.font = font(size); if (c.measureText(txt).width <= max) break; size *= 0.93; } while (size > 14); return size; }, mid = y + 24 + (h - 24) / 2, nameW = tall ? 330 : 400; c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillStyle = P.orange; c.beginPath(); shape([0, y + 24], [nameW + 34, y + 24], [nameW + 4, y + h], [0, y + h])(c); c.fill(); c.fillStyle = INK; fit(r.name, tall ? 58 : 54, nameW - pad - 14, (s) => `800 ${s}px ${READ}`); c.fillText(r.name, pad, mid + 3);
  c.textAlign = 'right'; c.fillStyle = P.cream; const total = String(r.total); fit(total, tall ? 86 : 76, 240, (s) => `${s}px ${SOLID}`); const tw = c.measureText(total).width; c.fillText(total, W - pad, mid + 5); const x0 = nameW + (tall ? 58 : 66), x1 = W - pad - Math.max(tw, 120) - 36; c.textAlign = 'center';
  if (r.cells.length) { const at = Math.max(0, r.cells.findLastIndex((q) => q.now)), room = Math.max(3, Math.min(r.cells.length, Math.floor((x1 - x0) / (tall ? 116 : 112)))), from = clamp(at - room + 1, 0, r.cells.length - room), cw = Math.min(tall ? 150 : 138, (x1 - x0) / room); for (let i = 0; i < room; i++) { const q = r.cells[from + i], x = x0 + i * cw, on = from + i === at; if (!q) break; c.fillStyle = on ? 'rgba(232,131,74,.26)' : 'rgba(255,255,255,.07)'; c.beginPath(); c.roundRect(x + 4, y + 34, cw - 8, h - 46, 10); c.fill(); if (on) { c.strokeStyle = P.orange; c.lineWidth = 5; c.stroke(); } c.fillStyle = on ? P.yellow : P.cream; fit(String(q.top || ' '), q.low === '' && !String(q.top).includes(' ') ? 46 : 38, cw - 22, (s) => `800 ${s}px ${READ}`); const two = q.low !== ''; c.fillText(String(q.top), x + cw / 2, two ? mid - h * 0.13 : mid + 2); if (two) { c.fillStyle = '#aab3d8'; fit(String(q.low), 32, cw - 20, (s) => `700 ${s}px ${READ}`); c.fillText(String(q.low), x + cw / 2, mid + h * 0.2); } } }
  else if (r.tail) { c.textAlign = 'left'; c.fillStyle = '#c4cbe8'; fit(r.tail, 44, x1 - x0, (s) => `700 ${s}px ${READ}`); c.fillText(r.tail, x0, mid + 2); } c.restore();
}

/* ------------------------------------------------------------------ playing one */
const PUSH = 0.24, GROW = 0.24, WIPE = 0.34; // push in on the monitor, let it fill the picture, and wipe back to the lane
export class Show {
  /** el: an element that covers the game. It holds one canvas. */
  constructor(el) { this.el = el; this.cv = document.createElement('canvas'); el.replaceChildren(this.cv); el.hidden = true; this.c = this.cv.getContext('2d'); this.now = null; this.todo = []; this.sharp = 1; }
  get on() { return !!this.now; }
  /** Nothing behind it can be seen, so nobody needs to draw it. */
  get solid() { const n = this.now; return !!n && n.full && !n.out && (!n.calm || n.t > 0.25); }
  /** Call when the window changes. ratio: how sharp. */
  size(w, h, ratio = 1, inset = 0) { this.asked = [w, h, ratio, inset]; const r = Math.min(ratio * this.sharp, 2400 / Math.max(w, h)); this.w = Math.round(w * r); this.h = Math.round(h * r); this.css = [w, h]; this.inset = inset * r; const n = this.now; if (n && (this.cv.width !== this.w || this.cv.height !== this.h)) { this.cv.width = this.w; this.cv.height = this.h; n.S = stage(this.c, this.w, this.h, { inset: this.inset, calm: n.calm, lite: n.S.lite }); n.rect = null; } }
  /** ms since the last picture. A phone that falls behind gets a softer, simpler one next time. */
  pace(ms) { this.slow = (this.slow || 16) * 0.92 + Math.min(120, ms) * 0.08; }
  settle() { const was = this.sharp; if (this.slow > 25) this.sharp = Math.max(0.5, this.sharp * 0.8); else if (this.slow < 17.6) this.sharp = Math.min(1, this.sharp * 1.12); this.slow = 0; if (was !== this.sharp && this.asked) this.size(...this.asked); }
  /** Paint the letters and pins this one needs ahead of time, a little each tick, so it starts without a hitch. */
  ready(D, o = {}) { if (!this.w) return; const S = stage((this.scratch ||= Object.assign(document.createElement('canvas'), { width: 2, height: 2 }).getContext('2d')), this.w, this.h, { inset: this.inset, ...o }); const clips = new Set(); this.todo = gather(() => { const s = SCENES[D.scene]; for (const t of [0.01, s.hero * 0.5, s.hero]) paint(S, { ...D, me: (clip) => clips.add(clip) }, t); }); for (const k of clips) this.todo.push(...(D.warm?.(k) || [])); }
  /**
   * Play D. Resolves when it is gone and the lane is back in view.
   * rect(): where the monitor is on screen right now, [x, y, w, h] in page pixels, or null to simply appear. mini(draw): paint the monitor itself.
   * full(): it covers the picture now. leave(): the stripes are about to wipe it away, so have the lane ready.
   */
  play(D, { rect = null, mini = null, calm = false, sound = null, full = null, leave = null } = {}) {
    if (!this.w || !SCENES[D.scene]) return Promise.resolve(); this.finish(); this.todo.forEach((f) => f()); this.todo = []; if (this.cv.width !== this.w || this.cv.height !== this.h) { this.cv.width = this.w; this.cv.height = this.h; }
    const s = SCENES[D.scene]; return new Promise((ok) => { this.now = { D, S: stage(this.c, this.w, this.h, { inset: this.inset, calm, lite: this.sharp < 0.75 }), t: 0, dur: calm ? Math.min(2, s.dur) : s.dur, hero: s.hero, cues: calm ? cuesOf(D).filter((q) => q[1] === 'slam').map((q) => [0.1, q[1]]) : cuesOf(D), rect: calm ? null : rect, mini, sound, ok, out: 0, full: false, onfull: full, leave, calm }; this.el.hidden = false; this.el.style.visibility = 'hidden'; });
  }
  /** Seen enough. */
  skip() { const n = this.now; if (n && !n.out) { n.t = Math.max(n.t, n.dur); n.cues = []; } }
  /** Gone, right now. */
  finish() { const n = this.now; if (!n) return; this.now = null; this.el.hidden = true; this.el.style.transform = this.el.style.clipPath = this.el.style.opacity = ''; this.settle(); if (!n.full) n.onfull?.(); if (!n.out) n.leave?.(); n.ok(); }
  step(dt) {
    for (let i = 0; i < 2 && this.todo.length; i++) this.todo.shift()(); const n = this.now; if (!n) return; n.t += dt; const { t, S, D, calm } = n, c = this.c; while (n.cues.length && n.cues[0][0] <= t) n.sound?.(n.cues.shift()[1]);
    const lead = n.rect ? PUSH : 0; if (t < lead + GROW) n.mini?.((q, w, h) => { const s = stage(q, w, h, { lite: true, calm }); paint(s, { ...D, me: null }, calm ? n.hero : t); q.setTransform(1, 0, 0, 1, 0, 0); }); if (t < lead) return;
    if (t >= n.dur) { if (!n.out) n.leave?.(); n.out += dt; } if (n.out >= WIPE) return this.finish(); paint(S, D, calm ? n.hero : Math.min(t, n.dur + n.out)); c.setTransform(S.k, 0, 0, S.k, 0, 0); this.el.style.visibility = '';
    if (n.out) this.wipe(S, n.out / WIPE, calm); const g = beat(t, lead, GROW), st = this.el.style; if (g >= 1 || !n.rect) { if (!n.full) { n.full = true; st.transform = st.clipPath = ''; n.onfull?.(); } if (calm) st.opacity = String(Math.min(1, t / 0.2, n.out ? 1 - n.out / WIPE : 1)); return; }
    const [x, y, w] = n.rect() || [0, 0, this.css[0], 0], r = n.rect()?.[3] ?? this.css[1], [W, H] = this.css, u = E.io(g), s0 = w / W, sc = lerp(s0, 1, u), cut = lerp(Math.max(0, (H - r / s0) / 2), 0, u), mx = lerp(x + w / 2 - W / 2, 0, u), my = lerp(y + r / 2 - H / 2, 0, u); st.transform = `translate(${mx}px, ${my}px) scale(${sc})`; st.clipPath = `inset(${cut}px 0px)`;
  }
  /** Stripes sweep across and take the picture with them. */
  wipe(S, u, calm) { if (calm) return; const { c, W, H } = S, lean = H * 0.2126, w = Math.max(90, W * 0.075), x = lerp(-lean - 10, W + lean + w * 4 + 60, E.io(clamp(u)) * 0.6 + u * 0.4); c.save(); c.globalCompositeOperation = 'destination-out'; c.beginPath(); shape([-lean - W, -9], [x + lean - w * 4, -9], [x - w * 4, H + 9], [-lean - W, H + 9])(c); c.fill(); c.globalCompositeOperation = 'source-over'; STRIPES.forEach((col, i) => { const X = x - w * (4 - i); c.fillStyle = col; c.beginPath(); shape([X + lean, -9], [X + lean + w + 1, -9], [X + w + 1, H + 9], [X, H + 9])(c); c.fill(); }); c.restore(); }
}
