# Mangelerkennung: Quellen, Gewichte, Annahmen

Stand 25.12.2026. Code: `leaves.js`, Zeichen und Bilder: `LEAF_SIGNS` in `coco.js`, Grenzen für den Drain-EC: `mixing.js`.

Die Prüfung ist eine geführte Checkliste. Sie erkennt nichts auf Fotos und stellt keine Diagnose. Sie ordnet Ursachen nach Punkten, die unten stehen. **Die Punkte sind eigene Annahmen**, abgeleitet aus den Quellen, und nicht an Pflanzen geprüft.

## Rechenweg

Punkte = Zeichen (3 typisch, 1 bis 2 möglich, 4 bei Schädlingen und Mehltau) + Ort (−3 bis +2) + Hinweise aus dem Tagebuch und den Zusatzfragen (−5 bis +6). Ursachen ohne passendes Zeichen oder unter 2 Punkten entfallen, höchstens drei bleiben. „Das passt am besten“ steht nur ab 5 Punkten und 2 Punkten Vorsprung, sonst „Mehrere Ursachen möglich“.

## Zeichen

| Zeichen | Ursache | Quelle |
|---|---|---|
| Untere Blätter ganz gelb | Stickstoff, ab Blütewoche 6 auch normales Abreifen | Guelph, NC State |
| Ränder unten braun | Salz, seltener Kalium | NC State (Blattrand, hoher EC) |
| Gelb zwischen grünen Adern, unten | Magnesium | Guelph, NC State |
| Junge Blätter gelb, Adern grün | Eisen oder Mangan | NC State |
| Flecken mit gelbem Rand | Calcium: Blüte zuerst untere große Blätter (Guelph), Wachstum neue Blätter (NC State) | beide |
| Obere Blätter gleichmäßig gelb | Schwefel | Guelph (oben zuerst). NC State sah es im Wachstum eher in der Mitte |
| Dunkle, nasse Flecken unten | Phosphor | Guelph, NC State. Violette Stiele allein sagen nichts (OMAFRA) |
| Dunkelgrün, Spitzen nach unten | Stickstoffüberschuss | GrowWeedEasy, Ratgeber und keine Studie |
| Oben ausgebleicht | zu viel Licht | Fluence, Hersteller von Lampen |
| Hochgerollte Ränder | Hitze, trockene Luft, Wassermangel | Cornell, Vergleich von Schädlingen und Umweltschäden |
| Klein und verdreht | Calcium, Bor oder Weichhautmilben | NC State |

- Guelph, Mangelversuch in der Blüte: https://pmc.ncbi.nlm.nih.gov/articles/PMC9920212
- NC State, Mangelversuch im Wachstum (Hanf): https://www.mdpi.com/2076-3417/9/20/4432
- OMAFRA, Bestimmungshilfe für Hanf: https://www.ontario.ca/files/2023-12/omafra-nutrient-deficiency-id-guide-for-hemp-en-2023-12-15_0.pdf
- NC State, Nährstoffsperre und pH: https://www.cannabisbusinesstimes.com/nutrition-plant-health/cannabis-plant-nutrition/article/15690403/3-tips-to-avoid-nutrient-lockout
- NC State, hoher EC: https://www.cannabisbusinesstimes.com/nutrition-plant-health/cannabis-plant-nutrition/article/15691348/how-to-diagnose-and-correct-high-electrical-conductivity-ec
- Fluence, Ausbleichen: https://www.cannabisbusinesstimes.com/lighting/growing-with-leds-sponsored-by-fluence/news/15693045/unpacking-photobleaching-with-dr-david-hawley
- Cornell, Schädling oder Umwelt: https://hemp.cals.cornell.edu/resources/reports-factsheets/2024-factsheets/abiotic-vs-biotic-issues-in-hemp-fields/
- GrowWeedEasy, Stickstoffüberschuss: https://www.growweedeasy.com/cannabis-plant-problems/nitrogen-toxicity

## Grenzen

- **Drain-pH 5,5 bis 6,5** (`LEAF_PH`): Unter 5,5 und über 6,5 nennt NC State Probleme mit der Aufnahme.
- **Drain-EC**: `DRAIN_RAISED` und die Spülgrenze des Plans, dieselben Werte wie überall in der App.
- **Hitze**: 2 °C über dem Zielbereich der Phase bei Licht (Annahme).
- **Lampen heller**: ab 10 % mehr Leistung in den letzten 14 Tagen (Annahme).
- **Blütewoche 6 und 7**: In Guelph wurden auch gut versorgte Pflanzen ab Woche 6 unten gelb. Ab Woche 7 erhöht die App nichts mehr, wie in den Düngeplänen.
- **Nachkontrolle nach 7 Tagen, Ablauf nach 21 Tagen**: Annahme, Letzteres wie bei Schädlingen.
- **Stärke um 5 bis 10 % ändern**: dieselben Schritte wie im Artikel „Blätter lesen“.

## Calcium und Bittersalz

Peters Grow Mix, Blossom Booster und Plant Starter enthalten kein Calcium (siehe `docs/duengervergleich.md`). Steht in jeder der letzten bis zu drei Gaben ein Peters-Produkt, aber kein Core, Kalksalpeter oder CalMag, nennt die App das. Leitungswasser bringt etwas Calcium mit, deshalb ist das ein Hinweis und kein Beweis. Bei anderen Düngern behauptet die App nichts.

## Was die Prüfung nicht kann

- Mehrere Ursachen gleichzeitig trennen. Salz im Topf kann zum Beispiel Magnesium verdrängen.
- Mängel ohne sichtbare Zeichen finden. In Guelph war Eisen kaum zu sehen, Mangan gar nicht.
- Schädlinge ausschließen. Bei Punkten, Flecken und verdrehten Trieben fragt sie deshalb nach der Blattunterseite.
- Sicherheit gibt nur eine Laboranalyse von Blättern.
