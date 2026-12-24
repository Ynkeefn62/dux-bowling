// Bring along what a guest earned on this device, the first time they play signed in.
import { NextResponse } from 'next/server';
import { currentAccount, fail, good, readBody, within } from '../../../lib/account';
import { adoptRecord, later, playRecord } from '../../../lib/play';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const body = await readBody(req);
  if (body instanceof NextResponse) return body;
  try {
    const me = await currentAccount();
    if (!me) return fail(401, 'Please sign in first.', { code: 'signin' });
    if (!(await within('play', me.id, 60, 3600))) return fail(429, 'Please try again later.');
    await adoptRecord(me.id, body.stats);
    return good({ play: await playRecord(me.id) });
  } catch (e) {
    return later(e);
  }
}
