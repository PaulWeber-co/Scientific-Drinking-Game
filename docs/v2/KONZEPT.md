# Pegel 2.0 – Konzept

Stand 1. Januar 2027. Der Prototyp dazu liegt in `src/v2`, die veröffentlichte App ist unverändert.

```bash
npm run dev:v2      # http://localhost:5174/v2.html
npm run build:v2    # dist-v2/pegel-2.html – eine Datei, läuft überall
```

## Die Idee in einem Satz

**Pegel misst nicht mehr, wie viel ihr getrunken habt, sondern wie viel ihr euch traut.**

Der Name, das Wasser und der Grundgedanke bleiben: langsam hochkommen, den richtigen Punkt halten,
nicht überschreiten. Dosiert wird jetzt Mut. Auf dem Startbildschirm zieht die Runde das Wasser
hoch, und dieser Stand entscheidet, welche Karten kommen:

| Pegel | Zone | Was kommt |
|:--|:--|:--|
| 0–19 | Knöcheltief | zum Warmwerden |
| 20–39 | Knietief | leicht peinlich |
| 40–59 | Hüfthoch | ihr erfahrt Dinge übereinander |
| 60–79 | Brusthoch | wie Hüfthoch, für längere Abende |
| 80–100 | Land unter | ab 18, erst nach Rückfrage |

Mit jeder Runde steigt der Pegel von allein ein Stück, aber höchstens eine Zone über das, was die
Runde eingestellt hat. Nach jeder Runde kann ihn jede Person mit einem Tipp senken, ohne Begründung.

## Warum der Trinkfokus weg muss

Apples Richtlinien nennen Trinkspiele beim Namen. Guideline 4.3(b), gelesen am 1. Januar 2027:

> Other kinds of apps, such as drinking games, Kama Sutra, fart, and burp apps, are mediocre,
> low-quality, or low-effort and do not add value to the App Store. Repeated submissions of this
> kind may lead to removal from the Apple Developer Program.

Dazu 1.4.3 (kein Anreiz zu übermäßigem Alkohol). Es geht also nicht nur um eine Ablehnung, sondern
um den Entwickler-Account. Quelle: <https://developer.apple.com/app-store/review/guidelines/>

Nebenbei fällt mit dem Trinken alles weg, was die App schwer gemacht hat: Gewicht, Größe,
Geschlecht, Getränke, Promille, Fahrtauglichkeit. Beim ersten Start fragt sie nur noch Vornamen.

## Die sieben Spiele

Jedes braucht genau ein Handy und benutzt den Pegel als Spielmechanik, nicht als Deko. Die Spalte
rechts sagt ehrlich, worauf die Idee aufbaut. Ganz ohne Vorbild ist kein Partyspiel.

| Spiel | So läuft es | Was daran neu ist | Baut auf |
|:--|:--|:--|:--|
| **Schmerzgrenze** | Eine Aufgabe, der Preis steigt von 1 auf 20. Wer zuerst auf seinen Namen schlägt, macht es für diesen Preis. Läuft es über, machen es alle. | Niemand wird gezwungen, und trotzdem macht es am Ende jemand. Pokern ersetzt Gruppenzwang. | Wahrheit oder Pflicht, Auktion |
| **Dunkelziffer** | Alle antworten geheim mit Ja oder Nein. Gezeigt wird nur die Zahl. | Ein Phantom stimmt per Münzwurf mit. Dadurch ist nie jemand überführt, und alle antworten ehrlicher. | Ich hab noch nie, anonyme Umfragen |
| **Eins zu spät** | Quiz, bei dem man immer auf die vorige Frage antwortet. | Die Fragen sind so verkettet, dass die richtige Antwort auf die neue Frage furchtbar klingt. | n-back-Test, britische Sketche |
| **Halbscharf** | Die Gruppe stellt eine Szene, macht ein Sofortbild, eine Person rät, während es sich entwickelt. | Das Entwickeln ist die Uhr. Früh raten bringt mehr. | Scharade, eure Sofortbildkamera |
| **Fremdbild** | Eine Person stellt heimlich ein, wie sie sich sieht. Dann stellt die Runde ein, wie sie sie sieht. | Es geht um den Abstand zwischen Selbstbild und Fremdbild. | Skalenspiele |
| **Bis zum Hals** | Rede dich aus einer absurden Lage heraus, während das Wasser steigt. | Nur das Lachen der anderen senkt es. Das Handy hört zu. | Improtheater |
| **Klugscheißer** | Vortrag zu einer seltsamen Frage. Die echte Antwort hat man nur manchmal. | Man spielt Wissen vor, statt es aufzuschreiben. Danach wissen alle die Wahrheit. | Lügenlexika |

Dazu **Treiben lassen**: Die App wählt acht Runden lang selbst, nie dasselbe Spiel zweimal
hintereinander. Am Ende steht das Protokoll.

## Sofortbilder statt Album

Die Kamera bleibt, der Server geht. Bilder entstehen im Spiel, liegen nur auf dem Handy, und das
**Protokoll** macht aus dem Abend ein Bild zum Teilen: Punkte, Befunde („Tom macht’s am
billigsten“), die letzten drei Sofortbilder. Verschlüsselung, Ablaufdatum, Aufräum-Job und
Speicherkosten entfallen. Die Runde bekommt das Bild über den normalen Teilen-Dialog.

## Gestaltung

Was vorher nach KI aussah: erzeugte Fotos, oranges Glühen auf Fast-Schwarz, Verläufe auf Avataren,
Karten mit Haarlinie, dieselbe Kachel überall. Dagegen helfen Regeln, nicht Geschmack:

1. Flächen sind einfarbig und reichen bis an die Kante. Ein Test schlägt an, sobald in `src/v2` ein
   Farbverlauf auftaucht.
2. Wasser ist das einzige Material. Regler, Uhr, Punktestand, Bildschirmwechsel: alles steigt oder
   sinkt. Die Wellen sind gerechnet, nicht gezeichnet.
3. Große Wörter füllen ihre Zeile. Die Schrift Anybody lässt sich in der Breite dehnen, deshalb
   sieht „Jo“ genauso plakativ aus wie „Schmerzgrenze“.
4. Jedes Spiel hat zwei eigene Farben und ein kleines Zeichen, das vormacht, was passiert.
5. Nur das Sofortbild hat Papier, Schatten und Handschrift.
6. Kleiner Text steht nie dort, wo die Wasserlinie hinkommt.

## Was aus Pegel 1 wird

| Teil | Vorschlag |
|:--|:--|
| Promille, Getränke, Trink-Log, Fahrer-Rolle | raus |
| Geteiltes Album samt Firebase-Regeln und Aufräum-Job | raus |
| Lobby für mehrere Handys | behalten, später wieder anschließen (Dunkelziffer und Klugscheißer gewinnen damit am meisten) |
| Glas-Physik | ruht. Guter Kandidat für ein achtes Spiel: das volle Handy waagerecht durch den Raum tragen |
| Wer bin ich, Undercover, Busfahrer, Ring of Fire, Mäxchen | bekannte Spiele; höchstens als Regal „Klassiker“ |
| Tabu Rush | raus: TABU ist eine Marke von Hasbro (siehe `docs/RECHTLICHES.md`) |
| Stichmagie | vor dem Store prüfen: sehr nah an „Wizard“ von Amigo |
| Meme-Duell | nur mit eigenen Bildern, die Vorlagen sind nicht lizenziert |

## Was der Prototyp noch nicht beweist

- **Gespielt hat ihn noch niemand.** Alle Spiele laufen von Anfang bis Ende, aber ob sie zünden,
  zeigt erst ein Abend. Die Zeiten und Punkte sind Startwerte (`src/v2/logic/rules.ts`).
- **Das Lachen** wird nur an der Lautstärke erkannt: lauter als die redende Person. In einem lauten
  Raum kann das danebenliegen, dann hilft Tippen.
- **Mikrofon und Live-Kamera** brauchen HTTPS oder die native App. Im eingebetteten Link springen
  Tippen und die Foto-Auswahl ein.
- Zu „Land unter“ gehört eine passende Alterseinstufung im Store.
- Karten: 211 insgesamt. Für den Store sollten es je Spiel eher 100 und mehr sein.
