'use client';
import { useEffect, useId, useRef, useState } from 'react';
import YouTube from './YouTube';
import { VIDEOS, VideoKey, WATCH_EVENT, WatchDetail, clock, poster } from '../lib/videos';

// One large player with a list of videos beside it (below it on phones). Picking a video plays it.
// Other parts of the page can cue a video, optionally from a chapter, with the WATCH_EVENT event, and a
// link to #watch-<key> opens the page with that video selected.
export default function VideoPlaylist({ keys, initial, label }: { keys: VideoKey[]; initial: VideoKey; label: string }) {
  const [sel, setSel] = useState<VideoKey>(initial);
  const [cue, setCue] = useState({ n: 0, on: false, t: 0 });
  const [playing, setPlaying] = useState(false);
  const main = useRef<HTMLDivElement>(null);
  const pid = useId();
  const list = keys.join(',');

  function reveal() {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    main.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'nearest' });
  }

  function show(k: VideoKey, t = 0) {
    setSel(k);
    setCue((c) => ({ n: c.n + 1, on: true, t }));
    setPlaying(true);
    reveal();
  }

  useEffect(() => {
    const ks = list.split(',');
    function onWatch(e: Event) {
      const d = (e as CustomEvent<WatchDetail>).detail;
      if (!d || !ks.includes(d.video)) return;
      e.preventDefault();
      setSel(d.video);
      setCue((c) => ({ n: c.n + 1, on: true, t: d.start ?? 0 }));
      setPlaying(true);
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      main.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'nearest' });
    }
    function fromHash() {
      const m = /^#watch-([a-z]+)$/.exec(window.location.hash);
      if (!m || !ks.includes(m[1])) return;
      setSel(m[1] as VideoKey);
      setCue((c) => ({ n: c.n + 1, on: false, t: 0 }));
      setPlaying(false);
      main.current?.scrollIntoView({ block: 'nearest' });
    }
    fromHash();
    window.addEventListener(WATCH_EVENT, onWatch);
    window.addEventListener('hashchange', fromHash);
    return () => {
      window.removeEventListener(WATCH_EVENT, onWatch);
      window.removeEventListener('hashchange', fromHash);
    };
  }, [list]);

  return (
    <div className="vp">
      <div className="vp-main" ref={main} id={pid}>
        <YouTube
          key={`${sel}-${cue.n}`}
          video={VIDEOS[sel]}
          startOn={cue.on}
          startAt={cue.t}
          sizes="(max-width: 860px) 100vw, 660px"
          onPlay={() => setPlaying(true)}
        />
      </div>
      <ul className="vp-list" aria-label={label}>
        {keys.map((k) => {
          const v = VIDEOS[k];
          const here = k === sel;
          return (
            <li key={k}>
              <button
                type="button"
                aria-current={here ? 'true' : undefined}
                aria-controls={pid}
                style={{ ['--gc' as string]: v.color } as React.CSSProperties}
                onClick={() => (here && playing ? reveal() : show(k))}
              >
                <span className="vp-thumb">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={poster(k, 640)} alt="" width={640} height={360} loading="lazy" decoding="async" />
                  <span className="vp-time">{clock(v.secs)}</span>
                </span>
                <span className="vp-txt">
                  <span className="vp-name">{v.name}</span>
                  <span className="vp-line">{v.line}</span>
                  {here && <span className="vp-on">Now showing</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
