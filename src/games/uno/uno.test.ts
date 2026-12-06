import { describe, expect, it } from 'vitest';
import type { GameAction, GamePlayer } from '../types';
import { createState, legalCards, reduce, type State } from './game';
import {
  WILD,
  WILD_DRAW,
  DECK_SIZE,
  colorOf,
  kindOf,
  matches,
  penaltyOf,
  shuffledDeck,
  startDiscard,
} from './rules';

const spieler = (n: number): GamePlayer[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `p${i}`,
    name: `Spieler ${i}`,
    color: 'blue' as const,
    online: true,
    isHost: i === 0,
  }));

/** Ein Tisch mit festem Stapel – die Karten stehen einzeln im Test. */
function tisch(
  players: GamePlayer[],
  over: {
    deck?: number[];
    top?: number;
    color?: 0 | 1 | 2 | 3;
    hands?: Record<string, number[]>;
    turn?: string;
    dir?: 1 | -1;
    called?: Record<string, boolean>;
    target?: number;
    unoStrafe?: boolean;
  } = {},
): State {
  const base = createState(players);
  const seats = base.seats.map((s) => s.id);
  return {
    ...base,
    phase: 'play',
    deck: over.deck ?? [],
    discard: [over.top ?? 0],
    color: over.color ?? 0,
    dir: over.dir ?? 1,
    turn: over.turn ?? seats[0],
    hands: over.hands ?? Object.fromEntries(seats.map((id) => [id, []])),
    called: over.called ?? Object.fromEntries(seats.map((id) => [id, false])),
    grace: null,
    drew: null,
    round: 1,
    roundWinner: null,
    scores: Object.fromEntries(seats.map((id) => [id, 0])),
    options: {
      ...base.options,
      target: over.target ?? 500,
      unoStrafe: over.unoStrafe ?? true,
    },
    log: [],
    auto: {},
    seq: 0,
  };
}

const tun = (s: State, players: GamePlayer[], action: Record<string, unknown>) =>
  reduce(s, { by: String(action.by ?? s.turn), at: 0, ...action } as GameAction, players);

describe('Kartennummern', () => {
  it('hat 112 Karten: 104 farbig, acht schwarz', () => {
    const deck = shuffledDeck();
    expect(deck).toHaveLength(DECK_SIZE);
    expect(new Set(deck).size).toBe(DECK_SIZE);
    expect(deck.filter((c) => c < WILD)).toHaveLength(104);
    expect(deck.filter((c) => c >= WILD)).toHaveLength(8);
  });

  it('rechnet Farbe und Wert zurück', () => {
    // Rot 7 liegt auf Platz 7, Gelb 0 auf Platz 26.
    expect(colorOf(0)).toBe(0);
    expect(colorOf(7)).toBe(0);
    expect(colorOf(26)).toBe(1);
    expect(colorOf(26 + 9)).toBe(1);
    expect(colorOf(WILD)).toBeNull();
    expect(kindOf(10)).toBe('ueberspringen');
    expect(kindOf(11)).toBe('wechsel');
    expect(kindOf(26 * 3 + 12)).toBe('plus2');
    expect(kindOf(WILD_DRAW)).toBe('plus4');
  });

  it('ziert Strafpunkte nach Verlagsregeln', () => {
    expect(penaltyOf(0)).toBe(0);
    expect(penaltyOf(9)).toBe(9);
    expect(penaltyOf(12)).toBe(20);
    expect(penaltyOf(WILD)).toBe(50);
    expect(penaltyOf(WILD_DRAW)).toBe(50);
  });

  it('legt eine Ziffernkarte als Startkarte hin', () => {
    for (let i = 0; i < 200; i++) {
      const { deck, top } = startDiscard();
      expect(kindOf(top)).toBe('zahl');
      expect(deck).toHaveLength(DECK_SIZE - 1 - 0);
    }
  });
});

describe('Legen', () => {
  const players = spieler(3);

  it('nimmt Farbe oder gleichen Wert an', () => {
    expect(matches(26 * 2 + 5, 5, 0)).toBe(true); // gleicher Wert
    expect(matches(26 * 1 + 5, 0, 1)).toBe(true); // eigene Farbe
    expect(matches(26 * 3 + 7, 0, 0)).toBe(false);
    expect(matches(WILD, 0, 0)).toBe(true);
  });

  it('lässt die nächste Person im Uhrzeigersinn weitermachen', () => {
    const s = tisch(players, { top: 0, hands: { p0: [26, 1], p1: [2], p2: [3] } });
    const next = tun(s, players, { type: 'play', card: 26 });
    expect(next.turn).toBe('p1');
    expect(next.discard).toHaveLength(2);
    expect(next.hands.p0).toEqual([1]);
  });

  it('überspringt die nächste Person', () => {
    const s = tisch(players, { top: 0, hands: { p0: [10, 1], p1: [2], p2: [3] } });
    const next = tun(s, players, { type: 'play', card: 10 });
    expect(next.turn).toBe('p2');
  });

  it('dreht bei zwei Personen den Tisch und lässt nochmal dieselbe legen', () => {
    const zwei = spieler(2);
    const s = tisch(zwei, { top: 0, hands: { p0: [11, 1], p1: [2] } });
    const next = tun(s, zwei, { type: 'play', card: 11 });
    expect(next.dir).toBe(-1);
    expect(next.turn).toBe('p0');
  });

  it('lässt bei drei Personen in der anderen Richtung weitermachen', () => {
    const s = tisch(players, { top: 0, hands: { p0: [11, 1], p1: [2], p2: [3] } });
    const next = tun(s, players, { type: 'play', card: 11 });
    expect(next.dir).toBe(-1);
    expect(next.turn).toBe('p2');
  });

  it('lässt +2 die nächste Person zwei Karten ziehen', () => {
    const s = tisch(players, {
      top: 0,
      deck: [100, 101],
      hands: { p0: [12, 1], p1: [50], p2: [51] },
    });
    const next = tun(s, players, { type: 'play', card: 12 });
    expect(next.hands.p1).toHaveLength(3);
    expect(next.turn).toBe('p2');
  });

  it('lässt +4 vier Karten ziehen und nimmt die angesagte Farbe an', () => {
    const s = tisch(players, {
      top: 0,
      deck: [1, 2, 3, 4],
      hands: { p0: [WILD_DRAW, 27], p1: [50], p2: [51] },
    });
    const next = tun(s, players, { type: 'play', card: WILD_DRAW, color: 3 });
    expect(next.color).toBe(3);
    expect(next.hands.p1).toHaveLength(5);
    expect(next.turn).toBe('p2');
  });

  it('verbietet +4 mit einer Karte der laufenden Farbe auf der Hand', () => {
    // Rot liegt auf der Hand: die +4 ist verwehrt, die rote Ziffer nicht.
    const s = tisch(players, { top: 0, hands: { p0: [WILD_DRAW, 1], p1: [50], p2: [51] } });
    expect(legalCards(s, 'p0')).toEqual([1]);
    // Nur Gelb auf der Hand – nach Verlagsregel darf die +4 gelegt werden.
    const frei = tisch(players, { top: 0, hands: { p0: [WILD_DRAW, 27], p1: [50], p2: [51] } });
    expect(legalCards(frei, 'p0')).toEqual([WILD_DRAW]);
  });

  it('lehnt eine fremde Karte und einen fremden Zug ab', () => {
    const s = tisch(players, { top: 0, hands: { p0: [26], p1: [2], p2: [3] } });
    expect(tun(s, players, { type: 'play', card: 999 })).toBe(s);
    expect(tun(s, players, { type: 'play', card: 50 })).toBe(s);
    const fremd = reduce(s, { by: 'p1', type: 'play', card: 26 }, players);
    expect(facd(fremd)).toBe(facd(s));
  });
});

const facd = (s: State) => s.seq;