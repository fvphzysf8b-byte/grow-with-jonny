# Coco-Anbau

Stand 23.12.2026. Grundlage der fünf Artikel in `coco.js` (Mehr → Wissen → Coco-Anbau). Sie gelten für die Methode des Nutzers: von Hand gießen, immer mit Dünger, gepuffertes Coco, Leitungswasser mit EC 500 µS/cm, Phosphorsäure als pH-Minus, Peters oder Athena mit Core und Bittersalz, 11-L-Töpfe.

Grenzen für den Drain-EC, Spülmischung und Stärke kommen aus `mixing.js` und den Düngeplänen. Die Artikel nennen keine eigenen Werte dafür.

## Wann ein Topf dran ist

Ein 11-L-Topf ist dran, wenn er 2 bis 2,5 kg leichter ist als nach dem Abtropfen. In `COCO_DUE` steht das als 0,18 bis 0,23 kg je Liter Topf, im Artikel gerundet als etwa 200 g je Liter.

- Coco gibt etwa 23,6 % seines Volumens leicht ab, danach nur noch 2,3 % als Reserve (Universität Costa Rica, 2022). Bei 11 L sind das rund 2,6 L.
- In einem Versuch in Coco sank der Ertrag von Tomate und Paprika deutlich, wenn vor jedem Gießen 32 % des Wassers fehlten (7,88 auf 6,61 kg und 4,94 auf 4,10 kg je Pflanze). Bei 22 % war der Unterschied zu 11 % nicht gesichert. Auf 11 L umgerechnet fehlten bei diesen Stufen rund 0,9, 1,9 und 2,8 L.
- BudTrainer (Händler) nennt ein Viertel des Topfvolumens, bei 11 L also 2,75 kg. RX Green (Düngerhersteller) nennt für die Blüte 20 bis 30 % des gespeicherten Wassers, bei 11 L etwa 1,5 bis 2,5 kg.

Der Bereich von 2 bis 2,5 kg ist daraus abgeleitet und nicht in den Töpfen des Nutzers gemessen.

## Verbrauch und Abstand

CANNA nennt 4 bis 6 L je m² und Tag für ausgewachsene Pflanzen (`COCO_USE`). Der Artikel rechnet damit für jedes Coco-Zelt ab Blütewoche 3:

- Verlust je Topf = Zeltfläche × 4 bis 6 L × Tage ÷ Pflanzen
- zu mischende Menge = Verlust ÷ (1 − 0,175), weil 15 bis 20 % ablaufen sollen. Für einen Topf steht das als „fehlendes Gewicht mal 1,2“ im Artikel.
- „ja“: auch der hohe Verbrauch bleibt unter 0,23 kg je Liter Topf. „vielleicht“: nur der niedrige. „eher nicht“: auch der niedrige liegt darüber.
- hervorgehoben wird der längste Abstand, der nicht „eher nicht“ ist.

Beispiel: 120 × 240 cm mit zwölf 11-L-Töpfen, Grenze 2,5 kg.

| Abstand | Topf verliert | zu mischen | passt |
| --- | --- | --- | --- |
| 1 Tag | 1–1,4 kg | 14–21 L | ja |
| 2 Tage | 1,9–2,9 kg | 28–42 L | vielleicht |
| 3 Tage | 2,9–4,3 kg | 42–63 L | eher nicht |

„Zuletzt etwa alle N Tage gedüngt“ ist der mittlere Abstand der Düngetage aus den letzten 14 Tagen, ab drei Düngetagen. Fehlen Zelt- oder Topfgröße, bittet der Artikel darum, statt etwas anzunehmen. Alle Zahlen entstehen auf dem Gerät und werden nicht gespeichert.

Eingetragene Gießmengen (Dünge-Einträge der letzten 14 Tage, ohne Spülungen) stehen seit 2.10 als Mittel je Topf darunter. Verglichen wird mit derselben Rechnung für den mittleren Abstand: L je m² und Tag × Fläche × Tage ÷ 0,825. Bis 5 % außerhalb der Spanne gilt noch als passend, das ist eine eigene Annahme. Die Rechnung ist kein Sollwert, entscheidend bleibt der Ablauf.

Die Tabelle „Abstand je Phase“ rechnet genauso für etwa vier Töpfe je m². Im Wachstum gelten 1,9 bis 3,4 L je m² und Tag (PMC11190854, dort berechnet). Der Wert für Blütewoche 1 und 2 liegt dazwischen und ist geschätzt.

### Wie sicher ist das?

Nicht sehr. Deshalb verweist der Artikel immer auf die Waage.

- Für häufigeres Gießen sprechen CANNA, Athena, Cannapot, das Hanf-Magazin und Hydrobuilder (in der Blüte täglich oder öfter), Greenhouse Grower (etwa alle zwei Tage) und der Gemüseversuch.
- Dagegen spricht eine Masterarbeit der University of Guelph (Stemeroff): Alle drei Tage brauchte bis zu 45,7 % weniger Wasser als alle ein bis zwei Tage, bei kaum verändertem Ertrag und Cannabinoidprofil. Gelesen wurde nur die Zusammenfassung. Substrat und Topfgröße stehen dort nicht.
- Ein Versuch in Torf (bioRxiv 2025) fand bei dauerndem mittlerem und starkem Wassermangel in der Blüte weniger Blüten.
- Caplan und andere (HortScience 2019) ließen in Blütewoche 7 einmal elf Tage lang nicht gießen und maßen mehr Blüten und mehr THCA. Das wurde über das Wasserpotential der Pflanze gesteuert. Es steht nicht im Artikel, weil es sich ohne Messgerät nicht sicher nachmachen lässt.

Ein seltener Rhythmus erklärt einen hohen Drain-EC nicht allein. Zu wenig Ablauf oder eine stärkere Gabe wirken genauso.

### Kosten und Alternative

60 Tage Blüte, alle zwei statt alle drei Tage: 30 statt 20 Tanks. Mit 6,30 € für 20 Tanks (docs/duengervergleich.md, Peters + Core) sind das rund 3 € mehr. Der Düngervergleich rechnet weiter mit alle drei Tage, die Reihenfolge der Varianten ändert sich dadurch nicht.

Töpfe mit 15 bis 20 L für drei Tage Abstand: 3 × 4 bis 6 L je m² bei vier Töpfen je m² sind 3 bis 4,5 L je Topf, geteilt durch 0,23.

## Abweichungen zwischen den Quellen

- **EC der Gabe:** Plagron geht für Coco bis 2600, Athena bis 3000. Die Pläne in der App bleiben darunter. Im Versuch von Frontiers 2025 (gleiche Daten wie die Arbeit der Utah State University im Düngervergleich) brachte EC 4000 nicht mehr Blüten als EC 2000, und 15 mg/L Phosphor reichten. [PMC8320666](https://pmc.ncbi.nlm.nih.gov/articles/PMC8320666/) rät zu mindestens 30. Die Pläne liegen in der Blüte mit dem pH-Minus bei rund 45 bis 60 (Rechenweg in `duengervergleich.md`).
- **Drain-EC:** Die App warnt ab 500 über der Gabe und spült ab 1500. NC State nennt im Wachstum 2000 bis 3000 im Ablauf noch normal, die University of Florida ±1000 zur Gabe und Spülen ab 3000 bis 4000 darüber, bei anderen Kulturen. FloraFlex und Hydrobuilder sind strenger. Die App bleibt bei den Werten aus den Düngeplänen.
- **Ablauf:** 10 bis 20 % (University of Florida, Hanf-Magazin), 10 bis 25 % (Athena), 15 bis 30 % (Hydrobuilder), etwa 30 % mit Tropfbewässerung (Netafim). Die App bleibt bei 15 bis 20 %.
- **pH im Ablauf:** 5,8 bis 6,2 ist laut NC State ideal, 5,5 bis 6,5 noch in Ordnung. CANNA nennt 5,5 bis 6,2 im Auszug.

## Töpfe und Umtopfen

- Locker füllen, nicht verdichten, mit schwacher Lösung beginnen: FloraFlex (Händler). Zwei Topfgrößen reichen meist: Cannabis Business Times.
- Plagron Coco ist gepuffert, nicht gedüngt und braucht laut Growers House kein Einweichen. pH 6,1 bis 7,4 laut Growmart.
- Ein 50-L-Sack für vier 11-L-Töpfe ist gerechnet, mit etwas Rest.
- EC im kleinen Topf: Stufe „Bewurzelte Stecklinge“ der Pläne, 900 bis 1000 (Peters) und 1000 bis 1200 (Athena).
- „Rund um den Stiel 0,3 bis 0,5 L“, wenn nur der alte Ballen trocken ist: angelehnt an GrowWeedEasy, dort für Sämlinge in großen Töpfen mit Erde.
- Eazy Plug: Herstelleranleitung für Stecklinge. Für Samen nennt sie nichts.

## Blätter

Die Zuordnung folgt Llewellyn 2023 (Blüte, University of Guelph), Cockson 2019 (Wachstum) und den Fachartikeln der NC State University. Zwei Punkte, bei denen einfache Tabellen oft falsch liegen:

- Calciummangel beginnt im Wachstum an neuen Blättern, in der Blüte zuerst an den unteren großen Blättern.
- Braune Ränder kommen von Salz, Trockenheit oder Kaliummangel. Der Artikel lässt deshalb zuerst Drain-EC und Topfgewicht prüfen. Zwischen 60 und 340 mg/L Kalium gab es in einem Versuch keinen Unterschied im Ertrag, mit Peters sind es rund 80.

„5 bis 10 % stärker oder 10 % schwächer“ entspricht den Schritten, mit denen die App am Zelt arbeitet. Die Bilder `assets/leaves/*.svg` sind eigene Zeichnungen, für die Ränder dient `assets/pests/edges.svg`.

## Vor und nach der Ernte

| Versuch | Substrat | Ergebnis mit klarem Wasser |
| --- | --- | --- |
| HortScience 60(10), 2025 | Torf | eine Sorte etwa 6 % weniger Blüten je Woche, eine andere 10 % weniger nach zwei Wochen, THC gleich |
| Utah State University, 2023 | Hydrokultur | weniger Ertrag, Nährstoffe in der Blüte gleich, stickstofffreie Lösung bis 21 Tage ohne Verlust |
| RX Green, 2020 | Coco | 0, 7, 10 und 14 Tage ohne Unterschied, Tester eher für ungespült. Durchgeführt von einem Düngerhersteller |

Auch Stemeroff fand kaum weniger Nährstoffe in gespülten Blüten (nur Zusammenfassung gelesen).

Wiederverwenden: CANNA beschreibt es ausdrücklich, bei Erdbeeren blieb der Ertrag über drei Durchgänge gleich (PMC10811249). Die Empfehlung für frisches Coco ist eine Abwägung: rund 5 € je Topf gegen Arbeit und das Risiko, Schädlinge mitzunehmen.

## Weitere Quellen

Die übrigen Links stehen in den Artikeln unter „Quellen“. Nur hier verwendet:

- Coco-Physik: https://revistas.ucr.ac.cr/index.php/ragrocost/article/view/11691
- Gemüseversuch: https://revistas.ucr.ac.cr/index.php/ragromeso/article/view/3716
- Masterarbeit Stemeroff: https://atrium.lib.uoguelph.ca/items/7d550060-3f70-40c8-bb25-610f8af0741c
- Caplan 2019, Zusammenfassung: https://www.sciencegate.app/document/10.21273/hortsci13510-18
- Trockenstress in der Blüte: https://www.biorxiv.org/content/10.1101/2025.02.16.638548.full.pdf
- BudTrainer: https://www.budtrainer.com/blogs/learn/how-often-to-water-cannabis
- Cannapot: https://www.cannapot.com/shop/cannabis-seeds/canna-wiki/watering-cannabis-correctly-a-guide
- Hanf-Magazin: https://www.hanf-magazin.com/growing/methoden-marihuana-anbau/marihuana-auf-cocos/growing-auf-cocos-birgt-vorteile-fuer-den-indooranbau/
- Hydrobuilder: https://learn.hydrobuilder.com/growing-in-coco/
