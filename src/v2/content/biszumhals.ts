import type { Card } from '../logic/deck';

/** Die Lage, aus der man sich herausreden muss. */
export interface Mess extends Card {
  t: string;
}

export const MESSES: Mess[] = [
  { d: 1, t: 'Deine Oma findet 43 Gartenzwerge in deinem Kleiderschrank.' },
  { d: 1, t: 'Der Möbelhaus-Nachtwächter findet dich um vier Uhr früh im Bällebad.' },
  { d: 1, t: 'Der Pilot kommt vom Klo zurück. Du sitzt auf seinem Platz.' },
  { d: 1, t: 'Sicherheitskontrolle am Flughafen. In deinem Rucksack gackert es.' },
  { d: 1, t: 'Du hast bei einer Trauung „Einspruch!“ gerufen. Du kennst das Paar nicht.' },
  { d: 1, t: 'Die Feuerwehr schneidet dich aus einer Babyschaukel.' },
  { d: 1, t: 'Dein Chef sieht deinen Bildschirm. Offen ist: „Allergie gegen Montage Attest“.' },
  { d: 1, t: 'Der Nachbar fragt, warum seine Katze neuerdings einen Arbeitsvertrag hat.' },
  { d: 1, t: 'Du stehst auf der Bühne. Alle denken, du bist der Zauberer.' },

  { d: 2, t: 'Dein Date findet in deiner Wohnung eine lebensgroße Pappfigur. Von sich.' },
  { d: 2, t: 'Beerdigung, ganz still. Dein Handy spielt „Stayin’ Alive“.' },
  { d: 2, t: 'Deine Sprachnachricht über das Brautpaar läuft gerade über die Kirchenlautsprecher.' },
  { d: 2, t: 'Deine Schwiegereltern kommen zu früh. Du trägst das Kleid der Schwiegermutter.' },
  { d: 2, t: 'Dein Fahrlehrer fragt, warum ihr jetzt in Polen seid.' },
  { d: 2, t: 'Elternsprechtag. Die Lehrerin zeigt dir, was dein Kind über deinen Beruf geschrieben hat.' },
  { d: 2, t: 'Du hast aus Versehen die ganze Firma zu deinem Junggesellenabschied eingeladen. Mit Programm.' },

  { d: 3, t: 'Deine Mutter öffnet ein Paket, das für dich war. Es vibriert.' },
  { d: 3, t: 'Du stehst nackt auf einem Balkon. Es ist nicht dein Balkon.' },
  { d: 3, t: 'Dein Ex findet dich in seinem Baum.' },
  { d: 3, t: 'Dein Therapeut hat gerade gemerkt, dass alle deine Geschichten aus einer Serie sind.' },
  { d: 3, t: 'Du hast beim ersten Date den falschen Namen gestöhnt. Den deiner Chefin.' },

  { d: 4, t: 'Notaufnahme. Die Ärztin hält das Röntgenbild hoch und sagt: „Ist das eine Gurke?“' },
  { d: 4, t: 'Der Paketbote steht im Schlafzimmer. Die Tür war offen, du bist noch angekettet.' },
  { d: 4, t: 'Dein Handy hat sich mit dem Fernseher verbunden. Im Wohnzimmer deiner Eltern.' },
  { d: 4, t: 'Swingerclub, Garderobe. Vor dir in der Schlange: dein Mathelehrer.' },
];
