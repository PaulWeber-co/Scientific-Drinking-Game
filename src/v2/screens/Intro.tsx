import { DRIFT_ROUNDS, useNight } from '../store';
import { GAMES } from '../games/meta';
import { Emblem } from '../ui/Emblem';
import { Fit } from '../ui/Fit';
import { Block, Dock, Screen, Top, tint } from '../ui/kit';
import { tide } from '../ui/Tide';

export function Intro() {
  const { game, drift, played, go, deal } = useNight();
  const g = GAMES[game];
  const known = played.includes(game);
  return (
    <Screen air={g.air} on={g.on} label={g.name}>
      <Top
        back="Schließen"
        onBack={() => tide(g.water, () => go(drift === null ? 'games' : 'home'), true)}
      >
        {drift === null ? '' : `Runde ${DRIFT_ROUNDS - drift + 1} von ${DRIFT_ROUNDS}`}
      </Top>
      <div className="intro" style={tint({ '--water': g.water })}>
        <Emblem id={g.id} />
        <Fit as="h1" max={150}>
          {g.name}
        </Fit>
        {known ? (
          <p className="intro__hook">{g.hook}</p>
        ) : (
          <ol>
            {g.how.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ol>
        )}
      </div>
      <Dock>
        <Block
          onClick={() =>
            tide(g.water, () => {
              deal(g.id);
              go('play');
            })
          }
        >
          Los
        </Block>
      </Dock>
    </Screen>
  );
}
