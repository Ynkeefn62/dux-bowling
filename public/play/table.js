/*
 * table.js: what everyone at one lane shares: the game they picked, who is bowling, and every ball so far.
 *
 * On one phone this is just an object. Give the lane a code and the same object is kept in step on every phone and TV that joins.
 * Phones stand in line in the order they came. The first one is the captain and answers for the setup; if it leaves, the next takes
 * over with everything already on it. Each bowler's own phone answers for that bowler's balls.
 *
 * Whoever arrives, or comes back after losing the connection, knows nothing yet: they say hello, and only answer for anything once
 * someone has told them how things are, or nobody has. The list of balls only ever grows, so a longer list of the same game counts
 * whoever it comes from. If two phones wrote down different balls for the same turn, the captain's list wins.
 */
import { Channel, DEV, newCode, readCode } from './net.js';
import { FORMS } from './forms.js';
import { MAX_PLAYERS, MODES, cleanMove, fits } from './rules.js';
import { sane } from './throws.js';
import { normalizeRecipe } from '../avatar/registry.js';

const line = (v, max) => Array.from(String(v ?? '').replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Co}<>]/gu, ' ').replace(/\s+/g, ' ').trim()).slice(0, max).join('');
const hex = (v, d) => (/^#[0-9a-f]{6}$/i.test(v) ? v : d), int = (v, a, b, d) => (Number.isInteger(v) && v >= a && v <= b ? v : d);
export const cleanBall = (b) => ({ id: line(b?.id, 24), finish: ['swirl', 'solid', 'sparkle', 'marble'].includes(b?.finish) ? b.finish : 'swirl', a: hex(b?.a, '#ff7a2f'), b: hex(b?.b, '#17181b'), ...(hex(b?.glow) ? { glow: b.glow } : {}), ...(b?.metal ? { metal: 0.75 } : {}) });
export const cleanSeat = (s) => ({ id: line(s?.id, 24) || Math.random().toString(36).slice(2, 10), dev: line(s?.dev, 12), name: line(s?.name, 16) || 'Bowler', look: normalizeRecipe(s?.look || {}), ball: cleanBall(s?.ball), nick: int(s?.nick, 0, 63, 0), ...(['easy', 'good', 'pro'].includes(s?.bot) ? { bot: s.bot } : {}) });
/** When the screen over the lane plays a cartoon: after every ball, for big moments, or never. Everyone at a lane sees the same thing, so they stay in step. */
export const SCREENS = ['all', 'big', 'off'];
const cleanSetup = (t) => { const form = FORMS[t?.form] ? t.form : 'duckpin'; return { form, mode: MODES[t?.mode] && fits(form, t.mode) ? t.mode : 'standard', frames: t?.frames === 5 ? 5 : 10, holes: t?.holes === 18 ? 18 : 9, tap: [7, 8, 9].includes(t?.tap) ? t.tap : 9, turns: [0, 15, 25].includes(t?.turns) ? t.turns : 15, goal: t?.goal === 7 ? 7 : 10, bumpers: !!t?.bumpers, screen: SCREENS.includes(t?.screen) ? t.screen : 'all', lane: int(t?.lane, 0, 11, -1), house: int(t?.house, 0, 99, 0) }; };
const cleanEntry = (form, e) => (cleanMove(e?.do) ? { do: cleanMove(e.do) } : e && Number.isInteger(e.pick) ? { pick: e.pick & FORMS[form].all } : { ball: sane(form, e?.ball), st: int(e?.st, 0, 1023, 0) & FORMS[form].all, ...(e?.g ? { g: 1 } : {}) });
export const cleanGame = (g) => { if (!g || typeof g !== 'object') return null; const c = cleanSetup(g), players = (Array.isArray(g.players) ? g.players : []).slice(0, MAX_PLAYERS).map(cleanSeat); return players.length ? { id: line(g.id, 24), seed: int(g.seed, 0, 4294967295, 1), ...c, players, log: (Array.isArray(g.log) ? g.log : []).slice(0, 1200).map((e) => cleanEntry(c.form, e)) } : null; };

const alike = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const LAST = 9e15; // no place in line yet, so behind everyone who has one

export class Table {
  /** on: { setup(), start(), entry(), redo(), live(message), people(list), state(s), kicked(), come(code) } */
  constructor(role, on) { this.role = role; this.on = on; this.v = 0; this.setup = cleanSetup({}); this.seats = []; this.game = null; this.clear(); }
  clear() {
    clearTimeout(this.wait); Object.assign(this, { ch: null, code: '', link: '', known: true, back: false, joined: false, tries: 0, at: 0 }); // at: when we got in line, 0 until we have a place
    this.seen = {}; // who the server says is here. That list runs two or three seconds behind
    this.near = {}; // so for a few seconds we also go by who has spoken up
    this.gone = {}; // and by who has said goodbye
    this.here = {}; // all of that put together
    this.met = new Set(); // everyone who has been at this lane while we were
    this.stand = new Set(); // seats the captain is bowling for, because their phone dropped off
    this.kicked = new Set(); this.bring = []; this.asked = 0; this.lead = undefined;
  }

  /* ---- who is here, and who is in charge */
  get me() { return { role: this.role, at: this.at || LAST }; }
  get list() { return Object.entries(this.here).map(([dev, m]) => ({ dev, role: m.role === 'tv' ? 'tv' : 'play', at: +m.at || 0 })).sort((a, b) => a.at - b.at || (a.dev < b.dev ? -1 : 1)); }
  get boss() { const l = this.list; return (l.find((p) => p.role !== 'tv') || l[0])?.dev; }
  get captain() { return !this.code || (this.known && this.boss === DEV); }
  get tv() { return this.list.some((p) => p.role === 'tv' && p.dev !== DEV); }
  /** Anyone else's phone at this lane? */
  get company() { return this.list.some((p) => p.role !== 'tv' && p.dev !== DEV); }
  /** The bowlers sitting at this phone. */
  get ours() { return this.seats.filter((s) => s.dev === DEV && !s.bot); }
  mine(seat) { return !!seat && (seat.bot ? this.captain : seat.dev === DEV || (!!this.code && this.captain && this.stand.has(seat.id))); }
  away(seat) { return !!this.code && !seat.bot && !this.here[seat.dev]; }
  /** Someone spoke up. */
  meet(dev, m) {
    if (dev === DEV || !/^[a-z0-9]{10}$/.test(dev)) return; delete this.gone[dev]; const was = this.here[dev], e = { role: m.role === 'tv' ? 'tv' : 'play', at: Math.min(LAST, +m.at || 0) };
    this.near[dev] = e; setTimeout(() => { if (this.near[dev] === e) { delete this.near[dev]; this.gather(); } }, 8000); if (was?.at !== e.at || was.role !== e.role) this.gather();
  }
  /** The next free place in line, whatever anybody's clock says. */
  get next() { return Math.max(Date.now(), ...this.list.filter((p) => p.dev !== DEV && p.at < LAST).map((p) => p.at + 1)); }
  gather() {
    if (!this.code) return; const now = Date.now(), here = {}; for (const [dev, m] of [...Object.entries(this.seen), ...Object.entries(this.near)]) if (dev !== DEV && !(this.gone[dev] > now) && !this.kicked.has(dev)) here[dev] = m;
    here[DEV] = this.me; this.here = here; for (const dev in here) this.met.add(dev); for (const id of [...this.stand]) { const s = (this.game?.players || this.seats).find((x) => x.id === id); if (s && here[s.dev]) this.stand.delete(id); }
    const was = this.lead, lead = (this.lead = this.boss); if (this.known && was && was !== lead) { if (lead === DEV) this.push(); else { if (was === DEV) this.bring = this.ours; this.hello(); } } // the lane changed hands
    this.on.people?.(this.list);
  }

  /* ---- joining and leaving a lane */
  open(code = newCode(), fresh = true) {
    const ours = this.ours; this.close(); this.code = code; this.known = fresh; this.link = 'wait'; if (fresh || this.role === 'tv') this.at = Date.now(); if (!fresh) this.bring = ours; this.here = { [DEV]: this.me };
    this.ch = new Channel('dux-lane-' + code, this.at ? this.me : null, { say: (m, f) => this.hear(m, f), who: (w) => { this.seen = w; this.gather(); }, state: (s) => { this.link = s; if (s === 'on') { if (this.joined) { this.known = false; this.back = true; this.bring = this.ours; } this.joined = true; this.hello(); } this.on.state?.(s); } }); return code;
  }
  close() { this.bye(); this.ch?.close(); this.clear(); }
  bye() { if (this.ch?.up) this.ch.say({ t: 'bye' }); }
  /** Ask how things are. A phone that hears nothing back asks again, then goes by what it has. A TV just waits for a phone. */
  hello() { clearTimeout(this.wait); this.ch?.say({ t: 'hello', me: this.me }); if (!this.known && this.role !== 'tv') this.wait = setTimeout(() => { if (this.known) return; if (this.boss === DEV || ++this.tries > 2) this.settle(); else this.hello(); }, 1200); }
  /** Nobody knows better: what we have is how things are. */
  settle() { this.know(); if (this.captain) { this.bring = []; this.push(); } this.on.setup?.(); }
  know() { clearTimeout(this.wait); this.known = true; this.back = false; this.tries = 0; this.at ||= this.next; this.ch?.be(this.me); this.gather(); }
  /** Get the bowlers on this phone onto the lane's list, if they aren't yet. */
  board() { const left = this.bring.filter((s) => !this.seats.some((x) => x.id === s.id && x.dev === DEV)); this.bring = this.captain ? [] : left; for (const s of left) if (this.captain) this.sit(s); else if (this.asked++ < 12) this.ch?.say({ t: 'sit', me: this.me, seat: s }); }
  /** Friends are already at this lane and somebody typed a TV's code: ask the TV over, so nobody is left behind. Answers 'tv', 'lane' if there are people there, or ''. */
  beckon(code) {
    return new Promise((ok) => {
      const to = this.code; let over = false; const end = (what) => { if (over) return; over = true; clearTimeout(late); setTimeout(() => ch.close(), what ? 800 : 0); ok(what); }, late = setTimeout(() => end(''), 4000);
      const ch = new Channel('dux-lane-' + code, null, { state: (s) => { if (s === 'on') ch.say({ t: 'hello', me: { role: 'guest' } }); else if (s === 'off') end(''); }, say: (m) => { if (over || (m.t !== 'free' && m.t !== 'state')) return; const tv = m.t === 'free' || m.me?.role === 'tv'; if (tv) ch.say({ t: 'come', to }); end(tv ? 'tv' : 'lane'); } });
    });
  }

  /* ---- changes. The captain makes them; everyone else asks. */
  tell() { this.ch?.say({ t: 'state', me: this.me, who: this.list, v: this.v, setup: this.setup, seats: this.seats, game: this.game }); }
  push() { this.v++; this.tell(); }
  change(patch) { if (!this.captain) return this.ch?.say({ t: 'ask', setup: patch }); this.setup = cleanSetup({ ...this.setup, ...patch }); this.push(); this.on.setup?.(); }
  sit(seat) { const s = cleanSeat({ ...seat, dev: seat.dev || DEV }); if (!this.captain) return this.ch?.say({ t: 'sit', me: this.me, seat: s }); const i = this.seats.findIndex((x) => x.id === s.id); if (i >= 0) this.seats[i] = s; else if (this.seats.length < MAX_PLAYERS) this.seats.push(s); else return s.dev === DEV ? this.on.live?.({ t: 'full' }) : this.ch?.say({ t: 'full', to: s.dev }); this.push(); this.on.setup?.(); }
  leave(id) { if (!this.captain) return this.ch?.say({ t: 'up', id }); this.seats = this.seats.filter((s) => s.id !== id); this.push(); this.on.setup?.(); }
  kick(dev) { if (!this.captain || dev === DEV) return; this.kicked.add(dev); this.seats = this.seats.filter((s) => s.dev !== dev); this.ch?.say({ t: 'out', dev }); this.push(); this.gather(); this.on.setup?.(); }
  start() { if (!this.captain) return this.ch?.say({ t: 'ask', go: 1 }); const m = MODES[this.setup.mode], players = this.seats.slice(0, m.solo ? 1 : m.max || MAX_PLAYERS); if (!players.length) return; this.game = cleanGame({ ...this.setup, id: Math.random().toString(36).slice(2, 12), seed: crypto.getRandomValues(new Uint32Array(1))[0], players, log: [] }); this.push(); this.on.start?.(); }
  end() { if (!this.captain) return; this.game = null; this.push(); this.on.setup?.(); }
  /** Add a ball, a called rack or a decision. Only the phone whose turn it is tells the others; quiet is for writing down what we saw happen. */
  add(e, quiet) { const i = this.game.log.length; this.game.log.push(cleanEntry(this.game.form, e)); if (!quiet) this.ch?.say({ t: 'add', g: this.game.id, i, e }); return i; }
  /** Send balls again from number n on, for someone who missed them. */
  again(n) { const g = this.game; for (let i = n; g && i < Math.min(g.log.length, n + 12); i++) this.ch?.say({ t: 'add', g: g.id, i, e: g.log[i] }); }
  /** It has been quiet for a while. Say how many balls we have, in case one went missing on the way here. */
  ask() { if (this.game) this.ch?.say({ t: 'at', g: this.game.id, n: this.game.log.length }); }
  /** Say something that is only for now: lining up, starting the approach, a ball on its way. Not worth saying late. */
  live(m) { if (this.ch?.up) this.ch.say(m); }

  /* ---- what the others say. None of it is taken on trust: everything is cleaned before it is used. */
  hear(m, from) {
    if (this.kicked.has(from)) return; if (m.me && m.me.role !== 'guest') this.meet(from, m.me);
    if (m.t === 'bye') { this.gone[from] = Date.now() + 8000; delete this.near[from]; this.gather(); }
    else if (m.t === 'hello') { const next = from === this.boss && this.list.find((p) => p.dev !== from)?.dev === DEV; if (this.known) { if (this.captain || next) this.tell(); } else if (this.role === 'tv' && (from === this.boss || !this.company)) this.ch.say({ t: 'free', to: from }); }
    else if (m.t === 'free') { if (m.to === DEV && !this.known && this.boss === DEV) this.settle(); } // only a TV here, and it has nothing to tell
    else if (m.t === 'come') { const to = readCode(m.to); if (to && this.role === 'tv' && !this.company) this.on.come?.(to); }
    else if (m.t === 'state') this.learn(m, from);
    else if (m.t === 'ask' && this.captain) { if (m.setup) this.change(m.setup); if (m.go) this.start(); }
    else if (m.t === 'sit' && this.captain) this.sit({ ...m.seat, dev: from }); else if (m.t === 'full' && m.to === DEV) { this.bring = []; this.on.live?.(m); }
    else if (m.t === 'up' && this.captain) { const s = this.seats.find((x) => x.id === m.id); if (s && s.dev === from) this.leave(m.id); }
    else if (m.t === 'out' && from === this.boss && m.dev === DEV) { this.close(); this.on.kicked?.(); }
    else if (m.t === 'at') { if (this.game && m.g === this.game.id && Number.isInteger(m.n) && m.n >= 0) this.again(m.n); }
    else if (m.t === 'add') { if (!this.game || m.g !== this.game.id) return this.hello(); if (!Number.isInteger(m.i) || m.i < 0) return; const n = this.game.log.length, e = cleanEntry(this.game.form, m.e); if (m.i > n) return this.hello(); if (m.i < n) { if (!alike(e, this.game.log[m.i])) { if (this.captain) this.push(); else this.hello(); } return; } this.game.log.push(e); this.on.entry?.(); }
    else if (['aim', 'wind', 'throw', 'back', 'skip', 'offer', 'answer'].includes(m.t)) this.on.live?.(m, from);
  }
  /** Someone says how things are. */
  learn(m, from) {
    for (const p of Array.isArray(m.who) ? m.who.slice(0, 20) : []) if (p && !this.here[p.dev]) this.meet(String(p.dev), p);
    const g = cleanGame(m.game), seats = (Array.isArray(m.seats) ? m.seats : []).slice(0, MAX_PLAYERS).map(cleanSeat), old = this.game, same = !!g && g.id === old?.id, first = !this.known, trust = first || from === this.boss;
    if (first && this.role !== 'tv') { if (this.back) { if (this.boss === DEV && !(m.v >= this.v)) return this.settle(); } else if (m.me?.role === 'tv') { const ids = new Set(this.bring.map((s) => s.id)); if (![...seats, ...(g?.players || [])].some((s) => s.dev === DEV || ids.has(s.id))) return this.settle(); } } // older than what we have, or a TV still showing somebody else's game
    const clash = same && g.log.some((e, i) => old.log[i] && !alike(e, old.log[i])), ahead = same && !clash && old.log.length > g.log.length; if (clash && !trust) { if (this.captain) this.push(); return; } if (ahead) this.again(g.log.length); if (!trust && !(same && g.log.length > old.log.length)) return;
    if (trust) { this.v = int(m.v, 0, 1e9, 0); this.setup = cleanSetup(m.setup); this.seats = seats; if (!same) this.game = g; }
    if (same) Object.assign(old, trust ? g : {}, { log: ahead ? old.log : g.log }); // the same game stays the same object: main.js is holding on to it
    if (first) this.know(); if (same) (clash ? this.on.redo : this.on.entry)?.(); else if (g) this.on.start?.(); if (trust) { this.on.setup?.(first); this.board(); }
  }
}
