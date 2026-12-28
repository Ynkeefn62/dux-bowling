/*
 * house.js: the other eleven lanes. Real people when they're here, house bowlers when they aren't.
 *
 * Lanes across the room are strangers, so they only ever see a preset nickname, an avatar, a ball and a score. No typed names, no chat:
 * just a few set cheers. Boards stay in the order people are bowling; nobody is ranked while a game is on.
 */
import { Channel, DEV } from './net.js';
import { FORMS, FORM_KEYS, has } from './forms.js';
import { MODES, ball, board, fits, framed, money, newGame, pick } from './rules.js';
import { Cutouts, Extra } from './people.js';
import { HOUSE, botThrow, guess } from './bots.js';
import { LANES } from './alley.js';
import { landing } from './sim.js';
import { sane } from './throws.js';
import { cleanBall } from './table.js';
import { STARTERS, normalizeRecipe, starterRecipe } from '../avatar/registry.js';
import { poster } from './show.js';
import { sound } from './sound.js';

export const NICKS = ['Comet', 'Hooks', 'Sparky', 'Maple', 'Rocket', 'Dash', 'Ziggy', 'Pockets', 'Turbo', 'Biscuit', 'Lucky', 'Domino', 'Cosmo', 'Pepper', 'Swoosher', 'Flash', 'Tumble', 'Clutch', 'Breezy', 'Kingpin', 'Marble', 'Bumper', 'Ringer', 'Thunder', 'Waffles', 'Slider', 'Nova', 'Pinball', 'Bolt', 'Cricket', 'Rumble', 'Scout', 'Twister', 'Skipper', 'Jukebox', 'Tango', 'Echo', 'Buttons', 'Racer', 'Mighty', 'Pickle', 'Orbit', 'Whiz', 'Dynamo', 'Gravy', 'Banjo', 'Splits', 'Zippy', 'Captain', 'Moxie', 'Bingo', 'Tater', 'Laser', 'Boomer', 'Champ', 'Doodle', 'Hopper', 'Jolt', 'Peaches', 'Radar', 'Smokey', 'Tiger', 'Vroom', 'Yodel'];
export const CHEERS = [['👏', 'Nice ball'], ['🔥', 'On fire'], ['🎳', 'Go get it'], ['😮', 'Wow'], ['🙌', 'Good game'], ['👋', 'Hello']];
const COLORS = ['#ff7a2f', '#6a2fa0', '#1d5fa3', '#d8372c', '#149a8c', '#17181b', '#23804f', '#e5669f', '#f3c63f', '#f5f3ee'], one = (a) => a[(Math.random() * a.length) | 0], rnd = (a, b) => a + Math.random() * (b - a);
const int = (v, a, b, d) => (Number.isFinite(+v) ? Math.min(b, Math.max(a, Math.round(+v))) : d);

/** What a lane's screen shows for each bowler. Marks for this frame go in the small line. */
export function screenRows(st, names) { const b = board(st); return b.rows.map((r, i) => ({ name: names[i], up: r.up, out: r.out, won: r.won, total: st.mode === 'spare' ? r.letters || '·' : st.mode === 'golf' && r.total === 0 ? '·' : r.total, tail: r.sub || (r.cells.length && framed(st.mode) ? r.cells.slice(-10).map((c) => c.marks.join('')).filter(Boolean).slice(-3).join('  ') : '') })); }
const sum = (mode, v) => { const n = int(v, 0, 99999, 0); return mode === 'trip' ? money(n) : n; };
const heading = (form, mode) => (mode === 'standard' ? FORMS[form].name : `${MODES[mode].name}, ${FORMS[form].short.toLowerCase()}`);

class House {
  constructor(alley, { crowd = true } = {}) { this.alley = alley; this.cut = new Cutouts(alley); this.lanes = Array.from({ length: LANES }, () => null); this.crowd = crowd; this.order = []; }
  /** Fill every lane but yours. Neighbors first, because those are the ones you see. */
  fill() { this.order = Array.from({ length: LANES }, (_, i) => i).filter((i) => i !== this.alley.mine).sort((a, b) => Math.abs(a - this.alley.mine) - Math.abs(b - this.alley.mine)); for (const i of this.order) if (!this.lanes[i]) this.seatBots(i); }
  moved() { for (let i = 0; i < LANES; i++) this.drop(i); this.fill(); this.real(this.seen || {}); }
  drop(i) { const l = this.lanes[i]; if (!l) return; l.ex?.remove(); this.lanes[i] = null; }

  /* ---- house bowlers */
  seatBots(i) {
    const form = one(FORM_KEYS), kind = one(['standard', 'standard', 'standard', 'notap', 'golf', 'derby', 'hunt']), mode = fits(form, kind) ? kind : 'standard', n = mode === 'derby' || mode === 'hunt' ? 1 : one([1, 2, 2]), ids = Object.keys(STARTERS), names = []; while (names.length < n) { const x = one(HOUSE); if (!names.includes(x)) names.push(x); }
    const l = { bot: true, form, mode, names, looks: names.map(() => starterRecipe(ids.splice((Math.random() * ids.length) | 0, 1)[0])), balls: names.map(() => ({ a: one(COLORS), b: one(COLORS), finish: one(['swirl', 'solid', 'sparkle', 'marble']) })), skill: one(['easy', 'good', 'good', 'pro']), st: newGame({ form, mode, seed: (Math.random() * 1e9) | 0, players: names.map((x) => ({ name: x })), frames: 10, holes: 9 }), wait: rnd(0.4, 7), ex: new Extra(this.alley, this.cut, i) };
    for (let k = 0, m = (Math.random() * 40) | 0; k < m && l.st.phase === 'bowl'; k++) l.st = this.guessBall(l).state; if (l.st.phase !== 'bowl') l.st = newGame({ form, mode, seed: 7, players: names.map((x) => ({ name: x })) }); // most lanes are already mid-game when you walk in
    this.lanes[i] = l; const lane = this.alley.lanes[i]; lane.setForm(form); lane.rack(l.st.set); this.dress(i); this.screen(i);
  }
  guessBall(l) { const b = botThrow(l.form, l.st.set, l.skill), standing = guess(l.form, l.st.set, b); return { b, standing, ...ball(l.st, { standing, gutter: standing === l.st.set && Math.random() < 0.6, wood: [] }) }; }
  dress(i) { const l = this.lanes[i], k = l.bot ? l.st.turn : l.up; if (!l.looks[k]) return; if (l.worn !== k) { l.worn = k; l.ex.wear(l.looks[k], l.form, l.balls[k]); } this.alley.setBall(i, l.balls[k]); }
  screen(i) { const l = this.lanes[i]; this.alley.setScreen(i, l.bot ? { title: heading(l.form, l.mode) + ' · house', rows: screenRows(l.st, l.names) } : { title: heading(l.form, l.mode), rows: l.rows }); }
  /** Their screen gets a cartoon too: one picture of it, for a couple of seconds. */
  flash(i, what, set) { const l = this.lanes[i], k = l.worn ?? 0; this.alley.paintScreen(i, (c, w, h) => { poster(c, w, h, { form: l.form, what, set, ball: l.balls[k] || {} }); c.setTransform(1, 0, 0, 1, 0, 0); }); l.flash = 2.6; }
  /** One ball on another lane: walk up, roll, pins, sweep. */
  bowl(i, b, set, standing, then, first = true) {
    const l = this.lanes[i], lane = this.alley.lanes[i], far = Math.abs(i - this.alley.mine), pan = (i - this.alley.mine) * 22; l.busy = true; lane.rack(set, []);
    l.ex.bowl(b.x * 0.6, () => { if (this.lanes[i] !== l) return; const roll = far < 4 ? sound.roll(3, 0.5, FORMS[l.form].ball.lb > 8, 1) : null; lane.quick({ ball: b, set, standing }, { hit: (p) => { roll?.stop(); if (far < 5) for (let k = 0; k < 3; k++) setTimeout(() => sound.pin(l.form, p * 0.7, pan, 1), k * 60); }, done: () => { roll?.stop(); if (this.lanes[i] !== l) return; const f = FORMS[l.form], all = set === f.all && (first || f.n === 9); l.ex.cheer(!standing ? (all ? 'strike' : 'spare') : standing === set ? 'gutter' : 'idle'); const n = then() || {}; this.screen(i); if (far < 5 && !this.cut.wait && (!standing || (standing === set && Math.abs(b.at ?? 99) > 21))) this.flash(i, !standing ? (all ? 'strike' : 'spare') : 'gutter', set); lane.reset({ set: n.set ?? FORMS[l.form].all, keep: (n.set ?? 0) & standing }).then(() => { if (this.lanes[i] !== l) return; l.busy = false; this.dress(i); }); } }); });
  }
  step(dt) {
    this.cut.step(dt);
    for (let i = 0; i < LANES; i++) {
      const l = this.lanes[i]; if (!l) continue; l.ex.step(dt); if (l.flash > 0 && (l.flash -= dt) <= 0) this.screen(i); if (l.busy) continue; l.wait -= dt; if (l.wait > 0) continue;
      if (l.bot) { if (l.leaving) { this.drop(i); continue; } if (l.st.phase !== 'bowl') { l.wait = 9; if (l.over) { this.drop(i); this.seatBots(i); } l.over = true; continue; } if (l.ex.mode !== 'idle') { l.wait = 0.5; continue; } const r = this.guessBall(l); this.bowl(i, { ...r.b, at: landing(l.form, r.b) }, l.st.set, r.standing, () => { l.st = r.state; l.wait = rnd(2.5, 9); return { set: r.state.set }; }, l.st.fresh); }
      else if (l.todo.length) { const m = l.todo.shift(); l.up = m.k; this.dress(i); this.bowl(i, { ...m.ball, at: landing(l.form, m.ball) }, m.set, m.st, () => { l.rows = m.rows; l.up = m.next; return { set: m.then }; }, m.first); }
    }
  }

  /* ---- real people. The channel says who has which lane; each lane's captain sends its balls. */
  join(no, role, { onCheer, onFull } = {}) {
    this.leave(); this.no = no; this.onCheer = onCheer; this.role = role; this.since = Date.now(); this.ch = new Channel('dux-house-' + no, null, { who: (w) => { this.seen = w; this.real(w); this.claim(onFull); this.onWho?.(); }, say: (m, f) => this.hear(m, f), state: (s) => { if (s === 'on') setTimeout(() => this.claim(onFull), 1500); } });
  }
  /** The lane this device has claimed, or -1. */
  get lane() { return int(this.ch?.meta?.lane ?? -1, -1, LANES - 1, -1); }
  leave() { this.ch?.close(); this.ch = null; this.seen = {}; }
  taken(w = this.seen || {}) { const t = new Map(); for (const [dev, m] of Object.entries(w)) { const n = int(m.lane, -1, LANES - 1, -1); if (n < 0) continue; const o = t.get(n); if (!o || (+m.at || 0) < (+w[o].at || 0) || ((+m.at || 0) === (+w[o].at || 0) && dev < o)) t.set(n, dev); } return t; }
  /** Take a lane near the middle that nobody has; give it up if a stranger had it first. Whoever takes over a table keeps its lane. */
  claim(onFull) { if (this.role !== 'captain' || !this.ch) return; const t = this.taken(), mine = this.lane, open = (i) => !t.has(i) || t.get(i) === DEV || !!this.met?.(t.get(i)); if (mine >= 0 && open(mine)) return; const free = [5, 6, 4, 7, 3, 8, 2, 9, 1, 10, 0, 11].filter(open); if (!free.length) return onFull?.(); const lane = mine < 0 && free.includes(this.alley.mine) ? this.alley.mine : free[(Math.random() * Math.min(3, free.length)) | 0]; this.ch.be({ lane, at: this.since }); this.onLane?.(lane); }
  /** Tell the room what you are bowling. TVs and friends just watch, so they say nothing. */
  announce(o) { if (this.role === 'captain') this.ch?.be(o); }
  tell(m) { this.ch?.say(m); }
  real(w) {
    const t = this.taken(w); for (let i = 0; i < LANES; i++) {
      const dev = t.get(i), l = this.lanes[i]; if (i === this.alley.mine || dev === DEV) { if (l && i === this.alley.mine) this.drop(i); continue; }
      if (!dev || this.ours?.(dev)) { if (l && !l.bot) { this.drop(i); this.seatBots(i); } else if (!l) this.seatBots(i); continue; } // nobody there, or it's our own table still on its way over
      const m = w[dev], form = FORMS[m.form] ? m.form : null; if (!form) continue; const key = [dev, m.game, form, m.mode].join(); if (l && !l.bot && l.key === key) { l.ppl = m.ppl; continue; } this.drop(i);
      const ppl = (Array.isArray(m.ppl) ? m.ppl : []).slice(0, 6), names = ppl.map((p) => NICKS[int(p?.n, 0, NICKS.length - 1, 0)]), L = (this.lanes[i] = { key, dev, form, mode: MODES[m.mode] ? m.mode : 'standard', names, looks: ppl.map((p) => normalizeRecipe(p?.look || {})), balls: ppl.map((p) => cleanBall(p?.ball)), up: int(m.up, 0, 5, 0), rows: names.map((n, k) => ({ name: n, total: sum(m.mode, m.tot?.[k]), up: k === int(m.up, 0, 5, 0) })), todo: [], wait: 0, ex: new Extra(this.alley, this.cut, i) });
      const lane = this.alley.lanes[i]; lane.setForm(form); lane.rack(int(m.set, 0, FORMS[form].all, FORMS[form].all) & FORMS[form].all); this.dress(i); this.screen(i);
    }
  }
  hear(m, from) {
    const i = this.lanes.findIndex((l) => l && !l.bot && l.dev === from), l = this.lanes[i];
    if (m.t === 'cheer') { if (m.to === this.alley.mine && Number.isInteger(m.k) && CHEERS[m.k]) { const now = Date.now(), at = [...this.taken()].find(([, dev]) => dev === from)?.[0]; if (now - (this.quiet || 0) > 1500) { this.quiet = now; this.onCheer?.(m.k, at, l ? l.names[l.up] : 'Someone'); } } return; }
    if (!l || m.t !== 'ball') return; const all = FORMS[l.form].all, set = int(m.set, 0, all, all) & all, st = int(m.st, 0, all, 0) & set, k = int(m.k, 0, l.names.length - 1, 0), tot = Array.isArray(m.tot) ? m.tot : [], next = int(m.next, 0, l.names.length - 1, 0);
    l.todo.push({ k, ball: sane(l.form, m.ball), set, st, first: m.f !== 0, next, then: int(m.then, 0, all, all) & all, rows: l.names.map((n, j) => ({ name: n, total: sum(l.mode, tot[j]), up: j === next })) }); if (l.todo.length > 3) l.todo.splice(0, l.todo.length - 2);
  }
  dispose() { this.leave(); for (let i = 0; i < LANES; i++) this.drop(i); this.cut.dispose(); }
}
export { House };
