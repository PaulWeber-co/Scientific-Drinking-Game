/**
 * Der Pegel misst, wie viel sich die Runde traut: 0 bis 100.
 *
 * Er bestimmt, welche Karten kommen. Das ist der alte Gedanke der App –
 * langsam hochkommen, den Punkt halten, nicht überschreiten – nur dass jetzt
 * Mut dosiert wird und nichts mehr im Glas ist.
 */
export type Depth = 1 | 2 | 3 | 4;

export interface Zone {
  name: string;
  from: number;
  note: string;
  /** Farbe über Wasser, Farbe des Wassers, Schrift auf beidem. */
  air: string;
  water: string;
  on: string;
  onWater: string;
  /** Tiefste Karte, die in dieser Zone liegt. */
  depth: Depth;
}

export const INK = '#111014';
export const PAPER = '#F4F4F6';

export const ZONES: Zone[] = [
  {
    name: 'Knöcheltief',
    from: 0,
    note: 'Zum Warmwerden. Hier kann auch Oma mitspielen.',
    air: '#FFD60A',
    water: '#17C3B2',
    on: INK,
    onWater: INK,
    depth: 1,
  },
  {
    name: 'Knietief',
    from: 20,
    note: 'Leicht peinlich. Der richtige Einstieg für fast jede Runde.',
    air: '#FF9E7D',
    water: '#1557FF',
    on: INK,
    onWater: PAPER,
    depth: 2,
  },
  {
    name: 'Hüfthoch',
    from: 40,
    note: 'Ab hier erfahrt ihr Dinge übereinander.',
    air: '#FFA8D2',
    water: '#E8301C',
    on: INK,
    onWater: PAPER,
    depth: 3,
  },
  {
    name: 'Brusthoch',
    from: 60,
    note: 'Ehrlich und direkt. Nichts für die Firmenfeier.',
    air: '#C9B5FF',
    water: '#17204F',
    on: INK,
    onWater: PAPER,
    depth: 3,
  },
  {
    name: 'Land unter',
    from: 80,
    note: 'Ab 18. Morgen redet ihr darüber. Oder nie wieder.',
    air: INK,
    water: '#FF4A1C',
    on: PAPER,
    onWater: INK,
    depth: 4,
  },
];

/** Ab hier liegen Karten ab 18 im Stapel. */
export const ADULT_FROM = 80;

export const clampPegel = (p: number) => Math.max(0, Math.min(100, Math.round(p)));

export function zoneIndex(pegel: number): number {
  let i = 0;
  while (i + 1 < ZONES.length && pegel >= ZONES[i + 1]!.from) i++;
  return i;
}

export const zoneOf = (pegel: number): Zone => ZONES[zoneIndex(pegel)]!;

/**
 * Wie hoch der Pegel von allein steigen darf: höchstens eine Zone über das,
 * was die Runde selbst eingestellt hat. Ohne bestätigtes „alle ab 18" ist
 * vor „Land unter" Schluss – sonst käme man durchs Weiterspielen hinein.
 */
export function ceilingFor(chosen: number, adult: boolean): number {
  const next = zoneIndex(chosen) + 2;
  const top = next < ZONES.length ? ZONES[next]!.from - 1 : 100;
  return adult ? top : Math.min(top, ADULT_FROM - 1);
}

export const RISE = 4;
export const DRAIN = 14;

export const rise = (pegel: number, chosen: number, adult: boolean) =>
  Math.max(pegel, Math.min(clampPegel(pegel + RISE), ceilingFor(chosen, adult)));

export const drain = (pegel: number) => clampPegel(pegel - DRAIN);

/** Schwarze oder helle Schrift auf einer Fläche – nach WCAG-Leuchtdichte. */
export function inkOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (l + 0.05) > (l + 0.05) / 0.0562 ? PAPER : INK;
}
