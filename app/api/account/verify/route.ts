// Step 2: the code comes back. That proves the address is theirs, so now (and only now) an account is made or opened.
import { displayName, down, fail, good, hash, network, readBody, readJoiner, startSession, tidyEmail, within, type Joiner } from '../../../lib/account';
import { newAccountEmail } from '../../../lib/forms';
import { notifyAddress, send } from '../../../lib/mail';
import { createUser, rpc } from '../../../lib/supabase';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

type Found = { id: string; joined: boolean } | null;

export async function POST(req: Request) {
  const body = await readBody(req);
  if (body instanceof NextResponse) return body;
  const email = tidyEmail(body.email), code = String(body.code ?? '').replace(/\D/g, '');
  if (!email) return fail(400, 'Please check your email address.', { field: 'email' });
  if (code.length !== 6) return fail(400, 'The code is six digits.', { code: 'wrong' });
  let who: Joiner | null = null;
  if (body.join) {
    const j = readJoiner(body.join);
    if (j instanceof NextResponse) return j;
    who = j;
  }
  try {
    if (!(await within('guesses from network', network(req), 200, 3600)) || !(await within('guesses for address', email, 15, 900))) return fail(429, 'Too many tries. Please wait 15 minutes, then ask for a new code.');
    const state = await rpc<'ok' | 'wrong' | 'expired'>('dux_use_code', { p_email: email, p_hash: hash('code', `${email}:${code}`) });
    if (state === 'wrong') return fail(400, "That's not the code. Check the newest email and try again.", { code: 'wrong' });
    if (state !== 'ok') return fail(400, 'That code has run out. Ask for a new one.', { code: 'expired' });

    let found = await rpc<Found>('dux_find_account', { p_email: email });
    const isNew = !found?.joined;
    if (isNew) {
      if (!who) return fail(409, "There's no account for this address yet. Build your bowler and it comes with one.", { code: 'none' });
      if (!found) {
        const id = await createUser(email);
        found = id ? { id, joined: false } : await rpc<Found>('dux_find_account', { p_email: email });
      }
      if (!found) throw new Error('account could not be created');
      await rpc('dux_join', { p_user: found.id, p_email: email, p_first: who.first, p_last: who.last, p_display: displayName(who.first, who.last), p_home: null, p_age: who.age });
    }
    await startSession(found!.id);
    if (isNew && (await within('new account notices', 'all', 20, 86400))) {
      await send({ to: notifyAddress(), subject: `New bowler account: ${displayName(who!.first, who!.last)}`, html: newAccountEmail({ name: `${who!.first} ${who!.last}`, email, home: null, age: who!.age }), replyTo: email });
    }
    return good({ isNew });
  } catch (e) {
    return down(e);
  }
}
