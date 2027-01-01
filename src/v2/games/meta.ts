import type { Card } from '../logic/deck';
import { INK, PAPER } from '../logic/zones';
import { DARES } from '../content/schmerzgrenze';
import { SECRETS } from '../content/dunkelziffer';
import { SCALES } from '../content/fremdbild';
import { CHAINS } from '../content/zuspaet';
import { FACTS } from '../content/klugscheisser';
import { MESSES } from '../content/biszumhals';
import { SCENES } from '../content/halbscharf';

export type GameId =
  | 'schmerzgrenze'
  | 'dunkelziffer'
  | 'fremdbild'
  | 'zuspaet'
  | 'klugscheisser'
  | 'biszumhals'
  | 'halbscharf';

export interface GameMeta {
  id: GameId;
  name: string;
  hook: string;
  how: [string, string, string];
  min: number;
  minutes: number;
  /** Eine Person steht im Mittelpunkt – reihum. */
  spot: boolean;
  /** Was das Handy dabei macht, in zwei Worten. */
  phone: string;
  air: string;
  water: string;
  on: string;
  onWater: string;
  cards: readonly Card[];
}

export const GAMES: Record<GameId, GameMeta> = {
  schmerzgrenze: {
    id: 'schmerzgrenze',
    name: 'Schmerzgrenze',
    hook: 'Für wie viele Punkte machst du’s?',
    how: [
      'Eine Aufgabe, die niemand machen will. Dazu steigt langsam der Preis.',
      'Wer zuerst auf den eigenen Namen schlägt, macht’s und kriegt die Punkte.',
      'Schlägt niemand zu, läuft es über. Dann machen es alle.',
    ],
    min: 3,
    minutes: 2,
    spot: false,
    phone: 'In die Mitte',
    air: '#FF4A1C',
    water: INK,
    on: INK,
    onWater: '#FF4A1C',
    cards: DARES,
  },
  dunkelziffer: {
    id: 'dunkelziffer',
    name: 'Dunkelziffer',
    hook: 'Wie viele von uns haben schon mal …?',
    how: [
      'Alle antworten geheim mit Ja oder Nein und tippen, wie viele Ja sagen.',
      'Gezeigt wird nur die Zahl. Nie, wer es war.',
      'Ein Phantom stimmt per Münzwurf mit. Im Zweifel war es das Phantom.',
    ],
    min: 4,
    minutes: 3,
    spot: false,
    phone: 'Geht reihum',
    air: INK,
    water: '#C9B5FF',
    on: PAPER,
    onWater: INK,
    cards: SECRETS,
  },
  fremdbild: {
    id: 'fremdbild',
    name: 'Fremdbild',
    hook: 'Kennst du dich so gut wie die anderen?',
    how: [
      'Es geht um eine Person. Die stellt heimlich ein, wie sie sich selbst sieht.',
      'Dann stellt die Runde den Pegel ein. Diskutieren ausdrücklich erwünscht.',
      'Je näher beides liegt, desto mehr Punkte. Je weiter weg, desto besser der Abend.',
    ],
    min: 3,
    minutes: 3,
    spot: true,
    phone: 'Erst geheim, dann offen',
    air: '#FFD60A',
    water: '#FF6FAE',
    on: INK,
    onWater: INK,
    cards: SCALES,
  },
  zuspaet: {
    id: 'zuspaet',
    name: 'Eins zu spät',
    hook: 'Ein Quiz, bei dem du immer auf die vorige Frage antwortest.',
    how: [
      'Jemand liest vor, eine Person antwortet.',
      'Bei Frage eins bleibst du still. Bei Frage zwei antwortest du auf Frage eins.',
      'Immer so weiter, gegen die Zeit. Lachen kostet Sekunden.',
    ],
    min: 2,
    minutes: 2,
    spot: true,
    phone: 'Jemand liest vor',
    air: '#17C3B2',
    water: '#FFF27A',
    on: INK,
    onWater: INK,
    cards: CHAINS,
  },
  klugscheisser: {
    id: 'klugscheisser',
    name: 'Klugscheißer',
    hook: 'Echtes Wissen oder frei erfunden?',
    how: [
      'Du bekommst eine Frage. Und entweder die echte Antwort oder gar nichts.',
      'Halte 40 Sekunden lang einen Vortrag darüber. Mit voller Überzeugung.',
      'Die Runde entscheidet: stimmt das, oder hast du es gerade erfunden?',
    ],
    min: 3,
    minutes: 3,
    spot: true,
    phone: 'Erst geheim, dann offen',
    air: '#C9B5FF',
    water: '#17204F',
    on: INK,
    onWater: PAPER,
    cards: FACTS,
  },
  biszumhals: {
    id: 'biszumhals',
    name: 'Bis zum Hals',
    hook: 'Red dich raus, bevor du untergehst.',
    how: [
      'Du steckst in einer unmöglichen Lage. Erklär sie. Das Wasser steigt.',
      'Nur wenn die Runde lacht, sinkt es wieder.',
      'Das Handy hört das Lachen. Ohne Mikrofon tippt ihr, wenn es lustig war.',
    ],
    min: 3,
    minutes: 2,
    spot: true,
    phone: 'Zum Publikum',
    air: '#FFA8D2',
    water: '#1557FF',
    on: INK,
    onWater: PAPER,
    cards: MESSES,
  },
  halbscharf: {
    id: 'halbscharf',
    name: 'Halbscharf',
    hook: 'Errate das Sofortbild, solange es noch entwickelt.',
    how: [
      'Eine Person dreht sich weg. Die anderen stellen eine Szene und machen ein Bild.',
      'Das Bild entwickelt sich ganz langsam. Erst Matsch, dann Umrisse, dann Gesichter.',
      'Je früher du es errätst, desto mehr Punkte. Das Bild bleibt für den Abend.',
    ],
    min: 3,
    minutes: 3,
    spot: true,
    phone: 'Kamera',
    air: '#E4E6EA',
    water: '#0B7A4B',
    on: INK,
    onWater: PAPER,
    cards: SCENES,
  },
};

export const GAME_LIST: GameMeta[] = [
  GAMES.schmerzgrenze,
  GAMES.dunkelziffer,
  GAMES.zuspaet,
  GAMES.halbscharf,
  GAMES.fremdbild,
  GAMES.biszumhals,
  GAMES.klugscheisser,
];
