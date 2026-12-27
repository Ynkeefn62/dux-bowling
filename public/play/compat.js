/* compat.js: a few newer built-ins, for browsers inside TVs that are a couple of years behind. Imported first. */
if (!Array.prototype.at) { const at = function (n) { n = Math.trunc(n) || 0; return this[n < 0 ? this.length + n : n]; }; Array.prototype.at = String.prototype.at = Float32Array.prototype.at = at; }
if (typeof structuredClone === 'undefined') globalThis.structuredClone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
if (!Object.hasOwn) Object.hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
if (!Array.prototype.findLastIndex) Array.prototype.findLastIndex = function (f) { for (let i = this.length - 1; i >= 0; i--) if (f(this[i], i, this)) return i; return -1; };
for (const C of [globalThis.CanvasRenderingContext2D, globalThis.Path2D]) if (C && !C.prototype.roundRect) C.prototype.roundRect = function (x, y, w, h, r = 0) { r = Math.min(Array.isArray(r) ? r[0] : r, Math.abs(w) / 2, Math.abs(h) / 2); this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath(); };
