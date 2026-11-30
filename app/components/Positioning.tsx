'use client';
import { useState } from 'react';
import { GAMES, GameKey } from '../lib/games';

// Market positioning. Each point is numbered on the chart and listed in the legend below it,
// so the chart stays readable on a phone. Placements are our judgment; every factual claim in a
// detail line comes from the maker's own page or a governing-body list (linked where we have one).

type Kind = 'freefall' | 'string' | 'hand' | 'gone' | 'dux';

type Point = {
  id: string;
  name: string;
  sub: string;
  kind: Kind;
  x: number;
  y: number;
  detail: string;
  games?: GameKey[];
  url?: string;
  urlLabel?: string;
};

type Exhibit = {
  key: 'machine' | 'platform';
  label: string;
  xTitle: string;
  xLeft: string;
  xRight: string;
  yTitle: string;
  yLow: string;
  yHigh: string;
  /** Shorter axis ends for the phone layout. */
  yLowShort: string;
  yHighShort: string;
  note: string;
  points: Point[];
};

const KIND_LABEL: Record<Kind, string> = {
  freefall: 'Free-fall',
  string: 'String',
  hand: 'Set by hand',
  gone: 'No longer built',
  dux: 'Dux',
};

// x: forms of bowling served (one game at the left, every form at the right).
// y: authenticity of pin action (strings and short lanes low, free-fall regulation high).
const MACHINE: Exhibit = {
  key: 'machine',
  label: 'The machine',
  xTitle: 'Forms of bowling served',
  xLeft: 'One game',
  xRight: 'Every form',
  yTitle: 'Authenticity',
  yLow: 'Strings, short lanes',
  yHigh: 'Free-fall, regulation',
  yLowShort: 'Strings',
  yHighShort: 'Free-fall',
  note:
    'Every form of bowling has been served by its own machines, and some no longer have one in production at all. Convertible string machines can switch a lane between five-pin and tenpin. The Dux Setter is being designed to set every form of bowling with free-fall pin action, starting with duckpin and tenpin.',
  points: [
    { id: 'gsnxt', name: 'Brunswick GS NXT', sub: 'free-fall tenpin', kind: 'freefall', x: 0.05, y: 0.89, games: ['tenpin'],
      url: 'https://brunswickbowling.com/bowling-centers/equipment-parts-supplies/center-operations/pinsetters',
      detail: 'Brunswick’s flagship free-fall machine, with the highest frames-per-stop rating in the industry. Real pin action, for tenpin only.' },
    { id: 'edgeff', name: 'QubicaAMF EDGE Free-Fall', sub: 'free-fall tenpin', kind: 'freefall', x: 0.12, y: 0.79, games: ['tenpin'],
      url: 'https://www.qubicaamf.com/bowling-products/pinspotters/edge-free-fall-pinspotter/easiest-to-learn-and-maintain',
      detail: 'QubicaAMF’s newest free-fall pinspotter, introduced in 2022. Real pin action, for tenpin only.' },
    { id: 'hand', name: 'Texas nine-pin halls', sub: 'pins set by a person', kind: 'hand', x: 0.03, y: 0.97, games: ['texas9'],
      url: 'https://www.tshaonline.org/handbook/entries/ninepin-bowling', urlLabel: 'Read the Handbook of Texas entry',
      detail: 'The original pinsetter is a person. Texas nine-pin halls still set pins and keep score by hand: the most authentic pin action there is, and the slowest.' },
    { id: 'sherman', name: 'Sherman duckpin setter', sub: 'out of production since 1973', kind: 'gone', x: 0.17, y: 0.87, games: ['duckpin'],
      detail: 'The only freestanding duckpin pinsetter ever mass produced. Sherman closed in 1973; roughly 35 duckpin centers keep the survivors running on parts salvaged from houses that have closed.' },
    { id: 'bowlmor', name: 'Bowl-Mor candlepin machines', sub: 'legacy free-fall', kind: 'gone', x: 0.10, y: 0.70, games: ['candlepin'],
      url: 'https://www.flybowling.com/blog/candlepin-pinsetter.html', urlLabel: 'Read about candlepin pinsetters today',
      detail: 'The automatic candlepin pinsetter dates to 1947. New free-fall candlepin machines are not in large-scale production, so houses keep legacy Bowl-Mor-style units running through rebuilds.' },
    { id: 'ses', name: 'S.E.S. Schmid', sub: 'nine-pin string', kind: 'string', x: 0.07, y: 0.60, games: ['ninepin'],
      url: 'https://www.world-ninepins.org/', urlLabel: 'See the World Ninepin Bowling Association',
      detail: 'The maker with the most models on the World Ninepin Bowling Association’s approved list: four string machines and the list’s only stringless one. Nine-pin only.' },
    { id: 'boost', name: 'Brunswick Boost ST', sub: 'USBC-certified string', kind: 'string', x: 0.14, y: 0.51, games: ['tenpin'],
      url: 'https://brunswickbowling.com/bowling-centers/equipment-parts-supplies/center-operations/pinsetters/boost-st-string-pinsetter',
      detail: 'A USBC-certified, PBA-approved string machine that switches between league and open play. Over 1,000 lanes converted. Tenpin.' },
    { id: 'edgestring', name: 'QubicaAMF EDGE String', sub: 'USBC-approved string', kind: 'string', x: 0.24, y: 0.44, games: ['tenpin', 'duckpin'],
      url: 'https://qubicaamf.com/bowling-products/pinspotters/edge-string',
      detail: 'QubicaAMF’s string machine, with adaptive string length for casual and certified play. It also powers Fly’n Ducks, the company’s duckpin attraction launched in 2021.' },
    { id: 'convertible', name: 'Convertible string machines', sub: 'five-pin and tenpin', kind: 'string', x: 0.28, y: 0.36, games: ['fivepin', 'tenpin'],
      url: 'https://o5pba.ca/wp-content/uploads/2023/08/C5PBA-Approved-Equipment-2017.pdf', urlLabel: 'See the five-pin approved equipment list',
      detail: 'String machines that can switch a lane between five-pin and tenpin. Most five-pin is now bowled on strings: as of 2024 only 18 free-fall five-pin lanes remained.' },
    { id: 'funk', name: 'Funk', sub: 'string: nine-pin, tenpin, duckpin', kind: 'string', x: 0.38, y: 0.50, games: ['ninepin', 'tenpin', 'duckpin'],
      url: 'https://www.funkbowling.com/',
      detail: 'A German company founded in 1964 that acquired Spellmann, Germany’s largest nine-pin maker. It sells approved nine-pin machines, a USBC-approved tenpin string machine and duckpin installations as separate products.' },
    { id: 'mendes', name: 'Mendes ME-90', sub: 'string, launched 1988', kind: 'string', x: 0.40, y: 0.30, games: ['duckpin', 'tenpin', 'fivepin'],
      url: 'https://ca.qubicaamf.com/en/mendes',
      detail: 'A Quebec-built string machine launched in 1988 in duckpin, tenpin and five-pin versions, each built for one game. The Mendes line is now part of QubicaAMF Canada.' },
    { id: 'dpsocial', name: 'Brunswick Duckpin Social', sub: 'string, lanes from 16 ft', kind: 'string', x: 0.11, y: 0.24, games: ['duckpin'],
      url: 'https://brunswickbowling.com/duckpin',
      detail: 'A duckpin attraction for bars and entertainment venues on a compact StringPin pinsetter, with lanes from 16 ft to a full 60 ft.' },
    { id: 'flying', name: 'Flying Bowling', sub: 'string, short-lane duckpin', kind: 'string', x: 0.25, y: 0.16, games: ['tenpin', 'duckpin'],
      url: 'https://www.flybowling.com/',
      detail: 'The AEROPIN tenpin string machine plus a compact duckpin system with lanes as short as 9.2 m, competing on cost of ownership rather than pin action.' },
    { id: 'mini', name: 'Mini bowling systems', sub: 'short lane, light ball', kind: 'string', x: 0.04, y: 0.05, games: ['tenpin'],
      detail: 'Shortened lanes and light balls built for casual play in entertainment venues. Easy by design, and not regulation.' },
    { id: 'dux', name: 'Dux Setter', sub: 'every form, free-fall', kind: 'dux', x: 0.93, y: 0.93,
      games: ['tenpin', 'duckpin', 'rbduck', 'candlepin', 'fivepin', 'ninepin', 'texas9'],
      detail: 'One freestanding pinsetter, no strings, designed to set every form of bowling by its own rules, starting with duckpin and tenpin. Built on catalog industrial parts, with a distributor that places pins one at a time into any pattern.' },
  ],
};

const PLATFORM: Exhibit = {
  key: 'platform',
  label: 'The platform',
  xTitle: 'Length of data retention',
  xLeft: 'Session only',
  xRight: 'Permanent profile',
  yTitle: 'Level of fun',
  yLow: 'Scorekeeping only',
  yHigh: 'Games and competition',
  yLowShort: 'Scores only',
  yHighShort: 'Games',
  note:
    'Center scoring systems are siloed to one house and built around the session: open-play scores disappear when the game ends. Lanetalk keeps a permanent profile but adds no gameplay. Dux keeps the record and the games in one account, in whichever game the lane is running.',
  points: [
    { id: 'paper', name: 'Paper sheets and chalkboards', sub: 'no bowler record at all', kind: 'hand', x: 0.04, y: 0.05,
      detail: 'How much of duckpin still runs today: a printed sheet and a pencil. At least one Texas nine-pin hall keeps score on a chalkboard. Nothing is kept once the night is over.' },
    { id: 'stel', name: 'Steltronic Focus', sub: 'center-siloed scoring', kind: 'string', x: 0.26, y: 0.36,
      url: 'https://steltronicscoring.com/features/',
      detail: 'Solid, well-priced scoring built for the front desk. Your history lives in that one building.' },
    { id: 'sync', name: 'Brunswick Sync', sub: 'center-siloed, session-based', kind: 'string', x: 0.36, y: 0.56,
      url: 'https://brunswickbowling.com/',
      detail: 'Lane animations, themes and touchscreens designed around open play; league history lives in separate software.' },
    { id: 'besx', name: 'QubicaAMF BES X + HyperBowling', sub: 'rich games, session-based', kind: 'string', x: 0.2, y: 0.82,
      url: 'https://www.qubicaamf.com/',
      detail: 'The most entertaining lane software in the industry, with video-game-like play and progressive levels. It is fun, and it forgets you when you leave.' },
    { id: 'bls', name: 'CDE BLS league software', sub: 'league records only', kind: 'string', x: 0.78, y: 0.1,
      url: 'https://www.cdesoftware.com/',
      detail: 'The long-standing standard for league secretaries. Deep records, no gameplay, and nothing for open play.' },
    { id: 'lanetalk', name: 'Lanetalk', sub: 'permanent profile, no gameplay', kind: 'string', x: 0.86, y: 0.36,
      url: 'https://lanetalk.com/',
      detail: 'A lifetime bowler profile across roughly 1,700 connected centers with real stats, built for tenpin league bowlers.' },
    { id: 'duxp', name: 'Dux platform', sub: 'profile and games, every form', kind: 'dux', x: 0.93, y: 0.93,
      detail: 'One account that follows a bowler to any Dux lane, in whichever game it is running: stats, avatars, achievements, leagues, and a growing suite of games only possible when the machine can set any rack.' },
  ],
};

const EXHIBITS = [MACHINE, PLATFORM];

// Two layouts from one data set: wide for desktop, narrow (larger type) for phones.
const LAYOUTS = {
  wide: { W: 720, H: 470, M: { l: 64, r: 22, t: 22, b: 62 }, r: 10, rh: 13, num: 10.5, lab: 10.5, title: 11.5, name: 12.5 },
  narrow: { W: 360, H: 400, M: { l: 40, r: 12, t: 16, b: 52 }, r: 10.5, rh: 13, num: 11, lab: 11.5, title: 12.5, name: 0 },
};

function fill(k: Kind) {
  return k === 'dux' ? 'var(--orange)' : k === 'gone' ? 'var(--ghost)' : k === 'hand' ? 'var(--dim)' : 'var(--ink)';
}

function Chart({ ex, size, activeId, onPick }: {
  ex: Exhibit; size: 'wide' | 'narrow'; activeId: string; onPick: (id: string) => void;
}) {
  const L = LAYOUTS[size];
  const px = (x: number) => L.M.l + x * (L.W - L.M.l - L.M.r);
  const py = (y: number) => L.H - L.M.b - y * (L.H - L.M.t - L.M.b);
  const active = ex.points.find((p) => p.id === activeId)!;
  return (
    <svg className={size === 'wide' ? 'pos-wide' : 'pos-narrow'} viewBox={`0 0 ${L.W} ${L.H}`} width="100%" role="img"
      aria-label={`${ex.label}: ${ex.xTitle} against ${ex.yTitle}. Points are listed below the chart.`}>
      <rect x={px(0.5)} y={py(1)} width={px(1) - px(0.5)} height={py(0.5) - py(1)} fill="var(--panel-2)" />
      <line x1={px(0.5)} y1={py(0)} x2={px(0.5)} y2={py(1)} stroke="var(--line)" strokeDasharray="2 4" />
      <line x1={px(0)} y1={py(0.5)} x2={px(1)} y2={py(0.5)} stroke="var(--line)" strokeDasharray="2 4" />
      <line x1={px(0)} y1={py(0)} x2={px(1)} y2={py(0)} stroke="var(--dim)" strokeWidth="1.2" />
      <line x1={px(0)} y1={py(0)} x2={px(0)} y2={py(1)} stroke="var(--dim)" strokeWidth="1.2" />
      <text className="pos-ax" x={px(0)} y={py(0) + 20} style={{ fontSize: L.lab }}>{ex.xLeft.toUpperCase()}</text>
      <text className="pos-ax" x={px(1)} y={py(0) + 20} textAnchor="end" style={{ fontSize: L.lab }}>{ex.xRight.toUpperCase()}</text>
      <text className="pos-title" x={(px(0) + px(1)) / 2} y={py(0) + 42} textAnchor="middle" style={{ fontSize: L.title }}>
        {ex.xTitle.toUpperCase()}
      </text>
      <text className="pos-ax" transform={`translate(${px(0) - 12} ${py(0)}) rotate(-90)`} style={{ fontSize: L.lab }}>{(size === 'wide' ? ex.yLow : ex.yLowShort).toUpperCase()}</text>
      <text className="pos-ax" transform={`translate(${px(0) - 12} ${py(1)}) rotate(-90)`} textAnchor="end" style={{ fontSize: L.lab }}>
        {(size === 'wide' ? ex.yHigh : ex.yHighShort).toUpperCase()}
      </text>
      {size === 'wide' && (
        <text className="pos-title" transform={`translate(${px(0) - 34} ${(py(0) + py(1)) / 2}) rotate(-90)`} textAnchor="middle"
          style={{ fontSize: L.title }}>{ex.yTitle.toUpperCase()}</text>
      )}

      {ex.points.map((p, i) => {
        const on = p.id === activeId;
        const hero = p.kind === 'dux';
        const c = fill(p.kind);
        const ring = p.kind === 'string';
        return (
          <g key={p.id} className="dot-hit" onClick={() => onPick(p.id)} role="button" tabIndex={-1}
            aria-label={`${i + 1}. ${p.name}`}>
            <circle cx={px(p.x)} cy={py(p.y)} r={L.r + 7} fill="transparent" />
            {(on || hero) && <circle cx={px(p.x)} cy={py(p.y)} r={(hero ? L.rh : L.r) + 4.5} fill="none" stroke={c} strokeWidth="1.4" />}
            <circle cx={px(p.x)} cy={py(p.y)} r={hero ? L.rh : L.r}
              fill={ring ? 'var(--panel)' : c} stroke={c} strokeWidth={ring ? 1.8 : 0} />
            <text x={px(p.x)} y={py(p.y) + L.num * 0.36} textAnchor="middle" className="pos-num"
              style={{ fontSize: L.num, fill: ring || p.kind === 'gone' ? 'var(--ink)' : 'var(--panel)' }}>{i + 1}</text>
          </g>
        );
      })}
      {size === 'wide' && (() => {
        // name the selected point (and Dux) beside its dot
        const show = [active, ...ex.points.filter((p) => p.kind === 'dux' && p.id !== active.id)];
        return show.map((p) => {
          const right = p.x > 0.6;
          return (
            <text key={`n-${p.id}`} x={right ? px(p.x) - L.rh - 9 : px(p.x) + L.rh + 9} y={py(p.y) + 4.5}
              textAnchor={right ? 'end' : 'start'} className="pos-name" style={{ fontSize: L.name, fill: fill(p.kind) }}>
              {p.name}
            </text>
          );
        });
      })()}
    </svg>
  );
}

export default function Positioning({ only }: { only?: 'machine' | 'platform' }) {
  const list = only ? EXHIBITS.filter((e) => e.key === only) : EXHIBITS;
  const [tab, setTab] = useState(0);
  const ex = list[Math.min(tab, list.length - 1)];
  const hero = ex.points.find((p) => p.kind === 'dux')!;
  const [sel, setSel] = useState<string | null>(null);
  const active = ex.points.find((p) => p.id === sel) ?? hero;

  return (
    <div className="exhibit pos">
      <div className="exhibit-head">
        <div>
          <div className="eyebrow">Market positioning</div>
          <strong style={{ fontSize: 15, letterSpacing: '0.05em' }}>{ex.label}</strong>
        </div>
        {list.length > 1 && (
          <div className="toggle">
            {list.map((e, i) => (
              <button key={e.key} data-on={i === tab ? '1' : '0'} onClick={() => { setTab(i); setSel(null); }}>
                {e.key}
              </button>
            ))}
          </div>
        )}
      </div>

      <Chart ex={ex} size="wide" activeId={active.id} onPick={setSel} />
      <Chart ex={ex} size="narrow" activeId={active.id} onPick={setSel} />

      <div className="readout">
        <b>{active.name}</b>
        <span className="chip" style={{ marginLeft: 8 }}>{active.sub}</span>
        {active.games && (
          <div className="pos-games">
            <span>{active.kind === 'dux' ? 'Designed for' : 'Serves'}</span>
            {active.games.map((g) => (
              <i key={g} style={{ ['--gc' as string]: `var(--v-${g})` } as React.CSSProperties}>{GAMES[g].name}</i>
            ))}
          </div>
        )}
        <p>{active.detail}</p>
        {active.url && (
          <a className="visit" href={active.url} target="_blank" rel="noopener noreferrer">
            {active.urlLabel ?? `Visit ${active.name}`}
          </a>
        )}
      </div>

      <ol className="pos-legend" aria-label={`${ex.label}: every point on the chart`}>
        {ex.points.map((p, i) => (
          <li key={p.id}>
            <button type="button" data-on={p.id === active.id ? '1' : '0'} onClick={() => setSel(p.id)}>
              <span className="n" data-kind={p.kind}>{i + 1}</span>
              <span className="t">
                <b>{p.name}</b>
                <em>{ex.key === 'machine' ? KIND_LABEL[p.kind] : p.sub}</em>
              </span>
            </button>
          </li>
        ))}
      </ol>
      {ex.key === 'machine' && (
        <p className="pos-key">
          <span><i className="k-ff" /> Free-fall</span>
          <span><i className="k-st" /> String</span>
          <span><i className="k-hand" /> Set by hand</span>
          <span><i className="k-gone" /> No longer built</span>
          <span><i className="k-dux" /> Dux</span>
        </p>
      )}
      <p className="pos-note">{ex.note}</p>
    </div>
  );
}
