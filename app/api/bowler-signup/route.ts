import { NextResponse } from 'next/server';
import { patchRows, upsertRow, supabaseReady } from '../../lib/supabase';
import { notifyAddress, send, siteUrl } from '../../lib/mail';
import { confirmEmail, notifyEmail, SUBJECT } from '../../lib/forms';
import { currentAccount } from '../../lib/account';
import { GAME_KEYS } from '../../lib/games';

const gameList = (v: unknown): string[] | null => {
  const list = Array.isArray(v) ? Array.from(new Set(v.filter((x): x is string => typeof x === 'string' && (GAME_KEYS as string[]).includes(x)))) : [];
  return list.length ? list : null;
};

export const dynamic = 'force-dynamic';

const isEmail = (s: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s);

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Bad request' }, { status: 400 });
  }

  const name = String(body.name ?? '').trim().slice(0, 60);
  const email = String(body.email ?? '').trim().toLowerCase().slice(0, 120);
  const homeAlley = String(body.home_alley ?? '').trim().slice(0, 120);
  const ideas = String(body.ideas ?? '').trim().slice(0, 4000);
  const frequency = String(body.frequency ?? '').trim().slice(0, 60);
  const leagues = String(body.leagues ?? '').trim().slice(0, 60);
  const tournaments = String(body.tournaments ?? '').trim().slice(0, 60);
  const showOnBoard = Boolean(body.show_on_board);
  const gamesBowled = gameList(body.games_bowled);
  const gamesWant = gameList(body.games_want);

  if (name.length < 2) return NextResponse.json({ ok: false, error: 'Please add your name.' }, { status: 400 });
  if (!isEmail(email)) return NextResponse.json({ ok: false, error: 'Please add a valid email.' }, { status: 400 });
  if (!gamesWant) return NextResponse.json({ ok: false, error: 'Please pick at least one game you want on your lane.' }, { status: 400 });

  // Only a first name and last initial are ever shown publicly.
  const parts = name.split(/\s+/);
  const display = parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.` : parts[0];

  if (!supabaseReady()) {
    return NextResponse.json({ ok: false, error: 'Signup is not connected yet. Please email andrew@duxbowling.com.' }, { status: 500 });
  }

  // Someone signed in with this address has already proven it is theirs, so their vote counts at once, with no second email.
  const me = await currentAccount().catch(() => null);
  const proven = me?.email.toLowerCase() === email;

  // Re-submitting with the same email refreshes the row and re-sends the link.
  const res = await upsertRow(
    'bowler_signups',
    {
      name,
      email,
      home_alley: homeAlley || null,
      ideas: ideas || null,
      frequency: frequency || null,
      leagues: leagues || null,
      tournaments: tournaments || null,
      games_bowled: gamesBowled,
      games_want: gamesWant,
      display_name: display,
      show_on_board: showOnBoard,
      status: proven ? 'confirmed' : 'pending',
      confirmed_at: proven ? new Date().toISOString() : null,
    },
    'email'
  );
  const row = res.rows[0];
  if (!res.ok || !row) {
    return NextResponse.json({ ok: false, error: 'Could not save that. Please email andrew@duxbowling.com.' }, { status: 500 });
  }

  if (me && proven) {
    // The account's own switch decides what the board shows, so keep it in step with the box they just ticked.
    if (me.age_group === 'adult') await patchRows('dux_bowler_profiles', `user_id=eq.${me.id}`, { show_on_board: showOnBoard });
    if (homeAlley) await patchRows('dux_bowler_profiles', `user_id=eq.${me.id}`, { home_alley: homeAlley });
    if (!me.voted) await send({ to: notifyAddress(), subject: `Bowler signup confirmed: ${name}`, html: notifyEmail('bowler', row), replyTo: email });
    return NextResponse.json({ ok: true, confirmed: true });
  }

  const link = `${siteUrl(req)}/confirm?k=bowler&t=${row.confirm_token}`;
  const sent = await send({
    to: email,
    subject: SUBJECT.bowler,
    html: confirmEmail('bowler', row, link),
  });

  return NextResponse.json({ ok: true, emailed: sent });
}
