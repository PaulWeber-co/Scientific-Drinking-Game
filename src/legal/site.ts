/**
 * Rechtliche Stammdaten der App – eine Datei, ein Ort.
 *
 * Impressum und Datenschutzerklärung rendern ausschließlich aus diesem Objekt.
 * Wer die App forkt oder das Muster in eine andere App übernimmt, ändert nur
 * hier etwas und muss keine Fließtexte durchsuchen.
 *
 * ▸ Alle Felder mit TODO müssen vor dem Live-Gang ausgefüllt werden.
 *   Solange ein TODO drinsteht, zeigen beide Seiten eine sichtbare Warnung.
 */

export interface Operator {
  /** Vor- und Nachname bzw. Firma inkl. Rechtsform. */
  name: string;
  /** Straße und Hausnummer. Ein Postfach reicht nach § 5 DDG nicht. */
  street: string;
  zip: string;
  city: string;
  country: string;
  email: string;
  /** Zweiter schneller Kontaktweg. Leer lassen, wenn es keinen gibt. */
  phone?: string;
  /** Nur bei Unternehmen: Registergericht und -nummer. */
  register?: { court: string; number: string };
  /** Nur bei Unternehmen mit USt-IdNr. nach § 27a UStG. */
  vatId?: string;
  /**
   * Inhaltlich verantwortlich nach § 18 Abs. 2 MStV. Nur nötig, wenn die Seite
   * journalistisch-redaktionelle Inhalte hat (Blog, News). Ein Spiel hat das
   * in der Regel nicht.
   */
  contentResponsible?: string;
}

export interface Processor {
  /** Was der Dienst in der App tut. */
  label: string;
  /** Anbieter mit Sitz. */
  provider: string;
  /** Welche Daten dort verarbeitet werden. */
  data: string;
  purpose: string;
  /** Art. 6 Abs. 1 DSGVO. */
  legalBasis: string;
  /** Wo die Daten liegen. */
  region: string;
  /** Aufbewahrung / Löschung. */
  retention: string;
  privacyUrl: string;
  /** Gesetzt, wenn Daten in ein Drittland gehen – dann Übermittlungsgrundlage angeben. */
  thirdCountry?: string;
}

export interface LocalStore {
  key: string;
  label: string;
  content: string;
  retention: string;
}

export interface LegalConfig {
  appName: string;
  url: string;
  lastUpdated: string;
  commercial: boolean;
  operator: Operator;
  hosting: Processor;
  processors: Processor[];
  localStores: LocalStore[];
  supervisoryAuthority: { name: string; url: string };
}

export const LEGAL: LegalConfig = {
  /** Name der App, wie er in den Rechtstexten auftaucht. */
  appName: 'Pegel',
  /** Öffentliche Adresse der App. */
  url: 'https://paulweber-co.github.io/Scientific-Drinking-Game/',
  /** Datum der letzten inhaltlichen Änderung an Impressum/Datenschutz. */
  lastUpdated: '2026-12-19',

  /**
   * false = private, unentgeltliche Seite ohne Werbung, ohne Verkauf.
   * true  = geschäftsmäßig (Werbung, Spendenbutton, Verkauf, Firmenbezug).
   * Steuert Pflichtangaben wie USt-IdNr. und Verbraucherschlichtung.
   */
  commercial: false,

  operator: {
    name: 'Paul Weber',
    street: 'Jäckbornsweg',
    zip: '22927',
    city: 'Großhansdorf',
    country: 'Deutschland',
    email: 'scientificdrinkinggame@gmail.com',
    phone: undefined,
  },

  /** Wer die Dateien ausliefert. */
  hosting: {
    label: 'Hosting der Webseite',
    provider: 'GitHub Inc., 88 Colin P. Kelly Jr. Street, San Francisco, CA 94107, USA',
    data: 'IP-Adresse, Datum und Uhrzeit des Abrufs, aufgerufene Datei, übertragene Datenmenge, Browser- und Betriebssystemkennung',
    purpose: 'Technische Auslieferung der Seite und Abwehr von Angriffen',
    legalBasis:
      'Art. 6 Abs. 1 lit. f DSGVO – berechtigtes Interesse an einem sicheren, funktionsfähigen Angebot',
    region: 'Weltweites CDN, Serverstandort auch außerhalb der EU',
    retention: 'Server-Logs von GitHub, Löschung nach den Fristen von GitHub',
    privacyUrl: 'https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement',
    thirdCountry:
      'USA. GitHub gehört zu Microsoft; Microsoft ist nach dem EU-U.S. Data Privacy Framework zertifiziert (Angemessenheitsbeschluss der EU-Kommission vom 10.07.2023). Ergänzend gelten die Standardvertragsklauseln.',
  },

  /** Alles, was außerhalb des Geräts noch Daten sieht. */
  processors: [
    {
      label: 'Online-Lobby (nur wenn du eine startest oder beitrittst)',
      provider: 'Google Ireland Limited, Gordon House, Barrow Street, Dublin 4, Irland',
      data: 'Spitzname, Avatarfarbe, Getränke-Symbol, Rolle „fährt heute", grobe Pegel-Zone (nüchtern/aufwärmen/sweet spot/grenzbereich), Zeitstempel, zufälliger Gerätecode, Lobby-Code, Spielstand des laufenden Spiels sowie die IP-Adresse der Verbindung. Wenn du ein Profilbild hinterlegt hast: eine verkleinerte Kopie davon (128 × 128 Pixel) mit einer zufälligen Kennung. Für das gemeinsame Album zusätzlich: der öffentliche Teil eines zufälligen Geräteschlüssels, die Kennung des Albums und je Mitspieler eine verschlüsselte Kopie des Album-Schlüssels, die nur dessen Gerät öffnen kann',
      purpose:
        'Damit mehrere Geräte dieselbe Runde sehen und deine Mitspieler dich an deinem Bild erkennen. Das Profilbild liegt einmal in der Datenbank statt in jeder Lobby neu, damit es nicht bei jeder Runde erneut hochgeladen werden muss. Ohne Lobby wird zu Google keine Verbindung aufgebaut – mit einer Ausnahme: Entfernst oder ersetzt du ein schon geteiltes Profilbild, verbindet sich die App sofort, um die alte Kopie zu löschen.',
      legalBasis:
        'Art. 6 Abs. 1 lit. b DSGVO – Durchführung der von dir angeforderten Funktion. Ein Profilbild ist freiwillig: Ohne Bild sehen die anderen deine Initialen.',
      region: 'Firebase Realtime Database, Region europe-west1 (Belgien)',
      retention:
        'Eine Lobby läuft 8 Stunden ab, nachdem das letzte Gerät sie verlassen hat, und wird danach innerhalb einer Stunde gelöscht. Beim Verlassen wird der eigene Eintrag sofort entfernt. Die Kopie deines Profilbilds löscht die App, sobald du das Bild entfernst oder ersetzt (ohne Netz beim nächsten Verbindungsaufbau); taucht sie 90 Tage in keiner Runde auf, wird sie automatisch gelöscht. Lesen kann sie nur, wer ihre zufällige Kennung aus einer gemeinsamen Runde kennt.',
      privacyUrl: 'https://firebase.google.com/support/privacy',
      thirdCountry:
        'Die Daten liegen in der EU. Ein Zugriff durch Google LLC (USA) im Rahmen von Support und Wartung ist nicht ausgeschlossen; Google ist nach dem EU-U.S. Data Privacy Framework zertifiziert, ergänzend gelten die Standardvertragsklauseln.',
    },
    {
      label: 'Gemeinsames Album (nur Bilder, die du in einer Online-Lobby mit der Einwegkamera machst)',
      provider: 'Google Ireland Limited, Gordon House, Barrow Street, Dublin 4, Irland',
      data: 'Je Bild: eine verkleinerte Fassung (höchstens 1080 × 1620 Pixel, meist 100–350 KB), ein Vorschaubild (320 Pixel kurze Kante), 24 grobe Farbflächen für die Wartezeit und die Angaben, wer es gemacht hat (Spitzname, Avatarfarbe, Kennung des Profilbilds) – alles Ende-zu-Ende verschlüsselt (AES-256-GCM). Den Schlüssel haben nur die Geräte der Runde; Google und wir sehen nur verschlüsselte Zeichen. Unverschlüsselt sind lediglich Aufnahme- und Entwicklungszeitpunkt, die Größe der Daten, eine zufällige Kennung je Bild sowie die IP-Adresse der Verbindung',
      purpose:
        'Damit alle aus der Runde am nächsten Morgen sehen und sichern können, was in der Nacht fotografiert wurde – gebündelt nach Person. Die Bilder werden nur von den Geräten derselben Runde geladen und erst nach dem Entwickeln angezeigt.',
      legalBasis:
        'Art. 6 Abs. 1 lit. b DSGVO – Durchführung der von dir angeforderten Funktion. Wer in einer Online-Lobby fotografiert, teilt die Bilder mit dieser Runde; ohne Lobby bleibt jedes Bild ausschließlich auf deinem Gerät. Fotografiere nur Menschen, die damit einverstanden sind.',
      region: 'Firebase Realtime Database, Region europe-west1 (Belgien)',
      retention:
        'Ein Album wird 7 Tage nach seiner Entstehung automatisch gelöscht (spätestens eine Stunde danach, samt aller Bilder). Eigene Bilder kannst du vorher jederzeit aus dem gemeinsamen Album nehmen. Was andere schon auf ihr Gerät gesichert haben, liegt dann bei ihnen.',
      privacyUrl: 'https://firebase.google.com/support/privacy',
      thirdCountry:
        'Die Daten liegen in der EU und sind Ende-zu-Ende verschlüsselt. Ein Zugriff durch Google LLC (USA) im Rahmen von Support und Wartung ist nicht ausgeschlossen, kann aber keine Bildinhalte offenlegen; Google ist nach dem EU-U.S. Data Privacy Framework zertifiziert, ergänzend gelten die Standardvertragsklauseln.',
    },
  ],

  /** Was ausschließlich im Browser bleibt. Wichtig für § 25 TDDDG. */
  localStores: [
    {
      key: 'sdg.player',
      label: 'Profil und Trink-Log',
      content:
        'Spitzname, Avatarfarbe, ein selbst gewähltes Profilbild, Alter, Geschlecht, Gewicht, optional Körpergröße, Magenfüllung, Zielpegel, gewähltes Getränk, eigene Getränke und die Liste der eingetragenen Schlucke',
      retention: 'Bleibt bis du „Alles zurücksetzen" drückst oder die Browserdaten löschst.',
    },
    {
      key: 'sdg.avatar',
      label: 'Dein geteiltes Profilbild',
      content:
        'Kennung und Schlüssel der Kopie deines Profilbilds in der Datenbank. Nur mit dem Schlüssel kann die Kopie geändert oder gelöscht werden – er verlässt das Gerät ausschließlich zu diesem Zweck.',
      retention: 'Bleibt, solange du ein Profilbild hast, oder bis du die Browserdaten löschst.',
    },
    {
      key: 'sdg.avatar-cache',
      label: 'Profilbilder deiner Mitspieler',
      content:
        'Die kleinen Kopien der Profilbilder, die dir in einer Runde angezeigt wurden, damit sie nicht jedes Mal neu geladen werden.',
      retention: 'Höchstens 30 Bilder; was 30 Tage nicht angezeigt wurde, fliegt raus.',
    },
    {
      key: 'sdg.app',
      label: 'App-Einstellungen',
      content:
        'Darstellung (System, hell oder dunkel), Vibration, Töne, Wasser-Erinnerung, bestätigter Hinweis beim Start, zuletzt gespielte Spiele, Spicy-Schalter je Spiel, Rundenlänge und Aufgaben-Häufigkeit',
      retention: 'Bleibt bis du die Browserdaten löschst.',
    },
    {
      key: 'sdg.nights',
      label: 'Vergangene Abende',
      content:
        'Je Abend: Beginn und Ende, ein frei eingetragener Ort, die Namen und Farben der Anwesenden, die Liste der Schlucke sowie die daraus errechneten Werte (Höchststand, „nüchtern um"). Körperdaten stehen NICHT darin.',
      retention: 'Die letzten 50 Abende; ältere werden automatisch verworfen.',
    },
    {
      key: 'sdg.film',
      label: 'Einwegkamera und Album',
      content:
        'Nur die Angaben ZU den Bildern: Aufnahmezeit, Entwicklungszeitpunkt, Dateiname, der Abend, zu dem sie gehören, und – bei Bildern aus einer Online-Lobby – Kennung und Status der Kopie im gemeinsamen Album. Die Bilder selbst liegen als Dateien im Speicher der App. Ohne Lobby werden sie weder hochgeladen noch ausgewertet; in einer Lobby misst die App vor dem Hochladen nur Schärfe, Belichtung und die groben Farben – für das „Best-of" und die Farbflächen, die bis zum Entwickeln zu sehen sind.',
      retention:
        'Bilder verschwinden mit ihrem Abend – gelöscht, verdrängt oder über „Alles zurücksetzen".',
    },
    {
      key: 'sdg.albums',
      label: 'Gemeinsame Alben',
      content:
        'Ein zufälliges Schlüsselpaar dieses Geräts (damit dir die Runde den Album-Schlüssel verschlüsselt geben kann), die Kennungen und Schlüssel der Alben, an denen du beteiligt warst, und ob du ein Album schon geöffnet hast.',
      retention:
        'Ein Album wird vergessen, sobald es abgelaufen ist (nach 7 Tagen), oder nach einem Tag, wenn sein Schlüssel nie ankam. Das Schlüsselpaar bleibt, bis du die Browserdaten löschst.',
    },
    {
      key: 'sdg.cards',
      label: 'Eigene Karten',
      content: 'Die Karten und Aufgaben, die du selbst zu einzelnen Spielen hinzugefügt hast',
      retention: 'Bleibt bis du sie selbst löschst oder die Browserdaten löschst.',
    },
    {
      key: 'sdg.seen',
      label: 'Schon gesehene Karten',
      content:
        'Eine Liste laufender Nummern, damit derselbe Stapel beim nächsten Mal mit Ungesehenem anfängt. Kein Inhalt, keine Antworten – nur Kennungen.',
      retention: 'Die zuletzt 1000 Einträge; ältere werden automatisch verworfen.',
    },
    {
      key: 'sdg.device-id',
      label: 'Gerätekennung',
      content:
        'Eine zufällige Zeichenfolge, damit dich eine Lobby nach einem Neuladen als denselben Spieler erkennt. Sie hängt an nichts anderem und sagt nichts über dich aus.',
      retention: 'Bleibt bis du die Browserdaten löschst.',
    },
    {
      key: 'sdg.local-players',
      label: 'Mitspieler im Pass-&-Play',
      content:
        'Name, Farbe und die Körperdaten der Gäste, die du auf diesem Gerät angelegt hast: Alter, Geschlecht, Gewicht, optional Körpergröße, dazu Magenfüllung, Zielpegel, Getränk und die Schlucke des Abends. Das sind Gesundheitsdaten ANDERER Personen – trag sie nur mit deren Einverständnis ein.',
      retention: 'Liegt im sessionStorage und verschwindet, sobald du den Tab schließt.',
    },
  ],

  /**
   * Aufsichtsbehörde für Beschwerden nach Art. 77 DSGVO.
   * Zuständig ist die Behörde am Wohnsitz des Verantwortlichen – bitte an das
   * eigene Bundesland anpassen.
   */
  supervisoryAuthority: {
    name: 'Unabhängiges Landeszentrum für Datenschutz Schleswig-Holstein',
    url: 'https://www.datenschutzzentrum.de',
  },
};

/** true, sobald irgendwo noch ein TODO steht. */
export function hasPlaceholders(): boolean {
  return JSON.stringify(LEGAL).includes('TODO');
}

/** Adresse als Zeilen, wie sie im Impressum stehen soll. */
export function addressLines(): string[] {
  const o = LEGAL.operator;
  return [o.name, o.street, `${o.zip} ${o.city}`, o.country];
}
