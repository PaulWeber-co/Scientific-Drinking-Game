import { Directory, Filesystem } from '@capacitor/filesystem';
import { isNativeApp } from './platform';
import { makeZip } from './zip';

/**
 * Gibt eine Datei an das Teilen-Menü des Systems – oder, ohne eines
 * (Desktop-Browser), als Download.
 *
 * Nativ über das Share-Plugin statt `navigator.share`: Im WebView verlangt
 * `navigator.share` einen frischen Fingertipp, und bis Rahmen oder Karte
 * gerechnet sind, ist der verfallen. Der Fehler wurde verschluckt, auf dem
 * Gerät tat „Teilen" einfach nichts. Die Datei geht dafür einmal in den
 * Cache – das System räumt ihn selbst.
 */
export async function shareFile(blob: Blob, name: string, title?: string): Promise<void> {
  if (isNativeApp()) {
    // Erst hier geladen: der Web-Build braucht das Plugin nicht.
    const { Share } = await import('@capacitor/share');
    const { uri } = await Filesystem.writeFile({
      path: name,
      directory: Directory.Cache,
      data: await toBase64(blob),
    });
    // Abbrechen im Menü meldet das Plugin als Fehler – das ist keiner.
    await Share.share({ files: [uri], title }).catch(() => {});
    return;
  }
  const file = new File([blob], name, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title }).catch(() => {});
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  // Sofortiges Freigeben bricht den Download in manchen Browsern ab.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export interface NamedFile {
  blob: Blob;
  name: string;
  at?: number;
}

/**
 * Mehrere Dateien auf einmal – fürs Speichern aus dem gemeinsamen Album.
 *
 * Nativ und auf dem Telefon geht alles in EIN Teilen-Menü; dort steht dann
 * „N Bilder sichern". Ein Desktop-Browser bekommt ein ZIP: mehrere
 * Downloads hintereinander blockiert er nach dem ersten.
 *
 * Im Browser braucht `navigator.share` einen frischen Fingertipp. Wer die
 * Dateien erst vorbereiten muss, ruft das hier deshalb aus einem zweiten
 * Tipp auf (siehe das Album) – sonst landet man still beim ZIP.
 */
export async function shareFiles(files: readonly NamedFile[], title: string, zipName: string): Promise<'shared' | 'downloaded'> {
  if (files.length === 1) {
    await shareFile(files[0].blob, files[0].name, title);
    return 'shared';
  }
  if (isNativeApp()) {
    const { Share } = await import('@capacitor/share');
    const uris: string[] = [];
    for (const f of files) {
      const { uri } = await Filesystem.writeFile({
        path: f.name,
        directory: Directory.Cache,
        data: await toBase64(f.blob),
      });
      uris.push(uri);
    }
    await Share.share({ files: uris, title }).catch(() => {});
    return 'shared';
  }
  const list = files.map((f) => new File([f.blob], f.name, { type: f.blob.type }));
  if (navigator.canShare?.({ files: list })) {
    try {
      await navigator.share({ files: list, title });
      return 'shared';
    } catch (e) {
      // Abgebrochen ist abgebrochen – nur ein verweigerter Aufruf fällt aufs ZIP.
      if (!(e instanceof DOMException) || e.name !== 'NotAllowedError') return 'shared';
    }
  }
  const zip = makeZip(
    await Promise.all(files.map(async (f) => ({ name: f.name, at: f.at, data: new Uint8Array(await f.blob.arrayBuffer()) }))),
  );
  download(zip, zipName);
  return 'downloaded';
}

function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Nativ nimmt das Filesystem-Plugin nur Base64 an. */
export function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
