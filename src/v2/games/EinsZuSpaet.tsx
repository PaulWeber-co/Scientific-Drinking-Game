import { useState } from 'react';
import { haptic } from '../../lib/haptics';
import { CHAINS } from '../content/zuspaet';
import { useNight, usePlayerById, type Round } from '../store';
import { Flood } from '../ui/Flood';
import { Block, Dock, Pass, QUIET, RoundEnd, Screen, Top, useCountdown } from '../ui/kit';
import { sfx } from '../ui/sfx';
import { GAMES } from './meta';
import { Leave } from './Leave';

const G = GAMES.zuspaet;
const SECONDS = 70;

export function EinsZuSpaet({ round }: { round: Round }) {
  const players = useNight((s) => s.players);
  const note = useNight((s) => s.note);
  const who = usePlayerById(round.spot);
  const reader = players[(players.findIndex((p) => p.id === who.id) + 1) % players.length]!;
  const { q } = CHAINS[round.card]!;

  const [phase, setPhase] = useState<'pass' | 'run' | 'end'>('pass');
  const [i, setI] = useState(0);
  const [hits, setHits] = useState(0);
  const [left, setLeft] = useState(SECONDS);

  const stop = (n: number) => {
    note({ kind: 'late', who: who.id, hits: n });
    if (n >= 6) sfx.good();
    else sfx.bad();
    setPhase('end');
  };
  useCountdown(
    SECONDS,
    phase === 'run',
    (s) => {
      setLeft(s);
      if (s <= 5 && s > 0) sfx.beep();
    },
    () => stop(hits),
  );

  if (phase === 'pass')
    return (
      <Pass
        to={reader}
        action="Ich lese vor"
        line={`Du liest vor, ${who.name} antwortet. Aber immer auf die Frage davor. Stell dich gegenüber hin, lies zügig.`}
        onReady={() => setPhase('run')}
      />
    );

  if (phase === 'end')
    return (
      <RoundEnd
        air={G.water}
        big={hits}
        title={`von ${q.length} richtig zu spät.`}
        gains={[{ id: who.id, n: hits }]}
      >
        <p className="end__text">
          {hits >= q.length - 1
            ? `${who.name} lebt offenbar in der Vergangenheit.`
            : 'Dein Gehirn wollte die richtige Frage beantworten. Das war der Fehler.'}
        </p>
      </RoundEnd>
    );

  const answer = (ok: boolean) => {
    const n = hits + (ok ? 1 : 0);
    if (ok) sfx.drop(n / q.length);
    haptic(ok ? 'success' : 'error');
    setHits(n);
    if (i >= q.length) stop(n);
    else setI(i + 1);
  };

  const last = i >= q.length;
  return (
    <Screen air={G.air} on={G.on} label={G.name}>
      <Flood level={0.27 + (left / SECONDS) * 0.27} air={G.air} water={G.water} on={G.on} onWater={G.onWater} stiff={8}>
        <div className="late">
          <div className="late__now" key={i}>
            <p className="late__tag">{last ? 'Nichts mehr fragen' : i === 0 ? 'Vorlesen. Noch keine Antwort!' : 'Vorlesen'}</p>
            <h1>{last ? 'Jetzt fehlt noch die letzte Antwort.' : q[i]}</h1>
          </div>
          <b className="late__sec">{left}</b>
          <p className="late__before">
            {i > 0 ? (
              <>
                Richtig ist jetzt die Antwort auf
                <b>{q[i - 1]}</b>
              </>
            ) : (
              <>
                {who.name} bleibt still.
                <b>Erst ab der zweiten Frage wird geantwortet.</b>
              </>
            )}
          </p>
        </div>
      </Flood>
      <Top right={<Leave />}>
        {hits} richtig
      </Top>
      <Dock>
        {i === 0 ? (
          <Block onClick={() => setI(1)}>Nächste Frage</Block>
        ) : (
          <>
            <Block {...QUIET} sound={false} onClick={() => answer(false)}>
              Verhaspelt
            </Block>
            <Block grow={1.5} sound={false} onClick={() => answer(true)}>
              Sitzt
            </Block>
          </>
        )}
      </Dock>
    </Screen>
  );
}
