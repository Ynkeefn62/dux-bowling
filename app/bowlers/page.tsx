import type { Metadata } from 'next';
import Link from 'next/link';
import BowlerLineup from '../components/BowlerLineup';
import BowlerSignup from './BowlerSignup';

export const metadata: Metadata = {
  title: 'For bowlers',
  description: 'Build a bowler that looks like you, vote for the game you want on your lane, and track every ball you throw.',
};

export default function BowlersPage() {
  return (
    <main>
      <section>
        <div className="wrap">
          <p className="eyebrow">For bowlers</p>
          <h1 className="stripe sec" style={{ fontSize: 'clamp(30px,6vw,46px)' }}>
            Bowl the game you love
          </h1>
          <hr className="rule" />
          <p className="lede">
            Most bowlers only ever get to play whatever game their nearest house was built for. We are building a
            pinsetter that lets the lane change games, starting with duckpin and tenpin, and on a Dux lane every
            ball you throw becomes something. Tell us which games you want, and the board below keeps count.
          </p>
        </div>
      </section>

      <section className="tight">
        <div className="wrap">
          <p className="eyebrow">Your avatar</p>
          <h2 className="stripe sec" style={{ fontSize: 'clamp(22px,4.4vw,32px)' }}>
            Build a bowler that&apos;s yours
          </h2>
          <hr className="rule" />
          <p className="lede">
            Take a picture and get a bowler that looks like you, or start from one of these. Then change
            anything you like, from your glasses to your shirt. The picture never leaves your phone, it is all
            free, and your bowler will be waiting for you when the first lanes open.
          </p>
          <BowlerLineup />
          <div className="btnrow" style={{ marginBottom: 26 }}>
            <Link className="btn primary" href="/build">Build your bowler</Link>
          </div>
          <div className="grid g2">
            <div className="card tile">
              <b>Patches and trophies you earn</b>
              <span>
                Convert the 7-10, string together a turkey, post a clean game — your avatar collects the patch or
                trophy for it and wears it. Achievements unlock new looks, so what your bowler is wearing is a
                record of what you have actually done on the lane.
              </span>
            </div>
            <div className="card tile">
              <b>On the alley screen, and following your friends</b>
              <span>
                Your avatar appears on the lane monitor when it is your turn, in front of everyone in the house.
                Follow the bowlers you know and their accomplishments show up too — so you can see who just
                picked up a split two lanes over, or how your brother is bowling on a Tuesday.
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="tight">
        <div className="wrap">
          <p className="eyebrow">Your dashboard</p>
          <h2 className="stripe sec" style={{ fontSize: 'clamp(22px,4.4vw,32px)' }}>
            Every ball, remembered
          </h2>
          <hr className="rule" />
          <div className="grid g2">
            <div className="card tile">
              <b>Real stats, not just a score</b>
              <span>
                Average, strike rate, spare rate, single-pin conversion, first-ball average — and ball speed on
                every roll. All of it tracked from every pin on every ball. Legacy scoring literally cannot see
                this.
              </span>
            </div>
            <div className="card tile">
              <b>Drill into anything</b>
              <span>
                Break performance down by alley, by lane, by game number, by league night. Find out that you
                are quietly terrible on lane 7 and do something about it.
              </span>
            </div>
            <div className="card tile">
              <b>Records and achievements</b>
              <span>
                High game, high series, longest strike streak, clean games, the 150 club. Earned on the lane,
                saved to your profile.
              </span>
            </div>
            <div className="card tile">
              <b>Leagues and friends</b>
              <span>
                Sign up in the app, follow live standings, get a push when weather closes a night — and follow
                other bowlers to compare your game against theirs.
              </span>
            </div>
          </div>
        </div>
      </section>

      <section>
        <div className="wrap" style={{ maxWidth: 860 }} id="signup">
          <p className="eyebrow">Add your name</p>
          <h2 className="stripe sec" style={{ fontSize: 'clamp(22px,4.4vw,32px)' }}>
            Vote for your game
          </h2>
          <hr className="rule" />
          <p className="lede">
            Pick the games you bowl and the ones you would like to try. We will tell you the moment there is a
            Dux lane near you, and the more names we have, the easier it is to convince an alley to host the
            first machine.
          </p>
          <div style={{ marginTop: 26 }}>
            <BowlerSignup />
          </div>
        </div>
      </section>
    </main>
  );
}
