/*
 * share.js: showing off a score. It draws a picture (your bowler, the score, the sheet), makes a link that opens a page about that score
 * (scorecode.js, app/play/score), and hands both to your phone's own share menu or to the site you pick.
 *
 * Everything is made on this device, and nothing goes anywhere until somebody taps a button here. No scripts from any social network.
 */
import { h, icon } from './dom.js';
import { TEAM, icon as art, shack } from './boardart.js';
import { FORMS } from './forms.js';
import { canShare, encode, tell } from './scorecode.js';
import { INK, P, READ, SOLID, STRIPES, ball, chance, circle, cloud, confetti, curve, cut, dab, dots, duck, line, pin, put, rainbow, rays, ribbon, shape, slab, trail, word } from './toons.js';
import { sheet } from './sheets.js';
import { sound } from './sound.js';

const W = 1080, H = 1350, TOP = 948; // the size most feeds show whole; where the score panel starts
const write = (c, t, x, y, size, col, { font = READ, weight = '800 ', align = 'left', max = 1e9 } = {}) => { do { c.font = `${font === READ ? weight : ''}${size}px ${font}`; } while (c.measureText(t).width > max && (size *= 0.95) > 12); c.fillStyle = col; c.textAlign = align; c.textBaseline = 'middle'; c.fillText(t, x, y); return c.measureText(t).width; };

/* ------------------------------------------------------------------ behind the bowler: one scene for each kind of game */
const hill = (c, y, high, len, off, col) => dab(c, col, (q) => { q.moveTo(-len, y); for (let x = -off - len; x < W + len; x += len) q.quadraticCurveTo(x + len / 2, y - high * 2, x + len, y); q.lineTo(W + len, H); q.lineTo(-len, H); q.closePath(); });
const BACK = {
  lane(c, g, D) {
    rays(c, 730, 640, 1500, P.ember, P.orange, 0.16, 18); dots(c, W, TOP, 1); const p = [[-160, 940], [760, 1010], [-120, 470], [1240, 560]]; trail(c, curve((u) => { const v = 1 - u; return [0, 1].map((n) => v ** 3 * p[0][n] + 3 * v * v * u * p[1][n] + 3 * v * u * u * p[2][n] + u ** 3 * p[3][n]); }), 1, 40);
    const tall = 250 * Math.sqrt(FORMS[g.form].pin.h / 15); [[120, 690, -0.5, 'shock'], [430, 640, 0.35, 'dizzy'], [980, 560, 0.7, 'shock'], [60, 470, -1.1, 'dizzy']].forEach(([x, y, r, mood], i) => put(c, x, y, { r, s: 1 - i * 0.07 }, () => { c.translate(0, tall * 0.4); pin(c, 1, g.form, tall, { mood, arms: [[-0.28, -0.3], [0.28, -0.3]] }); })); put(c, 232, TOP - 104, {}, () => ball(c, 1, D.ball, 118, 0.5, { shades: true })); confetti(c, W, TOP, 1.3, 60, 4);
  },
  green(c, g, D) { dab(c, '#ffd98a', (q) => q.rect(0, 0, W, TOP)); rainbow(c, 300, 900, 620, 70, [P.ember, P.orange, P.yellow, P.cream], Math.PI, Math.PI * 2); cloud(c, 190, 560, 1); cloud(c, 930, 470, 0.8); dots(c, W, TOP, 1); hill(c, 820, 70, 900, 200, '#a5d48b'); hill(c, 900, 50, 1300, 500, P.grass); put(c, 330, 880, {}, () => { dab(c, INK, (q) => q.ellipse(0, 0, 66, 20, 0, 0, 7)); line(c, INK, 20, (q) => { q.moveTo(0, 0); q.lineTo(0, -330); }); line(c, P.cream, 9, (q) => { q.moveTo(0, 0); q.lineTo(0, -330); }); cut(c, P.red, 9, shape([6, -330], [150, -285], [6, -236])); }); put(c, 160, 862, {}, () => ball(c, 1, D.ball, 62, 0.4)); },
  road(c, g, D) { dab(c, '#8fd3c8', (q) => q.rect(0, 0, W, TOP)); rainbow(c, 330, 850, 640, 68, [P.rust, P.ember, P.orange, P.yellow, P.cream], Math.PI, Math.PI * 2); cloud(c, 960, 500, 0.8); dots(c, W, TOP, 1); hill(c, 812, 90, 620, 240, '#3f8f7a'); hill(c, 850, 50, 460, 90, '#2b6f63'); dab(c, '#39406a', (q) => q.rect(0, 846, W, 200)); line(c, INK, 12, (q) => { q.moveTo(-10, 846); q.lineTo(W + 10, 846); }); c.fillStyle = P.cream; for (let i = 0; i < 7; i++) c.fillRect(i * 190 - 40, 896, 100, 13); put(c, 170, 846, { s: 2.35 }, () => shack(c, D.col, 3)); put(c, 415, 846, { s: 1.7 }, () => shack(c, D.col, 1)); art(c, 'coin', 330, 560, 96); art(c, 'coin', 90, 520, 70); art(c, 'pot', 545, 800, 150); },
  town(c, g, D) { const dusk = c.createLinearGradient(0, 0, 0, TOP); dusk.addColorStop(0, '#23306b'); dusk.addColorStop(0.62, '#7a3f86'); dusk.addColorStop(1, '#e8834a'); c.fillStyle = dusk; c.fillRect(0, 0, W, TOP); for (let i = 0; i < 40; i++) dab(c, P.cream, circle(W * chance(i), 560 * chance(i + 40), 2 + 4 * chance(i + 80))); dots(c, W, TOP, 1); for (let i = 0; i < 9; i++) { const tall = 180 + 230 * chance(i + 3), x = i * 128 - 20; dab(c, '#1a2150', (q) => q.rect(x, TOP - 60 - tall, 121, tall + 60)); for (let j = 0; j < 10; j++) if (chance(i * 9 + j) > 0.45) dab(c, '#ffd27a', (q) => q.rect(x + 20 + (j % 2) * 52, TOP - 40 - tall + Math.floor(j / 2) * 48, 27, 25)); } put(c, 190, TOP + 6, { s: 2.5 }, () => shack(c, D.col, 3)); put(c, 440, TOP + 8, {}, () => duck(c, 1, 215, { mood: 'smug' })); },
};

/* ------------------------------------------------------------------ the picture */
/** Draw it. who: a game, its state and a seat. named: put their name on it. Returns a canvas. */
export function picture(app, { game: g, state: s, seat }, { named = true } = {}) {
  const cv = Object.assign(document.createElement('canvas'), { width: W, height: H }), c = cv.getContext('2d'), p = g.players[seat], T = tell(facts({ game: g, state: s, seat })), D = { ball: { a: '#ff7a2f', b: '#17181b', finish: 'swirl', ...p.ball, kind: FORMS[g.form].ball.kind === 'ninepin' ? 'duckpin' : FORMS[g.form].ball.kind }, col: TEAM[seat] };
  BACK[{ trip: 'road', ville: 'town', golf: 'green' }[g.mode] || 'lane'](c, g, D); app.bowler.set(p.id, p.look, g.form); app.sticker.begin(); app.sticker.draw(c, 1, 'strike', 0.92, 752, TOP + 34, 440); app.sticker.begin();
  word(c, 1, 'DUX LANES', W / 2, 112, 74, { look: 'hero', how: 'still' }); word(c, 1, T.big, W / 2, 400, 330, { how: 'still', max: 930, look: T.won ? 'gold' : 'hero' }); ribbon(c, T.title.replace(/^[\d,$]+ (points )?in /, 'in ').replace(/^./, (x) => x.toUpperCase()), W / 2, 478, 47, { max: 960 });
  c.fillStyle = P.night; c.fillRect(0, TOP, W, H - TOP); STRIPES.forEach((col, i) => { c.fillStyle = col; c.fillRect(0, TOP + i * 9, W, 10); }); const y = TOP + 36, who = named && p.name && p.name !== 'You' ? p.name : ''; let x = 40;
  if (who) { c.font = `800 46px ${READ}`; const w = Math.min(430, c.measureText(who).width); dab(c, P.orange, shape([0, y], [w + 96, y], [w + 78, y + 84], [0, y + 84])); write(c, who, 40, y + 44, 46, INK, { max: 430 }); x = w + 118; } write(c, T.game.replace(/^./, (z) => z.toUpperCase()), x, y + 44, 38, P.cream, { max: W - x - 40, weight: '700 ' });
  if (T.cells.length) { const n = T.cells.length, rows = n > 10 ? 2 : 1, per = Math.ceil(n / rows), cw = Math.min(196, 1000 / per), ch = rows > 1 ? 68 : 142, X = 40 + (1000 - cw * per) / 2, Y = y + 100; T.cells.forEach((q, i) => { const a = X + (i % per) * cw, b = Y + Math.floor(i / per) * (ch + 8), hit = q.marks.some((m) => m === 'X' || m === '/'); dab(c, hit ? 'rgba(232,131,74,.3)' : 'rgba(255,255,255,.09)', slab(a + 3, b, cw - 6, ch, 12)); if (rows > 1) return write(c, String(q.sum ?? ''), a + cw / 2, b + ch / 2 + 2, 38, P.cream, { align: 'center' }); write(c, q.marks.join(' '), a + cw / 2, b + 44, 40, hit ? P.yellow : P.cream, { align: 'center', max: cw - 18 }); write(c, String(q.sum ?? ''), a + cw / 2, b + 100, 38, '#aab3d8', { align: 'center', weight: '700 ', max: cw - 16 }); }); }
  else { const said = [T.place, ...T.sub.split(', ')].filter(Boolean).slice(0, 3), cw = 1000 / said.length; said.forEach((t, i) => { dab(c, i || !T.place ? 'rgba(255,255,255,.09)' : 'rgba(232,131,74,.3)', slab(40 + i * cw + 5, y + 106, cw - 10, 128, 16)); write(c, t.replace(/^./, (z) => z.toUpperCase()), 40 + (i + 0.5) * cw, y + 171, 41, i || !T.place ? P.cream : P.yellow, { align: 'center', max: cw - 44 }); }); }
  write(c, 'DUX', 40, H - 62, 84, P.orange, { font: '"Dux Stripe", ' + SOLID }); write(c, `${T.cells.length && T.place ? `${T.place}. ` : ''}${T.dare} at duxbowling.com/play`, W - 40, H - 60, 43, P.cream, { align: 'right', max: 780 }); return cv;
}
/** What tell() wants to know about a game on this device. */
function facts({ game: g, state: s, seat }) { const over = s.phase === 'over'; return { form: s.form, mode: s.mode, state: s, seat, frames: s.frames, tap: s.tap, of: s.players.length, place: over && s.players.length > 1 && s.winners?.includes(seat) ? 1 : 0, done: over || g.mode === 'practice' }; }

/* ------------------------------------------------------------------ the panel */
/** Whose scores can be shared from here: the people holding this phone. */
const mine = (app) => app.game.players.flatMap((p, k) => (!p.bot && app.table.mine(p) ? [k] : []));
export const sharable = (app) => !app.big && !!app.game && canShare(app.state) && mine(app).length > 0;
export function shareScore(app) {
  const g = app.game, s = app.state, seats = mine(app), blob = {}; let seat = seats.find((k) => g.players[k].id === app.uid) ?? seats[0], named = true, T, url, file, pic; if (!sharable(app)) return;
  const site = (to) => h('a', { class: 'bt', target: '_blank', rel: 'noopener noreferrer', href: to }), make = () => {
    const from = { game: g, state: s, seat }; T = tell(facts(from)); url = `${location.origin}/play/score/${encode(g, s, seat)}`; const cv = picture(app, from, { named }), data = cv.toDataURL('image/jpeg', 0.92), raw = atob(data.split(',')[1]), bytes = Uint8Array.from(raw, (x) => x.charCodeAt(0)); file = new File([bytes], `dux-lanes-${T.big.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'score'}.jpg`, { type: 'image/jpeg' }); if (blob.url) URL.revokeObjectURL(blob.url); blob.url = URL.createObjectURL(file); pic = h('img', { class: 'scorepic', src: blob.url, alt: `Your score picture. ${T.title}.`, width: W, height: H });
    if (app.phase === 'over') { const w = g.players[s.winners?.length && g.players.length > 1 ? s.winners[0] : seat]; app.bowler.set(w.id, w.look, g.form); app.bowler.ready(0); app.bowler.turn(true); } else if (app.phase !== 'home') { const up = app.player(); app.bowler.set(up.id, up.look, g.form); app.bowler.ready(app.x || 0); } // put whoever was on the lane back
  };
  const say = () => `${T.said} ${T.dare}:`, native = () => { try { return !!navigator.canShare?.({ files: [file] }); } catch { return false; } }, go = async (data) => { try { await navigator.share(data); } catch (e) { if (e?.name !== 'AbortError') app.say('Sharing didn’t open. Save the picture and post it yourself.', 3.4); } }, q = encodeURIComponent;
  const draw = () => [seats.length > 1 ? h('div', { class: 'bt-tabs', role: 'radiogroup', 'aria-label': 'Whose score' }, seats.map((k) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(k === seat), onclick: () => { seat = k; make(); fill(); } }, h('span', { class: 'face' }, h('img', { src: app.face(g.players[k].look), alt: '' })), g.players[k].name))) : null, pic,
    h('div', { class: 'sends' }, h(site(`https://www.facebook.com/sharer/sharer.php?u=${q(url)}`), null, 'Facebook'), h(site(`https://x.com/intent/tweet?text=${q(say())}&url=${q(url)}`), null, 'X'), h(site(`https://www.threads.com/intent/post?text=${q(say())}&url=${q(url)}`), null, 'Threads'), h('button', { type: 'button', class: 'bt', onclick: async () => { try { await navigator.clipboard.writeText(url); app.say('Link copied'); } catch { app.say(url, 6); } } }, 'Copy link'), native() ? h('a', { class: 'bt', href: blob.url, download: file.name }, 'Save picture') : null),
    g.players[seat].name && g.players[seat].name !== 'You' ? h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: named, onchange: (e) => { named = e.target.checked; make(); fill(); } }), h('span', {}, 'Put my name on the picture')) : null, h('p', { class: 'aside-note' }, 'Nothing is posted until you do it. The link shows the score, but not your name or your bowler.')];
  const foot = () => (native() ? h('button', { type: 'button', class: 'cta', onclick: () => go({ files: [file], title: 'Dux Lanes', text: `${say()} ${url}` }) }, icon('share', 20), 'Share') : h('a', { class: 'cta', href: blob.url, download: file.name }, 'Save picture')), fill = () => p.fill(draw(), foot());
  make(); sound.fx('snap'); const p = sheet(app, { title: 'Share your score', body: draw(), foot: foot(), onclose: () => setTimeout(() => URL.revokeObjectURL(blob.url), 60000) }); return p;
}
