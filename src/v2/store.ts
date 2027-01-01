import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { setHapticsEnabled } from '../lib/haptics';
import { draw, pick } from './logic/deck';
import { clampPegel, drain, rise, zoneOf } from './logic/zones';
import { GAMES, type GameId } from './games/meta';
import { nextGame } from './logic/director';
import { setSfx } from './ui/sfx';

export interface Player {
  id: string;
  name: string;
  color: string;
}

/** Was im Protokoll landen kann. Nie, wer bei der Dunkelziffer Ja gesagt hat. */
export type Fact =
  | { kind: 'price'; who: string; price: number; what: string }
  | { kind: 'chicken'; who: string }
  | { kind: 'flood' }
  | { kind: 'dark'; yes: number; of: number; what: string }
  | { kind: 'gap'; who: string; self: number; group: number; what: string }
  | { kind: 'late'; who: string; hits: number }
  | { kind: 'bluff'; who: string; fooled: number; of: number; truth: boolean }
  | { kind: 'neck'; who: string; seconds: number }
  | { kind: 'photo'; who: string; seconds: number; what: string };

export interface Photo {
  id: string;
  src: string;
  caption: string;
}

export interface Round {
  n: number;
  game: GameId;
  card: number;
  /** Wer dran ist. */
  spot: string;
}

export type Screen = 'start' | 'home' | 'people' | 'games' | 'intro' | 'play' | 'night';

interface Night {
  players: Player[];
  pegel: number;
  /** Zuletzt von Hand eingestellt – begrenzt, wie weit er von allein steigt. */
  chosen: number;
  adult: boolean;
  sound: boolean;
  points: Record<string, number>;
  facts: Fact[];
  seen: Partial<Record<GameId, number[]>>;
  played: GameId[];
  spot: number;
  photos: Photo[];

  screen: Screen;
  game: GameId;
  round: Round | null;
  /** Runden, die beim Treibenlassen noch kommen. `null` = einzeln gewählt. */
  drift: number | null;

  go: (s: Screen) => void;
  open: (g: GameId) => void;
  addPlayer: (name: string) => void;
  removePlayer: (id: string) => void;
  setPegel: (p: number) => void;
  setAdult: (v: boolean) => void;
  toggleSound: () => void;
  score: (id: string, n: number) => void;
  note: (f: Fact) => void;
  addPhoto: (p: Photo) => void;
  /** Legt Karte und Person fest, bevor der Bildschirm erscheint. */
  deal: (g?: GameId) => void;
  finishRound: () => void;
  ebb: () => void;
  startDrift: () => void;
  drifted: () => void;
  endNight: () => void;
}

/** Ohne das Gelb des Startbildschirms und das Rot der Schmerzgrenze. */
export const COLORS = [
  '#17C3B2',
  '#1557FF',
  '#FFA8D2',
  '#FFF27A',
  '#0B7A4B',
  '#C9B5FF',
  '#8BE04E',
  '#8C1D40',
  '#FF9E7D',
  '#FFFFFF',
];
export const MAX_PLAYERS = 10;
export const DRIFT_ROUNDS = 8;

const fresh = {
  points: {},
  facts: [] as Fact[],
  played: [] as GameId[],
  photos: [] as Photo[],
  round: null,
  drift: null,
  spot: 0,
};

export const useNight = create<Night>()(
  persist(
    (set, get) => ({
      players: [],
      pegel: 24,
      chosen: 24,
      adult: false,
      sound: true,
      seen: {},
      screen: 'start',
      game: 'schmerzgrenze',
      ...fresh,

      go: (screen) => set({ screen }),
      open: (game) => set({ game, screen: 'intro', drift: null }),
      addPlayer: (raw) =>
        set((s) => {
          const name = raw.trim().slice(0, 14);
          const taken = s.players.some((p) => p.name.toLowerCase() === name.toLowerCase());
          if (!name || taken || s.players.length >= MAX_PLAYERS) return s;
          const color = COLORS.find((c) => !s.players.some((p) => p.color === c)) ?? COLORS[0]!;
          return { players: [...s.players, { id: crypto.randomUUID?.() ?? `p${Date.now()}${name}`, name, color }] };
        }),
      removePlayer: (id) => set((s) => ({ players: s.players.filter((p) => p.id !== id) })),
      setPegel: (p) => set({ pegel: clampPegel(p), chosen: clampPegel(p) }),
      setAdult: (adult) => set({ adult }),
      toggleSound: () =>
        set((s) => {
          setSfx(!s.sound);
          setHapticsEnabled(!s.sound);
          return { sound: !s.sound };
        }),
      score: (id, n) => set((s) => ({ points: { ...s.points, [id]: (s.points[id] ?? 0) + n } })),
      note: (f) => set((s) => ({ facts: [...s.facts, f] })),
      addPhoto: (p) => set((s) => ({ photos: [...s.photos, p].slice(-24) })),

      deal: (g) =>
        set((s) => {
          const game = g ?? s.game;
          const def = GAMES[game];
          const { index, seen } = draw(def.cards, zoneOf(s.pegel).depth, s.seen[game] ?? []);
          const spot = s.players[s.spot % s.players.length]?.id ?? '';
          return {
            game,
            round: { n: (s.round?.n ?? 0) + 1, game, card: index, spot },
            seen: { ...s.seen, [game]: seen },
            spot: def.spot ? s.spot + 1 : s.spot,
          };
        }),
      finishRound: () =>
        set((s) => ({
          pegel: rise(s.pegel, s.chosen, s.adult),
          played: [...s.played, s.game],
          drift: s.drift === null ? null : s.drift - 1,
        })),
      ebb: () => set((s) => ({ pegel: drain(s.pegel), chosen: drain(s.pegel) })),
      startDrift: () => {
        set({ drift: DRIFT_ROUNDS });
        get().drifted();
      },
      drifted: () =>
        set((s) => ({
          game: nextGame(s.players.length, s.played, (l) => pick(l)),
          screen: 'intro',
        })),
      endNight: () => set({ ...fresh, screen: 'home' }),
    }),
    {
      name: 'pegel2.night',
      version: 1,
      partialize: ({ players, pegel, chosen, adult, sound, points, facts, seen, played, spot }) => ({
        players, pegel, chosen, adult, sound, points, facts, seen, played, spot,
      }),
      onRehydrateStorage: () => (s) => {
        if (!s) return;
        setSfx(s.sound);
        setHapticsEnabled(s.sound);
        // `useNight` steht hier noch nicht fest, deshalb direkt am Zustand.
        if (s.players.length >= 2) s.screen = 'home';
      },
    },
  ),
);

export const usePlayerById = (id: string) =>
  useNight((s) => s.players.find((p) => p.id === id)) ?? { id, name: 'Jemand', color: COLORS[0]! };
