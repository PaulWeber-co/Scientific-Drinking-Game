/**
 * Die Regeln von UNO – ohne React, ohne Zustand, nur Karten.
 *
 * Kartennummern bleiben klein, weil der Zustand bei jeder Aktion komplett
 * über die Leitung geht (Online-Lobby):
 *
 *   farbe = floor(id / 26)        0 Rot, 1 Gelb, 2 Grün, 3 Blau
 *   wert  = id % 26               0–9 Zahl, 10 Überspringen, 11 Richtungs-
 *                                 wechsel, 12 +2
 *   0–103  Farbkarten
 *   104–107 Wunschfarbe (schwarz)
 *   108–111 +4
 *
 * Also 104 Farbkarten (4 × je eine 0, zweimal 1–9, zweimal Überspringen,
 * Richtungswechsel und +2) und acht schwarze Karten – 112 Karten wie im
 * Grundspiel.
 */

export type Color = 0 | 1 | 2 | 3;

export const COLORS: readonly Color[] = [0, 1, 2, 3];

export const COLOR_INFO = [
  { name: 'Rot', color: '#ff5a4e', deep: '#8f1d16' },
  { name: 'Gelb', color: '#ffc93c', deep: '#8a5a07' },
  { name: 'Grün', color: '#3fd07a', deep: '#11613a' },
  { name: 'Blau', color: '#3d9bff', deep: '#123f82' },
] as const;

export const WILD = 104;
export const WILD_DRAW = 108;
export const DECK_SIZE = 112;

export function isColor(v: unknown): v is Color {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 3;
}

export function colorOf(id: number): Color | null {
  if (id >= WILD) return null;
  return Math.floor(id / 26) as Color;
}

/** Der Wert einer Karte: 0–12 bei Farbkarten, `null` bei Schwarz. */
export function valueOf(id: number): number | null {
  return id >= WILD ? null : id % 26;
}

export type Kind = 'zahl' | 'ueberspringen' | 'wechsel' | 'plus2' | 'schwarz' | 'plus4';

export function kindOf(id: number): Kind {
  if (id === WILD) return 'schwarz';
  if (id === WILD_DRAW) return 'plus4';
  const v = valueOf(id) ?? 0;
  if (v === 10) return 'ueberspringen';
  if (v === 11) return 'wechsel';
  if (v === 12) return 'plus2';
  return 'zahl';
}

/**
 * Der Wert einer Karte fürs Abrechnen am Ende einer Runde. Strafpunkte der
 * Verlagsregeln: Ziffern ihr Wert, Sonderkarten 20, Schwarz 50.
 */
export function penaltyOf(id: number): number {
  if (id === WILD) return 50;
  if (id === WILD_DRAW) return 50;
  const v = valueOf(id);
  if (v == null) return 50;
  return v >= 10 ? 20 : v;
}

export function colorName(c: Color | null | undefined): string {
  return c == null ? 'Keiner' : COLOR_INFO[c].name;
}

/**
 * Passt die Karte auf den Ablagestapel? Schwarz immer; sonst Farbe oder
 * gleicher Wert – die Null passt auf jede Farbe, weil dort ohnehin schon
 * eine liegt.
 */
export function matches(card: number, top: number, color: Color): boolean {
  if (card === WILD || card === WILD_DRAW) return true;
  const cardColor = colorOf(card);
  if (cardColor === color) return true;
  return valueOf(card) === valueOf(top);
}

/**
 * Darf eine +4-Karte gelegt werden? Offiziell nur, wenn keine Karte der
 * aktuellen Farbe auf der Hand liegt. Die App hält sich daran, sonst würde
 * man das Bluffen nicht mehr brauchen.
 */
export function canPlayWildDraw(hand: readonly number[], color: Color): boolean {
  return !hand.some((c) => colorOf(c) === color);
}

/**
 * Der ganze Stapel, gemischt wird beim Aufräumen. `createState` ist die
 * einzige Stelle, die mischt – der Reducer selbst bleibt damit testbar.
 */
export function shuffledDeck(rng: () => number = Math.random): number[] {
  const deck: number[] = [];
  for (let id = 0; id < DECK_SIZE; id++) deck.push(id);
  // Fisher-Yates, mit dem übergebenen Generator – Tests brauchen Ruhe.
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

/**
 * Der Startstapel: Es liegt eine Ziffernkarte offen.
 *
 * Das Grundspiel lässt auch Sonderkarten offen liegen und rechnet ihre
 * Wirkung auf die erste Person. Diese App legt stattdessen eine Ziffer hin:
 * niemand soll schon beim Verteilen zwei Karten ziehen oder eine Farbe
 * ansagen müssen, bevor er überhaupt eine Karte in der Hand hat. Die Karte
 * wandert nach unten, sie geht nicht verloren.
 */
export function startDiscard(rng: () => number = Math.random): {
  deck: number[];
  top: number;
} {
  const deck = shuffledDeck(rng);
  // Hinten ziehen: der Ablagestapel kommt aus dem Stapelende.
  let top = deck.pop()!;
  while (kindOf(top) !== 'zahl') {
    deck.unshift(top);
    top = deck.pop()!;
  }
  return { deck, top };
}

/** Karten je Person beim Verteilen. */
export const HAND_SIZE = 7;

export function handCardName(id: number): string {
  const kind = kindOf(id);
  const color = colorOf(id);
  switch (kind) {
    case 'zahl':
      return `${colorName(color)} ${valueOf(id)}`;
    case 'ueberspringen':
      return `${colorName(color)} Überspringen`;
    case 'wechsel':
      return `${colorName(color)} Richtungswechsel`;
    case 'plus2':
      return `${colorName(color)} +2`;
    case 'schwarz':
      return 'Wunschfarbe';
    case 'plus4':
      return '+4';
  }
}

/**
 * Punkte einer Runde: Die Restkarten der anderen gehen auf das Konto, wer die
 * Karten los ist, bekommt die Summe der Restkarten aller anderen.
 */
export function roundPoints(
  hands: Record<string, number[]>,
  winnerId: string,
): Record<string, number> {
  const out: Record<string, number> = {};
  let rest = 0;
  for (const id of Object.keys(hands)) {
    if (id === winnerId) {
      out[id] = 0;
      continue;
    }
    const sum = hands[id].reduce((a, c) => a + penaltyOf(c), 0);
    out[id] = sum;
    rest += sum;
  }
  out[winnerId] = rest;
  return out;
}

/** Ab wann jemand gewinnt. */
export const TARGET_POINTS = 500;