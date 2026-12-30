# Simulation: Licht im Zelt

Stand 26.12.2026. Reiter „Licht“ in der Rubrik „Simulation“. Dateien: `light3d-model.js` (Rechenkern), `light3d-scene.js` (3D-Bild, Pflanzen aus `pot3d-scene.js`), `light3d.js` und `light3d.css` (Seite). Plätze im Zelt: `pot3d-tent.js`.

Die Seite zeigt, wie viel Licht bei welchem Lampenabstand an jeder Pflanze ankommt. Die Anzeige verwendet Prozent des Ziels. Einstellungen zum Ausprobieren sind temporär. Unter „Töpfe und Pflanzen“ werden die echten Zeltpositionen und Maße gespeichert.

## Was aus der App kommt
| Angabe | Quelle | Wenn sie fehlt |
|---|---|---|
| Zeltgröße | Zelt | die Seite fragt danach |
| Lampen, Dimmung, Einsatz | aktueller Lichtstand (`effectiveLamps`), gemessene Watt gehen vor | ohne Watt fragt die Seite, ohne Dimmung volle Leistung |
| Lampenmaße, Plätze, Pflanzenbereich, Eingang | „Zelt einrichten“ (`env.tentPlan`) | übliche Plätze, Pflanzen im ganzen Zelt |
| Abstrahlung, Lichtausbeute | „Zelt einrichten“, „Genauere Angaben“ | offene LEDs, 2,6 µmol je Joule |
| Abstand Lampe zu Pflanzen | `tentPlan.gap` | 45 cm als Beispiel |
| Pflanzenhöhe | „Töpfe und Pflanzen“, letzte Einzelmessung oder `tentPlan.tall` | geschätzt aus Phase und Woche |
| Individueller Topfplatz und Höhe | „Töpfe und Pflanzen“ | regelmäßig verteilt, Topfhöhe aus dem Volumen |
| Phase | Pflanzen, die Blüte zählt zuerst | leere Zelte erscheinen als leere 3D-Ansicht |

Sind alle Lampen aus, zeigt die Seite sie trotzdem an und sagt das.

## Rechenweg
- **Lampe:** Feld aus kleinen Strahlern im Abstand von etwa 18 cm. Eine nackte LED strahlt wie eine matte Fläche (Lambert, 120°), mit Linsen gebündelt auf 90°.
- **Wände:** Spiegel, die ein Viertel schlucken (Annahme 75 % Rückwurf). Der Boden wirft nichts zurück.
- **Helligkeit:** 2,6 µmol je Joule, solange kein Wert aus dem Datenblatt eingetragen ist. Halber Strom gibt je Watt etwa 4 % mehr Licht (https://academic.oup.com/hr/article/doi/10.1038/s41438-020-0283-7/6445391), dazwischen linear (Annahme).
- **Je Pflanze:** Mittel aus sieben Punkten an der individuellen Pflanzenspitze, bezogen auf Topfposition, Topf- und Pflanzenhöhe. Der Lampenabstand bezieht sich auf die höchste Spitze.
- **Querschnitt:** Blätter nehmen nach unten Licht weg, grob auf ein Zehntel (Annahme, nur im Bild).
- **Günstigster Abstand:** möglichst viel Licht an der dunkelsten Pflanze, ohne dass der Schnitt sinkt oder eine Pflanze über 130 % kommt. In Schritten von 5 cm ab 30 cm. Einen Rat gibt die Seite erst, wenn es sich lohnt.

## Eigene Annahmen
100 % sind intern 800 (Blüte), 450 (Vegetation) und 200 µmol/m²s (Keimlinge). Diese Werte und die Stufen 45, 70, 130 und 170 % sind festgelegt, nicht gemessen. In einer Studie stieg der Ertrag bis 1.800 weiter: https://pmc.ncbi.nlm.nih.gov/articles/PMC8144505

Nicht berücksichtigt: Spektrum, Alterung, Staub und Netz.

## Geprüft
An vier vermessenen LED-Lampen eine Höhe angepasst und die andere vorhergesagt. Abweichung 2,2 / 3,5 / 2,2 / 9,0 %:
- https://cdn.shopify.com/s/files/1/1538/8585/files/HLG_Tomahawk_720W_PPFD_L0123127_01-30-202301.pdf
- https://cdn.shopify.com/s/files/1/1383/1731/files/E720_PPFD_Map.pdf
- https://cdn.shopify.com/s/files/1/1538/8585/files/HLG_650R_PPFD_Chart.pdf
- https://cdn.shopify.com/s/files/1/1538/8585/files/350R_PPFD_Report.pdf

Die Messungen waren ohne Zelt. Wände und Linsen sind nicht an Messungen geprüft. Im Zelt etwa 20 % Unsicherheit (Schätzung), ohne eingetragene Lampenmaße mehr.

## Blattdichte und Kronentiefe

„Blattdichte für den Querschnitt“ variiert die vorhandene Abschattung nach
Beer–Lambert aus der Botany-Vorlage. Locker, mittel und dicht entsprechen
der optischen Tiefe k × LAI von 1,15, 2,30 und 3,45 über die volle Krone.
Mittel entspricht der bisherigen Abschattung. Die Werte sind Annahmen
für einen Vergleich und werden nicht gespeichert.

Nebst der bisherigen Angabe für 40 cm Tiefe ohne Blätter zeigt die Ansicht,
welcher Anteil auf halber Kronenhöhe ankommt. Dafür werden die berechneten
Werte in der Mitte jeder Pflanze mit denen an ihrer Spitze verglichen.
Geometrie, Lampenleistung und Wandreflexion stammen weiterhin aus dem
Lichtmodell. Das Ergebnis wird relativ in Prozent angezeigt.

Physikalischer Hintergrund: [Lichtdurchgang durch Pflanzenkronen, University of Florida](https://abe.ufl.edu/Faculty/jjones/ABE_5646/Week%206/Week%206%20Crop%20models.2011.pdf#page=50).
