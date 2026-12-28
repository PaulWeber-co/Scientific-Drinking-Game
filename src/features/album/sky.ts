/**
 * Der Himmel über der Leine zeigt die echte Uhrzeit.
 *
 * Vier Stimmungen, zwischen denen weich übergeblendet wird. Geht das Album
 * am Morgen auf, richtet sich der Sonnenaufgang danach: Um neun ist es hell,
 * im Dezember wie im Juni – die Sonne ist hier die Uhr, nicht das Wetter.
 */

type Mood = 'nacht' | 'morgen' | 'tag' | 'abend';

/** Von oben nach unten: Farbe und Höhe in Prozent. */
const GRADIENTS: Record<Mood, [string, number][]> = {
  abend: [['#141a3c', 0], ['#2a2450', 52], ['#4b2f55', 100]],
  nacht: [['#060817', 0], ['#0d1230', 60], ['#1a1d42', 100]],
  morgen: [['#1a2658', 0], ['#5a4a86', 42], ['#d97a72', 74], ['#f7b172', 100]],
  tag: [['#4f96dc', 0], ['#9cc8ec', 46], ['#ffe3b4', 82], ['#ffd59a', 100]],
};

const css = (mood: Mood) => `linear-gradient(180deg, ${GRADIENTS[mood].map(([c, p]) => `${c} ${p}%`).join(', ')})`;

export interface Sky {
  /** Untere Schicht, voll deckend. */
  base: string;
  /** Obere Schicht mit ihrer Deckkraft. */
  over: string;
  mix: number;
  /** 0 bis 1: wie sehr Nacht ist – für Sterne und abgedunkeltes Papier. */
  night: number;
  /** 0 bis 1: wie hoch die Sonne steht. */
  sun: number;
  sunGlow: number;
  /** Ist es oben beziehungsweise unten so hell, dass dunkle Schrift nötig ist? */
  brightTop: boolean;
  brightBottom: boolean;
}

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** Relative Helligkeit nach WCAG. */
function luminance(a: string, b: string, t: number): number {
  const [pa, pb] = [rgb(a), rgb(b)];
  const [r, g, bl] = pa.map((v, i) => {
    const c = (v + (pb[i] - v) * t) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
}
/** Ab hier liest sich Dunkelblau besser als Weiß. */
const BRIGHT = 0.19;

function colorAt(mood: Mood, pos: number): string {
  const stops = GRADIENTS[mood];
  // Der nächstgelegene Farbpunkt reicht, um hell und dunkel zu trennen.
  return stops.reduce((best, s) => (Math.abs(s[1] - pos) < Math.abs(best[1] - pos) ? s : best))[0];
}

export function skyAt(now: number, opensAt: number): Sky {
  const d = new Date(now);
  const hour = d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
  const o = new Date(opensAt);
  const opens = o.getHours() + o.getMinutes() / 60;
  const sunrise = opens >= 6 && opens <= 11 ? opens : 8;

  const keys: [number, Mood][] = [
    [22 - 24, 'nacht'],
    [sunrise - 4, 'nacht'],
    [sunrise - 1.5, 'morgen'],
    [sunrise, 'tag'],
    [17, 'tag'],
    [19.5, 'abend'],
    [22, 'nacht'],
    [24 + sunrise - 4, 'nacht'],
  ];
  let i = 0;
  while (i < keys.length - 2 && hour >= keys[i + 1][0]) i++;
  const [h0, from] = keys[i];
  const [h1, to] = keys[i + 1];
  const mix = smooth(h0, h1, hour);
  const share = (m: Mood) => (from === m ? 1 - mix : 0) + (to === m ? mix : 0);

  return {
    base: css(from),
    over: css(to),
    mix,
    night: share('nacht'),
    sun: smooth(sunrise - 2.4, sunrise + 0.4, hour),
    sunGlow: smooth(sunrise - 2.4, sunrise - 1.2, hour) * (1 - smooth(sunrise + 3, sunrise + 6, hour)),
    brightTop: luminance(colorAt(from, 8), colorAt(to, 8), mix) > BRIGHT,
    brightBottom: luminance(colorAt(from, 78), colorAt(to, 78), mix) > BRIGHT,
  };
}

const HOURS = ['Mitternacht', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf'];

/** „Morgen früh / um neun" – in zwei Zeilen, so wie man es sagt. */
export function opensLabel(opensAt: number, now: number): [string, string] {
  const o = new Date(opensAt);
  const midnight = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((midnight(o) - midnight(new Date(now))) / 86_400_000);
  const h = o.getHours();
  const part = h >= 4 && h < 11 ? ' früh' : h >= 17 ? ' Abend' : '';
  const day = days <= 0 ? 'Heute' : days === 1 ? 'Morgen' : `Am ${o.toLocaleDateString('de-DE', { weekday: 'long' })}`;
  const m = o.getMinutes();
  const clock = m ? `um ${h}:${String(m).padStart(2, '0')}` : `um ${h === 0 ? HOURS[0] : HOURS[h > 12 ? h - 12 : h]}`;
  return [day + part, clock];
}

/** „Noch 6:03 Stunden" – und in der letzten Stunde Minuten. */
export function remainingLabel(ms: number): string {
  const min = Math.max(1, Math.ceil(ms / 60_000));
  if (min < 60) return `Noch ${min} ${min === 1 ? 'Minute' : 'Minuten'}`;
  return `Noch ${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')} Stunden`;
}

/** Wie weit die Entwicklung ist, vom ersten Bild bis zum Aufgehen. */
export function developProgress(firstAt: number, opensAt: number, now: number): number {
  return opensAt <= firstAt ? 1 : clamp((now - firstAt) / (opensAt - firstAt));
}
