# Nützlinge, Vorbeugen und Mehltau

Stand 23.12.2026, erweitert mit Version 1.0.69. Alle Werte und Texte stehen in `pest-data.js`, die Auswertung in `beneficials.js`. Es sind Richtwerte: Viele Mengen stammen aus dem Gemüse- und Zierpflanzenbau, für Cannabis gibt es wenige Versuche. Die Angabe auf der Packung geht vor.

| Art | Gegen | Temperatur | Luftfeuchte | Menge pro m² | Erneuern | Wirkung ab |
| --- | --- | --- | --- | --- | --- | --- |
| Phytoseiulus persimilis | Spinnmilben (sichtbar) | 13–27 °C | ab 60 % | 2–100 | 7 Tage | 2 Wochen |
| Neoseiulus californicus | Spinnmilben, Weichhaut-/Rostmilben | 13–32 °C | ab 60 % ideal, zeitweise 40 % | 25–125 | 7 Tage | 3 Wochen |
| Amblyseius swirskii | Thripse, Weiße Fliege, Weichhaut-/Rostmilben | 20–32 °C | ab 60 % | 50–300 | 28 Tage | 3 Wochen |
| Neoseiulus cucumeris | Thripse | 12–30 °C | ab 65 % | 50–100 | 28 Tage | 3 Wochen |
| Stratiolaelaps scimitus | Trauermücken, Thrips-Puppen, Wurzelläuse (nur unterstützend) | ab 15 °C | feuchtes Substrat | 100–300 | 42 Tage | 3 Wochen |
| Steinernema feltiae | Trauermücken | 8–28 °C | feuchtes Substrat | 0,5–0,75 Mio. | 28 Tage | 2 Wochen |
| Chrysoperla carnea | Blattläuse | ab 13 °C | – | 5–50 | 14 Tage | 2 Wochen |
| Aphidius matricariae | Blattläuse (vorbeugend) | 15–30 °C | – | 0,5–2 | 7 Tage | 2 Wochen |
| Aphidoletes aphidimyza | Blattläuse, braucht mindestens 15,5 Stunden Licht | 20–25 °C | – | 1–2 | 7 Tage | 2 Wochen |
| Encarsia formosa | Weiße Fliege | 20–27 °C | 50–80 % | 2–3 | 14 Tage | 3 Wochen |
| Orius | Thripse, braucht etwa 16 Stunden Licht | ab 15 °C | – | 0,5–1 | 14 Tage | 8 Wochen |

Vorbeugend gilt für californicus, swirskii und cucumeris ein Tütchen je Pflanze, das nach 4 Wochen erneuert wird.

## Zeitpunkt vor der Ernte

Koppert nennt für Cannabis bei den meisten Produkten 2 bis 4 Wochen vor der Ernte als Grenze: 4 Wochen für Florfliegen, Schlupfwespen und Raubwanzen, spätestens Blütewoche 4 für Phytoseiulus persimilis, Tütchen vor Blütewoche 2. Spätere Einsätze gelten dort nur noch als Schadensbegrenzung. Die App rechnet auf den Blättern einheitlich mit 28 Tagen vor dem Blüteziel. Im Substrat zählt, ob die Art bis zur Ernte noch wirken kann: Wirkzeit plus eine Woche Nutzen. Kurz vor der Ernte bleiben so gegen Trauermücken nur noch SF-Nematoden.

## Bestimmen

Die Anzeichen in `PEST_SIGNS` ordnen die Schädlinge: Der erste ist typisch und zählt doppelt, weitere sind möglich. Die Bilder in `assets/pests` sind eigene Zeichnungen und nicht maßstäblich. Gelbe Blattränder ohne Tiere sprechen eher für Salz im Substrat, darum zeigt die App dort den letzten Runoff-EC.

## Eigene Annahmen

- Obere Temperaturgrenzen von Stratiolaelaps, Chrysoperla und Orius, die Zuordnung der Stärke zur Menge (einzelne Tiere = unterer, überall = oberer Richtwert), die Beschreibung der drei Stufen und die Zeitpunkte der Vorbeugetipps.
- Wirkung ab 3 Wochen bei californicus, swirskii, cucumeris, Stratiolaelaps und Encarsia. Für die übrigen Arten nennen die Quellen Zeiträume.
- Reihenfolge der Schädlinge je Anzeichen, Kontrolle alle 3 Tage nach einem Befund, Hinweis auf Salz ab dem 1,5-fachen EC im Runoff.
- 21 Tage Gültigkeit eines Befunds, 42 Tage Rückblick beim Vergleich vor und nach einem Einsatz, 60 Tage Rückblick auf den letzten Durchgang im leeren Zelt, 28 Tage für Klebetafeln.
- Eine einheitliche Grenze von 28 Tagen für alle Arten auf den Blättern und im Substrat die Wirkungszeit plus 7 Tage (`SOIL_USE_DAYS`).
- Keine Spritzung in die Blüten ab Blütewoche 4 und mehr als 5 °C Unterschied zwischen Licht an und aus als Hinweis bei Mehltau.
- Eine Woche Abstand bei Knoblauchsud und Purolyte. Zu beiden Mitteln wurden keine verlässlichen Verträglichkeitsdaten gefunden.
- Der Schwefelabstand von 1 bis 6 Wochen stammt aus einer schlecht lesbaren Tabelle. Die App rechnet mit dem längeren Wert.

## Quellen

- Nützlingseinsatz und Mengen: [ISIP Gemüsebau](https://isip.de/resource/blob/454274/a63bd0cb59a295dacdc3d78e0f6cd14a/nuetzlinge-gemuesebau-unter-glas-data.pdf), [ISIP Nützlingseinsatz](https://isip.de/resource/blob/456492/a0eb3e7ef745c722c2d61ea925d95fb3/informationen-zum-nuetzlingseinsatz-data.pdf), [Landwirtschaftskammer Schleswig-Holstein](https://lksh.de/fileadmin/PDFs/Gartenbau/Sachkunde_Zierpflanzenbau/Biologischer_Pflanzenschutz_ZB.pdf), [Sachsen, Thripse](https://www.landwirtschaft.sachsen.de/download/Thrips_6-7_Nuetzlingseinsatz_Nuetzlingsfoerderung.pdf)
- Arten: [Koppert Spical](https://www.koppertus.com/spical), [Koppert Spidex](https://www.koppertus.com/spidex), [Koppert Swirski-Mite](https://koppert.ca/swirski-mite/), [Cornell, A. swirskii](https://cals.cornell.edu/integrated-pest-management/outreach-education/fact-sheets/amblyseius-swirskii-predatory-mite), [Koppert, Stratiolaelaps](https://retail.koppert.ca/pages/beneficial-insects/stratiolaelaps-scimitus), [re-natur, SF-Nematoden](https://www.growmart.eu/mediafiles/Sonstiges/re-natur/steinernema-feltiae-informationen-de.pdf), [University of Maryland](https://extension.umd.edu/sites/extension.umd.edu/files/publications/FS-2025-0749_Using-Biological-Control-Thrips-Mites_ada.pdf)
- Hanf: [Purdue E-275](https://ag.purdue.edu/department/entm/extension/longlab/_docs/e-275_management-strategies-for-common-arthropod-pests-of-greenhouse-hemp-in-indiana.pdf), [Frontiers in Agronomy](https://frontiersin.org/articles/10.3389/fagro.2022.795989/full), [Cannabis Business Times, Blattläuse](https://www.cannabisbusinesstimes.com/pests/aphids/article/15693525/axe-aphids-with-biological-controls), [Greenhouse Grower, Milben](https://www.greenhousegrower.com/production/insect-control/take-control-of-mites-in-cannabis-crops/)
- Bestimmen und Kontrollieren: [Purdue E-275](https://www.extension.entm.purdue.edu/publications/E-275/E-275.html), [Provinz British Columbia](https://www2.gov.bc.ca/assets/gov/public-safety-and-emergency-services/public-safety/cannabis/common-pests-homegrown.pdf), [University of Vermont](https://www.uvm.edu/sites/default/files/Northwest-Crops-and-Soils-Program/Arthropod_pests_in_hemp.pdf), [Cannabis Business Times](https://www.cannabisbusinesstimes.com/climate-environment-control/indoor-grow-cannabis-cultivation-facility/article/15692945/6-pest-scouting-tips-for-indoor-grows), [Colorado State, Thripse](https://agsci.colostate.edu/agbio/ipm-pests/thrips/), [Utah State, Thripse](https://extension.usu.edu/planthealth/ipm/notes_ag/hemp-thrips.php), [Utah State, Weichhautmilben](https://extension.usu.edu/planthealth/ipm/notes_ag/hemp-broad-mite.php), [UConn, Spinnmilben](https://ipm.cahnr.uconn.edu/managing-two-spotted-mites-in-the-greenhouse/), [UConn, Weiße Fliege](https://ipm.cahnr.uconn.edu/managing-whiteflies-in-the-greenhouse/), [UC IPM, Spinnmilben](https://ipm.ucanr.edu/home-and-landscape/spider-mites/), [Umweltbundesamt, Trauermücken](https://www.umweltbundesamt.de/trauermuecken), [University of Maryland, Salzschäden](https://extension.umd.edu/resource/fertilizer-toxicity-or-high-soluble-salts-indoor-plants)
- Zeitpunkt und Mengen für Cannabis: [Koppert, Cannabis](https://retail.koppert.ca/blogs/knowledge-centre/cannabis-grow-cycle)
- Lagern und Ausbringen: [Koppert, Lagerung](https://retail.koppert.ca/blogs/knowledge-centre/smart-storage-and-release-for-living-products), [Koppert Spical](https://www.koppertus.com/spical), [Koppert Swirski-Mite Plus](https://www.koppert.ca/swirski-mite-plus/), [Koppert Entomite-M](https://www.koppertus.com/entomite-m/), [Koppert Entonem](https://www.koppert.ca/content/canada/Documents/Entonem/Entonem_PDS_EN.pdf), [Koppert Chrysopa](https://www.koppertus.com/chrysopa/), [Koppert Aphidius](https://retail.koppert.ca/pages/beneficial-insects/aphidius-colemani), [Koppert Aphidend](https://koppert.ca/aphidend/), [Koppert En-Strip](https://www.koppert.ca/en-strip/), [Koppert Thripor-I](https://www.koppert.ca/thripor-i/), [UMass, Nematoden](https://www.umass.edu/agriculture-food-environment/greenhouse-floriculture/fact-sheets/biological-control-using-beneficial-nematodes)
- Wirkungsdauer: [UConn, Spinnmilben](https://ipm-cahnr.media.uconn.edu/wp-content/uploads/sites/3216/2024/08/biologicalcontrolspidermites.pdf), [UConn, Thripse](https://ipm-cahnr.media.uconn.edu/wp-content/uploads/sites/3216/2024/09/biologicalcontrolWFT.pdf), [UConn, Blattläuse](https://ipm.cahnr.uconn.edu/wp-content/uploads/sites/3216/2022/12/2019Biologicalcontrolofaphidsfinal3.pdf)
- Packungsgrößen: [Hornbach](https://www.hornbach.at/c/garten/pflanzenschutzmittel-schaedlingsbekaempfung/nuetzlinge-nutzinsekten/S25443)
- Verträglichkeit: [ISIP Nützlingsverträglichkeit](https://isip.de/resource/blob/456546/f3c986cdf37b9305e85079daa84b5277/nuetzlingsvertraeglichkeit-data.pdf), [UC IPM](https://ipm.ucanr.edu/agriculture/strawberry/relative-toxicities-of-insecticides-and-miticides-used-in-strawberry-to-natural-enemies-and-honey-bees/), [ÖKO-TEST, Nikotin](https://www.oekotest.de/essen-trinken/Pestizid-Schaedlinge-nicht-mit-Zigarettenstummeln-in-Wasser-bekaempfen_600040_1.html)
- Mehltau: [Greenhouse Canada](https://www.greenhousecanada.com/how-can-powdery-mildew-on-cannabis-be-managed), [Greenhouse Canada, Vegetation bis Blüte](https://www.greenhousecanada.com/taking-on-pests-and-diseases-in-cannabis-vegetative-to-flowering), [PMC8451794](https://pmc.ncbi.nlm.nih.gov/articles/PMC8451794), [PMC10974757](https://pmc.ncbi.nlm.nih.gov/articles/PMC10974757)
