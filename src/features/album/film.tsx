import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { formatTime, plural } from '../../lib/format';
import { haptic } from '../../lib/haptics';
import { AlbumPrint, type AlbumSource } from './AlbumImage';
import type { SharedPhoto } from './server';

/**
 * Das Album als Film.
 *
 * Die Einwegkamera belichtet einen Film, und ein Film will entwickelt
 * werden. Deshalb erzählt das Album genau das:
 *
 * 1. Labor – solange noch nichts entwickelt ist, liegt die Filmdose im
 *    Entwicklerbad unter Rotlicht, die Laboruhr zählt herunter.
 * 2. Abrollen – am Morgen fällt die Dose ins Bild, der Film rollt sich ab.
 *    Erst sind es Negative im roten Licht; dann geht das Licht an, der
 *    Streifen liegt auf dem Leuchttisch und die Bilder kippen ins Positiv.
 * 3. Leuchttisch – das Beste vom Abend als Streifen mit einer Vergrößerung,
 *    darunter alle Bilder als Kontaktbögen, einer je Person.
 */

const v = (vars: Record<string, string | number>) => vars as CSSProperties;

/** So lange läuft das Abrollen, bevor das Album von selbst erscheint. */
export const REVEAL_MS = 5600;

/** So viele Bilder rollen beim Öffnen vorbei. */
const REVEAL_FRAMES = 9;

/* ------------------------------------------------------------------------ */
/* Die Filmdose                                                             */
/* ------------------------------------------------------------------------ */

/**
 * Eine liegende Kleinbild-Patrone: Spulenknopf links, Filzlippe unten – dort
 * kommt der Film heraus. `spinning` lässt die Rillen laufen, als drehte sie
 * sich beim Abrollen.
 */
export function Canister({
  count,
  spinning = false,
  className = '',
}: {
  count?: number;
  spinning?: boolean;
  className?: string;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const ref = (name: string) => `${name}-${uid}`;
  const url = (name: string) => `url(#${ref(name)})`;
  return (
    <svg
      className={`dose${spinning ? ' dose--dreht' : ''} ${className}`}
      viewBox="0 0 300 124"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={ref('metall')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#77736e" />
          <stop offset="0.16" stopColor="#f6f3ee" />
          <stop offset="0.4" stopColor="#bcb7b0" />
          <stop offset="0.72" stopColor="#5f5b56" />
          <stop offset="1" stopColor="#252321" />
        </linearGradient>
        <linearGradient id={ref('rund')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#000" stopOpacity="0.4" />
          <stop offset="0.14" stopColor="#fff" stopOpacity="0.42" />
          <stop offset="0.3" stopColor="#fff" stopOpacity="0.06" />
          <stop offset="0.68" stopColor="#000" stopOpacity="0.1" />
          <stop offset="1" stopColor="#000" stopOpacity="0.6" />
        </linearGradient>
        <pattern id={ref('rillen')} width="10" height="7" patternUnits="userSpaceOnUse">
          <rect width="10" height="1.4" fill="#fff" opacity="0.09" />
        </pattern>
        <clipPath id={ref('koerper')}>
          <rect x="32" y="14" width="236" height="92" rx="3" />
        </clipPath>
      </defs>

      {/* Spulenknopf mit Riffeln */}
      <rect x="2" y="42" width="18" height="40" rx="3" fill={url('metall')} />
      <path d="M7 45v34M11 45v34M15 45v34" stroke="#000" strokeOpacity="0.28" strokeWidth="1.3" />
      {/* Kappen */}
      <rect x="14" y="7" width="22" height="110" rx="6" fill={url('metall')} />
      <rect x="264" y="7" width="22" height="110" rx="6" fill={url('metall')} />

      <g clipPath={url('koerper')}>
        <rect x="32" y="14" width="236" height="92" fill="#17110c" />
        <rect x="32" y="14" width="170" height="92" fill="#ff8a1e" />
        <rect x="202" y="14" width="3.5" height="92" fill="#f2ece2" />
        <rect x="209" y="14" width="1.6" height="92" fill="#f2ece2" opacity="0.7" />
        <text className="dose__klein" x="46" y="37" fill="#17110a">PARTYFILM · 400</text>
        <text className="dose__marke" x="43" y="90" fill="#17110a">PEGEL</text>
        {count !== undefined && (
          <>
            <text className="dose__zahl" x="238" y="74" textAnchor="middle" fill="#ff8a1e">
              {count}
            </text>
            <text className="dose__klein" x="238" y="93" textAnchor="middle" fill="#f2ece2">
              {plural(count, 'BILD', 'BILDER')}
            </text>
          </>
        )}
        <g className="dose__dreh">
          <rect x="32" y="0" width="236" height="140" fill={url('rillen')} />
        </g>
        <rect x="32" y="14" width="236" height="92" fill={url('rund')} />
      </g>

      {/* Filzlippe – hier kommt der Film heraus */}
      <rect x="64" y="101" width="172" height="13" rx="3.5" fill="#0b0807" />
      <rect x="66" y="102" width="168" height="3" rx="1.5" fill="#4a3127" opacity="0.85" />
    </svg>
  );
}

/* ------------------------------------------------------------------------ */
/* Im Labor: noch nichts entwickelt                                         */
/* ------------------------------------------------------------------------ */

/** Sekunden-Takt, nur solange die Laboruhr zu sehen ist. */
function useClock(): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

const pad = (n: number) => String(n).padStart(2, '0');

function remaining(ms: number): { text: string; spoken: string } {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const spoken =
    h > 0 ? `noch ${h} ${plural(h, 'Stunde', 'Stunden')} ${m} ${plural(m, 'Minute', 'Minuten')}` : `noch ${m} ${plural(m, 'Minute', 'Minuten')}`;
  return { text: `${pad(h)}:${pad(m)}:${pad(sec)}`, spoken };
}

/** Blasen im Entwickler: Position, Größe, Dauer, Versatz. */
const BUBBLES: [number, number, number, number][] = [
  [24, 7, 3.4, 0],
  [31, 5, 2.8, 1.1],
  [39, 10, 3.9, 2.2],
  [47, 6, 3.1, 0.6],
  [55, 4, 2.6, 1.7],
  [62, 9, 3.6, 2.9],
  [70, 5, 3.0, 0.3],
  [77, 7, 3.3, 1.9],
  [35, 4, 2.9, 3.3],
  [58, 6, 2.7, 2.5],
];

/**
 * Was man sieht, solange der Film im Labor ist: Rotlicht, die Dose im
 * Entwicklerbad, aufsteigende Blasen und die Laboruhr bis zum Aufgehen.
 */
export function DarkroomLab({ total, developAt }: { total: number; developAt: number }) {
  const now = useClock();
  const left = remaining(developAt - now);
  return (
    <div className="labor" role="img" aria-label={`Der Film liegt im Labor, ${left.spoken} bis zur Entwicklung`}>
      <div className="labor__licht" />
      <div className="labor__lampe">
        <span className="labor__kabel" />
        <span className="labor__gehaeuse" />
        <span className="labor__glas" />
      </div>

      <div className="labor__bad">
        <div className="labor__dose">
          <Canister count={total} />
        </div>
        <div className="labor__fluessig">
          <svg className="labor__welle" viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 6 Q12.5 0 25 6 T50 6 T75 6 T100 6 T125 6 T150 6 T175 6 T200 6 V12 H0 Z" />
          </svg>
        </div>
        {BUBBLES.map(([x, size, dur, delay], i) => (
          <span
            key={i}
            className="labor__blase"
            style={v({ '--x': `${x}%`, '--s': `${size}px`, '--d': `${dur}s`, '--t': `${delay}s` })}
          />
        ))}
        <span className="labor__spiegel" />
      </div>

      <div className="labor__uhr" aria-hidden="true">
        <span className="labor__uhrtitel">Entwicklung</span>
        <span className="labor__ziffern">{left.text}</span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------ */
/* Abrollen: das Album geht auf                                             */
/* ------------------------------------------------------------------------ */

/**
 * Lädt die Vorschaubilder fürs Abrollen vorab. Startet der Film, bevor die
 * Bilder da sind, rollen leere Felder vorbei – das Wichtigste fehlte. Nach
 * spätestens 2,5 Sekunden geht es trotzdem los.
 */
function usePreloaded(source: AlbumSource, ids: readonly string[]): { urls: Record<string, string>; ready: boolean } {
  const [state, setState] = useState<{ urls: Record<string, string>; ready: boolean }>({ urls: {}, ready: false });
  const key = ids.join(',');
  useEffect(() => {
    let alive = true;
    const owned: string[] = [];
    const urls: Record<string, string> = {};
    const done = () => alive && setState({ urls: { ...urls }, ready: true });
    const timer = setTimeout(done, 2500);
    Promise.allSettled(
      key.split(',').filter(Boolean).map(async (ph) => {
        const blob = await source.thumb(ph);
        if (!alive) return;
        const url = URL.createObjectURL(blob);
        owned.push(url);
        urls[ph] = url;
      }),
    ).then(() => {
      clearTimeout(timer);
      done();
    });
    return () => {
      alive = false;
      clearTimeout(timer);
      owned.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [source, key]);
  return state;
}

interface RevealProps {
  source: AlbumSource;
  /** Bilder fürs Abrollen, chronologisch wie auf dem Film. */
  photos: readonly SharedPhoto[];
  total: number;
  people: number;
  dateLabel: string;
  onDone: () => void;
}

export function FilmReveal({ source, photos, total, people, dateLabel, onDone }: RevealProps) {
  const frames = photos.slice(0, REVEAL_FRAMES);
  const { urls, ready } = usePreloaded(source, frames.map((p) => p.id));
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    if (!ready) return;
    const timers = [
      setTimeout(() => haptic('tap'), 520),
      setTimeout(() => haptic('select'), 3200),
      setTimeout(() => doneRef.current(), REVEAL_MS),
    ];
    return () => timers.forEach(clearTimeout);
  }, [ready]);

  const skip = () => {
    haptic('tap');
    onDone();
  };

  // Auf dem Streifen liegt das erste Bild ganz unten – es kam zuerst heraus.
  const strip = [...frames].reverse();
  return (
    <div
      className={`fintro${ready ? ' is-ready' : ''}`}
      role="dialog"
      aria-label="Euer Film wird abgerollt"
      onClick={skip}
    >
      <div className="fintro__tisch" />
      <p className="fintro__kopf">
        <span>Entwickelt</span> · {dateLabel}
      </p>

      <div className="fintro__rolle">
        <div className="fintro__fenster">
          <div className="fstreifen fintro__streifen">
            {strip.map((p, k) => {
              const n = frames.length - k;
              return (
                <div key={p.id} className="fbild" style={v({ '--k': k })}>
                  <span className="fbild__bild">{urls[p.id] && <img src={urls[p.id]} alt="" draggable={false} />}</span>
                  <span className="fbild__nr">{n}</span>
                  <span className="fbild__rand">PEGEL 400</span>
                </div>
              );
            })}
            <div className="fstreifen__lasche" />
          </div>
        </div>
        <Canister count={total} spinning className="fintro__dose" />
      </div>

      <div className="fintro__rot" />
      <div className="fintro__blitz" />

      <div className="fintro__text">
        <p className="fintro__gross">Euer Abend</p>
        <p className="fintro__klein">
          {total} {plural(total, 'Bild', 'Bilder')} · {people} {plural(people, 'Person', 'Leute')}
        </p>
      </div>

      {!ready && <p className="fintro__warten" role="status">Film wird geholt …</p>}
      <p className="fintro__skip">Tippen zum Überspringen</p>
    </div>
  );
}

/* ------------------------------------------------------------------------ */
/* Leuchttisch: das Beste vom Abend                                         */
/* ------------------------------------------------------------------------ */

/** Ein Kreis wie mit dem roten Fettstift auf den Kontaktbogen gemalt. */
export function GreaseCircle({ className = '' }: { className?: string }) {
  return (
    <svg className={`fettstift ${className}`} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path d="M52 4C77 3 96 22 95 50 94 77 74 96 49 96 23 96 4 76 5 49 6 24 25 6 54 5 63 5 71 8 77 12" />
    </svg>
  );
}

interface LightTableProps {
  source: AlbumSource;
  photos: readonly SharedPhoto[];
  total: number;
  onOpen: (photo: SharedPhoto) => void;
  onReplay?: () => void;
}

/**
 * Das Beste vom Abend: eine große Vergrößerung, darunter der Streifen auf
 * dem Leuchttisch. Antippen im Streifen legt das Bild unter die Lupe,
 * Antippen der Vergrößerung öffnet es.
 */
export function LightTable({ source, photos, total, onOpen, onReplay }: LightTableProps) {
  const [currentId, setCurrentId] = useState(photos[0]?.id ?? null);
  const current = photos.find((p) => p.id === currentId) ?? photos[0];
  if (!current) return null;
  const index = photos.indexOf(current);
  return (
    <section className="leucht" aria-label="Das Beste vom Abend">
      <h2 className="leucht__titel">Das Beste vom Abend</h2>
      <div className="leucht__kopf">
        <p className="leucht__unter">
          {photos.length} von {total}, rot angestrichen
        </p>
        {onReplay && (
          <button className="btn btn--plain leucht__nochmal" onClick={onReplay}>
            Nochmal abrollen
          </button>
        )}
      </div>

      <button
        className="vergroesserung pressable"
        onClick={() => {
          haptic('tap');
          onOpen(current);
        }}
        aria-label={`${current.by}, ${formatTime(current.at)} Uhr – groß öffnen`}
      >
        <AlbumPrint
          key={current.id}
          source={source}
          ph={current.id}
          kind="f"
          eager
          alt=""
          caption={
            <>
              {current.by} · {formatTime(current.at)}
            </>
          }
        />
      </button>

      <div className="kstreifen" role="listbox" aria-label="Streifen mit dem Besten vom Abend">
        {photos.map((p, i) => (
          <button
            key={p.id}
            role="option"
            aria-selected={i === index}
            aria-label={`Bild ${i + 1}: ${p.by}, ${formatTime(p.at)} Uhr`}
            className={`kstreifen__feld pressable${i === index ? ' is-on' : ''}`}
            onClick={() => {
              haptic('select');
              setCurrentId(p.id);
            }}
          >
            <AlbumPrint source={source} ph={p.id} alt="" className="aprint--nackt" />
            <span className="kstreifen__nr">{i + 1}A</span>
            {i === index && <GreaseCircle />}
          </button>
        ))}
      </div>
    </section>
  );
}
