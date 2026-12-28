import { describe, expect, it } from 'vitest';
import { developProgress, opensLabel, remainingLabel, skyAt } from './sky';

const at = (s: string) => new Date(s).getTime();
const NINE = at('2026-12-20T09:00:00');

describe('Himmel', () => {
  it('ist nachts dunkel und um neun hell', () => {
    const night = skyAt(at('2026-12-20T02:00:00'), NINE);
    expect(night).toMatchObject({ night: 1, sunGlow: 0, brightTop: false, brightBottom: false });
    const dawn = skyAt(at('2026-12-20T08:00:00'), NINE);
    expect(dawn.night).toBe(0);
    expect(dawn.sun).toBeGreaterThan(0.3);
    const open = skyAt(NINE, NINE);
    expect(open).toMatchObject({ brightTop: true, brightBottom: true });
  });

  it('läuft über den ganzen Tag ohne Sprung', () => {
    let last = skyAt(at('2026-12-20T00:00:00'), NINE);
    for (let m = 5; m <= 24 * 60; m += 5) {
      const s = skyAt(at('2026-12-20T00:00:00') + m * 60_000, NINE);
      expect(Math.abs(s.night - last.night), `Minute ${m}`).toBeLessThan(0.1);
      expect(Math.abs(s.sunGlow - last.sunGlow), `Minute ${m}`).toBeLessThan(0.15);
      last = s;
    }
  });
});

describe('Worte dazu', () => {
  it('nennt Tag und Uhrzeit so, wie man sie sagt', () => {
    const now = at('2026-12-19T22:00:00');
    expect(opensLabel(NINE, now)).toEqual(['Morgen früh', 'um neun']);
    expect(opensLabel(NINE, at('2026-12-20T01:00:00'))).toEqual(['Heute früh', 'um neun']);
    expect(opensLabel(at('2026-12-19T23:40:00'), now)).toEqual(['Heute Abend', 'um 23:40']);
    expect(opensLabel(at('2026-12-20T00:00:00'), now)).toEqual(['Morgen', 'um Mitternacht']);
    expect(opensLabel(at('2026-12-21T09:00:00'), now)).toEqual(['Am Montag früh', 'um neun']);
  });

  it('zählt in der letzten Stunde Minuten und nie ins Minus', () => {
    expect(remainingLabel(6 * 3_600_000 + 3 * 60_000)).toBe('Noch 6:03 Stunden');
    expect(remainingLabel(60_000)).toBe('Noch 1 Minute');
    expect(remainingLabel(-5000)).toBe('Noch 1 Minute');
  });

  it('kennt den Fortschritt vom ersten Bild an', () => {
    expect(developProgress(0, 100, 50)).toBe(0.5);
    expect(developProgress(0, 100, 500)).toBe(1);
    expect(developProgress(100, 100, 0)).toBe(1);
  });
});
