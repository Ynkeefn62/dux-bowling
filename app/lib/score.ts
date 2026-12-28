// A score somebody shared from Dux Lanes. The link holds the game and the pins (public/play/scorecode.js); this reads it for the page and
// for the picture that shows up when the link is posted. Nothing is looked up, so there is nothing to look up about anybody.
import { decode, preset, tell } from '../../public/play/scorecode.js';

export type Score = {
  code: string; form: string; mode: string; again: string; scene: 'lane' | 'green' | 'road' | 'town';
  big: string; title: string; said: string; sub: string; place: string; won: boolean; game: string; dare: string;
  cells: { marks: string[]; sum: number | null }[];
};

export function readScore(raw: string): Score | null {
  let code = '';
  try { code = decodeURIComponent(raw); } catch { return null; }
  const d = decode(code) as (Record<string, unknown> & { form: string; mode: string }) | null;
  if (!d) return null;
  const t = tell(d as Parameters<typeof tell>[0]) as Omit<Score, 'code' | 'form' | 'mode' | 'again' | 'scene'>;
  const scene = ({ trip: 'road', ville: 'town', golf: 'green' } as Record<string, Score['scene']>)[d.mode] ?? 'lane';
  return { ...t, code, form: d.form, mode: d.mode, again: `/play?game=${preset(d as Parameters<typeof preset>[0])}`, scene };
}
/** "In duckpin", for under a big number. */
export const under = (s: Score) => s.title.replace(/^[\d,$]+ (points )?in /, 'in ').replace(/^./, (c) => c.toUpperCase());
