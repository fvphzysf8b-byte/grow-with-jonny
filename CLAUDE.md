# Grow with Jonny – feste Entscheidungen des Nutzers

Diese Punkte hat der Nutzer ausdrücklich so gewünscht. **Nicht ändern oder „reparieren“**, ohne ihn vorher zu fragen.

## Gießen / Düngen
- Es wird **immer mit Dünger gegossen**. Ein separates „Gießen“ gibt es nicht:
  keine Gießen-/Wasser-Knöpfe (Zelt-Karten, Sofortmaßnahmen, Plus-Menü, Erinnerungen, Aktions-Kacheln).
- Im Eintrag-Formular erscheint beim Düngen **kein** eigener Abschnitt „Wasser“. Die Gießmenge steht seit 2.10 im Düngen-Abschnitt, siehe unten.
  Der Abschnitt `data-sec="water"` ist nur für alte reine Gieß-Einträge sichtbar:
  `acts.has('water') && !acts.has('feed')`.
- pH, EC, Runoff pH und Runoff EC stehen **im Düngen-Abschnitt** unter den Produkten.
- Dünge-Einträge speichern intern weiterhin `acts:['water','feed']` (für pH/EC-Verläufe) – das ist gewollt.
- Nutzerwunsch (26.12.2026): „eine Gießmengenangabe … für die Simulation oder allgemein einfach für die Aufnahme und die Statistik“. Das löst die frühere Regel „keine Wassermenge“ ab. „Gießmenge“ steht beim Düngen und Spülen zwischen pH-Minus und Runoff, als „Liter je Pflanze“ und „Liter für alle“ (`bindPour`): Das getippte Feld gilt, das andere rechnet mit den gewählten Pflanzen mit.
- Die Gießmenge ist freiwillig und nie vorbelegt, „Wie zuletzt“ übernimmt sie nur auf Antippen. Gespeichert wird je Pflanze (`water.amount`), die Summe wird berechnet. Fehlende Mengen nie schätzen, sondern als fehlend zählen.
- Auswertung: Verlauf → Düngung → „Gießmenge“ (Düngen und Spülen getrennt, darunter Gaben, Mittel und Summe), Tagebuch, KI-PDF und der Vergleich mit der Rechnung im Artikel „Gießmenge und Rhythmus“. Auf den Zeltkarten steht sie nicht.
- Die Topf-Simulation nimmt seit 2.10 eingetragene Gießmengen (`event.given`, `data.pour` in `pot3d-data.js`), sonst rechnet sie wie bisher. Kommende Gaben bleiben gerechnet.
- Einheiten für Produkte: ml/L, g/L, % (Pflanzenschutz zusätzlich „Stück“).
- Nährstoff-Mixe haben einen pH-Wert, der beim Laden in den Eintrag übernommen wird.

## Düngepläne
- Düngepläne (`type:'plan'`) mit Stufen je Phase/Woche: Gramm von–bis je Produkt (pro Tank), Ziel-EC in µS/cm, pH.
- Der Athena-Pro-Plan (40 L, Coco) stammt aus dem PDF des Nutzers; EC dort in mS/cm → in der App ×1000.
- „Späte Blüte“ gilt ab Blütewoche 7. Frühe Vegetation = Woche 1–2, normale ab Woche 3 (Annahme, im Plan nicht festgelegt).
- Die bisherigen Nährstoff-Mixe (z. B. „Peters Bloom“) bleiben **parallel** bestehen.
- Beim Düngen gibt es das Feld **Ausgangs-EC** (Leitungswasser). Neue Dünge-Einträge sind vorbelegt mit dem eingestellten **Ausgangs-EC (Standard 500)** und **pH 5,8** (`DEF_ECIN`, `DEF_PH`), auch bei Erinnerungen/Sofortmaßnahmen.
- Reiter im Zelt bleiben farbig gefüllt (Nutzer wollte sie **nicht** neutral).
- Pläne werden Zelten **nur vom Nutzer selbst** zugeordnet – nie automatisch oder per Datenbank zuordnen.
- Ist ein Plan zugeordnet, wechselt die Stufe **automatisch** nach Phase/Blütewoche (so gewollt, bleibt Standard). Auf Wunsch des Nutzers (23.12.2026) lässt sich die Stufe am Zelt und in „Plan wählen“ selbst wählen und jederzeit ändern (`env.stageChoice`). Die Auswahl gilt für diesen Plan und diese Pflanzen bis zur nächsten Phase, danach wieder nach Datum. Phasendaten der Pflanzen ändert sie nicht.
- Im Dünge-Eintrag folgen unveränderte Mengen der gewählten Stufe. Von Hand geänderte und bereits gespeicherte Mengen bleiben stehen, bis „Mengen laut Plan übernehmen“ gedrückt wird.
- Nutzerwunsch (25.12.2026): „Ausgangs Ec einstellen können in die düngerberechnung einfließen lassen“. Die Mengen im Plan gelten für seinen `plan.baseEc`. Weicht das Leitungswasser ab, bleibt der Ziel-EC und die Gramm gleichen den Unterschied aus (`waterStage`, Rechenweg in `docs/mischanleitung.md`). Feste Zusätze (ml/L) ändern sich nicht. Seit 1.8 gilt dieselbe Umrechnung für die Spülmischung, siehe „Spülen als Aktion“. Ohne `baseEc` im Plan wird nicht umgerechnet.
- Der Ausgangs-EC ist **ein** Wert für alle Zelte (Datensatz `tap-water`, `type:'tapWater'`), einstellbar am Zelt und in der Mischanleitung. Ohne eigene Angabe gilt der Wert des Plans, sonst 500. Im Dünge-Eintrag steht das Feld über den Planmengen und gilt nur für diesen Eintrag. Eigene und gespeicherte Mengen bleiben stehen.
- Die Planseite zeigt immer die unveränderten Planmengen. Ab 25 % Abweichung weist die App darauf hin, dass das Nährstoffverhältnis nicht mehr genau passt.
- Nutzerwunsch (25.12.2026): pH-Minus in die Berechnung aufnehmen. Nie aus dem Ausgangs-pH rechnen, denn die Karbonathärte bestimmt den Bedarf. Grundlage ist die letzte gemessene Menge (`acidRef`): aus der Mischanleitung (`tap-water`: `acid`, `acidL`, `acidAt`) oder aus dem Dünge-Eintrag (`water.acid`, `water.acidL`), der neuere Wert zählt. Die Anleitung nennt zuerst 80 %, den Rest beim Einstellen. Ist das Wasser anders als bei der Messung (EC ab 100 µS, pH ab 0,5), nur die Hälfte mit Hinweis. Nie eine Menge ohne eigene Messung nennen. Gründe und Annahmen in `docs/mischanleitung.md`.
- Der Ausgangs-pH (`water.phin`) ist freiwillig und dient nur als Kontrolle. pH-Minus und Ausgangs-pH im Eintrag nicht vorbelegen, außer der pH wurde am selben Tag in der Mischanleitung gemessen.
- Mengen werden für den Tank und in einer umrechenbaren zweiten Spalte (Standard 10 L) angezeigt.
- **Zusatzpläne** (`type:'addon'`, `env.addonIds`): eigenständig, mit Grundplan kombinierbar; Rhythmus (z. B. 1× pro Woche), Produkte entweder–oder, Dosis ml/L, Fälligkeit aus letzter Gabe. Enzyme (CANNAZYM **oder** HESI PowerZyme, 1× pro Woche) gehören hierhin, **nicht** in den Athena-Plan.
- Feste Zusätze im Grundplan (`plan.additives`) nur für Produkte, die bei **jeder** Gabe dazukommen; vom Stärke-Regler nicht skaliert.
- Zusatzpläne ordnet ebenfalls nur der Nutzer Zelten zu.
- Betta Roots (`addon_bettaroots`): 2,5 ml/L (= 100 ml auf 40 L, Wunsch des Nutzers; Hersteller 5 ml/L) **1× pro Woche** (`interval:7`, erscheint wenn fällig in Heute-Aufgaben) bis Blütewoche 2 (`maxFlowerWeek`); Umtopfen 10 ml/L, Stecklinge 20 ml/L stehen in den Notizen.
- Stärke in % pro Zelt (`env.planPct`, Standard 100): skaliert alle Mengen; Ziel-EC = Leitungswasser-EC + Düngeranteil × %.

## Messwerte
- **EC in µS/cm** (z. B. 1400), nicht mS/cm.
- **Kein PPFD, kein DLI, kein CO₂** in Eingaben, Anzeige und Diagrammen.
- Klima = Temperatur + Luftfeuchte, VPD wird berechnet.

## Bedienung
- Sofortmaßnahme **Beschneiden** öffnet das Eintrag-Fenster mit Training-Methoden (keine Ein-Tipp-Buchung).
- Einträge lassen sich über den 🗑️-Knopf oben im Eintrag-Fenster löschen.
- Phasen-Daten sind im Zelt-Bearbeiten (für alle Pflanzen) und im Pflanze-Bearbeiten editierbar.

## Farben (feste Zuordnung, nicht doppelt vergeben)
- Knöpfe: Düngen grün, Klima himmelblau, Foto pink, Notiz grau, Aktion gelb, Erinnern orange, Abwehr rot, Beschneiden violett, Netz spannen oliv-grün (`net`, #5f6a12).
- Zelte: türkis, indigo, oliv, stahlblau; Trockenzelt braun (`envTone()`).
- Reiter im Zelt je eigene Farbe; Flächen ohne Funktion neutral.

## Veröffentlichen
- GitHub Pages veröffentlicht vom Branch `claude/growlogs-app-clone-doqfj1`.
- Sichtbare Produktversion `APP_VERSION` als String führen. Nutzerwunsch (25.12.2026): ab jetzt **1.1**. Kleine Korrekturen zählen hinten weiter (1.1.1, 1.1.2), größere neue Funktionen bekommen 1.2, 1.3 und so weiter. Keine 1.0.x mehr vergeben. Die bisherige technische Build-Zählung nicht mehr als App-Version anzeigen.
- Bei jeder Änderung `APP_BUILD` in `index.html` **und** den Cache-Namen `jonny-vN` in `sw.js` gemeinsam hochzählen; diese internen Nummern getrennt von der Produktversion weiterführen, damit bestehende Installationen aktualisiert werden.
- Alle eigenen Skripte und Stylesheets tragen in `index.html` **und** in der `SHELL` von `sw.js` dieselbe Nummer (`datei.js?v=N`), auch neue Dateien. Beim Hochzählen immer mitändern: Sonst läuft nach einem Update die neue Seite mit alten Modulen und die App kann leer bleiben (so geschehen bei 1.0.68 auf 1.0.69). Ein Test prüft das.
- Foto-Verarbeitung im Eintrag abwarten, bevor gespeichert wird. Cloud-Daten unterbrechen kein Tippen (`renderCloud`).
- Daten liegen in Supabase (Tabelle `items`, Soft-Delete über `deleted=true`).
- Supabase-JS 2.45.4 liegt lokal unter `assets/vendor/supabase.js` (MIT-Lizenz daneben) und ist im Offline-Shell; nicht wieder vom CDN laden. Tests laden die Bibliothek nur mit `isolated(…, {cloudLib:true})`.

## Freigegebenes Farbkonzept (03.12.2026)
- Die Vorschau wurde zur Umsetzung freigegeben. Die helle Variante nutzt ein gemeinsames Farbsystem; die bisherige dunkle Darstellung bleibt erhalten.
- Zeltfarben stehen dauerhaft in `env.colorTone`; Umbenennen oder Umsortieren darf sie nicht verändern. Fehlende Zuordnungen werden einmalig aus der bisherigen Zeltpalette übernommen.
- Aktionsfarben gelten in Karten, Formularen, Menüs und Tagesmarkierungen. Zeltauswahl und Pflanzenmarkierungen übernehmen die jeweilige Zeltfarbe.
- Allgemeines Sichern/Bestätigen und Hinzufügen: dunkelblau. Abbrechen/Zurück: neutral. Löschen: rot. Ausgewählte Reiter/Aktionen: kräftige Füllung ihrer Farbe, inaktiv: helle Füllung. Deaktivierte Buttons bleiben grau.

## Ernte / Trocknung
- Beim Ernten **kein Nassgewicht** abfragen, nur Pflanzen auswählen (Anzahl wird angezeigt).
- Beim Umfüllen ins Glas **ein Trockengewicht gesamt** pro Durchgang, keine Einzelgewichte. Gespeichert im Log `harvest:{dry,n}`.
- Anteil pro Pflanze/Sorte = Gesamt ÷ Anzahl (Durchschnitt, „Ø“). Künftig nur eine Sorte pro Run.

## Freigegebene Kopfbereiche und Appsymbol (03.12.2026)
- Seitenbezogene Kopfbereiche mit Titel, Kontext, Kennzahlen und passenden Aktionen; für Heute, Garten, Galerie, Mehr sowie Zelt/Pflanze und Unterseiten.
- Cannabisblatt mit J als Appsymbol, vollständiger Name in der Navigation daneben. App-, Apple-Touch- und Browser-Icons verwenden dieselbe Gestaltung.
- Vorhandene Titelbilder bleiben als Vorschaubild im Detailkopf erhalten.

## Freigegebene Picsart-Symbole und Stoffgestaltung (06.12.2026)
- Farbige, weich plastische Picsart-Bildsymbole verwenden, keine schlichten Linien-Icons. Die lokalen WebP-Dateien liegen unter `assets/icons`; die Herkunft steht in `provenance.json`.
- Sorten / Strains: stilisierte RNA-Helix. Growzelt und Trockenzelt haben jeweils eigene Motive; Training zeigt eine gebundene Pflanze, Beschneiden eine Schere.
- Hellmodus: deutlich sichtbare Stoffstruktur in den bestehenden Zeltfarben Türkis, Indigo, Oliv und Beige. Dunkelmodus: schwarzer HOMEBOX-Stoff für Growzelte, silbrige Struktur ohne Schriftzug für Trockenzelte.
- Schrift etwas kräftiger, die bestehende Schriftfamilie beibehalten. Die Funktionsfarben bleiben bestehen.
- Symbolersetzung ist rein visuell; gespeicherte Werte, Nutzernotizen und native Formularoptionen nicht in HTML-Symbole umschreiben. Alle Bildsymbole offline mitliefern.

## Sichtbarkeit und Phasenauswahl (06.12.2026)
- Klima: kräftig rotes Thermometer. Nährlösungs-/pH-/EC-Messwerte und die frühere Wassertropfen-Aktion zeigen einen blauen Tropfen; nicht die Düngerflasche.
- Licht-an-/Zeitplan-Markierung: deutlich goldgelbe Sonne. Das LED-Panel bleibt das Ausrüstungssymbol für Zusatzlicht.
- Phasenauswahlen verwenden eine grafische, tastaturbedienbare Liste mit den neuen Bildsymbolen. Die ursprünglichen Select-Werte bleiben für Formularverarbeitung und Speicherung erhalten. Eine Auswahl alleine speichert keine Pflanzenänderung.

## Lesbarkeit der Zeltkarten (06.12.2026)
- Größe/Licht/Medium sowie Messzeitpunkt/Lichtzustand größer und kontrastreich auf ruhigen, leicht getönten Flächen über der Stofftextur anzeigen.
- Messzeitpunkt/Lichtzustand als eigene Zeile unter den Klimawerten; Phasenanzeige größer rechts oben neben dem Zeltnamen, ohne Überdeckung auf schmalen Bildschirmen.

- Klima als deutlich sichtbares Paar aus rotem Thermometer und eigenständigem blauem Luftfeuchte-Tropfen anzeigen, auch in kleinen Anzeigen und Knöpfen.

- „Zuletzt“: standardmäßig letzte 50 Tage, Filter „7 Tage“, „50 Tage“ und „Alle“. Zunächst 30 neueste Einträge, danach jeweils bis zu zehn weitere per Knopf. Filterwechsel setzt die sichtbare Anzahl auf fünf zurück; Tagesgruppierung bleibt.

## Lesbarkeitsprüfung (07.12.2026)
- Eintragstexte und Notizen mit 16 px, kräftigerer Schrift und 1,55 Zeilenhöhe. Symbole in der Eintragsüberschrift 28 px, neben Detailzeilen 26 px; mehrzeilige Texte stehen eingerückt neben dem Symbol.
- Training zeigt die gebundene Pflanze; reine Schnittmaßnahmen zeigen die Schere. Gleiche Zuordnung in Tagebüchern und Tagesaktionen. Erfasste Tagesaktionen bleiben lesbar und werden nicht durchgestrichen.
- Mobile Kopfbereiche nutzen bei 600–899 px Kennzahlen neben dem Titel; auf kleineren Geräten kompakte Kennzahlen darunter. Aktionen bleiben mindestens 44 px groß, Beschriftungen mindestens 12 px.
- Phasentage im Wochenkopf als normaler kontrastreicher Text mit farbigem Phasensymbol. Dunkle Aktionsbeschriftungen und Warntexte auf dem silbrigen Trockenzelt brauchen jeweils passende helle bzw. dunkle Schriftfarben.

## Kompakte Übersicht (07.12.2026)
- Heute-Kopf: ausdrücklich kein weißer/gefüllter Kasten um Aufgaben und Erinnerungen; der Blätterhintergrund bleibt sichtbar. Bereiche nur durch Abstand und dezente Linien trennen. Growraum-To-dos ebenfalls transparent mit dezenter Seitenlinie; Kennzahlen behalten ihre vorherige durchscheinende Gestaltung. Lange Listen bleiben scrollbar.
- Ohne fällige Aufgaben/Zusätze zeigt Heute eine schmale Statuszeile mit „+ Erinnerung“. Fällige Aufgaben und kommende Erinnerungen bleiben vollständig erhalten.
- Zeltkarten bündeln Klima, Messzeitpunkt und Enzymstatus in einer gemeinsamen, passend getönten ruhigen Innenfläche. Stoffstruktur bleibt um die Fläche sichtbar; Hell-/Dunkel- und silbrige Trockenzeltgestaltung beachten.
- Klimawerte in eigenen Spalten für Temperatur, Luftfeuchte und VPD; Trockenzelte zeigen nur Temperatur und Luftfeuchte. Vorhandene Warnlogik bleibt erhalten, Hinweise stehen beim betroffenen Wert. Fehlende Werte als Gedankenstrich.
- Die drei Aktionsknöpfe der Zeltkarten bleiben auch mobil gleich groß in einer gemeinsamen Reihe; Funktionsfarben und Picsart-Motive erhalten.

## Speicherprüfung (07.12.2026)
- Zelt-, Pflanzen-, Eintrags- und Klimaformulare bestätigen erst nach abgeschlossenem IndexedDB-Commit. Zusammengehörige Datensätze und ihre Outbox-Einträge werden atomar geschrieben; die Anzeige wird erst danach aktualisiert.
- Bei fehlgeschlagener Formularspeicherung bleiben Eingaben offen und unverändert. Mehrfachklicks während des Speicherns abfangen. Tests warten auf den sichtbaren Abschluss des Formulars, ohne künstliche Speicher-Barrieren.
- Klimaeingaben: Luftfeuchte 0–100 %, Temperatur oberhalb des absoluten Nullpunkts. Vorhandene importierte Altdaten nicht automatisch verändern.

## Anzucht ins Blütezelt (07.12.2026)
- Im Anzuchtzelt ersetzt „Ins Zelt verschieben“ die Phase-Aktion für neue Einträge. Pflanzen auswählen, anschließend eines der anderen Grow-/Blütezelte als Ziel wählen; Trockenzelte und weitere Anzuchtzelte sind keine Ziele.
- Anzuchtzelte werden an ihrer Art `nursery` oder Namen mit Anzucht/Steckling/Jungpflanzen erkannt. Die Art lässt sich im Zeltformular wählen.
- Verschieben ändert ausschließlich den Standort, nicht die Phase oder Phasendaten. Pflanzen-IDs, Einträge und Fotos bleiben erhalten; die Pflanzenhistorie erscheint auch in Tagebuch/Galerie des aktuellen Zelts. Zeltklima bleibt dem ursprünglichen Messort zugeordnet.
- Pflanzen und Umzugseintrag (`acts:['move']`, `move:{from,to,fromName,toName}`) atomar speichern. Bearbeiten eines alten Umzugseintrags darf den Umzug nicht erneut ausführen.

## Lampen und Dimmung (07.12.2026)
- Bestätigte Ausstattung: Anzuchtzelt mit 240 W fester Leistung und 300 W dimmbar; Blühzelte jeweils eine dimmbare 720-W-Lampe. Diese Vorgaben bei fehlender Lampenliste darstellen, vorhandene Altangaben erhalten und unbekannte frühere Dimmwerte nicht als 100 % erfinden.
- Lampen im Zeltformular einzeln mit stabiler ID, Name, Maximalleistung, Dimmfähigkeit, Prozentwert, Einsatzstatus, Einsatzdatum und optional gemessenen Watt erfassen. Gemeinsamen Lichtplan beibehalten.
- „Licht einstellen“ am Zelt und im Plus-Menü erzeugt datierte Log-Einträge (`acts:['light']`, `lighting`) mit vollständigen Vorher-/Nachher-Snapshots, ausgewählten Pflanzen und damaligem Phasentag. Neue Lampen und Zuschalten werden dort markiert. Standort-Historie für rückdatierte Pflanzenauswahl verwenden.
- Aktuelle Einstellungen aus dem zeitlich letzten gültigen Licht-Eintrag ableiten. Rückdatierte oder zukünftige Einträge dürfen den heutigen Stand nicht überschreiben. Marker bleiben nach Pflanzenumzügen erhalten; historische Einstellungen nicht nachträglich mit aktuellen Werten überschreiben.
- Watt aus Dimmung als Schätzung markieren. Optionale Messwerte haben Vorrang; beim Ändern der Dimmung/Leistung/Einsatzstatus alte Messwerte leeren. 240 W + 300 W bei 50 % entsprechen rechnerisch ca. 390 W.
- Einstellungen und Marker atomar speichern. Historische Lichtmarker können als Notiz bearbeitet oder gelöscht werden; ihre damaligen Lampenwerte und Pflanzenauswahl bleiben beim Bearbeiten unverändert. Normales Speichern anderer Zeltangaben erzeugt keinen neuen Lichtmarker.

## Prüfung Lichtfunktionen (07.12.2026)
- Bei rückdatierten Lichtmarkern zusätzlich passende Pflanzen anderer/unklarer Standorte manuell über „Weitere Pflanzen auswählen“ anbieten. Nur historisch zuordenbare Pflanzen vorauswählen; unbekannte Standortwechsel nicht erfinden.
- Im geöffneten Licht- oder Zeltformular neu eingegangene Lampenänderungen vor dem Speichern erkennen und ein Überschreiben des neueren Stands verhindern. Unabhängige Zeltnotiz-Änderungen bleiben bei einer Lichtänderung erhalten.
- Zwischenzeitlich gelöschte Pflanzen vor dem Speichern von Lichtmarkern abfangen.
- Standard-Blütedauer und Zieldatum sind inzwischen freigegeben; siehe Blüteziel-Anzeige unten.


## Blüteziel-Anzeige (07.12.2026)
- In der Blüteanzeige „11× Blüte · T23/60“ und dazu ein ungefähres Datum zeigen, keinen Resttage-Countdown. Auf den Zeltkarten seit 1.9 kurz „Ziel ca. 13. Jan.“, sonst „Blüteziel ca. 13. Jan. 2027“.
- Vorrang: positive individuelle Pflanzenangabe `plant.flowerDays`, sonst positive Sortenangabe `strain.flowerWeeks` × 7 (auf Tage gerundet), sonst 60 Tage. Leeres individuelles Feld übernimmt Sorte/Standard.
- Nutzer hat gemeinsame Blütestarts. Bestehende Phasendaten nicht ändern. Gleiche Starts/Zieldauern gruppieren, abweichende Sortendauern getrennt anzeigen.
- Der erste Blütetag ist T1; das Zieldatum ist Startdatum + Zieldauer − 1. Bei Jahreswechsel das Jahr mit anzeigen, außer auf den Zeltkarten.
- Das Blüteziel bleibt eine Planungshilfe. Beim Erreichen nur „Blüteziel erreicht“ anzeigen; keine automatische Ernte, Archivierung oder Phasenänderung auslösen.

## Blüteinfos in Kopfbereichen (07.12.2026)
- Heute: drei Kennzahlen für heute fällige Aufgaben, aktive Pflanzen in Blüte und das früheste offene Blüteziel. Zelt-/Gesamtpflanzenzahl in der Datums-Unterzeile. Das Ziel ist ein Link zum betreffenden Zelt.
- Im Blütezelt: Pflanzenzahl, aktueller Blütetag/Zieldauer und ungefähres Blütezieldatum. Temperatur bleibt im Klimabereich. Mehrere Ziele zeigen das früheste Datum und eine aufklappbare Zielgruppenliste.
- Anzuchtköpfe zeigen Pflanzenzahl, Phase und Phasentag. Trockenzeltköpfe zeigen Pflanzenzahl, Trocknungsdauer und Startdatum; tatsächlich erfasstes Trockengewicht kann das Startdatum ersetzen. Keine Gewichte oder Zeitpunkte erfinden.
- Erreichte Blüteziele als solche kennzeichnen; keine automatische Ernte oder Phasenänderung auslösen. Dieselbe Berechnung wie in den Zeltkarten verwenden.


## Aufgaben im Heute-Kopfbereich (07.12.2026)
- Aufgaben und Erinnerungen der nächsten drei Tage stehen im bisherigen großen Heute-Titelbereich. „Heute“ bleibt als zugängliche Seitenüberschrift erhalten; Datum und Kennzahlen bleiben sichtbar.
- Fällige Aufgaben zuerst, danach „Demnächst“. Überfällige und automatische Zusatzplan-Erinnerungen erhalten; keine doppelte Liste unter dem Header.
- Abhaken, Bearbeiten und neue Erinnerung verwenden dieselben bestehenden Funktionen. Längere Listen im Header scrollbar halten, damit die Zelte weiter oben beginnen.

- Kopfbereiche nutzen ein lokales, mit Picsart erzeugtes botanisches Randmotiv. Im Dunkelmodus zurückhaltend abdunkeln, im Hellmodus sanft einblenden; die Mitte bleibt ruhig. Bild im Offline-Cache mitliefern.

- Aufgaben im Header ausdrücklich als schmale, transparente Zeilen mit Trennlinien darstellen. Titel und Metadaten wo möglich nebeneinander; keine großen Erinnerungskarten. Schrift lesbar halten und beide Aktionen direkt bedienbar lassen.


## Kalender-Meilensteine (08.12.2026)
- Aktive Blüteziele als ungefähre Ernteplanung aus derselben Pflanzen-/Sortendauer bzw. 60 Tagen zeigen. Nach Trocknungs-/Curingstart oder Archivierung keine geplanten Ernten mehr ableiten. Keine automatische Ernte.
- Curing auf Nutzerwunsch nicht als zusätzlichen Kalendertermin anzeigen. Erfasste Phasenstarts bis zur Trocknung (auch historisch/archiviert), Lichtänderungen und Zeltumzüge im Kalender markieren. Keine unbestätigten Trocknungs-/Curingtermine schätzen.
- Ziele nach Zelt/Datum/Dauer gruppieren, Phasenstarts nach Phase/Datum. Beim Antippen betroffene Pflanzen zeigen; heutige Zeltzuordnung nicht als historischen Standort behaupten.
- Kalenderlegende mit verständlichen Texten und farbigen Markern; Tagesauswahl benennt Marker auch für Screenreader. Nächstes Blüteziel direkt anspringbar.


## Große UI-Prüfung (08.12.2026)
- Bestehende Picsart-Motive und Schriftfamilie beibehalten; alle Symboldefinitionen lokal/offline verfügbar. Thermometer und Tropfen gemeinsam gut erkennbar darstellen.
- Auf Übersichtskarten die komplette Größen-/Medium-/Lampenzeile entfernen; unter dem Namen Lichtzeiten und Gesamtleistung zeigen (seit 1.9). Einzelne Lampen und Dimmung stehen im einklappbaren Lichtbereich des geöffneten Zelts. Größen-/Mediumangaben im Formular und der Zelt-Detailansicht behalten.
- Aktionsauswahl und Plus-Menü mit kleineren Abständen und gut lesbaren Symbolen/Texten. Auf schmalen Displays drei statt vier Spalten; Eingabespalten mit `minmax(0,1fr)` gegen Überlauf.
- Funktionsfarben auch in dunklen Untermenüs verwenden. Kontrast für Löschknöpfe, Kalenderwochentage und aktive Zelt-Reiter verstärken.
- Kalenderzellen auf 44–58 px Höhe begrenzen, sekundäre Listenzeilen kompakter darstellen. Kleinen Text nicht zur Platzersparnis weiter verkleinern.
- Dialoge und Formulare erhalten einen zugänglichen Namen, initialen Fokus und Tab-Begrenzung. Beim Schließen Fokus zurückgeben; Escape schließt zuerst offene Phasenauswahl und anschließend das Formular. Bewegungen bei Systemwunsch reduzieren.

- Der Lichtbereich ist standardmäßig eingeklappt: „Licht“ plus bekannte/ungefähre Gesamtleistung oder „Einstellung offen“. Einzelne Lampen und Bearbeitung erst aufgeklappt zeigen; Zustand während der Sitzung pro Zelt behalten.


## Abwehrmittel-Symbole (08.12.2026)
- Für Gelb-/Blautafeln, Knoblauchsud, Neemöl, Netzschwefel, Nikotin und Purolyte eigene Picsart-Motive passend zur bestehenden Symbolfamilie verwenden. Dateien `assets/icons/pest*.webp`; Offline-Cache und Herkunftsangaben mitführen.
- Symbole anhand des Produktnamens zuordnen, mit generischem Abwehrsymbol für neue/unbekannte Mittel. Zuordnung ist rein visuell: keine Mittel, Dosierungen, Methoden oder Notizen verändern.
- Liste, Produktformular, ausgewähltes Mittel im Eintragsformular, historische Einträge und Erinnerungen mit zugeordnetem Mittel verwenden dasselbe Motiv. Historische Einträge richten sich nach dem damaligen Namen, nicht nach später umbenannten Stammdaten. Native Auswahloptionen bleiben Text; das ausgewählte Mittel zeigt eine eigene Vorschau.
- Nutzernotizen/-namen nicht durch allgemeine Emoji-Ersetzung umschreiben.


## Erinnerungsoptionen (08.12.2026)
- Für neue Erinnerungen „Nährstoffe“ und „Licht“ aus der Aktionsauswahl entfernen; durch „Schädlingskontrolle“ und „Umtopfen“ ersetzen. Bereits bestehende Erinnerungen behalten ihre bisherige Aktion beim Bearbeiten.
- Titelvorschläge: Entlauben, Schädlingskontrolle, Umtopfen, Netz spannen. Wasser ansetzen und Höhe messen entfernen; Vorschläge bleiben einfache Erinnerungen ohne automatische Aktion.
- Schädlingskontrolle erzeugt beim Abhaken einen eigenen Kontrolleintrag (`inspect`) mit vorhandenem Lupenmotiv; keine Mittelgabe oder unbestätigten Befunde erfinden.
- Umtopfen öffnet das Eintragsformular; die Erinnerung erst nach gespeichertem Eintrag erledigen. Beim Abbrechen bleibt sie offen.

## Kompakter Verlauf (08.12.2026)
- Vier Bereiche: Klima, Düngung, Blüte und Pflege. Immer nur einen Bereich und höchstens ein numerisches Diagramm zeigen; Messwertlisten und weitere Gruppen bleiben zunächst eingeklappt. Zeitraum 7 Tage, 30 Tage (Standard) oder gesamter Verlauf.
- Klima: Temperatur, Luftfeuchte oder berechneter VPD einzeln wählbar; im Trockenzelt kein VPD. Lichtzustand beim Messpunkt und in der Werteliste benennen. Fehlt ein gespeicherter Zustand, die Ableitung aus dem aktuellen Lichtplan ausdrücklich kennzeichnen; keinen historischen Messzustand behaupten.
- Zeltmessungen bleiben am erfassten Zelt. Pflanzenklima anhand vorhandener Umzugsprotokolle dem damaligen Standort zuordnen; unprotokollierte Umzüge nicht erfinden.
- Düngung: pH oder EC (µS/cm), jeweils Nährlösung und Runoff vergleichen. Fehlende Werte nicht als Null auffüllen; echte Nullwerte erhalten. Größere Messlücken nicht mit durchgehenden Linien verbinden.
- Blüte zeigt Start, aktuellen Blütetag/Zieldauer und ungefähres Zieldatum nach bestehenden Pflanzen-/Sorten-/60-Tage-Regeln. Gruppen separat; keine automatische Ernte und keine zusätzlichen Curing-Termine.
- Pflege markiert Umtopfen, Beschneiden, Training, Netz spannen, Schädlingskontrolle und Abwehrmittel. Im Diagramm einen kleinen Marker pro Tag bündeln; beim Antippen die tatsächlichen Einträge öffnen. Pflege-Liste zunächst fünf, danach je bis zu zehn weitere Einträge.
- Chart.js 4.4.1 lokal unter `assets/vendor` mit MIT-Lizenz mitliefern und im Offline-Shell cachen. Die aufklappbare Messwertliste bleibt auch ohne Diagramm verfügbar.

## Oxfordstoff in der Hauptansicht (08.12.2026)
- Die gespeicherte Picsart-Variante „Oxfordstoff mit Reißverschluss“ ist für die Zeltkarten der Hauptansicht gewählt: `assets/tent-overview-oxford.webp`, in Heute und Garten über `.ecard.tent-surface`.
- Umsetzung wie in der hellen Vorschau: schwarzes Gewebe und Reißverschluss sichtbar lassen, bisherige Zeltfarben in Rand und hellen Leseflächen erhalten. Kopf, Plan-/Trocknungshinweise und Pflanzenleiste bekommen helle Flächen, damit Text auf dem Stoff lesbar bleibt.
- Übersicht auf den Hellmodus begrenzen. HOMEBOX-/silbrige Dunkelgestaltung bleibt bestehen.
- Bild lokal und im Offline-Shell mitliefern. Herkunft in `assets/tent-texture-provenance.json`; keine erneute Generierung erforderlich.

- Für die geöffnete Zelt-Detailansicht ist anschließend Variante 3 „Zeltkante mit Innenfutter“ gewählt: `assets/tent-detail-lining.webp` auf der hellen `.card.tent-surface`. Schwarze Außenkante und silbernes Innenfutter mit den Zeltfarben verbinden; Größen-/Mediumzeile auf einer hellen Lesefläche halten. Dunkelmodus bleibt bestehen. Variante 2 ist weiterhin gespeichert und noch nicht zugeordnet.
- Nutzer hat die bestehenden Zeltfarben für beide neuen Hintergründe nochmals bestätigt: Türkis, Indigo, Oliv und Beige je Zelt beibehalten; Materialstruktur in diesen Farben tönen.

## Kompakter Infobereich der Übersichtskarten (08.12.2026)
- Klima, Messzeitpunkt, Status, Enzyme und Licht in den Übersichtskarten mit kleineren Innen- und Zeilenabständen darstellen. Auf `.ecard` begrenzen, beide Farbmodi berücksichtigen.
- Vorhandene Schrift- und Symbolgrößen erhalten. Alle Werte, Hinweise und Zusatzstatus sichtbar lassen.

## Blätterdach in der Heute-Ansicht (09.12.2026)
- Im Hellmodus von Heute das freigegebene Picsart-Blätterdach mit einem Übergang aus Blattschatten hinter „Deine Zelte“ verbinden. Die Nahaufnahme der Blattadern für die Kartenköpfe in der jeweiligen Zeltfarbe tönen.
- Die drei Motive lokal mitliefern und im Offline-Cache aufnehmen. Die Kombination aus Header, Übergang und Kartenköpfen gilt für Heute.
- Die Desktop-Seitenleiste im Hellmodus ist leicht abgesetzt und abgerundet. Unter den Menüpunkten bildet das Blätterdach einen geschwungenen Ausschnitt. Der aktive Reiter hat eine grüne Fläche und eine sichtbare Seitenmarkierung.
- Die Kopfzeile der Zelt-Detailansicht zeigt das ausgewählte Picsart-Motiv „Growzelt von innen“. Es gilt für die Zeltansicht `env` und wird in beiden Farbmodi so getönt, dass Titel und Kennzahlen lesbar bleiben.

## Design-Korrekturen (09.12.2026)
- Meist 1, höchstens 2 Sorten pro Zelt. Blüteziele bleiben je Gruppe getrennt; reicht der Platz nicht, rutschen sie unter den Zeltnamen, der Name bricht nicht um.
- Einheitliche Begriffe: **„Düngen“** (nicht „Nährstoffe“) und **„Abwehrmittel“** (nicht „Abwehr“). Pflanzen-Knopf heißt „Notiz“ statt „Pflanzenlog“.
- Düngen-Formular mobil: Produkt in eigener Zeile, darunter Menge und Einheit, damit „Menge“ lesbar bleibt.
- Phasenleiste der Pflanze zeigt Phasensymbole statt abgeschnittener Wörter; Name für Screenreader bleibt.
- Temperaturdiagramm zeigt standardmäßig 15–30 °C (Schritte 5 °C); Werte außerhalb erweitern die Achse.
- Bestätigt 20.12.2026: Temperatur bleibt fest 15–30 °C, auch nach den neuen Diagramm-Skalen (gilt auch für Raumklima). Verlaufszeiträume enden mit dem heutigen Tag, später datierte Einträge von heute bleiben sichtbar; Zeitachse auf Ortszeit (00/06/12/18 Uhr, Mitternacht).
- Growraum-Klima (25.12.2026, Nutzer meldete den Graf als fehlerhaft): Die Seite öffnet mit dem kürzesten Zeitraum, der mindestens zwei Messungen zeigt, statt fest mit 24 Stunden und einem einzelnen Punkt. Ein selbst gewählter Zeitraum gilt weiter. Punkte am Rand werden in allen Diagrammen ganz gezeichnet.
- „Zuletzt“ in Heute: pro Tag eine Spalte je Zelt (Zeltreihenfolge, Spaltenkopf in Zeltfarbe). Alle Tage zeigen dieselben Zeltspalten; leere Spalten „Keine Einträge“. Mobil sind die Spalten wischbar (eine Spalte ~86 % breit) und alle Tage wischen gemeinsam; die Position bleibt beim Neuaufbau erhalten. Desktop zeigt die Spalten nebeneinander.
- In der Zeltspalte stehen reine Klimamessungen (ohne Notiz, Foto, Pflanzen) eines Tages als ein Block „Klima · N Messungen“, jede Zeile öffnet die Einzelmessung. Andere Einträge bleiben eigene Karten. Die Anzeige-Grenze (5, dann +10) zählt einen Klimablock als einen Eintrag.
- KPI-Kacheln im Kopfbereich mobil einheitlich: Wert oben, Beschriftung darunter.
- Formulare setzen den Startfokus auf den Titel, nicht auf „Abbrechen“.
- Die Zelt-Detailansicht wurde mit 1.9 auf Wunsch des Nutzers umgebaut, siehe „Dichtere Zeltkarten“.

## Ertrag pro Watt und Sortenbewertung (09.12.2026)
- Nutzer hat aus dem Feature-Plan nur diese beiden Punkte gewählt; Strom/Kosten, Push, Fotovergleich usw. nicht ungefragt einbauen.
- g/W = Trockengewicht ÷ zeitgewichtete Lampenleistung der Blüte (Blütestart bis Trocknung). Leistung je Tag aus dem gültigen Lichtstand (Dimmung, gemessene Watt, Lampen aus/Einsatzdatum), geteilt durch die Pflanzen, die an dem Tag im Zelt standen.
- Standard ist 720 W: Ist die Dimmung für einen Tag nicht erfasst, wird die volle Lampenleistung angenommen und das als Hinweis angezeigt.
- Ernten speichern das Herkunftszelt im Ernte-Log (`fromEnvs`), weil die Pflanzen ohne Umzugseintrag ins Trockenzelt wechseln.
- Anzeige im Archiv (gesamt und je Sorte) und in der Sorten-Bibliothek. Bewertung an der Sorte: Gesamt, Geruch, Geschmack, Wirkung (1–5 Sterne, `rating`, `rSmell`, `rTaste`, `rEffect`) und „Wieder anbauen?“ (`again`).

## Inventar und manuelle Bestellliste (13.12.2026)
- Unter Mehr → Inventar & Bestellliste; Bestellliste ist der erste Reiter, Lager der zweite. Einkauf ohne vorherige Lager-/Produktanlage möglich, Artikel mit Menge, freier Gebindeeinheit, optional Shop und Notiz; gekauft abhaken. Keine automatischen Händlerbestellungen oder Lagerabzüge aus Düngeeinträgen.
- Gekaufte Artikel optional mit tatsächlich gekaufter Menge ins Lager übernehmen, vorhandenen Lagerartikel wählen oder neuen anlegen. Einheiten bewusst bestätigen; keine Gebindeumrechnung erfinden.
- Ein gemeinsamer allgemeiner Lagerbestand je Artikel. Zugang, Verbrauch und Korrektur werden als einzelne Buchungen (`stockMove`) gespeichert; Produktstamm `stockProduct`, Einkauf `shopping`. Keine Lagerplatzauswahl mehr.
- Wareneingang pro Einkaufsposition hat die stabile ID `receipt:<shopping.id>`; erneut auslösen darf den Bestand nicht verdoppeln. Neuer Produktstamm aus Einkauf ebenfalls stabile ID `product:<shopping.id>`. Formularschreibvorgänge verwenden `putFormItems` und `saveAction`.
- Vorhandene Kontosynchronisierung und Backup verwenden; gemeinsamer Zugriff über dasselbe Cloud-Konto. Keine neue Kontofreigabe/Teamfunktion. Dateien `inventory.js`/`inventory.css` auch offline mitliefern.

## Aktivkohlefilter und historischer Lagerbestand (13.12.2026)
- Je Grow-/Blütezelt (ohne Anzucht und Trockenzelte) nach drei beendeten Runs an den Wechsel des Aktivkohle-Granulats erinnern (Nutzer tauscht nur das Granulat, nicht den Filter). Ein Run endet erst beim Umzug der letzten blühenden Pflanze ins Trockenzelt; vegetative Pflanzen dürfen im Herkunftszelt bleiben. Teil-Ernten und „Im Zelt lassen“ zählen nicht.
- Run-Ende als `tentRun` mit stabiler fortlaufender Nummer/ID pro Herkunftszelt atomar mit der Ernte speichern. Gleichzeitige Abschlüsse desselben Runs auf zwei Geräten erhalten dieselbe Nummer. Tagebuchlöschungen löschen keine physische Wartungshistorie. Keine alten Runs aus unvollständiger Historie erfinden. Bisherige Anzahl manuell einstellen; bestätigten Filterwechsel datiert als `filterService` speichern und neue Zählung ab diesem Stand beginnen.
- Fälligkeit in Heute-Aufgaben und im Zelt anzeigen, Zähler/Wechselhistorie unter Ausrüstung. Bestellliste vom Filterbereich aus erreichbar. Eine Erinnerung öffnet die Wechselbestätigung; erst Speichern setzt den Zähler zurück.
- `maintenance.js` im Offline-Shell mitliefern.

## Growraum-To-dos (13.12.2026)
- Growraum-Logbuch unter den Growraum-To-dos: `roomLog`, unabhängig von Pflanzen-/Zelttagebüchern. Abhaken schreibt Aufgabe und datierten Logbuch-Snapshot atomar; stabile ID `room-log:<todoId>:<roomLogCycle>` verhindert doppelte Abschlüsse derselben Runde. Wiederöffnen kennzeichnet den zugehörigen Eintrag als „Zurückgenommen“, erneutes Erledigen beginnt eine neue Runde. Titel/Notizen späterer Aufgabenänderungen schreiben die Historie nicht um.
- Direkte Raumaktionen mit Titel, Bereich, Datum/Uhrzeit und Notiz; bearbeitbar und reversibel archivierbar. Frühere erledigte Aufgaben mit `doneAt` ohne eigenes Log werden lesend dargestellt, ohne Datenmigration oder erfundene Datumsangaben. Kontosync/Backup wie bisher, `room-log.js` im Offline-Shell.
- Eigene Rubrik unter Mehr, unabhängig von Zelten/Pflanzen. Datensatz `roomTodo` mit Titel, Bereich (Ordnung, Reinigung, Belüftung, Montage, Sonstiges), Priorität, optionalem Datum und Notizen.
- Vorschläge Aufräumen, Sortieren, Sauber machen, Belüftung prüfen/montieren öffnen ein Formular; ohne Speichern keine Aufgaben erfinden. Offen, erledigt und Archiv getrennt anzeigen; Abhaken, Wiederöffnen, Bearbeiten und reversible Archivierung.
- Datierte offene Aufgaben in Heute (fällig/überfällig und nächste drei Tage) und Kalender darstellen; ohne Datum bleiben sie in der Rubrik. Keine Zelt-/Pflanzentagebucheinträge beim Abhaken erzeugen.
- Bestehenden Kontosync/Backup und atomare Formularspeicherung verwenden; `room-todos.js` offline mitliefern.

## Mindestbestand, Filter-Vorwarnung und Bestellliste nach Shop (13.12.2026)
- Nutzer wählte aus den Lager-Vorschlägen nur diese drei Punkte; wiederkehrende Growraum-To-dos und Haltbarkeitsdaten vorerst nicht bauen.
- Lagerartikel haben einen optionalen Mindestbestand (`minStock`, in der Bestandseinheit, leer = keine Erinnerung). Bei Bestand ≤ Mindestbestand erscheint „Nachkaufen“ im Lager und als eine Zeile in den Heute-Aufgaben, solange der Artikel nicht offen auf der Bestellliste steht. „Nachkaufen“ öffnet nur das Bestelllisten-Formular (Name, Einheit, dreifacher Mindestbestand als Menge, letzter Shop vorbelegt, `productId` verknüpft). Nichts wird automatisch bestellt oder abgebucht.
- Aktivkohlefilter: Der Nutzer wechselt **das Granulat, nicht den Filter**. Alle Texte sprechen deshalb von Granulat/Granulatwechsel (interne Typen `filterService`, `mode:'replace'` bleiben). Bei 2 von 3 Runs Hinweis „Aktivkohle-Granulat besorgen“ im Filterbereich und unter „Demnächst“ in Heute, aber nur wenn kein Granulat im Lager (Name enthält Aktivkohle/Kohlegranulat/Kohlefilter/Carbon) und keins offen auf der Bestellliste steht. Beim Bestätigen des Granulatwechsels kann ein Lagerartikel mit frei eingetragener verbrauchter Menge (Bestandseinheit, vorbelegt mit der letzten Menge dieses Zelts) gewählt werden; die Buchung (`stockMove` `filter-stock:<filterService.id>`) wird atomar mit dem Wechsel gespeichert. „Nicht abbuchen“ bleibt möglich.
- Offene Bestellliste nach dem freien Shop-Feld gruppiert (gleiche Schreibweise ohne Groß/Klein, „Ohne Shop“ zuletzt; ohne Shopangaben keine Gruppenköpfe). „Liste teilen“ und „Teilen“ je Shop erzeugen Text über das Teilen-Menü, sonst Zwischenablage, sonst ein Textfeld zum Kopieren.
- Icons für Lager, Bestellliste und Growraum-To-dos erstellt der Nutzer mit ChatGPT. Auftrag und Einbauschritte: `design-review/icon-briefing-lager-20261213/README.md`. Bis dahin bleiben die bisherigen Symbole; 📋/🔧/📥 nicht global umdeuten.

## Allgemeiner Lagerbestand (aktuelle Entscheidung, 13.12.2026)
- Der Nutzer möchte ausdrücklich keine getrennten Lagerplätze mehr: nur Bestellliste, Lagerbestand und Preise. Keine Regal-Karten, Platzfilter, Platz-Auswahl oder neuen Umbuchungen. Alte Routen zu „places“ führen zum Gesamtbestand. `stockPlace` und historische Bewegungen bleiben für Backups erhalten; keine Datenmigration oder Löschung.
- Gesamtbestand aus allen alten Lagerorten summieren; historische Transfers sind mengenmäßig neutral. Neue Zugänge, Verbräuche, Korrekturen und Wareneingänge gehen in den allgemeinen Bestand (`place:''`). Granulatverbrauch prüft den Gesamtbestand.
- In `stock-editor.js` Artikelname, freie Einheit/Kategorie, aktueller Gesamtbestand, Mindestbestand, Notiz und Symbol zusammen bearbeiten. Auch Anfangsbestand beim Anlegen. Preise bleiben über die stabile Produkt-ID zugeordnet. Reversible Artikel-Archivierung, Kategorie- und Suchfilter. Keine echten Lagerartikel löschen.
- Mengen-/Stammänderungen atomar über `putFormItems` speichern, veraltete Stamm- und Bestandsstände ablehnen. Bei Einheitenwechsel neue eindeutige `stockRevision` am Produkt und eine bestätigte Anfangsbuchung mit derselben Revision; nur Bewegungen der aktiven Revision zählen. Alte Buchungen behalten Einheit und Revision, `stockUnitHistory` dokumentiert ältere Einheiten. Keine Zahlen verschiedener Einheiten addieren.
- ml/L und g/kg im Formular als Vorschlag umrechnen; bei inkompatiblen Einheiten müssen Bestand und gegebenenfalls Mindestbestand neu eingegeben werden. Einheitenwechsel nicht auf alte Preise oder Kauf-Snapshots übertragen. Jede neue Buchung speichert ihre Einheit und `stockRevision`. Offene Verbrauchs-/Wareneingangs-/Granulatformulare bei zwischenzeitlichem Einheitenwechsel ablehnen.
- Keine festen Regale oder Platzformulare mehr (die leere Übergangsdatei `storage.js` ist seit 1.0.73 entfernt, alte `stockPlace`-Datensätze bleiben erhalten). `stock-editor.js` offline mitliefern.

## Growraum-To-dos: Übersicht und Material (13.12.2026)
- Nutzer wählte Gruppen/Filter, Material auf die Bestellliste und kompakte Zeilen; **keine Teilschritte** und keine Wiederholung bauen.
- Reiter „Offen“ gruppiert nach „Überfällig & heute“, „Nächste 7 Tage“, „Später“, „Ohne Datum“. Bereichs-Chips filtern alle Reiter (erst ab zwei vorhandenen Bereichen sichtbar). „Erledigt“ nach Erledigt-Datum, neueste zuerst.
- In Heute (Kopfbereich) schmale Zeile: Titel und „Growraum · Bereich · Überfällig/Heute/Datum“, keine Notiz und kein Material. In der To-do-Liste entfällt das doppelte „Growraum ·“.
- Optionales Feld `material` (eine Zeile pro Teil). Jede Zeile hat „Auf die Bestellliste“; das öffnet nur das Bestelllisten-Formular (Name, „Für: <Aufgabe>“, `roomTodoId`). Steht der Artikel offen auf der Liste, zeigt die Zeile „✓ auf der Liste“. Nichts wird automatisch bestellt.

## Freigegebene Inventar- und Growraum-Icons (13.12.2026)
- Zehn neue Picsart-Icons gezielt zuordnen: `shopping` Bestellliste/Material kaufen, `roomTodo` Rubrik/Kennzahl Growraum-To-dos, `stock` Lagerbestand, `stockIn` Wareneingang/Zugang, `stockPlace` Lagerplätze, `reorder` Mindestbestand/Nachkaufen, `stockTransfer` Umbuchen, `substrate` Substrat, `clean` Reinigung (auch Trockenzelt), `tidy` Ordnung.
- Weitere Kategorien verwenden bestehende Motive: Dünger `feed`, Zusätze `enzyme`, Abwehrmittel `defense`, Töpfe `transplant`, Zubehör/Montage `tools`, Belüftung `fan`, Sonstiges `note`.
- Keine globale Umdeutung von 📋/🔧/📥: Düngeplan, Ausrüstung und Backup behalten ihre Symbole. Nutzertexte und native Select-Optionen bleiben unverändert. Herkunft/Prompts in `assets/icons/provenance.json`, alle Icons als transparente 128-px-WebP im Offline-Shell.

## Produktsymbole und Erweiterbarkeit (13.12.2026)
- Zentrale Zuordnung in `product-icons.js`: `PRODUCT_SYMBOLS` bietet die auswählbaren Motive an, `PRODUCT_SYMBOL_RULES` erkennt Produktnamen. Für neue Motive Katalog, `PICSART_ICONS`, WebP/Herkunft und Offline-Shell erweitern.
- Optionales `iconKey` an Einkaufs-/Lagerartikeln und Düngemittelzeilen. Leer bedeutet automatisch; gültige manuelle Auswahl hat Vorrang, danach verknüpfter/eindeutig namensgleicher Lagerartikel, Namenserkennung und Kategorie. Unbekannte Schlüssel erzeugen keine beliebigen Bildpfade. Keine automatischen Schreibvorgänge zur Migration.
- Gelb- und Blautafeln haben getrennte Motive; gemischte Tafeln behalten `pestTraps`. Coco-Sack (`cocoBag`) ist stilisiert, keine exakte Plagron-Verpackung. Weitere neue Motive: `distilledWater` und `phDown`. Dünger/Enzyme verwenden `feed`/`enzyme` weiter. Keine neue Gießen-Aktion.
- Bestellliste, allgemeine Lagerkarten und Düngemittelzeilen zeigen Produktsymbole. „Produktsymbol“ in Einkaufs-/Lagerformularen mit Vorschau; in Düngemittelzeilen öffnet das Symbol die Auswahl. Abbrechen verändert keine gespeicherten Werte, erst Sichern übernimmt die Auswahl.
- Nachkaufen übernimmt eine manuelle Lagerzuordnung; Wareneingang in einen neuen Lagerartikel übernimmt die Einkaufszuordnung. Bereits bestehende Lagerartikel werden dadurch nicht umgeschrieben. Kontosync/Backup transportieren `iconKey` mit den vorhandenen Datensätzen.

## Manuelle Produkt-Preislisten (13.12.2026)
- Vierter Inventar-Reiter „Preise“, außerdem Preisliste je Einkaufs-/Lagerartikel. Datensatz `productPrice`: Produkt-ID oder freier Produktname, `cents` (ganze Euro-Cent), positive Bezugsmenge, Einheit, optional Gebindegröße und Shop, Datum, Notiz, reversible Archivierung. Neue Einträge ergänzen die Preis-Historie, Bearbeiten korrigiert einen Eintrag. Keine automatischen Händlerabfragen.
- Freie Einkäufe benötigen weiterhin keinen Lagerartikel. Bei Wareneingang in einen neuen Lagerartikel dessen freie Preis-Historie atomar über `productId` verknüpfen, damit sie auch nach Umbenennen erhalten bleibt. Keine Preise an einen bereits bestehenden Lagerartikel umhängen.
- Bestellliste: Positionspreise, Shop-Zwischensummen und Gesamtsumme; bei unbepreisten Positionen ausdrücklich Zwischensumme und Anzahl fehlender Preise. Teilen enthält bekannte Positionspreise und die Summe. Euro, ohne zusätzlich berechnete Versandkosten.
- Preis = eingetragene Cent × Einkaufsmenge ÷ Preis-Bezugsmenge, je Position auf Cent runden. Liter/ml und kg/g sind umrechenbar; Flaschen, Säcke, Packungen, Stück und freie Einheiten nicht untereinander umrechnen. Text wie „50-L-Sack“ ist eine Bezeichnung, keine erfundene Umrechnung.
- Automatisch den neuesten passenden Preis für Einheit und Shop verwenden, falls Shop/Gebinde eindeutig sind. Bei mehreren Shops/Gebinden Auswahl verlangen. Optional `shopping.priceId`; „Ohne Preis“ bleibt möglich. Archivierte/fehlende/inkompatible Preiszuordnungen als ungeklärt anzeigen.
- Beim Abhaken als gekauft Preis in `shopping.priceSnapshot` festhalten, einschließlich fehlendem Preis als `null`. Neue Preis-Einträge und reine Notizänderungen schreiben alte Kaufpreise nicht um. Alte Käufe ohne Snapshot bleiben ohne damaligen Preis. Erneut öffnen verwirft den Snapshot; bewusste Änderung von Menge/Einheit/Produkt/Shop/Preisauswahl berechnet neu.
- Preis-Eingabe akzeptiert auch Tausenderpunkt/Leerzeichen und €-Zeichen („1.299,00“, „1 299,00 €“); „1,299“ ohne Nachkommastellen bleibt als mehrdeutig ungültig.
- `prices.js` im Offline-Shell. Bestehende Kontosynchronisierung, Backups, `putFormItems`, `saveAction` und Schutz gegen veraltete Formulare verwenden.

## Mikroskopie-Fotos und Aufräumen (17.12.2026)
- Cloud-Bucket `photos` nimmt nur JPEG/PNG/WebP bis 10 MB. Passende Mikroskopie-Originale bleiben unverändert; andere Formate (z. B. BMP) oder zu große Dateien werden in voller Auflösung (max. 16 MP, iOS-Canvas-Grenze) als JPEG unter dem Limit gespeichert (`cloudSafeBlob`). Bereits wartende Fotos werden vor dem Hochladen genauso umgewandelt.
- Ein Foto-Upload-Fehler darf den Abruf neuer Cloud-Daten nicht blockieren: `syncNow` ruft `pull()` auch nach fehlgeschlagenem `flush()` auf und meldet den Fehler danach.
- Pflanze löschen entfernt ihre eigenen `microscopy`-Einträge und `harvest-archive:<id>` samt nicht mehr genutzter Fotos; Sorten-Aufnahmen im Zelt verlieren nur die Pflanzen-ID. Einzelne Mikroskopie-Aufnahmen lassen sich mit Rückfrage löschen; in einer Abschlussdokumentation verwendete Bilder bleiben erhalten.

## Ernte-Prüfung (22.12.2026)
- Eine Teil-Ernte zählt nur dann zum nächsten Run eines Zelts, wenn sie im selben Zyklus liegt (nach dem vorherigen Run und nicht vor dem Blütestart der Pflanzen der Schluss-Ernte). Bereits gespeicherte Runs werden nicht umgeschrieben.
- Teil-Ernten dürfen nicht hinter die Schluss-Ernte ihres Runs datiert werden, die Schluss-Ernte nicht vor eine Teil-Ernte.
- Blühende Pflanzen kommen nur über „Ernten“ ins Trockenzelt: „In anderes Zelt“ öffnet den Ernte-Dialog mit dem gewählten Trockenzelt, „Pflanze bearbeiten“ verweist auf Ernten. Bereits ohne Ernte verschobene blühende Pflanzen zeigen im Trockenzelt einen Ernten-Knopf.
- „Ernten“ ohne Zelt- oder Pflanzenkontext (Heute, Garten, Plus-Menü) wählt keine Pflanzen vor.

## Einheitliche Symbole (22.12.2026)
- Nutzerwunsch: Konsistenz in allen Icons und Anzeigen, keine fehlenden Kennzeichen. Keine System-Emojis neben den Picsart-Motiven stehen lassen; in Elementen mit Nutzertext (`.pname`, `.header-title`, `data-user-text`) das Symbol ausdrücklich mit `picsartIcon()` setzen, weil die automatische Ersetzung dort nicht greift.
- Jede Unterseite trägt im Seitentitel dasselbe Symbol wie ihr Eintrag unter „Mehr“ bzw. in der Navigation; Zelte Grow-/Trockenzelt, Pflanzen ihre Phase.
- Jede Erinnerung zeigt genau ein Symbol (`taskTitleHTML`): Aktion, sonst das Symbol im Titel, sonst Glocke. Gilt für Heute, Kalender, Zelt und Pflanze. Gespeicherte Titel nicht umschreiben.
- Jede Tagebuchzeile hat Symbol und Text, auch Aktionen ohne weitere Angaben („Netz gespannt“) und Notizen. Einzelprodukte ohne Mix nicht mit doppeltem Düngersymbol zeigen.
- Run-Zusammenfassungen verwenden `harvest`, 📋/`plan` bleibt Düngeplänen vorbehalten. „Ins Glas“ zeigt das Glas, nicht die Erntewaage. Ertrag pro Watt zeigt die Lampe. Abschließen zeigt die Archivbox.
- Eigene Motive seit 1.0.58: `prices` (Reiter/Seitentitel Preise, Knopf „Preisliste“ am Lagerartikel), `stockOut` („− Verbrauch“), `today` (Heute in Navigation und Kopf), `device` („Wie iPhone/Mac“). 📅 und der Kalender behalten `calendar`.
- Der gewählte Reiter wird nach jedem Seitenaufbau in den sichtbaren Bereich gerückt (`showActiveTab`).

## Backup, Zusatz-Abfrage und Lesbarkeit (22.12.2026)
- Backup-Datei: Kopfzeile mit allen Datensätzen, danach **eine Zeile pro Foto**, Ende `\n}}`. Sie bleibt gültiges JSON. Export und Import arbeiten Foto für Foto; nie wieder alle Fotos in einen einzigen Text packen (ab etwa 600 Fotos brach das ohne Meldung ab). Ältere einzeilige Backups bleiben importierbar.
- Seit 1.3.1: Eine beschädigte oder abgeschnittene Datei wird nicht mehr ganz abgelehnt. Die App fragt und übernimmt alles Lesbare, die Zahl der fehlenden Fotos steht in der Frage. Unlesbar bleibt nur eine Datei, deren erste Zeile (alle Datensätze) defekt ist. Leere Fotos gelten beim Export als fehlend.
- Der Import lädt auch Fotos übernommener Einträge hoch, die schon auf dem Gerät liegen: In der Cloud können sie gelöscht sein.
- Fehler beim Export immer sichtbar melden. Das letzte vollständige Backup steht im synchronisierten Datensatz `backup-info` (`type:'backupInfo'`, `at`, `photoCount`). Abgebrochene, fehlgeschlagene und unvollständige Backups zählen nicht.
- „Mehr“ zeigt das letzte Backup. Nach 14 Tagen steht „Backup sichern“ unter „Demnächst“ in Heute, ohne bei „heute fällig“ mitzuzählen. „Alle Daten löschen“ bietet zuerst ein Backup an.
- Fällige Zusatzpläne (z. B. Enzyme) sind beim Düngen **nicht vorgewählt**. Ist beim Sichern nichts ausgewählt, fragt die App nach; erst die Antwort bucht den Zusatz. „Nein“ lässt ihn fällig, „Zurück zum Eintrag“ speichert nichts. Zusätze „bei jeder Gabe“ (`interval:1`) bleiben vorgewählt.
- Trockenzelt-Kopf: Beschriftung „Startdatum“. Bei langen Pflanzennamen in der Pflanzenleiste bleibt die Nummer immer sichtbar (`miniName`).
- Zeltnamen und Phasen-Pillen brauchen in beiden Farbmodi mindestens 4,5:1 Kontrast. `color-scheme` folgt dem gewählten Farbmodus.

## Domes (22.12.2026)
- Zwei Arten: eigenständiger Anzuchtdome für Samen und Stecklingsdome (`domeMode:'cutting'`), der an einem Anzuchtzelt hängt (`parentEnvId`). Farbe und Lichtzustand des Stecklingsdomes kommen vom Anzuchtzelt; Lichtänderungen dort erfassen auch seine Stecklinge.
- Klimaziele und Lichthinweise stehen in `DOME_CARE` (`dome.js`), Quellen in `docs/dome-klimaziele.md`. Stecklinge nach Tagen im Dome (1–4, 5–8, ab 9), der jüngste zählt; Samen bis zum ersten Keimling, danach Keimlinge. Vergangene Messungen mit dem damaligen Ziel bewerten.
- Lichtbeginn: Stecklinge ab Tag 1 schwach, 18–24 Stunden; Samen ab Durchbruch, 18 Stunden. Nur in Worten und Stunden, kein PPFD/DLI.
- In Domes kein VPD, kein Düngen, Ernten, Beschneiden, Licht einstellen und keine Phase-Aktion. Klima, Befeuchten und Lüften liegen als Knöpfe auf Karte und Seite; Befeuchten/Lüften bucht mit einem Tipp.
- Umzug aus dem Dome ist in jeder Phase und mit eigenem Datum möglich und ändert keine Phasendaten. „Bewurzelt am“ steht nur im Eintrag (`domeRooted`), nicht zusätzlich an der Pflanze.

## Bestellliste und Lager, Ergänzung (22.12.2026)
- „Ins Lager übernehmen“ schlägt die Menge in der Lagereinheit vor: kg/g und L/ml umgerechnet, sonst leeres Feld. Selbst eingetippte Mengen nie überschreiben.
- Steht ein Lagerartikel offen auf der Bestellliste, öffnet die Lagerkarte diesen Einkauf („Einkauf ansehen“), statt einen zweiten anzulegen.
- „Nachkaufen“ schlägt immer das Dreifache des Mindestbestands als Kaufmenge vor (Wunsch des Nutzers, 23.12.2026), zuzüglich einer offenen Fehlmenge. Die Menge bleibt änderbar.
- „Gekauft“ und „Archiv“ bleiben nach Buchungen aufgeklappt; die Suche zeigt Treffer beider Gruppen mit passender Anzahl.
- Mengen zeigen Flasche/Flaschen, Sack/Säcke und Packung/Packungen passend zur Zahl (`countUnit`). Gespeichert bleibt die eingetragene Einheit.
- Ein ins Lager übernommener Einkauf gehört über seinen Wareneingang zum Lagerartikel, auch wenn dieser umbenannt wurde (eine gemeinsame Preisliste).
- Unlesbare Zahleneingaben stoppen das Speichern mit Hinweis (`unreadableNumber` in `saveAction`), statt den alten Wert still zu löschen.
- Ertrag nach Sorte zählt gleiche Sorten unabhängig von Groß-/Kleinschreibung zusammen.

## Sync und Datensicherheit (22.12.2026)
- Zelte und Pflanzen werden bei gleichzeitigen Änderungen **feldweise** zusammengeführt (`mergeRecord`, gemeinsamer Ausgangsstand `base` in der Warteschlange): Hat nur ein Gerät ein Feld geändert, bleibt dessen Wert; haben es beide geändert, gilt der neuere. Phasen zählen einzeln. Alle anderen Datensätze bleiben als Ganzes beim neueren Stand, weil ihre Felder zusammengehören.
- `put`/`del` schreiben Datensatz und Warteschlange in einer Transaktion (`commitLocal`). Cloud-Daten erst nach erfolgreichem lokalen Speichern anzeigen und als abgeholt merken (`storeRemote`, `pullMark` je Fenster).
- Cloud-Abruf nach `id` sortiert blättern. Anfragen haben eine Zeitgrenze (`cloudFetch`). Ein abgelehntes Foto hält die übrigen nicht auf.
- Dialoge schreiben nie einen beim Öffnen gemerkten Datensatz zurück: aktuellen Stand holen oder mit `invCurrent` ablehnen.
- Folgetermine wiederkehrender Erinnerungen haben feste IDs `<seriesId>~<Datum>`, damit zwei Geräte keinen doppelten Termin anlegen.
- Bleibt die App offen, aktualisiert sie sich bei Tageswechsel und Lichtwechsel selbst (`refreshClock`), nie während einer Eingabe.
- Unbrauchbare Datensätze (Eintrag ohne Datum, Sorte ohne Namen) werden beim Start, Import und Sync übersprungen (`usableRecord`), nicht gelöscht.
- Zwei-Geräte-Tests nutzen die nachgebaute Cloud in `checks/cloud-sim.cjs`.
- Abmelden gilt nur für dieses Gerät (`scope:'local'`) und muss auch ohne Netz klappen. Ohne Netz zählt eine abgelaufene Anmeldung weiter als angemeldet (`signedIn()`). Solange beim Anmelden offen ist, welcher Datenstand gilt, ruht der Abgleich.
- Einträge, die beim Abhaken mit einem Tipp entstehen, haben die feste ID `task-log-<Erinnerung>` (`taskLogId`). Fotos werden erst nach dem Abruf aus der Cloud gelöscht (`flushPhotoRemovals`).
- Jedes Eingabefeld braucht ein Label oder `aria-label` (Test prüft das). Nach einem Seitenaufbau bleibt der Fokus auf demselben Knopf (`refocus`).

## Growraum: passende Vorschläge und Aktionen eintragen (23.12.2026)
- Nutzer hat bestätigt: Die App schlägt Growraum-Aufgaben aus vorhandenen Daten vor („Passt gerade“ im Reiter „Offen“, `room-hints.js`). Vorschläge werden bei jeder Anzeige berechnet; gespeichert wird erst nach „Sichern“ im Aufgaben- oder Logbuch-Formular. Nicht in Heute, Kalender oder den Kennzahlen zeigen, solange sie nur Vorschläge sind.
- Quellen: Blüteziel in höchstens 10 Tagen oder erreicht (Trockenzelt vorbereiten, mit Hinweis auf noch hängende Pflanzen), zwei Raumklima-Messungen der letzten 3 Tage über dem Blüte-Zielbereich (`TARGET.flower`), Growraum-Ausrüstung (Messgeräte, Raumluftfilter, Entfeuchter; Richtwert 30 Tage) und der eigene Rhythmus aus dem Logbuch (ab drei verschiedenen Tagen, mittlerer Abstand). Der eigene Rhythmus geht dem Richtwert vor.
- Reinigung nach der Ernte **nicht** vorschlagen: Dafür legt das Ernten bereits die Zelt-Erinnerung „Gründliche Reinigung“ an. Granulat und Nachkaufen stehen ebenfalls schon in Heute.
- Aufgaben und Logbuch-Einträge aus Vorschlägen tragen `hintKey`; so gilt ein Vorschlag auch nach Umbenennen als geplant oder erledigt. „Ausblenden“ speichert `roomHint` (`room-hint:<key>`, `until`) für 14 Tage und lässt sich zurücknehmen.
- „Aktion eintragen“ öffnet das Logbuch-Formular mit häufigen Aktionen (eigene zuerst) und den Knöpfen Heute, Gestern, Vor 3 Tagen, Vor 1 Woche. Auf Nutzerwunsch ergänzt: Messgeräte kalibrieren (eigener Bereich „Messgeräte“), pH-Elektrode, Wassertank, Raumluftfilter und Entfeuchter reinigen, Müll entsorgen. Auswahl klein halten.

## Nützlinge, Vorbeugen und Mehltau (23.12.2026)
- Nutzer wählte „Paket 1 aber mit Vorbeugetipps, Mehltau extra“ (`beneficials.js`, `beneficials.css`, Quellen in `docs/nuetzlinge.md`). Nicht gewählt: Vorbeugeplan als zuordenbare Vorlage und Auszählung der Klebetafeln.
- Schädlingskontrollen speichern einen Befund am Log (`finding:{result:'none'|'suspect'|'sure',pests,level}`). Abhaken einer Kontroll-Erinnerung fragt „Nichts gefunden“ oder „Befund eintragen“. Ältere Problem-Einträge mit Schädlingsnamen zählen als Verdacht; bestehende Einträge nicht umschreiben.
- Offene Befunde werden aus den Einträgen der Pflanzen im Zelt berechnet und laufen nach 21 Tagen ab. „Nichts gefunden“ schließt sie nur für die kontrollierten Pflanzen, ein neuer Befund ersetzt ältere Vermutungen.
- Nützlinge nur bei bestätigtem Befund vorschlagen, bei Verdacht erst „Jetzt bestimmen“. Klima (Ø 7 Tage), Lichtstunden, Zeltgröße und Blütewoche prüfen. Bestellung, Einsatz und Erinnerungen erst nach „Sichern“; „Ausblenden“ gilt 14 Tage (`roomHint`). Nützlinge gehören nicht in den Lagerbestand.
- Ein Einsatz ist ein Abwehrmittel-Eintrag mit `pest.key` und `pest.against`. „Erneut einsetzen“ ist eine Erinnerung mit `beneficial`, die beim Abhaken das Einsatz-Formular öffnet. Sind die behandelten Pflanzen inzwischen umgezogen, öffnet es sich in ihrem neuen Zelt. Die Erinnerung selbst ändert die App nicht. „Abwehrmittel wie zuletzt“ wiederholt nie einen Nützling.
- Verträglichkeit warnt in beide Richtungen, sperrt aber nie. Einzelheiten stehen unter „Kombinationen, Abstände und Resistenz“.
- Mehltau ist ein Pilz und führt nie zu Nützlingen: eigene Seite und Schritte je Phase. Ab Blütewoche 4 nicht mehr in die Blüten sprühen. An der Sorte lässt sich „Robust/Anfällig“ vermerken (`strain.mildew`).
- Ausgebaut mit 1.0.69 (Nutzer: „noch detaillierter ausarbeiten und optimieren“). Daten und Texte stehen in `pest-data.js`, die Auswertung in `beneficials.js`. `assets/pests/*.svg` sind eigene Zeichnungen zum Bestimmen, keine Symbole, und gehören in den Offline-Shell.
- Bestimmen: Stehen mehrere Schädlinge im Verdacht, vergleicht das Formular sie mit Bild und Prüftipp. Andere Schädlinge und die Suche nach Anzeichen (`PEST_SIGNS`) sind eingeklappt. Einen Befund speichert nur die Auswahl des Nutzers. „Nur gelbe Ränder“ verweist auf den Runoff-EC statt auf einen Schädling.
- Am Zelt steht nur der nächste Schritt mit **einem** Knopf (Nutzer wählte „Kürzer und klarer“): Verdacht → „Jetzt bestimmen“, bestätigter Befund → „Jetzt tun“ und „Kontrolle eintragen“, ohne Befund → „Kontrolle eintragen“. Bestätigte Befunde stehen vor Verdacht, nur der erste Block ist offen.
- Alles Weitere ist eingeklappt: Vorschlag samt Begründung, laufende vorbeugende Einsätze, Vorbeugetipps, „Nützling eintragen“ und der Katalog. Sofortschritte kurz halten, am Handy höchstens zwei Zeilen.
- Auf Blättern enden Vorschläge 4 Wochen vor dem Blüteziel, im Substrat zählt die Zeit bis zur Wirkung plus eine Woche. Die Woche entfällt, solange in anderen Zelten oder Domes junge Pflanzen stehen. Danach steht am Zelt „Für Nützlinge ist es jetzt zu spät“, „Trotzdem möglich“ sperrt nichts.
- Vorbeugend ein Tütchen je Pflanze (4 Wochen), bei Befall Tiere pro m². SF-Nematoden zählen nach dem Substrat in den Töpfen, nie nach der Zeltfläche. Nach einem Einsatz vergleicht die App die Stärke vor dem Einsatz mit der letzten Kontrolle.
- Ab Blütewoche 4 weist die App auf geplante Spritzungen hin. Erinnerungen ändert nur der Nutzer.
- „Jetzt bestimmen“ beantwortet den Verdacht für alle betroffenen Pflanzen (`finding.checked`), auch wenn nur einzelne als befallen gewählt werden. Kontrollen einzelner Pflanzen schließen einen Befund Pflanze für Pflanze.
- Vorbeugetipps stehen eingeklappt am Zelt und richten sich nach der Phase.
- Nutzerwunsch (24.12.2026): „Prüfe alle Informationen besonders im Bezug auf die persönlichen grow Umgebungen“. Seit 1.0.87 passen Tipps und Vorschläge zu Coco, Topfgröße, Luftfeuchte und Lichtzeiten der Zelte. Werte in `pest-data.js` nur zusammen mit ihrer Quelle in `docs/nuetzlinge.md` ändern, eigene Annahmen dort als solche eintragen.
- In Coco nie raten, das Substrat abtrocknen zu lassen, dabei steigt der EC. Feuchtere Luft für Raubmilben nur in der Vegetation empfehlen, nie in der Blüte.
- Sind Trauermücken in einem Zelt bestätigt, steht bei den anderen Zelten und im Dome je eine Zeile dazu. Einen eigenen Schädlingsblock bekommt der Dome nicht.
- Nützlinge zeigen das eigene Symbol `beneficial`.

## Kombinationen, Abstände und Resistenz (23.12.2026)
- Nutzerwunsch: „Baue ein System ein das uns vor Kombinationen von nützlingen und u deren Abwehrmitteln warnt zeitlicher Abstand Resistenz vorbeugende Maßnahmen“. Alle Prüfungen stehen in `compat.js` (`compat.css`), die Daten in `pest-data.js` (`AGENTS`, `AGENT_PAIRS`, `SPECIES_PAIRS`), Quellen und Annahmen in `docs/kombinationen.md`. Neue Mittel oder Paare nur dort ergänzen und mit der Doku gemeinsam ändern.
- Warnungen sperren nie und schreiben nichts. Erinnerungen und Einträge ändert nur der Nutzer; „Auf den … verschieben“ und „Für den … vormerken“ füllen nur das Formular bis „Sichern“.
- Jede Warnung nennt den Grund und, wo es einen Abstand gibt, den ersten freien Tag. Geplante Mittel zählen dabei mit (`findFreeDay`); lassen wiederkehrende Erinnerungen keine Lücke, nennt die App kein Datum. Nachgefragt wird bei „wie zuletzt“ und beim Abhaken einer Erinnerung nur, wenn Nützlinge oder ein anderes Mittel betroffen sind. Bei „wie zuletzt“ zusätzlich bei Blüte, Resistenz und Giftigkeit.
- Fehlende Daten als fehlend benennen, eigene Annahmen als „vorsichtshalber“ (`assumed`). Knoblauchsud, Purolyte und unbekannte Mittel: 1 Woche. Nikotin: 4 Wochen. Nie „verträglich“ schreiben, wo die Quellen nur nichts nennen.
- Der Wirkstoff wird am Namen erkannt oder am Mittel gewählt (`pestp.agent`, „Nicht in der Liste“ bleibt unbekannt). Er steht nur am Mittel, Einträge bleiben unverändert.
- Resistenz: Dieselbe Wirkung ist zweimal hintereinander in Ordnung, beim dritten Mal rät die App zum Wechsel. Klebetafeln und Purolyte zählen nicht als Wechsel.
- Am Zelt und in Heute steht nur die wichtigste Warnung einer Erinnerung in einer Zeile. Alles Weitere steht auf der Seite „Kombinationen prüfen“ (Pflanzenschutz, Wissen und am Zelt unter „Nützlinge & Vorbeugen“). Ein leeres Zelt zeigt dort nur Tipps zum Reinigen.
- Gespeicherte Einträge zeigen erst nach einer Änderung einen Hinweis.

## Wissen (23.12.2026)
- Nutzerwunsch: Der Düngervergleich steht als Wissensdatenbank in der App (Mehr → Wissen, `knowledge.js`, `knowledge.css`). Artikel sind fest mitgeliefert, offline lesbar und legen keine Datensätze an. Neue Artikel kommen in `KNOWLEDGE`.
- Nur eine Wissensrubrik: Vorhandene Seiten (Nützlinge & Vorbeugen, Mehltau, Kombinationen prüfen) werden über `KNOWLEDGE_PAGES` verlinkt, ihre Inhalte nicht kopiert.
- Empfehlung im Vergleich: bei Peters bleiben, Athena Core aufbrauchen und danach durch Kalksalpeter **plus Eisenchelat** ersetzen. Core enthält Eisen und Spurenelemente, Kalksalpeter nicht; diesen Hinweis nie weglassen. Preise und Studien tragen ein Datum; Annahmen und Rechenweg in `docs/duengervergleich.md`. Werte dort und im Artikel gemeinsam ändern.
- Artikel ändern keine Düngepläne und ordnen nichts zu. „Plan vorhanden“ erscheint nur, wenn ein passender Plan vorhanden ist.
- Wissen zeigt das Buch, ein Artikel das Symbol seines Themas.
- Coco-Anbau (Nutzerwunsch: „Wissensdatenbank erweitern um coco Anbau, nützliche Informationen mit Bezug zu meiner Anbaumethode“): fünf Artikel in `coco.js`, Quellen, Rechenweg und Abweichungen in `docs/coco-anbau.md`. Gleicher Aufbau: Kurz gesagt, Abschnitte, eingeklappter Hintergrund, Weiterlesen, Quellen, Stand. Kurz halten.
- Grenzen für Drain-EC, Ablauf, pH und Spülen in Artikeln immer aus `mixing.js` und den Düngeplänen übernehmen, keine abweichenden Werte einführen.
- „Dein Blühzelt“ im Artikel „Gießmenge und Rhythmus“ rechnet aus Zeltgröße, Topfgröße, Pflanzenzahl und Düngetagen auf dem Gerät. Persönliche Zahlen nie in den Code schreiben. Es ist eine Schätzung: Entscheidend bleibt das Topfgewicht (11-L-Topf etwa 2 bis 2,5 kg leichter). Den Abstand ändert nur der Nutzer, die Studienlage dazu ist bei Cannabis gemischt.
- `assets/leaves/*.svg` sind eigene Zeichnungen zum Bestimmen von Mängeln, keine Symbole, und gehören in den Offline-Shell. Siehe „Mangelerkennung“.
- Nutzerwunsch (25.12.2026): „Wissendatenbank angand neuer Funktion ergänzen“. Vier Artikel in `guides.js` (Blätter mikroskopieren, Mikroskop am Mac, Dome, Messgeräte) mit gleichem Aufbau, Quellen und Annahmen in `docs/wissen-neue-funktionen.md`. Klimaziele im Dome-Artikel kommen immer aus `DOME_CARE`.
- Bekommt eine neue Funktion einen Artikel, steht dort, wo sie benutzt wird, höchstens eine Zeile dazu (`knowledgeRows` in `.know-more`). Tutorials und KI-Auswertung sind in Wissen nur verlinkt.
- `assets/leafscope/*.svg` sind eigene Zeichnungen, keine Symbole, und gehören in den Offline-Shell.

## Mischanleitung und Drain-EC (23.12.2026)
- Nutzerwunsch: „Anleitung zum mischen in die App einfügen“ und die Kurskorrektur (hoher Drain-EC, Umstellung auf den Plan) in die App einarbeiten. Alles in `mixing.js`/`mixing.css`, Quellen und Rechenweg in `docs/mischanleitung.md`.
- Schritte, Gramm und Ziel-EC kommen aus dem Düngeplan samt Stärke des Zelts, nie eigene Mengen in der Anleitung pflegen. Reihenfolge: Wasser, pH-Minus bis etwa pH 6, Grunddünger, Bittersalz, Calcium (Core/Kalksalpeter) zuletzt, auffüllen, EC, Zusätze, pH. Häkchen liegen nur auf dem Gerät und gelten 12 Stunden.
- Drain-EC gegen den EC der letzten normalen Gabe: 500–1500 darüber „etwas hoch“, mehr als 1500 „spülen“ (Richtwerte aus den Plänen, `DRAIN_RAISED`, `DRAIN_FLUSH`, je Plan änderbar). Fehlt der gemessene EC einer Gabe, zählt ihr Ziel laut Plan (`feedEc`). Nur Einträge der letzten 14 Tage, Umtopfen setzt zurück, bei Umzug folgt der Wert der Pflanze.
- Am Zelt steht nur der nächste Schritt mit höchstens **einem** Knopf (`drainBox`). Ist Spülen nötig, rücken die Planmengen als „Nach dem Spülen laut Plan“ in den Hintergrund und der Knopf „Mischanleitung“ entfällt. Auf der Übersichtskarte nur „Spülen nötig“.
- Spülen ist ein Dünge-Eintrag mit `mixName` „Spülmischung“, ohne Planstufe und unabhängig vom Prozentregler. „Wie zuletzt“ wiederholt nie eine Spülung. Solange gespült werden muss, öffnet eine Dünge-Erinnerung das Formular mit dem Hinweis, statt die normale Gabe still zu buchen.
- Die Spülmenge ist geschätzt und steht als Spanne da. Entscheidend ist der gemessene Drain-EC.
- Sanfter Einstieg (`planPace`): nach einer Umstellung höchstens 85 % und nur etwa 100 µS/cm über der letzten Gabe, größere Sprünge findet der Nutzer zu hoch. Nach zwei Gaben mit dieser Stärke schlägt das Zelt den nächsten Schritt vor (höchstens 150 mehr), ab 85 % entscheidet der Nutzer. Kein Vorschlag zum Erhöhen bei hohem Drain-EC, nach eigenem Absenken oder wo der Plan selbst schwächer wird.
- Plan, Stufe und Stärke stellt nur der Nutzer ein, die App schlägt höchstens vor.
- Nutzerwunsch (23.12.2026): „Empfehlung zum spülen einbauen wenn der Wert zu hoch ist mit Anleitung je düngeplan“. Jeder Plan hat eine eigene Spülmischung und Spülanleitung, Abschnitt „Spülen bei hohem Drain-EC“ auf der Planseite. Am Zelt gilt die Mischung seines Plans, ohne Plan 4 g Bittersalz und 12 g Core auf 40 L.
- Die Mischung leitet `flushMix` aus den Produkten des Plans ab (Calciumprodukt und Bittersalz, sonst der verdünnte Dünger der Stufe). Gespeichert werden nur eigene Werte: `plan.flush` mit `amounts` (g je Tank), `ec` und `over` (Grenze über der Gabe). Leere Felder behalten den Vorschlag, 0 lässt ein Produkt weg. Einen unbekannten EC nicht erfinden.
- Beim Eintragen bewertet die App einen getippten Runoff EC sofort (`drainCheck`). Beim Öffnen eines alten Eintrags erscheint keine Bewertung.
- Nutzerwunsch (23.12.2026): Fehlt der Runoff EC seit 7 Tagen (`DRAIN_REMIND`) oder nach einer Spülung, erinnert ein neuer Dünge-Eintrag ans Mitmessen (`drainDue`). Beim Abhaken einer Dünge-Erinnerung steht es in der Meldung. Es ist nur ein Hinweis: nichts sperren, nicht nachfragen, keine eigene Aufgabe anlegen. Umtopfen beginnt neu.
- „Spülen“ steht nicht mehr unter Training, weil es als Düngen eingetragen wird. Alte Trainings-Einträge mit „Spülen“ behalten den Wert.

## Spülen als Aktion (25.12.2026)
- Nutzerwunsch: „Spülen einbauen als Aktion nicht nur Anleitung“ und beim Spülen den Ausgangswert eintragen, „damit ich es nachträglich nochmal umrechnen kann“. „Spülen“ steht seit 1.8 neben „Düngen“ im Eintrag, im Plus-Menü und bei den Sofortmaßnahmen (Zelt und Pflanze), auch ohne hohen Drain-EC. Auf den Übersichtskarten steht es nicht, die findet der Nutzer schon voll.
- Gespeichert wird es weiter als Dünge-Eintrag mit `mixName` „Spülmischung“ (`acts:['water','feed']`), `flush` gibt es nur als Kachel im Formular (`FLUSH_ACT`, `startFlush`, `flushCard`). Farbe wie Düngen, Symbol blauer Tropfen, im Tagebuch heißt es „Spülen“.
- Düngen und Spülen schließen sich im Formular aus. Beim Wechsel bleiben eigene Mengen der anderen Seite bis zum Sichern gemerkt.
- Weicht der Ausgangs-EC vom Plan ab, bleibt der EC der Mischung und die Gramm ändern sich (`flushMix`). Vorher blieben die Gramm. Die Planseite zeigt die unveränderten Mengen (`plainFlushMix`).
- Die Spülanleitung hat dieselben Felder wie die Mischanleitung. Am Zelt gilt der Wert für alle Zelte, im Eintrag nur für ihn.
- In gespeicherten Spülungen und bei eigenen Mengen rechnet erst „Mengen umrechnen“ neu. Andere Produkte im Eintrag bleiben.

## Pflanzenauswahl im Eintrag (23.12.2026)
- Ab sieben Pflanzen zeigt ein neuer Eintrag nur „Alle N Pflanzen · Auswahl ändern“, solange alle gewählt sind. Bei einem Befund steht die Auswahl immer offen. In Kontrollen kommt erst der Befund, dann die Pflanzen.

## KI-Auswertung (23.12.2026)
- Nutzerwunsch: „Ohne viel Aufwand“ und „Ohne api am besten“. Deshalb kein API-Schlüssel, kein Server und kein Startschlüssel: Die App packt Tagebuch und Fotos in **ein PDF**, der Nutzer teilt es mit der Claude-App, die Antwort steht dort. Alles in `ai-share.js`/`ai-share.css`. Keinen automatischen Weg bauen, ohne ihn zu fragen (der ältere Entwurf dazu, PR #60, ist geschlossen).
- Einstieg: Mehr → „KI-Auswertung“ (eigene Seite mit Tipps) und Zelt-Menü „Mit Claude auswerten“ (öffnet gleich das Fenster). Teilen und Sichern legen keine Datensätze an.
- Eine einzige Datei, weil Teilen-Menüs mehrere Bilder plus Text nicht zuverlässig annehmen. Claude liest Bilder in PDFs bis 100 Seiten. Der Auftrag (`aiTask`) steht auf der ersten Seite, jedes Foto auf einer eigenen Seite mit Nummer, Zelt und Datum. Das PDF wird ohne Bibliothek geschrieben, Fotos sind verkleinerte Kopien ohne Ortsangaben.
- Fotos reihum aus allen Zelten, höchstens 12: je Zelt vor allem der neueste Tag, dazu ältere zum Vergleich, Fotos mit Befund etwas früher. Preise, Bestellliste und Lager gehören nicht hinein, auch kein Material aus Growraum-To-dos.
- Bewertungen der App (Drain-EC, Zielbereiche, offene Befunde) stehen als Text beim Zelt, damit Claude ihnen nicht widerspricht. Neue Prüfungen dort ergänzen (`aiTentText`).
- Das PDF ist fertig, bevor der Knopf aktiv wird: Safari öffnet das Teilen-Menü nur direkt nach dem Antippen.
- Nutzerwunsch (23.12.2026): „Optimiere bitte diese k.i Auswertung beziehe auch andere Daten in die Auswertung mit ein falls relevant“. Seit 1.0.77 fasst das PDF je Zelt Klima (Licht an und aus getrennt, bewertet nach der Phase am Messtag), Düngung und Mittel der letzten 60 Tage zusammen. Dazu kommen Düngeplan mit Regeln und Wasserwerten, Zusatzpläne, Ernten und Erträge, Mikroskopie, Warnungen zu Erinnerungen und Geräte im Raum.
- Nur aufnehmen, was die Antwort besser macht, und nur zu den gewählten Zelten. Regeln zu Dünger und EC stehen im Auftrag nur, wenn ein Growzelt dabei ist. Für Domes gelten die Richtwerte aus `DOME_CARE`.
- Fehlende Messungen nennt das PDF ausdrücklich („Fehlt: …“), statt sie wegzulassen. Neue Daten bringen keine neuen Bedienelemente mit.
- Nutzerwunsch (23.12.2026): „Ausbau k.i“ und „Ja sie soll mir auch spezialisierte tips vorbereiten und im Verlauf personalisieren“. Seit 1.0.82 wählt der Nutzer ein Thema (`AI_TOPICS`: Überblick, Problem klären, Düngung, Ernte, Nächster Run) und kann eine Frage dazuschreiben. Themen, die zum gewählten Zelt nicht passen, erscheinen nicht. Zeitraum und Fotos sind eingeklappt.
- Rückweg in `ai-tips.js`: Claude endet mit Zeilen für die App (`AI_LINES`: Erinnerung, Tipp, Gelernt). „Antwort übernehmen“ liest nur diese Zeilen. Gespeichert wird nur, was angehakt ist und erst nach „Sichern“, nie der Text der Antwort. Der Rückweg ist freiwillig, die Auswertung geht auch ohne ihn.
- Datensätze: `aiNote` (`kind:'tip'` mit `from`/`until` und `rating` helped/wrong, `kind:'fact'` für „Gelernt“), Erinnerungen tragen in `task.ai` den Tag der Auswertung. Eine Aktion oder ein Mittel wird daraus nie automatisch gebucht. Ein neuer Stand von „Gelernt“ ersetzt den alten über sein Kürzel (letzte vier Zeichen der ID).
- Persönlich wird es dadurch, dass „Gelernt“ und alles aus früheren Auswertungen im nächsten PDF stehen: Offenes immer, Abgeschlossenes 90 Tage lang. Jeweils nur zum gewählten Zelt, dazu das Allgemeine.
- Schritte und Tipps aus der Antwort, die vom Sprühen sprechen, prüft die App mit ihren eigenen Regeln (`sprayWarnings`) und zeigt den Hinweis vor dem Sichern. Sie sperrt nichts.
- Am Zelt und am Dome steht nur eine eingeklappte Zeile „Von Claude“ mit offenen Erinnerungen, laufenden und kommenden Tipps. In Heute keine Tipps anzeigen, dort stehen nur die übernommenen Erinnerungen („von Claude“).
- Nutzerwunsch (23.12.2026): Tipps nach Zelt sortiert mit Datum, „die Erinnerungen zugeordnet werden können und zur nächsten Frage mitwirken können“ und „Optimiere den ganzen Ablauf sodass alles mehr übersicht erhält“. Seit 1.0.84 hat die Seite je Zelt eine Karte („Allgemein“ zuletzt), darin je Auswertung mit Datum erst Offenes, dann Erledigtes. Die neueste Auswertung und alles mit Offenem bleiben sichtbar, der Rest steht unter „Frühere Auswertungen“.
- Aus jeder Erinnerung lernt die nächste Auswertung: offen, überfällig, erledigt (`doneAt`), Bewertung (`rating`), Ergebnis (`result`) oder verworfen (`skipped`). Bewertung und Ergebnis sind freiwillig, nie nachfragen. Beim Wieder-Öffnen und beim Folgetermin einer Wiederholung beginnt der Stand neu.
- Eigene Erinnerungen ohne Tagebucheintrag stehen ebenfalls im PDF, offene und im Zeitraum erledigte.
- Mit „ersetzt <Kürzel>“ ändert Claude auch offene Schritte und laufende Tipps, statt sie zu verdoppeln. Erinnerungen mit Aktion oder Wiederholung hat der Nutzer selbst angepasst, sie bekommen kein Kürzel.
- Erkennt die App das Zelt einer Zeile nicht, wählt es der Nutzer im Fenster „Übernehmen“. Nichts raten.
- Dieselbe Antwort zweimal übernehmen ändert nichts: Bereits Übernommenes ist gesperrt, auch wenn es heute schon erledigt wurde. Ersetzt Claude einen Schritt, gehört ein altes Ergebnis nicht mehr dazu.
- Nach dem Teilen hebt die Seite „Antwort übernehmen“ zwei Tage lang hervor (`gwj.aiShared`, nur auf dem Gerät).
- Nutzerwunsch (24.12.2026): „K.i Modus optimieren“. Seit 1.0.90 schlägt die Seite unter „Lohnt sich gerade“ höchstens drei Auswertungen vor (`aiSuggestions`): Problem (Drain-EC zu hoch oder neuer Befund), Ernte (Blüteziel in höchstens 14 Tagen), Nächster Run (Zelt leer nach der Ernte), sonst die letzte Auswertung vor mindestens 7 Tagen. Berechnet, nie gespeichert, nicht in Heute. Was die letzte Auswertung des Zelts schon kannte, ist kein Anlass mehr. Im Fenster ist das passende Thema vorgewählt, eine eigene Wahl bleibt.
- Beim Abhaken einer Erinnerung von Claude bietet die App das passende Formular an (`AI_FORMS`, am Wortlaut erkannt), „Nur abhaken“ bleibt möglich. Der eingetragene Wert steht an der Erinnerung und im nächsten PDF. Eigene Erinnerungen haken wie bisher direkt ab.
- Ein notiertes Ergebnis bleibt beim Wieder-Öffnen gespeichert, gilt aber erst nach dem nächsten Abhaken wieder (weder am Zelt noch im PDF).
- „Antwort übernehmen“ liest beim Öffnen einmal die Zwischenablage und füllt sie nur ein, wenn Zeilen für die App darin stehen. Gespeichert wird weiter erst mit „Sichern“.
- Im PDF stehen der Rat der App zu offenen Befunden, Warnungen zu eingetragenen Mitteln, Schädlinge in den anderen Zelten und beim Thema „Nächster Run“ die Pflanzen aus Anzucht und Dome. Zelte ohne Pflanzen bekommen nur übrige Fotoplätze. Die Antwort ist auf etwa 350 Wörter (ein Zelt) oder 600 Wörter begrenzt.
- Geänderte Zeilenformate immer in `AI_LINES`, `aiReadAnswer` und `aiTask` gemeinsam anpassen. Alte Schreibweisen weiter annehmen.
- Nutzerwunsch (25.12.2026): „K.i Auswertung um Mikroskopie Bilder erweiter“. Seit 1.4 kommen Trichom-Aufnahmen auch nach der Ernte ins PDF, je Sorte und mit dem Zelt vom Tag der Aufnahme. In „Ernte“ und im eigenen Thema „Mikroskopie“ stehen sie vorn, sonst belegen sie höchstens ein Viertel der Fotos. „Problem“ und „Düngung“ bekommen nur Aufnahmen blühender Pflanzen.
- Welche Fotos einer Kontrolle vom Blatt-Mikroskop stammen, steht in `log.scoped`. Im PDF heißen sie „Mikroskop (Blatt)“, Trichome „Mikroskop (Trichome)“. Breite Aufnahmen stehen auf Querseiten.
- Claude soll zuerst selbst nach dem Bild urteilen und danach mit `ripeness` und Notiz des Nutzers vergleichen. Regeln zu Trichomen und Blättern stehen nur im Auftrag, wenn solche Aufnahmen dabei sind.
- „Mit Claude auswerten“ im Reiter Mikroskopie erscheint nur bei Aufnahmen der letzten 30 Tage. Erinnerungen von Claude zu Trichomen öffnen das Aufnahme-Formular, die Einschätzung wird zum Ergebnis.
- Nutzerwunsch (25.12.2026): „Schaue ob auch andere wichtige Bereiche fehlen in dieser k. I Auswertung“. Ergänzt: Hinweise aus „Blätter & Nährstoffe“, Gießabstand (`cocoRhythm`), Vorschlag zur Stärke (`planPace`), Erntebewertungen und Abschlussnotizen, Sortentyp und Wirkstoffgehalt, Granulat ab zwei Runs, letzte Kalibrierung und Pflege aus den 45 Tagen vor dem Zeitraum. Zeigt die App am Zelt einen neuen Hinweis, gehört er auch ins PDF.
- Weiterhin nicht im PDF: Preise, Bestellliste, Lager und Material. Der Lampenabstand steht seit 2.3 im PDF, wenn er unter „Zelt einrichten“ eingetragen ist.

## Mikroskopie bei Curing und im Archiv (23.12.2026)
- Nutzerwunsch: Die Trichom-Aufnahmen stehen auch auf „Curing-Chargen“ und im Archiv, je Sorte zusammengefasst (`microscopyByStrain` in `microscopy.js`). Ein gemeinsames Sortenbild erscheint dort nur einmal, auch wenn es an mehreren Pflanzen hängt.
- Beide Stellen zeigen nur an. Hinzufügen, Vergleichen und Löschen bleiben an der Pflanze und am Zelt. Im Archiv zählen auch Bilder mit, die nur noch in der Abschlussdokumentation liegen.

## Fehlersuche (24.12.2026)
- Der Topf einer Pflanze folgt dem neuesten Umtopfen. Alte Umtopf-Einträge ergänzen oder nachtragen ändert ihn nicht.
- Beim Bearbeiten eines alten Dünge-Eintrags bleiben Zusätze stehen, deren Zusatzplan dem Zelt nicht mehr zugeordnet ist.
- Zusatzpläne ruhen in Zelten ohne wachsende Pflanzen (leer oder nur Trocknung) und erscheinen dann nicht als fällig.
- „Auf 12/12 stellen“ verschiebt auch „Licht aus“ auf zwölf Stunden nach „Licht an“, wenn beide Uhrzeiten eingetragen sind. Die Rückfrage nennt die neuen Zeiten.
- Eine neue App-Version lädt nie während Export oder Import neu.

## Live-Mikroskop (25.12.2026)
- Nutzerwunsch: „eine direkte mikroskopische Funktion einbauen damit das digitalmikroskop im Browser auf dem Mac nutzbar wird“. Knopf „Live-Mikroskop“ an der Pflanze und je Sorte im Zelt sowie im Formular (`openLiveMicroscope` in `microscopy.js`). Auf dem iPhone erscheint er nicht, dort gibt es kein USB-Mikroskop.
- Die Aufnahmen laufen durch dasselbe Formular wie Dateien. Gespeichert wird erst mit „Sichern“, je Sorte höchstens zwei.
- Nutzerwunsch (1.2.2): Aufnehmen mit der Leertaste und 1280 × 720 als Voreinstellung, die höchste Auflösung bleibt wählbar (`gwj.microSize`, nur auf dem Gerät). Sein Mikroskop ist ein Bresser 9652200, laut Handbuch sind 1920 × 1080 dort nur hochgerechnet. Der Snap-Knopf am Gerät kommt im Browser voraussichtlich nicht an und ist nicht eingebaut.
- Die Leertaste löst im Live-Fenster immer aus, außer in einer Auswahlliste. Andere Knöpfe bedient dort Enter.
- Die zuletzt gewählte Kamera merkt sich nur das Gerät (`gwj.microCamera`, nach Name, weil Safari die Geräte-IDs wechselt). Sonst wird ein Mikroskop vor der eingebauten Kamera bevorzugt.
- „Fertig“ und Escape schalten die Kamera immer ab.
- Seit 1.0.97: Ein später eingestecktes Mikroskop löst die eingebaute Kamera ab, eine bewusst gewählte Kamera bleibt. Nach einem gezogenen Kabel nie auf die eingebaute Kamera ausweichen. Ungesicherte Live-Aufnahmen nur nach Rückfrage verwerfen.
- Seit 1.0.101: Live-Bild und Großansicht zeigen in jedem Fenster das ganze Bild, nie einen Ausschnitt. Was der Nutzer sieht, ist das, was gespeichert wird.
- Seit 1.4.2: Jedes gespeicherte oder geteilte Bild (Aufnahme, Foto, Vorschau, PDF, Kopieren) entsteht über `photoCanvas` im Hauptspeicher. Beim Nutzer in Firefox am Mac wurden Bilder aus normalen Zeichenflächen schwarz gespeichert, ohne Fehlermeldung. Ein Test verbietet andere Zeichenflächen. Mikroskop-Aufnahmen werden unverändert gespeichert, ganz schwarze nie übernommen, sondern gemeldet.

## Schädlings-Mikroskopie (25.12.2026)
- Nutzerwunsch: Trichom-Mikroskopie und Schädlings-Mikroskopie getrennt, im Schädlingsbereich ein Knopf, um Blätter mit dem Mikroskop zu kontrollieren. „Blätter mikroskopieren“ steht am Schädlingsblock des Zelts (zweiter Knopf neben dem nächsten Schritt), unter „Schädling bestimmen“ und im Kontrollformular (`scopeLeaves` in `beneficials.js`).
- Beide nutzen dasselbe Live-Fenster (`openLiveMicroscope`), nur Titel, Vergleichsbilder und Lichthinweis unterscheiden sich (`TRICHOME_VIEW`, `LEAF_VIEW`).
- Die Blattfotos gehören zur Kontrolle (Log mit `finding`), nie zu `microscopy`: Sonst stünden sie bei Reife, Curing und Archiv. Gespeichert wird erst mit „Sichern“ samt Befund, den nur der Nutzer wählt. Die App erkennt keine Schädlinge selbst.
- Wie beim Live-Mikroskop erscheint der Knopf nicht auf dem iPhone.

## Tutorials (25.12.2026)
- Nutzerwunsch: Die Tutorial-Folgen in die App integrieren, die Videos liegen in seiner Jottacloud. Seite unter Mehr → Tutorials (`tutorials.js`).
- Die Filme sind nicht zur Veröffentlichung gedacht: Weder Videos noch der Freigabelink gehören ins öffentliche Repository, auch nicht in Tests oder PR-Texte. Der Link steht nur im Datensatz `tutorials` und läuft über den normalen Abgleich.
- Ein Ordnerlink reicht. Die App hängt den Dateinamen an (`/thumbs/<Datei>`), neue Folgen kommen in `TUTORIALS`. Ganz oben steht auf Wunsch des Nutzers sein eigener Film als Trailer (`TUTORIAL_TRAILER`). Den Gesamtfilm hat er bewusst aus der App nehmen lassen.
- Nutzerwunsch: „beim klicken in der App das er einen Player mit dem richtigen Video startet“. `playTutorial` holt bei jedem Start eine frische Streaming-Adresse bei Jotta, weil sie nach Stunden abläuft. Videos bleiben bei Jotta, in Supabase liegt nur der Link.
- Die Schnittstelle ist die der Jotta-Webseite und nicht dokumentiert. Ändert Jotta sie, erscheint eine Meldung, und „Bei Jotta öffnen“ führt weiter zum Film.
- Der Stream ist HLS: Safari (iPhone, Mac) und aktuelles Chrome spielen ihn ohne Zusatzbibliothek, Firefox bekommt den Weg über Jotta.

## Trichome am Mikroskop beurteilen (25.12.2026)
- Nutzerwunsch: „optimiere trichom miskroskopie mit visuellen Hinweisen beim Mikroskopieren“. Alles in `trichomes.js`/`trichomes.css`, Quellen und Annahmen in `docs/trichome.md`, dort und im Artikel „Trichome lesen“ gemeinsam ändern.
- Neben dem Live-Bild stehen immer die Vergleichsbilder klar, milchig und Bernstein. Darunter ein Schärfebalken mit Marke für den besten Wert und genau **ein** Hinweis (Licht vor Fokus). Der Balken vergleicht nur, die App behauptet nie „scharf“.
- Die Reife schätzt der Nutzer über das passende Bild ein (`microscopy.ripeness`, freiwillig, im Formular oder in der Großansicht, zweites Antippen nimmt sie zurück). Die App erkennt keine Farben selbst und leitet daraus keine Ernte, Erinnerung oder Phase ab.
- Hinweise zum Nachsehen erscheinen nur bei Pflanzen in Blüte. Bei Curing und im Archiv ist die Einschätzung nur lesbar.
- `assets/trichomes/*.svg` sind eigene Zeichnungen, keine Symbole, und gehören in den Offline-Shell.

## Mangelerkennung (25.12.2026)
- Nutzerwunsch: „Ein System zur mangelerkennung“. Alles in `leaves.js`/`leaves.css`, Quellen, Gewichte und Annahmen in `docs/mangelerkennung.md`. Werte dort und im Code gemeinsam ändern. Keine automatische Fotoerkennung und keine API.
- „Blätter prüfen“ steht am Zelt, an der Pflanze und im Artikel „Blätter lesen“. Der Nutzer tippt Bilder an, die App vergleicht mit Drain-EC, Drain-pH, Düngung, Blütewoche, Temperatur und Licht aus dem Tagebuch. In Domes und Trockenzelten gibt es das nicht.
- Die App ordnet Ursachen nur, höchstens drei, mit Gründen dafür und dagegen. Nie Prozentwerte, nie „erkannt“. Welche Ursache gespeichert wird, wählt der Nutzer. Fehlt ein Messwert, der es entscheiden würde, steht das dabei.
- Zu hoher Drain-EC spricht immer gegen fehlenden Stickstoff und fehlendes Kalium. Stärker mischen rät die App nur bei passendem Drain-EC und vor Blütewoche 7. Einzelne Nährstoffe (CalMag, PK) empfiehlt sie nie.
- „Kein Calcium“ und „kein Bittersalz“ nur behaupten, wenn die letzten Gaben Peters enthielten. Bei unbekannten Düngern nichts vermuten.
- Zeichen und Bilder stehen einmal in `LEAF_SIGNS` (`coco.js`) und gelten für Artikel und Prüfung. Grenzen für den Drain-EC kommen aus `mixing.js`.
- Gespeichert wird ein Problem-Eintrag mit `leaf:{signs,where,pot,under}`, die Ursache steht wie bisher in `problems`. Alte Einträge mit Mangelnamen zählen mit und werden nicht umgeschrieben. Schädlinge und Mehltau laufen über ihren eigenen Block.
- Am Zelt steht nur der nächste Schritt mit **einem** Knopf. Nach 7 Tagen neue Blätter beurteilen (`leaf.check`: gesund, besser, unverändert, schlimmer). „Gesund“ schließt ab, sonst läuft es nach 21 Tagen aus. Bei „unverändert“ oder „schlimmer“ zählt die alte Ursache weniger.
- Die Erinnerung (`act:'leaf'`) entsteht nur mit „Sichern“ und lässt sich dort abwählen. Eine offene wird verschoben, nie verdoppelt.
- Ohne Befund zeigt das Zelt höchstens einen Hinweis aus den Messwerten (Drain-pH, fehlendes Calcium), nie neben „Spülen nötig“. Nicht in Heute und nicht auf den Übersichtskarten.

## Spruzit mit Menge je Schädling (25.12.2026)
- Nutzerwunsch: Spruzit als Abwehrmittel, „für die einzelnen Tiere die Konzentrationsmengen und Angaben. Damit wir das immer umstellen können“. Daten in `SPRAY_LABELS` (`pest-data.js`), Formular in `sprays.js`, Quellen und Annahmen in `docs/kombinationen.md`. Werte dort und im Code gemeinsam ändern.
- „Gegen“ im Abwehrmittel-Eintrag setzt Menge und Einheit, der offene Befund ist vorgewählt. Von Hand getippte Mengen bleiben, bis ein anderer Schädling gewählt wird. Gespeichert wird der Schädling in `pest.against`.
- Schädlinge ohne Angabe auf dem Etikett (z. B. Trauermücken) bekommen keine Menge. „Spruzit AF“ ist fertig gemischt und bekommt keine Verdünnung.
- Nie eine Wartezeit für Cannabis nennen, es gibt keine geprüfte.
- Nutzerwunsch (1.5.1): Spruzit steht ohne Anlegen in derselben Liste wie die anderen Mittel, kein eigener Knopf. `pestProducts()` ergänzt es mit der festen ID `spray-spruzit`, einzelne Mittel immer über `pestProduct(id)` holen. Gespeichert wird es erst, wenn der Nutzer es bearbeitet; ein selbst angelegtes Spruzit ersetzt es.
- Hat das Mittel keine feste Menge, öffnet eine Erinnerung das Formular, statt still zu buchen.

## Dichtere Zeltkarten (25.12.2026)
- Der Nutzer fand die Zeltkarte „sehr überladen“. Vorschläge, die Angaben hinter Antippen oder Reiter verstecken, hat er abgelehnt: „Zu wenig im Blick“. Gewählt hat er „alles bleibt sichtbar, nur Doppeltes und Leerraum weg“. Neue Angaben auf der Karte bekommen deshalb eine schmale Zeile, nie einen eigenen Kasten und nie einen Aufklapper.
- Übersichtskarte: oben Name und Phase, darunter Licht (Plan, Uhrzeiten, Leistung) und Blüteziel. Sonne oder Mond zeigt den Zustand jetzt. „~720 W“ ist berechnet, ohne Tilde gemessen, „Leistung offen“ heißt Dimmung nicht erfasst. Mehrere Blüteziele oder Phasen bekommen je eine Zeile (`tentGroups`).
- Im Infobereich Klima mit einer Zeile für Zeitpunkt, Licht und Zielbereich, danach je Thema eine Zeile (`.tent-line`): Spülen, Befund, Zusätze, Plan. Leere Zelte zeigen keinen Infobereich.
- Geöffnetes Zelt: Pflanzenzahl, Blütetag und Ziel stehen im Seitenkopf und nur bei mehreren Gruppen noch einmal darunter. Alle acht Aktionen liegen in einem Raster (`tentActions`), der Kasten „Sofortmaßnahmen“ entfällt dort und bleibt nur auf der Pflanzenseite.
- Planblock: Ziel-EC und pH in einer Zeile, Ausgangs-EC und Stärke nebeneinander. „Blätter & Nährstoffe“ ist ohne Befund eine Zeile. „Runs“ und „Mikroskopie“ stehen nebeneinander.
- Pflanzen im Zelt zweispaltig: Die Sorte steht nur da, wenn sie nicht schon im Namen steckt, die Phase nur bei gemischten Phasen.

## Farben und Symbole abgeglichen (25.12.2026)
- Nutzerwunsch: Farben auf Konsistenz prüfen, danach „Farben und vorhandene Symbole“ freigegeben. Jede Funktionsfarbe bedeutet in Hell und Dunkel dasselbe.
- Farbige Knöpfe zeigen ihre Farbe auch dunkel (Rand `--menu-edge`, Schrift `--menu-ink`). Punkte, Ringe und Haken nehmen `ACOL`, die Werte stehen je Farbmodus als `--dot-…` bei den Farbrollen. Keine festen Farbwerte mehr in `ACOL` eintragen.
- Die Reiter im Zelt haben dunkel dieselbe Zuordnung wie hell, nicht mehr die Zeltfarben nach Reihenfolge.
- Ernten, Ins Glas und Abschließen sind überall gold. „Im Ziel“ und „Im Zielbereich“ sind grün. Hinzufügen-Knöpfe sind dunkelblau (`primary`), dunkel wie die übrigen Hauptknöpfe.
- Vorhandene Motive für Produkte: Kalibrierlösungen und Wassertests `meter`, Befeuchter `hum`, Lampen und Zubehör `growLight`, Töpfe `transplant`. Der Artikel „Blätter mikroskopieren“ zeigt das Mikroskop.
- 15 neue 3D-Symbole, mit Blender aus `design-review/icons-3d-20261225/icons3d.py` gerendert und vom Nutzer gewünscht: Nützlinge, Spruzit, KI-Auswertung („Von Claude“), Blätter prüfen, Kombinationen, Mehltau, Wissen, Tutorials, Dome, Pulverdünger, Mineralsalz, Wurzelzusatz, Anzuchtwürfel, Spritze, Wanne. Das löst die früheren Übergangssymbole ab (Notiz für Wissen, Abwehrmittel für Nützlinge).
- `feed` steht bei Produkten für Flüssigdünger, `fertilizerPowder` für Peters, Athena Pro und Hakaphos. Beide Domes zeigen `dome`, die Phase Keimung behält ihr Symbol. Die Lupe `inspect` steht nur noch für Schädlingskontrolle.

## Simulation (26.12.2026)
- Nutzerwunsch: die eigenen Töpfe in 3D sehen, gerechnet aus den Einträgen, mit Echtzeit und Zeitraffer, Warnung vor Übersalzung und Spülplan. „Das muss halt nicht wissenschaftlich exakt sein“, Anschaulichkeit geht vor. Alles in `pot3d*.js` und `pot3d.css`, Rechenweg und Annahmen in `docs/topf-3d.md`. Werte dort und im Code gemeinsam ändern.
- Eigene Rubrik unter Mehr. Der Nutzer will beim Öffnen eines Zelts ausdrücklich **keinen** Topf sehen: Auf Zeltkarte und im Zelt steht nur eine Zeile, und nur, wenn innerhalb von 14 Tagen Übersalzung droht. Antippen öffnet die Simulation. Ist Spülen schon nötig, steht dort wie bisher nur „Spülen nötig“.
- Eingetragene Werte sind Fixpunkte, dazwischen wird gerechnet. Angenommenes steht unter „Womit gerechnet wird“. Die Vorhersage ist eine Spanne, nie als sicher darstellen.
- Nutzerwunsch (26.12.2026): Lampenplätze und Zelteingänge übergreifend in den Simulationen. Eintragen unter dem Bild mit „Zelt einrichten“ (`pot3d-tent.js`, `env.tentPlan`): Lampen, Pflanzenbereich und Eingang. Die Töpfe stehen nicht immer im ganzen Zelt, der Eingang ist immer geschlossen. Eine Lampe hängt mittig, zwei nebeneinander. Echte Maße und Skizzen nie in den Code schreiben. Beim Topf ändern die Plätze nur das Bild, nicht die Vorhersage.
- Nutzerwunsch (26.12.2026): „Recherchiere … welchen Einfluss die Lampen und die Höhe der Lampen auf die Lichtverteilung hat“ und „Alles veröffentlichen“. Seit 2.3 hat die Rubrik oben Reiter (`SIM_PARTS`, `R.sim`): Topf und Licht. Licht steht in `light3d*.js` und `light3d.css`, Rechenweg, Quellen und Annahmen in `docs/licht-3d.md`, dort und im Code gemeinsam ändern.
- Licht nur in Prozent des Ziels anzeigen, nie PPFD oder DLI. Lampen und Dimmung kommen aus der App, Lampenabstand (`tentPlan.gap`) und gemeinsame Pflanzenhöhe (`tentPlan.tall`) aus „Zelt einrichten“. Fehlendes gilt als Beispiel und steht unter „Noch angenommen“. Abstand, Dimmung und Lampen ausprobieren speichert nichts.
- Seit 2.15 speichert „Töpfe und Pflanzen“ je Zelt individuelle Plätze (`env.tentPlan.plantPositions`) sowie Rechteckmaße, Höhe und sichtbaren Zustand je Pflanze (`plant.simPlant`). Topf, Licht und Klima nutzen denselben Plan. Die Höhe kommt aus eigener Angabe, Einzelmessung, gemeinsamem Zeltwert oder Phase. Im Rechtecktopf ist das radiale Substratmodell eine Annäherung.
- Nutzerwunsch (26.12.2026): „veränderbare Werte für die Lampengröße … ob die dimmbar sind oder nicht … damit ich das selber alles einstellen kann“. Seit 2.5 stehen unter „Zelt einrichten“ alle Lampenwerte: der vorhandene Lampen-Editor (`mountLampEditor` mit `options`), dazu Leuchtfläche, Platz, Abstrahlung und Lichtausbeute (`tentPlan.lamps[id]`: `x,z,w,d,focus,yield`). Gespeichert wird nur Eingetragenes, der Rest folgt den üblichen Werten. Leistung, Dimmung und Einsatz bleiben Lampen der App: Eine Änderung erzeugt wie „Licht einstellen“ einen datierten Lichtmarker, Maße und Plätze nicht.
- „Zelt einrichten“ lässt unbekannte Felder in `env.tentPlan` stehen, weitere Simulationen ergänzen dort eigene.
- Die Rechnung speichert nichts. „Spülen vormerken“ füllt nur das Erinnerungsformular. Die letzte Warnung je Zelt liegt nur auf dem Gerät (`gwj.potWarn`).
- Grenzen für Drain-EC und Spülen immer aus `mixing.js` und dem Plan. Nie raten, Coco abtrocknen zu lassen.
- Nährstoff-Sperren nur als Risikostufe mit Bild aus `LEAF_SIGNS` und als Hinweis gekennzeichnet, nie einen einzelnen Nährstoff vorhersagen.
- three.js r160 liegt lokal (`assets/vendor/three.min.js`, MIT) und wird erst beim Öffnen der Seite geladen. Eine neuere Fassung gibt es nicht mehr als einzelne klassische Datei.
- Angaben des Nutzers (26.12.2026): 11-Liter-Plastiktöpfe, etwa 3 L je Topf und Gabe, etwa 15 % Ablauf (`POT_POUR`, `POT_RUNOFF`). Gießmengen und der Drain-EC nach der letzten Spülung waren laut Nutzer nur geschätzt: Anpassung vorläufig, Vorhersage und Spülmenge immer als grobe Schätzung zeigen, bis eine saubere Messung vorliegt.
- Klima (Nutzerwunsch 26.12.2026): dritter Reiter seit 2.4 mit Wärme, Feuchte, Luftstrom und Schimmelrisiko, Luft als Bahnen oder Partikel. Alles in `tent3d-air*.js` und `tent3d-air.css`, Rechenweg und Annahmen in `docs/klima-3d.md`, dort und im Code gemeinsam ändern.
- Das Klima richtet sich nach der letzten Messung bei Licht im Zelt und nach dem Raumklima. Zuluft, Abluft und Ventilatoren trägt der Nutzer mit „Lüftung einrichten“ ein (`env.tentPlan.air`), ohne Eintrag steht „angenommen“ dabei. Ausprobieren speichert nichts.
- Nutzerwunsch (26.12.2026): „die ganzen Werte quasi veränderbar in die App integrieren, damit ich das selber alles einstellen kann“. „Lüftung einrichten“ nimmt auch Luftmenge, Stufe, Größe, Richtung und genaue Plätze an. Alle Zahlen sind freiwillig: Leere Felder zeigen den üblichen Wert und bleiben ungespeichert. Die Luftmenge der Abluft ist nur eine Obergrenze, die Messung hat Vorrang.
- Nutzerwunsch (26.12.2026): „das kannst du ruhig mal in die App einbauen … übernimm das schon mal genauso in die App“. Seit 2.7 ist „Ganzer Raum“ die letzte Auswahl im Reiter Klima (`room3d*.js`). Der Raumplan ist ein Datensatz (`room-plan`, `type:'roomPlan'`) in den eigenen Daten des Nutzers, änderbar mit „Raum einrichten“. Raumplan, echte Maße und Lüftungsskizze gehören nicht ins öffentliche Repository, auch nicht in Tests oder PR-Texte.
- Vor der Tür zum Growraum hängt ein Vorhang, darunter zieht die Luft herein (`door.gap`), zurück strömt nichts. Leere Zelte laufen in der Raumansicht standardmäßig mit, so wollte es der Nutzer. Lüftung am Zelt geht der aus dem Raumplan vor. Ausprobieren speichert nichts. Daten der Ventilatoren und Lüfter reicht der Nutzer nach.

## Bewegen in 3D (26.12.2026)
- Nutzerwunsch: „In allen Simulationen praktisch, dass das vernünftig fluppt. Dass ich da mich ganz normal bewegen kann.“ Seit 2.8 teilen sich Topf, Licht, Klima und Raum eine Steuerung (`view3d.js`, `view3d.css`). Neue Simulationen nehmen `View3D.create`, keine eigenen Gesten.
- Ein Finger dreht und kippt, zwei Finger zoomen und schieben, das Bild folgt dem Finger. Wischen im Bild scrollt die Seite nicht (`touch-action:none`), daneben bleibt Platz zum Scrollen.
- „Hineingehen“ öffnet das Bild auf dem ganzen Bildschirm: wischen zum Umsehen, Kreis oder Tipp auf den Boden zum Gehen, zwei Knöpfe für die Höhe. Im Raum geht man um die Zelte herum. Solange man darin ist, baut die App die Seite nicht neu auf.
- Bei Bewegung volle Bildrate, sonst die halbe. Schatten nur beim Neuaufbau der Szene rechnen. Wird es zu langsam, sinkt die Schärfe. Wände sind von außen nicht zu sehen.
- Nutzerwunsch (26.12.2026): „Verfeinere die Klima Simulation um die genannten Faktoren“, gemeint sind Filter, Schläuche, Bögen und Zuluft. Seit 2.11 zeigt die Karte zum Abluftweg (`tent3d-duct.js`), was vom Lüfter ankommt, ob es reicht, ob der Filter passt und was mehr Luft bringt. Einträge stehen in `env.tentPlan.air` (`duct`, `filter`, `exhaust.pressure`, `inlet.cover`), m³/h im Text der Ausrüstung gelten mit. Rechenweg, Quellen und Annahmen in `docs/klima-3d.md`, dort und im Code gemeinsam ändern.
- Der Abluftweg ändert den Abgleich mit der Klimamessung nie. Fehlende Gerätedaten immer als angenommen und als Spanne zeigen, ohne Lüfterdaten nur ein Beispiel. Nichts bestellen und keine Produkte empfehlen.

## Vorschläge für Einträge und Erinnerungen (26.12.2026)
- Nutzerwunsch: „intelligente Vorschläge für Aktion und Erinnerungen“ bei „Was hast du gemacht?“ und „Was ist zu tun?“. Unter „Passt gerade“ stehen höchstens drei Vorschläge mit Grund, im Zelt und im Growraum. Alles in `action-hints.js`, Regeln und Annahmen in `docs/vorschlaege.md`, dort und im Code gemeinsam ändern.
- Berechnet beim Öffnen, nie gespeichert. Antippen füllt nur das Formular. Nur bei neuen Einträgen und Erinnerungen.
- Ein Vorschlag aus einer offenen Erinnerung (im Growraum: aus einer offenen Aufgabe) hakt sie beim Sichern mit ab, in einem Schritt mit dem Eintrag. Die Zeile sagt, dass es eine Erinnerung ist, eine Meldung kündigt das Abhaken an.
- Düngen nie als neue Erinnerung vorschlagen, Abwehrmittel nie nach Rhythmus.
- Schritte wie Netz spannen oder Entlauben kommen vom selben Phasentag des letzten Runs, nie aus erfundenen Richtwerten.
