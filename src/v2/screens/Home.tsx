import { useState } from 'react';
import { useNight } from '../store';
import { ADULT_FROM, zoneOf } from '../logic/zones';
import { Dial } from '../ui/Dial';
import { Fit } from '../ui/Fit';
import { Block, Dock, QUIET, Screen } from '../ui/kit';
import { tide } from '../ui/Tide';

/** Der Startbildschirm ist der Regler: So tief gehen wir heute. */
export function Home() {
  const { players, pegel, setPegel, adult, setAdult, go, startDrift, photos, facts } = useNight();
  const [asking, setAsking] = useState(false);
  const zone = zoneOf(pegel);

  const change = (v: number) => {
    if (v >= ADULT_FROM && !adult) {
      setPegel(ADULT_FROM - 1);
      setAsking(true);
      return;
    }
    setPegel(v);
  };

  return (
    <Screen air={zone.air} on={zone.on} label="Pegel einstellen">
      <Dial
        value={pegel}
        onChange={change}
        label="Wie weit geht ihr heute?"
        valueText={`${pegel}, ${zone.name}`}
        air={zone.air}
        water={zone.water}
        on={zone.on}
        onWater={zone.onWater}
      >
        <p className="home__ask">Wie weit geht ihr heute?</p>
        <div className="home">
          <b className="home__n">{pegel}</b>
          <Fit max={104}>{zone.name}</Fit>
        </div>
        <p className="home__note">{zone.note}</p>
      </Dial>
      <header className="top">
        <div className="top__mid top__brand">Pegel</div>
        <button className="chip" onClick={() => go('people')}>
          {players.length} Leute
        </button>
        {(photos.length > 0 || facts.length > 0) && (
          <button className="chip" onClick={() => tide(zone.water, () => go('night'))}>
            Protokoll
          </button>
        )}
      </header>
      <Dock>
        <Block bg="color-mix(in srgb, var(--on) 16%, var(--air))" color="var(--on)" onClick={() => tide(zone.water, () => go('games'))}>
          Spiel aussuchen
        </Block>
        <Block onClick={() => tide(zone.water, startDrift)}>Treiben lassen</Block>
      </Dock>
      {asking && (
        <div className="ask18" role="dialog" aria-modal="true" aria-labelledby="ab18">
          <div>
            <h2 id="ab18">Sind alle hier ab 18?</h2>
            <p>In „Land unter“ geht es um Sex und um Dinge, die man nicht zurücknimmt. Passen darf man immer.</p>
          </div>
          <Dock>
            <Block {...QUIET} onClick={() => setAsking(false)}>
              Nein
            </Block>
            <Block
              onClick={() => {
                setAdult(true);
                setPegel(ADULT_FROM);
                setAsking(false);
              }}
            >
              Ja, alle
            </Block>
          </Dock>
        </div>
      )}
    </Screen>
  );
}
