// Your own account: read it, change it, delete it.
import { currentAccount, displayName, down, endSession, fail, forBrowser, good, keepCookie, readBody, tidy } from '../../lib/account';
import { deleteRows, deleteUser, patchRows } from '../../lib/supabase';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const me = await currentAccount();
    if (me) await keepCookie();
    return good({ me: me ? forBrowser(me) : null });
  } catch (e) {
    return down(e);
  }
}

export async function PATCH(req: Request) {
  const body = await readBody(req);
  if (body instanceof NextResponse) return body;
  try {
    const me = await currentAccount();
    if (!me) return fail(401, 'Please sign in again.', { code: 'signin' });
    const profile: Record<string, unknown> = {}, bowler: Record<string, unknown> = {};
    if ('first' in body || 'last' in body) {
      const first = tidy(body.first ?? me.first_name, 40), last = tidy(body.last ?? me.last_name, 40);
      if (!/\p{L}/u.test(first)) return fail(400, 'Please add your first name.', { field: 'first' });
      if (!/\p{L}/u.test(last)) return fail(400, 'Please add your last name.', { field: 'last' });
      Object.assign(profile, { first_name: first, last_name: last });
      bowler.display_name = displayName(first, last);
    }
    if ('home' in body) bowler.home_alley = tidy(body.home, 120) || null;
    if ('board' in body) {
      if (body.board === true && me.age_group !== 'adult') return fail(403, 'Bowlers under 18 stay off the public board.');
      bowler.show_on_board = body.board === true;
    }
    if (Object.keys(profile).length) {
      const r = await patchRows('profiles', `id=eq.${me.id}`, profile);
      if (!r.ok) throw new Error(r.error);
    }
    if (Object.keys(bowler).length) {
      const r = await patchRows('dux_bowler_profiles', `user_id=eq.${me.id}`, bowler);
      if (!r.ok) throw new Error(r.error);
    }
    const now = await currentAccount();
    return good({ me: now ? forBrowser(now) : null });
  } catch (e) {
    return down(e);
  }
}

/** Everything goes: the login, bowlers, sessions, and the vote and board entry made with the same address. */
export async function DELETE(req: Request) {
  const body = await readBody(req);
  if (body instanceof NextResponse) return body;
  try {
    const me = await currentAccount();
    if (!me) return fail(401, 'Please sign in again.', { code: 'signin' });
    const email = encodeURIComponent(me.email);
    const votes = await deleteRows('bowler_signups', `email=eq.${email}`);
    if (!votes.ok) throw new Error(votes.error);
    await deleteUser(me.id);
    await deleteRows('dux_email_codes', `email=eq.${email}`);
    await endSession();
    return good();
  } catch (e) {
    return down(e);
  }
}
