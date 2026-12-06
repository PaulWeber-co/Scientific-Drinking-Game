import { useApp, type GameLength } from '../../store/app';
import type { AvatarColor } from '../../components/ui/Avatar';
import type { GameAction, GamePlayer } from '../types';
import {
  HAND_SIZE,
  TARGET_POINTS,
  canPlayWildDraw,
  colorName,
  colorOf,
  handCardName,
  isColor,
  kindOf,
  matches,
  roundPoints,
  startDiscard,
  type Color,
} from './rules';
import { botMove } from './bot';
import { baseFor, roundGoal } from '../shared/rounds';

/**
 * UNO – der Spielablauf als Reducer.
 *
 * Läuft beim Host der Online-Lobby. Jede Aktion prüft Phase und Absender
 * selbst: Zwei fast gleichzeitige Taps sind auf einer Party der Normalfall.
 *
 * `action.by` ist die Person, die handeln darf. Ansagen tragen zusätzlich
 * `who`, damit ein doppelter Tap nicht bei der nächsten Person landet.
 * Der Autopilot arbeitet intern über `{ type: 'autopilot', who }` und setzt
 * danach `state.auto[who]`, damit die App für eine abwesende Person weiterspielt.
 *
 * Wo sich die Regeln bei Freunden streiten lassen, gilt hier:
 *  - kein Stapeln: Auf eine +2 darf keine +2 gelegt werden, auf eine +4 keine +4;
 *  - eine +4 ist nur legbar, wenn keine Karte der aktuellen Farbe auf der Hand
 *    liegt – das Bluffen bleibt also nötig;
 *  - wer „UNO" vergisst, zieht zwei Karten nach (§ `UNO_GRACE_MS`).
 */

export interface Seat {
  id: string;
  name: string;
  color: AvatarColor;
}

export interface Options {
  /** Ab welcher Punktzahl die Partie endet. */
  target: number;
  /**
   * Obergrenze in Händen (`null`: nur die Punktzahl entscheidet). Die
   * Spielseite nennt dem Pair eine Rundenzahl, bevor es startet – damit die
   * Ansage stimmt, hält sich die Partie daran.
   */
  goal: number | null;
  /** Vergiss-Ruf kostet zwei Karten. Aus zu haben für eine ruhige Runde. */
  unoStrafe: boolean;
  length: GameLength;
}

export type Phase = 'setup' | 'play' | 'drawn' | 'roundEnd' | 'over';

/** Wie lange jemand Zeit hat, seinen Ruf nachzureichen. */
export const UNO_GRACE_MS = 5000;

export interface State {
  phase: Phase;
  options: Options;
  seats: Seat[];
  /** Der Nachziehstapel; gezogen wird hinten (`pop`). */
  deck: number[];
  /** Der Ablagestapel; oben ist `discard[discard.length - 1]`. */
  discard: number[];
  /** Die laufende Farbe – bei einer schwarzen Karte die angesagte. */
  color: Color;
  /** 1 = im Sitzreihenfolge-Uhrzeigersinn, -1 = gegen den Uhrzeigersinn. */
  dir: 1 | -1;
  turn: string;
  hands: Record<string, number[]>;
  /** Wer sein „UNO!" schon gerufen hat. */
  called: Record<string, boolean>;
  /** Wer eine Karte gelegt, aber noch nicht gerufen hat. */
  grace: string | null;
  /** Die gerade gezogene Karte – im Schritt `drawn` die einzige legbare. */
  drew: number | null;
  /** Sitzplatz des Gebers; jede Runde rutscht eine Person weiter. */
  dealer: number;
  round: number;
  roundWinner: string | null;
  scores: Record<string, number>;
  /** Was passiert ist, für die Zeile unter dem Tisch. */
  log: string[];
  /** Für wen die App gerade spielt, weil die Person weg ist. */
  auto: Record<string, boolean>;
  /** Zählt jede angenommene Aktion – Schlüssel für Animationen und Wecker. */
  seq: number;
}

export const DEFAULT_OPTIONS: Options = {
  target: TARGET_POINTS,
  goal: null,
  unoStrafe: true,
  length: 'mittel',
};

const toSeats = (players: GamePlayer[]): Seat[] =>
  players.map((p) => ({ id: p.id, name: p.name, color: p.color }));

/** Wer mitspielt: alle, die gerade da sind – zur Not alle. */
function rosterOf(players: GamePlayer[]): GamePlayer[] {
  const da = players.filter((p) => p.online !== false);
  return da.length ? da : players;
}

export function topOf(s: Pick<State, 'discard'>): number {
  return s.discard[s.discard.length - 1] ?? 0;
}

export function seatIndex(s: Pick<State, 'seats'>, id: string): number {
  return s.seats.findIndex((x) => x.id === id);
}

/**
 * Die nächste Person in laufender Richtung. Bei zwei Personen ist der
 * Richtungswechsel ein Überspringen – sonst wäre er wirkungslos.
 */
export function stepId(s: Pick<State, 'seats' | 'dir'>, id: string, steps = 1): string {
  const n = s.seats.length;
  if (!n) return '';
  const i = seatIndex(s, id);
  return s.seats[((i + s.dir * steps) % n + n) % n].id;
}

/**
 * Nach einem Richtungswechsel: weiter – ab der schon umgedrehten Richtung.
 * Bei zwei Personen überspringt der Wechsel, die Person ist gleich wieder dran.
 */
function stepAfterReverse(s: State, id: string): string {
  return stepId(s, id, s.seats.length === 2 ? 2 : 1);
}

function lengthDefault(): GameLength {
  try {
    return useApp.getState().gameLength;
  } catch {
    return 'mittel';
  }
}

/** Ziel-Punkte aus der globalen Länge – der Tisch zeigt dieselbe Zahl. */
export function targetFor(length: GameLength): number {
  if (length === 'kurz') return 250;
  if (length === 'lang') return 1000;
  return TARGET_POINTS;
}

/**
 * So viele Hände darf die Partie höchstens laufen. Das ist genau die Zahl,
 * die die Spielseite vor dem Start nennt – dieselbe Rechnung, damit die
 * Ansage stimmt. „Ohne Ende" lässt sie frei.
 */
export function goalFor(length: GameLength): number | null {
  return roundGoal(baseFor('uno'), length);
}

/** Ist die Partie entschieden – über die Punkte oder über die Rundenzahl? */
export function isDone(s: Pick<State, 'scores' | 'options' | 'round'>): boolean {
  if (Object.values(s.scores).some((v) => v >= s.options.target)) return true;
  return s.options.goal != null && s.round >= s.options.goal;
}

export function createState(players: GamePlayer[]): State {
  const seats = toSeats(rosterOf(players));
  const length = lengthDefault();
  return {
    phase: 'setup',
    options: { ...DEFAULT_OPTIONS, target: targetFor(length), goal: goalFor(length), length },
    seats,
    deck: [],
    discard: [],
    color: 0,
    dir: 1,
    turn: '',
    hands: {},
    called: {},
    grace: null,
    drew: null,
    dealer: Math.max(0, seats.length - 1),
    round: 0,
    roundWinner: null,
    scores: Object.fromEntries(seats.map((x) => [x.id, 0])),
    log: [],
    auto: {},
    seq: 0,
  };
}
/**
 * Welche Karten von dieser Hand auf den Stapel passen.
 *
 * Beim Ziehen gilt zusätzlich: Danach darf nur die gezogene Karte gelegt
 * werden, nicht eine beliebig andere von der Hand.
 */
export function legalCards(s: State, who: string): number[] {
  const hand = s.hands[who] ?? [];
  const top = topOf(s);
  const fits = (card: number) =>
    matches(card, top, s.color) &&
    (kindOf(card) !== 'plus4' || canPlayWildDraw(hand, s.color));
  if (s.phase === 'drawn') {
    const card = s.drew;
    return card != null && hand.includes(card) && fits(card) ? [card] : [];
  }
  return hand.filter(fits);
}

/** Eine Karte vom Stapel – ist der Stapel leer, wandert der Ablagestapel hin. */
function drawOne(s: State, who: string): State {
  let deck = s.deck;
  let discard = s.discard;
  if (!deck.length) {
    if (discard.length <= 1) return s;
    const top = discard[discard.length - 1];
    deck = discard.slice(0, -1);
    discard = [top];
  }
  const card = deck[deck.length - 1];
  return {
    ...s,
    deck: deck.slice(0, -1),
    discard,
    hands: { ...s.hands, [who]: [...(s.hands[who] ?? []), card] },
  };
}

function drawMany(s: State, who: string, n: number): State {
  let next = s;
  for (let i = 0; i < n; i++) {
    const after = drawOne(next, who);
    // Leerer Stapel und kein Ablagestapel: dann hört das Ziehen auf.
    if (after === next) break;
    next = after;
  }
  // Mehr als eine Karte auf der Hand: der Ruf ist fällig, nicht erledigt.
  const hand = next.hands[who] ?? [];
  const called = hand.length > 1 ? { ...next.called, [who]: false } : next.called;
  return { ...next, called };
}

const note = (s: State, line: string): string[] => [...s.log, line].slice(-14);

/** Karten austeilen und die erste Runde vorbereiten. */
function deal(s: State): State {
  const n = s.seats.length;
  if (n < 2) return s;
  const { deck, top } = startDiscard();
  const hands: Record<string, number[]> = {};
  const rest = deck;
  for (const seat of s.seats) {
    // Hinten abgreifen – von dort kommt ohnehin jeder weitere Stich.
    hands[seat.id] = rest.splice(rest.length - HAND_SIZE, HAND_SIZE);
  }
  const color = colorOf(top) ?? 0;
  // Der Geber hat nur die Karten bekommen, um zu geben; dran ist die Person
  // links von ihm, in laufender Richtung.
  const first = s.seats[(s.dealer + 1) % n].id;
  return {
    ...s,
    phase: 'play',
    deck: rest,
    discard: [top],
    color,
    dir: 1,
    turn: first,
    hands,
    called: Object.fromEntries(s.seats.map((x) => [x.id, false])),
    grace: null,
    drew: null,
    round: s.round + 1,
    roundWinner: null,
    log: note(s, `Runde ${s.round + 1}: ${handCardName(top)} liegt offen.`),
  };
}

/** Wer gerade handeln darf – Ziel des Autopiloten. */
export function actorsOf(s: State): string[] {
  if (s.phase !== 'play' && s.phase !== 'drawn') return [];
  return s.turn ? [s.turn] : [];
}

/** Die Farbe, die auf dieser Hand am häufigsten liegt. */
function mostHeldColor(hand: readonly number[]): Color {
  const counts = [0, 0, 0, 0];
  for (const c of hand) {
    const color = colorOf(c);
    if (color != null) counts[color]++;
  }
  let best: Color = 0;
  for (const c of [0, 1, 2, 3] as Color[]) if (counts[c] > counts[best]) best = c;
  return best;
}

function logLine(s: State, who: string, card: number, color: Color): string {
  const name = s.seats.find((x) => x.id === who)?.name ?? '?';
  const was = handCardName(card);
  return kindOf(card) === 'schwarz' || kindOf(card) === 'plus4'
    ? `${name} legt ${was} – ${colorName(color)}`
    : `${name} legt ${was}`;
}

function nameOf(s: State, id: string): string {
  return s.seats.find((x) => x.id === id)?.name ?? '?';
}

/**
 * Runde zu Ende: Restkarten abrichten, Punktstand schreiben. Erreicht jemand
 * die Ziel-Punktzahl, ist die Partie vorbei – dann gibt es keine weitere Runde.
 */
function finishRound(s: State, winner: string): State {
  const gained = roundPoints(s.hands, winner);
  const scores = { ...s.scores };
  for (const id of Object.keys(scores)) scores[id] += gained[id] ?? 0;
  const next: State = {
    ...s,
    scores,
    roundWinner: winner,
    grace: null,
    drew: null,
    turn: '',
    phase: 'roundEnd',
    log: note(s, `${nameOf(s, winner)} ist Karten los.`),
  };
  return isDone(next) ? { ...next, phase: 'over' } : next;
}

function core(state: State, action: GameAction, players: GamePlayer[]): State {
  switch (action.type) {
    // ----- Tisch einrichten -----
    case 'rule': {
      if (state.phase !== 'setup') return state;
      if (!players.some((p) => p.isHost && p.id === action.by)) return state;
      const rule = String(action.rule ?? '');
      if (rule === 'unoStrafe') {
        return { ...state, options: { ...state.options, unoStrafe: action.on === true } };
      }
      if (rule === 'target') {
        const v = action.value;
        if (typeof v !== 'number' || ![250, 500, 1000].includes(v)) return state;
        return { ...state, options: { ...state.options, target: v } };
      }
      return state;
    }

    case 'deal': {
      if (state.phase !== 'setup') return state;
      if (!players.some((p) => p.isHost && p.id === action.by)) return state;
      return deal(state);
    }

    case 'restart': {
      const fresh = createState(players);
      return {
        ...fresh,
        options: state.options,
        seats: fresh.seats.length ? fresh.seats : state.seats,
        seq: state.seq,
      };
    }

    case 'nextRound': {
      if (state.phase !== 'roundEnd') return state;
      if (isDone(state)) return { ...state, phase: 'over', turn: '' };
      return deal({ ...state, dealer: (state.dealer + 1) % state.seats.length });
    }

    // ----- Zug -----
    case 'play': {
      if (state.phase !== 'play' && state.phase !== 'drawn') return state;
      const who = state.turn;
      if (action.by !== who) return state;
      const card = action.card;
      const hand = state.hands[who] ?? [];
      if (typeof card !== 'number' || !hand.includes(card)) return state;
      if (!legalCards(state, who).includes(card)) return state;

      // Genau eine Karte entfernen – dieselbe Zahl liegt zweimal auf der Hand.
      const at = hand.indexOf(card);
      const rest = [...hand.slice(0, at), ...hand.slice(at + 1)];
      const kind = kindOf(card);
      const black = kind === 'schwarz' || kind === 'plus4';
      const color: Color = black
        ? isColor(action.color)
          ? action.color
          : mostHeldColor(rest)
        : (colorOf(card) ?? state.color);

      let next: State = {
        ...state,
        hands: { ...state.hands, [who]: rest },
        discard: [...state.discard, card],
        color,
        drew: null,
        phase: 'play',
        log: note(state, logLine(state, who, card, color)),
      };

      // Keine Karte mehr: Runde ist entschieden.
      if (!rest.length) return finishRound(next, who);

      // Eine Karte übrig, aber nicht gerufen: Nachfrist, dann Strafe.
      if (rest.length === 1 && !next.called[who] && state.options.unoStrafe) {
        next = { ...next, grace: who };
      }

      // Wer +2 oder +4 legt, zieht selbst und ist danach wieder dran: die
      // nächste Person zieht und wird übersprungen. Gestapelt wird nicht.
      const victim = stepId(next, who);
      const paid =
        kind === 'plus2'
          ? drawMany(next, victim, 2)
          : kind === 'plus4'
            ? drawMany(next, victim, 4)
            : next;
      if (paid !== next) {
        const name = paid.seats.find((x) => x.id === victim)?.name ?? '?';
        return {
          ...paid,
          turn: stepId(paid, who, 2),
          log: note(paid, `${name} zieht ${kind === 'plus2' ? 'zwei' : 'vier'} Karten.`),
        };
      }
      switch (kind) {
        case 'ueberspringen':
          return { ...next, turn: stepId(next, who, 2) };
        case 'wechsel': {
          // Erst drehen, dann weiterspringen – die neue Richtung zählt.
          const flipped: State = { ...next, dir: (next.dir * -1) as 1 | -1 };
          return { ...flipped, turn: stepAfterReverse(flipped, who) };
        }
        default:
          return { ...next, turn: victim };
      }
    }

    case 'draw': {
      if (state.phase !== 'play') return state;
      const who = state.turn;
      if (action.by !== who) return state;
      // Wer eine passende Karte hat, muss sie spielen – sonst würde dauernd
      // gezogen, bis die gute Karte kommt.
      if (legalCards(state, who).length) return state;
      const after = drawMany(state, who, 1);
      if (after === state) return { ...state, turn: stepId(state, who) };
      const card = (after.hands[who] ?? [])[after.hands[who].length - 1];
      const fits = legalCards({ ...after, phase: 'play' }, who).includes(card);
      if (!fits) {
        return {
          ...after,
          phase: 'play',
          drew: null,
          turn: stepId(after, who),
          log: note(after, `${nameOf(after, who)} zieht eine Karte.`),
        };
      }
      return { ...after, phase: 'drawn', drew: card };
    }

    case 'pass': {
      if (state.phase !== 'drawn') return state;
      const who = state.turn;
      if (action.by !== who) return state;
      return { ...state, phase: 'play', drew: null, turn: stepId(state, who) };
    }

    case 'uno': {
      const who = String(action.who ?? '');
      if (!who || action.by !== who) return state;
      const hand = state.hands[who] ?? [];
      // Rufen darf man, wenn zwei Karten übrig sind – oder wenn die Nachfrist
      // läuft und gerade eine gelegt wurde.
      if (hand.length !== 2 && state.grace !== who) return state;
      if (state.called[who] && state.grace !== who) return state;
      return { ...state, called: { ...state.called, [who]: true }, grace: null };
    }

    case 'unoCheck': {
      // Kommt vom Wecker des Hosts, wenn die Nachfrist abgelaufen ist.
      const who = state.grace;
      if (!who || state.phase === 'setup' || state.phase === 'roundEnd' || state.phase === 'over') {
        return state;
      }
      if (state.called[who]) return { ...state, grace: null };
      const after = drawMany({ ...state, grace: null }, who, 2);
      return {
        ...after,
        grace: null,
        log: note(after, `${nameOf(after, who)} hat „UNO" vergessen – zwei Karten.`),
      };
    }

    default:
      return state;
  }
}

function isAway(players: GamePlayer[], id: string): boolean {
  const p = players.find((x) => x.id === id);
  return !p || p.online === false;
}

export function reduce(state: State, action: GameAction, players: GamePlayer[]): State {
  if (!state || typeof state !== 'object') return state;
  let next: State;
  switch (action.type) {
    case 'autopilot': {
      // Nur für Leute, die gerade weg sind – oder für die schon einmal
      // übernommen wurde. Sonst könnte ein Tap jemandem den Zug wegnehmen.
      const who = String(action.who ?? '');
      if (!actorsOf(state).includes(who)) return state;
      if (!state.auto[who] && !isAway(players, who)) return state;
      const move = botMove(state, who);
      if (!move) return state;
      const moved = core(state, { ...move, by: who, at: action.at }, players);
      if (moved === state) return state;
      next = { ...moved, auto: { ...moved.auto, [who]: true } };
      break;
    }
    case 'manual': {
      if (!state.auto[action.by]) return state;
      next = { ...state, auto: { ...state.auto, [action.by]: false } };
      break;
    }
    default:
      next = core(state, action, players);
  }
  return next === state ? state : { ...next, seq: (state.seq ?? 0) + 1 };
}
