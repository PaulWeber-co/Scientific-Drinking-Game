import { useEffect } from 'react';
import { useFilm } from '../../store/film';
import { useAlbums } from '../../store/albums';
import { flushUploads } from './server';

/** Wie oft ein liegengebliebener Upload neu versucht wird, solange die App offen ist. */
const RETRY_MS = 60_000;

/**
 * Hält das gemeinsame Album im Hintergrund aktuell – unabhängig davon, ob
 * gerade eine Lobby offen ist. Ein Bild vom späten Abend soll auch dann
 * ankommen, wenn das Netz erst auf dem Heimweg wieder da ist.
 *
 * Angestoßen wird bei jedem neuen Bild, bei jedem neuen Schlüssel, wenn das
 * Netz zurückkommt und wenn die App wieder nach vorn kommt.
 */
export function AlbumSync() {
  const queued = useFilm((s) => s.photos.filter((p) => p.share?.state === 'queued').length);
  const keys = useAlbums((s) => s.albums.filter((a) => a.key).length);

  // Abgelaufene Alben und solche, deren Schlüssel nie kam, vergessen.
  useEffect(() => {
    useAlbums.getState().prune();
  }, []);

  useEffect(() => {
    if (!queued) return;
    const run = () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      flushUploads().catch(() => {});
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') run();
    };
    run();
    const timer = setInterval(run, RETRY_MS);
    window.addEventListener('online', run);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', run);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [queued, keys]);

  return null;
}
