import type { Depth } from './zones';

export interface Card {
  /** Tiefe: 1 harmlos … 4 ab 18. */
  d: Depth;
}

export type Rng = () => number;

export const pick = <T>(list: readonly T[], rng: Rng = Math.random): T =>
  list[Math.min(list.length - 1, Math.floor(rng() * list.length))]!;

export function shuffle<T>(list: readonly T[], rng: Rng = Math.random): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/**
 * Zieht eine Karte passend zur Tiefe: nie tiefer als erlaubt, meistens genau
 * so tief wie der Pegel steht, ab und zu flacher. Schon gespielte Karten
 * kommen erst wieder, wenn der erlaubte Stapel leer ist.
 */
export function draw(
  cards: readonly Card[],
  depth: Depth,
  seen: readonly number[],
  rng: Rng = Math.random,
): { index: number; seen: number[] } {
  const allowed = cards.flatMap((c, i) => (c.d <= depth ? [i] : []));
  let fresh = allowed.filter((i) => !seen.includes(i));
  let nextSeen = [...seen];
  if (!fresh.length) {
    nextSeen = nextSeen.filter((i) => !allowed.includes(i));
    fresh = allowed;
  }
  const wanted = rng() < 0.72 ? depth : Math.max(1, depth - 1);
  const exact = fresh.filter((i) => cards[i]!.d === wanted);
  const near = fresh.filter((i) => cards[i]!.d >= depth - 1);
  const index = pick(exact.length ? exact : near.length ? near : fresh, rng);
  return { index, seen: [...nextSeen, index] };
}
