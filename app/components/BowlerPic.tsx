'use client';
import { useEffect, useRef, useState } from 'react';
import type { Recipe } from '../lib/avatar';
import { drawBowler } from '../lib/bowler3d';

/** A bowler's face, drawn in the browser from their recipe once it scrolls into view. Without one: a plain pin. */
export default function BowlerPic({ recipe, size = 56 }: { recipe: Recipe | null; size?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [src, setSrc] = useState('');
  const key = recipe ? JSON.stringify(recipe) : '';
  useEffect(() => {
    if (!key || !ref.current) return;
    let on = true;
    const io = new IntersectionObserver(
      (seen) => {
        if (!seen.some((e) => e.isIntersecting)) return;
        io.disconnect();
        drawBowler(JSON.parse(key), { size: size * 2 }).then((u) => on && setSrc(u), () => {});
      },
      { rootMargin: '160px' }
    );
    io.observe(ref.current);
    return () => { on = false; io.disconnect(); };
  }, [key, size]);
  return (
    <span ref={ref} className="bowlerpic" style={{ width: size, height: size }} aria-hidden="true">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" width={size} height={size} />
      ) : (
        <svg viewBox="0 0 24 24" width={size * 0.5} height={size * 0.5} fill="currentColor"><path d="M12 2c-1.9 0-3 1.5-3 3.3 0 1.5.9 2.6.9 4.2 0 2.1-2.4 3.7-2.4 7 0 2.3.8 4.1 1.7 5.5h5.6c.9-1.4 1.7-3.2 1.7-5.5 0-3.3-2.4-4.9-2.4-7 0-1.6.9-2.7.9-4.2C15 3.5 13.9 2 12 2z" /></svg>
      )}
    </span>
  );
}
