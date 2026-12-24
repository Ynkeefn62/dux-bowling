/*
 * net.js: one live channel. Devices in it can say things to each other and see who else is there. Built on Supabase Realtime.
 * Nothing said here is stored anywhere. Everything that arrives is treated as untrusted: the callers check it before using it.
 */
let conn = null;
/** Where to connect. Answered by our own server, so previews and tests can point somewhere else. null means online play is off. */
export function online() {
  conn ??= (async () => {
    const r = await fetch('/api/play/live').then((x) => (x.ok ? x.json() : null)).catch(() => null); if (!r?.url || !r?.key) return null;
    const { RealtimeClient } = await import('./vendor/realtime.js'); return new RealtimeClient(r.url, { params: { apikey: r.key }, heartbeatIntervalMs: 25000 });
  })();
  conn.then((c) => { if (!c) conn = null; }, () => { conn = null; }); return conn;
}

/** Phones wake up holding dead connections. Ask for a sign of life, and if none comes, start a new one now instead of half a minute from now. */
export function nudge() { conn?.then((c) => { if (!c?.isConnected()) return; c.sendHeartbeat(); setTimeout(() => { if (c.pendingHeartbeatRef) c.sendHeartbeat(); }, 2500); }, () => {}); }

/** A device's own name for itself, for as long as this tab is open. */
export const DEV = (() => { let k = null; try { k = sessionStorage.getItem('dux-dev'); } catch {} if (!/^[a-z0-9]{10}$/.test(k || '')) { k = Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join(''); try { sessionStorage.setItem('dux-dev', k); } catch {} } return k; })();

const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ'; // no vowels, so a code never spells anything
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => LETTERS[b % 20]).join('');
export const readCode = (v) => { const c = String(v || '').toUpperCase().replace(/[^A-Z]/g, ''); return c.length === 5 && [...c].every((x) => LETTERS.includes(x)) ? c : ''; };

export class Channel {
  /** meta is what others can look up about this device; null keeps it off the list until be() is called. on: { say(message, from), who(devices), state('on' | 'off' | 'lost') } */
  constructor(topic, meta, on) { this.topic = topic; this.meta = meta; this.on = on; this.others = {}; this.up = false; this.queue = []; this.open(); }
  async open() {
    const c = await online().catch(() => null); if (this.closed) return; if (!c) return this.on.state?.('off');
    const ch = (this.ch = c.channel(this.topic, { config: { broadcast: { self: false, ack: false }, presence: { key: DEV } } }));
    ch.on('broadcast', { event: 'm' }, ({ payload }) => { if (payload && typeof payload === 'object' && typeof payload.t === 'string' && typeof payload.f === 'string' && payload.f !== DEV) this.on.say?.(payload, payload.f); });
    ch.on('presence', { event: 'sync' }, () => { const s = ch.presenceState(), out = {}; for (const k in s) { const m = s[k]?.at(-1); if (m && Object.keys(out).length < 60) out[k] = m; } this.others = out; this.on.who?.(out); });
    ch.subscribe((s) => { if (this.closed) return; if (s === 'SUBSCRIBED') { this.up = true; if (this.meta) ch.track(this.meta); this.on.state?.('on'); for (const m of this.queue.splice(0)) this.say(m); } else { this.up = false; this.on.state?.('lost'); if (s === 'CLOSED') setTimeout(() => { if (!this.closed) this.open(); }, 1000 + Math.random() * 1500); } }); // the client retries lost ones itself, but not ones the server closed
  }
  say(m) { if (!this.up) { if (this.queue.length < 20) this.queue.push(m); return; } this.ch.send({ type: 'broadcast', event: 'm', payload: { ...m, f: DEV } }).catch?.(() => {}); }
  be(meta) { this.meta = { ...this.meta, ...meta }; if (this.up) this.ch.track(this.meta); }
  close() { this.closed = true; this.up = false; const ch = this.ch; if (ch) { ch.unsubscribe(); online().then((c) => c?.removeChannel(ch)).catch(() => {}); } }
}
