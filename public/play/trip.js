/*
 * trip.js: Road Trip. Drive the loop, buy the bowling alleys along the way, and charge a cover when rivals pull in.
 *
 * Bowling is what moves you: six random pins are set, and you drive as many stops as you knock down. A few stops ask for a ball of their
 * own: a flat tire (hit the one spare pin and you're rolling again) and the strike pot (one ball at a full rack for everything in it).
 *
 * Plain data in, plain data out, like rules.js. A game is g, and three things can happen to it:
 *   want(g)          whose turn it is and what for: { who, roll: 'six' | 'one' | 'all' } or { who, act: 'zero' | 'buy' | 'free' | 'owe' } or { over, winners }
 *   rolled(g, n, all, say)   a ball knocked down n pins (all: every pin that was set)
 *   move(g, [name, ...numbers], say)   somebody decided something. Anything that isn't allowed is simply ignored
 * say(kind, details) tells the board what to show. bot(g, skill, rand) is how house players decide.
 */
import { mix, rng, shuffle } from './luck.js';

export const REGIONS = [
  { name: 'The Shore', color: '#2f86c9', build: 40 },
  { name: 'Corn Country', color: '#dc9a27', build: 60 },
  { name: 'Big Pines', color: '#23804f', build: 90 },
  { name: 'Red Rock', color: '#c4472d', build: 120 },
  { name: 'Neon City', color: '#8b3fb5', build: 170 },
];
/** The loop, in driving order. price, and the cover you charge before anything is built. */
export const STOPS = [
  { k: 'home', name: 'Home' }, { k: 'alley', r: 0, name: 'Sandy Shoe Lanes', price: 70, fee: 16 }, { k: 'alley', r: 0, name: 'Pelican Pockets', price: 80, fee: 18 }, { k: 'mail', name: 'Postcard' }, { k: 'alley', r: 0, name: 'Salty Gutters', price: 90, fee: 20 },
  { k: 'diner', name: 'Pie Stop Diner', price: 120 }, { k: 'alley', r: 1, name: 'Scarecrow Lanes', price: 120, fee: 26 }, { k: 'alley', r: 1, name: 'The Buttered Bowl', price: 130, fee: 28 }, { k: 'flat', name: 'Flat tire' }, { k: 'alley', r: 1, name: 'Silo Spinners', price: 140, fee: 30 },
  { k: 'mail', name: 'Postcard' }, { k: 'alley', r: 2, name: 'Owl Night Lanes', price: 170, fee: 36 }, { k: 'alley', r: 2, name: 'Moose Loose Bowl', price: 180, fee: 38 }, { k: 'diner', name: 'The Blue Spoon', price: 120 }, { k: 'alley', r: 2, name: 'Syrup Slide Lanes', price: 190, fee: 40 },
  { k: 'pot', name: 'Strike pot' }, { k: 'alley', r: 3, name: 'Coyote Split', price: 220, fee: 46 }, { k: 'alley', r: 3, name: 'Dusty Boot Bowl', price: 230, fee: 48 }, { k: 'trap', name: 'Speed trap' }, { k: 'alley', r: 3, name: 'Tumblepin Lanes', price: 240, fee: 50 },
  { k: 'mail', name: 'Postcard' }, { k: 'alley', r: 4, name: 'The Electric Duck', price: 300, fee: 66 }, { k: 'diner', name: 'Midnight Waffles', price: 120 }, { k: 'alley', r: 4, name: 'Moonbeam Palace', price: 330, fee: 74 },
];
export const N = STOPS.length, UPGRADES = ['', 'More lanes', 'Snack bar', 'Neon sign'], TIMES = [1, 3, 5, 8];
export const START = 650, HEAD = 80, GAS = 180, ALL_SIX = 25, TOW = 40, FINE = 15, POT = 100, PLATE = 12; // HEAD: extra for each driver who starts later, because going first is an advantage. PLATE: a diner bill, for each pin you just knocked down
const inRegion = REGIONS.map((_, r) => STOPS.flatMap((s, i) => (s.r === r ? [i] : []))), DINERS = STOPS.flatMap((s, i) => (s.k === 'diner' ? [i] : []));
export const region = (r) => inRegion[r];

/** Postcards. go(g, p, say) does what it says. */
export const MAIL = [
  { t: 'Your lucky towel was in the glove box all along.', d: 'Collect $50', go: (g, p, say) => get(g, p, 50, say) },
  { t: 'Shoe rental refund. They only charged you for two left feet.', d: 'Collect $40', go: (g, p, say) => get(g, p, 40, say) },
  { t: 'You found a wallet and gave it back.', d: 'Collect a $60 reward', go: (g, p, say) => get(g, p, 60, say) },
  { t: 'Snacks for the whole team. All of them were nachos.', d: 'Pay $30 into the strike pot', go: (g, p, say) => bill(g, p, 30, -1, say) },
  { t: 'You backed into a giant fiberglass donut.', d: 'Pay $45 into the strike pot', go: (g, p, say) => bill(g, p, 45, -1, say) },
  { t: 'League night! Your places are packed.', d: 'Collect $15 for every alley you own', go: (g, p, say) => get(g, p, 15 * mine(g, p).filter((i) => STOPS[i].k === 'alley').length, say) },
  { t: 'The ball returns are jammed at all your places.', d: 'Pay $10 for every alley you own', go: (g, p, say) => bill(g, p, 10 * mine(g, p).filter((i) => STOPS[i].k === 'alley').length, -1, say) },
  { t: 'Tailwind all the way.', d: 'Drive on to the next diner', go: (g, p, say) => drive(g, p, ahead(g, p, (i) => STOPS[i].k === 'diner'), say) },
  { t: 'A local tells you about a place that just came up for sale.', d: 'Drive on to the next alley nobody owns', go: (g, p, say) => { const n = ahead(g, p, (i) => STOPS[i].k === 'alley' && g.own[i] < 0); if (n) drive(g, p, n, say); } },
  { t: 'Wrong turn at the world’s largest rocking chair.', d: 'Go back 2 stops', go: (g, p, say) => drive(g, p, -2, say) },
  { t: 'There’s a nail in the road, and you found it.', d: 'You have a flat', go: (g, p, say) => { g.flat[p] = 1; say('flat', { who: p }); } },
  { t: 'Word gets around about the strike pot.', d: 'The bank adds $60 to it', go: (g, p, say) => { g.pot += 60; say('pot', { n: 60 }); } },
  { t: 'Your bowling shirt won best dressed.', d: 'Every rival gives you $15', go: (g, p, say) => { for (const k of still(g)) if (k !== p) { const n = Math.min(15, g.cash[k]); g.cash[k] -= n; g.cash[p] += n; if (n) say('pay', { from: k, to: p, n, why: 'shirt' }); } } },
  { t: 'Whoever is having a rough trip could use some gas.', d: 'The driver with the least cash gets $50 from the bank', go: (g, p, say) => { const k = still(g).sort((a, b) => g.cash[a] - g.cash[b])[0]; get(g, k, 50, say); } },
  { t: 'Bowl for your gas money.', d: 'Collect $15 for every pin you just knocked down', go: (g, p, say) => get(g, p, 15 * g.last, say) },
  { t: 'Road closed. Forty ducks are crossing.', d: 'Collect $20 for being patient', go: (g, p, say) => get(g, p, 20, say) },
];

/* ------------------------------------------------------------------ reading the board */
export const mine = (g, p) => g.own.flatMap((o, i) => (o === p ? [i] : []));
const still = (g) => g.out.flatMap((o, i) => (o ? [] : [i]));
/** Who runs a region: whoever owns more than half of it. -1 for nobody. */
export function boss(g, r) { const all = inRegion[r]; for (let p = 0; p < g.cash.length; p++) if (all.filter((i) => g.own[i] === p).length * 2 > all.length) return p; return -1; }
/** In a game with no last turn, covers go up by half every eight rounds, so somebody does run dry. */
export const rush = (g) => (g.turns ? 1 : 1 + 0.5 * Math.floor((g.round - 1) / 8));
/** What it costs to pull in at stop i with a roll of n. */
export function cover(g, i, n = g.last) { const s = STOPS[i], o = g.own[i]; if (o < 0) return 0; const fee = s.k === 'diner' ? PLATE * Math.max(1, n) * DINERS.filter((d) => g.own[d] === o).length : s.fee * (g.up[i] ? TIMES[g.up[i]] : boss(g, s.r) === o ? 2 : 1); return Math.round(fee * rush(g)); }
/** What everything a player has is worth: cash, what they paid for each place, and what they built. */
export const worthOf = (g, p) => g.cash[p] + mine(g, p).reduce((a, i) => a + STOPS[i].price + (g.up[i] ? g.up[i] * REGIONS[STOPS[i].r].build : 0), 0);
/** What the bank pays for a place, or for the last thing built there. Half, either way. */
export const back = (g, i) => (g.up[i] ? REGIONS[STOPS[i].r].build / 2 : STOPS[i].price / 2);
const raise = (g, p) => g.cash[p] + mine(g, p).reduce((a, i) => a + STOPS[i].price / 2 + (g.up[i] ? (g.up[i] * REGIONS[STOPS[i].r].build) / 2 : 0), 0);
/** Places this player could build on right now. */
export const buildable = (g, p) => mine(g, p).filter((i) => STOPS[i].k === 'alley' && g.up[i] < 3 && boss(g, STOPS[i].r) === p && g.cash[p] >= REGIONS[STOPS[i].r].build);
const ahead = (g, p, ok) => { for (let n = 1; n < N; n++) if (ok((g.at[p] + n) % N)) return n; return 0; };

/* ------------------------------------------------------------------ playing */
/** players: how many. turns: how many each, or 0 to play until one driver is left. */
export function start({ players, seed, turns = 15 }) {
  const Z = (v) => Array(players).fill(v); return { turns, round: 1, who: 0, step: 'roll', last: 0, at: Z(0), cash: Z(START).map((c, k) => c + k * HEAD), out: Z(0), flat: Z(0), own: Array(N).fill(-1), up: Array(N).fill(0), pot: POT, deck: shuffle(MAIL.map((_, i) => i), rng(mix(seed, 31))), drawn: 0, owe: null, seed };
}
export function want(g) {
  if (g.over) return { over: true, winners: g.over }; if (g.step === 'owe') return { who: g.owe.from, act: 'owe' }; if (g.step === 'flat') return { who: g.who, roll: 'one' }; if (g.step === 'pot') return { who: g.who, roll: 'all' }; return g.step === 'roll' ? { who: g.who, roll: 'six' } : { who: g.who, act: g.step };
}

/** A ball. n: pins down. all: that was all of them. */
export function rolled(g, n, all, say) {
  const p = g.who;
  if (g.step === 'flat') { g.flat[p] = 0; g.step = 'roll'; if (n) say('fixed', { who: p }); else { say('tow', { who: p, n: TOW }); bill(g, p, TOW, -1, say); } return; }
  if (g.step === 'pot') { g.step = 'free'; if (all) { const n1 = g.pot; g.cash[p] += n1; g.pot = POT; say('jackpot', { who: p, n: n1 }); } else if (n) { say('scraps', { who: p, pins: n }); get(g, p, n * 5, say); } else say('nopot', { who: p }); return; }
  if (g.step !== 'roll') return; if (!n) { g.step = 'zero'; return; } go(g, n, all, say);
}
function go(g, n, all, say) { const p = g.who; g.last = n; g.step = 'free'; if (all) { g.cash[p] += ALL_SIX; say('allsix', { who: p, n: ALL_SIX }); } drive(g, p, n, say); }
function get(g, p, n, say) { if (n > 0) { g.cash[p] += n; say('get', { who: p, n }); } }
/** Drive n stops (or back up), then do whatever the stop says. */
function drive(g, p, n, say) {
  if (!n) return; const from = g.at[p], to = (((from + n) % N) + N) % N; g.at[p] = to; say('drive', { who: p, from, n }); if (n > 0 && from + n >= N) { g.cash[p] += GAS; say('gas', { who: p, n: GAS }); }
  const s = STOPS[to], o = g.own[to]; if (s.price) { if (o < 0) { if (g.cash[p] >= s.price) g.step = 'buy'; else say('short', { who: p, at: to }); } else if (o !== p && !g.out[o]) bill(g, p, cover(g, to), o, say, to); else say('own', { who: p, at: to }); return; }
  if (s.k === 'home') { say('home', { who: p }); get(g, p, 50, say); } else if (s.k === 'flat') { g.flat[p] = 1; say('flat', { who: p }); } else if (s.k === 'pot') { g.step = 'pot'; say('potstop', { who: p, n: g.pot }); } else if (s.k === 'trap') { say('trap', { who: p, pins: g.last }); bill(g, p, FINE * g.last, -1, say); } else if (s.k === 'mail') { if (g.drawn >= g.deck.length) { g.drawn = 0; g.deck = shuffle(g.deck, rng(mix(g.seed, g.round, 77))); } const c = g.deck[g.drawn++]; say('mail', { who: p, card: c }); MAIL[c].go(g, p, say); }
}
/** p owes n. to: another driver, or -1 for the strike pot. Paid on the spot if they have it; otherwise they have to sell something first. */
function bill(g, p, n, to, say, at = -1) { if (n <= 0) return; if (g.cash[p] >= n) return settle(g, p, n, to, say, at); if (raise(g, p) < n) return bust(g, p, to, say, n); g.owe = { from: p, n, to, at, then: g.step }; g.step = 'owe'; say('owe', { who: p, n, to }); }
function settle(g, p, n, to, say, at) { g.cash[p] -= n; if (to >= 0) g.cash[to] += n; else g.pot += n; say('pay', { from: p, to, n, at }); }
/** Out of gas for good. Whoever they owed gets what is left, and their places go back up for sale. */
function bust(g, p, to, say, n) { const left = raise(g, p); for (const i of mine(g, p)) { g.own[i] = -1; g.up[i] = 0; } g.cash[p] = 0; if (to >= 0) g.cash[to] += left; else g.pot += left; g.out[p] = 1; g.flat[p] = 0; g.owe = null; g.step = 'free'; say('bust', { who: p, to, n, left }); if (still(g).length === 1) return end(g, say); if (p === g.who) next(g, say); }
function next(g, say) {
  let k = g.who; do { k++; if (k >= g.cash.length) { k = 0; g.round++; if (g.turns && g.round > g.turns) { g.round = g.turns; return end(g, say); } } } while (g.out[k]); g.who = k; g.step = g.flat[k] ? 'flat' : 'roll'; g.last = 0; g.dealt = 0; say('next', { who: k });
}
function end(g, say) { const t = g.cash.map((_, p) => (g.out[p] ? -1 : worthOf(g, p))), top = Math.max(...t); g.over = t.flatMap((x, p) => (x === top ? [p] : [])); g.step = 'over'; say('end', { winners: g.over }); }

const bits = (m) => STOPS.flatMap((_, i) => ((m >> i) & 1 ? [i] : [])), whole = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
/** Is this swap possible? p gives the places in `out` and `cash` dollars (less than nothing means asking for money); q gives the places in `back`. */
export function fair(g, p, q, out, into, cash) { if (!whole(q, 0, g.cash.length - 1) || q === p || g.out[q] || !whole(out, 0, (1 << N) - 1) || !whole(into, 0, (1 << N) - 1) || !whole(cash, -99999, 99999) || !(out || into)) return false; return bits(out).every((i) => g.own[i] === p && !g.up[i]) && bits(into).every((i) => g.own[i] === q && !g.up[i]) && g.cash[p] >= cash && g.cash[q] >= -cash; }
export function move(g, [name, a, b, c, d], say) {
  const p = want(g).who; if (g.over) return;
  if (name === 'luck' && g.step === 'zero') { const n = 1 + Math.floor(rng(mix(g.seed, g.round, p, 5, g.at[p]))() * 6); say('luck', { who: p, n }); go(g, n, false, say); }
  else if (name === 'again' && g.step === 'zero') g.step = 'roll';
  else if (name === 'buy' && g.step === 'buy') { const i = g.at[p]; g.cash[p] -= STOPS[i].price; g.own[i] = p; g.step = 'free'; say('buy', { who: p, at: i, n: STOPS[i].price }); const r = STOPS[i].r; if (r !== undefined && boss(g, r) === p && inRegion[r].filter((x) => g.own[x] === p).length === Math.floor(inRegion[r].length / 2) + 1) say('run', { who: p, r }); }
  else if (name === 'pass' && g.step === 'buy') { say('pass', { who: p, at: g.at[p] }); g.step = 'free'; }
  else if (name === 'up' && g.step === 'free') { if (!buildable(g, p).includes(a)) return; const cost = REGIONS[STOPS[a].r].build; g.cash[p] -= cost; g.up[a]++; say('up', { who: p, at: a, n: cost, level: g.up[a] }); }
  else if (name === 'sell' && (g.step === 'free' || g.step === 'owe')) { if (g.own[a] !== p) return; const n = back(g, a); g.cash[p] += n; if (g.up[a]) { g.up[a]--; say('strip', { who: p, at: a, n }); } else { g.own[a] = -1; say('sell', { who: p, at: a, n }); } }
  else if (name === 'pay' && g.step === 'owe' && g.cash[p] >= g.owe.n) { const { n, to, at, then } = g.owe; g.owe = null; g.step = then === 'owe' ? 'free' : then; settle(g, p, n, to, say, at); }
  else if (name === 'deal' && g.step === 'free') { if (!fair(g, p, a, b, c, d)) return; for (const i of bits(b)) g.own[i] = a; for (const i of bits(c)) g.own[i] = p; g.cash[p] -= d; g.cash[a] += d; g.dealt = (g.dealt || 0) + 1; say('deal', { who: p, to: a, out: bits(b), into: bits(c), n: d }); }
  else if (name === 'done' && g.step === 'free') next(g, say);
}

/* ------------------------------------------------------------------ house players */
/** What a set of places is really worth to someone: more if it lets them run a region, or stops a rival from doing so. */
function value(g, p, i, own = g.own) { const s = STOPS[i]; if (s.k === 'diner') return s.price * (DINERS.some((d) => d !== i && own[d] === p) ? 1.7 : 1.1); const all = inRegion[s.r], have = all.filter((x) => x !== i && own[x] === p).length, need = Math.floor(all.length / 2) + 1; return s.price * (have + 1 === need ? 2.3 : have >= need ? 1.35 : all.some((x) => x !== i && own[x] >= 0 && own[x] !== p && all.filter((y) => own[y] === own[x]).length + 1 === need) ? 1.5 : 1.05); }
const holding = (g, p, own) => own.reduce((a, o, i) => (o === p ? a + value(g, p, i, own) : a), 0);
/** Would q take this deal? */
export function likes(g, q, p, out, into, cash, nerve = 1.08) { if (!fair(g, p, q, out, into, cash)) return false; const own = [...g.own]; for (const i of bits(out)) own[i] = q; for (const i of bits(into)) own[i] = p; const gain = holding(g, q, own) - holding(g, q, g.own) + cash, theirs = holding(g, p, own) - holding(g, p, g.own) - cash; return gain > 8 && gain * nerve >= theirs * 0.55; }
/** A deal worth offering: one place for another, with some cash to even it out. null if nothing helps both. */
export function idea(g, p, rand) {
  let best = null; for (const q of still(g)) { if (q === p) continue; for (const i of mine(g, q)) { if (g.up[i] || STOPS[i].k !== 'alley') continue; const all = inRegion[STOPS[i].r], need = Math.floor(all.length / 2) + 1; if (all.filter((x) => g.own[x] === p).length + 1 !== need) continue; // it would put us in charge
    for (const j of [null, ...mine(g, p).filter((x) => !g.up[x] && STOPS[x].r !== STOPS[i].r)]) { const out = j === null ? 0 : 1 << j, ask = Math.round((STOPS[i].price * (j === null ? 1.9 : 1.25) - (j === null ? 0 : STOPS[j].price)) / 10) * 10, cash = Math.min(g.cash[p] - 80, ask); if (cash < -200 || (j === null && cash < ask) || !fair(g, p, q, out, 1 << i, cash)) continue; const own = [...g.own]; if (j !== null) own[j] = q; own[i] = p; const gain = holding(g, p, own) - holding(g, p, g.own) - cash; if (gain > 20 && likes(g, q, p, out, 1 << i, cash) && (!best || gain > best.gain)) best = { gain, q, do: ['deal', q, out, 1 << i, cash] }; } } }
  return best && rand() < 0.75 ? best : null;
}
/** The next thing to sell when money is owed: whatever hurts least. */
export const cheapest = (g, p) => mine(g, p).sort((a, b) => (g.up[a] > 0) - (g.up[b] > 0) || value(g, p, a) - value(g, p, b))[0];
export function bot(g, skill = 'good', rand = Math.random) {
  const w = want(g), p = w.who, danger = Math.max(0, ...still(g).filter((k) => k !== p).flatMap((k) => mine(g, k).map((i) => cover(g, i, 4)))), keep = { easy: 0.25, good: 0.5, pro: 0.55 }[skill] * danger + 45;
  if (w.act === 'zero') return ['luck']; if (w.act === 'owe') return g.cash[p] >= g.owe.n ? ['pay'] : ['sell', cheapest(g, p)];
  if (w.act === 'buy') { const i = g.at[p], v = value(g, p, i) / STOPS[i].price; return g.cash[p] - STOPS[i].price >= (v > 2 ? 0 : keep / (v > 1.3 ? 2 : 1)) && (skill !== 'easy' || rand() < 0.85) ? ['buy'] : ['pass']; }
  if (!g.dealt && skill !== 'easy') { const d = idea(g, p, rand); if (d) return d.do; }
  const up = buildable(g, p).filter((i) => g.cash[p] - REGIONS[STOPS[i].r].build >= keep).sort((a, b) => (STOPS[b].fee * (TIMES[g.up[b] + 1] - (g.up[b] ? TIMES[g.up[b]] : 2))) / REGIONS[STOPS[b].r].build - (STOPS[a].fee * (TIMES[g.up[a] + 1] - (g.up[a] ? TIMES[g.up[a]] : 2))) / REGIONS[STOPS[a].r].build)[0]; if (up !== undefined && (skill !== 'easy' || rand() < 0.6)) return ['up', up]; return ['done'];
}
