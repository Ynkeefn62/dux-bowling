import type { Metadata } from 'next';
import Positioning from '../components/Positioning';
import MarketStats from './MarketStats';
import InvestorForm from './InvestorForm';

export const metadata: Metadata = {
  title: 'For investors — Dux Bowling',
  description: 'One pinsetter for every form of bowling: market context and positioning for the Dux Setter and platform.',
};

export default function InvestorsPage() {
  return (
    <main>
      <section>
        <div className="wrap">
          <p className="eyebrow">For investors</p>
          <h1 className="stripe sec" style={{ fontSize: 'clamp(30px,6vw,46px)' }}>
            One machine for every way to bowl
          </h1>
          <hr className="rule" />
          <p className="lede">
            We started with duckpin, the most accessible version of bowling: handheld balls with no finger holes
            put young kids, grandparents and anyone who cannot grip a house ball in the game, and it has gone
            fifty years without a new freestanding machine. Building for it showed us the bigger opportunity.
            Bowling is at least seven distinct games, pinsetters are built around one, and some games have no new
            machine at all. The Dux Setter is being designed to set any of them, starting with duckpin and tenpin.
          </p>
          <div className="grid g3" style={{ marginTop: 22 }}>
            <div className="card tile">
              <b>The gap</b>
              <span>
                No freestanding duckpin pinsetter has been built since 1973. Free-fall five-pin was down to 18
                lanes in Canada by 2024. Texas nine-pin is still set by hand. Whole games are waiting on a machine.
              </span>
            </div>
            <div className="card tile">
              <b>The wedge</b>
              <span>
                Duckpin and tenpin first: about 35 duckpin houses that need a machine today, and some 3,400 tenpin
                centers that could add a second game. Candlepin, five-pin and nine-pin markets follow.
              </span>
            </div>
            <div className="card tile">
              <b>The moat</b>
              <span>
                Two provisional patents, filed October and November 2026: the mechanism that places pins one at a
                time into any commanded pattern, and its use across every form of bowling. Plus the software only
                that capability makes possible.
              </span>
            </div>
          </div>
        </div>
      </section>

      <MarketStats />

      <section className="tight">
        <div className="wrap">
          <p className="eyebrow">Market positioning</p>
          <h2 className="stripe sec" style={{ fontSize: 'clamp(22px,4.4vw,32px)' }}>
            Where we sit
          </h2>
          <hr className="rule" />
          <p className="lede">
            The machine chart compares duckpin pinsetters, the first market we are entering. Switch between the
            machine and the platform, then tap any competitor to see where they sit and why. The detail stays put
            until you tap another, and each links out to that company&apos;s own product page.
          </p>
          <div style={{ marginTop: 20 }}>
            <Positioning />
          </div>
        </div>
      </section>

      <section>
        <div className="wrap" style={{ maxWidth: 820 }}>
          <p className="eyebrow">Start a conversation</p>
          <h2 className="stripe sec" style={{ fontSize: 'clamp(22px,4.4vw,32px)' }}>
            Get in touch
          </h2>
          <hr className="rule" />
          <p className="lede">
            Tell us what you would want to see, and whether it makes sense to talk.
          </p>
          <div style={{ marginTop: 24 }}>
            <InvestorForm />
          </div>
        </div>
      </section>
    </main>
  );
}
