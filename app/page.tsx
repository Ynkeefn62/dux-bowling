import Link from 'next/link';
import Timeline from './components/Timeline';
import BuildBox from './components/BuildBox';
import Lineup from './components/Lineup';
import BowlerLineup from './components/BowlerLineup';
import YouTube from './components/YouTube';
import { VIDEOS } from './lib/videos';

function NeonSign() {
  return (
    <div className="sign">
      <svg className="neon" viewBox="0 0 341 204" role="img" aria-label="Dux Bowling">
        <defs>
          <g id="nd"><path d="M15 15 V105" /><path d="M15 15 H45 A45 45 0 0 1 45 105 H15" /></g>
          <g id="nu"><path d="M145 15 V75 A30 32 0 0 0 205 75 V15" /></g>
          <g id="nx"><path d="M254 15 L314 105" /><path d="M314 15 L254 105" /></g>
          {['d', 'u', 'x'].map((k) => (
            <mask key={k} id={`m${k}`}>
              <g transform="translate(6 6)" fill="none" strokeLinecap="round" strokeLinejoin="round">
                <use href={`#n${k}`} stroke="#fff" strokeWidth="30" />
                <use href={`#n${k}`} stroke="#000" strokeWidth="9" />
              </g>
            </mask>
          ))}
        </defs>
        <g className="lt lt-d"><rect width="341" height="204" fill="#f5823e" mask="url(#md)" /></g>
        <g className="lt lt-u"><rect width="341" height="204" fill="#f5823e" mask="url(#mu)" /></g>
        <g className="lt lt-x"><rect width="341" height="204" fill="#f5823e" mask="url(#mx)" /></g>
        <g className="bw" transform="translate(8 158)" fill="none" stroke="#efe2c4" strokeWidth="8"
           strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 4 V36" />
          <path d="M4 4 H16 A8 8 0 0 1 16 20 H4" />
          <path d="M16 20 A8 8 0 0 1 16 36 H4" />
          <path d="M52 20 A16 16 0 1 0 84 20 A16 16 0 1 0 52 20" />
          <path d="M112 4 L119 36 L126 12 L133 36 L140 4" />
          <path d="M168 4 V36 H186" />
          <path d="M212 4 V36" />
          <path d="M240 36 V4 L262 36 V4" />
          <path d="M315.6 7.2 A16 16 0 1 0 322 20 H308" />
        </g>
      </svg>
    </div>
  );
}

export default function Home() {
  return (
    <main>
      <div className="wrap">
        <div className="hero-wrap">
          <div>
            <NeonSign />
            <p className="eyebrow" style={{ marginTop: 16 }}>
              One pinsetter. Every way to bowl.
            </p>
            <p className="lede" style={{ marginTop: 14, fontSize: 16 }}>
              Bowling isn&apos;t one game. Tenpin, duckpin, candlepin, five-pin, nine-pin and more each have their
              own pins, balls and rules, and most lanes are stuck with whichever one their machine was built for.
              We set out to build duckpin its first new freestanding pinsetter since 1973. Now we are building one
              pinsetter that lets alleys and bowlers choose the game on the lane.
            </p>
            <div className="btnrow" style={{ marginTop: 18 }}>
              <Link className="btn primary play" href="/play">Bowl now, free</Link>
              <Link className="btn" href="/build">Build your bowler</Link>
            </div>
          </div>
          <div className="hero-duck">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/duck.png" alt="" aria-hidden="true" />
          </div>
        </div>
      </div>

      <section className="tight" id="bowl">
        <div className="wrap">
          <Link className="bowlnow" href="/play">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/play/art/lanes.jpg" width={1600} height={900} alt="" />
            <div className="pitch">
              <h2 className="stripe">Bowl all seven, right now</h2>
              <p>Pick a game, flick the ball or swing your phone, and put your lane on the TV. Free, with friends or on your own.</p>
              <span className="btn">Bowl now</span>
            </div>
          </Link>
        </div>
      </section>

      <section className="tight">
        <div className="wrap">
          <div className="grid g3">
            <div className="card tile">
              <b>7 ways to bowl</b>
              <span>each with its own pins, ball and rules. We are building one machine for all of them.</span>
            </div>
            <div className="card tile">
              <b>Since 1973</b>
              <span>no one has built a freestanding duckpin pinsetter. Duckpin is the game we started with.</span>
            </div>
            <div className="card tile">
              <b>Duckpin &amp; tenpin</b>
              <span>are the first two games on our prototype. The other five follow.</span>
            </div>
          </div>
        </div>
      </section>

      <section className="tight anchor" id="watch">
        <div className="wrap">
          <p className="eyebrow">Watch</p>
          <h2 className="stripe sec">The whole idea in 74 seconds</h2>
          <hr className="rule" />
          <div className="watch-row">
            <div className="watch-copy">
              <p className="lede">
                Seven ways to bowl, what makes each one its own, and the one pinsetter we are building for all of
                them.
              </p>
              <div className="btnrow" style={{ marginTop: 18 }}>
                <Link className="btn primary" href="/games#watch">Every game, explained</Link>
                <Link className="btn" href="/learn#dux-games">New ways to play</Link>
              </div>
            </div>
            <YouTube video={VIDEOS.promo} />
          </div>
        </div>
      </section>

      <section className="tight">
        <div className="wrap">
          <p className="eyebrow">The games</p>
          <h2 className="stripe sec">Every game deserves a machine</h2>
          <hr className="rule" />
          <p className="lede">
            From a palm-sized duckpin ball to a 16 lb tenpin ball, from candlepin&apos;s live wood to nine-pin&apos;s
            king, each game has a crowd that loves it. Here they are side by side, drawn to the same scale.
          </p>
          <div style={{ marginTop: 22 }}>
            <Lineup />
          </div>
          <div className="btnrow" style={{ marginTop: 16 }}>
            <Link className="btn primary" href="/games">Meet the games</Link>
          </div>
        </div>
      </section>

      <section className="tight">
        <div className="wrap">
          <p className="eyebrow">Your avatar</p>
          <h2 className="stripe sec">Build your bowler</h2>
          <hr className="rule" />
          <p className="lede">
            Take a picture, get a bowler that looks like you. Then make it yours: your hair, your glasses, your
            shirt, your strike dance. It will be waiting on the scoreboard when the first Dux lanes open.
          </p>
          <BowlerLineup />
          <div className="btnrow">
            <Link className="btn primary" href="/build">Build your bowler</Link>
          </div>
        </div>
      </section>

      <section>
        <div className="wrap">
          <p className="eyebrow">What we are building</p>
          <h2 className="stripe sec">One machine. Every game. A whole platform.</h2>
          <hr className="rule" />
          <BuildBox />
        </div>
      </section>

      <section className="tight">
        <div className="wrap">
          <p className="eyebrow">Where we are</p>
          <h2 className="stripe sec">Design done. Patents filed. Prototype next.</h2>
          <hr className="rule" />
          <p className="lede">Tap a stage to see what it involves.</p>
          <Timeline />
        </div>
      </section>

      <section>
        <div className="wrap">
          <div className="card" style={{ borderColor: 'var(--accent-line)' }}>
            <p className="eyebrow">Founding partner program</p>
            <h3 className="stripe sub" style={{ marginTop: 6 }}>We are looking for the first alleys</h3>
            <p className="lede">
              We are selecting a small group of duckpin and tenpin houses to pilot the Dux Setter on a few lanes,
              supported and shaped by their feedback. Whatever games your house runs, tell us what you have today
              and what you would add. And if you bowl, vote for the game you want on your lane.
            </p>
            <div className="btnrow" style={{ marginTop: 18 }}>
              <Link className="btn primary" href="/alleys#questionnaire">Tell us about your alley</Link>
              <Link className="btn" href="/bowlers#signup">Vote for your game</Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
