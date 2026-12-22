/*
 * stage.js — lights, studio reflections, lane base, camera framing and backdrops.
 */
import * as THREE from './vendor/three.js';
import { DEG, clamp, lerp, makeRng, mixHex, makeCanvas, canvasTex } from './sculpt.js';

/** A small photo studio made of glowing panels; gives eyes, hair and vinyl their soft reflections. */
export function studioScene() {
  const s = new THREE.Scene(), panel = (hex, k, w, h, p) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(0, 0, 0); s.add(m); };
  const cv = makeCanvas(4, 128), c = cv.getContext('2d'), g = c.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, '#dfe6ee'); g.addColorStop(0.45, '#c9ced6'); g.addColorStop(0.62, '#a08d78'); g.addColorStop(1, '#6b5540'); c.fillStyle = g; c.fillRect(0, 0, 4, 128);
  s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), new THREE.MeshBasicMaterial({ map: canvasTex(cv), side: THREE.BackSide })));
  panel('#fff6ea', 7, 7, 7, [5, 9, 8]); panel('#e8f1ff', 3.2, 4, 8, [-10, 4, 5]); panel('#ffffff', 4.5, 9, 3, [0, 13, -3]); panel('#ffe2c0', 2.4, 3, 7, [10, 3, -5]); panel('#f1f6f8', 1.5, 3, 7, [-9, 3, -7]);
  return s;
}
export function addLights(scene, shadows) {
  scene.add(new THREE.HemisphereLight(0xfdf6ee, 0xb59a80, 0.55));
  const key = new THREE.DirectionalLight(0xfff4e6, 2.15); key.position.set(2.1, 4.9, 4.3); scene.add(key);
  if (shadows) {
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.bias = -0.0008; key.shadow.normalBias = 0.02; key.shadow.intensity = 0.72;
    const c = key.shadow.camera; c.left = -1.5; c.right = 1.5; c.top = 2.2; c.bottom = -2.2; c.near = 1; c.far = 13;
  }
  const fill = new THREE.DirectionalLight(0xdbe7ff, 0.42); fill.position.set(-4, 1.8, 3.2); scene.add(fill);
  const front = new THREE.DirectionalLight(0xfff1e6, 0.32); front.position.set(0.6, -0.6, 5); scene.add(front); // lifts the chin and the underside of the nose
  const rim = new THREE.DirectionalLight(0xffe3c4, 0.95); rim.position.set(-2.8, 3.4, -4); scene.add(rim);
  const rim2 = new THREE.DirectionalLight(0xe6f2f4, 0.6); rim2.position.set(3.2, 2.6, -3.6); scene.add(rim2);
  return { key };
}
function laneTexture() {
  const S = 512, cv = makeCanvas(S, S), c = cv.getContext('2d'), R = makeRng(9);
  for (let i = 0; i < 18; i++) { const x = i * S / 18; c.fillStyle = mixHex('#e6bd80', '#d3a05a', R()); c.fillRect(x, 0, S / 18 + 1, S); c.fillStyle = 'rgba(110,60,18,.2)'; c.fillRect(x, 0, 1.6, S); }
  for (let i = 0; i < 420; i++) { c.fillStyle = `rgba(130,78,30,${0.04 + R() * 0.07})`; c.fillRect(R() * S, R() * S, 1, 12 + R() * 60); }
  c.fillStyle = '#7d3f16'; for (const [x, y] of [[156, 356], [206, 336], [256, 316], [306, 336], [356, 356]]) { c.beginPath(); c.moveTo(x, y); c.lineTo(x - 9, y + 26); c.lineTo(x + 9, y + 26); c.closePath(); c.fill(); }
  return canvasTex(cv, { aniso: 8 });
}
function shadowTexture() {
  const cv = makeCanvas(256, 256), c = cv.getContext('2d'), g = c.createRadialGradient(128, 128, 8, 128, 128, 128);
  g.addColorStop(0, 'rgba(48,24,6,.62)'); g.addColorStop(0.5, 'rgba(48,24,6,.22)'); g.addColorStop(1, 'rgba(48,24,6,0)'); c.fillStyle = g; c.fillRect(0, 0, 256, 256); return canvasTex(cv, { alpha: true });
}
export function drawBackdrop(c, b, w, h) {
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, b.stops[0]); g.addColorStop(1, b.stops[1]); c.fillStyle = g; c.fillRect(0, 0, w, h);
  const R = makeRng(4);
  if (b.boards) for (let i = -24; i <= 24; i++) { c.fillStyle = `rgba(120,64,16,${0.07 + R() * 0.05})`; c.beginPath(); c.moveTo(w / 2 + i * w * 0.012, h * 0.16); c.lineTo(w / 2 + i * w * 0.075, h); c.lineTo(w / 2 + i * w * 0.075 + w * 0.004, h); c.lineTo(w / 2 + i * w * 0.012 + 1, h * 0.16); c.fill(); }
  if (b.stars) for (let i = 0; i < 130; i++) { c.fillStyle = `rgba(255,255,255,${0.25 + R() * 0.6})`; const s = 1 + R() * 1.6; c.fillRect(R() * w, R() * h * 0.75, s * w / 700, s * w / 700); }
  if (b.pins) for (let row = 0; row < 4; row++) for (let i = 0; i <= row; i++) { const s = w / 1024 * (1.15 - row * 0.08), x = w / 2 + (i - row / 2) * w * 0.1, y = h * 0.36 - row * h * 0.045; c.fillStyle = 'rgba(255,255,255,.1)'; c.beginPath(); c.ellipse(x, y, 22 * s, 34 * s, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(x, y - 46 * s, 12 * s, 15 * s, 0, 0, 7); c.fill(); c.fillRect(x - 8 * s, y - 40 * s, 16 * s, 20 * s); }
  if (b.rays) for (let i = 0; i < 18; i++) { c.save(); c.translate(w / 2, h * 0.52); c.rotate(i / 18 * Math.PI * 2); c.fillStyle = 'rgba(255,255,255,.09)'; c.beginPath(); c.moveTo(0, 0); c.lineTo(w, -w * 0.09); c.lineTo(w, w * 0.09); c.fill(); c.restore(); }
  const v = c.createRadialGradient(w / 2, h * 0.45, w * 0.25, w / 2, h / 2, w * 0.8); v.addColorStop(0, 'rgba(255,255,255,.12)'); v.addColorStop(1, 'rgba(0,0,0,.2)'); c.fillStyle = v; c.fillRect(0, 0, w, h);
}

let _env = null; // studio reflections are the same for every stage of one renderer; keyed below
export class Stage {
  /** opts: { pixelRatio, preserve, base (lane base), shadows } */
  constructor(canvas, { pixelRatio, preserve = false, base = true, shadows = true, context } = {}) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true, alpha: true, preserveDrawingBuffer: preserve });
    this.renderer.setPixelRatio(Math.min(2, pixelRatio || (typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1));
    this.renderer.toneMapping = THREE.NeutralToneMapping; this.renderer.toneMappingExposure = 0.92; this.renderer.setClearColor(0x000000, 0);
    if (shadows) { this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap; this.renderer.shadowMap.autoUpdate = false; }
    this.scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(this.renderer); this.scene.environment = pm.fromScene(studioScene(), 0.05).texture; pm.dispose(); this.scene.environmentIntensity = 0.5;
    this.lights = addLights(this.scene, shadows);
    this.camera = new THREE.PerspectiveCamera(20, 1, 0.1, 80); this.turn = new THREE.Group(); this.scene.add(this.turn); this.zoom = 1; this.mode = 'full';
    this.base = new THREE.Group(); this.turn.add(this.base);
    if (base) {
      const puck = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.745, 0.1, 80), [new THREE.MeshStandardMaterial({ color: '#8a5426', roughness: 0.5 }), new THREE.MeshPhysicalMaterial({ map: laneTexture(), roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.12 }), new THREE.MeshStandardMaterial({ color: '#5c3519' })]);
      puck.position.y = -0.05; puck.receiveShadow = true; this.base.add(puck);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.732, 0.014, 10, 96), new THREE.MeshPhysicalMaterial({ color: '#ff7a2f', roughness: 0.35, clearcoat: 0.6 })); ring.rotation.x = Math.PI / 2; ring.position.y = -0.012; this.base.add(ring);
    }
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.1), new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false })); sh.rotation.x = -Math.PI / 2; sh.position.set(0, 0.004, 0.02); this.base.add(sh);
  }
  setSize(w, h) { this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.frame(this.mode); }
  setAvatar(g) {
    if (this.avatar) { this.turn.remove(this.avatar); this.avatar.userData.dispose?.(); }
    this.avatar = g; if (g) { this.turn.add(g); this.base.visible = !g.userData.headOnly; } this.dirty(); this.frame(this.mode);
  }
  dirty() { this.renderer.shadowMap.needsUpdate = true; }
  setBackdrop(b, w = 1024, h = 1024) { if (this.scene.background?.isTexture) this.scene.background.dispose(); if (!b?.stops) { this.scene.background = null; return; } const cv = makeCanvas(w, h); drawBackdrop(cv.getContext('2d'), b, w, h); this.scene.background = canvasTex(cv); }
  setTurn(rad) { this.turn.rotation.y = rad; this.dirty(); }
  /** Point the camera at a named framing. The creator only calls this from a button press, never on its own. */
  frame(mode = this.mode) {
    this.mode = mode; const a = this.avatar?.userData.anchors || { top: 3, headY: 2.45, chestY: 1.5 };
    const room = this.room || 0, tall = (k) => (this.avatar?.userData.headOnly ? 0 : Math.max(0, a.top - a.headY - k)), [y, h] = { // tall = extra room for big hair and hats
      full: [a.top * 0.49 + room / 2, a.top * 1.1 + room], bust: [a.headY - 0.26 + tall(0.6) / 2, 1.72 + tall(0.6)], head: [a.headY + 0.03 + tall(0.68) / 2, 1.3 + tall(0.68)], hair: [a.headY - 0.02, 1.46], face: [a.headY - 0.08, 0.92], eyes: [a.headY + 0.02, 0.7], side: [a.headY, 1.15], ear: [a.headY - 0.03, 0.6], hat: [a.headY + 0.14, 1.62],
      torso: [a.chestY, 1.5], legs: [0.62, 1.5], feet: [0.16, 0.8], hands: [a.chestY - 0.42, 1.05] }[mode] || [a.top * 0.49, a.top * 1.1];
    const near = !this.avatar?.userData.headOnly && ['bust', 'head', 'hair', 'face', 'eyes', 'ear', 'hat'].includes(mode), r = this.turn.rotation.y, cx = near ? (a.headX || 0) * Math.cos(r) + (a.headZ || 0) * Math.sin(r) : 0; // close views follow a leaning head
    const t = Math.tan(this.camera.fov * DEG / 2), asp = this.camera.aspect || 1, dist = Math.max(h / 2 / t, h * 0.8 / 2 / (t * asp)) / this.zoom;
    this.camera.position.set(cx, y + dist * 0.05, dist); this.camera.lookAt(cx, y, 0); this.camera.updateProjectionMatrix();
  }
  render() { this.renderer.render(this.scene, this.camera); }
  dispose() { this.avatar?.userData.dispose?.(); this.scene.environment?.dispose(); this.renderer.dispose(); }
}
