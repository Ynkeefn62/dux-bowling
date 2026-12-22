// Step 1 of signing up or in: email a six-digit code.
import { CODE_MINUTES, down, fail, good, hash, network, newCode, readBody, readJoiner, tidyEmail, within } from '../../../lib/account';
import { codeEmail, noAccountEmail } from '../../../lib/forms';
import { send, siteUrl } from '../../../lib/mail';
import { rpc, upsertRow } from '../../../lib/supabase';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

// Resend's free plan sends 100 emails a day for the whole site. Codes stop short of that, so alley and investor messages always get through.
const CODES_A_DAY = Number(process.env.CODE_EMAILS_PER_DAY) || 70;

export async function POST(req: Request) {
  const body = await readBody(req);
  if (body instanceof NextResponse) return body;
  const email = tidyEmail(body.email);
  if (!email) return fail(400, 'Please check your email address.', { field: 'email' });
  if (body.join) {
    const who = readJoiner(body.join);
    if (who instanceof NextResponse) return who;
  }
  try {
    if (!(await within('codes from network', network(req), 60, 3600))) return fail(429, 'A lot of codes have gone to this network in the last hour. Please try again later, or switch off Wi-Fi.');
    if (!(await within('code gap', email, 1, 30))) return fail(429, 'We just sent one. If it has not arrived in 30 seconds, ask again.', { code: 'wait' });
    if (!(await within('codes to address', email, 6, 3600))) return fail(429, 'That is a lot of codes for one hour. Please try again a little later.');
    if (!(await within('codes today', 'all', CODES_A_DAY, 86400))) {
      console.error('[account] daily code email limit reached');
      return fail(503, 'We have sent all the emails we can for today. Your bowler is safe on this device. Please try again tomorrow.');
    }
    // The page says the same thing whether or not an account exists. Only the owner of the inbox finds out.
    const found = await rpc<{ joined: boolean } | null>('dux_find_account', { p_email: email });
    if (!body.join && !found?.joined) {
      if (!(await send({ to: email, ...noAccountEmail(siteUrl(req)) }))) return fail(502, "We couldn't send that email. Please try again in a minute.");
      return good({ minutes: CODE_MINUTES });
    }
    const code = newCode(), now = Date.now();
    const saved = await upsertRow('dux_email_codes', { email, code_hash: hash('code', `${email}:${code}`), tries: 0, created_at: new Date(now).toISOString(), expires_at: new Date(now + CODE_MINUTES * 60000).toISOString() }, 'email');
    if (!saved.ok) throw new Error(saved.error);
    if (!(await send({ to: email, ...codeEmail(code, CODE_MINUTES) }))) return fail(502, "We couldn't send that email. Your bowler is safe on this device. Please try again in a minute.");
    return good({ minutes: CODE_MINUTES });
  } catch (e) {
    return down(e);
  }
}
