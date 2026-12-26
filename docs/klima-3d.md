# Klima im Zelt in 3D

Stand 26.12.2026. Ansicht „Klima“ in der Rubrik „Simulation“. Dateien: `tent3d-air-model.js` (Rechenkern), `tent3d-air-tent.js` (vom Zelt zum Rechenkern, Abgleich), `tent3d-air-worker.js` (rechnet neben der Seite), `tent3d-air-scene.js` (3D-Bild), `tent3d-air.js` und `tent3d-air.css` (Daten der App, Bedienung, Text). Der ganze Raum: `room3d-model.js` (Raum als Eingabe, Abgleich), `room3d.js` (Seite, „Raum einrichten“).

Die Simulation zeigt, wo die Luft steht, wo es warm oder feucht wird und was ein Ventilator oder mehr Abluft ändert. Sie ist keine Messung.

## Was aus den Einträgen kommt
| Angabe | Quelle | Wenn sie fehlt |
|---|---|---|
| Größe | Zelt | die Seite fragt danach |
| Lampen, Plätze, Eingang, Pflanzenbereich | Lichtstand am Tag der Messung und jetzt, `env.tentPlan` | übliche Plätze, volle Leistung |
| Pflanzenhöhe, Lampenabstand | „Zelt einrichten“ | nach Phase geschätzt, 34 cm |
| Klima bei Licht | letzte Messung der letzten 14 Tage | die Seite fragt danach |
| Klima im Dunkeln | wie oben | einströmende Luft 0,5 °C kühler als am Tag |
| Luft im Raum | Raumklima, höchstens 3 Tage neben der Messung im Zelt | 20 °C (mindestens 3 °C kühler als das Zelt) und 55 %, als angenommen gekennzeichnet |
| Zuluft, Abluft, Ventilatoren | „Lüftung einrichten“ (`env.tentPlan.air`) | Zuluft unten rechts, Abluft oben links, so viele Ventilatoren wie in der Ausrüstung (höchstens zwei), als angenommen gekennzeichnet |
| Abluft: Luftmenge laut Gerät, Stufe, Höhe | „Lüftung einrichten“ | Luftmenge nur aus der Messung gesucht, höchstens 800 m³/h, 18 cm unter der Decke |
| Ventilator: Durchmesser, Luftmenge, Stufe, Richtung, genauer Platz | „Lüftung einrichten“ | 22 cm, 2,8 m/s, volle Stufe, bläst über die Pflanzen |
| Zuluft: Höhe und Größe der Öffnung | „Lüftung einrichten“ | 14 cm über dem Boden, 40 × 26 cm |
| Töpfe | Pflanzen | 11 L |

Der Eingang ist zu und lässt keine Luft herein. Fehlt die Lüftung am Zelt, gilt zuerst, was im Raumplan zu diesem Zelt steht (`air`).

## Rechenweg
- **Luft:** Strömung mit Auftrieb auf einem festen Gitter aus Würfeln von etwa 10 cm, sehr große Zelte gröber. Transport zweiter Ordnung (van Leer), Druckausgleich in jedem Schritt.
- **Wirbel:** Smagorinsky-Modell wie in FDS. Wärme und Feuchte mischen sich doppelt so stark wie der Schwung.
- **Pflanzen:** bremsen die Luft, geben Wasser ab und nehmen dafür Wärme auf.
- **Lampe:** halbe Leistung als warme Luft an der Lampe, der Rest als Licht auf Blättern und Boden. Zeltwand 3 W je m² und K.
- **Abgleich:** Messung im Zelt und im Raum sind fest. Gesucht werden Luftmenge der Abluft und Verdunstung, im Dunkeln die einströmende Luft. Trifft die Rechnung die Messung nicht, sagt es die Seite.
- **Abluft vom Gerät:** Luftmenge mal Stufe ist nur die Obergrenze, weil Filter und Schlauch etwas wegnehmen. Die tatsächliche Menge kommt weiter aus der Messung. Beim Ausprobieren ändert sie sich im Verhältnis der Stufen (angenommen).
- **Ventilator:** Luftmenge ÷ Fläche ergibt die Geschwindigkeit, mal Stufe. Mehr als 12 m/s gilt als Tippfehler.
- **Was hilft:** Jede Möglichkeit startet mit derselben Luft. Bewertet werden stehende Luft an den Blättern, Feuchte in Blüten und Temperatur. Einen Rat gibt es nur, wenn etwas nicht passt und die Änderung deutlich besser ist.
- **Schimmelrisiko:** In Blüten wurden im Mittel 75 % bei 55 % im Raum gemessen, also etwa 20 Punkte mehr. Ab 85 % kann Grauschimmel keimen. Wie stark Wind den Aufschlag senkt, ist angenommen.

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
- Aufsteigende Warmluft: https://cushman.host.dartmouth.edu/books/EFM/chap10.pdf
