/*
 * head.js — puts one bowler's head together from a recipe: face, hair, beard, glasses, hat, earrings.
 */
import * as THREE from './vendor/three.js';
import { DEG, clamp, lerp, mixHex, darken, luma, canvasTex, skinMaterial, physical } from './sculpt.js';
import { faceNumbers, HAIR, FACIAL_HAIR, MOUTHS, HATS } from './registry.js';
import { HeadField, headGeometry, SkinPainter, paintSkin, buildEyes, buildBrows, buildMouth, buildEars, mouthShape } from './face.js';
import { buildHair, buildBeard, hairMaterial } from './hair.js';
import { hatCover, buildHat, buildGlasses, buildEarExtras } from './wear.js';

export const ACCENT = '#ff7a2f', CLAY = '#c9cfd8', CLAY_DARK = '#8b94a1';
const EYES_OPEN = { open: 1 };

/** Everything the head modules need to know, resolved once. expr = { mouth, eyes, eyesL, eyesR, brow, sad, gaze }. */
export function headLook(r, { mannequin = false, highlight = 'none', expr = {} } = {}) {
  const mann = mannequin, hl = highlight, skin = mann ? (hl === 'head' ? ACCENT : CLAY) : r.skin.tone, bald = HAIR[r.hair.style]?.none, hairHex = bald ? (r.facialHair.color || r.hair.color) : r.hair.color;
  const grayed = (hex, g) => mixHex(hex, '#dededc', clamp(g * 1.15, 0, 0.94)), fh = FACIAL_HAIR[r.facialHair.style] || {}, fhHex = r.facialHair.color || r.hair.color, browBase = r.brows.color || darken(hairHex, luma(hairHex) > 0.6 ? 0.34 : 0.12);
  return {
    mann, hl, accent: ACCENT, clayDark: CLAY_DARK, skin, freckles: r.skin.freckles, blush: r.skin.blush, mole: r.skin.mole === 'none' ? null : r.skin.mole, vitiligo: r.skin.patch === 'vitiligo', birthmark: { 'birthmark-l': 1, 'birthmark-r': -1 }[r.skin.patch], agespots: r.skin.patch === 'age-spots', scar: { 'scar-cheek': 'cheek', 'scar-brow': 'brow' }[r.skin.patch],
    eyes: { L: expr.eyesL || expr.eyes || EYES_OPEN, R: expr.eyesR || expr.eyes || EYES_OPEN }, eyeL: r.eyes.color, eyeR: r.eyes.color2 || r.eyes.color, gaze: expr.gaze || [0, 0], lashes: r.eyes.lashes, liner: r.eyes.liner, shadow: r.eyes.shadow, lashHex: luma(browBase) > 0.5 ? '#6b4a34' : '#22160f',
    browHex: r.brows.color ? browBase : grayed(browBase, r.hair.gray * 0.75), browRaise: expr.brow, browSad: expr.sad, lip: r.mouth.lip, teeth: r.mouth.teeth, stubble: fh.stubble || 0, fhHex: grayed(fhHex, r.facialHair.gray * 0.8),
    mouth: expr.mouth || (MOUTHS[r.mouth.style] || MOUTHS.smile).m,
  };
}
/**
 * Returns a THREE.Group (head center at the origin) with userData { H, F, ears }.
 * part: 'all', 'face' (skin, eyes, brows, mouth, beard: everything an expression changes) or 'fixed' (ears, hair, hat, glasses, earrings).
 * quality < 1 is a lighter mesh for dragging sliders.
 */
export function buildHead(r, { mannequin, highlight, expr, quality = 1, track = (x) => x, chestZ = 0.3, part = 'all' } = {}) {
  const P = headLook(r, { mannequin, highlight, expr }), F = faceNumbers(r), g = new THREE.Group(), face = part !== 'fixed', fixed = part !== 'face'; g.name = part === 'all' ? 'head' : 'head-' + part;
  const smile = Math.max(0, P.mouth.smile || 0), wide = P.mouth.open || 0; F.cheek_lift = clamp(smile * 0.55 + wide * 0.75, 0, 1.3); F.folds = Math.max(0, wide - 0.1) * 0.5;
  const H = new HeadField(F), hat = HATS[r.hat.style] ? r.hat.style : 'none', cover = hatCover(hat, H), hidesEars = hat === 'wrap', mw = mouthShape(H, F, P.mouth).w; let ears = null;
  if (face) {
    const paint = new SkinPainter(H, F); P.mouthW = mw; paintSkin(H, F, P, paint); buildEyes(H, F, P, paint, g, track); buildBrows(H, F, P, g, track, track(hairMaterial({ gloss: 0.25, bump: 0.8 }))); buildMouth(H, F, P, P.mouth, paint, g, track);
    const mat = track(skinMaterial(P.skin, track(canvasTex(paint.cv, { alpha: true, aniso: 8 })))); mat.alphaTest = 0.5; const skin = new THREE.Mesh(track(headGeometry(H, quality)), mat); skin.name = 'skin'; g.add(skin);
    buildBeard(H, F, FACIAL_HAIR[r.facialHair.style] || FACIAL_HAIR.none, { color: r.facialHair.color || r.hair.color, gray: r.facialHair.gray }, P, g, track, mw);
  }
  if (fixed) {
    ears = buildEars(H, F, P, g, track, hidesEars); if (hat !== 'wrap') buildHair(H, F, HAIR[r.hair.style] || HAIR.sidepart, r.hair, P, cover, { chestZ }, g, track, quality);
    buildEarExtras(H, F, r, P, ears, g, track, hidesEars); buildGlasses(H, F, r, P, ears, g, track); buildHat(H, F, r, P, g, track);
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = !o.userData.noShadow; o.receiveShadow = !o.userData.noShadow; } }); g.userData = { H, F, ears }; return g;
}
