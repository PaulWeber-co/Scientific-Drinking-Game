import type { Card } from '../logic/deck';

/**
 * Jede Aufgabe muss zweimal funktionieren: für eine Person, die zuschlägt –
 * und für alle gleichzeitig, wenn niemand sich traut.
 */
export interface Dare extends Card {
  t: string;
}

export const DARES: Dare[] = [
  { d: 1, t: 'Zeig das siebte Foto in deiner Galerie. Ohne vorher zu gucken.' },
  { d: 1, t: 'Sing den Refrain von dem Lied, das du zuletzt gehört hast. Im Stehen.' },
  { d: 1, t: 'Halte eine Dankesrede dafür, dass du heute hier bist. 30 Sekunden, mit brechender Stimme.' },
  { d: 1, t: 'Sprich bis zur nächsten Runde nur in Fragen.' },
  { d: 1, t: 'Mach zehn Kniebeugen und erklär dabei, was du beruflich machst.' },
  { d: 1, t: 'Verkauf der Runde den hässlichsten Gegenstand im Raum. Eine Minute.' },
  { d: 1, t: 'Iss etwas mit geschlossenen Augen, das die Person rechts von dir aussucht.' },
  { d: 1, t: 'Mach das Geräusch deines Weckers nach, bis jemand entnervt aufgibt.' },
  { d: 1, t: 'Erzähl deinen letzten Arztbesuch wie einen Actiontrailer.' },
  { d: 1, t: 'Tausch mit jemandem ein Kleidungsstück. Bis zum Ende des Abends.' },

  { d: 2, t: 'Spiel die letzte Sprachnachricht vor, die du verschickt hast.' },
  { d: 2, t: 'Lies deine letzten drei Suchanfragen vor.' },
  { d: 2, t: 'Ruf jemanden an und leg erst auf, wenn die Person gelacht hat.' },
  { d: 2, t: 'Schick deiner Mutter oder deinem Vater „Ich hab’s getan.“ Zehn Minuten lang keine Erklärung.' },
  { d: 2, t: 'Lauf wie auf einem Laufsteg durch den Raum. Die Runde kommentiert live.' },
  { d: 2, t: 'Zeig deine Bildschirmzeit von gestern. Und rechtfertige die oberste App.' },
  { d: 2, t: 'Lass die Runde dein Profilbild für 24 Stunden aussuchen.' },
  { d: 2, t: 'Zeig das schlimmste Foto von dir, das du noch auf dem Handy hast. Die Runde entscheidet, ob es schlimm genug ist.' },
  { d: 2, t: 'Sing jemandem in deinen Kontakten „Happy Birthday“ auf die Mailbox. Geburtstag hat da niemand.' },
  { d: 2, t: 'Mach jemanden aus der Runde nach, bis alle wissen, wer es ist. Ohne zu reden.' },
  { d: 2, t: 'Lies deine letzte Nachricht an deinen Chef oder deine Chefin vor. Als wäre es ein Liebesbrief.' },

  { d: 3, t: 'Gib dein Handy 60 Sekunden entsperrt nach rechts. Zugucken ja, eingreifen nein.' },
  { d: 3, t: 'Ruf die Person an, die du am längsten nicht zurückgerufen hast. Jetzt.' },
  { d: 3, t: 'Schau der Person gegenüber 60 Sekunden in die Augen. Wer lacht, fängt von vorn an.' },
  { d: 3, t: 'Sag, mit wem aus der Runde du am wenigsten eine Woche zelten willst. Und warum.' },
  { d: 3, t: 'Die Runde diktiert eine Nachricht an jemanden in deinen Kontakten. Du hast ein einziges Veto.' },
  { d: 3, t: 'Erzähl von dem Moment, für den du dich heute noch schämst. Mindestens 45 Sekunden.' },
  { d: 3, t: 'Tanz eine Minute allein in der Mitte. Das Lied sucht die Runde aus.' },
  { d: 3, t: 'Sag jeder Person im Raum eine Sache, um die du sie beneidest. Ernst gemeint.' },
  { d: 3, t: 'Lies die peinlichste Nachricht vor, die du je an jemanden geschickt hast, in den du verknallt warst.' },
  { d: 3, t: 'Lass dir von der Runde ein Tattoo auf den Unterarm malen. Kugelschreiber. Bleibt bis morgen.' },
  { d: 3, t: 'Entschuldige dich bei jemandem im Raum für etwas, das nie geklärt wurde.' },

  { d: 4, t: 'Schreib der Person, auf die du stehst: „Bist du wach?“ Niemand da? Dann deinem letzten Date.' },
  { d: 4, t: 'Tausch Hose gegen Hose mit jemandem, der freiwillig mitmacht.' },
  { d: 4, t: 'Küss jemanden auf Stirn, Wange oder Hand. Vorher fragen, und ein Nein gilt.' },
  { d: 4, t: 'Die Runde einigt sich auf eine Frage. Du beantwortest sie. Egal welche, ehrlich.' },
  { d: 4, t: 'Lass die Runde dein Dating-Profil umschreiben. Kein Profil? Dann schreiben sie dir eins und du liest es vor.' },
  { d: 4, t: 'Erzähl von deinem schlechtesten Sex. Ohne Namen, mit Geräuschen.' },
  { d: 4, t: 'Flirte 60 Sekunden mit einer Zimmerpflanze. Sie ziert sich.' },
  { d: 4, t: 'Lies den letzten Flirt-Chat auf deinem Handy vor. Nur deine eigenen Nachrichten.' },
];
