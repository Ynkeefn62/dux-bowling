import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { currentAccount, forBrowser, type Me } from '../lib/account';
import Builder from './Builder';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Build your bowler',
  description: 'Take a picture and get a bowler that looks like you, or build one in ten quick frames. Free, and it works on your phone.',
  alternates: { canonical: '/build' },
  openGraph: { title: 'Build your bowler', description: 'Take a picture, get a bowler that looks like you.', url: '/build', images: [{ url: '/og-build.jpg', width: 1200, height: 630, alt: 'A line-up of cartoon bowlers' }] },
  twitter: { card: 'summary_large_image', title: 'Build your bowler', description: 'Take a picture, get a bowler that looks like you.', images: ['/og-build.jpg'] },
};

/** The creator, full screen. /build?edit=<id> opens one of your own bowlers. */
export default async function BuildPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const { edit } = await searchParams;
  let me: Me | null = null;
  try {
    const a = await currentAccount();
    me = a && forBrowser(a);
  } catch (e) {
    console.error('[build]', e); // building works without the database; saving will say what's wrong
  }
  if (edit && !me) redirect('/account'); // signed out since: sign in first, then change it
  return <Builder me={me} edit={me?.bowlers.find((b) => b.id === edit) ?? null} />;
}
