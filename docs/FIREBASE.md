# Firebase Realtime Database

## Warum überhaupt

GitHub Pages ist ein statischer Dateiserver: kein serverseitiger Code, keine WebSockets,
keine Datenbank. Onboarding und Alkoholberechnung laufen komplett im Browser und brauchen
das auch nicht. Sobald aber mehrere Handys denselben Spielstand sehen sollen, braucht es
einen Ort, an dem dieser Zustand liegt. Genau das — und nur das — macht Firebase hier.

## Was in der Datenbank landet

```
lobbies/
  A7K2/
    meta/     { code, host, status, gameId, startedBy, startedAt,
                createdAt, updatedAt, expiresAt }
    players/  { <geräteId>: { id, name, color, drinkIcon, driver, zone,
                              joinedAt, lastSeen, online, avatar, pub } }
    game/     { id, startedAt, state: "<JSON-String>" }
    inbox/    { <pushId>: { by, at, action: "<JSON-String>" } }
    keys/     { <geräteId>: { p, r, w } }      ← Album-Schlüssel, je Gerät verpackt
avatars/
  a_<16 Zeichen>/ { img: "data:image/jpeg;base64,…", key, at, seen, p }
albumMeta/
  al_<16 Zeichen>/ { createdAt, expiresAt, kc }
albums/
  al_<16 Zeichen>/
    i/ { ph_<16>: { at, d, m } }   ← Index: Zeiten im Klartext, m verschlüsselt
    t/ { ph_<16>: "<verschlüsselt>" }   ← Vorschaubild
    f/ { ph_<16>: "<verschlüsselt>" }   ← Bild
    o/ { ph_<16>: "<Löschmarke>" }     ← nicht lesbar
```

## Profilbilder

Ein Profilbild liegt **einmal** unter `avatars/<id>`, nicht in jeder Lobby. In der Runde
steht nur die Kennung (`players/<gerät>/avatar`); jedes andere Gerät lädt das Bild ein
einziges Mal und hebt es auf (`sdg.avatar-cache`, höchstens 30 Bilder). Die Kopie ist
128 × 128 Pixel groß, gemessen 4–10 KB je Motiv, höchstens 16.000 Zeichen.

Ohne Konten gibt es keinen Besitzer. Den ersetzt ein Zufallsschlüssel `key`, den nur das
hochladende Gerät kennt:

- Lesen darf jeder nur `img` – und nur, wer die zufällige Kennung (rund 80 Bit) aus einer
  gemeinsamen Runde kennt. `key` liest niemand.
- Anlegen geht nur einmal. Überschreiben, Leeren oder Löschen verlangt einen Nachweis
  `p = key + "." + …`, der sich bei jedem Schreiben ändern muss. Ein alter Nachweis reicht
  nicht, um später unbemerkt mitzuschreiben – die Rules vergleichen gegen den gespeicherten
  Stand, und `newData` enthält den alten Nachweis unverändert.
- Ersetzt oder entfernt jemand sein Bild, leert das Gerät die alte Kopie sofort (`img`
  wird gelöscht). Ganz entfernt der stündliche Aufräumer Einträge, deren `seen` 90 Tage
  zurückliegt; das Gerät meldet `seen` höchstens einmal am Tag, wenn es in einer Runde ist.

Ältere App-Stände schreiben ihr Bild noch nach `lobbies/<code>/avatars/<gerät>`. Die Rule
dafür bleibt, und neue Stände lesen es weiter, bis keine alten mehr unterwegs sind.

## Gemeinsames Album

Fotografiert jemand in einer Online-Lobby mit der Einwegkamera, landet eine Kopie des Bilds
im gemeinsamen Album der Runde. Am nächsten Morgen (Entwicklungszeit, Standard 9 Uhr) sieht
jedes Gerät alle Bilder, gebündelt nach Person, und kann einzelne oder mehrere sichern.

**Ende-zu-Ende verschlüsselt.** Der Host würfelt beim ersten Verbinden einen Album-Schlüssel
(AES-256-GCM) und die Kennung `meta/album`. Jedes Gerät legt einmal ein Schlüsselpaar
(ECDH P-256) an und veröffentlicht nur den öffentlichen Teil als `players/<gerät>/pub`. Wer
den Album-Schlüssel hat, verpackt ihn für jedes andere Gerät einzeln (ECDH + HKDF + AES-GCM)
nach `keys/<gerät>`; `r` sagt, für welchen öffentlichen Schlüssel. In der Datenbank liegt
der Album-Schlüssel also nie im Klartext – auch Google und wir sehen nur Zeichensalat.
`albumMeta/<id>/kc` ist ein verschlüsseltes Prüfmuster: Damit erkennt ein Gerät, ob ein
ausgepackter Schlüssel zum Album passt, bevor es damit hochlädt.

Jedes verschlüsselte Stück ist per AAD an Album, Art (`m`/`t`/`f`) und Bild gebunden; ein
Vertauschen von Bild und Vorschau oder ein Umkopieren in ein anderes Album scheitert beim
Entschlüsseln. Im Klartext stehen nur Aufnahme- (`at`) und Entwicklungszeit (`d`), damit die
App ohne Schlüsselprüfung sortieren und „entwickelt um …" anzeigen kann.

**Größe und Verkehr.** Hochgeladen wird *nicht* das lokale Bild mit Filmkorn: Korn ist
Rauschen und kostet beim JPEG 20–60 % mehr. Hoch geht die gleiche Aufnahme ohne Korn
(1080 × 1620, JPEG 0,8, gemessen 100–350 KB, hart begrenzt auf 1,1 MB) plus ein Vorschaubild
(320 Pixel kurze Kante, 13–45 KB). Das Korn kommt beim Sichern auf dem Gerät wieder drauf.
Base64 macht daraus rund ein Drittel mehr. Die Albumansicht lädt erst nur die Vorschauen
(z. B. 54 Bilder ≈ 2 MB) und ein großes Bild erst beim Öffnen oder Sichern.

Ein Film hat 27 Bilder **für die ganze Runde** (jedes Gerät bekommt seinen Anteil), bis zu
40 Rollen sind möglich. Typisch sind 27–54 Bilder je Abend, also 10–25 MB je Album.

**Ansicht.** Das Album erzählt einen Film: Bis zur Entwicklung trocknen die Abzüge draußen
auf der Leine, der Himmel zeigt die echte Uhrzeit, und wenn das Album aufgeht, geht die Sonne
auf. Auf dem Papier liegen bis dahin nur 24 grobe Farbflächen je Bild. Sie reisen
verschlüsselt im Verzeichnis mit (`tone`, 96 Zeichen); das Vorschaubild lädt vor der
Entwicklung niemand. An den Datenbankregeln ändert das nichts. Beim ersten Öffnen danach rollt
der Film auf dem Leuchttisch ab, die fertigen Bilder ziehen vorbei. Danach
das Best-of als Vergrößerung mit Streifen und alle Bilder als Kontaktbogen je Person.
Zum Ansehen ohne Party: `#/album/geteilt/demo-labor` und `#/album/geteilt/demo`.

**Bild zurücknehmen.** Beim Hochladen legt das Gerät unter `o/<bild>` eine zufällige
Löschmarke ab, die niemand lesen kann. Löschen von `i`, `t` und `f` geht nur, wenn im selben
Schreibvorgang `x/<bild>` mit genau dieser Marke gesetzt wird.

**Rules in Kürze.** `albumMeta/<id>` wird einmal angelegt (`expiresAt` höchstens 8 Tage
voraus) und ist danach unveränderlich. In `albums/<id>` darf nur neu geschrieben werden,
solange `albumMeta/<id>/expiresAt` in der Zukunft liegt; Bild höchstens 1,6 Mio., Vorschau
150.000 Zeichen. Lesen kann man den Index `i` nur mit der Album-Kennung, `t`/`f` nur einzeln
mit Bildkennung. `meta/album` in der Lobby ist write-once.

`startedBy` trägt die Spieleinladung: wechselt `status` auf `playing`, bekommen alle
anderen Geräte ein „X hat gestartet – mitspielen?" statt selbst suchen zu müssen.

`zone` ist bewusst grob: `sober`, `warmup`, `sweet`, `edge` oder `over` – fünf Stufen, kein
Zahlenwert. Daraus baut die Lobby die anonyme Gruppenanzeige. `driver` markiert die Person,
die den Heimweg übernimmt, damit ihr niemand nachschenkt.

**Nicht** in der Datenbank: Alter, Gewicht, Größe, Geschlecht, Zielpegel, Trink-Log,
Promillewerte. Diese Daten liegen ausschließlich im `localStorage` des jeweiligen
Geräts. Deshalb berechnet auch jedes Gerät seine eigene Schluckzahl selbst — auf dem
Bildschirm der anderen steht nur „sieht seine Menge auf dem eigenen Handy".

## Warum der Spielstand ein JSON-String ist

Die Realtime Database kennt weder leere Arrays noch leere Objekte: sie speichert beides als
`null` und entfernt `null`-Einträge auch aus Arrays. Ein leergespieltes Kartendeck (`[]`)
käme also als `null` zurück und würde jeden Reducer zerlegen. Als String bleibt der Zustand
exakt so, wie ihn der Reducer erzeugt hat (`encodeState` / `decodeState` in
`src/features/party/PartyContext.tsx`).

## Wer schreibt was (Host-Autorität)

Es gibt genau eine Instanz, die den Reducer ausführt: den Host.

- Alle Clients schreiben ihre Aktionen nach `inbox/`.
- Der Host liest die Inbox, wendet `game.reduce()` an, schreibt den neuen `game/state`
  und löscht die verarbeiteten Einträge.
- Der Host selbst rechnet direkt und spart sich die Runde über die Inbox.

Das hält Zufall (Kartenmischen, Bombentimer) an einer Stelle und verhindert, dass zwei
Geräte gleichzeitig widersprüchliche Zustände schreiben.

**Host-Übergabe:** Meldet sich der Host 45 Sekunden nicht (`lastSeen`), übernimmt der
Spieler mit dem ältesten `joinedAt` per Transaktion. Niemand muss die Runde neu starten,
wenn dem Host das Handy ausgeht.

## Aufräumen

Die Realtime Database kennt kein TTL. Deshalb:

- Jede Lobby trägt `expiresAt` (jetzt + 8 Stunden), das der Host alle 40 Sekunden
  verlängert.
- Die Security Rules verbieten Schreibzugriffe auf abgelaufene Lobbys – auch das Löschen
  und das Neuanlegen unter demselben Code. Eine abgelaufene Lobby bleibt also samt Namen
  und Spielstand liegen, und ihr Code bleibt belegt. `createOnline` behandelt deshalb
  jeden vorhandenen Code als vergeben und würfelt neu.
- Spieler, die länger als drei `PLAYER_STALE_MS` (~4,5 Minuten) still sind, entfernt der
  Host aus der Spielerliste. Kommt das Gerät zurück, trägt es der nächste Heartbeat
  vollständig wieder ein.
- Wer eine Lobby verlässt, nimmt seinen Eintrag mit. Geht die letzte aktive Person, wird
  die ganze Lobby gelöscht.

Profilbilder räumt derselbe stündliche Job auf (`removeStaleAvatars` in
`functions/index.js`, Index `avatars/.indexOn: seen`), ebenso gemeinsame Alben
(`removeExpiredAlbums`, Index `albumMeta/.indexOn: expiresAt`): 7 Tage nach dem Anlegen
sind Bilder und Eintrag weg, höchstens 50 Alben je Lauf. Auf dem Gerät vergisst
`sdg.albums` abgelaufene Alben von selbst.

Lobbys, die niemand verlässt (App einfach zugemacht), bleiben ohne den Job dauerhaft in der
Datenbank. Wirklich leer wird sie nur mit einem [Cloud-Function-Cronjob][cf] auf
`expiresAt` (Blaze-Tarif) oder einem geplanten Skript mit Admin-Zugang – der Admin-Zugang
umgeht die Rules und darf auch abgelaufene Lobbys löschen. Dafür lohnt ein Index:
`"lobbies": { ".indexOn": ["meta/expiresAt"] }`.

[cf]: https://firebase.google.com/docs/functions/schedule-functions

## Security Rules setzen (einmalig, sonst geht die Lobby nicht)

```bash
npm i -g firebase-tools
firebase login
firebase deploy --only database        # nutzt firebase.json + database.rules.json
```

Alternativ in der Firebase-Konsole unter **Realtime Database → Regeln** den Inhalt von
`database.rules.json` einfügen und veröffentlichen.

### Was die Rules tun

- `.read` / `.write` sind auf oberster Ebene **aus**. Nur unterhalb von `lobbies/<CODE>`
  wird gearbeitet, und nur wenn der Code dem Muster `[A-Z0-9]{4,6}` entspricht.
- Schreiben ist gesperrt, sobald `meta/expiresAt` in der Vergangenheit liegt.
- `expiresAt` darf höchstens 12 Stunden in der Zukunft liegen — niemand kann eine Lobby
  dauerhaft blockieren.
- Feldweise Validierung: Namen maximal 24 Zeichen, Getränke-Symbol maximal 24, Zone
  maximal 12, keine unbekannten Felder (`$other: false`).

### Was die Rules bewusst nicht tun

Es gibt keine Authentifizierung. Wer einen gültigen Lobby-Code errät, kann mitlesen und
mitschreiben. Bei vier Zeichen aus 32 Symbolen sind das rund eine Million Kombinationen —
für eine Party unter Freunden ausreichend, für sensible Daten nicht. Genau deshalb liegen
in der Lobby ausschließlich Spitzname, Emoji und Spielzustand.

Wenn das später härter werden soll: anonyme Firebase-Auth einschalten (`signInAnonymously`),
in den Rules `auth != null` verlangen und `players/$playerId` an `auth.uid` binden. Der
Client bräuchte dann zusätzlich den Web-API-Key in `src/lib/firebase.ts`.

## Update auf Profilbilder und gemeinsames Album

Die Regeln in `database.rules.json` kommen nur dazu, keine fällt weg. Die gerade
veröffentlichte App läuft also auch mit den neuen Regeln weiter – deshalb zuerst die
Regeln, dann den Aufräum-Job, dann die App.

```bash
firebase deploy --only database       # Regeln + Indizes (avatars.seen, albumMeta.expiresAt)
(cd functions && npm install)
firebase deploy --only functions      # cleanupLobbies: Lobbys, Profilbilder, Alben
```

Ohne CLI gehen nur die Regeln: Konsole → Realtime Database → Regeln → Inhalt von
`database.rules.json` einfügen → Veröffentlichen. Der Aufräum-Job braucht die CLI und den
Blaze-Tarif; ohne ihn würden Alben nie gelöscht und die Datenschutzerklärung stimmte nicht.

Neu in den Regeln:

| Pfad | Wofür | Wer darf was |
|:--|:--|:--|
| `lobbies/<code>/meta/album` | Kennung des Albums | einmal setzen, nie ändern |
| `lobbies/<code>/players/<id>/avatar`, `…/pub` | Profilbild-Kennung, öffentlicher Geräteschlüssel | wie die übrigen Spielerfelder |
| `lobbies/<code>/keys/<id>` | Album-Schlüssel, für ein Gerät verpackt | feste Felder `p`, `r`, `w` |
| `avatars/<id>` | Profilbilder | lesen nur `img`; ändern nur mit Schlüsselnachweis |
| `albumMeta/<id>` | Ablaufdatum, Prüfmuster | einmal anlegen, höchstens 8 Tage gültig |
| `albums/<id>/i,t,f` | verschlüsselte Bilder | neu nur, solange das Album läuft; löschen nur mit Löschmarke |
| `albums/<id>/o,x` | Löschmarke | `o` liest niemand |

Kontrolle danach: In der Konsole unter Realtime Database → Nutzung stehen Speicher und
Download; unter Functions steht `cleanupLobbies` mit stündlichem Zeitplan. Im
Google-Cloud-Abrechnungskonto lohnt eine Budgetwarnung (z. B. 5 €).

## Kosten

Spark (kostenlos) deckt 100 gleichzeitige Verbindungen, 1 GB Speicher und 10 GB Download
pro Monat ab. Eine Lobby mit 16 Spielern belegt 16 Verbindungen — es können also rund sechs
Partys gleichzeitig laufen. Der Spielzustand liegt im Bereich weniger Kilobyte pro Lobby.

Das gemeinsame Album ist der große Posten. Je Bild liegen rund 350 KB in der Datenbank
(Bild und Vorschau, Base64), je Abend also 10–20 MB, eine Woche lang. Wer das Album
ansieht, lädt alle Vorschauen (1–2 MB) und die großen Bilder, die er öffnet oder sichert –
bei acht Leuten grob 40–80 MB je Party, wenn alle alles sichern bis 150 MB.

Preise (Stand Dezember 2026, firebase.google.com/pricing):

| | Realtime Database | Cloud Storage for Firebase (europe-west1) |
|:--|:--|:--|
| frei | 1 GB Speicher, 10 GB Download/Monat – auch im Blaze-Tarif | in EU-Regionen kein Freikontingent |
| Speicher | 5 $ je GB und Monat | rund 0,02–0,026 $ je GB und Monat |
| Download | 1 $ je GB | rund 0,12 $ je GB |

Grob gerechnet:

| Partys im Monat | Realtime Database | Cloud Storage |
|:--|:--|:--|
| 50 | 0 $ (im Freikontingent) | ~ 0,40 $ |
| 500 | ~ 25 $ | ~ 4 $ |
| 5.000 | ~ 370 $ | ~ 40 $ |

Bis rund 150 Partys im Monat bleibt die Realtime Database kostenlos und ist die einfachste
Lösung. Darüber lohnt der Umzug der Bilddaten (`t`, `f`) nach Cloud Storage in
`europe-west1`: Index, Schlüssel und Verschlüsselung bleiben, wie sie sind, und eine
Lebenszyklus-Regel („nach 8 Tagen löschen") ersetzt das Aufräumen der Bilder. Cloudflare R2
wäre noch günstiger (kein Download-Preis), braucht aber einen zweiten Anbieter mit eigener
Zugriffsprüfung und einen Eintrag in der Datenschutzerklärung.
