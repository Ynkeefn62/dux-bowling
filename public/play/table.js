/*
 * table.js: what everyone at one lane shares: the game they picked, who is bowling, and every ball so far.
 *
 * On one phone this is just an object. Give the lane a code and the same object is kept in step on every phone and TV that joins.
 * The earliest phone at the lane is the captain and answers for the setup. Each bowler's own phone answers for that bowler's balls.
 * If the captain leaves, the next phone takes over with everything already on it.
 *
 * A phone that lost its connection comes back as a newcomer: it asks what it missed before it answers for anything. The list of balls
 * only ever grows, so a longer list of the same game counts whoever it comes from. If two phones wrote down different balls for the
 * same turn, the captain's list wins.
 */
import { Channel, DEV, newCode, readCode } from './net.js';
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

const alike = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export class Table {
  /** on: { setup(), start(), entry(), redo(), live(message), people(list), state(s), kicked(), come(code) } */
  constructor(role, on) { this.role = role; this.on = on; this.v = 0; this.setup = cleanSetup({}); this.seats = []; this.game = null; this.code = ''; this.here = {}; this.at = Date.now(); this.known = true; this.kicked = new Set(); }

  /* ---- who is in charge */
  get list() { return Object.entries(this.here).filter(([, m]) => m.role !== 'guest').map(([dev, m]) => ({ dev, role: m.role === 'tv' ? 'tv' : 'play', at: +m.at || 0 })).sort((a, b) => a.at - b.at || (a.dev < b.dev ? -1 : 1)); }
  get boss() { const l = this.list; return (l.find((p) => p.role !== 'tv') || l[0])?.dev; }
  get captain() { return !this.code || (this.known && (!this.boss || this.boss === DEV)); }
  get tv() { return this.list.some((p) => p.role === 'tv' && p.dev !== DEV); }
  /** Anyone else's phone at this lane? */
  get company() { return this.list.some((p) => p.role !== 'tv' && p.dev !== DEV); }
  mine(seat) { return !!seat && (seat.bot ? this.captain : seat.dev === DEV || (!!this.code && this.captain && this.stand.has(seat.id))); }
  met = new Set(); // everyone who has been at this lane while we were
  stand = new Set(); // seats the captain is bowling for, because their phone dropped off
  away(seat) { return !!this.code && !seat.bot && !this.here[seat.dev]; }

  /* ---- joining and leaving a lane */
  open(code = newCode(), fresh = true) { this.close(); this.code = code; this.known = fresh; this.at = Date.now(); this.link = 'wait'; this.ch = new Channel('dux-lane-' + code, { role: this.role, at: this.at }, { say: (m, f) => this.hear(m, f), who: (w) => this.who(w), state: (s) => { const back = s === 'on' && this.link === 'lost'; this.link = s; if (s === 'on') { if (back) this.known = false; this.ch.say({ t: 'hello' }); clearTimeout(this.wait); if (!this.known && this.role !== 'tv') this.wait = setTimeout(() => this.adopt(), 2600); } this.on.state?.(s); } }); return code; }
  close() { clearTimeout(this.wait); this.ch?.close(); this.ch = null; this.code = ''; this.here = {}; this.known = true; this.link = ''; this.stand.clear(); this.met.clear(); }
  /** Friends are already at this lane and somebody typed a TV's code: ask the TV over, so nobody is left behind. False if the code isn't a TV on its own. */
  beckon(code) {
    return new Promise((ok) => {
      const to = this.code; let over = false; const end = (yes) => { if (over) return; over = true; clearTimeout(late); setTimeout(() => ch.close(), yes ? 800 : 0); ok(yes); }, late = setTimeout(() => end(false), 5000);
      const ch = new Channel('dux-lane-' + code, { role: 'guest', at: Date.now() }, { state: (s) => { if (s === 'off') end(false); }, who: (w) => { const roles = Object.entries(w).filter(([dev]) => dev !== DEV).map(([, m]) => m.role); if (!roles.length || over) return; const tv = roles.every((r) => r === 'tv'); if (tv) ch.say({ t: 'come', to }); end(tv); } });
    });
  }
  /** Nobody answered: what this phone already has is the lane's state. */
  adopt() { if (this.known) return; this.known = true; this.push(); this.on.setup?.(); }
  who(w) { const was = this.boss; this.here = w; for (const dev in w) this.met.add(dev); const others = this.list.some((p) => p.dev !== DEV && p.role !== 'tv'); if (!this.known && !others && w[DEV] && this.role !== 'tv') { clearTimeout(this.wait); this.adopt(); } if (this.known && was && was !== this.boss && this.boss === DEV) this.push(); for (const id of [...this.stand]) { const s = (this.game?.players || this.seats).find((x) => x.id === id); if (s && this.here[s.dev]) this.stand.delete(id); } this.on.people?.(this.list); }

  /* ---- changes. The captain makes them; everyone else asks. */
  push() { this.v++; if (this.code) this.ch?.say({ t: 'state', v: this.v, setup: this.setup, seats: this.seats, game: this.game }); }
  change(patch) { if (!this.captain) return this.ch?.say({ t: 'ask', setup: patch }); this.setup = cleanSetup({ ...this.setup, ...patch }); this.push(); this.on.setup?.(); }
  sit(seat) { const s = cleanSeat({ ...seat, dev: seat.dev || DEV }); if (!this.captain) return this.ch?.say({ t: 'sit', seat: s }); const i = this.seats.findIndex((x) => x.id === s.id); if (i >= 0) this.seats[i] = s; else if (this.seats.length < MAX_PLAYERS) this.seats.push(s); else return this.on.live?.({ t: 'full' }); this.push(); this.on.setup?.(); }
  leave(id) { if (!this.captain) return this.ch?.say({ t: 'up', id }); this.seats = this.seats.filter((s) => s.id !== id); this.push(); this.on.setup?.(); }
  kick(dev) { if (!this.captain || dev === DEV) return; this.kicked.add(dev); this.seats = this.seats.filter((s) => s.dev !== dev); this.ch?.say({ t: 'out', dev }); this.push(); this.on.setup?.(); }
  start() { if (!this.captain) return this.ch?.say({ t: 'ask', go: 1 }); const solo = MODES[this.setup.mode].solo, players = solo ? this.seats.slice(0, 1) : this.seats; if (!players.length) return; this.game = cleanGame({ ...this.setup, id: Math.random().toString(36).slice(2, 12), seed: crypto.getRandomValues(new Uint32Array(1))[0], players, log: [] }); this.push(); this.on.start?.(); }
  end() { if (!this.captain) return; this.game = null; this.push(); this.on.setup?.(); }
  /** Add a ball or a called rack. Only the phone whose turn it is tells the others; quiet is for writing down what we saw happen. */
  add(e, quiet) { const i = this.game.log.length; this.game.log.push(cleanEntry(this.game.form, e)); if (!quiet) this.ch?.say({ t: 'add', g: this.game.id, i, e }); return i; }
  /** Send balls again from number n on, for someone who missed them. */
  again(n) { const g = this.game; for (let i = n; g && i < Math.min(g.log.length, n + 12); i++) this.ch?.say({ t: 'add', g: g.id, i, e: g.log[i] }); }
  /** It has been quiet for a while. Say how many balls we have, in case one went missing on the way here. */
  ask() { if (this.game) this.ch?.say({ t: 'at', g: this.game.id, n: this.game.log.length }); }
  /** Say something that is only for now: lining up, starting the approach, a ball on its way, a cheer. Not worth saying late. */
  live(m) { if (this.ch?.up) this.ch.say(m); }

  hear(m, from) {
    if (this.kicked.has(from)) return; if (m.t === 'come') { const to = readCode(m.to); if (to && this.role === 'tv' && !this.company) this.on.come?.(to); return; } const boss = from === this.boss || !this.known;
    if (m.t === 'hello') { if (this.known && (this.captain || (from === this.boss && this.list.find((p) => p.dev !== from)?.dev === DEV))) this.ch.say({ t: 'state', v: this.v, setup: this.setup, seats: this.seats, game: this.game }); }
    else if (m.t === 'state') {
      const g = cleanGame(m.game), old = this.game, same = !!g && g.id === old?.id, trust = (boss || m.v > this.v + 1) && !(this.known && this.captain && this.boss === DEV && !(m.v > this.v)); if (!trust && !(same && g.log.length > old.log.length)) return;
      const first = !this.known, clash = same && g.log.some((e, i) => old.log[i] && !alike(e, old.log[i])), log = same && !clash && old.log.length > g.log.length ? old.log : g?.log; if (clash && !trust) { if (this.captain) this.push(); return; } if (log === old?.log && same) this.again(g.log.length); // they are missing some of ours
      if (trust) { clearTimeout(this.wait); this.known = true; this.v = int(m.v, 0, 1e9, 0); this.setup = cleanSetup(m.setup); this.seats = (Array.isArray(m.seats) ? m.seats : []).slice(0, MAX_PLAYERS).map(cleanSeat); if (!same) this.game = g; }
      if (same) Object.assign(old, trust ? g : {}, { log }); // the same game stays the same object: main.js is holding on to it
      if (same) (clash ? this.on.redo : this.on.entry)?.(); else if (g) this.on.start?.(); if (trust) this.on.setup?.(first);
    }
    else if (m.t === 'at') { if (this.game && m.g === this.game.id && Number.isInteger(m.n) && m.n >= 0) this.again(m.n); }
    else if (m.t === 'ask' && this.captain) { if (m.setup) this.change(m.setup); if (m.go) this.start(); }
    else if (m.t === 'sit' && this.captain) this.sit({ ...m.seat, dev: from }); else if (m.t === 'up' && this.captain) { const s = this.seats.find((x) => x.id === m.id); if (s && s.dev === from) this.leave(m.id); }
    else if (m.t === 'out' && boss && m.dev === DEV) { this.close(); this.on.kicked?.(); }
    else if (m.t === 'add') { if (!this.game || m.g !== this.game.id) return this.ch.say({ t: 'hello' }); const n = this.game.log.length, e = cleanEntry(this.game.form, m.e); if (!Number.isInteger(m.i) || m.i < 0) return; if (m.i > n) return this.ch.say({ t: 'hello' }); if (m.i < n) { if (!alike(e, this.game.log[m.i])) { if (this.captain) this.push(); else this.ch.say({ t: 'hello' }); } return; } this.game.log.push(e); this.on.entry?.(); }
    else if (['aim', 'wind', 'throw', 'back', 'cheer'].includes(m.t)) this.on.live?.(m, from);
  }
}
