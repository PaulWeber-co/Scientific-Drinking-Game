import { describe, expect, it } from 'vitest';
import { cleanTone, fallbackTone, toneOf, toneUrl } from './tone';

describe('Farbprobe', () => {
  it('mittelt ein Bild auf 24 Flächen, oben links zuerst', () => {
    const w = 40;
    const h = 60;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) data.set(x < 10 && y < 10 ? [255, 0, 0, 255] : [0, 0, 255, 255], (y * w + x) * 4);
    const bytes = atob(toneOf(data, w, h));
    expect(bytes).toHaveLength(72);
    expect([0, 1, 2].map((i) => bytes.charCodeAt(i))).toEqual([255, 0, 0]);
    expect([3, 4, 5].map((i) => bytes.charCodeAt(i))).toEqual([0, 0, 255]);
  });

  it('nimmt von anderen Geräten nur echte Proben an', () => {
    expect(cleanTone(fallbackTone('ph_1'))).toBe(fallbackTone('ph_1'));
    for (const bad of [undefined, 7, '', 'x"); background: url(evil', 'A'.repeat(97)]) expect(cleanTone(bad)).toBeUndefined();
  });

  it('schreibt ein gültiges BMP mit den Zeilen von unten und Blau zuerst', () => {
    const data = new Uint8ClampedArray(4 * 6 * 4).fill(255);
    data.set([10, 20, 30, 255], 0);
    const bmp = atob(toneUrl(toneOf(data, 4, 6)).split(',')[1]);
    expect(bmp).toHaveLength(126);
    expect(bmp.slice(0, 2)).toBe('BM');
    const top = 54 + 5 * 12;
    expect([0, 1, 2].map((i) => bmp.charCodeAt(top + i))).toEqual([30, 20, 10]);
  });
});
