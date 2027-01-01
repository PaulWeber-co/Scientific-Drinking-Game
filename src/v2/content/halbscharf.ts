import type { Card } from '../logic/deck';

/** Was die Runde als Standbild stellt. Kurz genug für den Polaroid-Rand. */
export interface Scene extends Card {
  t: string;
}

export const SCENES: Scene[] = [
  { d: 1, t: 'Titanic' },
  { d: 1, t: 'Elternabend' },
  { d: 1, t: 'Das letzte Abendmahl' },
  { d: 1, t: 'Erste Fahrstunde' },
  { d: 1, t: 'Boyband, Albumcover 1998' },
  { d: 1, t: 'Mondlandung' },
  { d: 1, t: 'Krippenspiel' },
  { d: 1, t: 'Mannschaftsfoto nach dem Abstieg' },
  { d: 1, t: 'Regal aufbauen, Schritt 14' },
  { d: 1, t: 'Familienfoto, keiner will' },
  { d: 1, t: 'Yoga für Anfänger' },
  { d: 1, t: 'Billigflug, Reihe 32' },
  { d: 1, t: 'Elfmeterschießen' },
  { d: 1, t: 'Zombies im Supermarkt' },
  { d: 1, t: 'Zahnarzt' },
  { d: 1, t: 'Kindergeburtstag, Stunde vier' },
  { d: 2, t: 'Jemand hat im Aufzug gepupst' },
  { d: 2, t: 'Schlange vorm Club' },
  { d: 2, t: 'Tatort, die Leiche lebt noch' },
  { d: 2, t: 'Erster Tag im Fitnessstudio' },
  { d: 2, t: 'Beim Lästern erwischt' },
  { d: 2, t: 'Heiratsantrag, sie sagt Nein' },
  { d: 2, t: 'Kaffeefahrt' },
  { d: 2, t: 'Sekte, Schnupperabend' },
  { d: 2, t: 'Geburt' },
  { d: 3, t: 'Der Morgen danach' },
  { d: 3, t: 'Paartherapie' },
  { d: 3, t: 'FKK-Strand im November' },
  { d: 3, t: 'Das erste Mal' },
  { d: 3, t: 'Der Ex hat einen Neuen' },
  { d: 4, t: 'Swingerclub, Eröffnungsabend' },
  { d: 4, t: 'Erotikfilm, der Klempner ist da' },
  { d: 4, t: 'Aktzeichenkurs' },
  { d: 4, t: 'Tantra, Einführungskurs' },
];
