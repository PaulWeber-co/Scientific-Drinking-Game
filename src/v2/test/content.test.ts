import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GAME_LIST } from '../games/meta';
import { CHAINS } from '../content/zuspaet';
import { SCALES } from '../content/fremdbild';
import { SECRETS } from '../content/dunkelziffer';

const dir = join(process.cwd(), 'src/v2');
const files = readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter(
  (f) => /\.(tsx?|css)$/.test(f) && !f.startsWith('test'),
);
const read = (f: string) => readFileSync(join(dir, f), 'utf8');

describe('Inhalte', () => {
  it('haben für jede Tiefe eines Spiels genug Karten für einen Abend', () => {
    for (const g of GAME_LIST) expect(g.cards.filter((c) => c.d === 1).length, g.id).toBeGreaterThanOrEqual(4);
  });

  it('enthalten nirgends eine Aufforderung zum Trinken', () => {
    const drink = /schluck|promille|alkohol|betrunken|besoffen|schnaps|\bbier|\bprost\b/i;
    for (const f of files.filter((x) => x.startsWith('content'))) expect(read(f), f).not.toMatch(drink);
  });

  it('bilden vollständige Ketten, Skalen und Fragen', () => {
    for (const c of CHAINS) {
      expect(c.q).toHaveLength(10);
      c.q.forEach((q) => expect(q).toMatch(/\?$/));
    }
    for (const s of SCALES) expect(s.t).toContain('{x}');
    for (const s of SECRETS) expect(s.t, s.t).toMatch(/^[a-zäöü].*\?$/);
  });
});

describe('Handschrift', () => {
  it('kommt ohne Farbverlauf aus', () => {
    for (const f of files) expect(read(f), f).not.toMatch(/(linear|radial|conic)-gradient\(|create(Linear|Radial)Gradient/);
  });

  it('spricht mit keinem Server', () => {
    for (const f of files) expect(read(f), f).not.toMatch(/firebase|fetch\(|XMLHttpRequest|WebSocket|sendBeacon/);
  });
});
