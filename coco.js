/* Knowledge articles about growing in coco: fixed texts that work offline and store nothing.
   Numbers for the own tents are calculated from the entries on this device, none of them stand in this file.
   Sources, calculation and deviations: docs/coco-anbau.md */

/* Grown plants use this many liters per square meter and day. */
const COCO_USE = [4, 6];
/* The estimate fits once the plants fill the tent, from about this week of flowering on. */
const COCO_GROWN = 3;
/* A pot is due when it is this much lighter than after the last feed, in kg per liter of pot: 2 to 2.5 kg for 11 L. */
const COCO_DUE = [0.18, 0.23];
/* 15 to 20 % of every feed run off, so it takes more than the weight that is missing. */
const COCO_RUNOFF = 0.175;

const cocoCard = html => `<div class="card">${html}</div>`;
const cocoSteps = items => `<ol class="know-list">${items.map(item => `<li>${item}</li>`).join('')}</ol>`;
const cocoNote = text => `<p class="muted small">${text}</p>`;
const cocoFacts = pairs => `<dl>${pairs.map(([term, text]) => `<dt>${term}</dt><dd>${text}</dd>`).join('')}</dl>`;
/* Tables with words instead of numbers: cells wrap and start on the left. */
const cocoTable = (head, rows) => `<div class="know-words">${knowledgeTable(head, rows)}</div>`;
/* „2,5 kg“, „11-L-Topf“, „10-fach“ and „Drain-EC“ stay on one line. */
const keepTogether = html => html.replace(/(\d) (kg|g|L|mg\/L|[µm]S\/cm|mm|cm|%|°C|€)(?!\p{L})/gu, '$1\u00a0$2').replace(/[\d–]+-L-\p{L}+|\d+-fach|Drain-(?:EC|pH)|pH-(?:Sonde|Stift)/gu, '<span class="nowrap">$&</span>');

/* The same frame for every article: short answer, sections, background that opens on demand, where to read on, sources. */
function cocoArticle({lead, sections, folds = [], more, sources, date = '23.12.2026'}) {
  return keepTogether(`<div class="card know-lead"><b>Kurz gesagt</b>${lead.map(text => `<p>${text}</p>`).join('')}</div>
    ${sections.filter(([, html]) => html).map(([title, html]) => `<div class="h2">${title}</div>${html}`).join('')}
    ${folds.map(([title, html]) => `<details class="card"><summary><span class="grow1">${title}</span></summary>${html}</details>`).join('')}
    <div class="h2">Weiterlesen</div><div>${knowledgeRows(more)}</div>
    <details class="card know-sources"><summary><span class="grow1">Quellen</span></summary>${knowledgeList(sources)}${cocoNote('Links brauchen Internet, der Artikel selbst geht auch offline.')}</details>
    <p class="muted small know-date">Stand ${date}</p>`);
}

/* ---------- Coco verstehen ---------- */

function cocoBasicsArticle() {
  return cocoArticle({
    lead: [
      'Coco speichert Wasser und Luft, aber kaum Nährstoffe. Was die Pflanze braucht, kommt mit jeder Gabe.',
      'Drei Gewohnheiten halten das stabil: nach Topfgewicht gießen, immer etwas ablaufen lassen und einmal pro Woche den Ablauf messen.',
    ],
    sections: [
      ['Fünf Regeln', cocoCard(cocoSteps([
        '<b>Immer mit Dünger gießen.</b> So machst du es schon. Klares Wasser liefert der Pflanze in Coco fast nichts.',
        '<b>Calcium und Magnesium in jede Gabe.</b> Coco hält beides fest und gibt dafür Kalium ab. Peters enthält kein Calcium, deshalb gehören Core und Bittersalz immer dazu.',
        '<b>pH 5,8 bis 6,0.</b> Steigt er im Topf über 6,5, fehlt zuerst Eisen.',
        '<b>15 bis 20 % unten ablaufen lassen.</b> Das nimmt altes Salz mit. Den Ablauf danach absaugen.',
        '<b>Nach Gewicht gießen, nicht nach Kalender.</b> Der Topf soll leichter werden, aber nie ganz austrocknen.',
      ]))],
      ['Zielwerte', cocoCard(cocoTable(['Wert', 'Gabe', 'Ablauf (Drain)'], [
        ['pH', '5,8–6,0', '5,5–6,5'],
        ['EC', 'laut Düngeplan', `bis ${fmtN(DRAIN_RAISED, 0)} darüber`],
        ['Menge', 'fehlendes Gewicht mal 1,2', '15–20 %'],
      ]) + cocoNote(`EC in µS/cm. Liegt der Ablauf mehr als ${fmtN(DRAIN_FLUSH, 0)} über der Gabe, spülen. Das Wasser soll etwa 20 °C haben.`))],
      ['Was meist schiefgeht', cocoCard(knowledgeList([
        '<b>Zu lange Pausen.</b> Die Pflanze trinkt das Wasser, ein Teil des Salzes bleibt. Der Rest im Topf wird immer stärker.',
        '<b>Zu wenig Ablauf.</b> Dann sammelt sich Salz, auch wenn die Gabe selbst schwach ist.',
        '<b>Nach dem Umtopfen zu früh gießen.</b> Im nassen Topf fehlt den Wurzeln Luft.',
        '<b>Einzelne Nährstoffe nachkippen.</b> Oft liegt es an pH, Salz oder Wasser und nicht am Dünger.',
      ]))],
    ],
    folds: [
      ['Bringt mehr Dünger mehr Ertrag?', `<p>Nur bis zu einer gewissen Stärke. Plagron geht in Coco bis EC 2600, Athena bis 3000. In einem ${knowledgeLink('https://www.frontiersin.org/articles/10.3389/fpls.2025.1433985/full', 'Versuch')} brachte EC 4000 aber nicht mehr Blüten als EC 2000. Die Pläne hier in der App bleiben deshalb darunter.</p>
        <p>Ein PK-Booster ist auch nicht nötig. Peters oder Athena und dein pH-Minus bringen in der Blüte zusammen rund 45 bis 60 mg/L Phosphor. Im selben Versuch reichten 15, eine ${knowledgeLink('https://pmc.ncbi.nlm.nih.gov/articles/PMC8320666/', 'andere Studie')} rät zu mindestens 30.</p>`],
    ],
    more: ['coco-rhythmus', 'mischen'],
    sources: [
      `Coco hält Calcium und Magnesium fest: ${knowledgeLink('https://www.canna-uk.com/articles/how-use-coco-coir-concept', 'CANNA')}`,
      `pH-Bereich und Eisen: ${knowledgeLink('https://www.cannabisbusinesstimes.com/article/new-research-results-optimal-ph-for-cannabis', 'NC State University')}`,
      `Ablauf 10 bis 20 % und Drain-EC: ${knowledgeLink('https://ask.ifas.ufl.edu/publication/HS1274/pdf', 'University of Florida')}`,
      `Stärke laut Hersteller: ${knowledgeLink('https://cdn.shopify.com/s/files/1/0362/2010/8933/files/100-coco-grow-schedule-en.pdf', 'Plagron')} und ${knowledgeLink('https://cdn.shopify.com/s/files/1/0910/5912/6550/files/Athena_Pro_And_Blended_Hand_Watering_SOP.pdf?v=1740548816', 'Athena')}`,
    ],
  });
}

/* ---------- Gießmenge und Rhythmus ---------- */

const everyDays = days => days === 1 ? 'jeden Tag' : `alle ${days} Tage`;

/* Earliest and latest time to water: two hours after lights on until two hours before lights off. */
function wateringHours(env) {
  const hours = env.lightOn && env.lightOff ? lightHours(env) : 0;
  const shift = (time, by) => { const [hour, minute] = time.split(':'); return `${String((Number(hour) + by + 24) % 24).padStart(2, '0')}:${minute}`; };
  return hours > 4 && hours < 24 ? `${shift(env.lightOn, 2)} bis ${shift(env.lightOff, -2)} Uhr` : '';
}

/* Feeding every day, every two and every three days: what a pot loses until then and how much has to be mixed for all of them.
   best is the longest gap that can still work, gap the average of the last two weeks. */
function cocoRhythm(env) {
  const {pots, size, mixed} = potVolume(env), area = tentArea(env);
  const fed = [...new Set(recentLogs(env).filter(isFeed).map(log => log.date.slice(0, 10)))];
  const gap = fed.length > 2 ? Math.round(dayDiff(fed.at(-1), fed[0]) / (fed.length - 1)) : null;
  if (!area || !size) return {env, gap, rows: []};
  const limit = COCO_DUE[1] * size, mixFor = days => COCO_USE.map(use => use * area * days / (1 - COCO_RUNOFF));
  const rows = [1, 2, 3].map(days => {
    const lost = COCO_USE.map(use => use * area * days / pots);
    return {days, lost, mix: mixFor(days), fit: lost[1] <= limit ? 'ja' : lost[0] <= limit ? 'vielleicht' : 'eher nicht'};
  });
  const each = pourStats(recentLogs(env).filter(log => isFeed(log) && !isFlush(log) && log.water?.amount > 0)).each;
  const given = each && {each, total: each * pots, expected: gap ? mixFor(gap) : null};
  return {env, gap, rows, size, limit, pots, mixed, given, best: rows.filter(row => row.fit !== 'eher nicht').at(-1)?.days ?? 0};
}

const cocoTents = () => envs().filter(env => env.kind !== 'dry' && !isDomeEnv(env) && (!env.medium || env.medium === 'Coco') && tentConditions(env).flowerWeek >= COCO_GROWN).map(cocoRhythm);

/* The entered amounts next to the estimate. What runs off at the bottom decides, not the estimate. */
function cocoGivenText({given, gap}) {
  if (!given) return '';
  const {each, total, expected} = given;
  const verdict = !expected ? '' : ` Gerechnet wären es für ${gap === 1 ? 'einen Tag' : `${gap} Tage`} ${rng(expected, ' L', 0)}. ${total < expected[0] * .95 ? 'Du gibst weniger. Läuft unten trotzdem etwas ab, passt deine Menge.' : total > expected[1] * 1.05 ? 'Du gibst mehr. Läuft unten viel ab, reicht weniger.' : 'Das passt zusammen.'}`;
  return `<p data-coco-given><b>Deine Gießmenge:</b> zuletzt im Schnitt ${fmtN(each)} L je Topf, zusammen etwa ${fmtN(total, 0)} L.${verdict}</p>`;
}

function cocoTentCard({env, gap, rows, size, limit, pots, mixed, best, given}) {
  const frame = html => `<div class="card" data-coco-tent="${esc(env.id)}"><b data-user-text>${esc(env.name)}</b>${html}</div>`;
  if (!rows.length) return frame('<p>Trag die Zeltgröße und bei den Pflanzen die Topfgröße ein. Dann rechnet die App hier mit deinen Töpfen.</p>');
  const hours = wateringHours(env), long = gap > best;
  return frame(`<p>${pots === 1 ? 'Ein Topf' : `${pots} Töpfe`} mit ${mixed ? 'im Schnitt ' : ''}${fmtN(size)} L${gap ? `, zuletzt etwa ${everyDays(gap)} gedüngt` : ''}.</p>
    ${needsFlush(env) ? '<p><b>Zuerst spülen.</b> Der Drain-EC ist zu hoch. Danach zählt der Abstand:</p>' : ''}
    ${knowledgeTable(['Abstand', 'Topf verliert', 'Du mischst', 'Passt?'], rows.map(row => [row.days === 1 ? '1 Tag' : `${row.days} Tage`, rng(row.lost, ' kg'), rng(row.mix, ' L', 0), row.fit]), best - 1)}
    ${cocoGivenText({given, gap})}
    <p>${long ? 'Dein Abstand ist für diese Töpfe eher zu lang. ' : ''}Wieg einen Topf nach dem Gießen und wieder vor der nächsten Gabe. Fehlen dann mehr als ${fmtN(limit)} kg, gieß ${!best ? 'zweimal am Tag' : long ? everyDays(best) : 'früher'}.</p>
    ${hours ? `<p>Gute Zeit zum Gießen: <span class="nowrap">${hours}</span></p>` : ''}`);
}

function cocoRhythmArticle() {
  const tents = cocoTents();
  return cocoArticle({
    lead: [
      'Ein 11-L-Topf ist dran, wenn er 2 bis 2,5 kg leichter ist als direkt nach der letzten Gabe. In der Hauptblüte ist das rechnerisch nach ein bis zwei Tagen so weit.',
      'Drei Tage können dann zu lang sein. Das Salz im Topf wird stärker und der Drain-EC steigt.',
    ],
    sections: [
      [tents.length > 1 ? 'Deine Blühzelte' : 'Dein Blühzelt', tents.length ? `<div class="know-stack">${tents.map(cocoTentCard).join('')}</div>${cocoNote(`Geschätzt mit ${rng(COCO_USE, ' L', 0)} je m² und Tag für ausgewachsene Pflanzen, gegen Ende der Blüte ist es oft weniger. „Du mischst“ enthält 15 bis 20 % Ablauf. Die Waage ist genauer als diese Rechnung.`)}` : ''],
      ['Einen Topf wiegen', cocoCard(`<div class="know-scale"><span><b>unter 2 kg</b>warten</span><span data-due><b>2 bis 2,5 kg</b>gießen</span><span data-late><b>mehr</b>zu trocken</span></div>
        ${cocoNote('So viel leichter ist der 11-L-Topf. Für andere Größen gelten etwa 200 g je Liter Topf.')}${cocoSteps([
        'Nach dem Gießen abtropfen lassen und einen Topf wiegen.',
        'Vor der nächsten Gabe denselben Topf noch einmal wiegen.',
        'Mit der Skala vergleichen und den Abstand anpassen.',
        'Das volle Gewicht jede Woche neu messen, weil auch die Pflanze schwerer wird.',
      ])}<p><b>Mit gespanntem Netz</b> lässt sich der Topf nicht hochheben. Stell vorher eine flache Waage unter einen Topf oder kipp ihn leicht an und merk dir, wie er sich anfühlt.</p>`)],
      ['Wie viel gießen?', cocoCard('<p><b>Fehlendes Gewicht mal 1,2.</b> Fehlen 2 kg, gibst du 2,4 L. Davon laufen rund 0,4 L unten ab, das sind die 15 bis 20 %.</p><p>Kommt unten nichts heraus, war es zu wenig. Dann weitergießen.</p>')],
      ['Abstand je Phase', cocoCard(cocoTable(['Phase', '11-L-Topf'], [
        ['Frisch umgetopft', 'erst bei 2 kg weniger, oft nach mehreren Tagen'],
        ['Wachstum', 'alle 2–4 Tage'],
        ['Blüte W1–2', 'alle 2–3 Tage'],
        ['Blüte W3–6', 'alle 1–2 Tage'],
        ['Blüte ab W7', 'nach Gewicht, oft wieder länger'],
      ]) + cocoNote('Gerechnet für etwa vier Töpfe je m². Stehen sie enger, dauert es länger, weil sich mehr Töpfe dieselbe Fläche teilen.'))],
      ['Beim Gießen', cocoCard(knowledgeList([
        '<b>Langsam und in zwei Runden</b>, rund um den ganzen Topf. So saugt sich auch trockenes Coco wieder voll.',
        '<b>Bei Licht.</b> Frühestens zwei Stunden nach Licht an, spätestens zwei Stunden vor Licht aus.',
        '<b>Töpfe erhöht stellen</b> und den Ablauf absaugen. Kein Topf soll darin stehen.',
        '<b>Wasser mit etwa 20 °C.</b> Im Winter den Tank schon am Vortag mit Wasser füllen.',
        '<b>Öfter heißt nicht stärker.</b> Der EC bleibt wie im Plan. Nutzt du eine Dünge-Erinnerung, stell sie auf den neuen Abstand.',
      ]))],
    ],
    folds: [
      ['Warum nicht länger warten?', knowledgeList([
        '<b>Das Salz wird stärker.</b> Fehlt ein Drittel des Wassers, ist der Rest im Topf rechnerisch 1,5-mal so stark. Bei der Hälfte ist er doppelt so stark.',
        `<b>Gemüse verlor Ertrag.</b> In einem ${knowledgeLink('https://revistas.ucr.ac.cr/index.php/ragromeso/article/view/3716', 'Versuch in Coco')} brachten Tomaten und Paprika 16 bis 17 % weniger, wenn der Topf vor jedem Gießen ein Drittel seines Wassers verlor statt ein Zehntel.`,
        `<b>Bei Cannabis ist das Bild gemischt.</b> In einer ${knowledgeLink('https://atrium.lib.uoguelph.ca/items/7d550060-3f70-40c8-bb25-610f8af0741c', 'Masterarbeit')} brachte Gießen alle drei Tage fast so viel wie alle ein bis zwei Tage. In einem ${knowledgeLink('https://www.biorxiv.org/content/10.1101/2025.02.16.638548.full.pdf', 'anderen Versuch')} kostete dauernder Wassermangel in der Blüte Ertrag. Deshalb zählt dein Topfgewicht und nicht die Zahl der Tage.`,
        '<b>Zu oft ist auch nicht gut.</b> Ein dauernd nasser Topf hat zu wenig Luft für die Wurzeln.',
      ])],
      ['Und wenn es nur alle drei Tage geht?', `<p>Alle zwei statt alle drei Tage sind rund zehn Tanks mehr je Blüte. Mit Peters und Core kostet das etwa 3 €.</p>
        <p>Passt das nicht in deinen Alltag, helfen beim nächsten Durchgang Töpfe mit 15 bis 20 L oder eine Tropfbewässerung. Bis dahin so viel gießen, dass wirklich 15 bis 20 % ablaufen.</p>`],
    ],
    more: ['mischen', 'coco-topf'],
    sources: [
      `4 bis 6 L je m² und Tag, Uhrzeit und Wassertemperatur: ${knowledgeLink('https://www.canna-uk.com/articles/using-canna-coco', 'CANNA')}. Dort wird in Coco täglich gegossen.`,
      `Topf anheben statt Kalender: ${knowledgeLink('https://www.cannabisbusinesstimes.com/columns/cultivation-matters/news/15826478/are-you-watering-your-cannabis-plants-too-much-too-little', 'NC State University')}`,
      `Coco etwa alle zwei Tage: ${knowledgeLink('https://www.greenhousegrower.com/production/how-to-calculate-water-use-and-transpiration-rates-for-indoor-cannabis-cultivation/', 'Greenhouse Grower')}`,
      `Verbrauch im Wachstum: ${knowledgeLink('https://pmc.ncbi.nlm.nih.gov/articles/PMC11190854', 'Studie von 2024')}`,
      `Wie viel Wasser Coco leicht abgibt: ${knowledgeLink('https://revistas.ucr.ac.cr/index.php/ragrocost/article/view/11691', 'Universität Costa Rica')}. ${knowledgeLink('https://www.budtrainer.com/blogs/learn/how-often-to-water-cannabis', 'BudTrainer')}, ein Händler, gießt nach rund einem Viertel des Topfvolumens.`,
      `Austrocknen macht die Lösung stärker: ${knowledgeLink('https://www.rxgreentechnologies.com/blog/drybacks-coco-coir-cannabis/', 'RX Green, Hersteller von Dünger')}`,
      `Seltenes Gießen treibt den Drain-EC hoch: ${knowledgeLink('https://ask.ifas.ufl.edu/publication/HS1274/pdf', 'University of Florida')}`,
    ],
  });
}

/* ---------- Töpfe füllen und umtopfen ---------- */

function cocoPotArticle() {
  return cocoArticle({
    lead: [
      'Einmal gründlich angießen, dann warten. Erst wenn der 11-L-Topf etwa 2 kg leichter ist, kommt die nächste Gabe.',
      'In dieser Zeit wachsen die Wurzeln in das frische Coco. Im dauernd nassen Topf fehlt ihnen dafür die Luft.',
    ],
    sections: [
      ['Wann umtopfen?', cocoCard(cocoFacts([
        ['Vom Eazy Plug in 1–2 L', 'Sobald Wurzeln aus dem Plug schauen.'],
        ['Von 1–2 L in 11 L', 'Sobald der Ballen zusammenhält und außen helle Wurzeln zeigt.'],
      ]) + '<p>Diese zwei Topfgrößen reichen. Ein weiterer Zwischentopf bringt meist nur Arbeit.</p>')],
      ['Topf füllen', cocoCard(cocoSteps([
        'Coco auflockern und locker einfüllen. Nicht festdrücken, nur einmal aufstoßen. Oben 2 bis 3 cm Rand lassen.',
        'Ein Loch in der Größe des alten Topfs formen, die Pflanze einsetzen und leicht andrücken.',
        'Mit Nährlösung angießen, bis unten etwas herausläuft. pH 5,8.',
        'Abtropfen lassen, einen Topf wiegen und das Gewicht notieren.',
      ]) + `<p>Ein 50-L-Sack füllt vier 11-L-Töpfe. Plagron Coco musst du laut Händler nicht einweichen oder vorspülen. Dünger ist aber keiner drin, deshalb nie nur mit Wasser angießen.</p>`)],
      ['Wie stark ist die erste Gabe?', cocoCard(cocoFacts([
        ['Im 1–2-L-Topf', 'Wie „Bewurzelte Stecklinge“ im Düngeplan, je nach Plan EC 900 bis 1200.'],
        ['Im 11-L-Topf', 'Wie die letzte Gabe davor. Beim Umtopfen nicht auch noch die Stärke erhöhen.'],
      ]))],
      ['Die ersten Tage danach', cocoCard(knowledgeList([
        '<b>Nicht nach Kalender gießen.</b> Bis 2 kg fehlen, dauert es am Anfang oft mehrere Tage.',
        '<b>Blätter hängen, der Topf ist schwer?</b> Nicht nachgießen. Am ersten Tag ist das normal.',
        '<b>Nur der alte Ballen ist trocken?</b> Dann reichen 0,3 bis 0,5 L rund um den Stiel.',
        '<b>Der erste Drain-pH darf höher sein.</b> Frisches Plagron Coco hat pH 6,1 bis 7,4.',
      ]))],
    ],
    folds: [
      ['Eazy Plugs vorbereiten', knowledgeList([
        'In Wasser mit pH 5,8 vollsaugen und abtropfen lassen. Nicht ausdrücken.',
        'Nie im Wasser stehen lassen.',
        'Bei Stecklingen nach drei Tagen das erste Mal nachfeuchten. Nach sieben bis neun Tagen sind sie laut Hersteller so weit.',
      ])],
      ['Woran du gutes Coco erkennst', '<p>Auf der Packung steht „gepuffert“. Nur gewaschenes Coco ist zwar salzarm, hält aber anfangs Calcium und Magnesium zurück. Das betrifft vor allem billige Ziegel.</p>'],
    ],
    more: ['dome', 'coco-rhythmus'],
    sources: [
      `Locker füllen und schwach beginnen: ${knowledgeLink('https://floraflex.com/blogs/floraflex-media/coco-transplant-day-fluff-pre-wet-ec-targets', 'FloraFlex, Händler')}`,
      `Zwei Topfgrößen: ${knowledgeLink('https://www.cannabisbusinesstimes.com/article/4-tips-pot-cannabis-crop-container-selection', 'Cannabis Business Times')}`,
      `Plagron Coco ohne Einweichen: ${knowledgeLink('https://growershouse.co.uk/products/plagron-cocos-premium-50l-plt-60', 'Growers House')}, pH und Pufferung: ${knowledgeLink('https://www.growmart.eu/Plagron-Cocos-50-Liter_1', 'Growmart')}`,
      `Kleine Pflanze im großen Topf: ${knowledgeLink('https://www.growweedeasy.com/?p=14667', 'GrowWeedEasy')}`,
      `Eazy Plug: ${knowledgeLink('https://cdn.shopify.com/s/files/1/0200/5036/files/EazyPlug_Instructions.pdf', 'Anleitung für Stecklinge')}`,
      `Gewaschen oder gepuffert: ${knowledgeLink('https://www.greenhousegrower.com/?p=180860', 'Greenhouse Grower')}`,
    ],
  });
}

/* ---------- Blätter lesen ---------- */

/* where: where on the plant it starts. The pictures are own drawings, no photos. */
const LEAF_SIGNS = [
  {key: 'edges', picture: 'pests/edges', title: 'Gelbe oder braune Ränder', tile: 'Braune Ränder', where: 'Untere Blätter zuerst',
    cause: 'Zu viel Salz im Topf oder zu lange trocken. Seltener fehlt Kalium.', check: 'Drain-EC und Topfgewicht.',
    todo: () => knowledgeList([
      `<b>Drain-EC mehr als ${fmtN(DRAIN_RAISED, 0)} über der Gabe:</b> 15 bis 20 % ablaufen lassen und 10 % schwächer mischen. Ab ${fmtN(DRAIN_FLUSH, 0)} spülen.`,
      '<b>Topf sehr leicht:</b> öfter gießen.',
      '<b>Beides in Ordnung:</b> die Stärke am Zelt um 5 bis 10 % erhöhen.',
    ])},
  {key: 'tips', picture: 'leaves/tips', title: 'Braune Spitzen', tile: 'Braune Spitzen', where: 'Viele Blätter, der Rest ist grün',
    cause: 'Der Dünger ist etwas zu stark.', check: 'Drain-EC und EC der letzten Gabe.',
    todo: () => 'Sind es nur die äußersten Spitzen, nicht weiter erhöhen und beobachten. Werden es mehr, 10 % schwächer mischen.'},
  {key: 'between', picture: 'leaves/between', title: 'Gelb zwischen grünen Adern', tile: 'Gelb zwischen den Adern', where: 'Untere Blätter',
    cause: 'Magnesium fehlt oder kommt nicht an.', check: 'Drain-pH und ob in jeder Gabe Bittersalz war.',
    todo: () => 'pH der Gabe auf 5,8 bis 6,0 einstellen und das Bittersalz wie im Plan geben. Nicht zusätzlich dosieren.'},
  {key: 'young', picture: 'leaves/young', title: 'Junge Blätter gelb, Adern grün', tile: 'Junge Blätter gelb', where: 'Oben, an den Triebspitzen',
    cause: 'Eisen kommt nicht an. Meist ist der pH im Topf über 6,5 oder der Topf dauernd nass.', check: 'Drain-pH und Topfgewicht.',
    todo: () => 'pH der Gabe auf 5,8 einstellen und den Topf leichter werden lassen. Wer Core durch Kalksalpeter ersetzt, braucht Eisenchelat dazu.'},
  {key: 'spots', picture: 'leaves/spots', title: 'Braune Flecken mit gelbem Rand', tile: 'Braune Flecken', where: 'In der Blüte untere große Blätter, im Wachstum neue Blätter',
    cause: 'Calcium fehlt oder kommt nicht an. Auch Schädlinge und Pilze machen Flecken.', check: 'Blattunterseite mit der Lupe, Drain-pH und ob in jeder Gabe Core war.',
    todo: () => 'Core nie weglassen und regelmäßig gießen. Alte Flecken bleiben, wichtig ist, dass keine neuen kommen.'},
  {key: 'even', picture: 'leaves/even', title: 'Ganzes Blatt gleichmäßig gelb', tile: 'Ganzes Blatt gelb', where: 'Untere Blätter',
    cause: 'Stickstoff fehlt. In den letzten Wochen vor der Ernte ist das normal.', check: 'Blütewoche und Drain-EC.',
    todo: () => 'Vor Blütewoche 7 und bei normalem Drain-EC die Stärke um 5 bis 10 % erhöhen. Danach nichts mehr ändern.'},
  {key: 'droop', picture: 'leaves/droop', title: 'Hängende Blätter', tile: 'Hängt', where: 'Die ganze Pflanze',
    cause: 'Zu nass oder zu trocken. Im Dunkeln hängen Blätter oft etwas, das ist normal.', check: 'Topfgewicht.',
    todo: () => 'Topf schwer: warten, bis er leichter ist. Topf leicht: langsam und in zwei Runden gießen.'},
  {key: 'claw', picture: 'leaves/claw', title: 'Dunkelgrün, Spitzen nach unten gekrallt', tile: 'Dunkel, gekrallt', where: 'Oft die ganze Pflanze',
    cause: 'Zu viel Stickstoff oder insgesamt zu stark gedüngt. Auch ein dauernd nasser Topf kann so aussehen.', check: 'Topfgewicht, EC der letzten Gabe und Drain-EC.',
    todo: () => '10 % schwächer mischen und eine Woche beobachten. Gekrümmte Blätter bleiben so.'},
  {key: 'curl', picture: 'leaves/curl', title: 'Ränder nach oben gerollt', tile: 'Nach oben gerollt', where: 'Oben, nah an der Lampe',
    cause: 'Zu warm, zu trockene Luft oder zu wenig Wasser.', check: 'Temperatur an den Triebspitzen und Topfgewicht.',
    todo: () => 'Abluft erhöhen, sonst Lampe höher hängen oder dimmen. Leichte Töpfe gießen.'},
  {key: 'pale', picture: 'leaves/pale', title: 'Oben ausgebleicht', tile: 'Oben ausgebleicht', where: 'Triebspitzen direkt unter der Lampe',
    cause: 'Zu viel Licht. Die Spitzen werden hellgelb bis weiß, der Rest bleibt grün.', check: 'Abstand zur Lampe und ob sie kürzlich heller gestellt wurde.',
    todo: () => 'Lampe höher hängen oder etwa 10 % dunkler stellen. Ausgebleichte Stellen werden nicht wieder grün.'},
  {key: 'bronze', picture: 'leaves/bronze', title: 'Dunkle, bronzefarbene Flecken', tile: 'Dunkle Flecken', where: 'Untere Blätter',
    cause: 'Selten fehlt Phosphor. Violette Stiele allein sind meist nur die Sorte oder Kälte.', check: 'Drain-pH, Temperatur am Topf und Blattunterseite.',
    todo: () => 'pH der Gabe auf 5,8 bis 6,0 einstellen und den Topf nicht auf kalten Boden stellen. Keinen PK-Booster geben.'},
  {key: 'twisted', picture: 'leaves/twisted', title: 'Junge Blätter klein und verdreht', tile: 'Klein und verdreht', where: 'Triebspitzen',
    cause: 'Weichhautmilben oder zu wenig Calcium.', check: 'Triebspitzen mit dem Mikroskop und ob in jeder Gabe Core war.',
    todo: () => 'Erst Milben ausschließen. Danach Core wie im Plan geben und regelmäßig gießen.'},
];

function cocoLeavesArticle() {
  const sign = ({key, picture, title, where, cause, check, todo}) => `<details class="card" data-leaf="${key}"><summary><img class="pest-picture" src="assets/${picture}.svg" width="56" height="56" alt=""><span class="grow1">${title}<span class="know-teaser">${where}</span></span></summary>
    <dl><dt>Meist</dt><dd>${cause}</dd><dt>Prüfen</dt><dd>${check}</dd><dt>Tun</dt><dd>${todo()}</dd></dl></details>`;
  return cocoArticle({
    lead: [
      'Erst messen, dann handeln. Viele Zeichen kommen von Salz, pH oder Wasser, obwohl genug Dünger da ist.',
      'Fängt es unten an, geht es meist um Salz, Stickstoff, Kalium oder Magnesium. Fängt es oben an, meist um Eisen, Licht oder Hitze.',
    ],
    sections: [
      ['Vier Prüfungen vorab', cocoCard(cocoSteps([
        '<b>Topfgewicht:</b> schwer oder leicht?',
        `<b>Drain-EC:</b> mehr als ${fmtN(DRAIN_RAISED, 0)} über der Gabe?`,
        '<b>Drain-pH:</b> zwischen 5,5 und 6,5?',
        '<b>Blattunterseite mit der Lupe:</b> Punkte, Kot oder Tiere?',
      ]))],
      ['Was siehst du?', leafArticleButton() + LEAF_SIGNS.map(sign).join('')],
      ['Danach', cocoCard(knowledgeList([
        '<b>Nur eine Sache ändern</b> und etwa eine Woche warten. Sonst weißt du nicht, was geholfen hat.',
        '<b>Neue Blätter beurteilen.</b> Alte Schäden bleiben sichtbar, auch wenn die Ursache weg ist.',
        '<b>Nichts einzeln nachkippen.</b> CalMag oder PK verschieben das Verhältnis und bringen noch mehr Salz in den Topf.',
        '<b>Phosphor fehlt kaum.</b> Peters und Athena bringen genug mit, dazu kommt etwas aus dem pH-Minus.',
      ]) + cocoNote('Die Bilder sind Zeichnungen. Echte Blätter zeigen oft mehrere Zeichen gleichzeitig.'))],
    ],
    more: ['mischen', 'blatt-mikroskop'],
    sources: [
      `Mangelzeichen in der Blüte: ${knowledgeLink('https://pmc.ncbi.nlm.nih.gov/articles/PMC9920212', 'University of Guelph')}, im Wachstum: ${knowledgeLink('https://www.mdpi.com/2076-3417/9/20/4432', 'NC State University')}`,
      `Braune Ränder unterscheiden: ${knowledgeLink('https://cannabisbusinesstimes.com/columns/cultivation-matters/news/15750558/feel-the-cannabis-leaf-margin-burn', 'NC State University')}`,
      `Zu hoher EC: ${knowledgeLink('https://www.cannabisbusinesstimes.com/nutrition-plant-health/cannabis-plant-nutrition/article/15691348/how-to-diagnose-and-correct-high-electrical-conductivity-ec', 'NC State University')}, braune Spitzen: ${knowledgeLink('https://bluelab.com/blogs/articles/nutrient-burn', 'Bluelab, Hersteller von Messgeräten')}`,
      `Zu viel Licht: ${knowledgeLink('https://www.cannabisbusinesstimes.com/lighting/growing-with-leds-sponsored-by-fluence/news/15693045/unpacking-photobleaching-with-dr-david-hawley', 'Fluence, Hersteller von Lampen')}`,
      `Zu viel Stickstoff: ${knowledgeLink('https://www.growweedeasy.com/cannabis-plant-problems/nitrogen-toxicity', 'GrowWeedEasy')}, ein Ratgeber und keine Studie`,
      `pH im Topf: ${knowledgeLink('https://www.cannabisbusinesstimes.com/nutrition-plant-health/cannabis-plant-nutrition/article/15690403/3-tips-to-avoid-nutrient-lockout', 'NC State University')}`,
      `Eisen: ${knowledgeLink('https://www.cannabisbusinesstimes.com/columns/cultivation-matters/news/15767915/steel-your-cannabis-crops-against-iron-deficiency', 'NC State University')}`,
      `Kalium: Zwischen 60 und 340 mg/L gab es in einem ${knowledgeLink('https://pmc.ncbi.nlm.nih.gov/articles/PMC8635921/', 'Versuch')} keinen Unterschied im Ertrag. Mit Peters sind es rund 80.`,
    ],
    date: '25.12.2026',
  });
}

/* ---------- Vor und nach der Ernte ---------- */

function cocoHarvestArticle() {
  return cocoArticle({
    lead: [
      'Dünge bis zum Schluss nach Plan. Wochenlang klares Wasser brachte in drei Versuchen keinen klaren Vorteil und in zwei davon weniger Ertrag.',
      'Für den nächsten Durchgang ist frisches Coco die einfachste und sicherste Wahl.',
    ],
    sections: [
      ['Vor der Ernte', cocoCard(knowledgeList([
        '<b>Empfehlung:</b> ab Blütewoche 7 mit der Stufe „Späte Blüte“ düngen, bis geerntet wird. Sie ist schon schwächer.',
        '<b>Du willst trotzdem mit Wasser spülen?</b> Dann nur in der letzten Woche.',
        '<b>Der Drain-EC ist noch hoch?</b> Dann jetzt die Spülmischung aus dem Düngeplan nehmen und danach normal weiter.',
      ]))],
      ['Coco nach der Ernte', cocoCard(`<p><b>Neu kaufen lohnt sich meist.</b> Ein 50-L-Sack kostet rund 20 € und füllt vier 11-L-Töpfe. Altes Coco macht Arbeit und kann Schädlinge mitbringen.</p>
        <p><b>Nie wiederverwenden</b> nach Thripsen, Trauermücken, Wurzelläusen oder faulen Wurzeln. Thripse verpuppen sich zum Teil im Substrat.</p>
        <p>Altes Coco eignet sich gut, um Gartenerde aufzulockern.</p>`)],
    ],
    folds: [
      ['Was die drei Versuche zeigen', cocoFacts([
        [knowledgeLink('https://journals.ashs.org/view/journals/hortsci/60/10/article-p1818.xml', 'HortScience 2025'), 'Je nach Sorte rund 6 % weniger Blüten pro Woche Wasser oder 10 % weniger nach zwei Wochen. THC blieb gleich.'],
        [knowledgeLink('https://digitalcommons.usu.edu/cgi/viewcontent.cgi?article=1187&context=etd2023', 'Utah State University 2023'), 'Weniger Ertrag. In den Blüten steckten danach genauso viele Nährstoffe.'],
        [knowledgeLink('https://mmjdaily.com/article/9471383/impact-of-different-flushing-times-on-quality-and-taste-of-cannabis', 'RX Green 2020, in Coco'), 'Bis 14 Tage kein Unterschied bei Ertrag, THC und Terpenen. Die Tester mochten es ohne Spülen eher lieber.'],
      ]) + '<p>RX Green stellt selbst Dünger her. Ob es sich anders raucht, wurde nur dort geprüft.</p>'],
      ['Coco doch wiederverwenden', cocoSteps([
        'Nur wenn die Pflanzen gesund waren, und nicht für Stecklinge oder Sämlinge.',
        'Wurzelballen entfernen, das Coco auflockern und mit frischem auffüllen.',
        `Mit Nährlösung mit Core durchspülen, bis der Drain-EC höchstens ${fmtN(DRAIN_RAISED, 0)} über der Gabe liegt.`,
      ])],
    ],
    more: ['trichome', 'coco-topf'],
    sources: [
      `Coco wiederverwenden: ${knowledgeLink('https://www.canna-uk.com/re_using_coco_easier_and_safer_you_think', 'CANNA')}. Bei ${knowledgeLink('https://pmc.ncbi.nlm.nih.gov/articles/PMC10811249/', 'Erdbeeren')} blieb der Ertrag über drei Durchgänge gleich.`,
      `Spülen ändert die Nährstoffe in der Blüte kaum: auch eine ${knowledgeLink('https://atrium.lib.uoguelph.ca/items/7d550060-3f70-40c8-bb25-610f8af0741c', 'Masterarbeit aus Guelph')}`,
      `Thripse im Substrat: ${knowledgeLink('https://www.umass.edu/agriculture-food-environment/greenhouse-floriculture/fact-sheets/western-flower-thrips-management-tospoviruses', 'University of Massachusetts')}`,
      `Preis: ${knowledgeLink('https://www.growmart.eu/Plagron-Cocos-50-Liter_1', 'Growmart')}, 19,90 € je 50 L im Dezember 2026`,
    ],
  });
}
