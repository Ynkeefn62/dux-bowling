/*
 * camera.js — runs the face reader on the bowler's own device: one picture, then it stops.
 *
 *   const reader = await openReader({ onProgress })         loads the reader (about 6 MB, only when someone asks for it)
 *   const shot = snap(video)                               { canvas, lens }: exactly what the bowler sees, so the camera can go off at once
 *   const reading = await reader.photo(shot.canvas, shot)  or a File; null when there is no face; reading.portrait = close-up canvas for the pin
 *   reader.close()
 *   toRecipe(reading) in read-face.js turns the reading into a bowler
 *
 * Pictures are drawn to a canvas in memory, measured, and dropped. Nothing here uploads, stores or logs a picture, a face point or
 * a measurement, and the only network requests are for the reader's own files on this site. Keep it that way: the promise on the
 * "Start with a picture" page rests on it.
 */
import { alignFace, measureFace, readPixels, chipTransform, toChip, acrossTheRoom, combine, CHIP } from './read-face.js';

const HOME = new URL('./vendor/face/', import.meta.url).href, FILES = { wasm: ['vision_wasm_internal.wasm', 9423986], face: ['face.task', 2803152], hair: ['hair.tflite', 781617] };
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
/** Can this browser run the reader at all? (WebAssembly with SIMD: Safari 16.4+, Chrome 91+, Firefox 89+) */
export const canRead = () => { try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])); } catch { return false; } };
/** Is there a live camera this page may ask for? */
export const canLive = () => !!navigator.mediaDevices?.getUserMedia && window.isSecureContext;

/** Fetch one file with progress. Hosts that only serve text can hold name.json = { data: base64 of the gzipped file } instead. */
async function load([name, size], tick) {
  const packed = window.DUX_PACKED_FACE, r = await fetch(HOME + (packed ? name + '.json' : name)); if (!r.ok) throw new Error(`${name}: ${r.status}`);
  if (packed) { const { data } = await r.json(), raw = Uint8Array.from(atob(data), (c) => c.charCodeAt(0)); tick(size); return new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); }
  if (!r.body) { const b = new Uint8Array(await r.arrayBuffer()); tick(size); return b; }
  const parts = [], rd = r.body.getReader(); let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; tick(value.length); } const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
}

let opening = null;
/** Loads once per page; later calls get the same reader. */
export function openReader({ onProgress = () => {} } = {}) { opening ??= start(onProgress).catch((e) => { opening = null; throw e; }); return opening; }
async function start(onProgress) {
  const total = Object.values(FILES).reduce((s, f) => s + f[1], 0); let got = 0; const tick = (n) => { got += n; onProgress(Math.min(1, got / total)); };
  const [vision, wasm, faceModel, hairModel] = await Promise.all([import('./vendor/face/vision.js'), load(FILES.wasm, tick), load(FILES.face, tick), load(FILES.hair, tick)]);
  const code = await WebAssembly.compile(wasm), files = { wasmLoaderPath: HOME + 'vision_wasm_internal.js', wasmBinaryPath: '' };
  const make = async (Task, options) => { self.Module = { instantiateWasm(imports, done) { WebAssembly.instantiate(code, imports).then((i) => done(i, code)); return {}; } }; try { return await Task.createFromOptions(files, options); } finally { delete self.Module; } }; // one at a time: they share a global while starting
  const face = await make(vision.FaceLandmarker, { baseOptions: { modelAssetBuffer: faceModel, delegate: 'CPU' }, runningMode: 'IMAGE', numFaces: 1, outputFaceBlendshapes: false }), hair = await make(vision.ImageSegmenter, { baseOptions: { modelAssetBuffer: hairModel, delegate: 'CPU' }, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false });
  return new Reader(face, hair);
}

class Reader {
  constructor(face, hair) { this.face = face; this.hair = hair; this.mode = 'IMAGE'; this.clock = 0; }
  async setMode(m) { if (this.mode !== m) { await this.face.setOptions({ runningMode: m }); this.mode = m; } }
  find(src) { const r = this.face.detect(src); return r.faceLandmarks[0] || null; }

  /**
   * One photo: a File or Blob, or anything a canvas can draw. Returns a reading, or null when no face is found.
   * lens: focal length in pixels of this picture, if known (snap() gives it). selfie: a file straight from the front camera.
   */
  async photo(input, { lens = 0, selfie = false } = {}) {
    await this.setMode('IMAGE'); const file = input instanceof Blob, src = file ? await picture(input) : input, W = src.videoWidth || src.naturalWidth || src.width, H = src.videoHeight || src.naturalHeight || src.height, k = Math.min(1, 1024 / Math.max(W, H)), c = canvas(Math.max(1, Math.round(W * k)), Math.max(1, Math.round(H * k)));
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height); let P = this.find(c), box = [0, 0, W, H];
    if (!P) for (const f of [0.6, 0.4]) { const w = Math.min(W, H) * f * 1.2, cells = []; for (let y = 0; y <= H - w * 0.5; y += w * 0.5) for (let x = 0; x <= W - w * 0.5; x += w * 0.5) cells.push([x, y, w]); cells.sort((a, b) => Math.hypot(a[0] + w / 2 - W / 2, a[1] + w / 2 - H * 0.35) - Math.hypot(b[0] + w / 2 - W / 2, b[1] + w / 2 - H * 0.35)); for (const [x, y] of cells.slice(0, 12)) { const t = this.crop(src, x, y, w, w); P = this.find(t); if (P) { box = [x, y, w, w]; break; } } if (P) break; } // a small or far-off face: look closer, middle first
    if (!P) return null;
    const inPic = (p, [x, y, w, h]) => ({ x: (x + p.x * w) / W, y: (y + p.y * h) / H, z: p.z * w / W }); let pts = P.map((p) => inPic(p, box)), a = alignFace(pts, W, H);
    const s = a.unit * 3, near = [a.center[0] - s / 2, a.center[1] - s * 0.46, s, s]; if (s < Math.min(W, H) * 0.9) { const Q = this.find(this.crop(src, ...near)); if (Q) { pts = Q.map((p) => inPic(p, near)); a = alignFace(pts, W, H); } } // second look, close up, for steadier points
    const whole = [4 / 3, 3 / 2, 16 / 9].some((q) => Math.abs(Math.max(W, H) / Math.min(W, H) / q - 1) < 0.02), film = file && !lens && whole ? await filmLength(input) : 0, f = lens || (film ? film / 43.27 * Math.hypot(W, H) : Math.max(W, H) * (selfie ? LENS : 2 * LENS)); // cropped, or no idea which lens: meet it halfway
    const r = this.measure(pts, W, H, a, f), look = this.closeUp(src, W, H, pts, a); r.pixels = this.readCloseUp(this.view(src, W, H, pts, a, r.m.near) || look); return { ...combine([r]), portrait: look.canvas };
  }
  crop(src, x, y, w, h) { const t = canvas(640, 640), g = t.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, x, y, w, h, 0, 0, 640, 640); return t; }

  /** Proportions only: quick enough for every camera frame. */
  measure(pts, W, H, a, f) { return { yaw: a.yaw, pitch: a.pitch, roll: a.roll, size: a.unit / Math.min(W, H), px: a.unit, m: { ...measureFace(a), near: a.unit / f } }; } // near = face width / distance
  /** The upright close-up that colors and hair are read from. Lives in memory only. */
  closeUp(src, W, H, pts, a) { const T = chipTransform(a), c = canvas(CHIP.width, CHIP.height), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.setTransform(...T); g.drawImage(src, 0, 0, W, H); return { canvas: c, points: toChip(pts, W, H, T) }; }
  /** The same close-up, redrawn the way a picture from across the room would look, before anything is read from it. null when it already was one. */
  view(src, W, H, pts, a, near) {
    if (near <= 0.12) return null; const { width: w, height: h } = CHIP, T = chipTransform(a), big = canvas(w * 2, h * 2), b = big.getContext('2d', { willReadFrequently: true }); b.imageSmoothingQuality = 'high'; b.setTransform(...T.map((v) => v * 2)); b.drawImage(src, 0, 0, W, H); // twice the size, so tight curls stay sharp
    const points = toChip(pts, W, H, T), map = acrossTheRoom(near, points), S = b.getImageData(0, 0, w * 2, h * 2).data, R = w * 8, o = canvas(w, h), g = o.getContext('2d', { willReadFrequently: true }), pic = g.createImageData(w, h), D = pic.data;
    for (let y = 0, q = 0; y < h; y++) for (let x = 0; x < w; x++, q += 4) {
      const [u, v] = map.from(x + 0.5, y + 0.5), X = Math.round(u * 2), Y = Math.round(v * 2); if (X < 1 || Y < 1 || X >= w * 2 || Y >= h * 2) continue; // four pixels around the spot
      const p = Y * R + X * 4; for (let k = 0; k < 4; k++) D[q + k] = (S[p + k] + S[p + k - 4] + S[p + k - R] + S[p + k - R - 4]) / 4;
    }
    g.putImageData(pic, 0, 0); return { canvas: o, points: points.map(([x, y]) => map.to(x, y)) };
  }
  readCloseUp({ canvas: c, points }) {
    const pic = c.getContext('2d').getImageData(0, 0, CHIP.width, CHIP.height), seg = this.hair.segment(c), mask = seg.confidenceMasks.at(-1), f = mask.getAsFloat32Array(), hair = new Uint8Array(CHIP.width * CHIP.height), mw = mask.width, mh = mask.height;
    for (let y = 0; y < CHIP.height; y++) for (let x = 0; x < CHIP.width; x++) hair[y * CHIP.width + x] = 255 * f[Math.floor(y * mh / CHIP.height) * mw + Math.floor(x * mw / CHIP.width)]; seg.close?.(); return readPixels(pic, hair, points);
  }

  close() { this.face.close(); this.hair.close(); opening = null; }
}
/** Decode a photo the right way up, no bigger than needed: a 48-megapixel picture would use up a phone's memory. */
async function picture(blob) {
  const u = URL.createObjectURL(blob), i = new Image(); i.src = u;
  try { await i.decode(); const k = Math.min(1, 2400 / Math.max(i.naturalWidth, i.naturalHeight)), c = canvas(Math.round(i.naturalWidth * k), Math.round(i.naturalHeight * k)), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, c.width, c.height); return c; } finally { URL.revokeObjectURL(u); }
}
/** From close up a nose looks bigger and a face narrower. The lens tells how close: front cameras see about 64 degrees along the longer side. */
const LENS = 0.8;
/** The lens a photo was taken with, as a 35 mm film length, from the note cameras leave in a JPEG. 0 when it doesn't say. */
async function filmLength(blob) {
  try {
    const v = new DataView(await blob.slice(0, 262144).arrayBuffer()); if (v.getUint16(0) !== 0xffd8) return 0;
    for (let o = 2; v.getUint8(o) === 0xff && v.getUint8(o + 1) !== 0xda; o += 2 + v.getUint16(o + 2)) {
      if (v.getUint16(o) !== 0xffe1 || v.getUint32(o + 4) !== 0x45786966) continue; const t = o + 10, le = v.getUint16(t) === 0x4949, u2 = (p) => v.getUint16(t + p, le), u4 = (p) => v.getUint32(t + p, le);
      const seek = (dir, tag) => { for (let i = 0, n = u2(dir); i < n; i++) if (u2(dir + 2 + i * 12) === tag) return dir + 10 + i * 12; return 0; }, more = seek(u4(4), 0x8769), at = more && seek(u4(more), 0xa405), mm = at && u2(at); return mm >= 8 && mm <= 600 ? mm : 0;
    }
  } catch { /* cut short or unusual: it doesn't say */ } return 0;
}

/** Exactly what the bowler sees in the finder, and the lens it was taken with. */
export function snap(video) {
  const W = video.videoWidth, H = video.videoHeight, w = video.clientWidth || W, h = video.clientHeight || H, k = Math.max(w / W, h / H), sw = Math.min(W, w / k), sh = Math.min(H, h / k), c = canvas(Math.round(sw), Math.round(sh));
  c.getContext('2d').drawImage(video, (W - sw) / 2, (H - sh) / 2, sw, sh, 0, 0, c.width, c.height); return { canvas: c, lens: LENS * Math.max(W, H) };
}
/** Done with pictures: give the memory back. A later openReader() starts again from the browser's cache. */
export const closeReader = () => opening?.then((r) => r.close(), () => {});
/** The front camera ('environment' for the back one), or an error whose name says why not. Call from a tap. */
export const openCamera = (facing = 'user') => navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 960 }, frameRate: { ideal: 30 } } });
export const stopCamera = (stream) => stream?.getTracks().forEach((t) => t.stop());
