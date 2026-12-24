/* compat.js: a few newer built-ins, for browsers inside TVs that are a couple of years behind. Imported first. */
if (!Array.prototype.at) { const at = function (n) { n = Math.trunc(n) || 0; return this[n < 0 ? this.length + n : n]; }; Array.prototype.at = String.prototype.at = Float32Array.prototype.at = at; }
if (typeof structuredClone === 'undefined') globalThis.structuredClone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
if (!Object.hasOwn) Object.hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
