import type { GameActionInput } from '../types';
import { kindOf, type Color } from './rules';
import { legalCards, type State } from './game';

/**
 * Der Autopilot für UNO – spielt die Person, die gerade nicht da ist.
 *
 * Er soll nicht gewinnen, er soll die Runde nicht blockieren und nichts
 * Dummes tun. deshalb sieht er nur, was am Tisch offen liegt, plus die eigene
 * Hand: die Karten der anderen sind unsichtbar und bleiben es auch hier.
 *
 * Regeln, an die er sich hält:
 *  - zieht, wenn keine Karte passt, und legt die gezogene Karte, wenn sie passt;
 *  - ruft „UNO", sobald zwei Karten übrig sind;
 *  - legt lieber eine Ziffer als eine Sonderkarte, und die schwarzen Karten
 *    behält er so lange wie möglich – sie sind sein letztes Trumpf.
 */

/** Wie viel eine Karte „wert" ist, wenn sie von der Hand soll. Höher = früher weg. */
function urgency(id: number, hand: readonly number[]): number {
  const color = id < 104 ? Math.floor(id / 26) : null;
  let score = 0;
  switch (kindOf(id)) {
    case 'zahl':
      score = 10;
      break;
    case 'ueberspringen':
    case 'wechsel':
    case 'plus2':
      score = 20;
      break;
    case 'schwarz':
    case 'plus4':
      // Schwarz bleibt so lange wie möglich liegen.
      score = 1;
      break;
  }
  // Eine Farbe, die ohnehin überdurchschnittlich oft auf der Hand liegt,
  // wird als Erste los.
  if (color != null) {
    const same = hand.filter((c) => c < 104 && Math.floor(c / 26) === color).length;
    score += same;
  }
  return score;
}

function chosenColor(hand: readonly number[]): Color {
  const counts = [0, 0, 0, 0];
  for (const c of hand) if (c < 104) counts[Math.floor(c / 26)]++;
  let best: Color = 0;
  for (const c of [0, 1, 2, 3] as Color[]) if (counts[c] > counts[best]) best = c;
  return best;
}

export function botMove(state: State, who: string): GameActionInput | null {
  const hand = state.hands[who] ?? [];
  if (!hand.length) return null;

  // Zwei Karten übrig: rufen, bevor jemand eine legt.
  if (hand.length === 2 && !state.called[who]) return { type: 'uno' };

  if (state.phase === 'drawn') {
    const card = state.drew;
    if (card != null && legalCards(state, who).includes(card)) {
      return cardOf(card, hand);
    }
    return { type: 'pass' };
  }
  if (state.phase !== 'play') return null;

  const legal = legalCards(state, who);
  if (!legal.length) return { type: 'draw' };
  if (legal.length === 1) return cardOf(legal[0], hand);

  // Die dringlichste Karte legen; bei Gleichstand die niedrige Nummer.
  const best = [...legal].sort((a, b) => {
    const d = urgency(b, hand) - urgency(a, hand);
    return d !== 0 ? d : a - b;
  })[0];
  return cardOf(best, hand);
}

/** Für schwarze Karten die Farbe, die auf der Resthand am häufigsten liegt. */
function cardOf(card: number, hand: readonly number[]): GameActionInput {
  const kind = kindOf(card);
  if (kind === 'schwarz' || kind === 'plus4') {
    const rest = hand.filter((c) => c !== card);
    return { type: 'play', card, color: chosenColor(rest) };
  }
  return { type: 'play', card };
}