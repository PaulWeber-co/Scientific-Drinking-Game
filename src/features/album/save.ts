import { regrain } from '../camera/develop';
import { makePrint } from '../camera/print';
import type { NamedFile } from '../../lib/shareFile';

/**
 * Macht aus Album-Bildern Abzüge zum Speichern: Korn wieder drauf, Papier
 * drumherum – wie beim Teilen aus dem eigenen Album. Der Dateiname sagt,
 * von wem und wann, damit in der Galerie nicht 27 Mal „pegel.jpg" steht.
 */
export async function preparePrints(
  photos: readonly { id: string; at: number; by: string }[],
  load: (id: string) => Promise<Blob>,
  onProgress?: (done: number) => void,
): Promise<NamedFile[]> {
  const out: NamedFile[] = [];
  const used = new Set<string>();
  for (const p of photos) {
    const raw = await load(p.id);
    const print = await makePrint(await regrain(raw));
    let name = fileName(p.by, p.at);
    for (let n = 2; used.has(name); n++) name = fileName(p.by, p.at, n);
    used.add(name);
    out.push({ blob: print, name, at: p.at });
    onProgress?.(out.length);
  }
  return out;
}

export function fileName(by: string, at: number, n?: number): string {
  const d = new Date(at);
  const zz = (x: number) => String(x).padStart(2, '0');
  const who = by
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase() || 'foto';
  return `pegel-${d.getFullYear()}${zz(d.getMonth() + 1)}${zz(d.getDate())}-${zz(d.getHours())}${zz(d.getMinutes())}-${who}${n ? `-${n}` : ''}.jpg`;
}
