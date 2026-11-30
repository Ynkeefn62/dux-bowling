'use client';
import { useId } from 'react';
import { GameKey, GAMES } from '../lib/games';

// Top-down pin deck, drawn to one scale for every game: the head pin nearest the bowler,
// pins as their widest top-view circle, the ball at true size in front of the rack.
// Geometry (inches) mirrors deck() in scripts/graphics/bsg_kit.py.

const S = 6; // px per inch, shared by every game so sizes compare honestly
const W = 400;
const H = 440;
const CX = W / 2;
// Head pin position: candlepin needs room in front for its deadwood line, 24 in ahead of the head pin.
const headY = (key: GameKey) => (key === 'candlepin' ? H - 34 - 24 * S : H - 36 - 18 * S);

type Pt = { x: number; y: number };

function triangle(): Pt[] {
  const s = 12;
  const p = (12 * Math.sqrt(3)) / 2;
  const out: Pt[] = [];
  for (let r = 0; r < 4; r++) for (let c = 0; c <= r; c++) out.push({ x: c * s - (r * s) / 2, y: r * p });
  return out; // pins 1..10, left to right in each row
}
const FIVE: Pt[] = [
  { x: -18, y: 31.177 }, { x: -9, y: 15.588 }, { x: 0, y: 0 }, { x: 9, y: 15.588 }, { x: 18, y: 31.177 },
];
const NINE: Pt[] = [
  [0, 0], [-250, 250], [250, 250], [-500, 500], [0, 500], [500, 500], [-250, 750], [250, 750], [0, 1000],
].map(([x, y]) => ({ x: x / 25.4, y: y / 25.4 }));

const PIN_D: Record<GameKey, number> = {
  tenpin: 4.766, duckpin: 4.125, rbduck: 4.125, candlepin: 2.937, fivepin: 4.188, ninepin: 4.33, texas9: 4.766,
};
const BAND_OD: Partial<Record<GameKey, number>> = { rbduck: 5.0, fivepin: 5.0 };
const BALL_D: Record<GameKey, number> = {
  tenpin: 8.5, duckpin: 5, rbduck: 5, candlepin: 4.5, fivepin: 5, ninepin: 6.3, texas9: 8.5,
};
const FIVE_VALUES = ['2', '3', '5', '3', '2'];

function layout(key: GameKey): Pt[] {
  if (key === 'fivepin') return FIVE;
  if (key === 'ninepin' || key === 'texas9') return NINE;
  return triangle();
}

const X = (x: number) => CX + x * S;

export default function DeckPlan({ game }: { game: GameKey }) {
  const HEAD_Y = headY(game);
  const Y = (y: number) => HEAD_Y - y * S;
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const g = GAMES[game];
  const pts = layout(game);
  const pinR = (PIN_D[game] / 2) * S;
  const band = BAND_OD[game];
  const ballR = (BALL_D[game] / 2) * S;
  const kingIdx = game === 'ninepin' || game === 'texas9' ? 4 : -1;
  const backY = Math.min(...pts.map((p) => Y(p.y))) - pinR - 16;
  const accent = `var(--v-${game})`;

  // spacing dimension: two adjacent pins in the back row (triangle), head to 3-pin (V), 1 to 9 (diamond)
  // (nine-pin's 1,000 mm front-to-back is given in the caption instead)
  let dim: { a: Pt; b: Pt; label: string } | null = null;
  if (g.rack === 'triangle') dim = { a: pts[6], b: pts[7], label: '12 in' };
  if (game === 'fivepin') dim = { a: pts[1], b: pts[3], label: '18 in' };

  const ballCy = Y(-15);
  const ballCx = game === 'candlepin' ? CX - 92 : CX;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t`} key={game}>
      <title id={`${uid}-t`}>{`${g.name}: ${g.pins} pins in a ${g.rack === 'v' ? 'V' : g.rack}, seen from above, with the ball drawn to the same scale`}</title>
      <defs>
        <radialGradient id={`${uid}-pin`} cx=".42" cy=".38" r=".7">
          <stop offset="0" style={{ stopColor: 'var(--pin-hi)' }} />
          <stop offset="1" style={{ stopColor: 'var(--pin-lo)' }} />
        </radialGradient>
        <radialGradient id={`${uid}-king`} cx=".42" cy=".38" r=".7">
          <stop offset="0" stopColor="#e0405a" />
          <stop offset="1" stopColor="#8f0b22" />
        </radialGradient>
        <radialGradient id={`${uid}-sheen`} cx=".36" cy=".3" r=".75">
          <stop offset="0" stopColor="#fff" stopOpacity=".55" />
          <stop offset=".4" stopColor="#fff" stopOpacity=".05" />
          <stop offset="1" stopColor="#000" stopOpacity=".3" />
        </radialGradient>
        <linearGradient id={`${uid}-deck`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--panel-2)' }} />
          <stop offset="1" style={{ stopColor: 'var(--panel)' }} />
        </linearGradient>
      </defs>

      {/* lane: boards running toward the pins, pit across the top */}
      <rect x="40" y="8" width={W - 80} height={H - 16} rx="10" fill={`url(#${uid}-deck)`} stroke="var(--line)" />
      {Array.from({ length: 13 }, (_, i) => 40 + ((W - 80) / 13) * (i + 0.5)).map((x) => (
        <line key={x} x1={x} x2={x} y1={backY + 10} y2={H - 9} stroke="var(--line)" strokeOpacity=".55" />
      ))}
      <rect x="40" y="8" width={W - 80} height={Math.max(0, backY - 2)} rx="10" fill="var(--line)" opacity=".55" />
      <text x={CX} y={Math.max(24, backY - 10)} textAnchor="middle" className="dp-label">PIT</text>

      {game === 'candlepin' && (
        <g className="gx-fade">
          <line x1="46" x2={W - 46} y1={Y(-24)} y2={Y(-24)} stroke="var(--dim)" strokeDasharray="6 5" strokeWidth="1.4" />
          <text x={W - 50} y={Y(-24) - 7} textAnchor="end" className="dp-label">DEADWOOD LINE</text>
          {/* pins 4 and 7 have fallen; one lies live on the deck where they stood */}
          <g transform={`translate(${X(-17)} ${Y(13)}) rotate(-70)`}>
            <rect x={-7.875 * S} y={-1.47 * S} width={15.75 * S} height={2.94 * S} rx={1.4 * S}
              fill={`url(#${uid}-pin)`} stroke="var(--pin-stroke)" />
          </g>
          <text x={X(-17)} y={Y(3)} className="dp-label" textAnchor="middle">LIVE WOOD</text>
        </g>
      )}

      {pts.map((p, i) => {
        if (game === 'candlepin' && (i === 3 || i === 6)) {
          return (
            <circle key={`${game}-${i}`} cx={X(p.x)} cy={Y(p.y)} r={pinR} fill="none"
              stroke="var(--dim)" strokeDasharray="3 3" className="gx-pop" />
          );
        }
        const king = i === kingIdx;
        const red = king && game === 'texas9';
        return (
          <g key={`${game}-${i}`} className="gx-pop" style={{ ['--i' as string]: i } as React.CSSProperties}>
            {band && <circle cx={X(p.x)} cy={Y(p.y)} r={(band / 2) * S} fill="var(--band)" />}
            <circle cx={X(p.x)} cy={Y(p.y)} r={pinR} fill={`url(#${uid}-${red ? 'king' : 'pin'})`}
              stroke={king && !red ? accent : 'var(--pin-stroke)'} strokeWidth={king && !red ? 2.4 : 1} />
            <text x={X(p.x)} y={Y(p.y) + 4.2} textAnchor="middle" className={game === 'candlepin' ? 'dp-num sm' : 'dp-num'}
              style={red ? { fill: '#fff' } : undefined}>
              {game === 'fivepin' ? FIVE_VALUES[i] : king ? 'K' : String(i + 1)}
            </text>
          </g>
        );
      })}

      {dim && (() => {
        const off = -pinR - 12; // just behind the pins, toward the pit
        const ax = X(dim.a.x), bx = X(dim.b.x), y = Y(dim.a.y) + off;
        return (
          <g className="gx-fade">
            <line x1={ax} x2={bx} y1={y} y2={y} stroke="var(--dim)" />
            <line x1={ax} x2={ax} y1={y - 4} y2={y + 4} stroke="var(--dim)" />
            <line x1={bx} x2={bx} y1={y - 4} y2={y + 4} stroke="var(--dim)" />
            <text x={(ax + bx) / 2} y={y - 6} textAnchor="middle" className="dp-dim">{dim.label}</text>
          </g>
        );
      })()}

      {game === 'duckpin' && (
        <g className="gx-fade">
          {/* the gap between the 2 and 3 pins is wider than the ball */}
          <circle cx={X(0)} cy={Y(10.392)} r={2.5 * S} fill="none" stroke={accent} strokeDasharray="4 3" strokeWidth="1.6" />
          <text x={X(0)} y={Y(10.392) + 2.5 * S + 14} textAnchor="middle" className="dp-dim">5 in ball fits the gap</text>
        </g>
      )}

      {game === 'texas9' && (
        <text x={CX} y={Y(-6.5)} textAnchor="middle" className="dp-dim">Shape shown; spacing not published</text>
      )}

      <g className="gx-pop" style={{ ['--i' as string]: pts.length } as React.CSSProperties}>
        <circle cx={ballCx} cy={ballCy} r={ballR} fill={accent} />
        <circle cx={ballCx} cy={ballCy} r={ballR} fill={`url(#${uid}-sheen)`} />
        {(game === 'tenpin' || game === 'texas9') &&
          [[-0.18, -0.12, 0.07], [0.14, -0.3, 0.06], [0.3, -0.12, 0.06]].map(([dx, dy, rr]) => (
            <circle key={`${dx}`} cx={ballCx + dx * ballR * 2} cy={ballCy + dy * ballR * 2} r={rr * ballR * 2}
              fill="#0b0f1d" opacity=".5" />
          ))}
      </g>
      <text x={ballCx + ballR + 10} y={ballCy + 4} className="dp-label">BALL</text>
      <text x={CX} y={H - 16} textAnchor="middle" className="dp-label">BOWLER THIS WAY</text>
    </svg>
  );
}
