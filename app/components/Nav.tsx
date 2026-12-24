'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { local } from '../lib/browser';

// Full labels on wide screens, short ones on phones so all five fit on one line.
const LINKS = [
  { href: '/games', label: 'The games', short: 'Games' },
  { href: '/learn', label: 'Learn more', short: 'Learn' },
  { href: '/alleys', label: 'For alleys', short: 'Alleys' },
  { href: '/bowlers', label: 'For bowlers', short: 'Bowlers' },
  { href: '/investors', label: 'For investors', short: 'Investors' },
];

export default function Nav() {
  const path = usePathname();
  // Signed in on this device: your bowler's face. Otherwise a plain bowler. (The page behind it checks the real session.)
  const [face, setFace] = useState('');
  useEffect(() => {
    const read = () => setFace(local.get<string>('dux-face') || '');
    read();
    window.addEventListener('dux-face', read);
    return () => window.removeEventListener('dux-face', read);
  }, []);
  if (path === '/build' || path === '/play' || path === '/tv') return null; // the creator and the game have the whole screen
  return (
    <nav className="nav">
      <div className="wrap nav-in">
        <Link href="/" className="brand" aria-label="Dux Bowling home">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/duck.png" alt="Dux Bowling" />
          <span>DUX BOWLING</span>
        </Link>
        <span className="spacer" />
        <Link href="/play" className="link play">Bowl now</Link>
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} className="link" data-on={path === l.href ? '1' : '0'} aria-label={l.label}>
            <span className="full">{l.label}</span>
            <span className="short" aria-hidden="true">{l.short}</span>
          </Link>
        ))}
        <Link href="/account" className="me" data-on={path === '/account' ? '1' : '0'} aria-label="My bowler" title="My bowler">
          {face ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={face} alt="" />
          ) : (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="9" r="3.9" /><path d="M4.8 20c.8-3.7 3.7-5.7 7.2-5.7s6.4 2 7.2 5.7" /></svg>
          )}
        </Link>
      </div>
    </nav>
  );
}
