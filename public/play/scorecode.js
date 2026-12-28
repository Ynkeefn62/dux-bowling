/*
 * scorecode.js: a score, small enough to fit in a link, and the words that go with it.
 *
 * A link holds the game that was picked and which pins each ball left standing. The page that opens it (app/play/score) plays the balls
 * back through the rules, so the score adds up by itself. It never says who bowled: no names, no avatars, nothing typed by anyone.
 * Golf keeps the rolls on each hole. The other games can run too long for that, so their links just carry the result.
 *
 *   encode(game, state, seat)   a short code for the link
 *   decode(code)                { game, state, place, of } or { result, .. }, or null if it isn't one of ours
 *   tell(score)                 { big, title, said, sub, cells, place, dare }: how to talk about it
 */
import { FORMS, FORM_KEYS } from './forms.js';
import { MODES, ball, board, fits, framed, golfName, hole, money, newGame, par, scoreOf } from './rules.js';
import { some } from './words.js';

const F = 'tdrcfnx', M = { standard: 's', notap: 'n', hunt: 'h', derby: 'd', golf: 'g', spare: 'p', trip: 't', ville: 'v' }, DIGITS = '0123456789abcdefghijklmnopqrstuv'; // pins in two of these: ten bits
const RESULT = { hunt: [[0, 9999999], [1, 99]], derby: [[0, 999]], spare: [[0, 5]], trip: [[0, 999999], [0, 24]], ville: [[0, 99], [0, 30]] }; // score, round; strikes; letters; worth, places; pins, alleys
const modeOf = Object.fromEntries(Object.entries(M).map(([k, v]) => [v, k])), OPT = { standard: 'frames', notap: 'tap', golf: 'holes', trip: 'turns', ville: 'goal' };
const check = (s) => { let h = 7; for (const c of s) h = (Math.imul(h, 33) ^ c.charCodeAt(0)) >>> 0; return DIGITS[h & 31] + DIGITS[(h >>> 5) & 31]; }; // catches a slip of the finger, not a cheat
const placeOf = (s, k) => { const mine = scoreOf(s, k), low = s.mode === 'golf' || s.mode === 'spare', t = s.players.map((_, i) => scoreOf(s, i)); return s.winners?.includes(k) ? 1 : 1 + t.filter((x) => (low ? x < mine : x > mine)).length; };
/** Games that can be passed on. Practice has no score to beat. */
export const canShare = (s) => !!s && !!M[s.mode] && (s.balls > 0 || !!s.g) && (!RESULT[s.mode] || ['hunt', 'derby'].includes(s.mode) || s.phase === 'over');

export function encode(g, s, seat) {
  const at = RESULT[s.mode], head = '1' + F[FORM_KEYS.indexOf(s.form)] + M[s.mode], opt = s.mode === 'notap' ? `${s.tap}${s.frames === 5 ? 5 : ''}` : OPT[s.mode] ? s[OPT[s.mode]] : 0; let body; // no tap: 8 is ten frames, 85 is five
  if (at) { const n = scoreOf(s, seat); body = { hunt: [n, s.p[seat].round], derby: [n], spare: [n], trip: [n, s.g?.own?.filter((o) => o === seat).length], ville: [n, s.g?.corner?.filter((c) => c && (c - 1) % 10 === seat).length] }[s.mode].join('.'); }
  else if (s.mode === 'golf') body = `${g.seed.toString(36)}.${s.p[seat].card.join('') || '-'}`; else { let st = newGame(g), out = ''; for (const e of g.log) { if (e.pick !== undefined || e.do) continue; const up = e.st & st.set; if (st.turn === seat && st.phase === 'bowl') out += DIGITS[up >> 5] + DIGITS[up & 31]; st = ball(st, { standing: up, gutter: !!e.g, wood: [] }).state; } body = `${g.seed.toString(36)}.${out || '-'}`; }
  const code = `${head}${opt}.${body}.${s.phase === 'over' && s.players.length > 1 ? placeOf(s, seat) : 0}${s.players.length}`; return `${code}.${check(code)}`;
}

const int = (v, a, b) => (/^\d{1,7}$/.test(v) && +v >= a && +v <= b ? +v : null);
export function decode(code) {
  if (typeof code !== 'string' || code.length > 150 || !/^1[tdrcfnx][a-z]\d{1,2}(\.[0-9a-z-]+){3,5}$/.test(code)) return null; const cut = code.lastIndexOf('.'); if (check(code.slice(0, cut)) !== code.slice(cut + 1)) return null;
  const [head, ...rest] = code.slice(0, cut).split('.'), form = FORM_KEYS[F.indexOf(head[1])], mode = modeOf[head[2]], opt = +head.slice(3), end = rest.pop(), place = int(end?.[0] ?? '', 0, 6), of = int(end?.slice(1) ?? '', 1, 6); if (!form || !mode || !fits(form, mode) || place === null || of === null || place > of) return null;
  const cfg = { form, mode, ...(mode === 'notap' ? { tap: +head[3], frames: head[4] ? 5 : 10 } : OPT[mode] ? { [OPT[mode]]: opt } : {}) }; if (RESULT[mode]) { const n = RESULT[mode].map(([a, b], i) => int(rest[i] ?? '', a, b)); return n.includes(null) || rest.length !== n.length ? null : { ...cfg, result: n, place, of, done: true }; }
  const seed = parseInt(rest[0], 36), pins = rest[1] === '-' ? '' : rest[1]; if (rest.length !== 2 || !(seed >= 0 && seed <= 4294967295) || !(mode === 'golf' ? /^[1-7]{0,18}$/ : /^([0-9a-v]{2}){0,40}$/).test(pins ?? '!')) return null;
  let s = newGame({ ...cfg, seed, players: [{ id: 'a', name: '' }] }); if (mode === 'golf') { if (pins.length > s.holes) return null; s.p[0].card = [...pins].map(Number); s.hole = Math.min(pins.length, s.holes - 1); if (pins.length === s.holes) s.phase = 'over'; } else for (let i = 0; i < pins.length && s.phase === 'bowl'; i += 2) s = ball(s, { standing: ((DIGITS.indexOf(pins[i]) << 5) | DIGITS.indexOf(pins[i + 1])) & s.set, wood: [] }).state; return { ...cfg, state: s, place, of, done: s.phase === 'over' || place > 0 };
}

/* ------------------------------------------------------------------ the words */
const WORDS = ['', 'one', 'two', 'three', 'four', 'five'], an = (n) => (/^(8|11$|18$)/.test(String(n)) ? 'an' : 'a'), lower = (form) => FORMS[form].name.replace(/^[A-Z]/, (c) => c.toLowerCase()).replace(/^texas/, 'Texas');
/** How to talk about a score. Takes what decode() gives, or a game that just finished: { ...cfg, state (solo or not), seat, place, of, done }. */
export function tell({ form, mode, state: s, seat = 0, result, place, of, done, frames, tap }) {
  const f = lower(form), won = place === 1 && of > 1, where = won ? (of > 2 ? `Beat ${WORDS[of - 1]} rivals` : 'Beat one rival') : '', b = s ? board(s) : null, row = b?.rows[seat], n = s ? scoreOf(s, seat) : result[0], N = (x) => x.toLocaleString('en-US'), here = 'on Dux Lanes';
  const marks = (t) => row.cells.reduce((a, c) => a + c.marks.filter((m) => m === t).length, 0), so = done ? '' : ' so far', X = framed(mode) && form !== 'ninepin' && form !== 'texas9' ? [marks('X') && some(marks('X'), 'strike'), marks('/') && some(marks('/'), 'spare')].filter(Boolean).join(', ') : '';
  const five = frames === 5 ? (form === 'ninepin' ? ', 10 throws,' : ' in five frames') : '';
  const t = {
    standard: () => ({ big: N(n), title: `${N(n)} in ${f}`, said: `I bowled ${an(n)} ${N(n)} in ${f}${five}`, sub: X || (form === 'ninepin' ? some(n, 'pin') : `${frames === 5 ? 5 : 10} frames`) }),
    notap: () => ({ big: N(n), title: `${N(n)} in ${tap}-pin no tap`, said: `I bowled ${an(n)} ${N(n)} in ${tap}-pin no tap ${f}${five}`, sub: X || `${tap} counts as all ten` }),
    hunt: () => ({ big: N(n), title: `${N(n)} points in Dux Hunt`, said: `I scored ${N(n)} in Dux Hunt`, sub: `Round ${result ? result[1] : s.p[seat].round}, ${f}` }), derby: () => ({ big: N(n), title: `${some(n, 'strike')} in Strike Derby`, said: `I threw ${some(n, 'strike')} in Strike Derby`, sub: `${n === 1 ? 'Strike' : 'Strikes'}, ${f}` }),
    golf: () => { const card = s.p[seat].card, vs = card.reduce((a, g, i) => a + g - par(form, hole(form, s.seed, i)), 0), best = card.map((g, i) => [g, par(form, hole(form, s.seed, i))]).sort((a, c) => a[0] - a[1] - (c[0] - c[1]))[0]; return { big: N(n), title: `${some(card.length, 'hole')} of bowling golf in ${some(n, 'roll')}`, said: `I played ${some(card.length, 'hole')} of bowling golf in ${some(n, 'roll')}`, sub: card.length ? `${vs ? `${Math.abs(vs)} ${vs < 0 ? 'under' : 'over'} par` : 'Even par'}${best && best[0] < best[1] ? `, best hole: ${golfName(...best).toLowerCase()}` : ''}` : f }; },
    spare: () => ({ big: won ? 'Winner!' : 'S.P.A.R.E.', title: won ? 'A win in S.P.A.R.E.' : 'A game of S.P.A.R.E.', said: won ? 'I won a game of S.P.A.R.E.' : 'I played S.P.A.R.E.', sub: n ? `Finished with ${'SPARE'.slice(0, n).split('').join('.')}` : 'Not one letter' }),
    trip: () => ({ big: n ? money(n) : 'Out', title: won ? `A Road Trip won with ${money(n)}` : n ? `${money(n)} on a Road Trip` : 'Out of gas on a Road Trip', said: won ? `I won a Road Trip, worth ${money(n)},` : n ? `I finished a Road Trip worth ${money(n)}` : 'I ran out of gas on a Road Trip', sub: `${some(result ? result[1] : s.g.own.filter((o) => o === seat).length, 'place')} owned, ${f}` }),
    ville: () => ({ big: some(n, 'pin'), title: won ? 'The new mayor of Duxville' : `${some(n, 'pin')} in Duxville`, said: won ? 'I’m the new mayor of Duxville' : `I got to ${some(n, 'pin')} in Duxville`, sub: `${some(result ? result[1] : s.g.corner.filter((c) => c && (c - 1) % 10 === seat).length, 'alley')} open, ${f}` }),
  }[mode]();
  const cells = row && framed(mode) && form !== 'ninepin' ? row.cells.map((c) => ({ marks: c.marks, sum: c.sum })) : row && mode === 'golf' ? row.cells.map((c) => ({ marks: [`Par ${c.par}`], sum: c.sum })) : [];
  return { ...t, title: t.title + so, said: done ? `${t.said} ${here}.` : `${t.title} so far, ${here}.`, place: where, won, cells, game: mode === 'standard' ? FORMS[form].name : `${mode === 'notap' ? `${tap}-pin no tap` : MODES[mode].name}, ${f}`, dare: won || mode === 'spare' ? 'Your turn' : 'Beat it' };
}
/** The part of an address that opens the front desk with this game already picked. */
const GOOD = { frames: [5, 10], tap: [7, 8, 9], holes: [9, 18], turns: [0, 15, 25], goal: [7, 10] };
export const preset = ({ form, mode, frames, ...o }) => `${form}.${mode}${mode === 'standard' ? `.${frames === 5 ? 5 : 10}` : mode === 'notap' ? `.${o.tap}${frames === 5 ? 5 : ''}` : OPT[mode] ? '.' + o[OPT[mode]] : ''}`;
export function readPreset(v) { const [form, mode, opt] = String(v || '').split('.'); if (!FORMS[form] || !Object.hasOwn(M, mode) || !fits(form, mode)) return null; const long = mode === 'notap' ? { tap: +(opt || '9')[0], frames: opt?.[1] === '5' ? 5 : 10 } : OPT[mode] && opt ? { [OPT[mode]]: +opt } : {}; return { form, mode, ...Object.fromEntries(Object.entries(long).filter(([k, v]) => GOOD[k].includes(v))) }; }
