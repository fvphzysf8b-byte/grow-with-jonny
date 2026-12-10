# Grow with Jonny

Privates Grow-Tagebuch als installierbare Web-App (PWA) fürs iPhone.
Daten und Fotos liegen auf dem Gerät (IndexedDB) und werden nach der Anmeldung über Supabase zwischen Geräten abgeglichen. Backups über Mehr → Backup exportieren.

**Installation:** Seite in Safari öffnen → Teilen → „Zum Home-Bildschirm“.

## Codeprüfung

`node checks/code-review.cjs` führt die Regressionstests aus. Voraussetzung: Node.js mit Playwright und Chromium; ein abweichender Browserpfad kann über `CHROMIUM_PATH` gesetzt werden.

Die Prüfung arbeitet mit isolierten Browserprofilen und Testdaten. Externe Anfragen, insbesondere an die Cloud-Datenbank, werden blockiert. Geprüft werden Navigation und Layout, Anlegen und Speichern, Erinnerungen einschließlich Abbrechen und Wiederholung, Curing-Zuordnung, Düngereinträge, Backup-Wiederherstellung, IndexedDB-Abbrüche und Offline-Cache-Fehler. Ein Live-Abgleich zwischen angemeldeten Geräten gehört nicht zu dieser Prüfung.
