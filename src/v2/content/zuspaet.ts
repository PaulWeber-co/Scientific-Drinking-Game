import type { Card } from '../logic/deck';

/**
 * Jede Kette ist so gebaut, dass die naheliegende Antwort auf Frage 1 als
 * Antwort auf Frage 2 schrecklich klingt, und so weiter. Die Reihenfolge ist
 * also der Witz – nicht umsortieren.
 */
export interface Chain extends Card {
  q: string[];
}

export const CHAINS: Chain[] = [
  {
    d: 1,
    q: [
      'Womit putzt du dir die Zähne?',
      'Womit schneidest du Brot?',
      'Was bringst du zum ersten Date mit?',
      'Was isst du zum Frühstück?',
      'Was ziehst du zum Vorstellungsgespräch an?',
      'Was trägst du unter der Dusche?',
      'Was schenkst du deiner Mutter zum Geburtstag?',
      'Was tust du, wenn es brennt?',
      'Was hilft gegen Liebeskummer?',
      'Was machst du in einer wichtigen Prüfung?',
    ],
  },
  {
    d: 1,
    q: [
      'Was sagst du, wenn jemand niest?',
      'Was sagst du bei einer Beerdigung?',
      'Was sagst du zum Brautpaar?',
      'Was sagt der Arzt bei einem Beinbruch?',
      'Was machst du, wenn dein Ex vor der Tür steht?',
      'Was machst du, wenn deine Oma zu Besuch kommt?',
      'Was machst du, wenn dich die Polizei anhält?',
      'Was machst du beim ersten Kuss?',
      'Wie überquerst du eine Autobahn?',
      'Wie gehst du zu Bett?',
    ],
  },
  {
    d: 2,
    q: [
      'Wie viele Beine hat eine Spinne?',
      'Wie viele Kinder möchtest du?',
      'Wie viele Menschen leben auf der Erde?',
      'Mit wie vielen Leuten warst du zusammen?',
      'Wie viele Stunden schläfst du?',
      'Wie viele Zähne hat ein Erwachsener?',
      'Mit wie viel Jahren kommt man in den Kindergarten?',
      'Wie alt bist du?',
      'Wie viele Tore fallen in einem normalen Fußballspiel?',
      'Wie viele Minuten hältst du im Bett durch?',
    ],
  },
  {
    d: 1,
    q: [
      'Wo wohnt der Papst?',
      'Wo gehst du am liebsten feiern?',
      'Wo gehst du hin, wenn du Zahnschmerzen hast?',
      'Wo wäre dein perfekter erster Kuss?',
      'Wo steht bei dir die Milch?',
      'Wo schläfst du?',
      'Wo parkt dein Auto?',
      'Wo hast du schwimmen gelernt?',
      'Wo gehst du aufs Klo?',
      'Wo würdest du gern heiraten?',
    ],
  },
  {
    d: 2,
    q: [
      'Wer bringt an Weihnachten die Geschenke?',
      'Wer hat dir das Küssen beigebracht?',
      'Wer löscht Feuer?',
      'Wen rufst du an, wenn du einsam bist?',
      'Wer hat James Bond gespielt?',
      'Wer schneidet dir die Haare?',
      'Wer operiert am offenen Herzen?',
      'Wer steht nachts an deinem Bett?',
      'Wer liebt dich am meisten?',
      'Mit wem teilst du dir beim Date den Nachtisch?',
    ],
  },
  {
    d: 2,
    q: [
      'Was machst du mit einem Kaugummi ohne Geschmack?',
      'Was machst du, wenn dir jemand ein Kompliment macht?',
      'Was machst du mit einer Mücke im Schlafzimmer?',
      'Was machst du, wenn dein Chef reinkommt?',
      'Was machst du im Fitnessstudio?',
      'Was machst du beim ersten Treffen mit den Schwiegereltern?',
      'Was machst du, wenn ein Bär vor dir steht?',
      'Was machst du, wenn jemand „Ich liebe dich“ sagt?',
      'Was machst du, wenn der Kontrolleur kommt?',
      'Was machst du nackt vor dem Spiegel?',
    ],
  },
  {
    d: 1,
    q: [
      'Was kommt auf eine Pizza Margherita?',
      'Was schmierst du dir im Sommer ins Gesicht?',
      'Was tust du dir in den Kaffee?',
      'Was tankt dein Auto?',
      'Was gibst du einem Baby zu trinken?',
      'Womit löschst du einen Waldbrand?',
      'Womit heizt man einen Kamin?',
      'Was frisst dein Hund?',
      'Was kochst du bei einem Date?',
      'Womit wäschst du dir die Haare?',
    ],
  },
  {
    d: 3,
    q: [
      'Wie begrüßt du deinen Chef?',
      'Wie endet bei dir ein gutes Date?',
      'Wie endet ein Elternabend?',
      'Wie endet bei dir guter Sex?',
      'Wie läuft bei dir ein Vorstellungsgespräch?',
      'Wie verhältst du dich in der Sauna?',
      'Wie machst du Schluss?',
      'Wie machst du einen Heiratsantrag?',
      'Wie benutzt du ein Festivalklo?',
      'Wie küsst du?',
    ],
  },
  {
    d: 3,
    q: [
      'Was flüsterst du beim Kuscheln?',
      'Was rufst du im Stadion?',
      'Was stöhnst du im Bett?',
      'Was sagst du, wenn du dir den Zeh stößt?',
      'Was sagst du als Trauzeuge am Mikrofon?',
      'Was sagst du, wenn du beim Fremdgehen erwischt wirst?',
      'Was sagst du, wenn dir jemand sein Baby zeigt?',
      'Was sagst du beim ersten gemeinsamen Ausziehen?',
      'Was sagst du, wenn der Kellner fragt, ob es geschmeckt hat?',
      'Was steht mal auf deinem Grabstein?',
    ],
  },
];
