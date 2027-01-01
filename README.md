# Pegel — Scientific Drinking Game

> Drink more suffer less.

Eine mobile-first Webapp für Trinkspiele auf Partys. Statt pauschaler „Trink 3 Schlucke"
rechnet die App jede Spielansage auf **Körperdaten und Getränk der einzelnen Person** um —
mit dem Ziel, einen angenehmen Pegel zu erreichen und zu **halten**, statt ihn zu überschreiten.

Ausgelegt auf **2–16 Spieler** (die volle Auswahl ab vier), entweder mit einem geteilten
Handy oder mit einer Lobby, in der jede Person ihr eigenes Gerät benutzt.

> **Pegel 2.0** ist als spielbarer Prototyp dabei: ohne Trinkfokus, mit sieben eigenen Spielen.
> Konzept: [`docs/v2/KONZEPT.md`](docs/v2/KONZEPT.md), starten mit `npm run dev:v2`.

---

## Was drin ist

| Bereich | Status |
|:--|:--|
| Onboarding (Name, Alter, Gewicht, Größe, Magen, Getränk, Zielpegel) | fertig |
| BAC-Engine: Widmark + Watson-Körperwasser + Resorptionsmodell | fertig |
| Individuelle Schluckberechnung pro Spielzug (Pegel erreichen / halten) | fertig |
| Restalkohol-Rechner mit Ampel und „Nüchtern um" | fertig |
| Verlaufs- und Prognosegrafik des Pegels | fertig |
| Lobby über 4-stelligen Code (Firebase Realtime Database) | fertig |
| Pass-&-Play auf einem Handy, inkl. Körperdaten der Mitspieler | fertig |
| 16 Spiele, davon 7 mit „Handy weglegen" | fertig |
| Plugin-System für neue Spiele | fertig |
| Alkoholfreier Modus, Altersprüfung, Wasser-Erinnerung | fertig |
| Dark & Light Mode, installierbar als PWA-Shortcut | fertig |
| Bedienung wie iOS: Wisch zurück, Sheets nach unten wegziehen, schwebende Tab-Leiste aus Glas | fertig |
| Pegel als Glas des eigenen Getränks, das beim Kippen echt schwappt und überläuft | fertig |
| Eigenes SVG-Icon-Set statt Emojis, Monogramm-Avatare | fertig |
| Eigenes Profilbild im Einwegkamera-Look, für die ganze Runde sichtbar | fertig |
| Haptik über die Taptic Engine, wenn die App nativ läuft | fertig |
| QR-Code zum Beitreten, Abend-Rückblick als teilbares Bild | fertig |
| Einwegkamera: 27 Bilder je Abend, sichtbar erst am nächsten Morgen | fertig |
| Gemeinsames Album der Runde: Ende-zu-Ende verschlüsselt, Best-of, nach Person sortiert, einzeln oder gesammelt sichern, nach 7 Tagen gelöscht | fertig |
| Rolle „Ich fahre heute" mit Wasserzähler | fertig |
| Eigene Karten pro Spiel, anonyme Gruppen-Pegelanzeige | fertig |
| Spieleinladung: startet jemand, fragt die App „mitspielen?" | fertig |
| Spicy-Modus je Spiel (ab 18, zuschaltbar) | fertig |
| Meme-Duell: Vorlagen mit Textfeldern, Trittbrett, Reaktionen, Podest, Speichern als Abzug | fertig |

### Die Spiele

| Spiel | Kurz | Handys |
|:--|:--|:--|
| Wahrheit oder Pflicht | Klassiker mit drei Härtegraden und Notausgang | 1 reicht |
| Ich hab noch nie | Handy in die Mitte, alle anderen weg | 1 reicht |
| Wer aus der Runde | Alle zeigen gleichzeitig, meiste Stimmen trinkt | 1 reicht |
| Undercover | Alle kennen dasselbe Wort – eine Person nicht | 1 reicht |
| Ring of Fire | Kings Cup mit virtuellem Kartendeck | 1 reicht |
| Chaos-Roulette | Gruppenaufgaben, Duelle, Bewegung | 1 reicht |
| Wortbombe | Zur Kategorie ein Wort nennen und weitergeben, bevor es knallt – 60 Kategorien, eigene dazu | 1 reicht |
| Tabu Rush | Zwei Teams, 60 Sekunden, verbotene Wörter | 1 reicht |
| Meme-Duell | Vorlage ziehen, Text ins Bild, Meme für Meme abstimmen – 513 Vorlagen, vier Modi, Vorlagenwechsel pro Runde oder Partie | eigene nötig |
| Lückenfüller | Lückentext, Karte legen, der Richter kürt die beste | eigene nötig |
| Schätzfrage | Alle tippen eine Zahl, am weitesten daneben trinkt | eigene nötig |
| Top Ten | Geheime Zahl 1–10, Antworten sortieren | 1 reicht |
| Mäxchen | Würfeln, ansagen, lügen – oder aufdecken | 1 reicht |
| Busfahrer | Vier Fragen, dann die lange Fahrt | 1 reicht |
| Stichmagie | Stiche ansagen und treffen – mit Magier, Narr, Drache, Fee, Bombe & Co. | eigene nötig |
| Wer bin ich | Alle kennen deinen Begriff, nur du nicht – Ja-/Nein-Fragen bis zur Lösung | eigene nötig |

---

## Loslegen

```bash
npm install
npm run dev        # Dev-Server
npm test           # Tests: Engine, alle Spiel-Reducer, Spieleinladung, Haptik
npm run typecheck
npm run build      # Produktions-Build nach dist/
```

Die Firebase-Datenbank ist fest hinterlegt — niemand muss beim ersten Start irgendetwas
eintragen. Für eine eigene Instanz reicht `VITE_FIREBASE_DB_URL=…` in einer `.env.local`.

### Einmalig nötig: Security Rules setzen

Ohne passende Rules verweigert die Datenbank jeden Zugriff und die Lobby bleibt leer.
Die Rules liegen versioniert im Repo:

```bash
npm i -g firebase-tools
firebase login
firebase deploy --only database
```

Details und die Begründung stehen in [`docs/FIREBASE.md`](docs/FIREBASE.md). Ob sich ein
Wechsel zu Supabase lohnt und wie er ohne Ausfall ginge:
[`docs/FIREBASE-VS-SUPABASE.md`](docs/FIREBASE-VS-SUPABASE.md).

### Meme-Duell

Die Meme-Vorlagen liegen als Bilder in `public/memes/` und reisen mit der App, nicht über die
Datenbank. Regeln, Vorlagen ergänzen, Rechtliches und eine Vorschau mit drei simulierten
Handys: [`docs/MEME-DUELL.md`](docs/MEME-DUELL.md).

---

## Wie die Berechnung funktioniert

Kurzfassung — ausführlich in [`docs/WISSENSCHAFT.md`](docs/WISSENSCHAFT.md).

1. **Verteilungsfaktor r** aus Geschlecht — oder, wenn die Körpergröße bekannt ist, aus dem
   Körperwasser nach **Watson** (`r = TBW / kg / 0,806`). Das ist deutlich individueller als
   die pauschalen Tabellenwerte.
2. **Resorption**: Alkohol wirkt nicht sofort. Jeder Drink steigt exponentiell ins Blut
   (τ = 14/22/32 Minuten je nach Magenfüllung). Ohne das würde die App direkt nach einem Shot
   viel zu viel anzeigen — und eine Minute später viel zu wenig.
3. **Abbau** mit 0,15 ‰/h für die Live-Anzeige, mit **0,10 ‰/h** für alle Sicherheitsaussagen
   („nüchtern um", Fahr-Check). Im Zweifel lieber zu spät grün als zu früh.
4. **Schluckberechnung**: Der noch nicht resorbierte Alkohol zählt bereits als getrunken.
   Deshalb bekommt niemand direkt nach einem Shot noch einen hinterher.
5. **Deckel**: Über dem Zielpegel gibt es 0 Schlucke, und ein harter Deckel bei 0,8 ‰
   überschreibt jede Spielansage.

Ergebnis einer simulierten 3-Stunden-Runde (alle 12 Minuten eine Ansage, Ziel 0,4 ‰):

```
Max   (85 kg, Bier)     4 → 4 → 4 → 4 → 4 → 2 → 2 → 1 Schlucke   55 g   0,33 ‰
Lisa  (60 kg, Cocktail) 1 → 1 → 1 → 1 → 1 → 1 → 1 → 1 Schlucke   31 g   0,34 ‰
Nina  (55 kg, Shots)    1 → 1 → 0 → 1 → 0 → 0 → 0 → 0 Shots      32 g   0,29 ‰
```

Alle drei landen bei rund 0,3 ‰ und bleiben dort — mit sehr unterschiedlichen Mengen.
Dass der Wert leicht unter dem Ziel von 0,4 ‰ liegt, ist Absicht: dosiert wird gegen den
Pegel *inklusive* dessen, was noch im Magen liegt.

---

## Spicy-Modus

Neun Spiele haben zusätzliche, deutlich freizügigere Inhalte. Sie liegen bewusst
hinter einem eigenen Schalter im Spieldetail und nicht hinter einem vierten Härtegrad:
das ist eine Frage des Inhalts, nicht der Menge. Der Schalter ist erst ab 18 sichtbar,
gilt pro Spiel und bleibt aus, bis ihn jemand umlegt. Kneifen bleibt in jedem Fall möglich.

---

## Neues Spiel hinzufügen

Ein reines Kartenspiel ist **eine Datei**:

```ts
// src/games/mein-spiel/index.ts
import { createCardGame } from '../card-engine/createCardGame';

export const meinSpiel = createCardGame({
  id: 'mein-spiel',
  name: 'Mein Spiel',
  tagline: 'Kurzbeschreibung',
  icon: 'target',
  accent: 'var(--teal)',
  minPlayers: 3,
  maxPlayers: 16,
  duration: '10-20 Min',
  intensity: 2,
  tags: ['handy-weg'],
  howTo: ['Regel 1', 'Regel 2'],
  actor: 'turn',
  baseSips: 3,
  drink: 'actor',
  cards: [{ text: 'Erste Karte', heat: 1 }],
});
```

Dann eine Zeile in `src/games/registry.ts`. Übersicht, Filter, Lobby, Spielbildschirm,
Trinkansagen und Statistik ziehen sich alles Weitere aus der Definition.
Für Spiele mit eigener Mechanik siehe [`docs/SPIEL-HINZUFUEGEN.md`](docs/SPIEL-HINZUFUEGEN.md).

---

## Datenschutz in einem Satz

Name, Alter, Gewicht, Größe, das Original des Profilbilds und das komplette Trink-Log
liegen ausschließlich im `localStorage` des Geräts; die Fotos des Abends liegen daneben im
Dateisystem der App. In eine Lobby gehen nur Spitzname, Avatarfarbe, das Symbol des
Getränks, die Rolle „fährt heute", die grobe Pegel-**Zone** und — wer eines hat — die
Kennung einer 128-Pixel-Kopie des Profilbilds, die einmal unter `avatars/` liegt. Nie ein
Promillewert. Gesundheitsdaten verlassen das Gerät nie; deshalb rechnet jedes Gerät seine
eigene Schluckzahl selbst aus. Fotos, die in einer Online-Lobby entstehen, gehen
Ende-zu-Ende verschlüsselt ins gemeinsame Album der Runde und werden nach 7 Tagen gelöscht
(Details in [docs/FIREBASE.md](docs/FIREBASE.md)).

## Disclaimer

Alle Werte sind Schätzungen. Individuelle Faktoren (Medikamente, Krankheit, Müdigkeit,
Ernährung, Tagesform) verändern die Wirkung von Alkohol erheblich. Diese App ersetzt keine
medizinische Beratung und ist kein Messgerät. **Fahre niemals unter Alkoholeinfluss.**
