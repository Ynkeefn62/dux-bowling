'use client';
import { useCallback, useEffect, useState } from 'react';
import BowlerPic from '../components/BowlerPic';
import GameChips from '../components/GameChips';
import type { Me } from '../lib/account';
import type { Recipe } from '../lib/avatar';
import { call, local } from '../lib/browser';
import { GAME_LIST, GameKey, gameName } from '../lib/games';

type BoardRow = { display_name: string; home_alley: string | null; created_at: string; games_bowled?: string[] | null; recipe?: Recipe | null };

export default function BowlerSignup() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [alley, setAlley] = useState('');
  const [ideas, setIdeas] = useState('');
  const [frequency, setFrequency] = useState('');
  const [leagues, setLeagues] = useState('');
  const [tournaments, setTournaments] = useState('');
  const [bowled, setBowled] = useState<GameKey[]>([]);
  const [want, setWant] = useState<GameKey[]>([]);
  const [tally, setTally] = useState<Record<string, number>>({});
  const [voters, setVoters] = useState(0);
  const [bad, setBad] = useState<Record<string, boolean>>({});
  const [show, setShow] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);
  const [board, setBoard] = useState<BoardRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [me, setMe] = useState<Me | null>(null);
  const [counted, setCounted] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/bowler-board', { cache: 'no-store' });
      const j = await res.json();
      setBoard(Array.isArray(j.board) ? j.board : []);
      setTally(j.tally && typeof j.tally === 'object' ? j.tally : {});
      setVoters(Number(j.voters) || 0);
    } catch {
      setBoard([]);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    load();
    // Signed in: we know who this is and that the address is theirs, so the form is shorter and needs no confirmation email.
    if (local.get('dux-in')) call('/api/account').then((r) => {
      const who = (r.me as Me | null) ?? null;
      if (!who) return;
      setMe(who); setName(`${who.first} ${who.last}`.trim()); setEmail(who.email); setAlley((a) => a || who.home);
      setShow(who.age === 'adult' && who.board !== false);
    });
  }, [load]);

  async function submit() {
    setErr('');
    const nextBad: Record<string, boolean> = {};
    const missing: string[] = [];
    if (name.trim().length < 2) { nextBad.b_name = true; missing.push('your name'); }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { nextBad.b_email = true; missing.push('a valid email'); }
    if (!want.length) { nextBad.b_want = true; missing.push('the games you want'); }
    if (!frequency) { nextBad.b_freq = true; missing.push('how often you bowl'); }
    if (!leagues) { nextBad.b_leagues = true; missing.push('whether you bowl in leagues'); }
    if (!tournaments) { nextBad.b_tourn = true; missing.push('whether you bowl in tournaments'); }
    setBad(nextBad);
    if (missing.length) {
      document.getElementById(Object.keys(nextBad)[0])?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return setErr(`Please add ${missing.slice(0, 3).join(', ')}${missing.length > 3 ? ' and more' : ''}.`);
    }
    setBusy(true);
    try {
      const res = await fetch('/api/bowler-signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name, email, home_alley: alley, ideas, frequency, leagues, tournaments, show_on_board: show,
          games_bowled: bowled, games_want: want,
        }),
      });
      const j = await res.json();
      if (!res.ok || !j.ok) throw new Error(j.error || 'Something went wrong.');
      setCounted(Boolean(j.confirmed));
      setDone(true);
      load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="card" style={{ borderColor: 'var(--accent-line)' }}>
        {done ? (
          <div style={{ textAlign: 'center', padding: '18px 0' }}>
            <h3 className="stripe sub">{counted ? 'Your vote is in.' : 'Check your email.'}</h3>
            <p className="lede" style={{ margin: '8px auto 0' }}>
              {counted ? (
                <>It counts already. We will let you know the moment there is a Dux lane you can bowl on.</>
              ) : (
                <>
                  We sent you a confirmation link. Tap it and your name goes on the board &mdash; we will let you know
                  the moment there is a Dux lane you can bowl on.
                </>
              )}
            </p>
          </div>
        ) : (
          <>
            <p className="eyebrow" style={{ marginBottom: 14 }}>{me ? 'Your vote' : 'Add your name'}</p>
            {me ? (
              <div className="votingas">
                <BowlerPic recipe={me.bowlers[0]?.recipe ?? null} size={56} />
                <p>{me.voted ? 'Voting again' : 'Voting'} as <b>{me.name}</b><br /><span>{me.email}</span></p>
              </div>
            ) : (
            <div className="grid g2">
              <div className="field">
                <label className="q" htmlFor="b_name">Your name<span className="req">*</span></label>
                <input id="b_name" className="inp" data-bad={bad.b_name ? '1' : '0'} value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="field">
                <label className="q" htmlFor="b_email">Email<span className="req">*</span></label>
                <input id="b_email" className="inp" data-bad={bad.b_email ? '1' : '0'} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
            </div>
            )}
            <div className="field">
              <label className="q" htmlFor="b_alley">
                Where do you bowl? <span className="opt">optional</span>
              </label>
              <input id="b_alley" className="inp" value={alley} onChange={(e) => setAlley(e.target.value)} placeholder="Your home alley" />
            </div>
            <div className="field">
              <label className="q">
                Which games do you bowl now? <span className="opt">optional</span>
                <br />
                <span className="opt">Leave it blank if you are new to bowling</span>
              </label>
              <GameChips id="b_bowled" label="Games you bowl now" value={bowled} onChange={setBowled} />
            </div>
            <div className="field">
              <label className="q">
                Which games would you want on your lane?<span className="req">*</span>
                <br />
                <span className="opt">Pick as many as you like. This is your vote.</span>
              </label>
              <GameChips id="b_want" label="Games you want on your lane" value={want} bad={bad.b_want}
                onChange={(next) => { setWant(next); setBad((b) => ({ ...b, b_want: false })); }} />
              {bad.b_want && <div className="fielderr">Please pick at least one game.</div>}
            </div>
            <div className="grid g3">
              <div className="field">
                <label className="q" htmlFor="b_freq">How often do you bowl?<span className="req">*</span></label>
                <select id="b_freq" className="inp" data-bad={bad.b_freq ? '1' : '0'} value={frequency}
                  onChange={(e) => { setFrequency(e.target.value); setBad((b) => ({ ...b, b_freq: false })); }}>
                  <option value="">Select…</option>
                  <option>Weekly or more</option>
                  <option>A few times a month</option>
                  <option>A few times a year</option>
                  <option>I am new to bowling</option>
                </select>
              </div>
              <div className="field">
                <label className="q" htmlFor="b_leagues">Do you bowl in leagues?<span className="req">*</span></label>
                <select id="b_leagues" className="inp" data-bad={bad.b_leagues ? '1' : '0'} value={leagues}
                  onChange={(e) => { setLeagues(e.target.value); setBad((b) => ({ ...b, b_leagues: false })); }}>
                  <option value="">Select…</option>
                  <option>Yes, currently</option>
                  <option>I used to</option>
                  <option>No, but I would like to</option>
                  <option>No</option>
                </select>
              </div>
              <div className="field">
                <label className="q" htmlFor="b_tourn">Do you bowl in tournaments?<span className="req">*</span></label>
                <select id="b_tourn" className="inp" data-bad={bad.b_tourn ? '1' : '0'} value={tournaments}
                  onChange={(e) => { setTournaments(e.target.value); setBad((b) => ({ ...b, b_tourn: false })); }}>
                  <option value="">Select…</option>
                  <option>Yes, regularly</option>
                  <option>Occasionally</option>
                  <option>No, but I would like to</option>
                  <option>No</option>
                </select>
              </div>
            </div>
            <div className="field">
              <label className="q" htmlFor="b_ideas">
                What would you want on a Dux lane? <span className="opt">optional</span>
                <br />
                <span className="opt">
                  Any idea at all &mdash; a game you would play, a stat you wish you had, something your house
                  has never been able to do.
                </span>
              </label>
              <textarea id="b_ideas" className="ta" value={ideas} onChange={(e) => setIdeas(e.target.value)} />
            </div>
            {me?.age !== 'teen' && (
              <label className="checkline">
                <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />
                <span>
                  Show me on the board below. Only your first name and last initial{me ? ', home alley and bowler' : ''} appear publicly — never your
                  email.
                </span>
              </label>
            )}
            {err && <p className="err">{err}</p>}
            <button className="btn primary block" style={{ marginTop: 16 }} onClick={submit} disabled={busy}>
              {busy ? 'Adding…' : 'Count me in'}
            </button>
          </>
        )}
      </div>

      <div style={{ marginTop: 34 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
          <h2 className="stripe sec" style={{ fontSize: 'clamp(22px,4vw,30px)' }}>The vote so far</h2>
          {loaded && <span className="chip on">{voters} {voters === 1 ? 'bowler' : 'bowlers'} voted</span>}
        </div>
        <hr className="rule" />
        {loaded && (
          <div className="tally" aria-label="Games bowlers want on their lanes">
            {[...GAME_LIST]
              .sort((a, b) => (tally[b.key] ?? 0) - (tally[a.key] ?? 0))
              .map((g) => {
                const n = tally[g.key] ?? 0;
                const max = Math.max(1, ...Object.values(tally));
                return (
                  <div className="row" key={g.key} style={{ ['--gc' as string]: `var(--v-${g.key})` } as React.CSSProperties}>
                    <span>{g.name}</span>
                    <span className="bar" aria-hidden="true"><i style={{ width: `${(n / max) * 100}%` }} /></span>
                    <b aria-label={`${n} votes`}>{n}</b>
                  </div>
                );
              })}
          </div>
        )}
        <p className="cmp-note">
          {loaded && voters === 0
            ? 'No votes yet. Yours will be the first.'
            : 'Counts every confirmed signup. Each bowler can vote for as many games as they like.'}
        </p>
      </div>

      <div style={{ marginTop: 34 }} id="board" className="anchor">
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
          <h2 className="stripe sec" style={{ fontSize: 'clamp(22px,4vw,30px)' }}>Bowlers waiting</h2>
          {loaded && <span className="chip on">{board.length} signed up</span>}
        </div>
        <hr className="rule" />
        {!loaded && <p className="lede">Loading the board…</p>}
        {loaded && board.length === 0 && (
          <p className="lede">
            Nobody on the board yet — be the first name on it.
          </p>
        )}
        {board.length > 0 && (
          <div className="board">
            {board.map((b, i) => (
              <div className="who" key={`${b.display_name}-${i}`}>
                <BowlerPic recipe={b.recipe ?? null} />
                <div>
                  <b>{b.display_name}</b>
                  <span>
                    {[b.games_bowled?.length ? gameName(b.games_bowled[0]) : '', b.home_alley ?? '']
                      .filter(Boolean)
                      .join(' · ') || 'Bowler'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
