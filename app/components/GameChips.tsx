'use client';
import { GAME_KEYS, GAMES, GameKey } from '../lib/games';

/** Multi-select chips, one per game. Each chip carries its game's color dot; the name carries identity. */
export default function GameChips({
  id,
  value,
  onChange,
  bad,
  label,
}: {
  id: string;
  value: GameKey[];
  onChange: (next: GameKey[]) => void;
  bad?: boolean;
  label: string;
}) {
  const toggle = (k: GameKey) =>
    onChange(value.includes(k) ? value.filter((x) => x !== k) : GAME_KEYS.filter((x) => x === k || value.includes(x)));
  return (
    <div className="gchips" id={id} role="group" aria-label={label} data-bad={bad ? '1' : '0'}>
      {GAME_KEYS.map((k) => (
        <button
          key={k}
          type="button"
          aria-pressed={value.includes(k)}
          style={{ ['--gc' as string]: `var(--v-${k})` } as React.CSSProperties}
          onClick={() => toggle(k)}
        >
          <i aria-hidden="true" />
          {GAMES[k].name}
        </button>
      ))}
    </div>
  );
}
