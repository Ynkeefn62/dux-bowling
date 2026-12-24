import type { Metadata } from 'next';
import Link from 'next/link';
import Lineup from '../components/Lineup';
import GameExplorer from '../components/GameExplorer';
import CompareTable from '../components/CompareTable';
import VideoPlaylist from '../components/VideoPlaylist';
import { SOURCES } from '../lib/games';
import { EXPLAINERS } from '../lib/videos';

export const metadata: Metadata = {
  title: 'The games',
  description:
    'Tenpin, duckpin, rubber band duckpin, candlepin, five-pin, nine-pin and Texas nine-pin: seven ways to bowl, and what makes each one its own.',
};

const HARD = [
  { num: '15 3/4 in', lab: 'The tallest pin, a candlepin. The shortest, a duckpin, is about 9 1/2 in.' },
  { num: '16 lb', lab: 'The heaviest ball, in tenpin. A candlepin ball weighs under 2 1/2 lb.' },
  { num: '3 shapes', lab: 'Racks of 10 pins in a triangle, 5 in a V and 9 in a diamond.' },
  { num: '3 rules', lab: 'For fallen pins: clear them, leave them live (candlepin), or hold them out until all nine fall (nine-pin).' },
];

export default function GamesPage() {
  return (
    <main>
      <section>
        <div className="wrap">
          <p className="eyebrow">The games</p>
          <h1 className="stripe sec" style={{ fontSize: 'clamp(30px,6vw,48px)' }}>
            Bowling isn&apos;t one game
          </h1>
          <hr className="rule" />
          <p className="lede">
            Ask a bowler in Baltimore, Boston, Toronto, Montreal, Munich and the Texas Hill Country what bowling
            is, and you will get six different answers. Each game has its own pins, its own ball, its own rules
            and its own loyal crowd. Here they are side by side, drawn to the same scale.
          </p>
          <div style={{ marginTop: 26 }}>
            <Lineup />
          </div>
          <div className="btnrow" style={{ marginTop: 22 }}>
            <Link className="btn primary play" href="/play">Try them all online</Link>
          </div>
        </div>
      </section>

      <section className="tight anchor" id="watch">
        <div className="wrap">
          <p className="eyebrow">Watch</p>
          <h2 className="stripe sec" style={{ fontSize: 'clamp(22px,4.4vw,32px)' }}>
            Every game, explained
          </h2>
          <hr className="rule" />
          <p className="lede">
            Five narrated videos, four to six minutes each: the history, where it&apos;s played, the rules, how to
            keep score and the record. The duckpin video includes rubber band duckpin, and the nine-pin video
            includes Texas nine-pin.
          </p>
          <div style={{ marginTop: 20 }}>
            <VideoPlaylist keys={EXPLAINERS} initial="duckpin" label="Bowling explainer videos" />
          </div>
        </div>
      </section>

      <section className="tight">
        <div className="wrap">
          <p className="eyebrow">Up close</p>
          <h2 className="stripe sec" style={{ fontSize: 'clamp(22px,4.4vw,32px)' }}>
            What makes each one its own
          </h2>
          <hr className="rule" />
          <p className="lede">
            Pick a game to see its rack from above, how a frame works, and the rules that trip up newcomers.
          </p>
          <div style={{ marginTop: 20 }}>
            <GameExplorer />
          </div>
        </div>
      </section>

      <section className="tight">
        <div className="wrap">
          <p className="eyebrow">Side by side</p>
          <h2 className="stripe sec" style={{ fontSize: 'clamp(22px,4.4vw,32px)' }}>
            All seven at a glance
          </h2>
          <hr className="rule" />
          <div style={{ marginTop: 18 }}>
            <CompareTable />
          </div>
        </div>
      </section>

      <section className="tight">
        <div className="wrap">
          <p className="eyebrow">Why it&apos;s hard</p>
          <h2 className="stripe sec" style={{ fontSize: 'clamp(22px,4.4vw,32px)' }}>
            One machine, seven sets of rules
          </h2>
          <hr className="rule" />
          <p className="lede">
            Pinsetters are built around a single game, which is why most lanes can only ever offer one. Setting
            all seven means handling every one of these differences, and getting each game&apos;s rules exactly
            right.
          </p>
          <div className="stats" style={{ marginTop: 20 }}>
            {HARD.map((s) => (
              <div className="stat" key={s.num}>
                <div className="num">{s.num}</div>
                <span className="lab">{s.lab}</span>
              </div>
            ))}
          </div>

          <div className="card" style={{ marginTop: 22, borderColor: 'var(--accent-line)' }}>
            <div className="origin">
              <div className="yr">1973</div>
              <div>
                <h3 className="stripe sub">We started with duckpin</h3>
                <p className="lede" style={{ maxWidth: 'none' }}>
                  Dux Bowling began as a plan to save one game. No one has built a freestanding duckpin
                  pinsetter since 1973, and the houses that remain keep theirs running on salvaged parts. The
                  more we learned, the clearer the bigger problem became: every game on this page is tied to
                  whatever machine its lane was built with.
                </p>
                <p className="lede" style={{ maxWidth: 'none', marginTop: 12 }}>
                  So we are building one pinsetter that lets an alley, and its bowlers, choose the game on the
                  lane, with each game played by its own rules. Our first prototype runs duckpin and tenpin.
                  The rest follow.
                </p>
              </div>
            </div>
            <div className="btnrow" style={{ marginTop: 20 }}>
              <Link className="btn primary" href="/bowlers#signup">Vote for your game</Link>
              <Link className="btn" href="/alleys#questionnaire">Tell us what your alley runs</Link>
            </div>
          </div>
        </div>
      </section>

      <section className="tight">
        <div className="wrap">
          <p className="eyebrow">Sources</p>
          <p className="lede" style={{ fontSize: 14.5, marginTop: 8 }}>
            Equipment and rules come from each game&apos;s governing body where one exists, and from published
            histories where one does not. Pin outlines in the drawings are simplified.
          </p>
          <ul style={{ margin: '12px 0 0 18px', color: 'var(--dim)', fontSize: 14, lineHeight: 1.9 }}>
            {SOURCES.map((s) => (
              <li key={s.href}>
                <a href={s.href} target="_blank" rel="noopener noreferrer" style={{ borderBottom: '1px solid var(--line)' }}>
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </main>
  );
}
