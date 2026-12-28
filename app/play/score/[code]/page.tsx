import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { readScore, under } from '../../../lib/score';

type Props = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = readScore((await params).code);
  if (!s) return { title: 'That score link doesn’t open', robots: { index: false } };
  const title = s.title, description = `${s.dare === 'Beat it' ? 'Think you can beat it?' : 'Think you can do it too?'} Dux Lanes is bowling in your browser: twelve lanes, seven ways to bowl, free on your phone, computer or TV.`;
  return { title, description, robots: { index: false }, openGraph: { title: `${title} on Dux Lanes`, description, url: `/play/score/${s.code}`, type: 'website', siteName: 'Dux Bowling' }, twitter: { card: 'summary_large_image', title: `${title} on Dux Lanes`, description } };
}

/** The page a shared score opens. It knows what fell, and nothing about who was bowling. */
export default async function ScorePage({ params }: Props) {
  const s = readScore((await params).code);
  if (!s) notFound();
  const golf = s.mode === 'golf', said = [s.place, ...s.game.split(', '), ...s.sub.split(', ')].filter(Boolean).map((x) => x.replace(/^./, (c) => c.toUpperCase()));
  return (
    <main>
      <section className="score">
        <div className="wrap">
          <div className={`score-hero ${s.scene}`}>
            <p className="score-brand">Dux Lanes</p>
            <h1><span className={`score-big${s.won ? ' won' : ''}`} style={{ fontSize: `min(${Math.round(120 / Math.max(3, s.big.length))}vw, ${Math.round(900 / Math.max(3.4, s.big.length))}px)` }}>{s.big}</span><span className="score-of">{under(s)}</span></h1>
          </div>
          <div className="score-next">
            <div className="score-facts">{[...new Set(said)].map((x) => <span key={x} className="chip">{x}</span>)}</div>
            <Link className="btn primary play" href={s.again}>{s.dare}</Link>
          </div>
          {s.cells.length ? (
            <div className={`score-sheet${s.cells.length > 5 ? ' long' : ''}`} role="table" aria-label="Score sheet" style={{ gridTemplateColumns: `repeat(${s.cells.length > 10 ? 9 : s.cells.length}, minmax(0, 1fr))` }}>
              {s.cells.map((c, i) => (
                <div key={i} role="cell" className={c.marks.some((m) => m === 'X' || m === '/') ? 'hit' : ''}>
                  <small>{golf ? `Hole ${i + 1}` : i + 1}</small><span>{c.marks.join(' ') || '\u00a0'}</span><b>{c.sum ?? '\u00a0'}</b>
                </div>
              ))}
            </div>
          ) : null}
          <h2 className="stripe score-dare">{s.dare === 'Beat it' ? 'Think you can beat it?' : 'Think you can do it too?'}</h2>
          <p className="lede">It takes one tap. Dux Lanes is bowling in your browser: flick the ball up the lane, or swing your phone like the real thing. It&apos;s free, and there&apos;s nothing to install.</p>
          <div className="btnrow" style={{ marginTop: 20 }}><Link className="btn" href="/games">See the seven ways to bowl</Link></div>
        </div>
      </section>
    </main>
  );
}
