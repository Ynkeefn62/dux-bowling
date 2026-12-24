// Small helpers for the browser side of accounts.

export type Reply = { ok: boolean; status?: number; error?: string; code?: string; field?: string; [k: string]: unknown };

/** Talk to our own routes. Always answers, never throws: { ok: false, error } says what went wrong in words we can show. */
export async function call(path: string, method = 'GET', body?: object): Promise<Reply> {
  try {
    const res = await fetch(path, method === 'GET' ? { cache: 'no-store' } : { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) });
    const j = await res.json().catch(() => ({}));
    return res.ok && j.ok ? j : { error: 'Something went wrong. Please try again.', ...j, ok: false, status: res.status };
  } catch {
    return { ok: false, status: 0, error: "We can't reach the internet. Check your connection and try again." };
  }
}

/** Browser storage that never throws (private windows, full storage). `here` lasts as long as this tab, `local` stays on the device. */
const box = (kind: 'sessionStorage' | 'localStorage') => ({
  get<T>(key: string): T | null {
    try {
      return JSON.parse(window[kind].getItem(key) || 'null');
    } catch {
      return null;
    }
  },
  set(key: string, value: unknown) {
    try {
      if (value === null) window[kind].removeItem(key);
      else window[kind].setItem(key, JSON.stringify(value));
    } catch {
      /* a convenience, never required */
    }
  },
});
export const here = box('sessionStorage');
export const local = box('localStorage');

/** Remember on this device that someone is signed in, and their bowler's face for the menu. The session itself is an http-only cookie. */
export function remember(face?: string | null) {
  local.set('dux-in', 1);
  if (face) local.set('dux-face', face);
  window.dispatchEvent(new Event('dux-face'));
}
export function forgetMe() {
  for (const k of ['dux-in', 'dux-seen', 'dux-face', 'dux-face-of', 'dux-bowler-draft']) local.set(k, null);
  if (local.get('dux-play-kept')) for (const k of ['dux-play', 'dux-play-stats', 'dux-play-game', 'dux-play-last', 'dux-play-kept']) local.set(k, null); // the account has the game's record
  for (const k of ['dux-keep', 'dux-join', 'dux-signin', 'dux-hello']) here.set(k, null);
  window.dispatchEvent(new Event('dux-face'));
}
