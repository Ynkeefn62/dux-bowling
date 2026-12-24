import type { Metadata, Viewport } from 'next';
import Lanes from '../play/Lanes';

export const metadata: Metadata = {
  title: 'Dux Lanes on your TV',
  description: 'Open this page on a TV, scan the code with your phone, and bowl.',
  alternates: { canonical: '/tv' },
  robots: { index: false },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#0d1328' };

/** The big screen. Phones that scan its code become the balls. */
export default async function TvPage({ searchParams }: { searchParams: Promise<{ lane?: string }> }) {
  const { lane } = await searchParams;
  return <Lanes screen="tv" lane={typeof lane === 'string' ? lane.slice(0, 12) : ''} />;
}
