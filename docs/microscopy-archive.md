# Trichom-Mikroskopie und Erntearchiv

## Ausgangsstand und Rückfall

Repository `fvphzysf8b-byte/grow-with-jonny`, GitHub Pages vom Branch `claude/growlogs-app-clone-doqfj1`. Ausgangscommit `5bc3791`, Version 1.0.35. Der lokale Branch `backup/pre-microscopy` hält den unveränderten Stand. Vor einer späteren Freigabe empfiehlt sich ein Export aus der angemeldeten App, der auch die vorhandenen Bilder enthält. In dieser Arbeitsumgebung wurden keine echten Nutzerdaten gelesen oder geändert.

Die App ist eine statische JavaScript-PWA mit IndexedDB (`items`, `photos`, `outbox`), Service Worker und optionaler Supabase-Synchronisierung. Metadaten liegen als JSON in `items`; Fotos werden über authentifizierte Requests in `photos/<Benutzer-ID>/<Bild-ID>.jpg` gespeichert. Der alte Pfadname bleibt aus Kompatibilitätsgründen bestehen, der MIME-Typ wird mitgeschickt. Pflanzen sind über IDs mit Tagebuch- und Erntelog-Einträgen verbunden. Der Abschluss markiert Pflanzen als archiviert; die vorhandenen Erträge werden aus den Erntelogs gelesen. Im Repository ist keine ausführbare Notion-Anbindung erkennbar.

## Umsetzung

Separate `microscopy`- und `harvestArchive`-Datensätze im bestehenden JSON-Speicher. Foto-IDs stehen zusätzlich in `photos`, damit Export und Referenzschutz greifen. Originaldateien bleiben unverändert, Vorschaubilder sind separate kleine JPEGs. Lokal werden Fotos, Datensätze und Sync-Warteschlange gemeinsam geschrieben. Abschlussdaten und Pflanzenarchivierung erfolgen in derselben Transaktion. Ältere Archivpflanzen werden ohne Migration angezeigt und können ihre Abschlussdokumentation ergänzen. Ein Durchlauf wird aus dem bestehenden Erntelog abgeleitet, sofern dieser vorhanden ist.

## Freigabe und Cloud-Prüfung

Keine SQL-Migration und keine neuen Dienste. Die Live-Policies sind nicht im Repository dokumentiert. Vor Deployment mit einem freigegebenen Testkonto prüfen, dass der Bucket `photos` privat ist, Storage-Regeln Zugriff auf den eigenen UID-Ordner begrenzen und `items` per RLS nach `auth.uid()` getrennt ist. Zusätzlich Uploadgrenzen, Wiederabruf nach Login, iPhone-Kamera und reale Pinch-Gesten prüfen. Ohne Konto bleiben Bilder lokal und exportierbar. Notion erhält keine Bildkopien.

## Bedienung und Prüfung

- Pflanze öffnen → **Trichom-Mikroskopie** → **Aufnahmen**. Externe Mikroskope werden über gespeicherte Bilddateien eingebunden oder am Rechner direkt über **Live-Mikroskop**: Der Browser nutzt das USB-Mikroskop wie eine Webcam (UVC), jede Aufnahme landet mit der vollen Bildgröße der Kamera als JPEG im Formular und wird erst mit „Sichern“ gespeichert. Voraussetzung sind HTTPS und die Kamera-Freigabe. Für einen Bildvergleich genau zwei Aufnahmen markieren. Die Großansicht bietet Pinch-Zoom, Schaltflächen zum Zoomen, Verschieben des gezoomten Bilds und Originaldownload.
- **Abschließen** öffnet die Abschlussdokumentation. Bestehende Bilder oder neue Dateien können als Hauptbilder ausgewählt werden. Im Archiv lassen sich die Bildauswahl und Notizen später ergänzen, frühere Hauptbilder bleiben in der Historie.
- Unter **Curing-Chargen** und im **Archiv** stehen die Aufnahmen zusätzlich je Sorte. Ein Tipp öffnet die Großansicht.
- `TEST_FILTER=Microscopy node checks/code-review.cjs` prüft die Erweiterung mit isolierten Browserdaten. Der simulierte Cloud-Test prüft Upload-Reihenfolge, Wiederholung nach Fehler und Abruf aus einem Nutzerordner. Die Simulation bestätigt keine produktiven Zugriffsregeln.
