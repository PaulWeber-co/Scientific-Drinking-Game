import { useMemo, type CSSProperties, type ReactNode } from 'react';
import { plural } from '../../lib/format';
import type { SharedPhoto } from './server';
import { developProgress, opensLabel, remainingLabel, skyAt } from './sky';
import { fallbackTone, toneUrl } from './tone';
import { useTicker } from './useTicker';

/**
 * Über Nacht: Die Abzüge trocknen draußen auf der Leine.
 *
 * Der Himmel zeigt die echte Uhrzeit, und wenn das Album aufgeht, geht auch
 * die Sonne auf. Auf dem Papier liegen nur die 24 Farbflächen jedes Bildes
 * (siehe `tone.ts`): Man ahnt die Stimmung, aber niemand spickt.
 */

const v = (vars: Record<string, string | number>) => vars as CSSProperties;

/** Zeichenfläche der Leinen; alle Maße unten beziehen sich darauf. */
const W = 390;
const H = 372;
/** Durchhang der beiden Leinen: links, Mitte (Zugpunkt), rechts. */
const BACK: [number, number, number] = [18, 70, 22];
const FRONT: [number, number, number] = [138, 208, 144];

const lineY = ([a, c, b]: [number, number, number], x: number) => {
  const t = (x + 10) / (W + 20);
  return (1 - t) ** 2 * a + 2 * t * (1 - t) * c + t ** 2 * b;
};
const linePath = ([a, c, b]: [number, number, number]) => `M-10 ${a}Q${W / 2} ${c} ${W + 10} ${b}`;

/** Mitte und Breite je Abzug – je nachdem, wie viele hängen. */
const FRONT_SPOTS: Record<number, [number, number][]> = {
  1: [[195, 126]],
  2: [[112, 114], [279, 108]],
  3: [[74, 104], [199, 112], [323, 98]],
};
const BACK_SPOTS: Record<number, [number, number][]> = {
  0: [],
  1: [[136, 64]],
  2: [[122, 62], [266, 64]],
  3: [[97, 62], [201, 66], [304, 60]],
};
/** Dauer und Versatz des Schaukelns – ungleich, sonst weht es im Takt. */
const SWAY: [number, number][] = [[6.2, -0.2], [7.1, -2.6], [5.6, -1.2], [5.2, -3], [6.6, -1.4], [6, -0.5]];

const MAX_PRINTS = 6;

/** Gleichmäßig über den Abend verteilt, nicht nur die ersten sechs. */
function spread<T>(list: readonly T[], n: number): T[] {
  if (list.length <= n) return [...list];
  return Array.from({ length: n }, (_, i) => list[Math.round((i * (list.length - 1)) / (n - 1))]);
}

/** Ein Abzug, auf dem erst Farbe und noch kein Bild zu sehen ist. */
export function LatentImage({ photo, progress }: { photo: SharedPhoto; progress: number }) {
  const url = useMemo(() => toneUrl(photo.tone ?? fallbackTone(photo.id)), [photo.tone, photo.id]);
  return (
    <span className="latent" aria-hidden="true">
      <span className="latent__farbe" style={{ backgroundImage: `url(${url})` }} />
      <span className="latent__milch" style={{ opacity: 0.72 - 0.62 * progress }} />
    </span>
  );
}

/** Feste Sterne: oben dicht, zum Horizont hin weniger. */
const STARS = (() => {
  let s = 7;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: 120 }, (_, i) => {
    const y = r() * r();
    return { x: r() * 100, y: y * 100, s: 0.7 + r() * 1.6, o: 0.25 + r() * 0.75 * (1 - y), blink: i % 11 === 0 };
  });
})();

export function NightLine({
  photos,
  opensAt,
  nav,
  children,
}: {
  photos: readonly SharedPhoto[];
  opensAt: number;
  nav: ReactNode;
  children?: ReactNode;
}) {
  const now = useTicker(photos, 20_000);
  const sky = skyAt(now, opensAt);
  const progress = developProgress(Math.min(...photos.map((p) => p.at)), opensAt, now);
  const [day, clock] = opensLabel(opensAt, now);
  const left = remainingLabel(opensAt - now);
  const overnight = /früh/.test(day);

  const prints = useMemo(() => spread(photos, MAX_PRINTS), [photos]);
  const front = prints.slice(0, 3);
  const back = prints.slice(3);
  const hang = (photo: SharedPhoto, [cx, w]: [number, number], curve: [number, number, number], k: number, far: boolean) => (
    <div
      key={photo.id}
      className={`haengt${far ? ' haengt--fern' : ''}`}
      style={v({
        left: `${((cx - w / 2) / W) * 100}%`,
        top: `${((lineY(curve, cx) + 3) / H) * 100}%`,
        width: `${(w / W) * 100}%`,
        '--d': `${SWAY[k][0]}s`,
        '--v': `${SWAY[k][1]}s`,
      })}
    >
      <span className="haengt__klammer" />
      <span className="haengt__papier">
        <LatentImage photo={photo} progress={progress} />
        <span className="haengt__nacht" style={{ opacity: sky.night * (far ? 0.6 : 0.42) }} />
      </span>
    </div>
  );

  return (
    <div
      className={`nachts${sky.brightTop ? ' nachts--obenhell' : ''}${sky.brightBottom ? ' nachts--untenhell' : ''}`}
    >
      <div className="nachts__himmel" aria-hidden="true">
        <i style={{ background: sky.base }} />
        <i style={{ background: sky.over, opacity: sky.mix }} />
        <div className="nachts__sterne" style={{ opacity: sky.night }}>
          {STARS.map((s, i) => (
            <b
              key={i}
              className={s.blink ? 'funkelt' : undefined}
              style={v({ left: `${s.x}%`, top: `${s.y}%`, width: s.s, height: s.s, opacity: s.o, '--v': `${-(i % 7)}s` })}
            />
          ))}
        </div>
        <div
          className="nachts__sonne"
          style={{ opacity: sky.sunGlow, transform: `translate(${-50 + (1 - sky.sun) * 18}%, ${50 - sky.sun * 72}%)` }}
        />
        <div className="nachts__dunst" style={{ opacity: sky.brightBottom ? 0 : 1 }} />
      </div>

      <div className="nachts__inhalt">
        {nav}
        <div className="nachts__leinen" role="img" aria-label={`Abzüge trocknen auf der Leine. ${left}.`}>
          <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
            <path d={linePath(BACK)} opacity="0.55" />
            <path d={linePath(FRONT)} />
          </svg>
          {back.map((p, i) => hang(p, BACK_SPOTS[back.length][i], BACK, i + 3, true))}
          {front.map((p, i) => hang(p, FRONT_SPOTS[front.length][i], FRONT, i, false))}
        </div>
        <div className="nachts__text">
          <h1>
            {day}{' '}
            <br />
            {clock}
          </h1>
          <p>
            {photos.length === 1 ? 'Euer Bild trocknet' : `Eure ${photos.length} ${plural(photos.length, 'Bild', 'Bilder')} trocknen`}{' '}
            {overnight ? 'über Nacht' : 'noch'}. {left}.
          </p>
          {children}
        </div>
      </div>
    </div>
  );
}
