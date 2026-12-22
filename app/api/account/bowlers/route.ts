// The bowlers on your account: save one, change one, remove one.
import { currentAccount, down, fail, forBrowser, good, MAX_BOWLERS, readBody, tidy, within } from '../../../lib/account';
import { cleanRecipe, RECIPE_VERSION } from '../../../lib/avatar';
import { patchRows, rpc } from '../../../lib/supabase';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const gone = () => fail(404, 'That bowler is no longer on your account.');

async function start(req: Request) {
  const body = await readBody(req);
  if (body instanceof NextResponse) return body;
  const me = await currentAccount();
  if (!me) return fail(401, 'Please sign in again. Your bowler is safe on this device.', { code: 'signin' });
  if ('id' in body && !UUID.test(String(body.id))) return gone();
  return { body, me };
}
const answer = async (extra: object = {}) => {
  const me = await currentAccount();
  return good({ ...extra, me: me ? forBrowser(me) : null });
};

/** { recipe } adds a bowler; mine: false adds it as someone else's, with a label. { recipe, id } changes one you have. */
export async function POST(req: Request) {
  try {
    const s = await start(req);
    if (s instanceof NextResponse) return s;
    const { body, me } = s;
    if (!body.recipe || typeof body.recipe !== 'object') return fail(400, 'Bad request');
    if (!(await within('saves', me.id, 60, 3600))) return fail(429, 'That is a lot of saving. Please try again a little later.');
    const id = await rpc<string | null>('dux_save_avatar', {
      p_user: me.id, p_recipe: cleanRecipe(body.recipe), p_version: RECIPE_VERSION, p_id: body.id ? String(body.id) : null, p_main: body.mine !== false, p_label: body.mine === false ? tidy(body.label, 24) || null : null, p_max: MAX_BOWLERS,
    });
    if (!id) return body.id ? gone() : fail(409, `Your account already has ${MAX_BOWLERS} bowlers, which is as many as it holds. Remove one first.`, { code: 'full' });
    return answer({ id });
  } catch (e) {
    return down(e);
  }
}

/** { id, main: true } makes it your main bowler. { id, label } renames it. */
export async function PATCH(req: Request) {
  try {
    const s = await start(req);
    if (s instanceof NextResponse) return s;
    const { body, me } = s, id = String(body.id);
    if (!me.bowlers.some((b) => b.id === id)) return gone();
    if (body.main === true && !(await rpc<boolean>('dux_main_avatar', { p_user: me.id, p_id: id }))) return gone();
    if ('label' in body) {
      const r = await patchRows('dux_avatars', `id=eq.${id}&user_id=eq.${me.id}`, { label: tidy(body.label, 24) || null });
      if (!r.ok) throw new Error(r.error);
    }
    return answer();
  } catch (e) {
    return down(e);
  }
}

export async function DELETE(req: Request) {
  try {
    const s = await start(req);
    if (s instanceof NextResponse) return s;
    if (!(await rpc<boolean>('dux_drop_avatar', { p_user: s.me.id, p_id: String(s.body.id) }))) return gone();
    return answer();
  } catch (e) {
    return down(e);
  }
}
