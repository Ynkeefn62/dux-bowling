'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import JoinForm, { type Step } from '../components/JoinForm';
import type { Bowler, Me } from '../lib/account';
import type { Recipe } from '../lib/avatar';
import { call, here, remember } from '../lib/browser';

/** A finished bowler on its way to an account. It waits in this tab until it is safely saved. */
type Kept = { recipe: Recipe; face: string; step: 'join' | 'whose'; guardian?: boolean; at: number };

/** Ask for a picture first; the starter bowlers are for everyone who says no thanks. false goes back to starters only. */
const PICTURE_FIRST = true;

const HEAD: Record<Step, [string, string]> = {
  age: ['Keep your bowler', 'Make a free account and your bowler is here whenever you come back.'],
  who: ['Keep your bowler', "We'll email you a code, so there's no password to make up."],
  code: ['Check your email', 'We sent you a code. It lasts 10 minutes, and this page will wait.'],
  signin: ['Welcome back', 'Sign in and this bowler joins the ones you already have.'],
  grownup: ['This part needs a grown-up', 'A parent or guardian can keep this bowler for you on their own account. It will wait right here while you get one.'],
};

/**
 * The creator in a frame, and the few questions that turn a finished bowler into a saved one.
 * Build first, account second: nobody is asked for anything until there is a bowler worth keeping.
 */
export default function Builder({ me: signedIn, edit }: { me: Me | null; edit: Bowler | null }) {
  const router = useRouter();
  const frame = useRef<HTMLIFrameElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const [src, setSrc] = useState('');
  const [me, setMe] = useState<Me | null>(signedIn);
  const [kept, setKept] = useState<Kept | null>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<{ text: string; full?: boolean; signin?: boolean } | null>(null);
  const [whose, setWhose] = useState<'ask' | 'else'>('ask');
  const [label, setLabel] = useState('');
  const [joining, setJoining] = useState<Step>('age');
  const again = useRef<{ mine: boolean; label?: string }>({ mine: true });

  const tell = (m: object) => frame.current?.contentWindow?.postMessage(m, window.location.origin);
  const keep = useCallback((k: Kept | null) => { setKept(k); here.set('dux-keep', k); }, []);

  const save = useCallback(async (k: Kept, how: { mine: boolean; label?: string }, id?: string) => {
    again.current = how;
    setKept(k); setOpen(true); setSaving(true); setErr(null);
    const r = await call('/api/account/bowlers', 'POST', { recipe: k.recipe, ...how, ...(id ? { id } : {}) });
    if (!r.ok) { setSaving(false); return setErr({ text: r.error!, full: r.code === 'full', signin: r.code === 'signin' }); }
    const now = r.me as Me;
    tell({ type: 'dux-avatar:saved' });
    here.set('dux-keep', null); // the sheet stays up, still saying "saving", until the next page is there
    remember(now.bowlers[0]?.id === r.id ? k.face : null);
    here.set('dux-hello', { id: r.id, kind: id ? 'changed' : now.bowlers.length === 1 ? 'joined' : 'added' });
    router.push('/account');
  }, [router]);

  // What happens after "Save bowler": straight in for someone signed in, otherwise the account steps.
  const next = useCallback((k: Kept, who: Me | null) => {
    setErr(null); setWhose(k.guardian ? 'else' : 'ask');
    if (who && edit) return save(k, { mine: true }, edit.id);
    if (who && !who.bowlers.length && !k.guardian) return save(k, { mine: true });
    keep({ ...k, step: who ? 'whose' : 'join' });
    setOpen(true);
  }, [edit, keep, save]);

  useEffect(() => {
    const old = edit ? null : here.get<Kept>('dux-keep');
    const back = old && Date.now() - old.at < 60 * 60000 ? old : null; // the phone reloaded this tab, probably while they read the email
    if (back && signedIn) next(back, signedIn); // they signed in from the menu meanwhile: carry on saving
    else if (back) { setKept(back); setOpen(true); }
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow) return;
      if (e.data?.type === 'dux-avatar:ready') {
        if (back) tell({ type: 'dux-avatar:load', recipe: back.recipe, unsaved: true });
        else if (edit) tell({ type: 'dux-avatar:load', recipe: edit.recipe });
      }
      if (e.data?.type === 'dux-avatar:save') live.current({ recipe: e.data.recipe, face: e.data.images?.headshot || '', step: 'join', at: Date.now() });
      if (e.data?.type === 'dux-avatar:cancel') leave.current();
    };
    window.addEventListener('message', onMessage);
    setSrc(`/avatar/creator.html?save=page&parent=${encodeURIComponent(window.location.origin)}${PICTURE_FIRST ? '&photo=on&policy=/privacy' : ''}${back || edit ? '&load=1' : ''}`);
    return () => window.removeEventListener('message', onMessage);
  }, [edit]);
  // The listener above is set up once; these always point at the latest state.
  const live = useRef<(k: Kept) => void>(() => {}), leave = useRef<() => void>(() => {});
  useEffect(() => {
    live.current = (k) => next(k, me);
    leave.current = () => { keep(null); router.push(me ? '/account' : '/bowlers'); };
  });

  async function joined({ guardian }: { guardian: boolean }) {
    remember();
    setSaving(true);
    const r = await call('/api/account');
    setSaving(false);
    const now = (r.me as Me | null) ?? null;
    if (!now || !kept) return setErr({ text: r.error || 'Please try that once more.' });
    setMe(now);
    next({ ...kept, guardian }, now);
  }

  const close = () => { setOpen(false); setErr(null); };
  useEffect(() => {
    if (!open) return;
    if (!sheet.current?.contains(document.activeElement)) sheet.current?.focus(); // out of the creator, so Escape and screen readers land here
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !saving && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, saving]);

  const step = kept?.step ?? 'join';
  return (
    <main className="build">
      <div className="build-frame" inert={open}>
        {src && <iframe ref={frame} src={src} title="Build your bowler" allow="camera" />}
      </div>
      {open && kept && (
        <div className="sheet-back">
          <div className="sheet" ref={sheet} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="sheet-title">
            <button type="button" className="x" aria-label="Back to building" onClick={close} disabled={saving}>
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {kept.face && <img className="sheet-face" src={kept.face} alt="Your bowler" width={112} height={112} />}
            {saving ? (
              <>
                <h2 className="stripe" id="sheet-title">Saving your bowler</h2>
                <p className="say center" role="status">One moment…</p>
              </>
            ) : err ? (
              <>
                <h2 className="stripe" id="sheet-title">Not saved yet</h2>
                <p className="say center" role="alert">{err.text}</p>
                {err.full ? (
                  <Link className="btn primary block" href="/account">See my bowlers</Link>
                ) : err.signin ? (
                  <button className="btn primary block" onClick={() => { setErr(null); setMe(null); keep({ ...kept, step: 'join' }); }}>Sign in again</button>
                ) : (
                  <button className="btn primary block" onClick={() => save(kept, again.current, edit?.id)}>Try again</button>
                )}
                <button className="btn block" onClick={close}>Keep building</button>
              </>
            ) : step === 'join' ? (
              <>
                <h2 className="stripe" id="sheet-title">{HEAD[joining][0]}</h2>
                <p className="say center">{HEAD[joining][1]}</p>
                <JoinForm newHere="step" keepWord="Keep my bowler" onStep={setJoining} onIn={joined} onBack={close} />
              </>
            ) : (
              <>
                <h2 className="stripe" id="sheet-title">Whose bowler is this?</h2>
                {whose === 'ask' ? (
                  <div className="join">
                    <p className="say center">Your account can hold the whole family, up to six bowlers.</p>
                    <button className="btn primary block" onClick={() => save(kept, { mine: true })}>It&apos;s me</button>
                    <button className="btn block" onClick={() => setWhose('else')}>Someone else</button>
                  </div>
                ) : (
                  <form className="join" onSubmit={(e) => { e.preventDefault(); save(kept, { mine: false, label }); }}>
                    <div className="field">
                      <label className="q" htmlFor="b_label">What should we call them?</label>
                      <input id="b_label" className="inp" value={label} maxLength={24} placeholder="A nickname is fine" autoComplete="off" onChange={(e) => setLabel(e.target.value)} />
                      <p className="hint">Only you see this.</p>
                    </div>
                    <button className="btn primary block">Save bowler</button>
                    <p className="aside"><button type="button" onClick={() => { setWhose('ask'); }}>It&apos;s me after all</button></p>
                  </form>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
