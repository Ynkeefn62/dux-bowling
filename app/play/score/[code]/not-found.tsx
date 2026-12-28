import Link from 'next/link';

export default function NoScore() {
  return (
    <main>
      <section>
        <div className="wrap">
          <h1 className="stripe sec" style={{ fontSize: 'clamp(26px,5vw,40px)' }}>That score link doesn&apos;t open</h1>
          <hr className="rule" />
          <p className="lede">Part of it may have been cut off when it was copied. The lanes are open, though.</p>
          <div className="btnrow" style={{ marginTop: 20 }}><Link className="btn primary play" href="/play">Come bowl</Link></div>
        </div>
      </section>
    </main>
  );
}
