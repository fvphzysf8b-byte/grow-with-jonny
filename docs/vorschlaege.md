# Vorschläge in „Was hast du gemacht?“ und „Was ist zu tun?“

Code: `action-hints.js`. Alles wird beim Öffnen des Formulars aus vorhandenen Einträgen berechnet und nicht gespeichert.
Höchstens drei Vorschläge, jeder mit Grund. Antippen füllt nur das Formular.

## Neuer Eintrag im Zelt oder an der Pflanze

Reihenfolge:

1. Offene Erinnerungen des Zelts, fällig bis morgen. Beim Sichern werden sie mit dem Eintrag abgehakt. Die Aktion kommt aus der Erinnerung oder aus ihrem Titel. Erinnerungen zu Licht, Reinigung, Nützlingen, Blattkontrolle, Runoff-Messung und Kalibrierung fehlen, weil dieser Eintrag sie nicht beantwortet.
2. Spülen, solange der Drain-EC zu hoch ist (`needsFlush`).
3. Schritte aus dem letzten Run: 2 Tage vor bis 5 Tage nach demselben Phasentag.
4. Eigener Rhythmus: mittlerer Abstand aus mindestens drei Tagen innerhalb von 45 Tagen. Nach dem vierfachen Abstand schweigt der Vorschlag.

Bei einem früheren Datum zählen nur Einträge bis zu diesem Tag.

## Neue Erinnerung

- Schädlingskontrolle: eigener Rhythmus, sonst einmal pro Woche, bei einem offenen Befund alle 3 Tage (Werte aus `docs/nuetzlinge.md`).
- Schritte aus dem letzten Run bis 14 Tage im Voraus, mit dem passenden Datum.
- Trichome prüfen: 14 Tage vor dem Blüteziel, sichtbar ab 21 Tagen davor. Entfällt nach einer Aufnahme in den letzten 7 Tagen.
- Klima nachmessen: letzte Messung höchstens 2 Tage alt und außerhalb des Zielbereichs.
- Umzug: alle Pflanzen im Anzuchtzelt sind im Wachstum und ein Blühzelt ist leer. Das Datum bleibt offen.
- Fotos, Höhe, Dome befeuchten und lüften: eigener Rhythmus.

Ohne gewähltes Zelt stehen die dringendsten Vorschläge aller Zelte mit Zeltnamen da. Was schon als offene Erinnerung vorhanden ist, erscheint nicht.

## Bewusst nicht vorgeschlagen

- Düngen als Erinnerung: Diese Aktion ist auf Wunsch des Nutzers aus neuen Erinnerungen entfernt, entscheidend ist das Topfgewicht.
- Abwehrmittel nach Rhythmus: Spritzen nach festem Kalender fördert Resistenzen (`docs/kombinationen.md`). Eine vorhandene Erinnerung an ein Mittel zählt.

## Schritte aus dem letzten Run

Verglichen werden Netz spannen, Umtopfen und Training. Bezugspunkt ist der Phasenstart der Pflanzen, die zuletzt vor den jetzigen in dieselbe Phase kamen und den Schritt hatten. Tage im Abstand von höchstens 2 Tagen zählen als ein Schritt. Hat der letzte Run einen Schritt zweimal, gilt nach dem ersten Mal der zweite Termin.

## Annahmen

Die Zeitfenster (2, 5, 14, 21 und 45 Tage), das Vierfache des Abstands und die Grenze von drei Vorschlägen sind eigene Festlegungen ohne Quelle.
