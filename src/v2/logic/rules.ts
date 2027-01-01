import type { Rng } from './deck';

/* ---- Schmerzgrenze ---- */

export const TOP_PRICE = 20;
export const CLIMB_MS = 21_000;

/**
 * Wann der Preis auf 1, 2, … 20 springt. Die Schritte sind absichtlich
 * ungleich: mal zieht der Pegel an, mal steht er fast – sonst zählt die Runde
 * einfach mit und schlägt auf die letzte Zehntelsekunde zu.
 */
export function priceSchedule(rng: Rng = Math.random, total = CLIMB_MS): number[] {
  const raw = Array.from({ length: TOP_PRICE }, () => (rng() < 0.18 ? 2.1 : 0.5 + rng()));
  const sum = raw.reduce((a, b) => a + b, 0);
  let at = 0;
  return raw.map((r) => (at += (r / sum) * total));
}

/** Füllstand 0–1 und Preis zu einem Zeitpunkt. Nach dem letzten Schritt läuft er über. */
export function priceAt(schedule: readonly number[], ms: number) {
  let i = 0;
  while (i < schedule.length && ms >= schedule[i]!) i++;
  const from = i ? schedule[i - 1]! : 0;
  const to = schedule[i] ?? from;
  const part = to > from ? (ms - from) / (to - from) : 0;
  return {
    price: Math.min(TOP_PRICE, i + 1),
    fill: Math.min(1, (i + part) / schedule.length),
    over: i >= schedule.length,
  };
}

/* ---- Dunkelziffer ---- */

/**
 * Das Phantom stimmt immer mit ab, per Münzwurf. Damit ist auch bei „1 von 6"
 * niemand überführt. Aus den Stimmen wird sofort eine Zahl – wer was gesagt
 * hat, steht danach nirgends mehr.
 */
export function countYes(votes: readonly boolean[], rng: Rng = Math.random): number {
  return votes.filter(Boolean).length + (rng() < 0.5 ? 1 : 0);
}

export const guessPoints = (guess: number, truth: number) =>
  guess === truth ? 3 : Math.abs(guess - truth) === 1 ? 1 : 0;

/* ---- Fremdbild ---- */

export function gapPoints(gap: number): number {
  if (gap <= 5) return 5;
  if (gap <= 12) return 3;
  if (gap <= 25) return 1;
  return 0;
}

export function gapVerdict(self: number, group: number, name: string): string {
  const gap = Math.abs(self - group);
  if (gap <= 5) return `Ihr kennt ${name} erschreckend gut.`;
  if (gap <= 12) return 'Fast. Das zählt.';
  if (gap <= 25) return group > self ? `Ihr traut ${name} mehr zu.` : `${name} sieht das anders.`;
  return group > self
    ? `${name}, 30 Sekunden: Warum so bescheiden?`
    : `${name}, 30 Sekunden zur Verteidigung.`;
}

/* ---- Klugscheißer ---- */

export function bluffPoints(votesTrue: readonly boolean[], truth: boolean) {
  const fooled = votesTrue.filter((v) => v !== truth).length;
  return { speaker: fooled * 2, listener: 2, fooled };
}

/* ---- Bis zum Hals ---- */

export const DROWN_AT = 1;
export const SURVIVE_S = 50;

/** Ein Zeitschritt: Das Wasser steigt immer schneller, jeder Lacher drückt es. */
export function waterStep(level: number, seconds: number, dt: number, laugh: number): number {
  const climb = 0.055 + seconds * 0.0016;
  return Math.max(0, Math.min(DROWN_AT, level + climb * dt - laugh));
}

/* ---- Halbscharf ---- */

export const DEVELOP_S = 30;

/**
 * Bildschärfe 0–1: lange fast nichts, dann schnell deutlich. Der erste
 * Animationsschritt kann einen Hauch vor dem Start liegen; eine negative Zeit
 * hoch 1,7 wäre NaN, und das Bild bliebe stehen.
 */
export const sharpness = (s: number) => Math.min(1, Math.max(0, s) / DEVELOP_S) ** 1.7;
export const developPoints = (s: number) =>
  Math.max(1, Math.ceil(10 * (1 - Math.max(0, s) / DEVELOP_S)));
