import { useEffect, useRef, useState } from 'react';
import { haptic } from '../../lib/haptics';
import { DARES } from '../content/schmerzgrenze';
import { inkOn } from '../logic/zones';
import { priceAt, priceSchedule, TOP_PRICE } from '../logic/rules';
import { useNight, type Player, type Round } from '../store';
import { Fit } from '../ui/Fit';
import { Flood, type FloodHandle } from '../ui/Flood';
import { Block, Dock, QUIET, RoundEnd, Screen, Top } from '../ui/kit';
import { sfx } from '../ui/sfx';
import { GAMES } from './meta';
import { Leave } from './Leave';

const G = GAMES.schmerzgrenze;

export function Schmerzgrenze({ round }: { round: Round }) {
  const players = useNight((s) => s.players);
  const note = useNight((s) => s.note);
  const dare = DARES[round.card]!.t;
  const [phase, setPhase] = useState<'card' | 'climb' | 'caught' | 'over' | 'end'>('card');
  const [price, setPrice] = useState(1);
  const [fill, setFill] = useState(0);
  const [who, setWho] = useState<Player | null>(null);
  const [big, setBig] = useState<number>();
  const [gains, setGains] = useState<{ id: string; n: number }[]>([]);
  const [title, setTitle] = useState('');
  const flood = useRef<FloodHandle>(null);

  useEffect(() => {
    if (phase !== 'climb') return;
    const plan = priceSchedule();
    const start = performance.now();
    let shown = 1;
    let raf = 0;
    const tick = (t: number) => {
      const at = priceAt(plan, t - start);
      setFill(at.fill);
      if (at.over) {
        sfx.flood();
        haptic('boom');
        setPhase('over');
        return;
      }
      if (at.price !== shown) {
        shown = at.price;
        setPrice(shown);
        sfx.drop(shown / TOP_PRICE);
        haptic('tick');
        flood.current?.splash(Math.random(), -160 - shown * 8);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase]);

  const grab = (p: Player) => {
    if (phase !== 'climb') return;
    sfx.slap();
    haptic('heavy');
    setWho(p);
    setPhase('caught');
  };

  const finish = (t: string, g: { id: string; n: number }[]) => {
    setTitle(t);
    setGains(g);
    setPhase('end');
  };

  if (phase === 'end') return <RoundEnd air={G.air} big={big} title={title} gains={gains} />;

  if (phase === 'caught' && who)
    return (
      <Screen air={who.color} label="Zugeschlagen">
        <div className="call">
          <Fit as="h1" max={150}>
            {who.name}
          </Fit>
          <p className="call__sub">macht’s für {price}.</p>
          <p className="call__card">{dare}</p>
        </div>
        <Dock>
          <Block
            {...QUIET}
            onClick={() => {
              note({ kind: 'chicken', who: who.id });
              sfx.bad();
              finish(
                `${who.name} kneift. Punkte für alle anderen.`,
                players.filter((p) => p.id !== who.id).map((p) => ({ id: p.id, n: 2 })),
              );
            }}
          >
            Gekniffen
          </Block>
          <Block
            grow={1.6}
            onClick={() => {
              note({ kind: 'price', who: who.id, price, what: dare });
              sfx.good();
              setBig(price);
              finish(`Punkte für ${who.name}. Respekt.`, [{ id: who.id, n: price }]);
            }}
          >
            Gemacht
          </Block>
        </Dock>
      </Screen>
    );

  if (phase === 'over')
    return (
      <Screen air={G.water} on={G.onWater} label="Übergelaufen">
        <div className="call">
          <Fit as="h1" max={150}>
            Übergelaufen
          </Fit>
          <p className="call__sub">Niemand wollte. Jetzt machen es alle.</p>
          <p className="call__card">{dare}</p>
        </div>
        <Dock>
          <Block
            {...QUIET}
            onClick={() => {
              note({ kind: 'flood' });
              finish('Alle gekniffen. Niemand redet darüber.', []);
            }}
          >
            Alle kneifen
          </Block>
          <Block
            grow={1.6}
            onClick={() => {
              note({ kind: 'flood' });
              sfx.good();
              finish('Alle haben es getan.', players.map((p) => ({ id: p.id, n: 4 })));
            }}
          >
            Alle gemacht
          </Block>
        </Dock>
      </Screen>
    );

  const half = Math.ceil(players.length / 2);
  const sides = [players.slice(0, half), players.slice(half)];
  const climbing = phase === 'climb';
  return (
    <Screen air={G.air} on={G.on} label={G.name}>
      <Flood ref={flood} level={climbing ? 0.02 + fill * 0.98 : 0.02} air={G.air} water={G.water} on={G.on} onWater={G.onWater}>
        <div className={`pain ${climbing ? 'is-live' : ''}`}>
          <p className="pain__dare">{dare}</p>
          {climbing && (
            <b className="pain__price" style={{ fontStretch: `${56 + (price / TOP_PRICE) * (price > 9 ? 26 : 120)}%` }}>
              {price}
            </b>
          )}
        </div>
      </Flood>
      {climbing ? (
        sides.map((side, i) => (
          <div key={i} className={`hands hands--${i ? 'right' : 'left'}`}>
            {side.map((p) => (
              <button
                key={p.id}
                style={{ background: p.color, color: inkOn(p.color) }}
                onPointerDown={() => grab(p)}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && grab(p)}
              >
                {/* Lange Namen schrumpfen, bis sie in ihr Feld passen. */}
                <span style={{ fontSize: `min(25px, ${(100 / side.length / (p.name.length * 0.76)).toFixed(2)}vh)` }}>
                  {p.name}
                </span>
              </button>
            ))}
          </div>
        ))
      ) : (
        <>
          <Top right={<Leave />} />
          <p className="foot">Handy in die Mitte. Wer zuerst zuschlägt, macht’s und kriegt die Punkte.</p>
          <Dock>
            <Block onClick={() => setPhase('climb')}>Preis steigen lassen</Block>
          </Dock>
        </>
      )}
    </Screen>
  );
}
