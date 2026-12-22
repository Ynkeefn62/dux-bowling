/*
 * face.js — the sculpted head: skull, cheeks, jaw, nose, eyelids and eyes, brows, lips and mouth, ears, painted skin detail.
 *
 * How it works: the head is one smooth signed-distance shape (HeadField). A grid is traced onto it from the head's center,
 * so nose, cheeks and lids blend like clay. Eye and mouth openings are cut in the skin texture's alpha channel; a lid rim
 * and 3D lips cover the cut edges, with real eyeballs, teeth and tongue behind.
 *
 * Everything takes `F`, the resolved face numbers from registry.js faceNumbers(recipe): 0 = average, ±1 = strong.
 */
import * as THREE from './vendor/three.js';
import {
  DEG, clamp, lerp, smooth, gauss, noise3, makeRng, curve, mixHex, darken, lighten, rgba, luma, makeCanvas, canvasTex,
  smin, smax, sdSphere, sdEllipsoid, sdCone, V, geoFrom, orient, resample, sweep, tube, ellipsoidGeo, mergeAll, colorize, col,
  physical, skinMaterial, plastic, metalMat,
} from './sculpt.js';

/** Skin texture window, in degrees around the head center. */
export const FS = { yaw: 78, lo: -74, hi: 60, size: 1024 };

/* ------------------------------------------------------------------ the head shape */
export class HeadField {
  constructor(F, X) {
    this.F = F;
    const kid = F.kid, old = F.old;
    const W = 1 + 0.095 * F.width + 0.015 * kid, L = 1 + 0.085 * F.length - 0.05 * kid + 0.015 * old;
    this.W = W; this.L = L;
    // skull and forehead
    this.sk = [0, 0.112, -0.045, 0.378 * W * (1 + 0.05 * F.forehead), 0.362 + 0.022 * F.brow_h + 0.012 * kid, 0.412];
    this.fo = [0, 0.14 + 0.022 * F.brow_h, 0.1, 0.322 * W * (1 + 0.085 * F.forehead), 0.27 + 0.02 * F.brow_h, 0.284 + 0.012 * kid];
    this.fa = [0, -0.085 * L, 0.095, 0.334 * W * (1 - 0.05 * kid), 0.315 * L, 0.3];
    // jaw: a rounded box; `square` pushes the corners out
    const jw = 1 + 0.16 * F.jaw + 0.05 * F.square - 0.07 * kid;
    this.jr = 0.122 - 0.03 * F.square; this.jw = Math.max(0.03, 0.226 * W * jw - this.jr); this.jy = -0.246 * L - 0.012 * F.square; this.jz = 0.1; this.jh = 0.035 + 0.03 * Math.max(0, F.square); this.jd = 0.1;
    // chin
    this.cy = -0.366 * L - 0.03 * F.chin; this.cz = 0.224 + 0.036 * F.chin; this.cx = Math.max(0.004, 0.036 + 0.042 * F.chin_w); this.cr = 0.08 + 0.009 * F.chin + 0.004 * F.chin_w;
    this.cleft = 0.02 * Math.max(0, F.cleft);
    // cheeks
    const ch = F.cheeks + 0.45 * kid - 0.35 * old;
    this.kx = 0.203 * W + 0.008 * ch; this.ky = -0.128 + 0.02 * F.cheek_lift; this.kz = 0.212 + 0.014 * F.cheek_lift + 0.006 * ch; this.kr = 0.123 * (1 + 0.2 * ch + 0.06 * F.cheek_lift);
    this.bx = 0.243 * W + 0.012 * F.bones; this.by = -0.012; this.bz = 0.2 + 0.012 * F.bones; this.br = 0.096 + 0.02 * F.bones;
    this.hollow = 0.034 * Math.max(0, -F.cheeks) + 0.022 * old; // gaunt cheeks
    this.ridge = 0.05 + 0.016 * F.ridge; this.rz = 0.342 + 0.012 * F.ridge;
    this.jowl = old * 0.055 + 0.02 * Math.max(0, F.cheeks); this.dbl = Math.max(0, F.double_chin);
    // eyes
    this.ex = 0.158 * (1 + 0.17 * F.eye_x) + 0.004 * kid; this.ey = -0.03 + 0.045 * F.eye_y - 0.03 * kid;
    this.re = 0.1 * F.eye_scale; this.rl = this.re + 0.0125;
    this.ez = 0.392 - this.rl - 0.03 * F.eye_deep + 0.006 * kid - 0.3 * Math.max(0, this.ex - 0.158);
    // nose
    const ns = F.nose_size, nw = F.nose_w, nl = F.nose_l;
    this.ny = -0.158 - 0.05 * nl - 0.03 * F.nose_y + 0.026 * kid; this.nTop = this.ey + 0.03;
    this.tipR = 0.0375 * (1 + 0.27 * ns + 0.24 * F.nose_tip) * lerp(1, 0.86, kid) * lerp(1, 1.08, old);
    this.brR = 0.026 * (1 + 0.16 * ns + 0.25 * F.nose_bridge_w);
    this.nz = 0.424 + 0.03 * ns + 0.032 * F.nose_out + 0.012 * F.nose_l - 0.014 * kid;
    this.nbz = 0.366 + 0.024 * F.nose_bridge; this.hump = 0.02 * F.nose_hump; this.tipUp = 0.022 * F.nose_up;
    this.ax = 0.036 * (1 + 0.36 * nw + 0.2 * ns); this.ar = 0.0245 * (1 + 0.22 * nw + 0.2 * ns);
    this.my = -0.274 * L - 0.028 * F.mouth_y + 0.018 * kid + clamp(0.45 * (this.ny + 0.158 - 0.026 * kid), -0.03, 0.018); // mouth height; it gives a long nose room and follows a short one up
    this.sock = 0.012 * F.eye_deep; this.X = X || {};
  }
  /** Signed distance at a point. This is the hot loop: plain numbers only. */
  d(x, y, z) {
    const ax = Math.abs(x), sx = Math.sqrt(x * x + 0.0005); // sx: |x| rounded off at the middle, so the two halves meet without a seam
    let a = this.sk, d = sdEllipsoid(x, y - a[1], z - a[2], a[3], a[4], a[5]);
    a = this.fo; d = smin(d, sdEllipsoid(x, y - a[1], z - a[2], a[3], a[4], a[5]), 0.1);
    a = this.fa; let f = sdEllipsoid(x, y - a[1], z - a[2], a[3], a[4], a[5]);
    // jaw box
    const qx = Math.max(sx - this.jw, 0), qy = Math.max(Math.abs(y - this.jy - 0.42 * Math.max(0, 0.2 - z)) - this.jh, 0), qz = Math.max(Math.abs(z - this.jz) - this.jd, 0);
    f = smin(f, (Math.sqrt(qx * qx + qy * qy + qz * qz) - this.jr) * 0.93, 0.13);
    f = smin(f, sdCone(sx, y, z, 0, this.cy, this.cz, this.cx, this.cy + 0.004, this.cz - 0.01, this.cr, this.cr * 0.96), 0.11);
    if (this.hollow > 0.001) f = smax(f, -sdSphere(sx, y, z, 0.345 * this.W, -0.19, 0.34, 0.115), 0.09 + this.hollow) * 1;
    d = smin(d, f, 0.13);
    d = smin(d, sdSphere(sx, y, z, this.kx, this.ky, this.kz, this.kr), 0.085);
    d = smin(d, sdSphere(sx, y, z, this.bx, this.by, this.bz, this.br), 0.085);
    d = smin(d, sdCone(sx, y, z, 0.03, 0.075, this.rz + 0.012, 0.215, 0.088, this.rz - 0.075, this.ridge, this.ridge * 0.8), 0.07);
    if (this.jowl > 0.004) d = smin(d, sdSphere(sx, y, z, 0.17 * this.W, this.jy - 0.055, 0.19, 0.04 + this.jowl), 0.07);
    if (this.dbl > 0.02) d = smin(d, sdEllipsoid(x, y - (this.cy + 0.01 - 0.03 * this.dbl), z - 0.12, 0.15 + 0.06 * this.dbl, 0.07 + 0.045 * this.dbl, 0.13 + 0.03 * this.dbl), 0.06);
    // soft mound that carries the lips
    d = smin(d, sdCone(sx, y, z, 0, this.my + 0.006, 0.272, 0.05, this.my + 0.006, 0.258, 0.12, 0.112), 0.08);
    if (this.cleft > 0) d += this.cleft * gauss(x, 0, 0.018) * gauss(y, this.cy, 0.05) * smooth(0.1, 0.25, z);
    // eye sockets, then the lid spheres
    d = smax(d, -sdSphere(ax, y, z, this.ex - 0.006, this.ey + 0.012, this.ez + 0.158 - this.sock, 0.105), 0.07);
    // nose: bridge with an optional hump, ball tip, wings
    const my = (this.nTop + this.ny) * 0.52, mz = (this.nbz + this.nz) * 0.5 + 0.004 + this.hump;
    let n = sdCone(x, y, z, 0, this.nTop, this.nbz - 0.012, 0, my, mz - 0.012, this.brR * 0.95, this.brR * 1.1);
    n = smin(n, sdCone(x, y, z, 0, my, mz - 0.012, 0, this.ny + 0.004, this.nz - 0.006, this.brR * 1.1, this.tipR * 0.82), 0.02);
    // tip and wings run back into the face, widening a little, so the nose has solid sides and no undercut
    const k = 0.74, ty = this.ny + this.tipUp * 0.4, wy = this.ny - 0.008, wz = this.nz - 0.034;
    n = smin(n, sdCone(x, y, z, 0, ty, this.nz, 0, ty * k, this.nz * k, this.tipR, this.tipR * k + 0.014), 0.025);
    n = smin(n, sdCone(ax, y, z, this.ax, wy, wz, this.ax * k, wy * k, wz * k, this.ar, this.ar * k + 0.014), 0.024);
    d = smin(d, n, 0.03);
    d = smin(d, sdSphere(ax, y, z, this.ex, this.ey, this.ez, this.rl), lerp(0.05, 0.023, smooth(-0.045, 0.02, y - this.ey)));
    return d;
  }
  /** The head without eyes, nose or mouth: what hair, beards and hats sit on. */
  dSkull(x, y, z) {
    const ax = Math.sqrt(x * x + 0.0005);
    let a = this.sk, d = sdEllipsoid(x, y - a[1], z - a[2], a[3], a[4], a[5]);
    a = this.fo; d = smin(d, sdEllipsoid(x, y - a[1], z - a[2], a[3], a[4], a[5]), 0.1);
    a = this.fa; let f = sdEllipsoid(x, y - a[1], z - a[2], a[3], a[4], a[5]);
    const qx = Math.max(ax - this.jw, 0), qy = Math.max(Math.abs(y - this.jy - 0.42 * Math.max(0, 0.2 - z)) - this.jh, 0), qz = Math.max(Math.abs(z - this.jz) - this.jd, 0);
    f = smin(f, (Math.sqrt(qx * qx + qy * qy + qz * qz) - this.jr) * 0.93, 0.13);
    f = smin(f, sdCone(ax, y, z, 0, this.cy, this.cz, this.cx, this.cy + 0.004, this.cz - 0.01, this.cr, this.cr * 0.96), 0.11);
    d = smin(d, f, 0.13);
    d = smin(d, sdSphere(ax, y, z, this.kx, this.ky, this.kz, this.kr), 0.085);
    d = smin(d, sdSphere(ax, y, z, this.bx, this.by, this.bz, this.br), 0.085);
    if (this.jowl > 0.004) d = smin(d, sdSphere(ax, y, z, 0.17 * this.W, this.jy - 0.055, 0.19, 0.04 + this.jowl), 0.07);
    if (this.dbl > 0.02) d = smin(d, sdEllipsoid(x, y - (this.cy + 0.01 - 0.03 * this.dbl), z - 0.12, 0.15 + 0.06 * this.dbl, 0.07 + 0.045 * this.dbl, 0.13 + 0.03 * this.dbl), 0.06);
    return smin(d, sdCone(ax, y, z, 0, this.my + 0.006, 0.272, 0.05, this.my + 0.006, 0.258, 0.12, 0.112), 0.08);
  }
  /** Skull radius by yaw and pitch, from a table built once per head (mirrored, bilinear). */
  skullR(yaw, pitch) {
    const NY = 60, NP = 60;
    if (!this.tab) { const T = this.tab = new Float32Array((NY + 1) * (NP + 1)); for (let j = 0; j <= NP; j++) { let t = 0.7; for (let i = 0; i <= NY; i++) { const d = this.dir(i / NY * 180, -90 + j / NP * 180); t += 0.04; for (let k = 0; k < 24; k++) { const s = this.dSkull(d.x * t, d.y * t, d.z * t); t -= s * 0.92; if (Math.abs(s) < 0.0006) break; } T[j * (NY + 1) + i] = t; } } }
    let a = Math.abs(yaw) % 360; if (a > 180) a = 360 - a;
    const u = a / 180 * NY, v = clamp((pitch + 90) / 180, 0, 1) * NP, i = Math.min(NY - 1, u | 0), j = Math.min(NP - 1, v | 0), f = u - i, g = v - j, W = NY + 1, T = this.tab;
    return lerp(lerp(T[j * W + i], T[j * W + i + 1], f), lerp(T[(j + 1) * W + i], T[(j + 1) * W + i + 1], f), g);
  }
  /** Point on the skull at yaw/pitch, lifted off the skin. */
  skull(yaw, pitch, lift = 0) { return this.dir(yaw, pitch).multiplyScalar(this.skullR(yaw, pitch) + lift); }
  /** Distance from the head center to the skin along a unit direction. `t0` warm-starts the search. */
  radius(dx, dy, dz, t0 = 0.72) {
    let t = t0;
    for (let i = 0; i < 26; i++) { const s = this.d(dx * t, dy * t, dz * t); t -= s * 0.92; if (s < 0.0006 && s > -0.0006) break; }
    return t;
  }
  normal(x, y, z, out = V(0, 0, 0)) {
    const e = 0.004, a = this.d(x + e, y - e, z - e), b = this.d(x - e, y - e, z + e), c = this.d(x - e, y + e, z - e), d = this.d(x + e, y + e, z + e);
    return out.set(a - b - c + d, -a - b + c + d, -a + b - c + d).normalize();
  }
  dir(yaw, pitch, out = V(0, 0, 0)) { const cp = Math.cos(pitch * DEG); return out.set(Math.sin(yaw * DEG) * cp, Math.sin(pitch * DEG), Math.cos(yaw * DEG) * cp); }
  at(yaw, pitch, lift = 0) { const d = this.dir(yaw, pitch), r = this.radius(d.x, d.y, d.z); return d.multiplyScalar(r + lift); }
  frame(yaw, pitch) { const pos = this.at(yaw, pitch); return { pos, normal: this.normal(pos.x, pos.y, pos.z) }; }
  /** Skin point straight behind (x, y) when seen from the front. */
  front(x, y, lift = 0) {
    let z = 0.75; for (let i = 0; i < 40; i++) { const s = this.d(x, y, z); z -= s * 0.8; if (s < 0.0005) break; }
    const n = this.normal(x, y, z); return { pos: V(x + n.x * lift, y + n.y * lift, z + n.z * lift), normal: n };
  }
}
/** yaw and pitch (degrees) of a point seen from the head center. */
export const yawOf = (p) => Math.atan2(p.x, p.z) / DEG;
export const pitchOf = (p) => Math.atan2(p.y, Math.hypot(p.x, p.z)) / DEG;

/** The skin mesh. q scales the grid (1 = final, 0.6 = while dragging a slider). */
export function headGeometry(H, q = 1) {
  const cols = 2 * Math.round(82 * q), rows = Math.round(118 * q), pos = [], nor = [], uv = [], idx = [];
  const yawAt = (u) => { const s = u * 2 - 1, a = Math.abs(s); return Math.sign(s) * 180 * (0.42 * a + 0.58 * a * a * a); };
  const pitchAt = (v) => { const s = v * 2 - 1, a = Math.abs(s), f = 0.5 * a + 0.5 * a * a * a; return s < 0 ? -12 - 78 * f : -12 + 102 * f; };
  // extra grid lines where the sides and underside of the nose turn away, so a big nose shades cleanly
  const packed = (n, at, extra) => { const M = 480, C = [0], out = []; for (let i = 1; i <= M; i++) C.push(C[i - 1] + 1 + extra(at((i - 0.5) / M))); for (let i = 0, j = 0; i <= n; i++) { const t = C[M] * i / n; while (j < M - 1 && C[j + 1] < t) j++; out.push(at((j + (t - C[j]) / (C[j + 1] - C[j])) / M)); } return out; };
  const side = yawOf(V(H.ax + H.ar, 0, H.nz - 0.05)), under = pitchOf(V(0, H.ny - H.tipR * 0.8, H.nz - 0.03)), yaws = packed(cols, yawAt, (a) => 2.4 * gauss(Math.abs(a), side, 2.6)), pitches = packed(rows, pitchAt, (a) => 0.9 * gauss(a, under, 2.6));
  const W = cols + 1, N = W * (rows + 1), Y = new Float32Array(N), Q = new Float32Array(N), T = new Float32Array(N), d = V(0, 0, 0), n = V(0, 0, 0);
  const far = Math.hypot(H.nz, H.ny) + H.tipR + 0.03, bridge = pitchOf(V(0, H.nTop, H.nbz)), nearNose = (yaw, pitch) => Math.abs(yaw) < side + 5 && pitch > under - 5 && pitch < bridge, hit = (yaw, pitch, t0) => { H.dir(yaw, pitch, d); return H.radius(d.x, d.y, d.z, t0); };
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { const v = j * W + i; Y[v] = yaws[i]; Q[v] = pitches[j]; T[v] = hit(Y[v], Q[v], nearNose(Y[v], Q[v]) ? far : (j ? T[v - W] : 0.7) + 0.05); } // around the nose, always look from the outside in
  for (let v = 0; v < N; v++) {
    H.dir(Y[v], Q[v], d); const x = d.x * T[v], y = d.y * T[v], z = d.z * T[v]; pos.push(x, y, z); H.normal(x, y, z, n); nor.push(n.x, n.y, n.z);
    uv.push(clamp((Y[v] + FS.yaw) / (2 * FS.yaw), 0.001, 0.999), clamp((Q[v] - FS.lo) / (FS.hi - FS.lo), 0.001, 0.999));
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = j * W + i, b = a + 1, c = a + W, e = c + 1; idx.push(a, b, e, a, e, c); }
  return geoFrom(pos, idx, uv, nor);
}

/* ------------------------------------------------------------------ eye openings */
/**
 * Outline of one eye opening in the eye's own plane (x toward the ear, y up), as { top, bot }: arrays from the inner to the
 * outer corner. `ex` = expression: { open, squint, arc } where arc > 0 curves a closed eye up (happy), < 0 down (asleep).
 */
export function eyeOutline(F, ex, N = 26) {
  const w = F.eye_w, top = [], bot = [], open = clamp(ex.open ?? 1, 0, 1.35);
  const ht = F.eye_t * lerp(0.06, 1, open) * (open > 1 ? 1 : 1), hb = F.eye_b * lerp(0.1, 1, Math.min(1, open)) * (1 - 0.75 * (ex.squint || 0));
  for (let i = 0; i <= N; i++) {
    const s = i / N, x = lerp(-w / 2, w / 2, s), c0 = lerp(F.eye_in, F.eye_out, s); // line between the corners
    const bump = (peak, sharp) => { const u = s < peak ? s / peak : (1 - s) / (1 - peak); return Math.pow(Math.sin(u * Math.PI / 2), sharp); };
    let yt = c0 + ht * bump(F.eye_peak, F.eye_round), yb = c0 - hb * bump(F.eye_low, 0.85);
    if (F.eye_flat) yt = Math.min(yt, c0 + ht * lerp(1, 0.78, F.eye_flat)); // straight-across upper lid
    if (open < 0.12) { const arc = (ex.arc ?? -1) * 0.03 * Math.sin(Math.PI * s); yt = c0 * 0.4 + arc + 0.0012 - 0.004; yb = yt - 0.0024; }
    top.push([x, yt]); bot.push([x, yb]);
  }
  return { top, bot, shut: open < 0.12 };
}
/** Outline point on the lid sphere, in head space. s = +1 for the wearer's left eye. */
function lidPoint(H, F, s, x, y, lift = 0) {
  const a = F.eye_tilt * DEG, X = (x * Math.cos(a) - y * Math.sin(a)), Y = x * Math.sin(a) + y * Math.cos(a), r = H.rl;
  const z = Math.sqrt(Math.max(1e-4, r * r - X * X - Y * Y)), k = (r + lift) / r;
  return V(s * (H.ex + X * k), H.ey + Y * k, H.ez + z * k);
}

/* ------------------------------------------------------------------ mouth */
/**
 * Mouth lines in the face's front plane for an expression. Returns functions of s (-1 right corner … 1 left corner):
 * up(s) = lower edge of the upper lip, lo(s) = upper edge of the lower lip, plus sizes.
 */
export function mouthShape(H, F, M) {
  const w = 0.092 * (1 + 0.24 * F.mouth_w) * lerp(1, 0.88, F.kid) * (M.w ?? 1), my = H.my + (M.dy || 0), sm = (M.smile ?? 0.4) + 0.35 * F.mouth_curl, sk = M.skew || 0, open = (M.open || 0) * 0.1;
  const corner = (s) => my + 0.021 * sm + sk * s * 0.014;
  const line = (s) => { const c = corner(s), mid = my - 0.012 * sm; return lerp(mid, c, Math.pow(Math.abs(s), 1.7)) + (M.wave ? 0.006 * Math.sin(s * 9) : 0) + (M.cat ? 0.012 * Math.cos(s * Math.PI * 2) * (1 - s * s) : 0); };
  const env = (s) => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(s), M.oval ? 2 : 2.6)), M.oval ? 0.5 : 0.62);
  const up = (s) => line(s) + open * (M.rise ?? 0.22) * env(s), lo = (s) => line(s) - open * (1 - (M.rise ?? 0.22)) * env(s);
  return { w, my, up, lo, open, line };
}

/* ------------------------------------------------------------------ skin painting */
export class SkinPainter {
  constructor(H, F) { this.H = H; this.F = F; const S = FS.size; this.S = S; this.cv = makeCanvas(S, S); this.c = this.cv.getContext('2d'); }
  /** Texture pixel of a head-space point. */
  px(p) { return [(yawOf(p) + FS.yaw) / (2 * FS.yaw) * this.S, (1 - (pitchOf(p) - FS.lo) / (FS.hi - FS.lo)) * this.S]; }
  /** Texture pixel of a front-plane (x, y) position. */
  at(x, y) { return this.px(this.H.front(x, y).pos); }
  /** Pixels per head unit near the middle of the face. */
  get k() { return this.S / (2 * FS.yaw) / DEG / 0.42; }
  blob(x, y, rx, ry, color, a, pow = 1) {
    const [u, v] = this.at(x, y), c = this.c; c.save(); c.translate(u, v); c.scale(rx * this.k, ry * this.k);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); for (const t of [0, 0.25, 0.5, 0.75, 1]) g.addColorStop(t, rgba(color, a * Math.pow(1 - t, 1.3 * pow)));
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1, 0, 7); c.fill(); c.restore();
  }
  dot(x, y, r, color, a = 1) { const [u, v] = this.at(x, y), c = this.c; c.fillStyle = rgba(color, a); c.beginPath(); c.ellipse(u, v, r * this.k, r * this.k * 1.05, 0, 0, 7); c.fill(); }
  /** Tapered stroke through front-plane points. `soft` leaves out the crisp core, for shading that never reads as a drawn line. */
  line(pts, w, color, a, taper = true, soft = false) {
    const P = pts.map((p) => (Array.isArray(p) ? this.at(p[0], p[1]) : this.px(p))), c = this.c, n = 40, cr = (a, b, d, e, u) => 0.5 * (2 * b + (d - a) * u + (2 * a - 5 * b + 4 * d - e) * u * u + (3 * b - a - 3 * d + e) * u * u * u);
    const q = [...Array(n + 1)].map((_, i) => { const f = i / n * (P.length - 1), j = Math.min(P.length - 2, Math.floor(f)), u = f - j, p = [Math.max(0, j - 1), j, j + 1, Math.min(P.length - 1, j + 2)].map((k) => P[k]); return [cr(p[0][0], p[1][0], p[2][0], p[3][0], u), cr(p[0][1], p[1][1], p[2][1], p[3][1], u)]; });
    const nrm = q.map((_, i) => { const a = q[Math.max(0, i - 1)], b = q[Math.min(n, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
    const passes = soft ? [[2.6, 0.1], [2.1, 0.13], [1.6, 0.16], [1.1, 0.19], [0.65, 0.2]] : [[2.4, 0.16], [1.7, 0.24], [1.1, 0.4], [0.62, 0.5]];
    for (const [ww, aa] of passes) { c.fillStyle = rgba(color, a * aa); c.beginPath(); for (const side of [1, -1]) for (let k = 0; k <= n; k++) { const i = side > 0 ? k : n - k, h = side * Math.max(0.25, w * this.k * ww * 0.5 * (taper ? Math.pow(Math.sin(Math.PI * clamp(i / n, 0.004, 0.996)), 0.6) : 1)); c.lineTo(q[i][0] + nrm[i][0] * h, q[i][1] + nrm[i][1] * h); } c.closePath(); c.fill(); }
  }
  cut(points3) { const c = this.c; c.save(); c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; c.beginPath(); points3.forEach((p, i) => { const [u, v] = this.px(p); if (i) c.lineTo(u, v); else c.moveTo(u, v); }); c.closePath(); c.fill(); c.restore(); }
}

/* ------------------------------------------------------------------ eyes */
function eyeballTexture(F, color, P) {
  const S = 256, cv = makeCanvas(S, S), c = cv.getContext('2d'), R = S / 2, mann = P.mann, iris = mann ? (P.hl === 'eyes' ? P.accent : '#6b7480') : color;
  c.fillStyle = mann ? '#eef1f5' : '#fbf7f1'; c.fillRect(0, 0, S, S);
  let g = c.createRadialGradient(R, R, R * 0.35, R, R, R); g.addColorStop(0, 'rgba(190,150,140,0)'); g.addColorStop(1, mann ? 'rgba(120,130,145,.5)' : 'rgba(190,120,110,.55)'); c.fillStyle = g; c.fillRect(0, 0, S, S);
  const r = R * F.iris, dark = luma(iris) < 0.25;
  g = c.createRadialGradient(R, R + r * 0.25, r * 0.12, R, R, r); g.addColorStop(0, lighten(iris, dark ? 0.16 : 0.34)); g.addColorStop(0.6, iris); g.addColorStop(0.86, darken(iris, 0.35)); g.addColorStop(1, darken(iris, 0.72));
  c.fillStyle = g; c.beginPath(); c.arc(R, R, r, 0, 7); c.fill();
  const rn = makeRng(5); c.save(); c.beginPath(); c.arc(R, R, r * 0.93, 0, 7); c.clip(); // fibers
  for (let i = 0; i < 70; i++) { const a = rn() * 6.283, r0 = r * (0.42 + rn() * 0.12), r1 = r * (0.72 + rn() * 0.24); c.strokeStyle = rn() > 0.45 ? rgba(lighten(iris, 0.5), 0.2) : rgba(darken(iris, 0.5), 0.22); c.lineWidth = 1 + rn() * 1.6; c.beginPath(); c.moveTo(R + Math.cos(a) * r0, R + Math.sin(a) * r0); c.lineTo(R + Math.cos(a) * r1, R + Math.sin(a) * r1); c.stroke(); }
  c.restore();
  c.fillStyle = '#0c0909'; c.beginPath(); c.arc(R, R, r * (P.pupil || 0.46), 0, 7); c.fill();
  g = c.createLinearGradient(0, R - r * 1.25, 0, R + r * 0.2); g.addColorStop(0, 'rgba(20,10,20,.55)'); g.addColorStop(0.55, 'rgba(20,10,20,.16)'); g.addColorStop(1, 'rgba(20,10,20,0)'); c.fillStyle = g; c.fillRect(0, 0, S, S); // lid shadow
  c.fillStyle = 'rgba(255,255,255,.95)'; c.beginPath(); c.ellipse(R + r * 0.36, R - r * 0.4, r * 0.2, r * 0.24, 0.5, 0, 7); c.fill();
  c.fillStyle = 'rgba(255,255,255,.42)'; c.beginPath(); c.ellipse(R - r * 0.38, R + r * 0.45, r * 0.13, r * 0.1, 0.6, 0, 7); c.fill();
  return canvasTex(cv, { aniso: 8 });
}
function eyeballGeometry(r) {
  const g = new THREE.SphereGeometry(r, 36, 24), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / r * 0.5, 0.5 + p.getY(i) / r * 0.5);
  return g;
}
export function buildEyes(H, F, P, paint, grp, track) {
  const lashHex = P.mann ? '#6b7480' : P.lashHex, lashM = track(physical(lashHex, { roughness: 0.45 }));
  const rimM = track(skinMaterial(P.mann ? P.skin : mixHex(P.skin, '#8c3a30', 0.24)));
  const lidM = track(physical(P.mann ? P.skin : mixHex(P.skin, '#a8564c', 0.42), { roughness: 0.6, side: THREE.DoubleSide }));
  const ballG = track(eyeballGeometry(H.re)), cupM = track(new THREE.MeshBasicMaterial({ color: col(P.mann ? P.clayDark : darken(mixHex(P.skin, '#7a2f22', 0.4), 0.3)), side: THREE.BackSide }));
  for (const s of [1, -1]) {
    const ex = P.eyes[s > 0 ? 'L' : 'R'], O = eyeOutline(F, ex), ctr = V(s * H.ex, H.ey, H.ez), n = O.top.length - 1;
    const onSkin = (p) => { const d = H.normal(p.x, p.y, p.z); return p.addScaledVector(d, clamp(-H.d(p.x, p.y, p.z), -0.003, 0.014)); }; // the lid sphere dips under the skin near the corners
    const top3 = O.top.map(([x, y]) => onSkin(lidPoint(H, F, s, x, y))), bot3 = O.bot.map(([x, y]) => onSkin(lidPoint(H, F, s, x, y)));
    if (!O.shut) {
      paint.cut([...top3, ...bot3.slice().reverse()]);
      const ball = new THREE.Mesh(ballG, track(physical('#ffffff', { map: track(eyeballTexture(F, s > 0 ? P.eyeL : P.eyeR, P)), roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.03 })));
      ball.position.copy(ctr); ball.rotation.set(-(P.gaze[1] || 0) * DEG, ((P.gaze[0] || 0) - s * 1.5) * DEG, 0); grp.add(ball);
      { const loop = [...top3, ...bot3.slice(1, -1).reverse()], m = loop.length, ps = [], ix = []; for (const p of loop) { const d = p.clone().sub(ctr).normalize(), q = ctr.clone().addScaledVector(d, H.re * 0.985); ps.push(p.x, p.y, p.z, q.x, q.y, q.z); } for (let i = 0; i < m; i++) { const a = i * 2, b = ((i + 1) % m) * 2; ix.push(a, a + 1, b, b, a + 1, b + 1); } const inner = new THREE.Mesh(track(geoFrom(ps, ix)), lidM); grp.add(inner); }
      { const cup = new THREE.Mesh(track(new THREE.SphereGeometry(H.rl + 0.006, 24, 16)), cupM); cup.position.copy(ctr); cup.userData.noShadow = true; grp.add(cup); }
      const lo = track(sweep(bot3, (t, a) => { const r = 0.0052 * (0.55 + 0.45 * Math.sin(Math.PI * t)); return [r * Math.cos(a), r * Math.sin(a)]; }, { radial: 6, nrm: (t, i) => bot3[i].clone().sub(ctr).normalize() }));
      grp.add(new THREE.Mesh(lo, rimM));
    }
    // upper lash line: heavier toward the outer corner
    const L = P.lashes, base = (O.shut ? 0.0058 : 0.0066) * (L === 'none' ? 1 : L === 'short' ? 1.25 : 1.45) * (P.liner ? 1.25 : 1), pts = top3.map((p, i) => p.clone().addScaledVector(p.clone().sub(ctr).normalize(), 0.0012));
    const lashG = [sweep(pts, (t, a) => { const r = base * (0.42 + 0.72 * Math.pow(Math.sin(Math.PI * clamp(t * 0.86 + 0.05, 0, 1)), 0.7)); return [r * 0.8 * Math.cos(a), r * Math.sin(a)]; }, { radial: 7, nrm: (t, i) => pts[i].clone().sub(ctr).normalize() })];
    if (L !== 'none') {
      const cnt = L === 'long' ? 5 : 4, len = L === 'long' ? 0.034 : 0.02;
      for (let k = 0; k < cnt; k++) {
        const t = lerp(L === 'long' ? 0.46 : 0.6, 0.985, k / (cnt - 1)), i = Math.round(t * n), p = pts[i], q = pts[Math.min(n, i + 1)], o = p.clone().sub(ctr).normalize();
        const tan = q.clone().sub(pts[Math.max(0, i - 1)]).normalize(), up = new THREE.Vector3().crossVectors(o, tan).multiplyScalar(s > 0 ? 1 : -1); if (up.y < 0) up.negate();
        const dir = up.clone().multiplyScalar(O.shut ? -0.55 : 0.75).addScaledVector(tan, 0.2 + 0.95 * t * t).addScaledVector(o, 0.55).normalize(), ln = len * (0.55 + 0.5 * t);
        const a = p.clone(), b = p.clone().addScaledVector(dir, ln * 0.55).addScaledVector(o, ln * 0.08), c = p.clone().addScaledVector(dir, ln).addScaledVector(up, ln * (O.shut ? 0.1 : 0.3));
        lashG.push(tube(resample([a, b, c], 6), (u) => base * 0.92 * Math.pow(1 - u * 0.94, 0.85), { radial: 6 }));
      }
    }
    grp.add(new THREE.Mesh(track(mergeAll(lashG)), lashM));
    // painted: crease, makeup, tired eyes
    const cr = F.crease, sk = P.skin;
    if (cr > 0.02) paint.line(O.top.filter((_, i) => i > 1 && i < n - 1 && i % 3 === 0).map(([x, y], i, A) => { const t = i / (A.length - 1); return lidPoint(H, F, s, x * 1.03, (O.shut ? F.eye_t * 0.75 : y) + 0.0145 + 0.0045 * Math.sin(Math.PI * t) + 0.004 * F.eye_deep, 0.001); }), 0.0042, darken(mixHex(sk, '#7a2f22', 0.3), 0.34), 0.62 * cr);
    if (P.shadow) { const [x, y] = [H.ex, H.ey + F.eye_t + 0.008]; paint.blob(s * x, y, F.eye_w * 0.72, 0.042, P.mann ? P.accent : P.shadow, 0.85, 0.7); }
    if (P.liner && !O.shut) paint.line([lidPoint(H, F, s, F.eye_w * 0.36, F.eye_t * 0.7, 0.001), lidPoint(H, F, s, F.eye_w * 0.5, F.eye_t * 0.34, 0.001), lidPoint(H, F, s, F.eye_w * 0.62, F.eye_t * 0.62, 0.001)], 0.006, P.mann ? P.accent : P.liner, 1, false);
    if (F.bags > 0.03) paint.line([[s * (H.ex - F.eye_w * 0.36), H.ey - F.eye_b - 0.018], [s * H.ex, H.ey - F.eye_b - 0.034], [s * (H.ex + F.eye_w * 0.4), H.ey - F.eye_b - 0.014]], 0.004, darken(mixHex(sk, '#6a2c3a', 0.35), 0.22), 0.62 * F.bags);
  }
}

/* ------------------------------------------------------------------ brows */
/** Brow centerline and half-thickness: at(t) -> [x, y], half(t). t runs from the nose to the temple. */
export function browPath(H, F) {
  const B = F.brow, x0 = 0.06 + 0.026 * F.brow_x, len = 0.182 * (1 + 0.14 * (B.len || 0)) * (0.9 + 0.1 * F.eye_w / 0.165), y0 = H.ey + 0.104 + 0.032 * F.brow_y + 0.35 * (F.eye_t - 0.05);
  const arch = 0.024 * B.arch, pk = B.peak ?? 0.62, tilt = 0.03 * ((B.tilt || 0) + F.brow_tilt);
  return {
    at: (t) => [x0 + len * t, y0 + arch * (t < pk ? lerp(B.start ?? 0.42, 1, Math.sin(Math.PI / 2 * t / pk)) : lerp(B.end ?? 0.24, 1, Math.pow(Math.cos(Math.PI / 2 * (t - pk) / (1 - pk)), B.sharp ? 1.6 : 1))) - arch * 0.7 + tilt * (t - 0.4) - 0.012 * Math.pow(t, 3)],
    half: (t) => 0.0155 * lerp(B.th[0], B.th[1], t) * (1 + 0.42 * F.brow_th) * Math.sqrt(1 - Math.pow(1 - clamp(t / 0.1, 0.005, 1), 2)) * Math.pow(clamp((1 - t) / 0.35 + 0.12, 0, 1), 0.75),
  };
}
export function buildBrows(H, F, P, grp, track, hairMat) {
  const B = F.brow; if (!B || !B.th) return;
  const pth = browPath(H, F), geos = [], N = 22, raise = P.browRaise || [0, 0];
  for (const s of [1, -1]) {
    const lift = raise[s > 0 ? 0 : 1] || 0, sad = P.browSad || 0, fr = [], tt = (u) => 0.3 * u + 0.7 * u * u; // closer rings at the inner end
    for (let i = 0; i <= N; i++) { const t = tt(i / N), [x, y] = pth.at(t); fr.push(H.front(s * x, y + lift * 0.02 + sad * 0.02 * (0.55 - t))); }
    const rough = B.rough || 0;
    geos.push(sweep(fr.map((f) => f.pos), (u, a) => {
      const t = tt(u), j = rough ? 1 + rough * (0.5 * noise3(t * 26, s * 3, a * 0.6) - 0.2) : 1, h = pth.half(t) * j, c = Math.cos(a), sn = Math.sin(a), cap = Math.sqrt(1 - Math.pow(1 - clamp(t / 0.07, 0, 1), 2));
      return [(c > 0 ? c : c * 0.2) * (0.0085 + 0.3 * h) * cap, Math.sign(sn) * Math.pow(Math.abs(sn), 0.85) * h];
    }, { radial: 12, nrm: (t, i) => fr[i].normal }));
    if (rough > 0.5) { const R = makeRng(9 + s); for (let k = 0; k < 16; k++) { const t = 0.04 + 0.9 * R(), [x, y] = pth.at(t), f = H.front(s * x, y + lift * 0.02 + pth.half(t) * (R() - 0.2)); const d = V(s * (0.5 + 0.5 * R()), 0.5 + 0.5 * R(), 0.35).normalize(); const a = f.pos.clone().addScaledVector(f.normal, 0.006), b = a.clone().addScaledVector(d, 0.022 + 0.014 * R()); geos.push(tube([a, a.clone().lerp(b, 0.5).addScaledVector(f.normal, 0.004), b], (u) => 0.0052 * (1 - u * 0.9), { radial: 5 })); } }
  }
  if (B.uni) { const fr = []; for (let i = 0; i <= 10; i++) { const x = lerp(-0.075, 0.075, i / 10); fr.push(H.front(x, pth.at(0)[1] - 0.002)); } geos.push(sweep(fr.map((f) => f.pos), (t, a) => [Math.max(0, Math.cos(a)) * 0.009, Math.sin(a) * pth.half(0.2) * lerp(0.42, 0.95, Math.abs(t * 2 - 1))], { radial: 8, nrm: (t, i) => fr[i].normal })); }
  const g = mergeAll(geos), c = col(P.mann ? (P.hl === 'brows' ? P.accent : P.clayDark) : P.browHex), c2 = c.clone().multiplyScalar(0.72);
  colorize(g, (x, y, z, i) => (hashStripe(i) ? c : c2)); grp.add(new THREE.Mesh(track(g), hairMat));
}
const hashStripe = (i) => ((i * 7) % 5) > 0;

/* ------------------------------------------------------------------ mouth */
export function lipColor(P, F) {
  if (P.mann) return P.hl === 'mouth' ? P.accent : darken(P.skin, 0.16);
  if (P.lip) return P.lip;
  const d = luma(P.skin); return d > 0.45 ? darken(mixHex(P.skin, '#b8403f', 0.36), 0.05) : mixHex(P.skin, '#8c3d3c', 0.42);
}
export function buildMouth(H, F, P, M, paint, grp, track) {
  const m = mouthShape(H, F, M), N = 36, S = [...Array(N + 1)].map((_, i) => (i / N) * 2 - 1), prof = (s) => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(s), 2.3)), 0.62);
  const full = 1 + 0.42 * F.lips - 0.22 * F.old, stretch = 1 - 0.18 * Math.max(0, (M.w ?? 1) - 1) * 4, tU = Math.max(0.006, 0.0168 * full * stretch * (1 + 0.3 * F.lip_top)), tL = Math.max(0.007, 0.0205 * full * stretch * (1 - 0.3 * F.lip_top));
  const bow = (s) => 1 + F.bow * (0.2 * gauss(s, 0.24, 0.17) + 0.2 * gauss(s, -0.24, 0.17) - 0.22 * gauss(s, 0, 0.12));
  const lipHex = lipColor(P, F), lipM = track(physical(lipHex, { roughness: P.lip ? 0.32 : 0.42, clearcoat: P.lip ? 0.5 : 0.22, clearcoatRoughness: 0.3, sheen: 0.2, sheenColor: col(lighten(lipHex, 0.3)) }));
  const lip = (edge, sign, th) => {
    const fr = S.map((s) => { const t = th * prof(s) * (sign > 0 ? bow(s) : 1); return H.front(s * m.w, edge(s) + sign * t * 0.42, -0.002); });
    return sweep(fr.map((f) => f.pos), (t, a) => { const s = t * 2 - 1, h = Math.max(0.0012, th * prof(s) * (sign > 0 ? bow(s) : 1)), c = Math.cos(a); return [(c > 0 ? c : c * 0.4) * h * (sign > 0 ? 0.6 : 0.72), Math.sin(a) * h * 0.6]; }, { radial: 10, nrm: (t, i) => fr[i].normal });
  };
  const g = mergeAll([lip(m.up, 1, tU), lip(m.lo, -1, tL)]); grp.add(new THREE.Mesh(track(g), lipM));
  const openMouth = m.open > 0.006;
  // the line where the lips meet, carried slightly past the corners
  const lineM = track(physical(P.mann ? P.clayDark : darken(mixHex(lipHex, '#4a1518', 0.55), 0.25), { roughness: 0.6 }));
  if (!openMouth) { const pts = resample([...Array(17)].map((_, i) => { const s = lerp(-1.06, 1.06, i / 16), h = 0.0035 + 0.2 * tU * prof(clamp(s, -1, 1)); return H.front(s * m.w, m.line(s), h).pos; }), 34); grp.add(new THREE.Mesh(track(tube(pts, (t) => 0.0031 * (0.45 + 0.55 * Math.pow(Math.sin(Math.PI * t), 0.5)), { radial: 6 })), lineM)); }
  const dimple = darken(mixHex(P.skin, '#7a2f22', 0.35), 0.3);
  for (const s of [-1, 1]) paint.blob(s * (m.w + 0.006), m.line(s) + 0.001, 0.016, 0.018, dimple, 0.3);
  if (F.dimples > 0.02) for (const s of [-1, 1]) paint.line([[s * (m.w + 0.03), m.my + 0.034], [s * (m.w + 0.041), m.my + 0.012], [s * (m.w + 0.035), m.my - 0.012]], 0.005, dimple, 0.75 * F.dimples);
  paint.blob(0, m.lo(0) - tL - 0.016, 0.05, 0.016, dimple, 0.16);
  if (M.tongue) { const f = H.front(0, m.lo(0) - 0.016), tg = ellipsoidGeo(m.w * 0.42, 0.04, 0.013, 24, 16); const me = new THREE.Mesh(track(tg), track(physical(P.mann ? P.clayDark : '#dc6873', { roughness: 0.38, clearcoat: 0.45 }))); me.position.copy(f.pos).addScaledVector(f.normal, 0.016); me.position.y -= 0.012; orient(me, f.normal.clone().add(V(0, 0.2, 0))); grp.add(me); const gr = tube(resample([V(0, 0.024, 0.0125), V(0, 0.0, 0.0148), V(0, -0.02, 0.0125)], 8), 0.0024, { radial: 6 }), gm = new THREE.Mesh(track(gr), track(physical(P.mann ? '#6b7480' : '#b5434f', { roughness: 0.6 }))); me.add(gm); }
  if (!openMouth) return m;
  // open: cut the skin, then cavity, teeth and tongue
  const e = 0.32; paint.cut([...S.map((s) => H.front(s * m.w * 0.96, m.up(s * 0.97) + tU * e * prof(s)).pos), ...S.slice().reverse().map((s) => H.front(s * m.w * 0.96, m.lo(s) - tL * e * prof(s)).pos)]);
  const mid = (m.up(0) + m.lo(0)) / 2, zf = H.front(0, mid).pos.z, ring = [...S.map((s) => H.front(s * m.w, m.up(s) + tU * 0.5 * prof(s) + 0.002)), ...S.slice(1, -1).reverse().map((s) => H.front(s * m.w, m.lo(s) - tL * 0.5 * prof(s) - 0.002))], cp = [], ci = [], nR = ring.length, deep = [[1, 0.004], [1.02, 0.03], [0.9, 0.075], [0.55, 0.105], [0.02, 0.115]];
  for (const [k, d] of deep) for (const f of ring) { const p = f.pos.clone().addScaledVector(f.normal, -Math.min(d, 0.03)); cp.push(p.x * k, mid + (p.y - mid) * k, p.z - Math.max(0, d - 0.03)); }
  for (let j = 0; j < deep.length - 1; j++) for (let i = 0; i < nR; i++) { const a = j * nR + i, b = j * nR + (i + 1) % nR; ci.push(a, a + nR, b, b, a + nR, b + nR); }
  const cav = geoFrom(cp, ci);
  grp.add(new THREE.Mesh(track(cav), track(new THREE.MeshStandardMaterial({ color: col(P.mann ? '#3c434d' : '#4a1217'), roughness: 0.8, side: THREE.DoubleSide }))));
  if (P.teeth !== 'hidden' && M.teeth !== 0) {
    const fill = M.teeth === 2, arc = (top, hgt, mat) => {
      const pts = [...Array(25)].map((_, i) => { const s = lerp(-0.84, 0.84, i / 24), f = H.front(s * m.w, mid).pos; return V(s * m.w * 0.96, 0, f.z - 0.018 - 0.03 * s * s); });
      const pos = [], uv = [], idx = []; pts.forEach((p, i) => { const s = lerp(-0.84, 0.84, i / 24), y0 = top ? m.up(s) + 0.005 : m.lo(s) - 0.004, h = top ? hgt(s) : -hgt(s); for (let k = 0; k <= 4; k++) { const v = k / 4; pos.push(p.x, y0 - h * v, p.z + 0.004 * Math.sin(Math.PI * Math.min(1, v * 1.15)) - (v > 0.9 ? 0.004 : 0)); uv.push(i / 24, top ? 1 - v : v); } });
      for (let i = 0; i < 24; i++) for (let k = 0; k < 4; k++) { const a = i * 5 + k, b = a + 1, c = a + 5, d = c + 1; idx.push(a, b, d, a, d, c); }
      const tg = geoFrom(pos, idx, uv); grp.add(new THREE.Mesh(track(tg), mat));
    };
    const tm = track(physical('#ffffff', { map: track(teethTexture(P)), alphaTest: 0.4, roughness: 0.22, clearcoat: 0.7, clearcoatRoughness: 0.12, side: THREE.DoubleSide }));
    arc(true, (s) => (fill ? m.up(s) - m.lo(s) + 0.012 : Math.min(0.03, (m.up(s) - m.lo(s)) * 0.55 + 0.006)), tm);
    if (!fill && m.open > 0.075) arc(false, (s) => Math.min(0.016, (m.up(s) - m.lo(s)) * 0.2 + 0.004), tm);
    if (!fill || m.open > 0.05) { const ty = m.lo(0) + 0.006, tg = ellipsoidGeo(m.w * 0.6, 0.016 + m.open * 0.16, 0.036, 22, 14); tg.translate(0, ty, H.front(0, m.lo(0) - 0.004).pos.z - 0.05); grp.add(new THREE.Mesh(track(tg), track(physical(P.mann ? P.clayDark : '#d4606b', { roughness: 0.4, clearcoat: 0.4 })))); }
  }
  return m;
}
function teethTexture(P) {
  const W = 256, H = 64, cv = makeCanvas(W, H), c = cv.getContext('2d'); c.fillStyle = P.mann ? '#f2f4f7' : '#fffdf7'; c.fillRect(0, 0, W, H);
  const xs = [0.04, 0.15, 0.27, 0.385, 0.5, 0.615, 0.73, 0.85, 0.96].map((v) => v * W), k = P.teeth;
  c.strokeStyle = 'rgba(120,90,80,.34)'; c.lineWidth = 1.6; for (const x of xs) { c.beginPath(); c.moveTo(x, H * 0.08); c.lineTo(x, H); c.stroke(); }
  const clear = (x, w) => { c.save(); c.globalCompositeOperation = 'destination-out'; c.fillRect(x, 0, w, H); c.restore(); };
  if (k === 'gap') clear(W * 0.5 - 5, 10);
  if (k === 'missing') clear(xs[4] + 1, xs[5] - xs[4] - 2);
  if (k === 'gold') { c.fillStyle = '#dcae45'; c.fillRect(xs[2] + 1, 0, xs[3] - xs[2] - 2, H); }
  if (k === 'braces') { c.fillStyle = '#8f99a5'; c.fillRect(0, H * 0.46, W, 4); for (let i = 0; i < xs.length - 1; i++) { c.fillStyle = '#c3cad2'; c.fillRect((xs[i] + xs[i + 1]) / 2 - 6, H * 0.36, 12, 16); } }
  return canvasTex(cv, { alpha: true });
}

/* ------------------------------------------------------------------ ears */
/** One ear as a dished disk. Local axes: x = toward the back of the head, y = up, z = out from the head. */
function earGeometry(F) {
  const nr = 12, nt = 44, pos = [], idx = [], E = F.ear, a = 0.056 * F.ear_s * (E.w || 1), b = 0.098 * F.ear_s * (E.h || 1), lobe = E.lobe ?? 1, tip = E.tip || 0;
  const outline = (t) => { const c = Math.cos(t), s = Math.sin(t); let x = a * c * (1 + 0.24 * s) + a * 0.12 * s, y = b * s * (s > 0 ? 1 : 0.94 + 0.08 * lobe); if (tip) y += tip * b * 0.62 * gauss(t, 1.35, 0.3); if (s < 0) x *= lerp(1, 0.72 + 0.1 * lobe, -s); return [x, y]; };
  const prof = (r, t) => {
    const s = Math.sin(t), c = Math.cos(t), rim = smooth(-2.6, -1.2, t > Math.PI ? t - 2 * Math.PI : t) * 1, helix = gauss(r, 0.87, 0.115) * 0.021 * (s > -0.55 ? 1 : smooth(-1, -0.55, s) * 0.6 + 0.2);
    const anti = gauss(r, 0.56, 0.12) * 0.0125 * smooth(-0.55, 0.1, c + 0.35) * smooth(-0.95, -0.4, s), concha = -0.024 * gauss(r, 0.12, 0.34), lobeB = 0.01 * smooth(-0.5, -0.95, s) * smooth(0.25, 0.7, r) * (1 - smooth(0.85, 1, r));
    return 0.012 + helix * rim + anti + concha + lobeB - 0.012 * smooth(0.93, 1, r);
  };
  pos.push(-a * 0.12, -b * 0.08, prof(0, 0));
  for (let i = 1; i <= nr; i++) for (let j = 0; j < nt; j++) { const r = i / nr, t = (j / nt) * Math.PI * 2 - Math.PI * 0.5, [x, y] = outline(t); pos.push(x * r - a * 0.12 * (1 - r), y * r - b * 0.08 * (1 - r), prof(r, t)); }
  for (let i = 1; i <= 4; i++) for (let j = 0; j < nt; j++) { const u = i / 4, r = 1 + 0.03 * Math.sin(u * Math.PI) - 0.55 * u * u, t = (j / nt) * Math.PI * 2 - Math.PI * 0.5, [x, y] = outline(t); pos.push(x * r, y * r, 0.004 - 0.034 * u); }
  const id = (i, j) => 1 + (i - 1) * nt + (j % nt), R = nr + 4;
  for (let j = 0; j < nt; j++) idx.push(0, id(1, j), id(1, j + 1));
  for (let i = 1; i < R; i++) for (let j = 0; j < nt; j++) idx.push(id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j), id(i + 1, j + 1), id(i, j + 1));
  return geoFrom(pos, idx);
}
/** Returns anchors { [s]: { lobe, top, back, out } } for earrings, hearing aids and glasses. */
export function buildEars(H, F, P, grp, track, hidden) {
  const g = track(earGeometry(F)), hex = P.mann ? (P.hl === 'ears' ? P.accent : P.skin) : mixHex(P.skin, luma(P.skin) > 0.45 ? '#d9584a' : '#7a2c20', 0.1), mat = track(skinMaterial(hex)), A = {}, y0 = -0.045 + 0.02 * F.ear_y;
  // shade the bowl of the ear
  if (!g.attributes.color) { const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const k = lerp(0.66, 1.0, smooth(-0.014, 0.02, p.getZ(i))); c[i * 3] = lerp(k, 1, 0.12); c[i * 3 + 1] = k; c[i * 3 + 2] = k; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
  mat.vertexColors = true;
  // build the left ear, then mirror it across the middle of the head for the right one
  const f = H.frame(92, Math.atan2(y0, 0.4) / DEG), out = (31 + 26 * F.ear_out + (F.ear.out || 0)) * DEG, e = F.ear_s, z = V(Math.cos(out), 0, Math.sin(out)), pivot = new THREE.Group(), m = new THREE.Mesh(g, mat);
  pivot.position.copy(f.pos).add(V(-0.006, 0, 0.012)); pivot.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(Math.sin(out), 0, -Math.cos(out)), V(0, 1, 0), z)); pivot.rotateZ(-0.1); m.position.x = 0.036 * e; pivot.add(m);
  if (!hidden) { const right = new THREE.Group(); right.scale.x = -1; right.add(pivot.clone()); grp.add(pivot, right); }
  const w = (px, py, pz) => V(px, py, pz).applyQuaternion(pivot.quaternion).add(pivot.position), at = { lobe: w(0.026 * e, -0.08 * e, 0.012), top: w(0.02 * e, 0.09 * e, -0.004), back: w(0.084 * e, 0, -0.012), hinge: w(0, 0.055 * e, 0.012), out: z };
  const flip = (p) => V(-p.x, p.y, p.z); A[1] = { ...at, s: e }; A[-1] = { lobe: flip(at.lobe), top: flip(at.top), back: flip(at.back), hinge: flip(at.hinge), out: flip(at.out), s: e };
  return A;
}

/* ------------------------------------------------------------------ painted skin detail */
/** Where beard hair can grow, 0..1, by yaw and pitch. */
const BEARD_TOP = curve([[0, -27], [14, -26], [26, -27], [40, -24], [56, -15], [70, -6], [80, 1], [92, 6]]);
export const beardTop = (yaw) => BEARD_TOP(Math.abs(yaw));
export function beardMask(yaw, pitch, soft = 3) { const y = Math.abs(yaw); return smooth(BEARD_TOP(y) + soft * 0.5, BEARD_TOP(y) - soft * 0.5, pitch) * smooth(96, 88, y); }
export function paintSkin(H, F, P, paint) {
  const c = paint.c, S = paint.S, sk = P.skin, light = luma(sk) > 0.45, warm = light ? mixHex(sk, '#e2442f', 0.55) : mixHex(sk, '#a3301c', 0.5), dark = (t) => darken(mixHex(sk, light ? '#8a3a26' : '#3a1208', 0.35), t);
  const pc = (part, real) => (P.mann ? (P.hl === part ? P.accent : P.clayDark) : real);
  c.fillStyle = sk; c.fillRect(0, 0, S, S);
  if (!P.mann) {
    for (const s of [-1, 1]) { paint.blob(s * (H.kx + 0.012), H.ky - 0.004, 0.115, 0.08, warm, light ? 0.24 : 0.16); }
    paint.blob(0, H.ny + 0.004, H.ax + 0.04, 0.05, warm, light ? 0.34 : 0.22); paint.blob(0, H.cy + 0.01, 0.08, 0.05, warm, 0.14); paint.blob(0, 0.25, 0.3, 0.16, lighten(sk, 0.5), 0.12);
  }
  if (P.mann && P.hl === 'nose') { paint.blob(0, H.ny + 0.006, H.ax + H.ar + 0.02, H.tipR + 0.03, P.accent, 1, 0.8); paint.blob(0, H.ny + 0.075, H.tipR * 0.72 + 0.016, 0.1, P.accent, 1, 0.7); }
  if (P.blush !== 'none') for (const s of [-1, 1]) paint.blob(s * (H.kx + 0.012), H.ky + 0.008, 0.125, 0.085, pc('paint', light ? '#ee5a5a' : '#c2352f'), P.mann ? 0.9 : P.blush === 'rosy' ? 0.52 : 0.26, P.mann ? 0.8 : 0.35);
  if (P.vitiligo) { const R = makeRng(4), pale = pc('paint', mixHex(sk, '#f7dccb', 0.72)); for (const [x, y, n, r] of [[-H.ex - 0.02, H.ey + 0.05, 9, 0.05], [0.055, H.my - 0.01, 9, 0.045], [0.2, 0.2, 6, 0.045], [-0.2, -0.24, 6, 0.04]]) for (let i = 0; i < n; i++) paint.dot(x + (R() - 0.5) * r * 1.9, y + (R() - 0.5) * r * 1.6, 0.012 + R() * 0.02, pale, 1); }
  if (P.birthmark) paint.blob(P.birthmark * 0.2, -0.06, 0.055, 0.075, pc('paint', light ? '#a3364a' : darken(sk, 0.45)), 0.8, 0.55);
  // freckles: denser over the nose and cheeks
  const n = { none: 0, light: 30, medium: 58, lots: 116 }[P.freckles] || 0, R = makeRng(17), spots = [];
  for (let i = 0, tries = 0; i < n && tries < n * 30; tries++) {
    const q = R(), s = i % 2 ? 1 : -1, x = i % 5 === 0 ? (R() - 0.5) * 0.09 : s * lerp(0.05, 0.27, Math.pow(q, 0.85)), y = lerp(H.ny + 0.06, Math.min(H.ky + 0.045, H.ey - F.eye_b - 0.042), smooth(0, 0.14, Math.abs(x))) + (R() + R() - 1) * (n > 100 ? 0.085 : 0.06);
    if (Math.hypot((Math.abs(x) - H.ex) / (F.eye_w * 0.56), (y - H.ey) / (F.eye_b + 0.016)) < 1 || spots.some((p) => Math.hypot(p[0] - x, p[1] - y) < (n > 100 ? 0.013 : 0.019))) continue;
    spots.push([x, y]); i++; const r = (0.0036 + R() * 0.0034) * (P.mann ? 1.9 : 1), hx = pc('paint', light ? mixHex(sk, '#9c5428', 0.62) : dark(0.34)), al = P.mann ? 1 : 0.42 + 0.3 * R(); if (P.mann) paint.dot(x, y, r, hx, al); else paint.blob(x, y, r * 1.55, r * 1.4, hx, al, 0.5);
  }
  if (P.agespots) for (let i = 0; i < 12; i++) { const s = R() > 0.5 ? 1 : -1; paint.dot(s * (0.16 + 0.14 * R()), i % 3 ? 0.16 + 0.16 * R() : -0.1 + 0.05 * R(), (0.006 + 0.008 * R()) * (P.mann ? 1.5 : 1), pc('paint', dark(0.24)), P.mann ? 1 : 0.38); }
  // soft shading that gives the nose its form from the front: under the tip, around the wings, beside the bridge, a light on the tip
  if (!P.mann) {
    const sh = dark(light ? 0.16 : 0.3), hiC = lighten(sk, light ? 0.55 : 0.34), wx = H.ax + H.ar;
    paint.blob(0, H.ny - H.tipR - 0.004, wx + 0.016, 0.026, sh, 0.5, 0.8); paint.blob(0, H.ny + 0.008, H.tipR * 0.75, H.tipR * 0.6, hiC, light ? 0.3 : 0.22);
    for (const s of [-1, 1]) { paint.line([[s * (wx - 0.004), H.ny + 0.022], [s * (wx + 0.009), H.ny - 0.004], [s * (wx - 0.006), H.ny - 0.03]], 0.0125, sh, (light ? 0.44 : 0.58) * (1 - 0.6 * F.kid) * (1 - 0.75 * clamp(F.nose_size + F.nose_out + 0.6 * F.nose_l, 0, 1)) * (1 - 0.6 * clamp(-F.nose_out, 0, 1)), true, true); paint.blob(s * (H.brR + 0.024), (H.nTop + H.ny) / 2 + 0.01, 0.026, 0.075, sh, 0.16); paint.blob(s * (H.ex - F.eye_w * 0.52), H.ey + 0.032, 0.036, 0.042, sh, 0.2); }
    paint.blob(0, (H.ny - H.tipR + H.my) / 2, 0.014, 0.024, sh, 0.16);
  }
  // nostrils
  { const r = H.ar * 0.42, up = Math.max(0, F.nose_up); for (const s of [-1, 1]) { const p = H.front(s * H.ax * 0.56, H.ny - H.tipR * (0.72 - 0.22 * up)).pos; const [u, v] = paint.px(p); c.save(); c.translate(u, v); c.rotate(s * 0.35); c.scale(r * 1.25 * paint.k, r * (0.6 + 0.16 * up) * paint.k); const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); const nc = pc('nose', dark(0.55)); g.addColorStop(0, rgba(nc, 0.86)); g.addColorStop(0.5, rgba(nc, 0.62)); g.addColorStop(1, rgba(nc, 0)); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1, 0, 7); c.fill(); c.restore(); } }
  // lines that come with age or a strong expression
  const w = F.old * F.lines, wc = dark(0.42), W = (pts, wd, a) => paint.line(pts, wd, pc('head', wc), a);
  if (w > 0.03) {
    for (const [k, l] of [[0, 1], [1, 0.9], [2, 0.7]]) W([[-0.17 * l, 0.17 + k * 0.045], [-0.08, 0.182 + k * 0.045], [0, 0.176 + k * 0.045], [0.08, 0.182 + k * 0.045], [0.17 * l, 0.17 + k * 0.045]], 0.0042, 0.62 * w);
    for (const s of [-1, 1]) { const ox = s * (H.ex + F.eye_w * 0.56); for (const a of [-26, 2, 28]) W([[ox + s * 0.008, H.ey + 0.004 + 0.1 * Math.sin(a * DEG) * 0.12], [ox + s * 0.03 * Math.cos(a * DEG), H.ey + 0.004 + 0.032 * Math.sin(a * DEG)], [ox + s * 0.05 * Math.cos(a * DEG), H.ey + 0.004 + 0.056 * Math.sin(a * DEG)]], 0.0036, 0.55 * w); W([[s * 0.016, H.ey + 0.075], [s * 0.02, H.ey + 0.105], [s * 0.017, H.ey + 0.13]], 0.004, 0.42 * w); }
  }
  const mw = P.mouthW || 0.092, grin = Math.min(1, (F.folds || 0) + 0.3 * Math.max(0, F.cheek_lift)) * (1 - 0.75 * F.kid), sh = dark(light ? 0.14 : 0.26);
  for (const s of [-1, 1]) {
    const fold = [[s * (H.ax + H.ar + 0.012), H.ny - 0.004], [s * (H.ax + H.ar + 0.034), H.ny - 0.046], [s * (mw + 0.022), H.my + 0.034 + 0.01 * F.cheek_lift], [s * (mw + 0.03), H.my + 0.002 - 0.03 * w]];
    if (grin > 0.04 && !P.mann) paint.line(fold.slice(1), 0.021, sh, 0.42 * grin, true, true); if (w > 0.05) W(fold, 0.0054, 0.52 * Math.min(1.1, w));
  }
  if (H.cleft > 0) paint.line([[0, H.cy + 0.03], [0, H.cy - 0.02]], 0.006, wc, 0.5);
  if (P.mole) { const at = { 'cheek-l': [0.185, -0.17], 'cheek-r': [-0.185, -0.17], 'lip-l': [0.092, H.my + 0.044], 'lip-r': [-0.092, H.my + 0.044], 'chin': [0.045, H.cy + 0.022], 'brow-r': [-0.1, 0.13], 'nose-l': [0.062, H.ny + 0.03] }[P.mole]; if (at) paint.dot(at[0], at[1], P.mann ? 0.024 : 0.0085, pc('paint', dark(0.66)), P.mann ? 1 : 0.95); }
  if (P.scar) { const [x, y] = P.scar === 'brow' ? [H.ex + 0.03, H.ey + 0.1] : [0.2, -0.16], a = P.scar === 'brow' ? 1.15 : 0.5; paint.line([[x - 0.035 * Math.cos(a), y - 0.035 * Math.sin(a)], [x, y + 0.003], [x + 0.035 * Math.cos(a), y + 0.035 * Math.sin(a)]], 0.006, pc('paint', light ? lighten(mixHex(sk, '#d98a80', 0.4), 0.25) : lighten(sk, 0.28)), 1); }
  // stubble: fine dots in the beard area
  if (P.stubble > 0) { const R2 = makeRng(23), hx = pc('facialHair', P.fhHex), N = Math.round(6800 * P.stubble); c.fillStyle = rgba(hx, P.mann ? 0.6 : 0.46);
    const zone = lipZone(H, mw), nx = yawOf(H.front(H.ax + H.ar, H.ny).pos) * 1.15, np = pitchOf(H.front(0, H.ny - H.tipR * 0.9).pos), jaw = (yaw, pitch, soft) => (Math.abs(yaw) < nx && pitch > np ? 0 : Math.max(beardMask(yaw, pitch, soft), zone(yaw, pitch)));
    for (let i = 0; i < N; i++) { const yaw = (R2() * 2 - 1) * FS.yaw, pitch = FS.lo + R2() * 78; if (R2() > jaw(yaw, pitch, 9) ** 1.6) continue; const u = (yaw + FS.yaw) / (2 * FS.yaw) * S, v = (1 - (pitch - FS.lo) / (FS.hi - FS.lo)) * S; c.beginPath(); c.arc(u, v, 1.1 + R2() * 0.7, 0, 7); c.fill(); }
    if (!P.mann || P.hl === 'facialHair') { c.save(); c.globalAlpha = (P.mann ? 0.75 : 0.3) * P.stubble; const img = shadowMask(hx, S, jaw); c.drawImage(img, 0, 0); c.restore(); } }
}
/** Where a mustache shadow grows, 0..1, by yaw and pitch: between this nose and this mouth, fading out past the corners. */
function lipZone(H, mw) {
  const top = pitchOf(H.front(0, H.ny - H.tipR * 0.9).pos), bot = pitchOf(H.front(0, H.my + 0.004).pos), side = yawOf(H.front(mw + 0.012, H.my + 0.01).pos);
  return (yaw, pitch) => { const y = Math.abs(yaw) / side; return smooth(1.35, 0.7, y) * smooth(top + 2.5, top - 2.5 - 4 * y * y, pitch) * smooth(bot - 5, bot - 1, pitch); };
}
function shadowMask(hex, S, mask) { // soft five-o'clock shadow
  const s = 128, cv = makeCanvas(s, s), c = cv.getContext('2d'), im = c.createImageData(s, s), r = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const yaw = ((x + 0.5) / s * 2 - 1) * FS.yaw, pitch = FS.hi - (y + 0.5) / s * (FS.hi - FS.lo), k = (y * s + x) * 4; im.data[k] = r[0]; im.data[k + 1] = r[1]; im.data[k + 2] = r[2]; im.data[k + 3] = 255 * mask(yaw, pitch, 12); }
  c.putImageData(im, 0, 0); const o = makeCanvas(S, S), oc = o.getContext('2d'); oc.imageSmoothingQuality = 'high'; oc.drawImage(cv, 0, 0, S, S); return o;
}
