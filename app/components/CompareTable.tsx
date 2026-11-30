import { GAME_LIST, GameKey } from '../lib/games';

// Compact cells for the side-by-side table. Same facts as app/lib/games.ts, shortened to fit.
const ROWS: Record<GameKey, { rack: string; pin: string; ball: string; frame: string; fallen: string; best: string }> = {
  tenpin: { rack: '10 in a triangle', pin: '15 in', ball: 'About 8 1/2 in, up to 16 lb, finger holes', frame: '2', fallen: 'Cleared', best: '300' },
  duckpin: { rack: '10 in a triangle', pin: 'About 9 1/2 in', ball: '4 3/4 to 5 in, up to 3 lb 12 oz, no holes', frame: 'Up to 3', fallen: 'Cleared', best: '279 record; no 300 yet' },
  rbduck: { rack: '10 in a triangle', pin: 'About 9 1/2 in, banded', ball: 'Small, no holes', frame: '2', fallen: 'Cleared', best: '300' },
  candlepin: { rack: '10 in a triangle', pin: '15 3/4 in, thin', ball: '4 1/2 in, up to 2 lb 7 oz, no holes', frame: 'Up to 3', fallen: 'Stay in play', best: '245 record; no 300 yet' },
  fivepin: { rack: '5 in a V', pin: 'About 12 1/2 in, banded', ball: '4 3/4 to 5 in, up to 3 lb 12 oz, no finger holes', frame: '3', fallen: 'Cleared', best: '450' },
  ninepin: { rack: '9 in a diamond', pin: 'About 15 3/4 in', ball: '6.3 in, about 6 1/4 lb, no holes', frame: 'No frames: 120 throws', fallen: 'Reset, then held out', best: 'Total pins' },
  texas9: { rack: '9 in a diamond', pin: 'Tenpin size, red king', ball: 'Tenpin ball, finger holes', frame: '2 per bowler', fallen: 'Reset by hand', best: '9 or 12 a roll' },
};

function RackIcon({ k }: { k: GameKey }) {
  const c = `var(--v-${k})`;
  let pts: [number, number][] = [];
  if (k === 'fivepin') pts = [[-12, -10], [-6, -2], [0, 6], [6, -2], [12, -10]];
  else if (k === 'ninepin' || k === 'texas9') pts = [[0, 9], [-4.5, 4.5], [4.5, 4.5], [-9, 0], [0, 0], [9, 0], [-4.5, -4.5], [4.5, -4.5], [0, -9]];
  else for (let r = 0; r < 4; r++) for (let i = 0; i <= r; i++) pts.push([i * 6 - r * 3, 7 - r * 5.2]);
  return (
    <svg width="30" height="24" viewBox="-15 -12 30 24" aria-hidden="true">
      {pts.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={(k === 'ninepin' || k === 'texas9') && i === 4 ? 2.6 : 1.9}
          fill={k === 'texas9' && i === 4 ? '#c8102e' : c} />
      ))}
    </svg>
  );
}

export default function CompareTable() {
  return (
    <>
      <div className="cmp-wrap" role="region" aria-label="All seven games side by side" tabIndex={0}>
        <table className="cmp">
          <thead>
            <tr>
              <th scope="col">Game</th>
              <th scope="col">Rack</th>
              <th scope="col">Pin height</th>
              <th scope="col">Ball</th>
              <th scope="col">Balls a frame</th>
              <th scope="col">Fallen pins</th>
              <th scope="col">Best score</th>
            </tr>
          </thead>
          <tbody>
            {GAME_LIST.map((g) => {
              const r = ROWS[g.key];
              return (
                <tr key={g.key}>
                  <th scope="row" style={{ ['--gc' as string]: `var(--v-${g.key})` } as React.CSSProperties}>
                    <span className="gname"><i aria-hidden="true" />{g.name}</span>
                  </th>
                  <td><span className="rk"><RackIcon k={g.key} />{r.rack}</span></td>
                  <td className="num">{r.pin}</td>
                  <td>{r.ball}</td>
                  <td className="num">{r.frame}</td>
                  <td>{r.fallen}</td>
                  <td className="num">{r.best}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="cmp-note">On a phone, swipe the table sideways to see every column.</p>
    </>
  );
}
