import type { SpicyItem } from '../shared/prompts';

export interface Category extends SpicyItem {
  text: string;
}

/**
 * Kategorien für die Wortbombe.
 *
 * Seit das Spiel „Kategorien" weg ist, stehen dessen Karten hier mit drin –
 * es war dieselbe Runde ohne Zündschnur. Doppelte und fast gleiche Einträge
 * sind zusammengelegt. Gut sind Kategorien, zu denen jedem in zwei Sekunden
 * etwas einfällt, die aber nach zehn Runden trotzdem eng werden.
 */
export const CATEGORIES: readonly Category[] = [
  { text: 'Dinge, die im Kühlschrank stehen' },
  { text: 'Automarken' },
  { text: 'Serien, die alle kennen' },
  { text: 'Dinge, die man auf einem Festival braucht' },
  { text: 'Hauptstädte' },
  { text: 'Cocktails' },
  { text: 'Ausreden fürs Zuspätkommen' },
  { text: 'Dinge, die weh tun' },
  { text: 'Berühmte Paare' },
  { text: 'Sportarten ohne Ball' },
  { text: 'Dinge in einer Handtasche' },
  { text: 'Flüsse und Seen' },
  { text: 'Tiere mit mehr als vier Beinen' },
  { text: 'Gründe, ein Date abzusagen' },
  { text: 'Deutsche Städte mit mehr als 200.000 Einwohnern' },
  { text: 'Dinge, die man nicht googeln sollte' },
  { text: 'Pizzabeläge' },
  { text: 'Superkräfte' },
  { text: 'Dinge, die im Büro nerven' },
  { text: 'Songs, die jeder mitsingen kann' },
  { text: 'Marken, die es seit deiner Kindheit gibt' },
  { text: 'Dinge im Weltall' },
  { text: 'Berufe ohne Büro' },
  { text: 'Was man auf einer Insel braucht' },
  { text: 'Ausreden, um früher zu gehen' },
  { text: 'Filme mit einem Wort im Titel' },
  { text: 'Dinge, die man teilt' },
  { text: 'Etwas, das man nie zurückbekommt' },

  // Aus „Kategorien"
  { text: 'Tiere mit Fell' },
  { text: 'Dinge in einer Schultasche' },
  { text: 'Farben' },
  { text: 'Marken für Sportschuhe' },
  { text: 'Dinge, die man einfriert' },
  { text: 'Dinge, die man auf ein Brot legt' },
  { text: 'Dinge im Badezimmer' },
  { text: 'Eissorten' },
  { text: 'Dinge, die fliegen können' },
  { text: 'Superhelden' },
  { text: 'Dinge auf einem Schreibtisch' },
  { text: 'Brettspiele' },
  { text: 'Länder in Europa' },
  { text: 'Dinge, die man mit Strom betreibt' },
  { text: 'Gemüsesorten' },
  { text: 'Instrumente' },
  { text: 'Dinge, die man niemals verleiht' },
  { text: 'Dinge, die auf einer Party schiefgehen' },
  { text: 'Was man am Montag hasst' },
  { text: 'Dinge, die man in einer WG teilt' },
  { text: 'Apps auf deinem Handy' },
  { text: 'Peinliche Kindheitsmomente' },
  { text: 'Gründe, jemanden zu blockieren' },
  { text: 'Sätze, die eine Beziehung beenden' },
  { text: 'Dinge, die man nur betrunken sagt' },
  { text: 'Was in deinem Suchverlauf steht' },

  // Spicy – nur im Stapel, wenn der Schalter an ist.
  { text: 'Anmachsprüche', spicy: true },
  { text: 'Rote Flaggen beim Dating', spicy: true },
  { text: 'Ausreden nach einem schlechten Date', spicy: true },
  { text: 'Orte zum Knutschen', spicy: true },
  { text: 'Dinge, die man beim ersten Date besser nicht sagt', spicy: true },
  { text: 'Was in einer ehrlichen Dating-Bio stehen würde', spicy: true },
];
