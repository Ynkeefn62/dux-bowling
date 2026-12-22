/*
 * hair.js — sculpted toy hair, beards and mustaches.
 *
 * One idea does most of the work: a hair "surface" whose columns run from the crown down each side of the head and, for long
 * styles, keep falling past the shoulders. Clumps are carved along a flow (toward a pole such as the crown, the back or a
 * ponytail tie, or down from a part), so the carving follows the way that hair is really combed. Locks, curls, braids and
 * buns are added on top. Styles are data: see HAIR in registry.js.
 */
import * as THREE from './vendor/three.js';
import { DEG, clamp, lerp, smooth, gauss, hash, noise3, cells3, makeRng, curve, col, makeCanvas, canvasTex, V, geoFrom, weldSeam, resample, sweep, tube, ellipsoidGeo, mergeAll, colorize, physical, orient } from './sculpt.js';
import { beardMask, beardTop, mouthShape, yawOf, pitchOf } from './face.js';

/* ------------------------------------------------------------------ strand bump + material */
let _strand = null;
function strandTexture() {
  if (_strand) return _strand;
  const W = 256, H = 64, cv = makeCanvas(W, H), c = cv.getContext('2d'), R = makeRng(3); c.fillStyle = '#808080'; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 190; i++) { const v = Math.round(60 + R() * 150); c.fillStyle = `rgba(${v},${v},${v},.5)`; c.fillRect(R() * W, 0, 0.8 + R() * 3.4, H); }
  _strand = canvasTex(cv, { wrap: true, aniso: 8, data: true }); return _strand;
}
export function hairMaterial({ gloss = 0.5, bump = 1.2 } = {}) {
  return physical('#ffffff', { vertexColors: true, roughness: lerp(0.62, 0.34, gloss), bumpMap: strandTexture(), bumpScale: bump, sheen: 0.12, sheenRoughness: 0.4, sheenColor: col('#ffe9d0'), clearcoat: 0.3 * gloss, clearcoatRoughness: 0.35, side: THREE.DoubleSide });
}

/* ------------------------------------------------------------------ hairlines: lower edge of the hair (pitch) by |yaw| */
const LINE = curve([[0, 37], [16, 38.5], [32, 36], [46, 29], [58, 21], [68, 14], [76, 4], [82, -7], [88, -7], [92, 4], [97, 13], [104, 14], [112, 4], [122, -11], [140, -23], [160, -30], [180, -32]]);
/** Hairline with the bowler's own forehead: high/low, receding corners, widow's peak. */
export function hairline(F) {
  const t = F.hairline || {}, up = 9 * (F.hair_line_y || 0) + (t.up || 0);
  return (yaw) => { const y = Math.abs(yaw), front = smooth(74, 50, y); return LINE(y) + front * up + (t.corner || 0) * gauss(y, 31, 13) - (t.peak || 0) * gauss(y, 0, 7) + (t.round || 0) * gauss(y, 44, 16) + 3 * F.brow_h * front; };
}

/* ------------------------------------------------------------------ flow: where strands run */
/** Returns fn(dir) -> [azimuth 0..360 across the strands, angle along them]. */
function flowOf(st) {
  if (st.flow === 'part') { // strands fall away from a part line on top, radially behind the crown
    const Rz = 0.44, zc = -0.12; return (p) => { const s = p.x >= (st.part || 0) * 0.3 ? 1 : -1; const f = p.y > -0.02 ? smooth(-0.02, 0.12, p.y) : 0; const y0 = Math.atan2(Math.abs(p.x), p.z) / DEG; const y1 = p.z > zc ? Math.acos(clamp(p.z / Rz, -1, 1)) / DEG : 90 + Math.atan2(zc - p.z, Math.abs(p.x) + 0.001) / DEG; return [s > 0 ? lerp(y0, y1, f) : 360 - lerp(y0, y1, f), Math.hypot(p.x - (st.part || 0) * 0.3, p.y - 0.45) * 120]; };
  }
  const [yaw, pitch] = st.pole || [180, 74], cp = Math.cos(pitch * DEG), A = V(Math.sin(yaw * DEG) * cp, Math.sin(pitch * DEG), Math.cos(yaw * DEG) * cp);
  const U = Math.abs(A.y) > 0.9 ? V(1, 0, 0) : new THREE.Vector3().crossVectors(V(0, 1, 0), A).normalize(), W = new THREE.Vector3().crossVectors(A, U), d = V(0, 0, 0);
  return (p) => { d.copy(p).normalize(); return [Math.atan2(d.dot(U), d.dot(W)) / DEG + 180, Math.acos(clamp(d.dot(A), -1, 1)) / DEG]; };
}
/** Carving across the strands: returns { h: 0..1 height, id }. */
function clump(az, along, st, seed) {
  const K = st.clumps ?? 26, wv = st.wave || 0, a = az + 2.4 * (noise3(az * 0.05, along * 0.035, seed) - 0.5) * 2 + wv * Math.sin(along * 0.16 * (st.waveF || 1) + az * 0.05), u = a / 360 * K, id = Math.floor(u), x = (u - id) * 2 - 1, fin = (u * 3.0 + 0.3) - Math.floor(u * 3.0 + 0.3), x2 = fin * 2 - 1;
  const w = st.flow === 'part' ? 0.05 : 0.22; // parted strands cross the mesh rows on top, too fine a groove there turns into ripples
  return { h: (1 - Math.pow(Math.abs(x), 2.4)) * (1 - w) + (1 - x2 * x2) * w, id: ((id % K) + K) % K, u };
}

/* ------------------------------------------------------------------ the hair surface */
function hairSurface(H, F, st, cover, body, quality = 1) {
  const cols = Math.round((st.fine ? 224 : st.scalp ? 128 : 184) * quality), rows = Math.round((st.scalp ? 40 : st.flow === 'part' ? 82 : st.fine ? 74 : 58) * quality), tipRows = 4, inRows = 12, line = hairline(F), flow = flowOf(st), P = V(0, 0, 0), dir = V(0, 0, 0), lobes = (st.vol?.lobes || []).map(([y, p, s, a]) => [H.dir(y, p), s, a]), vk = 1 + 0.45 * F.hair_vol, base = (st.vol?.base ?? 0.035) * vk, seed = st.seed || 1;
  const pos = [], uv = [], ao = [], cid = [], along = [], thin = [], PT = 4, fall = st.fall, flip = F.hair_flip ? -1 : 1;
  const thick = (yaw, pitch) => { H.dir(yaw * flip, pitch, dir); let t = base; for (const [c, s, a] of lobes) { const g = Math.acos(clamp(dir.dot(c), -1, 1)) / DEG / s; t += a * vk * Math.exp(-g * g); } return st.shape ? st.shape(t, yaw * flip, pitch, dir, H.skullR(yaw, pitch)) : t; };
  const endOf = (yaw) => { // where a column stops: q <= 1 on the skull, > 1 while falling
    const y = Math.abs(yaw), sk = (90 - line(yaw) + (st.lineUp ? -st.lineUp(y) : 0)) / (90 - PT); let q = sk;
    if (st.fringe) { const [lo, w, drift = 0] = st.fringe, yy = yaw * flip - drift, k = smooth(w + 13, w - 4, Math.abs(yy)); const p = lo + (st.fringeArc || 0) * (yy / w) ** 2; q = Math.max(q, lerp(q, (90 - p) / (90 - PT), k)); }
    if (fall) { const L = fall.len * (1 + 0.32 * F.hair_len), f0 = fall.from ?? 46, k = smooth(f0, f0 + (fall.soft ?? 16), y); let l = L; if (fall.split !== false && L > 0.56) l = lerp(L, 0.5, smooth(70, 78, y) * smooth(104, 94, y)); if (y > 98) l = Math.max(l, L * (fall.back ?? 1)); if (y < 90 && fall.frontLen) l = Math.min(l, fall.frontLen * (1 + 0.32 * F.hair_len)); q = lerp(q, 1 + l, k); }
    return q;
  };
  for (let i = 0; i <= cols; i++) {
    const yaw = -180 + 360 * i / cols, y = Math.abs(yaw), sy = Math.sin(yaw * DEG), cy = Math.cos(yaw * DEG); let qE = endOf(yaw);
    const place = (q, off, out) => { // center path + offset outward
      if (q <= 1 || !fall) { const pitch = 90 - (90 - PT) * q; // short hair keeps hugging the skull down to the nape
        H.dir(yaw, pitch, out).multiplyScalar(H.skullR(yaw, pitch) + off); return pitch; }
      const r0 = H.skullR(yaw, PT), f = q - 1, px = sy * r0, pz = cy * r0, front = smooth(82, 66, y), back = smooth(92, 112, y);
      const curl = (fall?.curl || 0) * smooth(0.55, 1, f / Math.max(0.1, qE - 1)), sway = (fall?.wave || 0) * Math.sin(f * 11 * (fall?.waveF || 1) + (y > 90 ? 0.6 : 0)) * smooth(0.04, 0.2, f);
      let x = px, z = pz; const dn = smooth(0.12, 0.72, f); x = lerp(px, px * (front > 0.5 ? 0.86 : lerp(1, 0.9, back)) + 0, dn); z = lerp(pz, front > 0 ? lerp(pz, Math.max(pz, body.chestZ), front) : pz - 0.02 * back, dn);
      const rr = Math.hypot(x, z) || 1, ox = x / rr, oz = z / rr, e = off + sway - curl * 0.13 + (fall?.flare || 0) * f; out.set(x + ox * e, Math.sin(PT * DEG) * r0 - f, z + oz * e); return PT;
    };
    // tips follow the carving so ends look cut, not sliced
    place(fall ? Math.min(qE, 1) : qE, 0.03, P); { const [az, al] = flow(P), c = clump(az, al, st, seed); qE += (qE > 1 ? 0.075 : 0.022) * (st.tips ?? 1) * (c.h - 0.55); }
    const put = (q, off, k, hidden) => { place(q, off, P); pos.push(P.x, P.y, P.z); const [az, al] = flow(P); const c = clump(az, al, st, seed); uv.push(az / 360 * 9, (q > 1 ? 1 + (q - 1) * 2 : q) * 1.6); ao.push(k); cid.push(c.id); along.push(q / Math.max(0.2, qE)); thin.push(off); };
    const outer = (q) => {
      const pitch = q <= 1 || !fall ? 90 - (90 - PT) * q : PT; let t = thick(yaw, pitch); if (fall) t = lerp(t, (fall.vol ?? 0.075) * vk, smooth(0.55, 1.05, q)); if (fall && y > 70 && y < 116) t += 0.03 * smooth(0.75, 1, q) * smooth(1.4, 1.1, q);
      place(q, t, P); const [az, al] = flow(P), c = clump(az, al, st, seed); let m = 1; const pd = st.part !== undefined && q < 1 ? smooth(0.0, 0.07, Math.abs(P.x - (st.part || 0) * 0.3 * flip)) : 1, dep = (st.depth ?? 0.34) * (st.pole ? smooth(4, 34, al) : 1) * lerp(1, pd, smooth(-0.2, -0.05, P.z)); m -= dep * (1 - c.h); m *= 1 + (st.uneven ?? 0.1) * (hash(c.id, seed) - 0.5) * 2;
      if (st.cells) { const s = st.cells, n = cells3(P.x * s, P.y * s, P.z * s); m *= 1.12 - 0.5 * n * (st.cellDepth ?? 0.7); }
      if (st.part !== undefined && q < 1) { const px = (st.part || 0) * 0.3 * flip, g = gauss(P.x - px, 0, 0.0085) * smooth(-0.12, -0.02, P.z) * smooth(0.3, 0.55, 1 - Math.abs(P.y - 0.5)); m *= 1 - 0.85 * g * smooth(-0.1, 0.02, P.z); }
      const hide = cover(yaw, pitch); let o = t * m; if (hide > 0) o = lerp(o, 0.004, q <= 1 || !fall ? hide : 0); // under a hat
      const ed = smooth(0, st.edge ?? 0.06, qE - q); o *= lerp(0.42, 1, Math.pow(ed, 0.5)); return [o, lerp(0.5, 1, Math.pow(c.h, 0.7)) * lerp(0.7, 1, ed)];
    };
    for (let j = 0; j <= rows; j++) { const q = qE * (1 - Math.pow(1 - j / rows, 1.12)), [o, k] = outer(q); put(q, o, k); }
    const [oE] = outer(qE), th = fall && qE > 0.9 ? Math.min(oE * 0.95, fall.thick ?? 0.055) : 0;
    for (let k = 1; k <= tipRows; k++) { const a = k / tipRows * Math.PI / 2; if (th) put(qE + 0.012 * Math.sin(a * 2), oE - th * 0.5 * (1 - Math.cos(a * 2)), 0.6); else put(qE + 0.012 * Math.sin(a), lerp(oE, -0.012, 1 - Math.cos(a)), lerp(0.6, 0.4, k / tipRows)); }
    for (let k = 1; k <= inRows; k++) { const u = k / inRows; if (th) { const q = lerp(qE, Math.min(qE, 0.93), u); const [o] = outer(q); put(q, Math.max(0.006, lerp(oE - th, Math.min(o - th, 0.012), smooth(0.5, 1, u))), 0.38); } else put(qE + 0.012, -0.012, 0.4); }
  }
  const R = rows + tipRows + inRows + 1, idx = []; for (let i = 0; i < cols; i++) for (let j = 0; j < R - 1; j++) { const a = i * R + j, b = a + 1, c = a + R, d = c + 1; idx.push(a, b, d, a, d, c); }
  const g = geoFrom(pos, idx, uv); // weld first and last columns
  const n = g.attributes.normal; for (let j = 0; j < R; j++) { const a = j, b = cols * R + j, x = n.getX(a) + n.getX(b), yy = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, yy, z) || 1; n.setXYZ(a, x / l, yy / l, z / l); n.setXYZ(b, x / l, yy / l, z / l); }
  { let x = 0, yy = 0, z = 0; for (let i = 0; i <= cols; i++) { x += n.getX(i * R); yy += n.getY(i * R); z += n.getZ(i * R); } const l = Math.hypot(x, yy, z) || 1; for (let i = 0; i <= cols; i++) n.setXYZ(i * R, x / l, yy / l, z / l); }
  g.setAttribute('ao', new THREE.Float32BufferAttribute(ao, 1)); g.setAttribute('cid', new THREE.Float32BufferAttribute(cid, 1)); g.setAttribute('along', new THREE.Float32BufferAttribute(along, 1)); g.setAttribute('thin', new THREE.Float32BufferAttribute(thin, 1));
  return g;
}

/* ------------------------------------------------------------------ locks and other pieces */
const tag = (g, id, a0 = 0, a1 = 1) => { const n = g.attributes.position.count, uv = g.attributes.uv, c = new Float32Array(n).fill(id), al = new Float32Array(n), ao = new Float32Array(n); for (let i = 0; i < n; i++) { al[i] = lerp(a0, a1, clamp(uv.getY(i), 0, 1)); ao[i] = lerp(0.72, 1, smooth(0, 0.25, uv.getY(i))); } g.setAttribute('cid', new THREE.Float32BufferAttribute(c, 1)); g.setAttribute('along', new THREE.Float32BufferAttribute(al, 1)); g.setAttribute('ao', new THREE.Float32BufferAttribute(ao, 1)); return g; };
/** A flattened, pointed lock along control points. w = widest half-width, th = half-thickness. */
export function lock(pts, w, th, { nrm = null, n = 14, id = 1, blunt = 0, root = 0.55, ridge = 0.25 } = {}) {
  const P = resample(pts, n), prof = (t) => lerp(root, 1, smooth(0, 0.35, t)) * Math.pow(Math.max(0.02, 1 - Math.pow(t, lerp(2.2, 7, blunt))), 0.62);
  return tag(sweep(P, (t, a) => { const k = prof(t), c = Math.cos(a), s = Math.sin(a); return [(c > 0 ? c * (1 + ridge * Math.cos(a * 4)) : c * 0.6) * th * Math.sqrt(k), s * w * k]; }, { radial: 10, nrm: nrm && ((t, i) => nrm(P[i], t)) }), id);
}
const outward = (p) => p.clone().setY(p.y * 0.8).normalize();
/** Small spiral knot used for curls. */
function curlKnot(center, normal, r, tr, spin, id) {
  const pts = []; for (let i = 0; i <= 15; i++) { const t = i / 15, a = spin + t * Math.PI * 2 * 1.35, rr = r * lerp(1, 0.34, t); pts.push(V(Math.cos(a) * rr, Math.sin(a) * rr, -r * 0.35 + t * r * 0.62)); }
  const g = tube(pts, (t) => tr * (0.62 + 0.38 * Math.sin(Math.PI * Math.min(1, t * 1.2 + 0.1))), { radial: 6 }), o = new THREE.Object3D(); orient(o, normal); o.position.copy(center); o.updateMatrix(); g.applyMatrix4(o.matrix); return tag(g, id);
}
function ringlet(root, dirOut, len, R, tr, turns, id, phase = 0, body) {
  const pts = [], n = Math.round(turns * 9); for (let i = 0; i <= n; i++) { const t = i / n, a = phase + t * turns * Math.PI * 2, c = root.clone().addScaledVector(dirOut, 0.05 * Math.sin(Math.min(1, t * 2.2) * Math.PI / 2)).add(V(0, -len * t, 0)); if (body && c.y < -0.42) c.addScaledVector(dirOut, 0.05); const k = R * lerp(0.5, 1, smooth(0, 0.2, t)) * lerp(1, 0.72, t); pts.push(c.add(V(Math.cos(a) * k, 0, Math.sin(a) * k))); }
  return tag(tube(pts, (t) => tr * lerp(0.7, 1, smooth(0, 0.15, t)) * lerp(1, 0.55, smooth(0.8, 1, t)), { radial: 6 }), id);
}
/** Ball of gathered hair with swirl carving. */
function bun(center, r, axis, { squash = 0.86, swirl = 3, id = 2 } = {}) {
  const g = new THREE.SphereGeometry(1, 48, 30), p = g.attributes.position, v = V(0, 0, 0); const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const a = Math.atan2(v.z, v.x), h = Math.acos(clamp(v.y, -1, 1)); const u = a / (Math.PI * 2) * 9 + h * swirl * 0.8, x = (u - Math.floor(u)) * 2 - 1, k = r * (1 - 0.13 * Math.pow(Math.abs(x), 2.6) * smooth(0.1, 0.5, h)); p.setXYZ(i, v.x * k, v.y * k * squash, v.z * k); uv.setXY(i, u * 0.5, h); }
  g.computeVertexNormals(); weldSeam(g, 49, 31); const o = new THREE.Object3D(); o.quaternion.setFromUnitVectors(V(0, 1, 0), axis.clone().normalize()); o.position.copy(center); o.updateMatrix(); g.applyMatrix4(o.matrix); return tag(g, id, 0.4, 0.8);
}
/** A gathered tail: several locks bundled around a path. */
function tail(pts, r, { n = 7, tip = 0.4, wave = 0, braid = false, id0 = 3 } = {}) {
  const P = resample(pts, 26), out = [];
  if (braid) { const L = P.length - 1; for (let k = 0; k < 13; k++) { const t = k / 13, p = P[Math.round(t * L)], q = P[Math.min(L, Math.round(t * L) + 1)], d = q.clone().sub(p).normalize(), sd = new THREE.Vector3().crossVectors(d, V(0, 0, 1)).normalize(), R = r * lerp(1, 0.55, t); for (const s of [-1, 1]) { const g = ellipsoidGeo(R * 0.74, R * 0.98, R * 0.72, 12, 9), o = new THREE.Object3D(); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.clone().multiplyScalar(-1).addScaledVector(sd, s * 0.75).normalize()); o.position.copy(p).addScaledVector(sd, s * R * 0.42); o.updateMatrix(); g.applyMatrix4(o.matrix); out.push(tag(g, id0 + (s > 0 ? 1 : 2) + k % 3)); } } const e = P[L], b = P[L - 2]; out.push(lock([b, e, e.clone().add(V(0, -0.09, 0.0))], r * 0.5, r * 0.4, { id: id0 })); return out; }
  for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2, hub = k === 0 && n > 5; const Q = P.map((p, i) => { const t = i / (P.length - 1), rr = (hub ? 0 : r * 0.52) * lerp(0.35, 1, smooth(0, 0.22, t)) * lerp(1, 0.55, smooth(0.6, 1, t)); return p.clone().add(V(Math.cos(a) * rr + wave * Math.sin(t * 12 + k), 0, Math.sin(a) * rr + wave * Math.cos(t * 11 + k))); }); const end = Math.round(P.length * lerp(1, 1 - tip * 0.3, hash(k, 3))); out.push(lock(Q.slice(0, Math.max(6, end)), r * 0.62, r * 0.46, { id: id0 + k, n: 22, root: 0.5, blunt: 0.25 })); }
  return out;
}
const scatter = (n, seed) => { const o = [], ga = Math.PI * (3 - Math.sqrt(5)); for (let i = 0; i < n; i++) { const y = 1 - (i + 0.5) / n * 1.62, r = Math.sqrt(Math.max(0, 1 - y * y)), a = ga * i + seed; o.push([Math.atan2(Math.sin(a) * r, Math.cos(a) * r) / DEG, Math.asin(y) / DEG]); } return o; };

/** Add-on pieces. Each returns geometries; `k` = numbers from the style table. */
const EXTRAS = {
  /** Fringe or spikes: rows of locks. rows: [[yaw, pitch, dYaw, dPitch, len, lift, w], ...] */
  locks(X, k) { return k.rows.map(([y, p, dy, dp, lift, w, th = 0.022, end = 0.012], i) => { y *= X.flip; dy *= X.flip; if (X.cover(y, p) > 0.25) return null; const T = X.t(y, p), a = X.H.skull(y, p, T * 0.5), b = X.H.skull(y + dy * 0.3, p + dp * 0.26, T * 0.92 + lift), b2 = X.H.skull(y + dy * 0.68, p + dp * 0.64, lerp(T, end, 0.45) + lift * 0.8), c = X.H.skull(y + dy, p + dp, end); return lock([a, b, b2, c], w * 1.25, th * 0.9, { nrm: outward, id: i + 1, n: 16 }); }); },
  spikes(X, k) { const R = makeRng(7); return scatter(k.n, 2).map(([y, p], i) => { if (p < X.line(y) + 9 || X.cover(y, p) > 0.2) return null; const a = X.H.skull(y, p, 0.012), n = outward(a).lerp(V(0, 1, 0), k.up ?? 0.35).normalize(), L = k.len * (0.75 + 0.5 * R()) * lerp(0.55, 1, smooth(10, 50, p)); const b = a.clone().addScaledVector(n, L * 0.55), c = a.clone().addScaledVector(n, L).add(V((R() - 0.5) * 0.04, 0, k.fwd || 0)); return lock([a, b, c], k.w, k.w * 0.72, { nrm: (q) => V(0, 0.2, 1), id: i, n: 8, root: 1 }); }); },
  /** Cornrows: narrow plaits straight back from the hairline, over the top and down to the nape, with scalp between them. */
  rows(X, k) {
    const out = [], tail = k.tail * (1 + 0.32 * X.F.hair_len);
    const plait = (pts, id) => { // two strands passing over and under each other
      const L = pts.reduce((s, p, i) => (i ? s + p.distanceTo(pts[i - 1]) : 0), 0), nb = Math.max(3, Math.round(L / (k.r * 2.3))), P = resample(pts, nb * 4);
      for (const s of [0, 1]) out.push(tag(sweep(P, (t, a) => { const u = t * nb + s * 0.5, b = Math.pow(Math.abs(Math.sin(Math.PI * u)), 0.55), e = smooth(0, 0.03, t) * lerp(1, 0.55, smooth(0.86, 1, t)); return [Math.cos(a) * k.r * (0.42 + 0.5 * b) * e, ((s ? 1 : -1) * 0.4 + Math.sin(a) * (0.4 + 0.3 * b)) * k.r * e]; }, { radial: 6, nrm: (t, i) => outward(P[i]) }), id));
    };
    for (let i = 0; i < k.n; i++) {
      const lat = lerp(-k.side, k.side, i / (k.n - 1)) * DEG; let pts = [], last = null; const flush = () => { if (pts.length > 3) plait(pts, i + 1); pts = []; };
      for (let t = -10; t <= 235; t += last ? 5 : 1.5) {
        const d = V(Math.sin(lat), Math.cos(lat) * Math.sin(t * DEG), Math.cos(lat) * Math.cos(t * DEG)), y = yawOf(d), p = pitchOf(d);
        if (p < X.line(y) + 1) { if (t > 100 && last) break; continue; } last = [y, p]; if (X.cover(y, p) > 0.3) { flush(); continue; } pts.push(X.H.skull(y, p, k.r * 0.4));
      }
      if (pts.length && tail > 0.02) { const q = pts[pts.length - 1], n = outward(q); pts.push(V(q.x + n.x * 0.012, q.y - tail * 0.45, q.z + n.z * 0.012), V(q.x + n.x * 0.01, q.y - tail, q.z + n.z * 0.01)); } flush();
    }
    return out;
  },
  /** Locs or box braids from a middle part: each one shows from its root, over the side of the head and straight down. */
  hang(X, k) {
    const out = [], len = k.len * (1 + 0.32 * X.F.hair_len);
    const add = (dirs, id) => {
      const pts = []; let hid = -1; dirs.forEach((d, i) => { // under a hat the strand starts thin and flat, just inside the edge
        const y = yawOf(d), p = pitchOf(d); if (X.cover(y, p) > 0.2) { pts.length = 0; pts.push(X.H.skull(y, p, 0)); hid = i; return; } if (!pts.length && p < X.line(y) + 1) return;
        pts.push(X.H.skull(y, p, lerp(k.r * 0.45, 0.034 + 0.024 * hash(id, 3), hid < 0 ? smooth(0, 0.75, i / (dirs.length - 1)) : smooth(0, 3.5, i - hid)))); });
      if (pts.length < 2) return; const q = pts[pts.length - 1], y = Math.abs(yawOf(q)), n = outward(q).setY(0).normalize(), L = (y > 74 && y < 104 && len > 0.5 ? 0.42 : len) * (0.9 + 0.16 * hash(id, 5)), fz = y < 84 && X.body ? Math.max(q.z, X.body.chestZ - 0.015) : q.z;
      pts.push(V(q.x + n.x * 0.022, q.y - L * 0.18, q.z + n.z * 0.022), V(q.x + n.x * 0.018, q.y - L * 0.55, lerp(q.z, fz, 0.7)), V(q.x + n.x * 0.004, q.y - L, fz));
      const T = pts.reduce((s, p, i) => (i ? s + p.distanceTo(pts[i - 1]) : 0), 0), nb = Math.round(T / (k.r * 2.7)), P = resample(pts, k.plait ? nb * 3 : Math.max(12, Math.round(T * 26))), tip = (t) => Math.sqrt(Math.max(0.03, 1 - Math.pow(clamp((t - 0.965) / 0.035, 0, 1), 2)));
      out.push(tag(sweep(P, (t, a) => {
        const c = Math.cos(a), s = Math.sin(a), e = (hid < 0 ? lerp(0.7, 1, smooth(0, 0.06, t)) : lerp(0.3, 1, smooth(0.02, 0.2, t))) * lerp(1, k.plait ? 0.72 : 0.86, t) * tip(t);
        const r = k.r * e * (k.plait ? (0.66 + 0.46 * Math.pow(Math.abs(Math.sin(Math.PI * (t * nb + (s > 0 ? 0 : 0.5)))), 0.7)) * (1 - 0.2 * Math.pow(Math.abs(c), 6)) : 0.86 + 0.3 * noise3(t * T * 24, id * 1.7, a * 0.4)); return [c * r * (k.plait ? 0.86 : 1), s * r * (k.plait ? 1.12 : 1)];
      }, { radial: k.plait ? 6 : 7, nrm: (t, i) => outward(P[i]) }), id));
    };
    // sides: lanes run from the part line out over the ear; the front lanes swing back to frame the face
    for (const s of [1, -1]) for (let i = 0; i < k.lanes; i++) for (let j = 0; j < k.layers; j++) {
      const f = (i + (j % 2) * 0.5) / (k.lanes - 0.5), z0 = lerp(-16, 52, f), z1 = lerp(-12, 27, f), t0 = 5 + j * 25, dirs = [];
      for (let u = 0; u <= 1.001; u += 0.125) { const th = lerp(t0, 86, u) * DEG, fz = lerp(z0, z1, smooth(12, 80, th / DEG)) * DEG; dirs.push(V(s * Math.sin(th) * Math.cos(fz), Math.cos(th) * Math.cos(fz), Math.sin(fz))); } add(dirs, 1 + i * 7 + j * 31 + (s > 0 ? 0 : 3));
    }
    // back: straight down from the crown
    for (let i = 0; i < k.back; i++) for (let j = 0; j < k.layers; j++) { const yaw = 104 + (i + (j % 2) * 0.5) / (k.back - 0.5) * 152, dirs = []; for (let u = 0; u <= 1.001; u += 0.125) dirs.push(X.H.dir(yaw, lerp(74 - j * 24, 3, u))); add(dirs, 200 + i * 5 + j * 17); }
    return out;
  },
  /** Short rope twists growing out from the crown on every side, the front ones over the forehead. */
  ropes(X, k) {
    const out = [], R = makeRng(11), A = X.H.dir(180, 74), W = new THREE.Vector3().crossVectors(A, V(1, 0, 0)).normalize(), U = new THREE.Vector3().crossVectors(W, A).normalize(), len = k.len * (1 + 0.32 * X.F.hair_len);
    const at = (az, al) => { const d = A.clone().multiplyScalar(Math.cos(al * DEG)).addScaledVector(U, Math.sin(al * DEG) * Math.sin(az * DEG)).addScaledVector(W, Math.sin(al * DEG) * Math.cos(az * DEG)); return [yawOf(d), pitchOf(d)]; };
    for (let g = 0; g < k.rings; g++) {
      const al = lerp(5, 106, g / (k.rings - 1)), n = Math.max(5, Math.round(k.n * Math.sin(al * DEG)));
      for (let i = 0; i < n; i++) {
        const az = (i + (g % 2) * 0.5 + (R() - 0.5) * 0.35) / n * 360, [y, p] = at(az, al), jz = (R() - 0.5) * 16, L = len * (0.85 + 0.35 * R()), turn = R() * 6.28, ay = Math.abs(y); if (p < X.line(y) + 2 || X.cover(y, p) > 0.3 || (ay > 72 && ay < 112 && p < 20)) continue;
        const pts = [0, 0.3, 0.65, 1].map((u) => { const [yy, pp] = at(az + jz * u, al + L * u), q = X.H.skull(yy, pp, lerp(0.012, k.out, smooth(0, 0.45, u))); q.y -= 0.018 * u * u; return q; }), P = resample(pts, 12);
        out.push(tag(sweep(P, (t, a) => { const c = Math.abs(Math.cos(a - turn - t * k.turns * Math.PI)), r = k.r * (0.72 + 0.4 * c) * lerp(0.75, 1, smooth(0, 0.15, t)) * lerp(1, 0.62, smooth(0.75, 1, t)); return [Math.cos(a) * r, Math.sin(a) * r]; }, { radial: 8, nrm: (t, j) => outward(P[j]) }), i + g * 9));
      }
    }
    return out;
  },
  /** Comb-over: long thin strands from one side, over the top, to the other. */
  across(X, k) { const out = []; for (let i = 0; i < k.n; i++) { const u = i / (k.n - 1), z0 = lerp(0.62, -0.34, u), pts = []; for (let j = 0; j <= 10; j++) { const t = j / 10, x = lerp(-0.9, 0.78 + 0.12 * hash(i, 5), t), z = z0 * (1 - 0.35 * x * x) + 0.05 * Math.sin(t * 5 + i), y = Math.sqrt(Math.max(0.02, 1 - x * x - z * z)), yaw = Math.atan2(x * X.flip, z) / DEG, pitch = Math.asin(clamp(y / Math.hypot(x, y, z), -1, 1)) / DEG; if (X.cover(yaw, pitch) > 0.3) { pts.length = 0; break; } pts.push(X.H.skull(yaw, Math.max(pitch, 20), 0.007 + 0.01 * Math.sin(Math.PI * t))); } if (pts.length) out.push(lock(pts, k.w * (0.8 + 0.5 * hash(i, 2)), 0.012, { nrm: outward, id: i + 1, n: 26, root: 0.8, blunt: 0.4 })); } return out; },
  curls(X, k) { const R = makeRng(k.seed || 5); return scatter(k.n, 1).map(([y, p], i) => { if (p < X.line(y) + (k.edge ?? 3) || X.cover(y, p) > 0.2 || (k.top && p < k.top)) return null; const lift = X.t(y, p) * 0.86, c = X.H.skull(y, p, lift), n = outward(c); return curlKnot(c, n.clone().add(V((R() - 0.5) * 0.5, (R() - 0.5) * 0.5, (R() - 0.5) * 0.5)).normalize(), k.r * (0.85 + 0.35 * R()), k.tr * (0.9 + 0.25 * R()), R() * 6.28, i); }); },
  ringlets(X, k) { const R = makeRng(8), out = []; for (let i = 0; i < k.n; i++) { const t = (i + 0.5) / k.n, y = (t < 0.5 ? -1 : 1) * lerp(k.from ?? 50, 180, Math.abs(t - 0.5) * 2), p = lerp(k.p0 ?? 10, k.p1 ?? 34, R()), a = X.H.skull(y, p, 0.05); if (X.cover(y, p) > 0.3) continue; out.push(ringlet(a, outward(a).setY(0).normalize(), k.len * (1 + 0.32 * X.F.hair_len) * (0.82 + 0.3 * R()) + (p - 10) * 0.004, k.r, k.tr, k.turns * (0.9 + 0.2 * R()), i, R() * 6, X.body)); } return out; },
  bun(X, k) { if (X.cover(k.at[0], k.at[1]) > 0.5 && k.at[1] > 25) return []; return (k.pair ? [-1, 1] : [1]).flatMap((s) => { const y = k.at[0] * s, c = X.H.skull(y, k.at[1], k.r * 0.55 + 0.02); return [k.curly ? null : bun(c, k.r, outward(c), { id: 2 + s, squash: k.squash ?? 0.86 }), ...(k.curly ? scatter(k.curly, 3).map(([a, b], i) => { const d = X.H.dir(a, b); return curlKnot(c.clone().addScaledVector(d, k.r * 0.86), d, 0.036, 0.017, i * 1.7, i); }).concat([tag(ellipsoidGeo(k.r * 0.9, k.r * 0.86, k.r * 0.9, 24, 16), 1)]) : [])]; }); },
  tail(X, k) { if (X.cover(k.at[0], k.at[1]) > 0.5 && k.at[1] > 25) return []; const L = 1 + 0.32 * X.F.hair_len; return (k.pair ? [-1, 1] : [1]).flatMap((s) => { const a = X.H.skull(k.at[0] * s, k.at[1], 0.035), pts = [a, ...k.path.map(([x, y, z]) => a.clone().add(V(x * s, y * (y < -0.2 ? L : 1), z)))]; return tail(pts, k.r, { n: k.n || 7, tip: 0.5, wave: k.wave || 0, braid: k.braid }); }); },
};
function tieRings(H, st, grp, track, mat, cover) { for (const [y, p, r, lift = 0.03] of st.ties || []) { if (cover(y, p) > 0.5 && p > 25) continue; const c = H.skull(y, p, lift), m = new THREE.Mesh(track(new THREE.TorusGeometry(r, r * 0.34, 10, 28)), mat); m.position.copy(c); orient(m, outward(c)); grp.add(m); } }

/* ------------------------------------------------------------------ color */
/** Base color with per-lock variation, highlights and gray. */
export function hairPaint(base, o = {}) {
  const b = col(base), skin = o.skin ? col(o.skin) : null, hl = o.highlight ? col(o.highlight) : null, g1 = col('#c9c9c7'), g2 = col('#f3f2ee'), t = new THREE.Color(), gray = o.gray || 0, st = o.style || 'streaks';
  return (x, y, z, i, geo) => {
    const id = geo.attributes.cid ? geo.attributes.cid.getX(i) : 0, al = geo.attributes.along ? geo.attributes.along.getX(i) : 0.5, h = hash(id * 1.37, 4.2);
    t.copy(b).multiplyScalar(0.84 + 0.3 * h + 0.1 * al);
    if (hl) { let k = 0; if (st === 'streaks') k = h > 0.62 ? 0.92 : 0; else if (st === 'ombre') k = smooth(0.42, 0.95, al); else if (st === 'tips') k = smooth(0.78, 0.94, al); else if (st === 'front') k = z > 0.12 && Math.abs(x) > 0.1 ? smooth(0.25, 0.5, al) * (h > 0.25 ? 1 : 0.3) : 0; t.lerp(hl, k); }
    if (gray > 0) { const n = hash(id * 3.1, 8.8), temple = smooth(0.15, -0.2, y) * 0.35 + smooth(0.05, 0.3, Math.abs(x)) * 0.15, k = clamp((gray * 1.35 + temple * Math.min(1, gray * 2) - n * 0.55) * 1.3, 0, 1); t.lerp(gray > 0.75 ? g2 : g1, Math.max(k, gray * gray) * 0.96); }
    if (skin && o.sparse && geo.attributes.ao) t.lerp(skin, 0.86 * o.sparse * smooth(0.93, 0.66, geo.attributes.ao.getX(i)) * smooth(-0.05, 0.12, y));
    if (skin && o.scalp && geo.attributes.thin) t.lerp(skin, o.scalp * smooth(0.5, 0.1, geo.attributes.thin.getX(i))); // scalp showing between rows
    if (skin && geo.attributes.thin) t.lerp(skin, 0.24 * smooth(0.0145, 0.004, geo.attributes.thin.getX(i)));
    return t;
  };
}

/* ------------------------------------------------------------------ public builders */
/**
 * st = style entry, cover(yaw, pitch) = what a hat hides, body = { chestZ }.
 * Returns nothing; adds meshes to grp.
 */
export function buildHair(H, F, st, look, P, cover, body, grp, track, quality = 1) {
  if (!st || st.none) return; const X = { H, F, cover, body, line: hairline(F), flip: F.hair_flip ? -1 : 1, hatted: cover(0, 70) > 0.5 }, vk = 1 + 0.45 * F.hair_vol, lob = (st.vol?.lobes || []).map(([y, p, s, a]) => [H.dir(y * X.flip, p), s, a]);
  X.t = (y, p) => { const d = H.dir(y, p); let t = (st.vol?.base ?? 0.035) * vk; for (const [c, s, a] of lob) { const g = Math.acos(clamp(d.dot(c), -1, 1)) / DEG / s; t += a * vk * Math.exp(-g * g); } return t; };
  const geos = st.noShell ? [] : [hairSurface(H, F, st, cover, body, quality)];
  for (const [name, k] of st.extras || []) geos.push(...EXTRAS[name](X, k).filter(Boolean));
  const g = mergeAll(geos, ['ao', 'cid', 'along', 'thin']); if (!g) return;
  const base = P.mann ? (P.hl === 'hair' ? P.accent : P.clayDark) : look.color; colorize(g, hairPaint(base, P.mann ? { highlight: P.hl === 'hair' && look.highlight ? '#ffe9da' : null, style: look.highlightStyle, skin: st.scalp ? P.skin : null, scalp: st.scalp } : { highlight: look.highlight, style: look.highlightStyle, gray: look.gray, skin: P.skin, sparse: st.sparse, scalp: st.scalp }));
  for (const k of ['ao', 'cid', 'along', 'thin']) g.deleteAttribute(k);
  grp.add(new THREE.Mesh(track(g), track(hairMaterial({ gloss: st.gloss ?? 0.45, bump: st.cells ? 0.4 : st.bump ?? 1.2 }))));
  if (st.ties) tieRings(H, st, grp, track, track(physical(P.mann ? P.clayDark : look.tie || '#2b2b2b', { roughness: 0.6 })), cover);
}

/* ---- beards */
/** st: { must, beard, ext, goatee, strap, burns, soul } thicknesses; ext lengthens the beard downward. */
export function buildBeard(H, F, st, look, P, grp, track, mouthW) {
  if (!st || st.none) return; const geos = [], my = H.my, col0 = look.color;
  // the lips as they are in this expression: hair grows right up to them, and a bigger smile opens the beard with it
  const m0 = mouthShape(H, F, P.mouth), full = 1 + 0.42 * F.lips - 0.22 * F.old, lipT = m0.up(0) + 0.015 * full, lipB = m0.lo(0) - 0.021 * full, lipC = (lipT + lipB) / 2, lipH = (lipT - lipB) / 2 + 0.003, rise = (x) => m0.line(clamp(x / m0.w, -1.15, 1.15)) - m0.line(0);
  if (st.beard || st.goatee || st.strap || st.burns || st.soul || st.circle) {
    const cols = 132, rows = 46, pos = [], uv = [], ao = [], cid = [], along = [], idx = [], P3 = V(0, 0, 0), keep = [];
    const jaw = curve([[0, -64], [20, -60], [40, -48], [58, -34], [74, -20], [88, -4], [94, 6]]);
    for (let i = 0; i <= cols; i++) for (let j = 0; j <= rows; j++) {
      const yaw = lerp(-96, 96, i / cols), y = Math.abs(yaw), top = st.beard ? (st.low ? jaw(y) + 21.5 : beardTop(y) + 2.5) : lerp(8, -20, smooth(96, 30, y)), pitch = lerp(top, -86, Math.pow(j / rows, st.beard ? 1.12 : 0.95)); // a beard's first row is its own edge, so the edge is a clean line
      H.dir(yaw, pitch, P3); const r = H.skullR(yaw, pitch); P3.multiplyScalar(r);
      const ly = P3.y - lipC - rise(P3.x), hole = P3.z > 0.1 ? smooth(1.0, 1.2, Math.hypot(P3.x / (m0.w + 0.008), ly / lipH)) : 1; let m = 0, t = 0;
      if (st.beard) { const cheek = st.low ? smooth(jaw(y) + 21, jaw(y) + 15, pitch) : beardMask(yaw, pitch, 4); m = cheek * hole; t = st.beard * (0.72 + 0.5 * smooth(my + 0.02, H.cy, P3.y)) * lerp(0.6, 1, smooth(96, 76, y)); }
      if (st.goatee) { const u = clamp((lipB - P3.y) / (lipB - H.cy), 0, 1), w = lerp(0.052, 0.098, smooth(0, 0.7, u)), g = smooth(1.16, 0.86, Math.abs(P3.x) / w) * smooth(lipB - 0.004, lipB - 0.026, P3.y + 0.9 * P3.x * P3.x) * smooth(-88, -76, pitch); if (g * st.goatee > m * t) { m = g; t = st.goatee; } }
      if (st.soul) { const g = smooth(0.034, 0.02, Math.abs(P3.x)) * smooth(lipB, lipB - 0.012, P3.y) * smooth(lipB - 0.072, lipB - 0.057, P3.y); if (g * st.soul > m * t) { m = g; t = st.soul; } }
      if (st.circle) { const e = Math.hypot(P3.x / (m0.w + 0.045), ly / (lipH + 0.048)), g = smooth(1.32, 1.06, e) * hole * smooth(H.ny - H.tipR * 0.75, H.ny - H.tipR * 1.25, P3.y); if (g * st.circle > m * t) { m = g; t = st.circle; } }
      if (st.strap) { const J = jaw(y), g = smooth(J + 9, J + 5, pitch) * smooth(J - 15, J - 9, pitch); if (g * st.strap > m * t) { m = g; t = st.strap; } }
      if (st.burns) { // from the hair beside the ear, down; chops widen forward along the jaw and stop before the chin
        const lo = st.burnLow ?? -14, k = smooth(4, -30, pitch), f0 = lerp(72, st.chops ? 34 : 70, k), low = st.chops ? jaw(y) + 1 : lo, g = smooth(f0 - 5, f0 + 4, y + (st.chops ? 0 : 0.5 * (pitch - lo))) * smooth(low - 4, low + 5, pitch) * smooth(91, 85, y); if (g * st.burns > m * t) { m = g; t = st.burns * (st.chops ? lerp(0.5, 1, k) : 1); } }
      const u = yaw / 192 * (st.clumps || 30) + 0.8 * (noise3(yaw * 0.08, pitch * 0.06, 3) - 0.5), id = Math.floor(u), x = (u - id) * 2 - 1, h = 1 - Math.pow(Math.abs(x), 2.4), k = clamp(m, 0, 1);
      let off = k * t * (0.66 + 0.4 * h) * (0.9 + 0.22 * hash(id, 2)); if (k < 0.01) off = -0.01; P3.multiplyScalar((r + off) / r);
      if (st.ext && k > 0) { const c = Math.exp(-((P3.x / (st.extW || 0.2)) ** 2)), w = smooth(my - 0.05, H.cy - 0.04, P3.y) * smooth(-0.12, 0.12, P3.z) * smooth(0, 0.55, k), tip = 1 + 0.14 * (h - 0.5); P3.y -= st.ext * c * w * tip; P3.z += st.ext * 0.16 * c * w; P3.x *= 1 - (st.point || 0) * w * 0.5; }
      pos.push(P3.x, P3.y, P3.z); uv.push(u * 0.32, j / rows * 2); ao.push(lerp(0.62, 1, smooth(0, 0.6, k)) * lerp(0.72, 1, h)); cid.push(id + 40); along.push(j / rows); keep.push(k > 0.01);
    }
    const R = rows + 1; for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const a = i * R + j, b = a + 1, c = a + R, d = c + 1; if (keep[a] || keep[b] || keep[c] || keep[d]) idx.push(a, b, d, a, d, c); }
    if (idx.length) { const g = geoFrom(pos, idx, uv); for (const [n, v] of [['ao', ao], ['cid', cid], ['along', along]]) g.setAttribute(n, new THREE.Float32BufferAttribute(v, 1)); geos.push(g); }
  }
  if (st.must) { // each half is a few overlapping locks running from under the nose past the mouth corner
    const M = st.must, y0 = H.ny - H.tipR - 0.012 + (M.y || 0), W = (mouthW + 0.02) * (M.w || 1), th = 0.017 * (M.th || 1) * (1 + 0.2 * F.hair_vol);
    for (const s of [1, -1]) for (let k = 0; k < (M.n || 4); k++) {
      const u = k / Math.max(1, (M.n || 4) - 1), dy = -lerp(0, M.h || 0.03, u), x1 = W * lerp(1, M.in ?? 0.82, u), f = (x, y, l) => { const q = H.front(x, y); return q.pos.addScaledVector(q.normal, l); };
      const pts = [f(s * 0.004, y0 + dy * 0.7, th * 0.5), f(s * x1 * 0.42, y0 + dy * 0.9 - (M.dip ?? 0.004), th * 0.95), f(s * x1 * 0.78, y0 + dy - (M.drop ?? 0.012) * 0.6, th * 0.8), f(s * x1, y0 + dy - (M.drop ?? 0.012), th * 0.45)];
      if (M.curl) { const e = pts[3]; pts.push(e.clone().add(V(s * 0.03, M.curl * 0.35, 0.008)), e.clone().add(V(s * 0.035, M.curl, 0.0))); }
      if (M.down) pts.push(f(s * x1 * 1.0, y0 - M.down * 0.55, th * 0.55), f(s * x1 * 0.96, y0 - M.down, th * 0.4));
      geos.push(lock(pts, (M.lw || 0.0165) * (1 - 0.12 * k), th, { nrm: (p) => V(p.x * 0.6, 0.12, 1).normalize(), id: 50 + k, n: 18, root: 0.9, blunt: M.blunt ?? 0.3 }));
    }
  }
  const g = mergeAll(geos, ['ao', 'cid', 'along']); if (!g) return;
  colorize(g, hairPaint(P.mann ? (P.hl === 'facialHair' ? P.accent : P.clayDark) : col0, P.mann ? {} : { gray: look.gray })); for (const k of ['ao', 'cid', 'along']) g.deleteAttribute(k);
  grp.add(new THREE.Mesh(track(g), track(hairMaterial({ gloss: 0.3, bump: 1.4 }))));
}
