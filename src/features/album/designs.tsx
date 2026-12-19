import { useEffect, type CSSProperties } from 'react';
import { formatTime, plural } from '../../lib/format';
import { haptic } from '../../lib/haptics';
import type { AlbumDesign } from '../../store/albums';
import { AlbumPrint, type AlbumSource } from './AlbumImage';
import type { SharedPhoto } from './server';

/**
 * Drei Entwürfe für das Album am Morgen danach. Gemeinsam ist allen der
 * Ablauf: Erst öffnet sich etwas (die Vorfreude), dann kommt das Beste vom
 * Abend, dann alles, sortiert nach Fotograf.
 *
 * - Umschlag: Die Tüte aus dem Fotolabor. Die Klappe geht auf, die Abzüge
 *   rutschen heraus und fächern sich auf.
 * - Dunkelkammer: Rotlicht, Entwicklerschale. Die Bilder tauchen aus dem
 *   Weiß auf; das Best-of liegt als Kontaktbogen auf dem Leuchttisch.
 * - Pinnwand: Die Abzüge fliegen an die Korkwand und bleiben mit Klebeband
 *   hängen; das Best-of ist eine Collage.
 */

export const DESIGN_LABELS: Record<AlbumDesign, string> = {
  umschlag: 'Umschlag',
  dunkelkammer: 'Dunkelkammer',
  pinnwand: 'Pinnwand',
};

/** So lange läuft das Öffnen, bevor das Album von selbst erscheint. */
export const INTRO_MS: Record<AlbumDesign, number> = {
  umschlag: 3100,
  dunkelkammer: 3400,
  pinnwand: 3000,
};

/** Kleine, feste Schräglagen – zufällig wirkend, aber bei jedem Öffnen gleich. */
const TILT = [-4.5, 3, -2, 5, -3.5, 2.5, -5, 3.5, -1.5];
const tilt = (i: number) => TILT[i % TILT.length];
const v = (vars: Record<string, string | number>) => vars as CSSProperties;

interface IntroProps {
  design: AlbumDesign;
  source: AlbumSource;
  photos: readonly SharedPhoto[];
  total: number;
  dateLabel: string;
  onDone: () => void;
}

export function AlbumIntro({ design, source, photos, total, dateLabel, onDone }: IntroProps) {
  useEffect(() => {
    const t = setTimeout(onDone, INTRO_MS[design]);
    return () => clearTimeout(t);
  }, [design, onDone]);

  const skip = () => {
    haptic('tap');
    onDone();
  };

  return (
    <div className={`aintro aintro--${design}`} role="dialog" aria-label="Album wird geöffnet" onClick={skip}>
      {design === 'umschlag' && (
        <div className="tuete tuete--auf">
          <div className="tuete__rueck" />
          <div className="tuete__abzuege">
            {photos.slice(0, 3).map((p, i) => (
              <AlbumPrint
                key={p.id}
                source={source}
                ph={p.id}
                eager
                alt=""
                className="tuete__abzug"
                style={v({ '--i': i, '--r': `${(i - 1) * 9}deg` })}
              />
            ))}
          </div>
          <div className="tuete__front">
            <span className="tuete__marke">PEGEL</span>
            <span className="tuete__label">
              Fotolabor · {total} {plural(total, 'Abzug', 'Abzüge')}
              <br />
              {dateLabel}
            </span>
          </div>
          <div className="tuete__klappe" />
        </div>
      )}

      {design === 'dunkelkammer' && (
        <>
          <div className="schale">
            {photos.slice(0, 3).map((p, i) => (
              <AlbumPrint
                key={p.id}
                source={source}
                ph={p.id}
                eager
                alt=""
                className="schale__abzug"
                style={v({ '--i': i, '--r': `${tilt(i)}deg` })}
              />
            ))}
          </div>
          <p className="aintro__titel">Wird entwickelt …</p>
        </>
      )}

      {design === 'pinnwand' && (
        <div className="kork kork--intro">
          {photos.slice(0, 5).map((p, i) => (
            <AlbumPrint
              key={p.id}
              source={source}
              ph={p.id}
              eager
              alt=""
              className="kork__abzug"
              style={v({ '--i': i, '--r': `${tilt(i) * 1.6}deg`, '--x': `${[7, 58, 33, 9, 60][i]}%`, '--y': `${[4, 7, 27, 50, 46][i]}%` })}
              caption={p.by}
            />
          ))}
          <h2 className="kork__titel">Euer Abend</h2>
        </div>
      )}

      <p className="aintro__skip">Tippen zum Überspringen</p>
    </div>
  );
}

interface BestOfProps {
  design: AlbumDesign;
  source: AlbumSource;
  photos: readonly SharedPhoto[];
  onOpen: (photo: SharedPhoto) => void;
}

export function BestOf({ design, source, photos, onOpen }: BestOfProps) {
  if (!photos.length) return null;
  const open = (p: SharedPhoto) => () => {
    haptic('tap');
    onOpen(p);
  };
  const label = (p: SharedPhoto) => `${p.by}, ${formatTime(p.at)} Uhr – öffnen`;

  if (design === 'dunkelkammer') {
    return (
      <section className="bestof bestof--kontakt" aria-label="Das Beste vom Abend">
        <h2 className="bestof__titel">Kontaktbogen</h2>
        <p className="bestof__unter">Das Beste vom Abend · {photos.length} Bilder</p>
        <div className="filmstreifen">
          {photos.map((p, i) => (
            <button key={p.id} className="filmstreifen__bild pressable" onClick={open(p)} aria-label={label(p)}>
              <AlbumPrint source={source} ph={p.id} kind="f" alt="" className="aprint--nackt" />
              <span className="filmstreifen__nr">{i + 1}A</span>
              <span className="filmstreifen__wer">{p.by}</span>
            </button>
          ))}
        </div>
      </section>
    );
  }

  if (design === 'pinnwand') {
    return (
      <section className="bestof bestof--collage" aria-label="Das Beste vom Abend">
        <div className="kork">
          <h2 className="kork__kopf">Das Beste vom Abend</h2>
          <div className="collage">
            {photos.map((p, i) => (
              <button
                key={p.id}
                className="collage__platz pressable"
                onClick={open(p)}
                aria-label={label(p)}
                style={v({ '--r': `${tilt(i)}deg`, '--i': i })}
              >
                <AlbumPrint
                  source={source}
                  ph={p.id}
                  kind={i < 2 ? 'f' : 't'}
                  alt=""
                  className="aprint--polaroid"
                  caption={<>{p.by} · {formatTime(p.at)}</>}
                />
              </button>
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="bestof bestof--faecher" aria-label="Das Beste vom Abend">
      <h2 className="bestof__titel">Das Beste vom Abend</h2>
      <p className="bestof__unter">{photos.length} Abzüge, ausgesucht aus allen Bildern</p>
      <div className="faecher">
        {photos.map((p, i) => (
          <button
            key={p.id}
            className="faecher__abzug pressable"
            onClick={open(p)}
            aria-label={label(p)}
            style={v({ '--r': `${tilt(i) * 0.6}deg` })}
          >
            <AlbumPrint
              source={source}
              ph={p.id}
              kind="f"
              alt=""
              caption={<>{p.by} · {formatTime(p.at)}</>}
            />
          </button>
        ))}
      </div>
    </section>
  );
}

/** Was man sieht, solange noch nichts entwickelt ist. */
export function LockedArt({ design }: { design: AlbumDesign }) {
  if (design === 'dunkelkammer') {
    return (
      <div className="schale schale--leer" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <span key={i} className="schale__abzug aprint" style={v({ '--i': i, '--r': `${tilt(i)}deg` })}>
            <span className="aprint__bild" />
          </span>
        ))}
      </div>
    );
  }
  if (design === 'pinnwand') {
    return (
      <div className="kork kork--leer" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <span key={i} className="kork__abzug aprint aprint--polaroid" style={v({ '--i': i, '--r': `${tilt(i) * 1.6}deg`, '--x': `${[10, 50, 28][i]}%`, '--y': `${[10, 16, 46][i]}%` })}>
            <span className="aprint__bild">?</span>
          </span>
        ))}
      </div>
    );
  }
  return (
    <div className="tuete tuete--zu" aria-hidden="true">
      <div className="tuete__rueck" />
      <div className="tuete__front">
        <span className="tuete__marke">PEGEL</span>
        <span className="tuete__label">Fotolabor<br />in Arbeit</span>
      </div>
      <div className="tuete__klappe" />
    </div>
  );
}
