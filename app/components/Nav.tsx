'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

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
  return (
    <nav className="nav">
      <div className="wrap nav-in">
        <Link href="/" className="brand" aria-label="Dux Bowling home">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/duck.png" alt="Dux Bowling" />
          <span>DUX BOWLING</span>
        </Link>
        <span className="spacer" />
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} className="link" data-on={path === l.href ? '1' : '0'} aria-label={l.label}>
            <span className="full">{l.label}</span>
            <span className="short" aria-hidden="true">{l.short}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}
