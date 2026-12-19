import { describe, expect, it } from 'vitest';
import { migrateCards } from './cards';

describe('Eigene Karten nach dem Ausmisten', () => {
  it('ziehen von Kategorien in die Wortbombe um, ohne Doppelte', () => {
    const out = migrateCards(
      {
        byGame: {
          kategorien: [
            { id: 'c_1', text: 'Biersorten', heat: 1 },
            { id: 'c_2', text: 'Dinge im  Zelt', heat: 2 },
          ],
          wortbombe: [{ id: 'c_3', text: 'dinge im zelt', heat: 1 }],
          'erste-zeile': [{ id: 'c_4', text: 'Ein Song über Bier', heat: 1 }],
          'truth-or-dare': [{ id: 'c_5', text: 'Bleibt', heat: 1 }],
        },
      },
      1,
    );
    expect(Object.keys(out.byGame ?? {}).sort()).toEqual(['truth-or-dare', 'wortbombe']);
    expect(out.byGame?.wortbombe.map((c) => c.text)).toEqual(['dinge im zelt', 'Biersorten']);
  });

  it('lässt einen schon umgezogenen Stand in Ruhe', () => {
    const byGame = { wortbombe: [{ id: 'c_1', text: 'Biersorten', heat: 1 as const }] };
    expect(migrateCards({ byGame }, 2).byGame).toEqual(byGame);
  });
});
