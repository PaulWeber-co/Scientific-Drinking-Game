import { describe, expect, it } from 'vitest';
import { bestOfSize, pickBestOf, type Candidate } from './bestOf';

const MIN = 60_000;
const foto = (id: string, pid: string, atMin: number, q: number): Candidate => ({ id, pid, at: atMin * MIN, q });

describe('Best-of: wie viele', () => {
  it('nimmt ein Viertel, mindestens drei, höchstens neun', () => {
    expect(bestOfSize(0)).toBe(0);
    expect(bestOfSize(2)).toBe(2);
    expect(bestOfSize(5)).toBe(3);
    expect(bestOfSize(27)).toBe(7);
    expect(bestOfSize(54)).toBe(9);
    expect(bestOfSize(200)).toBe(9);
  });
});

describe('Best-of: welche', () => {
  it('nimmt die besten und zeigt sie in der Reihenfolge des Abends', () => {
    const fotos = [foto('a', 'x', 10, 0.2), foto('b', 'y', 20, 0.9), foto('c', 'z', 30, 0.8), foto('d', 'x', 40, 0.7)];
    expect(pickBestOf(fotos, 3).map((p) => p.id)).toEqual(['b', 'c', 'd']);
  });

  it('zählt eine Serie aus derselben Minute nur einmal', () => {
    const fotos = [
      foto('s1', 'x', 100, 0.95),
      foto('s2', 'x', 100.5, 0.94),
      foto('s3', 'x', 101, 0.93),
      foto('o1', 'y', 50, 0.5),
      foto('o2', 'z', 200, 0.4),
    ];
    const ids = pickBestOf(fotos, 3).map((p) => p.id);
    expect(ids).toContain('s1');
    expect(ids).not.toContain('s2');
    expect(ids).not.toContain('s3');
  });

  it('lässt niemanden mit wenigen Bildern untergehen', () => {
    // Ein Fotograf mit zwanzig guten Bildern, zwei mit je einem mittleren.
    const fotos = [
      ...Array.from({ length: 20 }, (_, i) => foto(`v${i}`, 'viel', i * 10, 0.9 - i * 0.001)),
      foto('w1', 'wenig1', 5, 0.5),
      foto('w2', 'wenig2', 15, 0.45),
    ];
    const ids = pickBestOf(fotos, 6).map((p) => p.id);
    expect(ids).toContain('w1');
    expect(ids).toContain('w2');
    expect(ids.filter((id) => id.startsWith('v')).length).toBeLessThanOrEqual(4);
  });

  it('füllt trotz Bremsen auf, wenn es sonst zu wenige wären', () => {
    const fotos = Array.from({ length: 5 }, (_, i) => foto(`s${i}`, 'x', i * 0.2, 0.5));
    expect(pickBestOf(fotos, 3)).toHaveLength(3);
  });

  it('gibt ohne Bilder nichts zurück', () => {
    expect(pickBestOf([])).toEqual([]);
  });
});
