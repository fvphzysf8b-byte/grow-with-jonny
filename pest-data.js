/* Reference data for pests, beneficial insects, products, prevention and powdery mildew.
   Sources and own assumptions: docs/nuetzlinge.md, for products and combinations docs/kombinationen.md.
   Logic and pages: beneficials.js and compat.js */

/* desc: what the level means, so that two checks can be compared. */
const FINDING_LEVELS = [
  ['single', 'Einzelne Tiere', 'Wenige Tiere auf einzelnen Blättern.'],
  ['spots', 'Einzelne Herde', 'Mehrere befallene Blätter an einigen Pflanzen.'],
  ['all', 'Überall', 'Die meisten Pflanzen sind befallen.']
];

/* look: how it appears through a lens. test: how to be sure. now: first steps, "flower" replaces them in flower.
   Steps with sticky traps have a second text for tents where traps already hang, "coco" replaces the text in tents with coco.
   harvest: extra step shortly before harvest. extra: background for choosing a species. */
const PEST_INFO = {
  spiderMites: {
    l: 'Spinnmilben',
    signs: 'Helle Sprenkel auf dem Blatt, Tiere und runde Eier auf der Unterseite, später Gespinst.',
    look: 'Etwa 0,4 mm groß, oval, acht Beine und zwei dunkle Flecken auf dem Körper.',
    test: 'Blatt über weißem Papier abklopfen und die krabbelnden Punkte mit 10- bis 15-facher Lupe ansehen.',
    now: ['Befallene Blätter in eine Tüte schneiden.', 'Blattunterseiten kräftig mit Wasser abbrausen.', 'Befallene Pflanzen abseits stellen und zuletzt anfassen.'],
    flower: ['Befallene Blätter in eine Tüte schneiden, Gespinst absaugen.', 'Nichts in die Blüten sprühen.', 'Nachbarpflanzen prüfen, befallene zuletzt anfassen.'],
    harvest: 'Befallene Blätter nicht mittrocknen, sonst wandern die Milben in die Blüten.'
  },
  thrips: {
    l: 'Thripse',
    signs: 'Silbrige Flecken mit schwarzen Kotpunkten, schmale Larven auf der Blattunterseite, Fänge auf Blautafeln.',
    look: 'Erwachsene gut 1 mm lang, schmal, gelblich bis dunkelbraun. Larven blass und ohne Flügel.',
    test: 'Triebspitzen und Blätter über weißem Papier abklopfen. Schmale, flinke Tiere sind Thripse.',
    now: ['Stark befallene untere Blätter entfernen.', {hang: 'Blautafeln knapp über den Pflanzen aufhängen.', check: 'Werden es mehr Thripse?'}, 'Substrat nicht wiederverwenden, darin verpuppen sie sich.'],
    extra: 'Raubmilben auf den Blättern fressen nur junge Larven. Die Bodenraubmilbe erwischt zusätzlich die Puppen im Substrat.'
  },
  aphids: {
    l: 'Blattläuse',
    signs: 'Weiche Tiere in Gruppen an Trieben und Blattunterseiten, weiße Häutungsreste, klebriger Honigtau.',
    look: 'Etwa 2 bis 3 mm groß, birnenförmig, mit zwei Röhrchen am Hinterleib.',
    test: 'Triebspitzen und Blattunterseiten absuchen. Weiße leere Häute und klebrige Blätter verraten die Kolonie.',
    now: ['Kolonien zerdrücken oder abspülen, befallene Triebe abschneiden.', 'Nicht überdüngen, weiche Triebe ziehen Blattläuse an.', 'Befallene Pflanzen immer zuletzt anfassen.'],
    flower: ['Kolonien zerdrücken, befallene Blätter abschneiden.', 'Nichts in die Blüten sprühen.', 'Befallene Pflanzen immer zuletzt anfassen.']
  },
  fungusGnats: {
    l: 'Trauermücken',
    signs: 'Kleine schwarze Mücken am Topfrand und auf Gelbtafeln, glasige Larven mit schwarzem Kopf oben im Substrat.',
    look: 'Mücke dunkel, langbeinig, wenige Millimeter groß. Larve glasig, 5 bis 8 mm lang, mit schwarzem Kopf.',
    test: 'Eine rohe Kartoffelscheibe zwei Tage auf das Substrat legen. Larven sammeln sich darunter.',
    now: [{text: 'Untersetzer leeren. Erde oben abtrocknen lassen, Coco nicht, dort steigt sonst der EC.', coco: 'Untersetzer leeren. Das Coco nicht austrocknen lassen, sonst steigt der EC.'}, 'Gelbtafeln flach auf die Töpfe legen und jede Woche vergleichen.', 'Abgefallene Blätter vom Substrat sammeln.'],
    extra: 'Alle Töpfe im Raum gleichzeitig behandeln, die Mücken fliegen von Zelt zu Zelt. Am meisten leiden Keimlinge, Stecklinge und Jungpflanzen.'
  },
  whitefly: {
    l: 'Weiße Fliege',
    signs: 'Weiße Falter fliegen beim Berühren der Blätter auf.',
    look: '1,5 bis 2,5 mm groß, weiß bepudert. Larven flach und blass, fest an der Blattunterseite.',
    test: 'Pflanze leicht schütteln. Weiße Falter fliegen auf und setzen sich gleich wieder.',
    now: ['Blätter mit vielen Larven auf der Unterseite entfernen.', {hang: 'Gelbtafeln in Höhe der Triebspitzen aufhängen.', check: 'Werden es mehr Falter?'}, 'Befallene Pflanzen immer zuletzt anfassen.']
  },
  broadMites: {
    l: 'Weichhaut-/Rostmilben',
    signs: 'Neue Blätter verdreht oder bronzefarben, Ränder eingerollt. Nur mit starker Vergrößerung sichtbar, leicht mit Nährstoffmangel zu verwechseln.',
    look: 'Unter 0,3 mm. Rostmilben sind wurmförmig mit vier Beinen, Eier der Weichhautmilbe tragen weiße Punkte.',
    test: 'Die jüngsten Blätter mit dem Mikroskop absuchen. Für Rostmilben reicht eine Lupe nicht.',
    now: ['Verdrehte Triebspitzen in eine Tüte schneiden.', 'Stark befallene Pflanzen aussortieren.', 'Danach Hände, Kleidung und Werkzeug reinigen.'],
    extra: 'In einem Feldversuch an Hanf senkte swirskii die Rostmilben, californicus nicht. Am stärksten wirkte Schwefel, der aber nicht auf Blüten gehört.'
  },
  rootAphids: {
    l: 'Wurzelläuse',
    signs: 'Wirkt wie Nährstoffmangel, dunkle, rundliche Läuse sitzen an den Wurzeln.',
    look: 'Etwa 1,5 bis 2,5 mm groß, dunkel olivgrün bis rötlich, an den Wurzeln und am Topfrand.',
    test: 'Den Wurzelballen vorsichtig aus dem Topf heben und außen ansehen.',
    now: ['Befallene Pflanze getrennt stellen.', 'Ablaufendes Wasser nicht zu anderen Töpfen laufen lassen.', 'Substrat danach entsorgen, das Zelt mindestens eine Woche leer lassen.'],
    extra: 'Bodenraubmilben allein reichen nicht.'
  },
  mildew: {
    l: 'Mehltau',
    signs: 'Weiße, mehlige Flecken auf der Blattoberseite, die sich zuerst abwischen lassen und wiederkommen.',
    look: 'Weißer, mehliger Belag, meist auf der Blattoberseite.',
    test: 'Mit dem Finger abwischen: Mehltau kommt nach einigen Tagen wieder. Unter dem Mikroskop ist er ein Geflecht aus Fäden, Harzdrüsen sind einzelne Köpfchen, meist mit Stiel.'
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

/* amount: per m² and release [single, all]. perLiter: the same per liter of substrate, perPot when no pot size is known.
   pack: smallest usual package. days: earliest visible effect. rhMin: down to here it still hunts but hardly breeds.
   sachet: also sold as sachets for prevention, one per plant. soil: works in the substrate, so only its time until it works counts before harvest.
   support: pests it cannot control alone. slow: better in place before the pest. dark: release with the lights off.
   twice: two doses are enough, the second one suggests no further reminder.
   scatter: loose material on the leaves, replaced by FLOWER_PLACE in flower. place: any other way to release.
   Order = first choice first. */
const SACHET_DAYS = 28;
const SCATTER = 'Lose Ware auf die Blätter streuen und ein paar Stunden in Ruhe lassen.';
/* In flower no carrier material may fall onto the buds. */
const FLOWER_PLACE = 'Nichts über die Blüten streuen. Lose Ware in kleine Streuboxen oder offene Kaffeefilter geben und diese an Blätter hängen.';
const PLACE_SACHET = 'Tütchen am Streifen anfassen und schattig an ein Blatt hängen. Nicht drücken, ein Ausgangsloch ist meist schon drin. In trockener Luft halten Tütchen aus Folie länger durch als solche aus Papier.';
const KEEP_MITES = 'Dunkel und liegend bei 8 bis 10 °C, höchstens 1 bis 2 Tage.';
const BENEFICIALS = [
  {key: 'persimilis', name: 'Phytoseiulus persimilis', kind: 'Raubmilbe', pests: ['spiderMites'], temp: [13, 27], rh: 70, amount: [2, 100], unit: 'Tiere', pack: 1000, repeat: 7, days: 14, visibleOnly: true,
    use: 'Etwa zwei Drittel direkt auf die Herde geben. Lebt nur von Spinnmilben, darum nicht vorbeugend.',
    keep: KEEP_MITES, scatter: 'Flasche langsam drehen, auf die befallenen Blätter streuen und ein paar Stunden in Ruhe lassen.',
    success: 'Leuchtend orangerote, tropfenförmige Milben laufen zwischen den Spinnmilben.'},
  {key: 'californicus', name: 'Neoseiulus californicus', kind: 'Raubmilbe', pests: ['spiderMites', 'broadMites'], temp: [13, 32], rh: 60, rhMin: 40, amount: [25, 125], unit: 'Tiere', pack: 1000, repeat: 7, days: 21, sachet: true, support: ['broadMites'],
    use: 'Wirkt langsamer als persimilis, hält aber länger durch. Lose Ware jede Woche ausbringen, mindestens fünfmal.',
    keep: KEEP_MITES, scatter: SCATTER,
    success: 'Kleine helle Milben laufen deutlich schneller als Spinnmilben.'},
  {key: 'swirskii', name: 'Amblyseius swirskii', kind: 'Raubmilbe', pests: ['thrips', 'whitefly', 'broadMites'], temp: [20, 32], rh: 60, amount: [25, 300], unit: 'Tiere', pack: 1000, repeat: 28, days: 21, sachet: true,
    use: 'Früh in der Blüte einsetzen, bevor die Pflanzen klebrig werden. Unter 18 °C wirkungslos.',
    keep: 'Dunkel und luftig bei 12 bis 14 °C, nicht im Kühlschrank.', scatter: SCATTER,
    success: 'Hellbraune, flinke Milben an den Blattadern. Langsame weiße Milben sind nur ihr Futter.'},
  {key: 'cucumeris', name: 'Neoseiulus cucumeris', kind: 'Raubmilbe', pests: ['thrips'], temp: [15, 30], rh: 70, amount: [50, 100], unit: 'Tiere', pack: 1000, repeat: 28, days: 21, sachet: true,
    use: 'Nur bei feuchter Luft sinnvoll. Im trockenen Zelt helfen Blautafeln und die Bodenraubmilbe mehr.',
    keep: 'Dunkel und luftig bei 10 bis 15 °C, nicht im Kühlschrank.', scatter: SCATTER,
    success: 'Hellbraune, flinke Milben an den Blattadern. Langsame weiße Milben sind nur ihr Futter.'},
  {key: 'scimitus', name: 'Stratiolaelaps scimitus', kind: 'Bodenraubmilbe', trade: 'Hypoaspis miles', pests: ['fungusGnats', 'thrips', 'rootAphids'], temp: [15, 30], soil: true, amount: [100, 300], unit: 'Tiere', pack: 1000, repeat: 42, days: 21, support: ['thrips', 'rootAphids'], slow: true,
    use: 'Wirkt langsam, aber wochenlang. Alle 6 bis 8 Wochen erneuern.',
    keep: 'Bei etwa 15 °C, nicht im Kühlschrank, höchstens 1 bis 2 Tage.', place: 'Auf das feuchte Substrat streuen, nicht untermischen. Untersetzer leer halten, stehendes Wasser verträgt sie nicht.',
    success: 'Kleine hellbraune Milben laufen über das Substrat, auf den Gelbtafeln kleben weniger Mücken.'},
  {key: 'feltiae', name: 'Steinernema feltiae', kind: 'SF-Nematoden', pests: ['fungusGnats'], temp: [8, 28], soil: true, dark: true, perLiter: [5000, 10000], perPot: .1, unit: 'Mio.', pack: 3, repeat: 14, twice: true, days: 14,
    packNote: 'Eine Packung (meist ab 3 Mio.) reicht für rund 250 Liter Substrat. Den Rest gleich auf die anderen Töpfe im Raum verteilen, er hält sich nicht.',
    use: 'Wirkt am schnellsten gegen Larven. Nach 14 Tagen mit einer neuen Packung wiederholen, dazwischen feucht halten. In den ersten 3 Tagen möglichst wenig ablaufen lassen.',
    keep: 'Im Kühlschrank bei 2 bis 6 °C. Angebrochene Packungen und angerührte Nematoden halten nicht.', place: 'Nur in klares Wasser mit 15 bis 20 °C rühren, nicht in Nährlösung. Feine Filter entfernen. Etwa 250 ml je Topf auf das feuchte Substrat gießen, dabei umrühren. Unten soll nichts herauslaufen. Muss gespült werden, dann vorher.',
    success: 'Nach 2 bis 3 Wochen sitzen unter einer Kartoffelscheibe deutlich weniger Larven.'},
  {key: 'chrysoperla', name: 'Chrysoperla carnea', kind: 'Florfliegenlarven', pests: ['aphids'], temp: [12, 35], amount: [5, 50], unit: 'Larven', pack: 350, repeat: 14, days: 14,
    use: 'Siedelt sich nicht an, daher nach 1 bis 2 Wochen nachsetzen. Haarige und klebrige Blätter bremsen die Larven.',
    keep: 'Bei 8 bis 10 °C, höchstens 1 bis 2 Tage.', scatter: 'Weit verteilt auf befallene Blätter geben, sonst fressen sich die Larven gegenseitig.',
    success: 'Graubraune Larven mit Zangen und ausgesaugte Läuse auf den Blättern.'},
  {key: 'matricariae', name: 'Aphidius matricariae', kind: 'Schlupfwespe', pests: ['aphids'], temp: [15, 28], amount: [4, 20], unit: 'Tiere', repeat: 7, days: 14, wasp: true, preventive: true,
    use: 'Vorbeugend in der Vegetation, mindestens dreimal. Gegen die Cannabisblattlaus wirkt sie nur schwach, andere Aphidius-Arten noch schwächer.',
    keep: 'Trocken und ruhig bei 8 bis 10 °C, höchstens 1 bis 2 Tage.', place: 'Behälter offen an einen schattigen, trockenen Platz stellen und stehen lassen.',
    success: 'Goldbraune, aufgeblähte Läuse sind schon parasitiert. Diese nicht entfernen.'},
  {key: 'aphidoletes', name: 'Aphidoletes aphidimyza', kind: 'Gallmücke', pests: ['aphids'], temp: [20, 30], amount: [1, 10], unit: 'Tiere', repeat: 7, days: 14, minHours: 15.5,
    use: 'Braucht lange Tage, ruht bei 12 Stunden Licht.',
    keep: 'Bei 10 bis 15 °C, höchstens 1 bis 2 Tage.', place: 'Flasche offen auf das Substrat stellen, nicht ausstreuen.',
    success: 'Kleine orange Larven sitzen zwischen den Läusen.'},
  {key: 'encarsia', name: 'Encarsia formosa', kind: 'Schlupfwespe', pests: ['whitefly'], temp: [20, 27], rh: 50, amount: [2, 3], unit: 'Tiere', repeat: 14, days: 21, wasp: true,
    use: 'Dreimal im Abstand von 1 bis 2 Wochen.',
    keep: 'Kärtchen bei 8 bis 10 °C, höchstens 1 bis 2 Tage.', place: 'Kärtchen tief und schattig in die Pflanze hängen, die Puppen nicht berühren.',
    success: 'Parasitierte Larven der Weißen Fliege werden schwarz.'},
  {key: 'orius', name: 'Orius', kind: 'Raubwanze', pests: ['thrips'], temp: [15, 35], amount: [.5, 10], unit: 'Tiere', repeat: 14, days: 56, minHours: 16,
    use: 'Nur bei langen Tagen sinnvoll, ruht in der Blüte. Braucht 8 bis 10 Wochen zum Aufbau und lohnt sich in kleinen Zelten kaum.',
    keep: 'Bei 10 bis 15 °C, höchstens 1 bis 2 Tage.', scatter: SCATTER,
    success: 'Braune, flinke Wanzen an den Triebspitzen.'}
];

/* Do not combine these beneficials. good: they complement each other. mild: one eats the other, but trials show no clear disadvantage
   or there are none outside the laboratory. All other pairs have no known conflict. */
const SPECIES_PAIRS = [
  {a: 'swirskii', b: 'aphidoletes', text: 'Die Raubmilbe frisst die Eier der Gallmücke.'},
  {a: 'cucumeris', b: 'aphidoletes', text: 'Die Raubmilbe frisst die Eier der Gallmücke.'},
  {a: 'swirskii', b: 'cucumeris', text: 'Beide fressen die Jungtiere der anderen Art und haben dieselbe Aufgabe. Eine davon reicht.'},
  {a: 'cucumeris', b: 'persimilis', text: 'Cucumeris frisst auch Eier und Jungtiere anderer Raubmilben.'},
  {a: 'cucumeris', b: 'californicus', text: 'Cucumeris frisst auch Eier und Jungtiere anderer Raubmilben.'},
  {a: 'orius', b: 'aphidoletes', mild: true, text: 'Orius frisst auch Larven der Gallmücke. Gegen Blattläuse wirkte das Paar im Versuch trotzdem nicht schlechter.'},
  {a: 'orius', b: 'encarsia', text: 'Orius frisst auch andere Nützlinge, vor allem wenn Thripse knapp werden.'},
  {a: 'orius', b: 'matricariae', text: 'Orius frisst auch andere Nützlinge, vor allem wenn Thripse knapp werden.'},
  {a: 'chrysoperla', b: 'aphidoletes', text: 'Florfliegenlarven fressen auch die Larven der Gallmücke. Besser nacheinander einsetzen.'},
  {a: 'chrysoperla', b: 'matricariae', mild: true, text: 'Florfliegenlarven fressen auch parasitierte Läuse. Es schlüpfen dann weniger Schlupfwespen.'},
  {a: 'swirskii', b: 'californicus', mild: true, text: 'Im Labor fressen beide die Jungtiere der anderen Art. Aus der Praxis ist kein Nachteil belegt.'},
  {a: 'persimilis', b: 'californicus', good: true, text: 'Persimilis räumt Herde schnell ab, californicus hält danach länger durch.'},
  {a: 'persimilis', b: 'swirskii', good: true, text: 'Eine Art gegen Spinnmilben, eine gegen Thripse und Weiße Fliege. Swirskii frisst zwar junge persimilis, im Versuch störte das kaum.'},
  {a: 'scimitus', b: 'feltiae', good: true, text: 'Nematoden wirken schnell gegen Larven, die Bodenraubmilbe bleibt wochenlang.'},
  {a: 'scimitus', b: 'cucumeris', good: true, text: 'Cucumeris frisst junge Thripslarven auf den Blättern, die Bodenraubmilbe die Puppen im Substrat.'},
  {a: 'scimitus', b: 'swirskii', good: true, text: 'Swirskii frisst junge Thripslarven auf den Blättern, die Bodenraubmilbe die Puppen im Substrat.'},
  {a: 'matricariae', b: 'aphidoletes', good: true, text: 'Am besten wirkt es, wenn die Schlupfwespe ein paar Tage vor der Gallmücke kommt.'}
];

/* ---------- Products against pests and mildew ---------- */

/* effects: [harm, days until a release, assumed] per species, "all" for every other one. One day means: once it has dried.
   Harm as in the tables of the plant protection services: 1 below 25 % losses, 2 up to 50 %, 3 up to 75 %, 4 above.
   assumed: "distance" if only the harm is documented, "harm" if neither is. Both are own precautions.
   poured: other effects when the product is poured into the substrate.
   group: mode of action. resist: see RESIST_TEXT. note: [title, text] shown whenever the product is chosen, risk puts it first.
   wet: only kills what gets wet. vapour: also harms when poured. idle: does not count as a change of the mode of action.
   mildew: used against mildew. drench: pests in the substrate it is proven against, unproven: why it is not.
   uptake: the roots take it up, so pouring ends this many days before the harvest.
   oily, living: groups for AGENT_PAIRS. The first match by name wins, so special products stand before general ones. */
const RESIST_TEXT = {none: 'kaum zu erwarten', possible: 'möglich', frequent: 'häufig', unknown: 'unklar'};
const AGENTS = [
  {key: 'traps', l: 'Klebetafeln', match: /gelbtafel|blautafel|klebe?tafel|leimtafel/i, group: 'Fallen', resist: 'none', idle: true, traps: true, effects: {all: [1, 0]}},
  {key: 'sulfur', l: 'Netzschwefel', match: /schwefel|sulfur|kumulus/i, group: 'Schwefel (FRAC M02, gegen Milben IRAC UN)', resist: 'none', mildew: true,
    effects: {all: [2, 1], scimitus: [1, 1], chrysoperla: [1, 1], persimilis: [4, 7], feltiae: [4, 14], encarsia: [4, 28]}},
  {key: 'azadirachtin', l: 'Azadirachtin', match: /azadirachtin|neem-?azal|spruzit\W*(neem|trauerm)|schädlingsfrei\W*neem/i, group: 'Azadirachtin (IRAC UN)', resist: 'possible', oily: true, drench: ['fungusGnats'], uptake: 14,
    effects: {all: [2, 1], swirskii: [1, 1], aphidoletes: [1, 1], scimitus: [1, 1], feltiae: [1, 0], cucumeris: [3, 7, 'distance'], chrysoperla: [3, 7, 'distance'], orius: [2, 7, 'distance']}},
  {key: 'neem', l: 'Neemöl', match: /neem/i, group: 'Neemöl (IRAC UNE)', resist: 'possible', oily: true, uptake: 14,
    unproven: 'Gereinigtes Neemöl enthält den wirksamen Stoff Azadirachtin nicht.',
    effects: {all: [3, 1], scimitus: [1, 1], feltiae: [1, 0], cucumeris: [3, 7, 'distance'], chrysoperla: [3, 7, 'distance'], orius: [3, 7, 'distance']}, poured: {feltiae: [3, 14]}},
  {key: 'pyrethrum', l: 'Pyrethrum', match: /spruzit|pyreth/i, group: 'Pyrethrine (IRAC 3A)', resist: 'frequent', oily: true,
    effects: {all: [4, 7], chrysoperla: [2, 7], scimitus: [2, 7], feltiae: [1, 0]}},
  {key: 'soap', l: 'Kaliseife', match: /kaliseife|schmierseife|neudosan/i, group: 'Kaliseife', resist: 'none', wet: true, effects: {all: [4, 1]}, poured: {feltiae: [4, 14]}},
  {key: 'bicarbonate', l: 'Kaliumhydrogencarbonat', match: /hydrogencarbonat|bicarbonat|backpulver|natron|kumar|vitisan/i, group: 'Kaliumhydrogencarbonat', resist: 'none', wet: true, mildew: true,
    effects: {all: [1, 1], persimilis: [2, 1], californicus: [2, 1], swirskii: [2, 1], cucumeris: [2, 1], orius: [3, 1], scimitus: [2, 1, 'harm'], feltiae: [2, 1, 'harm']}},
  {key: 'thuringiensis', l: 'Bacillus thuringiensis', match: /thuringiensis|israelensis|\bbti?\b|neudom|solbac|dipel|xentari/i, group: 'Bacillus thuringiensis (IRAC 11A)', resist: 'possible', living: true, drench: ['fungusGnats'], effects: {all: [1, 0]}},
  {key: 'subtilis', l: 'Bacillus subtilis', match: /bacillus|serenade/i, group: 'Bacillus subtilis', resist: 'none', living: true, mildew: true, effects: {all: [2, 1, 'harm'], feltiae: [1, 0]}},
  {key: 'garlic', l: 'Knoblauchsud', match: /knoblauch|garlic/i, group: 'Knoblauch (keine Gruppe festgelegt)', resist: 'unknown', effects: {all: [2, 7, 'harm']},
    note: ['Wirkung kaum belegt', 'Im Labor halfen starke Auszüge gegen Spinnmilben. Für selbst gekochten Sud fehlt ein Beleg.']},
  {key: 'purolyte', l: 'Purolyte', match: /purolyt|hypochlor/i, group: 'Desinfektionsmittel', resist: 'none', idle: true, effects: {all: [2, 7, 'harm'], feltiae: [3, 14]},
    note: ['Nicht zusammen mit Enzymen', 'Enzyme und nützliche Bakterien frühestens 2 Stunden danach geben, sonst werden sie mit zerstört.']},
  {key: 'nicotine', l: 'Nikotin', match: /nikotin|nicotin|tabak/i, group: 'Nikotin (IRAC 4B)', resist: 'possible', vapour: true,
    effects: {all: [4, 28, 'distance'], persimilis: [2, 28, 'harm'], californicus: [2, 28, 'harm'], swirskii: [2, 28, 'harm'], cucumeris: [2, 28, 'harm'], scimitus: [2, 28, 'harm'], feltiae: [4, 14]},
    risk: true, note: ['Sehr giftig, nicht verwenden', 'Es geht auch durch die Haut und hält sich Wochen in der Pflanze, auf Flächen sogar Monate. In der EU ist es im Pflanzenschutz nicht mehr zugelassen.']},
  {key: 'spinosad', l: 'Spinosad', match: /spinosad|spintor/i, group: 'Spinosyne (IRAC 5)', resist: 'frequent',
    effects: {all: [3, 14], persimilis: [4, 14], orius: [2, 14], matricariae: [3, 7], encarsia: [3, 7], feltiae: [4, 7], chrysoperla: [3, 7], aphidoletes: [1, 1], scimitus: [1, 1]}},
  {key: 'abamectin', l: 'Abamectin', match: /abamectin|vertimec/i, group: 'Avermectine (IRAC 6)', resist: 'frequent', effects: {all: [4, 14], scimitus: [2, 14], orius: [4, 21]}},
  {key: 'oil', l: 'Öl', match: /öl|oil|micula|promanal|paraffin/i, group: 'Öl', resist: 'none', wet: true, oily: true, effects: {all: [4, 1], scimitus: [1, 1], feltiae: [1, 0]}}
];

/* Pests in the substrate: [what a spray does there, what helps]. */
const SOIL_PESTS = {
  fungusGnats: ['Sprühen trifft höchstens fliegende Mücken.', 'Gegen die Larven im Substrat helfen Nematoden oder ein Bti-Mittel zum Gießen.'],
  rootAphids: ['Sprühen erreicht sie an den Wurzeln nicht.', '']
};

/* days: distance in both directions, one day means not on the same day. burns: damages the leaves, so only sprays count.
   a and b are keys of AGENTS or one of the groups oily and living. */
const AGENT_PAIRS = [
  {a: 'sulfur', b: 'oily', days: 30, burns: true, text: 'Schwefel und Öl zusammen können die Blätter verbrennen.'},
  {a: 'soap', b: 'pyrethrum', days: 1, text: 'Laut Etikett nicht miteinander mischen.'},
  {a: 'soap', b: 'oil', days: 1, text: 'Laut Etikett nicht miteinander mischen.'},
  {a: 'pyrethrum', b: 'oily', days: 1, text: 'Laut Etikett nicht miteinander mischen.'},
  {a: 'purolyte', b: 'living', days: 1, text: 'Purolyte tötet auch die nützlichen Bakterien.'}
];

const RESISTANCE_TIPS = [
  'Erst kontrollieren, dann behandeln. Spritzen nach festem Kalender fördert Resistenzen.',
  'Eine Wiederholung nach Etikett gehört dazu, sie trifft frisch geschlüpfte Tiere.',
  'Dieselbe Wirkung höchstens zweimal hintereinander, danach wechseln.',
  'Die Menge vom Etikett einhalten. Zu schwach dosiert überleben die unempfindlichsten Tiere.',
  'Zwei Mittel nur mischen, wenn das Etikett es ausdrücklich erlaubt.',
  'Nützlinge, Abbrausen und das Entfernen befallener Blätter machen nicht resistent.'
];

/* How to need fewer products in the first place. */
const COMBINE_TIPS = [
  'Vor dem Durchgang entscheiden: Nützlinge oder regelmäßig spritzen. Beides zusammen hebt sich auf.',
  'Vor dem Einsatz von Nützlingen eine Woche nicht spritzen, danach nur einzelne befallene Stellen.',
  'Bei jedem Befund zuerst von Hand: Blätter entfernen, abbrausen, Pflanze abseits stellen.',
  'Den Sprüher nach jedem Mittel mehrmals ausspülen, vor allem zwischen Öl und Schwefel.',
  'Zwischen zwei Durchgängen gründlich reinigen, damit keine unempfindlichen Tiere überleben.'
];

/* ---------- Prevention and powdery mildew ---------- */

/* No longer shown once the empty tent has been cleaned. */
const CLEAN_TIP = 'Alte Tütchen, Klebetafeln und Pflanzenreste entsorgen, danach gründlich reinigen.';

/* humidity: only in the vegetative phase, in flower moist air brings mould and mildew. */
const PREVENTION = {
  young: {l: 'Anzucht und Vegetation', humidity: 60, tips: ['Neue Pflanzen mit der Lupe prüfen, fremde Stecklinge mindestens zwei Wochen getrennt halten.', 'Tütchen schattig an ein Blatt hängen und nach 4 Wochen erneuern.', 'Vor dem Umzug ins Blütezelt kontrollieren, nur befallsfreie Pflanzen umstellen.'], species: ['scimitus', 'californicus']},
  early: {l: 'Blütewoche 1 und 2', tips: ['Tütchen jetzt aufhängen, später werden die Pflanzen klebrig.', 'Bodenraubmilben im Substrat erneuern.', 'Klebetafeln einmal pro Woche vergleichen.'], species: ['californicus', 'swirskii', 'scimitus']},
  middle: {l: 'Blütewoche 3 bis 5', tips: ['Alle 3 Tage kontrollieren, vor allem unten an den Blattunterseiten.', 'Ab Blütewoche 4 nicht mehr in die Blüten sprühen.', 'Nützlinge nur noch bei einem Befund einsetzen, auf Blättern bis 4 Wochen vor der Ernte.'], species: []},
  late: {l: 'Ab Blütewoche 6', tips: ['Nichts mehr auf die Blüten sprühen oder streuen.', 'Befallene Blätter entfernen und in einer Tüte entsorgen.', 'Stark befallene Pflanzen später getrennt trocknen.'], species: []},
  empty: {l: 'Leeres Zelt', tips: [CLEAN_TIP, 'Möglichst zwei Wochen leer lassen, vier sind besser.', 'Substrat nach Thripsen, Trauermücken oder Wurzelläusen nicht wiederverwenden.'], species: []}
};

const MILDEW_STEPS = {
  young: {l: 'Vegetation', steps: ['Befallene Blätter in eine Tüte schneiden und entsorgen.', 'Danach wöchentlich mit Kaliumhydrogencarbonat oder Bacillus subtilis behandeln.', 'Dichte Stellen auslichten und Luft im Bestand bewegen.']},
  early: {l: 'Blütewoche 1 bis 3', steps: ['Befallene Blätter in eine Tüte schneiden und entsorgen.', 'Kaliumhydrogencarbonat oder Bacillus subtilis zuerst an einem Blatt testen, dann wöchentlich anwenden.', 'Keinen Schwefel mehr auf die Blüten bringen.']},
  late: {l: 'Ab Blütewoche 4', steps: ['Nicht mehr in die Blüten sprühen.', 'Befallene Blätter entfernen und die Luft im Bestand bewegen.', 'Bei starkem Befall die Pflanze herausnehmen, bevor andere angesteckt werden.']},
  harvest: {l: 'Ernte', steps: ['Befallene Blüten entsorgen. Nicht rauchen und nicht verarbeiten.', 'Befallene Pflanzen getrennt trocknen und das Zelt danach gründlich reinigen.']}
};

/* Results of trials on cannabis, most useful first. */
const MILDEW_TREATMENTS = [
  {l: 'Kaliumhydrogencarbonat', when: 'Bei sichtbarem Befall', text: 'Wirkte in allen drei Versuchen einer Cannabis-Studie, in einem weiteren mit 3 g/L. Einmal pro Woche auf die Blätter, ab Blütewoche 4 nicht mehr in die Blüten.'},
  {l: 'Bacillus subtilis', when: 'Vorbeugend und bei frühem Befall', text: 'Der Stamm QST 713 wirkte bei wöchentlicher Anwendung etwa so gut wie Kaliumhydrogencarbonat.'},
  {l: 'Staudenknöterich-Extrakt', when: 'Vor allem vorbeugend', text: 'Wirkte ebenfalls in allen drei Versuchen. Auf schon befallenen Blättern ist er schwächer.'},
  {l: 'Silizium', when: 'Vorbeugend in der Vegetation', text: 'Wöchentlich gesprüht senkte es den Befall deutlich. In der Blüte zeigte sich kein Effekt.'},
  {l: 'Schwefel', when: 'Nur in der Vegetation', text: 'Wirkt vorbeugend, gehört aber nicht auf Blüten. Zu Neemöl und anderen Ölen 30 Tage Abstand halten, sonst können die Blätter verbrennen.'},
  {l: 'Wasserstoffperoxid', when: 'Unsicher', text: 'Half nur in einem Teil der Versuche. Nicht darauf verlassen.'}
];
