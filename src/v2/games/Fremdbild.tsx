import { useEffect, useState } from 'react';
import { haptic } from '../../lib/haptics';
import { SCALES } from '../content/fremdbild';
import { gapPoints, gapVerdict } from '../logic/rules';
import { useNight, usePlayerById, type Round } from '../store';
import { Dial, toLevel } from '../ui/Dial';
import { Block, Dock, Pass, RoundEnd, Screen, Top } from '../ui/kit';
import { Flood } from '../ui/Flood';
import { Staff } from '../ui/Staff';
import { sfx } from '../ui/sfx';
import { FLOOR, SPAN } from '../ui/Dial';
import { GAMES } from './meta';
import { Leave } from './Leave';

const G = GAMES.fremdbild;
const colors = { air: G.air, water: G.water, on: G.on, onWater: G.onWater };

export function Fremdbild({ round }: { round: Round }) {
  const players = useNight((s) => s.players);
  const note = useNight((s) => s.note);
  const who = usePlayerById(round.spot);
  const scale = SCALES[round.card]!;
  const q = scale.t.replace('{x}', who.name);

  const [phase, setPhase] = useState<'pass' | 'self' | 'back' | 'group' | 'reveal' | 'end'>('pass');
  const [self, setSelf] = useState(50);
  const [group, setGroup] = useState(50);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (phase !== 'reveal') return;
    const ids = [
      setTimeout(() => {
        setStep(1);
        sfx.drop(group / 100);
      }, 500),
      setTimeout(() => {
        setStep(2);
        sfx.slap();
        haptic('heavy');
      }, 2300),
      setTimeout(() => setStep(3), 3100),
    ];
    return () => ids.forEach(clearTimeout);
  }, [phase, group]);

  if (phase === 'pass')
    return (
      <Pass
        to={who}
        line={`Es geht um dich. Stell ein, wie du dich selbst siehst. Und zwar ehrlich.`}
        onReady={() => setPhase('self')}
      />
    );

  if (phase === 'self' || phase === 'group') {
    const mine = phase === 'self';
    const value = mine ? self : group;
    return (
      <Screen air={G.air} on={G.on} label={q}>
        <div className="plate">
          <Top right={<Leave />}>{mine ? 'Geheim' : 'Ihr alle zusammen'}</Top>
          <h1>{q}</h1>
        </div>
        <div className="stage">
          <Dial {...colors} value={value} onChange={mine ? setSelf : setGroup} label={q}>
            <p className="scale__pole scale__pole--high">{scale.high}</p>
            <b className="scale__n">{value}</b>
            <p className="scale__pole scale__pole--low">{scale.low}</p>
          </Dial>
        </div>
        <Dock>
          <Block
            onClick={() => {
              if (mine) setPhase('back');
              else {
                note({ kind: 'gap', who: who.id, self, group, what: q });
                setPhase('reveal');
              }
            }}
          >
            {mine ? 'So bin ich' : 'So ist es'}
          </Block>
        </Dock>
      </Screen>
    );
  }

  if (phase === 'back')
    return (
      <Screen air={G.water} on={G.onWater} label="Zurück in die Mitte">
        <div className="call">
          <h1 className="call__big">Handy in die Mitte.</h1>
          <p className="call__card">
            {who.name} macht ab jetzt ein Pokerface. Ihr anderen redet und stellt zusammen einen Pegel ein.
          </p>
        </div>
        <Dock>
          <Block onClick={() => setPhase('group')}>Wir sind so weit</Block>
        </Dock>
      </Screen>
    );

  const gap = Math.abs(self - group);
  if (phase === 'end') {
    const n = gapPoints(gap);
    return (
      <RoundEnd
        air={G.air}
        big={gap}
        title={gap === 0 ? 'daneben. Volltreffer!' : n ? 'daneben. Das zählt für alle.' : 'daneben. Redebedarf.'}
        gains={players.map((p) => ({ id: p.id, n }))}
      />
    );
  }

  return (
    <Screen air={G.air} on={G.on} label="Auflösung">
      <div className="plate">
        <h1>{q}</h1>
      </div>
      <div className="stage">
        <Flood {...colors} level={step >= 1 ? toLevel(group) : 0.03} stiff={16}>
          <div className="dial__staff" style={{ bottom: `${FLOOR * 100}%`, height: `${SPAN * 100}%` }}>
            <Staff />
          </div>
          {step >= 3 && <b className="scale__n is-stamped">{gap}</b>}
          {step >= 3 && <p className="scale__say">{gapVerdict(self, group, who.name)}</p>}
        </Flood>
        {step >= 1 && (
          <span className={`mark mark--group ${group < self ? 'is-below' : ''}`} style={{ bottom: `${toLevel(group) * 100}%` }}>
            Ihr sagt {group}
          </span>
        )}
        {step >= 2 && (
          <span className={`mark mark--self ${self <= group ? 'is-below' : ''}`} style={{ bottom: `${toLevel(self) * 100}%` }}>
            <i />
            {who.name} sagt {self}
          </span>
        )}
      </div>
      {step >= 3 && (
        <Dock>
          <Block onClick={() => setPhase('end')}>Weiter</Block>
        </Dock>
      )}
    </Screen>
  );
}
