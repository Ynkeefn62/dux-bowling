/*
 * wear.js — glasses, hats and ear items.
 *
 * Hats are ONE size per head and never react to the hairstyle: a hat covers a fixed region (hatCover) and hair is simply not
 * grown there.
 */
import * as THREE from './vendor/three.js';
import { DEG, clamp, lerp, smooth, gauss, curve, darken, lighten, luma, makeCanvas, canvasTex, V, geoFrom, orient, resample, sweep, tube, loft, ellipsoidGeo, mergeAll, physical, fabric, plastic, metalMat, cells3, weldSeam } from './sculpt.js';
import { GLASSES, LENSES } from './registry.js';

const two = (m) => { m.side = THREE.DoubleSide; return m; };
/** Original placeholder Dux mark: a squat pin and a ball. Replace with the approved Dux logo art. */
export function drawMark(c, x, y, s, pin, ball, stripe) {
  c.save(); c.translate(x, y); c.scale(s, s); c.fillStyle = pin; c.beginPath(); c.moveTo(-26, 44); c.bezierCurveTo(-44, 14, -34, -8, -22, -22); c.bezierCurveTo(-32, -44, -20, -58, -12, -58); c.bezierCurveTo(-4, -58, 8, -44, -2, -22); c.bezierCurveTo(10, -8, 20, 14, 2, 44); c.closePath(); c.fill();
  c.fillStyle = stripe; c.fillRect(-23, -24, 22, 5); c.fillRect(-25, -15, 26, 5); c.fillStyle = ball; c.beginPath(); c.arc(28, 24, 22, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.ellipse(21, 15, 6, 4, -0.6, 0, 7); c.fill(); c.restore();
}

/* ------------------------------------------------------------------ hats */
/** Smooth form a hat sits on, sized from the skull only. */
function form(H, off = 0.05) {
  const s = H.sk, f = { rx: Math.max(s[3], H.fo[3] * 0.98) + off, ry: s[4] + off * 1.05, rz: s[5] + off * 0.75, cy: s[1], cz: s[2] + 0.012 };
  /** Point on the form at horizontal angle a (0 = front, + = wearer's left) and height y. */
  f.at = (a, y, grow = 0, out = V(0, 0, 0)) => { const k = Math.sqrt(Math.max(0, 1 - ((y - f.cy) / f.ry) ** 2)); return out.set(Math.sin(a) * (f.rx * k + grow), y, f.cz + Math.cos(a) * (f.rz * k + grow)); };
  f.top = f.cy + f.ry; return f;
}
/** Hat edge heights: front, side, back. */
const EDGE = { cap: [0.225, 0.13, 0.015], backcap: [0.262, 0.12, 0.02], trucker: [0.225, 0.13, 0.015], beanie: [0.215, 0.07, -0.05], visor: [0.228, 0.165, 0.09], bucket: [0.225, 0.125, 0.03], flatcap: [0.24, 0.13, 0.04], fedora: [0.235, 0.15, 0.06], headband: [0.225, 0.16, 0.06], turban: [0.22, 0.09, -0.04], bonnet: [0.235, 0.09, -0.08], cowboy: [0.24, 0.155, 0.07], stovepipe: [0.245, 0.17, 0.09], crown: [0.25, 0.2, 0.15], duck: [0.225, 0.13, 0.015], pin: [0.6, 0.6, 0.6] };
const edgeY = (e) => (a) => { const c = Math.cos(a); return c >= 0 ? lerp(e[1], e[0], c * c * (1.3 - 0.3 * c)) : lerp(e[1], e[2], c * c * (1.3 + 0.3 * c)); };
const BAND = { visor: 0.075, headband: 0.075, crown: 0.1 };
export function hatCover(style, H) {
  if (style === 'wrap') return () => 1; const e = EDGE[style]; if (!e || style === 'pin') return () => 0; const Y = edgeY(e), band = BAND[style];
  return (yaw, pitch) => { const r = H.skullR(yaw, pitch), y = Math.sin(pitch * DEG) * r, d = y - Y(yaw * DEG); return smooth(-0.022, 0.006, d) * (band ? smooth(band + 0.02, band - 0.004, d) : 1); };
}
/** Crown of a hat: from the edge up to the top. shape(v, a, p) may adjust each point. */
function crown(f, Y, { grow = 0, rows = 26, cols = 72, shape = null, lip = 0.018, top = f.top, uvR = 1 } = {}) {
  return loft((v, a, P) => { if (v < 0.04) { f.at(a, Y(a), grow - lip, P); return; } const t = (v - 0.04) / 0.96, y0 = Y(a), y = lerp(y0, top, Math.sin(t * Math.PI / 2)); f.at(a, Math.min(y, f.top - 1e-4), grow * Math.min(1, t * 8 + 0.75), P); if (shape) shape(t, a, P); }, { rows, cols, capTop: true });
}
/** Curved bill of a cap. */
function bill(f, Y, { len = 0.25, span = 64, droop = 0.075, back = false, thick = 0.013, grow = 0, square = 0.36, tilt = 0.02 } = {}) {
  const nu = 36, nv = 9, pos = [], uv = [], idx = [], P = V(0, 0, 0); for (const l of [0, 1]) for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const s = i / nu * 2 - 1, v = j / nv, a = s * span * DEG + (back ? Math.PI : 0); f.at(a, Y(a) + 0.006, grow, P); const reach = len * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(s), 2.6)), square), z = back ? -1 : 1;
    pos.push(P.x * (1 + 0.03 * v), P.y - droop * v * v * 0.55 - droop * s * s * (0.25 + 0.75 * v) - tilt * v - l * thick * (1 - 0.35 * v), P.z + z * reach * v); uv.push(i / nu, v); }
  const W = nu + 1, L = W * (nv + 1), q = (a, b, c, d, f1) => (f1 ? idx.push(a, b, d, a, d, c) : idx.push(a, d, b, a, c, d)), up = !back;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * W + i; q(a, a + 1, a + W, a + W + 1, !up); q(L + a, L + a + 1, L + a + W, L + a + W + 1, up); }
  for (let i = 0; i < nu; i++) { const a = nv * W + i; q(a, a + 1, L + a, L + a + 1, !up); }
  const g = geoFrom(pos, idx, uv); return g;
}
/** Brim all the way around. rise(a, v) bends it. */
function ringBrim(f, Y, width, rise, { thick = 0.012, grow = 0 } = {}) {
  const n = 72, m = 9, pos = [], idx = [], uv = [], P = V(0, 0, 0); for (const l of [0, 1]) for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, v = j / m; f.at(a, Y(a) + 0.008, grow + width(a) * v, P); pos.push(P.x, P.y + rise(a, v) - l * thick, P.z); uv.push(i / n, v); }
  const W = n + 1, L = W * (m + 1); for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; idx.push(a, c, d, a, d, b, L + a, L + d, L + c, L + a, L + b, L + d); } for (let i = 0; i < n; i++) { const a = m * W + i; idx.push(a, L + a, L + a + 1, a, L + a + 1, a + 1); }
  return geoFrom(pos, idx, uv);
}
const band = (f, Y, y0, y1, grow) => loft((v, a, P) => { const y = Y(a) + lerp(y0, y1, clamp((v - 0.12) / 0.76, 0, 1)), k = Math.sin(clamp(v, 0.02, 0.98) * Math.PI); f.at(a, y, grow * Math.pow(k, 0.35) - 0.012 * (1 - Math.pow(k, 0.35)), P); }, { rows: 10, cols: 72 });
function clothTexture(hex, kind, second) {
  const S = 256, cv = makeCanvas(S * 2, S), c = cv.getContext('2d'); c.fillStyle = hex; c.fillRect(0, 0, S * 2, S);
  if (kind === 'panels') { c.strokeStyle = darken(hex, 0.28); c.lineWidth = 2; for (let i = 0; i < 6; i++) { const x = (i + 0.5) / 6 * S * 2; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, S); c.stroke(); } c.setLineDash([5, 4]); c.strokeStyle = lighten(hex, 0.18); for (let i = 0; i < 6; i++) for (const o of [-5, 5]) { const x = (i + 0.5) / 6 * S * 2 + o; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, S); c.stroke(); } }
  if (kind === 'mesh') { c.fillStyle = second; c.fillRect(S * 0.62, 0, S * 0.76, S); c.fillStyle = darken(hex, 0.35); for (let y = 3; y < S; y += 8) for (let x = 3 + (y % 16 ? 4 : 0); x < S * 2; x += 8) if (x < S * 0.62 || x > S * 1.38) { c.beginPath(); c.arc(x, y, 1.9, 0, 7); c.fill(); } }
  return canvasTex(cv, { aniso: 8 });
}
function patch(f, y, main, second, accent, r = 0.082) {
  const S = 256, cv = makeCanvas(S, S), c = cv.getContext('2d'); c.fillStyle = second; c.beginPath(); c.arc(S / 2, S / 2, S / 2 - 2, 0, 7); c.fill(); c.fillStyle = main; c.beginPath(); c.arc(S / 2, S / 2, S / 2 - 16, 0, 7); c.fill(); drawMark(c, S / 2 + 4, S / 2 + 4, 1.35, second, accent, main);
  const g = new THREE.CircleGeometry(r, 36), p = g.attributes.position, P = V(0, 0, 0); for (let i = 0; i < p.count; i++) { const yy = y + p.getY(i); const a = Math.asin(clamp(p.getX(i) / (f.rx * 0.93), -1, 1)); f.at(a, yy, 0.012, P); const Yc = 0.225, t = clamp(Math.asin(clamp((yy - Yc) / (f.top - Yc), 0, 1)) * 2 / Math.PI, 0, 1); p.setXYZ(i, P.x, yy + 0.016 * Math.sin(Math.PI * t), P.z + 0.035 * Math.cos(a) ** 2 * Math.sin(Math.PI * t)); } g.computeVertexNormals(); return { g, t: canvasTex(cv, { alpha: true, aniso: 8 }) };
}
export function buildHat(H, F, r, P, grp, track) {
  const st = r.hat.style; if (st === 'none') return; const mann = P.mann, on = mann && P.hl === 'hat', c1 = mann ? (on ? P.accent : P.skin) : r.hat.color, c2 = mann ? (on ? '#ffd3b8' : P.clayDark) : r.hat.color2;
  const add = (g, m) => { const o = new THREE.Mesh(track(g), m); grp.add(o); return o; }, m1 = track(two(fabric(c1))), m2 = track(two(fabric(c2))), f = form(H), Y = edgeY(EDGE[st] || EDGE.cap);
  const dot = (y, r0, m) => { const g = ellipsoidGeo(r0, r0 * 0.6, r0, 16, 10); g.translate(0, y, f.cz); return add(g, m); };
  if (st === 'cap' || st === 'backcap' || st === 'trucker' || st === 'duck') {
    const back = st === 'backcap', tm = track(two(fabric(c1, track(clothTexture(c1, st === 'trucker' ? 'mesh' : 'panels', c2))))), stand = (t, a, p) => { const k = Math.max(0, Math.cos(a) * (back ? -1 : 1)); p.z += (back ? -1 : 1) * 0.035 * k * k * Math.sin(Math.PI * t); p.y += 0.02 * k * Math.sin(Math.PI * Math.min(1, t * 1.1)); };
    add(crown(f, Y, { shape: stand }), tm); dot(f.top + 0.002, 0.026, m2);
    if (back) { add(band(f, Y, -0.004, 0.028, 0.008), m2); add(bill(f, Y, { back: true }), m2); }
    else if (st === 'duck') { const bm = track(plastic(mann ? c2 : r.hat.color2)); add(bill(f, Y, { len: 0.25, span: 46, droop: 0.03, thick: 0.03, square: 0.5, tilt: -0.02 }), bm); for (const s of [-1, 1]) { const p = f.at(s * 0.34, 0.43, 0.03), e = new THREE.Mesh(track(ellipsoidGeo(0.066, 0.075, 0.05, 22, 14)), track(plastic(mann ? P.skin : '#ffffff'))); e.position.copy(p); grp.add(e); const q = new THREE.Mesh(track(ellipsoidGeo(0.028, 0.034, 0.018, 16, 10)), track(plastic('#17181b'))); q.position.copy(p).add(V(-s * 0.008, 0, 0.044)); grp.add(q); } }
    else { add(bill(f, Y), st === 'trucker' ? m1 : m2); if (!mann) { const q = patch(f, 0.345, c1 === c2 ? darken(c1, 0.4) : c1, c2, luma(c2) > 0.6 ? '#ff7a2f' : '#ffffff'); add(q.g, track(physical('#ffffff', { map: track(q.t), roughness: 0.75, alphaTest: 0.4 }))); } }
  } else if (st === 'beanie') {
    const rib = (n, d) => (t, a, p) => { const k = 1 + d * Math.cos(a * n); p.x *= k; p.z = f.cz + (p.z - f.cz) * k; }; add(crown(f, Y, { grow: 0.012, cols: 180, shape: (t, a, p) => { rib(44, 0.011 * (1 - t * 0.6))(t, a, p); p.y += 0.05 * smooth(0.45, 1, t); p.z -= 0.03 * smooth(0.5, 1, t); } }), m1);
    add(loft((v, a, Q) => { const k = Math.sin(clamp(v, 0.03, 0.97) * Math.PI); f.at(a, Y(a) + 0.118 * v - 0.006, 0.03 * Math.pow(k, 0.4), Q); const j = 1 + 0.012 * Math.cos(a * 44); Q.x *= j; Q.z = f.cz + (Q.z - f.cz) * j; }, { rows: 10, cols: 180 }), m1);
    const pom = new THREE.SphereGeometry(0.102, 56, 38), pp = pom.attributes.position; for (let i = 0; i < pp.count; i++) { const k = 1.12 - 0.42 * cells3(pp.getX(i) * 46, pp.getY(i) * 46, pp.getZ(i) * 46); pp.setXYZ(i, pp.getX(i) * k, pp.getY(i) * k, pp.getZ(i) * k); } pom.computeVertexNormals(); weldSeam(pom, 57, 39); pom.translate(0, f.top + 0.11, f.cz - 0.035); add(pom, m2);
  } else if (st === 'visor') { add(band(f, Y, -0.004, 0.075, 0.012), m1); add(bill(f, Y, { len: 0.27, droop: 0.06 }), m2); } else if (st === 'headband') { add(band(f, Y, -0.004, 0.078, 0.016), m1); add(band(f, (a) => Y(a) + 0.024, 0, 0.026, 0.021), m2); }
  else if (st === 'bucket') { add(crown(f, Y, { shape: (t, a, p) => { const k = 1 + 0.07 * Math.sin(Math.PI * t); p.x *= k; p.z = f.cz + (p.z - f.cz) * k; p.y = Math.min(p.y, f.top - 0.035 + 0.02 * t); } }), m1); add(ringBrim(f, Y, () => 0.125, (a, v) => -0.115 * v), m1); add(band(f, Y, 0.004, 0.034, 0.012), m2); }
  else if (st === 'flatcap') { add(crown(f, Y, { grow: 0.028, rows: 34, shape: (t, a, p) => { const c = Math.max(0, Math.cos(a)), k = Math.sin(Math.PI * Math.min(1, t * 1.6) / 2); p.z += (0.1 * c * c * (1 - t) + 0.03 * (1 - t)) * k; p.x *= 1 + 0.07 * k * (1 - t); p.y -= 0.018 * k * (1 - t) * c; } }), m1); add(bill(f, Y, { len: 0.15, span: 56, droop: 0.06, thick: 0.022, tilt: 0.03, grow: 0.012 }), m1); dot(f.top + 0.004, 0.022, m1); }
  else if (st === 'fedora' || st === 'cowboy' || st === 'stovepipe') {
    const cow = st === 'cowboy', pipe = st === 'stovepipe', h = pipe ? 0.62 : cow ? 0.4 : 0.34;
    add(loft((v, a, Q) => { const t = v; f.at(a, Y(a), 0.006, Q); const y0 = Q.y, k = pipe ? 1 - 0.05 * Math.sin(Math.PI * t * 0.9) : 1 - (cow ? 0.2 : 0.16) * t * t; if (t > 0.9) { const u = (t - 0.9) / 0.1; const q = k * Math.sqrt(1 - u * u * 0.98); Q.x *= q; Q.z = f.cz + (Q.z - f.cz) * q; Q.y = lerp(y0, 0.23 + h, 0.9) + 0.045 * Math.sin(u * Math.PI / 2); } else { Q.x *= k; Q.z = f.cz + (Q.z - f.cz) * k; Q.y = lerp(y0, 0.23 + h, t); } if (!pipe) { const pin = smooth(0.45, 1, t); Q.y -= pin * (0.07 * gauss(Q.x, 0, 0.09) + 0.0 * a); Q.x *= 1 - pin * 0.2 * gauss(Q.z, 0.28, 0.14); } }, { rows: 34, cols: 72, capTop: true }), m1);
    add(band(f, Y, 0.004, pipe ? 0.085 : 0.055, 0.017), m2); add(cow ? ringBrim(f, Y, (a) => 0.2 + 0.05 * Math.cos(a) ** 2, (a, v) => 0.15 * Math.pow(Math.abs(Math.sin(a)), 1.7) * v * v - 0.035 * Math.cos(a) ** 2 * v) : pipe ? ringBrim(f, Y, () => 0.145, (a, v) => 0.03 * Math.abs(Math.sin(a)) * v * v) : ringBrim(f, Y, () => 0.16, (a, v) => -0.045 * Math.max(0, Math.cos(a)) * v + 0.04 * Math.max(0, -Math.cos(a)) * v * v + 0.02 * Math.abs(Math.sin(a)) * v), m1);
  } else if (st === 'turban') {
    // rows follow the folds (ten per fold, so every crease is a clean line of points) instead of crossing them
    add(loft((v, a, p) => { const i = Math.round(v * 97), sw = lerp(0.4, 1, smooth(-0.35, 0.35, Math.cos(a))) * Math.abs(Math.sin(a)) * 2.6; if (i === 0) { f.at(a, Y(a), 0, p); return; }
      const u = clamp((i - 1) * 0.1, sw, sw + 7), t = (u - sw) / 7, x = (u - Math.floor(u + 1e-6)) * 2 - 1, k = 1 + (0.055 * Math.sqrt(Math.max(0, 1 - x * x)) + 0.05 * Math.sin(Math.PI * Math.min(1, t * 1.15))) * smooth(1, 0.8, t);
      f.at(a, Math.min(lerp(Y(a), f.top, Math.sin(t * Math.PI / 2)), f.top - 1e-4), 0.05 * Math.min(1, t * 8 + 0.75), p); p.x *= k; p.z = f.cz + (p.z - f.cz) * k; p.y += 0.03 * t; }, { rows: 97, cols: 96, capTop: true }), m1); add(loft((v, a, Q) => { const w = 0.075 * Math.sin(Math.PI * clamp(v, 0.04, 0.96)); f.at(a * 0.36, 0.2 + 0.13 * v + 0.15 * Math.pow(1 - Math.abs(a) / Math.PI, 1.3) * (0.2 + 0.8 * v) * 0.4, 0.03 + w * 0.4, Q); }, { rows: 8, cols: 40 }), m2);
  } else if (st === 'bonnet') {
    add(crown(f, Y, { grow: 0.026, rows: 40, cols: 120, shape: (t, a, p) => { const w = 1 + 0.02 * Math.sin(a * 9 + t * 10) * Math.sin(Math.PI * t); p.x *= w; p.z = f.cz + (p.z - f.cz) * w; } }), m1); add(band(f, Y, -0.006, 0.07, 0.04), m2);
    for (const [s, x, y, ry] of [[1, 0.055, 0.03, 0.5], [-1, -0.055, 0.03, -0.5]]) { const p = f.at(0, 0.31, 0.05), b = new THREE.Mesh(track(ellipsoidGeo(0.105, 0.062, 0.05, 20, 14)), m2); b.position.copy(p).add(V(x * 1.4, y, 0)); b.rotation.z = ry; grp.add(b); } { const p = f.at(0, 0.31, 0.055), k = new THREE.Mesh(track(ellipsoidGeo(0.034, 0.038, 0.038, 16, 12)), m1); k.position.copy(p).add(V(0, 0.012, 0.012)); grp.add(k); }
  } else if (st === 'wrap') { // head scarf: crown and sides, a panel under the chin, a rolled edge around the face, then the drape
    const A = 62, up = 45, dn = 52, rim = (y, s) => -8 + (s > 0 ? up : -dn) * Math.sqrt(Math.max(0, 1 - (y / A) ** 2)), open = (y, p) => Math.hypot(y / A, (p + 8) / (p > -8 ? up : dn)), P0 = V(0, 0, 0);
    const lift = (y, p) => { const e = open(y, p), k = smooth(1, 1.4, e), low = smooth(20, -40, p); return 0.012 + 0.05 * k + 0.02 * low * k + (0.005 + 0.009 * low) * smooth(1.1, 1.6, e) * Math.sin(6 * y * DEG + p * 0.14 + 2 * Math.sin(p * 0.05)); }, at = (y, p, l) => H.skull(y, p, l ?? lift(y, p));
    const sheet = (nu, nv, f) => { const pos = [], uv = [], idx = []; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const p = f(i / nu, j / nv); pos.push(p.x, p.y, p.z); uv.push(i / nu, j / nv); } const W = nv + 1; for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * W + j, b = a + 1, c = a + W, d = c + 1; idx.push(a, b, d, a, d, c); } return geoFrom(pos, idx, uv); };
    add(sheet(180, 44, (u, v) => { const y = -180 + 360 * u, end = Math.abs(y) < A - 0.5 ? rim(y, 1) : -64; return at(y, lerp(90, end, v)); }), m1); add(sheet(62, 14, (u, v) => { const y = lerp(-A, A, u); return at(y, lerp(rim(y, -1), -84, v)); }), m1);
    add(tube([...Array(72)].map((_, i) => { const a = i / 72 * Math.PI * 2, y = A * Math.sin(a), p = -8 + Math.cos(a) * (Math.cos(a) > 0 ? up : dn); return at(y, p, 0.012); }), 0.0165, { closed: true, radial: 8 }), m1);
    add(loft((v, a, Q) => { const c = Math.cos(a), top = lerp(-0.2, H.cy - 0.06, smooth(0.05, 0.75, c)), y = lerp(-0.93 - 0.06 * Math.max(0, c), top, v), n = clamp((y + 0.93) / 0.73, 0, 1), w = 1 + (0.045 * Math.sin(a * 5 + v * 8) + 0.026 * Math.sin(a * 9 - v * 11)) * (1 - 0.8 * smooth(0.7, 1, v)), rx = curve([[0, 0.585], [0.22, 0.56], [0.4, 0.5], [0.58, 0.37], [0.75, 0.345], [1, 0.4]])(n) * w, rz = curve([[0, 0.43], [0.22, 0.4], [0.4, 0.355], [0.58, 0.3], [0.75, 0.3], [1, 0.4]])(n) * w; P0.set(Math.sin(a) * rx, y, c * rz + 0.02 * (1 - v)); Q.copy(P0); }, { rows: 44, cols: 120 }), m1);
  } else if (st === 'crown') { const gold = track(two(physical(mann ? c1 : '#f0c04a', { metalness: 0.55, roughness: 0.3, clearcoat: 0.6 }))), n = 8; add(loft((v, a, Q) => { const spike = 0.1 * Math.pow(Math.abs(Math.cos(a * n / 2)), 1.5); f.at(a, Y(a), 0.004, Q); const y = Q.y + v * (0.1 + spike); Q.x *= 1 + 0.05 * v; Q.z = f.cz + (Q.z - f.cz) * (1 + 0.05 * v); Q.y = y; }, { rows: 8, cols: 128 }), gold); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, p = f.at(a, Y(a) + 0.045, 0.012), g = ellipsoidGeo(0.024, 0.028, 0.014, 14, 10), o = new THREE.Mesh(track(g), track(plastic(mann ? c2 : [r.hat.color, r.hat.color2][i % 2]))); o.position.copy(p); orient(o, V(Math.sin(a), 0, Math.cos(a))); grp.add(o); const t = f.at(a, Y(a), 0.03); const b = ellipsoidGeo(0.02, 0.02, 0.02, 12, 8); b.translate(t.x * 1.02, Y(a) + 0.215, t.z * 1.02); add(b, gold); } }
  else if (st === 'pin') { const S = 0.62, prof = curve([[0, 0.17], [0.06, 0.2], [0.3, 0.235], [0.5, 0.17], [0.62, 0.095], [0.7, 0.1], [0.82, 0.13], [0.93, 0.09], [1, 0.012]]), cv = makeCanvas(32, 256), c = cv.getContext('2d'); c.fillStyle = mann ? c1 : '#fbf9f4'; c.fillRect(0, 0, 32, 256); c.fillStyle = mann ? c2 : r.hat.color; c.fillRect(0, 256 * 0.33, 32, 11); c.fillRect(0, 256 * 0.4, 32, 11); const y0 = f.top - 0.075; add(loft((v, a, Q) => Q.set(Math.sin(a) * prof(v) * S * 1.28, y0 + v * S, f.cz + 0.02 + Math.cos(a) * prof(v) * S * 1.28), { rows: 44, cols: 44 }), track(plastic('#ffffff', { map: track(canvasTex(cv)) }))); }
}

/* ------------------------------------------------------------------ glasses */
function lensOutline(st, side, N = 60) {
  return [...Array(N)].map((_, i) => { const t = i / N * Math.PI * 2, ct = Math.cos(t), sn = Math.sin(t), e = 2 / st.n; let x = st.a * Math.sign(ct) * Math.pow(Math.abs(ct), e), y = st.b * Math.sign(sn) * Math.pow(Math.abs(sn), e); if (st.drop && y < 0) { y *= 1.22; x += 0.12 * -y * (x > 0 ? 0.6 : 0.2); } if (st.wing && y > 0 && x > 0) y += 0.036 * Math.pow(x / st.a, 3); return [x * side, y]; });
}
export function buildGlasses(H, F, r, P, ears, grp, track) {
  const st = GLASSES[r.glasses.style]; if (!st || !st.a) return; const mann = P.mann, on = mann && P.hl === 'glasses', fHex = mann ? (on ? P.accent : P.clayDark) : r.glasses.frame, L = LENSES[r.glasses.lens] || LENSES.clear;
  const fm = track(st.metal && !mann ? physical(fHex, { metalness: 0.85, roughness: 0.28 }) : plastic(fHex)), cy = H.ey + (st.dy || 0) + 0.004, k = 0.62, scale = 1 + 0.05 * F.width; let zc = H.ez + H.rl + 0.034 + (st.dz || 0);
  const at = (x, y) => V(x, cy + y, zc - k * x * x - 1.3 * Math.pow(Math.max(0, Math.abs(x) - 0.2), 2)), cxs = st.single ? [0] : [1, -1].map((s) => s * Math.max(H.ex * 1.02, st.a * scale + 0.024)), geos = [], ends = {};
  { let push = 0; for (const cx of cxs) for (const [x, y] of lensOutline(st, cx < 0 ? -1 : 1, 28)) { const X = cx + x * scale, Y = y * scale; push = Math.max(push, H.front(X, cy + Y).pos.z + 0.014 - at(X, Y).z); } zc += Math.min(push, 0.075); } // full cheeks or a big nose push the frames forward, like real ones
  const cv = makeCanvas(128, 128), c = cv.getContext('2d'); c.clearRect(0, 0, 128, 128); c.fillStyle = 'rgba(255,255,255,.55)'; for (const [x, w] of [[34, 16], [62, 6]]) { c.beginPath(); c.moveTo(x, 128); c.lineTo(x + w, 128); c.lineTo(x + w + 58, 0); c.lineTo(x + 58, 0); c.fill(); }
  const tint = !mann || r.glasses.lens !== 'clear', lm = track(physical(tint ? L.color : '#eef3f8', { transparent: true, opacity: tint ? L.opacity : 0.2, roughness: 0.06, metalness: L.mirror ? 0.9 : 0, clearcoat: 1, clearcoatRoughness: 0.02, depthWrite: false, side: THREE.DoubleSide })), gm = track(new THREE.MeshBasicMaterial({ map: track(canvasTex(cv, { alpha: true })), transparent: true, opacity: L.opacity > 0.5 ? 0.16 : 0.2, depthWrite: false }));
  for (const cx of cxs) {
    const side = cx < 0 ? -1 : 1, o = lensOutline(st, side).map(([x, y]) => [x * scale, y * scale]), ring = o.map(([x, y]) => at(cx + x, y)), nz = () => V(0, 0, 1);
    if (st.half) { const lower = o.map((q, i) => [q, ring[i]]).filter(([q]) => q[1] <= 0.012).map(([, p]) => p).sort((a, b) => a.x - b.x); geos.push(tube(resample(ring.filter((_, i) => o[i][1] >= -0.01).sort((a, b) => a.x - b.x), 30), st.t), tube(resample(lower, 30), st.t * 0.6)); }
    else if (st.brow) { geos.push(tube(ring, st.t * 0.7, { closed: true, nrm: nz })); const up = ring.filter((_, i) => o[i][1] >= st.b * 0.1).sort((a, b) => a.x - b.x); geos.push(sweep(resample(up, 34), (t, a) => [Math.cos(a) * 0.012, Math.sin(a) * st.brow * (0.55 + 0.45 * Math.sin(Math.PI * t))], { nrm: nz, radial: 10 })); }
    else geos.push(sweep(ring, (t, a) => [Math.cos(a) * st.t * 1.15, Math.sin(a) * st.t], { closed: true, nrm: nz, radial: 9 }));
    const lp = [], lu = [], li = [], nr = 7, no = o.length; for (let j = 0; j <= nr; j++) for (let i = 0; i < no; i++) { const x = o[i][0] * j / nr, y = o[i][1] * j / nr, p = at(cx + x, y); lp.push(p.x, p.y, p.z); lu.push(0.5 + x / (2 * st.a * scale) * (st.single ? 1.4 : 1), 0.5 + y / (2.2 * st.b * scale)); if (j < nr) { const a = j * no + i, b = j * no + (i + 1) % no; li.push(a, a + no, b + no, a, b + no, b); } } const shp = geoFrom(lp, li, lu);
    const lens = new THREE.Mesh(track(shp), lm); lens.userData.noShadow = true; lens.renderOrder = 2; grp.add(lens); if (!mann) { const gl = new THREE.Mesh(shp, gm); gl.position.z = 0.002; gl.userData.noShadow = true; gl.renderOrder = 3; grp.add(gl); }
    if (st.single) for (const s of [1, -1]) ends[s] = at(s * st.a * scale, st.b * 0.15); else ends[side] = at(cx + side * st.a * scale * 0.99, st.b * 0.3 * scale);
  }
  if (!st.single) { const a = st.a * scale, y = st.b * (st.half ? 0.02 : 0.26) * scale, p = at(cxs[0] - a * 0.98, y), q = at(cxs[1] + a * 0.98, y), arch = (dy, dz) => tube(resample([p, V(0, cy + y + dy, Math.max(p.z, H.front(0, cy + y).pos.z) + dz), q], 14), Math.max(st.t * 0.85, 0.005)); geos.push(arch(0.022, 0.012)); if (st.double) { const p2 = at(cxs[0] - a * 0.7, st.b * 0.86), q2 = at(cxs[1] + a * 0.7, st.b * 0.86); geos.push(tube(resample([p2, V(0, p2.y + 0.004, p2.z + 0.006), q2], 12), st.t)); } }
  if (st.arms !== false) for (const s of [1, -1]) { const e = ends[s], b = ears[s], hinge = V(e.x + s * 0.014, e.y, e.z - 0.028), yaw0 = Math.atan2(Math.abs(e.x), e.z) / DEG, pit = Math.asin(clamp(e.y / 0.42, -1, 1)) / DEG, along = [48, 56, 64, 72, 78].filter((y) => y > yaw0 + 4).map((y) => { const p = H.skull(s * y, pit, 0.021); if (Math.abs(p.x) < Math.abs(e.x) + 0.014) p.x = s * (Math.abs(e.x) + 0.014); return p; }), over = V(b.hinge.x + s * 0.012, Math.max(b.hinge.y, H.ey + 0.02) + 0.012, b.hinge.z + 0.02), behind = V(b.back.x - s * 0.02, b.hinge.y - 0.02, b.back.z); geos.push(tube(resample([e, hinge, ...along, over, behind], 34), Math.max(0.0055, st.t * 0.62), { radial: 7 })); }
  grp.add(new THREE.Mesh(track(mergeAll(geos)), fm));
}

/* ------------------------------------------------------------------ earrings, hearing aids, nose stud */
export function buildEarExtras(H, F, r, P, ears, grp, track, hidden) {
  const on = P.mann && P.hl === 'extras', mt = track(metalMat(P.mann ? (on ? P.accent : P.clayDark) : r.extras.earringColor)), kind = r.extras.earrings, add = (g, m, p) => { const o = new THREE.Mesh(track(g), m); if (p) o.position.copy(p); grp.add(o); return o; };
  if (!hidden) for (const s of [1, -1]) {
    const e = ears[s], lobe = e.lobe.clone().addScaledVector(e.out, 0.006);
    if (kind === 'studs') add(ellipsoidGeo(0.0145, 0.0145, 0.012, 16, 10), mt, lobe); if (kind === 'hoops' || kind === 'bighoops') { const R = kind === 'hoops' ? 0.04 : 0.085, o = add(new THREE.TorusGeometry(R, kind === 'hoops' ? 0.006 : 0.007, 8, 36), mt, lobe.clone().add(V(0, -R + 0.004, 0.004))); o.rotation.y = Math.PI / 2 - s * 0.5; }
    if (kind === 'drops') { add(ellipsoidGeo(0.009, 0.009, 0.009, 10, 8), mt, lobe); add(new THREE.CylinderGeometry(0.0025, 0.0025, 0.045, 6), mt, lobe.clone().add(V(0, -0.026, 0))); add(ellipsoidGeo(0.016, 0.023, 0.016, 16, 12), mt, lobe.clone().add(V(0, -0.066, 0))); }
    const aid = r.extras.hearingAid; if (aid === 'both' || (aid === 'left' && s > 0) || (aid === 'right' && s < 0)) { const am = track(plastic(P.mann ? (on ? P.accent : P.clayDark) : r.extras.hearingAidColor)), k = e.s, top = e.top.clone().add(V(s * 0.012, 0.012, 0.0)), back = e.back.clone().add(V(s * 0.006, 0.02 * k, -0.004)), low = e.back.clone().add(V(-s * 0.002, -0.055 * k, 0.002)); add(tube(resample([top, back.clone().lerp(top, 0.35).add(V(0, 0.02 * k, -0.006)), back, low], 16), (t) => lerp(0.0125, 0.0185, smooth(0, 0.7, t)) * k, { radial: 10 }), am); add(tube(resample([top, e.hinge.clone().add(V(s * 0.022, 0.008, 0.018)), e.hinge.clone().add(V(s * 0.03, -0.045 * k, 0.012))], 14), 0.0042, { radial: 6 }), track(plastic(P.mann ? P.clayDark : '#dfe6ec'))); add(ellipsoidGeo(0.013, 0.013, 0.013, 12, 8), am, e.hinge.clone().add(V(s * 0.028, -0.05 * k, 0.006))); }
  }
  if (r.extras.noseStud) { const q = H.front(H.ax + H.ar * 0.45, H.ny + 0.004); add(ellipsoidGeo(0.0075, 0.0075, 0.0075, 10, 8), mt, q.pos.addScaledVector(q.normal, 0.002)); }
}
