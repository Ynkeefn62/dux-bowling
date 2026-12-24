import type { Metadata, Viewport } from 'next';
import { currentAccount } from '../lib/account';
import { playRecord } from '../lib/play';
import Lanes, { type Player } from './Lanes';

export const dynamic = 'force-dynamic';

const LINE = 'Twelve lanes, seven ways to bowl and five Dux games, free in your browser. Flick the ball, swing your phone, or put your lane on the TV and bowl with friends.';
export const metadata: Metadata = {
  title: 'Dux Lanes: bowl online',
  description: LINE,
  alternates: { canonical: '/play' },
  openGraph: { title: 'Dux Lanes: bowl online', description: LINE, url: '/play', images: [{ url: '/play/art/share.jpg', width: 1200, height: 630, alt: 'Cartoon bowlers on twelve lanes under a neon Dux sign' }] },
  twitter: { card: 'summary_large_image', title: 'Dux Lanes: bowl online', description: LINE, images: ['/play/art/share.jpg'] },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#0d1328' };

/** The game. /play?lane=ABCDE joins a friend's lane or a TV. */
export default async function PlayPage({ searchParams }: { searchParams: Promise<{ lane?: string }> }) {
  const { lane } = await searchParams;
  let me: Player = null;
  try {
    const a = await currentAccount();
    if (a) me = { first: a.first_name || '', bowlers: a.bowlers, play: await playRecord(a.id) };
  } catch (e) {
    console.error('[play]', e); // bowling works without the database
  }
  return <Lanes screen="play" me={me} lane={typeof lane === 'string' ? lane.slice(0, 12) : ''} />;
}
