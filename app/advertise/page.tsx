import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Advertise in Dux Lanes',
  description: 'Put your name on the walls of a twelve-lane bowling alley people play in their browsers and on their TVs. Spots open in 2027.',
  alternates: { canonical: '/advertise' },
};

const SPOTS = [
  { name: 'Beside the pins', body: 'The two panels on either side of the bowler’s own pins. They are in view while people line up, and close up on every ball.' },
  { name: 'On the walls', body: 'Tall posters along both side walls, there for the whole game and best on a TV.' },
  { name: 'On the scoreboards', body: 'The screens over any lane that is open, at eye level down the whole house.' },
  { name: 'With the final score', body: 'A card people can tap when the game ends. It opens your website.' },
];
const MAIL = 'mailto:andrew@duxbowling.com?subject=Advertising%20in%20Dux%20Lanes%20in%202027&body=Business%20name%3A%0AWebsite%3A%0AWhat%20you%27d%20like%20bowlers%20to%20know%3A%0A';

export default function AdvertisePage() {
  return (
    <main className="sell">
      <section>
        <div className="wrap">
          <h1 className="stripe sec" style={{ fontSize: 'clamp(30px,6vw,48px)' }}>Your name in our alley</h1>
          <hr className="rule" />
          <p className="lede">
            <Link className="txt" href="/play">Dux Lanes</Link> is a free bowling game on this site: twelve lanes, seven ways to bowl, on
            phones, computers and TVs. Like any good alley, it has signs on the walls. Sponsor spots open in 2027, and one
            of them can be yours.
          </p>
          <div className="btnrow" style={{ marginTop: 20 }}>
            <a className="btn primary" href={MAIL}>Ask about a 2027 spot</a>
            <Link className="btn" href="/play">See the alley</Link>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="shot" src="/play/art/spots.jpg" width={1600} height={900} alt="The Dux Lanes alley with sponsor panels beside the pins, posters on the walls and scoreboard screens" />
        </div>
      </section>
      <section className="tight">
        <div className="wrap">
          <h2 className="stripe sec">Four kinds of spot</h2>
          <hr className="rule" />
          <div className="grid g2">
            {SPOTS.map((s) => (
              <div key={s.name} className="card tile"><b>{s.name}</b><span>{s.body}</span></div>
            ))}
          </div>
        </div>
      </section>
      <section className="tight">
        <div className="wrap">
          <h2 className="stripe sec">How it works</h2>
          <hr className="rule" />
          <div className="legal" style={{ maxWidth: 720 }}>
            <ul>
              <li><b>What to send:</b> your logo, one short line, and where a tap should go. We make the signs.</li>
              <li><b>What you hear back:</b> how many times your signs were seen and tapped each day.</li>
              <li><b>What we won&apos;t do:</b> follow anyone around. We count views, not people, and never use tracking cookies.</li>
              <li><b>What fits:</b> kids bowl here too, so no alcohol, tobacco, gambling, politics or anything meant for adults. Every paid sign says Sponsor.</li>
            </ul>
          </div>
        </div>
      </section>
    </main>
  );
}
