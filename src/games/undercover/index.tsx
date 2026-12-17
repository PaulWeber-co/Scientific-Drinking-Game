import { createPortal } from 'react-dom';
import { Icon } from '../../components/icons';
import { Avatar } from '../../components/ui/Avatar';
import { sound } from '../../lib/sound';
import { useReducedMotion } from '../../lib/motion';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { haptic } from '../../lib/haptics';
import { formatStamp, pick, shuffle } from '../../lib/format';
import { defaultUndercoverRules, getUndercoverCount, getUndercoverRules, type UndercoverRules } from '../../store/app';
import { hasOnlineGuests } from '../shared/partyMode';
import { GameFrame } from '../shared/GameFrame';
import { GameOver } from '../shared/GameOver';
import { baseFor, isOver, roundGoal } from '../shared/rounds';
import { DrinkCall, DrinkCallList } from '../shared/DrinkCall';
import {
  BigCard,
  Choice,
  FingerTally,
  CountUp,
  VoteResult,
  WaitingFor,
} from '../shared/pieces';
import { PeekCard } from '../shared/PeekCard';
import { fromHost } from '../shared/host';
import { AbsentAction, canSkipAbsent, lastAbsentId, playerNames, presentPlayer, waitingNames } from '../shared/presence';
import type { GameActionInput, GameDefinition, GamePlayer, GameRuntime } from '../types';
import { WORDS } from './words';
import { effectiveUndercoverCount, meta } from './meta';

/** Vier entschiedene Runden sind bei „mittel" eine Partie – jede dauert ein paar Minuten. */
const ROUND_BASE = baseFor('undercover');

interface State {
  /** `guess` ist der letzte Rateversuch des Enttarnten, `over` beendet die
   *  Runde, `final` die Partie. */
  phase: 'reveal' | 'describe' | 'vote' | 'result' | 'guess' | 'over' | 'final';
  /** Das Wort der Gruppe. */
  word: string;
  /** Was Undercover statt des Worts sieht. */
  hint?: string;
  rules?: UndercoverRules;
  usedWords?: string[];
  pendingGuess?: string[];
  candidates?: string[];
  /** Die drei Wörter, aus denen in dieser Runde jeder Enttarnte wählt – einmal
   *  je Runde gelost. Neue Ablenkungen je Versuch verrieten die Lösung als
   *  einziges gemeinsames Wort. */
  guessPool?: string[];
  undercoverIds: string[];
  undercoverCount: number;
  seen: string[];
  /** Sitzreihenfolge; `order[0]` fängt an, dann reihum. */
  order: string[];
  names?: Record<string, string>;
  votes: Record<string, string>;
  eliminated: string[];
  lastOut: string | null;
  round: number;
  /** Rundenzahl, nach der Schluss ist. `null` = ohne Ende. */
  goal: number | null;
  /** Wie oft die Gruppe enttarnt hat. */
  groupWins: number;
  /** Wie oft Undercover durchgekommen ist. */
  agentWins: number;
  /** Gesetzt, wenn die Runde entschieden ist. */
  winner: 'gruppe' | 'undercover' | null;
  /** Bei Stimmengleichstand hat das Los entschieden. Die Runde soll das sehen –
   *  vorher entschied still die Reihenfolge der Stimmabgabe. */
  tie: boolean;
  /** Nur in `guess`: die Wörter, unter denen der Enttarnte wählen darf. */
  guessOptions: string[];
  /** Was er geraten hat. */
  guessed: string | null;
  guessSkipped?: boolean;
}

/**
 * Drei Wörter zur Auswahl für den letzten Rateversuch: das echte Wort der
 * Gruppe und zwei Ablenkungen aus derselben Kategorie – aus einer anderen
 * wären sie mit dem Hinweis sofort auszuschließen. Läuft im Reducer, darf
 * also mischen.
 */
function guessChoices(civilian: string): string[] {
  const kategorie = WORDS.find((w) => w.word === civilian)?.category;
  const andere = WORDS.filter((w) => w.category === kategorie && w.word !== civilian);
  return shuffle([civilian, ...shuffle(andere).slice(0, 2).map((w) => w.word)]);
}

type Carry = Pick<State, 'goal' | 'groupWins' | 'agentWins' | 'undercoverCount' | 'rules' | 'usedWords'>;

function startParty(players: GamePlayer[], undercoverCount: number, rules: UndercoverRules): State {
  return newRound(players, 1, {
    goal: roundGoal(ROUND_BASE),
    groupWins: 0,
    agentWins: 0,
    undercoverCount,
    rules: { ...rules },
  });
}

function newRound(players: GamePlayer[], round: number, carry: Carry): State {
  const alive = players.filter((p) => p.online !== false).map((p) => p.id);
  const rules = carry.rules ?? defaultUndercoverRules;
  const used = new Set(carry.usedWords);
  const available = WORDS.filter((entry) => !used.has(entry.word));
  const { word, hints } = pick(available.length ? available : WORDS);
  // Reines Los (User-Entscheid 2026-09-16): Undercover darf mehrmals
  // hintereinander dran sein und auch als Erstes reden. Jede Sperre verrät
  // etwas – wer letzte Runde dran war oder anfängt, wäre sonst entlastet.
  const limit = effectiveUndercoverCount(carry.undercoverCount, alive.length);
  const count = rules.countKnown ? limit : 1 + Math.floor(Math.random() * limit);
  const undercoverIds = shuffle(alive).slice(0, count);
  const order = shuffle(alive);
  return {
    ...carry,
    phase: 'reveal',
    word,
    rules,
    usedWords: available.length ? [...used, word] : [word],
    ...(rules.hint && { hint: pick(hints) }),
    undercoverIds,
    tie: false,
    guessOptions: [],
    guessed: null,
    seen: [],
    order,
    ...(hasOnlineGuests(players) && { names: playerNames(players) }),
    votes: {},
    eliminated: [],
    lastOut: null,
    round,
    winner: null,
  };
}

// Eine laufende Online-Partie kann aus einer älteren App-Version stammen.
function roundUndercoverIds(state: State): string[] {
  const legacyId = (state as State & { undercoverId?: string }).undercoverId;
  return state.undercoverIds ?? (legacyId ? [legacyId] : []);
}

function roundPlayers(state: State, players: GamePlayer[]): GamePlayer[] {
  return players.filter((p) => state.order.includes(p.id) && !state.eliminated.includes(p.id));
}

function winnerFor(state: State, remaining: GamePlayer[]): State['winner'] {
  const undercoverIds = roundUndercoverIds(state);
  const undercoverCount = remaining.filter((p) => undercoverIds.includes(p.id)).length;
  if (!undercoverCount) return 'gruppe';
  return undercoverCount >= remaining.length - undercoverCount ? 'undercover' : null;
}

function describeOrder(order: string[], remaining: GamePlayer[], from: number): string[] {
  const first = order.findIndex((id, i) => i >= from && remaining.some((p) => p.id === id));
  const start = first === -1 ? order.findIndex((id) => remaining.some((p) => p.id === id)) : first;
  return start > 0 ? [...order.slice(start), ...order.slice(0, start)] : order;
}

function resumeDescribing(state: State, remaining: GamePlayer[]): State {
  // Die Sitzfolge bleibt erhalten, damit die Runde auch über leere Plätze reihum geht.
  const order = describeOrder(state.order, remaining, 1);
  return { ...state, phase: 'describe', votes: {}, order };
}

function startGuess(state: State, [id, ...pendingGuess]: string[]): State {
  const pool = state.guessPool ?? guessChoices(state.word);
  return {
    ...state,
    phase: 'guess',
    lastOut: id,
    pendingGuess,
    guessPool: pool,
    guessOptions: shuffle(pool),
    guessed: null,
    guessSkipped: false,
  };
}

function resolveGuess(state: State, remaining: GamePlayer[], word: string | null): State {
  if (word !== state.word && state.pendingGuess?.length) {
    return startGuess(state, state.pendingGuess);
  }
  const winner = word === state.word ? 'undercover' : winnerFor(state, remaining);
  const next = { ...state, guessed: word, pendingGuess: [], guessOptions: [], guessSkipped: word === null };
  return winner ? {
    ...next,
    phase: 'over',
    winner,
    groupWins: state.groupWins + (winner === 'gruppe' ? 1 : 0),
    agentWins: state.agentWins + (winner === 'undercover' ? 1 : 0),
  } : resumeDescribing(next, remaining);
}

/**
 * Wertet eine vollständige Abstimmung aus: wer fliegt raus, und ist die
 * Runde damit entschieden? Gemeinsam für Online-Stimmen und die Finger am
 * geteilten Handy.
 */
function resolveVotes(state: State, votes: Record<string, string>, players: GamePlayer[]): State {
  const counts: Record<string, number> = {};
  for (const t of Object.values(votes)) counts[t] = (counts[t] ?? 0) + 1;
  const max = Math.max(...Object.values(counts));
  // Bei Gleichstand entschied vorher `Object.keys(...).find(...)`, also
  // die Reihenfolge der Stimmabgabe. Fuer die Runde sah das wie Zufall
  // aus, war aber die Eingangsreihenfolge der Inbox. Jetzt entscheidet
  // wirklich das Los – und die Runde erfaehrt es.
  const tied = Object.keys(counts).filter((id) => counts[id] === max);
  const tie = tied.length > 1;
  const out = tied.length ? pick(tied) : null;
  const eliminated = out ? [...state.eliminated, out] : state.eliminated;
  const remaining = players.filter((p) => p.id !== out);
  const undercoverIds = roundUndercoverIds(state);
  const next = {
    ...state, votes, eliminated, lastOut: out, tie, guessed: null, guessSkipped: false,
    candidates: players.filter((p) => p.online !== false).map((p) => p.id),
  };
  if (out && undercoverIds.includes(out)) {
    if ((state.rules ?? defaultUndercoverRules).revealRole) return startGuess(next, [out]);
    next.pendingGuess = [...(state.pendingGuess ?? []), out];
  }
  const winner = winnerFor(state, remaining);
  if (winner === 'gruppe' && next.pendingGuess?.length) return startGuess(next, next.pendingGuess);
  return {
    ...next,
    pendingGuess: winner ? [] : next.pendingGuess ?? [],
    phase: winner ? 'over' : 'result',
    winner,
    agentWins: state.agentWins + (winner === 'undercover' ? 1 : 0),
    groupWins: state.groupWins + (winner === 'gruppe' ? 1 : 0),
  };
}

function validVotes(state: State, players: GamePlayer[]) {
  const ids = new Set(players.map((p) => p.id));
  return Object.fromEntries(Object.entries(state.votes).filter(([by, id]) => ids.has(by) && ids.has(id)));
}

function lastVoter(state: State, players: GamePlayer[], alive: GamePlayer[]) {
  const voters = state.order.filter((id) => !state.eliminated.includes(id));
  const votes = validVotes(state, alive);
  return lastAbsentId(voters, players, (id) => !votes[id]);
}

function lastUnseen(state: State, players: GamePlayer[]) {
  return lastAbsentId(state.order, players, (id) => !state.seen.includes(id));
}

export const undercover: GameDefinition<State> = {
  ...meta,

  createState: (players) => startParty(players, getUndercoverCount(), getUndercoverRules()),

  reduce: (state, action, players) => {
    const alive = roundPlayers(state, players);
    const present = alive.filter((p) => p.online !== false);
    const online = Boolean(state.names) || hasOnlineGuests(players);
    switch (action.type) {
      case 'skipAbsent': {
        if (state.phase === 'reveal' && canSkipAbsent(action, players, lastUnseen(state, players))) {
          return { ...state, phase: 'describe' };
        }
        if (state.phase === 'vote' && canSkipAbsent(action, players, lastVoter(state, players, present))) {
          const votes = validVotes(state, present);
          return Object.keys(votes).length ? resolveVotes(state, votes, alive) : {
            ...state, phase: 'over', winner: null, lastOut: null, votes, tie: false,
          };
        }
        if (state.phase !== 'guess' || !canSkipAbsent(action, players, state.lastOut)) return state;
        return resolveGuess(state, alive, null);
      }
      case 'seen': {
        if (action.round !== undefined && action.round !== state.round) return state;
        if (state.phase !== 'reveal' && (!online || state.phase === 'final' || action.round === undefined)) {
          return state;
        }
        // Wer geschaut hat, steht in der Aktion und nicht in `by`. Auf einem
        // geteilten Handy traegt JEDE Aktion die ID des Geraetebesitzers – ueber
        // `by` haette `seen` nie mehr als einen Eintrag bekommen und das Spiel
        // haenge fuer immer in dieser Phase.
        const who = String(action.who ?? action.by);
        if (online ? who !== action.by : !fromHost(action, players)) return state;
        if (!presentPlayer(players, who) || !state.order.includes(who) || state.seen.includes(who)) return state;
        const seen = [...state.seen, who];
        if (state.phase !== 'reveal') return { ...state, seen };
        const done = state.order.every((id) => seen.includes(id));
        return { ...state, seen, phase: done ? 'describe' : 'reveal' };
      }
      case 'startVote': {
        // Weiterschalten ist online Sache des Hosts (User-Entscheid
        // 2026-10-14): sonst drückt einer, und alle anderen verpassen den
        // Moment – „es geht so schnell weiter".
        if (state.phase !== 'describe' || !fromHost(action, players)) return state;
        return { ...state, phase: 'vote', order: describeOrder(state.order, alive, 0) };
      }
      case 'vote': {
        if (state.phase !== 'vote') return state;
        const target = String(action.target);
        const ids = new Set(present.map((p) => p.id));
        if (!ids.has(action.by) || !ids.has(target)) return state;
        const votes = validVotes(state, present);
        votes[action.by] = target;
        // Wer gerade offline ist, hält die Abstimmung nicht auf – wie in den
        // anderen Abstimmungsspielen.
        const done = present.every((p) => votes[p.id]);
        if (!done) return { ...state, votes };
        return resolveVotes(state, votes, alive);
      }
      case 'countVotes': {
        // Ein geteiltes Handy. Über `vote` kam dort nie mehr als EINE Stimme
        // an – jede Aktion trägt die Kennung des Gerätebesitzers –, und die
        // Runde hing für immer in der Abstimmung. Hier zeigen alle auf drei
        // gleichzeitig, danach trägt die Person mit dem Handy die Finger ein.
        // Jeder Finger wird eine Stimme unter erfundenem Schlüssel, damit
        // Auszählung und Gleichstand dieselbe Rechnung sind wie online.
        // Online zählt nur der Host – für die Handys, die keiner mehr anschaut.
        if (state.phase !== 'vote' || !fromHost(action, players)) return state;
        const raw = (action.counts as Record<string, number>) ?? {};
        const votes: Record<string, string> = {};
        let n = 0;
        for (const p of present) {
          const count = Math.max(0, Math.floor(Number(raw[p.id]) || 0));
          if (n + count > present.length) return state;
          for (let i = 0; i < count; i++) votes[`@${n++}`] = p.id;
        }
        if (!n) return state;
        return resolveVotes(state, votes, alive);
      }
      case 'guess': {
        if (state.phase !== 'guess' || !state.lastOut) return state;
        if (online ? action.by !== state.lastOut || !presentPlayer(players, state.lastOut) : !fromHost(action, players)) return state;
        if (typeof action.word !== 'string' || !state.guessOptions.includes(action.word)) return state;
        return resolveGuess(state, alive, action.word);
      }
      case 'continue': {
        if (state.phase !== 'result' || !fromHost(action, players)) return state;
        return resumeDescribing(state, alive);
      }
      case 'newRound': {
        // Nur aus einer entschiedenen Runde heraus. Zwei fast gleichzeitige
        // Taps würden sonst zwei Runden zählen und eine still überspringen.
        if (state.phase !== 'over' || !fromHost(action, players)) return state;
        const round = state.round + 1;
        // Die Ziellinie liegt zwischen zwei Runden – eine angefangene Runde
        // wird immer zu Ende gespielt.
        if (isOver(round, state.goal)) return { ...state, round, phase: 'final' };
        return newRound(players, round, {
          goal: state.goal,
          groupWins: state.groupWins,
          agentWins: state.agentWins,
          undercoverCount: state.undercoverCount ?? 1,
          rules: state.rules ?? defaultUndercoverRules,
          usedWords: state.usedWords ?? [state.word],
        });
      }
      case 'restart':
        return state.phase === 'final' && fromHost(action, players)
          ? startParty(players, state.undercoverCount ?? 1, state.rules ?? defaultUndercoverRules)
          : state;
      default:
        return state;
    }
  },

  Component: UndercoverGame,
};

function UndercoverGame({ state, players, me, dispatch, quit, online, isHost }: GameRuntime<State>) {
  const send = (a: GameActionInput) => dispatch(a);
  // Online kann der Host die Abstimmung mit Fingern auszählen, wenn Handys
  // weggelegt sind und die Runde sonst auf sie wartet.
  // Gilt nur für die Abstimmung, in der er gedrückt wurde.
  const voteKey = `${state.round}-${state.eliminated.length}`;
  const [fingerAt, setFingerAt] = useState<string | null>(null);
  const finger = fingerAt === voteKey;
  const hostName = players.find((p) => p.isHost)?.name ?? 'Der Host';
  /** Online schaltet nur der Host weiter; die anderen sehen, auf wen es ankommt. */
  const weiter = (label: ReactNode, action: GameActionInput) =>
    !online || isHost ? (
      <button className="btn btn--brand btn--block btn--lg" onClick={() => send(action)}>
        {label}
      </button>
    ) : (
      <div className="t-caption t-center">{hostName} schaltet weiter.</div>
    );
  const byId = (id: string | null) => players.find((p) => p.id === id) ?? null;
  const alive = roundPlayers(state, players);
  const present = alive.filter((p) => p.online !== false);
  const undercoverIds = roundUndercoverIds(state);
  const undercoverLeft = alive.filter((p) => undercoverIds.includes(p.id)).length;
  const rules = state.rules ?? defaultUndercoverRules;
  const showRemaining = rules.countKnown && rules.revealRole && rules.showRemaining;
  const remainingText = `Noch ${undercoverLeft} Undercover im Spiel`;
  const nameOf = (id: string) => byId(id)?.name ?? state.names?.[id] ?? 'Gast';
  const out = byId(state.lastOut);
  const outName = state.lastOut ? nameOf(state.lastOut) : '';
  const votedOut = state.eliminated.at(-1);
  const candidates = state.candidates ?? [...alive.map((p) => p.id), votedOut];
  const counts: Record<string, number> = {};
  for (const id of Object.values(state.votes)) counts[id] = (counts[id] ?? 0) + 1;
  // Bei verdeckten Rollen rät am Rundenende jemand, der früher rausflog –
  // die letzte Abstimmung gehört dann zu einer anderen Person.
  const tally = votedOut && votedOut === state.lastOut && counts[votedOut] > 0 && (
    <div className="stack-2 t-center">
      <strong>{counts[votedOut]} {counts[votedOut] === 1 ? 'Stimme' : 'Stimmen'} gegen {nameOf(votedOut)}</strong>
      {state.tie && <p className="t-sub">Stimmengleichstand – das Los hat entschieden.</p>}
      <details className="uc-tally" key={voteKey}>
        <summary>Abstimmung anzeigen</summary>
        <VoteResult players={players.filter((p) => candidates.includes(p.id))} counts={counts} highlight={votedOut} />
      </details>
    </div>
  );

  if (state.phase === 'final') {
    return (
      <GameFrame
        title={undercover.name}
        accent={undercover.accent}
        subtitle="Endstand"
        onQuit={quit}
      >
        <GameOver
          againLabel="Noch eine Partie"
          headline={
            <FinalScore {...state} />
          }
          onAgain={!online || isHost ? () => send({ type: 'restart' }) : undefined}
          onQuit={quit}
        />
      </GameFrame>
    );
  }

  if (state.phase === 'reveal') {
    const waiting = waitingNames(state.order.filter((id) => !state.seen.includes(id)), players, state.names);
    // Online schaut jeder auf seinem eigenen Geraet. Auf einem geteilten Handy
    // ist immer der Naechste dran, der noch nicht geschaut hat – in der
    // gemischten Reihenfolge, damit die Sitzordnung nichts verraet.
    const next = byId(state.order.find((id) =>
      !state.seen.includes(id) && present.some((p) => p.id === id)) ?? null);
    const current = online ? present.find((p) => p.id === me.id) : next;
    const meDone = online && state.seen.includes(me.id);
    const frame = (inner: ReactNode) => (
      <GameFrame
        title={undercover.name}
        accent={undercover.accent}
        subtitle={state.goal ? `Runde ${state.round}/${state.goal}` : `Runde ${state.round}`}
        onQuit={quit}
      >
        {inner}
        {online && (
          <AbsentAction id={lastUnseen(state, players)} players={players} names={state.names} isHost={isHost} dispatch={send} continueWithout />
        )}
      </GameFrame>
    );

    if (meDone) {
      return frame(
        <>
          <div className="uc-back">
            <Stamp>STRENG GEHEIM</Stamp>
            <span className="abzug__stempel" aria-hidden>{formatStamp()}</span>
          </div>
          <Reminder state={state} players={players} player={me} />
          {lastUnseen(state, players) ? (
            <WaitingFor what="Karte gemerkt – Warten auf" names={waiting} />
          ) : <p className="t-sub t-center">Karte gemerkt – warten auf {waiting.join(', ')}</p>}
        </>,
      );
    }
    if (!current) return frame(<BigCard kicker="Moment">Du bist ab der nächsten Runde dabei.</BigCard>);
    return frame(
      <>
        <div className="uc-handoff" key={current.id}>
          {online ? <strong>Deine geheime Karte</strong> : (
            <div className="uc-dots" role="img" aria-label={`${state.seen.length + 1} von ${state.order.length}`}>
              {state.order.map((id) => <span key={id} aria-current={id === current.id} data-seen={state.seen.includes(id)} />)}
            </div>
          )}
          <Avatar {...current} size="lg" />
          <div>{!online && <div className="t-sub">Handy an</div>}
            <div className="uc-name">{current.name}</div>
          </div>
          <div className="t-sub">{online && `${state.seen.length} von ${state.order.length} bereit`}
            {rules.countKnown && `${online ? ' · ' : ''}${undercoverIds.length} Undercover`}
          </div>
        </div>
        <UndercoverPeek
          key={`${state.round}-${current.id}`} state={state} player={current}
          players={players} online={online} dispatch={send}
        />
      </>,
    );
  }

  const lateViewer = online && state.order.includes(me.id) && !state.seen.includes(me.id)
    ? presentPlayer(players, me.id)
    : undefined;
  const lateCard = online && state.order.includes(me.id) && state.seen.includes(me.id) && state.phase !== 'over'
    ? <Reminder key={`${state.phase}-${me.id}`} state={state} players={players} player={me} />
    : lateViewer && (
    <UndercoverPeek
      key={`${state.round}-${lateViewer.id}`} state={state} player={lateViewer}
      players={players} online dispatch={send}
    />
  );

  if (state.phase === 'guess') {
    const name = outName;
    const canGuess = !online || (me.id === state.lastOut && Boolean(presentPlayer(players, state.lastOut)));
    return (
      <GameFrame
        title={undercover.name}
        accent={undercover.accent}
        subtitle="Letzter Versuch"
        onQuit={quit}
      >
        {lateCard}
        <Exposure key={state.lastOut} player={out} name={name} role="UNDERCOVER" />
        {online && state.lastOut && !presentPlayer(players, state.lastOut) ? (
          <WaitingFor what="Warten auf" names={waitingNames([state.lastOut], players, state.names)} />
        ) : (
          <p className="t-headline t-center">{!canGuess ? `${name} rät …` : online ? 'Welches Wort hatte die Gruppe?' : `Handy an ${name} – welches Wort hatte die Gruppe?`}</p>
        )}
        {canGuess ? (
          <Choice
            options={state.guessOptions.map((w) => ({ id: w, label: w }))}
            onPick={(word) => {
              haptic('heavy');
              send({ type: 'guess', word });
            }}
          />
        ) : null}
        {tally}
        {online && (
          <AbsentAction id={state.lastOut} players={players} names={state.names} isHost={isHost} dispatch={send} />
        )}
      </GameFrame>
    );
  }

  if (state.phase === 'describe') {
    // Ein Bildschirm statt „Gesagt – weiter" je Person (User-Entscheid
    // 2026-09-16): am Tisch klickt beim Reden niemand weiter. Die App sagt nur,
    // wer anfängt; danach geht es reihum, bis jemand zur Abstimmung ruft.
    const speakers = present.length > 0 ? present : alive;
    const erster = byId(state.order.find((id) => speakers.some((p) => p.id === id)) ?? null);
    return (
      <GameFrame
        title={undercover.name}
        accent={undercover.accent}
        subtitle={`Runde ${state.round} · Beschreiben`}
        onQuit={quit}
      >
        {lateCard}
        {state.guessed && <p className="t-sub t-center">Geraten wurde „{state.guessed}“ – daneben.{showRemaining && ` ${remainingText}`}</p>}
        <div className="uc-grid" data-compact={state.order.length > 6}>
          {[...state.order.filter((id) => !state.eliminated.includes(id)), ...state.eliminated].map((id) => {
            const player = byId(id);
            const gone = state.eliminated.includes(id);
            const first = id === erster?.id;
            const self = online && id === me.id && first;
            return (
              <div key={id} className="uc-print" data-selected={first} data-out={gone}>
                {player && <Avatar {...player} photo={state.order.length > 6 ? undefined : player.photo} />}
                <strong>{self ? 'Du fängst an' : nameOf(id) + (first ? ' fängt an' : '')}</strong>
                {gone && rules.revealRole && <Stamp agent={undercoverIds.includes(id)}>{undercoverIds.includes(id) ? 'UNDERCOVER' : 'UNSCHULDIG'}</Stamp>}
              </div>
            );
          })}
        </div>
        <p className="t-sub t-center t-balance">Jetzt reihum ein Hinweis pro Person, ohne das Wort zu nennen.</p>
        {weiter('Abstimmen', { type: 'startVote' })}
      </GameFrame>
    );
  }

  if (state.phase === 'vote') {
    const votes = online ? validVotes(state, present) : state.votes;
    const waiting = waitingNames(
      state.order.filter((id) => !state.eliminated.includes(id) && !votes[id]), players, state.names,
    );
    return (
      <GameFrame title={undercover.name} accent={undercover.accent} subtitle="Abstimmen" onQuit={quit}>
        {lateCard}
        {online && !finger ? (
          <>
            <h2 className="t-headline t-center">Wer ist Undercover?</h2>
            <div className="uc-grid">
              {present.map((p) => (
                <button key={p.id} className="uc-print" aria-pressed={votes[me.id] === p.id}
                  disabled={!present.some((person) => person.id === me.id)}
                  onClick={() => {
                    haptic('select');
                    send({ type: 'vote', target: p.id });
                  }}>
                  <Avatar {...p} />
                  <strong>{p.name}</strong>
                  {votes[me.id] === p.id && <span>Deine Stimme</span>}
                </button>
              ))}
            </div>
            {votes[me.id] && <WaitingFor names={waiting} what="Warten auf" />}
            {isHost && (
              <button className="btn btn--glass btn--block" onClick={() => setFingerAt(voteKey)}>
                Mit Fingern auszählen
              </button>
            )}
          </>
        ) : (
          <>
            <div className="uc-strip">
              <BigCard kicker="WER IST UNDERCOVER?">Auf drei zeigen alle auf eine Person.</BigCard>
            </div>
            <FingerTally
              players={present}
              voters={present.length}
              requireVote
              limitVotes
              onSubmit={(counts) => {
                haptic('success');
                send({ type: 'countVotes', counts });
              }}
            />
          </>
        )}
        {online && (
          <AbsentAction id={lastVoter(state, players, present)} players={players} names={state.names} isHost={isHost} dispatch={send} continueWithout />
        )}
      </GameFrame>
    );
  }

  const hidden = !rules.revealRole;
  const directResult = state.lastOut && !state.guessed && !state.guessSkipped;
  return (
    <GameFrame
      title={undercover.name}
      accent={undercover.accent}
      subtitle={state.phase === 'over' ? 'Entschieden' : hidden ? 'Abstimmung' : 'Aufgedeckt'}
      onQuit={quit}
    >
      {lateCard}
      {directResult && (
        <Exposure key={voteKey} player={out} name={outName} role={hidden ? 'RAUS' : 'UNSCHULDIG'} />
      )}
      {state.phase === 'result' ? (
        showRemaining && <p className="t-sub t-center">{remainingText}</p>
      ) : state.winner ? (
        <div className="uc-end">
          <Winner winner={state.winner} />
          <div className="uc-words">
            <BigCard kicker="Wort">{state.word}</BigCard>
            {state.hint && <BigCard kicker="Hilfswort">{state.hint}</BigCard>}
          </div>
          <p>{undercoverIds.map(nameOf).join(', ')} {undercoverIds.length === 1 ? 'war' : 'waren'} Undercover
            {state.guessed && ` · ${undercoverIds.length > 1 ? outName + ' hat ' : ''}geraten: ${state.guessed} – ${state.guessed === state.word ? 'richtig' : 'daneben'}`}
            {state.guessSkipped && ' · Der letzte Rateversuch entfällt.'}
          </p>
          <strong>Gruppe {state.groupWins} : {state.agentWins} Undercover</strong>
        </div>
      ) : <BigCard>Die Abstimmung endet ohne Wertung.</BigCard>}
      {state.phase === 'result' && tally}

      {state.winner === 'gruppe' && out && !state.guessSkipped && (
        <DrinkCall
          player={out}
          baseSips={5}
          source="undercover"
          label="aufgeflogen"
          resetKey={`${state.round}-${state.lastOut}`}
        />
      )}
      {state.winner === 'undercover' && (
        <DrinkCallList
          players={players.filter((p) => state.order.includes(p.id) && !undercoverIds.includes(p.id))}
          baseSips={4}
          source="undercover"
          label="durchgerutscht"
          resetKey={`${state.round}-${state.lastOut}`}
        />
      )}
      {!state.winner && out && (
        <DrinkCall
          player={out}
          baseSips={3}
          source="undercover"
          label="rausgewählt"
          resetKey={`${state.round}-${state.lastOut}`}
        />
      )}

      {weiter(
        state.phase !== 'over'
          ? 'Weiter beschreiben'
          : isOver(state.round + 1, state.goal)
            ? 'Endstand'
            : 'Neue Runde',
        { type: state.phase === 'over' ? 'newRound' : 'continue' },
      )}
    </GameFrame>
  );
}

function UndercoverPeek({ state, player, players, online, dispatch }: {
  state: State;
  player: GamePlayer;
  players: GamePlayer[];
  online: boolean;
  dispatch: (action: GameActionInput) => void;
}) {
  // Weitergeben geht erst, nachdem diese Person die Karte einmal offen hatte.
  const [revealed, setRevealed] = useState(false);
  return (
    <>
      <PeekCard
        className="uc-card"
        label={online ? 'Karte hochschieben' : `${player.name} · hochschieben`}
        cover={<>
          <Stamp>STRENG GEHEIM</Stamp>
          <span className="abzug__stempel" aria-hidden>{formatStamp()}</span>
          <span className="peekcard__label"><Icon name="chevronUp" size={26} />Zum Lesen hochschieben</span>
        </>}
        onOpen={playPaper}
        onRevealed={() => setRevealed(true)}
      >
        <Secret state={state} player={player} players={players} />
      </PeekCard>
      <button
        className="btn btn--brand btn--block btn--lg"
        disabled={!revealed}
        onClick={() => {
          haptic('success');
          sound('click');
          setRevealed(false);
          dispatch({ type: 'seen', who: player.id, ...(online && { round: state.round }) });
        }}
      >
        {online ? 'Gemerkt' : 'Gemerkt – weitergeben'}
      </button>
    </>
  );
}

function playPaper() {
  sound('paper');
}

function Stamp({ children, agent = false }: { children: ReactNode; agent?: boolean }) {
  return <span className="uc-stamp" data-agent={agent}>{children}</span>;
}

function Winner({ winner }: Pick<State, 'winner'>) {
  return (
    <Stamp agent={winner === 'undercover'}>
      {winner === 'gruppe' ? 'DIE GRUPPE GEWINNT' : winner ? 'UNDERCOVER GEWINNT' : 'UNENTSCHIEDEN'}
    </Stamp>
  );
}

function FinalScore({ groupWins, agentWins, round }: Pick<State, 'groupWins' | 'agentWins' | 'round'>) {
  const reduced = useReducedMotion();
  const winner = groupWins === agentWins ? null : groupWins > agentWins ? 'gruppe' : 'undercover';
  return (
    <span className="uc-final">
      <Winner winner={winner} />
      <span className="uc-score">
        {reduced ? groupWins : <CountUp value={groupWins} />} :{' '}
        <span className="uc-orange">{reduced ? agentWins : <CountUp value={agentWins} />}</span>
      </span>
      <span>Gruppe · Undercover</span>
      <span>{round - 1} {round === 2 ? 'Runde' : 'Runden'}</span>
    </span>
  );
}

type SecretProps = Pick<GameRuntime<State>, 'state' | 'players'> & { player: GamePlayer };

function Secret({ state, players, player }: SecretProps) {
  const ids = roundUndercoverIds(state);
  const agent = ids.includes(player.id);
  const teammates = agent && state.rules?.knowEachOther
    ? ids.filter((id) => id !== player.id)
      .map((id) => players.find((p) => p.id === id)?.name ?? state.names?.[id]).filter(Boolean)
    : [];
  return (
    <span className="peekcard__low uc-secret">
      <Stamp agent={agent}>
        {agent ? <><Icon name="eyeOff" size={18} />DU BIST UNDERCOVER</> : 'DU KENNST DAS WORT'}
      </Stamp>
      {agent && !state.hint ? (
        <>
          <strong>Dein Auftrag</strong>
          <span className="uc-instruction">Du kennst das Wort nicht. Hör zu und täusch die anderen.</span>
        </>
      ) : (
        <>
          <span className="peekcard__word">{agent ? state.hint : state.word}</span>
          <span>{agent ? 'Hilfswort' : 'Beschreib es, ohne es zu nennen.'}</span>
        </>
      )}
      {teammates.length > 0 && <span>Mit dir: {teammates.join(', ')}</span>}
    </span>
  );
}

function Reminder(props: SecretProps) {
  const [held, setHeld] = useState(false);
  const close = () => setHeld(false);
  useEffect(() => {
    window.addEventListener('blur', close);
    document.addEventListener('visibilitychange', close);
    return () => {
      window.removeEventListener('blur', close);
      document.removeEventListener('visibilitychange', close);
    };
  }, []);
  return (
    <button className="btn btn--glass uc-hold" aria-pressed={held}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        setHeld(true);
      }}
      onPointerUp={close} onLostPointerCapture={close} onPointerCancel={close} onBlur={close}
      onKeyDown={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          setHeld(true);
        }
      }}
      onKeyUp={close}>
      Eigene Karte gedrückt halten
      {held && createPortal(
        <div className="uc-overlay"><div className="abzug"><div className="abzug__foto">
          <Secret {...props} />
        </div></div></div>, document.body)}
    </button>
  );
}

function Exposure({ player, name, role }: {
  player: GamePlayer | null;
  name: string;
  role: 'UNDERCOVER' | 'UNSCHULDIG' | 'RAUS';
}) {
  const reduced = useReducedMotion();
  const started = useRef(false);
  const stamped = useRef(false);
  function stamp() {
    if (stamped.current) return;
    stamped.current = true;
    sound('stamp');
    haptic('heavy');
  }
  useEffect(() => {
    if (reduced) stamp();
    else if (!started.current) {
      started.current = true;
      sound('develop');
    }
  }, [reduced]);
  return (
    <div className="abzug uc-exposure" data-develop={!reduced}
      onAnimationStart={(e) => { if (e.animationName === 'uc-impact') stamp(); }}>
      <div className="abzug__foto">
        {player && <Avatar {...player} size="lg" />}
        <strong className="uc-name">{name}</strong>
        <Stamp agent={role === 'UNDERCOVER'}>{role}</Stamp>
      </div>
      <span className="abzug__stempel" aria-hidden>{formatStamp()}</span>
    </div>
  );
}
