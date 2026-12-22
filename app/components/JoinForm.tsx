'use client';
import Link from 'next/link';
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { ageGroup, MONTHS } from '../lib/age';
import { call, here } from '../lib/browser';

export type Step = 'age' | 'grownup' | 'who' | 'code' | 'signin';
type Draft = { step: Step; from: 'who' | 'signin'; month: string; year: string; first: string; last: string; email: string; guardian: boolean; at: number };
const BLANK: Draft = { step: 'age', from: 'who', month: '', year: '', first: '', last: '', email: '', guardian: false, at: 0 };

/**
 * Making an account, or signing in to one: a few short steps with nothing to remember.
 * age -> who -> code, or signin -> code. Age comes first, asked plainly, so a child's name and email are never asked for.
 * The answers wait in this tab, because phones often reload a page while its owner is off reading an email.
 */
export default function JoinForm({ start = 'age', newHere, keepWord, onStep, onIn, onBack }: {
  start?: 'age' | 'signin';
  /** What "New here?" does on the sign-in step: another step here, or a link away. */
  newHere: 'step' | string;
  /** The button that finishes, such as "Keep my bowler". */
  keepWord: string;
  /** Told which step is showing, so the page around the form can put the right headline over it. */
  onStep?: (step: Step) => void;
  onIn: (r: { isNew: boolean; guardian: boolean }) => void;
  onBack?: () => void;
}) {
  const [d, setD] = useState<Draft>({ ...BLANK, step: start });
  const [ready, setReady] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const [err, setErr] = useState<{ text: string; field?: string } | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const moved = useRef(false);
  const done = useRef(false);
  const draft = start === 'age' ? 'dux-join' : 'dux-signin'; // two forms, two drafts

  // Pick up where they left off; a child's answer sticks for as long as the tab is open.
  useEffect(() => {
    const old = here.get<Draft>(draft);
    if (old && Date.now() - old.at < 30 * 60000) setD(old);
    else if (start === 'age' && here.get('dux-kid')) setD((x) => ({ ...x, step: 'grownup' }));
    setReady(true);
  }, [start, draft]);
  useEffect(() => {
    if (ready && !done.current) here.set(draft, { ...d, at: Date.now() });
  }, [d, ready, draft]);
  useEffect(() => {
    if (!wait) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);
  useEffect(() => {
    if (ready) onStep?.(d.step);
  }, [ready, d.step, onStep]);
  // After a step changes, go to its first question. Not on arrival: a page shouldn't grab the keyboard.
  useEffect(() => {
    if (moved.current) form.current?.querySelector<HTMLElement>('input, select, button')?.focus();
  }, [d.step]);

  const set = (patch: Partial<Draft>) => { setErr(null); setD((x) => ({ ...x, ...patch })); };
  const go = (step: Step, patch: Partial<Draft> = {}) => { moved.current = true; setCode(''); set({ ...patch, step }); };
  const join = () => ({ first: d.first, last: d.last, month: Number(d.month), year: Number(d.year), guardian: d.guardian });
  const bad = (field: string) => ({ 'data-bad': err?.field === field ? '1' : '0', 'aria-invalid': err?.field === field || undefined });

  function checkAge(e: FormEvent) {
    e.preventDefault();
    const group = ageGroup(Number(d.month), Number(d.year));
    if (!group) return setErr({ text: d.month ? 'Please check the year.' : 'Please pick the month.', field: d.month ? 'year' : 'month' });
    if (group === 'kid' || (d.guardian && group !== 'adult')) {
      here.set('dux-kid', 1);
      return go('grownup', { month: '', year: '', guardian: false });
    }
    go('who');
  }

  async function sendCode(from: 'who' | 'signin', again = false) {
    setErr(null);
    if (from === 'who' && !d.first.trim()) return setErr({ text: 'Please add your first name.', field: 'first' });
    if (from === 'who' && !d.last.trim()) return setErr({ text: 'Please add your last name.', field: 'last' });
    if (!/^\S+@\S+\.\S{2,}$/.test(d.email.trim())) return setErr({ text: 'Please check your email address.', field: 'email' });
    setBusy(true);
    const r = await call('/api/account/code', 'POST', { email: d.email, ...(from === 'who' ? { join: join() } : {}) });
    setBusy(false);
    if (r.code === 'grownup') { here.set('dux-kid', 1); return go('grownup', { month: '', year: '', guardian: false }); }
    if (!r.ok && r.code !== 'wait') return setErr({ text: r.error!, field: r.field });
    if (again && !r.ok) return setErr({ text: r.error! });
    setWait(30);
    go('code', { from });
  }

  async function check(value = code) {
    if (busy) return;
    if (value.length !== 6) return setErr({ text: 'The code is six digits.', field: 'code' });
    setBusy(true);
    setErr(null);
    const r = await call('/api/account/verify', 'POST', { email: d.email, code: value, ...(d.from === 'who' ? { join: join() } : {}) });
    setBusy(false);
    if (r.ok) {
      done.current = true;
      here.set(draft, null);
      return onIn({ isNew: Boolean(r.isNew), guardian: d.guardian });
    }
    setCode('');
    if (r.code === 'expired') setWait(0);
    setErr({ text: r.error!, field: 'code' });
    form.current?.querySelector<HTMLElement>('input')?.focus();
  }

  const text = (id: 'first' | 'last' | 'email', label: string, more: object, hint?: ReactNode) => (
    <div className="field">
      <label className="q" htmlFor={`j_${id}`}>{label}</label>
      <input id={`j_${id}`} className="inp" value={d[id]} {...bad(id)} {...more} onChange={(e) => set({ [id]: e.target.value })} />
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
  const problem = err && <p className="err" role="alert">{err.text}</p>;

  if (!ready) return <div className="join" />;

  if (d.step === 'age')
    return (
      <form className="join" ref={form} onSubmit={checkAge} noValidate>
        <fieldset className="field">
          <legend className="q">{d.guardian ? "Grown-up, when were you born?" : 'When were you born?'}</legend>
          <div className="born">
            <select className="inp" aria-label="Month" value={d.month} {...bad('month')} autoComplete={d.guardian ? 'bday-month' : 'off'} onChange={(e) => set({ month: e.target.value })}>
              <option value="">Month</option>
              {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
            </select>
            <input className="inp" aria-label="Year" placeholder="Year" value={d.year} {...bad('year')} inputMode="numeric" maxLength={4} autoComplete="off" enterKeyHint="next" onChange={(e) => set({ year: e.target.value.replace(/\D/g, '') })} />
          </div>
          <p className="hint">We only keep your age group, never the date.</p>
        </fieldset>
        {problem}
        <button className="btn primary block">Next</button>
        <p className="aside">Been here before? <button type="button" onClick={() => go('signin')}>Sign in</button></p>
      </form>
    );

  if (d.step === 'grownup')
    return (
      <form className="join" ref={form} onSubmit={(e) => { e.preventDefault(); go('age', { guardian: true }); }}>
        <button className="btn primary block">I&apos;m the grown-up</button>
        {onBack && <button type="button" className="btn block" onClick={onBack}>Keep building</button>}
      </form>
    );

  if (d.step === 'who')
    return (
      <form className="join" ref={form} onSubmit={(e) => { e.preventDefault(); sendCode('who'); }} noValidate>
        {d.guardian && <p className="say">The account is yours. The bowler you&apos;re keeping can have a name of its own in a moment.</p>}
        <div className="pair">
          {text('first', 'First name', { autoComplete: 'given-name', autoCapitalize: 'words', maxLength: 40, enterKeyHint: 'next' })}
          {text('last', 'Last name', { autoComplete: 'family-name', autoCapitalize: 'words', maxLength: 40, enterKeyHint: 'next' })}
        </div>
        <p className="hint pull">Other bowlers only ever see your last initial.</p>
        {text('email', 'Email', { type: 'email', inputMode: 'email', autoComplete: 'email', autoCapitalize: 'none', spellCheck: false, maxLength: 120, enterKeyHint: 'send' })}
        {problem}
        <button className="btn primary block" disabled={busy}>{busy ? 'Sending…' : 'Email me a code'}</button>
        <p className="fine">By making an account you agree to our <Link href="/terms" target="_blank">terms</Link> and <Link href="/privacy" target="_blank">privacy policy</Link>.</p>
      </form>
    );

  if (d.step === 'signin')
    return (
      <form className="join" ref={form} onSubmit={(e) => { e.preventDefault(); sendCode('signin'); }} noValidate>
        {text('email', 'Email', { type: 'email', inputMode: 'email', autoComplete: 'email', autoCapitalize: 'none', spellCheck: false, maxLength: 120, enterKeyHint: 'send' })}
        {problem}
        <button className="btn primary block" disabled={busy}>{busy ? 'Sending…' : 'Email me a code'}</button>
        <p className="aside">New here? {newHere === 'step' ? <button type="button" onClick={() => go(here.get('dux-kid') ? 'grownup' : 'age')}>Make an account</button> : <Link href={newHere}>Build your bowler</Link>}</p>
      </form>
    );

  return (
    <form className="join" ref={form} onSubmit={(e) => { e.preventDefault(); check(); }} noValidate>
      <div className="field">
        <label className="q" htmlFor="j_code">Your six-digit code</label>
        <input id="j_code" className="inp code" value={code} {...bad('code')} inputMode="numeric" autoComplete="one-time-code" maxLength={7} placeholder="000000" enterKeyHint="done"
          onChange={(e) => { const v = e.target.value.replace(/\D/g, '').slice(0, 6); setErr(null); setCode(v); if (v.length === 6) check(v); }} />
        <p className="hint">Sent to <b>{d.email.trim()}</b></p>
      </div>
      {problem}
      <button className="btn primary block" disabled={busy}>{busy ? 'Checking…' : d.from === 'who' ? keepWord : 'Sign in'}</button>
      <p className="aside">
        Nothing yet? Look in spam, or{' '}
        <button type="button" disabled={busy || wait > 0} onClick={() => sendCode(d.from, true)}>{wait > 0 ? `send a new one in ${wait}s` : 'send a new one'}</button>
        <br />
        <button type="button" onClick={() => go(d.from)}>Use a different address</button>
      </p>
    </form>
  );
}
