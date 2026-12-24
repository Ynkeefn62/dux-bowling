// A finished game from someone who is signed in.
import { NextResponse } from 'next/server';
import { currentAccount, fail, good, readBody, within } from '../../../lib/account';
import { later, readGame, saveGame } from '../../../lib/play';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const body = await readBody(req);
  if (body instanceof NextResponse) return body;
  const game = readGame(body.game), seat = Number(body.seat), how = (body.how && typeof body.how === 'object' ? body.how : {}) as Record<string, unknown>;
  if (!game || !Number.isInteger(seat) || seat < 0 || seat >= game.players.length) return fail(400, "That doesn't look like a game.");
  try {
    const me = await currentAccount();
    if (!me) return fail(401, 'Please sign in to keep your score.', { code: 'signin' });
    if (!(await within('play', me.id, 60, 3600))) return fail(429, 'That is a lot of bowling. This one stays on your phone.');
    const r = await saveGame(me.id, game, seat, how);
    return r ? good(r) : fail(400, "That game isn't finished.");
  } catch (e) {
    return later(e);
  }
}
