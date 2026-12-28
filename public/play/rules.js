/*
 * rules.js: who is up, which pins get set, and what the score is. For every form of bowling and every Dux game.
 *
 * Plain data in, plain data out, no screen and no physics, so the same file runs in the browser, on a TV and on the server.
 * A game is its settings plus the list of balls rolled. Replaying that list always gives the same score, which is how a game is
 * saved, picked up again later, and checked before an award is given.
 *
 *   newGame(cfg)            cfg: { form, mode, seed, players: [{ id, name, ... }], frames: 10 | 5, holes: 9 | 18, rack }
 *   pick(state, mask)       choose the pins to shoot at (Practice, and the caller in S.P.A.R.E.)
 *   ball(state, result)     result: { standing, wood, gutter }. Returns { state, events }
 *   move(state, [name, ..]) a decision in one of the board games (trip.js, ville.js). Returns { state, events }
 *   board(state)            everything a scoreboard needs
 *   replay(cfg, log)        the state after a saved list of balls
 */
import { FORMS, count, has, isSplit, leafName, list, maskOf, worth } from './forms.js';
import { mix, rng, shuffle } from './luck.js';
import * as trip from './trip.js';
import * as ville from './ville.js';

export const MODES = {
  standard: { name: 'Standard', line: 'The real rules.' },
  practice: { name: 'Practice', line: 'Pick any pins. They reset every ball.', solo: true },
  hunt: { name: 'Dux Hunt', line: 'New targets every wave. How far can you get?' },
  spare: { name: 'S.P.A.R.E.', line: 'Call your shot, make it, and everyone else has to match.', min: 2 },
  derby: { name: 'Strike Derby', line: 'Ten balls. Every strike earns one more.' },
  golf: { name: 'Golf', line: 'Random pins. Fewest rolls wins.' },
  notap: { name: 'No tap', line: 'Close enough counts as all ten.' },
  trip: { name: 'Road Trip', line: 'Bowl to drive, buy up the alleys, and charge rivals who pull in.', min: 2, board: trip },
  ville: { name: 'Duxville', line: 'Two balls pick what the town makes. Trade, build, and race to ten pins.', min: 2, max: 4, board: ville },
};
Object.setPrototypeOf(MODES, null);
export const MODE_KEYS = Object.keys(MODES);
/** Can this game be played with these pins? No tap needs a full ten, and the board games set six. */
export const fits = (form, mode) => (mode === 'notap' ? FORMS[form].n === 10 : !MODES[mode].board || FORMS[form].n >= 6);
/** Games scored frame by frame, and games on a board where bowling is the dice. */
export const framed = (mode) => mode === 'standard' || mode === 'notap', boarded = (mode) => !!MODES[mode]?.board;
export const MAX_PLAYERS = 6;
export const GOLF_LIMIT = 6; // pins still up after this many rolls: pick up, and take one more

/* ------------------------------------------------------------------ building the racks a game sets */
/** `size` pins that sit near each other when tight is 1, anywhere at all when it is 0. */
function scatter(form, size, tight, next) {
  const s = FORMS[form].spots, out = [Math.floor(next() * s.length)];
  while (out.length < size) {
    const far = s.map((p, i) => [i, out.includes(i) ? 1e9 : Math.min(...out.map((k) => Math.hypot(p[0] - s[k][0], p[1] - s[k][1])))]).filter((x) => x[1] < 1e9).sort((a, b) => a[1] - b[1]);
    out.push(next() < tight ? far[Math.floor(next() * Math.min(2, far.length))][0] : far[Math.floor(next() * far.length)][0]);
  }
  return maskOf(out);
}
/** Golf: the pins on one hole, the same for everyone. */
export function hole(form, seed, n) {
  const next = rng(mix(seed, n, 77)), max = FORMS[form].n, lo = max === 5 ? 2 : 3, hi = max === 5 ? 4 : 7, size = lo + Math.floor(next() * (hi - lo + 1));
  return scatter(form, size, 0.62, next);
}
/** Golf par: about what a decent bowler needs. More for more pins, for gaps, and for the small-ball games. */
export function par(form, mask) {
  const f = FORMS[form], n = count(mask), xs = list(mask).map((i) => f.spots[i][0]), wide = Math.max(...xs) - Math.min(...xs), small = f.balls === 3 || form === 'ninepin' ? 0.55 : 0;
  return Math.max(2, Math.min(4, Math.round(1.05 + n * 0.17 + wide * 0.022 + (isSplit(form, mask) ? 0.4 : 0) + small)));
}
/** Dux Hunt: what one round looks like. Ten targets, in small waves that get wider apart; two balls a wave, then one. */
export function huntRound(form, seed, round) {
  const next = rng(mix(seed, round, 4242)), max = FORMS[form].n === 5 ? 3 : 4, waves = []; let left = 10;
  while (left > 0) { const size = Math.min(left, round < 3 ? 2 : 1 + Math.floor(next() * Math.min(3, max - 1 + (round > 6 ? 1 : 0)))); waves.push(scatter(form, size, Math.max(0.1, 0.95 - round * 0.12), next)); left -= size; }
  return { waves, balls: round <= 3 ? 2 : 1, need: [6, 6, 7, 7, 8, 8, 9, 9, 10][Math.min(8, round - 1)], each: [500, 500, 800, 800, 1000, 1000, 1500, 1500, 2000][Math.min(8, round - 1)] };
}
export const PERFECT = 10000;
/** The pins a board game sets for its next ball: six at random, one on its own, or the lot. */
function rackFor(s, what) { const f = FORMS[s.form], order = shuffle(f.spots.map((_, i) => i), rng(mix(s.seed, s.racks, 606))); return what === 'all' ? f.all : maskOf(order.slice(0, what === 'one' ? 1 : 6)); }
/** Board games: whose turn it is now, what for, and which pins are up. */
function seat(s) { const w = MODES[s.mode].board.want(s.g); if (w.over) { s.phase = 'over'; s.winners = w.winners; return; } s.turn = w.who; s.need = w.roll || w.act; s.phase = w.roll ? 'bowl' : 'act'; s.set = rackFor(s, w.roll || 'six'); s.fresh = true; }

/* ------------------------------------------------------------------ starting */
export function newGame(cfg) {
  const f = FORMS[cfg.form], mode = MODES[cfg.mode] && fits(cfg.form, cfg.mode) ? cfg.mode : 'standard', s = {
    v: 1, form: f.key, mode, seed: cfg.seed >>> 0, frames: cfg.frames === 5 ? 5 : 10, holes: cfg.holes === 18 ? 18 : 9,
    players: cfg.players.slice(0, MODES[mode].solo ? 1 : MODES[mode].max || MAX_PLAYERS), p: [], turn: 0, set: f.all, wood: [], fresh: true, phase: 'bowl', balls: 0, winners: null,
  };
  s.p = s.players.map(() => ({ standard: { frames: [[]], set: f.all, pts: 0 }, notap: { frames: [[]] }, trip: { balls: 0, pins: 0 }, ville: { balls: 0, pins: 0 }, practice: { made: 0, tries: 0, log: [] }, hunt: { round: 1, score: 0, hits: 0, wave: 0, ball: 0, out: false, log: [] }, spare: { letters: 0, out: false }, derby: { left: 10, pts: 0, log: [] }, golf: { card: [], now: 0 } })[mode]);
  if (mode === 'practice') { s.rack = cfg.rack || f.all; s.set = s.rack; s.phase = cfg.rack ? 'bowl' : 'pick'; }
  if (mode === 'spare') { s.phase = 'pick'; s.call = { by: 0, rack: 0, set: false }; }
  if (mode === 'golf') { s.hole = 0; s.set = hole(s.form, s.seed, 0); }
  if (mode === 'hunt') s.set = huntRound(s.form, s.seed, 1).waves[0];
  if (mode === 'notap') s.tap = [7, 8, 9].includes(cfg.tap) ? cfg.tap : 9;
  if (boarded(mode)) { s.racks = 0; s.turns = [0, 15, 25].includes(cfg.turns) ? cfg.turns : 15; s.goal = cfg.goal === 7 ? 7 : 10; s.g = MODES[mode].board.start({ players: s.players.length, seed: s.seed, form: s.form, turns: s.turns, goal: s.goal }); seat(s); }
  return s;
}

/* ------------------------------------------------------------------ keeping score, frame by frame */
const total = (fr, form) => fr.reduce((a, b) => a + worth(form, b.d), 0);
const throwsIn = (s) => (s.frames === 5 ? 10 : 30), VISIT = 5; // nine-pin: half at a full diamond, half clearing, five at a time
export const nineThrows = throwsIn;

/** Running totals for a framed game. null where a strike or spare is still waiting for the balls that finish it. */
export function frameTotals(form, frames, n) {
  const f = FORMS[form], all = frames.flat().map((b) => worth(form, b.d)), out = []; let at = 0, sum = 0;
  for (let i = 0; i < n; i++) {
    const fr = frames[i]; if (!fr || !fr.length) { out.push(null); continue; }
    const own = total(fr, form), last = i === n - 1; let need = fr.length;
    if (!last && worth(form, fr[0].d) === f.full) need = 3; else if (!last && fr.length === 2 && own === f.full) need = 3;
    const done = last ? lastDone(form, fr) : fr.length === f.balls || own === f.full, got = all.slice(at, at + need); at += fr.length;
    if (!done || got.length < need || out.includes(null)) { out.push(null); continue; }
    sum += got.reduce((a, b) => a + b, 0); out.push(sum);
  }
  return out;
}
/** Which try at this rack ball i of a frame was: 1, 2 or 3. Pins still up from the ball before mean the same rack, even if that ball hit nothing. */
const tryAt = (fr, i) => { let k = 1; for (; i > 0 && fr[i - 1].s & ~fr[i - 1].d; i--) k++; return k; };
/** Is the tenth (or last) frame finished? Three balls in the three-ball games; two in tenpin unless you strike or spare. */
const lastDone = (form, fr) => { const f = FORMS[form]; if (fr.length >= 3) return true; if (f.balls === 3) return false; return fr.length === 2 && total(fr, form) < f.full; };
/** What to count while the game is on: the last settled total, plus anything rolled since. */
export function soFar(form, frames, n) { const t = frameTotals(form, frames, n), k = t.lastIndexOf(t.filter((x) => x !== null).at(-1) ?? -1); return (k >= 0 ? t[k] : 0) + frames.slice(k + 1).flat().reduce((a, b) => a + worth(form, b.d), 0); }
/** The most this game could still come to. */
export function maxLeft(form, frames, n) {
  const f = FORMS[form], fill = frames.map((x) => x.slice()); const full = { s: f.all, d: f.all };
  for (let i = 0; i < n; i++) {
    const fr = (fill[i] ||= []), last = i === n - 1;
    if (!fr.length) { fr.push(full); if (last) fr.push(full, full); continue; }
    if (!last) { const own = total(fr, form); if (own < f.full && fr.length < f.balls) { const b = fr.at(-1); fr.push({ s: b.s & ~b.d, d: b.s & ~b.d }); } }
    else while (!lastDone(form, fr)) { const b = fr.at(-1), rest = b.s & ~b.d; fr.push(rest ? { s: rest, d: rest } : full); }
  }
  return frameTotals(form, fill, n).at(-1);
}

/* ------------------------------------------------------------------ one ball */
export function pick(state, mask) {
  const s = structuredClone(state), f = FORMS[s.form]; mask &= f.all; if (!mask || s.phase === 'over') return s;
  if (s.mode === 'practice') { s.rack = mask; s.set = mask; s.wood = []; s.fresh = true; s.phase = 'bowl'; }
  else if (s.mode === 'spare' && s.phase === 'pick') { s.call = { by: s.turn, rack: mask, set: false }; s.set = mask; s.fresh = true; s.phase = 'bowl'; }
  return s;
}

export function ball(state, r) {
  const s = structuredClone(state), f = FORMS[s.form], me = s.p[s.turn], events = [], set = s.set, up = r.standing & set, near = s.mode === 'notap' && up > 0 && count(up) <= f.n - s.tap, down = near ? set : set & ~up, clear = near || !up; // near: no tap, and that's close enough
  if (s.phase !== 'bowl') return { state: s, events };
  s.balls++; s.fresh = true; s.wood = [];
  const say = (k, x) => events.push({ k, who: s.turn, ...x }), keep = () => { s.set = up; s.fresh = false; s.wood = f.wood ? r.wood || [] : []; }, rack = (m) => { s.set = m; };
  if (r.gutter) say('gutter'); else if (!down) say('nothing');
  const from = s.turn;
  ({ standard, practice, hunt, spare, derby, golf, notap: standard, trip: onBoard, ville: onBoard })[s.mode]();
  if (s.phase === 'over') finish(); s.last = { who: from, set, down: set & ~up, gutter: !!r.gutter, left: up };
  return { state: s, events };

  function passTurn(ok = () => true) { for (let k = 1; k <= s.players.length; k++) { const n = (s.turn + k) % s.players.length; if (ok(n)) { const round = n <= s.turn; s.turn = n; return round; } } return true; }

  function standard() {
    if (s.form === 'ninepin') return nine(); if (s.form === 'texas9') return texas();
    const i = me.frames.length - 1, fr = me.frames[i], last = i === s.frames - 1; fr.push({ s: set, d: down });
    const n = fr.length, own = total(fr, s.form), k = tryAt(fr, n - 1);
    if (clear) say(...(k === 1 ? ['strike', { row: streak(me.frames) }] : k === 2 ? ['spare', { leaf: leafName(s.form, set) }] : ['ten', {}]).map((x, i) => (i && near ? { ...x, near: f.n - count(up) } : x)));
    else if (n === 1) say(isSplit(s.form, up) ? 'split' : 'count', { n: worth(s.form, down), leaf: leafName(s.form, up) }); else if (down) say('count', { n: worth(s.form, down) });
    const done = last ? lastDone(s.form, fr) : own === f.full || n === f.balls;
    if (!done) { if (clear) rack(f.all); else keep(); return; }
    if (!last) me.frames.push([]); else me.done = true;
    rack(f.all); passTurn((k) => !s.p[k].done); if (s.p.every((x) => x.done)) s.phase = 'over';
  }
  function nine() {
    const N = throwsIn(s), log = (me.log ||= []), clearing = log.length >= N / 2; log.push({ s: set, d: down });
    if (clear && set === f.all) say('nine'); else if (clear) say('cleared'); else if (down) say('count', { n: count(down) });
    if (log.length >= N) me.done = true;
    const still = log.length >= N / 2 && clearing && !clear; me.set = still ? up : f.all;
    if (me.done || log.length % VISIT === 0) { passTurn((k) => !s.p[k].done); rack(s.p[s.turn].set); s.fresh = s.p[s.turn].set === f.all || s.players.length > 1; if (s.p.every((x) => x.done)) s.phase = 'over'; }
    else if (still) keep(); else rack(f.all);
  }
  function texas() {
    const i = me.frames.length - 1, fr = me.frames[i], king = 1 << f.king, twelve = up === king, pts = clear ? 9 : twelve ? 12 : 0; fr.push({ s: set, d: down, pts }); me.pts += pts;
    if (twelve) say('twelve'); else if (clear) say('nine'); else if (down) say('count', { n: count(down) });
    me.set = pts ? f.all : up;
    if (fr.length < 2) { if (pts) rack(f.all); else keep(); return; }
    if (i === s.frames - 1) me.done = true; else me.frames.push([]);
    passTurn((k) => !s.p[k].done); rack(s.p[s.turn].set); s.fresh = s.players.length > 1 || s.set === f.all; if (s.p.every((x) => x.done)) s.phase = 'over';
  }
  function onBoard() { const n = count(down), miss = s.need === 'six' && !n; me.balls++; me.pins += n; MODES[s.mode].board.rolled(s.g, n, clear, say); if (miss) { keep(); s.need = 'zero'; s.phase = 'act'; } else { s.racks++; seat(s); } } // nothing fell: the same six are still up, in case they'd rather bowl again
  function practice() { me.tries++; if (clear) me.made++; me.log.push(clear); if (me.log.length > 60) me.log.shift(); say(clear ? 'made' : 'missed', { n: count(down), of: count(set) }); rack(s.rack); }
  function derby() {
    const hit = clear || (s.form === 'texas9' && up === 1 << f.king);
    if (s.sudden) {
      s.sudden.hit[s.turn] = hit; say(hit ? 'strike' : 'count', { n: worth(s.form, down), row: 1 }); rack(f.all);
      const order = s.sudden.alive, at = order.indexOf(s.turn); if (at < order.length - 1) { s.turn = order[at + 1]; return; }
      const won = order.filter((k) => s.sudden.hit[k]);
      if (won.length === 1 || s.sudden.round >= 10) { s.winners = won.length ? won : order; s.phase = 'over'; return; }
      s.sudden = { alive: won.length ? won : order, round: s.sudden.round + 1, hit: {} }; s.turn = s.sudden.alive[0]; say('again', { alive: s.sudden.alive }); return;
    }
    me.left--; me.log.push(hit ? 1 : 0); if (hit) { me.pts++; me.left++; let row = 0; for (let k = me.log.length - 1; k >= 0 && me.log[k]; k--) row++; say('strike', { row }); } else if (down) say('count', { n: worth(s.form, down) });
    rack(f.all); if (me.left > 0) return;
    if (s.turn < s.players.length - 1) { s.turn++; return; }
    const top = Math.max(...s.p.map((x) => x.pts)), tied = s.p.map((x, k) => k).filter((k) => s.p[k].pts === top);
    if (tied.length === 1 || s.players.length === 1 || !top) { s.winners = tied; s.phase = 'over'; } else { s.sudden = { alive: tied, round: 1, hit: {} }; s.turn = tied[0]; say('sudden', { alive: tied }); }
  }
  function spare() {
    const c = s.call, alive = () => s.p.map((x, k) => k).filter((k) => !s.p[k].out), after = (k) => { for (let d = 1; d <= s.players.length; d++) { const n = (k + d) % s.players.length; if (!s.p[n].out) return n; } return k; };
    const nextCall = () => { s.turn = after(c.by); s.call = { by: s.turn, rack: 0, set: false }; s.phase = 'pick'; rack(f.all); };
    if (!c.set) { if (!clear) { say('void'); nextCall(); } else { c.set = true; say('called'); s.turn = after(s.turn); rack(c.rack); } return; }
    if (clear) { say('matched'); const n = after(s.turn); if (n === c.by) nextCall(); else { s.turn = n; rack(c.rack); } return; }
    me.letters++; const out = me.letters >= 5; if (out) me.out = true; say('letter', { letter: 'SPARE'[me.letters - 1], out });
    if (alive().length === 1) { s.winners = alive(); s.phase = 'over'; } else nextCall();
  }
  function hunt() {
    const R = huntRound(s.form, s.seed, me.round), n = count(down); me.hits += n; me.score += n * R.each; me.ball++; if (n) say('hits', { n, pts: n * R.each, clear }); else say('away');
    if (!clear && me.ball < R.balls) { keep(); return; }
    me.wave++; me.ball = 0; if (me.wave < R.waves.length) { rack(R.waves[me.wave]); return; }
    const perfect = me.hits >= 10, pass = me.hits >= R.need; if (perfect) { me.score += PERFECT; say('perfect', { pts: PERFECT }); }
    me.log.push(me.hits); say(pass ? 'round' : 'done', { round: me.round, hits: me.hits, need: R.need }); if (pass && me.round < 30) me.round++; else me.out = true; me.hits = 0; me.wave = 0;
    if (s.p.every((x) => x.out)) { s.phase = 'over'; return; } passTurn((k) => !s.p[k].out); rack(huntRound(s.form, s.seed, s.p[s.turn].round).waves[0]);
  }
  function golf() {
    me.now++; const P = par(s.form, hole(s.form, s.seed, s.hole));
    if (!clear && me.now < GOLF_LIMIT) { if (down) say('count', { n: count(down) }); keep(); return; }
    const got = clear ? me.now : GOLF_LIMIT + 1; me.card.push(got); me.now = 0; say(clear ? 'holed' : 'pickup', { got, par: P });
    if (s.turn < s.players.length - 1) s.turn++; else { s.turn = 0; s.hole++; } if (s.hole >= s.holes) { s.phase = 'over'; return; } rack(hole(s.form, s.seed, s.hole));
  }
  function finish() { if (!s.winners) { const t = s.p.map((x, k) => scoreOf(s, k)), best = s.mode === 'golf' ? Math.min(...t) : Math.max(...t); s.winners = t.map((x, k) => k).filter((k) => t[k] === best); } say('over', { winners: s.winners }); }
}
/** A decision in a board game: a short word and a few whole numbers. The rules throw out anything that isn't allowed. */
export const cleanMove = (d) => (Array.isArray(d) && /^[a-z]{2,8}$/.test(d[0]) ? [d[0], ...d.slice(1, 9).map((n) => (Number.isSafeInteger(n) ? n : 0))] : null);
/** A decision in a board game: buy, build, trade, pass. act: [name, ...numbers]. Anything that isn't allowed changes nothing. */
export function move(state, act) {
  const s = structuredClone(state), events = []; if (s.phase !== 'act' || !Array.isArray(act)) return { state: s, events }; const who = s.turn, again = act[0] === 'again' && s.need === 'zero'; if (act[0] === 'luck' && s.need === 'zero') s.racks++;
  MODES[s.mode].board.move(s.g, act, (k, x) => events.push({ k, who, ...x })); if (again) { s.need = 'six'; s.phase = 'bowl'; s.fresh = false; } else if (s.need !== 'zero' || s.g.step !== 'zero') seat(s); return { state: s, events };
}
/** Strikes in a row, up to and including the ball just rolled. */
function streak(frames) { let n = 0; for (let j = frames.length - 1; j >= 0; j--) for (let fr = frames[j], i = fr.length - 1; i >= 0; i--) { if (fr[i].s & ~fr[i].d || tryAt(fr, i) > 1) return n; n++; } return n; }

/* ------------------------------------------------------------------ reading the score */
export function scoreOf(s, k) {
  const m = s.p[k];
  if (framed(s.mode)) return s.form === 'ninepin' ? (m.log || []).reduce((a, b) => a + count(b.d), 0) : s.form === 'texas9' ? m.pts : soFar(s.form, m.frames, s.frames);
  if (s.mode === 'trip') return trip.worthOf(s.g, k); if (s.mode === 'ville') return ville.pinsOf(s.g, k);
  return { practice: m.made, hunt: m.score, spare: m.letters, derby: m.pts, golf: (m.card || []).reduce((a, b) => a + b, 0) + (m.now || 0) }[s.mode];
}
/** One ball as it is written on a score sheet. */
export function mark(form, fr, i) {
  const f = FORMS[form], b = fr[i], v = worth(form, b.d), k = tryAt(fr, i); if (!(b.s & ~b.d) && k < 3) return k === 2 ? '/' : b.s === f.all ? 'X' : String(v); return v ? String(v) : '–';
}
/**
 * A scoreboard: { title, sub, cols, rows: [{ name, up, out, cells: [{ marks, sum, on }], total }] }
 * Used by the phone's score strip, the monitors over the lanes and the TV.
 */
export function board(s) {
  const f = FORMS[s.form], rows = s.players.map((pl, k) => {
    const m = s.p[k], row = { name: pl.name, up: s.phase !== 'over' && s.turn === k, out: !!m.out, won: !!s.winners?.includes(k), total: scoreOf(s, k), cells: [] };
    if (framed(s.mode) && s.form !== 'ninepin') { const t = s.form === 'texas9' ? null : frameTotals(s.form, m.frames, s.frames); let run = 0; for (let i = 0; i < s.frames; i++) { const fr = m.frames[i] || [], split = fr.length > 0 && fr[0].s === f.all && isSplit(s.form, fr[0].s & ~fr[0].d); if (!t) run += fr.reduce((a, b) => a + (b.pts || 0), 0); row.cells.push({ marks: fr.map((b, j) => (t ? mark(s.form, fr, j) : b.pts ? String(b.pts) : '·')), sum: t ? t[i] : fr.length ? run : null, split, on: row.up && i === m.frames.length - 1 }); } }
    if (s.mode === 'standard' && s.form === 'ninepin') { const N = throwsIn(s), log = m.log || []; for (let i = 0; i < N / VISIT; i++) { const part = log.slice(i * VISIT, (i + 1) * VISIT); row.cells.push({ marks: [], sum: part.length ? part.reduce((a, b) => a + count(b.d), 0) : null, on: row.up && Math.floor(log.length / VISIT) === i, clearing: i >= N / VISIT / 2 }); } row.sub = `${log.length} of ${N}`; }
    if (s.mode === 'golf') for (let i = 0; i < s.holes; i++) { const g = m.card[i], P = par(s.form, hole(s.form, s.seed, i)); row.cells.push({ marks: [], sum: g ?? (row.up && i === s.hole && m.now ? m.now : null), par: P, vs: g === undefined ? null : g - P, on: row.up && i === s.hole }); }
    if (s.mode === 'golf') row.vs = m.card.reduce((a, g, i) => a + g - par(s.form, hole(s.form, s.seed, i)), 0);
    if (s.mode === 'derby') { row.cells = m.log.slice(-12).map((x) => ({ marks: [x ? 'X' : '–'] })); row.sub = s.sudden ? (s.sudden.alive.includes(k) ? 'Sudden death' : '') : `${m.left} left`; }
    if (s.mode === 'spare') { row.letters = 'SPARE'.slice(0, m.letters); row.role = s.phase !== 'over' && s.call ? (s.call.by === k ? 'Calling' : s.turn === k ? 'Matching' : '') : ''; }
    if (s.mode === 'hunt') { const R = huntRound(s.form, s.seed, m.round); row.hits = m.hits; row.need = R.need; row.sub = m.out ? `Out in round ${m.round}` : `Round ${m.round}`; row.balls = R.balls - m.ball; row.wave = m.wave; row.waves = R.waves.length; }
    if (s.mode === 'trip') { const g = s.g; row.out = !!g.out[k]; row.total = row.out ? 'Out' : money(row.total); row.sub = row.out ? 'Out of gas' : `${money(g.cash[k])} cash, ${trip.mine(g, k).length} ${trip.mine(g, k).length === 1 ? 'place' : 'places'}`; }
    if (s.mode === 'ville') { const g = s.g, n = ville.alleys(g, k), signs = n.filter((c) => ville.signed(g, c)).length; row.sub = [`${n.length} ${n.length === 1 ? 'alley' : 'alleys'}`, signs && `${signs} neon`, g.longest === k && 'longest lane', g.trophy[k] && `${g.trophy[k]} ${g.trophy[k] === 1 ? 'trophy' : 'trophies'}`].filter(Boolean).join(', '); }
    if (s.mode === 'practice') { row.sub = m.tries ? `${m.made} of ${m.tries}` : ''; row.cells = m.log.slice(-10).map((x) => ({ marks: [x ? '✓' : '–'] })); row.total = m.tries ? Math.round((100 * m.made) / m.tries) + '%' : '0%'; }
    return row;
  });
  const sub = { standard: s.form === 'ninepin' ? 'Total pins' : `${s.frames} frames`, practice: 'Success rate', hunt: 'Points', spare: 'Spell it and you are out', derby: 'Strikes', golf: `${s.holes} holes, fewest rolls wins`, notap: `${s.tap} counts as all ten`, trip: s.turns ? `Turn ${s.g?.round} of ${s.turns}` : 'Last one driving', ville: `First to ${s.goal} pins` }[s.mode];
  return { title: s.mode === 'standard' ? f.name : s.mode === 'notap' ? `${s.tap}-pin no tap` : MODES[s.mode].name, form: f.name, sub, rows, cols: s.mode === 'golf' ? s.holes : framed(s.mode) ? (s.form === 'ninepin' ? throwsIn(s) / VISIT : s.frames) : 0 };
}
/** Which ball of the turn this is, for "Ball 2 of 3". */
export function ballNow(s) {
  const f = FORMS[s.form], m = s.p[s.turn]; if (s.phase !== 'bowl') return null;
  if (s.mode === 'standard' && s.form === 'ninepin') { const n = (m.log || []).length, N = throwsIn(s); return { n: n + 1, of: N, label: n >= N / 2 ? 'Clearing' : 'Full rack' }; }
  if (framed(s.mode)) { const fr = m.frames.at(-1), last = m.frames.length === s.frames; return { n: fr.length + 1, of: s.form === 'texas9' ? 2 : last ? 3 : f.balls, frame: m.frames.length }; }
  if (s.mode === 'golf') return { n: m.now + 1, of: GOLF_LIMIT, hole: s.hole + 1, par: par(s.form, hole(s.form, s.seed, s.hole)) };
  if (s.mode === 'hunt') { const R = huntRound(s.form, s.seed, m.round); return { n: m.ball + 1, of: R.balls, round: m.round, wave: m.wave + 1, waves: R.waves.length }; }
  if (s.mode === 'derby') return { n: 1, of: 1, left: m.left }; if (s.mode === 'ville') return { n: s.g.first ? 2 : 1, of: 2, need: s.need }; return { n: 1, of: 1, need: s.need };
}
export const money = (n) => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US');
export const golfName = (got, p) => (got === 1 ? 'Hole in one' : got > GOLF_LIMIT ? 'Pick up' : { '-3': 'Albatross', '-2': 'Eagle', '-1': 'Birdie', 0: 'Par', 1: 'Bogey', 2: 'Double bogey' }[got - p] || `${got - p} over`);

/** Rebuild a game from its settings and its list of balls: { st: pins left standing, g: 1 if gutter }, { pick: mask } or { do: [name, ...numbers] }. */
export function replay(cfg, log) {
  let s = newGame(cfg); const seen = [];
  for (const e of log) { if (s.phase === 'over') break; if (e.pick !== undefined) s = pick(s, e.pick); else if (e.do) { const r = move(s, e.do); s = r.state; seen.push(...r.events); } else { const r = ball(s, { standing: e.st & s.set, gutter: !!e.g, wood: [] }); s = r.state; seen.push(...r.events); } }
  return { state: s, events: seen };
}
/** End now: Practice whenever you like, anything else counts as unfinished. */
export function stop(state) { const s = structuredClone(state); s.phase = 'over'; s.stopped = true; if (s.mode === 'practice') s.winners = [0]; return s; }
