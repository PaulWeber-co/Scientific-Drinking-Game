import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/**
 * Das eigene Profilbild in der Datenbank – nur die Verwaltungsdaten.
 *
 * Das Bild wird EINMAL hochgeladen und liegt dann unter `avatars/<id>`,
 * unabhängig von jeder Lobby. In einer Runde steht nur noch die Kennung
 * (`players/<gerät>/avatar`), und jedes Gerät lädt das Bild höchstens einmal.
 *
 * Ohne Konten gibt es keinen Besitzer im Sinne von Firebase. Den ersetzt
 * `key`: ein Zufallswert, den nur dieses Gerät kennt und den die Datenbank
 * niemandem vorliest. Wer ihn nicht kennt, kann das Bild weder ändern noch
 * löschen (siehe `avatars` in `database.rules.json`).
 */
export interface SharedAvatar {
  id: string;
  key: string;
  /** Fingerabdruck des lokalen Bildes, aus dem die Kopie entstand. */
  hash: string;
  /** Wann die Datenbank zuletzt erfahren hat, dass das Bild noch benutzt wird. */
  seenAt: number;
}

interface AvatarState {
  current: SharedAvatar | null;
  /**
   * Bilder, die aus der Datenbank verschwinden müssen – ersetzt oder entfernt.
   * Bleiben hier stehen, bis die Löschung bestätigt ist: Ohne Netz geht sie
   * beim nächsten Mal raus, statt verloren zu gehen.
   */
  pendingClear: { id: string; key: string }[];
  setCurrent: (avatar: SharedAvatar | null) => void;
  /** Merkt das aktuelle Bild zur Löschung vor und vergisst es. */
  retireCurrent: () => void;
  touch: (seenAt: number) => void;
  cleared: (id: string) => void;
}

export const useAvatar = create<AvatarState>()(
  persist(
    (set) => ({
      current: null,
      pendingClear: [],
      setCurrent: (current) => set({ current }),
      retireCurrent: () =>
        set((s) =>
          s.current
            ? {
                current: null,
                pendingClear: [...s.pendingClear, { id: s.current.id, key: s.current.key }],
              }
            : s,
        ),
      touch: (seenAt) => set((s) => (s.current ? { current: { ...s.current, seenAt } } : s)),
      cleared: (id) => set((s) => ({ pendingClear: s.pendingClear.filter((c) => c.id !== id) })),
    }),
    { name: 'sdg.avatar', version: 1 },
  ),
);

/**
 * Kurzer Fingerabdruck eines Bildes (FNV-1a, 32 Bit).
 *
 * Kein Sicherheitsmerkmal – er beantwortet nur „ist das noch dasselbe Bild,
 * das schon in der Datenbank liegt?", ohne das Bild selbst zu speichern.
 */
export function photoHash(photo: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < photo.length; i++) {
    h ^= photo.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `${h.toString(36)}-${photo.length.toString(36)}`;
}
