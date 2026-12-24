/*
 * table.js: what everyone at one lane shares: the game they picked, who is bowling, and every ball so far.
 *
 * On one phone this is just an object. Give the lane a code and the same object is kept in step on every phone and TV that joins.
 * The earliest phone at the lane is the captain and answers for the setup. Each bowler's own phone answers for that bowler's balls.
 * If the captain leaves, the next phone takes over with everything already on it.
 */
import { Channel, DEV, newCode } from './net.js';
import { FORMS } from './forms.js';
import { MAX_PLAYERS, MODES } from './rules.js';
import { sane } from './throws.js';
import { normalizeRecipe } from '../avatar/registry.js';

const line = (v, max) => Array.from(String(v ?? '').replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Co}<>]/gu, ' ').replace(/\s+/g, ' ').trim()).slice(0, max).join('');
const hex = (v, d) => (/^#[0-9a-f]{6}$/i.test(v) ? v : d), int = (v, a, b, d) => (Number.isInteger(v) && v >= a && v <= b ? v : d);
export const cleanBall = (b) => ({ id: line(b?.id, 24), finish: ['swirl', 'solid', 'sparkle', 'marble'].includes(b?.finish) ? b.finish : 'swirl', a: hex(b?.a, '#ff7a2f'), b: hex(b?.b, '#17181b'), ...(hex(b?.glow) ? { glow: b.glow } : {}), ...(b?.metal ? { metal: 0.75 } : {}) });
export const cleanSeat = (s) => ({ id: line(s?.id, 24) || Math.random().toString(36).slice(2, 10), dev: line(s?.dev, 12), name: line(s?.name, 16) || 'Bowler', look: normalizeRecipe(s?.look || {}), ball: cleanBall(s?.ball), nick: int(s?.nick, 0, 63, 0), ...(['easy', 'good', 'pro'].includes(s?.bot) ? { bot: s.bot } : {}) });
const cleanSetup = (t) => ({ form: FORMS[t?.form] ? t.form : 'duckpin', mode: MODES[t?.mode] ? t.mode : 'standard', frames: t?.frames === 5 ? 5 : 10, holes: t?.holes === 18 ? 18 : 9, bumpers: !!t?.bumpers, lane: int(t?.lane, 0, 11, -1), house: int(t?.house, 0, 99, 0) });
const cleanEntry = (form, e) => (e && Number.isInteger(e.pick) ? { pick: e.pick & FORMS[form].all } : { ball: sane(form, e?.ball), st: int(e?.st, 0, 1023, 0) & FORMS[form].all, ...(e?.g ? { g: 1 } : {}) });
export const cleanGame = (g) => { if (!g || typeof g !== 'object') return null; const c = cleanSetup(g), players = (Array.isArray(g.players) ? g.players : []).slice(0, MAX_PLAYERS).map(cleanSeat); return players.length ? { id: line(g.id, 24), seed: int(g.seed, 0, 4294967295, 1), ...c, players, log: (Array.isArray(g.log) ? g.log : []).slice(0, 1200).map((e) => cleanEntry(c.form, e)) } : null; };

export class Table {
  /** on: { setup(), start(), entry(i, entry, live), live(message), people(list), state(s), kicked() } */
  constructor(role, on) { this.role = role; this.on = on; this.v = 0; this.setup = cleanSetup({}); this.seats = []; this.game = null; this.code = ''; this.here = {}; this.at = Date.now(); this.known = true; this.kicked = new Set(); }

  /* ---- who is in charge */
  get list() { return Object.entries(this.here).map(([dev, m]) => ({ dev, role: m.role === 'tv' ? 'tv' : 'play', at: +m.at || 0 })).sort((a, b) => a.at - b.at || (a.dev < b.dev ? -1 : 1)); }
  get boss() { const l = this.list; return (l.find((p) => p.role !== 'tv') || l[0])?.dev; }
  get captain() { return !this.code || (this.known && (!this.boss || this.boss === DEV)); }
  get tv() { return this.list.some((p) => p.role === 'tv' && p.dev !== DEV); }
  mine(seat) { return !!seat && (seat.bot ? this.captain : seat.dev === DEV || (!!this.code && this.captain && this.stand.has(seat.id))); }
  stand = new Set(); // seats the captain is bowling for, because their phone dropped off
  away(seat) { return !!this.code && !seat.bot && !this.here[seat.dev]; }

  /* ---- joining and leaving a lane */
  open(code = newCode(), fresh = true) { this.close(); this.code = code; this.known = fresh; this.at = Date.now(); this.link = 'wait'; this.ch = new Channel('dux-lane-' + code, { role: this.role, at: this.at }, { say: (m, f) => this.hear(m, f), who: (w) => this.who(w), state: (s) => { this.link = s; if (s === 'on') { this.ch.say({ t: 'hello' }); if (!this.known && this.role !== 'tv') this.wait = setTimeout(() => this.adopt(), 2600); } this.on.state?.(s); } }); return code; }
  close() { clearTimeout(this.wait); this.ch?.close(); this.ch = null; this.code = ''; this.here = {}; this.known = true; this.link = ''; this.stand.clear(); }
  /** Nobody answered: what this phone already has is the lane's state. */
  adopt() { if (this.known) return; this.known = true; this.push(); this.on.setup?.(); }
  who(w) { const was = this.boss; this.here = w; const others = this.list.some((p) => p.dev !== DEV && p.role !== 'tv'); if (!this.known && !others && w[DEV] && this.role !== 'tv') { clearTimeout(this.wait); this.adopt(); } if (was && was !== this.boss && this.boss === DEV) { this.known = true; this.push(); } for (const id of [...this.stand]) { const s = (this.game?.players || this.seats).find((x) => x.id === id); if (s && this.here[s.dev]) this.stand.delete(id); } this.on.people?.(this.list); }

  /* ---- changes. The captain makes them; everyone else asks. */
  push() { this.v++; if (this.code) this.ch?.say({ t: 'state', v: this.v, setup: this.setup, seats: this.seats, game: this.game }); }
  change(patch) { if (!this.captain) return this.ch?.say({ t: 'ask', setup: patch }); this.setup = cleanSetup({ ...this.setup, ...patch }); this.push(); this.on.setup?.(); }
  sit(seat) { const s = cleanSeat({ ...seat, dev: seat.dev || DEV }); if (!this.captain) return this.ch?.say({ t: 'sit', seat: s }); const i = this.seats.findIndex((x) => x.id === s.id); if (i >= 0) this.seats[i] = s; else if (this.seats.length < MAX_PLAYERS) this.seats.push(s); else return this.on.live?.({ t: 'full' }); this.push(); this.on.setup?.(); }
  leave(id) { if (!this.captain) return this.ch?.say({ t: 'up', id }); this.seats = this.seats.filter((s) => s.id !== id); this.push(); this.on.setup?.(); }
  kick(dev) { if (!this.captain || dev === DEV) return; this.kicked.add(dev); this.seats = this.seats.filter((s) => s.dev !== dev); this.ch?.say({ t: 'out', dev }); this.push(); this.on.setup?.(); }
  start() { if (!this.captain) return this.ch?.say({ t: 'ask', go: 1 }); const solo = MODES[this.setup.mode].solo, players = solo ? this.seats.slice(0, 1) : this.seats; if (!players.length) return; this.game = cleanGame({ ...this.setup, id: Math.random().toString(36).slice(2, 12), seed: crypto.getRandomValues(new Uint32Array(1))[0], players, log: [] }); this.push(); this.on.start?.(); }
  end() { if (!this.captain) return; this.game = null; this.push(); this.on.setup?.(); }
  /** Add a ball or a called rack. Only the phone whose turn it is does this. */
  add(e) { const i = this.game.log.length; this.game.log.push(cleanEntry(this.game.form, e)); this.ch?.say({ t: 'add', g: this.game.id, i, e }); return i; }
  /** Say something that is only for now: lining up, starting the approach, a ball on its way, a cheer. */
  live(m) { this.ch?.say(m); }

  hear(m, from) {
    if (this.kicked.has(from)) return; const boss = from === this.boss || !this.known;
    if (m.t === 'hello') { if (this.known && (this.captain || (from === this.boss && this.list.find((p) => p.dev !== from)?.dev === DEV))) this.ch.say({ t: 'state', v: this.v, setup: this.setup, seats: this.seats, game: this.game }); }
    else if (m.t === 'state') { if (!boss && !(m.v > this.v + 1)) return; if (this.known && this.captain && this.boss === DEV && !(m.v > this.v)) return; clearTimeout(this.wait); const first = !this.known, old = this.game?.id; this.known = true; this.v = int(m.v, 0, 1e9, 0); this.setup = cleanSetup(m.setup); this.seats = (Array.isArray(m.seats) ? m.seats : []).slice(0, MAX_PLAYERS).map(cleanSeat); const g = cleanGame(m.game); if (g && g.id === old && g.log.length < this.game.log.length) g.log = this.game.log; this.game = g; if (g && g.id !== old) this.on.start?.(); else if (g) this.on.entry?.(g.log.length - 1, null, false); this.on.setup?.(first); }
    else if (m.t === 'ask' && this.captain) { if (m.setup) this.change(m.setup); if (m.go) this.start(); }
    else if (m.t === 'sit' && this.captain) this.sit({ ...m.seat, dev: from }); else if (m.t === 'up' && this.captain) { const s = this.seats.find((x) => x.id === m.id); if (s && s.dev === from) this.leave(m.id); }
    else if (m.t === 'out' && boss && m.dev === DEV) { this.close(); this.on.kicked?.(); }
    else if (m.t === 'add') { if (!this.game || m.g !== this.game.id) return this.ch.say({ t: 'hello' }); const n = this.game.log.length; if (m.i > n) return this.ch.say({ t: 'hello' }); if (m.i < n) return; const e = cleanEntry(this.game.form, m.e); this.game.log.push(e); this.on.entry?.(m.i, e, true); }
    else if (['aim', 'wind', 'throw', 'back', 'cheer'].includes(m.t)) this.on.live?.(m, from);
  }
}
