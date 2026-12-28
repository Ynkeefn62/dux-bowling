/*
 * theme.js: the look of the Dux house. Every picture on the walls, lanes, pins and screens is drawn here in code.
 * Colors come from the site (app/globals.css). Two lightings: 'classic' (house lights up) and 'cosmic' (lights down, glow on).
 */
import * as THREE from '../avatar/vendor/three.js';
import { FORMS } from './forms.js';

export const C = { night: '#0b1022', navy: '#141a30', panel: '#1c2440', steel: '#33406b', cream: '#efe2c4', paper: '#f7f1e2', orange: '#e8834a', ember: '#d96a29', rust: '#a4451a', maple: '#e0b070' };
export const THEMES = {
  classic: { name: 'Classic', wall: '#252e4f', ceiling: '#1f2745', cap: '#28325a', strip: '#ffe2b8', stripK: 1, mine: '#ff9a5c', other: '#5a6aa6', gutter: '#3a3f55', lane: '#ffffff', light: 1, deck: '#fff3df', sky: 0xfff1de, ground: 0x7a5a48, key: 2.1, hemi: 1.35, fog: '#0d1328' },
  cosmic: { name: 'Cosmic', wall: '#150f35', ceiling: '#07061a', cap: '#1a1144', strip: '#7a5cff', stripK: 1.15, mine: '#ff7a3d', other: '#22d3c5', gutter: '#1b1440', lane: '#b9a5ff', light: 0.55, deck: '#ffe9ff', sky: 0xb7a6ff, ground: 0x3b1f6b, key: 1.25, hemi: 0.95, fog: '#07061a' },
};

Object.setPrototypeOf(THEMES, null);
export const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
export function texture(cv, { repeat = false, aniso = 8, mip = true } = {}) {
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; if (!mip) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; } return t;
}
const rng = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const shade = (hex, k) => '#' + [1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k))).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, t) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');

/** The site's lettering, ready before anything is painted with it. */
export const lettering = () => Promise.allSettled(['40px "Dux Stripe"', '40px "Dux Stripe Solid"', '700 40px Nunito', '600 40px Nunito'].map((f) => document.fonts.load(f, 'DUX 0123')));
export const STRIPE = '"Dux Stripe", "Dux Stripe Solid", sans-serif', SOLID = '"Dux Stripe Solid", ui-sans-serif, sans-serif', READ = 'Nunito, ui-sans-serif, system-ui, sans-serif';

/* ------------------------------------------------------------------ wood */
/** 39 boards across, like the real thing. One tile covers the lane's width and ten feet of its length. */
export function laneWood() {
  const W = 1024, H = 1024, cv = canvas(W, H), c = cv.getContext('2d'), R = rng(12), n = 39, w = W / n;
  for (let i = 0; i < n; i++) {
    const tone = mix('#e3b577', '#c98e4e', R() * R()), x = i * w; c.fillStyle = tone; c.fillRect(x, 0, w + 1, H);
    for (let k = 0; k < 9; k++) { c.fillStyle = `rgba(${R() > 0.5 ? '110,62,24' : '255,226,176'},${0.05 + R() * 0.09})`; c.fillRect(x + R() * w, 0, 0.6 + R() * 2.4, H); }
    for (let k = 0; k < 5; k++) { c.fillStyle = `rgba(104,56,20,${0.05 + R() * 0.1})`; const y = R() * H; c.beginPath(); c.ellipse(x + R() * w, y, 1 + R() * 2, 20 + R() * 70, 0, 0, 7); c.fill(); }
    c.fillStyle = 'rgba(74,36,10,.34)'; c.fillRect(x, 0, 1.3, H);
  }
  return texture(cv, { repeat: true, aniso: 16 });
}
export function approachWood() {
  const S = 1024, cv = canvas(S, S), c = cv.getContext('2d'), R = rng(5), n = 34, w = S / n;
  for (let i = 0; i < n; i++) for (let y = -R() * 400; y < S; ) { const h = 520 + R() * 700, x = i * w; c.fillStyle = mix('#d8a869', '#cb965a', R()); c.fillRect(x, y, w + 1, h); for (let k = 0; k < 6; k++) { c.fillStyle = `rgba(96,50,18,${0.04 + R() * 0.08})`; c.fillRect(x + R() * w, y, 0.8 + R() * 2, h); } c.fillStyle = 'rgba(70,34,10,.26)'; c.fillRect(x, y, w, 1.4); y += h; if (y > S) break; }
  for (let i = 0; i < n; i++) { c.fillStyle = 'rgba(70,34,10,.24)'; c.fillRect(i * w, 0, 1.2, S); }
  return texture(cv, { repeat: true, aniso: 8 });
}
/** The carpet behind the lanes: pins, balls and boomerangs on navy, because it is a bowling alley. */
export function carpet() {
  const S = 512, cv = canvas(S, S), c = cv.getContext('2d'), R = rng(31); c.fillStyle = '#141b38'; c.fillRect(0, 0, S, S);
  for (let i = 0; i < 260; i++) { c.fillStyle = ['rgba(232,131,74,.5)', 'rgba(239,226,196,.35)', 'rgba(90,106,166,.5)'][i % 3]; c.fillRect(R() * S, R() * S, 2, 2); }
  const at = [[80, 90], [300, 60], [430, 210], [170, 260], [330, 330], [70, 420], [440, 450], [220, 470]];
  at.forEach(([x, y], i) => { c.save(); c.translate(x, y); c.rotate(R() * 6.3); if (i % 3 === 0) { c.fillStyle = C.orange; c.beginPath(); c.arc(0, 0, 22, 0, 7); c.fill(); c.fillStyle = '#141b38'; for (const [a, b] of [[-5, -6], [5, -6], [0, 5]]) { c.beginPath(); c.arc(a, b, 3, 0, 7); c.fill(); } } else if (i % 3 === 1) { c.strokeStyle = C.cream; c.lineWidth = 10; c.lineCap = 'round'; c.beginPath(); c.moveTo(-26, 16); c.quadraticCurveTo(0, -26, 26, 16); c.stroke(); } else { pinShape(c, 0, 26, 52, '#5a6aa6'); } c.restore(); });
  return texture(cv, { repeat: true });
}
export function pinShape(c, x, base, h, fill) { const o = FORMS.duckpin.pin.outline, k = h / FORMS.duckpin.pin.h; c.beginPath(); o.forEach(([y, d], i) => (i ? c.lineTo(x + (d / 2) * k, base - y * k) : c.moveTo(x + (d / 2) * k, base))); for (let i = o.length - 1; i >= 0; i--) c.lineTo(x - (o[i][1] / 2) * k, base - o[i][0] * k); c.closePath(); c.fillStyle = fill; c.fill(); }

/* ------------------------------------------------------------------ the pins' paint */
/** Paint by height, wrapped around the pin. v runs along the outline, so heights are turned into rows by the caller. */
export function pinPaint(form, look = 'plain') {
  const f = FORMS[form], H = 512, W = 64, cv = canvas(W, H), c = cv.getContext('2d'), y = (h) => H - (h / f.pin.h) * H, bar = (a, b, col) => { c.fillStyle = col; c.fillRect(0, y(b), W, y(a) - y(b)); };
  bar(0, f.pin.h, look === 'king' ? '#d2342a' : look === 'glow' ? '#eaffff' : '#ffffff');
  const g = c.createLinearGradient(0, y(f.pin.h * 0.3), 0, H); g.addColorStop(0, 'rgba(120,90,60,0)'); g.addColorStop(1, 'rgba(96,70,48,.3)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  const red = look === 'king' ? '#ffe7b0' : C.ember, neck = f.pin.outline.filter((p) => p[0] > f.pin.h * 0.5 && p[0] < f.pin.h * 0.85).reduce((a, b) => (b[1] < a[1] ? b : a))[0], s = f.pin.h / 15;
  if (form === 'candlepin') { bar(6.1, 6.5, red); bar(9.25, 9.65, red); }
  else if (form === 'fivepin') { bar(neck - 0.35, neck + 0.35, '#1b2342'); }
  else { bar(neck - 0.1 * s - 0.55 * s, neck - 0.1 * s, red); bar(neck + 0.35 * s, neck + 0.9 * s, red); }
  if (f.pin.band) { const [h, half] = f.pin.band; bar(h - half, h + half, form === 'fivepin' ? '#22252e' : '#3a3d48'); c.fillStyle = 'rgba(255,255,255,.16)'; c.fillRect(0, y(h + half * 0.5), W, 3); }
  bar(0, 0.22 * s, '#d8cdb8');
  return texture(cv, { aniso: 4 });
}

/* ------------------------------------------------------------------ the front of the house */
const bands = [C.rust, C.ember, C.orange, C.cream];
/** Retro stripes that sweep along all twelve lanes in one continuous wave. Drawn one lane wide at a time; i is the lane. */
export function maskArt(c, W, H, i, lanes, theme) {
  const cosmic = theme === 'cosmic'; c.fillStyle = cosmic ? '#120b35' : '#18213f'; c.fillRect(0, 0, W, H);
  const wave = (x, k) => H * 0.5 + Math.sin(((x + i * W) / (W * 4)) * Math.PI * 2) * H * 0.2 + (k - 1.5) * H * 0.15, cols = cosmic ? ['#3d1d8f', '#7a35e0', '#ff5fa8', '#22d3c5'] : bands;
  for (let k = 0; k < 4; k++) { c.strokeStyle = cols[k]; c.lineWidth = H * 0.112; c.beginPath(); for (let x = -8; x <= W + 8; x += 8) (x < 0 ? c.moveTo(x, wave(x, k)) : c.lineTo(x, wave(x, k))); c.stroke(); }
  // Every other lane gets a big ball riding the stripes, so it reads from the back of the room.
  if (i % 3 === 1) { const m = wave(W * 0.5, 1.5), r = H * 0.17, x = W * 0.5, y = m > H * 0.5 ? m - H * 0.3 - r * 1.15 : m + H * 0.3 + r * 0.7; c.fillStyle = cosmic ? '#22d3c5' : C.cream; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.fillStyle = cosmic ? '#120b35' : '#18213f'; for (const [a, b] of [[-0.2, -0.28], [0.22, -0.28], [0, 0.16]]) { c.beginPath(); c.arc(x + a * r, y + b * r, r * 0.13, 0, 7); c.fill(); } }
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(0,0,0,.42)'); g.addColorStop(0.3, 'rgba(0,0,0,0)'); g.addColorStop(0.8, 'rgba(255,240,214,.05)'); g.addColorStop(1, 'rgba(255,240,214,.3)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
}
/** The lane number under each panel. */
export function numberTag(c, W, H, n, mine, theme) { c.fillStyle = mine ? THEMES[theme].mine : theme === 'cosmic' ? '#1f1650' : '#222c52'; c.fillRect(0, 0, W, H); c.fillStyle = mine ? '#1a1024' : C.cream; c.font = `${H * 0.74}px ${SOLID}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(n), W / 2, H * 0.55); }

/** The neon sign on the back wall. */
export function neonSign(theme) {
  const W = 1024, H = 384, cv = canvas(W, H), c = cv.getContext('2d'); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  const glow = (txt, font, y, col, blur, core) => { c.font = font; c.shadowColor = col; for (const b of [blur, blur * 0.5]) { c.shadowBlur = b; c.fillStyle = col; c.fillText(txt, W / 2, y); } c.shadowBlur = 0; c.fillStyle = core; c.fillText(txt, W / 2, y); }; // the tube, and its light on the wall
  glow('DUX', `232px ${STRIPE}`, 236, theme === 'cosmic' ? '#ff5fa8' : '#ff6a1f', 46, theme === 'cosmic' ? '#ff8cc4' : '#ff8d47'); c.letterSpacing = '26px'; glow('BOWLING', `64px ${SOLID}`, 330, theme === 'cosmic' ? '#22d3c5' : '#ffdfae', 26, theme === 'cosmic' ? '#a5fff6' : '#fff6e2');
  return texture(cv, { aniso: 4 });
}

/* ------------------------------------------------------------------ soft spots */
export function softSpot(inner = 'rgba(20,8,2,.72)', mid = 'rgba(20,8,2,.3)', at = 0.45) { const S = 128, cv = canvas(S, S), c = cv.getContext('2d'), g = c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2); g.addColorStop(0, inner); g.addColorStop(at, mid); g.addColorStop(1, mid.replace(/[\d.]+\)$/, '0)')); c.fillStyle = g; c.fillRect(0, 0, S, S); return texture(cv); }

/* ------------------------------------------------------------------ sponsor spots */
const fit = (c, text, font, max, size) => { let s = size; do { c.font = font(s); if (c.measureText(text).width <= max) break; s *= 0.94; } while (s > 8); return s; };
/**
 * One sponsor's picture, any shape. ad: { name, line, bg, ink, accent, img (a loaded image), house }
 * Paid spots always carry the word Sponsor, so nobody has to guess.
 */
export function drawAd(c, W, H, ad) {
  c.save(); c.fillStyle = ad.bg || C.cream; c.fillRect(0, 0, W, H); const tall = H > W * 0.9, pad = Math.min(W, H) * 0.09;
  if (ad.img) { const k = Math.min((W - pad * 2) / ad.img.width, (H - pad * 2) / ad.img.height); c.drawImage(ad.img, (W - ad.img.width * k) / 2, (H - ad.img.height * k) / 2, ad.img.width * k, ad.img.height * k); }
  else {
    c.fillStyle = ad.accent || C.ember; if (tall) c.fillRect(0, H * 0.86, W, H * 0.14); else c.fillRect(0, 0, W * 0.035, H);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = ad.ink || C.navy; const mid = tall ? W / 2 : W * 0.5 + W * 0.0175, room = W - pad * 2.6;
    const lines = tall ? wrap(c, ad.name, room, W * 0.17) : [ad.name], sub = !ad.line ? [] : tall ? wrap(c, ad.line, room, W * 0.075, 'n') : [ad.line]; let s = Math.min(...lines.map((l) => fit(c, l, (n) => `${n}px ${SOLID}`, room, tall ? W * 0.17 : H * 0.36))); const z = sub.length ? Math.min(...sub.map((l) => fit(c, l, (n) => `700 ${n}px ${READ}`, room, tall ? W * 0.082 : H * 0.17))) : 0, under = z * (sub.length * 1.2 + 0.7);
    if (tall) s = Math.min(s, (H * 0.76 - under) / (lines.length * 1.1)); // a long name and its line share the space above the stripe
    const top = tall ? (H * 0.86 - lines.length * s * 1.1 - under) / 2 + s * 0.55 : H * (ad.line ? 0.42 : 0.53), low = tall ? top + (lines.length - 0.5) * s * 1.1 + z * 1.3 : H * 0.74; c.font = `${s}px ${SOLID}`; lines.forEach((l, i) => c.fillText(l, mid, top + i * s * 1.1));
    if (sub.length) { c.font = `700 ${z}px ${READ}`; c.globalAlpha = 0.82; sub.forEach((l, i) => c.fillText(l, mid, low + i * z * 1.2)); c.globalAlpha = 1; }
  }
  if (!ad.house) { const z = Math.max(9, Math.min(W, H) * 0.085); c.font = `700 ${z}px ${READ}`; c.textAlign = 'right'; c.textBaseline = 'top'; const w = c.measureText('Sponsor').width; c.fillStyle = 'rgba(10,14,30,.62)'; c.fillRect(W - w - z * 1.1, 0, w + z * 1.1, z * 1.6); c.fillStyle = '#fff'; c.fillText('Sponsor', W - z * 0.5, z * 0.3); }
  c.restore();
}
function wrap(c, text, max, size, kind) { c.font = kind ? `700 ${size}px ${READ}` : `${size}px ${SOLID}`; const out = []; let cur = ''; for (const w of text.split(' ')) { const t = cur ? cur + ' ' + w : w; if (cur && c.measureText(t).width > max) { out.push(cur); cur = w; } else cur = t; } if (cur) out.push(cur); return out; }

/* ------------------------------------------------------------------ the monitors over the lanes */
/** One lane's screen: who is up, their marks, the total. `data` comes from rules.board(). */
export function drawMonitor(c, W, H, { n, title, rows, mine, idle, ad, theme }) {
  const T = THEMES[theme]; c.fillStyle = '#0a0f22'; c.fillRect(0, 0, W, H);
  if (idle) { if (ad) drawAd(c, W, H, ad); else { c.fillStyle = C.orange; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `${H * 0.4}px ${STRIPE}`; c.fillText('DUX', W / 2, H * 0.46); c.fillStyle = '#8b93b8'; c.font = `700 ${H * 0.1}px ${READ}`; c.fillText('Lane ' + n + ' is open', W / 2, H * 0.78); } return; }
  c.fillStyle = mine ? T.mine : '#26315a'; c.fillRect(0, 0, W, H * 0.2); c.fillStyle = mine ? '#241006' : C.cream; c.textBaseline = 'middle'; c.textAlign = 'left'; c.font = `${H * 0.125}px ${SOLID}`; c.fillText(String(n), W * 0.03, H * 0.108); c.textAlign = 'right'; fit(c, title, (s) => `700 ${s}px ${READ}`, W * 0.8, H * 0.12); c.fillText(title, W * 0.97, H * 0.106);
  const from = Math.max(0, Math.min(rows.length - 3, rows.findIndex((r) => r.up) - 1)), show = rows.slice(from, from + 3), up = show.findIndex((r) => r.up), rh = (H * 0.78) / Math.max(2, show.length);
  show.forEach((r, i) => {
    const y = H * 0.21 + i * rh; if (i === up) { c.fillStyle = 'rgba(232,131,74,.18)'; c.fillRect(0, y, W, rh); c.fillStyle = C.orange; c.fillRect(0, y, W * 0.014, rh); }
    c.textAlign = 'left'; c.fillStyle = r.out ? '#59618a' : C.paper; fit(c, r.name, (s) => `700 ${s}px ${READ}`, W * 0.56, Math.min(rh * 0.42, H * 0.17)); c.fillText(r.name, W * 0.04, y + rh * (r.tail ? 0.34 : 0.5));
    if (r.tail) { c.fillStyle = '#9aa3c9'; fit(c, r.tail, (s) => `700 ${s}px ${READ}`, W * 0.6, Math.min(rh * 0.27, H * 0.11)); c.fillText(r.tail, W * 0.04, y + rh * 0.72); }
    c.textAlign = 'right'; c.fillStyle = r.won ? C.orange : '#fff'; fit(c, String(r.total), (s) => `${s}px ${SOLID}`, W * 0.34, Math.min(rh * 0.68, H * 0.3)); c.fillText(String(r.total), W * 0.965, y + rh * 0.53);
  });
}
