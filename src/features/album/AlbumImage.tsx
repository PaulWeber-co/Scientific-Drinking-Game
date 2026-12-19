import { useEffect, useRef, useState, type ReactNode } from 'react';

/** Woher die Bilder eines Albums kommen – die Datenbank oder das Beispiel. */
export interface AlbumSource {
  id: string;
  thumb: (ph: string) => Promise<Blob>;
  full: (ph: string) => Promise<Blob>;
}

type Status = 'idle' | 'loading' | 'ready' | 'error';

/**
 * Lädt ein Bild als Objekt-Adresse und gibt sie beim Abräumen wieder frei.
 * `load` darf `null` sein: dann wird (noch) nichts geladen.
 */
export function useAlbumImage(load: (() => Promise<Blob>) | null, key: string): {
  url: string | null;
  status: Status;
  reload: () => void;
} {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ key: string; url: string | null; status: Status } | null>(null);
  const tag = `${key}#${attempt}`;
  const loadRef = useRef(load);
  loadRef.current = load;
  const enabled = !!load;

  useEffect(() => {
    const fn = loadRef.current;
    if (!enabled || !fn) return;
    let alive = true;
    let owned: string | null = null;
    fn()
      .then((blob) => {
        if (!alive) return;
        owned = URL.createObjectURL(blob);
        setResult({ key: tag, url: owned, status: 'ready' });
      })
      .catch(() => {
        if (alive) setResult({ key: tag, url: null, status: 'error' });
      });
    return () => {
      alive = false;
      if (owned) URL.revokeObjectURL(owned);
    };
  }, [enabled, tag]);

  const current = result?.key === tag ? result : { url: null, status: (enabled ? 'loading' : 'idle') as Status };
  return { ...current, reload: () => setAttempt((n) => n + 1) };
}

/** Wird das Element gleich sichtbar? Ohne IntersectionObserver (Tests): sofort ja. */
export function useNearView<T extends Element>(): [React.RefObject<T | null>, boolean] {
  const ref = useRef<T | null>(null);
  const [near, setNear] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    const el = ref.current;
    if (near || !el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true);
          io.disconnect();
        }
      },
      { rootMargin: '400px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [near]);
  return [ref, near];
}

/**
 * Ein Abzug aus dem Album: Papier außen, Bild innen, unten Platz für eine
 * Beschriftung. Lädt erst, wenn er in die Nähe des Bildschirms kommt.
 */
export function AlbumPrint({
  source,
  ph,
  kind = 't',
  className = '',
  alt,
  caption,
  eager = false,
  style,
}: {
  source: AlbumSource;
  ph: string;
  kind?: 't' | 'f';
  className?: string;
  alt: string;
  caption?: ReactNode;
  eager?: boolean;
  style?: React.CSSProperties;
}) {
  const [ref, near] = useNearView<HTMLElement>();
  const image = useAlbumImage(
    eager || near ? () => (kind === 't' ? source.thumb(ph) : source.full(ph)) : null,
    `${source.id}/${kind}/${ph}`,
  );
  return (
    <figure ref={ref} className={`aprint ${className}`} style={style} data-status={image.status}>
      <span className="aprint__bild">
        {image.url ? (
          <img src={image.url} alt={alt} draggable={false} />
        ) : image.status === 'error' ? (
          <button type="button" className="aprint__retry" onClick={image.reload}>
            Erneut laden
          </button>
        ) : (
          <span className="aprint__wait" role="status" aria-label="Bild wird geladen" />
        )}
      </span>
      {caption && <figcaption className="aprint__text">{caption}</figcaption>}
    </figure>
  );
}
