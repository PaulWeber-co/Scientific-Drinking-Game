import type { GameMeta } from '../types';

/**
 * Bleibt im Haupt-Bundle: Übersicht, Filter und Lobby lesen nur das.
 * Logik, Karten und Tisch lädt die Registry erst beim Spielstart nach.
 *
 * Kein `image`: Das Motiv kommt aus dem Verlauf von `accent`. Ein Bild kann
 * erst nachgereicht werden, wenn es eines gibt – die Kachel funktioniert auch
 * ohne.
 */
export const meta: GameMeta = {
  id: 'uno',
  name: 'UNO',
  tagline: 'Farbe oder Zahl. Wer als Erster keine Karte mehr hat, rechnet die Hände aus.',
  icon: 'swap',
  accent: 'var(--red)',
  world: '#2b0f0c',
  ambient: { kind: 'glint', x: 0.5, y: 0.42 },
  minPlayers: 2,
  maxPlayers: 10,
  duration: '20-40 Min',
  intensity: 1,
  tags: ['karten', 'schnell'],
  requiresOwnDevice: true,
  howTo: [
    'Jede Person braucht ihr eigenes Handy – die Hand bleibt geheim. Gestartet wird in einer Online-Lobby.',
    'Sieben Karten bekommt jede, dann liegt eine Ziffer offen. Gelegt wird in Farbe oder in gleicher Zahl; Schwarz geht immer.',
    'Überspringen setzt aus, der Richtungswechsel dreht den Tisch, +2 und +4 lassen ziehen. Bei zwei Personen ist der Wechsel ein Überspringen.',
    'Bei einer Karte bleibt die Frist für den „UNO“-Ruf: Wer ihn versäumt, zieht zwei nach.',
    'Punkte zählen die Restkarten der anderen gut. Wer die Zielpunkte zuerst erreicht, gewinnt – und trinkt den Rest aus.',
  ],
};