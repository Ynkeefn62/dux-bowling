// Where phones, TVs and lanes find each other while people bowl. The key is Supabase's publishable key, which is made to be seen by
// browsers: it can join live channels, and the database gives it nothing. Set PLAY_LIVE=off to switch online play off.
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
const KEY = process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_9rL0Ea5foPOsTLA1XdiMPg_SJRLSh8b';

export function GET() {
  const base = process.env.PLAY_LIVE_URL || (process.env.SUPABASE_URL ? `${process.env.SUPABASE_URL.replace(/^http/, 'ws')}/realtime/v1` : '');
  return NextResponse.json(process.env.PLAY_LIVE === 'off' || !base ? {} : { url: base, key: KEY }, { headers: { 'Cache-Control': 'public, max-age=300' } });
}
