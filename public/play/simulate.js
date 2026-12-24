/* simulate.js: asks the worker to roll a ball. Falls back to doing it right here if a browser won't start the worker. */
let worker = null, here = null, seq = 0; const waiting = new Map();
const local = () => (here ||= Promise.all([import('./sim.js'), import('./vendor/rapier.js')]).then(async ([S, V]) => { const R = await V.loadRapier(new URL('./vendor/rapier.wasm', import.meta.url).href); return (input) => S.roll(R, input); }));
function drop() { worker = false; for (const [, w] of waiting) local().then((f) => w.ok(f(w.input))).catch(w.no); waiting.clear(); }
/** Start loading early, so the first throw is as quick as the rest. */
export function warm() {
  if (worker !== null) return; if (typeof Worker === 'undefined') { worker = false; local(); return; }
  try { worker = new Worker(new URL('./sim-worker.js', import.meta.url), { type: 'module' }); worker.onmessage = ({ data }) => { if (data.failed) return drop(); const w = waiting.get(data.id); if (!w) return; waiting.delete(data.id); data.error ? w.no(new Error(data.error)) : w.ok(data.r); }; worker.onerror = drop; } catch { worker = false; }
}
/** Roll one ball: same input as roll() in sim.js, answered with the whole recording. */
export function simulate(input) { warm(); if (!worker) return local().then((f) => f(input)); return new Promise((ok, no) => { const id = ++seq; waiting.set(id, { ok, no, input }); worker.postMessage({ id, input }); }); }
