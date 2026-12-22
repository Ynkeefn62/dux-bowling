import type { Metadata } from 'next';
import { currentAccount, forBrowser, type Me } from '../lib/account';
import MyBowler from './MyBowler';
import SignIn from './SignIn';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'My bowler', robots: { index: false, follow: false } };

export default async function AccountPage() {
  let me: Me | null = null, down = false;
  try {
    const a = await currentAccount();
    me = a && forBrowser(a);
  } catch (e) {
    console.error('[account page]', e);
    down = true;
  }
  return <main className="mine">{me ? <MyBowler start={me} /> : <SignIn down={down} />}</main>;
}
