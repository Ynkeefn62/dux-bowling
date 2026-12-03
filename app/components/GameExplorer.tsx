'use client';
import { useRef, useState } from 'react';
import DeckPlan from './DeckPlan';
import { PlayIcon } from './YouTube';
import { GAME_KEYS, GAMES, GameKey } from '../lib/games';
import { GAME_VIDEO, VIDEOS, WATCH_EVENT, WatchDetail, clock } from '../lib/videos';

const CAPTION: Record<GameKey, string> = {
  tenpin: 'Seen from above, to scale. Pins 12 in apart, head pin nearest you.',
  duckpin: 'Same triangle as tenpin, smaller pins. The gap between two pins is almost 8 in.',
  rbduck: 'The dark ring is the rubber band, which makes each pin 5 in across.',
  candlepin: 'Pins 4 and 7 are down. Wood behind the deadwood line stays live for the next ball.',
  fivepin: 'Numbers are point values. A full rack is worth 15.',
  ninepin: 'A square on its diagonal, 1,000 mm (39 3/8 in) from front pin to back. K is the king.',
  texas9: 'The red king stands in the middle; leave it standing for 12. Spacing is not published, so the shape is drawn, not the distances.',
};

export default function GameExplorer({ initial = 'duckpin' }: { initial?: GameKey }) {
  const [key, setKey] = useState<GameKey>(initial);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const g = GAMES[key];
  const gc = { ['--gc' as string]: `var(--v-${key})` } as React.CSSProperties;
  const w = GAME_VIDEO[key];
  const wv = VIDEOS[w.video];

  // Cue the video in the page's playlist; if no playlist answers, the link's own href is followed.
  function watch(e: React.MouseEvent) {
    const detail: WatchDetail = { video: w.video, start: w.start };
    const handled = !window.dispatchEvent(new CustomEvent(WATCH_EVENT, { detail, cancelable: true }));
    if (handled) e.preventDefault();
  }

  function onKey(e: React.KeyboardEvent, i: number) {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (i + step + GAME_KEYS.length) % GAME_KEYS.length;
    setKey(GAME_KEYS[next]);
    tabs.current[next]?.focus();
  }

  return (
    <div className="exhibit bsg gx" style={gc}>
      <div className="exhibit-head" style={{ marginBottom: 4 }}>
        <span className="eyebrow">Pick a game</span>
      </div>
      <div className="gamepick gx-tabs" role="tablist" aria-label="Forms of bowling">
        {GAME_KEYS.map((k, i) => (
          <button
            key={k}
            ref={(el) => { tabs.current[i] = el; }}
            role="tab"
            id={`gx-tab-${k}`}
            aria-controls="gx-panel"
            aria-selected={k === key}
            tabIndex={k === key ? 0 : -1}
            data-on={k === key ? '1' : '0'}
            style={{ ['--gc' as string]: `var(--v-${k})` } as React.CSSProperties}
            onClick={() => setKey(k)}
            onKeyDown={(e) => onKey(e, i)}
          >
            <i aria-hidden="true" />
            {GAMES[k].short}
          </button>
        ))}
      </div>

      <div id="gx-panel" role="tabpanel" aria-labelledby={`gx-tab-${key}`}>
        <div className="gx-body">
          <div className="gx-plan">
            <DeckPlan game={key} />
            <p className="cap">{CAPTION[key]}</p>
          </div>
          <div className="gx-fade" key={key}>
            <h3 className="stripe gx-name">{g.name}</h3>
            {g.aka && <p className="gx-aka">{g.aka}</p>}
            <p className="gx-stat">
              <b>{g.pins}</b> PINS<span className="sep">&middot;</span>
              {g.balls === 'No frames' ? 'NO FRAMES' : <><b>{g.balls}</b> {g.key === 'texas9' ? 'BALLS EACH' : 'BALLS'}</>}
            </p>
            <p className="gx-glance">{g.glance}</p>
            <p className="gx-read">{g.read}</p>
            <dl className="gx-facts">
              {g.facts.map((f) => (
                <div key={f.label} style={{ display: 'contents' }}>
                  <dt>{f.label}</dt>
                  <dd>{f.value}</dd>
                </div>
              ))}
            </dl>
            <a className="gx-watch" href={`/games#watch-${w.video}`} onClick={watch}>
              <i aria-hidden="true">
                <PlayIcon />
              </i>
              <span>
                <b>{w.label}</b>
                <em>
                  {w.start
                    ? `From ${clock(w.start)} in the ${wv.name.toLowerCase()} explainer`
                    : `Narrated video, ${clock(wv.secs)}`}
                </em>
              </span>
            </a>
          </div>
        </div>

        <div className="gx-nuance" key={`n-${key}`}>
          {g.nuances.map((n) => (
            <div className="n gx-fade" key={n.title}>
              <b>{n.title}</b>
              <span>{n.body}</span>
            </div>
          ))}
        </div>

        <div className="gx-meta">
          <div>
            <b>WHERE IT&apos;S PLAYED</b>
            <span>{g.where}</span>
          </div>
          <div>
            <b>WHO RUNS IT</b>
            <span>{g.body}</span>
          </div>
          <div>
            <b>WHAT SETS THE PINS TODAY</b>
            <span>{g.machines}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
