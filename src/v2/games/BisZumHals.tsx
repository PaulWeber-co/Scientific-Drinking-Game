import { useEffect, useRef, useState } from 'react';
import { haptic } from '../../lib/haptics';
import { MESSES } from '../content/biszumhals';
import { DROWN_AT, SURVIVE_S, waterStep } from '../logic/rules';
import { useNight, usePlayerById, type Round } from '../store';
import { Flood, type FloodHandle } from '../ui/Flood';
import { Block, Dock, RoundEnd, Screen, Top } from '../ui/kit';
import { sfx } from '../ui/sfx';
import { GAMES } from './meta';
import { Leave } from './Leave';
import { micPossible, openEar, type Ear } from './mic';

const G = GAMES.biszumhals;

export function BisZumHals({ round }: { round: Round }) {
  const note = useNight((s) => s.note);
  const who = usePlayerById(round.spot);
  const mess = MESSES[round.card]!.t;
  const [phase, setPhase] = useState<'card' | 'tune' | 'run' | 'end'>('card');
  const [level, setLevel] = useState(0.3);
  const [sec, setSec] = useState(0);
  const [laughs, setLaughs] = useState<number[]>([]);
  const ear = useRef<Ear | null>(null);
  const speech = useRef(0.1);
  const pending = useRef(0);
  const flood = useRef<FloodHandle>(null);

  useEffect(() => () => ear.current?.close(), []);

  const start = async () => {
    ear.current = await openEar();
    setPhase(ear.current ? 'tune' : 'run');
  };

  // Einpegeln: So laut redet die Person. Nur was deutlich lauter ist, ist Lachen.
  useEffect(() => {
    if (phase !== 'tune') return;
    const heard: number[] = [];
    const poll = setInterval(() => heard.push(ear.current?.level() ?? 0), 50);
    const done = setTimeout(() => {
      heard.sort((a, b) => a - b);
      speech.current = Math.max(0.04, heard[Math.floor(heard.length * 0.85)] ?? 0.1);
      setPhase('run');
    }, 3500);
    return () => {
      clearInterval(poll);
      clearTimeout(done);
    };
  }, [phase]);

  useEffect(() => {
    if (phase !== 'run') return;
    let raf = 0;
    let l = 0.3;
    const begin = performance.now();
    let last = begin;
    let bubble = 0;
    const tick = (t: number) => {
      const dt = Math.min(0.05, Math.max(0, (t - last) / 1000));
      last = t;
      const s = (t - begin) / 1000;
      let laugh = pending.current;
      pending.current = 0;
      const loud = ear.current ? ear.current.level() / speech.current : 0;
      if (loud > 1.7) {
        laugh += Math.min(0.34, 0.12 + (loud - 1.7) * 0.12) * dt;
        bubble += dt;
        if (bubble > 0.25) {
          bubble = 0;
          setLaughs((x) => [...x.slice(-8), t]);
        }
      }
      l = waterStep(l, s, dt, laugh);
      setLevel(l);
      setSec(Math.floor(s));
      if (l >= DROWN_AT || s >= SURVIVE_S) {
        const secs = Math.min(SURVIVE_S, Math.round(s));
        note({ kind: 'neck', who: who.id, seconds: secs });
        ear.current?.close();
        ear.current = null;
        if (s >= SURVIVE_S) sfx.good();
        else sfx.flood();
        haptic(s >= SURVIVE_S ? 'success' : 'error');
        setSec(secs);
        setPhase('end');
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase, note, who.id]);

  if (phase === 'end') {
    const dry = sec >= SURVIVE_S;
    return (
      <RoundEnd
        air={dry ? G.air : G.water}
        big={sec}
        title={dry ? `Sekunden. ${who.name} hat sich rausgeredet.` : `Sekunden, dann war ${who.name} weg.`}
        gains={[{ id: who.id, n: Math.max(1, Math.round(sec / 5)) }]}
      >
        <p className="end__text">
          {dry ? 'Volle 50 Sekunden über Wasser. Glaubt dir trotzdem niemand.' : 'Je 5 Sekunden über Wasser gibt es einen Punkt.'}
        </p>
      </RoundEnd>
    );
  }

  const giggle = (e: React.PointerEvent) => {
    pending.current += 0.022;
    flood.current?.splash((e.clientX % 390) / 390, 150);
    setLaughs((x) => [...x.slice(-8), performance.now()]);
    haptic('tap');
  };
  const tapping = phase === 'run' && !ear.current;
  // Das Wasser startet an der Brust und endet über der Nase.
  const shown = 0.185 + (phase === 'run' ? level : 0.3) * 0.485;
  return (
    <Screen air={G.air} on={G.on} label={G.name}>
      <Flood ref={flood} level={shown} air={G.air} water={G.water} on={G.on} onWater={G.onWater} stiff={phase === 'run' ? 120 : 40}>
        <Swimmer worry={phase === 'run' ? level : 0.3} name={who.name} talking={phase !== 'card'} />
      </Flood>
      <div className={`mess ${phase === 'run' ? 'is-small' : ''}`}>
        <p>{who.name}, erklär das mal:</p>
        <h1>{mess}</h1>
      </div>
      {phase === 'card' && (
        <>
          <Top right={<Leave />} />
          <Dock>
            <Block bg={G.onWater} color={G.water} onClick={start}>
              Ich kann das erklären
            </Block>
          </Dock>
        </>
      )}
      {phase === 'tune' && (
        <div className="tune" role="status">
          <b>Sag laut: „Ich kann das alles erklären.“</b>
          <span>Das Handy misst nur, wie laut du sprichst. Gezählt wird, was lauter ist.</span>
        </div>
      )}
      {phase === 'run' && (
        <>
          <b className="mess__sec">{SURVIVE_S - sec}</b>
          {tapping ? (
            <div className="laugh" onPointerDown={giggle} />
          ) : (
            <p className="tune tune--low">Lacht, sonst geht {who.name} unter.</p>
          )}
          {laughs.map((id, i) => (
            <span key={id} className="ha" style={{ left: `${(i % 2 ? 62 : 3) + ((id * 7.3) % 14)}%` }} aria-hidden>
              {['Ha', 'Haha', 'Ha!', 'Hihi'][i % 4]}
            </span>
          ))}
          <Dock>
            <Block bg="color-mix(in srgb, #1557ff 78%, #111014)" color="#fff" onClick={() => (pending.current -= 2)}>
              Aufgeben
            </Block>
            {tapping && (
              <button className="block block--laugh" onPointerDown={giggle}>
                Lustig? Tippen!
                <small>{micPossible() ? 'Ohne Mikrofon zählt ihr selbst' : 'In der App hört das Handy euer Lachen'}</small>
              </button>
            )}
          </Dock>
        </>
      )}
    </Screen>
  );
}

/** Die Person im Wasser. Wird trocken und nass gezeichnet, das Wasser schneidet. */
function Swimmer({ worry, name, talking }: { worry: number; name: string; talking: boolean }) {
  const brow = worry > 0.55 ? -9 : 0;
  const eye = worry > 0.75 ? 10 : 7;
  return (
    <svg className={`swimmer ${talking ? 'is-talking' : ''}`} viewBox="0 0 390 560" preserveAspectRatio="xMidYMax slice" role="img" aria-label={`${name} im Wasser`}>
      <path className="ink" d="M195 318c-88 0-136 50-150 148L26 620h338l-19-154c-14-98-62-148-150-148z" />
      <path className="ink" d="M62 430C34 380 26 330 40 292c6-16 30-12 30 6-2 34 8 66 34 96zM328 430c28-50 36-100 22-138-6-16-30-12-30 6 2 34-8 66-34 96z" />
      <g className="swimmer__head">
        <path className="skin" d="M162 262h66v66c0 24-66 24-66 0z" />
        <path className="skin" d="M104 166c0-66 40-106 91-106s91 40 91 106-41 118-91 118-91-52-91-118z" />
        <path className="ink" d="M98 178C84 82 130 26 200 30c66 4 104 54 92 148-8-38-28-62-48-72-44 18-88 14-110 0-16 14-30 36-36 72z" />
        <path className="line" d={`M140 ${146 + brow}l34 ${-brow / 1.5 - 4}M250 ${146 + brow}l-34 ${-brow / 1.5 - 4}`} />
        <circle className="ink" cx="158" cy="170" r={eye} />
        <circle className="ink" cx="232" cy="170" r={eye} />
        <path className="line" d="M196 176l-8 26h14" />
        <g className="swimmer__mouth">
          {worry > 0.8 ? (
            <circle className="ink" cx="195" cy="238" r="13" />
          ) : worry > 0.5 ? (
            <path className="line" d="M167 240q9-10 18 0t18 0 18 0" />
          ) : (
            <path className="ink" d="M166 230q29 30 58 0z" />
          )}
        </g>
      </g>
    </svg>
  );
}
