'use client';
import { useState } from 'react';

type State = 'done' | 'now' | 'next';
type Step = { n: string; when: string; title: string; state: State; body: string };

const STEPS: Step[] = [
  {
    n: 'Stage 01',
    when: 'August 2026',
    title: 'Design complete',
    state: 'done',
    body:
      'The full 3D machine design, engineering drawings and bill of materials are released. Every motor, rail, belt, conveyor and sensor is a stock industrial part; the fabricated pieces are simple plates and weldments any local shop can make.',
  },
  {
    n: 'Stage 02',
    when: 'Oct and Nov 2026',
    title: 'Patents filed',
    state: 'done',
    body:
      'Two provisional patent applications are on file with the United States Patent and Trademark Office. The first, filed October 7, 2026, covers the machine and the mechanism that places pins one at a time into any commanded pattern. The second, filed in November 2026, extends the idea to every form of bowling, so one pinsetter can set whichever game a lane is running.',
  },
  {
    n: 'Stage 03',
    when: 'Expected Q4 2026',
    title: 'Prototype build',
    state: 'now',
    body:
      'A manufacturing partner with tenpin pinsetter experience is planning the build. We prove each sub-assembly on its own, starting with the pin distribution system, the core of the machine, before assembling the full pinsetter. The first prototype runs duckpin and tenpin.',
  },
  {
    n: 'Stage 04',
    when: 'Expected Q1 2027',
    title: 'Pilot installs',
    state: 'next',
    body:
      'We are looking for duckpin and tenpin houses to pilot the Dux Setter on a few lanes, supported and shaped by their feedback. This is where operators come in, and where we prove the machine holds up in live play.',
  },
  {
    n: 'Stage 05',
    when: 'Expected Q3 2027',
    title: 'Rollout',
    state: 'next',
    body:
      'Full machines for duckpin and tenpin plus the software platform, with parts you can order and service any automation tech can perform. New duckpin lanes become buildable again for the first time in fifty years.',
  },
  {
    n: 'Stage 06',
    when: '2028 and beyond',
    title: 'Every game',
    state: 'next',
    body:
      'Candlepin, five-pin, rubber band duckpin, nine-pin and Texas nine-pin join duckpin and tenpin. A house can offer the game its bowlers want on each lane, and switch lanes between games for leagues, tournaments and events.',
  },
];

export default function Timeline() {
  const [open, setOpen] = useState(2);
  const step = STEPS[open];
  return (
    <div>
      <div className="tl">
        {STEPS.map((s, i) => (
          <button
            key={s.n}
            className="tl-step"
            data-state={s.state}
            data-on={i === open ? '1' : '0'}
            onClick={() => setOpen(i)}
            aria-expanded={i === open}
          >
            <div className="tl-bar" />
            <span className="n">{s.when}</span>
            <span className="t">{s.title}</span>
          </button>
        ))}
      </div>
      <div className="card tl-detail">
        <div className="eyebrow" style={{ marginBottom: 6 }}>
          {step.when}
          {step.state === 'done' && ' · complete'}
          {step.state === 'now' && ' · in progress'}
        </div>
        <h3 className="stripe sub">{step.title}</h3>
        <p className="lede" style={{ fontSize: 14 }}>{step.body}</p>
      </div>
    </div>
  );
}
