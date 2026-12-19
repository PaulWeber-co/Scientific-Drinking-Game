import { describe, expect, it } from 'vitest';
import { crc32, makeZip } from './zip';

/** jsdom kennt `Blob.arrayBuffer` nicht – der FileReader geht. */
function bytesOf(blob: Blob): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(new Uint8Array(r.result as ArrayBuffer));
    r.onerror = () => reject(r.error);
    r.readAsArrayBuffer(blob);
  });
}

describe('ZIP zum Speichern mehrerer Bilder', () => {
  it('rechnet die Prüfsumme wie jedes andere Programm', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array(0))).toBe(0);
  });

  it('legt jede Datei unverändert und auffindbar ab', async () => {
    const a = new Uint8Array([1, 2, 3, 4, 5]);
    const b = new Uint8Array(3000).map((_, i) => i % 251);
    const zip = await bytesOf(makeZip([
      { name: 'pegel-1.jpg', data: a, at: new Date(2026, 11, 19, 23, 41, 10).getTime() },
      { name: 'pegel-ä.jpg', data: b },
    ]));
    const view = new DataView(zip.buffer);

    // Ende des Verzeichnisses: zwei Einträge, Verzeichnis direkt hinter den Daten.
    const end = zip.length - 22;
    expect(view.getUint32(end, true)).toBe(0x06054b50);
    expect(view.getUint16(end + 10, true)).toBe(2);
    const dirAt = view.getUint32(end + 16, true);
    expect(view.getUint32(dirAt, true)).toBe(0x02014b50);

    // Erste Datei: Kopf, Name, Inhalt, Prüfsumme.
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    const nameLen = view.getUint16(26, true);
    expect(new TextDecoder().decode(zip.subarray(30, 30 + nameLen))).toBe('pegel-1.jpg');
    expect([...zip.subarray(30 + nameLen, 30 + nameLen + 5)]).toEqual([1, 2, 3, 4, 5]);
    expect(view.getUint32(14, true)).toBe(crc32(a));
    // Datum im DOS-Format: 19.12.2026, 23:41:10
    expect(view.getUint16(12, true)).toBe(((2026 - 1980) << 9) | (12 << 5) | 19);
    expect(view.getUint16(10, true)).toBe((23 << 11) | (41 << 5) | 5);

    // Zweite Datei: Umlaut im Namen als UTF-8 gekennzeichnet.
    const second = 30 + nameLen + 5;
    expect(view.getUint32(second, true)).toBe(0x04034b50);
    expect(view.getUint16(second + 6, true) & 0x0800).toBe(0x0800);
    const n2 = view.getUint16(second + 26, true);
    expect(new TextDecoder().decode(zip.subarray(second + 30, second + 30 + n2))).toBe('pegel-ä.jpg');
    expect(view.getUint32(second + 18, true)).toBe(3000);
  });
});
