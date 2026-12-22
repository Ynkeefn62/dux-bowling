import { down, endSession, good, readBody } from '../../../lib/account';
import { deleteRows } from '../../../lib/supabase';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const body = await readBody(req);
  if (body instanceof NextResponse) return body;
  try {
    const session = await endSession();
    if (session) await deleteRows('dux_sessions', `token_hash=eq.${session}`);
    return good();
  } catch (e) {
    return down(e);
  }
}
