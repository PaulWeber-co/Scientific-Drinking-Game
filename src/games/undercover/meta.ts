import type { GameMeta } from '../types';
import image from '../../assets/games/undercover.webp';

/** Bleibt im Haupt-Bundle: Übersicht, Filter und Lobby lesen nur das.
 *  Logik und Komponente lädt die Registry erst beim Spielstart. */
export const meta: GameMeta = {
  id: 'undercover',
  name: 'Undercover',
  tagline: 'Alle kennen das Wort. Fast alle.',
  icon: 'eyeOff',
  accent: 'var(--indigo)',
  image,
  world: '#0d1922',
  ambient: { kind: 'lamp', x: 0.69, y: 0.06 },
  minPlayers: 4,
  maxPlayers: 12,
  duration: '15-30 Min',
  intensity: 2,
  tags: ['geheim', 'reden', 'handy-weg'],
  requiresOwnDevice: false,
  howTo: [
    'Schiebt eure Karte hoch. Online schaut ihr auf dem eigenen Handy, am Tisch reihum. Die Gruppe sieht das Wort. Wer Undercover ist, sieht je nach Einstellung ein Hilfswort und die Namen der anderen Undercover.',
    'Die Anzahl der Undercover steht fest oder wird geheim ausgelost. Bei bekannter Anzahl und offener Rolle könnt ihr die Restzahl anzeigen lassen.',
    'Reihum sagt jede Person einen Satz zum Wort, ohne es zu nennen. Wer Undercover ist, redet mit und blufft.',
    'Stimmt ab, wer rausfliegt. Wer als Undercover auffliegt, rät sofort aus drei Wörtern. Bleiben die Rollen geheim, raten die Ausgeschiedenen nacheinander, sobald alle Undercover raus sind. Ein Treffer reicht zum Sieg.',
    'Sobald mindestens so viele Undercover wie Gruppenmitglieder übrig sind, gewinnt das Undercover-Team und die Gruppe trinkt. Sind alle Undercover raus und hat niemand das Wort erraten, gewinnt die Gruppe.',
  ],
};

export function effectiveUndercoverCount(count: number, players: number): number {
  const max = players < 6 ? 1 : players < 9 ? 2 : 3;
  return Math.max(1, Math.min(Math.trunc(count) || 1, max));
}
