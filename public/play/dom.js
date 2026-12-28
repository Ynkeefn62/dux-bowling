/* dom.js: small helpers for building the screens. Text always goes in as text, never as markup. */
import { FORMS, has, pinName } from './forms.js';
export function h(tag, props, ...kids) {
  const e = typeof tag === 'string' ? document.createElement(tag) : tag; for (const [k, v] of Object.entries(props || {})) { if (v === undefined || v === null || v === false) continue; if (k === 'class') e.className = v; else if (k === 'style') e.style.cssText = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && typeof v !== 'string') e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
  e.append(...kids.flat(9).filter((x) => x !== null && x !== undefined && x !== false).map((x) => (x instanceof Node ? x : String(x)))); return e;
}
const NS = 'http://www.w3.org/2000/svg';
export function svg(tag, props, ...kids) { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(props || {})) if (v !== undefined && v !== null && v !== false) e.setAttribute(k, v); e.append(...kids.flat(5).filter(Boolean)); return e; }
const PATHS = {
  back: 'M15 5l-7 7 7 7', close: 'M6 6l12 12M18 6L6 18', plus: 'M12 5v14M5 12h14', check: 'M5 12.5l4.5 4.5L19 7.5', menu: 'M5 7h14M5 12h14M5 17h14', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.6v4.8M9 14.6v4.8', share: 'M12 15V4M8 7.5L12 3.5l4 4M6 12v7h12v-7', tv: 'M4 5h16v11H4zM9 20h6M12 16v4', sound: 'M5 10v4h3l4 3.5v-11L8 10zM15.5 9.5a4 4 0 010 5M17.8 7.2a7.2 7.2 0 010 9.6', mute: 'M5 10v4h3l4 3.5v-11L8 10zM16 10l4 4M20 10l-4 4',
  picture: 'M4 5h16v14H4zM4 16l5-5 4 4 3-2.5 4 3.5M15.2 9.2a1.2 1.2 0 100-2.4 1.2 1.2 0 000 2.4z', book: 'M12 6.5C10 5 7 4.6 4 5v13c3-.4 6 0 8 1.5 2-1.5 5-1.9 8-1.5V5c-3-.4-6 0-8 1.5zM12 6.5v13', swipe: 'M12 20V9M7.5 12.5L12 8l4.5 4.5M7.5 7.5L12 3l4.5 4.5', swing: 'M9 4h6a1.5 1.5 0 011.5 1.5v13A1.5 1.5 0 0115 20H9a1.5 1.5 0 01-1.5-1.5v-13A1.5 1.5 0 019 4zM4 8.5c-1 2.2-1 4.8 0 7M20 8.5c1 2.2 1 4.8 0 7', tap: 'M12 21a5 5 0 01-5-5V9.5a1.5 1.5 0 013 0V6a1.5 1.5 0 013 0v4.5a1.4 1.4 0 012.8 0V12a1.3 1.3 0 012.6 0v3.5A5.5 5.5 0 0113 21z', lock: 'M7 11V8a5 5 0 0110 0v3M6 11h12v9H6z', trophy: 'M8 4h8v6a4 4 0 01-8 0zM8 6H4.5c0 3 1.5 4.5 3.7 4.8M16 6h3.5c0 3-1.5 4.5-3.7 4.8M12 14v3M8.5 20h7M10 17h4', people: 'M9 11a3 3 0 100-6 3 3 0 000 6zM3.5 19c.4-3 2.6-4.6 5.5-4.6s5.1 1.6 5.5 4.6M16 11.2a2.6 2.6 0 10-.9-5M17 14.6c2 .4 3.3 1.9 3.6 4.4', left: 'M14 6l-6 6 6 6', right: 'M10 6l6 6-6 6', edit: 'M5 19l1-4L16 5l3 3L9 18z', eye: 'M3 12s3.2-5.5 9-5.5S21 12 21 12s-3.2 5.5-9 5.5S3 12 3 12zM12 14.4a2.4 2.4 0 100-4.8 2.4 2.4 0 000 4.8z',
};
export const icon = (name, size = 22) => svg('svg', { viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, svg('path', { d: PATHS[name] }));

/** Pins seen from above, front pin nearest you. pick(i) makes each one a button. */
export function rack(form, mask, { pick, down } = {}) {
  const f = FORMS[form], xs = f.spots.map((s) => s[0]), zs = f.spots.map((s) => s[1]), w = Math.max(...xs) - Math.min(...xs) + 13, d = Math.max(...zs) - Math.min(...zs) + 13, S = Math.max(w, d), el = svg('svg', { viewBox: `${-S / 2} ${Math.min(...zs) - 6.5 - (S - d) / 2} ${S} ${S}`, class: 'rack', role: pick ? 'group' : 'img', 'aria-label': pick ? 'Pins. Tap to add or remove.' : `${f.spots.filter((_, i) => has(mask, i)).length} pins standing` });
  f.spots.forEach(([x, z], i) => { const on = has(mask, i), g = svg('g', { class: `pin${on ? ' on' : ''}${f.king === i ? ' king' : ''}${down && has(down, i) ? ' fell' : ''}`, ...(pick ? { role: 'button', tabindex: 0, 'aria-pressed': String(!!on), 'aria-label': `Pin ${pinName(form, i)}` } : {}) }, svg('circle', { cx: x, cy: z, r: 4.7 })); if (pick) { const t = svg('text', { x, y: z + 1.55, 'text-anchor': 'middle' }); t.textContent = pinName(form, i); g.append(t); g.addEventListener('click', () => pick(i)); g.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); pick(i); } }); } el.append(g); });
  return el;
}
/** An address people can read off a screen and type in. Previews and tests show their own. */
export const place = (path) => (/(^|\.)duxbowling\.com$/.test(location.hostname) ? 'duxbowling.com' : location.host) + path;
/** Things kept on this device. Never throws. */
export const keep = { get(k, d = null) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } }, set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
