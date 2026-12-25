# Pilzzucht: Quellen, Annahmen und Grenzen

Stand: 25.12.2026. Diese Datei gehört zu `mushrooms.js`, `mushrooms.css` und den
sechs Wissensartikeln der Gruppe „Pilzzucht“. Werte im Code und hier immer
gemeinsam ändern.

## Was der Bereich ist und was nicht

Der Pilzbereich ist ein Dokumentations- und Planungswerkzeug: Behälter, Chargen,
Phasen, Klima, Ernte je Flush und Kontamination. Er ist **artenneutral**
aufgebaut. Hinterlegte Zielwerte gibt es nur für legale Speisepilze; alles andere
trägt der Nutzer unter „Eigene Kultur“ selbst ein.

**Ausdrücklich nicht enthalten:** eine Schritt-für-Schritt-Zuchtanleitung oder
hinterlegte Zielwerte für psilocybinhaltige Arten. Der Artikel
„Psilocybe cubensis und Hawaiianer“ nennt Biologie und Rechtslage, keine
Zuchtschritte. Das hat der Nutzer am 25.12.2026 so bestätigt („Ok dann neutral“).

### Rechtslage Deutschland (Einordnung, keine Rechtsberatung)

- Psilocybin und Psilocin stehen in Anlage I BtMG (nicht verkehrsfähig).
  Quelle: <https://www.gesetze-im-internet.de/btmg_1981/anlage_i.html>
- Einen eigenen Eintrag „Pilze und Pilzteile“ gibt es in der Anlage nicht. Die
  allgemeinen Klauseln erfassen biologisches Material, das zur Vermehrung oder
  Gewinnung geeignet ist, wenn Missbrauch zu Rauschzwecken beabsichtigt ist.
  Der einzige ausdrücklich genannte Organismus ist *Salvia divinorum*.
- BGH, Beschluss vom 25.10.2006 – 1 StR 384/06: Pilze fallen unter den
  Pflanzenbegriff des § 2 Abs. 1 Nr. 1 BtMG. Anbau und Besitz sind nach § 29
  BtMG strafbar.
- Sporen selbst enthalten kein Psilocybin. Das ändert nichts an der
  Strafbarkeit der Zucht.

### Fachliches zu den beiden genannten Arten

- *Psilocybe cubensis*: coprophil, pantropisch, Hut 1,6–8 cm, Ring am Stiel.
  Wirkstoffgehalt 0,37–1,30 % der Trockenmasse, Faustregel rund 15 mg/g.
- *Panaeolus cyanescens* („Echte Hawaiianer“, früher *Copelandia*): coprophil,
  pantropisch, Hut 1,5–4 cm, ohne Ring. Laussmann & Meier-Giebing untersuchten
  2010 25 Proben und maßen rund 2,5 % Psilocybin und 1,19 % Psilocin, also
  deutlich mehr als *P. cubensis*.
- Beide laufen bei Verletzung blau an (Oxidation von Psilocin). Das ist ein
  Hinweis, keine Bestimmung.

## Datenmodell

| Typ | Bedeutung |
| --- | --- |
| `env` mit `kind:'mush'` | Pilzbox (Growbox, Martha, Monotub, Regal) |
| `batch` | Eine Charge: Substratblock, Beutel oder Tub |
| `log` | Eintrag wie bisher; die Charge steht in `plantIds` |

Die Chargen sind bewusst ein eigener Typ und keine `plant`: Pflanzenzählung,
Phasen, Blüteziele, Ernte-Runs und das Archiv der Zelte bleiben dadurch
unberührt. `envs()` filtert `kind:'mush'` heraus, `mushEnvs()` liefert sie.

Phasen stehen als Datum in `batch.phases` (`inoculate`, `colonize`, `initiate`,
`pinning`, `fruiting`, `rest`, `spent`). Die Einträge „Inokuliert“,
„Fruchtung eingeleitet“ und die erste Ernte setzen das passende Datum
mit; alles andere stellt der Nutzer selbst.

Ernten stehen am Log unter `mush: {fresh, dry}` in Gramm, Kontaminationen unter
`contam: {signs, cause}`. Die Flush-Nummer wird aus den Einträgen gezählt und
nicht gespeichert, damit das Löschen eines Eintrags die Zählung mitnimmt.

## Klimawerte je Kultur (`MUSH_CULTURES`)

`run` = Temperatur beim Durchwachsen in °C, `runDays` = Tage dafür,
`t` = Temperatur in der Fruchtung, `h` = relative Luftfeuchte in %,
`co2` = Anhaltswert in ppm, `flush` = Tage je Welle.

Quelle für die Tabelle: Growers of Mushroom, „Cultivation parameters by
species“ <https://growersofmushroom.it/en/pages/parametri-di-coltivazione-per-specie>
(abgerufen 25.12.2026). Es sind Erfahrungswerte aus dem gewerblichen Anbau und
keine scharfen Grenzen.

Ergänzend Cornell Small Farms, „Seven Stages of Cultivation“
<https://smallfarms.cornell.edu/projects/mushrooms/methods-of-commercial-mushroom-cultivation-in-the-northeastern-united-states/2-seven-stages-of-cultivation>:

- Inkubation ideal um 21 °C, nicht über 27 °C.
- Luftfeuchte in den ersten vier Tagen nach dem Einleiten über 85 %, danach
  rund 80 %.
- CO₂ unter 1000 ppm, bei Austernseitlingen unter 800 ppm.
- Frischluft lieber kurz und kräftig als dauerhaft schwach.
- Licht „hell genug zum Lesen“, rund zwölf Stunden. Ein Spektrum ist nicht
  nötig. Deshalb gibt es im Pilzbereich kein PPFD und kein DLI, wie bei den
  Zelten auch.

**Annahme der App:** Vor dem Einleiten (`inoculate`, `colonize`) gilt `run` als
Temperaturziel, für die Luftfeuchte ein weiter Bereich von 60–80 %, weil der
geschlossene Beutel sie ohnehin bestimmt. Ab `initiate` gelten `t` und `h` der
Kultur; in den ersten vier Tagen danach hebt die App die Untergrenze auf
mindestens 85 % an (`justInitiated`). Das steht so in keiner einzelnen Quelle,
sondern verbindet die Cornell-Angabe mit der Artentabelle.

**Enoki** ist die Ausnahme: Dort wird CO₂ bewusst hoch gehalten, weil die langen
Stiele erwünscht sind. Der Wert in `MUSH_CULTURES` ist deshalb kein Grenzwert.

## CO₂ im Pilzbereich

CLAUDE.md verbietet CO₂ in Eingaben, Anzeige und Diagrammen – das gilt für die
**Zelte**. In der Pilzzucht ist CO₂ der entscheidende Formfaktor (lange Stiele,
kleine Hüte), deshalb steht es dort als Richtwert im Text. Gemessen oder
eingetragen wird es nicht: Es gibt kein CO₂-Eingabefeld und kein CO₂-Diagramm.

## Biologische Effizienz (BE %)

BE % = frische Ernte ÷ Trockengewicht des Substrats × 100.

Die Trockenmenge trägt der Nutzer an der Charge ein (`batch.dryKg`). Ohne sie
rechnet die App nichts aus und zeigt auch nichts. 75–100 % über alle Wellen
gelten als gut, über 100 % als sehr gut (Erfahrungswerte aus der Literatur,
kein Normwert). Trockengewicht sind grob 10 % des Frischgewichts.

## Kontamination (`CONTAMS`, `CONTAM_SIGNS`)

Die App ordnet nur: Sie zeigt höchstens drei Ursachen mit Gründen dafür und
dagegen, nie eine Prozentzahl und nie „erkannt“. Welche Ursache gespeichert
wird, wählt der Nutzer. Das ist dieselbe Regel wie bei der Mangelerkennung.

Quellen:

- GroCycle, „Mushroom Contamination“ <https://grocycle.com/mushroom-contamination/>
- Penn State Extension, „Green Mold of Mushrooms“
  <https://extension.psu.edu/green-mold-of-mushrooms>: Der Trichoderma-Stamm Th4
  verursachte in Pennsylvania 1994–1996 Ernteausfälle von 30 bis 100 %.

**Annahme:** Ein Befund läuft nach 21 Tagen ab (`CONTAM_DAYS`), wie bei den
Schädlingsbefunden. Das ist eine Übernahme aus dem bestehenden System, kein
Wert aus der Pilzliteratur.

## Was die App bewusst nicht tut

- Keine Art bestimmen und keine Kontamination selbst am Foto erkennen.
- Keine Phase automatisch weiterschalten außer dort, wo der Nutzer den Schritt
  selbst einträgt.
- Keine Ernte, Archivierung oder Erinnerung von selbst anlegen.
- Pilzboxen tauchen nicht in der Pflanzenzählung, in Blütezielen, in den
  Ernte-Runs oder in der Düngeplanung auf. Drain-EC, Spülen und Düngepläne
  gelten für sie nicht.
