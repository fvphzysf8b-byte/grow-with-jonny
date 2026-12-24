# Kombinationen, Abstände und Resistenz

Stand 24.12.2026, eingeführt mit Version 1.0.75, mit 1.0.88 gegen Quellen und die eigenen Zelte geprüft. Daten und Texte stehen in `pest-data.js` (`AGENTS`, `AGENT_PAIRS`, `SPECIES_PAIRS`, `SOIL_PESTS`, `RESISTANCE_TIPS`, `COMBINE_TIPS`), die Prüfung in `compat.js`. Es sind Richtwerte aus dem Gemüse- und Zierpflanzenbau, für Cannabis gibt es kaum Versuche. Das Etikett des Mittels geht vor.

## Was geprüft wird

| Prüfung | Wann | Folge |
| --- | --- | --- |
| Nikotin | überall, auch beim Vergleichen | steht immer zuerst: „Sehr giftig, nicht verwenden“, Tipps zur Anwendung entfallen |
| Mittel trifft Nützlinge im Einsatz | Eintrag, Erinnerung, „wie zuletzt“ | Warnung, bei Ein-Tipp-Buchung mit Rückfrage |
| Rückstand vor einem Einsatz | Einsatz-Formular, Erinnerung | Warnung mit dem ersten freien Tag |
| Nematoden, solange gespült werden muss | Einsatz-Formular, Erinnerung | „Erst spülen“ |
| Zwei Mittel zu dicht hintereinander | Eintrag, Erinnerung | Warnung in beide Richtungen, auch gegen geplante Mittel |
| Zwei Nützlinge, die sich fressen | Einsatz-Formular, Erinnerung | Warnung |
| Dieselbe Wirkung zum dritten Mal hintereinander | Eintrag, Erinnerung | Hinweis zum Wechseln |
| Befund trotz zwei Behandlungen nicht kleiner | Eintrag, Erinnerung | „Noch keine Wirkung zu sehen“, erst Schädling und Abdeckung prüfen |
| Mittel erreicht den bestätigten Schädling nicht | Eintrag, Erinnerung | „Hilft kaum gegen …“ beim Sprühen, „Gegen … nicht belegt“ beim Gießen |
| Sprühen ab Blütewoche 4 | Eintrag, Erinnerung | Warnung |
| Neemöl oder Azadirachtin gießen in den letzten 2 Wochen vor dem Blüteziel | Eintrag, Erinnerung | „Zu kurz vor der Ernte“ |

Ob ein Mittel den Schädling erreicht, prüft die App nur bei bestätigten Befunden und nur, wenn alle im Substrat leben (`SOIL_PESTS`: Trauermücken, Wurzelläuse). Mittel gegen Mehltau und Purolyte bleiben ausgenommen, weil sie einen anderen Zweck haben. Muss gespült werden, während Nematoden arbeiten, steht das bei der Spülempfehlung am Zelt.

Eine Warnung sperrt nie und schreibt nichts. „Auf den … verschieben“ füllt nur das Datum im Formular, gespeichert wird erst mit „Sichern“. Sichtbar sind Warnungen im Formular, hinter der Erinnerung in Heute und am Zelt sowie auf der Seite „Kombinationen prüfen“ (Mehr → Wissen). Für ein leeres Zelt zeigt die Seite nur Tipps zum Reinigen.

Der vorgeschlagene Tag rechnet auch geplante Mittel ein, bis 60 Tage voraus (`findFreeDay`). Kommt vor dem freien Tag schon die nächste Spritzung, liegt er entsprechend später. Wiederholt sich eine Erinnerung öfter als der nötige Abstand, nennt die App kein Datum, sondern rät, die Erinnerung zu ändern („Zu wenig Abstand geplant“).

## Mittel und Nützlinge

Erste Zahl: Schadstufe wie in den Tabellen der Pflanzenschutzdienste (1 unter 25 % Verluste, 2 bis 50 %, 3 bis 75 %, 4 darüber). Danach der Abstand, bis Nützlinge eingesetzt werden können: „trocken“ heißt nach dem Antrocknen und damit frühestens am nächsten Tag, „–“ heißt kein Abstand. Ein Stern kennzeichnet eigene Annahmen, ein Fragezeichen fehlende Daten zur Wirkung.

| Mittel | persimilis | californicus | swirskii | cucumeris | Bodenraubmilbe | Nematoden | Florfliege | Aphidius | Gallmücke | Encarsia | Orius |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Netzschwefel | 4 / 7 T | 2 / trocken | 2 / trocken | 2 / trocken | 1 / trocken | 4 / 14 T | 1 / trocken | 2 / trocken | 2 / trocken | 4 / 28 T | 2 / trocken |
| Azadirachtin | 2 / trocken | 2 / trocken | 1 / trocken | 3 / 7 T* | 1 / trocken | 1 / – | 3 / 7 T* | 2 / trocken | 1 / trocken | 2 / trocken | 2 / 7 T* |
| Neemöl | 3 / trocken | 3 / trocken | 3 / trocken | 3 / 7 T* | 1 / trocken | 1 / – | 3 / 7 T* | 3 / trocken | 3 / trocken | 3 / trocken | 3 / 7 T* |
| Pyrethrum | 4 / 7 T | 4 / 7 T | 4 / 7 T | 4 / 7 T | 2 / 7 T | 1 / – | 2 / 7 T | 4 / 7 T | 4 / 7 T | 4 / 7 T | 4 / 7 T |
| Kaliseife | 4 / trocken | 4 / trocken | 4 / trocken | 4 / trocken | 4 / trocken | 4 / trocken | 4 / trocken | 4 / trocken | 4 / trocken | 4 / trocken | 4 / trocken |
| Kaliumhydrogencarbonat | 2 / trocken | 2 / trocken | 2 / trocken | 2 / trocken | ? / 1 T* | ? / 1 T* | 1 / trocken | 1 / trocken | 1 / trocken | 1 / trocken | 3 / trocken |
| Bacillus thuringiensis | 1 / – | 1 / – | 1 / – | 1 / – | 1 / – | 1 / – | 1 / – | 1 / – | 1 / – | 1 / – | 1 / – |
| Bacillus subtilis | ? / 1 T* | ? / 1 T* | ? / 1 T* | ? / 1 T* | ? / 1 T* | 1 / – | ? / 1 T* | ? / 1 T* | ? / 1 T* | ? / 1 T* | ? / 1 T* |
| Knoblauchsud | ? / 7 T* | ? / 7 T* | ? / 7 T* | ? / 7 T* | ? / 7 T* | ? / 7 T* | ? / 7 T* | ? / 7 T* | ? / 7 T* | ? / 7 T* | ? / 7 T* |
| Purolyte | ? / 7 T* | ? / 7 T* | ? / 7 T* | ? / 7 T* | ? / 7 T* | 3 / 14 T | ? / 7 T* | ? / 7 T* | ? / 7 T* | ? / 7 T* | ? / 7 T* |
| Nikotin | ? / 28 T* | ? / 28 T* | ? / 28 T* | ? / 28 T* | ? / 28 T* | 4 / 14 T | 4 / 28 T* | 4 / 28 T* | 4 / 28 T* | 4 / 28 T* | 4 / 28 T* |
| Spinosad | 4 / 14 T | 3 / 14 T | 3 / 14 T | 3 / 14 T | 1 / trocken | 4 / 7 T | 3 / 7 T | 3 / 7 T | 1 / trocken | 3 / 7 T | 2 / 14 T |
| Abamectin | 4 / 14 T | 4 / 14 T | 4 / 14 T | 4 / 14 T | 2 / 14 T | 4 / 14 T | 4 / 14 T | 4 / 14 T | 4 / 14 T | 4 / 14 T | 4 / 21 T |
| Öl | 4 / trocken | 4 / trocken | 4 / trocken | 4 / trocken | 1 / trocken | 1 / – | 4 / trocken | 4 / trocken | 4 / trocken | 4 / trocken | 4 / trocken |

Gegossen gelten bei Nematoden andere Werte: Neemöl 3 / 14 T, weil es mit Seife oder Emulgator angesetzt wird, und Kaliseife 4 / 14 T. Auf den Blättern erreichen gegossene Mittel die Tiere kaum.

**Nematoden:** e-nema erlaubt schädliche Mittel ab 3 Tagen nach dem Einsatz und Nematoden erst 2 Wochen nach dem Mittel. Nach 3 Tagen stecken sie in den Larven, darum enden die Warnungen dann (`NEMATODE_DAYS`). Bei allen anderen Arten gilt die übliche Einsatzdauer.

Klebetafeln fangen Schlupfwespen. Nach dem Freilassen hängen sie 4 Tage nicht, danach nur wenige zur Kontrolle.

Wo zwei Tabellen voneinander abweichen, gilt der vorsichtigere Wert: Schwefel ist für californicus in der neueren Tabelle Stufe 1, in der älteren Stufe 2. Für Pyrethrum nennt die Tabelle bei persimilis 3 Tage, für ein vergleichbares Mittel aber 1 Woche bei allen Arten. Schwefel ist für Nematoden laut Kammer 1 Woche schädlich, laut e-nema 2 Wochen. Abamectin ist für Nematoden laut Kammer harmlos, laut e-nema sterben mehr als 75 %.

Neemöl und Azadirachtin sind zwei Mittel. Die Werte der Pflanzenschutzdienste gelten für Azadirachtin (NeemAzal). Gereinigtes Neemöl enthält davon nichts mehr, wirkt über das Öl und kostet nach Versuchen der University of Florida mehr Raubmilben.

## Zwei Mittel

| Paar | Abstand | Grund |
| --- | --- | --- |
| Schwefel und Öl (auch Neem und Pyrethrum-Mittel auf Ölbasis) | 30 Tage in beide Richtungen, nur beim Sprühen | verbrannte Blätter |
| Kaliseife und Pyrethrum, Kaliseife und Öl, Pyrethrum und Öl oder Neem | nicht am selben Tag | laut Etikett nicht mischen |
| Purolyte und Bacillus-Mittel | nicht am selben Tag | tötet die Bakterien |

Zu Schwefel und Öl nennt die University of California an einer Stelle 30 Tage, an einer anderen 2 Wochen. Der kanadische Leitfaden für Cannabis nennt ebenfalls 30 Tage. Es gilt der vorsichtigere Wert.

## Zwei Nützlinge

| Paar | Bewertung | Grund |
| --- | --- | --- |
| swirskii oder cucumeris mit Gallmücke | besser nicht | fressen deren Eier |
| swirskii mit cucumeris | besser nicht | fressen gegenseitig die Jungtiere, gleiche Aufgabe |
| cucumeris mit persimilis oder californicus | besser nicht | frisst auch Eier und Jungtiere anderer Raubmilben |
| Orius mit Encarsia oder Aphidius | besser nicht | frisst auch andere Nützlinge |
| Florfliege mit Gallmücke | besser nacheinander | Larven fressen die Larven der Gallmücke |
| Orius mit Gallmücke | passt bedingt | frisst deren Larven, gegen Blattläuse im Versuch trotzdem nicht schlechter |
| Florfliege mit Aphidius | passt bedingt | frisst auch parasitierte Läuse |
| swirskii mit californicus | passt bedingt | fressen im Labor gegenseitig die Jungtiere, aus der Praxis kein Nachteil belegt |
| persimilis mit californicus | ergänzt sich | schnell und ausdauernd |
| persimilis mit swirskii | ergänzt sich | verschiedene Schädlinge |
| Bodenraubmilbe mit Nematoden | ergänzt sich | schnell und ausdauernd |
| Bodenraubmilbe mit cucumeris oder swirskii | ergänzt sich | Thripslarven auf den Blättern, Puppen im Substrat |
| Aphidius mit Gallmücke | ergänzt sich | Schlupfwespe ein paar Tage vor der Gallmücke |

„Passt bedingt“ (`mild`) ist nur ein Hinweis und fragt nie nach. Für alle übrigen Paare nennen die Quellen kein Problem. Die App schreibt dort „Kein Konflikt bekannt“ und nicht „verträglich“.

## Resistenz

| Mittel | Wirkgruppe | Resistenz |
| --- | --- | --- |
| Pyrethrum | IRAC 3A | häufig |
| Spinosad | IRAC 5 | häufig |
| Abamectin | IRAC 6 | häufig |
| Azadirachtin | IRAC UN | möglich |
| Neemöl | IRAC UNE | möglich |
| Nikotin | IRAC 4B | möglich |
| Bacillus thuringiensis | IRAC 11A | möglich |
| Knoblauchsud | keine Gruppe als Insektizid festgelegt | unklar |
| Netzschwefel | FRAC M02, gegen Milben IRAC UN | kaum zu erwarten |
| Kaliseife, Öl, Kaliumhydrogencarbonat, Bacillus subtilis | – | kaum zu erwarten |

Gegen Nikotin ist Resistenz nur bei einem Stamm der Grünen Pfirsichblattlaus belegt, der auf Tabak lebt. Bei Trauermücken im Gewächshaus ist keine beschrieben, sie sind aber wenig untersucht.

Dieselbe Wirkung ist zweimal hintereinander in Ordnung, beim dritten Mal rät die App zum Wechsel. Gezählt werden verschiedene Tage der letzten 60 Tage. Nur ein anderes Mittel unterbricht die Reihe. Nützlinge, Klebetafeln und Purolyte unterbrechen sie nicht: Die nächste Spritzung wäre trotzdem wieder dieselbe Wirkung. Unbekannte Mittel zählen nach ihrem Namen.

Eine Wiederholung nach Etikett gehört zur Behandlung, weil viele Mittel die Eier nicht treffen. Fehlt die Wirkung, liegt es oft nicht an Resistenz: falscher Schädling, Blattunterseiten nicht getroffen, zu wenig Mittel. Darum rät die App erst zum Prüfen und dann zum Wechsel.

## Wirkstoff eines Mittels

Die App erkennt den Wirkstoff am Namen. Gelingt das nicht, lässt er sich am Mittel auswählen (`agent`), „Nicht in der Liste“ bleibt unbekannt. Unbekannte Mittel gelten vorsichtshalber eine Woche als unverträglich und werden als unbekannt benannt. Der Wirkstoff steht nur am Mittel, nicht in den Einträgen: Eine spätere Korrektur gilt damit auch für alte Einträge.

## Eigene Annahmen

- 7 Tage bei Knoblauchsud, Purolyte und unbekannten Mitteln. Zu Knoblauch gibt es nur Laborwerte (knapp 24 % Verluste bei persimilis, knapp 10 % bei californicus), zu Purolyte nur Angaben zu Nematoden (ältere Liste von e-nema, 50 bis 75 % Verluste bei 0,1 %).
- 28 Tage bei Nikotin. Belegt sind die Halbwertszeit in Pflanzen (im Mittel 11,6 Tage, längstens 28 Tage), der Schaden für Schlupfwespen und Nematoden und die fehlende Zulassung. Zu Raubmilben fehlen Daten.
- 7 Tage bei Neemöl und Azadirachtin für cucumeris, Florfliege und Orius. Das Etikett nennt cucumeris und Florfliegenlarven als geschädigt, aber keinen Abstand.
- 2 Wochen ohne gegossenes Neem vor der Ernte (`uptake`). In einem Versuch mit Bohnen war Azadirachtin 14 Tage nach dem Gießen in den Blättern nicht mehr nachweisbar. Für Cannabis gibt es keine Werte und in Deutschland keine amtliche Wartezeit.
- „Erst spülen“ vor Nematoden. Belegt ist, dass starkes Gießen sie ausschwemmt. Wie stark das in Coco geschieht und wie sie einen Drain-EC um 4.000 bis 5.000 µS/cm vertragen, ist nicht untersucht.
- In den ersten 3 Tagen nach dem Einsatz nur wenig ablaufen lassen, danach wieder 15 bis 20 %. Die Dauer ist abgeleitet: Dann stecken die Nematoden in den Larven (`NEMATODE_DAYS`). Länger ohne Ablauf würde in Coco den EC steigen lassen.
- Gegossene Mittel treffen Nützlinge auf den Blättern kaum. Ausnahme ist Nikotin, weil es stark verdampft und in die Pflanze aufgenommen wird.
- Ein Einsatz gilt als verloren, wenn danach alle Pflanzen des Zelts mit einem Mittel ab Stufe 3 behandelt wurden. Seife, Öl und Kaliumhydrogencarbonat zählen nicht dazu, weil sie nur nasse Tiere treffen.
- 60 Tage Rückblick und höchstens zwei Behandlungen hintereinander bei der Resistenz. Die Quellen nennen „höchstens zweimal“ und einen Wechsel nach zwei bis drei Wochen, keinen Zeitraum für den Rückblick.
- Raumklima, Lichtstunden und Blüteziel prüft weiter `beneficials.js`, siehe `docs/nuetzlinge.md`.
- Alle Zelte stehen in einem Raum. Ob Sprühnebel oder Dämpfe über die Abluft in ein anderes Zelt gelangen und was der Aktivkohlefilter davon zurückhält, ist nicht untersucht. Die App prüft darum jedes Zelt für sich. Wartezeiten und Einträge wandern mit den Pflanzen.

## Quellen

- Schadstufen und Abstände: [Landwirtschaftskammer NRW, Nützlingseinsatz](https://www.isip.de/resource/blob/456492/42d912cb30478b420005c534ff17be9c/informationen-zum-nuetzlingseinsatz-data.pdf), [Nebenwirkung von Insektiziden](https://www.landwirtschaftskammer.de/landwirtschaft/pflanzenschutz/biologisch/pdf/nebenwirkung-insektizide.pdf), [ältere Tabelle](https://isip.de/resource/blob/456546/f3c986cdf37b9305e85079daa84b5277/nuetzlingsvertraeglichkeit-data.pdf), [Landwirtschaftskammer Schleswig-Holstein](https://www.lksh.de/fileadmin/PDFs/Landwirtschaft/Pflanzenschutz/Pflanzenschutzmittel_Zulassungslisten_Gartenbau/Zierpflanzen/Zugelassene_Pflanzenschutzmittel_im_Zierpflanzenbau.pdf), [Sachsen, Spinosad und Abamectin](https://www.landwirtschaft.sachsen.de/download/20210107_05_Koehler_Vortrag_online_Bio_Bek_Thrips_GWH.pdf), [University of California](https://ipm.ucanr.edu/agriculture/floriculture/relative-toxicities-of-pesticides-used-in-floriculture-and-nurseries-to-natural-enemies-and-honey-bees), [Paprika, Spinosad und Florfliegen](https://ipm.ucanr.edu/agriculture/peppers/relative-toxicities-of-insecticides-and-miticides-to-natural-enemies-and-pollinators/), [University of Florida, Neemöl](https://ask.ifas.ufl.edu/publication/IN1216/pdf)
- Nematoden: [e-nema, Verträglichkeit vom 11.07.2024](https://www.e-nema.de/assets/Uploads/CompatList/compat-updated.pdf), [ältere Liste mit Purolyt](https://www.e-nema.de/assets/Uploads/Dokumente/Kompatibilitaet/EPN-compatibility-e-nema.pdf), [Kansas State University, Einsatz und Auswaschen](https://bookstore.ksre.ksu.edu/pubs/steinernema-feltiae-biological-control-agent-of-fungus-gnat-larvae_MF3649.pdf)
- Trauermücken: [Colorado State University, Hanf](https://webdoc.agsci.colostate.edu/hempinsects/PDFs/Fungus%20Gnats%20extra%20info.pdf), [Neudorff, Mittel mit Azadirachtin zum Gießen](https://www.neudorff.de/produkte/spruzit-trauermueckenfrei), [Versuch zur Aufnahme von Azadirachtin](https://repo.uni-hannover.de/server/api/core/bitstreams/0b0a74f1-74bb-486f-ab5f-fe10982ca74c/content)
- Etiketten: [NeemAzal](https://cdn.nufarm.com/wp-content/uploads/sites/36/2025/12/10092633/NeemAzal_2024-10-Booklet.pdf), [Spruzit](https://www.as-garten.de/media/pdf/00/f8/55/7742259_GA_Spruzit_Schaedlingsfrei_250_ml_gebrauchsanweisung.pdf), [Kumulus](https://www.myagrar.de/pub/media/MyAGRAR/documents/63610-02/Gebrauchsanweisung_63610-02-Kumulus_WG_2024-02-15.pdf), [Kumar](https://www.myagrar.de/pub/media/MyAGRAR/documents/63605-01/Gebrauchsanweisung_63605-01_Kumar_2024-02-15.pdf)
- Schwefel und Öl: [University of California, 30 Tage](https://ipm.ucanr.edu/PMG/PESTNOTES/pn7405.html), [Perennia, Cannabis, 30 Tage](https://www.perennia.ca/wp-content/uploads/2020/09/GUIDE-TO-PEST-MANAGEMENT-IN-CANNABIS-PRODUCTION.pdf), [University of California, 2 Wochen](https://ipm.ucanr.edu/m/pn7406-3.html), [Mehltau im Zierpflanzenbau](https://ipm.ucanr.edu/agriculture/floriculture-and-ornamental-nurseries/powdery-mildew/)
- Knoblauch: [Laborversuch](https://journals.ekb.eg/article_208944.html), [Übersicht mit Zahlen zu Raubmilben](https://dergipark.org.tr/download/article-file/484832)
- Purolyte: [Growmart](https://www.growmart.eu/Purolyt-disinfectant-concentrate-1-litre), [Hygieneplan des Herstellers](https://www.growland.net/mediafiles/pdf/purolyt/hygienemanagement_im_gartenbau.pdf)
- Nikotin: [University of Hertfordshire, PPDB/BPDB](https://aeru.herts.ac.uk/aeru/bpdb/Reports/485.htm), [NIOSH, Rückstände im Gewächshaus](https://stacks.cdc.gov/view/cdc/171093/cdc_171093_DS1.pdf), [Entscheidung 2009/9/EG](https://legislation.gov.uk/eudn/2009/9/pdfs/eudn_20090009_adopted_en.pdf), [Resistenz der Pfirsichblattlaus](https://uhra.herts.ac.uk/id/eprint/5710/1/Accepted_Manuscript.pdf), [ÖKO-TEST](https://www.oekotest.de/essen-trinken/Pestizid-Schaedlinge-nicht-mit-Zigarettenstummeln-in-Wasser-bekaempfen_600040_1.html), [US-Umweltbehörde EPA](https://archive.epa.gov/pesticides/reregistration/web/pdf/nicotine_red.pdf)
- Resistenz: [University of California](https://ipm.ucanr.edu/agriculture/floriculture-and-ornamental-nurseries/managing-pesticide-resistance/), [Cornell University](https://greenhouse.cornell.edu/pests-diseases/suggestions-for-managing-insecticide-resistance-in-the-greenhouse), [Kansas State University](https://bookstore.ksre.ksu.edu/download/resistance-management-resistance-mode-of-action-and-pesticide-rotation_MF2905), [IRAC, Wirkgruppen](https://irac-online.org/documents/moa-classification/), [GrowerTalks, Trauermücken](https://www.growertalks.com/Article/?articleid=19841)
- Nützlinge untereinander: [Cornell, A. swirskii](https://cals.cornell.edu/integrated-pest-management/outreach-education/fact-sheets/amblyseius-swirskii-predatory-mite), [University of Maryland, Thripse und Milben](https://extension.umd.edu/resource/using-augmentative-biological-control-managing-thrips-and-mites-maryland-high-tunnels-fs-2025-0749), [University of Maryland, Gewächshaus](https://extension.umd.edu/sites/extension.umd.edu/files/2026-02/Greenhouse%20BioControl%20Website%20Article%20Version.pdf), [UConn, Spinnmilben](https://ipm.cahnr.uconn.edu/wp-content/uploads/sites/3216/2022/12/2019biologicalcontrolofspidermitesfinal2-1.pdf), [Orius als Räuber anderer Nützlinge](https://link.springer.com/doi/10.1007/s10526-012-9462-2), [Florfliege und Gallmücke](https://edepot.wur.nl/121105), [swirskii und persimilis](https://edepot.wur.nl/11588), [swirskii und californicus](https://ejbpc.springeropen.com/articles/10.1186/s41938-020-00355-5), [Koppert, Bodenraubmilbe gegen Thripse](https://www.koppert.ca/entomite-m/), [Michigan State, Bodenraubmilbe und Nematoden](https://www.canr.msu.edu/uploads/resources/pdfs/FINALtoBOOKSTORE_BCAFactSheets.pdf)
- Klebetafeln und Schlupfwespen: [University of Massachusetts](https://www.umass.edu/agriculture-food-environment/greenhouse-floriculture/fact-sheets/biological-control-greenhouse-pests-their-natural-enemies), [University of Missouri](https://extension.missouri.edu/publications/ipm1026) (rät sogar zu einer Woche)
