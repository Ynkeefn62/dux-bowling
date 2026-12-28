import { ImageResponse } from 'next/og';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readScore, under } from '../../../lib/score';

// What a shared score looks like in a feed. Drawn when the link is first opened and then kept by the CDN: a link never changes.
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = 'A score from Dux Lanes, bowling in your browser';

const INK = '#12172e', CREAM = '#fbeed1', NIGHT = '#141a30', DEEP = ['#a4451a', '#d96a29', '#e8834a', '#f3c63f'], GOLD = ['#8a5a12', '#b97e1c', '#dc9a27', '#f3c63f'];
// Spelled out one by one, so the build can see which files this needs and ships them with it.
const ART = {
  lane: () => readFile(join(process.cwd(), 'public/play/art/score-lane.png')),
  green: () => readFile(join(process.cwd(), 'public/play/art/score-green.png')),
  road: () => readFile(join(process.cwd(), 'public/play/art/score-road.png')),
  town: () => readFile(join(process.cwd(), 'public/play/art/score-town.png')),
};
const readFace = () => readFile(join(process.cwd(), 'assets/score/Nunito-700.woff'));
const readLetters = () => readFile(join(process.cwd(), 'assets/score/letters.json'), 'utf8'); // Dux Stripe Solid as outlines: { letter: [width, path] }, 1000 to the em

/** Chunky letters with sides, the way the lane screens draw them. depth: how far back the sides go. */
function chunky(letters: Record<string, [number, string]>, id: string, text: string, cx: number, base: number, px: number, { face = CREAM, sides = DEEP, depth = 0.1, edge = 0.05 } = {}) {
  let x = 0;
  const shapes = [...text].map((ch) => { const [w, d] = letters[ch] ?? [300, '']; const s = `<path transform="translate(${x} 0)" d="${d}"/>`; x += w; return s; }).join('');
  const k = px / 1000, left = cx - (x * k) / 2 + px * 0.05, n = depth ? Math.max(4, Math.round((depth * px) / 2)) : 0;
  const at = (i: number, paint: string) => { const o = n ? (i / n) * depth * px : 0; return `<use href="#${id}" transform="translate(${(left + o).toFixed(1)} ${(base + o).toFixed(1)}) skewX(-8) scale(${k.toFixed(5)})" ${paint}/>`; };
  const ring = (w: number) => `fill="${INK}" stroke="${INK}" stroke-width="${w}" stroke-linejoin="round"`;
  let out = `<defs><g id="${id}">${shapes}</g></defs>`;
  for (let i = n; i >= 0; i -= 2) out += at(i, ring(edge * 2000));
  for (let i = n; i > 0; i--) out += at(i, `fill="${sides[Math.min(3, Math.floor(((i - 1) / n) * 4))]}"`);
  return out + (n ? at(0, ring(38)) : '') + at(0, `fill="${face}"`);
}

export default async function Image({ params }: { params: Promise<{ code: string }> }) {
  const s = readScore((await params).code);
  const [back, face, raw] = await Promise.all([ART[s?.scene ?? 'lane'](), readFace(), readLetters()]);
  const letters = JSON.parse(raw) as Record<string, [number, string]>, big = (s?.big ?? 'Come bowl').toUpperCase(), wide = [...big].reduce((a, ch) => a + (letters[ch]?.[0] ?? 300), 0);
  const px = Math.min(270, Math.round(700000 / wide));
  const words = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="490" viewBox="0 0 1200 490">${chunky(letters, 'a', 'DUX LANES', 410, 72, 46, { depth: 0 , edge: 0.09 })}${chunky(letters, 'b', big, 410, 226 + px * 0.36, px, s?.won ? { face: '#fff0b0', sides: GOLD } : {})}</svg>`;
  const cells = s?.cells.slice(0, 10) ?? [], long = (s?.cells.length ?? 0) > 10;
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', position: 'relative', fontFamily: 'Read', background: NIGHT }}>
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img src={`data:image/png;base64,${back.toString('base64')}`} width={1200} height={630} style={{ position: 'absolute', left: 0, top: 0 }} />
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img src={`data:image/svg+xml;base64,${Buffer.from(words).toString('base64')}`} width={1200} height={490} style={{ position: 'absolute', left: 0, top: 0 }} />
        <div style={{ position: 'absolute', left: 10, top: 394, width: 800, display: 'flex', justifyContent: 'center' }}>
          <div style={{ display: 'flex', flexDirection: 'column', background: '#e8834a', borderRadius: 8, overflow: 'hidden' }}>
            <div style={{ display: 'flex', background: NIGHT, color: CREAM, fontSize: 38, padding: '9px 34px 12px' }}>{s ? under(s) : 'Bowling in your browser'}</div>
            <div style={{ display: 'flex', height: 7 }} />
          </div>
        </div>
        <div style={{ position: 'absolute', left: 0, top: 490, width: 1200, height: 140, display: 'flex', flexDirection: 'column', background: NIGHT }}>
          <div style={{ display: 'flex', flexDirection: 'column' }}>{DEEP.map((c) => <div key={c} style={{ width: 1200, height: 5, background: c, display: 'flex' }} />)}</div>
          <div style={{ display: 'flex', alignItems: 'center', height: 120, padding: '0 34px', justifyContent: 'space-between' }}>
            {cells.length && !long ? (
              <div style={{ display: 'flex' }}>
                {cells.map((c, i) => {
                  const hit = c.marks.some((m) => m === 'X' || m === '/'), t = c.marks.join(' ').replace(/–/g, '-');
                  return (
                    <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', width: cells.length > 5 ? 74 : 112, height: 88, marginRight: 6, borderRadius: 9, background: hit ? '#54392f' : '#262d49', color: hit ? '#f3c63f' : CREAM }}>
                      <div style={{ display: 'flex', fontSize: cells.length <= 5 ? 25 : t.length > 5 ? 19 : t.length > 4 ? 21 : 25 }}>{t || ' '}</div>
                      <div style={{ display: 'flex', fontSize: 25, color: '#aab3d8' }}>{c.sum ?? ' '}</div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div style={{ display: 'flex', color: CREAM, fontSize: 36 }}>{s ? [s.place, s.sub].filter(Boolean).join('. ') : 'Twelve lanes, seven ways to bowl'}</div>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
              <div style={{ display: 'flex', color: '#f3c63f', fontSize: 34 }}>{s?.dare ?? 'Free to play'}</div>
              <div style={{ display: 'flex', color: CREAM, fontSize: 24 }}>duxbowling.com/play</div>
            </div>
          </div>
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: 'Read', data: face, weight: 700, style: 'normal' }], headers: { 'Cache-Control': 'public, max-age=86400, s-maxage=31536000, stale-while-revalidate=604800' } },
  );
}
