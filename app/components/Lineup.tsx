import { LINEUP_NARROW, LINEUP_WIDE } from './lineup-svg';

/** "Seven ways to bowl": every game's pin and ball at one scale. Built by scripts/graphics/lineup.py. */
export default function Lineup() {
  return <div className="exhibit bsg lineup" dangerouslySetInnerHTML={{ __html: LINEUP_WIDE + LINEUP_NARROW }} />;
}
