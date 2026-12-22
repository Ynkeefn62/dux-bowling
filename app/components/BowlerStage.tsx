'use client';
import { useEffect, useRef, useState } from 'react';
import type { Recipe } from '../lib/avatar';
import { backdropOf, loadEngine } from '../lib/bowler3d';

const MOVES: [string, string][] = [['roll', 'Roll'], ['strike', 'Strike'], ['spare', 'Spare'], ['gutter', 'Gutter'], ['turkey', 'Turkey']];

/** One bowler, live on the lane. Drag to turn, tap to see what they do when they roll one. Give it a key to change bowlers. */
export default function BowlerStage({ recipe, name, hello = 'wave' }: { recipe: Recipe; name: string; hello?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const play = useRef<(id: string) => void>(() => {});
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');

  useEffect(() => {
    let gone = false, tidyUp = () => {};
    loadEngine().then((E) => {
      const el = box.current, cv = canvas.current;
      if (gone || !el || !cv) return;
      const stage = new E.Stage(cv), avatar = E.buildAvatar(recipe, { pose: recipe.pose });
      let turn = -0.25, frame = 0, spin = 0, last = 0;
      stage.zoom = 0.94;
      stage.room = 0.3; // headroom for jumps, always there, so the camera never moves
      stage.setAvatar(avatar);
      stage.setTurn(turn);
      const draw = () => stage.render();
      const fit = () => {
        const { width, height } = el.getBoundingClientRect();
        if (!width || !height) return;
        stage.setSize(width, height);
        stage.setBackdrop(E.BACKDROPS[backdropOf(E, recipe)], Math.round(width), Math.round(height));
        stage.frame('full');
        draw();
      };
      const watch = new ResizeObserver(fit);
      watch.observe(el);

      play.current = (id) => {
        cancelAnimationFrame(frame);
        const clip = E.CLIPS[id];
        if (!clip) return;
        avatar.userData.prepare(id);
        const from = performance.now(), length = clip.loop ? clip.dur * 2 : clip.dur;
        const step = () => {
          const t = (performance.now() - from) / 1000;
          if (t < length) avatar.userData.setTime(id, clip.loop ? t % clip.dur : t);
          else avatar.userData.setPose(recipe.pose);
          stage.dirty();
          draw();
          if (t < length) frame = requestAnimationFrame(step);
        };
        step();
      };
      const glide = () => {
        if (Math.abs(spin) < 0.0008) return;
        turn += spin; spin *= 0.92; stage.setTurn(turn); draw(); frame = requestAnimationFrame(glide);
      };
      let from: [number, number] | null = null, moved = false, next = 0;
      const down = (e: PointerEvent) => { from = [e.clientX, e.clientY]; moved = false; spin = 0; cv.setPointerCapture(e.pointerId); };
      const move = (e: PointerEvent) => {
        if (!from) return;
        const dx = e.clientX - from[0];
        if (!moved && Math.abs(dx) < 6) return;
        moved = true; from = [e.clientX, e.clientY]; spin = dx * 0.011; turn += spin; last = e.timeStamp; stage.setTurn(turn); draw();
      };
      const up = (e: PointerEvent) => {
        if (!from) return;
        from = null;
        if (!moved) play.current(MOVES[next++ % MOVES.length][0]);
        else if (e.timeStamp - last < 60) glide();
      };
      const cancel = () => { from = null; };
      cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', cancel);
      tidyUp = () => { cancelAnimationFrame(frame); watch.disconnect(); stage.dispose(); play.current = () => {}; };
      fit();
      setState('ready');
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) setTimeout(() => !gone && play.current(hello), 350);
    }).catch((e) => { console.error(e); if (!gone) setState('failed'); });
    return () => { gone = true; tidyUp(); };
    // A new bowler gets a new stage (see key), so this runs once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="lane">
      <div className="lane-view" ref={box}>
        <canvas ref={canvas} role="img" aria-label={`${name}, standing on the lane`} />
        {state !== 'ready' && <p className="lane-wait">{state === 'loading' ? 'Setting the pins…' : "This browser can't show the 3D bowler. Try Safari or Chrome on a newer phone."}</p>}
      </div>
      <div className="moves" role="group" aria-label="See your bowler move">
        {MOVES.map(([id, label]) => (
          <button key={id} type="button" disabled={state !== 'ready'} onClick={() => play.current(id)}>{label}</button>
        ))}
      </div>
    </div>
  );
}
