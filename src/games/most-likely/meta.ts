import type { GameMeta } from '../types';
import image from '../../assets/games/most-likely.webp';

/** Bleibt im Haupt-Bundle: Übersicht, Filter und Lobby lesen nur das.
 *  Logik und Komponente lädt die Registry erst beim Spielstart. */
export const meta: GameMeta = {
  id: 'most-likely',
  name: 'Wer aus der Runde',
  tagline: 'Alle zeigen gleichzeitig. Wer gezeigt wird, trinkt.',
  icon: 'people',
  accent: 'var(--purple)',
  image,
  world: '#1d1030',
  ambient: { kind: 'lamp', x: 0.63, y: 0.06 },
  minPlayers: 2,
  maxPlayers: 16,
  duration: '10-20 Min',
  intensity: 2,
  tags: ['geheim', 'schnell', 'reden'],
  requiresOwnDevice: false,
  allowSpicy: true,
  howTo: [
    'Frage vorlesen. Auf drei zeigen alle gleichzeitig mit dem Finger auf eine Person.',
    'An einem Handy: Tippt an, wer die meisten Finger abbekommt. Diese Person trinkt.',
    'Mit eigenen Handys oder „Finger genau zählen" trinkt jede Person pro Finger, der auf sie zeigt.',
  ],
};
