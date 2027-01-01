import type { Card } from '../logic/deck';

/** {x} ist die Person, um die es geht. */
export interface Scale extends Card {
  t: string;
  low: string;
  high: string;
}

export const SCALES: Scale[] = [
  { d: 1, t: 'Wie weit kommt {x} in einer Zombie-Apokalypse?', low: 'Tot im Vorspann', high: 'Gründet die neue Zivilisation' },
  { d: 1, t: 'Wie gut könnte {x} einen Mord vertuschen?', low: 'Gesteht beim Pförtner', high: 'Wer sagt, dass es das erste Mal wäre' },
  { d: 1, t: 'Wie lange hält {x} es ohne Handy aus?', low: 'Bis zum Klo', high: 'Klosterreif' },
  { d: 1, t: 'Wie gut fährt {x} Auto?', low: 'Mitfahrende beten', high: 'Chauffeur vom Papst' },
  { d: 1, t: 'Wie pünktlich ist {x} wirklich?', low: '„Bin gleich da“', high: 'Wartet zehn Minuten um die Ecke' },
  { d: 1, t: 'Wie viel Nerd steckt in {x}?', low: 'Gar keiner', high: 'Hat eine Lieblingstabelle' },
  { d: 1, t: 'Wie tief schläft {x}?', low: 'Hört, wenn jemand denkt', high: 'Verpasst den Feueralarm' },
  { d: 1, t: 'Wie gut kocht {x}?', low: 'Lässt Wasser anbrennen', high: 'Man lügt nicht beim Loben' },
  { d: 1, t: 'Wie lange würde {x} auf einer einsamen Insel durchhalten?', low: 'Ruft nach der Bedienung', high: 'Will nicht gerettet werden' },

  { d: 2, t: 'Wie nachtragend ist {x}?', low: 'Schon vergessen', high: 'Führt eine Liste' },
  { d: 2, t: 'Wie schnell verliebt sich {x}?', low: 'Braucht ein Gutachten', high: 'Beim Blickkontakt in der Bahn' },
  { d: 2, t: 'Wie gut kann {x} lügen?', low: 'Ohren glühen', high: 'Hat euch heute schon belogen' },
  { d: 2, t: 'Wie viel Drama macht {x}?', low: 'Die Schweiz', high: 'Staffelfinale' },
  { d: 2, t: 'Wie schlimm ist {x}, wenn der Hunger kommt?', low: 'Merkt man nicht', high: 'Sicherheitsabstand' },
  { d: 2, t: 'Wie viel von dem, was {x} erzählt, stimmt?', low: 'Der Name vielleicht', high: 'Jedes Komma' },
  { d: 2, t: 'Wie reich wird {x} mal?', low: 'Schuldet euch was', high: 'Kauft einen Fußballverein' },
  { d: 2, t: 'Wie schwer ist es, {x} die Meinung zu sagen?', low: 'Bedankt sich', high: 'Testament vorher machen' },
  { d: 2, t: 'Wie gut ist der Musikgeschmack von {x}?', low: 'Darf nie ans Kabel', high: 'Sollte auflegen' },

  { d: 3, t: 'Wie gut hört {x} wirklich zu?', low: 'Wartet aufs Drankommen', high: 'Weiß, wie deine Oma heißt' },
  { d: 3, t: 'Wie eitel ist {x}?', low: 'Welcher Spiegel?', high: 'Spiegelt sich gerade im Fenster' },
  { d: 3, t: 'Wie sehr braucht {x} Bestätigung?', low: 'Gar nicht', high: 'Bitte jetzt klatschen' },
  { d: 3, t: 'Wie zufrieden ist {x} gerade mit dem eigenen Leben?', low: 'Fragt lieber nicht', high: 'Nervt fast schon' },
  { d: 3, t: 'Wie anstrengend ist {x} in einer Beziehung?', low: 'Wie Urlaub', high: 'Wie Umziehen' },
  { d: 3, t: 'Wie gut kann {x} allein sein?', low: 'Ruft nach zehn Minuten an', high: 'Hat euch nur aus Höflichkeit eingeladen' },
  { d: 3, t: 'Wie ehrlich wäre {x}, wenn du schlecht aussiehst?', low: '„Steht dir total“', high: 'Hat es schon gesagt' },
  { d: 3, t: 'Wie gut küsst {x}?', low: 'Feuchter Händedruck', high: 'Man vergisst den eigenen Namen' },
  { d: 3, t: 'Wie wahrscheinlich meldet sich {x} um drei Uhr nachts beim Ex?', low: 'Nummer gelöscht', high: 'Tippt schon' },

  { d: 4, t: 'Wie versaut ist {x}?', low: 'Sagt „Pipi“', high: 'Hat eine eigene Schublade dafür' },
  { d: 4, t: 'Wie viel würde {x} für ein Jahresgehalt ausziehen?', low: 'Den Schal', high: 'Alles. Und dreht sich' },
  { d: 4, t: 'Wie laut ist {x}?', low: 'Nachbarn grüßen', high: 'Nachbarn applaudieren' },
  { d: 4, t: 'Wie gut flirtet {x}?', low: 'Redet übers Wetter', high: 'Hatte schon deine Nummer' },
  { d: 4, t: 'Wie offen redet {x} über Sex?', low: 'Wechselt das Thema', high: 'Auch an der Kasse' },
];
