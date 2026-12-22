// The avatar engine in the browser. It is plain JavaScript in public/avatar, the same files the creator uses, and it is
// fetched only when a page actually has a bowler to show.
import type { Recipe } from './avatar';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Engine = {
  Stage: any;
  CLIPS: Record<string, { dur: number; loop?: boolean }>;
  BACKDROPS: Record<string, { stops?: string[] }>;
  buildAvatar: (recipe: Recipe, o?: object) => any;
  renderCanvas: (recipe: Recipe, o?: object) => HTMLCanvasElement;
};

let engine: Promise<Engine> | null = null;
export function loadEngine(): Promise<Engine> {
  engine ??= (async () => {
    const lettering = [['Bowlby One', 'bowlby-one'], ['Yellowtail', 'yellowtail']].map(async ([name, file]) => document.fonts.add(await new FontFace(name, `url(/avatar/fonts/${file}.woff2)`).load()));
    const url = '/avatar/engine.js';
    const [m] = await Promise.all([import(/* webpackIgnore: true */ /* turbopackIgnore: true */ url), Promise.allSettled(lettering)]);
    return m as Engine;
  })();
  engine.catch(() => { engine = null; });
  return engine;
}

/** A backdrop that fills the picture, whatever they chose. */
export const backdropOf = (E: Engine, recipe: Recipe) => (E.BACKDROPS[String(recipe.backdrop)]?.stops ? String(recipe.backdrop) : 'lane');

const drawn = new Map<string, Promise<string>>();
let line: Promise<unknown> = Promise.resolve();
/** Draw a bowler to a picture and return its address. One at a time, with a breath between, so scrolling stays smooth. */
export function drawBowler(recipe: Recipe, { size = 160, framing = 'head' }: { size?: number; framing?: 'head' | 'bust' | 'full' } = {}): Promise<string> {
  const key = `${size}${framing}${JSON.stringify(recipe)}`;
  let p = drawn.get(key);
  if (!p) {
    p = line.then(async () => {
      const E = await loadEngine();
      await new Promise((r) => setTimeout(r, 16));
      const cv = E.renderCanvas(recipe, { size, framing, pose: 'stand', backdrop: backdropOf(E, recipe) });
      return new Promise<string>((ok, no) => cv.toBlob((b) => (b ? ok(URL.createObjectURL(b)) : no(new Error('no picture'))), 'image/jpeg', 0.9));
    });
    line = p.catch(() => {});
    p.catch(() => drawn.delete(key));
    drawn.set(key, p);
  }
  return p;
}

/** A small face as text, so it can wait in this browser and show in the menu at once on the next visit. */
export async function faceData(recipe: Recipe): Promise<string> {
  const E = await loadEngine();
  return E.renderCanvas(recipe, { size: 112, framing: 'head', pose: 'stand', backdrop: backdropOf(E, recipe) }).toDataURL('image/jpeg', 0.88);
}
