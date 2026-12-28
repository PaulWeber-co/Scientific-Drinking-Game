import { Icon } from '../../components/icons';
import { Avatar } from '../../components/ui/Avatar';
import { formatStamp } from '../../lib/format';
import { haptic } from '../../lib/haptics';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { GamePlayer } from '../types';

/**
 * Große Spielkarte – der zentrale visuelle Anker fast aller Spiele.
 *
 * Sie ist ein Foto-Abzug: cremeweißes Papier außen, die Spielfarbe im Bild,
 * Blitzfleck und Vignette wie bei einer Einwegkamera. Dieselbe Sprache wie
 * die Bilder im Album – Spielen und Fotografieren sind ein Abend, nicht
 * zwei Funktionen.
 */
export function BigCard({
  kicker,
  children,
  footer,
  tone = 'default',
  animateKey,
}: {
  kicker?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  tone?: 'default' | 'accent' | 'danger';
  animateKey?: string | number;
}) {
  return (
    <div key={animateKey} className="abzug bigcard">
      <div className={`abzug__foto abzug__foto--${tone}`}>
        {kicker && <div className="bigcard__kicker">{kicker}</div>}
        <div className="bigcard__text t-balance">{children}</div>
        {footer && <div className="bigcard__footer">{footer}</div>}
      </div>
      <span className="abzug__stempel" aria-hidden>
        {formatStamp()}
      </span>
    </div>
  );
}

/**
 * Platz in einer Rangliste als Prägeetikett. Die ersten drei in Gold, Silber
 * und Bronze, der Rest als dunkles Band mit der Spielfarbe an der Kante.
 */
export function RankTag({ place }: { place: number }) {
  return (
    <div className={`result-row__rank ${place <= 3 ? `result-row__rank--${place}` : ''}`}>
      {place}
    </div>
  );
}

export function PlayerChip({ player, note }: { player: GamePlayer; note?: ReactNode }) {
  return (
    <span className={`pchip ${player.online === false ? 'pchip--off' : ''}`}>
      <Avatar name={player.name} color={player.color} photo={player.photo} size="sm" />
      <span className="pchip__name">{player.name}</span>
      {player.drinkIcon && <Icon name={player.drinkIcon} size={15} className="pchip__drink" />}
      {note && <span className="t-caption">{note}</span>}
    </span>
  );
}

export function WaitingFor({ names, what }: { names: string[]; what: string }) {
  return (
    <div className="waiting">
      <div className="spinner" />
      <div className="stack-2">
        <div className="t-headline">{what}</div>
        <div className="t-sub">{names.length ? names.join(', ') : 'niemand mehr'}</div>
      </div>
    </div>
  );
}

/** Countdown. Ruft onDone genau einmal auf. */
export function Countdown({
  until,
  onDone,
  size = 'lg',
}: {
  until: number;
  onDone?: () => void;
  size?: 'sm' | 'lg';
}) {
  const [left, setLeft] = useState(() => Math.max(0, until - Date.now()));
  const fired = useRef(false);
  useEffect(() => {
    fired.current = false;
    const t = setInterval(() => {
      const l = Math.max(0, until - Date.now());
      setLeft(l);
      if (l <= 0 && !fired.current) {
        fired.current = true;
        onDone?.();
      }
    }, 100);
    return () => clearInterval(t);
  }, [until, onDone]);
  const s = Math.ceil(left / 1000);
  return (
    <div className={`countdown countdown--${size} t-mono-num ${s <= 5 ? 'countdown--hot' : ''}`}>
      {s}
    </div>
  );
}

/** Ein einfacher Fortschrittsring (Rundenanzeige, Timer). */
export function Ring({ value, label }: { value: number; label?: ReactNode }) {
  const pct = Math.max(0, Math.min(1, value));
  return (
    <div
      className="ring"
      style={{ ['--pct' as string]: `${pct * 360}deg` }}
      role="img"
      aria-label={typeof label === 'string' ? label : undefined}
    >
      <div className="ring__inner">{label}</div>
    </div>
  );
}

export function Choice({
  options,
  onPick,
  disabled,
}: {
  options: { id: string; label: ReactNode; tone?: string }[];
  onPick: (id: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="choice">
      {options.map((o) => (
        <button
          key={o.id}
          className="choice__btn pressable"
          style={o.tone ? { ['--tint' as string]: o.tone } : undefined}
          disabled={disabled}
          onClick={() => onPick(o.id)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Gleichzeitige Abstimmung auf einen Mitspieler. */
export function VoteGrid({
  players,
  myVote,
  onVote,
  exclude = [],
  disabled,
}: {
  players: GamePlayer[];
  myVote?: string;
  onVote: (id: string) => void;
  exclude?: string[];
  disabled?: boolean;
}) {
  return (
    <div className="votegrid">
      {players
        .filter((p) => !exclude.includes(p.id))
        .map((p, i) => (
          <button
            key={p.id}
            className={`votecard pressable ${myVote === p.id ? 'votecard--on' : ''}`}
            style={{ ['--i' as string]: i }}
            disabled={disabled || Boolean(myVote)}
            onClick={() => onVote(p.id)}
          >
            <Avatar name={p.name} color={p.color} photo={p.photo} />
            <span className="votecard__name">{p.name}</span>
          </button>
        ))}
    </div>
  );
}

/** Ergebnis einer Abstimmung als animierte Balken. */
export function VoteResult({
  players,
  counts,
  highlight,
}: {
  players: GamePlayer[];
  counts: Record<string, number>;
  highlight?: string | null;
}) {
  const max = Math.max(1, ...Object.values(counts));
  const ranked = [...players].sort((a, b) => (counts[b.id] ?? 0) - (counts[a.id] ?? 0));
  return (
    <div className="stack-2">
      {ranked.map((p, i) => {
        const n = counts[p.id] ?? 0;
        return (
          <div
            key={p.id}
            className={`votebar ${highlight === p.id ? 'votebar--top' : ''}`}
            style={{ ['--i' as string]: i, ['--pct' as string]: `${(n / max) * 100}%` }}
          >
            <span className="votebar__fill" />
            <Avatar name={p.name} color={p.color} photo={p.photo} size="sm" />
            <span className="grow t-headline">{p.name}</span>
            <span className="t-mono-num t-headline">{n}</span>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Wer hat die meisten Finger? Ein Tipp auf den Namen, bestätigen, fertig.
 *
 * Bei Gleichstand lassen sich mehrere antippen. Der Knopf sagt, wen es
 * trifft – so fällt ein Vertipper auf, bevor jemand zu Unrecht trinkt.
 */
export function PickMost({ players, onSubmit }: { players: GamePlayer[]; onSubmit: (ids: string[]) => void }) {
  const [picked, setPicked] = useState<string[]>([]);
  const names = players.filter((p) => picked.includes(p.id)).map((p) => p.name);
  const label =
    names.length === 0
      ? 'Wen trifft es?'
      : names.length === 1
        ? `${names[0]} trinkt`
        : names.length === 2
          ? `${names.join(' und ')} trinken`
          : `Diese ${names.length} trinken`;
  return (
    <div className="stack-3">
      <div className="votegrid">
        {players.map((p, i) => {
          const on = picked.includes(p.id);
          return (
            <button
              key={p.id}
              className={`votecard pressable ${on ? 'votecard--on' : ''}`}
              style={{ ['--i' as string]: i }}
              aria-pressed={on}
              onClick={() => {
                haptic('select');
                setPicked((cur) => (on ? cur.filter((id) => id !== p.id) : [...cur, p.id]));
              }}
            >
              <Avatar name={p.name} color={p.color} photo={p.photo} />
              <span className="votecard__name">{p.name}</span>
            </button>
          );
        })}
      </div>
      <button
        className="btn btn--brand btn--block btn--lg"
        disabled={!picked.length}
        onClick={() => onSubmit(picked)}
      >
        {label}
      </button>
    </div>
  );
}

/**
 * Abstimmen auf einem geteilten Handy: alle zeigen auf drei gleichzeitig,
 * danach trägt die Person mit dem Handy ein, wie viele Finger wer bekam.
 *
 * Eine Zeile pro Person mit einem Zähler statt Texteingabe. Ein Stepper
 * braucht kein Zahlenfeld samt Tastatur und lässt sich nicht vertippen – auf
 * einem Handy, das gerade herumgereicht oder in der Mitte liegt, ist Tippen
 * auf +/- schneller als eine Zahl einzutippen.
 *
 * Steht hier und nicht in einem Spiel, weil jede Abstimmung über `action.by`
 * am geteilten Handy nur EINE Stimme kennt: alle Aktionen tragen dort die
 * Kennung des Gerätebesitzers.
 */
export function FingerTally({
  players,
  onSubmit,
  voters = players.length,
  requireVote = false,
  limitVotes = false,
}: {
  /** Wer Finger abbekommen kann. */
  players: GamePlayer[];
  onSubmit: (counts: Record<string, number>) => void;
  /** Wie viele Leute zeigen – Obergrenze je Zeile. Standard: alle in `players`. */
  voters?: number;
  /** true = ohne einen einzigen Finger lässt sich nicht aufdecken. */
  requireVote?: boolean;
  limitVotes?: boolean;
}) {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const total = limitVotes
    ? players.reduce((sum, p) => sum + (counts[p.id] ?? 0), 0)
    : Object.values(counts).reduce((a, b) => a + b, 0);
  const difference = Math.abs(voters - total);
  const amount = `${difference} ${difference === 1 ? 'Stimme' : 'Stimmen'}`;
  const bump = (id: string, delta: number) => {
    haptic('select');
    setCounts((c) => ({
      ...c,
      [id]: Math.max(0, Math.min(voters, (c[id] ?? 0) + delta)),
    }));
  };
  return (
    <div className="stack-3">
      <div className="stack-2">
        {players.map((p, i) => (
          <div key={p.id} className="result-row" style={{ ['--i' as string]: i }}>
            {/* Die ganze linke Hälfte zählt hoch: ein großes Ziel statt des
                kleinen Plus, an dem man im Halbdunkel vorbeitippt. */}
            <button
              className="grow pressable fingerzeile"
              aria-hidden="true"
              tabIndex={-1}
              onClick={() => bump(p.id, 1)}
            >
              <PlayerChip player={p} />
            </button>
            <button
              className="btn btn--gray btn--sm"
              aria-label={`Weniger Finger bei ${p.name}`}
              onClick={() => bump(p.id, -1)}
            >
              <Icon name="minus" size={15} strokeWidth={2.2} />
            </button>
            <span className="t-mono-num" style={{ minWidth: 22, textAlign: 'center' }}>
              {counts[p.id] ?? 0}
            </span>
            <button
              className="btn btn--gray btn--sm"
              aria-label={`Mehr Finger bei ${p.name}`}
              onClick={() => bump(p.id, 1)}
            >
              <Icon name="plus" size={15} strokeWidth={2.2} />
            </button>
          </div>
        ))}
      </div>
      <p className="t-caption t-center">
        {limitVotes && <span>Stimmen {total}/{voters}</span>}
        {limitVotes && total !== voters && ' · '}
        {limitVotes && total !== voters
          ? total > voters
            ? <span>{`${amount} zu viel`}</span>
            : <span>{`Noch ${amount} offen`}</span>
          : !limitVotes && `Insgesamt eingetragen: ${total} von ${voters}`}
      </p>
      <button
        className="btn btn--brand btn--block btn--lg"
        disabled={(requireVote && total === 0) || (limitVotes && total > voters)}
        onClick={() => onSubmit(counts)}
      >
        Aufdecken
      </button>
    </div>
  );
}

/** Zahl, die beim Erscheinen hochzählt. */
export function CountUp({ value, duration = 700 }: { value: number; duration?: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (value <= 0) {
      setShown(0);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      // Weiches Ausklingen statt linearem Hochzaehlen
      setShown(Math.round(value * (1 - Math.pow(1 - t, 3))));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return <>{shown}</>;
}
