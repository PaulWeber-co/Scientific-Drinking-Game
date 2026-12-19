import { describe, expect, it } from 'vitest';
import { scoreFrame } from './score';

const W = 60;
const H = 90;

function bild(fn: (x: number, y: number) => [number, number, number]): Uint8ClampedArray {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const [r, g, b] = fn(x, y);
      const i = (y * W + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 255;
    }
  return data;
}

// Eine Szene mit Kanten und Farben: Karos in Rot, Blau und Gelb auf mittlerem Grund.
const scharf = bild((x, y) => {
  const feld = (Math.floor(x / 6) + Math.floor(y / 6)) % 3;
  return feld === 0 ? [220, 60, 50] : feld === 1 ? [40, 80, 200] : [230, 210, 70];
});
// Dieselbe Szene, stark verwischt: Mittelwert über einen großen Umkreis.
const unscharf = (() => {
  const out = new Uint8ClampedArray(scharf.length);
  const R = 6;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      for (let c = 0; c < 3; c++) {
        let s = 0;
        let n = 0;
        for (let dy = -R; dy <= R; dy++)
          for (let dx = -R; dx <= R; dx++) {
            const xx = Math.min(W - 1, Math.max(0, x + dx));
            const yy = Math.min(H - 1, Math.max(0, y + dy));
            s += scharf[(yy * W + xx) * 4 + c];
            n++;
          }
        out[(y * W + x) * 4 + c] = s / n;
      }
  return out;
})();
const schwarz = bild(() => [4, 3, 3]);
const grau = bild(() => [128, 128, 128]);

describe('Qualitätswert fürs Best-of', () => {
  it('bleibt zwischen 0 und 1', () => {
    for (const b of [scharf, unscharf, schwarz, grau]) {
      const q = scoreFrame(b, W, H);
      expect(q).toBeGreaterThanOrEqual(0);
      expect(q).toBeLessThanOrEqual(1);
    }
  });

  it('zieht ein scharfes Bild einem verwackelten vor', () => {
    expect(scoreFrame(scharf, W, H)).toBeGreaterThan(scoreFrame(unscharf, W, H));
  });

  it('wertet ein schwarzes Bild und ein graues Nichts ab', () => {
    expect(scoreFrame(schwarz, W, H)).toBeLessThan(0.3);
    expect(scoreFrame(grau, W, H)).toBeLessThan(scoreFrame(scharf, W, H));
    expect(scoreFrame(schwarz, W, H)).toBeLessThan(scoreFrame(grau, W, H));
  });

  it('gibt für ein leeres Bild 0', () => {
    expect(scoreFrame(new Uint8ClampedArray(0), 0, 0)).toBe(0);
  });
});
