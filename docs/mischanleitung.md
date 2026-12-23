# Mischanleitung, Drain-EC und Spülen

Stand 23.12.2026. Grundlage von `mixing.js` und des Artikels „Nährlösung mischen“. Mengen je 40 L Leitungswasser (EC 500 µS/cm) in Coco.

## Reihenfolge

Wasser, größter Teil des pH-Minus bis etwa pH 6, Grunddünger, Bittersalz, Calciumdünger zuletzt, auffüllen, EC messen, Zusätze, pH fein einstellen.

- Säure vor den Nährsalzen empfiehlt ICL, der Hersteller von Peters. Einen chemischen Grund nennt ICL dafür nicht. Dass Calcium und Phosphor über pH 7 ausfallen können, steht in „Nutrient Solutions for Hydroponic Systems“.
- Calcium nicht gemeinsam mit Sulfat oder Phosphat als Konzentrat lösen: ICL (Gips in der Stammlösung) und University of Missouri.
- „Calcium zuletzt“ folgt daraus, dass alles andere dann schon im vollen Tank verdünnt ist. Zwingend ist nur, dass es getrennt gelöst wird.
- Nicht verwendet: die Liste der Universität Wageningen (edepot.wur.nl/403801). Sie beschreibt die Reihenfolge beim Berechnen, nicht beim Mischen.

Die Schritte und Gramm der Anleitung kommen aus dem Düngeplan (`plan.steps`, `stages[].amounts`, Stärke des Zelts). Pläne ohne eigene Schritte bekommen die Standardreihenfolge.

## Grenzen für den Drain-EC

Unterschied zwischen Drain-EC und EC der letzten normalen Gabe, dieselben Werte wie in den Regeln beider Pläne:

| Unterschied | Bedeutung |
| --- | --- |
| unter 500 | passt |
| 500 bis 1500 | mehr ablaufen lassen, 10 % schwächer mischen |
| über 1500 | spülen |

Das sind Richtwerte, keine festen Grenzen aus einer Studie. Gemessen wird nach dem PourThru-Verfahren der NC State University: etwa 50 ml je Topf, mehrere Töpfe.

Fehlt der gemessene EC einer Gabe, nimmt die App das Ziel der Planstufe, nach der gemischt wurde, und schreibt „laut Plan“ dazu.

Die App vergleicht nur Einträge der letzten 14 Tage. Umtopfen setzt den Vergleich zurück, bei einem Umzug folgt der Wert der Pflanze.

## Spülmischung

4 g Bittersalz und 12 g Athena Core auf 40 L ergeben etwa EC 900. Der Wert ist gerechnet (Core etwa 1,1 mS/cm je g/L, geschätzt).

### Menge

Geschätzt mit einem einfachen Mischmodell:

- Wasser im gegossenen Topf etwa 0,65 × Topfvolumen, vor dem Gießen fehlen etwa 0,25 × Topfvolumen.
- 11-L-Topf, Drain-EC von 4400 auf 2700 mit einer Spülmischung von EC 900: rund 7,5 L je Topf, wenn die Pflanze Salz und Wasser gleich schnell aufnimmt, sonst rund 8 L. Das sind etwa 0,7 L je Liter Topf.
- Die App zeigt 0,65 bis 1 L je Liter Topf, weil Wasser im Topf ungleichmäßig läuft.

Zum vollständigen Durchspülen nennen das Hanf-Magazin 1 bis 2 L je Liter Medium und die University of California das doppelte Topfvolumen. Hier geht es nur darum, wieder unter die Grenze zu kommen. Entscheidend ist der gemessene Drain-EC, nicht die Menge.

CANNA empfiehlt, Coco mit angesäuertem Wasser zu spülen. Die App behauptet deshalb nicht, dass klares Wasser schadet. Die Spülmischung ist gewählt, weil sie Calcium und Magnesium im Substrat hält.

## EC in kleinen Schritten erhöhen

Nach einer Umstellung liegt der Ziel-EC des Plans oft deutlich über dem, was die Pflanzen bisher bekommen haben. Beispiel Anzuchtzelt: bisher EC 900, „Normale Vegetation“ bei 100 % etwa EC 1375.

- Erste Gaben mit dem Plan: etwa 100 µS/cm über der letzten Gabe, höchstens 85 %. Das sind im Beispiel 55 % (etwa EC 980), bei „Frühe Vegetation“ 70 % (etwa EC 970).
- Nach zwei Gaben mit dieser Stärke: höchstens 150 µS/cm mehr, im Beispiel 70 %, dann 85 %.
- Hinweis erst ab einem Sprung von mehr als 150 µS/cm. Die Schritte des Plans selbst lösen bei gleicher Stärke keinen Hinweis aus.
- Fehlt der gemessene EC einer Gabe, zählt das Ziel, nach dem sie gemischt wurde.

Dass der EC schrittweise steigen soll, schreiben Sensi Seeds und Zamnesia. Beide sind Händler, keine Studien. Die Schrittweite von 100 bis 150 µS/cm ist eine vorsichtige Annahme.

## Quellen

- [ICL: Mischen von Nährsalzen, Teil 2](https://multisite-assets.icl-growingsolutions.com/wp-content/uploads/sites/26/2024/05/06063602/Mischen-Nahrsalze-Part-2_neu.pdf) und [Teil 1](https://assets.test.icl-growingsolutions.com/wp-content/uploads/sites/26/2024/05/10113208/Mischen-Nahrsalze-Part-1-2.pdf)
- [University of Missouri](https://extension.missouri.edu/publications/g6984), [Penn State](https://extension.psu.edu/hydroponics-systems-nutrient-solution-programs-and-recipes), [Ohio State](https://ohioline.osu.edu/factsheet/HYG-1437)
- [Nutrient Solutions for Hydroponic Systems](https://core.ac.uk/download/322412202.pdf)
- [Oklahoma State](https://extension.okstate.edu/fact-sheets/electrical-conductivity-and-ph-guide-for-hydroponics) (pH nach dem EC prüfen)
- [NC State: PourThru](https://ncagr.gov/ncsu-pour-through-extraction-procedure/download), [Michigan State](https://www.canr.msu.edu/uploads/resources/pdfs/measuring_ph_and_ec_of_crops_grown_in_large_containers.pdf)
- [CANNA: Coco messen](https://www.canna-uk.com/articles/measuring-coco-extraction-method)
- [Sensi Seeds: EC](https://sensiseeds.com/en/blog/electrical-conductivity-ec-in-cannabis-cultivation), [Zamnesia: EC und PPM](https://www.zamnesia.com/us/grow-weed/346-cannabis-ec-pmm-explained)
- [Hanf-Magazin](https://www.hanf-magazin.com/growing/indoor-growing/warum-steigt-der-ec-wert-im-drainwasser/), [University of California](https://cagardenweb.ucanr.edu/Houseplants/Soluble_Salts/)
