import type { Photo } from './store';

/**
 * Sofortbilder bleiben auf diesem Handy, in IndexedDB. Kein Album auf einem
 * Server, keine Schlüssel, keine Speicherkosten. Wer ein Bild haben will,
 * bekommt es über den Teilen-Dialog.
 */
const open = () =>
  new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open('pegel2', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('fotos', { keyPath: 'id' });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });

async function run<T>(mode: IDBTransactionMode, job: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  try {
    const db = await open();
    return await new Promise<T>((ok, no) => {
      const r = job(db.transaction('fotos', mode).objectStore('fotos'));
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    });
  } catch {
    // Privatmodus oder eingebettet ohne Speicher: Die Bilder leben dann nur
    // bis zum Schließen. Kein Grund, das Spiel anzuhalten.
    return null;
  }
}

export const savePhoto = (p: Photo) => run('readwrite', (s) => s.put(p));
export const loadPhotos = async (): Promise<Photo[]> => (await run('readonly', (s) => s.getAll() as IDBRequest<Photo[]>)) ?? [];
export const clearPhotos = () => run('readwrite', (s) => s.clear());
