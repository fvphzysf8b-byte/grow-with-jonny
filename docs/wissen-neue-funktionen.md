# Wissen zu Mikroskop, Dome und Messgeräten (1.2.1)

Code: `guides.js`, Zeichnungen in `assets/leafscope/`. Die vier Artikel stehen unter Mehr → Wissen und legen keine Datensätze an. Stand der Quellen: 25.12.2026.

## Was von woanders kommt

- Klimaziele, Licht und Lüften im Dome kommen aus `DOME_CARE` (`dome.js`), Quellen dazu in [dome-klimaziele.md](dome-klimaziele.md). Im Artikel keine eigenen Werte pflegen.
- Kontrollabstände bei Befund oder Verdacht folgen den Regeln in `beneficials.js`, der Abstand fürs Kalibrieren (30 Tage) denen in `room-hints.js`.
- pH 5,8 ist der übliche Wert der eigenen Gaben (`DEF_PH`).

## Blätter mikroskopieren

| Aussage | Quelle |
| --- | --- |
| Spinnmilbe 0,4 mm, runde Eier mit Fäden auf der Blattunterseite, Lupe 10- bis 15-fach. Rostmilbe 0,16–0,21 mm, Blattläuse 1,8–2,7 mm, Weiße Fliege 1,5–2,5 mm. | [Purdue E-275](https://www.extension.entm.purdue.edu/publications/E-275/E-275.html) |
| Ei der Spinnmilbe etwa 0,14 mm, klar bis gelblich. | [Colorado State](https://agsci.colostate.edu/agbio/ipm-pests/spider-mite/) |
| Raubmilben birnenförmig, ohne Flecken, glänzend, schneller, längliche Eier. Beim Anpusten laufen sie weg. | [University of Maryland](https://extension.umd.edu/resource/predatory-mites) |
| *Phytoseiulus persimilis* orange bis rot, ovale Eier etwa doppelt so groß wie die der Spinnmilbe. | [UC IPM](https://ipm.ucanr.edu/natural-enemies/phytoseiulus-predatory-mites/) |
| Eier der Weichhautmilbe mit weißen Höckern. Die üblichen Raubmilben sind untereinander kaum zu unterscheiden. | [Koppert](https://retail.koppert.ca/blogs/knowledge-centre/recognizing-the-right-mite) |
| Weichhautmilben mit Lupe ab 10-fach. | [Utah State](https://extension.usu.edu/planthealth/ipm/notes_ag/hemp-broad-mite.php) |
| Rostmilben 0,2 mm, 60- bis 100-fach. Bei wenigen Tieren noch keine Schäden. | [Koppert](https://retail.koppert.ca/pages/hemp-russet-mite), [Utah State](https://extension.usu.edu/planthealth/ipm/notes_ag/hemp-hemp-russet-mite-.php) |
| Thripse unter 2 mm, Eier im Blattgewebe. | [UF/IFAS IN1089](https://ask.ifas.ufl.edu/publication/IN1089/pdf) |
| Haare oben 70–125 µm, unten 250–370 µm. Drüsen auf Blättern etwa 30 µm mit sehr kurzem Stiel. | [Dayanandan und Kaufman 1976](https://scispace.com/pdf/trichomes-of-cannabis-sativa-l-cannabaceae-1fvwvf4779.pdf) |
| Mehltau als Geflecht, Sporen in Ketten. | [PMC6811654](https://pmc.ncbi.nlm.nih.gov/articles/PMC6811654) |

Die Zeichnungen sind eigene Arbeiten und nicht maßstabsgetreu, das steht auch im Artikel. Größen im Text sind gerundet.

## Mikroskop am Mac

| Aussage | Quelle |
| --- | --- |
| Zwei scharfe Stellungen bei etwa 60-fach und 250-fach. Gilt für ein verbreitetes Modell, nicht für jedes Mikroskop. | [Plugable](https://kb.plugable.com/microscope/magnification-and-focus-functionality-of-the-usb2-micro-250x-microscope) |
| Kamera erlauben in Safari, Chrome und in den Systemeinstellungen. | [Apple](https://support.apple.com/guide/safari/ibrw7f78f7fe), [Google](https://support.google.com/chrome/answer/2693767) |

Die übrigen Schritte beschreiben, wie sich `openLiveMicroscope` verhält. Ändert sich das Fenster, den Artikel mit ändern.

## Stecklinge und Samen im Dome

| Aussage | Quelle |
| --- | --- |
| Feuchte in Stufen (95, 80, 60 %), Stecklinge etwa 13 cm, drei bis vier Knoten, mindestens drei Blätter, Mutterpflanze auf Schädlinge prüfen. | [Ohio State ANR-99](https://ohioline.osu.edu/factsheet/anr-99) |
| Stiel anschaben: 162 % höhere Chance auf Wurzeln, im Schnitt 1,5 Tage früher. Wurzeln nach 5 bis 35 Tagen. | [PMC6422331](https://pmc.ncbi.nlm.nih.gov/articles/PMC6422331) |
| Mittel zur Bewurzelung: 24,0 bis 50,5 % je nach Behandlung. | [PMC8320905](https://pmc.ncbi.nlm.nih.gov/articles/PMC8320905) |
| 89 % ohne Mittel und bei 3000 ppm, 79 % bei 8000 ppm. | [HortTechnology 32(3)](https://journals.ashs.org/view/journals/horttech/32/3/article-p321.xml) |
| Dome langsam öffnen, anfangs wenig Licht. Keimlinge erst schwach düngen. | Greenhouse Grower: [Stecklinge](https://www.greenhousegrower.com/varieties/7-tips-for-cannabis-cloning-success/), [Keimlinge](https://www.greenhousegrower.com/crops/10-steps-to-growing-sensational-cannabis-seedlings/) |
| Plugs mit Wasser bei pH 5,8, nach drei Tagen nachfeuchten, 7 bis 9 Tage. | [Eazy Plug](https://cdn.shopify.com/s/files/1/0200/5036/files/EazyPlug_Instructions.pdf) |
| Zu nasse Keimlinge knicken um. | [University of Minnesota](https://extension.umn.edu/solve-problem/how-prevent-seedling-damping) |

**Abweichung:** Eazy Plug nennt 22 °C im Plug als bestes und mehr Ausfälle über 23 °C. Die Studien arbeiteten mit 25 bis 26 °C. Der Artikel bleibt beim Bereich der App (`DOME_CARE`) und gibt dazu keinen eigenen Rat.

## Messgeräte

| Aussage | Quelle |
| --- | --- |
| pH alle 30 Tage, erst pH 7, dann pH 4. Lagern in KCl-Lösung, nach dem Reinigen 2 Stunden, nach dem Austrocknen 24 Stunden hineinstellen. | [Bluelab, Reinigen und Kalibrieren](https://eu.bluelab.com/blogs/articles/ph-pen-probe-cleaning-calibration-guide) |
| Bleibt bei pH 7: Glas gebrochen. Im Schnitt 18 Monate Lebensdauer. | [Bluelab, Fragen zum pH-Stift](https://support.bluelab.com/ph-pen-faq-troubleshooting) |
| Langsame Anzeige meist durch Schmutz. Offene Lösungen halten drei bis sechs Monate. | [Hanna, pH](https://pages.hannainst.com/hubfs/006-finished-content/pH_Guides/ph-electrode-maintenance-guide--hanna-instruments.pdf) |
| EC einmal im Monat reinigen und prüfen, ±0,1 bei 2,8 mS/cm ist in Ordnung. | [Bluelab, EC](https://bluelab.com/blogs/articles/conductivity-pen-and-probe-cleaning-and-calibration-guide) |
| Luftblasen und Temperatur verfälschen den EC. | [Hanna, EC](https://pages.hannainst.com/hubfs/006-finished-content/EC-Guides/best-practices-electrical-conductivity-ec-rev1.pdf) |
| Lösung mit 1413 µS/cm, nie in die Flasche tauchen. | [Michigan State](https://www.canr.msu.edu/news/calibrate_your_ph_and_ec_meter_in_your_greenhouse) |
| ppm mit zwei Faktoren (500 und 700). | [Bluelab, Skalen](https://support.bluelab.com/what-are-the-different-conductivity-scales-what-do-they-mean) |
| Salztest 75 %, Abweichung bis 5 Prozentpunkte. RS nennt 8 bis 12 Stunden, D’Addario 24. Der Artikel nimmt den längeren Wert. | [RS](https://at.rs-online.com/web/content/discovery-portal/produktratgeber/hygrometer-kalibrieren), [D’Addario](https://support.daddario.com/hc/en-us/articles/360057489372-How-can-I-tell-if-my-hygrometer-is-giving-me-accurate-readings) |

**Rechnung zum EC (`EC_CHECK`):** Bluelab erlaubt 0,1 bei 2,8 mS/cm, das sind 3,6 %. Auf 1413 übertragen sind das etwa 50, also 1360 bis 1460. Die Übertragung ist eine eigene Annahme.

## Eigene Annahmen

- Welche Blätter zuerst (auffällige und ein junges von der Spitze).
- Anderes Kabel oder anderen Anschluss probieren, USB-Hub weglassen, Stativ benutzen.
- Hängende Stecklinge: Dome wieder schließen und am nächsten Tag kürzer lüften.
- Umzug, wenn die Pflanze einen Tag bei offenem Dome nicht hängt.
- Kalibrieren nach langer Pause und vor dem Spülen wegen eines überraschenden Werts.

Einige Quellen waren nur als gespeicherte Kopie oder über den Text der Suche lesbar. Nicht geprüft sind ein echtes USB-Mikroskop und die eigenen Messgeräte des Nutzers, ihr Modell ist nicht bekannt.
