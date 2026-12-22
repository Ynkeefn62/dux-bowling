/*
 * sculpt.js — math, mesh and material helpers shared by the avatar modules.
 * No avatar-specific tables live here. Units: head height = 1. +Y up, +Z is the way the bowler faces,
 * +X is the bowler's LEFT (screen right).
 */
import * as THREE from './vendor/three.js';
import { mergeGeometries } from './vendor/geometry-utils.js';

/* ------------------------------------------------------------------ numbers */
export const DEG = Math.PI / 180;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
export const gauss = (x, mu, s) => Math.exp(-(((x - mu) / s) ** 2));
export const fract = (x) => x - Math.floor(x);
export const hash = (x, y = 0, z = 0) => fract(Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453);
export function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const h = (a, b, c) => hash(xi + a, yi + b, zi + c);
  return lerp(lerp(lerp(h(0, 0, 0), h(1, 0, 0), u), lerp(h(0, 1, 0), h(1, 1, 0), u), v),
    lerp(lerp(h(0, 0, 1), h(1, 0, 1), u), lerp(h(0, 1, 1), h(1, 1, 1), u), v), w);
}
/** Distance to the nearest random cell point (0 at a cell center, ~1 at a border). Good for curls and coils. */
export function cells3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z); let d1 = 9;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
    const px = xi + a, py = yi + b, pz = zi + c;
    const dx = px + 0.15 + 0.7 * hash(px, py, pz) - x, dy = py + 0.15 + 0.7 * hash(px + 31, py, pz + 7) - y, dz = pz + 0.15 + 0.7 * hash(px, py + 57, pz) - z;
    const d = dx * dx + dy * dy + dz * dz; if (d < d1) d1 = d;
  }
  return Math.sqrt(d1);
}
export function makeRng(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 1000003) / 1000003; }; }
/** Smooth curve through sorted [x, y] points. */
export function curve(pts) {
  const n = pts.length, m = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; return (b[1] - a[1]) / (b[0] - a[0] || 1); });
  return (x) => {
    if (x <= pts[0][0]) return pts[0][1];
    if (x >= pts[n - 1][0]) return pts[n - 1][1];
    let i = 1; while (x > pts[i][0]) i++;
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], h = x1 - x0, t = (x - x0) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * m[i - 1] + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * h * m[i];
  };
}

/* ------------------------------------------------------------------ color */
export const col = (hex) => new THREE.Color(hex);
/** Mix in sRGB (what an artist expects from two swatches). */
export function mixHex(a, b, t) {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const A = p(a), B = p(b);
  return '#' + A.map((v, i) => Math.round(lerp(v, B[i], t)).toString(16).padStart(2, '0')).join('');
}
export const darken = (hex, t) => mixHex(hex, '#000000', t);
export const lighten = (hex, t) => mixHex(hex, '#ffffff', t);
export const rgba = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;
/** Perceived lightness 0..1 of a hex color. */
export const luma = (hex) => (0.299 * parseInt(hex.slice(1, 3), 16) + 0.587 * parseInt(hex.slice(3, 5), 16) + 0.114 * parseInt(hex.slice(5, 7), 16)) / 255;

/* ------------------------------------------------------------------ canvas */
export function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
export function canvasTex(cv, { wrap = false, aniso = 4, alpha = false, data = false } = {}) {
  const t = new THREE.CanvasTexture(cv); t.anisotropy = aniso;
  if (!data) t.colorSpace = THREE.SRGBColorSpace;
  if (!alpha) t.userData.mimeType = 'image/jpeg'; // smaller GLB exports for opaque textures
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/* ------------------------------------------------------------------ signed distances (plain numbers, hot loop) */
export function smin(a, b, k) { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }
export function smax(a, b, k) { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; }
export function sdSphere(x, y, z, cx, cy, cz, r) { const a = x - cx, b = y - cy, c = z - cz; return Math.sqrt(a * a + b * b + c * c) - r; }
export function sdEllipsoid(x, y, z, rx, ry, rz) {
  const a = x / rx, b = y / ry, c = z / rz, k0 = Math.sqrt(a * a + b * b + c * c);
  if (k0 < 1e-5) return -Math.min(rx, ry, rz);
  const d = a / rx, e = b / ry, f = c / rz;
  return k0 * (k0 - 1) / Math.sqrt(d * d + e * e + f * f);
}
/** Capsule whose radius changes from ra (at A) to rb (at B). */
export function sdCone(x, y, z, ax, ay, az, bx, by, bz, ra, rb) {
  const px = x - ax, py = y - ay, pz = z - az, ux = bx - ax, uy = by - ay, uz = bz - az;
  const h = clamp((px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz), 0, 1);
  const dx = px - ux * h, dy = py - uy * h, dz = pz - uz * h;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * h);
}

/* ------------------------------------------------------------------ geometry builders */
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
const _up = V(0, 1, 0);
export function geoFrom(pos, idx, uv, nor) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); else g.computeVertexNormals();
  return g;
}
/** Rotation whose +Z looks along `normal` and +Y stays close to `up`. */
export function basisQuat(normal, up = _up) {
  const z = normal.clone().normalize(), x = new THREE.Vector3().crossVectors(up, z);
  if (x.lengthSq() < 1e-8) x.set(1, 0, 0);
  x.normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new THREE.Vector3().crossVectors(z, x), z));
}
export const orient = (obj, normal, up) => obj.quaternion.copy(basisQuat(normal, up));
/** Open or closed Catmull-Rom through points; returns `n + 1` evenly spaced samples. */
export function resample(pts, n, closed = false, tension = 0.5) {
  const c = new THREE.CatmullRomCurve3(pts, closed, 'catmullrom', tension); return c.getSpacedPoints(n);
}
/**
 * Sweep a cross-section along points. `sec(t, a)` returns [n, b] offsets along the frame's normal and binormal
 * (a = 0..2π). `nrm(t)` optionally fixes the frame's normal (e.g. the skin normal), which keeps ribbons flat on a surface.
 * uv: u around, v along (0 root → 1 tip). Ends are closed.
 */
export function sweep(points, sec, { radial = 10, nrm = null, caps = true, closed = false, vScale = 1 } = {}) {
  const n = points.length, pos = [], uv = [], idx = [], T = V(0, 0, 0), N = V(0, 0, 0), B = V(0, 0, 0), prevN = V(0, 0, 0);
  for (let i = 0; i < n; i++) {
    const a = points[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = points[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    T.copy(b).sub(a).normalize(); const t = i / (closed ? n : n - 1);
    if (nrm) N.copy(nrm(t, i));
    else if (i === 0) { N.set(0, 0, 1); if (Math.abs(T.z) > 0.9) N.set(0, 1, 0); } else N.copy(prevN);
    N.addScaledVector(T, -N.dot(T)); if (N.lengthSq() < 1e-9) N.set(T.y, -T.x, 0.001); N.normalize();
    B.crossVectors(T, N); prevN.copy(N);
    const p = points[i];
    for (let j = 0; j <= radial; j++) {
      const ang = (j / radial) * Math.PI * 2, [sn, sb] = sec(t, ang);
      pos.push(p.x + N.x * sn + B.x * sb, p.y + N.y * sn + B.y * sb, p.z + N.z * sn + B.z * sb); uv.push(j / radial, t * vScale);
    }
  }
  const W = radial + 1, rows = closed ? n : n - 1;
  for (let i = 0; i < rows; i++) for (let j = 0; j < radial; j++) {
    const a = i * W + j, b = a + 1, c = ((i + 1) % n) * W + j, d = c + 1; idx.push(a, b, d, a, d, c);
  }
  if (caps && !closed) for (const end of [0, n - 1]) {
    const c = pos.length / 3, p = points[end]; pos.push(p.x, p.y, p.z); uv.push(0.5, end ? vScale : 0);
    for (let j = 0; j < radial; j++) { const a = end * W + j; if (end) idx.push(a, a + 1, c); else idx.push(a + 1, a, c); }
  }
  const g = geoFrom(pos, idx, uv); weldSeam(g, W, n); return g;
}
/** Round tube with radius r(t). */
export const tube = (points, r, opt = {}) => sweep(points, (t, a) => { const R = typeof r === 'function' ? r(t) : r; return [R * Math.cos(a), R * Math.sin(a)]; }, opt);
/** Average normals across the j = 0 / j = W-1 seam of a W-wide grid with `rows` rows. */
export function weldSeam(g, W, rows) {
  const n = g.attributes.normal;
  for (let i = 0; i < rows; i++) {
    const a = i * W, b = a + W - 1; const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1;
    n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l);
  }
}
/**
 * Stack of closed rings: ring(v, a, out) fills out with the point at height parameter v (0..1) and angle a (0 = +Z, π/2 = +X).
 * uv.x = 0.5 at the front (+Z), wearer's left (+X) at 0.75.
 */
export function loft(ring, { rows = 24, cols = 48, capTop = false, capBottom = false, rowV = null } = {}) {
  const pos = [], uv = [], idx = [], P = V(0, 0, 0), W = cols + 1;
  for (let i = 0; i <= rows; i++) {
    const v = rowV ? rowV(i / rows) : i / rows;
    for (let j = 0; j <= cols; j++) { const u = j / cols, a = (u - 0.5) * Math.PI * 2; ring(v, a, P); pos.push(P.x, P.y, P.z); uv.push(u, v); }
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = i * W + j, b = a + 1, c = a + W, d = c + 1; idx.push(a, b, d, a, d, c); }
  for (const [on, row, flip] of [[capBottom, 0, true], [capTop, rows, false]]) if (on) {
    let x = 0, y = 0, z = 0; for (let j = 0; j < cols; j++) { const k = (row * W + j) * 3; x += pos[k]; y += pos[k + 1]; z += pos[k + 2]; }
    const c = pos.length / 3; pos.push(x / cols, y / cols, z / cols); uv.push(0.5, flip ? 0 : 1);
    for (let j = 0; j < cols; j++) { const a = row * W + j; if (flip) idx.push(a + 1, a, c); else idx.push(a, a + 1, c); }
  }
  const g = geoFrom(pos, idx, uv); weldSeam(g, W, rows + 1); return g;
}
export function ellipsoidGeo(rx, ry, rz, w = 28, h = 18) { const g = new THREE.SphereGeometry(1, w, h); g.scale(rx, ry, rz); return g; }
/** Box with rounded, pillowy sides (superellipsoid). e = 1 is a sphere, smaller = boxier. */
export function pillowGeo(rx, ry, rz, e = 0.5, w = 28, h = 18) {
  const g = new THREE.SphereGeometry(1, w, h), p = g.attributes.position, f = (t) => Math.sign(t) * Math.pow(Math.abs(t), e);
  for (let i = 0; i < p.count; i++) {
    const y = clamp(p.getY(i), -1, 1), phi = Math.asin(y), th = Math.atan2(p.getZ(i), p.getX(i)), cp = f(Math.cos(phi));
    p.setXYZ(i, rx * cp * f(Math.cos(th)), ry * f(Math.sin(phi)), rz * cp * f(Math.sin(th)));
  }
  g.computeVertexNormals(); weldSeam(g, w + 1, h + 1); return g;
}
/** Merge geometries, filling in missing attributes. Extra per-vertex attributes listed in `keep` survive. */
export function mergeAll(list, keep = []) {
  const want = ['position', 'normal', 'uv', ...keep];
  const gs = list.filter(Boolean).map((g) => {
    if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    for (const k of keep) if (!g.attributes[k]) g.setAttribute(k, new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1));
    for (const k of Object.keys(g.attributes)) if (!want.includes(k)) g.deleteAttribute(k);
    return g;
  });
  return gs.length ? (gs.length === 1 ? gs[0] : mergeGeometries(gs)) : null;
}
/** Write vertex colors from fn(x, y, z, i, geo) -> THREE.Color; multiplies in an `ao` attribute when there is one. */
export function colorize(geo, fn) {
  const p = geo.attributes.position, ao = geo.attributes.ao, a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const c = fn(p.getX(i), p.getY(i), p.getZ(i), i, geo), k = ao ? ao.getX(i) : 1; a[i * 3] = c.r * k; a[i * 3 + 1] = c.g * k; a[i * 3 + 2] = c.b * k; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo;
}

/* ------------------------------------------------------------------ materials */
export const physical = (hex, o = {}) => new THREE.MeshPhysicalMaterial({ color: col(hex), roughness: 0.6, metalness: 0, ...o });
/** Warm the edge where light turns to shadow, the way light bleeds through skin. */
function addSkinGlow(m, tint) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uGlow = { value: tint };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uGlow;')
      .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace(
        'vec3 irradiance = dotNL * directLight.color;',
        'vec3 irradiance = pow( vec3( max( dotNL, 0.0001 ) ), uGlow ) * step( 0.0001, dotNL ) * directLight.color;'));
  };
  m.customProgramCacheKey = () => 'dux-skin';
  return m;
}
export function skinMaterial(hex, map, o = {}) {
  const d = luma(hex), g = lerp(0.35, 1, d);
  return addSkinGlow(physical(map ? '#ffffff' : hex, {
    map: map || null, roughness: lerp(0.44, 0.55, d), sheen: 0.22, sheenRoughness: 0.45, sheenColor: col(lighten(hex, 0.35)),
    clearcoat: lerp(0.3, 0.12, d), clearcoatRoughness: 0.45, ...o,
  }), new THREE.Vector3(1 - 0.24 * g, 1 - 0.07 * g, 1 + 0.02 * g));
}
export const fabric = (hex, map, o = {}) => physical(map ? '#ffffff' : hex, { map: map || null, roughness: 0.82, sheen: 0.35, sheenRoughness: 0.6, sheenColor: col(lighten(hex, 0.4)), ...o });
export const plastic = (hex, o = {}) => physical(hex, { roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2, ...o });
export const metalMat = (hex) => physical(hex, { roughness: 0.25, metalness: 1 });
