/* Reference data for pests, beneficial insects, prevention and powdery mildew.
   Sources and own assumptions: docs/nuetzlinge.md. Logic and pages: beneficials.js */

/* desc: what the level means, so that two checks can be compared. */
const FINDING_LEVELS = [
  ['single', 'Einzelne Tiere', 'Wenige Tiere auf einzelnen Blättern.'],
  ['spots', 'Einzelne Herde', 'Mehrere befallene Blätter an einigen Pflanzen.'],
  ['all', 'Überall', 'Die meisten Pflanzen sind befallen.']
];

/* look: how it appears through a lens. test: how to be sure. now: first steps, "flower" replaces them in flower.
   Steps with sticky traps have a second text for tents where traps already hang.
   harvest: extra step shortly before harvest. extra: background for choosing a species. */
const PEST_INFO = {
  spiderMites: {
    l: 'Spinnmilben',
    signs: 'Helle Sprenkel auf dem Blatt, Tiere und runde Eier auf der Unterseite, später Gespinst.',
    look: 'Etwa 0,4 mm groß, oval, acht Beine und zwei dunkle Flecken auf dem Körper.',
    test: 'Blatt über weißem Papier abklopfen und die krabbelnden Punkte mit 10- bis 15-facher Lupe ansehen.',
    now: ['Stark befallene Blätter in eine Tüte schneiden und entsorgen.', 'Blattunterseiten kräftig mit Wasser abbrausen.', 'Befallene Pflanzen auf Abstand stellen und immer zuletzt anfassen.'],
    flower: ['Stark befallene Blätter in eine Tüte schneiden, Gespinst absaugen.', 'Nichts in die Blüten sprühen.', 'Nachbarpflanzen prüfen, befallene Pflanzen immer zuletzt anfassen.'],
    harvest: 'Befallene Blätter vor dem Trocknen entfernen, sonst wandern die Milben in die Blüten.'
  },
  thrips: {
    l: 'Thripse',
    signs: 'Silbrige Flecken mit schwarzen Kotpunkten, schmale Larven auf der Blattunterseite, Fänge auf Blautafeln.',
    look: 'Erwachsene 1 bis 1,5 mm lang, schmal, gelb bis braun. Larven blassgelb und ohne Flügel.',
    test: 'Triebspitzen und Blätter über weißem Papier abklopfen. Schmale, flinke Tiere sind Thripse.',
    now: ['Stark befallene untere Blätter entfernen.', {hang: 'Blautafeln knapp über den Pflanzen aufhängen. Sie zeigen, ob es mehr werden.', check: 'Jetzt vergleichen, ob es mehr Thripse werden.'}, 'Substrat später nicht wiederverwenden, darin verpuppen sich die Tiere.'],
    extra: 'Raubmilben auf den Blättern fressen nur junge Larven. Die Bodenraubmilbe erwischt zusätzlich die Puppen im Substrat.'
  },
  aphids: {
    l: 'Blattläuse',
    signs: 'Weiche Tiere in Gruppen an Trieben und Blattunterseiten, weiße Häutungsreste, klebriger Honigtau.',
    look: 'Etwa 2 bis 3 mm groß, birnenförmig, mit zwei Röhrchen am Hinterleib.',
    test: 'Triebspitzen und Blattunterseiten absuchen. Weiße leere Häute und klebrige Blätter verraten die Kolonie.',
    now: ['Kolonien zerdrücken oder mit Wasser abspülen, stark befallene Triebe abschneiden.', 'Nicht überdüngen, weiche Triebe ziehen Blattläuse an.', 'Befallene Pflanzen immer zuletzt anfassen.'],
    flower: ['Kolonien auf den Blättern zerdrücken, stark befallene Blätter abschneiden.', 'Nichts in die Blüten sprühen.', 'Befallene Pflanzen immer zuletzt anfassen.']
  },
  fungusGnats: {
    l: 'Trauermücken',
    signs: 'Kleine schwarze Mücken am Topfrand und auf Gelbtafeln, glasige Larven mit schwarzem Kopf oben im Substrat.',
    look: 'Mücke dunkel, langbeinig, wenige Millimeter groß. Larve glasig, bis 7 mm lang, mit schwarzem Kopf.',
    test: 'Eine rohe Kartoffelscheibe einen Tag auf das Substrat legen. Larven sammeln sich darunter.',
    now: ['Substrat oben abtrocknen lassen, kein Wasser im Untersetzer stehen lassen.', {hang: 'Gelbtafeln knapp über dem Substrat anbringen.', check: 'Jetzt vergleichen, ob es mehr Mücken werden.'}, 'Abgefallene Blätter vom Substrat sammeln.']
  },
  whitefly: {
    l: 'Weiße Fliege',
    signs: 'Weiße Falter fliegen beim Berühren der Blätter auf.',
    look: 'Etwa 1,5 mm groß, weiß bepudert. Larven flach und blass, fest an der Blattunterseite.',
    test: 'Pflanze leicht schütteln. Weiße Falter fliegen auf und setzen sich gleich wieder.',
    now: ['Blätter mit vielen Larven auf der Unterseite entfernen.', {hang: 'Gelbtafeln in Höhe der Triebspitzen aufhängen.', check: 'Jetzt vergleichen, ob es mehr Falter werden.'}, 'Befallene Pflanzen immer zuletzt anfassen.']
  },
  broadMites: {
    l: 'Weichhaut-/Rostmilben',
    signs: 'Neue Blätter verdreht oder bronzefarben, Ränder eingerollt. Nur mit starker Vergrößerung sichtbar, leicht mit Nährstoffmangel zu verwechseln.',
    look: 'Unter 0,3 mm. Rostmilben sind wurmförmig mit vier Beinen, Eier der Weichhautmilbe tragen weiße Punkte.',
    test: 'Die jüngsten Blätter mit mindestens 20-facher Lupe oder dem Mikroskop absuchen.',
    now: ['Verdrehte Triebspitzen in eine Tüte schneiden und entsorgen.', 'Stark befallene Pflanzen aussortieren.', 'Danach Hände, Kleidung und Werkzeug reinigen.'],
    extra: 'Gegen Rostmilben an Hanf sind Raubmilben bisher nur im Labor getestet.'
  },
  rootAphids: {
    l: 'Wurzelläuse',
    signs: 'Wirkt wie Nährstoffmangel, olivrote Läuse sitzen an den Wurzeln.',
    look: 'Etwa 2 mm groß, blass bis olivrot, an den Wurzeln und am Topfrand.',
    test: 'Den Wurzelballen vorsichtig aus dem Topf heben und außen ansehen.',
    now: ['Befallene Pflanze getrennt stellen.', 'Ablaufendes Wasser nicht zu anderen Töpfen laufen lassen.', 'Substrat nach dem Durchgang entsorgen und das Zelt eine Woche leer lassen.'],
    extra: 'Bodenraubmilben allein reichen nicht.'
  },
  mildew: {
    l: 'Mehltau',
    signs: 'Weiße, mehlige Flecken auf der Blattoberseite, die sich zuerst abwischen lassen und wiederkommen.',
    look: 'Weißer, mehliger Belag, meist auf der Blattoberseite.',
    test: 'Mit dem Finger abwischen: Mehltau kommt nach einigen Tagen wieder. Unter dem Mikroskop zeigt er Pilzfäden, Harzdrüsen haben Stiel und Kopf.'
  }
};

/* Damage that is often mistaken for a pest. */
const NOT_A_PEST = {
  l: 'Eher kein Schädling',
  look: 'Gelbe oder braune Blattränder ohne Tiere kommen oft von zu viel Dünger oder Salz im Substrat.',
  test: 'Runoff-EC messen und mit der Nährlösung vergleichen.'
};

/* The first pest is typical for the sign, later ones are possible. */
const PEST_SIGNS = [
  {l: 'Was siehst du am Blatt?', signs: [
    ['dots', 'Feine helle Punkte', ['spiderMites', 'thrips']],
    ['silver', 'Silbrige Flecken', ['thrips']],
    ['droppings', 'Schwarze Pünktchen', ['thrips']],
    ['web', 'Feines Gespinst', ['spiderMites']],
    ['sticky', 'Klebriger Belag', ['aphids', 'whitefly']],
    ['powder', 'Weißer Belag', ['mildew']],
    ['twisted', 'Junge Blätter verdreht', ['broadMites', 'thrips']],
    ['edges', 'Nur gelbe Ränder', ['edges']]
  ]},
  {l: 'Siehst du Tiere?', signs: [
    ['crawl', 'Krabbelnde Punkte', ['spiderMites', 'broadMites']],
    ['slim', 'Schmal und flink', ['thrips']],
    ['groups', 'Weich, in Gruppen', ['aphids']],
    ['gnats', 'Schwarze Mücken', ['fungusGnats', 'aphids']],
    ['moths', 'Weiße Falter', ['whitefly']],
    ['roots', 'Läuse an Wurzeln', ['rootAphids']]
  ]}
];

const INSPECTION_STEPS = [
  'Zuerst in befallsfreien Zelten arbeiten, zuletzt in befallenen.',
  'Je Pflanze 5 Blätter ansehen: oben, in der Mitte und unten, immer auch die Unterseite.',
  'Triebspitzen mit der Lupe prüfen.',
  'Ein paar Blätter über weißem Papier abklopfen.',
  'Substrat und Topfrand ansehen.',
  'Einmal pro Woche kontrollieren, bei einem Befund alle 3 Tage.'
];

/* Names used by the existing problem chips. */
const PROBLEM_PESTS = {'Spinnmilben': 'spiderMites', 'Thripse': 'thrips', 'Trauermücken': 'fungusGnats', 'Blattläuse': 'aphids', 'Mehltau': 'mildew'};

const RARE_PESTS = [
  ['Minierfliegen', 'Helle, geschlängelte Gänge im Blatt. Betroffene Blätter entfernen. Passende Schlupfwespen sind Dacnusa und Diglyphus.'],
  ['Woll- und Schmierläuse', 'Weiße, watteartige Nester an Stielen und Blattachseln. Abwischen oder befallene Teile abschneiden. Passend ist der Australische Marienkäfer (Cryptolaemus).']
];

/* ---------- Beneficial insects ---------- */

/* amount: per m² and release [single, all]. pack: smallest usual package. days: earliest visible effect.
   sachet: also sold as sachets for prevention, one per plant. soil: works in the substrate, so only its time until it works counts before harvest.
   scatter: loose material on the leaves, replaced by FLOWER_PLACE in flower. place: any other way to release.
   Order = first choice first. */
const SACHET_DAYS = 28;
const SCATTER = 'Lose Ware auf die Blätter streuen und ein paar Stunden in Ruhe lassen.';
/* In flower no carrier material may fall onto the buds. */
const FLOWER_PLACE = 'Nichts über die Blüten streuen. Lose Ware auf mehrere offene Kaffee- oder Teefilter verteilen und diese an Blätter hängen.';
const PLACE_SACHET = 'Tütchen am Streifen anfassen und schattig an ein Blatt hängen. Nicht drücken, ein Ausgangsloch ist meist schon drin.';
const KEEP_MITES = 'Dunkel und liegend bei 8 bis 10 °C, höchstens 1 bis 2 Tage.';
const BENEFICIALS = [
  {key: 'persimilis', name: 'Phytoseiulus persimilis', kind: 'Raubmilbe', pests: ['spiderMites'], temp: [13, 27], rh: 60, amount: [2, 100], unit: 'Tiere', pack: 1000, repeat: 7, days: 14, visibleOnly: true,
    use: 'Etwa zwei Drittel direkt auf die Herde geben. Verhungert ohne Spinnmilben.',
    keep: KEEP_MITES, scatter: 'Flasche langsam drehen, auf die befallenen Blätter streuen und ein paar Stunden in Ruhe lassen.',
    success: 'Leuchtend orangerote, tropfenförmige Milben laufen zwischen den Spinnmilben.'},
  {key: 'californicus', name: 'Neoseiulus californicus', kind: 'Raubmilbe', pests: ['spiderMites', 'broadMites'], temp: [13, 32], rh: 60, rhMin: 40, amount: [25, 125], unit: 'Tiere', pack: 1000, repeat: 7, days: 21, sachet: true,
    use: 'Wöchentlich, mindestens fünfmal. Wirkt langsamer als persimilis, hält aber länger durch.',
    keep: KEEP_MITES, scatter: SCATTER,
    success: 'Kleine helle Milben laufen deutlich schneller als Spinnmilben.'},
  {key: 'swirskii', name: 'Amblyseius swirskii', kind: 'Raubmilbe', pests: ['thrips', 'whitefly', 'broadMites'], temp: [20, 32], rh: 60, amount: [50, 300], unit: 'Tiere', pack: 1000, repeat: 28, days: 21, sachet: true,
    use: 'Früh in der Blüte einsetzen, bevor die Pflanzen klebrig werden. Unter 18 °C wirkungslos.',
    keep: 'Dunkel und luftig bei 12 bis 14 °C, nicht im Kühlschrank.', scatter: SCATTER,
    success: 'Hellbraune, flinke Milben an den Blattadern. Langsame weiße Milben sind nur ihr Futter.'},
  {key: 'cucumeris', name: 'Neoseiulus cucumeris', kind: 'Raubmilbe', pests: ['thrips'], temp: [12, 30], rh: 65, amount: [50, 100], unit: 'Tiere', pack: 1000, repeat: 28, days: 21, sachet: true, rests: {hours: 12, below: 21},
    use: 'Passt vor allem ins Anzuchtzelt.',
    keep: 'Dunkel und luftig bei etwa 14 °C, nicht im Kühlschrank.', scatter: SCATTER,
    success: 'Hellbraune, flinke Milben an den Blattadern. Langsame weiße Milben sind nur ihr Futter.'},
  {key: 'scimitus', name: 'Stratiolaelaps scimitus', kind: 'Bodenraubmilbe', trade: 'Hypoaspis miles', pests: ['fungusGnats', 'thrips', 'rootAphids'], temp: [15, 30], soil: true, amount: [100, 300], unit: 'Tiere', pack: 1000, repeat: 42, days: 21,
    use: 'Wirkt langsam, aber wochenlang. Alle 6 bis 8 Wochen erneuern.',
    keep: 'Bei 10 bis 15 °C, höchstens 1 bis 2 Tage.', place: 'Auf das feuchte Substrat streuen, nicht untermischen.',
    success: 'Kleine hellbraune Milben laufen über das Substrat, auf den Gelbtafeln kleben weniger Mücken.'},
  {key: 'feltiae', name: 'Steinernema feltiae', kind: 'SF-Nematoden', pests: ['fungusGnats'], temp: [8, 28], soil: true, amount: [.5, .75], unit: 'Mio.', repeat: 28, days: 14,
    use: 'Wirkt am schnellsten gegen Larven. Substrat danach 3 Wochen feucht halten.',
    keep: 'Im Kühlschrank bei 2 bis 6 °C. Nach dem Anrühren sofort verbrauchen.', place: 'In reinem Wasser ohne Dünger bei 15 bis 20 °C anrühren, abends ausbringen und dabei rühren. Feine Filter vorher entfernen.',
    success: 'Unter einer Kartoffelscheibe sitzen nach 10 bis 12 Tagen kaum noch Larven.'},
  {key: 'chrysoperla', name: 'Chrysoperla carnea', kind: 'Florfliegenlarven', pests: ['aphids'], temp: [13, 35], amount: [5, 50], unit: 'Larven', pack: 350, repeat: 14, days: 14,
    use: 'Siedelt sich nicht an, daher nach 1 bis 2 Wochen nachsetzen.',
    keep: 'Bei 8 bis 10 °C, höchstens 1 bis 2 Tage.', scatter: 'Weit verteilt auf befallene Blätter geben, sonst fressen sich die Larven gegenseitig.',
    success: 'Graubraune Larven mit Zangen und ausgesaugte Läuse auf den Blättern.'},
  {key: 'matricariae', name: 'Aphidius matricariae', kind: 'Schlupfwespe', pests: ['aphids'], temp: [15, 30], amount: [.5, 2], unit: 'Tiere', repeat: 7, days: 14, wasp: true, preventive: true,
    use: 'Vorbeugend in der Vegetation, nicht als Rettung. Beim Kauf auf genau diese Art achten.',
    keep: 'Trocken und ruhig bei etwa 14 °C.', place: 'Behälter offen an einen schattigen, trockenen Platz stellen und stehen lassen.',
    success: 'Goldbraune, aufgeblähte Läuse sind schon parasitiert. Diese nicht entfernen.'},
  {key: 'aphidoletes', name: 'Aphidoletes aphidimyza', kind: 'Gallmücke', pests: ['aphids'], temp: [20, 25], amount: [1, 2], unit: 'Tiere', repeat: 7, days: 14, minHours: 15.5,
    use: 'Braucht lange Tage, ruht bei 12 Stunden Licht.',
    keep: 'Bei 10 bis 15 °C, höchstens 1 bis 2 Tage.', place: 'Flasche offen auf das Substrat stellen, nicht ausstreuen.',
    success: 'Kleine orange Larven sitzen zwischen den Läusen.'},
  {key: 'encarsia', name: 'Encarsia formosa', kind: 'Schlupfwespe', pests: ['whitefly'], temp: [20, 27], rh: 50, amount: [2, 3], unit: 'Tiere', repeat: 14, days: 21, wasp: true,
    use: 'Dreimal im Abstand von 1 bis 2 Wochen.',
    keep: 'Kärtchen bei 8 bis 10 °C, höchstens 1 bis 2 Tage.', place: 'Kärtchen tief und schattig in die Pflanze hängen, die Puppen nicht berühren.',
    success: 'Parasitierte Larven der Weißen Fliege werden schwarz.'},
  {key: 'orius', name: 'Orius', kind: 'Raubwanze', pests: ['thrips'], temp: [15, 35], amount: [.5, 1], unit: 'Tiere', repeat: 14, days: 56, minHours: 16,
    use: 'Nur bei langen Tagen sinnvoll, ruht in der Blüte. Braucht 8 bis 10 Wochen zum Aufbau.',
    keep: 'Bei 10 bis 15 °C, höchstens 1 bis 2 Tage.', scatter: SCATTER,
    success: 'Braune, flinke Wanzen an den Triebspitzen.'}
];

/* days: how long product and beneficials should stay apart. waspsOnly: harmless for mites and nematodes. */
const AGENT_RULES = [
  {match: /schwefel|sulfur/i, days: 42, l: 'Netzschwefel', text: 'schadet Raubmilben, je nach Art 1 bis 6 Wochen lang'},
  {match: /nikotin/i, days: 42, l: 'Nikotin', text: 'ist sehr giftig, tötet auch Nützlinge und ist in der EU nicht als Pflanzenschutzmittel zugelassen'},
  {match: /neem|azadirachtin/i, days: 7, l: 'Neem', text: 'schadet Raubmilben kurz. Erst spritzen und trocknen lassen, dann freilassen'},
  {match: /spruzit|pyreth/i, days: 7, l: 'Pyrethrum', text: 'wirkt auf alle Insekten und Milben, auch auf Nützlinge'},
  {match: /knoblauch/i, days: 7, l: 'Knoblauchsud', text: 'dazu fehlen verlässliche Daten. Vorsichtshalber eine Woche Abstand halten'},
  {match: /purolyt/i, days: 7, l: 'Purolyte', text: 'dazu fehlen verlässliche Daten. Vorsichtshalber eine Woche Abstand halten und nie zusammen mit Nematoden ausbringen'},
  {match: /kaliseife|schmierseife|neudosan/i, days: 1, l: 'Kaliseife', text: 'erst vollständig trocknen lassen, dann freilassen'},
  {match: /hydrogencarbonat|bicarbonat|backpulver|natron/i, days: 1, l: 'Kaliumhydrogencarbonat', text: 'erst vollständig trocknen lassen, dann freilassen'},
  {match: /gelbtafel|blautafel|klebtafel/i, days: 28, l: 'Gelb- und Blautafeln', waspsOnly: true, text: 'fangen auch Schlupfwespen. Auf wenige Tafeln zur Kontrolle reduzieren'}
];

/* ---------- Prevention and powdery mildew ---------- */

const PREVENTION = {
  young: {l: 'Anzucht und Vegetation', tips: ['Neue Pflanzen mit der Lupe prüfen, fremde Stecklinge zwei Wochen getrennt halten.', 'Tütchen schattig an ein Blatt hängen und nach 4 Wochen erneuern.', 'Etwa 60 % Luftfeuchte halten, das hilft Raubmilben.', 'Vor dem Umzug ins Blütezelt gründlich kontrollieren und nur befallsfreie Pflanzen umstellen.'], species: ['scimitus', 'californicus', 'cucumeris']},
  early: {l: 'Blütewoche 1 und 2', tips: ['Jetzt ist der letzte gute Zeitpunkt für Tütchen, bevor die Pflanzen klebrig werden.', 'Bodenraubmilben im Substrat erneuern.', 'Gelb- und Blautafeln einmal pro Woche vergleichen.'], species: ['californicus', 'swirskii', 'scimitus']},
  middle: {l: 'Blütewoche 3 bis 5', tips: ['Alle 3 Tage kontrollieren, vor allem die Blattunterseiten im unteren Drittel.', 'Ab Blütewoche 4 nicht mehr in die Blüten sprühen.', 'Nützlinge nur noch bei einem Befund einsetzen, auf Blättern bis 4 Wochen vor der Ernte.'], species: []},
  late: {l: 'Ab Blütewoche 6', tips: ['Nichts mehr auf die Blüten sprühen oder streuen.', 'Befallene Blätter entfernen und in einer Tüte entsorgen.', 'Stark befallene Pflanzen später getrennt trocknen.'], species: []},
  empty: {l: 'Leeres Zelt', tips: ['Alte Tütchen, Klebetafeln und Pflanzenreste entsorgen.', 'Gründlich reinigen und möglichst eine Woche leer lassen, bevor neue Pflanzen einziehen.', 'Substrat nach Thripsen, Trauermücken oder Wurzelläusen nicht wiederverwenden.'], species: []}
};

const MILDEW_STEPS = {
  young: {l: 'Vegetation', steps: ['Befallene Blätter in eine Tüte schneiden und entsorgen.', 'Danach wöchentlich mit Kaliumhydrogencarbonat oder Bacillus subtilis behandeln.', 'Dichte Stellen auslichten und Luft im Bestand bewegen.']},
  early: {l: 'Blütewoche 1 bis 3', steps: ['Befallene Blätter in eine Tüte schneiden und entsorgen.', 'Kaliumhydrogencarbonat oder Bacillus subtilis zuerst an einem Blatt testen, dann wöchentlich anwenden.', 'Keinen Schwefel mehr auf die Blüten bringen.']},
  late: {l: 'Ab Blütewoche 4', steps: ['Nicht mehr in die Blüten sprühen.', 'Befallene Blätter entfernen und die Luft im Bestand bewegen.', 'Bei starkem Befall die Pflanze herausnehmen, bevor andere angesteckt werden.']},
  harvest: {l: 'Ernte', steps: ['Befallene Blüten entsorgen. Nicht rauchen und nicht verarbeiten.', 'Befallene Pflanzen getrennt trocknen und das Zelt danach gründlich reinigen.']}
};

/* Results of trials on cannabis, most useful first. */
const MILDEW_TREATMENTS = [
  {l: 'Kaliumhydrogencarbonat', when: 'Bei sichtbarem Befall', text: 'In mehreren Versuchen an Cannabis am zuverlässigsten, dort mit 3 g/L. Einmal pro Woche auf die Blätter, ab Blütewoche 4 nicht mehr in die Blüten.'},
  {l: 'Bacillus subtilis', when: 'Vorbeugend und bei frühem Befall', text: 'Wirkte in Versuchen etwa so gut wie Kaliumhydrogencarbonat.'},
  {l: 'Staudenknöterich-Extrakt', when: 'Nur vorbeugend', text: 'Muss vor dem Befall auf die Blätter. Sichtbaren Belag entfernt er nicht.'},
  {l: 'Silizium', when: 'Vorbeugend in der Vegetation', text: 'Wöchentlich gesprüht senkte es den Befall deutlich. In der Blüte zeigte sich kein Effekt.'},
  {l: 'Schwefel', when: 'Nur in der Vegetation', text: 'Wirkt vorbeugend, schadet aber Raubmilben bis zu 6 Wochen und gehört nicht auf Blüten.'},
  {l: 'Wasserstoffperoxid', when: 'Unsicher', text: 'Half nur in einem Teil der Versuche. Nicht darauf verlassen.'}
];
