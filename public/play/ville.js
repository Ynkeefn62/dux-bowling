/*
 * ville.js: Duxville. A town of twenty blocks. Every block makes something you need to open bowling alleys, and first to ten pins runs the town.
 *
 * Bowling picks what the town makes: two balls, each at six random pins, and every block whose number matches the two added together pays
 * everyone with an alley on one of its corners. Knock down the same number twice and you wake the Big Duck, who waddles off to nap on a
 * block of your choice. Nothing gets made while he sleeps there.
 *
 * Same shape as trip.js: want(g) says who does what next, rolled() takes a ball, move() takes a decision and ignores anything not allowed.
 *
 *   Corners are numbered left to right, top to bottom: (WIDE + 1) across. Streets: the ones running across come first, then the ones going down.
 */
import { mix, rng, shuffle, upTo } from './luck.js';

export const WIDE = 4, HIGH = 5, BLOCKS = WIDE * HIGH, CORNERS = (WIDE + 1) * (HIGH + 1), ACROSS = WIDE * (HIGH + 1), STREETS = ACROSS + (WIDE + 1) * HIGH;
export const GOODS = [{ name: 'Maple', color: '#c98a4b' }, { name: 'Rubber', color: '#3f9b6b' }, { name: 'Steel', color: '#7f93b8' }, { name: 'Neon', color: '#e5669f' }, { name: 'Corn', color: '#f3c63f' }];
const BAG = [4, 4, 4, 4, 3]; // blocks of each. The twentieth is the duck pond
export const COST = { lane: [1, 0, 0, 0, 0], alley: [1, 1, 1, 0, 1], sign: [0, 0, 1, 2, 1], flyer: [0, 1, 0, 1, 1] }; // a lane also takes one more of anything
export const FLYERS = [{ k: 'duck', name: 'Duck call', line: 'Send the Big Duck to any block' }, { k: 'open', name: 'Grand opening', line: 'Lay two lanes for free' }, { k: 'truck', name: 'Delivery', line: 'Take any two goods' }, { k: 'frame', name: 'Extra frame', line: 'Bowl two more balls. Everybody collects' }];
const DECK = [0, 0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 9, 9, 9, 9]; // 9 is a trophy: a pin, straight away. A used-up deck is shuffled and starts over, so there is always a way to ten
export const HOLD = 8, LONG = 5, BANK = 3; // goods you can keep between turns; lanes in a row for the longest; what the bank asks for one good
/** How often one ball knocks down 1 to 6 of six random pins, for an ordinary bowler. Measured with the game's own physics. */
const ODDS = { tenpin: [3, 6, 23, 31, 25, 12], duckpin: [11, 20, 30, 23, 11, 5], rbduck: [8, 16, 22, 27, 19, 8], candlepin: [22, 32, 25, 13, 6, 2], ninepin: [10, 24, 30, 19, 14, 3], texas9: [7, 18, 19, 22, 22, 12] };
export const chances = (form) => { const o = ODDS[form] || ODDS.duckpin, t = o.reduce((a, b) => a + b, 0), out = Array(13).fill(0); o.forEach((a, i) => o.forEach((b, j) => { out[i + j + 2] += (a * b) / t / t; })); return out; };

/* ------------------------------------------------------------------ the map */
const C = (x, y) => y * (WIDE + 1) + x, B = (x, y) => (x < 0 || y < 0 || x >= WIDE || y >= HIGH ? -1 : y * WIDE + x);
export const spotOf = (c) => [c % (WIDE + 1), Math.floor(c / (WIDE + 1))];
export const endsOf = (e) => { if (e < ACROSS) { const x = e % WIDE, y = Math.floor(e / WIDE); return [C(x, y), C(x + 1, y)]; } const k = e - ACROSS, x = k % (WIDE + 1), y = Math.floor(k / (WIDE + 1)); return [C(x, y), C(x, y + 1)]; };
export const touching = Array.from({ length: CORNERS }, (_, c) => { const [x, y] = spotOf(c); return [B(x - 1, y - 1), B(x, y - 1), B(x - 1, y), B(x, y)].filter((b) => b >= 0); }); // the blocks a corner touches
const around = Array.from({ length: BLOCKS }, (_, b) => touching.flatMap((t, c) => (t.includes(b) ? [c] : []))), streets = Array.from({ length: CORNERS }, (_, c) => Array.from({ length: STREETS }, (_, e) => e).filter((e) => endsOf(e).includes(c)));
const over = (e, c) => { const [a, b] = endsOf(e); return a === c ? b : a; }, near = streets.map((s, c) => s.map((e) => over(e, c)));
/** Corners with a depot, which trades two of its good for one of anything. Always these five spots on the edge of town; which good is where changes. */
export const DEPOTS = [C(1, 0), C(4, 1), C(0, 3), C(4, 4), C(2, 5)];

/** Lay out a town: goods, numbers that suit this kind of bowling, the pond in the middle somewhere. */
function plan(form, seed) {
  const next = rng(mix(seed, 611)), odds = chances(form), live = odds.map((p, n) => [n, p]).filter(([, p]) => p >= 0.022).sort((a, b) => b[1] - a[1]), want = BLOCKS - 1; let counts = live.map(([n, p]) => [n, Math.sqrt(p)]); const sum = counts.reduce((a, c) => a + c[1], 0);
  counts = counts.map(([n, w]) => [n, Math.max(1, Math.round((w / sum) * want))]); for (let i = 0; counts.reduce((a, c) => a + c[1], 0) !== want; i = (i + 1) % counts.length) { const d = Math.sign(want - counts.reduce((a, c) => a + c[1], 0)); if (counts[i][1] + d >= 1) counts[i][1] += d; }
  const nums = counts.flatMap(([n, k]) => Array(k).fill(n)), goods = BAG.flatMap((k, i) => Array(k).fill(i)), ponds = [B(1, 1), B(2, 1), B(1, 2), B(2, 2), B(1, 3), B(2, 3)]; let best = null, least = 1e9;
  for (let t = 0; t < 60 && least > 0; t++) { // a few tries, and keep the most even one: no two neighbors with the same number, and goods spread around
    const pond = ponds[upTo(ponds.length, next)], G = shuffle(goods, next), M = shuffle(nums, next), land = Array.from({ length: BLOCKS }, (_, b) => (b === pond ? { g: -1, n: 0 } : { g: G.pop(), n: M.pop() })); let bad = 0;
    for (let b = 0; b < BLOCKS; b++) { const x = b % WIDE, y = Math.floor(b / WIDE); for (const o of [B(x + 1, y), B(x, y + 1), B(x + 1, y + 1), B(x - 1, y + 1)]) if (o >= 0) { if (land[b].n && land[b].n === land[o].n) bad += 3; if (land[b].g >= 0 && land[b].g === land[o].g && (o === B(x + 1, y) || o === B(x, y + 1))) bad += 1; } }
    if (bad < least) { least = bad; best = { land, pond }; }
  }
  return { ...best, depots: shuffle([0, 1, 2, 3, 4], next) };
}

/* ------------------------------------------------------------------ reading the board */
export const owner = (g, c) => (g.corner[c] ? ((g.corner[c] - 1) % 10) : -1), signed = (g, c) => g.corner[c] > 10, size = (g, p) => g.hand[p].reduce((a, b) => a + b, 0);
export const alleys = (g, p) => g.corner.flatMap((v, c) => (v && owner(g, c) === p ? [c] : []));
/** Pins, which is what wins. */
export const pinsOf = (g, p) => alleys(g, p).reduce((a, c) => a + (signed(g, c) ? 2 : 1), 0) + g.trophy[p] + (g.longest === p ? 2 : 0);
/** The most of this player's lanes in one unbroken line. Rivals' alleys cut it. */
export function run(g, p) {
  const mineAt = (c) => streets[c].filter((e) => g.lane[e] === p); let best = 0; const walk = (c, used, n) => { best = Math.max(best, n); if (n && owner(g, c) >= 0 && owner(g, c) !== p) return; for (const e of mineAt(c)) if (!used.has(e)) { used.add(e); walk(over(e, c), used, n + 1); used.delete(e); } };
  for (let c = 0; c < CORNERS; c++) if (mineAt(c).length) walk(c, new Set(), 0); return best;
}
/** What the bank asks this player for one good, paid in good i. */
export const rate = (g, p, i) => (DEPOTS.some((c, k) => g.depots[k] === i && owner(g, c) === p) ? 2 : BANK);
const reach = (g, p, c) => streets[c].some((e) => g.lane[e] === p), roomy = (g, c) => !g.corner[c] && near[c].every((o) => !g.corner[o]);
/** Where this player may open an alley. Never next door to another one. While setting up it can be anywhere. */
export const openCorners = (g, p) => Array.from({ length: CORNERS }, (_, c) => c).filter((c) => roomy(g, c) && (g.step === 'place' || reach(g, p, c)));
/** Where this player may lay a lane: from their own alley or lane, and not through somebody else's alley. */
export const openStreets = (g, p) => Array.from({ length: STREETS }, (_, e) => e).filter((e) => { if (g.lane[e] >= 0) return false; if (g.step === 'path') return endsOf(e).includes(g.placed); return endsOf(e).some((c) => owner(g, c) === p || (owner(g, c) < 0 && reach(g, p, c))); });
export const canSign = (g, p) => alleys(g, p).filter((c) => !signed(g, c));
const has = (h, cost) => cost.every((n, i) => h[i] >= n);
/** The spare good a lane would use up: whatever there is most of. -1 if there's none. */
export const spare = (h) => { let k = -1; h.forEach((n, i) => { const v = n - (i === 0 ? 1 : 0); if (v > 0 && (k < 0 || v > h[k] - (k === 0 ? 1 : 0))) k = i; }); return k; };
export const affords = (g, p, what) => (what === 'lane' ? g.hand[p][0] > 0 && spare(g.hand[p]) >= 0 : has(g.hand[p], COST[what]));
/** Who the duck could take a good from on block b. */
export const guests = (g, p, b) => [...new Set(around[b].map((c) => owner(g, c)))].filter((o) => o >= 0 && o !== p && size(g, o) > 0);

/* ------------------------------------------------------------------ playing */
/** With four at the table, going first is an advantage, so everyone else starts with one good in the truck. */
const head = (n, seat, seed) => { const h = [0, 0, 0, 0, 0]; if (n > 3 && seat) h[upTo(5, rng(mix(seed, seat, 41)))]++; return h; };
export function start({ players: n, seed, form = 'duckpin', goal = 10 }) {
  const order = Array.from({ length: n }, (_, i) => i), t = plan(form, seed); return { goal, form, seed, round: 1, who: 0, step: 'place', order: [...order, ...order.reverse()], first: 0, last: [0, 0], land: t.land, duck: t.pond, pond: t.pond, depots: t.depots, corner: Array(CORNERS).fill(0), lane: Array(STREETS).fill(-1), hand: Array.from({ length: n }, (_, i) => head(n, i, seed)), cards: Array.from({ length: n }, () => []), trophy: Array(n).fill(0), deck: shuffle(DECK, rng(mix(seed, 88))), longest: -1, played: 0, free: 0, asked: 0 };
}
export function want(g) { if (g.over) return { over: true, winners: g.over }; return g.step === 'roll' ? { who: g.who, roll: 'six' } : { who: g.who, act: g.step }; }
export function rolled(g, n, all, say) { if (g.step !== 'roll') return; if (!n) { g.step = 'zero'; return; } count(g, n, say); }
function count(g, n, say) {
  if (!g.first) { g.first = n; g.step = 'roll'; say('half', { who: g.who, n }); return; }
  const a = g.first, t = a + n; g.first = 0; g.last = [a, n]; g.step = 'free'; say('sum', { who: g.who, a, b: n, n: t }); pay(g, t, say); if (a === n) { g.step = 'duck'; say('double', { who: g.who, n }); }
}
/** Every block with this number pays. */
function pay(g, t, say) { const got = []; g.land.forEach((l, b) => { if (l.n !== t || b === g.duck) return; for (const c of around[b]) { const p = owner(g, c); if (p < 0) continue; const n = signed(g, c) ? 2 : 1; g.hand[p][l.g] += n; got.push([p, l.g, n, b]); } }); say('make', { n: t, got, nap: g.land.some((l, b) => l.n === t && b === g.duck) }); }
function longest(g, say) { const r = g.hand.map((_, p) => run(g, p)), top = Math.max(...r), had = g.longest; if (had >= 0 && r[had] === top && top >= LONG) return; const w = r.flatMap((x, p) => (x === top ? [p] : [])); g.longest = top >= LONG && w.length === 1 ? w[0] : -1; if (g.longest !== had && g.longest >= 0) say('longest', { who: g.longest, n: top }); }
function check(g, say) { if (pinsOf(g, g.who) >= g.goal) { g.over = [g.who]; g.step = 'over'; say('end', { winners: g.over }); } }
function next(g, say) { g.who++; if (g.who >= g.hand.length) { g.who = 0; g.round++; if (g.round > 60) { const t = g.hand.map((_, p) => pinsOf(g, p)), top = Math.max(...t); g.over = t.flatMap((x, p) => (x === top ? [p] : [])); g.step = 'over'; say('end', { winners: g.over }); return; } } g.step = 'roll'; g.first = 0; g.played = 0; g.asked = 0; say('next', { who: g.who }); }

const whole = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
/** Can p and q swap these? Plus means p gives, minus means p gets. Both sides have to put something in. */
export const fair = (g, p, q, d) => whole(q, 0, g.hand.length - 1) && q !== p && d.length === 5 && d.every((n, i) => whole(n, -20, 20) && g.hand[p][i] >= n && g.hand[q][i] >= -n) && d.some((n) => n > 0) && d.some((n) => n < 0);
export function move(g, [name, a, b, ...r], say) {
  if (g.over) return; const p = g.who, h = g.hand[p], spend = (cost) => cost.forEach((n, i) => { h[i] -= n; });
  if (name === 'luck' && g.step === 'zero') { const n = 1 + Math.floor(rng(mix(g.seed, g.round, p, g.first, 17))() * 6); say('luck', { who: p, n }); count(g, n, say); }
  else if (name === 'again' && g.step === 'zero') g.step = 'roll';
  else if (name === 'put' && g.step === 'place') { if (!openCorners(g, p).includes(a)) return; g.corner[a] = p + 1; g.placed = a; g.step = 'path'; say('alley', { who: p, at: a, free: true }); if (g.order.length <= g.hand.length) { const got = touching[a].filter((x) => g.land[x].g >= 0).map((x) => [p, g.land[x].g, 1, x]); for (const [, i] of got) h[i]++; say('make', { n: 0, got }); } }
  else if (name === 'path' && g.step === 'path') { if (!openStreets(g, p).includes(a)) return; g.lane[a] = p; say('lane', { who: p, at: a, free: true }); g.order.shift(); if (g.order.length) { g.who = g.order[0]; g.step = 'place'; } else { g.who = 0; g.step = 'roll'; } say('next', { who: g.who }); }
  else if (name === 'duck' && g.step === 'duck') { if (!whole(a, 0, BLOCKS - 1) || a === g.duck) return; g.duck = a; const w = guests(g, p, a), v = w.includes(b) ? b : w.length === 1 ? w[0] : w.length ? null : -1; if (v === null) { g.duck = a; } say('nap', { who: p, at: a }); const q = v === null ? w[0] : v; if (q >= 0) { const all = g.hand[q].flatMap((n, i) => Array(n).fill(i)), i = all[Math.floor(rng(mix(g.seed, g.round, p, a, 23, all.length))() * all.length)]; g.hand[q][i]--; h[i]++; say('take', { who: p, from: q, good: i }); } g.step = 'free'; }
  else if (name === 'lay' && g.step === 'lay') { if (a === -1 || !openStreets(g, p).length) { g.free = 0; g.step = 'free'; return; } if (!openStreets(g, p).includes(a)) return; g.lane[a] = p; g.free--; say('lane', { who: p, at: a, free: true }); if (!g.free || !openStreets(g, p).length) { g.free = 0; g.step = 'free'; } longest(g, say); check(g, say); }
  else if (name === 'drop' && g.step === 'drop') { const d = [a, b, ...r]; if (d.length !== 5 || d.some((n, i) => !whole(n, 0, h[i])) || d.reduce((x, y) => x + y, 0) !== size(g, p) - HOLD) return; spend(d); say('drop', { who: p, d }); next(g, say); }
  else if (g.step !== 'free') return;
  else if (name === 'lane') { if (!affords(g, p, 'lane') || !openStreets(g, p).includes(a)) return; const s = spare(h); h[0]--; h[s]--; g.lane[a] = p; say('lane', { who: p, at: a }); longest(g, say); check(g, say); }
  else if (name === 'alley') { if (!affords(g, p, 'alley') || !openCorners(g, p).includes(a)) return; spend(COST.alley); g.corner[a] = p + 1; say('alley', { who: p, at: a }); longest(g, say); check(g, say); }
  else if (name === 'sign') { if (!affords(g, p, 'sign') || !canSign(g, p).includes(a)) return; spend(COST.sign); g.corner[a] += 10; say('sign', { who: p, at: a }); check(g, say); }
  else if (name === 'flyer') { if (!affords(g, p, 'flyer')) return; spend(COST.flyer); if (!g.deck.length) g.deck = shuffle(DECK, rng(mix(g.seed, g.round, 89))); const c = g.deck.pop(); if (c === 9) { g.trophy[p]++; say('trophy', { who: p }); check(g, say); } else { g.cards[p].push(c); say('flyer', { who: p, card: c }); } }
  else if (name === 'use') { const at = g.cards[p].indexOf(a); if (at < 0 || g.played) return; const k = FLYERS[a].k; if (k === 'truck' && !(whole(b, 0, 4) && whole(r[0], 0, 4))) return; if (k === 'open' && !openStreets(g, p).length) return; g.cards[p].splice(at, 1); g.played = 1; say('use', { who: p, card: a }); if (k === 'duck') g.step = 'duck'; else if (k === 'open') { g.free = 2; g.step = 'lay'; } else if (k === 'truck') { h[b]++; h[r[0]]++; say('make', { n: 0, got: [[p, b, 1, -1], [p, r[0], 1, -1]] }); } else g.step = 'roll'; }
  else if (name === 'bank') { if (!whole(a, 0, 4) || !whole(b, 0, 4) || a === b || h[a] < rate(g, p, a)) return; const n = rate(g, p, a); h[a] -= n; h[b]++; say('bank', { who: p, give: a, n, get: b }); }
  else if (name === 'swap') { const d = r.slice(0, 5); d.unshift(b); d.length = 5; if (!fair(g, p, a, d)) return; d.forEach((n, i) => { h[i] -= n; g.hand[a][i] += n; }); say('swap', { who: p, to: a, d }); }
  else if (name === 'done') { if (size(g, p) > HOLD) { g.step = 'drop'; return; } next(g, say); }
}

/* ------------------------------------------------------------------ house players */
/** How good a corner is: how often its blocks pay, a bit more for goods this player can't make yet, and for a depot that would help. */
export function worthOf(g, p, c, odds = chances(g.form)) { const made = new Set(alleys(g, p).flatMap((x) => touching[x].map((b) => g.land[b].g))), here = new Set(); let v = 0; for (const b of touching[c]) { const l = g.land[b]; if (l.g < 0) continue; v += odds[l.n] * (b === g.duck ? 0.7 : 1) * (made.has(l.g) || here.has(l.g) ? 1 : 1.55); here.add(l.g); } return v + (DEPOTS.includes(c) ? 0.05 : 0); }
/** The best corner within a few lanes, and the first street on the way there. */
function goal$(g, p) { let best = null; const seen = new Map(), q = []; for (const e of openStreets(g, p)) for (const c of endsOf(e)) { if (reach(g, p, c) || owner(g, c) === p) continue; q.push([c, e, 1]); } while (q.length) { const [c, e, n] = q.shift(); if (seen.has(c) || n > 3) continue; seen.set(c, n); if (roomy(g, c)) { const v = worthOf(g, p, c) / (0.75 + n * 0.5); if (!best || v > best.v) best = { v, c, e, n }; } if (owner(g, c) >= 0) continue; for (const s of streets[c]) if (g.lane[s] < 0) q.push([over(s, c), e, n + 1]); } return best; }
const lacks = (h, cost) => cost.map((n, i) => Math.max(0, n - h[i]));
/** What this player should work on, best first: [what, cost, where]. */
function plans(g, p) {
  const out = [], spots = openCorners(g, p).sort((a, b) => worthOf(g, p, b) - worthOf(g, p, a)), up = canSign(g, p).sort((a, b) => worthOf(g, p, b) - worthOf(g, p, a)), way = goal$(g, p), h = g.hand[p]; if (spots.length) out.push(['alley', COST.alley, spots[0]]); if (up.length) out.push(['sign', COST.sign, up[0]]);
  if (way && (!spots.length || worthOf(g, p, way.c) > worthOf(g, p, spots[0]) * 1.4)) { const s = [0, 1, 2, 3, 4].sort((a, b) => h[b] - (b === 0 ? 1 : 0) - (h[a] - (a === 0 ? 1 : 0)))[0], cost = [1, 0, 0, 0, 0]; cost[s]++; out.push(['lane', cost, way.e]); } out.push(['flyer', COST.flyer]); return out;
}
/** Would p be glad of this? d: what they'd give up (minus: what they'd get). */
export function likes(g, p, q, d, skill = 'good') { if (pinsOf(g, q) >= g.goal - 2) return false; const h = g.hand[p], now = plans(g, p).slice(0, 2), after = h.map((n, i) => n - d[i]); if (after.some((n) => n < 0)) return false; const need = (x) => Math.min(...now.map(([, cost], k) => lacks(x, cost).reduce((a, b) => a + b, 0) + k * 0.4)), more = after.reduce((a, b) => a + b, 0) - h.reduce((a, b) => a + b, 0), better = need(h) - need(after); return better > 0.5 ? more >= -1 : better > -0.1 && more >= (skill === 'pro' ? 2 : 1); }
/** Something to ask another player for: one of theirs for one or two of ours. */
export function idea(g, p, rand = Math.random) { const [plan] = plans(g, p); if (!plan) return null; const h = g.hand[p], miss = lacks(h, plan[1]), total = miss.reduce((a, b) => a + b, 0); if (total < 1 || total > 2) return null; const get = miss.findIndex((n) => n > 0), extra = [0, 1, 2, 3, 4].filter((i) => i !== get && h[i] > plan[1][i]).sort((a, b) => h[b] - plan[1][b] - (h[a] - plan[1][a])); if (!extra.length) return null; const d = [0, 0, 0, 0, 0]; d[extra[0]] = 1; d[get] = -1; const q = shuffle(g.hand.flatMap((_, i) => (i === p ? [] : [i])), rand).filter((i) => g.hand[i][get] > 0 && pinsOf(g, i) < g.goal - 2); return q.length ? { q, d } : null; }
export function bot(g, skill = 'good', rand = Math.random) {
  const p = g.who, h = g.hand[p], odds = chances(g.form), pick = (list, f) => list.map((x) => [f(x) * (skill === 'easy' ? 0.6 + rand() * 0.8 : 0.94 + rand() * 0.12), x]).sort((a, b) => b[0] - a[0])[0]?.[1];
  if (g.step === 'zero') return ['luck']; if (g.step === 'place') return ['put', pick(openCorners(g, p), (c) => worthOf(g, p, c, odds))];
  if (g.step === 'path') return ['path', pick(openStreets(g, p), (e) => { const c = over(e, g.placed); return 0.01 + Math.max(...near[c].filter((x) => x !== g.placed).map((x) => (roomy(g, x) ? worthOf(g, p, x, odds) : 0))); })];
  if (g.step === 'duck') { const rank = g.hand.map((_, i) => pinsOf(g, i)), b = pick(Array.from({ length: BLOCKS }, (_, x) => x).filter((x) => x !== g.duck), (x) => { let v = 0.05; for (const c of around[x]) { const o = owner(g, c); if (o < 0) continue; v += (o === p ? -2.5 : 1 + rank[o] * 0.15) * odds[g.land[x].n] * (signed(g, c) ? 2 : 1); } return Math.max(0.001, v + (guests(g, p, x).length ? 0.06 : 0)); }), w = guests(g, p, b).sort((x, y) => rank[y] - rank[x]); return ['duck', b, w[0] ?? -1]; }
  if (g.step === 'lay') { const w = goal$(g, p); return ['lay', w ? w.e : openStreets(g, p)[0] ?? -1]; }
  if (g.step === 'drop') { const d = [0, 0, 0, 0, 0], left = [...h]; for (let n = size(g, p) - HOLD; n > 0; n--) { const i = left.indexOf(Math.max(...left)); left[i]--; d[i]++; } return ['drop', ...d]; }
  const todo = plans(g, p); for (const [what, cost, at] of todo) if (what !== 'flyer' && affords(g, p, what) && has(h, cost)) return [what, at];
  if (!g.played && g.cards[p].length) { const c = g.cards[p], main = todo[0]; if (c.includes(2) && main) { const m = lacks(h, main[1]), t = m.reduce((a, b) => a + b, 0); if (t && t <= 2) { const l = m.flatMap((n, i) => Array(n).fill(i)); return ['use', 2, l[0], l[1] ?? 3]; } } if (c.includes(1) && (goal$(g, p) || run(g, p) >= LONG - 2) && openStreets(g, p).length) return ['use', 1]; if (c.includes(3)) return ['use', 3]; if (c.includes(0) && (touchingMine(g, p, g.duck) || rand() < 0.4)) return ['use', 0]; }
  for (const [what, cost, at] of todo) { const m = lacks(h, cost); if (!m.some(Boolean)) continue; const left = h.map((n, i) => n - cost[i]); let can = 0; const give = []; for (let i = 0; i < 5; i++) { let n = Math.max(0, left[i]); while (n >= rate(g, p, i)) { n -= rate(g, p, i); can++; give.push(i); } } if (can >= m.reduce((a, b) => a + b, 0) && (what !== 'flyer' || size(g, p) >= 6)) return ['bank', give[0], m.findIndex((n) => n > 0)]; void at; }
  if (affords(g, p, 'flyer') && (size(g, p) >= 5 || rand() < 0.35)) return ['flyer']; return ['done'];
}
const touchingMine = (g, p, b) => around[b].some((c) => owner(g, c) === p);
