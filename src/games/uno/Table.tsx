import { useState } from 'react';
import { haptic } from '../../lib/haptics';
import { DrinkCallList } from '../shared/DrinkCall';
import type { GameActionInput, GameRuntime } from '../types';
import { ColorDot, ColorPicker, DeckCard, UnoCard } from './art';
import { isDone, legalCards, topOf, type State } from './game';
import { Hint, LogStrip, ScoreStrip, SeatStrip, firstName, playerFor } from './parts';
import { kindOf, roundPoints, type Color } from './rules';

/**
 * Der Tisch: offen liegt, was oben liegt, unten meine Hand.
 *
 * Alles, was der Reducer ablehnt, wird hier auch nicht angeboten – ein Knopf
 * für eine +4, die nicht legbar ist, würde nur Frust erzeugen. Zwei fast
 * gleichzeitige Taps übersteht der Reducer trotzdem selbst.
 */
export function Table(props: GameRuntime<State>) {
  const { state, players, me, dispatch } = props;
  const send = (a: GameActionInput) => dispatch(a);
  const [ansage, setAnsage] = useState<number | null>(null);

  if (state.phase === 'roundEnd') return <RundenEnde {...props} />;

  const hand = state.hands[me.id] ?? [];
  const legal = legalCards(state, me.id);
  const myTurn = state.turn === me.id;
  const drawing = state.phase === 'drawn';
  const top = topOf(state);

  const tap = (card: number) => {
    if (!myTurn || !legal.includes(card)) {
      haptic('tap');
      return;
    }
    const black = kindOf(card) === 'schwarz' || kindOf(card) === 'plus4';
    if (black) {
      // Farbe erst ansagen – sonst würde die Karte sofort gelegt.
      haptic('select');
      setAnsage(card);
      return;
    }
    haptic('press');
    send({ type: 'play', card });
  };

  const callUno = hand.length === 2 && !state.called[me.id];

  return (
    <div className="uno-table stack-4">
      <SeatStrip state={state} players={players} me={me} />

      <div className="uno-middle">
        <div className="uno-piles">
          <span className="uno-pile">
            <DeckCard count={state.deck.length} />
            <span className="t-caption">Stapel</span>
          </span>
          <span className="uno-pile">
            <UnoCard id={top} size="lg" className="uno-pile__top" />
            <ColorDot color={state.color} />
          </span>
        </div>
        <p className="uno-dir t-caption">
          {state.dir === 1 ? 'im Uhrzeigersinn' : 'gegen den Uhrzeigersinn'} · Hand {state.round}
        </p>
      </div>

      <div className="uno-turnzone">
        {state.auto[me.id] ? (
          <Hint tone="wait">
            Die App spielt für dich.
            <button className="btn btn--plain btn--sm" onClick={() => send({ type: 'manual' })}>
              Selbst übernehmen
            </button>
          </Hint>
        ) : !myTurn ? (
          <Hint tone="wait">{nameOf(state, state.turn)} legt …</Hint>
        ) : drawing ? (
          <Hint tone="turn">
            Die gezogene Karte passt – oder du lässt den Zug ab.
          </Hint>
        ) : legal.length ? (
          <Hint tone="turn">Du bist dran – {legal.length} Karte(n) passen.</Hint>
        ) : (
          <Hint tone="warn">
            Nichts passt.
            <button
              className="btn btn--tinted btn--sm"
              onClick={() => {
                haptic('press');
                send({ type: 'draw' });
              }}
            >
              Eine Karte ziehen
            </button>
          </Hint>
        )}
        {drawing && (
          <button
            className="btn btn--plain btn--block"
            onClick={() => {
              haptic('select');
              send({ type: 'pass' });
            }}
          >
            Karte liegen lassen
          </button>
        )}
      </div>

      {callUno && (
        <button
          className="btn btn--brand btn--block btn--lg uno-uno"
          onClick={() => {
            haptic('success');
            send({ type: 'uno', who: me.id });
          }}
        >
          UNO rufen!
        </button>
      )}

      <div className="uno-hand" role="group" aria-label="Deine Karten">
        {hand.map((card, i) => {
          const playable = myTurn && !drawing && legal.includes(card);
          const twice = hand.filter((c) => c === card).length > 1;
          return (
            <button
              key={`${card}-${i}`}
              className={`uno-hand__card pressable ${playable ? 'uno-hand__card--play' : ''}`}
              aria-pressed={playable}
              onClick={() => tap(card)}
            >
              <UnoCard id={card} size="md" />
              {twice && <span className="uno-hand__x">×2</span>}
            </button>
          );
        })}
        {!hand.length && <p className="t-caption t-center">Keine Karten mehr auf der Hand.</p>}
      </div>

      <LogStrip state={state} />

      <details className="uno-details">
        <summary className="t-caption">Punktestand</summary>
        <ScoreStrip state={state} me={me} />
      </details>

      {ansage != null && (
        <div className="uno-sheetbar">
          <ColorPicker
            onPick={(c: Color) => {
              setAnsage(null);
              send({ type: 'play', card: ansage, color: c });
            }}
          />
          <button className="btn btn--plain btn--block" onClick={() => setAnsage(null)}>
            Abbrechen
          </button>
        </div>
      )}
    </div>
  );
}

function nameOf(state: State, id: string): string {
  return firstName(state.seats.find((s) => s.id === id)?.name ?? '?');
}
// ---------------------------------------------------------------------------
// Rundenende: Karten abgerechnet, getrunken wird nach Punkten
// ---------------------------------------------------------------------------

/**
 * Punkte werden zu Schlucken: 20 Punkte ergeben einen Schluck, höchstens
 * sechs. Nach den Punkten genau zu trinken ergäbe eine Ansage über
 * „37 Schlucke" – die trinkt niemand zu Ende.
 */
function sipsFor(points: number): number {
  return Math.min(6, Math.max(1, Math.round(points / 20)));
}

function RundenEnde({ state, players, me, dispatch }: GameRuntime<State>) {
  const winner = state.seats.find((s) => s.id === state.roundWinner);
  const gained = roundPoints(state.hands, state.roundWinner ?? '');
  const last = isDone(state);

  const groups = new Map<number, typeof players>();
  for (const seat of state.seats) {
    const p = playerFor(seat, players);
    const base = sipsFor(gained[seat.id] ?? 0);
    groups.set(base, [...(groups.get(base) ?? []), p]);
  }

  return (
    <div className="uno-round stack-4">
      <p className="t-headline t-center">
        {winner?.id === me.id ? 'Du bist Karten los.' : `${firstName(winner?.name ?? '?')} ist Karten los.`}
      </p>
      <div className="uno-round__rows">
        {state.seats.map((seat) => (
          <div key={seat.id} className="uno-round__row">
            <span className="uno-round__name">
              {seat.id === me.id ? 'Du' : firstName(seat.name)}
            </span>
            <span className="uno-round__cards">
              {(state.hands[seat.id] ?? []).map((c, i) => (
                <UnoCard key={`${c}-${i}`} id={c} size="xs" />
              ))}
              {!(state.hands[seat.id] ?? []).length && <span className="t-caption">leer</span>}
            </span>
            <span className="uno-round__delta t-mono-num">+{gained[seat.id] ?? 0}</span>
            <span className="uno-round__total t-mono-num">
              {state.scores[seat.id] ?? 0}
            </span>
          </div>
        ))}
      </div>
      <ScoreStrip state={state} me={me} />
      <LogStrip state={state} />
      {[...groups.entries()]
        .sort((a, b) => b[0] - a[0])
        .map(([base, ps]) => (
          <DrinkCallList
            key={base}
            players={ps}
            baseSips={base}
            label={`${gained[ps[0].id] ?? 0} Punkte`}
            source="uno"
            resetKey={`${state.round}-${base}`}
          />
        ))}
      <button
        className="btn btn--brand btn--block btn--lg"
        onClick={() => {
          haptic('press');
          dispatch({ type: 'nextRound' });
        }}
      >
        {last ? 'Zum Finale' : `Hand ${state.round + 1} austeilen`}
      </button>
    </div>
  );
}
