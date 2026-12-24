'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import BowlerPic from '../components/BowlerPic';
import BowlerStage from '../components/BowlerStage';
import type { Bowler, Me } from '../lib/account';
import { backdropOf, faceData, loadEngine } from '../lib/bowler3d';
import { call, forgetMe, here, local, remember } from '../lib/browser';

const FULL = 6;
/** Tells one look from another without storing it. */
const shortMark = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) | 0; return `${s.length}.${h}`; };
type Asking = 'remove' | 'delete' | null;

export default function MyBowler({ start }: { start: Me }) {
  const router = useRouter();
  const [me, setMe] = useState(start);
  const [picked, setPicked] = useState(start.bowlers[0]?.id ?? '');
  const [hello, setHello] = useState<{ id: string; kind: 'joined' | 'added' | 'changed' } | null>(null);
  const [ready, setReady] = useState(false);
  const [asking, setAsking] = useState<Asking>(null);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [home, setHome] = useState(start.home);
  const [label, setLabel] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const bowler: Bowler | undefined = me.bowlers.find((b) => b.id === picked) ?? me.bowlers[0];
  const nameOf = (b: Bowler) => (b.main && !b.label ? me.name : b.label || 'Another bowler');

  useEffect(() => {
    const h = here.get<{ id: string; kind: 'joined' | 'added' | 'changed' }>('dux-hello');
    here.set('dux-hello', null);
    if (h && start.bowlers.some((b) => b.id === h.id)) { setHello(h); setPicked(h.id); }
    setReady(true);
    // Coming back keeps you signed in: once a day, let the server renew the cookie.
    const seen = Number(local.get('dux-seen')) || 0;
    if (Date.now() - seen > 86400000) call('/api/account').then((r) => r.ok && local.set('dux-seen', Date.now()));
  }, [start]);

  // The menu shows the main bowler's face. Draw it again whenever that bowler changes, here or on another device.
  const mainLook = me.bowlers[0] ? JSON.stringify(me.bowlers[0].recipe) : '';
  useEffect(() => {
    remember();
    if (!mainLook) { local.set('dux-face', null); window.dispatchEvent(new Event('dux-face')); return; }
    const mark = shortMark(mainLook);
    if (local.get('dux-face') && local.get('dux-face-of') === mark) return;
    faceData(JSON.parse(mainLook)).then((src) => { local.set('dux-face-of', mark); remember(src); }, () => {});
  }, [mainLook]);

  /** Make one change, show the result, or say what went wrong. */
  async function change(what: string, path: string, method: string, body: object) {
    setBusy(what); setErr('');
    const r = await call(path, method, body);
    setBusy('');
    if (r.ok && r.me) { setMe(r.me as Me); return true; }
    if (r.code === 'signin') router.refresh();
    setErr(r.error || 'Something went wrong. Please try again.');
    return false;
  }
  const board = (on: boolean) => change('board', '/api/account', 'PATCH', { board: on });

  async function remove(b: Bowler) {
    if (await change('remove', '/api/account/bowlers', 'DELETE', { id: b.id })) { setAsking(null); setPicked(''); }
  }

  async function savePicture(b: Bowler) {
    setBusy('picture'); setErr('');
    try {
      const E = await loadEngine(), S = 1080, cv = E.renderCanvas(b.recipe, { size: S, framing: 'full', backdrop: backdropOf(E, b.recipe), zoom: 0.87 }), c = cv.getContext('2d')!;
      await document.fonts.load('30px "Dux Stripe Solid"').catch(() => {});
      c.font = '30px "Dux Stripe Solid", sans-serif'; c.textAlign = 'center'; c.fillStyle = 'rgba(21,26,46,.82)'; c.fillText('DUXBOWLING.COM', S / 2, S - 26);
      const blob = await new Promise<Blob | null>((ok) => cv.toBlob(ok, 'image/png'));
      if (!blob) throw new Error('no picture');
      const file = new File([blob], 'my-dux-bowler.png', { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches) await navigator.share({ files: [file] });
      else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') { console.error(e); setErr("That picture didn't work. Please try again."); }
    }
    setBusy('');
  }

  async function signOut() {
    setBusy('out');
    const r = await call('/api/account/signout', 'POST');
    if (!r.ok) { setBusy(''); return setErr(r.error!); }
    forgetMe();
    router.push('/bowlers');
  }

  async function deleteAll() {
    setBusy('delete'); setErr('');
    const r = await call('/api/account', 'DELETE');
    setBusy('');
    if (!r.ok) return setErr(r.error!);
    forgetMe(); setAsking(null); setGone(true);
    window.scrollTo(0, 0);
  }

  if (gone)
    return (
      <section>
        <div className="wrap" style={{ maxWidth: 560 }}>
          <h1 className="stripe sec">Your account is gone</h1>
          <hr className="rule" />
          <p className="lede">Your bowlers, your vote and your place on the board went with it. Thanks for bowling with us. You can come back any time.</p>
          <Link className="btn primary" style={{ marginTop: 22 }} href="/">Back to Dux Bowling</Link>
        </div>
      </section>
    );

  return (
    <>
      <section className="tight">
        <div className="wrap mine-top">
          {bowler ? (
            // Wait for the hello note, so a new bowler's first move is the right one.
            ready ? <BowlerStage key={bowler.id} recipe={bowler.recipe} name={nameOf(bowler)} hello={hello?.id === bowler.id ? 'strike' : 'wave'} /> : <div className="lane"><div className="lane-view" /></div>
          ) : (
            <div className="lane"><div className="lane-view"><p className="lane-wait">No bowler on the lane yet</p></div></div>
          )}

          <div className="mine-side">
            {hello && <p className="chip on" role="status">{{ joined: "You're in. Bowler saved.", added: 'Bowler saved', changed: 'Changes saved' }[hello.kind]}</p>}
            <h1 className="stripe sec">{bowler ? nameOf(bowler) : me.name}</h1>
            <hr className="rule" />
            {bowler ? (
              <>
                <div className="btnrow">
                  <Link className="btn primary" href="/play">Go bowling</Link>
                  <Link className="btn" href={`/build?edit=${bowler.id}`}>Edit bowler</Link>
                  <button className="btn" onClick={() => savePicture(bowler)} disabled={busy === 'picture'}>{busy === 'picture' ? 'Drawing…' : 'Save picture'}</button>
                </div>
                {(!bowler.main || bowler.label) && (
                  label === null ? (
                    <p className="aside left">
                      <button onClick={() => setLabel(bowler.label ?? '')}>Rename</button>
                      {!bowler.main && <button onClick={() => change('main', '/api/account/bowlers', 'PATCH', { id: bowler.id, main: true })} disabled={busy === 'main'}>Make this my main bowler</button>}
                      <button onClick={() => setAsking('remove')}>Remove</button>
                    </p>
                  ) : (
                    <form className="inline" onSubmit={async (e: FormEvent) => { e.preventDefault(); if (await change('label', '/api/account/bowlers', 'PATCH', { id: bowler.id, label })) setLabel(null); }}>
                      <input className="inp" aria-label="Name for this bowler" value={label} maxLength={24} autoComplete="off" onChange={(e) => setLabel(e.target.value)} />
                      <button className="btn" disabled={busy === 'label'}>Save name</button>
                    </form>
                  )
                )}
                {bowler.main && !bowler.label && me.bowlers.length > 1 && <p className="aside left"><button onClick={() => setAsking('remove')}>Remove this bowler</button></p>}
              </>
            ) : (
              <Link className="btn primary" href="/build">Build your bowler</Link>
            )}
            {err && !asking && <p className="err" role="alert">{err}</p>}

            {bowler && me.age === 'adult' && (
              me.board === null ? (
                <div className="ask-board">
                  <b>Want to be on the board?</b>
                  <p>Your bowler, first name, last initial and home alley, for everyone to see. Never your email.</p>
                  <div className="btnrow">
                    <button className="btn primary" disabled={busy === 'board'} onClick={() => board(true)}>Put me on it</button>
                    <button className="btn" disabled={busy === 'board'} onClick={() => board(false)}>No thanks</button>
                  </div>
                </div>
              ) : (
                <label className="switchline">
                  <span><b>On the public board</b><br />{me.board ? <Link href="/bowlers#board">See the board</Link> : 'Only you can see your bowler'}</span>
                  <input type="checkbox" role="switch" checked={me.board} disabled={busy === 'board'} onChange={(e) => board(e.target.checked)} />
                </label>
              )
            )}
            {bowler && me.age === 'teen' && <p className="hint">Only you can see your bowler. Under 18, we keep you off the public board.</p>}
          </div>
        </div>
      </section>

      <section className="tight">
        <div className="wrap">
          <h2 className="stripe sub ink">Bowlers on this account</h2>
          <div className="crew">
            {me.bowlers.map((b) => (
              <button key={b.id} type="button" aria-pressed={b.id === bowler?.id} onClick={() => { setPicked(b.id); setLabel(null); setErr(''); }}>
                <BowlerPic recipe={b.recipe} size={84} />
                <span>{nameOf(b)}</span>
              </button>
            ))}
            {me.bowlers.length < FULL && (
              <Link href="/build" className="add">
                <span className="bowlerpic" style={{ width: 84, height: 84 }} aria-hidden="true"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg></span>
                <span>Add a bowler</span>
              </Link>
            )}
          </div>
        </div>
      </section>

      <section className="tight">
        <div className="wrap grid g2">
          <form className="card" onSubmit={async (e) => { e.preventDefault(); if (await change('home', '/api/account', 'PATCH', { home })) setHome(home.trim()); }}>
            <h2 className="stripe sub ink" id="home-label">Where do you bowl?</h2>
            <div className="inline">
              <input className="inp" aria-labelledby="home-label" value={home} maxLength={120} placeholder="Your home alley" autoComplete="off" onChange={(e) => setHome(e.target.value)} />
              <button className="btn" disabled={busy === 'home' || home.trim() === me.home}>{busy === 'home' ? 'Saving…' : home.trim() === me.home && me.home ? 'Saved' : 'Save'}</button>
            </div>
          </form>
          <div className="card">
            <h2 className="stripe sub ink">{me.voted ? 'Your vote is in' : 'Vote for your game'}</h2>
            <p className="say">{me.voted ? 'Changed your mind? Vote again and the new one counts.' : 'Which games should a lane near you be able to play? More votes make it easier to win over an alley.'}</p>
            <Link className={me.voted ? 'btn' : 'btn primary'} href="/bowlers#signup">{me.voted ? 'Change my vote' : 'Vote now'}</Link>
          </div>
        </div>
      </section>

      <section className="tight">
        <div className="wrap">
          <div className="account-foot">
            <p>Signed in as <b>{me.first} {me.last}</b><br />{me.email}</p>
            <div className="btnrow">
              <button className="btn" onClick={signOut} disabled={busy === 'out'}>{busy === 'out' ? 'Signing out…' : 'Sign out'}</button>
              <button className="btn quiet" onClick={() => setAsking('delete')}>Delete my account</button>
            </div>
          </div>
        </div>
      </section>

      {asking && (
        <Confirm
          title={asking === 'delete' ? 'Delete your account?' : `Remove ${bowler ? nameOf(bowler) : 'this bowler'}?`}
          body={asking === 'delete' ? "Your bowlers, your vote and your place on the board go with it. We can't bring them back." : "We can't bring this bowler back."}
          yes={asking === 'delete' ? 'Delete everything' : 'Remove'}
          no={asking === 'delete' ? 'Keep my account' : 'Keep'}
          busy={busy === 'delete' || busy === 'remove'}
          err={err}
          onYes={() => (asking === 'delete' ? deleteAll() : bowler && remove(bowler))}
          onNo={() => { setAsking(null); setErr(''); }}
        />
      )}
    </>
  );
}

function Confirm({ title, body, yes, no, busy, err, onYes, onNo }: { title: string; body: string; yes: string; no: string; busy: boolean; err: string; onYes: () => void; onNo: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onNo();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [busy, onNo]);
  return (
    <div className="modal-back" onClick={() => !busy && onNo()}>
      <div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="c-title" aria-describedby="c-body" onClick={(e) => e.stopPropagation()}>
        <h2 className="stripe sub ink" id="c-title">{title}</h2>
        <p className="lede" id="c-body" style={{ margin: '10px auto 0' }}>{body}</p>
        {err && <p className="err" role="alert">{err}</p>}
        <div className="btnrow" style={{ justifyContent: 'center', marginTop: 22 }}>
          <button className="btn" autoFocus onClick={onNo} disabled={busy}>{no}</button>
          <button className="btn danger" onClick={onYes} disabled={busy}>{busy ? 'One moment…' : yes}</button>
        </div>
      </div>
    </div>
  );
}
