# Klima im Zelt in 3D

Stand 26.12.2026. Ansicht „Klima“ in der Rubrik „Simulation“. Dateien: `tent3d-air-model.js` (Rechenkern), `tent3d-air-tent.js` (vom Zelt zum Rechenkern, Abgleich), `tent3d-air-worker.js` (rechnet neben der Seite), `tent3d-air-scene.js` (3D-Bild), `tent3d-air.js` und `tent3d-air.css` (Daten der App, Bedienung, Text). Der ganze Raum: `room3d-model.js` (Raum als Eingabe, Abgleich), `room3d.js` (Seite, „Raum einrichten“). Der Weg der Abluft: `tent3d-duct.js` (Druckverlust, Bedarf, Karte, Felder).

Die Simulation zeigt, wo die Luft steht, wo es warm oder feucht wird und was ein Ventilator oder mehr Abluft ändert. Sie ist keine Messung.

## Was aus den Einträgen kommt
| Angabe | Quelle | Wenn sie fehlt |
|---|---|---|
| Größe | Zelt | die Seite fragt danach |
| Lampen, Plätze, Eingang, Pflanzenbereich | Lichtstand am Tag der Messung und jetzt, `env.tentPlan` | übliche Plätze, volle Leistung |
| Pflanzenhöhe | „Töpfe und Pflanzen“, letzte Einzelmessung, gemeinsame Höhe aus „Zelt einrichten“ | nach Phase geschätzt |
| Lampenabstand | „Zelt einrichten“ | 34 cm |
| Klima bei Licht | letzte Messung der letzten 14 Tage | die Seite fragt danach |
| Klima im Dunkeln | wie oben | einströmende Luft 0,5 °C kühler als am Tag |
| Luft im Raum | Raumklima, höchstens 3 Tage neben der Messung im Zelt | 20 °C (mindestens 3 °C kühler als das Zelt) und 55 %, als angenommen gekennzeichnet |
| Zuluft, Abluft, Ventilatoren | „Lüftung einrichten“ (`env.tentPlan.air`) | Zuluft unten rechts, Abluft oben links, so viele Ventilatoren wie in der Ausrüstung (höchstens zwei), als angenommen gekennzeichnet |
| Abluft: Luftmenge laut Gerät, Stufe, Höhe | „Lüftung einrichten“ | Luftmenge nur aus der Messung gesucht, höchstens 800 m³/h, 18 cm unter der Decke |
| Ventilator: Durchmesser, Luftmenge, Stufe, Richtung, genauer Platz | „Lüftung einrichten“ | 22 cm, 2,8 m/s, volle Stufe, bläst über die Pflanzen |
| Zuluft: Höhe und Größe der Öffnung | „Lüftung einrichten“ | 14 cm über dem Boden, 40 × 26 cm |
| Filter: Nennleistung, Widerstand | „Lüftung einrichten“, sonst die m³/h im Text der Ausrüstung | Nennleistung wie der Lüfter, 100 Pa |
| Schlauch: Durchmesser, Länge, Art, Bögen | „Lüftung einrichten“ | passend zum Lüfter (100 bis 250 mm), 3 m, locker, 2 Bögen |
| Lüfter: Druck | „Lüftung einrichten“ | 300 Pa |
| Vor der Zuluft: Netz oder Filtermatte | „Lüftung einrichten“ | nichts |
| Topfposition und Geometrie | „Töpfe und Pflanzen“ | regelmäßig verteilt, runde Töpfe aus dem Nennvolumen, sonst 11 L |

Der Eingang ist zu und lässt keine Luft herein. Fehlt die Lüftung am Zelt, gilt zuerst, was im Raumplan zu diesem Zelt steht (`air`).

## Rechenweg
- **Luft:** Strömung mit Auftrieb auf einem festen Gitter aus Würfeln von etwa 10 cm, sehr große Zelte gröber. Transport zweiter Ordnung (van Leer), Druckausgleich in jedem Schritt.
- **Wirbel:** Smagorinsky-Modell wie in FDS. Wärme und Feuchte mischen sich doppelt so stark wie der Schwung.
- **Pflanzen:** Position und Kronengröße bestimmen, wo der Blattwiderstand wirkt. Pflanzen geben Wasser ab und nehmen dafür Wärme auf.
- **Töpfe:** Runde und rechteckige Grundflächen blockieren die Luft bis zur jeweiligen Topfhöhe. Kleine Kanten und Abstände unterhalb der Gitterauflösung sind angenähert. Der gewählte Blattzustand verändert die Darstellung.
- **Lampe:** halbe Leistung als warme Luft an der Lampe, der Rest als Licht auf Blättern und Boden. Zeltwand 3 W je m² und K.
- **Abgleich:** Messung im Zelt und im Raum sind fest. Gesucht werden Luftmenge der Abluft und Verdunstung, im Dunkeln die einströmende Luft. Trifft die Rechnung die Messung nicht, sagt es die Seite.
- **Abluft vom Gerät:** Luftmenge mal Stufe ist nur die Obergrenze, weil Filter und Schlauch etwas wegnehmen. Die tatsächliche Menge kommt weiter aus der Messung. Beim Ausprobieren ändert sie sich im Verhältnis der Stufen (angenommen).
- **Ventilator:** Luftmenge ÷ Fläche ergibt die Geschwindigkeit, mal Stufe. Mehr als 12 m/s gilt als Tippfehler.
- **Was hilft:** Jede Möglichkeit startet mit derselben Luft. Bewertet werden stehende Luft an den Blättern, Feuchte in Blüten und Temperatur. Einen Rat gibt es nur, wenn etwas nicht passt und die Änderung deutlich besser ist.
- **Schimmelrisiko:** In Blüten wurden im Mittel 75 % bei 55 % im Raum gemessen, also etwa 20 Punkte mehr. Ab 85 % kann Grauschimmel keimen. Wie stark Wind den Aufschlag senkt, ist angenommen.

## Weg der Abluft
Was vom Lüfter ankommt, wo sich seine Kennlinie und der Widerstand des Wegs treffen. Die Klimamessung behält Vorrang: Der Weg ändert den Abgleich nicht. Eine Änderung am Weg verschiebt die gemessene Luftmenge nur im berechneten Verhältnis.

- **Lüfter:** Druck = P · (Stufe² − (Q ÷ Luftmenge laut Gerät)²). P ist 300 Pa, Spanne 200 bis 420. Geprüft an Datenblättern mit Luftmenge frei und bei 100 Pa: 350/275, 565/500, 1040/800 und 567/429 m³/h ergeben P = 261, 462, 245 und 234 Pa. Die 100 Pa stammen aus der Definition in der EU-Verordnung 1254/2014. Die Stufe gilt als Anteil der Drehzahl (angenommen).
- **Filter:** 100 Pa bei Nennleistung, Spanne 42 bis 180 (Herstellerangaben), davon 40 % linear und 60 % quadratisch mit der Luftmenge (angenommen). Alter und Staub sind nicht enthalten.
- **Schlauch:** Reibung nach Haaland, Rauheit 1 mm (Rohr 0,15 mm). Gestauchter Schlauch: Faktor 1 + a · Stauchung mit a = 25,4 bei 150 mm, 21,6 bei 200 mm, 16,2 bei 250 mm (gemessen, LBNL). Straff 4 %, locker 15 %, gestaucht 30 %. Kleinere Schläuche wie 150 mm (angenommen). Am Ende geht der Schwung der Luft verloren.
- **Bögen:** Verlustbeiwert je Bogen 2, Spanne 1,2 bis 3,3 (gemessen, LBNL). Im glatten Rohr 0,5, Spanne 0,3 bis 1.
- **Zuluft:** Öffnung am Zelt und Spalt unter dem Vorhang wie ein Loch mit scharfer Kante (Beiwert 2,7). Durch den Vorhang geht die Luft aller Zelte mit Schacht. Netz: halbe freie Fläche, Filtermatte: 28 Pa je m/s (beides angenommen).
- **Bedarf:** Luftmenge für 25 °C und die obere Feuchtegrenze der Phase bei voller Lampe, einmal mit der gemessenen Raumluft und einmal mit 2 °C mehr. Verdunstung und Wärme durch die Wand kommen aus dem Abgleich.
- **Spanne:** Alles nicht Eingetragene steht einmal ungünstig und einmal günstig. „Reicht“ heißt: Auch die ungünstige Seite deckt den oberen Bedarf.
- **Ohne Lüfterdaten** nennt die Karte die Größe, die auf dem Gerät stehen müsste, und rechnet mit einem Beispiel.
- **Filter:** passt bis 83 % seiner Nennleistung (20 % Reserve), bis 100 % knapp, darüber zu klein.
- Nicht enthalten: Schalldämpfer, Wetterschutzgitter, Rückschlagklappen und undichte Stellen.

## Ganzer Raum
Letzte Auswahl in der Ansicht „Klima“. Zelte sind geschlossene Kästen, die Luft ansaugen, sie in einen Schacht oder in den Raum blasen und über die Wand Wärme abgeben. Würfel von 17 cm.

- **Raumplan:** ein Datensatz `room-plan` (`type:'roomPlan'`) mit Größe, Tür, Schächten, Luft von nebenan und den Plätzen der Zelte. Er läuft über den normalen Abgleich und steht nie im Code. Größe, Lampen, Eingang und Messungen kommen aus den Zelten.
- **Abgleich:** Raumklima und Luft von nebenan sind fest. Gesucht wird der Wärmeverlust der Raumwände (1,2 W je m² und K, angenommen), bei offener Tür auch ihr Austausch (aus der Feuchte, höchstens 400 m³/h).
- **Vorhang:** Die Schächte ziehen die Luft durch den Spalt am Boden herein, zurück strömt nichts. Die Feuchte wird dann nur verglichen und steht unter „Womit gerechnet wird“. Der Spalt ist mit 18 cm vorbelegt (angenommen).
- **Leere Zelte:** laufen auf Wunsch mit den Werten des ähnlichsten laufenden Zelts mit. Der Abgleich nutzt den leeren Zustand, denn so war es bei der Messung.
- **Trockenzelte:** stehen im Weg der Luft, ihre Wärme und Feuchte zählen nicht.
- **Umbau:** „Abluft geplant“ im Raumplan wird mit dem jetzigen Stand verglichen, je 220 Sekunden gerechnet ab dem erwarteten Mittelwert.

Gerechnet wird in Workern, nur solange die Ansicht offen ist. Der Abgleich dauert beim ersten Mal etwa eine halbe bis eine Minute und bleibt danach auf dem Gerät (`gwj.airFit`), bis sich Messung, Zelt oder Aufbau ändern.

## Geprüft
- Wärme und Wasser bleiben erhalten (Test in `checks/code-review.cjs`).
- Ventilatorstrahl gegen 6 · D / x: ab 2 m innerhalb von 20 %, bei 1,5 m 31 % zu langsam. Schräg zum Gitter fällt er 35 bis 42 % zu schnell ab.
- Warmluft über einer Wärmequelle gegen die Formel für runde Auftriebsstrahlen: innerhalb von 25 %.
- Nicht geprüft: Vergleich mit einem Windmesser im Zelt.

## Angenommen
Ohne Eintrag Ventilator mit 22 cm und 2,8 m/s (`FAN`), seine Plätze am Rand, Blattmenge und Luftwiderstand der Blätter, Verdunstung im Dunkeln 15 % vom Tag, Anordnung der Töpfe in gleichmäßigen Reihen.

## Quellen
- Feuchte in Cannabisblüten: https://pmc.ncbi.nlm.nih.gov/articles/PMC10294073/
- Grauschimmel: https://www.umass.edu/agriculture-food-environment/greenhouse-floriculture/fact-sheets/botrytis-blight-of-greenhouse-crops
- Luftbewegung im Gewächshaus: https://www.canr.msu.edu/uploads/resources/pdfs/boundary-layer.pdf
- FDS Technical Reference Guide: https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.1018e6.pdf
- Runder Freistrahl: https://stern.lab.uiowa.edu/sites/stern.lab.uiowa.edu/files/2025-11/Chapter-7-Free-Shear-Flows-Part-1-final.pdf
- Flexschlauch gestaucht: https://www.osti.gov/servlets/purl/836654
- Bögen im Flexschlauch: https://escholarship.org/content/qt62w5p82n/qt62w5p82n.pdf
- Widerstand von Aktivkohlefiltern: https://images.homedepot-static.com/catalog/pdfImages/14/14f24037-122c-4599-85ba-5ae07bd28189.pdf
- Reserve beim Filter: https://www.hanf-magazin.com/growing/grow-equipment/growbox-belueften-abluft-und-aktivkohlefilter-richtig-berechnen/
- Rohrventilatoren: https://ventilation-system.com/product/tt-pro-125, https://ventilation-system.com/de/modelpdf/tt-pro-160, https://ventilation-system.com/modelpdf/tt-pro-200, https://ventilation-system.com/modelpdf/vkm-160
- Luftmenge bei 100 Pa: https://www.legislation.gov.uk/eur/2014/1254/article/2
- Aufsteigende Warmluft: https://cushman.host.dartmouth.edu/books/EFM/chap10.pdf

## Messpunkte im Zelt

Im Messplan werden Temperatur und Feuchte gemeinsam mit der Messzeit, dem beobachteten Lichtzustand und drei Abständen in Zentimetern gespeichert. Gemessen wird ab linker Wand, ab Eingang und über dem Zeltboden. Bei einer Referenzmessung mit Lageangabe verwendet der Tages- oder Nachtabgleich die umliegenden freien Luftzellen. Einträge ohne Lage behalten den zentralen Referenzbereich. Ist am angegebenen Ort keine freie Luftzelle vorhanden, greift der Abgleich auf diesen Bereich zurück.

Kontrollmessungen gehen nicht in den Abgleich ein. Pro benanntem Kontrollpunkt wird der zeitlich nächste Eintrag derselben Lichtphase innerhalb von 90 Minuten zur Referenz verglichen. Die Anzeige nennt Messwert, berechneten Wert und Differenz für die eingependelte Simulation. Für den Vergleich müssen Lüfterstufen und Türstellung wie bei der Referenzmessung sein. Der Kronendurchmesser wird im Licht- und Luftmodell als kreisförmiger Querschnitt angenähert.

## Klima am Blatt

Die zusätzliche Karte in **Zeltklima** wertet die eingependelte Simulation
aus. In jeder Luftzelle mit Blattfläche wird die vorhandene Lampenwärme pro
modellierter Blattfläche gegen fühlbare Wärme und Verdunstung bilanziert.
Die Rechnung übernimmt die windabhängige Grenzschicht aus dem Botany-HTML und
löst die Bilanz per Bisektion. Blatt-VPD ist der Sättigungsdampfdruck bei
berechneter Blatttemperatur abzüglich des Dampfdrucks der Luft, auf null
begrenzt.

Die Spannweite kombiniert das 3. und 97. Perzentil der Blattzellen mit zwei
angenommenen Leitfähigkeiten der Spaltöffnungen (0,0025 und 0,010 m/s).
Das ist ein Modellvergleich, kein statistisches Konfidenzintervall.
Blattgröße, langwellige Strahlung und Kondensation sind in dieser Rechnung
nicht separat berücksichtigt. Die Zusatzwerte werden nicht in die
Wärme- und Feuchtebilanz des Zelts zurückgespeist.

Physikalischer Hintergrund: [Manzoni et al., Blattenergiebilanz](https://www.ars.usda.gov/ARSUserFiles/4472/Manzoni%20et%20al%20Ecol%20Modelling%202011.pdf).

Unter **Messplan → Messpunkt eintragen** oder direkt auf der Karte **Klima am
Blatt** kann zur Lufttemperatur und Luftfeuchte eine gemessene Blatttemperatur
gespeichert werden. Die App berechnet daraus das Blatt-VPD. Sie vergleicht es
bei gleichem Aufbau und in der passenden Lichtphase mit den Blattzellen
innerhalb von ±20 cm horizontal und ±10 cm vertikal um den Messpunkt.
Kontrollpunkte müssen weiterhin innerhalb von 90 Minuten zur Referenz liegen.
Liegt dort keine Blattzelle, bleibt die Pflanzenschätzung für diesen Ort offen.
Blattmessungen werden beim Klimaabgleich als Kontrolle gezeigt und ändern die
Kalibrierung der Luftwerte nicht.
