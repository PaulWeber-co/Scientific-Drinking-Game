/**
 * Das Best-of eines Abends.
 *
 * Nicht einfach die zehn besten Werte: Dann stünden fünf fast gleiche Bilder
 * derselben Person aus derselben Minute vorn, und wer nur drei Fotos gemacht
 * hat, käme nie vor. Deshalb gierig nach Wert, aber mit zwei Bremsen:
 *
 * - Höchstens ein fairer Anteil je Fotograf (plus eins).
 * - Kein zweites Bild derselben Person innerhalb von zwei Minuten –
 *   Serienbilder vom selben Moment zählen einmal.
 *
 * Reicht das nicht für die Wunschzahl, fallen die Bremsen nacheinander weg.
 * Gezeigt wird in der Reihenfolge des Abends: ein Best-of erzählt die Nacht.
 */

export interface Candidate {
  id: string;
  at: number;
  /** Wer fotografiert hat. */
  pid: string;
  /** Qualitätswert, 0 bis 1. */
  q: number;
}

const BURST_MS = 2 * 60 * 1000;

/** Wie viele Bilder ins Best-of kommen: ein Viertel, mindestens drei, höchstens neun. */
export function bestOfSize(total: number): number {
  if (total <= 0) return 0;
  return Math.min(9, total, Math.max(3, Math.round(total / 4)));
}

export function pickBestOf<T extends Candidate>(photos: readonly T[], size = bestOfSize(photos.length)): T[] {
  if (size <= 0) return [];
  const ranked = [...photos].sort((a, b) => b.q - a.q || a.at - b.at);
  const people = new Set(photos.map((p) => p.pid)).size || 1;
  const cap = Math.ceil(size / people) + 1;

  const chosen: T[] = [];
  const pass = (useCap: boolean, useBurst: boolean) => {
    for (const p of ranked) {
      if (chosen.length >= size) return;
      if (chosen.includes(p)) continue;
      const same = chosen.filter((c) => c.pid === p.pid);
      if (useCap && same.length >= cap) continue;
      if (useBurst && same.some((c) => Math.abs(c.at - p.at) < BURST_MS)) continue;
      chosen.push(p);
    }
  };
  pass(true, true);
  pass(true, false);
  pass(false, false);
  return chosen.sort((a, b) => a.at - b.at);
}
