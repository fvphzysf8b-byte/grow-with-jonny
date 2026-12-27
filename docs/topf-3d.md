# Simulation der Töpfe in 3D

Stand 26.12.2026. Reiter „Topf“ in der Rubrik „Simulation“ unter Mehr, das Licht steht in `licht-3d.md`. Dateien: `pot3d-model.js` (Rechenkern), `pot3d-data.js` (Daten der App, Vorhersage), `pot3d-scene.js` (3D-Bild), `pot3d-tent.js` (Plätze von Lampen, Töpfen und Eingang), `pot3d.js` und `pot3d.css` (Seite, Warnzeile).

Die Simulation soll zeigen, was im Topf passiert, und rechtzeitig vor Übersalzung warnen. Sie ist keine Messung. Fest sind nur die eingetragenen Werte, alles dazwischen ist gerechnet.

## Was aus den Einträgen kommt
| Angabe | Quelle | Wenn sie fehlt |
|---|---|---|
| Topfvolumen, Anzahl | Pflanzen, ggf. aus den Rechteckmaßen | Durchschnitt des Zelts, sonst fragt die Seite danach |
| Zeltfläche | Größe des Zelts | die Seite fragt danach |
| EC der Gabe, Leitungswasser | Dünge-Einträge | EC der Gabe davor |
| Gießmenge je Topf (seit 2.10) | „Gießmenge“ im Dünge-Eintrag, auch beim Spülen | bis der Topf voll ist und der übliche Ablauf dazukommt |
| Runoff EC | Dünge-Einträge | Start angenommen, Hinweis auf der Seite |
| Rhythmus | letzte sechs Düngetage | alle 2 Tage |
| Lampe | Lichtstand am Tag (`envWattOn`) | volle Leistung |
| Klima bei Licht und im Dunkeln | Messungen bis 3,5 Tage davor und danach | Zielbereich der Phase |
| Umluft | Ausrüstung | ohne Ventilator |

**Zelt einrichten:** Lampen, Pflanzenbereich und Eingang trägt der Nutzer in einem Plan von oben ein (`env.tentPlan`, cm ab Mitte Zeltboden, Eingang immer vorn). Ohne Eintrag hängt eine Lampe in der Mitte und mehrere nebeneinander, die Töpfe stehen im ganzen Zelt. Ist von mehreren nur eine an, hängt sie in der Mitte. Lampen, die aus sind, werden nicht gezeigt. Über „Töpfe und Pflanzen“ lassen sich einzelne Töpfe in der Draufsicht verschieben und als Rechteck mit Breite, Tiefe und Höhe darstellen. Feste Plätze liegen im Zeltplan, Maße und Beobachtungen an der Pflanze. Die ausgewählte Pflanze bleibt an ihrem Platz. Die Darstellung nutzt die eingetragene Höhe, dann die letzte Einzelmessung, den Zeltwert oder eine Schätzung aus der Phase. Das radiale Wasser- und Salzmodell wird bei Rechtecktöpfen auf die eingegebene Form abgebildet. Für die Rechnung zählt das erfasste Nennvolumen, ersatzweise eine Schätzung aus den Außenmaßen.

Die 3D-Ansicht folgt der aktuellen Zeltbelegung. Sichtbare Symptome können aus der letzten aktuellen Blattbeobachtung je Pflanze übernommen oder unter „Töpfe und Pflanzen“ eingestellt werden. Eine gesunde Nachkontrolle beendet die Darstellung des beobachteten Symptoms.

In der 3D-Ansicht steht eine gemeinsame Abtropfwanne unter den Töpfen. Ihre Größe wird aus Pflanzenbereich und Topfpositionen geschätzt. Die Vorschau zeigt den Ablauf des ausgewählten Topfes in diese Wanne.

Umtopfen beginnt neu. Spülgrenze und „etwas hoch“ kommen aus `mixing.js` und dem Düngeplan.

## Rechenweg
- **Wasser:** Richards-Gleichung im runden Topf, 8 × 14 Ringe, Verfahren nach Celia 1990. Messwerte für Coco (Wasserhaltung und Durchlässigkeit): https://www.mdpi.com/2073-4441/10/6/722
- **Salz:** wandert mit dem Wasser und verteilt sich. Düngersalz und Salz aus dem Leitungswasser zählen getrennt. Das grobe Gitter verschmiert schon um eine halbe Zelle, das wird abgezogen.
- **Wurzeln:** trinken dort mehr, wo es feucht und wenig salzig ist. Die Form wächst zu freien Stellen im Coco hin (Runions 2007). Sie ist erfunden und bei jedem Topf gleich.
- **Verbrauch:** aus Lampe, VPD, Umluft und Größe der Pflanzen.
- **Abgleich:** Bei jedem Runoff EC rückt das Salz im Topf zum gemessenen Wert. Ablauf und Salzaufnahme werden so gewählt, dass die Rechnung am besten zu den letzten drei Wochen passt.
- **Pflanzen getrennt:** Jede Pflanze rechnet mit ihren eigenen Einträgen, denn oft werden nur einige gespült. Für die Warnzeile zählt die mit dem höchsten letzten Drain-EC.
- **Spülgrenze:** Alle Wege werden an der Grenze der bisherigen Gabe gemessen, sonst sähe eine schwächere Mischung schlechter aus.
- **Vorhersage:** Steigen oder fallen die Messungen der letzten 14 Tage (mindestens drei), geht das zunächst so weiter, auch wenn die Rechnung allein flacher verliefe.
- **Spanne:** einmal mit 40 % weniger und einmal mit 40 % mehr Salzaufnahme, dazu die bisherige Abweichung von den Messungen.

## Eigene Annahmen
Nicht an echten Töpfen geprüft: Salzaufnahme, Aufnahme von Leitungswassersalz, Verdunstung über die Oberfläche, Salztoleranz, Blattfläche je Woche, Wirkung des Ventilators. 

Vom Nutzer angegeben (26.12.2026): Plastiktöpfe mit 11 L, etwa 3 L je Topf und Gabe, etwa 15 % laufen ab. Durch die Wand verdunstet deshalb nichts. Der Verbrauch in der Blüte wird so angepasst, dass er zu dieser Menge und dem Düngerhythmus passt (`thirst`, Faktor 0,4 bis 1,3). Andere Topfgrößen bekommen die Menge im Verhältnis. Sind Gießmengen eingetragen, gilt statt der 3 L das Mittel der letzten sechs. Kommende Gaben bleiben gerechnet.

Gegen einen veröffentlichten Topfversuch mit einer anderen Pflanze und anderem Substrat lag eine frühere Fassung ohne Abgleich 10 bis 37 % zu hoch (https://www.frontiersin.org/journals/horticulture/articles/10.3389/fhort.2026.1728576/full). Deshalb zählen die eigenen Messungen immer mehr als die Rechnung.

**Stand der Anpassung: vorläufig.** Laut Nutzer war nur ein Teil der Werte gemessen: der hohe Drain-EC vor der Spülung. Der Drain-EC danach und die Gießmengen waren geschätzt. Nach einer Spülung lag die Rechnung deutlich über dem eingetragenen Drain-EC. Bis eine saubere Messung mit Litern hinein und heraus vorliegt, bleibt alles eine grobe Schätzung und wird nicht weiter angepasst.

## Prüfen
- Topf nach dem Düngen und vor der nächsten Gabe wiegen: Der Unterschied ist das getrunkene und verdunstete Wasser (1 kg = 1 L).
- Runoff EC messen und eintragen. „Womit gerechnet wird“ zeigt gemessen und berechnet nebeneinander.

## Risiko für Nährstoff-Sperren
Stufen nach dem EC im Wurzelraum: unter 3.000 µS niedrig, bis 6.000 mittel, darüber hoch. Die Grenzen sind eine eigene Festlegung. Angelehnt an:
- Cannabis in Hydrokultur wuchs ab EC 3 schlechter: https://ishs.org/ishs-article/1377_97/
- EC 4 kostete dagegen keinen Ertrag: https://www.frontiersin.org/journals/plant-science/articles/10.3389/fpls.2025.1433985/full
- Calciummangel durch hohen EC ist bei Tomaten belegt, auch in Coco: https://www.frontiersin.org/articles/10.3389/fpls.2017.01327/full

Welcher Nährstoff fehlt, verrät der EC nicht. Beim pH zählt nur der gemessene Drain-pH, mit den Grenzen aus `leaves.js`.
