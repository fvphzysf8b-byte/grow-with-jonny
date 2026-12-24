# Nützlinge, Vorbeugen und Mehltau

Stand 24.12.2026. Mit Version 1.0.87 wurden alle Angaben noch einmal an Quellen geprüft und korrigiert. Alle Werte und Texte stehen in `pest-data.js`, die Auswertung in `beneficials.js`. Abstände zu Mitteln, Kombinationen und Resistenz stehen seit 1.0.75 in `docs/kombinationen.md`. Es sind Richtwerte: Viele Mengen stammen aus dem Gemüse- und Zierpflanzenbau, für Cannabis gibt es wenige Versuche. Die Angabe auf der Packung geht vor.

| Art | Gegen | Temperatur | Luftfeuchte | Menge pro m² | Erneuern | Wirkung ab |
| --- | --- | --- | --- | --- | --- | --- |
| Phytoseiulus persimilis | Spinnmilben (sichtbar) | 13–27 °C | ab 70 % | 2–100 | 7 Tage | 2 Wochen |
| Neoseiulus californicus | Spinnmilben, Weichhautmilben (nur unterstützend) | 13–32 °C | ab 60 %, jagt noch ab 40 % | 25–125 | 7 Tage | 3 Wochen |
| Amblyseius swirskii | Thripse, Weiße Fliege, Weichhaut-/Rostmilben | 20–32 °C | ab 60 % | 25–300 | 28 Tage | 3 Wochen |
| Neoseiulus cucumeris | Thripse | 15–30 °C | ab 70 % | 50–100 | 28 Tage | 3 Wochen |
| Stratiolaelaps scimitus | Trauermücken, Thrips-Puppen und Wurzelläuse (nur unterstützend) | 15–30 °C | feuchtes Substrat | 100–300 | 42 Tage | 3 Wochen |
| Steinernema feltiae | Trauermücken | 8–28 °C | feuchtes Substrat | 5.000–10.000 je Liter Substrat | 14 Tage | 2 Wochen |
| Chrysoperla carnea | Blattläuse | 12–35 °C | – | 5–50 | 14 Tage | 2 Wochen |
| Aphidius matricariae | Blattläuse (vorbeugend, schwach gegen die Cannabisblattlaus) | 15–28 °C | – | 4–20 | 7 Tage | 2 Wochen |
| Aphidoletes aphidimyza | Blattläuse, braucht mindestens 15,5 Stunden Licht | 20–30 °C | – | 1–10 | 7 Tage | 2 Wochen |
| Encarsia formosa | Weiße Fliege | 20–27 °C | ab 50 % | 2–3 | 14 Tage | 3 Wochen |
| Orius | Thripse, braucht etwa 16 Stunden Licht | 15–35 °C | – | 0,5–10 | 14 Tage | 8 Wochen |

Vorbeugend gilt für californicus, swirskii und cucumeris ein Tütchen je Pflanze, das nach 4 Wochen erneuert wird.

SF-Nematoden leben im Substrat, darum zählt das Volumen der Töpfe und nicht die Fläche des Zelts. Die Landwirtschaftskammer Schleswig-Holstein nennt 5.000 je Liter und bei starkem Befall das Doppelte. Das passt zur Packungsangabe von 10.000 je Liter.

## Trockene Luft

Die Eier der meisten Raubmilben brauchen feuchte Luft: Die Hälfte schlüpft bei Phytoseiulus persimilis erst ab etwa 70 %, bei swirskii ab 63 %. Koppert nennt 70 % für persimilis und cucumeris und 60 % für californicus und swirskii. Darunter jagen die Tiere noch eine Weile, bauen aber keinen Bestand auf. Die App zeigt das als Hinweis und sperrt nichts. Sie empfiehlt in der Vegetation etwa 60 %, in der Blüte nicht, denn dort bringt feuchte Luft Schimmel und Mehltau.

Tütchen trocknen bei solcher Luft aus. In einem Versuch mit swirskii gaben sie bei 52,5 % Luftfeuchte über 10 bis 15 Tage etwa so viele Milben ab wie bei 87,5 %, bei 22,5 % nur 2 bis 3 Tage lang. Tütchen aus Folie vertragen Schwankungen besser als solche aus Papier. Ohne Feuchte um 60 % sinkt vor allem die Vermehrung danach.

## Trauermücken in Coco

Der übliche Rat, das Substrat oben abtrocknen zu lassen, gilt für Erde. In Coco steigt beim Abtrocknen der EC, darum nennt die App ihn dort nicht. Nematoden kommen in klares Wasser, nach einer nötigen Spülung und bei Licht aus. Danach soll möglichst wenig ablaufen. Alle Töpfe im Raum gehören gleichzeitig behandelt, denn die Mücken fliegen von Zelt zu Zelt. Am meisten leiden Keimlinge, Stecklinge und Jungpflanzen. Darum weisen die anderen Zelte und der Dome auf einen bestätigten Befund hin.

## Zeitpunkt vor der Ernte

Koppert nennt für Cannabis bei den meisten Produkten 2 bis 4 Wochen vor der Ernte als Grenze: 4 Wochen für Florfliegen, Schlupfwespen und Raubwanzen, spätestens Blütewoche 4 für Phytoseiulus persimilis, Tütchen vor Blütewoche 2. Spätere Einsätze gelten dort nur noch als Schadensbegrenzung. Die App rechnet auf den Blättern einheitlich mit 28 Tagen vor dem Blüteziel. Im Substrat zählt, ob die Art bis zur Ernte noch wirken kann: Wirkzeit plus eine Woche Nutzen. Stehen in anderen Zelten oder Domes junge Pflanzen, entfällt die zusätzliche Woche, weil der Einsatz dann auch sie schützt. Kurz vor der Ernte bleiben so gegen Trauermücken nur noch SF-Nematoden. Danach verweist die App auf die Töpfe der jungen Pflanzen.

## Bestimmen

Die Anzeichen in `PEST_SIGNS` ordnen die Schädlinge: Der erste ist typisch und zählt doppelt, weitere sind möglich. Die Bilder in `assets/pests` sind eigene Zeichnungen und nicht maßstäblich. Gelbe Blattränder ohne Tiere sprechen eher für Salz im Substrat, darum zeigt die App dort den letzten Runoff-EC. Rostmilben sind mit einer Lupe nicht sicher zu erkennen, dafür braucht es ein Mikroskop.

## Mehltau

Belegt sind an Cannabis Kaliumhydrogencarbonat und Bacillus subtilis QST 713 als wöchentliche Behandlung, Knöterich vor allem vorbeugend und Silizium nur in der Vegetation. Ein fester Temperaturunterschied zwischen Tag und Nacht oder ein genauer Feuchtebereich als Auslöser ist nicht belegt, sondern nur, dass feuchte Luft den Pilz fördert. Die App prüft darum die Luftfeuchte: im Schnitt gegen den Zielbereich der Phase und in der Blüte zusätzlich bei Licht aus. In den geprüften Quellen stand Cannabis in keiner deutschen Zulassung, und Pflanzenschutzmittel dürfen nur in den festgesetzten Kulturen verwendet werden.

## Eigene Annahmen

- Obere Temperaturgrenzen von Chrysoperla und Orius, die Zuordnung der Stärke zur Menge (einzelne Tiere = unterer, überall = oberer Richtwert), die Beschreibung der drei Stufen und die Zeitpunkte der Vorbeugetipps.
- Wirkung ab 3 Wochen bei californicus, swirskii, cucumeris, Stratiolaelaps und Encarsia. Für die übrigen Arten nennen die Quellen Zeiträume.
- 0,1 Mio. Nematoden je Topf, wenn keine Topfgröße bekannt ist, und etwa 250 ml Wasser je Topf.
- Etwa 60 % Luftfeuchte als Ziel für Raubmilben in der Vegetation (`PREVENTION.young.humidity`) und höchstens 60 % bei Licht aus in der Blüte (`DARK_HUMIDITY`).
- Arten, die mindestens 18 °C brauchen, bekommen einen Hinweis, wenn die Temperatur bei Licht aus nie gemessen wurde (`WARM_FROM`).
- Offene Kaffeefilter als Ersatz für kleine Streuboxen. Dass nichts lose über die Blüten gestreut wird, ist belegt.
- Gelbtafeln flach auf den Töpfen gegen Trauermücken. Belegt sind Tafeln am Substrat zum Fangen und Vergleichen.
- Reihenfolge der Schädlinge je Anzeichen, 5 Blätter je Pflanze, Kontrolle alle 3 Tage nach einem Befund, Hinweis auf Salz ab dem 1,5-fachen EC im Runoff.
- 21 Tage Gültigkeit eines Befunds, 42 Tage Rückblick beim Vergleich vor und nach einem Einsatz, 60 Tage Rückblick auf den letzten Durchgang im leeren Zelt, 28 Tage für Klebetafeln.
- Zwei Wochen Pause im leeren Zelt als Ziel (`FALLOW_DAYS`). Eine Beratungsstelle rät zu vier Wochen, zwei helfen auch.
- Eine einheitliche Grenze von 28 Tagen für alle Arten auf den Blättern und im Substrat die Wirkungszeit plus 7 Tage (`SOIL_USE_DAYS`), die mit jungen Pflanzen in anderen Zelten entfallen.
- Keine Spritzung in die Blüten ab Blütewoche 4.
- Eine Art, die wegen eines Mittels länger als 3 Tage warten müsste, rückt im Vorschlag hinter eine, die sofort eingesetzt werden kann (`SHORT_WAIT_DAYS`). Bei Gleichstand zählt, welcher Art weniger Luftfeuchte fehlt.

## Quellen

- Nützlingseinsatz und Mengen: [ISIP Gemüsebau](https://isip.de/resource/blob/454274/a63bd0cb59a295dacdc3d78e0f6cd14a/nuetzlinge-gemuesebau-unter-glas-data.pdf), [ISIP Nützlingseinsatz](https://isip.de/resource/blob/456492/a0eb3e7ef745c722c2d61ea925d95fb3/informationen-zum-nuetzlingseinsatz-data.pdf), [Landwirtschaftskammer Schleswig-Holstein](https://lksh.de/fileadmin/PDFs/Gartenbau/Sachkunde_Zierpflanzenbau/Biologischer_Pflanzenschutz_ZB.pdf), [Sachsen, Thripse](https://www.landwirtschaft.sachsen.de/download/Thrips_6-7_Nuetzlingseinsatz_Nuetzlingsfoerderung.pdf)
- Arten: [Koppert Spical](https://www.koppertus.com/spical), [Koppert Spidex](https://www.koppertus.com/spidex), [Koppert Swirski-Mite](https://koppert.ca/swirski-mite/), [Cornell, A. swirskii](https://cals.cornell.edu/integrated-pest-management/outreach-education/fact-sheets/amblyseius-swirskii-predatory-mite), [Koppert, Stratiolaelaps](https://retail.koppert.ca/pages/beneficial-insects/stratiolaelaps-scimitus), [re-natur, SF-Nematoden](https://www.growmart.eu/mediafiles/Sonstiges/re-natur/steinernema-feltiae-informationen-de.pdf), [University of Maryland](https://extension.umd.edu/sites/extension.umd.edu/files/publications/FS-2025-0749_Using-Biological-Control-Thrips-Mites_ada.pdf)
- Hanf: [Purdue E-275](https://ag.purdue.edu/department/entm/extension/longlab/_docs/e-275_management-strategies-for-common-arthropod-pests-of-greenhouse-hemp-in-indiana.pdf), [Frontiers in Agronomy](https://frontiersin.org/articles/10.3389/fagro.2022.795989/full), [Cannabis Business Times, Blattläuse](https://www.cannabisbusinesstimes.com/pests/aphids/article/15693525/axe-aphids-with-biological-controls), [Greenhouse Grower, Milben](https://www.greenhousegrower.com/production/insect-control/take-control-of-mites-in-cannabis-crops/)
- Bestimmen und Kontrollieren: [Purdue E-275](https://www.extension.entm.purdue.edu/publications/E-275/E-275.html), [Provinz British Columbia](https://www2.gov.bc.ca/assets/gov/public-safety-and-emergency-services/public-safety/cannabis/common-pests-homegrown.pdf), [University of Vermont](https://www.uvm.edu/sites/default/files/Northwest-Crops-and-Soils-Program/Arthropod_pests_in_hemp.pdf), [Cannabis Business Times](https://www.cannabisbusinesstimes.com/climate-environment-control/indoor-grow-cannabis-cultivation-facility/article/15692945/6-pest-scouting-tips-for-indoor-grows), [Colorado State, Thripse](https://agsci.colostate.edu/agbio/ipm-pests/thrips/), [Utah State, Thripse](https://extension.usu.edu/planthealth/ipm/notes_ag/hemp-thrips.php), [Utah State, Weichhautmilben](https://extension.usu.edu/planthealth/ipm/notes_ag/hemp-broad-mite.php), [UConn, Spinnmilben](https://ipm.cahnr.uconn.edu/managing-two-spotted-mites-in-the-greenhouse/), [UConn, Weiße Fliege](https://ipm.cahnr.uconn.edu/managing-whiteflies-in-the-greenhouse/), [UC IPM, Spinnmilben](https://ipm.ucanr.edu/home-and-landscape/spider-mites/), [Umweltbundesamt, Trauermücken](https://www.umweltbundesamt.de/trauermuecken), [University of Maryland, Salzschäden](https://extension.umd.edu/resource/fertilizer-toxicity-or-high-soluble-salts-indoor-plants)
- Zeitpunkt und Mengen für Cannabis: [Koppert, Cannabis](https://retail.koppert.ca/blogs/knowledge-centre/cannabis-grow-cycle)
- Lagern und Ausbringen: [Koppert, Lagerung](https://retail.koppert.ca/blogs/knowledge-centre/smart-storage-and-release-for-living-products), [Koppert Spical](https://www.koppertus.com/spical), [Koppert Swirski-Mite Plus](https://www.koppert.ca/swirski-mite-plus/), [Koppert Entomite-M](https://www.koppertus.com/entomite-m/), [Koppert Entonem](https://www.koppert.ca/content/canada/Documents/Entonem/Entonem_PDS_EN.pdf), [Koppert Chrysopa](https://www.koppertus.com/chrysopa/), [Koppert Aphidius](https://retail.koppert.ca/pages/beneficial-insects/aphidius-colemani), [Koppert Aphidend](https://koppert.ca/aphidend/), [Koppert En-Strip](https://www.koppert.ca/en-strip/), [Koppert Thripor-I](https://www.koppert.ca/thripor-i/), [UMass, Nematoden](https://www.umass.edu/agriculture-food-environment/greenhouse-floriculture/fact-sheets/biological-control-using-beneficial-nematodes)
- Wirkungsdauer: [UConn, Spinnmilben](https://ipm-cahnr.media.uconn.edu/wp-content/uploads/sites/3216/2024/08/biologicalcontrolspidermites.pdf), [UConn, Thripse](https://ipm-cahnr.media.uconn.edu/wp-content/uploads/sites/3216/2024/09/biologicalcontrolWFT.pdf), [UConn, Blattläuse](https://ipm.cahnr.uconn.edu/wp-content/uploads/sites/3216/2022/12/2019Biologicalcontrolofaphidsfinal3.pdf)
- Packungsgrößen: [Hornbach](https://www.hornbach.at/c/garten/pflanzenschutzmittel-schaedlingsbekaempfung/nuetzlinge-nutzinsekten/S25443)
- Luftfeuchte: [Ferrero u. a. 2010, Schlupf der Eier](https://esploro.umontpellier.fr/esploro/outputs/journalArticle/Egg-hatching-response-to-a-range/9993063809311), [Tütchen bei trockener Luft](https://pmc.ncbi.nlm.nih.gov/articles/PMC9571560/), [Folie und Papier](https://greenhousemag.com/article/is-it-mite-murder), [Koppert Thripex](https://www.koppertus.com/thripex), [re-natur, californicus](https://www.re-natur.de/biologischer-pflanzenschutz/nuetzlinge-gegen/spinnmilben/amblyseius-californicus-raubmilben-gegen-spinnmilben-tueten.html)
- Trauermücken: [Landwirtschaftskammer Schleswig-Holstein, Nematoden](https://lksh.de/fileadmin/PDFs/Gartenbau/Sachkunde_Zierpflanzenbau/Nematodeneinsatz_ZB.pdf), [e-nema](https://shop.e-nema.de/nemaplus/1302005), [Neudorff](https://assets.dehner.de/docs/Nuetzlingsinfo_NematodengegenTrauermuecken.pdf), [Kansas State, Nematoden](https://bookstore.ksre.ksu.edu/download/steinernema-feltiae-biological-control-agent-of-fungus-gnat-larvae_MF3649), [Kansas State, Stratiolaelaps](https://bookstore.ksre.ksu.edu/download/stratiolaelaps-scimitus-biological-control-agent-of-fungus-gnats-and-the-western-flower-thrips_MF3632), [UConn, Trauermücken](https://ipm-cahnr.media.uconn.edu/wp-content/uploads/sites/3216/2024/01/2024biologicalcontrol-of-fungus-gnatsfinal.pdf), [UC IPM, Trauermücken](https://ipm.ucanr.edu/PMG/PESTNOTES/pn7448.html)
- Blattläuse: [Koppert Aphipar-M](https://www.koppertus.com/aphipar-m/), [Schlupfwespen gegen die Cannabisblattlaus](https://www.kisorganics.com/blogs/podcast/episode-175-cannabis-aphid-control-parasitic-wasps-temperature-and-hot-water-dips-with-dr-jason-lemay), [Kansas State, Florfliegen](https://bookstore.ksre.ksu.edu/download/green-lacewings-biological-control-agents-of-greenhouse-insect-pests_MF3654), [Utah State, Wurzelläuse](https://extension.usu.edu/planthealth/ipm/notes_ag/hemp-rice-root-aphid), [Koppert, Wurzelläuse](https://retail.koppert.ca/pages/rice-root-aphid-control)
- Rostmilben: [Colorado State, Feldversuch an Hanf](https://mountainscholar.org/items/b846afbc-2982-4958-b000-90609fb65955), [Utah State](https://extension.usu.edu/pests/ipm/notes_ag/hemp-hemp-russet-mite-)
- Leeres Zelt und Hygiene: [UMass, Pause zwischen Kulturen](https://www.umass.edu/agriculture-food-environment/greenhouse-floriculture/fact-sheets/biological-control-in-greenhouses-preparing-for-spring-crops), [UConn, Hygiene](https://ipm-cahnr.media.uconn.edu/wp-content/uploads/sites/3216/2024/05/greenhousesanitation.pdf), [Colorado State, Cannabisblattlaus](https://webdoc.agsci.colostate.edu/hempinsects/PDFs/Cannabis%20Aphid%20Management_.pdf)
- Verträglichkeit mit Mitteln: siehe `docs/kombinationen.md`
- Mehltau: [Greenhouse Canada](https://www.greenhousecanada.com/how-can-powdery-mildew-on-cannabis-be-managed), [Greenhouse Canada, Vegetation bis Blüte](https://www.greenhousecanada.com/taking-on-pests-and-diseases-in-cannabis-vegetative-to-flowering), [PMC8451794](https://pmc.ncbi.nlm.nih.gov/articles/PMC8451794), [PMC10974757](https://pmc.ncbi.nlm.nih.gov/articles/PMC10974757), [UConn, Mehltau](https://ipm.cahnr.uconn.edu/powdery-mildews-in-the-greenhouse/), [BVL, Anwendungsgebiete](https://www.bvl.bund.de/DE/Service/04_FAQ/01_FAQ-Verbraucher/02_Pflanzenschutz/pflanzenschutzmittel_faq_node.html), [Pflanzenschutzgesetz § 12](https://www.gesetze-im-internet.de/pflschg_2012/__12.html)
