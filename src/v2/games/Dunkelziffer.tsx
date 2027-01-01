import { useEffect, useMemo, useRef, useState } from 'react';
import { haptic } from '../../lib/haptics';
import { SECRETS } from '../content/dunkelziffer';
import { countYes, guessPoints } from '../logic/rules';
import { inkOn } from '../logic/zones';
import { useNight, type Round } from '../store';
import { Flood, type FloodHandle } from '../ui/Flood';
import { Block, Dock, Pass, RoundEnd, Screen, Top } from '../ui/kit';
import { sfx } from '../ui/sfx';
import { GAMES } from './meta';
import { Leave } from './Leave';

const G = GAMES.dunkelziffer;

export function Dunkelziffer({ round }: { round: Round }) {
  const players = useNight((s) => s.players);
  const note = useNight((s) => s.note);
  const secret = SECRETS[round.card]!.t;
  const heads = players.length + 1;

  const [phase, setPhase] = useState<'card' | 'pass' | 'vote' | 'count' | 'confess' | 'end'>('card');
  const [turn, setTurn] = useState(0);
  const [mine, setMine] = useState<boolean | null>(null);
  const [guess, setGuess] = useState<number | null>(null);
  const [truth, setTruth] = useState(0);
  const [shown, setShown] = useState(-1);
  const [brave, setBrave] = useState<string[]>([]);
  // Stimmen leben nur bis zum Zählen und nie im gespeicherten Zustand.
  const votes = useRef<boolean[]>([]);
  const guesses = useRef<Record<string, number>>({});
  const flood = useRef<FloodHandle>(null);

  const now = players[turn]!;
  // Ja und Nein tauschen zufällig die Plätze: Die Fingerbewegung verrät nichts.
  const yesFirst = useMemo(() => turn >= 0 && Math.random() < 0.5, [turn]);

  const cast = () => {
    votes.current.push(mine!);
    guesses.current[now.id] = guess!;
    setMine(null);
    setGuess(null);
    if (turn + 1 < players.length) {
      setTurn(turn + 1);
      setPhase('pass');
      return;
    }
    const yes = countYes(votes.current);
    votes.current = [];
    setTruth(yes);
    setPhase('count');
  };

  useEffect(() => {
    if (phase !== 'count') return;
    if (shown >= truth) {
      const id = setTimeout(() => {
        sfx.good();
        haptic('success');
        setPhase('confess');
        note({ kind: 'dark', yes: truth, of: heads, what: secret });
      }, 1100);
      return () => clearTimeout(id);
    }
    const id = setTimeout(
      () => {
        setShown((n) => n + 1);
        flood.current?.splash(Math.random(), -260);
        sfx.drop((shown + 1) / heads);
        haptic('tick');
      },
      shown < 0 ? 900 : 780 + shown * 90,
    );
    return () => clearTimeout(id);
  }, [phase, shown, truth, heads, note, secret]);

  if (phase === 'pass')
    return (
      <Pass
        to={now}
        line="Niemand guckt mit. Deine Antwort wird nur gezählt, nicht gespeichert."
        onReady={() => setPhase('vote')}
      />
    );

  if (phase === 'vote') {
    const choices = yesFirst ? [true, false] : [false, true];
    return (
      <Screen air={G.air} on={G.on} label="Geheime Antwort">
        <div className="vote">
          <p className="vote__q">Wie viele von uns {secret} Und du?</p>
          <div className="vote__pair" role="radiogroup" aria-label="Deine Antwort">
            {choices.map((c) => (
              <button
                key={String(c)}
                role="radio"
                aria-checked={mine === c}
                className={mine === c ? 'is-on' : ''}
                onClick={() => {
                  haptic('select');
                  setMine(c);
                }}
              >
                {c ? 'Ja' : 'Nein'}
              </button>
            ))}
          </div>
          <p className="vote__label">Dein Tipp: Wie viele von {heads} sagen Ja? Das Phantom zählt mit.</p>
          <div className="vote__row" role="radiogroup" aria-label="Dein Tipp">
            {Array.from({ length: heads + 1 }, (_, n) => (
              <button
                key={n}
                role="radio"
                aria-checked={guess === n}
                className={guess === n ? 'is-on' : ''}
                onClick={() => {
                  haptic('select');
                  setGuess(n);
                }}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
        <Dock>
          <Block bg={G.water} color={G.onWater} disabled={mine === null || guess === null} onClick={cast}>
            {turn + 1 < players.length ? 'Abgeben' : 'Abgeben und zählen'}
          </Block>
        </Dock>
      </Screen>
    );
  }

  if (phase === 'end') {
    const gains = players.map((p) => ({
      id: p.id,
      n: guessPoints(guesses.current[p.id] ?? -9, truth) + (brave.includes(p.id) ? 2 : 0),
    }));
    return (
      <RoundEnd air={G.water} big={truth} title={`von ${heads}. Und niemand war’s.`} gains={gains}>
        <p className="end__text">Genau getippt gibt 3 Punkte, knapp daneben 1, zugeben 2.</p>
      </RoundEnd>
    );
  }

  if (phase === 'card')
    return (
      <Screen air={G.air} on={G.on} label={G.name}>
        <Top right={<Leave />} />
        <div className="ask">
          <p className="ask__lead">Wie viele von uns …</p>
          <h1 className="ask__q">{secret}</h1>
        </div>
        <p className="foot foot--flow">Gleich geht das Handy reihum. Erst vorlesen, dann Klappe halten.</p>
        <Dock>
          <Block bg={G.water} color={G.onWater} onClick={() => setPhase('pass')}>
            Geheim abstimmen
          </Block>
        </Dock>
      </Screen>
    );

  return (
    <Screen air={G.air} on={G.on} label="Auszählung">
      <div className="stage">
        <Flood
          ref={flood}
          level={0.1 + (Math.max(0, shown) / heads) * 0.6}
          air={G.air}
          water={G.water}
          on={G.on}
          onWater={G.onWater}
        >
          <div className="count">
            <p className="count__q">Wie viele von uns {secret}</p>
            <div className="count__n">
              <b key={shown}>{Math.max(0, shown)}</b>
            </div>
          </div>
        </Flood>
      </div>
      {phase === 'count' ? (
        <p className="count__of">von {heads}. Das Phantom zählt mit.</p>
      ) : (
        <div className={`confess ${players.length > 6 ? 'is-many' : ''}`}>
          <p>
            {truth} von {heads}, Phantom inklusive. Wer gibt’s zu? Das bringt 2 Punkte.
          </p>
          <div>
            {players.map((p) => (
              <button
                key={p.id}
                aria-pressed={brave.includes(p.id)}
                style={brave.includes(p.id) ? { background: p.color, color: inkOn(p.color) } : undefined}
                onClick={() => {
                  haptic('select');
                  setBrave((b) => (b.includes(p.id) ? b.filter((x) => x !== p.id) : [...b, p.id]));
                }}
              >
                {p.name}
              </button>
            ))}
          </div>
          <Dock>
            <Block onClick={() => setPhase('end')}>{brave.length ? 'Respekt. Weiter' : 'War wohl das Phantom'}</Block>
          </Dock>
        </div>
      )}
    </Screen>
  );
}
