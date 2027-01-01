import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { haptic } from '../../lib/haptics';
import { inkOn } from '../logic/zones';
import { GAMES } from '../games/meta';
import { useNight, type Player } from '../store';
import { Fit } from './Fit';
import { sfx } from './sfx';
import { tide } from './Tide';

export type Tint = { '--air'?: string; '--on'?: string; '--water'?: string; '--on-water'?: string };
export const tint = (v: Tint): CSSProperties => v as CSSProperties;

/** Ein Bildschirm: eine Farbe bis an alle Kanten. */
export function Screen({
  air,
  on = inkOn(air),
  children,
  label,
}: {
  air: string;
  on?: string;
  children: ReactNode;
  label: string;
}) {
  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', air);
    document.body.style.background = air;
  }, [air]);
  return (
    <main className="screen" style={tint({ '--air': air, '--on': on })} aria-label={label}>
      {children}
    </main>
  );
}

export function Top({ onBack, children, right, back = 'Zurück' }: { onBack?: () => void; children?: ReactNode; right?: ReactNode; back?: string }) {
  return (
    <header className="top">
      {onBack && (
        <button className="top__btn" onClick={onBack} aria-label={back}>
          <svg viewBox="0 0 24 24" aria-hidden>
            {back === 'Schließen' ? <path d="M5 5l14 14M19 5L5 19" /> : <path d="M14 4l-8 8 8 8" />}
          </svg>
        </button>
      )}
      <div className="top__mid">{children}</div>
      {right}
    </header>
  );
}

/** Aktionen sitzen als Blöcke bündig am unteren Rand. */
export function Dock({ children }: { children: ReactNode }) {
  return <footer className="dock">{children}</footer>;
}

export function Block({
  children,
  onClick,
  bg = 'var(--on)',
  color = 'var(--air)',
  grow = 1,
  disabled,
  sound = true,
}: {
  children: ReactNode;
  onClick: () => void;
  bg?: string;
  color?: string;
  grow?: number;
  disabled?: boolean;
  sound?: boolean;
}) {
  return (
    <button
      className="block"
      style={{ background: bg, color, flexGrow: grow }}
      disabled={disabled}
      onClick={() => {
        haptic('press');
        if (sound) sfx.tap();
        onClick();
      }}
    >
      {children}
    </button>
  );
}

/** Flächiger Ton einer Farbe, halb so laut: für den zweiten Knopf. */
export const QUIET = { bg: 'color-mix(in srgb, var(--on) 14%, var(--air))', color: 'var(--on)' } as const;
const QUIETER = { bg: 'color-mix(in srgb, var(--on) 24%, var(--air))', color: 'var(--on)' } as const;

/** „Gib das Handy an …" – in der Farbe der Person, bildschirmfüllend. */
export function Pass({ to, line, action, onReady }: { to: Player; line: string; action?: string; onReady: () => void }) {
  return (
    <Screen air={to.color} label={`Handy an ${to.name}`}>
      <div className="pass">
        <p className="pass__line">Handy an</p>
        <Fit as="h1" max={170}>
          {to.name}
        </Fit>
        <p className="pass__note">{line}</p>
      </div>
      <Dock>
        <Block onClick={onReady}>{action ?? `Ich bin ${to.name}`}</Block>
      </Dock>
    </Screen>
  );
}

/** Nach jeder Runde: wer was bekommen hat, und wie es weitergeht. */
export function RoundEnd({
  air,
  big,
  title,
  children,
  gains,
}: {
  air: string;
  /** Die eine Zahl der Runde, plakatgroß. Der Titel liest sich daran weiter. */
  big?: number | string;
  title: string;
  children?: ReactNode;
  gains: { id: string; n: number }[];
}) {
  const { players, pegel, drift, game, score, finishRound, deal, ebb, go, drifted } = useNight();
  const before = useRef(pegel);
  const booked = useRef(false);
  useEffect(() => {
    if (booked.current) return;
    booked.current = true;
    gains.forEach((g) => g.n && score(g.id, g.n));
    finishRound();
    // Genau einmal je Runde: `gains` gehört zum Ergebnis und ändert sich nicht.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const got = gains.filter((g) => g.n > 0);
  const over = drift !== null && drift <= 0;
  return (
    <Screen air={air} label="Ergebnis">
      <Top right={<Gauge from={before.current} to={pegel} />} />
      <div className="end">
        {typeof big === 'number' && (
          <b className="end__big" aria-hidden>
            <span>{big}</span>
          </b>
        )}
        {typeof big === 'string' && (
          <div className="end__word">
            <Fit max={150}>{big}</Fit>
          </div>
        )}
        <h1 className="end__title">
          {typeof big === 'number' && <span className="sr">{big} </span>}
          {title}
        </h1>
        {children}
        {got.length > 0 && (
          <ul className={`gains ${got.length > 6 ? 'is-many' : ''}`}>
            {got.map((g, i) => {
              const p = players.find((x) => x.id === g.id);
              return p ? (
                <li key={g.id} style={{ background: p.color, color: inkOn(p.color), animationDelay: `${i * 70}ms` }}>
                  <span>{p.name}</span>
                  <b>
                    <i>+</i>
                    {g.n}
                  </b>
                </li>
              ) : null;
            })}
          </ul>
        )}
      </div>
      <Dock>
        <Block {...QUIET} onClick={() => tide(GAMES[game].water, () => go(drift === null ? 'games' : 'home'), true)}>
          Schluss
        </Block>
        <Block
          {...QUIETER}
          onClick={() => {
            ebb();
            sfx.flood();
          }}
        >
          Pegel senken
        </Block>
        <Block grow={2.2} onClick={() => {
            const { water } = GAMES[game];
            tide(water, over ? () => go('night') : drift === null ? () => deal() : drifted);
          }}>
          {over ? 'Zum Protokoll' : drift === null ? 'Noch eine Runde' : 'Weiter'}
        </Block>
      </Dock>
    </Screen>
  );
}

/** Kleine Anzeige oben rechts: so hoch steht der Abend. */
export function Gauge({ from, to }: { from?: number; to: number }) {
  return (
    <div className="gauge" role="img" aria-label={`Pegel ${to} von 100`}>
      <b>{to}</b>
      <span className="gauge__tube">
        <i style={tint({ '--from': String(from ?? to), '--to': String(to) } as Tint)} key={to} />
      </span>
    </div>
  );
}

/** Zählt Sekunden herunter und meldet sich bei null. */
export function useCountdown(seconds: number, running: boolean, onTick: (left: number) => void, onEnd: () => void) {
  const cb = useRef({ onTick, onEnd });
  cb.current = { onTick, onEnd };
  useEffect(() => {
    if (!running) return;
    let left = seconds;
    const id = setInterval(() => {
      left--;
      cb.current.onTick(left);
      if (left <= 0) {
        clearInterval(id);
        cb.current.onEnd();
      }
    }, 1000);
    return () => clearInterval(id);
  }, [seconds, running]);
}
