# Trichome am Mikroskop beurteilen (1.0.96)

Code: `trichomes.js`, `trichomes.css`, Zeichnungen in `assets/trichomes/`. Eingebaut über `microscopy.js` (Live-Mikroskop, Formular, Karten, Großansicht) und als Artikel „Trichome lesen“ unter Wissen.

## Was die App zeigt

- **Vergleichsbilder:** klar, milchig, Bernstein. Eigene Zeichnungen, keine Fotos.
- **Reife einschätzen:** fünf Bilder zur Auswahl. Gespeichert wird nur der Schlüssel in `microscopy.ripeness`. Die App erkennt die Farbe nicht selbst und leitet nichts daraus ab.
- **Schärfebalken im Live-Bild:** mittlerer Betrag des Laplace-Filters in der Bildmitte, geteilt durch die Helligkeit. Einen festen Wert für „scharf“ gibt es nicht, weil jede Kamera anders rauscht. Der Balken vergleicht deshalb nur mit dem bisher gesehenen Bereich, die Marke zeigt den besten Wert der letzten 8 Sekunden. „Jetzt aufnehmen“ erscheint erst, wenn dieser beste Wert überschritten und wiedergefunden wurde. Danach bleibt der Hinweis stehen, solange die Schärfe höchstens 15 % abweicht. Bildrauschen allein ändert ihn nicht.
- **Lichthinweis:** zu dunkel unter 45 von 255 mittlerer Helligkeit, zu hell ab 8 % reinweißer Fläche. Beides sind eigene Annahmen, geprüft nur mit einem nachgebildeten Kamerabild.

## Quellen

| Aussage | Quelle |
| --- | --- |
| Milchige Köpfe am häufigsten nahe dem höchsten Gehalt an Cannabinoiden. Bernstein stieg bei zwei Sorten (1416-3 und 616) erst, als der Gehalt sank. Die Beziehung hängt von der Sorte ab. | [Agriculture 2026, 16(4), 460](https://www.mdpi.com/2077-0472/16/4/460) |
| Höchststand milchig um Tag 50–55 bei drei Sorten, um Tag 70 bei der vierten. Braun bis etwa Tag 50 kaum, starker Anstieg zwischen Tag 65 und 75. Oben, Mitte und unten an der Blüte ohne klaren Unterschied. Wirkstoffe wurden dort nicht gemessen. | [Sutton et al. 2023](https://www.limswiki.org/index.php/Journal:Characterization_of_trichome_phenotypes_to_assess_maturation_and_flower_development_in_Cannabis_sativa_L._by_automatic_trichome_gland_analysis) |
| Reihenfolge klar, milchig, bernsteinfarben. In einem Bild aus Woche 8: 83 klar, 96 milchig, 52 braun. | [Journal of Cannabis Research 2023](https://pmc.ncbi.nlm.nih.gov/articles/PMC10071647/) |
| Zuckerblätter reifen früher, weißes Licht verwenden, 5–15 % Bernstein als Erntepunkt. | [Ed Rosenthal](https://www.edrosenthal.com/ask-ed-blog/harvesting-cannabis-by-trichome-maturity), Praxiswissen ohne Studie |
| Schlaffördernde Wirkung von CBN ist nicht ausreichend belegt. | [Corroon 2021](https://pubmed.ncbi.nlm.nih.gov/34468204/) |

## Eigene Annahmen

- Abstände zum Nachsehen: eine Woche, drei bis vier Tage, zwei Tage. Sie erscheinen nur bei Pflanzen in Blüte.
- „Drei Stellen ansehen“ ist eine Vorsichtsregel gegen Zufallstreffer. Die Studie fand zwischen oben und unten keinen klaren Unterschied, Praktiker berichten einen.
- Die Quellen wurden über ihre Webseiten gelesen, bei den beiden langen Fachartikeln nicht bis zum letzten Abschnitt.
