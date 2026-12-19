import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { DeviceKeys } from '../features/album/crypto';

/**
 * Die gemeinsamen Alben, an denen dieses Gerät beteiligt ist.
 *
 * Was hier liegt, sind nur Schlüssel und Kennungen – die Bilder selbst
 * liegen verschlüsselt in der Datenbank (`albums/<id>`), bis sie nach einer
 * Woche gelöscht werden. Ohne diesen Speicher kann niemand sie mehr lesen:
 * der Album-Schlüssel war nie im Klartext auf dem Server, und die
 * verpackten Kopien in der Lobby gehen mit der Lobby.
 */
export interface AlbumEntry {
  /** `al_` und 16 Zeichen – so steht es in `lobbies/<code>/meta/album`. */
  id: string;
  /** Album-Schlüssel, solange er noch nicht angekommen ist `null`. */
  key: string | null;
  /** Lobby, aus der das Album stammt. */
  code: string;
  /** Wann dieses Gerät zum Album kam – Datum der Anzeige. */
  joinedAt: number;
  /** Bis wann der Server die Bilder hält. Erst bekannt, wenn jemand nachgesehen hat. */
  expiresAt?: number;
  /** Der Film wurde auf diesem Gerät schon einmal abgerollt – das Öffnen läuft nur einmal von selbst. */
  revealed?: boolean;
}

/** Ein Album, dessen Schlüssel nie ankam, wird nach einem Tag vergessen. */
export const KEYLESS_TTL_MS = 24 * 60 * 60 * 1000;

interface AlbumsState {
  /** Schlüsselpaar dieses Geräts. Der private Teil verlässt das Gerät nie. */
  device: DeviceKeys | null;
  albums: AlbumEntry[];
  setDevice: (keys: DeviceKeys) => void;
  /** Merkt sich ein Album, sobald seine Kennung in der Lobby steht. */
  note: (id: string, code: string) => void;
  setKey: (id: string, key: string) => void;
  setExpires: (id: string, expiresAt: number) => void;
  markRevealed: (id: string) => void;
  forget: (id: string) => void;
  /**
   * Räumt abgelaufene Alben weg und solche, deren Schlüssel nie kam.
   * Gibt die Kennungen der vergessenen Alben zurück.
   */
  prune: (now?: number) => string[];
  clearAll: () => void;
}

export const useAlbums = create<AlbumsState>()(
  persist(
    (set, get) => ({
      device: null,
      albums: [],

      setDevice: (device) => set((s) => (s.device ? s : { device })),

      note: (id, code) =>
        set((s) =>
          s.albums.some((a) => a.id === id)
            ? s
            : { albums: [{ id, key: null, code, joinedAt: Date.now() }, ...s.albums] },
        ),

      setKey: (id, key) =>
        set((s) => ({ albums: s.albums.map((a) => (a.id === id ? { ...a, key } : a)) })),

      setExpires: (id, expiresAt) =>
        set((s) => ({
          albums: s.albums.map((a) => (a.id === id && a.expiresAt !== expiresAt ? { ...a, expiresAt } : a)),
        })),

      markRevealed: (id) =>
        set((s) => ({ albums: s.albums.map((a) => (a.id === id && !a.revealed ? { ...a, revealed: true } : a)) })),

      forget: (id) => set((s) => ({ albums: s.albums.filter((a) => a.id !== id) })),

      prune: (now = Date.now()) => {
        const gone = get()
          .albums.filter((a) => isGone(a, now))
          .map((a) => a.id);
        if (gone.length) set((s) => ({ albums: s.albums.filter((a) => !gone.includes(a.id)) }));
        return gone;
      },

      // Das Schlüsselpaar bleibt: es ist an kein Album gebunden, und ein neues
      // würde nur laufende Weitergaben ins Leere schicken.
      clearAll: () => set({ albums: [] }),
    }),
    {
      name: 'sdg.albums',
      version: 2,
      // Version 1 kannte drei Album-Entwürfe zur Auswahl. Geblieben ist der Film.
      migrate: (persisted) => {
        const { design: _design, ...rest } = (persisted ?? {}) as Partial<AlbumsState> & { design?: unknown };
        return rest;
      },
    },
  ),
);

function isGone(a: AlbumEntry, now: number): boolean {
  if (a.expiresAt !== undefined && a.expiresAt <= now) return true;
  return a.key === null && now - a.joinedAt > KEYLESS_TTL_MS;
}

/** Ein Album mit Schlüssel, das noch auf dem Server liegt. */
export function readable(a: AlbumEntry, now: number = Date.now()): a is AlbumEntry & { key: string } {
  return a.key !== null && !isGone(a, now);
}
