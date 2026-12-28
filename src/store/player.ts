import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useMemo } from 'react';
import { BETA_CONSERVATIVE, DEFAULT_TARGET_BAC } from '../engine/constants';
import { findDrink } from '../engine/drinks';
import { estimateBac, nightPeak, soberAt } from '../engine/bac';
import { makeDrinkEvent } from '../engine/sips';
import { useNights } from './nights';
import { useFilm } from './film';
import { useAlbums } from './albums';
import { useCustomCards } from './cards';
import { useSeen } from './seen';
import { colorFor } from '../components/ui/Avatar';
import type { DrinkDefinition, DrinkEvent, Profile } from '../engine/types';

interface PlayerState {
  profile: Profile | null;
  onboarded: boolean;
  currentDrinkId: string;
  customDrinks: DrinkDefinition[];
  log: DrinkEvent[];
  /** Abgeschlossene Abende, deren Alkohol noch nicht sicher abgebaut ist. */
  carryoverLog: DrinkEvent[];
  /** Beginn des aktuellen Abends – danach wird das Log automatisch geleert. */
  nightStartedAt: number | null;
  /** Letzte Aktivität des Abends (Getränk, Spielstart, Foto). */
  lastActiveAt: number | null;
  /** Gläser Wasser heute Abend – zählt nur, wer will. */
  waterCount: number;
  /**
   * Die Körperwerte sind geraten: Wer über eine Einladung kommt, gibt erst
   * nur Name und Spielweise an. Bis er sie ergänzt, rechnet die App mit
   * vorsichtigen Werten und erinnert daran (`BodyCheck`).
   */
  bodyGuess: boolean;
  /**
   * Wann zuletzt gefragt wurde, was vor dem Start schon getrunken war.
   * `null` heißt: diesen Abend noch nicht gefragt. Ohne diesen Startwert
   * rechnet die Promille-Schätzung mit einem Nullpunkt, den es nie gab.
   */
  preloadAskedAt: number | null;

  setProfile: (p: Profile) => void;
  patchProfile: (p: Partial<Profile>) => void;
  completeOnboarding: (p: Profile, drinkId: string, bodyGuess?: boolean) => void;
  setDrink: (id: string) => void;
  addCustomDrink: (d: DrinkDefinition) => void;
  removeCustomDrink: (id: string) => void;
  logSips: (sips: number, source?: string, drink?: DrinkDefinition) => void;
  logEvent: (e: DrinkEvent) => void;
  undoLast: () => void;
  /** Nimmt einen bestimmten Eintrag heraus – nicht nur den letzten. */
  removeEvent: (id: string) => void;
  addWater: () => void;
  /** Ein versehentlich gezähltes Glas zurücknehmen. */
  removeWater: () => void;
  /** Merkt, dass die Frage nach dem Vorglühen gestellt wurde. */
  markPreloadAsked: () => void;
  /** Startet den Abend ohne Trink-Ereignis – etwa wenn ein Spiel losgeht. */
  beginNight: () => void;
  /** Entfernt abgebaute Restalkohol-Historie nach dem Laden. */
  pruneCarryover: () => void;
  /**
   * Meldet Aktivität. Liegt die letzte länger als `PAUSE_MS` zurück, wird der
   * alte Abend erst abgeschlossen – das Spiel am Vormittag gehört nicht zum
   * Abend, und dessen Fotos entwickelten sonst zu früh.
   */
  noteActivity: () => void;
  endNight: () => void;
  resetAll: () => void;
}

/** Ein Abend ist nach 14 Stunden vorbei – danach startet das Log frisch. */
const NIGHT_MS = 14 * 60 * 60 * 1000;
/** Das Vorglühen kann bis vier Stunden zurück eingetragen werden. */
const BACKDATE_WINDOW_MS = 4 * 60 * 60 * 1000;

/** So lange Ruhe trennt zwei Abende. */
export const PAUSE_MS = 6 * 60 * 60 * 1000;

export const usePlayer = create<PlayerState>()(
  persist(
    (set, get) => ({
      profile: null,
      onboarded: false,
      currentDrinkId: 'beer-pils',
      customDrinks: [],
      log: [],
      carryoverLog: [],
      nightStartedAt: null,
      lastActiveAt: null,
      waterCount: 0,
      bodyGuess: false,
      preloadAskedAt: null,

      setProfile: (profile) => set({ profile }),
      patchProfile: (patch) =>
        set((s) =>
          s.profile
            ? {
                profile: { ...s.profile, ...patch },
                // Wer Gewicht oder Geschlecht anfasst, hat sie angegeben.
                bodyGuess: s.bodyGuess && patch.weightKg === undefined && patch.sex === undefined,
              }
            : s,
        ),
      completeOnboarding: (profile, drinkId, bodyGuess = false) =>
        set({ profile, currentDrinkId: drinkId, onboarded: true, bodyGuess }),
      setDrink: (currentDrinkId) => set({ currentDrinkId }),
      addCustomDrink: (d) =>
        set((s) => ({ customDrinks: [...s.customDrinks, d], currentDrinkId: d.id })),
      removeCustomDrink: (id) =>
        set((s) => ({
          customDrinks: s.customDrinks.filter((d) => d.id !== id),
          currentDrinkId: s.currentDrinkId === id ? 'beer-pils' : s.currentDrinkId,
        })),

      logSips: (sips, source, drink) => {
        if (sips <= 0) return;
        const s = get();
        const d = drink ?? findDrink(s.currentDrinkId, s.customDrinks);
        get().logEvent(makeDrinkEvent(d, sips, source));
      },
      logEvent: (e) => {
        get().noteActivity();
        set((s) => ({
          log: [...s.log, e],
          // Vor einem neuen Abend darf alte Historie erst weg, wenn sie
          // auch zum Zeitpunkt eines möglichen Nachtrags schon abgebaut war.
          carryoverLog: s.log.length
            ? s.carryoverLog
            : remainingHistory(s.carryoverLog, s.profile, Math.min(Date.now(), e.at)),
          nightStartedAt: s.nightStartedAt ?? e.at,
        }));
      },
      undoLast: () => set((s) => ({ log: s.log.slice(0, -1) })),
      removeEvent: (id) => set((s) => ({ log: s.log.filter((e) => e.id !== id) })),
      addWater: () => set((s) => ({ waterCount: s.waterCount + 1 })),
      removeWater: () => set((s) => ({ waterCount: Math.max(0, s.waterCount - 1) })),
      markPreloadAsked: () => set({ preloadAskedAt: Date.now() }),
      beginNight: () => {
        get().noteActivity();
        set((s) =>
          s.nightStartedAt
            ? s
            : {
                nightStartedAt: Date.now(),
                carryoverLog: remainingHistory(s.carryoverLog, s.profile),
              },
        );
      },
      pruneCarryover: () =>
        set((s) =>
          s.log.length
            ? s
            : { carryoverLog: remainingHistory(s.carryoverLog, s.profile) },
        ),
      noteActivity: () => {
        const now = Date.now();
        if (pausiert(get(), now)) get().endNight();
        set({ lastActiveAt: now });
      },

      // Der Abend wird archiviert, nicht weggeworfen. Diese eine Stelle
      // deckt ALLE drei Wege ab, auf denen ein Abend endet: der Knopf im
      // Rückblick, die 14-Stunden-Automatik unten, und `resetAll`.
      endNight: () => {
        const s = get();
        const events = bacEvents(s);
        if (s.nightStartedAt) {
          const at = Date.now();
          const peak = s.profile
            ? nightPeak(events, s.profile, at, s.nightStartedAt)
            : { peakBac: 0, peakAt: s.nightStartedAt };
          const nightId = useNights.getState().archive({
            startedAt: s.nightStartedAt,
            endedAt: at,
            log: s.log,
            waterCount: s.waterCount,
            ...peak,
            soberAt: s.profile ? soberAt(events, s.profile, at) : at,
          });
          // Die Bilder des Abends bekommen jetzt ihre Zuordnung, und der
          // nächste Abend fängt mit frischem Film an.
          useFilm.getState().assignNight(nightId);
          useFilm.getState().resetRoll();
        }
        // Archivieren beendet den Abend, nicht den Alkoholabbau. Anzeige,
        // Fahrtprognose und nächste Spielansage müssen weiter damit rechnen.
        set({
          carryoverLog: remainingHistory(events, s.profile),
          log: [],
          nightStartedAt: null,
          lastActiveAt: null,
          waterCount: 0,
          preloadAskedAt: null,
        });
      },
      resetAll: () => {
        useNights.getState().clearAll();
        useFilm.getState().clearAll();
        useAlbums.getState().clearAll();
        // „Alles" heißt auch die eigenen Karten und das Kartengedächtnis –
        // der Knopf verspricht, alle lokalen Daten zu löschen.
        useCustomCards.setState({ byGame: {} });
        useSeen.setState({ seen: {}, cursor: 0 });
        set({
          profile: null,
          onboarded: false,
          log: [],
          carryoverLog: [],
          nightStartedAt: null,
          lastActiveAt: null,
          bodyGuess: false,
          waterCount: 0,
          preloadAskedAt: null,
          customDrinks: [],
          currentDrinkId: 'beer-pils',
        });
      },
    }),
    {
      name: 'sdg.player',
      version: 5,
      migrate: (persisted, version) => migratePlayer(persisted, version) as PlayerState,
      onRehydrateStorage: () => (state) => {
        closeStaleNight(state);
        state?.pruneCarryover();
      },
    },
  ),
);

/**
 * Hebt ältere Speicherstände auf den aktuellen Aufbau.
 *
 * Exportiert, damit ein Test die Migration ohne localStorage prüfen kann –
 * wie `migrateApp` im App-Store.
 */
export function migratePlayer(persisted: unknown, version: number): unknown {
  const state = persisted as {
    profile?: (Profile & { emoji?: string }) | null;
    customDrinks?: DrinkDefinition[];
    carryoverLog?: DrinkEvent[];
  };
  // v1 speicherte ein Emoji als Avatar. Ab v2 sind es Initialen auf einer
  // Farbe – bestehende Profile bekommen eine aus dem Namen abgeleitete.
  if (version < 2 && state?.profile) {
    const { emoji: _emoji, ...rest } = state.profile;
    state.profile = { ...rest, color: rest.color ?? colorFor(rest.name || 'x') };
  }
  if (version < 3 && state?.profile) {
    state.profile = { ...state.profile, designatedDriver: false };
  }
  // Bis v3 war ein selbst angelegter Shot auf 20 ml gedeckelt, auch wenn das
  // Glas 4 cl hatte: „1 Shot" verbuchte dann die Hälfte. Ein Shot ist das
  // ganze Glas. Alte Einträge im Log bleiben, wie sie sind – sie beschreiben,
  // was damals verbucht wurde.
  if (version < 4 && Array.isArray(state?.customDrinks)) {
    state.customDrinks = state.customDrinks.map((d) =>
      d.sipIsUnit && d.sipSizeMl < d.defaultVolumeMl ? { ...d, sipSizeMl: d.defaultVolumeMl } : d,
    );
  }
  if (version < 5 && state) state.carryoverLog = [];
  return state;
}

/** Einzige Ereignisquelle für Pegel, Fahrtprognose und persönliche Dosierung. */
export function bacEvents(state: Pick<PlayerState, 'log' | 'carryoverLog'>): DrinkEvent[] {
  return state.carryoverLog.length ? [...state.carryoverLog, ...state.log] : state.log;
}

export function useBacEvents(): DrinkEvent[] {
  const log = usePlayer((s) => s.log);
  const carryoverLog = usePlayer((s) => s.carryoverLog);
  return useMemo(() => bacEvents({ log, carryoverLog }), [log, carryoverLog]);
}

/**
 * Erst nach konservativ berechnetem Abbau verwerfen. Die vier Stunden für
 * mögliche Nachträge bleiben erhalten: ein heute nüchterner Rest kann zum
 * rückdatierten Trinkzeitpunkt noch relevant gewesen sein.
 */
export function remainingHistory(events: DrinkEvent[], profile: Profile | null, at = Date.now()): DrinkEvent[] {
  const earliestEntry = at - BACKDATE_WINDOW_MS;
  if (!events.length || !profile || events.some((e) => e.at > earliestEntry)) return events;
  const estimate = estimateBac(events, profile, earliestEntry, {
    beta: BETA_CONSERVATIVE,
    resorptionDeficit: 0,
  });
  return estimate.effective > 0.001 ? events : [];
}

/**
 * Schließt eine abgelaufene Nacht beim Start der App.
 *
 * Sonst rechnet der Restalkohol-Rechner mit Daten von vorletzter Woche.
 * Der Abend geht dabei nicht verloren – `endNight` archiviert ihn.
 *
 * Exportiert, damit ein Test diesen Weg prüfen kann, ohne den Store neu
 * zu laden: es ist der einzige der drei Abschluss-Wege ohne Knopf.
 */
export function closeStaleNight(state: PlayerState | undefined, now = Date.now()): void {
  if (!state?.nightStartedAt) return;
  if (now - state.nightStartedAt > NIGHT_MS || pausiert(state, now)) state.endNight();
}

/** Läuft ein Abend, dessen letzte Aktivität länger als die Pause zurückliegt? */
function pausiert(
  s: Pick<PlayerState, 'nightStartedAt' | 'lastActiveAt' | 'log'>,
  now: number,
): boolean {
  if (!s.nightStartedAt) return false;
  // Ältere Stände kennen das Feld nicht: dann zählt das letzte Getränk,
  // sonst der Beginn.
  const zuletzt = s.lastActiveAt ?? s.log.at(-1)?.at ?? s.nightStartedAt;
  return now - zuletzt > PAUSE_MS;
}

/** Bequemer Zugriff auf das aktuell gewählte Getränk. */
export function useCurrentDrink(): DrinkDefinition {
  const id = usePlayer((s) => s.currentDrinkId);
  const customs = usePlayer((s) => s.customDrinks);
  return findDrink(id, customs);
}

export function defaultProfile(): Profile {
  return {
    name: '',
    color: 'indigo',
    age: 25,
    weightKg: 75,
    sex: 'male',
    stomach: 'light',
    targetBac: DEFAULT_TARGET_BAC,
    alcoholFree: false,
    designatedDriver: false,
  };
}
