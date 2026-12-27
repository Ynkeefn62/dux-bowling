/*
 * Dux bowler avatar engine  v2.0.0
 * Original full-body "collectible toy" bowlers for Dux Bowling, sculpted in code with three.js r187. No artist, no asset files.
 *
 *   registry.js  options, sliders, recipes, validation, look-alike checks (no 3D; also runs on a server)
 *   sculpt.js    math, mesh and material helpers
 *   face.js / hair.js / wear.js / head.js   the head
 *   body.js      skeleton, body, clothes, hands, shoes, ball
 *   motion.js    poses and celebration clips
 *   stage.js     lights, camera, lane, backdrops
 *   engine.js    this file: builds avatars, pictures, tiles, sprite sheets and GLB files
 */
import * as THREE from './vendor/three.js';
import { DEG, clamp, lerp, makeCanvas, plastic, canvasTex } from './sculpt.js';
import { buildHead, headLook, ACCENT } from './head.js';
import { buildBody, handGeometry, ballTexture } from './body.js';
import { applyPose, CLIPS, sampleClip, clipExpressions } from './motion.js';
import { Stage } from './stage.js';
import { POSES, BALLS, BACKDROPS, HATS, allSections, normalizeRecipe, setPath, mannequinRecipe } from './registry.js';
export * from './registry.js';
export { Stage, CLIPS };
export const ENGINE_VERSION = '2.0.0';

const HEAD_UP = 0.415; // head center above the head bone
/** Which parts of the avatar a changed recipe key touches. */
export function partsOf(key) {
  const [g, k] = key.split('.');
  if (key === 'pose' || key === 'backdrop') return []; if (key === 'skin.tone' || key === 'face.age') return ['body', 'fixed', 'face']; if (g === 'skin') return ['face']; if (g === 'face') return ['fixed', 'face'];
  if (g === 'eyes') return ['spacing', 'height', 'size', 'shape'].includes(k) ? ['fixed', 'face'] : ['face']; if (['brows', 'mouth', 'nose', 'facialHair'].includes(g)) return ['face'];
  if (g === 'hair') return ['color', 'gray', 'style'].includes(k) ? ['fixed', 'face'] : ['fixed']; if (['ears', 'extras', 'glasses', 'hat'].includes(g)) return ['fixed'];
  if (g === 'body') return ['body', 'fixed']; return ['body'];
}
/**
 * Build one bowler: a THREE.Group with feet at y = 0, facing +Z.
 * opts: { pose, mannequin, highlight, headOnly, quality (0.5–1), oneFace (never changes expression, for people seen from behind) }
 * userData: { recipe, anchors, dims, setPose(id), update(recipe, keys, { quality }), setTime(clip, seconds), prepare(clip), faces(clip), dispose() }
 */
export function buildAvatar(recipeIn, o = {}) {
  let r = normalizeRecipe(recipeIn), q = o.quality || 1, body = null, fixed = null, faces = {}, rig = null, ball = null, P = null, chestZ = 0.3, posed = POSES[o.pose || r.pose] ? (o.pose || r.pose) : 'stand';
  const root = new THREE.Group(), mount = new THREE.Group(), bins = { body: [], fixed: [] }, mannequin = !!o.mannequin, highlight = o.highlight || 'none', anchors = { headY: 0, top: 0, chestY: 0 }, v = new THREE.Vector3(), box = new THREE.Box3(); root.name = 'dux-bowler'; mount.name = 'head-mount'; mount.position.set(0, HEAD_UP, 0.035);
  const tracker = (b) => (x) => { bins[b]?.push(x); return x; }, clear = (b) => { for (const x of bins[b]) x?.dispose?.(); bins[b].length = 0; }, headOpts = (part, expr) => ({ part, mannequin, highlight, expr, quality: q, track: tracker(part), chestZ });
  const shadows = (g) => g.traverse((m) => { if (m.isMesh) { m.castShadow = !m.userData.noShadow; m.receiveShadow = !m.userData.noShadow; } });

  /* ---- head: one fixed part (hair, ears, hat, glasses) plus one face per expression, swapped like a stop-motion puppet's */
  const dropFace = (k) => { mount.remove(faces[k]); for (const x of faces[k].userData.junk) x?.dispose?.(); delete faces[k]; };
  const face = (key, expr) => {
    if (!faces[key]) { const junk = [], g = buildHead(r, { ...headOpts('face', expr), track: (x) => { junk.push(x); return x; } }); g.userData.junk = junk; g.visible = false; mount.add(g); faces[key] = g; const old = Object.keys(faces).filter((k) => k !== key && !faces[k].visible); if (old.length > 4) dropFace(old[0]); } // a few faces at most, to spare phone memory
    return faces[key];
  };
  const show = (key, expr) => { if (o.oneFace) { key = 'rest'; expr = undefined; } const f = face(key, expr); for (const k in faces) faces[k].visible = faces[k] === f; };
  const makeFixed = () => { if (fixed) mount.remove(fixed); clear('fixed'); fixed = buildHead(r, headOpts('fixed', undefined)); mount.add(fixed); };
  const dropFaces = () => { for (const k in faces) dropFace(k); };

  /* ---- body */
  const makeBody = () => {
    mount.removeFromParent(); if (body) root.remove(body.root); clear('body'); ball = null; const track = tracker('body'); P = headLook(r, { mannequin, highlight }); body = buildBody(r, P, track); const { B, D, S } = body; root.add(body.root); B.Head.add(mount); chestZ = S.F(D.tor * 0.7) + 0.05;
    const geo = {}, hand = {}, glove = track(plastic('#1d1e22', { roughness: 0.6, clearcoat: 0.1 })), bk = BALLS[r.gear.ball], size = 1.3 * (0.88 + 0.12 * D.limb) * (1 - 0.1 * D.kid);
    const setHands = (kinds) => { for (const s of ['Left', 'Right']) { const h = body.hands[s], k = kinds[s] || 'relaxed', id = s + k; geo[id] ||= track(handGeometry(k, h.side, size)); if (!hand[s]) { hand[s] = new THREE.Mesh(geo[id], h.glove ? glove : body.skinM); h.bone.add(hand[s]); } hand[s].geometry = geo[id]; } };
    const makeBall = () => { if (ball || !bk?.r) return ball; const on = mannequin && highlight === 'gear', c = mannequin ? [on ? ACCENT : '#8b94a1', on ? '#ffd3b8' : '#c9cfd8'] : [r.gear.ballColor, r.gear.ballColor2]; ball = new THREE.Mesh(track(new THREE.SphereGeometry(bk.r, 44, 28)), track(plastic('#ffffff', { map: track(ballTexture(r.gear.ball, r.gear.finish, ...c)), roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.03 }))); ball.castShadow = ball.receiveShadow = true; return ball; };
    const chestAt = () => new THREE.Vector3(0, D.tor * 0.28, S.F(D.tor * 0.6) + (bk?.r || 0.1) * 0.98), handAt = () => new THREE.Vector3((bk?.r || 0.1) * 0.72, -0.07 - (bk?.r || 0.1) * 0.42, 0);
    const local = (bone, p) => { root.updateMatrixWorld(true); return root.worldToLocal(B[bone].localToWorld(p)); };
    rig = { B, D, S, rest: B.Hips.position.clone(), setHands, show,
      setBall(where) { if (!where) { if (ball) ball.visible = false; return; } if (!makeBall()) return; ball.visible = true; ball.rotation.set(0.1, -Math.PI / 2 - 0.25, 0); const bone = where === 'chest' ? 'Spine2' : 'RightHand'; B[bone].add(ball); ball.position.copy(where === 'chest' ? chestAt() : handAt()); },
      ballAt: (w) => local('Spine2', chestAt()).lerp(local('RightHand', handAt()), w),
      /** Clip playback: w blends chest to hand; after = seconds since the ball was let go. */
      carryBall(w, after) { if (!makeBall()) return; if (ball.parent !== root) root.add(ball); const speed = 3.1; if (after > 0 && rig.let) { const y0 = rig.let.y, y = Math.max(bk.r, y0 - 5 * after * after); ball.position.set(rig.let.x * (1 - 0.4 * clamp(after, 0, 1)), y, rig.let.z + speed * after); ball.rotation.set(after * speed / bk.r, -Math.PI / 2, 0); ball.visible = after < 1.05; } else { ball.visible = true; ball.position.copy(rig.ballAt(w)); ball.rotation.set(0.1, -Math.PI / 2 - 0.25, 0); } },
    };
    root.userData.dims = D;
  };
  const refresh = () => { root.updateMatrixWorld(true); if (o.headOnly) return; body.B.Head.getWorldPosition(v); root.worldToLocal(v); v.y += HEAD_UP; anchors.headY = v.y; anchors.headX = v.x; anchors.headZ = v.z; box.setFromObject(mount); anchors.top = Math.max(v.y + 0.56, box.max.y - root.getWorldPosition(v).y + 0.05); anchors.chestY = body.D.hipY + body.D.tor * 0.52; };
  const setPose = (id) => { posed = POSES[id] ? id : 'stand'; const p = POSES[posed]; if (o.headOnly) show(o.useExpr ? posed : 'rest', o.useExpr ? p.expr : undefined); else { applyPose(rig, p); show(posed === 'stand' ? 'rest' : posed, posed === 'stand' ? undefined : p.expr); shadows(body.root); } refresh(); };

  if (o.headOnly) { mount.position.set(0, 0, 0); root.add(mount); Object.assign(anchors, { top: 0.6, headY: 0, chestY: -0.8 }); } else makeBody();
  makeFixed();
  Object.assign(root.userData, { recipe: r, headOnly: !!o.headOnly, anchors, setPose,
    /** Rebuild only what changed. keys: recipe paths such as 'nose.width'. quality below 1 gives a lighter mesh while a slider is moving. */
    update(next, keys, { quality = 1 } = {}) { r = normalizeRecipe(next); root.userData.recipe = r; q = quality; const need = new Set((keys || ['skin.tone']).flatMap(partsOf)); if (need.has('body') && !o.headOnly) makeBody(); if (need.has('fixed')) makeFixed(); if (need.has('face')) dropFaces(); setPose(keys?.includes('pose') ? r.pose : posed); },
    /** Build every face a clip needs up front, so playback never stutters. */
    prepare(clip) { if (!o.oneFace) for (const [k, e] of clipExpressions(CLIPS[clip])) face(k, e); },
    /** The same work as a list of small jobs, for a game that does one a frame. */
    faces(clip) { return [...clipExpressions(CLIPS[clip])].map(([k, e]) => () => face(k, e)); },
    /** Jump to time t (seconds) of a celebration clip. */
    setTime(clip, t) { const c = CLIPS[clip]; if (c && !o.headOnly) { sampleClip(rig, c, t); root.updateMatrixWorld(true); } },
    get rig() { return rig; },
    dispose() { dropFaces(); for (const b in bins) clear(b); } });
  setPose(posed); return root;
}

/* ------------------------------------------------------------------ pictures */
let _studio = null;
/** One shared offscreen stage, so pictures and tiles never use up the browser's WebGL contexts. */
function studio(w, h) { if (!_studio) _studio = new Stage(makeCanvas(w, h), { pixelRatio: 1, preserve: true, base: true }); _studio.zoom = 1; _studio.setSize(w, h); return _studio; }
const toBlob = (cv, type, quality) => new Promise((res) => cv.toBlob(res, type, quality));
/**
 * Draw a recipe to a canvas. framing: full | bust | head | face. backdrop: id, or 'none' for transparent.
 * pose defaults to the bowler's own pose. base shows the lane puck under a full figure.
 */
export function renderCanvas(recipe, { size = 1024, width = size, height = size, framing = 'bust', pose, backdrop = 'none', turn = -0.28, base = framing === 'full', zoom = 1, mannequin, highlight, headOnly } = {}) {
  const st = studio(width, height); st.zoom = zoom; st.setBackdrop(backdrop === 'none' ? null : BACKDROPS[backdrop] || null, width, height); st.setAvatar(buildAvatar(recipe, { pose, mannequin, highlight, headOnly })); st.base.visible = !!base && !headOnly; st.setTurn(turn); st.frame(framing); st.render();
  const cv = makeCanvas(width, height); cv.getContext('2d').drawImage(st.canvas, 0, 0); st.setAvatar(null); return cv;
}
/** Render a recipe to an image Blob. type: 'image/png' or 'image/webp'. */
export const renderPNG = (recipe, o = {}) => toBlob(renderCanvas(recipe, o), o.type || 'image/png', o.quality ?? 0.92);

/** How a neutral option tile is set up. It depends only on the option, never on the bowler's current recipe. */
export function tileSetup(section, value) {
  const r = mannequinRecipe(); for (const [k, x] of Object.entries(section.preview || {})) setPath(r, k, x); setPath(r, section.key, value); const headOnly = ['head', 'hair', 'face', 'eyes', 'side', 'ear', 'hat'].includes(section.frame);
  return { recipe: r, options: { mannequin: true, highlight: section.hl, headOnly, pose: section.key === 'pose' ? value : section.previewPose || 'stand', framing: section.frame || 'head', turn: section.turns?.[value] ?? section.turn ?? (section.frame === 'ear' ? -1.25 : headOnly ? -0.2 : -0.3), base: false } };
}
export function renderTile(section, value, size = 160) { const t = tileSetup(section, value); return renderCanvas(t.recipe, { ...t.options, size }); }

/**
 * Bake a celebration clip to one transparent sprite sheet for lane displays, results screens or stickers.
 * Returns { canvas, meta: { clip, fps, frames, cols, rows, width, height, loop } }.
 */
export function renderSheet(recipe, clip, { size = 256, fps = 15, framing = 'full', turn = -0.2, base = false, zoom = 0.94, cols } = {}) {
  const c = CLIPS[clip]; if (!c) throw new Error('unknown clip ' + clip); const frames = Math.max(1, Math.round(c.dur * fps) + (c.loop ? 0 : 1)), C = cols || Math.ceil(Math.sqrt(frames)), R = Math.ceil(frames / C), sheet = makeCanvas(C * size, R * size), x = sheet.getContext('2d'), st = studio(size, size), g = buildAvatar(recipe, { pose: 'stand' });
  st.setBackdrop(null); st.zoom = zoom; st.room = Math.max(0, ...c.keys.map((k) => k.lift || 0)); st.setAvatar(g); st.base.visible = base; st.setTurn(turn); g.userData.prepare(clip); st.frame(framing); // headroom for jumps
  for (let i = 0; i < frames; i++) { g.userData.setTime(clip, i / fps); st.dirty(); st.render(); x.drawImage(st.canvas, (i % C) * size, Math.floor(i / C) * size); } st.setAvatar(null); st.zoom = 1; st.room = 0;
  return { canvas: sheet, meta: { clip, fps, frames, cols: C, rows: R, width: size, height: size, loop: !!c.loop } };
}

/* ------------------------------------------------------------------ 3D export */
/** Sample a clip into a three.js AnimationClip that drives the bones (Mixamo names). Faces and the loose ball are not included. */
export function clipToAnimation(avatar, id, fps = 30) {
  const c = CLIPS[id], { rig } = avatar.userData, n = Math.round(c.dur * fps), times = [], rot = {}, hips = []; for (const b in rig.B) rot[b] = [];
  for (let i = 0; i <= n; i++) { times.push(i / fps); avatar.userData.setTime(id, Math.min(i / fps, c.dur - (c.loop ? 1e-4 : 0))); for (const b in rig.B) rot[b].push(...rig.B[b].quaternion.toArray()); hips.push(...rig.B.Hips.position.toArray()); }
  return new THREE.AnimationClip(id, c.dur, [...Object.keys(rot).map((b) => new THREE.QuaternionKeyframeTrack(rig.B[b].name + '.quaternion', times, rot[b])), new THREE.VectorKeyframeTrack(rig.B.Hips.name + '.position', times, hips)]);
}
/** Export a rigged GLB Blob. clips: ids to include as skeletal animations. */
export async function exportGLB(recipe, { pose = 'stand', clips = [] } = {}) {
  const { GLTFExporter } = await import('./vendor/gltf-exporter.js'), g = buildAvatar(recipe, { pose }), animations = clips.map((c) => clipToAnimation(g, c)); g.userData.setPose(pose);
  const hidden = []; g.traverse((m) => { if (!m.visible) hidden.push(m); }); for (const m of hidden) m.removeFromParent(); const keep = g.userData; g.userData = { generator: 'Dux bowler avatar engine ' + ENGINE_VERSION };
  try { const bin = await new GLTFExporter().parseAsync(g, { binary: true, animations }); return new Blob([bin], { type: 'model/gltf-binary' }); } finally { keep.dispose(); }
}
