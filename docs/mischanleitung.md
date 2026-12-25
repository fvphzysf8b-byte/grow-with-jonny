# Mischanleitung, Drain-EC und Spülen

Stand 23.12.2026. Grundlage von `mixing.js` und des Artikels „Nährlösung mischen“. Mengen je 40 L Leitungswasser (EC 500 µS/cm) in Coco.

## Reihenfolge

Wasser, größter Teil des pH-Minus bis etwa pH 6, Grunddünger, Bittersalz, Calciumdünger zuletzt, auffüllen, EC messen, Zusätze, pH fein einstellen.

- Säure vor den Nährsalzen empfiehlt ICL, der Hersteller von Peters. Einen chemischen Grund nennt ICL dafür nicht. Dass Calcium und Phosphor über pH 7 ausfallen können, steht in „Nutrient Solutions for Hydroponic Systems“.
- Calcium nicht gemeinsam mit Sulfat oder Phosphat als Konzentrat lösen: ICL (Gips in der Stammlösung) und University of Missouri.
- „Calcium zuletzt“ folgt daraus, dass alles andere dann schon im vollen Tank verdünnt ist. Zwingend ist nur, dass es getrennt gelöst wird.
- Nicht verwendet: die Liste der Universität Wageningen (edepot.wur.nl/403801). Sie beschreibt die Reihenfolge beim Berechnen, nicht beim Mischen.

Die Schritte und Gramm der Anleitung kommen aus dem Düngeplan (`plan.steps`, `stages[].amounts`, Stärke des Zelts). Pläne ohne eigene Schritte bekommen die Standardreihenfolge.

## Ausgangs-EC und Düngermenge

Stand 25.12.2026. Die Mengen im Plan gelten für seinen Ausgangs-EC (500 µS/cm). Der Ziel-EC ist der Gesamtwert aus Wasser und Dünger. Weicht das Wasser ab, bleibt der Ziel-EC und die Düngermenge gleicht den Unterschied aus:

`Menge = Menge laut Plan × (Ziel-EC − Ausgangs-EC) ÷ (Ziel-EC − Ausgangs-EC im Plan)`

Beispiel „Normale Vegetation“, Ziel-EC im Mittel 1375: Mit Wasser von 600 statt 500 sind es 775 ÷ 875, also 11 % weniger Dünger. Die Stärke in Prozent wird vorher eingerechnet, der Ziel-EC bei 70 % bleibt damit derselbe wie bisher.

- Dass sich Wasser und Dünger im gemessenen EC addieren, beschreibt die [Michigan State University](https://www.canr.msu.edu/news/ensuring-proper-fertilizer-concentration-in-greenhouse-growing). Dort bleibt allerdings die Düngermenge fest und der Ziel-EC steigt mit dem Wasser. Der feste Ziel-EC ist hier gewählt, weil die Pläne Gesamtwerte nennen und in den Töpfen kein Salz aufgebaut werden soll.
- Alle Produkte des Plans werden gleich stark angepasst, ihr Verhältnis bleibt. Was im Wasser gelöst ist (Calcium, Magnesium, Natrium), sagt der EC nicht. Ab 25 % Abweichung rät die App deshalb, das Wasser auf den Wert des Plans zu mischen. Die Grenze ist eine eigene Annahme.
- Werte unter 3 gelten als Eingabe in mS/cm und werden nicht verrechnet.
- Spülmischung: seit 1.8 dieselbe Umrechnung. Bei EC 900 und Wasser mit 600 statt 500 sind es 300 ÷ 400, also 3 g Bittersalz und 9 g Core statt 4 und 12. Hat das Wasser schon so viel EC wie die Mischung, nennt die App keine Mengen und rät zu weicherem Wasser. Dass der EC der Mischung gleich bleiben soll, ist eine eigene Festlegung: Je niedriger er ist, desto weniger Spülmischung braucht es.

## pH-Minus

Stand 25.12.2026. Die App rechnet die zuletzt gemessene Menge auf die Liter um und nennt davon erst 80 %. Aus dem Ausgangs-pH rechnet sie nicht. Der Grund, gerechnet mit dem Karbonat-Gleichgewicht (pKs 6,35) für 8 °dH Karbonathärte (2,9 mmol/L):

| Ausgangs-pH | Säure bis pH 6,0 | Säure bis pH 5,8 |
| --- | --- | --- |
| 7,0 | 1,78 mmol/L | 2,09 mmol/L |
| 7,5 | 1,91 mmol/L | 2,18 mmol/L |
| 8,0 | 1,95 mmol/L | 2,21 mmol/L |

- Zwischen Ausgangs-pH 7,0 und 8,0 ändert sich der Bedarf nur um etwa 10 %. Die Karbonathärte wirkt dagegen direkt: doppelte Härte, doppelte Säure.
- Die letzten 0,2 von pH 6,0 auf 5,8 kosten noch einmal rund 14 %.
- Mit Phosphorsäure entspricht das für 40 L bis pH 6,0 rechnerisch etwa 20 ml bei 30 %, 8 bis 9 ml bei 59 % und 5 ml bei 81 %. Nur zum Prüfen gemessener Werte, die App zeigt das nicht an. Dünger verändert den pH zusätzlich.
- Gemessen am 25.12.2026: 10 ml auf 40 L senken pH 7,4 auf 6,0. Bei Phosphorsäure mit 15 % (Angabe aus der Erinnerung, Etikett fehlt) entspricht das einer Karbonathärte von knapp 2 °dH statt 8. Die App rechnet mit der gemessenen Menge, deshalb ändert das nichts an ihrem Vorschlag.
- 80 % zuerst, die Hälfte bei verändertem Wasser und die Grenzen dafür (EC ab 100 µS/cm, pH ab 0,5) sind eigene, vorsichtige Annahmen.
- Der Wert gilt nur für dasselbe Produkt, weil die Konzentration je nach Flasche stark abweicht.

## Grenzen für den Drain-EC

Unterschied zwischen Drain-EC und EC der letzten normalen Gabe, dieselben Werte wie in den Regeln beider Pläne:

| Unterschied | Bedeutung |
| --- | --- |
| unter 500 | passt |
| 500 bis 1500 | mehr ablaufen lassen, 10 % schwächer mischen |
| über 1500 | spülen |

Die Grenze zum Spülen lässt sich je Düngeplan ändern (`plan.flush.over`). Das sind Richtwerte, keine festen Grenzen aus einer Studie. Gemessen wird nach dem PourThru-Verfahren der NC State University: etwa 50 ml je Topf, mehrere Töpfe.

Fehlt der gemessene EC einer Gabe, nimmt die App das Ziel der Planstufe, nach der gemischt wurde, und schreibt „laut Plan“ dazu.

Die App vergleicht nur Einträge der letzten 14 Tage. Umtopfen setzt den Vergleich zurück, bei einem Umzug folgt der Wert der Pflanze.

Beim Eintragen bewertet die App einen getippten Runoff EC sofort. Werte unter der Hälfte der Gabe gelten dabei als noch nicht fertig getippt.

### Vergleich mit Athena

Athena nennt in der Anleitung zum Gießen von Hand Zielwerte für den Drain. Die Gaben dort sind stärker (EC 3000) als im Athena-Plan der App (Ziel-EC 1350 bis 1900). Umgerechnet auf das Verhältnis zur Gabe:

| Stufe im Athena-Plan | Drain-Ziel von Athena, umgerechnet | Spülen in der App ab |
| --- | --- | --- |
| Frühe Vegetation | 1800–2250 | 2850 |
| Normale Vegetation | 2070–2590 | 3050 |
| Blüte Woche 1–2 | 3400–3960 | 3200 |
| Blüte Woche 3–6 | 3170–3800 | 3400 |
| Späte Blüte | 2200–2890 | 3150 |

In der Vegetation und in der späten Blüte liegt die Grenze etwas über diesen Zielen, in den Blütewochen 3–6 mittendrin. In den Blütewochen 1–2 ist sie strenger. Das passt, weil die App mit schwächeren Gaben arbeitet und kein Salz im Topf aufbauen will. Für beide Pläne gilt deshalb zunächst dieselbe Grenze.

## Spülmischung je Düngeplan

Gespült wird mit einem schwachen Dünger, der Calcium und Magnesium enthält. Die Mischung leitet die App aus den Produkten des Plans ab (`flushMix`):

| Im Plan enthalten | Menge zum Spülen | Beitrag zum EC (gerechnet) |
| --- | --- | --- |
| Bittersalz | 0,1 g je L | 750 µS/cm je g/L |
| Athena Core | 0,3 g je L | 1100 µS/cm je g/L, geschätzt |
| Kalksalpeter | 0,275 g je L | 1200 µS/cm je g/L |

- Peters- und Athena-Plan: beide enthalten Core und Bittersalz. Daraus werden auf 40 L in beiden Fällen 4 g Bittersalz und 12 g Core, EC etwa 900. Die Mischung unterscheidet sich nicht, weil beide Pläne ihr Calcium aus Core bekommen.
- Mit Kalksalpeter statt Core: 4 g Bittersalz und 11 g Kalksalpeter, ebenfalls EC etwa 900.
- Plan ohne Calciumprodukt, zum Beispiel ein Zwei-Komponenten-Dünger: der ganze Dünger der Stufe, verdünnt auf etwa 400 µS/cm über dem Leitungswasser. Am Zelt zählt die Stufe des Zelts, auf der Planseite die schwächste Stufe.
- Zelt ohne Plan: 4 g Bittersalz und 12 g Core auf 40 L.
- Eigene Werte im Plan (`plan.flush`: `amounts` in g je Tank, `ec`, `over`) gehen dem Vorschlag vor. Leere Felder behalten ihn, 0 lässt ein Produkt weg. Kennt die App den EC-Beitrag eines Produkts nicht, zeigt sie keinen Ziel-EC statt eines erfundenen.

Eine Spülmischung für zwischendurch war bei ICL (Peters) und Athena nicht zu finden. Die Mengen sind eigene Rechnung.

Schwachen Dünger statt klarem Wasser empfehlen FloraFlex und Hydrobuilder, beides Händler. Fachtexte zum Gartenbau (e-GRO, Cannabis Business Times) raten zuerst zu schwächeren Gaben und bei sehr hohem EC zu zweimal klarem Wasser. CANNA empfiehlt, Coco mit angesäuertem Wasser zu spülen. Die App behauptet deshalb nicht, dass klares Wasser schadet. Die Spülmischung ist gewählt, weil sie Calcium und Magnesium im Substrat hält.

### Menge

Geschätzt mit einem einfachen Mischmodell:

- Wasser im gegossenen Topf etwa 0,65 × Topfvolumen, vor dem Gießen fehlen etwa 0,25 × Topfvolumen.
- 11-L-Topf, Drain-EC von 4400 auf 2700 mit einer Spülmischung von EC 900: rund 7,5 L je Topf, wenn die Pflanze Salz und Wasser gleich schnell aufnimmt, sonst rund 8 L. Das sind etwa 0,7 L je Liter Topf.
- Die App zeigt 0,65 bis 1 L je Liter Topf, weil Wasser im Topf ungleichmäßig läuft.

Zum vollständigen Durchspülen nennen das Hanf-Magazin 1 bis 2 L je Liter Medium und die University of California das doppelte Topfvolumen. Hier geht es nur darum, wieder unter die Grenze zu kommen. Entscheidend ist der gemessene Drain-EC, nicht die Menge.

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
- [CANNA: Coco messen](https://www.canna-uk.com/articles/measuring-coco-extraction-method), [CANNA: Coco verwenden](https://www.canna-uk.com/using_canna_coco)
- [Athena: Gießen von Hand](https://cdn.shopify.com/s/files/1/0910/5912/6550/files/Athena_Pro_And_Blended_Hand_Watering_SOP.pdf?v=1740548816), [Athena: EC](https://www.athenaag.com/blog/understanding-ec-electrical-conductivity-in-cannabis)
- [FloraFlex: Salz in Coco](https://floraflex.com/blogs/floraflex-media/salt-buildup-coco-rockwool-dryback-fix), [Hydrobuilder: Coco](https://learn.hydrobuilder.com/growing-in-coco/)
- [e-GRO](https://www.e-gro.org/pdf/2018_702.pdf), [Cannabis Business Times: EC](https://www.cannabisbusinesstimes.com/article/optimizing-electrcal-conductivity-ec/)
- [Sensi Seeds: EC](https://sensiseeds.com/en/blog/electrical-conductivity-ec-in-cannabis-cultivation), [Zamnesia: EC und PPM](https://www.zamnesia.com/us/grow-weed/346-cannabis-ec-pmm-explained)
- [Hanf-Magazin](https://www.hanf-magazin.com/growing/indoor-growing/warum-steigt-der-ec-wert-im-drainwasser/), [University of California](https://cagardenweb.ucanr.edu/Houseplants/Soluble_Salts/)
