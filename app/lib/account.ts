// Bowler accounts: one-time codes, sessions, and who is signed in.
// Accounts are ordinary Supabase Auth users, but people never deal with Supabase. They type a six-digit code we email them,
// and this server keeps the session in an http-only cookie. Tables and limits: supabase-accounts.sql. The whole flow: README.md.
import { createHash, createHmac, randomBytes, randomInt } from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { ageGroup } from './age';
import type { Recipe } from './avatar';
import { rpc, supabaseReady } from './supabase';

export type Bowler = { id: string; label: string | null; main: boolean; recipe: Recipe };
export type Account = {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  display_name: string | null;
  home_alley: string | null;
  age_group: 'teen' | 'adult' | null;
  show_on_board: boolean | null;
  joined_at: string | null;
  voted: boolean;
  bowlers: Bowler[];
};

export const CODE_MINUTES = 10;
export const MAX_BOWLERS = 6;
const COOKIE = 'dux_session';
const SESSION_DAYS = 90;

/* ---- answering ---- */
export const fail = (status: number, error: string, extra: object = {}) => NextResponse.json({ ok: false, error, ...extra }, { status });
export const good = (body: object = {}) => NextResponse.json({ ok: true, ...body }, { headers: { 'Cache-Control': 'no-store' } });
/** The database or email is unreachable. The browser keeps the bowler, so nothing is lost. */
export const down = (e: unknown) => {
  console.error('[account]', e);
  return fail(503, "We can't reach our server's database right now. Your bowler is safe on this device. Please try again in a few minutes.");
};

/** Every change goes through here: only from our own pages, only small JSON. */
export async function readBody(req: Request): Promise<Record<string, unknown> | NextResponse> {
  const origin = req.headers.get('origin');
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  const site = req.headers.get('sec-fetch-site');
  let ours = !origin && (!site || site === 'same-origin');
  try {
    if (origin) ours = new URL(origin).host === host;
  } catch {
    ours = false;
  }
  if (!ours) return fail(403, 'Please try that from duxbowling.com.');
  if (!supabaseReady()) return fail(503, "Accounts aren't switched on here yet. Please email andrew@duxbowling.com.");
  const text = await req.text();
  if (text.length > 20000) return fail(413, 'That is too much to save.');
  try {
    const body = text ? JSON.parse(text) : {};
    return body && typeof body === 'object' && !Array.isArray(body) ? body : fail(400, 'Bad request');
  } catch {
    return fail(400, 'Bad request');
  }
}

/* ---- tidying what people type ---- */
/** One clean line: no control or text-direction tricks, no angle brackets, at most `max` characters. */
export const tidy = (v: unknown, max: number) =>
  Array.from((typeof v === 'string' ? v : '').normalize('NFC').replace(/[\p{Cc}\p{Cs}\p{Co}\p{Cn}\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff<>]/gu, ' ').replace(/\s+/g, ' ').trim()).slice(0, max).join('').trim();
export const tidyEmail = (v: unknown) => {
  const e = (typeof v === 'string' ? v : '').trim().toLowerCase();
  return e.length <= 120 && /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[^@\s,;<>".]{2,}$/.test(e) ? e : '';
};
/** All that strangers ever see of a name: first name and last initial. */
export const displayName = (first: string, last: string) => `${first} ${Array.from(last)[0].toUpperCase()}.`;

export type Joiner = { first: string; last: string; age: 'teen' | 'adult' };
/** Name and age for a new account. Under-13s are turned away here, before anything is looked up, emailed or stored. */
export function readJoiner(v: unknown): Joiner | NextResponse {
  const b = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const age = ageGroup(Number(b.month), Number(b.year));
  if (!age) return fail(400, 'Please check the month and year you were born.', { field: 'year' });
  if (age === 'kid' || (b.guardian === true && age !== 'adult')) return fail(403, 'A parent or guardian needs to make this account.', { code: 'grownup' });
  const first = tidy(b.first, 40), last = tidy(b.last, 40);
  if (!/\p{L}/u.test(first)) return fail(400, 'Please add your first name.', { field: 'first' });
  if (!/\p{L}/u.test(last)) return fail(400, 'Please add your last name.', { field: 'last' });
  return { first, last, age };
}

/* ---- secrets and limits ---- */
// Codes, session tokens and network addresses are only ever stored as keyed hashes. The key comes from the one secret the site already has.
const secret = () => createHash('sha256').update(`dux accounts:${process.env.SUPABASE_SERVICE_ROLE_KEY}`).digest();
export const hash = (kind: string, value: string) => createHmac('sha256', secret()).update(`${kind}:${value}`).digest('hex');
export const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, '0');
/** True, and counted, while under `max` in the last `seconds`. */
export const within = (kind: string, value: string, max: number, seconds: number) => rpc<boolean>('dux_rate_ok', { p_key: hash(`limit ${kind}`, value), p_max: max, p_seconds: seconds });
export const network = (req: Request) => req.headers.get('x-real-ip') || (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'local';

/* ---- sessions ---- */
const cookie = { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/' } as const;

export async function startSession(userId: string) {
  const token = randomBytes(32).toString('base64url');
  await rpc('dux_start_session', { p_user: userId, p_token_hash: hash('session', token), p_days: SESSION_DAYS });
  (await cookies()).set(COOKIE, token, { ...cookie, maxAge: SESSION_DAYS * 86400 });
}

/** Whoever is signed in, with their bowlers, or null. Throws only if the database can't be reached. */
export async function currentAccount(): Promise<Account | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token || token.length > 100 || !supabaseReady()) return null;
  const a = await rpc<Account | null>('dux_session_account', { p_token_hash: hash('session', token), p_days: SESSION_DAYS });
  return a?.joined_at ? a : null;
}

/** In a route: keep the cookie as fresh as the session, so someone who keeps coming back stays signed in. */
export async function keepCookie() {
  const jar = await cookies(), token = jar.get(COOKIE)?.value;
  if (token) jar.set(COOKIE, token, { ...cookie, maxAge: SESSION_DAYS * 86400 });
}

export async function endSession() {
  const jar = await cookies(), token = jar.get(COOKIE)?.value;
  jar.set(COOKIE, '', { ...cookie, maxAge: 0 });
  return token ? hash('session', token) : null;
}

/** What the browser is told about its own account. */
export const forBrowser = (a: Account) => ({
  first: a.first_name || '', last: a.last_name || '', name: a.display_name || '', email: a.email, home: a.home_alley || '', age: a.age_group, board: a.show_on_board, voted: a.voted, bowlers: a.bowlers,
});
export type Me = ReturnType<typeof forBrowser>;
