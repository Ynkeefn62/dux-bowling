/*
 * tabletop.js: the board, in the two games where bowling is the dice. It covers the lane, shows what a ball did, and takes the decisions.
 *
 *   start(state)      a game begins, or is picked up again
 *   show() / hide()   wipe between the lane and the board
 *   play(events)      act out what just happened, one thing at a time
 *   ask(mine)         whoever is up has something to decide. The answer goes back through app.decide([name, ...numbers])
 *
 * What is allowed is up to trip.js and ville.js; how a map looks is boardart.js; what each game shows and asks is road.js and town.js.
 * Everything you can press on a map is a real button lying on top of the picture, so a keyboard or a screen reader can play too.
 */
import { h, icon, rack } from './dom.js';
import { E, INK, P, READ, SOLID, STRIPES, cut, dab, oval, put } from './toons.js';
import { TEAM, icon as art, pic } from './boardart.js';
import { Road } from './road.js';
import { Town } from './town.js';
import { sheet, menu } from './sheets.js';
import { sound } from './sound.js';
import { says, whose } from './words.js';

const LEAN = 0.2126, WIPE = 0.52; // the slant every stripe here has, and how long a wipe takes

export class Tabletop {
  constructor(app, el) {
    this.app = app; this.el = el; this.cv = h('canvas', { class: 'bt-map', 'aria-hidden': 'true' }); this.c = this.cv.getContext('2d'); this.spots = h('div', { class: 'bt-spots' }); this.bar = h('div', { class: 'bt-bar' }); this.deck = h('div', { class: 'bt-deck' }); this.pop = h('div', { class: 'bt-pop', hidden: true });
    this.tape = h('div', { class: 'bt-tape', hidden: true, 'aria-hidden': 'true' }, STRIPES.map((c) => h('i', { style: `background:${c}` }))); el.replaceChildren(this.cv, this.spots, this.bar, this.pop, this.deck); el.hidden = true; el.after(this.tape); this.clear();
  }
  clear() { this.slip?.(); this.slip = null; this.on = false; this.lane = false; this.edge = null; this.t = this.idle = 0; this.jobs = []; this.bits = []; this.glow = null; this.asking = null; this.waits?.ok(null); this.waits = null; this.offer?.(); this.offer = null; }
  /** Nothing of the lane shows, so nobody needs to draw it. */
  get solid() { return this.on && !this.edge && !this.lane; }
  start(state) {
    this.clear(); const app = this.app; this.seats = app.game.players; this.letters = this.seats.map((p) => (Array.from(p.name)[0] || '?').toUpperCase()); this.v = structuredClone(state.g); this.view = new (state.mode === 'trip' ? Road : Town)(this); this.el.className = `tabletop ${state.mode}`; this.figs = []; this.bugged = {}; this.refused = '';
    const run = app.run; this.seats.forEach((p, k) => app.after(0.05 + k * 0.1, () => { if (app.run === run) { this.figs[k] = app.house.cut.figure(p.look); this.idle = 9; } })); this.seat(); this.note(this.view.how.title, ''); this.size();
  }
  stop() { this.clear(); this.view = null; this.el.hidden = this.tape.hidden = this.pop.hidden = true; this.el.style.clipPath = ''; }
  name(k) { return this.seats[k]?.name || ''; }
  get turn() { return this.app.state.turn; }

  /* ---- fitting it in */
  /** Players along the top and the panel along the bottom on a phone; both down the right-hand side on anything wider. The map gets the rest. */
  size() {
    if (!this.view) return; const { el } = this, was = el.hidden; el.hidden = false; const W = el.clientWidth, H = el.clientHeight, wide = W > 760 && W > H; el.classList.toggle('wide', wide); this.wide = wide; const top = this.bar.getBoundingClientRect(), low = this.deck.getBoundingClientRect(), o = el.getBoundingClientRect(), safe = parseFloat(getComputedStyle(el).paddingTop) || 0;
    const box = wide ? { x: 12, y: safe + 12, w: top.left - o.left - 24, h: H - safe - 24 } : { x: 4, y: top.bottom - o.top + 9, w: W - 8, h: low.top - top.bottom - 14 }; el.hidden = was; if (box.w < 80 || box.h < 80) return; this.box = box; this.W = W; this.H = H; this.k = Math.min(devicePixelRatio || 1, 2, Math.sqrt(4.2e6 / (W * H))); this.cv.width = Math.round(W * this.k); this.cv.height = Math.round(H * this.k); this.view.plan(box, box.w > box.h); this.view.spots?.(); this.idle = 9;
  }
  /** Buttons lying on the map. list: [{ x, y, r, label, on, hot }] in page pixels. */
  lay(list) { this.spots.replaceChildren(...list.map((s) => h('button', { type: 'button', class: 'bt-spot' + (s.hot ? ' hot' : '') + (s.on ? '' : ' flat'), 'aria-label': s.label, 'aria-pressed': s.pressed === undefined ? null : String(s.pressed), style: `left:${s.x - s.r}px;top:${s.y - s.r}px;width:${s.r * 2}px;height:${s.r * 2}px`, onclick: s.on }))); }

  /* ---- who is playing */
  seat() {
    const app = this.app; this.chip = this.seats.map((p, k) => { const total = h('strong'), sub = h('small'), e = h('button', { type: 'button', class: 'bt-p', style: `--c:${TEAM[k]}`, onclick: () => this.view.person(k) }, h('span', { class: 'face' }, h('img', { src: app.face(p.look), alt: '' })), h('span', { class: 'tx' }, h('b', {}, p.name), total, sub)); return { e, total, sub }; });
    this.bar.replaceChildren(h('div', { class: 'bt-who n' + this.seats.length }, this.chip.map((c) => c.e)), app.big ? app.joinCode() : ''); this.tally(true);
  }
  /** Bring the players' numbers up to date. Whoever's changed gives a little hop. */
  tally(quiet) { this.chip.forEach((c, k) => { const t = String(this.view.total(k)), s = this.view.sub(k); if (c.total.textContent !== t) { c.total.textContent = t; if (!quiet) { c.e.classList.remove('bump'); void c.e.offsetWidth; c.e.classList.add('bump'); } } c.sub.textContent = s; c.e.setAttribute('aria-label', `${this.name(k)}: ${t}. ${s}`); c.e.classList.toggle('up', k === this.turn && this.app.state.phase !== 'over'); c.e.classList.toggle('out', !!this.v.out?.[k]); }); }
  /** The middle of a player's place in the list, on the map's canvas. */
  chipAt(k) { const a = this.chip[k].e.getBoundingClientRect(), o = this.el.getBoundingClientRect(); return [a.left - o.left + a.width / 2, a.top - o.top + a.height / 2]; }

  /* ---- the panel */
  /** What is going on, and what can be done about it. acts: buttons made with act(). */
  panel({ art: a, col, title, sub = '', acts = [], extra = null, side = null, goods = true, tell = true }) { const hand = this.lane || !goods ? null : this.view.hand?.(); this.deck.replaceChildren(h('div', { class: 'bt-msg' }, a ? pic(a, 40, col) : null, h('div', {}, h('b', {}, title), sub ? h('span', {}, sub) : null), side, hand || this.app.big ? null : this.menu()), hand || '', extra || '', acts.length ? h('div', { class: 'bt-acts' }, acts) : ''); if (tell && !this.app.big) this.app.tell([title, sub].filter(Boolean).join('. ')); }
  menu() { return h('button', { class: 'ic', type: 'button', 'aria-label': 'Menu', onclick: () => menu(this.app) }, icon('menu')); }
  act(label, on, { main, art: a, no, small } = {}) { return h('button', { type: 'button', class: main ? 'cta' : 'bt' + (small ? ' sm' : ''), disabled: !!no, onclick: () => { sound.tap(); on(); } }, a ? pic(a, 24) : null, label); }
  /** Something happened. While house players are busy there is a button to hurry them up. */
  note(title, sub = '', a) { const app = this.app, bot = app.state && this.seats[app.state.turn]?.bot && !app.big; this.panel({ art: a, title, sub, tell: false, acts: bot ? [h('button', { type: 'button', class: 'pill', 'aria-pressed': String(!!app.prefs.brisk), onclick: (e) => { app.prefs.brisk = !app.prefs.brisk; app.savePrefs(); e.currentTarget.setAttribute('aria-pressed', String(app.prefs.brisk)); } }, 'Hurry the house bowlers')] : [] }); }
  /** A card over the map: a postcard, a flyer, big news. Goes by itself, or with a tap. */
  async card({ art: a, col, title, text, sub, sec = 2.4, kind = '' }) { this.pop.className = 'bt-pop ' + kind; this.pop.replaceChildren(h('button', { type: 'button', class: 'bt-card', onclick: () => { for (const j of this.jobs) if (j.card) j.t = j.len; } }, a ? h('span', { class: 'im' }, pic(a, 88, col)) : null, h('b', {}, title), text ? h('p', {}, text) : null, sub ? h('strong', {}, sub) : null)); this.pop.hidden = false; await this.rest(sec, { card: true }); this.pop.hidden = true; }
  roll(p, set, st, n) { this.pop.className = 'bt-pop roll'; this.pop.replaceChildren(h('div', { class: 'bt-card' }, rack(this.app.game.form, st & set, { down: set & ~st }), h('div', {}, h('b', {}, n ? String(n) : 'Miss'), h('p', {}, this.name(p))))); this.pop.hidden = false; return this.rest(0.95).then(() => { this.pop.hidden = true; }); }

  /* ---- coming and going */
  /** lane: just the panel, with the lane still in view above it. cut: no wipe. */
  show({ cut: now, lane = false } = {}) { const was = this.on && !this.lane; this.lane = lane; this.el.classList.toggle('over', lane); if (lane) { this.on = true; this.edge = null; this.tape.hidden = true; this.el.style.clipPath = ''; this.el.hidden = false; return Promise.resolve(); } if (was && !this.edge) return Promise.resolve(); return this.slide(true, now || (this.on && !was)); }
  hide({ cut: now } = {}) { if (this.view) this.view.ahead = null; if (!this.on) return Promise.resolve(); if (this.lane) { this.lane = this.on = false; this.el.hidden = true; this.el.classList.remove('over'); return Promise.resolve(); } return this.slide(false, now); }
  slide(on, now) { this.edge?.ok(); this.edge = null; this.on = on; this.el.hidden = false; this.el.style.clipPath = ''; this.idle = 9; if (now || this.app.alley.calm) { this.tape.hidden = true; if (!on) this.el.hidden = true; return Promise.resolve(); } sound.fx('whoosh'); return new Promise((ok) => { this.edge = { t: 0, on, ok }; this.wipe(0); this.tape.hidden = false; }); }
  wipe(u) { const { W, H, edge } = this, lean = H * LEAN, w = Math.max(44, W * 0.09), x = -lean / 2 + (W + lean + w * 4) * (E.io(u) * 0.6 + u * 0.4), m = x - w * 2, a = m + lean / 2, b = m - lean / 2; this.tape.style.setProperty('--w', w + 'px'); this.tape.style.transform = `translateX(${x - w * 4}px)`; this.el.style.clipPath = edge.on ? `polygon(-1px -1px,${a}px -1px,${b}px ${H + 1}px,-1px ${H + 1}px)` : `polygon(${a}px -1px,${W + 1}px -1px,${W + 1}px ${H + 1}px,${b}px ${H + 1}px)`; }

  /* ---- time */
  /** Run fn(0..1) over some seconds. Everything here waits on this clock, so hurrying it hurries everything. */
  tween(len, fn, o = {}) { return new Promise((ok) => this.jobs.push({ t: 0, len, fn, ok, ...o })); }
  rest(sec, o) { return this.tween(sec, null, o); }
  get hurry() { const a = this.app; return (a.game?.log.length || 0) - a.done > 2 ? 4 : a.fast ? 3 : a.prefs.brisk && this.seats[a.state?.turn]?.bot ? 2.6 : 1; }
  step(dt) {
    if (!this.on && !this.edge) return; this.t += dt; const q = dt * this.hurry; for (const j of [...this.jobs]) { j.t += q; const u = Math.min(1, j.t / j.len); j.fn?.(u); if (u >= 1) { this.jobs.splice(this.jobs.indexOf(j), 1); j.ok(); } } for (const b of [...this.bits]) if ((b.t += q) >= b.len) this.bits.splice(this.bits.indexOf(b), 1);
    if (this.edge) { this.edge.t += dt; const u = this.edge.t / WIPE; if (u >= 1) { const { on, ok } = this.edge; this.edge = null; this.tape.hidden = true; this.el.style.clipPath = ''; if (!on) this.el.hidden = true; ok(); } else this.wipe(u); }
    if (this.lane || !this.box) return; this.idle += dt; if (!this.jobs.length && !this.bits.length && this.idle < (this.glow ? 0.045 : 0.11)) return; this.idle = 0; this.draw(); // nothing moving: a few pictures a second is plenty
  }
  draw() { const { c, k } = this; c.setTransform(k, 0, 0, k, 0, 0); c.globalAlpha = 1; this.view.draw(c, k, this.t); for (const b of this.bits) b.draw(c, Math.min(1, b.t / b.len)); }

  /* ---- things that move */
  /** Words that drift up and fade. */
  float(text, x, y, col = P.cream) { const s = this.wide ? 34 : 25; this.bits.push({ t: 0, len: 1.35, draw: (c, u) => { c.globalAlpha = Math.min(1, u * 8, (1 - u) * 3); c.font = `${s}px ${SOLID}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = s * 0.3; c.strokeStyle = INK; const Y = y - E.out(u) * s * 1.7, half = c.measureText(text).width / 2 + s * 0.3, b = this.box, X = Math.max(b.x + half, Math.min(b.x + b.w - half, x)); c.strokeText(text, X, Y); c.fillStyle = col; c.fillText(text, X, Y); c.globalAlpha = 1; } }); }
  /** Little pictures flying from one spot to another. Resolves when the last one lands. */
  fly(name, [x0, y0], [x1, y1], n = 1) { const s = this.wide ? 34 : 27, len = 0.5, gap = 0.06; sound.fx('pop'); for (let i = 0; i < n; i++) this.bits.push({ t: -i * gap, len, draw: (c, u) => { if (u < 0) return; const v = E.io(u), bow = Math.sin(v * Math.PI) * (40 + i * 7) * (i % 2 ? 1 : -1); art(c, name, x0 + (x1 - x0) * v + bow * 0.5, y0 + (y1 - y0) * v - Math.sin(v * Math.PI) * 34, s * (0.7 + 0.3 * Math.sin(v * Math.PI))); } }); return this.rest(len + gap * n); }
  /** A player's stand-up, feet at x, y. */
  figure(c, k, p, x, y, tall, lift = 0) { const f = this.figs[p]; put(c, x, y, {}, () => { dab(c, 'rgba(18,23,46,.28)', oval(0, 2, tall * 0.27, tall * 0.09)); cut(c, TEAM[p], tall * 0.045, oval(0, 0, tall * 0.22, tall * 0.075)); if (f) { const w = (tall * f.width) / f.height; c.imageSmoothingQuality = 'high'; c.drawImage(f, -w / 2, -tall * 0.985 - lift, w, tall); } else { cut(c, TEAM[p], tall * 0.05, oval(0, -tall * 0.42, tall * 0.2, tall * 0.34)); c.font = `800 ${tall * 0.3}px ${READ}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = INK; c.fillText(this.letters[p], 0, -tall * 0.4); } }); }

  /* ------------------------------------------------------------------ what happened */
  /** Act out a list of events from the rules, then make sure the board agrees with them. */
  async play(events) { this.glow = null; this.lay([]); for (const e of events) { const f = this.view[e.k]; if (f) await f.call(this.view, e); this.tally(); } this.v = structuredClone(this.app.state.g); this.tally(); this.view.spots?.(); this.idle = 9; }

  /* ------------------------------------------------------------------ whose move is it */
  ask(mine) {
    const app = this.app, s = app.state, p = s.turn, who = this.seats[p]; this.tally(); if (!mine) return this.watch(); if (who.bot) return this.think(who); if (!this.asking) sound.tap(); const f = this.view[s.need + '$'];
    if (s.need === 'zero') return this.panel({ art: 'frame', title: this.name(p) === 'You' ? 'Nothing fell' : `${this.name(p)}, nothing fell`, sub: 'Bowl at the same pins again, or take a random number from 1 to 6.', acts: [this.act('Take a number', () => app.decide(['luck'])), this.act('Bowl again', () => app.decide(['again']), { main: true })] });
    f.call(this.view, p);
  }
  /** Somebody else is deciding. */
  watch() { const app = this.app, who = app.player(), gone = app.table.away(who); this.panel({ title: gone ? `${whose(who.name)} phone dropped off` : app.state.need === 'zero' ? `${who.name} missed. Bowl again, or take a number?` : `${says(who.name, 'is')} deciding`, tell: gone, acts: gone && app.table.captain ? [this.act(`Play for ${who.name}`, () => { app.table.stand.add(who.id); app.turn(); })] : [] }); }
  /** A house player makes up its mind. */
  think(who) { const app = this.app, s = app.state, run = app.run; this.rest(s.need === 'zero' ? 0.5 : 0.6).then(async () => { const act = await this.view.think(who.bot); if (app.run === run && app.state === s && app.phase === 'act' && act) app.decide(act); }); }

  /** A panel for making up your mind: building, selling, trading. It goes when the decision is made, wherever that happens. */
  sheet(o) { this.slip?.(); const s = sheet(this.app, { ...o, onclose: () => { if (this.slip === s.shut) this.slip = null; } }); this.slip = s.shut; return s; }

  /* ------------------------------------------------------------------ swapping things with each other */
  /** Put a swap to whoever plays seat q. Resolves true, false, or null if nobody answered. */
  async propose(q, act) {
    const app = this.app, seat = this.seats[q]; if (app.table.mine(seat)) return this.consider(app.state.turn, q, act); if (app.table.away(seat)) return false; app.table.live({ t: 'offer', i: app.done, q, do: act });
    return new Promise((ok) => { const w = (this.waits = { i: app.done, q, ok: (v) => { if (this.waits === w) this.waits = null; ok(v); } }); app.after(app.player().bot ? 20 : 45, () => w.ok(null)); }); // nobody should be held up for long by a house bowler's bright idea
  }
  /** Is it a deal? Asks whoever is holding this device. */
  consider(from, q, act) { const app = this.app; return new Promise((ok) => { let said = false; const end = (v) => { said = true; s.shut(); ok(v); }, s = sheet(app, { title: this.name(q) === 'You' ? 'Is it a deal?' : `${this.name(q)}, is it a deal?`, body: [h('p', { class: 'lead' }, `${says(this.name(from), 'is')} offering a swap.`), this.view.terms(act, from, q)], foot: [h('button', { class: 'bt', type: 'button', onclick: () => end(false) }, 'No thanks'), h('button', { class: 'cta', type: 'button', onclick: () => end(true) }, 'Deal')], onclose: () => { this.offer = null; if (!said) ok(false); } }); this.offer = s.shut; sound.fx('pop'); }); }
  /** Offers and answers from other phones. */
  heard(m, dev) {
    const app = this.app; if (m.t === 'answer') { const w = this.waits; if (w && m.i === w.i && this.seats[w.q]?.dev === dev) w.ok(!!m.ok); return; }
    const s = app.state, q = m.q; if (m.t !== 'offer' || s?.phase !== 'act' || m.i !== app.done || !Number.isInteger(q) || !Array.isArray(m.do)) return; const up = app.player(), to = this.seats[q]; if (!to || to.bot || !app.table.mine(to) || !(up.dev === dev || (up.bot && dev === app.table.boss)) || !this.view.valid(m.do, q)) return; this.offer?.(); const i = m.i; this.consider(s.turn, q, m.do).then((ok) => app.table.live({ t: 'answer', i, ok }));
  }
  /** Somebody decided, so whatever was being offered is off the table. */
  settle() { this.slip?.(); this.asking = null; this.glow = null; this.offer?.(); this.offer = null; const w = this.waits; this.waits = null; w?.ok(null); }

  /** Look at the board while the lane waits. */
  peek() {
    const app = this.app, s = app.state, over = this.lane; if (!['aim', 'act'].includes(app.phase) || this.solid) return; this.v = structuredClone(s.g); this.view.ahead = this.view.steps?.() || null; this.lane = this.on = false; this.view.spots?.(); this.tally(true); this.show();
    this.panel({ title: this.view.goal() || this.view.how.title, sub: this.view.hint?.() || '', acts: [this.act('Back to the lane', () => { this.view.ahead = null; if (!over) return this.hide(); this.show({ lane: true }); this.ask(app.table.mine(app.player())); }, { main: true })] });
  }
}
