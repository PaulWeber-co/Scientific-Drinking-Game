import type { ReactNode } from 'react';
import { Avatar } from '../../components/ui/Avatar';
import type { GamePlayer } from '../types';
import type { Seat, State } from './game';

/** Spieler zu einem Sitzplatz – auch wenn die Person die Lobby verlassen hat. */
export function playerFor(seat: Seat, players: GamePlayer[]): GamePlayer {
  return (
    players.find((p) => p.id === seat.id) ?? {
      id: seat.id,
      name: seat.name,
      color: seat.color,
      online: false,
    }
  );
}

export function isAway(id: string, players: GamePlayer[]): boolean {
  const p = players.find((x) => x.id === id);
  return !p || p.online === false;
}

export function firstName(name: string): string {
  return name.split(/\s+/)[0] || name;
}

/** Sitzplätze ab der Person links von mir – ich stehe am Ende. */
export function seatsFromMe(state: State, meId: string): Seat[] {
  const i = state.seats.findIndex((s) => s.id === meId);
  if (i < 0) return state.seats;
  return [...state.seats.slice(i + 1), ...state.seats.slice(0, i + 1)];
}

// ---------------------------------------------------------------------------
// Die Reihe oben: wer sitzt, wer hat wie viele, wer ist dran
// ---------------------------------------------------------------------------

export function SeatStrip({
  state,
  players,
  me,
}: {
  state: State;
  players: GamePlayer[];
  me: GamePlayer;
}) {
  return (
    <div className="uno-seats" role="list" aria-label="Die Runde">
      {seatsFromMe(state, me.id).map((seat) => {
        const p = playerFor(seat, players);
        const mine = seat.id === me.id;
        const away = isAway(seat.id, players);
        const auto = state.auto[seat.id];
        const cards = (state.hands[seat.id] ?? []).length;
        const turn = state.turn === seat.id;
        const called = state.called[seat.id] && cards === 1;
        return (
          <div
            key={seat.id}
            role="listitem"
            className={[
              'uno-seat',
              turn && 'uno-seat--turn',
              mine && 'uno-seat--me',
              away && 'uno-seat--away',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            <span className="uno-seat__avatar">
              <Avatar name={p.name} color={p.color} photo={p.photo} size="sm" />
              {cards > 0 && (
                <span
                  className={`uno-seat__cards t-mono-num ${cards === 1 ? 'uno-seat__cards--uno' : ''}`}
                >
                  {cards}
                </span>
              )}
            </span>
            <span className="uno-seat__name">{mine ? 'Du' : firstName(seat.name)}</span>
            {called && <span className="uno-seat__tag">UNO!</span>}
            {(away || auto) && <span className="uno-seat__tag">{auto ? 'Autopilot' : 'weg'}</span>}
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Punkte und Runde
// ---------------------------------------------------------------------------

export function ScoreStrip({ state, me }: { state: State; me: GamePlayer }) {
  const target = state.options.target;
  const best = Math.max(1, ...Object.values(state.scores));
  return (
    <div className="uno-score">
      {state.seats.map((seat) => {
        const value = state.scores[seat.id] ?? 0;
        return (
          <div
            key={seat.id}
            className={`uno-score__row ${seat.id === me.id ? 'uno-score__row--me' : ''}`}
          >
            <span className="uno-score__name">
              {seat.id === me.id ? 'Du' : firstName(seat.name)}
            </span>
            <span className="uno-score__bar">
              <span
                className="uno-score__fill"
                style={{ width: `${Math.min(100, (value / best) * 100)}%` }}
              />
            </span>
            <span className="uno-score__value t-mono-num">
              {value}
              <span className="uno-score__of">/{target}</span>
            </span>
          </div>
        );
      })}
      <p className="t-caption">
        Hand {state.round}
        {state.options.goal != null ? ` von höchstens ${state.options.goal}` : ''} · ab {target}{' '}
        Punkten ist die Partie vorbei.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Zeile unter dem Tisch
// ---------------------------------------------------------------------------

export function LogStrip({ state }: { state: State }) {
  const last = state.log[state.log.length - 1];
  if (!last) return null;
  return (
    <p className="uno-log t-caption" aria-live="polite">
      {last}
    </p>
  );
}

export function Hint({
  children,
  tone,
}: {
  children: ReactNode;
  tone?: 'turn' | 'wait' | 'warn';
}) {
  return <div className={`uno-hint ${tone ? `uno-hint--${tone}` : ''}`}>{children}</div>;
}