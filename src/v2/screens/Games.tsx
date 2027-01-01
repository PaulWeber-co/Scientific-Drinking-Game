import { useNight } from '../store';
import { GAME_LIST } from '../games/meta';
import { zoneOf } from '../logic/zones';
import { Emblem } from '../ui/Emblem';
import { Fit } from '../ui/Fit';
import { Gauge, Screen, Top, tint } from '../ui/kit';
import { tide } from '../ui/Tide';

/** Die Spiele liegen wie Wasserschichten übereinander. */
export function Games() {
  const { players, pegel, go, open } = useNight();
  const zone = zoneOf(pegel);
  return (
    <Screen air={zone.air} on={zone.on} label="Spiele">
      <div className="layers">
        <Top onBack={() => tide(zone.water, () => go('home'), true)} right={<Gauge to={pegel} />}>
          Spiele
        </Top>
        {GAME_LIST.map((g) => {
          const short = g.min - players.length;
          return (
            <button
              key={g.id}
              className="layer"
              style={tint({ '--air': g.air, '--on': g.on, '--water': g.water, '--on-water': g.onWater })}
              onClick={() => (short > 0 ? go('people') : tide(g.water, () => open(g.id)))}
            >
              <svg className="layer__edge" viewBox="0 0 400 16" preserveAspectRatio="none" aria-hidden>
                <path d="M0 9q25-14 50 0t50 0 50 0 50 0 50 0 50 0 50 0 50 0v8H0z" />
              </svg>
              <span className="layer__row">
                <span className="layer__hook">{g.hook}</span>
                <Emblem id={g.id} />
              </span>
              <Fit max={92}>{g.name}</Fit>
              <span className="layer__meta">{short > 0 ? `Dafür fehlt euch noch ${short === 1 ? 'eine Person' : `${short} Leute`}` : `${g.minutes} Minuten · Handy: ${g.phone}`}</span>
            </button>
          );
        })}
      </div>
    </Screen>
  );
}
