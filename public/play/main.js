/*
 * main.js: Dux Lanes, the game at duxbowling.com/play and the big screen at /tv.
 *
 *   forms.js rules.js sim.js throws.js rewards.js   what bowling is: plain numbers, tested in scripts/play
 *   alley.js people.js theme.js                     what you see
 *   show.js scenes.js toons.js                      the cartoon on the screen over the lane, after each ball
 *   tabletop.js road.js town.js boardart.js         the two board games, where bowling is the dice (rules: trip.js ville.js luck.js)
 *   controls.js sound.js                            what you do and hear
 *   table.js net.js house.js                        who else is here
 *   sheets.js share.js dom.js ads.js                panels, sharing a score, sponsor spots
 *
 * Every device at a lane keeps the same list of balls (table.js) and works out the rest from it. This file plays that list back, one
 * ball at a time: line up, walk, roll, pins, up to the lane's screen, reset, next bowler.
 */
import './compat.js';
import { Alley, LANES } from './alley.js';
import { Bowler, Sticker } from './people.js';
import { THEMES, lettering } from './theme.js';
import { FORMS, FORM_KEYS, count, leafName } from './forms.js';
import { MODES, MODE_KEYS, ball, ballNow, board, boarded, fits, framed, money, move, newGame, pick, scoreOf, stop } from './rules.js';
import { Show, cue, headline, isBig, lasts } from './show.js';
import { Tabletop } from './tabletop.js';
import { leadIn } from './sim.js';
import { simulate, warm } from './simulate.js';
import { SCREENS, Table, cleanGame } from './table.js';
import { DEV, nudge, readCode } from './net.js';
import { CHEERS, House, NICKS, screenRows } from './house.js';
import { HOUSE, SKILLS, botThrow } from './bots.js';
import { ballById, has as owns, levelOf, mend, opened, review } from './rewards.js';
import { Controls, WAYS, canSwing } from './controls.js';
import { sane } from './throws.js';
import { count as tally, loadAds, send as sendAds } from './ads.js';
import { buzz, sound } from './sound.js';
import { h, icon, keep, place, rack } from './dom.js';
import { and, says, some, whose } from './words.js';
import { pic } from './boardart.js';
import * as S from './sheets.js';
import { readPreset } from './scorecode.js';
import { STARTERS, normalizeRecipe, starterRecipe } from '../avatar/registry.js';

const FACTS = { tenpin: 'Big ball, two tries a frame', duckpin: 'Short pins, small ball, three tries', rbduck: 'A rubber ring makes the pins bounce', candlepin: 'Fallen pins stay where they land', fivepin: 'Five pins, worth 2 to 5 points', ninepin: 'Nine pins in a diamond, every pin counts', texas9: 'Leave only the red king for 12' };
const any = (a) => a[(Math.random() * a.length) | 0], first = (s) => (s || '').trim().split(/\s+/)[0];

export class App {
  constructor(root, { screen = 'play', me = null, lane = '', game = '' } = {}) {
    this.root = root; this.big = screen === 'tv'; this.me = me; this.want = readCode(lane); this.dev = DEV; this.sheets = new Set(); this.jobs = []; this.phase = 'home'; this.done = 0; this.wood = []; this.swings = 0; this.toasts = 0; this.stopFns = [];
    const p = keep.get('dux-play', {}) || {}; this.prefs = { form: FORMS[p.form] ? p.form : 'duckpin', mode: MODES[p.mode] ? p.mode : 'standard', frames: p.frames === 5 ? 5 : 10, holes: p.holes === 18 ? 18 : 9, tap: [7, 8, 9].includes(p.tap) ? p.tap : 9, turns: [0, 15, 25].includes(p.turns) ? p.turns : 15, goal: p.goal === 7 ? 7 : 10, brisk: !!p.brisk, knows: p.knows && typeof p.knows === 'object' ? p.knows : {}, bumpers: !!p.bumpers, control: WAYS[p.control] ? p.control : 'swipe', guide: p.guide !== false, sound: p.sound !== false, light: THEMES[p.light] ? p.light : 'classic', ball: p.ball || 'comet', name: typeof p.name === 'string' ? p.name.slice(0, 16) : '', nick: Number.isInteger(p.nick) ? p.nick : (Math.random() * NICKS.length) | 0, look: p.look && typeof p.look === 'object' ? p.look : null, uid: typeof p.uid === 'string' ? p.uid : Math.random().toString(36).slice(2, 12), strong: +p.strong || 520, flip: !!p.flip, pad: p.pad, seen: p.seen !== false, screen: SCREENS.includes(p.screen) ? p.screen : 'all', shows: +p.shows || 0 };
    Object.assign(this.prefs, readPreset(game)); // a shared score's "Beat it" button asks for the same game
    if (this.prefs.control === 'swing' && !canSwing()) this.prefs.control = 'swipe'; this.uid = this.prefs.uid; this.stats = mend(keep.get('dux-play-stats')); if (me?.play) this.stats = mend(me.play); if (!owns(this.stats, ballById(this.prefs.ball))) this.prefs.ball = 'comet';
    sound.set(this.prefs.sound && !this.big);
    this.table = new Table(this.big ? 'tv' : 'play', { setup: () => this.changed(), start: () => this.begin(), entry: () => this.entry(), redo: () => { if (this.run) this.begin(true); }, live: (m, f) => this.heard(m, f), people: () => { this.onPeople?.(); this.changed(true); }, state: (s) => this.linked(s), kicked: () => { this.mark(); this.home(); this.say('You were taken off that lane'); }, come: (code) => { this.table.open(code, false); this.lobby(); } });
    if (!this.big) { this.table.setup = { ...this.table.setup, form: this.prefs.form, mode: this.prefs.mode, frames: this.prefs.frames, holes: this.prefs.holes, tap: this.prefs.tap, turns: this.prefs.turns, goal: this.prefs.goal, bumpers: this.prefs.bumpers, screen: this.prefs.screen }; this.table.seats = [this.mySeat()].map((s) => ({ ...s, dev: DEV })); }
  }
  savePrefs() { keep.set('dux-play', this.prefs); }
  draft() { return keep.get('dux-bowler-draft')?.recipe || null; }
  /** You, as the lane knows you: your saved bowler if you have one. */
  mySeat() { const b = ballById(this.prefs.ball), look = this.prefs.look || this.me?.bowlers?.find((x) => x.main)?.recipe || this.me?.bowlers?.[0]?.recipe || this.draft() || (this.prefs.look = starterRecipe(any(Object.keys(STARTERS)))); return { id: this.uid, dev: DEV, name: this.prefs.name || first(this.me?.first) || 'You', look, ball: { ...b }, nick: this.prefs.nick }; }
  sitMe() { if (this.table.seats.some((s) => s.id === this.uid) || !this.table.captain) this.table.sit(this.mySeat()); }

  /* ------------------------------------------------------------------ opening the doors */
  async start() {
    const q = (c) => this.root.querySelector(c); this.root.classList.add('dux'); this.root.classList.toggle('tv', this.big);
    this.root.replaceChildren(h('canvas', { class: 'view', 'aria-hidden': 'true' }), h('div', { class: 'stage', 'aria-hidden': 'true' }), h('div', { class: 'padview', hidden: true }), h('div', { class: 'hud', hidden: true }, h('div', { class: 'top' }), h('div', { class: 'status' })), h('div', { class: 'ctl', hidden: true }), h('div', { class: 'tabletop', hidden: true }), h('div', { class: 'shout', 'aria-hidden': 'true' }), h('div', { class: 'show', 'aria-hidden': 'true', hidden: true }), h('div', { class: 'home', hidden: true }), h('div', { class: 'lobby', hidden: true }), h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' }), h('div', { class: 'sr', 'aria-live': 'assertive' }), h('div', { class: 'load' }, h('b', {}, 'DUX'), h('span', {}, 'Turning on the lights')));
    this.el = Object.fromEntries(['view', 'stage', 'padview', 'hud', 'top', 'status', 'shout', 'ctl', 'tabletop', 'show', 'home', 'lobby', 'toasts', 'sr', 'load'].map((c) => [c, q('.' + c)]));
    this.ads = await Promise.all([loadAds(), lettering()]).then((r) => r[0]); if (this.dead) return;
    const wide = Math.min(innerWidth, innerHeight) > 700; try { this.alley = new Alley(this.el.view, { mine: 5, theme: this.prefs.light, big: this.big || wide, ads: this.ads, pixelRatio: wide ? Math.min(devicePixelRatio, 1.75) : Math.min(devicePixelRatio, 2), preserve: !!globalThis.duxManual }); } catch (e) { console.error(e); this.el.load.replaceChildren(h('b', {}, 'DUX'), h('span', {}, "This browser can't draw the alley. Try a newer Chrome, Safari or Edge.")); return; }
    this.alley.calm = matchMedia('(prefers-reduced-motion: reduce)').matches; this.bowler = new Bowler(this.alley, { quality: wide ? 0.75 : 0.55 }); this.show = new Show(this.el.show); this.sticker = new Sticker(this.alley, this.bowler); this.el.show.append(h('span', { class: 'hint' }, 'Tap to skip')); this.bt = new Tabletop(this, this.el.tabletop); this.house = new House(this.alley); this.house.onWho = () => { const w = this.el.home.querySelector('.who'); if (w) w.textContent = this.crowdLine(); }; this.house.ours = (dev) => !!this.table.code && !!this.table.here[dev]; this.house.met = (dev) => this.table.met.has(dev); this.house.onLane = (n) => { this.moveTo(n); if (this.table.captain) this.table.change({ lane: n, house: this.house.no }); }; this.alley.lane.setForm(this.table.setup.form); this.alley.lane.rack(FORMS[this.table.setup.form].all);
    if (!this.big) this.controls = new Controls(this.el.stage, this.el.ctl, this.prefs, { aim: (a) => this.aiming(a), wind: () => { this.bowler.wind(); this.table.live({ t: 'wind' }); }, back: (why) => this.balk(why), bowl: (t, how) => this.bowl(t, how) });
    const on = (t, k, f, o) => { t.addEventListener(k, f, o); this.stopFns.push(() => t.removeEventListener(k, f, o)); }; on(window, 'resize', () => this.fit()); on(document, 'visibilitychange', () => { if (document.hidden) { sendAds(); this.save(); } else { this.last = 0; nudge(); if (this.phase !== 'home' || this.big) this.awake(true); if (this.table.game && this.table.game.log.length > this.done + 1) this.begin(true); } }); on(window, 'pagehide', () => { sendAds(); this.table.bye(); }); on(this.el.stage, 'pointerdown', (e) => { this.touch = [e.clientX, e.clientY, e.timeStamp]; }); on(this.el.stage, 'click', (e) => { const [x, y, t] = this.touch || [0, 0, 0]; if (Math.hypot(e.clientX - x, e.clientY - y) < 9 && e.timeStamp - t < 420) this.poke(e); }); on(this.el.show, 'click', () => this.skip()); on(window, 'keydown', (e) => { if (this.show.on && !this.sheets.size && [' ', 'Enter', 'Escape'].includes(e.key)) { e.preventDefault(); this.skip(); } }); for (const k of ['pointerdown', 'pointerup', 'keydown']) on(window, k, () => sound.wake(), { passive: true });
    warm(); this.fit(); this.alley.look('house', { cut: true }); this.alley.step(0.01); this.alley.draw(); this.el.load.classList.add('gone'); this.after(0.6, () => this.el.load.remove(), true);
    for (const s of ['mask', 'wall']) for (const a of this.ads[s]) tally(a, 'view');
    if (this.big) { this.awake(true); this.openLane(this.want || undefined).then((ok) => { if (!ok) this.say("This TV can't connect right now. Reload to try again."); }); this.lobby(); } else { this.home(); if (this.want) this.joinLane(this.want); }
    this.after(0.2, () => this.house.fill(), true); this.openHouse(); this.adopt(); if (!globalThis.duxManual) this.frame();
  }
  frame() { const go = (now) => { if (this.dead) return; this.raf = requestAnimationFrame(go); const ms = this.last ? now - this.last : 16; this.last = now; this.tick(Math.min(0.05, ms / 1000)); if (!this.pad) (this.show.on ? this.show : this.alley).pace(ms); }; this.raf = requestAnimationFrame(go); }
  /** Move everything along by dt seconds, and draw. All waiting in the game is counted here, so nothing drifts when a phone is slow. */
  tick(dt) { const d = dt * (this.fast ? 3 : 1), hid = !!this.show?.solid || !!this.bt?.solid; // while a cartoon or the board covers it, the lane gets on with things twice as fast
    for (const j of [...this.jobs]) { const at = this.jobs.indexOf(j); if (at >= 0 && (j.t -= d) <= 0) { this.jobs.splice(at, 1); j.fn(); } } this.bowler.step(d); this.alley.step(hid ? d * 2 : d); if (!this.pad) { this.house.cut.wait = this.phase === 'roll' || !!this.controls?.pts || !!this.controls?.held; this.house.step(dt); this.show.step(dt); if (!this.show.solid && !this.bt.solid) this.alley.draw(); } this.bt.step(this.show.solid ? 0 : dt); }
  /** Phones and TVs shouldn't doze off in the middle of a game. */
  async awake(on) { try { if (on && !this.lock && !document.hidden) { this.lock = await navigator.wakeLock?.request('screen'); this.lock?.addEventListener('release', () => { this.lock = null; }); } else if (!on) { this.lock?.release(); this.lock = null; } } catch {} }
  after(sec, fn, stay) { const j = { t: sec, fn, stay }; this.jobs.push(j); return j; }
  pause(sec) { return new Promise((ok) => this.after(sec, ok)); }
  dispose() { this.dead = true; cancelAnimationFrame(this.raf); this.save(); sendAds(); this.stopFns.forEach((f) => f()); for (const f of [...this.sheets]) f(); this.controls?.dispose(); this.show?.finish(); this.table.close(); this.house?.dispose(); this.bowler?.dispose(); this.alley?.dispose(); this.root.replaceChildren(); }

  /* ---- fitting the picture around the panels */
  fit() { const a = this.alley; if (!a) return; const w = this.root.clientWidth, H = this.root.clientHeight, side = w > 760 && w > H * 0.95; this.root.classList.toggle('side', side); let c = {}; if (this.phase === 'home' && !this.el.home.hidden) c = side ? { left: this.el.home.offsetWidth } : { bottom: Math.min(H * 0.62, this.el.home.offsetHeight) }; else if (!this.big && this.phase !== 'home') c = side ? { top: 60 } : { top: 70, bottom: 120 }; else if (this.big) c = this.el.lobby.hidden ? { top: H * 0.1 } : { left: this.el.lobby.offsetWidth }; if (!a.size || a.size[0] !== w || a.size[1] !== H) { a.setSize(w, H, c); this.show?.size(w, H, Math.min(devicePixelRatio, this.big || Math.min(w, H) > 700 ? 1.5 : 2), parseFloat(getComputedStyle(this.el.show).paddingBottom) || 0); if (this.game && boarded(this.game.mode)) this.bt.size(); } else a.cover(c); }
  layout() { const was = this.pad; this.pad = !this.big && this.table.tv && this.prefs.pad !== false; if (was !== this.pad) { this.root.classList.toggle('pad', this.pad); this.el.padview.hidden = !this.pad; if (!this.pad) this.last = 0; } this.fit(); this.hud(); }
  say(text, sec = 2.6) { const t = h('div', { class: 'toast' }, text); this.el.toasts.append(t); while (this.el.toasts.children.length > 2) this.el.toasts.firstChild.remove(); setTimeout(() => t.remove(), sec * 1000); }
  tell(text) { this.el.sr.textContent = ''; this.el.sr.textContent = text; }
  face(look) { return this.house.cut.face(look); }
  mute() { this.prefs.sound = !this.prefs.sound; sound.wake(); sound.set(this.prefs.sound); this.savePrefs(); if (this.phase === 'home') this.home(); }
  lights() { this.alley.setTheme(this.prefs.light); }

  /* ------------------------------------------------------------------ the front desk: what to play, and with whom */
  home() {
    this.run = null; this.jobs = this.jobs.filter((j) => j.stay); this.fast = false; this.show?.finish(); this.bt?.stop(); this.controls?.stop(); this.phase = 'home'; this.state = null; this.game = null; this.over?.shut?.(); this.over = null; sound.hush(); if (!this.big) this.awake(false);
    if (this.table.captain && this.table.game) { this.table.end(); } if (this.big) return this.lobby(); this.el.hud.hidden = true; this.el.home.hidden = false; this.bowler.hide(); this.alley.setGuide(null); this.front(); const L = this.alley.lane; L.setForm(this.table.setup.form); L.rack(L.f.all); this.alley.look('house', { k: 1.6 }); this.alley.setScreen(this.alley.mine, { idle: true }); this.layout(); this.presence();
  }
  front() {
    const t = this.table, s = t.setup, cap = t.captain, P = this.prefs, el = this.el.home, was = el.querySelector('.forms')?.scrollLeft, L = levelOf(this.stats.points), set = (patch) => { Object.assign(P, patch); this.savePrefs(); t.change(patch); }, saved = !t.code && cleanGame(keep.get('dux-play-game'));
    const forms = h('div', { class: 'forms', role: 'radiogroup', 'aria-label': 'Kind of bowling' }, FORM_KEYS.map((k) => h('button', { type: 'button', class: 'fm', role: 'radio', 'aria-checked': String(k === s.form), disabled: !cap && k !== s.form, onclick: () => { sound.tap(); set({ form: k }); this.show(k); } }, rack(k, FORMS[k].all), h('b', {}, FORMS[k].short))));
    const modes = h('div', { class: 'modes', role: 'radiogroup', 'aria-label': 'Game' }, MODE_KEYS.filter((k) => fits(s.form, k)).map((k) => h('button', { type: 'button', class: 'md', role: 'radio', 'aria-checked': String(k === s.mode), disabled: !cap && k !== s.mode, onclick: () => { sound.tap(); set({ mode: k }); } }, h('b', {}, MODES[k].name))));
    const M = MODES[s.mode], frames = [['frames', 10, s.form === 'ninepin' ? '30 throws' : '10 frames'], ['frames', 5, s.form === 'ninepin' ? '10 throws' : '5 frames']], opts = { standard: frames, golf: [['holes', 9, '9 holes'], ['holes', 18, '18 holes']], notap: [['tap', 9, '9 pins'], ['tap', 8, '8 pins'], ['tap', 7, '7 pins'], ...frames], trip: [['turns', 15, '15 turns'], ['turns', 25, '25 turns'], ['turns', 0, 'Last one driving']], ville: [['goal', 10, 'First to 10'], ['goal', 7, 'Quick, to 7']] }[s.mode] || [], solo = M.solo, seats = solo ? t.seats.slice(0, 1) : t.seats, extra = seats.slice(M.max || 9), short = this.short(seats.length);
    el.replaceChildren(h('div', { class: 'bar' }, h('a', { class: 'ic', href: '/', 'aria-label': 'Back to Dux Bowling' }, icon('back')), h('span', { class: 'mark' }, 'DUX LANES'), h('span', { class: 'sp' }), h('button', { class: 'ic', type: 'button', 'aria-label': P.sound ? 'Turn sound off' : 'Turn sound on', onclick: () => this.mute() }, icon(P.sound ? 'sound' : 'mute')), h('button', { class: 'ic', type: 'button', 'aria-label': 'Put it on the TV', onclick: () => S.tv(this) }, icon('tv')), h('button', { class: 'lv', type: 'button', 'aria-label': `Your locker. Level ${L.level}`, onclick: () => S.locker(this) }, icon('trophy', 18), String(L.level))),
      h('div', { class: 'scroll' }, saved ? h('div', { class: 'resume' }, h('span', {}, h('b', {}, 'Your last game is still set up'), h('small', {}, `${FORMS[saved.form].name}, ${MODES[saved.mode].name}`)), h('button', { class: 'bt', type: 'button', onclick: () => this.resume(saved) }, 'Pick it up')) : null,
        !cap ? h('p', { class: 'lead' }, `You're on lane ${t.code}. Whoever opened it picks the game.`) : null, h('h1', {}, 'What are we bowling?'), forms, h('p', { class: 'fact' }, FACTS[s.form]), h('h2', {}, 'Which game?'), modes, h('p', { class: 'fact' }, s.mode === 'notap' ? `Knock down ${s.tap} or more and it counts as all ten.` : M.line, cap ? [...new Set(opts.map((o) => o[0]))].map((key) => h('span', { class: 'opts' }, opts.filter((o) => o[0] === key).map(([k, v, name]) => h('button', { type: 'button', class: 'pill', 'aria-pressed': String(s[k] === v), onclick: () => set({ [k]: v }) }, name)))) : null),
        h('h2', {}, "Who's bowling?"), h('div', { class: 'seats' }, seats.map((x) => { const mine = x.dev === DEV && !x.bot; return h('button', { type: 'button', class: 'seat', 'aria-label': `${x.name}${x.bot ? ', house bowler' : ''}. ${mine ? 'Change' : 'Details'}`, onclick: () => (x.bot || !mine ? this.seatInfo(x) : S.editSeat(this, x)) }, h('span', { class: 'face' + (t.away(x) ? ' off' : '') }, h('img', { src: this.face(x.look), alt: '' })), h('small', {}, x.name)); }), solo ? null : h('button', { type: 'button', class: 'seat add', onclick: () => S.addBowler(this) }, h('span', { class: 'face' }, icon('plus', 24)), h('small', {}, 'Add'))), extra.length ? h('p', { class: 'fact' }, `${M.name} seats ${['', '', 'two', 'three', 'four'][M.max]}. ${and(extra.map((x) => x.name))} ${extra.length > 1 ? 'sit' : 'sits'} this one out.`) : null),
      h('div', { class: 'go' }, h('button', { class: 'ic edge', type: 'button', 'aria-label': `How to bowl: ${WAYS[P.control].name}`, onclick: () => S.controls(this) }, icon(WAYS[P.control].icon)), cap ? h('button', { class: 'cta' + (short ? ' long' : ''), type: 'button', onclick: () => this.go() }, short ? `Bowl with ${short > 1 ? 'house bowlers' : 'a house bowler'}` : 'Bowl') : h('p', { class: 'aside-note mid' }, 'Waiting for the game to start')),
      h('p', { class: 'crowd' }, h('span', { class: 'who' }, this.crowdLine()), h('a', { href: '/advertise' }, 'Advertise here')));
    const now = el.querySelector('.forms'); if (was !== undefined) now.scrollLeft = was; else now.querySelector('[aria-checked=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }
  crowdLine() { const H = this.house, live = [...H.taken()].filter(([i, dev]) => dev !== DEV && i !== this.alley.mine && H.lanes[i] && !H.lanes[i].bot).length; return `Lane ${this.alley.mine + 1} of ${LANES}, ${live ? `with real bowlers on ${some(live, 'other')}` : 'among house bowlers'}.`; }
  seatInfo(x) { const s = S.sheet(this, { title: x.name, body: h('p', { class: 'lead' }, x.bot ? `House bowler. ${SKILLS[x.bot].name}.` : 'Bowling on their own phone.'), foot: this.table.captain ? h('button', { class: 'bt', type: 'button', onclick: () => { s.shut(); this.table.leave(x.id); } }, 'Take off the lane') : null }); }
  /** Swing the camera down to the pins you just picked. */
  show(form) { const L = this.alley.lane; L.setForm(form); L.rack(L.f.all); this.alley.look('pins', { k: 2.2 }); if (this.peek) this.peek.t = 1e9; this.peek = this.after(2.6, () => { if (this.phase === 'home' && !this.big) this.alley.look('house', { k: 1.3 }); }); }
  /** A house bowler, with a look nobody else at the table has: on a board, two of the same would be hard to tell apart. */
  addBot(skill) { const same = (r) => JSON.stringify(normalizeRecipe(r)), worn = this.table.seats.map((s) => same(s.look)), looks = Object.keys(STARTERS).map(starterRecipe).filter((r) => !worn.includes(same(r))), used = this.table.seats.map((s) => s.name), name = any(HOUSE.filter((n) => !used.includes(n))), own = ['harbor', 'clover', 'cream', 'comet'].filter((b) => b !== this.prefs.ball); this.table.sit({ name, bot: skill, look: any(looks), ball: ballById(any(own)), nick: (Math.random() * NICKS.length) | 0 }); }
  /** How many house bowlers this game needs before it can start. A board game is more fun with three. */
  short(n) { const m = MODES[this.table.setup.mode]; return (m.min || 1) > n ? (m.board ? 3 : m.min) - n : 0; }
  go() { sound.wake(); sound.tap(); for (let n = this.short(this.table.seats.length); n > 0; n--) this.addBot('good'); this.table.start(); }
  /** Keep this device in the same house, on the same lane number, as the rest of its table. */
  align() { const t = this.table, s = t.setup, H = this.house; if (!H || !this.alley || (t.code && !t.known && !this.big)) return; const lead = t.captain && !this.big, role = lead && this.prefs.seen ? 'captain' : 'view'; if (H.role && role !== H.role) return this.openHouse(H.no || 1); if (lead && t.code && H.lane >= 0 && (H.lane !== s.lane || H.no !== s.house)) return t.change({ lane: H.lane, house: H.no }); if (t.code && !lead && s.lane >= 0) { if (s.house && s.house !== H.no) this.openHouse(s.house); this.moveTo(s.lane); } if (H.ch) H.real(H.seen || {}); }
  /** A TV left on its own in the middle of a game goes back to showing its code. */
  idle() { if (this.big && this.table.game && !this.table.company) this.left ||= this.after(90, () => { this.left = null; this.table.game = null; this.table.known = false; this.home(); }, true); else if (this.left) { this.jobs = this.jobs.filter((j) => j !== this.left); this.left = null; } }
  changed() { this.idle(); this.align(); if (this.phase === 'home') { const L = this.alley?.lane; if (L && L.form !== this.table.setup.form) { L.setForm(this.table.setup.form); L.rack(L.f.all); } if (this.alley) { this.big ? this.lobby() : this.front(); this.layout(); this.presence(); } } else { this.layout(); if (!this.table.game && this.run) return this.home(); if (!['aim', 'act'].includes(this.phase) || !this.state) return; const mine = this.table.mine(this.player()); if (mine !== this.ours) this.turn(); else if (!mine) this.phase === 'act' ? this.bt.watch() : this.waiting(); } } // a turn can change hands while someone is up: a phone left, or came back
  resume(g) { this.table.seats = g.players.map((p) => ({ ...p, dev: DEV })); Object.assign(this.table.setup, { form: g.form, mode: g.mode, frames: g.frames, holes: g.holes, tap: g.tap, turns: g.turns, goal: g.goal, bumpers: g.bumpers }); this.table.game = g; this.begin(); }

  /* ---- lanes with a code */
  openLane(code) { return new Promise((ok) => { if (this.table.code && this.table.link === 'on') return ok(true); this.linkWait = ok; this.table.open(code, !this.big); this.after(9, () => { if (this.linkWait === ok) this.linked('off'); }, true); }); }
  /** Keep the lane in the address. Phones reload pages on their own, and this brings them back to the same lane. */
  mark() { try { const u = new URL(location.href), c = this.table.code; if ((u.searchParams.get('lane') || '') === c) return; if (c) u.searchParams.set('lane', c); else u.searchParams.delete('lane'); history.replaceState(history.state, '', u); } catch {} }
  async joinLane(code) {
    if (this.table.code === code) return; if (this.table.company) { const what = await this.table.beckon(code); if (what !== 'lane') return this.say(what ? 'The TV is coming to your lane' : `Nobody is on lane ${code}`); }
    const go = () => { this.say(`Joining lane ${code}`); this.savePrefs(); this.table.open(code, false); this.linkWait = (ok) => { if (!ok) this.say("We can't connect right now. Try again in a minute."); }; }; if (!this.prefs.name && !this.me) S.askName(this, go); else go();
  }
  linked(s) { if (s === 'on') { this.mark(); this.linkWait?.(true); this.linkWait = null; if (this.big) this.lobby(); } else if (s === 'off') { this.linkWait?.(false); this.linkWait = null; if (!this.big) { this.table.close(); this.mark(); } } else if (s === 'lost') this.say('Reconnecting'); }
  leaveLane() { this.table.close(); this.mark(); this.table.game = null; this.table.seats = [{ ...this.mySeat() }]; this.home(); }
  async cast() { try { const r = new PresentationRequest([`/tv?lane=${this.table.code || ''}`]); if (!(await this.openLane())) return this.say("We can't connect right now"); const q = new PresentationRequest([`${location.origin}/tv?lane=${this.table.code}`]); void r; this.casting = await q.start(); } catch (e) { if (e?.name !== 'NotAllowedError') this.say('No Chromecast found from this browser'); } }

  /* ---- the big screen between games */
  lobby() {
    const t = this.table, el = this.el.lobby; this.phase = 'home'; el.hidden = false; this.el.hud.hidden = true; this.bowler?.hide(); const url = `${location.origin}/play?lane=${t.code}`, phones = t.company;
    el.replaceChildren(); h(el, null, h('b', { class: 'word' }, 'DUX'), t.link === 'on' ? [h('h1', {}, phones ? 'Grab your phone and bowl' : 'Scan to bowl'), h('p', {}, 'Your phone is the ball.'), S.code(url), h('p', { class: 'code' }, t.code), h('p', { class: 'aside-note' }, `Or open ${place('/play')} and type the code`), phones ? h('div', { class: 'seats' }, t.seats.map((x) => h('span', { class: 'seat' }, h('span', { class: 'face' }, h('img', { src: this.face(x.look), alt: '' })), h('small', {}, x.name)))) : null, phones ? h('p', {}, `Next up: ${FORMS[t.setup.form].name}, ${MODES[t.setup.mode].name}`) : null] : h('p', {}, 'Opening your lane'));
    this.alley?.look('house', { k: 1.4 }); this.fit();
  }

  /* ------------------------------------------------------------------ a game, one ball at a time */
  async begin(quiet) {
    const g = this.table.game; if (!g) return; const run = (this.run = {}); this.game = g; this.finished = false; this.over?.shut?.(); this.over = null; this.jobs = this.jobs.filter((j) => j.stay); for (const f of [...this.sheets]) f(); this.fast = false; this.show?.finish(); this.bt.stop(); this.phase = 'load'; this.el.home.hidden = this.el.lobby.hidden = true; this.el.hud.hidden = false; this.controls?.stop(); this.awake(true); if (!quiet) this.swings = 0;
    const L = this.alley.lane; L.setForm(g.form); await this.catchUp(); if (this.run !== run) return; L.rack(this.state.set, this.wood); this.layout(); this.presence(true); const B = boarded(g.mode); if (B) { this.bt.start(this.state); if (this.state.phase !== 'over') this.bt.show({ cut: true }); }
    if (!quiet && !this.pad) { this.shout(g.mode === 'standard' ? FORMS[g.form].name : g.mode === 'notap' ? `${g.tap}-pin no tap` : MODES[g.mode].name, g.mode === 'standard' ? '' : FORMS[g.form].name, 1.5, 'quiet'); this.alley.look('wide', { k: 2 }); }
    if (B && !quiet) { await this.bt.rest(1.5); if (this.run !== run) return; if (!this.big && !this.prefs.knows[g.mode]) { this.prefs.knows = { ...this.prefs.knows, [g.mode]: 1 }; this.savePrefs(); await S.howTo(this); if (this.run !== run) return; } } this.turn(); if (!this.pad) { // get everyone's cartoon side ready while the first bowler lines up, a little at a time
      const soon = (sec, fn) => this.after(sec, () => { if (this.run === run && !this.show.on) fn(); }); soon(0.5, () => this.sticker.warm()); g.players.slice(0, 6).forEach((p, k) => { if (p === this.player()) return; soon(0.7 + k * 0.4, () => this.bowler.make(p.id, p.look, g.form)); soon(0.9 + k * 0.4, () => this.bowler.rehearse(p.id, p.look, g.form)); });
    }
  }
  /** Work out where the game stands from its list of balls, without playing them back. */
  async catchUp() {
    const g = this.table.game; let s = newGame(g), rackAt = 0, set = s.set; g.log.forEach((e, i) => { if (e.pick !== undefined) s = pick(s, e.pick); else if (e.do) s = move(s, e.do).state; else s = ball(s, { standing: e.st & s.set, gutter: !!e.g, wood: [] }).state; if (s.fresh) { rackAt = i + 1; set = s.set; } });
    this.done = g.log.length; let wood = []; if (FORMS[g.form].wood && !s.fresh) for (let i = rackAt; i < g.log.length; i++) { const e = g.log[i]; if (!e.ball) continue; const r = await simulate({ form: g.form, set, wood, ball: e.ball, bumpers: g.bumpers }); wood = r.wood; set = e.st & set; } s.wood = wood; this.wood = wood; this.state = s;
  }
  player(k = this.state.turn) { return this.game.players[k]; }
  /** Put whoever is next on the approach, with the camera behind them. scene: only the camera, while the last bowler is still in the cartoon. */
  lineUp(scene) {
    const a = this.alley, p = this.player(), x = this.last$?.[p.id] || 0; if (this.state.phase === 'over') { if (!scene) { this.bowler.ready(0); this.bowler.turn(true); } return a.look('cheer', { cut: true }); }
    a.look('aim', { x, cut: true, k: 2.6 }); if (scene) return; a.setBall(a.mine, p.ball); this.bowler.root.rotation.y = Math.PI; this.bowler.set(p.id, p.look, this.game.form); this.x = x; this.bowler.ready(x);
  }
  turn() {
    const g = this.game, s = this.state, run = this.run; if (!g || !s) return; this.fast = false; if (s.phase === 'over') return this.finish(); this.save(); this.settle();
    const p = this.player(), mine = this.table.mine(p), a = this.alley, B = boarded(g.mode); if (B && (s.phase === 'act' || p.bot)) return this.overBoard(p, mine); a.lane.park(); a.lane.rack(s.set, this.wood); a.setBall(a.mine, p.ball); this.bowler.root.rotation.y = Math.PI; this.bowler.set(p.id, p.look, g.form); this.x = this.last$?.[p.id] || 0; this.bowler.ready(this.x); a.look('aim', { x: this.x, k: 2.6 }); this.hud(); this.monitor(); if (B) this.bt.hide();
    this.phase = 'aim'; this.ours = mine; if (g.log.length > this.done) return this.follow(); const who = g.players.length > 1 ? `${p.name}, you're up. ` : '', b = ballNow(s); if (b && (mine || this.big)) this.tell(who + this.speak(b));
    const soon = (sec, fn) => this.after(sec, () => { if (this.run === run && this.phase === 'aim' && this.state === s) fn(); }); if (!mine) { this.prod(); return this.waiting(); }
    if (p.bot) return soon(this.pad ? 1.4 : 0.9, () => { if (!this.table.mine(p)) return; if (s.phase === 'pick') this.called(this.botRack()); else this.bowl(botThrow(g.form, s.set, p.bot), 'bot'); }); if (s.phase === 'pick') return this.askRack();
    this.el.status.replaceChildren(); this.controls.start({ form: g.form, x: this.x, color: p.ball.a, color2: p.ball.b });
  }
  /** It has been quiet for a while. Maybe a ball got lost on its way here. */
  prod(sec = 9) { const s = this.state, run = this.run; if (this.table.code) this.after(sec, () => { if (this.run === run && this.state === s && ['aim', 'act'].includes(this.phase)) { this.table.ask(); this.prod(sec * 2); } }); }

  /* ---- board games (tabletop.js) */
  /** Somebody has a decision to make, or it's a house bowler's ball, which we watch from the board. */
  async overBoard(p, mine) {
    const run = this.run, s = this.state, still = () => this.run === run && this.state === s, miss = s.need === 'zero' && !p.bot; this.phase = s.phase === 'act' ? 'act' : 'aim'; this.ours = mine; this.hud(); this.monitor(); if (!mine) this.prod(); if (miss) { this.alley.lane.park(); this.alley.lane.rack(s.set, this.wood); if (!this.pad) this.lineUp(); } await this.bt.show({ lane: miss }); if (!still()) return; if (this.game.log.length > this.done) return this.follow(); // missed everything: the pins are still up, so stay on the lane to decide
    if (s.phase === 'act') return this.bt.ask(mine); this.bt.note(`${says(p.name, 'is')} up`, this.bt.view.goal()); if (mine) this.bt.rest(0.45).then(() => { if (still() && this.phase === 'aim' && this.table.mine(p)) this.quick(botThrow(this.game.form, s.set, p.bot), this.done); });
  }
  /** A house bowler's ball in a board game. The pins fall for real, but nobody has to sit through the walk-up. e: another device already bowled it. */
  async quick(t, i, e) {
    const run = this.run, g = this.game, s = this.state, still = () => this.run === run && !this.dead; if (this.phase === 'roll') return; this.phase = 'roll';
    try { if (!e) { const r = await simulate({ form: g.form, set: s.set, wood: this.wood, ball: t, bumpers: g.bumpers, clear: true }); if (!still()) return; if (this.table.game === g && g.log.length === i) this.table.add({ ball: t, st: r.standing, g: r.gutter ? 1 : 0 }); e = g.log[i]; } } catch (x) { console.error('[play]', x); if (still()) this.begin(true); return; }
    const r = ball(s, { standing: e.st & s.set, gutter: !!e.g, wood: [] }), n = count(s.set & ~e.st); this.done = i + 1; this.state = r.state; this.wood = []; this.broadcast(s, e.ball, e); if (n) sound.fx('crash'); else sound.gutter(); await this.bt.roll(s.turn, s.set, e.st, n); if (!still()) return; await this.bt.play(r.events); if (still()) this.turn();
  }
  /** Something was decided on this device. The rules have the last word on whether it's allowed. */
  decide(act) { const s = this.state; if (this.phase !== 'act' || !this.table.mine(this.player())) return; if (JSON.stringify(move(s, act).state) === JSON.stringify(s)) { console.warn('[play] not allowed:', act.join(' ')); return this.bt.ask(true); } this.table.add({ do: act }); this.moved(act); }
  /** Play out a decision, wherever it was made. */
  async moved(act) { const run = this.run, r = move(this.state, act), again = act[0] === 'again'; this.phase = 'play'; this.done++; this.state = r.state; this.wood = []; this.bt.settle(); if (again) return this.turn(); await this.bt.show(); if (this.run !== run) return; await this.bt.play(r.events); if (this.run === run) this.turn(); }
  joinCode() { return h('div', { class: 'tvcode' }, S.code(`${location.origin}/play?lane=${this.table.code}`), h('b', {}, this.table.code)); }

  speak(b) { if (boarded(this.state.mode)) return `${this.bt.view.goal(this.state)}. ${some(count(this.state.set), 'pin')} up.`; return this.state.mode === 'golf' ? `Hole ${b.hole}, par ${b.par}, roll ${b.n}.` : this.state.mode === 'hunt' ? `Round ${b.round}, wave ${b.wave}.` : `${count(this.state.set)} pins up.`; }
  /** It's somebody else's turn, on another phone. */
  waiting() { const p = this.player(), t = this.table, gone = t.away(p); this.el.status.replaceChildren(h('p', {}, gone ? `${whose(p.name)} phone dropped off.` : this.state.phase === 'pick' ? `${says(p.name, 'is')} choosing the pins` : `${says(p.name, 'is')} up`), gone && t.captain ? h('span', { class: 'fix' }, h('button', { class: 'bt', type: 'button', onclick: () => { t.stand.add(p.id); this.turn(); } }, `Bowl for ${p.name}`)) : ''); }
  aiming({ x, angle = 0, side = 0, speed }) { this.x = x; this.bowler.aim(x); this.alley.shot.x = x; const f = FORMS[this.game.form]; if (this.prefs.guide && !this.pad) this.alley.setGuide({ x, angle, side, speed: speed || (f.speed[0] + f.speed[1]) / 2 }, 0.5, this.game.form); else this.alley.setGuide(null); const now = performance.now(); if (this.table.code && now - (this.told || 0) > 150) { this.told = now; this.table.live({ t: 'aim', x: Math.round(x * 10) / 10 }); } }
  balk(why) { this.bowler.ready(this.x); this.table.live({ t: 'back' }); if (why === 'noswing') this.say('Give it a real swing, then lift your thumb'); if (why === 'nosensor') { this.say("This phone isn't sharing its motion. Switched you to flick."); this.controls.setWay('swipe'); this.savePrefs(); } }
  bowl(raw, how) { if (this.phase !== 'aim' || this.bt.solid) return; const t = sane(this.game.form, raw); if (how === 'swing') this.swings++; (this.last$ ||= {})[this.player().id] = t.x; const i = this.done; this.table.live({ t: 'throw', i, ball: t }); this.roll(t, i, true); }

  /** One ball. If anything goes wrong partway, pick up again from the list of balls rather than leave people standing there. */
  roll(b, i, own) { const run = this.run; this.oneBall(b, i, own).catch((e) => { console.error('[play]', e); if (this.run === run && !this.dead) this.begin(true); }); }
  /** The whole trip, on every device that is watching. `own` means this device decides what fell. */
  async oneBall(b, i, own) {
    const run = this.run, g = this.game, s = this.state, p = this.player(), a = this.alley, L = a.lane, f = FORMS[g.form], still = () => this.run === run && !this.dead; if (this.phase === 'roll') return; this.phase = 'roll'; this.controls?.stop(); this.el.status.replaceChildren(); a.setGuide(null); this.bowler.aim(b.x);
    const last = ball(s, { standing: s.set, gutter: false, wood: [] }).state.fresh, input = { form: g.form, set: s.set, wood: this.wood, ball: b, bumpers: g.bumpers, clear: last ? true : s.mode === 'notap' ? f.n - s.tap : s.need === 'six' ? 5 : false }, B = boarded(g.mode), after = () => B && !!out && (out.state.phase === 'over' || (out.state.phase === 'act' ? out.state.need !== 'zero' : out.state.turn !== s.turn)); if (B) this.bt.hide(); let rec = null, out = null, D = null; // last: whatever happens, a fresh rack is next, so the machine clears the lot
    const work = simulate(input).then((r) => { rec = r; if (own && still() && this.table.game === g && g.log.length === i) this.table.add({ ball: b, st: r.standing, g: r.gutter ? 1 : 0 }); if (L.play?.hold && still()) L.swap(r); out = ball(s, { standing: r.standing, gutter: r.gutter, wood: r.wood }); D = this.scene(out, s, p); if (D && !this.pad) this.show.ready(D); return r; });
    a.look('walk', { x: b.x, k: 4 }); const from = await new Promise((ok) => this.bowler.let(ok, 1.3)); if (!still()) return;
    const share = (b.speed - f.speed[0]) / (f.speed[1] - f.speed[0]), rumble = this.pad ? null : sound.roll(4, share, f.ball.lb > 8); buzz(10); let struck = false, gut = false; const over = new Promise((ok) => { L.roll(rec || leadIn(input), { from, hold: !rec, hit: (e) => { if (e.k === 'gutter') { sound.gutter(); buzz(30); gut = true; return; } if (!struck) { struck = true; rumble?.stop(0.05); a.shake = 0.5 + share; buzz([25, 20, 40]); } if (!this.pad) sound.pin(g.form, e.p, e.x); }, done: ok }); });
    a.look('follow', { k: 5 }); rec = await work.catch(() => null); if (!still()) return; if (!rec) return this.turn(); this.canSkip = true;
    // The moment the last pin is down: a beat to enjoy it, then up to the screen over the lane. The machine tidies up underneath.
    const big = out.events.find((x) => ['strike', 'spare', 'nine', 'twelve', 'perfect', 'called', 'matched', 'made'].includes(x.k)), sad = out.events.find((x) => ['gutter', 'letter', 'void'].includes(x.k)), cheer = big && !['made', 'called', 'matched'].includes(big.k), up = D && !this.pad; let away = !!up;
    const seen = new Promise((ok) => this.after(Math.max(0.05, this.fell(rec, f) - (L.play?.t || 0)), () => { this.call(out, p, up); if (up) this.after(cheer ? 0.8 : 0.6, () => this.cartoon(D, after()).then(ok)); else if (D) { this.wait = this.after(lasts(D), ok); this.el.status.replaceChildren(h('p', {}, 'Tap to skip the cartoon')); } else ok(); })).then(() => { away = false; if (this.wait) { this.wait = null; this.el.status.replaceChildren(); } });
    await over; this.fast = false; rumble?.stop(); if (!still()) return; if (gut) sound.pit(); this.canSkip = false;
    const e = g.log[i] || (await this.official(i, g, b, rec)); if (!still()) return; const r = ball(s, { standing: e.st & s.set, gutter: !!e.g, wood: rec.wood }), before = this.state; this.done = i + 1; this.state = r.state; this.wood = r.state.wood || []; this.after(0.05, () => this.hud()); if (!this.show.on || this.show.solid) this.monitor(); this.broadcast(before, b, e); const toBoard = after(); if (B && !toBoard) this.bt.v = structuredClone(r.state.g); if (this.show.solid && !toBoard) this.lineUp(true);
    if (!up && (cheer || sad) && !this.pad) { this.bowler.turn(true); this.bowler.react(sad ? 'gutter' : big.k === 'spare' ? 'spare' : big.row >= 3 ? 'turkey' : 'strike'); a.look('cheer', { x: b.x, k: 7, cut: true }); } else if (!up && r.state.phase !== 'over') a.look('aim', { x: this.player() === p ? b.x : 0, k: 2.2 });
    sound.sweep(); const keep = r.state.fresh ? 0 : r.state.set & e.st & before.set, reset = L.reset({ set: r.state.set, keep, wood: r.state.fresh ? [] : this.wood }, { sweep: e.st === rec.standing ? rec.sweep : null, wait: up ? () => away : null });
    if (toBoard) { await Promise.all([seen, up ? null : this.pause(0.8)]); if (!still()) return; await this.bt.show(); if (!still()) return; await this.bt.play(r.events); if (still()) this.turn(); return; } // the board covers the lane while the machine finishes
    await Promise.all([reset, seen, up ? null : this.pause(cheer ? (big.row > 2 ? 2.3 : 1.7) : sad ? 1.4 : 0.9)]); if (!still()) return; this.turn();
  }
  /** What the screen over the lane will show for this ball, or null for nothing. House bowlers only get it for big moments. */
  scene({ events, state }, before, p) { const how = this.table.setup.screen, D = how === 'off' ? null : cue(events, before, state, { skin: p.ball, name: p.name }); if (!D || ((how === 'big' || p.bot) && !isBig(D.kind))) return null; return { ...D, me: (clip, t, x, y, h) => this.sticker.draw(this.show.c, this.show.now.S.k, clip, t, x, y, h), warm: (clip) => this.sticker.ready(clip) }; }
  /** Cut to the screen over the lane, let the cartoon on it fill the picture, and come back to a lane that is ready. */
  cartoon(D, toBoard) {
    const run = this.run, a = this.alley, root = this.root.classList, ours = () => this.run === run && !this.dead, hint = !this.big && this.prefs.shows < 3; if (!ours() || !run) return Promise.resolve(); let tune = D.tune; this.fast = false; a.shake = 0; this.sticker.begin(); a.look('board', { cut: true, k: 60 }); root.add('up'); root.toggle('hinted', hint); if (hint) { this.prefs.shows++; this.savePrefs(); }
    return this.show.play(D, { calm: a.calm, rect: () => a.screenRect(), mini: (draw) => a.paintScreen(a.mine, draw), sound: (name) => { if (name === 'slam' && tune) { sound[tune[0]](tune[1]); tune = null; } sound.fx(name); }, full: () => { root.remove('up'); if (ours()) { this.monitor(); if (toBoard) this.bt.show({ cut: true }); else this.lineUp(true); } }, leave: () => { this.sticker.hold = true; if (ours() && !toBoard) this.lineUp(); } });
  }
  /** Seen enough: straight to the next ball. */
  skip() { if (this.show?.on) { this.show.skip(); if (this.prefs.shows < 3) { this.prefs.shows = 3; this.savePrefs(); } } else if (this.wait) { this.wait.t = 0; this.table.live({ t: 'skip', i: this.done }); } }
  /** When the last pin to fall stopped standing, in seconds. */
  fell(rec, f) { const S = rec.stride, F = rec.frames; let last = Math.round((rec.hitAt || rec.count / rec.hz - 0.7) * rec.hz); for (let k = 0; k < f.n; k++) { const o = 7 * (k + 1); if (F[o + 1] < -30 || (rec.standing >> k) & 1) continue; for (let j = rec.count - 1; j > last; j--) { const q = j * S + o; if (F[q + 1] > -1 && F[q + 1] < 1.2 && 1 - 2 * (F[q + 3] ** 2 + F[q + 5] ** 2) > 0.8) { last = j; break; } } } return last / rec.hz + 0.12; }
  /** The bowler's own phone says what fell. If it has gone quiet, use what we worked out here: it's the same sum. */
  async official(i, g, b, rec) { for (let k = 0; k < 16; k++) { if (g.log[i]) return g.log[i]; await this.pause(0.15); } const e = { ball: b, st: rec.standing, g: rec.gutter ? 1 : 0 }; if (this.table.game === g && g.log.length === i) this.table.add(e, !this.table.captain); return g.log[i] || e; }
  entry() { if (['aim', 'act'].includes(this.phase) && this.game === this.table.game && this.game.log.length > this.done) this.follow(); }
  follow() { const g = this.game, e = g.log[this.done], B = boarded(g.mode); if (!e) return; if (g.log.length - this.done > (B ? 14 : 3)) return this.begin(true); if (e.do) return this.moved(e.do); if (B && this.player().bot) return this.quick(null, this.done, e); if (e.pick !== undefined) { this.state = pick(this.state, e.pick); this.done++; this.wood = []; return this.turn(); } this.roll(e.ball, this.done, false); }
  heard(m, from) {
    if (m.t === 'cheer') return; if (m.t === 'skip') { if (this.show?.on && m.i === this.done) this.show.skip(); return; } if (m.t === 'full') return this.say('This lane is full'); if (m.t === 'offer' || m.t === 'answer') { if (this.game && boarded(this.game.mode)) this.bt.heard(m, from); return; } const p = this.state && this.phase === 'aim' && this.player(); if (!p || p.dev !== from) return;
    if (m.t === 'aim') { this.bowler.aim(Math.max(-20, Math.min(20, +m.x || 0))); this.alley.shot.x = this.bowler.x; } else if (m.t === 'wind') this.bowler.wind(); else if (m.t === 'back') this.bowler.ready(); else if (m.t === 'throw' && m.i === this.done && m.ball) this.roll(sane(this.game.form, m.ball), m.i, false);
  }

  /* ---- choosing pins: Practice, and the caller in S.P.A.R.E. */
  askRack(change) { const s = this.state, g = this.game, mode = s.mode; this.controls?.stop(); if (this.sheets.size) return; this.alley.setGuide(null); S.pickRack(this, { form: g.form, title: mode === 'practice' ? 'Which pins?' : `${this.player().name}, call it`, line: mode === 'practice' ? 'They come back after every ball, so you can work on one shot.' : 'Pick pins you can clear with one ball. Make it, and everyone else has to match.', start: s.rack || 0, onclose: change ? () => this.turn() : null, ok: (m) => this.called(m) }); }
  botRack() { const p = this.player(), f = FORMS[this.game.form], n = p.bot === 'pro' ? 3 : p.bot === 'easy' ? 1 : 2; let m = 0; const at = (Math.random() * f.n) | 0; m |= 1 << at; const near = f.spots.map((x, i) => [i, Math.hypot(x[0] - f.spots[at][0], x[1] - f.spots[at][1])]).sort((a, b) => a[1] - b[1]); for (let k = 1; count(m) < n; k++) m |= 1 << near[k][0]; return m; }
  called(mask) { this.table.add({ pick: mask }); this.state = pick(this.state, mask); this.done = this.game.log.length; this.wood = []; this.turn(); }

  /* ------------------------------------------------------------------ what just happened, in big letters */
  /** screen: the lane's screen is about to say it, tune and all, so just clap. */
  call({ events, state }, p, screen) {
    const H = headline(events, state, p.name); if (!H) return; const many = this.game.players.length > 1, { title, sub, tune } = H; this.tell([many ? p.name + ':' : '', title, sub].filter(Boolean).join(' '));
    if (screen) { if (tune && ['strike', 'spare'].includes(tune[0])) sound.clap(0.6); return; } if (tune) this.pad ? sound.tap() : sound[tune[0]](tune[1]); this.shout(title, this.big && many ? `${p.name}${sub ? '. ' + sub : ''}` : sub, title.length > 3 ? 1.7 : 1.2);
  }
  shout(big, small = '', sec = 1.4, kind = '') { const el = this.el.shout; el.replaceChildren(h('div', { class: 'sh ' + kind + (big.length <= 3 ? ' num' : big.length > 11 ? ' long' : '') }, h('b', {}, big), small ? h('span', {}, small) : null)); const me = (this.shoutId = {}); setTimeout(() => { if (this.shoutId === me) el.replaceChildren(); }, sec * 1000); }

  /* ---- the score strip, and the screens over the lanes */
  hud() {
    if (!this.state || this.phase === 'home' || !this.game) return; const s = this.state, b = board(s), t = this.el.top, k = s.phase === 'over' ? Math.max(0, this.game.players.findIndex((x) => x.id === this.uid)) : s.turn, p = this.player(k), r = b.rows[k], now = ballNow(s), B = boarded(s.mode), six = B && s.phase === 'bowl' && this.bt.view ? this.bt.view.six(s) : null;
    const line = !now ? (s.phase === 'over' ? 'Final' : B ? 'Deciding' : 'Calling the pins') : B ? this.bt.view?.goal(s) || '' : s.mode === 'golf' ? `Hole ${now.hole}, par ${now.par}. Roll ${now.n} of ${now.of}` : s.mode === 'hunt' ? `Round ${now.round}, wave ${now.wave} of ${now.waves}${now.of > 1 ? `, ball ${now.n} of ${now.of}` : ', one ball'}` : s.mode === 'derby' ? (s.sudden ? 'Sudden death' : `${now.left} ${now.left === 1 ? 'ball' : 'balls'} left`) : s.mode === 'standard' && s.form === 'ninepin' ? `Throw ${now.n} of ${now.of}. ${now.label}` : framed(s.mode) ? `Frame ${now.frame}, ball ${now.n} of ${now.of}` : s.mode === 'practice' ? r.sub || 'Takes as many tries as you like' : s.call?.set ? 'Match it' : 'One ball to clear it';
    const strip = six ? h('div', { class: 'six', role: 'group', 'aria-label': 'What each number of pins would do' }, six.map((x) => h('span', { class: x.tone, style: x.col ? `--c:${x.col}` : null, 'aria-label': x.label, role: 'img' }, h('b', {}, x.big || x.n), x.art ? pic(x.art, 22, x.col) : h('i'), h('small', {}, x.text), x.dots ? h('em', {}, x.dots.map((c) => h('i', { style: `background:${c}` }))) : null))) : B && s.phase === 'bowl' && this.bt.view?.hint?.(s) ? h('p', { class: 'hintline' }, this.bt.view.hint(s)) : null;
    if (this.big) { t.replaceChildren(h('div', { class: 'tvtop' }, h('div', { class: 'tvhead' }, h('b', {}, b.title), h('span', {}, `${s.phase === 'over' ? '' : p.name + ': '}${line}`)), B && s.phase !== 'over' ? strip || '' : S.scoreTable(b, { big: true }), this.joinCode())); return; }
    const cells = B ? strip : r.cells?.length && b.cols ? h('div', { class: 'cells' + (b.cols > 10 ? ' many' : '') }, r.cells.map((c, i) => h('span', { class: 'cell' + (c.on ? ' on' : '') + (c.vs < 0 ? ' under' : c.vs > 0 ? ' over' : '') }, c.marks.length || (framed(s.mode) && s.form !== 'ninepin') ? h('i', {}, c.marks.join('') || '\u00a0') : h('i', {}, s.mode === 'golf' ? `${i + 1}` : `${i * 5 + 1}`), h('b', {}, c.sum ?? '\u00a0')))) : r.letters !== undefined ? h('div', { class: 'lets' }, S.letters(r.letters)) : r.hits !== undefined ? S.dots(r) : h('div', { class: 'lately' }, r.cells.slice(-14).map((c) => h('i', { class: c.marks[0] === 'X' || c.marks[0] === '✓' ? 'on' : '' }, c.marks[0]))), total = s.mode === 'trip' ? money(s.g.cash[k]) : s.mode === 'ville' ? some(r.total, 'pin') : r.letters !== undefined ? '' : r.total.toLocaleString?.('en-US') ?? r.total;
    t.replaceChildren(h('button', { class: 'ic', type: 'button', 'aria-label': 'Menu', onclick: () => S.menu(this) }, icon('menu')), h('button', { class: 'strip', type: 'button', 'aria-label': `${B ? 'Look at the board' : 'Scores'}. ${p.name}: ${total}`, onclick: () => (B && this.phase !== 'over' ? this.bt.peek() : S.scoreboard(this)) }, h('span', { class: 'l1' }, h('b', {}, p.name), h('small', {}, line), h('strong', {}, total)), cells, b.rows.length > 1 && !B ? h('span', { class: 'others' }, b.rows.map((x) => h('span', { class: x.up ? 'up' : x.out ? 'out' : '' }, `${x.name} `, h('b', {}, x.letters !== undefined ? x.letters || '0' : String(x.total))))) : null), h('div', { class: 'pins' }, rack(s.form, s.phase === 'pick' ? 0 : s.set), B && this.phase !== 'over' ? h('button', { type: 'button', class: 'mapbtn', onclick: () => this.bt.peek() }, 'Board') : null));
    if (this.pad) this.el.padview.replaceChildren(h('p', {}, this.table.mine(p) && !p.bot ? (this.game.players.filter((x) => this.table.mine(x) && !x.bot).length > 1 ? `${p.name}, you're up` : "You're up") : `${says(p.name, 'is')} up`), rack(s.form, s.phase === 'pick' ? 0 : s.set), h('small', {}, B ? line : leafName(s.form, s.set) || line));
  }
  monitor() { const s = this.state; this.alley.setScreen(this.alley.mine, { title: board(s).title, rows: screenRows(s, this.game.players.map((p) => p.name)) }); }

  /* ------------------------------------------------------------------ the room: strangers on the other lanes */
  /** Whoever opened the lane claims a spot in the house; everyone else at the lane just watches the room. */
  openHouse(no = 1) { const role = this.table.captain && !this.big && this.prefs.seen ? 'captain' : 'view'; const go = () => this.house.join(no, role, { onFull: () => { if (++no < 9) go(); }, onCheer: (k, lane, who) => { this.say(`${CHEERS[k][0]} ${who}${lane >= 0 ? ` on lane ${lane + 1}` : ''}: ${CHEERS[k][1]}`, 3.4); sound.tap(); } }); go(); }
  /** Change lanes: right away at the desk or while someone else lines up, otherwise before the next ball. */
  moveTo(n) { this.moveLater = n === this.alley.mine ? undefined : n; if (this.moveLater === undefined) return; if (this.phase === 'home') { this.settle(); if (!this.big) this.front(); } else if (this.phase === 'aim' && !this.table.mine(this.player())) this.turn(); }
  settle() { const n = this.moveLater; if (n === undefined) return; this.moveLater = undefined; this.alley.setMine(n); this.house.moved(); const L = this.alley.lane; L.setForm(this.phase === 'home' ? this.table.setup.form : this.game.form); L.rack(L.f.all); }
  presence(force) { if (!this.house?.ch) return; const g = this.game, s = this.state; if (!g || !s) return this.house.announce({ form: null }); if (!force && this.done % 3) return; this.house.announce({ game: g.id, form: g.form, mode: g.mode, ppl: g.players.map((p) => ({ n: p.nick, look: { ...p.look, top: { ...p.look.top, name: '', number: '' } }, ball: p.ball })), up: s.turn, set: s.set, tot: g.players.map((_, k) => scoreOf(s, k)) }); }
  broadcast(before, b, e) { if (!this.table.captain || this.big) return; const s = this.state, g = this.game; this.house.tell({ t: 'ball', k: before.turn, ball: b, set: before.set, f: before.fresh ? 1 : 0, st: e.st, next: s.turn, then: s.set, tot: g.players.map((_, k) => scoreOf(s, k)) }); this.presence(); }
  /** A tap on the picture: hurry a slow pin along, or say hello to another lane. */
  poke(e) { if (this.phase === 'roll') { if (this.canSkip) this.fast = true; else this.skip(); return; } if (this.phase !== 'aim' && this.phase !== 'home') return; const r = this.el.view.getBoundingClientRect(), i = this.alley.laneAt((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); if (i !== null && i !== this.alley.mine && this.house.lanes[i]) S.cheer(this, i); }

  /* ------------------------------------------------------------------ the end */
  finish(stopped) {
    if (this.finished) return; this.finished = true; const g = this.game, s = this.state, b = board(s), k = g.players.findIndex((p) => p.id === this.uid); this.phase = 'over'; this.controls?.stop(); this.bt.hide(); this.hud(); this.monitor(); this.presence(true); keep.set('dux-play-game', null); let out = { fresh: [], points: 0, summary: null }, news = [];
    if (k >= 0 && !this.big && keep.get('dux-play-last') !== g.id) { const was = this.stats, how = { tv: this.table.tv, far: g.players.some((p) => p.dev !== DEV && !p.bot), swings: this.swings }; out = review(was, g, k, how); this.stats = out.stats; news = opened(was, this.stats); keep.set('dux-play-stats', this.stats); keep.set('dux-play-last', g.id); if (this.me) this.post(g, k, how); }
    const won = !stopped && s.winners?.length && g.players.length > 1; if (!stopped) { sound.win(); this.shout(won ? (s.winners.length > 1 ? 'A tie!' : `${says(g.players[s.winners[0]].name, 'wins')}!`) : 'Good game!', '', 2.2); } if (won) { const w = g.players[s.winners[0]]; this.bowler.set(w.id, w.look, g.form); } if (!this.pad) { this.alley.lane.ballOff(); this.bowler.ready(0); this.bowler.turn(true); this.bowler.react(stopped ? 'wave' : 'cheer'); this.alley.look('cheer', { cut: true }); }
    const run = this.run; this.after(stopped ? 0.4 : 2, () => { if (this.run !== run) return; if (out.fresh.length) sound.prize(); if (this.big) { this.el.status.replaceChildren(h('p', {}, 'Bowl again from your phone')); return; } S.results(this, { b, sum: out.summary, fresh: out.fresh, points: out.points, news, ad: this.ads.card, stopped }); this.settle(); });
  }
  quit() { if (this.state?.mode === 'practice' && this.done) { this.state = stop(this.state); return this.finish(true); } this.finished = true; keep.set('dux-play-game', null); this.table.end(); this.home(); }
  async post(g, seat, how) { try { const r = await fetch('/api/play/games', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ seat, how, game: { id: g.id, form: g.form, mode: g.mode, seed: g.seed, frames: g.frames, holes: g.holes, tap: g.tap, turns: g.turns, goal: g.goal, bumpers: g.bumpers, players: g.players.map((p) => ({ id: p.id, bot: !!p.bot })), log: g.log.map((e) => (e.pick !== undefined ? { pick: e.pick } : e.do ? { do: e.do } : { st: e.st, ...(e.g ? { g: 1 } : {}) })) } }) }), j = await r.json(); if (j.ok && j.play) this.kept(j.play); } catch {} }
  /** The account's record is the real one from here on. */
  kept(play) { this.stats = mend(play); keep.set('dux-play-stats', this.stats); keep.set('dux-play-kept', 1); }
  /** First time playing signed in: bring along what this device earned as a guest. */
  async adopt() { if (!this.me) return; if (this.me.play) return keep.set('dux-play-kept', 1); if (!this.stats.games) return; try { const r = await fetch('/api/play/record', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stats: this.stats }) }), j = await r.json(); if (j.ok && j.play) this.kept(j.play); } catch {} }
  /** Games on one phone can be picked up again later. */
  save() { const g = this.game; if (!g || this.table.code || this.finished || this.phase === 'home') return; keep.set('dux-play-game', g.log.length ? g : null); }
}

/** Put the game on a page. Returns a function that takes it off again. */
export function mount(root, opts) { const app = new App(root, opts); globalThis.duxApp = app; app.start().catch((e) => console.error('[play]', e)); return () => app.dispose(); }
