// Dux Lanes on the server. The browser sends the list of balls from a finished game; this replays it with the game's own rules
// (public/play/rules.js) and works out the score, points and awards again, so nobody can simply claim them.
import { FORMS } from '../../public/play/forms.js';
import { MODES, cleanMove, fits } from '../../public/play/rules.js';
import { mend, review } from '../../public/play/rewards.js';
import { NextResponse } from 'next/server';
import { rpc } from './supabase';

export type Record_ = Omit<ReturnType<typeof mend>, 'given'> & { given: string[] };
type Saved = { stats: unknown; v: number; given: string[] };
type Entry = { pick: number } | { do: (string | number)[] } | { st: number; g?: 1 };
export type Game = { id: string; form: string; mode: string; seed: number; frames: number; holes: number; tap: number; turns: number; goal: number; players: { id: string; name: string }[]; log: Entry[] };

const int = (v: unknown, lo: number, hi: number) => (Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi ? (v as number) : null);

/** Tidy a game that came from a browser. null if it isn't one. */
export function readGame(v: unknown): Game | null {
  const g = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const id = String(g.id ?? ''), form = String(g.form), mode = String(g.mode), n = Array.isArray(g.players) ? g.players.length : 0, seed = int(g.seed, 0, 4294967295);
  if (!/^[a-z0-9]{4,24}$/.test(id) || !Object.hasOwn(FORMS, form) || !Object.hasOwn(MODES, mode) || !fits(form, mode) || n < 1 || n > 6 || seed === null || !Array.isArray(g.log) || g.log.length > 1200) return null;
  const log: Entry[] = [];
  for (const e of g.log as Record<string, unknown>[]) {
    const pick = int(e?.pick, 1, 1023), st = int(e?.st, 0, 1023), act = cleanMove(e?.do);
    if (act) log.push({ do: act });
    else if (pick !== null) log.push({ pick });
    else if (st !== null) log.push(e.g ? { st, g: 1 } : { st });
    else return null;
  }
  return { id, form, mode, seed, frames: g.frames === 5 ? 5 : 10, holes: g.holes === 18 ? 18 : 9, tap: int(g.tap, 7, 9) ?? 9, turns: [0, 15, 25].includes(g.turns as number) ? (g.turns as number) : 15, goal: g.goal === 7 ? 7 : 10, players: Array.from({ length: n }, (_, i) => ({ id: String(i), name: '' })), log };
}

/** What someone has earned so far, or null if they haven't played (or the game's tables aren't there yet). */
export async function playRecord(user: string): Promise<Record_ | null> {
  try {
    const s = await rpc<Saved>('dux_play_me', { p_user: user });
    return s?.stats || s?.given?.length ? { ...mend(s.stats), given: s.given } : null;
  } catch (e) {
    if (!missing(e)) console.error('[play]', e);
    return null;
  }
}
/** The function isn't in the database: supabase-play.sql hasn't been run. Everything still works, saved on the device. */
export const missing = (e: unknown) => /PGRST202|42883|42P01/.test(String(e));

/** The database can't be reached. The phone keeps everything, so nothing is lost. */
export const later = (e: unknown) => {
  if (missing(e)) return NextResponse.json({ ok: false, code: 'notready', error: "Scores aren't being kept here yet. This one is safe on your device." }, { status: 503 });
  console.error('[play]', e);
  return NextResponse.json({ ok: false, error: "We can't reach our scorebook right now. This one is safe on your device." }, { status: 503 });
};

/** Go over a finished game and add it to someone's record. */
export async function saveGame(user: string, game: Game, seat: number, how: Record<string, unknown>) {
  for (let i = 0; i < 10; i++) {
    if (i) await new Promise((r) => setTimeout(r, 15 * i + Math.random() * 40)); // another phone finished at the same moment
    const was = await rpc<Saved>('dux_play_me', { p_user: user });
    const r = review(was.stats, game, seat, how, Date.now());
    if (!r.summary) return null; // not finished
    const { given: _, ...stats } = r.stats, s = r.summary;
    const done = await rpc<string>('dux_play_save', { p_user: user, p_v: was.v, p_stats: stats, p_game: { id: game.id, form: game.form, mode: game.mode, length: { golf: game.holes, notap: game.tap, trip: game.turns, ville: game.goal }[game.mode] ?? game.frames, bowlers: game.players.length, score: s.score, strikes: s.strikes, spares: s.spares, pins: s.pins, won: s.won } });
    if (done === 'seen') return { play: { ...mend(was.stats), given: was.given }, fresh: [] as string[] };
    if (done === 'ok') return { play: { ...r.stats, given: was.given }, fresh: r.fresh };
  }
  throw new Error('busy');
}

/** Someone bowled as a guest and then made an account: start their record from what this device kept. Only once, and only so much. */
export async function adoptRecord(user: string, stats: unknown) {
  const s = mend(stats), { given: _, ...mine } = { ...s, points: Math.min(s.points, 3000) };
  const done = await rpc<string>('dux_play_save', { p_user: user, p_v: 0, p_stats: mine, p_game: null });
  return done === 'ok';
}
