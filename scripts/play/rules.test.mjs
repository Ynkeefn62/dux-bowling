// node scripts/play/rules.test.mjs : checks scoring for every form and every Dux game
import { ball, board, ballNow, frameTotals, golfName, hole, huntRound, maxLeft, newGame, par, pick, replay, scoreOf, soFar, stop, PERFECT } from '../../public/play/rules.js';
import { FORMS, FORM_KEYS, count, isSplit, leafName, list, maskOf } from '../../public/play/forms.js';
let bad = 0, n = 0; const ok = (name, got, want = true) => { n++; const a = JSON.stringify(got), b = JSON.stringify(want); if (a !== b) { bad++; console.log('FAIL', name, 'got', a, 'want', b); } };
const P = (k) => Array.from({ length: k }, (_, i) => ({ id: 'p' + i, name: 'P' + i })), game = (form, mode = 'standard', k = 1, x = {}) => newGame({ form, mode, seed: 5, players: P(k), ...x });
/** knock down this many pins (from the low end) with the next ball */
const hit = (s, d) => { const up = list(s.set), left = maskOf(up.slice(d)); return ball(s, { standing: left, wood: [], gutter: d === 0 }); };
const run = (s, downs) => { const ev = []; for (const d of downs) { const r = hit(s, d); s = r.state; ev.push(...r.events); } return { s, ev }; };
const all = (f) => FORMS[f].n;

/* perfect games */
for (const [f, want] of [['tenpin', 300], ['duckpin', 300], ['rbduck', 300], ['candlepin', 300], ['fivepin', 450]]) { const r = run(game(f), Array(12).fill(all(f))); ok(f + ' perfect', [r.s.phase, scoreOf(r.s, 0)], ['over', want]); }
ok('five frames of strikes', scoreOf(run(game('tenpin', 'standard', 1, { frames: 5 }), Array(7).fill(10)).s, 0), 150);
/* tenpin: a full written-out game (from a standard scoring guide): X 7/ 9- X -8 8/ -6 X X X81 = 167 */
{ const r = run(game('tenpin'), [10, 7, 3, 9, 0, 10, 0, 8, 8, 2, 0, 6, 10, 10, 10, 8, 1]); ok('tenpin worked example', frameTotals('tenpin', r.s.p[0].frames, 10), [20, 39, 48, 66, 74, 84, 90, 120, 148, 167]); ok('marks', board(r.s).rows[0].cells.map((c) => c.marks.join('')), ['X', '7/', '9–', 'X', '–8', '8/', '–6', 'X', 'X', 'X81']); }
ok('tenpin all nines and spares', scoreOf(run(game('tenpin'), [...Array(10).fill([9, 1]).flat(), 9]).s, 0), 190);
ok('tenpin open tenth ends at two', run(game('tenpin'), Array(20).fill(4)).s.phase, 'over'); ok('tenpin 4s', scoreOf(run(game('tenpin'), Array(20).fill(4)).s, 0), 80);
/* duckpin: three balls, no bonus for ten in three */
{ const r = run(game('duckpin'), Array(10).fill([5, 3, 2]).flat()); ok('duckpin ten in three', [r.s.phase, scoreOf(r.s, 0)], ['over', 100]); }
{ const r = run(game('duckpin'), [10, 3, 4, 1, ...Array(24).fill(0)]); ok('duckpin strike counts two balls', frameTotals('duckpin', r.s.p[0].frames, 10).slice(0, 2), [17, 25]); }
{ const r = run(game('duckpin'), [6, 4, 3, 4, 1, ...Array(24).fill(0)]); ok('duckpin spare counts one ball', frameTotals('duckpin', r.s.p[0].frames, 10).slice(0, 2), [13, 21]); }
{ const r = run(game('duckpin'), [...Array(27).fill(0), 10, 10, 10]); ok('duckpin tenth: three strikes', [r.s.phase, scoreOf(r.s, 0)], ['over', 30]); }
{ const r = run(game('duckpin'), [...Array(27).fill(0), 6, 4, 9]); ok('duckpin tenth: spare then nine', [r.s.phase, scoreOf(r.s, 0)], ['over', 19]); ok('duckpin tenth marks', board(r.s).rows[0].cells[9].marks, ['6', '/', '9']); }
{ const r = run(game('candlepin'), [...Array(27).fill(0), 10, 4, 6]); ok('candlepin tenth: strike then spare', [scoreOf(r.s, 0), board(r.s).rows[0].cells[9].marks], [20, ['X', '4', '/']]); }
/* candlepin keeps its wood between balls, and loses it between boxes */
{ let s = game('candlepin'); s = ball(s, { standing: 0b1111, wood: [[4, 1, 2, 3, 0, 0, 0, 1]], gutter: false }).state; ok('wood stays', [s.wood.length, s.set, s.fresh], [1, 15, false]); s = ball(s, { standing: 0, wood: [[4, 1, 2, 3, 0, 0, 0, 1]] }).state; ok('wood clears on a spare', [s.wood.length, s.set, s.fresh], [0, 1023, true]); }
{ let s = game('duckpin'); s = ball(s, { standing: 0b1111, wood: [[4, 1, 2, 3, 0, 0, 0, 1]] }).state; ok('duckpin clears wood', s.wood.length, 0); }
/* five-pin values: 2 3 5 3 2 */
{ let s = game('fivepin'); s = ball(s, { standing: 0b11011 }).state; ok('five-pin head pin is 5', board(s).rows[0].cells[0].marks, ['5']); s = ball(s, { standing: 0b11000 }).state; ok('left side is 5', board(s).rows[0].cells[0].marks, ['5', '5']); s = ball(s, { standing: 0 }).state; ok('fifteen in three, no bonus', frameTotals('fivepin', s.p[0].frames, 10)[0], 15); }
/* nine-pin: 15 full, 15 clearing */
{ let s = game('ninepin'); for (let i = 0; i < 15; i++) s = hit(s, 9).state; ok('nine-pin half way', [scoreOf(s, 0), ballNow(s).label], [135, 'Clearing']); s = hit(s, 5).state; ok('clearing leaves pins out', count(s.set), 4); s = hit(s, 4).state; ok('cleared resets', [count(s.set), s.fresh], [9, true]); for (let i = 0; i < 13; i++) s = hit(s, 9).state; ok('nine-pin ends at 30', [s.phase, scoreOf(s, 0)], ['over', 135 + 9 + 117]); }
{ let s = game('ninepin', 'standard', 2); for (let i = 0; i < 5; i++) s = hit(s, 6).state; ok('five throws, then the next bowler', [s.turn, s.set], [1, 511]); }
/* Texas: 9 for all nine, 12 for all but the king, pins carry over */
{ let s = game('texas9'); let r = ball(s, { standing: 1 << 4 }); ok('twelve', [scoreOf(r.state, 0), r.events.at(-1).k, r.state.set], [12, 'twelve', 511]); r = ball(r.state, { standing: 0 }); ok('nine', scoreOf(r.state, 0), 21); s = r.state; s = ball(s, { standing: 0b11110000 }).state; s = ball(s, { standing: 0b01110000 }).state; ok('leftovers wait for your next turn', [scoreOf(s, 0), s.set], [21, 0b01110000]); s = ball(s, { standing: 0b00010000 }).state; ok('finish them for 12', scoreOf(s, 0), 33); }
/* turns */
{ let s = game('tenpin', 'standard', 3); s = hit(s, 10).state; ok('strike passes the turn', s.turn, 1); s = hit(s, 4).state; ok('still up', [s.turn, count(s.set)], [1, 6]); s = hit(s, 6).state; ok('spare passes', s.turn, 2); s = hit(s, 0).state; s = hit(s, 0).state; ok('back to the first', [s.turn, s.p[0].frames.length], [0, 2]); }
{ let s = game('tenpin', 'standard', 2); while (s.phase !== 'over') s = hit(s, s.turn === 0 ? 10 : 3).state; ok('winner', [s.winners, scoreOf(s, 0), scoreOf(s, 1)], [[0], 300, 60]); }
ok('best still possible after a strike', maxLeft('tenpin', run(game('tenpin'), [10]).s.p[0].frames, 10), 300); ok('best after a 9 spare', maxLeft('tenpin', run(game('tenpin'), [9, 1]).s.p[0].frames, 10), 290); ok('best after 3 in one ball', maxLeft('duckpin', run(game('duckpin'), [3]).s.p[0].frames, 10), 290);
ok('streaks', run(game('tenpin'), [10, 10, 10]).ev.filter((e) => e.k === 'strike').map((e) => e.row), [1, 2, 3]);
/* Practice */
{ let s = game('tenpin', 'practice'); ok('practice asks for a rack', s.phase, 'pick'); s = pick(s, maskOf([6, 9])); ok('7-10 set', [s.phase, s.set], ['bowl', maskOf([6, 9])]); s = hit(s, 1).state; ok('resets every ball', s.set, maskOf([6, 9])); s = hit(s, 2).state; ok('rate', [board(s).rows[0].total, board(s).rows[0].sub], ['50%', '1 of 2']); s = pick(s, 1); ok('change rack any time', s.set, 1); ok('stop', stop(s).phase, 'over'); }
/* Strike Derby */
{ let s = game('tenpin', 'derby'); s = hit(s, 10).state; ok('strike keeps the count', [s.p[0].left, scoreOf(s, 0)], [10, 1]); for (let i = 0; i < 10; i++) s = hit(s, 9).state; ok('ten misses end it', [s.phase, scoreOf(s, 0)], ['over', 1]); }
{ let s = game('duckpin', 'derby', 3); for (const x of [1, 1, 0]) { for (let i = 0; i < x; i++) s = hit(s, 10).state; for (let i = 0; i < 10; i++) s = hit(s, 2).state; } ok('tie goes to sudden death', [s.phase, s.sudden.alive, s.turn], ['bowl', [0, 1], 0]); s = hit(s, 4).state; s = hit(s, 4).state; ok('nobody strikes: again', [s.sudden.round, s.turn], [2, 0]); s = hit(s, 10).state; ok('one to beat', s.turn, 1); s = hit(s, 9).state; ok('sudden death winner', [s.phase, s.winners], ['over', [0]]); }
/* S.P.A.R.E. */
{ let s = game('duckpin', 'spare', 3); s = pick(s, 1); s = hit(s, 0).state; ok('caller misses: void, next calls', [s.turn, s.phase, s.p.map((x) => x.letters)], [1, 'pick', [0, 0, 0]]); s = pick(s, 6); s = hit(s, 2).state; ok('called, next must match', [s.turn, s.set, s.call.set], [2, 6, true]); s = hit(s, 2).state; ok('matched, then the next', s.turn, 0); let r = hit(s, 1); s = r.state; ok('a letter, and the round is over', [s.p[0].letters, r.events.at(-1).letter, s.turn, s.phase], [1, 'S', 2, 'pick']); }
{ let s = game('tenpin', 'spare', 2); let guard = 0; while (s.phase !== 'over' && guard++ < 200) { if (s.phase === 'pick') s = pick(s, 1); else s = hit(s, s.turn === 0 ? 1 : 0).state; } ok('five letters and out', [s.winners, board(s).rows[1].letters, board(s).rows[1].out], [[0], 'SPARE', true]); }
/* Dux Hunt */
for (const f of FORM_KEYS) for (let r = 1; r < 14; r++) { const R = huntRound(f, 99, r); if (R.waves.reduce((a, w) => a + count(w), 0) !== 10 || R.waves.some((w) => w & ~FORMS[f].all)) ok(`hunt ${f} round ${r} has ten targets`, false); }
{ let s = game('candlepin', 'hunt'), first = s.set; ok('hunt starts with two pins', count(first), 2); while (s.p[0].round === 1 && s.phase !== 'over') s = hit(s, count(s.set)).state; ok('perfect first round', [scoreOf(s, 0), s.p[0].round], [10 * 500 + PERFECT, 2]); while (s.phase !== 'over') s = hit(s, 0).state; ok('miss the bar and it ends', [s.p[0].out, board(s).rows[0].sub], [true, 'Out in round 2']); }
{ let s = game('tenpin', 'hunt', 2); const a = s.set; while (s.turn === 0) s = hit(s, count(s.set)).state; ok('everyone hunts the same waves', s.set, a); }
/* Golf */
{ let s = game('ninepin', 'golf', 2, { holes: 9 }); const h = s.set; s = hit(s, 1).state; ok('golf leaves the rest up', count(s.set), count(h) - 1); s = hit(s, 9).state; ok('next bowler, same hole', [s.turn, s.set, s.p[0].card], [1, h, [2]]); for (let i = 0; i < 6; i++) s = hit(s, 0).state; ok('six rolls and pick up', [s.p[1].card, s.turn, s.hole], [[7], 0, 1]); while (s.phase !== 'over') s = hit(s, 9).state; ok('lowest wins', [s.winners, scoreOf(s, 0), scoreOf(s, 1), s.p[0].card.length], [[0], 10, 15, 9]); }
ok('18 holes', run(game('tenpin', 'golf', 1, { holes: 18 }), Array(18).fill(10)).s.p[0].card.length, 18); ok('names', [golfName(1, 3), golfName(2, 3), golfName(3, 3), golfName(4, 3), golfName(7, 3)], ['Hole in one', 'Birdie', 'Par', 'Bogey', 'Pick up']);
{ const t = {}; for (const f of FORM_KEYS) { t[f] = [0, 0, 0]; for (let i = 0; i < 300; i++) t[f][par(f, hole(f, 11, i)) - 2]++; } console.log('golf pars (2/3/4) by form:', JSON.stringify(t)); }
/* a saved game replays to the same place, in every form and mode */
{ let r = 1; const rnd = () => (r = (r * 48271) % 2147483647) / 2147483647; for (const form of FORM_KEYS) for (const mode of ['standard', 'practice', 'hunt', 'spare', 'derby', 'golf']) { const cfg = { form, mode, seed: 31, players: P(mode === 'practice' ? 1 : 3), frames: 10, holes: 9 }; let s = newGame(cfg); const log = []; let guard = 0; while (s.phase !== 'over' && guard++ < 700) { if (s.phase === 'pick') { const m = 1 + Math.floor(rnd() * FORMS[form].all); log.push({ pick: m }); s = pick(s, m); continue; } if (mode === 'practice' && guard > 30) break; const st = rnd() < 0.3 ? 0 : s.set & Math.floor(rnd() * 1024); log.push({ st }); s = ball(s, { standing: st, wood: [] }).state; board(s); ballNow(s); } const b = replay(cfg, log).state; const strip = (x) => JSON.stringify({ ...x, wood: 0, last: 0 }); if (strip(b) !== strip(s)) ok(`replay ${form} ${mode}`, false); if (mode !== 'practice' && s.phase !== 'over') ok(`${form} ${mode} finishes`, guard, '<700'); n++; } }
/* what bowlers call the pins that are left, and their mirror images */
{ const T = (...p) => maskOf(p.map((x) => x - 1)); for (const [want, ...sets] of [['Greek church', [4, 6, 7, 8, 10], [4, 6, 7, 9, 10]], ['Big five', [2, 4, 6, 7, 10], [3, 4, 6, 7, 10]], ['Dime store', [5, 7], [5, 10]], ['Washout', [1, 2, 10], [1, 3, 7]]]) for (const p of sets) ok(want, leafName('duckpin', T(...p)), want); ok('no name', leafName('duckpin', T(1)), null); }
console.log(bad ? `${bad} of ${n} FAILED` : `all ${n} rules checks pass`); process.exit(bad ? 1 : 0);
