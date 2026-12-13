# Icon-Briefing: Lager, Bestellliste, Filter und Growraum-To-dos (13.12.2026)

Der Nutzer lässt diese Icons von **ChatGPT** erstellen. Diese Datei ist der Auftrag dafür.
Sie ändert nichts an der App. Erst wenn die Bilder fertig sind, werden sie wie unten beschrieben eingebunden.

- `vorschlag-uebersicht.png`: wo heute welches Symbol steht und was stattdessen kommen soll
- `stil-referenz-vorhandene-icons.png`: 16 vorhandene App-Icons als Stilvorlage (alle 58 liegen in `assets/icons/`)

## Stil (gilt für alle neuen Icons)

- Weich plastisch, leicht glänzend, freundliche kompakte Proportionen, wie die vorhandenen Icons in `assets/icons/`.
- Warme Pastelltöne, Salbeigrün als Akzent, Elfenbein, Holzbraun, sanftes Grau. Ein kleines grünes Blatt als Wiedererkennung ist erwünscht.
- Ein Motiv pro Bild, **keine Schrift**, keine Rahmen oder Kacheln, kein Boden, kein Schlagschatten außerhalb des Motivs.
- Auch bei 28 px noch klar erkennbar: einfache, kräftige Silhouette.
- Transparenter Hintergrund. Lieferung als **128 × 128 px WebP** mit Alpha, Motiv mittig, wenig Rand.

## Abgrenzung zu vorhandenen Icons (wichtig)

| Vorhanden | Motiv | Darf nicht verwechselt werden mit |
|---|---|---|
| `plan` | Klemmbrett mit Haken | Growraum-To-dos → **kein Klemmbrett** |
| `archive` | Karton mit Blatt-Etikett | Lager → **kein Karton**, sondern Regal |
| `defense` | Sprühflasche mit Schild | Reinigung → **keine Sprühflasche**, sondern Eimer + Schwamm |
| `import` | Ordner mit Pfeil | Wareneingang → **kein Ordner** |
| `tools` | Schraubenschlüssel + Schraubendreher | bleibt für Ausrüstung/Montage |

## Pflicht: heute doppelt belegt

| Schlüssel / Dateiname | Motiv | Ersetzt heute | Wo im Code |
|---|---|---|---|
| `shopping.webp` | Geflochtener Einkaufskorb mit grüner Düngerflasche und kleinem Coco-Sack | 📋 (zeigt das Düngeplan-Klemmbrett) | `index.html` Mehr-Liste `[data-inventory-link]`; Kopf „Inventar & Bestellliste“; Reiter „Bestellliste“ |
| `roomTodo.webp` | Einzelnes Notizblatt mit drei grünen Haken, kleiner Besen angelehnt | 🔧 (zeigt Ausrüstung) | `index.html` Mehr-Liste `[data-room-link]`; Kopf „Growraum-To-dos“ |
| `stockIn.webp` | Kleines Holzregal mit Flaschen, grüner Pfeil zeigt hinein | 📥 (zeigt Backup importieren) | `inventory.js` Knopf `[data-receive]` „Ins Lager übernehmen“ |

## Empfohlen: Bereiche ohne eigenes Bild

| Schlüssel / Dateiname | Motiv | Wo |
|---|---|---|
| `stock.webp` | Helles Holzregal, zwei Böden mit Düngerflaschen und einem Sack | Reiter „Lager“, Lagerkarten, Kennzahl „Lagerartikel“ |
| `stockPlace.webp` | Ein Regalfach mit grünem Standort-Pin davor | Reiter „Lagerplätze“, „Allgemeiner Bestand“, Platzfilter |
| `clean.webp` | Blauer Eimer mit Seifenschaum und gelbem Schwamm | To-do-Bereich „Reinigung“; Erinnerung „Trockenzelt reinigen“ (heute Blitz `action`, `index.html` `if(a==='clean')`) |
| `substrate.webp` | Aufrecht stehender offener Sack mit brauner Kokosfaser, grünes Blatt-Etikett | Lagerkategorie „Substrat“ |
| `reorder.webp` | Einkaufskorb wie `shopping`, mit kleinem rotem Ausrufe-Punkt oder Plus | Neuer Hinweis „Nachkaufen“ (heute Platzhalter 🛒 in `inventory.js` `stockReminderRows`, Knopf `[data-reorder]`) |

## Optional

| Schlüssel / Dateiname | Motiv |
|---|---|
| `stockTransfer.webp` | Zwei kleine Regalfächer, geschwungener grüner Pfeil von links nach rechts (Umbuchung) |
| `tidy.webp` | Zwei gestapelte Kunststoffboxen mit Etiketten (To-do-Bereich „Ordnung“) |

## Schon vorhanden, nur zuordnen

`filter` Aktivkohlefilter · `fan` Belüftung · `tools` Montage und Lager-Zubehör · `feed` Dünger · `enzyme` Zusätze · `defense` Abwehrmittel · `transplant` Töpfe · `note` Sonstiges

## Prompt-Vorschlag für ChatGPT (ein Sprite-Sheet)

> Erzeuge ein transparentes Sprite-Sheet mit genau 3 Spalten und 3 Reihen, NEUN getrennte App-Icons, alle Zellen gleich groß, großzügiger transparenter Abstand. Stil wie das angehängte Referenzbild (vorhandene App-Icons): weich plastisch, leicht glänzend, warme Pastelltöne, Salbeigrün als Akzent, freundliche kompakte Proportionen. Keine Schrift, keine Rahmen, kein Boden, keine Schatten außerhalb der Icons, bei 28 px erkennbar. Das Referenzbild gibt NUR den Stil vor, keine Motive kopieren.
> Reihe 1: (1) geflochtener Einkaufskorb mit grüner Düngerflasche und kleinem Coco-Sack; (2) einzelnes Notizblatt mit drei grünen Haken, kleiner Besen angelehnt, kein Klemmbrett; (3) kleines Holzregal mit Flaschen, grüner Pfeil zeigt hinein.
> Reihe 2: (4) helles Holzregal mit zwei Böden, Düngerflaschen und ein Sack, kein Karton; (5) ein Regalfach mit grünem Standort-Pin davor; (6) blauer Eimer mit Seifenschaum und gelbem Schwamm, keine Sprühflasche.
> Reihe 3: (7) aufrecht stehender offener Sack mit brauner Kokosfaser und grünem Blatt-Etikett; (8) Einkaufskorb wie (1) mit kleinem rotem Plus-Punkt; (9) zwei kleine Regalfächer mit geschwungenem grünem Pfeil von links nach rechts.

Danach jedes Icon einzeln freistellen, auf 128 × 128 px zuschneiden und als WebP speichern.

## Einbau (für Claude oder Codex, sobald die Bilder da sind)

1. Dateien nach `assets/icons/<schlüssel>.webp` legen.
2. In `assets/icons/provenance.json` je Datei einen Eintrag mit Herkunft „ChatGPT“, Datum und verwendetem Prompt ergänzen.
3. Schlüssel mit deutschem Namen in `PICSART_ICONS` (`index.html`) aufnehmen und die Platzhalter durch `picsartIcon('<schlüssel>','<emoji>')` ersetzen. 📋, 🔧 und 📥 **nicht** global in `PICSART_EMOJI` umbiegen, weil sie anderswo Düngeplan, Ausrüstung und Backup bedeuten. Nur die genannten Stellen gezielt ändern.
4. Jede neue Datei in die `SHELL`-Liste von `sw.js` aufnehmen (offline), `APP_BUILD` und `jonny-vN` gemeinsam hochzählen, `APP_VERSION` erhöhen.
5. Die Zuordnung ist rein visuell: keine gespeicherten Werte, Kategorien oder Nutzertexte verändern.
