import { useState } from 'react';
import { haptic } from '../../lib/haptics';
import { FACTS } from '../content/klugscheisser';
import { bluffPoints } from '../logic/rules';
import { inkOn } from '../logic/zones';
import { useNight, usePlayerById, type Round } from '../store';
import { Flood } from '../ui/Flood';
import { Block, Dock, Pass, RoundEnd, Screen, Top, useCountdown } from '../ui/kit';
import { sfx } from '../ui/sfx';
import { GAMES } from './meta';
import { Leave } from './Leave';

const G = GAMES.klugscheisser;
const SECONDS = 40;

export function Klugscheisser({ round }: { round: Round }) {
  const players = useNight((s) => s.players);
  const note = useNight((s) => s.note);
  const who = usePlayerById(round.spot);
  const fact = FACTS[round.card]!;
  const jury = players.filter((p) => p.id !== who.id);

  const [truth] = useState(() => Math.random() < 0.5);
  const [phase, setPhase] = useState<'pass' | 'secret' | 'talk' | 'vote' | 'end'>('pass');
  const [left, setLeft] = useState(SECONDS);
  const [votes, setVotes] = useState<Record<string, boolean>>({});

  useCountdown(
    SECONDS,
    phase === 'talk',
    (s) => {
      setLeft(s);
      if (s <= 5 && s > 0) sfx.beep();
    },
    () => {
      sfx.beep(true);
      setPhase('vote');
    },
  );

  if (phase === 'pass')
    return (
      <Pass to={who} line="Du hältst gleich einen Vortrag. Nur du siehst, ob er stimmt." onReady={() => setPhase('secret')} />
    );

  if (phase === 'secret')
    return (
      <Screen air={truth ? G.air : G.water} on={truth ? G.on : G.onWater} label="Nur für dich">
        <Top right={<Leave />}>Nur für dich</Top>
        <div className="secret">
          <h1>{fact.q}</h1>
          {truth ? (
            <>
              <p className="secret__tag">Die Antwort ist echt. Erzähl sie in deinen Worten:</p>
              <p className="secret__a">{fact.a}</p>
            </>
          ) : (
            <>
              <p className="secret__tag">Du hast keine Ahnung. Erfinde etwas. Diese Wörter helfen vielleicht:</p>
              <ul>
                {fact.hooks.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
            </>
          )}
        </div>
        <Dock>
          <Block onClick={() => setPhase('talk')}>Vortrag starten</Block>
        </Dock>
      </Screen>
    );

  if (phase === 'talk')
    return (
      <Screen air={G.air} on={G.on} label="Vortrag">
        <Flood level={0.1 + (left / SECONDS) * 0.5} air={G.air} water={G.water} on={G.on} onWater={G.onWater} stiff={8}>
          <div className="talk">
            <p>{who.name} weiß Bescheid:</p>
            <h1>{fact.q}</h1>
            <b>{left}</b>
          </div>
        </Flood>
        <Dock>
          <Block bg={G.onWater} color={G.water} onClick={() => setPhase('vote')}>
            Fertig, abstimmen
          </Block>
        </Dock>
      </Screen>
    );

  if (phase === 'vote') {
    const all = jury.every((p) => p.id in votes);
    return (
      <Screen air={G.air} on={G.on} label="Abstimmung">
        <Top right={<Leave />} />
        <div className="jury">
          <h1>Stimmt das, oder hat {who.name} es erfunden?</h1>
          <ul>
            {jury.map((p) => (
              <li key={p.id} role="radiogroup" aria-label={p.name}>
                {[true, false].map((v) => (
                  <button
                    key={String(v)}
                    role="radio"
                    aria-checked={votes[p.id] === v}
                    style={votes[p.id] === v ? { background: p.color, color: inkOn(p.color) } : undefined}
                    onClick={() => {
                      haptic('select');
                      setVotes((s) => ({ ...s, [p.id]: v }));
                    }}
                  >
                    {v ? 'Stimmt' : 'Erfunden'}
                  </button>
                ))}
                <span>{p.name}</span>
              </li>
            ))}
          </ul>
        </div>
        <Dock>
          <Block
            disabled={!all}
            onClick={() => {
              const { fooled } = bluffPoints(Object.values(votes), truth);
              note({ kind: 'bluff', who: who.id, fooled, of: jury.length, truth });
              haptic('heavy');
              if (fooled) sfx.good();
              else sfx.bad();
              setPhase('end');
            }}
          >
            Auflösen
          </Block>
        </Dock>
      </Screen>
    );
  }

  const p = bluffPoints(Object.values(votes), truth);
  return (
    <RoundEnd
      air={truth ? G.air : G.water}
      big={truth ? 'Echt' : 'Quatsch'}
      title={truth ? `${who.name} hat die Wahrheit gesagt.` : `${who.name} hat sich das ausgedacht.`}
      gains={[
        { id: who.id, n: p.speaker },
        ...jury.map((j) => ({ id: j.id, n: votes[j.id] === truth ? p.listener : 0 })),
      ]}
    >
      <p className="end__text">
        {truth ? '' : 'In Wahrheit: '}
        {fact.a}
      </p>
    </RoundEnd>
  );
}
