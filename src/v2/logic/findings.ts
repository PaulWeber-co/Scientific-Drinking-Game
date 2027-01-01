import type { Fact, Player } from '../store';

export interface Finding {
  head: string;
  body: string;
  color: string;
}

type Of<K extends Fact['kind']> = Extract<Fact, { kind: K }>;

/**
 * Aus dem, was wirklich gespielt wurde, werden ein paar Sätze. Nichts davon
 * ist geraten: Fehlt zu einem Spiel die Messung, fehlt auch der Befund.
 */
export function findings(facts: readonly Fact[], players: readonly Player[]): Finding[] {
  const of = <K extends Fact['kind']>(k: K) => facts.filter((f): f is Of<K> => f.kind === k);
  const best = <T,>(list: readonly T[], by: (t: T) => number): T | undefined =>
    list.reduce<T | undefined>((a, b) => (a === undefined || by(b) > by(a) ? b : a), undefined);
  const who = (id: string) => players.find((p) => p.id === id);
  const out: Finding[] = [];
  const add = (id: string, head: string, body: string) => {
    const p = who(id);
    if (p) out.push({ head: head.replace('{x}', p.name), body, color: p.color });
  };

  const cheap = best(of('price'), (f) => -f.price);
  if (cheap) add(cheap.who, '{x} macht’s am billigsten', `Für ${cheap.price} ${cheap.price === 1 ? 'Punkt' : 'Punkte'}: ${cheap.what}`);

  const chickens = of('chicken');
  const hen = best(players, (p) => chickens.filter((c) => c.who === p.id).length);
  const times = hen ? chickens.filter((c) => c.who === hen.id).length : 0;
  if (hen && times) add(hen.id, '{x} schlägt erst zu und kneift dann', times === 1 ? 'Einmal reicht ja auch.' : `Heute ${times} Mal.`);

  const gap = best(of('gap'), (f) => Math.abs(f.self - f.group));
  if (gap && Math.abs(gap.self - gap.group) > 12)
    add(gap.who, '{x} sieht sich anders', `„${gap.what}“ Selbst ${gap.self}, ihr ${gap.group}.`);

  const dark = best(of('dark'), (f) => f.yes / f.of);
  if (dark) out.push({ head: `${dark.yes} von ${dark.of}, Phantom inklusive`, body: `… ${dark.what}`, color: '#111014' });

  const liar = best(of('bluff'), (f) => f.fooled / f.of);
  if (liar && liar.fooled)
    add(liar.who, liar.truth ? 'Niemand glaubt {x}' : '{x} lügt überzeugend', `${liar.fooled} von ${liar.of} lagen falsch.`);

  const late = best(of('late'), (f) => f.hits);
  if (late && late.hits >= 3) add(late.who, '{x} denkt am besten hinterher', `${late.hits} richtige Antworten auf die falsche Frage.`);

  const neck = best(of('neck'), (f) => f.seconds);
  if (neck) add(neck.who, '{x} redet sich raus', `${neck.seconds} Sekunden über Wasser.`);

  const eye = best(of('photo'), (f) => -f.seconds);
  if (eye) add(eye.who, '{x} erkennt auch Matsch', `„${eye.what}“ nach ${eye.seconds} Sekunden.`);

  return out;
}
