/*
 * road.js: Road Trip on the board (tabletop.js). What each event looks like, and what each decision asks. The rules are in trip.js and
 * the map in boardart.js.
 *
 * Methods named after an event act it out: drive, pay, buy. Methods ending in $ ask for a decision: buy$, free$, owe$.
 */
import { h } from './dom.js';
import { and, says, some, whom, whose } from './words.js';
import { TEAM, along, drawAhead, drawTrip, pic, tripPlan } from './boardart.js';
import { FINE, GAS, MAIL, N, PLATE, REGIONS, STOPS, TIMES, UPGRADES, back, boss, bot, buildable, cheapest, cover, fair, likes, mine, region, rush, worthOf } from './trip.js';
import { money } from './rules.js';
import { sheet } from './sheets.js';
import { sound } from './sound.js';

const POT = STOPS.findIndex((s) => s.k === 'pot'), mod = (n) => ((n % N) + N) % N, bits = (m) => STOPS.flatMap((_, i) => ((m >> i) & 1 ? [i] : []));
const ICON = (s) => (s.k === 'alley' ? 'alley' : s.k);

export class Road {
  constructor(T) { this.T = T; this.app = T.app; this.on = {}; }
  get s() { return this.app.state; }
  get how() {
    const s = this.s; return { title: 'Road Trip', lines: [['frame', 'Six random pins are set for every ball. Knock down four, and you drive four stops.'], ['coin', 'Pull in at an alley or a diner nobody owns and you can buy it. From then on, rivals who stop there pay you.'], ['sign', 'Own more than half of a region and you run it. Covers there double, and you can build them higher.'], ['flat', 'Miss all six and you choose: bowl at them again, or take a random number.'], ['trophy', s.turns ? `After ${s.turns} turns each, whoever is worth the most wins. Cash, places and buildings all count.` : 'The last driver with money left wins. Covers go up every eight rounds, so nobody can drive forever.']] };
  }

  /* ---- the picture */
  plan(box, turned) { this.L = tripPlan(box, turned); }
  total(k) { const g = this.T.v; return g.out[k] ? 'Out' : money(g.cash[k]); }
  sub(k) { const g = this.T.v, n = mine(g, k).length; return g.out[k] ? 'Out of gas' : this.T.wide ? `${some(n, 'place')}, worth ${money(worthOf(g, k))}` : some(n, 'place'); }
  /** Where a player's stand-up is standing. Drivers at the same stop line up side by side. */
  spot(k) { if (this.on[k]) return this.on[k]; const g = this.T.v, here = g.at.flatMap((s, p) => (s === g.at[k] && !g.out[p] && !this.on[p] ? [p] : [])), n = here.length, gap = Math.min(23, 62 / n), [x, y] = this.L.at[g.at[k]]; return [x + (here.indexOf(k) - (n - 1) / 2) * gap * this.L.u, y + 11 * this.L.u]; }
  draw(c, k, t) { const T = this.T, g = T.v, u = this.L.u; drawTrip(c, this.L, g, { t, k, glow: T.glow, names: this.L.cw > 118, who: T.letters }); g.at.map((_, p) => [p, ...this.spot(p)]).filter(([p]) => !g.out[p]).sort((a, b) => a[2] - b[2] || (a[0] === g.who) - (b[0] === g.who)).forEach(([p, x, y]) => T.figure(c, k, p, x, y, 68 * u, p === g.who && !this.on[p] ? Math.abs(Math.sin(t * 3.2)) * 3 * u : 0)); if (this.ahead) drawAhead(c, this.L, this.ahead); }
  spots() { const g = this.T.v; this.T.lay(STOPS.map((s, i) => ({ x: this.L.at[i][0], y: this.L.at[i][1], r: Math.min(30 * this.L.u + 4, 46), label: `${s.name}. ${this.line(i, g)}`, hot: this.T.glow?.includes(i), on: () => this.card(i) }))); }
  /** One line about a stop. */
  line(i, g = this.s.g) { const s = STOPS[i], o = g.own[i]; if (s.price) return o < 0 ? `For sale, ${money(s.price)}` : s.k === 'diner' ? `${says(this.T.name(o), 'owns')} it. ${money(cover(g, i, 1))} for every pin` : `${says(this.T.name(o), 'owns')} it. Cover ${money(cover(g, i, 1))}`; return { home: `Collect ${money(GAS)} each time you pass, and $50 more for stopping`, mail: 'Take the top postcard and do what it says', flat: 'Your next turn starts with one ball at the spare pin', pot: `One ball at a full rack. Strike, and the ${money(g.pot)} is yours`, trap: `A ${money(FINE)} ticket for every pin you knocked down` }[s.k]; }

  /* ---- what each number of pins would do, for the strip over the lane */
  six(s) {
    if (s.need !== 'six') return null; const g = s.g, p = s.turn; return [1, 2, 3, 4, 5, 6].map((n) => { const i = mod(g.at[p] + n), x = STOPS[i], o = g.own[i], say = (art, text, tone = '', col) => ({ n, art, col, text, tone, label: `${n}: ${x.name}. ${this.line(i, g)}` });
      if (x.price) return o < 0 ? say(ICON(x), money(x.price), g.cash[p] >= x.price ? 'buy' : '', x.k === 'alley' ? REGIONS[x.r].color : undefined) : o === p ? say(ICON(x), 'Yours', 'good', TEAM[p]) : say(ICON(x), `-${money(cover(g, i, n))}`, 'bad', TEAM[o]); return { home: () => say('home', `+${money(GAS + 50)}`, 'good'), mail: () => say('mail', 'Card'), flat: () => say('flat', 'Flat', 'bad'), pot: () => say('pot', money(g.pot), 'buy'), trap: () => say('trap', `-${money(FINE * n)}`, 'bad') }[x.k](); });
  }
  /** The next six stops, numbered on the map while someone is looking it over. */
  steps(s = this.s) { return s.need === 'six' || s.need === 'zero' ? [1, 2, 3, 4, 5, 6].map((n) => mod(s.g.at[s.turn] + n)) : null; }
  /** What this ball is for. */
  goal(s = this.s) { return { six: 'Every pin is a stop', one: 'Hit it, fix the flat', all: `A strike wins ${money(s.g.pot)}` }[s.need] || ''; }

  /* ------------------------------------------------------------------ what happened */
  async luck({ who, n }) { this.T.note(`${says(this.T.name(who), 'takes')} a number: ${n}`, '', 'frame'); await this.T.rest(0.7); }
  async allsix({ who, n }) { const T = this.T; T.v.cash[who] += n; T.float(`+${money(n)}`, ...T.chipAt(who)); T.tally(); }
  async drive({ who, from, n }) {
    this.ahead = null;    const T = this.T, d = Math.sign(n), far = Math.abs(n); T.note(n < 0 ? `${says(T.name(who), 'backs')} up ${some(far, 'stop')}` : `${says(T.name(who), 'drives')} ${some(far, 'stop')}`); T.v.who = who;
    for (let i = 0; i < far; i++) { const a = mod(from + i * d), b = mod(from + (i + 1) * d); await T.tween(far > 6 ? 0.17 : 0.27, (u) => { this.on[who] = along(this.L, a, b, u); this.on[who][1] += 11 * this.L.u; }); sound.fx('step'); } delete this.on[who]; T.v.at[who] = mod(from + n); await T.rest(0.2);
  }
  async gas({ who, n }) { const T = this.T; T.v.cash[who] += n; T.note(`${says(T.name(who), 'passes')} Home`, `${money(n)} for gas`, 'home'); T.fly('coin', this.L.at[0], T.chipAt(who), 5); T.float(`+${money(n)}`, ...this.L.at[0], '#ffe07a'); await T.rest(0.75); }
  async get({ who, n }) { const T = this.T; T.v.cash[who] += n; T.note(`${says(T.name(who), 'gets')} ${money(n)}`); T.float(`+${money(n)}`, ...this.spot(who), '#ffe07a'); await T.fly('coin', this.spot(who), T.chipAt(who), 3); }
  async pay({ from, to, n, at, why }) {
    const T = this.T, a = T.name(from); T.v.cash[from] -= n; T.note(to < 0 ? `${says(a, 'puts')} ${money(n)} in the strike pot` : `${says(a, 'pays')} ${whom(T.name(to))} ${money(n)}`, at >= 0 ? `Cover at ${STOPS[at].name}` : why === 'shirt' ? 'Best dressed' : '', to < 0 ? 'pot' : 'coin');
    T.float(`-${money(n)}`, ...T.chipAt(from), '#ff9a8c'); T.tally(); await T.fly('coin', at >= 0 ? this.L.at[at] : T.chipAt(from), to < 0 ? this.L.at[POT] : T.chipAt(to), Math.max(2, Math.min(8, Math.round(n / 25)))); if (to < 0) T.v.pot += n; else T.v.cash[to] += n; T.tally(); await T.rest(0.6);
  }
  async buy({ who, at, n }) { const T = this.T; T.v.cash[who] -= n; T.v.own[at] = who; sound.fx('stamp'); T.note(`${says(T.name(who), 'buys')} ${STOPS[at].name}`, money(n), ICON(STOPS[at])); T.float('Sold', ...this.L.at[at]); await T.rest(0.8); }
  async run({ who, r }) { const T = this.T; T.glow = region(r); sound.prize(); await T.card({ art: 'sign', col: TEAM[who], title: `${says(T.name(who), 'runs')} ${REGIONS[r].name}`, text: 'Covers there are doubled, and now it can be built up.' }); T.glow = null; }
  async pass({ who, at }) { this.T.note(`${says(this.T.name(who), 'leaves')} ${STOPS[at].name}`); await this.T.rest(0.4); }
  async up({ who, at, n, level }) { const T = this.T; T.v.cash[who] -= n; T.v.up[at] = level; sound.fx('stamp'); T.note(`${STOPS[at].name}: ${UPGRADES[level].toLowerCase()}`, `Cover is now ${money(cover(T.v, at, 1))}`, 'sign'); T.float(UPGRADES[level], ...this.L.at[at]); await T.rest(0.85); }
  async sell({ who, at, n }) { const T = this.T; T.v.own[at] = -1; T.v.cash[who] += n; T.note(`${says(T.name(who), 'sells')} ${STOPS[at].name}`, `The bank pays ${money(n)}`); T.float(`+${money(n)}`, ...this.L.at[at]); await T.rest(0.65); }
  async strip({ who, at, n }) { const T = this.T; T.v.up[at]--; T.v.cash[who] += n; T.note(`${says(T.name(who), 'takes')} down the ${UPGRADES[T.v.up[at] + 1].toLowerCase()} at ${STOPS[at].name}`, `Worth ${money(n)}`); T.float(`+${money(n)}`, ...this.L.at[at]); await T.rest(0.65); }
  async deal({ who, to, out, into, n }) { const T = this.T; for (const i of out) T.v.own[i] = to; for (const i of into) T.v.own[i] = who; T.v.cash[who] -= n; T.v.cash[to] += n; T.glow = [...out, ...into]; sound.spare(); T.note(`${T.name(who)} and ${whom(T.name(to))} have a deal`, [into.length && `${says(T.name(who), 'gets')} ${and(into.map((i) => STOPS[i].name))}`, out.length && `${says(T.name(to), 'gets')} ${and(out.map((i) => STOPS[i].name))}`, n && `${money(Math.abs(n))} to ${whom(T.name(n > 0 ? to : who))}`].filter(Boolean).join('. ')); await T.rest(2); T.glow = null; }
  async mail({ card }) { const T = this.T, m = MAIL[card]; sound.fx('slap'); await T.card({ art: 'mail', title: m.t, sub: m.d, kind: 'post', sec: 3 }); }
  async flat({ who }) { this.T.v.flat[who] = 1; sound.fx('hiss'); this.T.note('A flat tire', `${says(this.T.name(who), 'starts')} the next turn with one ball at the spare pin.`, 'flat'); await this.T.rest(1); }
  async fixed({ who }) { this.T.v.flat[who] = 0; this.T.note(`${says(this.T.name(who), 'fixes')} the flat`, 'Back on the road', 'flat'); await this.T.rest(0.5); }
  async tow({ who, n }) { this.T.v.flat[who] = 0; this.T.note(`${says(this.T.name(who), 'needs')} a tow`, money(n), 'flat'); await this.T.rest(0.5); }
  async potstop({ n }) { sound.prize(); this.T.note('The strike pot', `One ball at a full rack. Strike, and the ${money(n)} is yours.`, 'pot'); await this.T.rest(1.1); }
  async jackpot({ who, n }) { const T = this.T; T.v.cash[who] += n; T.v.pot = 0; T.fly('coin', this.L.at[POT], T.chipAt(who), 12); T.tally(); await T.card({ art: 'pot', title: 'Jackpot!', text: `${says(T.name(who), 'empties')} the strike pot.`, sub: money(n) }); }
  async scraps() { this.T.note('No strike, so the pot stays', '$5 for each pin', 'pot'); await this.T.rest(0.5); }
  async nopot({ who }) { this.T.note(`${says(this.T.name(who), 'misses')}`, 'The pot stays where it is', 'pot'); await this.T.rest(0.7); }
  async trap({ pins }) { sound.fx('alarm'); this.T.note('Speed trap', `${money(FINE)} for every pin. ${some(pins, 'pin')} makes ${money(FINE * pins)}.`, 'trap'); await this.T.rest(1); }
  async home({ who }) { this.T.note(`${says(this.T.name(who), 'stops')} at Home`, '$50 more for that', 'home'); await this.T.rest(0.5); }
  async own({ who, at }) { this.T.note(`${says(this.T.name(who), 'drops')} in at ${STOPS[at].name}`, `It’s ${this.T.name(who) === 'You' ? 'your' : 'their'} own place, so no cover`, ICON(STOPS[at])); await this.T.rest(0.8); }
  async short({ who, at }) { this.T.note(`${STOPS[at].name} is for sale`, `${money(STOPS[at].price)}, and ${whom(this.T.name(who))} can’t cover it`, ICON(STOPS[at])); await this.T.rest(0.9); }
  async pot({ n }) { const T = this.T; T.v.pot += n; T.float(`+${money(n)}`, ...this.L.at[POT], '#ffe07a'); await T.rest(0.8); }
  async owe({ who, n, to }) { sound.no(); this.T.note(`${says(this.T.name(who), 'owes')} ${money(n)}`, to < 0 ? 'To the strike pot' : `To ${whom(this.T.name(to))}`, 'coin'); await this.T.rest(0.8); }
  async bust({ who, to, left }) { const T = this.T; for (const i of mine(T.v, who)) { T.v.own[i] = -1; T.v.up[i] = 0; } T.v.cash[who] = 0; T.v.out[who] = 1; if (to >= 0) T.v.cash[to] += left; else T.v.pot += left; sound.no(); T.tally(); await T.card({ art: 'flat', title: `${says(T.name(who), 'is')} out of gas`, text: `${to >= 0 ? `${says(T.name(to), 'gets')} the last ${money(left)}. ` : ''}Every place ${this.T.name(who) === 'You' ? 'you' : 'they'} had is for sale again.` }); }
  async next({ who }) { this.T.v.who = who; await this.T.rest(0.25); }

  /* ------------------------------------------------------------------ decisions */
  do(...act) { this.app.decide(act); }
  buy$(p) {
    const T = this.T, g = this.s.g, i = g.at[p], s = STOPS[i]; T.glow = [i]; let sub;
    if (s.k === 'diner') { const n = mine(g, p).filter((x) => STOPS[x].k === 'diner').length; sub = `Rivals who stop here pay ${money(PLATE * (n + 1))} for every pin they just knocked down.`; } else { const have = region(s.r).filter((x) => g.own[x] === p).length + 1; sub = have * 2 > region(s.r).length && boss(g, s.r) !== p ? `Rivals pay ${money(s.fee)} to pull in, and it would put you in charge of ${REGIONS[s.r].name}.` : `${REGIONS[s.r].name}. Rivals pay ${money(s.fee)} to pull in.`; }
    T.panel({ art: ICON(s), col: s.k === 'alley' ? REGIONS[s.r].color : undefined, title: `${s.name} is for sale`, sub, acts: [T.act('Not now', () => this.do('pass')), T.act(`Buy for ${money(s.price)}`, () => this.do('buy'), { main: true })] }); this.spots();
  }
  free$(p) {
    const T = this.T, g = this.s.g, can = buildable(g, p), swap = g.own.some((o, i) => o >= 0 && o !== p && !g.up[i]) || mine(g, p).some((i) => !g.up[i] && g.own.some((o) => o >= 0 && o !== p)); if (!can.length && !swap) return T.rest(0.35).then(() => { if (this.s.g.step === 'free' && this.app.phase === 'act') this.do('done'); });
    const where = [...new Set(can.map((i) => REGIONS[STOPS[i].r].name))]; T.glow = can.length ? can : null; T.panel({ title: can.length ? 'You can build' : 'Anything else?', sub: can.length ? `${and(where)} ${where.length > 1 ? 'are' : 'is'} yours to build up. You have ${money(g.cash[p])}.` : `You have ${money(g.cash[p])}.`, acts: [can.length ? T.act('Build', () => this.build(p)) : null, swap ? T.act('Trade', () => this.trade(p)) : null, T.act('Done', () => this.do('done'), { main: true })] }); this.spots();
  }
  owe$(p) {
    const T = this.T, st = this.s, g = st.g, { n, to } = g.owe, ok = g.cash[p] >= n; if (this.selling) { if (ok) this.selling = false; return void T.rest(0.2).then(() => { if (this.s === st && this.app.phase === 'act') this.do(...(ok ? ['pay'] : ['sell', cheapest(g, p)])); }); } T.glow = ok ? null : mine(g, p); T.panel({ art: 'coin', title: `You owe ${to < 0 ? 'the strike pot' : T.name(to)} ${money(n)}`, sub: ok ? `You have ${money(g.cash[p])}.` : `You have ${money(g.cash[p])}. Sell something to cover the rest.`, acts: ok ? [T.act('Sell more', () => this.sell_(p)), T.act(`Pay ${money(n)}`, () => this.do('pay'), { main: true })] : [T.act('Choose', () => this.sell_(p)), T.act('Sell for me', () => this.auto(), { main: true })] }); this.spots();
  }
  /** Sell whatever hurts least until the bill is covered, then pay it. */
  auto() { this.selling = true; this.do('sell', cheapest(this.s.g, this.s.turn)); }
  build(p) { const T = this.T, g = this.s.g, s = T.sheet({ title: 'Build', body: buildable(g, p).map((i) => h('button', { type: 'button', class: 'row', onclick: () => { s.shut(); this.do('up', i); } }, h('span', { class: 'ri' }, pic(g.up[i] === 2 ? 'sign' : 'alley', 32, TEAM[p])), h('span', {}, h('b', {}, `${UPGRADES[g.up[i] + 1]} at ${STOPS[i].name}`), h('small', {}, `${money(REGIONS[STOPS[i].r].build)}. Cover goes from ${money(cover(g, i, 1))} to ${money(STOPS[i].fee * TIMES[g.up[i] + 1] * rush(g))}`)))) }); void T; }
  sell_(p) { const g = this.s.g, s = this.T.sheet({ title: 'What goes?', body: [h('p', { class: 'lead' }, 'The bank pays half of what each thing cost.'), mine(g, p).map((i) => h('button', { type: 'button', class: 'row', onclick: () => { s.shut(); this.do('sell', i); } }, h('span', { class: 'ri' }, pic(ICON(STOPS[i]), 32, TEAM[p])), h('span', {}, h('b', {}, STOPS[i].name), h('small', {}, `${g.up[i] ? `Take down the ${UPGRADES[g.up[i]].toLowerCase()}` : 'Sell it'} for ${money(back(g, i))}`))))] }); }
  /** Everything about one stop. */
  card(i) {
    const T = this.T, g = this.s.g, s = STOPS[i], o = g.own[i], r = REGIONS[s.r], p = this.s.turn, turn = this.app.phase === 'act' && this.app.table.mine(this.app.player()) && !this.app.player().bot && !T.lane, mineNow = turn && o === p, can = mineNow && g.step === 'free' && buildable(g, p).includes(i), now = g.up[i] || (o >= 0 && r && boss(g, s.r) === o ? 0.5 : 0), k = rush(g);
    const body = [h('p', { class: 'lead' }, r ? `${r.name}. ` : '', this.line(i, g) + '.')]; if (s.k === 'alley') body.push(h('table', { class: 'bt-fees' }, h('tbody', {}, [['Cover', s.fee, 0], ['If the owner runs the region', s.fee * 2, 0.5], ...[1, 2, 3].map((l) => [UPGRADES[l], s.fee * TIMES[l], l])].map(([name, n, l]) => h('tr', { class: o >= 0 && l === now ? 'on' : '' }, h('th', { scope: 'row' }, name), h('td', {}, money(Math.round(n * k))))))), h('p', { class: 'aside-note' }, `Building here costs ${money(r.build)} a step, once somebody owns more than half of ${r.name}: ${and(region(s.r).map((x) => STOPS[x].name))}.`)); if (s.k === 'diner') body.push(h('p', { class: 'aside-note' }, `${money(PLATE)} a pin with one diner, ${money(PLATE * 2)} with two and ${money(PLATE * 3)} with all three.`));
    const c = sheet(this.app, { title: s.name, body, foot: mineNow && ['free', 'owe'].includes(g.step) ? [h('button', { class: 'bt', type: 'button', onclick: () => { c.shut(); this.do('sell', i); } }, g.up[i] ? `Take down the ${UPGRADES[g.up[i]].toLowerCase()} for ${money(back(g, i))}` : `Sell for ${money(back(g, i))}`), can ? h('button', { class: 'cta', type: 'button', onclick: () => { c.shut(); this.do('up', i); } }, `${UPGRADES[g.up[i] + 1]}, ${money(r.build)}`) : null] : null });
  }
  /** Everything about one player. */
  person(k) { const g = this.s.g, all = mine(g, k); sheet(this.app, { title: this.T.name(k), body: g.out[k] ? h('p', { class: 'lead' }, 'Out of gas.') : [h('dl', { class: 'facts' }, [['Cash', money(g.cash[k])], ['Worth in all', money(worthOf(g, k))], ['Places', all.length]].map(([a, b]) => h('div', {}, h('dt', {}, a), h('dd', {}, b)))), all.length ? h('ul', { class: 'bt-list' }, all.map((i) => h('li', {}, h('i', { style: `background:${STOPS[i].k === 'diner' ? '#c4e6df' : REGIONS[STOPS[i].r].color}` }), h('span', {}, STOPS[i].name, g.up[i] ? h('small', {}, UPGRADES[g.up[i]]) : null), h('b', {}, STOPS[i].k === 'diner' ? `${money(cover(g, i, 1))} a pin` : money(cover(g, i, 1)))))) : h('p', { class: 'aside-note' }, 'No places yet.')] }); }

  /* ---- trading */
  trade(p) {
    const T = this.T, app = this.app, g = this.s.g, others = g.cash.flatMap((_, k) => (k !== p && !g.out[k] ? [k] : [])), has = (k) => mine(g, k).filter((i) => !g.up[i]); let q = others.find((k) => has(k).length) ?? others[0], out = 0, into = 0, cash = 0, word = '';
    const side = (title, k, mask, flip) => h('div', {}, h('h3', {}, title), has(k).length ? has(k).map((i) => h('button', { type: 'button', class: 'bt-pick', 'aria-pressed': String(!!((mask >> i) & 1)), onclick: () => { flip(1 << i); word = ''; s.fill(draw(), foot()); } }, h('i', { style: `background:${STOPS[i].k === 'diner' ? '#c4e6df' : REGIONS[STOPS[i].r].color}` }), h('span', {}, STOPS[i].name, h('small', {}, money(STOPS[i].price))))) : h('p', { class: 'aside-note' }, 'Nothing to swap'));
    const add = (n) => h('button', { type: 'button', class: 'pill', 'aria-label': n > 0 ? `You add ${money(n)} more` : `They add ${money(-n)} more`, onclick: () => { cash = Math.max(-g.cash[q], Math.min(g.cash[p], cash + n)); word = ''; s.fill(draw(), foot()); } }, (n > 0 ? '+' : '-') + '$' + Math.abs(n));
    const draw = () => [others.length > 1 ? h('div', { class: 'bt-tabs', role: 'radiogroup', 'aria-label': 'Trade with' }, others.map((k) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(k === q), style: `--c:${TEAM[k]}`, onclick: () => { q = k; into = 0; cash = Math.max(-g.cash[q], cash); word = ''; s.fill(draw(), foot()); } }, h('span', { class: 'face' }, h('img', { src: app.face(T.seats[k].look), alt: '' })), T.name(k)))) : null, h('div', { class: 'bt-sides' }, side('You give', p, out, (b) => { out ^= b; }), side(`${says(T.name(q), 'gives')}`, q, into, (b) => { into ^= b; })), h('div', { class: 'bt-cash' }, h('b', {}, cash > 0 ? `You add ${money(cash)}` : cash < 0 ? `${says(T.name(q), 'adds')} ${money(-cash)}` : 'No cash either way'), h('div', { class: 'skills' }, add(-50), add(-10), add(10), add(50))), word ? h('p', { class: 'lead' }, word) : g.up.some(Boolean) ? h('p', { class: 'aside-note' }, 'Places with something built on them stay put.') : null];
    const foot = () => h('button', { class: 'cta', type: 'button', disabled: !fair(g, p, q, out, into, cash), onclick: async () => { const act = ['deal', q, out, into, cash]; if (T.seats[q].bot) { if (likes(g, q, p, out, into, cash)) { s.shut(); return this.do(...act); } sound.no(); word = `${T.name(q)} says no. Try sweetening it.`; return s.fill(draw(), foot()); } s.shut(); const st = this.s; T.panel({ title: `Waiting for ${T.name(q)}`, sub: 'They’re looking at your offer.', acts: [T.act('Take it back', () => T.waits?.ok(null))] }); const yes = await T.propose(q, act); if (this.s !== st || app.phase !== 'act') return; if (yes) return this.do(...act); app.say(yes === null ? 'No deal this time' : `${T.name(q)} said no`); T.ask(true); } }, out || into ? `Offer it to ${T.name(q)}` : 'Pick a place'), s = T.sheet({ title: 'Trade', body: draw(), foot: foot(), wide: true });
  }
  valid(act, q) { return act[0] === 'deal' && act[1] === q && fair(this.s.g, this.s.turn, q, act[2], act[3], act[4]); }
  /** An offer, from the point of view of whoever it was made to. */
  terms([, , out, into, cash]) { const col = (title, m, n) => h('div', {}, h('h3', {}, title), bits(m).map((i) => h('p', { class: 'bt-pick flat' }, h('i', { style: `background:${STOPS[i].k === 'diner' ? '#c4e6df' : REGIONS[STOPS[i].r].color}` }), h('span', {}, STOPS[i].name, h('small', {}, `${money(STOPS[i].price)}${STOPS[i].k === 'alley' ? `, ${REGIONS[STOPS[i].r].name}` : ''}`)))), n > 0 ? h('p', { class: 'bt-pick flat' }, pic('coin', 24), h('span', {}, money(n))) : null, !m && !(n > 0) ? h('p', { class: 'aside-note' }, 'Nothing') : null); return h('div', { class: 'bt-sides' }, col('You get', out, cash), col('You give', into, -cash)); }

  /* ---- house players */
  async think(skill) {
    const T = this.T, s = this.s, g = s.g, key = `${g.round}:${s.turn}`; if (s.need === 'zero') return ['luck']; const calm = () => bot({ ...g, dealt: 1 }, skill); if (T.refused === key) return calm(); const act = bot(g, skill); if (act[0] !== 'deal' || T.seats[act[1]].bot) return act;
    T.refused = key; if (g.round - (T.bugged[act[1]] ?? -9) < 3) return calm(); T.bugged[act[1]] = g.round; T.note(`${says(T.name(s.turn), 'has')} an idea for ${whom(T.name(act[1]))}`); return (await T.propose(act[1], act)) ? act : this.s === s ? calm() : null; // ask real people now and then, not every turn
  }
}
