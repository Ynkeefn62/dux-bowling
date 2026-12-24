/*
 * ads.js: the sponsor spots in the house. Panels beside your lane, posters on the side walls, screens on open lanes, and a card on the
 * results page. Paid spots always say Sponsor. We count how often a spot was on screen and tapped, as plain totals per day: no cookies,
 * no profiles, nothing about who was looking.
 */
/** Our own, for spots nobody has bought yet. */
export const HOUSE_ADS = [
  { id: 'house-one', house: true, name: 'One pinsetter', line: 'Every way to bowl', bg: '#efe2c4', ink: '#141a30', accent: '#d96a29', url: '/learn' },
  { id: 'house-vote', house: true, name: 'Vote for your game', line: 'What should your alley add?', bg: '#d96a29', ink: '#fff6e6', accent: '#141a30', url: '/bowlers' },
  { id: 'house-build', house: true, name: 'Build your bowler', line: 'From one picture', bg: '#1d5fa3', ink: '#fff6e6', accent: '#f3c63f', url: '/build' },
  { id: 'house-spot', house: true, name: 'Your ad here', line: 'duxbowling.com/advertise', bg: '#141a30', ink: '#e8834a', accent: '#e8834a', url: '/advertise' },
];
export const SPOTS = { mask: 'Panels beside your lane', wall: 'Side wall posters', screens: 'Screens on open lanes', card: 'Results card' };
const hex = (v, d) => (/^#[0-9a-f]{6}$/i.test(v) ? v : d), text = (v, n) => String(v ?? '').replace(/[<>]/g, '').slice(0, n);
const clean = (a) => ({ id: text(a.id, 40), name: text(a.name, 28), line: text(a.line, 40), bg: hex(a.bg, '#efe2c4'), ink: hex(a.ink, '#141a30'), accent: hex(a.accent, '#d96a29'), url: /^(https:\/\/|\/)[^\s"'<>]+$/.test(a.url || '') ? a.url : '', image: /^\/[\w./-]+\.(png|jpe?g|webp|svg)$/i.test(a.image || '') ? a.image : '', spots: (Array.isArray(a.spots) ? a.spots : []).filter((s) => SPOTS[s]) });
const picture = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

/** What goes where this visit. Paid sponsors first, ours in whatever is left. */
export async function loadAds() {
  let paid = []; try { const r = await fetch('/api/play/ads'); if (r.ok) paid = ((await r.json()).ads || []).slice(0, 24).map(clean).filter((a) => a.id && a.name); } catch {}
  await Promise.all(paid.map(async (a) => { if (a.image) a.img = await picture(a.image); })); const mix = (l) => l.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const forSpot = (s, n, own) => { const l = mix(paid.filter((a) => a.spots.includes(s))).slice(0, n); for (let k = 0; l.length < n; k++) l.push(HOUSE_ADS[own[k % own.length]]); return l; };
  return { mask: forSpot('mask', 2, [0, 3]), wall: forSpot('wall', 2, [1, 2]), screens: forSpot('screens', 3, [0, 1, 3]), card: forSpot('card', 1, [3])[0] };
}
const seen = new Map(); let timer = null;
/** Count a view or a tap. Sent in small batches, for paid spots only. */
export function count(ad, what) { if (!ad || ad.house) return; const k = `${ad.id}|${what}`; seen.set(k, (seen.get(k) || 0) + 1); timer ??= setTimeout(send, 15000); if (what === 'tap') send(); }
export function send() { clearTimeout(timer); timer = null; if (!seen.size) return; const body = JSON.stringify({ seen: [...seen].map(([k, n]) => { const [id, what] = k.split('|'); return { id, what, n }; }) }); seen.clear(); try { navigator.sendBeacon?.('/api/play/ads', new Blob([body], { type: 'application/json' })) || fetch('/api/play/ads', { method: 'POST', body, headers: { 'Content-Type': 'application/json' }, keepalive: true }); } catch {} }
