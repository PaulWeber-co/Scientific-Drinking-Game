import { useState } from 'react';
import { useNight } from '../store';
import { INK, PAPER, inkOn } from '../logic/zones';
import { haptic } from '../../lib/haptics';
import { Block, Dock, Screen, Top } from '../ui/kit';
import { Fit } from '../ui/Fit';
import { Flood } from '../ui/Flood';
import { tide } from '../ui/Tide';
import { sfx } from '../ui/sfx';
import { MAX_PLAYERS } from '../store';

const GUESTS = ['Lena', 'Jonas', 'Mira', 'Tom', 'Aylin'];

/** Wer ist da? Mehr will die App über niemanden wissen. */
export function People({ first }: { first: boolean }) {
  const { players, addPlayer, removePlayer, go, sound, toggleSound } = useNight();
  const [name, setName] = useState('');
  const enough = players.length >= 2;

  const add = () => {
    if (!name.trim()) return;
    addPlayer(name);
    setName('');
    haptic('success');
    sfx.drop(players.length / MAX_PLAYERS);
  };

  return (
    <Screen air="#FFD60A" label="Wer ist da?">
      {/* Mit jeder Person steigt das Wasser ein Stück. */}
      <div className="backdrop">
        <Flood
          level={0.13 + players.length * 0.045}
          air="#FFD60A"
          water={INK}
          on={INK}
          onWater={PAPER}
          stiff={34}
        />
      </div>
      <Top
        onBack={first ? undefined : () => go('home')}
        right={
          <button className="chip" aria-pressed={sound} onClick={toggleSound}>
            {sound ? 'Ton an' : 'Ton aus'}
          </button>
        }
      >
        {first ? 'Pegel' : ''}
      </Top>
      <div className="people">
        <Fit as="h1" max={118}>
          Wer ist da?
        </Fit>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <input
            id="name"
            value={name}
            maxLength={14}
            placeholder={players.length ? 'Noch jemand?' : 'Name'}
            aria-label="Name"
            autoComplete="off"
            autoCapitalize="words"
            enterKeyHint="done"
            disabled={players.length >= MAX_PLAYERS}
            onChange={(e) => setName(e.target.value)}
          />
          <button disabled={!name.trim()} aria-label="Hinzufügen">
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d="M12 4v16M4 12h16" />
            </svg>
          </button>
        </form>
        <ul>
          {players.map((p) => (
            <li key={p.id} style={{ background: p.color, color: inkOn(p.color) }}>
              <span>{p.name}</span>
              <button aria-label={`${p.name} entfernen`} onClick={() => removePlayer(p.id)}>
                <svg viewBox="0 0 24 24" aria-hidden>
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
        {players.length < 4 && (
          <p className="people__note">
            {players.length === 0
              ? 'Nur Vornamen. Kein Konto, keine Körperdaten, nichts verlässt dieses Handy.'
              : 'Ab vier Leuten sind alle Spiele dabei.'}
          </p>
        )}
      </div>
      <Dock>
        {first && players.length === 0 && (
          <Block onClick={() => GUESTS.forEach(addPlayer)}>
            Mit Testnamen ausprobieren
          </Block>
        )}
        {players.length > 0 && (
          <Block disabled={!enough} onClick={() => tide('#17C3B2', () => go('home'))}>
            {enough ? (first ? 'Ins Wasser' : 'Fertig') : 'Mindestens zwei'}
          </Block>
        )}
      </Dock>
    </Screen>
  );
}
