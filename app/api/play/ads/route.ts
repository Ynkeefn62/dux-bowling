// Sponsor spots in the game: which ones are showing, and plain daily counts of how often they were seen and tapped.
import { NextResponse } from 'next/server';
import { network, readBody, within } from '../../../lib/account';
import { missing } from '../../../lib/play';
import { rpc, supabaseReady } from '../../../lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET() {
  let ads: unknown[] = [];
  try {
    if (supabaseReady()) ads = await rpc<unknown[]>('dux_play_ads_now', {});
  } catch (e) {
    if (!missing(e)) console.error('[play ads]', e); // the game has its own signs to fall back on
  }
  return NextResponse.json({ ads }, { headers: { 'Cache-Control': 'public, max-age=60, s-maxage=60' } });
}

export async function POST(req: Request) {
  const body = await readBody(req);
  if (body instanceof NextResponse) return body;
  const seen = new Map<string, { id: string; views: number; taps: number }>();
  for (const x of (Array.isArray(body.seen) ? body.seen : []).slice(0, 40) as Record<string, unknown>[]) {
    const id = String(x?.id ?? ''), n = Math.min(20, Math.max(0, Math.round(Number(x?.n)) || 0));
    if (!/^[a-z0-9-]{2,40}$/.test(id) || !n) continue;
    const row = seen.get(id) || { id, views: 0, taps: 0 };
    if (x.what === 'tap') row.taps += n;
    else row.views += n;
    seen.set(id, row);
  }
  try {
    if (seen.size && (await within('ads', network(req), 60, 3600))) await rpc('dux_play_ad_seen', { p_seen: [...seen.values()] });
  } catch (e) {
    if (!missing(e)) console.error('[play ads]', e);
  }
  return new NextResponse(null, { status: 204 });
}
