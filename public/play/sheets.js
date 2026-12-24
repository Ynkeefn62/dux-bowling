/*
 * sheets.js: the panels that slide up over the alley. Adding bowlers, inviting friends, the TV, how to bowl, your locker, scoreboards.
 * Each one is a function that takes the running game (main.js) and builds its own contents.
 */
import { h, icon, rack } from './dom.js';
import { FORMS, count, racksFor } from './forms.js';
import { MAX_PLAYERS, board, golfName } from './rules.js';
import { AWARDS, BALLS, LIGHTS, ballById, has, how, levelOf } from './rewards.js';
import { SKILLS } from './bots.js';
import { STARTERS, starterRecipe } from '../avatar/registry.js';
import { WAYS, askMotion, canSwing } from './controls.js';
import { CHEERS, NICKS } from './house.js';
import { readCode } from './net.js';
import { count as tally } from './ads.js';
import { sound } from './sound.js';
import qr from './vendor/qr.js';

export function sheet(app, { title, body, foot, onclose, wide, keepOpen }) {
  const back = document.activeElement, box = h('div', { class: 'slip' + (wide ? ' wide' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title }), veil = h('div', { class: 'veil', onpointerdown: (e) => { if (e.target === veil && !keepOpen) shut(); } }, box);
  const shut = () => { if (!veil.isConnected) return; veil.remove(); app.sheets.delete(shut); removeEventListener('keydown', key, true); onclose?.(); back?.focus?.({ preventScroll: true }); app.fit(); }, key = (e) => { if ([...app.sheets].at(-1) !== shut) return; if (e.key === 'Escape' && !keepOpen) { e.stopPropagation(); shut(); } if (e.key === 'Tab') { const f = [...box.querySelectorAll('button, a[href], input, select, [tabindex="0"]')].filter((x) => !x.disabled && x.offsetParent); if (!f.length) return; const [a, z] = [f[0], f.at(-1)]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } } };
  const fill = (b, f = foot) => box.replaceChildren(h('header', {}, h('h2', { tabindex: -1 }, title), keepOpen ? null : h('button', { class: 'ic', type: 'button', 'aria-label': 'Close', onclick: shut }, icon('close'))), h('div', { class: 'in' }, b), f ? h('footer', {}, f) : ''); fill(body);
  app.sheets.add(shut); addEventListener('keydown', key, true); app.root.append(veil); box.querySelector('h2').focus({ preventScroll: true }); return { shut, fill, box };
}
const face = (app, look, cls = 'face') => h('span', { class: cls }, h('img', { src: app.face(look), alt: '' }));
export const code = (text) => { const q = qr(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`; const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', `-3 -3 ${n + 6} ${n + 6}`); s.setAttribute('class', 'qr'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', 'Code to scan'); s.innerHTML = `<rect x="-3" y="-3" width="${n + 6}" height="${n + 6}" fill="#fff"/><path d="${d}" fill="#0d1328" shape-rendering="crispEdges"/>`; return s; };

/* ------------------------------------------------------------------ who's bowling */
export function addBowler(app) {
  const full = app.table.seats.length >= MAX_PLAYERS, row = (ic, name, line, on) => h('button', { class: 'row', type: 'button', onclick: on, disabled: full }, h('span', { class: 'ri' }, icon(ic)), h('span', {}, h('b', {}, name), h('small', {}, line)));
  const s = sheet(app, { title: 'Add a bowler', body: [
    full ? h('p', { class: 'lead' }, `A lane holds ${MAX_PLAYERS} bowlers.`) : null,
    row('people', 'Someone here with you', 'Pass this phone around, one turn at a time', () => { s.shut(); editSeat(app, null); }),
    row('share', 'A friend somewhere else', 'Send a link. They bowl on their own phone', () => { s.shut(); invite(app); }),
    h('h3', {}, 'House bowlers'), h('div', { class: 'skills' }, Object.entries(SKILLS).map(([k, v]) => h('button', { type: 'button', class: 'pill', disabled: full, onclick: () => { s.shut(); app.addBot(k); } }, v.name))),
  ] });
}
/** Name, avatar and ball for one bowler on this phone. seat null makes a new one. */
export function editSeat(app, seat) {
  const me = seat?.id === app.uid, mine = app.me?.bowlers || [], draft = app.draft(), looks = [...mine.map((b) => [b.label || 'My bowler', b.recipe]), ...(draft ? [['The one you built', draft]] : []), ...Object.keys(STARTERS).map((id) => [STARTERS[id].label, starterRecipe(id)])];
  let look = seat?.look || looks[(Math.random() * looks.length) | 0][1], ball = seat?.ball?.id ? ballById(seat.ball.id) : BALLS[(Math.random() * 4) | 0]; const name = h('input', { type: 'text', maxlength: 16, value: seat?.name || '', placeholder: 'Name', autocomplete: 'off', 'aria-label': 'Name', enterkeyhint: 'done' }), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const people = h('div', { class: 'looks', role: 'radiogroup', 'aria-label': 'Bowler' }), balls = h('div', { class: 'balls', role: 'radiogroup', 'aria-label': 'Ball' });
  const drawLooks = () => people.replaceChildren(...looks.map(([label, r]) => h('button', { type: 'button', class: 'lk', role: 'radio', 'aria-checked': String(same(r, look)), 'aria-label': label, onclick: () => { look = r; drawLooks(); } }, face(app, r)))), drawBalls = () => balls.replaceChildren(...BALLS.map((b) => { const got = has(app.stats, b); return h('button', { type: 'button', class: 'bl' + (got ? '' : ' no'), role: 'radio', 'aria-checked': String(b === ball), 'aria-label': got ? b.name : `${b.name}. Locked. ${how(b)}`, title: got ? b.name : how(b), onclick: () => { if (!got) return app.say(how(b)); ball = b; drawBalls(); } }, dot(b), got ? null : icon('lock', 14)); }));
  drawLooks(); drawBalls();
  const save = () => { const n = name.value.trim() || (me ? 'Me' : `Bowler ${app.table.seats.length + 1}`); s.shut(); if (me) { app.prefs.name = n; app.prefs.ball = ball.id; app.prefs.look = look; app.savePrefs(); } app.table.sit({ id: seat?.id, name: n, look, ball, nick: seat?.nick ?? (Math.random() * NICKS.length) | 0 }); };
  const s = sheet(app, { title: me ? 'You' : seat ? seat.name : 'New bowler', body: [name, h('div', { class: 'lab' }, h('h3', {}, 'Bowler'), h('a', { class: 'link', href: '/build' }, me ? 'Build your own' : 'Build one')), people, h('h3', {}, 'Ball'), balls, me ? h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: app.prefs.seen, onchange: (e) => { app.prefs.seen = e.target.checked; app.savePrefs(); app.align(); } }), h('span', {}, `Let other lanes see me, as "${NICKS[app.prefs.nick]}"`)) : null], foot: [seat && app.table.seats.length > 1 ? h('button', { class: 'bt', type: 'button', onclick: () => { s.shut(); app.table.leave(seat.id); } }, 'Take off the lane') : null, h('button', { class: 'cta', type: 'button', onclick: save }, 'Save')] });
  name.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); }); if (!seat) name.focus();
}
export const dot = (b) => h('i', { class: `dot ${b.finish}`, style: `--a:${b.a};--b:${b.b}` });

/* ------------------------------------------------------------------ friends in other places */
export function invite(app) {
  if (!app.prefs.name && !app.me) return askName(app, () => invite(app)); const s = sheet(app, { title: 'Invite friends', body: h('p', { class: 'lead' }, 'Opening your lane…') }); app.openLane().then((ok) => {
    if (!ok) return s.fill(h('p', { class: 'lead' }, "We can't connect right now. You can still pass this phone around, or try again in a minute.")); const url = `${location.origin}/play?lane=${app.table.code}`, list = h('ul', { class: 'here' });
    const who = () => list.replaceChildren(...app.table.list.map((p) => { const seats = app.table.seats.filter((x) => x.dev === p.dev && !x.bot), us = p.dev === app.dev; return h('li', {}, icon(p.role === 'tv' ? 'tv' : 'people', 18), h('span', {}, p.role === 'tv' ? 'A TV' : us ? 'This phone' : seats.map((x) => x.name).join(', ') || 'Someone new'), !us && app.table.captain ? h('button', { class: 'link', type: 'button', onclick: () => { app.table.kick(p.dev); who(); } }, 'Remove') : null); })); app.onPeople = who; who();
    s.fill([h('p', { class: 'lead' }, 'Friends open this link on their own phones, or type the code at duxbowling.com/play.'), h('div', { class: 'codebox' }, code(url), h('div', {}, h('b', { class: 'code' }, app.table.code), h('button', { class: 'cta', type: 'button', onclick: () => share(app, url) }, icon('share', 18), 'Send the link'))), h('h3', {}, 'On this lane'), list, h('div', { class: 'or' }, h('h3', {}, 'Got a code?'), codeBox(app, () => s.shut()))]);
  });
}
async function share(app, url) { const text = `Come bowl with me. Lane ${app.table.code}:`; try { if (navigator.share) return await navigator.share({ title: 'Dux Bowling', text, url }); } catch (e) { if (e?.name === 'AbortError') return; } try { await navigator.clipboard.writeText(url); app.say('Link copied'); } catch { app.say(url); } }
export function codeBox(app, then) { const i = h('input', { class: 'codein', type: 'text', maxlength: 5, autocapitalize: 'characters', autocomplete: 'off', spellcheck: 'false', placeholder: 'KXWPT', 'aria-label': 'Five-letter lane code' }), go = () => { const c = readCode(i.value); if (!c) return app.say('Codes are five letters'); then?.(); app.joinLane(c); }; i.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); }); return h('div', { class: 'codeline' }, i, h('button', { class: 'bt', type: 'button', onclick: go }, 'Join')); }
export function askName(app, then) { const i = h('input', { type: 'text', maxlength: 16, placeholder: 'Your name', 'aria-label': 'Your name', autocomplete: 'given-name', enterkeyhint: 'done' }), go = () => { const n = i.value.trim(); if (!n) return i.focus(); app.prefs.name = n; app.savePrefs(); s.shut(); app.sitMe(); then(); }, s = sheet(app, { title: 'What should friends call you?', body: [i, h('p', { class: 'aside-note' }, 'Only people on your lane see this. Other lanes just see a nickname.')], foot: h('button', { class: 'cta', type: 'button', onclick: go }, 'Continue') }); i.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); }); i.focus(); }

/* ------------------------------------------------------------------ on the TV */
export function tv(app) {
  const on = app.table.tv, desk = 'PresentationRequest' in window && !/Android/i.test(navigator.userAgent), s = sheet(app, { title: on ? 'Your lane is on the TV' : 'Put it on the TV', body: on ? [h('p', { class: 'lead' }, 'The TV shows the lane. This phone is your ball.'), h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: app.prefs.pad === false, onchange: (e) => { app.prefs.pad = e.target.checked ? false : true; app.savePrefs(); app.layout(); } }), h('span', {}, 'Show the lane on this phone too')), h('p', { class: 'aside-note' }, 'More people can join: scan the code on the TV.')]
    : [h('ol', { class: 'steps' }, h('li', {}, h('b', {}, 'On the TV, open '), h('strong', {}, 'duxbowling.com/tv'), h('small', {}, "In the TV's own web browser, or on a laptop plugged into it.")), h('li', {}, h('b', {}, 'Scan the code it shows'), h('small', {}, 'With your phone camera. Or type the letters here:'), codeBox(app, () => s.shut()))), desk ? h('button', { class: 'row', type: 'button', onclick: () => { s.shut(); app.cast(); } }, h('span', { class: 'ri' }, icon('tv')), h('span', {}, h('b', {}, 'Cast from this computer'), h('small', {}, 'Chrome and Edge can send the lane to a Chromecast or Google TV'))) : null] });
}

/* ------------------------------------------------------------------ how to bowl */
export function controls(app) {
  const P = app.prefs, draw = () => [h('div', { class: 'ways', role: 'radiogroup', 'aria-label': 'How to bowl' }, Object.entries(WAYS).map(([k, w]) => h('button', { type: 'button', class: 'row pick', role: 'radio', 'aria-checked': String(P.control === k), onclick: async () => { if (k === 'swing') { if (!canSwing()) return app.say('Swinging needs a phone. Open duxbowling.com/play on yours.'); if (!(await askMotion())) return app.say("Your phone didn't allow motion. Close this page, open it again and tap Allow."); } app.controls.setWay(k); app.savePrefs(); s.fill(draw()); } }, h('span', { class: 'ri' }, icon(w.icon)), h('span', {}, h('b', {}, w.name), h('small', {}, w.line))))),
    P.control === 'swing' ? h('div', { class: 'note' }, h('b', {}, 'Before you swing'), h('p', {}, 'Hold the phone like a TV remote, thumb on the button. Check the space around you, and keep hold of the phone: only your thumb lets go. Rotation lock helps.'), sw('My shots go the wrong way', 'flip')) : null,
    h('h3', {}, 'Help'), sw('Show where the ball is headed', 'guide'), app.table.captain && !app.game ? h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: app.table.setup.bumpers, onchange: (e) => app.table.change({ bumpers: e.target.checked }) }), h('span', {}, 'Bumpers up')) : null], sw = (label, key) => h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: !!P[key], onchange: (e) => { P[key] = e.target.checked; app.savePrefs(); } }), h('span', {}, label)), s = sheet(app, { title: 'How to bowl', body: draw() });
}

/* ------------------------------------------------------------------ your locker */
export function locker(app) {
  const st = app.stats, L = levelOf(st.points), got = Object.keys(st.awards).length, best = Object.entries(st.best).filter(([k]) => k.endsWith(':standard')).map(([k, v]) => [FORMS[k.split(':')[0]]?.name, v]).filter((x) => x[0]), draw = () => [
    h('div', { class: 'lvl' }, h('b', {}, `Level ${L.level}`), h('div', { class: 'meter', role: 'img', 'aria-label': `${L.into} of ${L.of} points to the next level` }, h('i', { style: `width:${Math.max(3, (100 * L.into) / L.of)}%` })), h('small', {}, `${(L.of - L.into).toLocaleString('en-US')} points to level ${L.level + 1}`)),
    app.me ? null : h('a', { class: 'save', href: '/account' }, h('b', {}, 'Keep these for good'), h('span', {}, 'Sign in with your email. The same account will work on real Dux lanes.')),
    h('h3', {}, 'Your ball'), h('div', { class: 'balls big', role: 'radiogroup', 'aria-label': 'Ball' }, BALLS.map((b) => { const ok = has(st, b); return h('button', { type: 'button', class: 'bl' + (ok ? '' : ' no'), role: 'radio', 'aria-checked': String(app.prefs.ball === b.id), 'aria-label': ok ? b.name : `${b.name}. Locked. ${how(b)}`, onclick: () => { if (!ok) return app.say(how(b)); app.prefs.ball = b.id; app.savePrefs(); app.sitMe(); s.fill(draw()); } }, dot(b), ok ? null : icon('lock', 14), h('small', {}, ok ? b.name : how(b))); })),
    h('h3', {}, 'House lights'), h('div', { class: 'skills' }, LIGHTS.map((l) => { const ok = has(st, l); return h('button', { type: 'button', class: 'pill' + (ok ? '' : ' no'), 'aria-pressed': String(app.prefs.light === l.id), onclick: () => { if (!ok) return app.say(`${how(l)} to switch this on`); app.prefs.light = l.id; app.savePrefs(); app.lights(); s.fill(draw()); } }, l.name, ok ? null : icon('lock', 13)); })),
    h('h3', {}, `Awards, ${got} of ${AWARDS.length}`), h('ul', { class: 'awards' }, AWARDS.map((a) => h('li', { class: st.awards[a.id] ? 'got' : '' }, icon(st.awards[a.id] ? 'trophy' : 'lock', 20), h('span', {}, h('b', {}, a.name), h('small', {}, a.line))))),
    h('h3', {}, 'So far'), h('dl', { class: 'facts' }, [['Games', st.games], ['Pins', st.pins], ['Strikes', st.strikes], ['Spares', st.spares], ...best.map(([n, v]) => [`Best ${n.toLowerCase()}`, v])].map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v.toLocaleString('en-US')))))], s = sheet(app, { title: 'Your locker', body: draw(), wide: true });
}

/* ------------------------------------------------------------------ choosing pins */
export function pickRack(app, { form, title, line, start, ok, onclose }) {
  const f = FORMS[form]; let mask = start || 0; const draw = () => [h('p', { class: 'lead' }, line), h('div', { class: 'rackpick' }, rack(form, mask, { pick: (i) => { mask ^= 1 << i; s.fill(draw(), foot()); s.box.querySelectorAll('.pin')[i]?.focus(); } })), h('div', { class: 'skills' }, racksFor(form).map(([n, m]) => h('button', { type: 'button', class: 'pill', 'aria-pressed': String(m === mask), onclick: () => { mask = m; s.fill(draw(), foot()); } }, n)), h('button', { type: 'button', class: 'pill', onclick: () => { do mask = (Math.random() * (f.all + 1)) | 0; while (count(mask) < 1 || count(mask) > 6); s.fill(draw(), foot()); } }, 'Surprise me'))], foot = () => h('button', { class: 'cta', type: 'button', disabled: !mask, onclick: () => { done = true; s.shut(); ok(mask); } }, mask ? `Set ${count(mask) === 1 ? 'this pin' : `these ${count(mask)} pins`}` : 'Pick some pins'); let done = false; const s = sheet(app, { title, body: draw(), foot: foot(), keepOpen: !onclose, onclose: () => !done && onclose?.() }); return s;
}

/* ------------------------------------------------------------------ the scoreboard */
export function scoreTable(b, { big } = {}) {
  const nine = b.cols && b.rows[0]?.cells.some((c) => c.clearing), golf = b.rows[0]?.cells[0]?.par !== undefined;
  if (!b.cols) return h('table', { class: 'sc free' }, h('tbody', {}, b.rows.map((r) => h('tr', { class: cls(r) }, h('th', { scope: 'row' }, r.name, r.role ? h('small', {}, r.role) : r.sub ? h('small', {}, r.sub) : null), h('td', { class: 'marks' }, r.letters !== undefined ? letters(r.letters) : r.hits !== undefined ? dots(r) : r.cells.map((c) => h('span', {}, c.marks[0]))), h('td', { class: 'tot' }, r.letters !== undefined ? '' : r.total.toLocaleString?.('en-US') ?? r.total)))));
  return h('div', { class: 'scwrap' }, h('table', { class: `sc${golf ? ' golf' : ''}${big ? ' big' : ''}${b.cols > 10 ? ' long' : ''}` }, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, golf ? 'Hole' : nine ? 'Throws' : 'Frame'), Array.from({ length: b.cols }, (_, i) => h('th', { scope: 'col' }, nine ? `${i * 5 + 1}-${i * 5 + 5}` : i + 1)), h('th', { scope: 'col' }, golf ? 'Rolls' : 'Total')), golf ? h('tr', { class: 'par' }, h('th', {}, 'Par'), b.rows[0].cells.map((c) => h('td', {}, c.par)), h('td', {}, b.rows[0].cells.reduce((a, c) => a + c.par, 0))) : null), h('tbody', {}, b.rows.map((r) => h('tr', { class: cls(r) }, h('th', { scope: 'row' }, r.name), r.cells.map((c) => h('td', { class: (c.on ? 'on' : '') + (c.vs < 0 ? ' under' : c.vs > 0 ? ' over' : ''), title: c.vs !== null && c.vs !== undefined ? golfName(c.sum, c.par) : null }, golf || nine ? h('b', {}, c.sum ?? '') : [h('span', { class: 'mk' }, c.marks.map((m, i) => h('i', { class: i === 0 && c.split ? 'split' : '' }, m))), h('b', {}, c.sum ?? '')])), h('td', { class: 'tot' }, r.total))))));
}
const cls = (r) => [r.up && 'up', r.out && 'out', r.won && 'won'].filter(Boolean).join(' ');
export const letters = (l) => [...'SPARE'].map((c, i) => h('span', { class: 'let' + (i < l.length ? ' on' : '') }, c)), dots = (r) => h('span', { class: 'dots', role: 'img', 'aria-label': `${r.hits} hits. ${r.need} needed.` }, Array.from({ length: 10 }, (_, i) => h('i', { class: (i < r.hits ? 'on' : '') + (i === r.need - 1 ? ' need' : '') })));
export const scoreboard = (app) => sheet(app, { title: app.state ? board(app.state).title : 'Scores', body: scoreTable(board(app.state)), wide: true });

/* ------------------------------------------------------------------ the menu during a game, and saying hello to other lanes */
export function menu(app) {
  const row = (ic, name, on, line) => h('button', { class: 'row', type: 'button', onclick: () => { s.shut(); on(); } }, h('span', { class: 'ri' }, icon(ic)), h('span', {}, h('b', {}, name), line ? h('small', {}, line) : null)), s = sheet(app, { title: 'Menu', body: [
    row('trophy', 'Scoreboard', () => scoreboard(app)), row(WAYS[app.prefs.control].icon, 'How to bowl', () => controls(app), WAYS[app.prefs.control].name), app.state?.mode === 'practice' ? row('edit', 'Change the pins', () => app.askRack(true)) : null, row('share', 'Invite friends', () => invite(app)), row('tv', app.table.tv ? 'TV' : 'Put it on the TV', () => tv(app)), row(sound.on ? 'sound' : 'mute', sound.on ? 'Turn sound off' : 'Turn sound on', () => app.mute()),
    app.table.captain ? row('close', app.state?.mode === 'practice' ? 'Done practicing' : 'End this game', () => app.quit()) : row('close', 'Leave this lane', () => app.leaveLane())] });
}
export function cheer(app, lane) { const l = app.house.lanes[lane]; if (!l) return; const s = sheet(app, { title: l.bot ? `Lane ${lane + 1}` : `Say something to ${l.names[l.up] || 'lane ' + (lane + 1)}`, body: l.bot ? h('p', { class: 'lead' }, `${l.names.join(' and ')} ${l.names.length > 1 ? 'are' : 'is'} with the house. When real bowlers are here, they take these lanes.`) : h('div', { class: 'cheers' }, CHEERS.map(([e, t], k) => h('button', { type: 'button', class: 'pill', onclick: () => { s.shut(); app.house.tell({ t: 'cheer', to: lane, k }); app.say(`${e} sent to lane ${lane + 1}`); } }, `${e} ${t}`))) }); }

/* ------------------------------------------------------------------ the end of a game */
export function results(app, { b, sum, fresh, points, news, ad, stopped }) {
  const win = b.rows.filter((r) => r.won), many = b.rows.length > 1, top = stopped && b.title === 'Practice' ? `${b.rows[0].total} made` : many ? (win.length > 1 ? 'A tie!' : `${win[0]?.name} wins!`) : sum?.record ? 'New best!' : b.title === 'Dux Hunt' ? 'Good hunting' : 'Good game', cap = app.table.captain, L = levelOf(app.stats.points);
  const s = sheet(app, { title: top, keepOpen: true, wide: true, body: [scoreTable(b), sum && points ? h('div', { class: 'earned' }, h('div', { class: 'lvl' }, h('b', {}, `Level ${L.level}`), h('div', { class: 'meter' }, h('i', { style: `width:${Math.max(3, (100 * L.into) / L.of)}%` })), h('small', {}, `${points} points earned`)), fresh.map((id) => { const a = AWARDS.find((x) => x.id === id); return h('div', { class: 'prize' }, icon('trophy', 22), h('span', {}, h('b', {}, a.name), h('small', {}, a.line))); }), news.map((n) => h('div', { class: 'prize' }, n.a ? dot(n) : icon('eye', 22), h('span', {}, h('b', {}, n.name), h('small', {}, n.a ? 'New ball in your locker' : 'New lights in your locker'))))) : null,
    !app.me && sum && points ? h('a', { class: 'save', href: '/account' }, h('b', {}, 'Keep your awards'), h('span', {}, 'Sign in with your email, free')) : null,
    ad ? h('a', { class: 'adcard', href: ad.url || null, target: ad.url?.startsWith('/') ? '' : '_blank', rel: 'noopener sponsored', onclick: () => tally(ad, 'tap'), style: `background:${ad.bg};color:${ad.ink}` }, ad.image ? h('img', { src: ad.image, alt: ad.name }) : h('b', {}, ad.name), ad.image ? null : h('span', {}, ad.line), ad.house ? null : h('small', {}, 'Sponsor')) : null], foot: cap ? [h('button', { class: 'bt', type: 'button', onclick: () => { s.shut(); app.home(); } }, 'Change game'), h('button', { class: 'cta', type: 'button', onclick: () => { s.shut(); app.table.start(); } }, 'Bowl again')] : h('p', { class: 'aside-note mid' }, 'Whoever opened the lane picks what is next.') });
  if (ad) tally(ad, 'view'); app.over = s; return s;
}
