import { useNight } from '../store';
import { tide } from '../ui/Tide';
import { GAMES } from './meta';

/** Raus aus der Runde, ohne dass etwas gezählt wird. */
export function Leave() {
  const { go, game } = useNight();
  return (
    <button className="top__btn" aria-label="Runde abbrechen" onClick={() => tide(GAMES[game].water, () => go('games'), true)}>
      <svg viewBox="0 0 24 24" aria-hidden>
        <path d="M5 5l14 14M19 5L5 19" />
      </svg>
    </button>
  );
}
