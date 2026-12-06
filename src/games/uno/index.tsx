import './uno.css';
import { useEffect } from 'react';
import { haptic } from '../../lib/haptics';
import { GameFrame } from '../shared/GameFrame';
import { GameOver } from '../shared/GameOver';
import { BigCard } from '../shared/pieces';
import type { GameActionInput, GameDefinition, GameRuntime } from '../types';
import { UnoCard } from './art';
import { UNO_GRACE_MS, actorsOf, createState, reduce, type State } from './game';
import { meta } from './meta';
import { firstName, playerFor } from './parts';
import { WILD } from './rules';
import { Setup } from './Setup';
import { Table } from './Table';

export type { State } from './game';

/** So lange „denkt" der Autopilot, bevor er für jemanden spielt. */
const AUTO_MS = 1200;

export const uno: GameDefinition<State> = {
  ...meta,
  createState,
  reduce,
  Component: UnoGame,
};

function UnoGame(props: GameRuntime<State>) {
  const { state, me, isHost, online, quit } = props;
  const send = (a: GameActionInput) => props.dispatch(a);

  // Der „UNO"-Ruf hat eine Frist. Sie hält der Host ein – sonst zieht jede
  // Hand dasselbe nach, und wer es richtig gemacht hat, wird zweimal bestraft.
  useEffect(() => {
    if (!isHost || !state?.grace) return;
    const t = setTimeout(() => send({ type: 'unoCheck' }), UNO_GRACE_MS);
    return () => clearTimeout(t);
    // `send` ist bei jedem Rendern neu – als Abhängigkeit startete der Wecker
    // ständig von vorn (wie in Stichmagie und Lückenfüller).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHost, state?.grace, state?.seq]);

  // Autopilot: der Host spielt für alle, die dafür freigegeben sind.
  useEffect(() => {
    if (!isHost || !state) return;
    const due = actorsOf(state).filter((id) => state.auto[id] || isAwayNow(props, id));
    if (!due.length) return;
    const t = setTimeout(() => {
      for (const who of due) send({ type: 'autopilot', who });
    }, AUTO_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `send`, s. oben
  }, [isHost, state?.seq]);

  // Man legt das Handy weg, bis man dran ist – dann soll man es spüren.
  const myTurn = !!state && actorsOf(state).includes(me.id);
  useEffect(() => {
    if (myTurn) haptic('heavy');
  }, [myTurn, state?.phase]);

  if (!online) {
    return (
      <GameFrame title={meta.name} accent={meta.accent} onQuit={quit}>
        <BigCard kicker="Eigene Handys nötig">
          Bei UNO hält jede Person ihre Karten geheim. Starte eine Online-Lobby – dann hat jede
          Person ihre Hand auf dem eigenen Handy.
        </BigCard>
        <button className="btn btn--brand btn--block btn--lg" onClick={quit}>
          Zurück
        </button>
      </GameFrame>
    );
  }

  if (!state) return null;

  if (state.phase === 'setup') {
    return (
      <GameFrame
        title={meta.name}
        accent={meta.accent}
        subtitle="Der Tisch wird eingerichtet"
        onQuit={quit}
      >
        <Setup state={state} players={props.players} isHost={isHost} dispatch={props.dispatch} />
      </GameFrame>
    );
  }

  if (state.phase === 'over') return <Finale {...props} />;

  return <Table {...props} />;
}

/** Läuft diese Person nicht mehr mit – der Host übernimmt dann. */
function isAwayNow(props: GameRuntime<State>, id: string): boolean {
  const p = props.players.find((x) => x.id === id);
  return !p || p.online === false;
}

function Finale({ state, players, me, dispatch, quit }: GameRuntime<State>) {
  const rows = state.seats.map((seat) => ({
    player: playerFor(seat, players),
    value: state.scores[seat.id] ?? 0,
    unit: 'Punkt',
    unitPlural: 'Punkte',
  }));
  const sorted = [...rows].sort((a, b) => b.value - a.value);
  const best = sorted[0]?.value ?? 0;
  const worst = sorted[sorted.length - 1]?.value ?? 0;
  const winners = sorted.filter((r) => r.value === best);
  const losers = sorted.filter((r) => r.value === worst).map((r) => r.player);
  const iWon = winners.some((w) => w.player.id === me.id);

  useEffect(() => {
    haptic(iWon ? 'success' : 'heavy');
  }, [iWon]);

  const headline =
    winners.length === 1
      ? `${winners[0].player.id === me.id ? 'Du gewinnst' : `${winners[0].player.name} gewinnt`} mit ${best} Punkten.`
      : `Geteilter Sieg: ${winners
          .map((w) => (w.player.id === me.id ? 'Du' : firstName(w.player.name)))
          .join(' und ')} mit je ${best} Punkten.`;

  return (
    <GameFrame
      title={meta.name}
      accent={meta.accent}
      subtitle={`Nach ${state.round} ${state.round === 1 ? 'Hand' : 'Händen'}`}
      onQuit={quit}
    >
      <div className="uno-finale stack-4">
        <div className="uno-finale__cards" aria-hidden>
          <UnoCard id={0} size="md" className="uno-finale__card" />
          <UnoCard id={WILD} size="lg" className="uno-finale__card uno-finale__card--mid" />
          <UnoCard id={26 * 3 + 12} size="md" className="uno-finale__card" />
        </div>
        <p className="t-sub t-center t-balance">{headline}</p>
      </div>
      <GameOver
        headline={headline}
        ranking={rows}
        rankingTitle="Endstand"
        finalCall={
          best > worst
            ? { players: losers, baseSips: 3, label: 'Schlechteste Hand', source: 'uno' }
            : undefined
        }
        onAgain={() => dispatch({ type: 'restart' })}
        onQuit={quit}
      />
    </GameFrame>
  );
}