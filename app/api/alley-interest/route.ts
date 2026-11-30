import { NextResponse } from 'next/server';
import { insertRow, supabaseReady } from '../../lib/supabase';
import { send, siteUrl } from '../../lib/mail';
import { confirmEmail, SUBJECT } from '../../lib/forms';
import { GAME_KEYS, GameKey } from '../../lib/games';

export const dynamic = 'force-dynamic';

const isEmail = (s: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s);
const str = (v: unknown, max = 4000) => String(v ?? '').trim().slice(0, max);
const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n < 500 ? Math.round(n) : null;
};

const isGame = (v: unknown): v is GameKey => typeof v === 'string' && (GAME_KEYS as string[]).includes(v);

/** Lanes per game: known game keys only, whole numbers 1-499. */
function gamesNow(v: unknown): Record<string, number> | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const out: Record<string, number> = {};
  for (const [k, n] of Object.entries(v as Record<string, unknown>)) {
    const lanes = num(n);
    if (isGame(k) && lanes && lanes > 0) out[k] = lanes;
  }
  return Object.keys(out).length ? out : null;
}

const gameList = (v: unknown): string[] | null => {
  const list = Array.isArray(v) ? Array.from(new Set(v.filter(isGame))) : [];
  return list.length ? list : null;
};

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Bad request' }, { status: 400 });
  }

  const contact = str(body.contact_name, 80);
  const email = str(body.email, 120);
  const alley = str(body.alley_name, 120);
  if (contact.length < 2) return NextResponse.json({ ok: false, error: 'Please add your name.' }, { status: 400 });
  if (!isEmail(email)) return NextResponse.json({ ok: false, error: 'Please add a valid email.' }, { status: 400 });
  if (alley.length < 2) return NextResponse.json({ ok: false, error: 'Please add your alley name.' }, { status: 400 });

  const now = gamesNow(body.games_now);
  const nowOther = str(body.games_now_other, 300) || null;
  if (!now && !nowOther) {
    return NextResponse.json({ ok: false, error: 'Please tell us which games your house runs.' }, { status: 400 });
  }
  const firstAdd = str(body.first_add, 20);

  const row = {
    contact_name: contact,
    email,
    phone: str(body.phone, 40) || null,
    role: str(body.role, 60) || null,
    alley_name: alley,
    location: str(body.location, 120) || null,
    years: str(body.years, 80) || null,
    games_now: now,
    games_now_other: nowOther,
    // kept filled so earlier reports on these two columns still work
    duckpin_lanes: now?.duckpin ?? null,
    tenpin_lanes: now?.tenpin ?? null,
    machines_now: str(body.machines_now) || null,
    games_add: gameList(body.games_add),
    first_add: isGame(firstAdd) || firstAdd === 'none' ? firstAdd : null,
    switch_use: str(body.switch_use) || null,
    switch_concerns: str(body.switch_concerns) || null,
    satisfaction: num(body.satisfaction),
    experience: str(body.experience) || null,
    downtime: str(body.downtime) || null,
    leagues: str(body.leagues) || null,
    third_party: str(body.third_party) || null,
    maintenance: str(body.maintenance) || null,
    like_dislike: str(body.like_dislike) || null,
    one_feature: str(body.one_feature) || null,
    startup: str(body.startup) || null,
    replace_timing: str(body.replace_timing) || null,
    price_expectation: str(body.price_expectation) || null,
    software_interest: str(body.software_interest) || null,
    feedback_culture: str(body.feedback_culture) || null,
    role_other: str(body.role_other, 80) || null,
    zip: str(body.zip, 10) || null,
    meet: str(body.meet, 80) || null,
    anything_else: str(body.anything_else) || null,
    status: 'pending',
  };

  if (!supabaseReady()) {
    return NextResponse.json({ ok: false, error: 'The form is not connected yet. Please email andrew@duxbowling.com.' }, { status: 500 });
  }
  const res = await insertRow('alley_interest', row);
  if (!res.ok || !res.row) {
    return NextResponse.json({ ok: false, error: 'Could not save that. Please email andrew@duxbowling.com.' }, { status: 500 });
  }

  const link = `${siteUrl(req)}/confirm?k=alley&t=${res.row.confirm_token}`;
  const sent = await send({
    to: email,
    subject: SUBJECT.alley,
    html: confirmEmail('alley', res.row, link),
  });

  return NextResponse.json({ ok: true, emailed: sent });
}
