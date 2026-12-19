import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { uid } from '../lib/id';
import type { CardDef, Heat } from '../games/card-engine/types';

export interface CustomCard extends CardDef {
  id: string;
}

interface CardsState {
  /** Eigene Karten je Spiel-ID. */
  byGame: Record<string, CustomCard[]>;
  add: (gameId: string, card: Omit<CustomCard, 'id'>) => void;
  remove: (gameId: string, id: string) => void;
  clear: (gameId: string) => void;
}

export function normalizeCardText(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

export const useCustomCards = create<CardsState>()(
  persist(
    (set) => ({
      byGame: {},
      add: (gameId, card) =>
        set((s) =>
          s.byGame[gameId]?.some(
            (existing) => normalizeCardText(existing.text) === normalizeCardText(card.text),
          )
            ? s
            : {
                byGame: {
                  ...s.byGame,
                  [gameId]: [
                    ...(s.byGame[gameId] ?? []),
                    // Zufällig statt Zeitstempel: zwei Karten in derselben
                    // Millisekunde bekamen sonst dieselbe Kennung, und „Löschen"
                    // nahm beide mit.
                    { ...card, id: uid('c_') },
                  ],
                },
              },
        ),
      remove: (gameId, id) =>
        set((s) => ({
          byGame: { ...s.byGame, [gameId]: (s.byGame[gameId] ?? []).filter((c) => c.id !== id) },
        })),
      clear: (gameId) => set((s) => ({ byGame: { ...s.byGame, [gameId]: [] } })),
    }),
    {
      name: 'sdg.cards',
      version: 2,
      migrate: (persisted, version) => migrateCards(persisted as Partial<CardsState>, version),
    },
  ),
);

/**
 * Version 2: „Kategorien" ist in der Wortbombe aufgegangen – eigene
 * Kategorien ziehen mit um. Karten für „Erste Zeile" fallen weg; das Spiel
 * gibt es nicht mehr, und ohne Spielseite ließen sie sich nicht mehr löschen.
 */
export function migrateCards(persisted: Partial<CardsState> | undefined, version: number): Partial<CardsState> {
  const byGame = { ...(persisted?.byGame ?? {}) };
  if (version < 2) {
    const moved = byGame.kategorien ?? [];
    const target = byGame.wortbombe ?? [];
    const known = new Set(target.map((c) => normalizeCardText(c.text)));
    const merged = [...target];
    for (const card of moved) {
      const key = normalizeCardText(card.text);
      if (known.has(key)) continue;
      known.add(key);
      merged.push(card);
    }
    if (merged.length) byGame.wortbombe = merged;
    delete byGame.kategorien;
    delete byGame['erste-zeile'];
  }
  return { ...persisted, byGame };
}

/** Eigene Karten eines Spiels – auch ausserhalb von React nutzbar (Host-Reducer). */
export function customCardsFor(gameId: string): CardDef[] {
  return (useCustomCards.getState().byGame[gameId] ?? []).map(({ id: _id, ...card }) => ({
    ...card,
    custom: true,
  }));
}

export function heatLabel(heat: Heat): string {
  return heat === 1 ? 'harmlos' : heat === 2 ? 'mittel' : 'eskaliert';
}
