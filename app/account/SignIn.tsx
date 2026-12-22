'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import JoinForm, { type Step } from '../components/JoinForm';
import { here, local, remember } from '../lib/browser';

export default function SignIn({ down }: { down: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>('signin');
  // The session has ended (or never was), so the menu shouldn't look signed in.
  useEffect(() => {
    if (down) return;
    local.set('dux-in', null);
    local.set('dux-face', null);
    window.dispatchEvent(new Event('dux-face'));
  }, [down]);
  return (
    <section>
      <div className="wrap" style={{ maxWidth: 480 }}>
        <h1 className="stripe sec">My bowler</h1>
        <hr className="rule" />
        {down ? (
          <p className="lede">We can&apos;t reach our database right now. Your bowlers are safe. Please try again in a few minutes.</p>
        ) : (
          <>
            <p className="lede" style={{ marginBottom: 22 }}>
              {step === 'code' ? 'Check your email. We sent you a code, and it lasts 10 minutes.' : "Sign in with your email. We'll send you a code, so there's no password to remember."}
            </p>
            <div className="card">
              <JoinForm start="signin" newHere="/build" keepWord="Sign in" onStep={setStep} onIn={() => { remember(); if (here.get('dux-keep')) router.push('/build'); else router.refresh(); }} />
            </div>
          </>
        )}
        {down && <Link className="btn" style={{ marginTop: 20 }} href="/bowlers">Back to bowlers</Link>}
      </div>
    </section>
  );
}
