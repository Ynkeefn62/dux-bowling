'use client';
import { useEffect, useRef } from 'react';
import type { Bowler } from '../lib/account';

/** What the game needs to know about whoever is signed in. */
export type Player = { first: string; bowlers: Bowler[]; play: object | null } | null;

// Everything the game loads first, listed so the browser can fetch it all at once.
const PARTS = ['/play/main.js', '/play/compat.js', '/play/alley.js', '/play/people.js', '/play/theme.js', '/play/forms.js', '/play/rules.js', '/play/sim.js', '/play/throws.js', '/play/rewards.js', '/play/controls.js', '/play/sound.js', '/play/table.js', '/play/net.js', '/play/house.js', '/play/bots.js', '/play/sheets.js', '/play/dom.js', '/play/ads.js', '/play/simulate.js', '/play/show.js', '/play/scenes.js', '/play/toons.js', '/play/luck.js', '/play/trip.js', '/play/ville.js', '/play/words.js', '/play/boardart.js', '/play/tabletop.js', '/play/road.js', '/play/town.js', '/play/scorecode.js', '/play/share.js', '/play/vendor/qr.js', '/avatar/engine.js', '/avatar/vendor/three.js', '/avatar/registry.js', '/avatar/sculpt.js', '/avatar/body.js', '/avatar/head.js', '/avatar/face.js', '/avatar/hair.js', '/avatar/wear.js', '/avatar/motion.js', '/avatar/stage.js'];

/** The game itself is plain JavaScript in public/play. This puts it on the page and takes it off again. */
export default function Lanes({ screen, me = null, lane = '', game = '' }: { screen: 'play' | 'tv'; me?: Player; lane?: string; game?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const start = useRef({ screen, me, lane, game });
  useEffect(() => {
    let off: (() => void) | undefined, gone = false;
    const url = '/play/main.js';
    import(/* webpackIgnore: true */ /* turbopackIgnore: true */ url).then((m) => { if (!gone && box.current) off = m.mount(box.current, start.current); }, (e) => {
      console.error('[play]', e);
      if (box.current && !gone) box.current.textContent = "This browser can't run the game. Try the latest Chrome, Safari or Edge.";
    });
    return () => { gone = true; off?.(); };
  }, []);
  return (
    <>
      <link rel="stylesheet" href="/play/play.css" precedence="default" />
      {PARTS.map((p) => <link key={p} rel="modulepreload" href={p} />)}
      <main className="lanes">
        <h1 className="lanes-title">{screen === 'tv' ? 'Dux Lanes on your TV' : 'Dux Lanes: bowl online'}</h1>
        <div ref={box} className="lanes-box" />
        <noscript><p>Dux Lanes needs JavaScript to run.</p></noscript>
      </main>
    </>
  );
}
