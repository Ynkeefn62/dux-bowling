/*
 * rewards.js: what bowling earns you. Awards, balls for your locker, house lights, and a level.
 * No screen in here. The phone uses it for guests, and the server uses the same file to check a finished game before anything counts
 * toward an account.
 */
import { FORMS, FORM_KEYS, count, isSplit, maskOf, worth } from './forms.js';
import { MODE_KEYS, ball, boarded, hole, move, newGame, par, pick, replay, scoreOf } from './rules.js';

/** Balls. need: how you get it: free, a level, an award, or something bought in the shop (merch). */
export const BALLS = [
  { id: 'comet', name: 'Dux Comet', finish: 'swirl', a: '#ff7a2f', b: '#17181b', need: {} },
  { id: 'harbor', name: 'Harbor', finish: 'swirl', a: '#1d5fa3', b: '#f5f3ee', need: {} },
  { id: 'clover', name: 'Clover', finish: 'marble', a: '#23804f', b: '#0f3d27', need: {} },
  { id: 'cream', name: 'House cream', finish: 'solid', a: '#efe2c4', b: '#d96a29', need: {} },
  { id: 'bubblegum', name: 'Bubblegum', finish: 'sparkle', a: '#e5669f', b: '#ffd9ea', need: { level: 2 } },
  { id: 'storm', name: 'Storm front', finish: 'marble', a: '#2b3440', b: '#9fb2c8', need: { level: 3 } },
  { id: 'sunburst', name: 'Sunburst', finish: 'swirl', a: '#f3c63f', b: '#d8372c', need: { level: 5 } },
  { id: 'reef', name: 'Reef', finish: 'swirl', a: '#149a8c', b: '#ff7a2f', need: { level: 7 } },
  { id: 'galaxy', name: 'Galaxy', finish: 'sparkle', a: '#2a1660', b: '#b9a5ff', glow: '#5a3bd6', need: { level: 10 } },
  { id: 'gobbler', name: 'Gobbler', finish: 'marble', a: '#7c1d2a', b: '#f3a63f', need: { award: 'turkey' } },
  { id: 'wedge', name: 'Splitter', finish: 'swirl', a: '#17181b', b: '#f3c63f', need: { award: 'split' } },
  { id: 'fairway', name: 'Fairway', finish: 'solid', a: '#3f9b4f', b: '#ffffff', need: { award: 'underpar' } },
  { id: 'bullseye', name: 'Bullseye', finish: 'swirl', a: '#d8372c', b: '#ffffff', need: { award: 'tenforten' } },
  { id: 'crown', name: 'Crown', finish: 'marble', a: '#6a2fa0', b: '#f3c63f', need: { award: 'twelve' } },
  { id: 'globe', name: 'Seven ways', finish: 'marble', a: '#1d5fa3', b: '#7ed17e', need: { award: 'seven' } },
  { id: 'ember', name: 'Ember', finish: 'sparkle', a: '#a4240f', b: '#ffb347', glow: '#ff5a1f', need: { award: 'sixpack' } },
  { id: 'gold', name: 'Solid gold', finish: 'solid', a: '#e2b23a', b: '#fff1b8', metal: 1, need: { award: 'perfect' } },
];
export const ballById = (id) => BALLS.find((b) => b.id === id) || BALLS[0];
/** House lights you can switch on. */
export const LIGHTS = [{ id: 'classic', name: 'House lights', need: {} }, { id: 'cosmic', name: 'Cosmic night', need: { awards: 3 } }];

export const AWARDS = [
  { id: 'first', name: 'On the board', line: 'Finish your first game' },
  { id: 'strike', name: 'All of them', line: 'Bowl a strike' },
  { id: 'turkey', name: 'Turkey', line: 'Three strikes in a row' },
  { id: 'sixpack', name: 'Six-pack', line: 'Six strikes in a row' },
  { id: 'perfect', name: 'Perfect game', line: 'Every ball a strike, ten frames' },
  { id: 'split', name: 'Split decision', line: 'Pick up a split' },
  { id: 'seventen', name: 'The big two', line: 'Pick up the 7-10' },
  { id: 'clean', name: 'Clean sheet', line: 'A full game with no open frames' },
  { id: 'century', name: 'Century club', line: '100 or more with a small ball' },
  { id: 'twohundred', name: 'Two hundred', line: '200 or more in tenpin or five-pin' },
  { id: 'ring', name: 'Diamond hands', line: '180 pins in one nine-pin game' },
  { id: 'twelve', name: 'Leave the king', line: 'Score a twelve in Texas nine-pin' },
  { id: 'seven', name: 'Seven ways to bowl', line: 'Finish a game in every form' },
  { id: 'menu', name: 'Full menu', line: 'Play every game on the menu' },
  { id: 'sharpeye', name: 'Sharp eye', line: 'Reach round 5 in Dux Hunt' },
  { id: 'tenforten', name: 'Ten for ten', line: 'A perfect round in Dux Hunt' },
  { id: 'derby', name: 'Derby day', line: '5 strikes in one Strike Derby' },
  { id: 'letters', name: 'Letter perfect', line: 'Win S.P.A.R.E. without a letter' },
  { id: 'underpar', name: 'Under par', line: 'Finish nine or more holes under par' },
  { id: 'ace', name: 'Hole in one', line: 'Clear a golf hole with one ball' },
  { id: 'near', name: 'Close enough', line: 'Score 150 or more in a no-tap game' },
  { id: 'road', name: 'King of the road', line: 'Win a Road Trip' },
  { id: 'jackpot', name: 'Jackpot', line: 'Win the strike pot on a Road Trip' },
  { id: 'mayor', name: 'Mayor of Duxville', line: 'Win a game of Duxville' },
  { id: 'party', name: 'House party', line: 'Finish a game with four or more bowlers' },
  { id: 'far', name: 'Long distance', line: 'Finish a game with a friend on another phone' },
  { id: 'big', name: 'Big screen', line: 'Finish a game on a TV' },
  { id: 'arm', name: 'Good arm', line: 'Bowl 50 balls by swinging your phone' },
  { id: 'thousand', name: 'A thousand pins', line: 'Knock down 1,000 pins' },
  { id: 'tenthousand', name: 'Ten thousand pins', line: 'Knock down 10,000 pins' },
];

/** The most each level needs, in points. Early levels come quickly. */
export const need = (level) => Math.round(120 * Math.pow(level - 1, 1.55));
export function levelOf(points) { let l = 1; while (l < 99 && points >= need(l + 1)) l++; return { level: l, into: points - need(l), of: need(l + 1) - need(l) }; }
export const blank = () => ({ v: 1, points: 0, games: 0, balls: 0, pins: 0, strikes: 0, spares: 0, swings: 0, forms: {}, modes: {}, best: {}, awards: {}, given: [] });

/** Clean up whatever was saved on this device. */
export function mend(s) { const b = blank(); if (!s || typeof s !== 'object') return b; for (const k of ['points', 'games', 'balls', 'pins', 'strikes', 'spares', 'swings']) b[k] = Math.max(0, Math.min(1e9, Math.round(+s[k]) || 0)); for (const f of FORM_KEYS) if (+s.forms?.[f] > 0) b.forms[f] = Math.round(+s.forms[f]); for (const m of MODE_KEYS) if (+s.modes?.[m] > 0) b.modes[m] = Math.round(+s.modes[m]); for (const [k, v] of Object.entries(s.best || {})) if (/^[a-z0-9]{2,12}:[a-z]{2,10}\d{0,2}$/.test(k) && Number.isFinite(+v)) b.best[k] = Math.round(+v); for (const a of AWARDS) if (s.awards?.[a.id]) b.awards[a.id] = +s.awards[a.id] || 1; b.given = (Array.isArray(s.given) ? s.given : []).filter((x) => typeof x === 'string').slice(0, 60); return b; }

/**
 * Go over a finished game for one bowler and add it to their record.
 * how: { tv, far (friends on other phones), swings } come from the phone; everything about the pins comes from replaying the game.
 * Returns { stats, fresh: [award ids], points, summary }.
 */
export function review(stats, game, seat, how = {}, now = Date.now()) {
  const s = mend(stats), { state } = replay(game, game.log), form = game.form, f = FORMS[form], mine = [], P = game.players.length, fresh = [], win = (id) => { if (!s.awards[id]) { s.awards[id] = now; fresh.push(id); } };
  if (state.phase !== 'over' && game.mode !== 'practice') return { stats: s, fresh, points: 0, summary: null };
  // My balls, with what was standing before each one.
  { let st = newGame(game); for (const e of game.log) { const was = st; if (e.pick !== undefined) { st = pick(st, e.pick); continue; } if (e.do) { st = move(st, e.do).state; continue; } st = ball(st, { standing: e.st & st.set, gutter: !!e.g, wood: [] }).state; if (was.turn === seat && was.phase === 'bowl') mine.push({ set: was.set, down: was.set & ~e.st, k: was.fresh ? 1 : (mine.at(-1)?.k || 0) + 1 }); } } // k: which try at that rack. All nine is all nine whenever it happens
  let row = 0, top = 0, strikes = 0, spares = 0, pins = 0, last = 0; for (const b of mine) { const n = count(b.down); pins += n; const clear = b.down === b.set; if (b.set === f.all && (b.k === 1 || f.n === 9)) { if (clear) { strikes++; row++; top = Math.max(top, row); } else row = 0; } else if (clear && !boarded(game.mode) && !(b.k > 2 && f.balls === 3 && ['standard', 'notap'].includes(game.mode))) { spares++; if (last === f.all && isSplit(form, b.set)) win('split'); if (last === f.all && form !== 'fivepin' && b.set === maskOf([6, 9]) && f.n === 10) win('seventen'); } last = b.set; if (form === 'texas9' && b.set === f.all && (b.set & ~b.down) === 1 << f.king) win('twelve'); }
  const score = scoreOf(state, seat), full = game.mode === 'standard' && state.frames === 10, key = `${form}:${game.mode}${{ standard: full ? '' : '5', notap: state.tap, trip: state.turns || '' }[game.mode] ?? ''}`, better = game.mode === 'golf' || game.mode === 'spare' ? (a, b) => a < b : (a, b) => a > b, was = s.best[key], record = !['practice', 'spare', 'ville'].includes(game.mode) && !(game.mode === 'trip' && !state.turns) && (was === undefined || better(score, was)); if (record) s.best[key] = score;
  s.games++; s.balls += mine.length; s.pins += pins; s.strikes += strikes; s.spares += spares; s.swings += Math.min(mine.length, Math.max(0, Math.round(+how.swings) || 0)); s.forms[form] = (s.forms[form] || 0) + 1; s.modes[game.mode] = (s.modes[game.mode] || 0) + 1;
  if (game.mode !== 'practice') win('first'); if (strikes) win('strike'); if (top >= 3) win('turkey'); if (top >= 6) win('sixpack');
  if (full && f.full && !['ninepin', 'texas9'].includes(form)) { const fr = state.p[seat].frames; if (score === f.full * 30) win('perfect'); if (fr.every((x) => x.slice(0, 2).reduce((a, b) => a + worth(form, b.d), 0) >= f.full)) win('clean'); if (['duckpin', 'rbduck', 'candlepin'].includes(form) && score >= 100) win('century'); if (['tenpin', 'fivepin'].includes(form) && score >= 200) win('twohundred'); }
  if (full && form === 'ninepin' && score >= 180) win('ring'); if (FORM_KEYS.every((k) => s.forms[k])) win('seven'); if (MODE_KEYS.every((k) => s.modes[k])) win('menu');
  if (game.mode === 'hunt') { if (state.p[seat].round >= 5) win('sharpeye'); if (state.p[seat].log.some((h) => h >= 10)) win('tenforten'); } if (game.mode === 'derby' && state.p[seat].log.filter(Boolean).length >= 5) win('derby');
  if (game.mode === 'spare' && P > 1 && state.winners?.includes(seat) && !state.p[seat].letters) win('letters');
  if (game.mode === 'golf') { const card = state.p[seat].card, vs = card.reduce((a, g, i) => a + g - par(form, hole(form, game.seed, i)), 0); if (card.length >= 9 && vs < 0) win('underpar'); if (card.includes(1)) win('ace'); }
  const won = P > 1 && !!state.winners?.includes(seat); if (game.mode === 'notap' && score >= 150) win('near'); if (game.mode === 'trip' && won) win('road'); if (game.mode === 'trip' && strikes) win('jackpot'); if (game.mode === 'ville' && won) win('mayor');
  if (P >= 4) win('party'); if (how.far) win('far'); if (how.tv) win('big'); if (s.swings >= 50) win('arm'); if (s.pins >= 1000) win('thousand'); if (s.pins >= 10000) win('tenthousand');
  const points = Math.min(900, pins + strikes * 10 + spares * 5 + (game.mode === 'practice' ? 5 : 25)) + fresh.length * 50; s.points += points;
  return { stats: s, fresh, points, summary: { score, strikes, spares, pins, row: top, record: record && was !== undefined, won } };
}

/** Has this person got it? */
export function has(stats, item) { const n = item.need || {}; if (stats.given?.includes(item.id)) return true; if (n.merch) return false; if (n.level && levelOf(stats.points).level < n.level) return false; if (n.award && !stats.awards[n.award]) return false; if (n.awards && Object.keys(stats.awards).length < n.awards) return false; return true; }
export const how = (item) => { const n = item.need || {}; return n.level ? `Reach level ${n.level}` : n.award ? AWARDS.find((a) => a.id === n.award)?.line : n.awards ? `Earn ${n.awards} awards` : n.merch ? 'Comes with the real one' : ''; };
/** Balls that opened up between two records. */
export const opened = (a, b) => [...BALLS, ...LIGHTS].filter((x) => !has(a, x) && has(b, x));
