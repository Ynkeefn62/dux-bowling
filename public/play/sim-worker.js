/* sim-worker.js: runs sim.js off to the side, so a roll never makes the picture stutter. */
import { loadRapier } from './vendor/rapier.js';
import { roll } from './sim.js';
const ready = loadRapier(new URL('./vendor/rapier.wasm', import.meta.url).href);
ready.then(() => postMessage({ ready: true }), (e) => postMessage({ failed: String(e) }));
onmessage = async ({ data }) => { try { const r = roll(await ready, data.input); postMessage({ id: data.id, r }, [r.frames.buffer, ...(r.sweep ? [r.sweep.frames.buffer] : [])]); } catch (e) { postMessage({ id: data.id, error: String(e) }); } };
