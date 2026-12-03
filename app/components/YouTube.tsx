'use client';
import { useEffect, useRef, useState } from 'react';
import { Video, clock, poster } from '../lib/videos';

export function PlayIcon() {
  return (
    <svg viewBox="0 0 12 14" aria-hidden="true" focusable="false">
      <path d="M1 .8 11.2 7 1 13.2Z" />
    </svg>
  );
}

// A YouTube video that costs nothing until it is played: the poster comes from this site, and the
// player (YouTube's privacy-enhanced embed) is created only when a visitor presses play or a chapter.
export default function YouTube({
  video,
  startAt = 0,
  startOn = false,
  sizes = '(max-width: 860px) 100vw, 640px',
  onPlay,
}: {
  video: Video;
  startAt?: number;
  startOn?: boolean;
  sizes?: string;
  onPlay?: () => void;
}) {
  const [on, setOn] = useState(startOn);
  const [at, setAt] = useState(startAt);
  const [n, setN] = useState(0);
  const frame = useRef<HTMLIFrameElement>(null);

  // Hand keyboard focus to the player once a visitor has asked for it.
  useEffect(() => {
    if (on) frame.current?.focus();
  }, [on, n]);

  function play(t: number) {
    setAt(t);
    setN((x) => x + 1);
    setOn(true);
    onPlay?.();
  }

  const q = new URLSearchParams({ autoplay: '1', rel: '0', playsinline: '1' });
  if (at > 0) q.set('start', String(at));
  const dur = clock(video.secs);

  return (
    <div className="yt">
      <div className="yt-frame">
        {on ? (
          <iframe
            key={n}
            ref={frame}
            src={`https://www.youtube-nocookie.com/embed/${video.id}?${q}`}
            title={video.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        ) : (
          <button
            type="button"
            className="yt-poster"
            onClick={() => play(at)}
            aria-label={at > 0 ? `Play ${video.title} from ${clock(at)}` : `Play ${video.title} (${dur})`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={poster(video.key, 1280)}
              srcSet={`${poster(video.key, 640)} 640w, ${poster(video.key, 1280)} 1280w`}
              sizes={sizes}
              alt=""
              width={1280}
              height={720}
              loading="lazy"
              decoding="async"
            />
            <span className={`yt-cta${video.corner === 'right' ? ' r' : ''}`} aria-hidden="true">
              <i>
                <PlayIcon />
              </i>
              <b>{at > 0 ? `PLAY FROM ${clock(at)}` : 'PLAY'}</b>
              {at > 0 ? null : <span>{dur}</span>}
            </span>
          </button>
        )}
      </div>

      <div className="yt-meta">
        <p className="yt-title">{video.title}</p>
        <a className="yt-out" href={`https://www.youtube.com/watch?v=${video.id}`} target="_blank" rel="noopener noreferrer">
          Watch on YouTube
        </a>
      </div>

      {video.chapters && (
        <div className="yt-ch" role="group" aria-label="Chapters">
          <span className="yt-ch-h" aria-hidden="true">Chapters</span>
          {video.chapters.map((c) => (
            <button key={c.t} type="button" onClick={() => play(c.t)}>
              <b>{clock(c.t)}</b>
              {c.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
