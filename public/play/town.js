/*
 * town.js: Duxville on the board (tabletop.js). What each event looks like, and what each decision asks. The rules are in ville.js and the
 * map in boardart.js.
 *
 * Methods named after an event act it out: make, alley, nap. Methods ending in $ ask for a decision: place$, free$, duck$.
 */
import { h } from './dom.js';
import { and, says, some, whom, whose } from './words.js';
import { GOOD_ICON, TEAM, drawTown, pic, townPlan } from './boardart.js';
import { BANK, BLOCKS, COST, DEPOTS, FLYERS, GOODS, HOLD, affords, alleys, bot, canSign, chances, endsOf, fair, guests, idea, likes, openCorners, openStreets, owner, pinsOf, rate, run, signed, size, spare, touching } from './ville.js';
import { E } from './toons.js';
import { sheet } from './sheets.js';
import { sound } from './sound.js';

const good = (i) => GOODS[i].name.toLowerCase(), list = (d) => and(d.flatMap((n, i) => (n ? [`${n} ${good(i)}`] : [])));
const MAKES = [['lane', 'Lane', 'Lay a lane'], ['alley', 'Alley', 'Open an alley'], ['sign', 'Neon sign', 'Put up a neon sign'], ['flyer', 'Flyer', 'Get a flyer']];
/** 1 in 6, 1 in 20: how often a number comes up, in words. */
const often = (p) => (p > 0 ? `about 1 roll in ${Math.max(2, Math.round(1 / p))}` : 'almost never');

export class Town {
  constructor(T) { this.T = T; this.app = T.app; this.odds = chances(this.s.form); this.hot = new Set(this.odds.map((p, n) => [p, n]).sort((a, b) => b[0] - a[0]).slice(0, 3).map((x) => x[1])); }
  get s() { return this.app.state; }
  get how() {
    const s = this.s; return { title: 'Duxville', lines: [['alley', 'Your alleys sit on corners, and collect from every block they touch.'], ['frame', 'Bowl two balls, each at six random pins. Add them up, and every block with that number pays whoever has an alley on it.'], ['lane', 'Spend what you collect on lanes, more alleys, neon signs and flyers. Short of something? Trade with the bank or the others.'], ['duck', 'The same number twice wakes the Big Duck. Send him to nap on a block, and it makes nothing until he moves on.'], ['trophy', `An alley is worth a pin, a neon sign makes it two, and the longest lane is two more. First to ${s.goal} pins wins.`]] };
  }

  /* ---- the picture */
  plan(box, turned) { this.L = townPlan(box, turned); }
  total(k) { const n = pinsOf(this.T.v, k); return this.T.wide ? `${n} of ${this.s.goal} pins` : some(n, 'pin'); }
  sub(k) { const g = this.T.v, c = g.cards[k].length; return some(size(g, k), 'good') + (c && this.T.wide ? `, ${some(c, 'flyer')}` : ''); }
  draw(c, k, t) {
    const T = this.T, g = T.v, G = this.ghost, a = G && g[G.kind], was = a?.[G.at]; if (G) a[G.at] = G.kind === 'corner' ? (G.sign ? was + 10 : G.p + 1) : G.p; if (this.fresh) this.fresh.t = t - this.fresh.at;
    drawTown(c, this.L, g, { t, k, hot: this.hot, lit: this.lit, corners: this.pickable?.corner?.filter((x) => x !== G?.at), streets: this.pickable?.street?.filter((x) => x !== G?.at), blocks: this.pickable?.block, duckAt: this.walk || (G === undefined && this.nap !== undefined ? this.L.block[this.nap] : null), fresh: this.fresh?.t < 0.6 ? this.fresh : null }); if (G) a[G.at] = was;
  }
  spots() { if (this.pickable) return; this.T.lay(this.L.block.map(([x, y], b) => ({ x, y, r: this.L.u * 40, label: this.about(b), on: () => this.app.say(this.about(b), 3.4) }))); }
  about(b) { const g = this.s.g, l = g.land[b]; if (l.g < 0) return 'The duck pond makes nothing.'; const who = [...new Set(touching.flatMap((t, c) => (t.includes(b) && g.corner[c] ? [owner(g, c)] : [])))].map((k) => this.T.name(k)); return `${GOODS[l.g].name} on ${l.n}, ${often(this.odds[l.n])}.${b === g.duck ? ' The Big Duck is asleep on it.' : who.length ? ` ${who.length > 1 ? `${and(who)} collect` : says(who[0], 'collects')} here.` : ''}`; }
  /** The blocks a corner touches, best first. */
  corner(c) { const g = this.s.g, got = touching[c].filter((b) => g.land[b].g >= 0).sort((a, b) => this.odds[g.land[b].n] - this.odds[g.land[a].n]).map((b) => `${good(g.land[b].g)} on ${g.land[b].n}`), d = DEPOTS.indexOf(c); return `${got[0] ? got.join(', ')[0].toUpperCase() + got.join(', ').slice(1) : 'Nothing'}${d >= 0 ? `. The depot swaps 2 ${good(g.depots[d])} for 1 of anything` : ''}`; }

  /* ---- the goods in somebody's truck */
  /** Whose goods this device may show: whoever is up if they are holding it, otherwise its owner. */
  get mine() { const a = this.app; if (a.big) return -1; const up = a.player(); if (up && !up.bot && a.table.mine(up)) return a.state.turn; return this.T.seats.findIndex((p) => p.id === a.uid); }
  hand() { const k = this.mine; if (k < 0) return ''; const n = this.T.v.hand[k]; return h('div', { class: 'bt-hand' }, h('div', { role: 'img', 'aria-label': `${says(this.T.name(k), 'has')} ${list(n) || 'no goods'}` }, GOODS.map((g, i) => h('span', { class: n[i] ? '' : 'none' }, pic(GOOD_ICON[i], 26), h('b', {}, n[i])))), this.T.menu()); }
  count() { const e = this.T.deck.querySelector('.bt-hand'); if (e) e.replaceWith(this.hand() || ''); }
  give(k, i, n) { this.T.v.hand[k][i] += n; this.count(); }
  spend(k, cost) { cost.forEach((n, i) => { this.T.v.hand[k][i] -= n; }); this.count(); }

  /* ---- what each number of pins would do, for the strip over the lane */
  six(s) {
    if (s.need !== 'six') return null; const g = s.g, me = s.turn, pays = (t) => { const got = Array(g.hand.length).fill(0); g.land.forEach((l, b) => { if (l.n !== t || b === g.duck) return; touching.forEach((x, c) => { if (x.includes(b) && g.corner[c]) got[owner(g, c)] += signed(g, c) ? 2 : 1; }); }); return got; };
    if (!g.first) return null; return [1, 2, 3, 4, 5, 6].map((n) => { const t = g.first + n, got = pays(t), them = got.flatMap((x, k) => (x && k !== me ? [k] : [])), text = n === g.first ? 'Duck' : got[me] ? `+${got[me]}` : '0'; return { dots: them.map((k) => TEAM[k]), n, big: String(t), art: n === g.first ? 'duck' : got[me] ? GOOD_ICON[g.land[g.land.findIndex((l, b) => l.n === t && b !== g.duck && touching.some((x, c) => x.includes(b) && g.corner[c] && owner(g, c) === me))]?.g] : null, text, tone: n === g.first ? 'buy' : got[me] ? 'good' : '', label: `${n} makes ${t}. ${got[me] ? `You collect ${got[me]}` : 'Nothing for you'}${them.length ? `, ${and(them.map((k) => `${got[k]} for ${this.T.name(k)}`))}` : ''}${n === g.first ? '. And it wakes the Big Duck' : ''}` }; });
  }
  /** What this ball is for. */
  goal(s = this.s) { return s.need === 'six' ? (s.g.first ? `${s.g.first} so far` : 'Ball 1 of 2') : ''; }
  /** The numbers this player collects on. */
  hint(s = this.s) { const g = s.g, n = [...new Set(alleys(g, s.turn).flatMap((c) => touching[c].filter((b) => g.land[b].n && b !== g.duck).map((b) => g.land[b].n)))].sort((a, b) => a - b); return n.length ? `${says(this.T.name(s.turn), 'collects')} on ${and(n.map(String))}` : ''; }

  /* ------------------------------------------------------------------ what happened */
  async luck({ who, n }) { this.T.note(`${says(this.T.name(who), 'takes')} a number: ${n}`, '', 'frame'); await this.T.rest(0.7); }
  async half({ who, n }) { this.T.note(`${n} for ${whom(this.T.name(who))}`, 'One more ball', 'frame'); await this.T.rest(0.45); }
  async sum({ a, b, n }) { this.lit = n; this.T.note(`${a} and ${b} make ${n}`, '', 'frame'); await this.T.rest(0.75); }
  async make({ n, got, nap }) {
    const T = this.T, by = new Map(); for (const [p, i, k, b] of got) { const m = by.get(p) || [0, 0, 0, 0, 0]; m[i] += k; by.set(p, m); void b; } const said = [...by].map(([p, m]) => `${says(T.name(p), 'gets')} ${list(m)}`).join('. ');
    if (!got.length) T.note(nap ? `The Big Duck is asleep on the ${n}` : `Nobody has an alley on ${n}`, 'Nothing for anyone'); else T.note(n ? `${n} pays out` : 'Goods come in', said);
    await Promise.all(got.map(async ([p, i, k, b], j) => { await T.rest(j * 0.13); await T.fly(GOOD_ICON[i], b < 0 ? [this.L.x0 + (this.L.S * this.L.cols) / 2, this.L.y0 + (this.L.S * this.L.rows) / 2] : this.L.block[b], T.chipAt(p), k); this.give(p, i, k); T.tally(); })); await T.rest(got.length ? 0.6 : 0.9); this.lit = 0;
  }
  async double() { sound.fx('quack'); this.T.note('Same number twice!', 'That wakes the Big Duck.', 'duck'); await this.T.rest(0.9); }
  async alley({ who, at, free }) { const T = this.T; if (!free) this.spend(who, COST.alley); T.v.corner[at] = who + 1; this.fresh = { corner: at, at: T.t, t: 0 }; sound.fx('stamp'); T.note(`${says(T.name(who), 'opens')} an alley`, this.corner(at), 'alley'); T.float('+1', ...this.L.corner[at], '#ffe07a'); await T.rest(0.8); }
  async lane({ who, at, free }) { const T = this.T; if (!free) { const h$ = T.v.hand[who], s = spare(h$); this.give(who, 0, -1); this.give(who, s, -1); } T.v.lane[at] = who; this.fresh = { lane: at, at: T.t, t: 0 }; sound.fx('slap'); T.note(`${says(T.name(who), 'lays')} a lane`, run(T.v, who) > 2 ? `${run(T.v, who)} in a row` : '', 'lane'); await T.rest(0.55); }
  async sign({ who, at }) { const T = this.T; this.spend(who, COST.sign); T.v.corner[at] += 10; this.fresh = { corner: at, at: T.t, t: 0 }; sound.fx('zip'); T.note(`${says(T.name(who), 'puts')} up a neon sign`, 'Two pins, and it collects double', 'sign'); T.float('+1', ...this.L.corner[at], '#ffe07a'); await T.rest(0.9); }
  async flyer({ who, card }) { const T = this.T; this.spend(who, COST.flyer); T.v.cards[who].push(card); sound.fx('slap'); if (who === this.mine && !T.seats[who].bot) await T.card({ art: ['duck', 'open', 'truck', 'frame'][card], title: FLYERS[card].name, text: FLYERS[card].line, sub: 'Keep it until you need it', sec: 2.6 }); else { T.note(`${says(T.name(who), 'picks')} up a flyer`, '', 'flyer'); await T.rest(0.8); } }
  async trophy({ who }) { const T = this.T; this.spend(who, COST.flyer); T.v.trophy[who]++; sound.prize(); T.tally(); await T.card({ art: 'trophy', title: `A trophy for ${whom(T.name(who))}`, text: 'It was tucked inside a flyer.', sub: 'Worth one pin' }); }
  async use({ who, card }) { const T = this.T, c = T.v.cards[who]; c.splice(c.indexOf(card), 1); T.note(`${says(T.name(who), 'plays')} ${FLYERS[card].name}`, FLYERS[card].line, ['duck', 'open', 'truck', 'frame'][card]); await T.rest(1.1); }
  async bank({ who, give, n, get }) { const T = this.T; this.give(who, give, -n); T.note(`${says(T.name(who), 'swaps')} ${n} ${good(give)} for 1 ${good(get)}`, 'At the bank'); await T.fly(GOOD_ICON[get], [this.L.x0 + (this.L.S * this.L.cols) / 2, this.L.y0], T.chipAt(who), 1); this.give(who, get, 1); await T.rest(0.35); }
  async swap({ who, to, d }) { const T = this.T, a = T.chipAt(who), b = T.chipAt(to), out = d.map((n) => Math.max(0, n)), into = d.map((n) => Math.max(0, -n)); sound.spare(); T.note(`${T.name(who)} and ${whom(T.name(to))} trade`, `${says(T.name(who), 'gives')} ${list(out)} and gets ${list(into)}`); this.spend(who, out); this.spend(to, into); await Promise.all([...out.flatMap((n, i) => (n ? [T.fly(GOOD_ICON[i], a, b, n)] : [])), ...into.flatMap((n, i) => (n ? [T.fly(GOOD_ICON[i], b, a, n)] : []))]); this.spend(to, out.map((n) => -n)); this.spend(who, into.map((n) => -n)); await T.rest(0.9); }
  async nap({ who, at }) { const T = this.T, a = this.L.block[T.v.duck], b = this.L.block[at], l = T.v.land[at]; this.nap = undefined; T.note(`${says(T.name(who), 'sends')} the Big Duck off`, `To nap on ${l.g < 0 ? 'the pond' : `the ${good(l.g)} on ${l.n}`}`, 'duck'); sound.fx('quack'); await T.tween(0.9, (u) => { this.walk = [a[0] + (b[0] - a[0]) * E.io(u), a[1] + (b[1] - a[1]) * E.io(u) - Math.abs(Math.sin(u * 15)) * 8 * this.L.u]; }); this.walk = null; T.v.duck = at; await T.rest(0.35); }
  async take({ who, from, good: i }) { const T = this.T, mine = this.mine, seen = mine === who || mine === from; this.give(from, i, -1); T.note(`${says(T.name(who), 'takes')} ${seen ? `1 ${good(i)}` : 'something'} from ${whom(T.name(from))}`); await T.fly(seen ? GOOD_ICON[i] : 'open', T.chipAt(from), T.chipAt(who), 1); this.give(who, i, 1); await T.rest(0.4); }
  async drop({ who, d }) { const T = this.T; this.spend(who, d); T.note(`${says(T.name(who), 'hands')} back ${list(d)}`, `You can keep ${HOLD} goods between turns`); await T.rest(0.9); }
  async longest({ who, n }) { const T = this.T; T.v.longest = who; sound.prize(); T.tally(); await T.card({ art: 'lane', title: `${says(T.name(who), 'has')} the longest lane`, text: `${n} in a row.`, sub: 'Worth two pins' }); }
  async next({ who }) { this.T.v.who = who; await this.T.rest(0.25); }

  /* ------------------------------------------------------------------ decisions */
  do(...act) { this.done$(); this.app.decide(act); }
  done$() { this.pickable = null; this.ghost = undefined; this.nap = undefined; }
  /**
   * Choose a spot on the map. The first tap shows how it would look, a second tap on it (or the button) settles it.
   * kind: corner, street or block. tell(i): what to say about one. extra(i): more buttons for it.
   */
  choose(kind, spots, { title, sub, tell, label, ok, cancel, stop, preview, extra, art }) {
    const T = this.T, L = this.L, at = { corner: L.corner, street: L.street, block: L.block }[kind], r = { corner: 0.3, street: 0.27, block: 0.42 }[kind] * L.S; let on = -1; this.pickable = { [kind]: spots }; const go = () => ok(on);
    const draw = () => { this.ghost = on < 0 ? undefined : preview?.(on); T.lay(spots.map((i) => ({ x: at[i][0], y: at[i][1], r: Math.max(r, 21), hot: true, pressed: i === on, label: tell(i), on: () => { sound.tap(); if (on === i && !extra) return go(); on = i; draw(); } }))); const more = on >= 0 && extra?.(on); T.idle = 9; T.panel({ art, title: on < 0 ? title : tell(on), sub: on < 0 ? sub : more?.length ? 'Who do you take a good from?' : '', acts: [cancel ? T.act('Back', () => { this.done$(); cancel(); }) : null, stop, ...(more?.length ? more : [T.act(label, go, { main: true, no: on < 0 })])] }); }; draw();
  }
  place$(p) { const g = this.s.g, second = g.order.length <= g.hand.length; this.choose('corner', openCorners(g, p), { art: 'alley', title: this.T.name(p) === 'You' ? 'Pick a corner' : `${this.T.name(p)}, pick a corner`, sub: second ? 'This one collects right away: one good from each block it touches.' : 'You collect from every block it touches. Yellow numbers come up most.', tell: (c) => this.corner(c), label: 'Open an alley here', ok: (c) => this.do('put', c), preview: (c) => ({ kind: 'corner', at: c, p }) }); }
  path$(p) { this.choose('street', openStreets(this.s.g, p), { art: 'lane', title: 'Now lay a lane from it', sub: 'Lanes lead to your next alley.', tell: () => 'This way', label: 'Lay it here', ok: (e) => this.do('path', e), preview: (e) => ({ kind: 'lane', at: e, p }) }); }
  lay$(p) { const g = this.s.g, T = this.T; this.choose('street', openStreets(g, p), { art: 'open', title: g.free > 1 ? 'Lay two lanes for free' : 'One more free lane', sub: '', tell: (e) => this.leads(e, p), label: 'Lay it here', ok: (e) => this.do('lay', e), preview: (e) => ({ kind: 'lane', at: e, p }), stop: T.act('Skip', () => this.do('lay', -1)) }); }
  duck$(p) {
    const T = this.T, g = this.s.g; this.choose('block', Array.from({ length: BLOCKS }, (_, b) => b).filter((b) => b !== g.duck), { art: 'duck', title: 'Where should the Big Duck nap?', sub: 'That block makes nothing until he moves, and you take one good from somebody there.', tell: (b) => this.about(b), label: 'Send him here', ok: (b) => this.do('duck', b, guests(g, p, b)[0] ?? -1), preview: (b) => { this.nap = b; return undefined; }, extra: (b) => { const w = guests(g, p, b); return w.length > 1 ? w.map((q) => T.act(`${T.name(q)}, ${some(size(g, q), 'good')}`, () => this.do('duck', b, q), { small: true })) : null; } });
  }
  drop$(p) {
    const T = this.T, g = this.s.g, n = size(g, p) - HOLD, d = [0, 0, 0, 0, 0], sum = () => d.reduce((a, b) => a + b, 0); const draw = () => T.panel({ title: `You can keep ${HOLD} goods`, sub: `Hand back ${n}. Tap what you can spare.`, goods: false, extra: h('div', { class: 'bt-goods' }, GOODS.map((x, i) => h('button', { type: 'button', 'aria-label': `Hand back a ${good(i)}. ${d[i]} of ${g.hand[p][i]} chosen`, disabled: d[i] >= g.hand[p][i] || sum() >= n, onclick: () => { d[i]++; draw(); } }, pic(GOOD_ICON[i], 30), h('b', {}, d[i] ? `-${d[i]}` : g.hand[p][i])))), acts: [T.act('Start over', () => { d.fill(0); draw(); }, { no: !sum() }), T.act(`Hand back ${n}`, () => this.do('drop', ...d), { main: true, no: sum() !== n })] }); draw(); this.spots();
  }
  /** What laying a lane on this street gets you. */
  leads(e, p) { const g = this.s.g, c = endsOf(e).find((x) => openCorners({ ...g, step: 'place' }, p).includes(x) && !alleys(g, p).includes(x)); return c === undefined ? 'A lane here' : `Leads to ${this.corner(c)[0].toLowerCase() + this.corner(c).slice(1)}`; }
  free$(p) {
    const T = this.T, g = this.s.g, hand = g.hand[p], cards = g.cards[p], room = { lane: openStreets(g, p).length, alley: openCorners(g, p).length, sign: canSign(g, p).length, flyer: 1 }, can = (w) => affords(g, p, w) && room[w] > 0, open = MAKES.filter(([w]) => can(w)); this.done$();
    const make = ([w, name, long]) => h('button', { type: 'button', class: 'bt-make' + (can(w) ? '' : ' no'), 'aria-label': `${long}. Costs ${w === 'lane' ? '1 maple and 1 of anything' : list(COST[w])}.${can(w) ? '' : ' Not yet.'}`, onclick: () => (w === 'flyer' && cards.length ? this.flyers(p) : can(w) ? this[w + '_'](p) : this.short(w, room[w], hand)) }, pic(w, 34, TEAM[p]), h('span', {}, name), h('i', {}, COST[w].flatMap((n, i) => Array.from({ length: n }, () => pic(GOOD_ICON[i], 15))), w === 'lane' ? h('em', {}, '+1') : null));
    const n = cards.length, row = MAKES.map(make); if (n) { const e = row[3]; e.append(h('u', { 'aria-hidden': 'true' }, n)); e.setAttribute('aria-label', `Flyers. You have ${n}`); } row.push(h('button', { type: 'button', class: 'bt-make plain', onclick: () => this.trade(p) }, pic('trade', 34), h('span', {}, 'Trade')));
    T.panel({ title: open.length ? 'What next?' : 'Not enough to build', sub: open.length ? `You can ${and(open.map(([, , long]) => long[0].toLowerCase() + long.slice(1))).replace(/ and ([^,]*)$/, ' or $1')}.` : 'Trade for what you need, or call it a turn.', side: T.act('Done', () => this.do('done'), { main: true }), extra: h('div', { class: 'bt-makes' }, row) }); this.spots();
  }
  /** Why something can't be built. */
  short(w, room, hand) { const miss = COST[w].map((n, i) => Math.max(0, n - hand[i])), need = list(miss); this.app.say(w === 'lane' && !need ? 'A lane takes 1 maple and 1 of anything else' : need ? `You still need ${need}` : { lane: 'There’s nowhere left to lay a lane', alley: 'Lay a lane to a free corner first. Alleys can’t be next door to each other', sign: 'Neon signs go on alleys you already own', flyer: '' }[w], 3.2); void room; }
  lane_(p) { const g = this.s.g, s = spare(g.hand[p]); this.choose('street', openStreets(g, p), { art: 'lane', title: 'Where does it go?', sub: `A lane uses 1 maple and 1 ${good(s)}.`, tell: (e) => this.leads(e, p), label: 'Lay it here', ok: (e) => this.do('lane', e), cancel: () => this.free$(p), preview: (e) => ({ kind: 'lane', at: e, p }) }); }
  alley_(p) { this.choose('corner', openCorners(this.s.g, p), { art: 'alley', title: 'Which corner?', sub: 'Any corner your lanes reach, as long as it isn’t next door to another alley.', tell: (c) => this.corner(c), label: 'Open it here', ok: (c) => this.do('alley', c), cancel: () => this.free$(p), preview: (c) => ({ kind: 'corner', at: c, p }) }); }
  sign_(p) { this.choose('corner', canSign(this.s.g, p), { art: 'sign', title: 'Which alley lights up?', sub: 'It collects double from now on.', tell: (c) => this.corner(c), label: 'Light it up', ok: (c) => this.do('sign', c), cancel: () => this.free$(p), preview: (c) => ({ kind: 'corner', at: c, p, sign: true }) }); }
  flyer_() { this.do('flyer'); }

  /* ---- flyers */
  flyers(p) {
    const g = this.s.g, pick = [], draw = () => [g.played ? h('p', { class: 'lead' }, 'One flyer a turn. You’ve played yours.') : null, [...new Set(g.cards[p])].map((c) => { const f = FLYERS[c], n = g.cards[p].filter((x) => x === c).length; return h('div', { class: 'bt-flyer' }, h('div', { class: 'row flat' }, h('span', { class: 'ri' }, pic(['duck', 'open', 'truck', 'frame'][c], 34)), h('span', {}, h('b', {}, f.name + (n > 1 ? `, ${n}` : '')), h('small', {}, f.line)), g.played || (f.k === 'open' && !openStreets(g, p).length) ? null : h('button', { type: 'button', class: 'bt', disabled: f.k === 'truck' && pick.length < 2, onclick: () => { s.shut(); this.do('use', c, ...(f.k === 'truck' ? pick : [])); } }, 'Play it')), f.k === 'truck' && !g.played ? h('div', { class: 'bt-goods' }, GOODS.map((x, i) => h('button', { type: 'button', 'aria-label': `Take ${good(i)}`, 'aria-pressed': String(pick.includes(i)), onclick: () => { if (pick.length > 1) pick.shift(); pick.push(i); s.fill(draw()); } }, pic(GOOD_ICON[i], 28), h('b', {}, pick.filter((y) => y === i).length || '0')))) : null); })], more = affords(g, p, 'flyer'), s = this.T.sheet({ title: 'Your flyers', body: draw(), foot: h('button', { type: 'button', class: 'cta', disabled: !more, onclick: () => { s.shut(); this.do('flyer'); } }, more ? 'Get another' : `Another takes ${list(COST.flyer)}`) });
  }
  /** Everything about one player. */
  person(k) { const g = this.s.g, a = alleys(g, k), s = a.filter((c) => signed(g, c)).length; sheet(this.app, { title: this.T.name(k), body: [h('dl', { class: 'facts' }, [['Pins', `${pinsOf(g, k)} of ${this.s.goal}`], ['Goods', size(g, k)], ['Flyers', g.cards[k].length], ['Longest run of lanes', run(g, k)]].map(([x, y]) => h('div', {}, h('dt', {}, x), h('dd', {}, y)))), h('ul', { class: 'bt-list' }, [[a.length - s, 'alley', 'Alleys', 1], [s, 'sign', 'Neon signs', 2], [g.trophy[k], 'trophy', 'Trophies', 1], [g.longest === k ? 1 : 0, 'lane', 'Longest lane', 2]].filter((x) => x[0]).map(([n, art, name, each]) => h('li', {}, pic(art, 28, TEAM[k]), h('span', {}, name + (n > 1 ? `, ${n}` : '')), h('b', {}, some(n * each, 'pin'))))), a.length ? h('p', { class: 'aside-note' }, `Collects on ${and([...new Set(a.flatMap((c) => touching[c].filter((b) => g.land[b].n).map((b) => g.land[b].n)))].sort((x, y) => x - y).map(String))}.`) : null] }); }

  /* ---- trading */
  trade(p) {
    const T = this.T, app = this.app, g = this.s.g, others = T.seats.map((_, k) => k).filter((k) => k !== p), rates = GOODS.map((_, i) => rate(g, p, i)); let q = -1, out = [0, 0, 0, 0, 0], into = [0, 0, 0, 0, 0], from = GOODS.findIndex((_, i) => g.hand[p][i] >= rates[i]), get = -1, word = '';
    const again = () => { word = ''; s.fill(draw(), foot()); }, tab = (k, label, face) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(k === q), style: k < 0 ? '' : `--c:${TEAM[k]}`, onclick: () => { q = k; into = [0, 0, 0, 0, 0]; again(); } }, face, label);
    const row = (label, f) => h('div', {}, h('h3', {}, label), h('div', { class: 'bt-goods' }, GOODS.map((_, i) => f(i))));
    const bank = () => [row('You give', (i) => h('button', { type: 'button', 'aria-label': `Give ${rates[i]} ${good(i)}`, 'aria-pressed': String(i === from), disabled: g.hand[p][i] < rates[i], onclick: () => { from = i; if (get === i) get = -1; again(); } }, pic(GOOD_ICON[i], 30), h('b', {}, `${rates[i]} of ${g.hand[p][i]}`))), row('You get', (i) => h('button', { type: 'button', 'aria-label': `Get 1 ${good(i)}`, 'aria-pressed': String(i === get), disabled: i === from, onclick: () => { get = i; again(); } }, pic(GOOD_ICON[i], 30), h('b', {}, '1'))), h('p', { class: 'aside-note' }, `The bank takes ${BANK} of one good. A depot on your corner takes 2 of its own.`)];
    const step = (a, i, most, title) => h('button', { type: 'button', 'aria-label': `${title} ${good(i)}: ${a[i]}`, 'aria-pressed': String(!!a[i]), disabled: !most, onclick: () => { a[i] = a[i] >= most ? 0 : a[i] + 1; again(); } }, pic(GOOD_ICON[i], 30), h('b', {}, a[i] || (title === 'Give' ? `of ${most}` : '0')));
    const swap = () => [row('You give', (i) => step(out, i, into[i] ? 0 : g.hand[p][i], 'Give')), row('You get', (i) => step(into, i, out[i] ? 0 : 4, 'Get')), h('p', { class: 'aside-note' }, `${says(T.name(q), 'has')} ${some(size(g, q), 'good')}. Tap to add one more.`)], d = () => out.map((n, i) => n - into[i]);
    const draw = () => [h('div', { class: 'bt-tabs', role: 'radiogroup', 'aria-label': 'Trade with' }, tab(-1, 'The bank', pic('coin', 30)), others.map((k) => tab(k, T.name(k), h('span', { class: 'face' }, h('img', { src: app.face(T.seats[k].look), alt: '' }))))), q < 0 ? bank() : swap(), word ? h('p', { class: 'lead' }, word) : null];
    const foot = () => (q < 0 ? h('button', { class: 'cta', type: 'button', disabled: from < 0 || get < 0, onclick: () => { s.shut(); this.do('bank', from, get); } }, from < 0 ? `You need ${BANK} of one good` : get < 0 ? 'Pick what you want' : `Swap ${rates[from]} ${good(from)} for 1 ${good(get)}`) : h('button', { class: 'cta', type: 'button', disabled: !d().some((n) => n > 0) || !d().some((n) => n < 0), onclick: () => this.offer(p, q, d(), s, (w) => { word = w; s.fill(draw(), foot()); }) }, `Offer it to ${T.name(q)}`)), s = T.sheet({ title: 'Trade', body: draw(), foot: foot(), wide: true });
  }
  async offer(p, q, d, s, no) {
    const T = this.T, app = this.app, st = this.s, g = st.g, act = ['swap', q, ...d], ok = fair(g, p, q, d); if (T.seats[q].bot) { if (ok && likes(g, q, p, d.map((x) => -x), T.seats[q].bot)) { s.shut(); return this.do(...act); } sound.no(); return no(ok ? `${T.name(q)} says no.` : `${T.name(q)} can’t do that one.`); }
    s.shut(); T.panel({ title: `Waiting for ${T.name(q)}`, sub: 'They’re looking at your offer.', acts: [T.act('Take it back', () => T.waits?.ok(null))] }); const yes = ok && (await T.propose(q, act)); if (this.s !== st || app.phase !== 'act') return; if (yes) return this.do(...act); app.say(yes === null ? 'No deal this time' : ok ? `${T.name(q)} said no` : `${T.name(q)} can’t do that one`); T.ask(true);
  }
  valid(act, q) { return act[0] === 'swap' && act[1] === q && fair(this.s.g, this.s.turn, q, act.slice(2, 7)); }
  /** An offer, from the point of view of whoever it was made to. */
  terms([, , ...d]) { const col = (title, f) => h('div', {}, h('h3', {}, title), h('div', { class: 'bt-goods' }, d.flatMap((n, i) => (f(n) > 0 ? [h('span', {}, pic(GOOD_ICON[i], 32), h('b', {}, f(n)))] : [])))); return h('div', { class: 'bt-sides' }, col('You get', (n) => n), col('You give', (n) => -n)); }

  /* ---- house players */
  async think(skill) {
    const T = this.T, s = this.s, g = s.g, p = s.turn, key = `${g.round}:${p}`; if (s.need === 'free' && T.refused !== key && skill !== 'easy') {
      T.refused = key; const want = idea(g, p); if (want) for (const q of want.q) { const seat = T.seats[q], act = ['swap', q, ...want.d]; if (seat.bot) { if (likes(g, q, p, want.d.map((x) => -x), seat.bot)) return act; continue; } if (g.round - (T.bugged[q] ?? -9) < 2) continue; T.bugged[q] = g.round; T.note(`${says(T.name(p), 'wants')} to trade with ${whom(T.name(q))}`); if (await T.propose(q, act)) return act; if (this.s !== s) return null; }
    }
    return bot(g, skill);
  }
}
