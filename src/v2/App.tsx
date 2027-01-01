import { useEffect } from 'react';
import { useNight } from './store';
import { loadPhotos } from './photos';
import { Tide } from './ui/Tide';
import { People } from './screens/Start';
import { Home } from './screens/Home';
import { Games } from './screens/Games';
import { Intro } from './screens/Intro';
import { NightScreen } from './screens/Night';
import { Schmerzgrenze } from './games/Schmerzgrenze';
import { Dunkelziffer } from './games/Dunkelziffer';
import { Fremdbild } from './games/Fremdbild';
import { EinsZuSpaet } from './games/EinsZuSpaet';
import { Klugscheisser } from './games/Klugscheisser';
import { BisZumHals } from './games/BisZumHals';
import { Halbscharf } from './games/Halbscharf';
import type { GameId } from './games/meta';
import type { Round } from './store';

const PLAY: Record<GameId, React.ComponentType<{ round: Round }>> = {
  schmerzgrenze: Schmerzgrenze,
  dunkelziffer: Dunkelziffer,
  fremdbild: Fremdbild,
  zuspaet: EinsZuSpaet,
  klugscheisser: Klugscheisser,
  biszumhals: BisZumHals,
  halbscharf: Halbscharf,
};

export function App() {
  const { screen, round } = useNight();

  useEffect(() => {
    void loadPhotos().then((photos) => {
      if (photos.length) useNight.setState((s) => (s.photos.length ? s : { photos }));
    });
  }, []);

  return (
    <div className="app">
      <Current screen={screen} round={round} />
      <Tide />
    </div>
  );
}

function Current({ screen, round }: { screen: string; round: Round | null }) {
  switch (screen) {
    case 'start':
      return <People first />;
    case 'people':
      return <People first={false} />;
    case 'games':
      return <Games />;
    case 'intro':
      return <Intro />;
    case 'night':
      return <NightScreen />;
    case 'play':
      if (round) {
        const Game = PLAY[round.game];
        return <Game key={round.n} round={round} />;
      }
      return <Games />;
    default:
      return <Home />;
  }
}
