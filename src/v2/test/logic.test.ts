import { describe, expect, it } from 'vitest';
import { draw, shuffle, type Card } from '../logic/deck';
import { nextGame } from '../logic/director';
import { findings } from '../logic/findings';
import {
  bluffPoints,
  CLIMB_MS,
  countYes,
  DEVELOP_S,
  developPoints,
  gapPoints,
  guessPoints,
  priceAt,
  priceSchedule,
  sharpness,
  SURVIVE_S,
  TOP_PRICE,
  waterStep,
} from '../logic/rules';
import { ADULT_FROM, ceilingFor, drain, inkOn, rise, ZONES, zoneOf } from '../logic/zones';
import type { Fact } from '../store';

/** Feste Zahlenfolge statt Zufall. */
const seq = (...n: number[]) => {
  let i = 0;
  return () => n[i++ % n.length]!;
};

describe('Pegel', () => {
  it('ordnet jeden Stand einer Zone zu', () => {
    expect(zoneOf(0).name).toBe('Knöcheltief');
    expect(zoneOf(19).name).toBe('Knöcheltief');
    expect(zoneOf(20).name).toBe('Knietief');
    expect(zoneOf(100).name).toBe('Land unter');
  });

  it('steigt von allein höchstens eine Zone über das Eingestellte', () => {
    let p = 10;
    for (let i = 0; i < 50; i++) p = rise(p, 10, true);
    expect(p).toBe(39);
  });

  it('kommt ohne „alle ab 18" nie von allein nach Land unter', () => {
    let p = 70;
    for (let i = 0; i < 50; i++) p = rise(p, 70, false);
    expect(p).toBe(ADULT_FROM - 1);
    expect(ceilingFor(70, true)).toBe(100);
  });

  it('senkt beim Steigen nie und fällt nicht unter null', () => {
    expect(rise(95, 10, false)).toBe(95);
    expect(drain(5)).toBe(0);
  });

  it('wählt auf jeder Zonenfarbe eine lesbare Schrift', () => {
    const lum = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const contrast = (a: string, b: string) => {
      const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
      return (hi! + 0.05) / (lo! + 0.05);
    };
    for (const z of ZONES) {
      expect(contrast(z.air, z.on), `${z.name} trocken`).toBeGreaterThan(4.5);
      expect(contrast(z.water, z.onWater), `${z.name} nass`).toBeGreaterThan(3.9);
      expect(contrast(z.air, inkOn(z.air))).toBeGreaterThan(4.5);
    }
  });
});

describe('Stapel', () => {
  const cards: Card[] = [{ d: 1 }, { d: 1 }, { d: 2 }, { d: 3 }, { d: 4 }];

  it('zieht nie tiefer als erlaubt', () => {
    for (let i = 0; i < 200; i++) expect(cards[draw(cards, 2, []).index]!.d).toBeLessThanOrEqual(2);
  });

  it('wiederholt erst, wenn alles Erlaubte dran war', () => {
    let seen: number[] = [];
    const got: number[] = [];
    for (let i = 0; i < 4; i++) {
      const r = draw(cards, 3, seen);
      got.push(r.index);
      seen = r.seen;
    }
    expect([...got].sort()).toEqual([0, 1, 2, 3]);
    expect(draw(cards, 3, seen).seen).toHaveLength(1);
  });

  it('mischt, ohne etwas zu verlieren', () => {
    expect(shuffle([1, 2, 3, 4]).sort()).toEqual([1, 2, 3, 4]);
  });
});

describe('Regie', () => {
  it('spielt nie zweimal dasselbe hintereinander und verteilt gerecht', () => {
    const played: ReturnType<typeof nextGame>[] = [];
    for (let i = 0; i < 21; i++) played.push(nextGame(5, played, (l) => l[i % l.length]!));
    played.forEach((g, i) => i && expect(g).not.toBe(played[i - 1]));
    const counts = Object.values(Object.groupBy?.(played, (g) => g) ?? { a: [1, 1, 1] }).map((l) => l!.length);
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
  });

  it('bietet zu zweit nur an, was zu zweit geht', () => {
    expect(nextGame(2, [], (l) => l[0]!)).toBe('zuspaet');
    expect(nextGame(2, ['zuspaet'], (l) => l[0]!)).toBe('zuspaet');
  });
});

describe('Schmerzgrenze', () => {
  it('steigt ungleichmäßig, aber immer, und endet pünktlich', () => {
    const plan = priceSchedule();
    expect(plan).toHaveLength(TOP_PRICE);
    plan.forEach((t, i) => i && expect(t).toBeGreaterThan(plan[i - 1]!));
    expect(plan.at(-1)).toBeCloseTo(CLIMB_MS);
  });

  it('läuft erst nach dem höchsten Preis über', () => {
    const plan = priceSchedule(seq(0.5));
    expect(priceAt(plan, -3)).toMatchObject({ price: 1, over: false });
    expect(priceAt(plan, CLIMB_MS - 1)).toMatchObject({ price: TOP_PRICE, over: false });
    expect(priceAt(plan, CLIMB_MS + 1)).toMatchObject({ price: TOP_PRICE, fill: 1, over: true });
  });
});

describe('Dunkelziffer', () => {
  it('zählt das Phantom per Münzwurf dazu', () => {
    expect(countYes([true, false, true], seq(0.1))).toBe(3);
    expect(countYes([true, false, true], seq(0.9))).toBe(2);
  });

  it('belohnt genaue und knappe Tipps', () => {
    expect([3, 4, 5].map((g) => guessPoints(g, 3))).toEqual([3, 1, 0]);
  });
});

describe('Übrige Regeln', () => {
  it('Fremdbild: je näher, desto mehr', () => {
    expect([0, 10, 20, 40].map(gapPoints)).toEqual([5, 3, 1, 0]);
  });

  it('Klugscheißer: zählt, wer reingefallen ist', () => {
    expect(bluffPoints([true, true, false], false)).toMatchObject({ speaker: 4, fooled: 2 });
  });

  it('Bis zum Hals: Ohne Lacher geht man unter, mit genug Lachern nicht', () => {
    const play = (laugh: number) => {
      let l = 0.3;
      let s = 0;
      for (; s < SURVIVE_S && l < 1; s += 0.05) l = waterStep(l, s, 0.05, laugh * 0.05);
      return s;
    };
    expect(play(0)).toBeLessThan(16);
    expect(play(0.16)).toBeGreaterThanOrEqual(SURVIVE_S);
  });

  it('Halbscharf: entwickelt auch dann, wenn die Uhr kurz vor dem Start steht', () => {
    expect(sharpness(-0.004)).toBe(0);
    expect(sharpness(DEVELOP_S)).toBe(1);
    expect(developPoints(-0.004)).toBe(10);
    expect(developPoints(DEVELOP_S)).toBe(1);
  });
});

describe('Protokoll', () => {
  const players = [
    { id: 'a', name: 'Lena', color: '#17C3B2' },
    { id: 'b', name: 'Tom', color: '#1557FF' },
  ];
  it('behauptet nur, was gemessen wurde', () => {
    expect(findings([], players)).toEqual([]);
    const facts: Fact[] = [
      { kind: 'price', who: 'a', price: 9, what: 'Singen' },
      { kind: 'price', who: 'b', price: 3, what: 'Tanzen' },
      { kind: 'gap', who: 'a', self: 50, group: 55, what: 'Egal' },
    ];
    const f = findings(facts, players);
    expect(f.map((x) => x.head)).toEqual(['Tom macht’s am billigsten']);
    expect(f[0]!.body).toContain('3 Punkte: Tanzen');
  });

  it('übergeht Leute, die nicht mehr dabei sind', () => {
    expect(findings([{ kind: 'neck', who: 'weg', seconds: 20 }], players)).toEqual([]);
  });
});
