/**
 * Die Farbprobe eines Bildes: 4 × 6 Farbflächen, sonst nichts.
 *
 * Solange der Film entwickelt, hängen die Abzüge schon auf der Leine – aber
 * niemand soll erkennen, was drauf ist. Dafür das Vorschaubild zu laden und
 * unscharf zu zeichnen wäre geschummelt: Es läge dann längst auf dem Gerät.
 * Stattdessen reisen diese 24 Farben verschlüsselt im Verzeichnis mit.
 * Mehr als die Stimmung des Bildes steckt darin nicht, auch nicht für
 * jemanden, der nachsieht. Das sind 96 Zeichen je Bild statt 20 KB.
 */

export const TONE_COLS = 4;
export const TONE_ROWS = 6;
const BYTES = TONE_COLS * TONE_ROWS * 3;
const TONE_RE = /^[A-Za-z0-9+/]{96}$/;

/** Gibt es zu einem Bild keine Probe (ältere App), bekommt es diese Bar-Farben. */
const WARM = [
  [58, 30, 22],
  [120, 58, 30],
  [176, 92, 40],
  [92, 40, 46],
  [48, 34, 58],
  [204, 134, 66],
];

const encode = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));

/** Mittelt ein RGBA-Bild auf 4 × 6 Flächen. */
export function toneOf(data: Uint8ClampedArray, width: number, height: number): string {
  const out = new Uint8Array(BYTES);
  for (let row = 0; row < TONE_ROWS; row++) {
    const y0 = Math.floor((row * height) / TONE_ROWS);
    const y1 = Math.max(y0 + 1, Math.floor(((row + 1) * height) / TONE_ROWS));
    for (let col = 0; col < TONE_COLS; col++) {
      const x0 = Math.floor((col * width) / TONE_COLS);
      const x1 = Math.max(x0 + 1, Math.floor(((col + 1) * width) / TONE_COLS));
      const sum = [0, 0, 0];
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * width + x) * 4;
          sum[0] += data[i];
          sum[1] += data[i + 1];
          sum[2] += data[i + 2];
        }
      }
      const n = (y1 - y0) * (x1 - x0);
      const o = (row * TONE_COLS + col) * 3;
      for (let c = 0; c < 3; c++) out[o + c] = Math.round(sum[c] / n);
    }
  }
  return encode(out);
}

/** Nimmt nur, was nach einer Farbprobe aussieht – der Wert kommt von einem anderen Gerät. */
export function cleanTone(value: unknown): string | undefined {
  return typeof value === 'string' && TONE_RE.test(value) ? value : undefined;
}

/** Immer dieselben Farben für dasselbe Bild. */
export function fallbackTone(id: string): string {
  let h = 7;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const out = new Uint8Array(BYTES);
  for (let i = 0; i < TONE_COLS * TONE_ROWS; i++) {
    h = (Math.imul(h, 1103515245) + 12345) >>> 0;
    out.set(WARM[(h >>> 16) % WARM.length], i * 3);
  }
  return encode(out);
}

/**
 * Die Probe als winziges BMP. Das Format ist ein Kopf und die Pixel – damit
 * braucht es kein Canvas, und das Bild steht beim ersten Zeichnen schon da.
 */
export function toneUrl(tone: string): string {
  const rgb = atob(tone);
  const bmp = new Uint8Array(54 + BYTES);
  const view = new DataView(bmp.buffer);
  bmp.set([0x42, 0x4d]);
  view.setUint32(2, bmp.length, true);
  view.setUint32(10, 54, true);
  view.setUint32(14, 40, true);
  view.setInt32(18, TONE_COLS, true);
  view.setInt32(22, TONE_ROWS, true);
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true);
  view.setUint32(34, BYTES, true);
  // BMP zählt von unten und schreibt Blau zuerst. Vier Pixel sind zwölf
  // Byte, die Zeilen brauchen also keine Füllbytes.
  for (let row = 0; row < TONE_ROWS; row++) {
    for (let col = 0; col < TONE_COLS; col++) {
      const from = (row * TONE_COLS + col) * 3;
      const to = 54 + ((TONE_ROWS - 1 - row) * TONE_COLS + col) * 3;
      for (let c = 0; c < 3; c++) bmp[to + c] = rgb.charCodeAt(from + 2 - c);
    }
  }
  return `data:image/bmp;base64,${encode(bmp)}`;
}
