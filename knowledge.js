/* Wissen: fest mitgelieferte Artikel, ohne gespeicherte Datensätze. Annahmen und Rechenweg stehen in docs/duengervergleich.md.
   Neuer Artikel: Eintrag in KNOWLEDGE ergänzen. Vorhandene Seiten der App werden über KNOWLEDGE_PAGES verlinkt, nicht kopiert.
   Die Artikel zu Coco stehen in coco.js, der zu Trichomen in trichomes.js, die zu Mikroskop, Dome und Messgeräten in guides.js, die zur Pilzzucht in mushrooms.js. */
const KNOWLEDGE = [
  {id: 'coco', group: 'Coco-Anbau', icon: 'cocoBag', title: 'Coco verstehen', teaser: 'Fünf Regeln, Zielwerte und was meist schiefgeht.', body: cocoBasicsArticle},
  {id: 'coco-rhythmus', group: 'Coco-Anbau', icon: 'water', title: 'Gießmenge und Rhythmus', teaser: 'Nach Topfgewicht gießen, mit Rechnung für deine Zelte.', body: cocoRhythmArticle},
  {id: 'coco-topf', group: 'Coco-Anbau', icon: 'transplant', title: 'Töpfe füllen und umtopfen', teaser: 'Vom Eazy Plug bis zum 11-L-Topf.', body: cocoPotArticle},
  {id: 'coco-blaetter', group: 'Coco-Anbau', icon: 'leafCheck', title: 'Blätter lesen', teaser: 'Ränder, Spitzen und Flecken: was dahintersteckt.', body: cocoLeavesArticle},
  {id: 'coco-ernte', group: 'Coco-Anbau', icon: 'harvest', title: 'Vor und nach der Ernte', teaser: 'Spülen vor der Ernte und Coco wiederverwenden.', body: cocoHarvestArticle},
  {id: 'dome', group: 'Anzucht', icon: 'dome', title: 'Stecklinge und Samen im Dome', teaser: 'Klima, Licht und Lüften vom ersten Tag bis zum Umzug.', body: domeArticle},
  {id: 'mischen', group: 'Düngen', icon: 'feed', title: 'Nährlösung mischen', teaser: 'Reihenfolge, Drain-EC messen und Töpfe spülen.', body: mixingArticle},
  {id: 'duengervergleich', group: 'Düngen', icon: 'feed', title: 'Düngervergleich', teaser: 'Peters, Athena und Hakaphos: Kosten, Nährstoffe und Empfehlung.', body: fertilizerArticle},
  {id: 'messgeraete', group: 'Düngen', icon: 'meter', title: 'Messgeräte pflegen und kalibrieren', teaser: 'Damit pH und EC stimmen, bevor du etwas änderst.', body: metersArticle},
  {id: 'trichome', group: 'Mikroskopie', icon: 'microscope', title: 'Trichome lesen', teaser: 'Klar, milchig oder Bernstein: die Reife am Mikroskop erkennen.', body: trichomeArticle},
  {id: 'blatt-mikroskop', group: 'Mikroskopie', icon: 'microscope', title: 'Blätter mikroskopieren', teaser: 'Tiere, Eier und Mehltau von Harzdrüsen und Haaren unterscheiden.', body: leafScopeArticle},
  {id: 'mikroskop-mac', group: 'Mikroskopie', icon: 'device', title: 'Mikroskop am Mac anschließen', teaser: 'Kamera freigeben, scharf stellen und Hilfe, wenn kein Bild kommt.', body: microscopeSetupArticle},
  {id: 'pilze-grundlagen', group: 'Pilzzucht', icon: 'mushroom', title: 'Wie Pilze wachsen', teaser: 'Vom Myzel zum Fruchtkörper und warum Frischluft alles entscheidet.', body: mushBasicsArticle},
  {id: 'pilze-substrat', group: 'Pilzzucht', icon: 'substrate', title: 'Substrat und Sauberkeit', teaser: 'Sterilisieren, pasteurisieren und sauber arbeiten ohne Labor.', body: mushSubstrateArticle},
  {id: 'pilze-klima', group: 'Pilzzucht', icon: 'climate', title: 'Klima in der Pilzbox', teaser: 'Durchwachsen und Fruchten sind zwei verschiedene Klimas.', body: mushClimateArticle},
  {id: 'pilze-kontamination', group: 'Pilzzucht', icon: 'contam', title: 'Kontamination erkennen', teaser: 'Grün, grau oder nass: was es ist und was du tun kannst.', body: mushContamArticle},
  {id: 'pilze-ernte', group: 'Pilzzucht', icon: 'harvest', title: 'Ernten und Flushes', teaser: 'Der richtige Zeitpunkt und was die Kennzahl BE % sagt.', body: mushHarvestArticle},
  {id: 'pilze-recht', group: 'Pilzzucht', icon: 'note', title: 'Psilocybe cubensis und Hawaiianer', teaser: 'Biologie der beiden Arten und die Rechtslage in Deutschland.', body: mushLegalArticle},
];
const KNOWLEDGE_PAGES = [
  {route: 'beneficials', group: 'Pflanzenschutz', icon: 'beneficial', title: 'Nützlinge & Vorbeugen', teaser: 'Schädlinge erkennen, vorbeugen und Nützlinge einsetzen.'},
  {route: 'mildew', group: 'Pflanzenschutz', icon: 'mildew', title: 'Mehltau', teaser: 'Erkennen, vorbeugen und Schritte je Phase.'},
  {route: 'compat', group: 'Pflanzenschutz', icon: 'compat', title: 'Kombinationen prüfen', teaser: 'Was sich verträgt, Abstände und Resistenz.'},
  {route: 'tutorials', group: 'Die App', icon: 'tutorials', title: 'Tutorials', teaser: 'Kurze Filme zu den wichtigsten Funktionen.'},
  {route: 'ai', group: 'Die App', icon: 'ai', title: 'KI-Auswertung', teaser: 'Tagebuch und Fotos mit Claude auswerten.'},
];
const knowledgeArticle = id => KNOWLEDGE.find(article => article.id === id);

const knowledgeLink = (url, text) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${text}</a>`;
const knowledgeList = items => `<ul class="know-list">${items.map(item => `<li>${item}</li>`).join('')}</ul>`;
const knowledgeTable = (head, rows, best = -1) => `<table class="atab know-table"><thead><tr>${head.map(cell => `<th scope="col">${cell}</th>`).join('')}</tr></thead><tbody>${rows.map((row, i) => `<tr ${i === best ? 'class="best"' : ''}>${row.map((cell, j) => j ? `<td>${cell}</td>` : `<th scope="row">${cell}</th>`).join('')}</tr>`).join('')}</tbody></table>`;

/* Kosten: 40-L-Tank bei 100 % in Blüte Woche 3–6. Je Blüte: 20 Tanks, gewichtet nach den Stufen. Preise Dezember 2026.
   nutrients in mg/L: N, P, K, Ca, Mg, Fe. */
const FERTILIZERS = [
  {key: 'petersCalcium', name: 'Peters + Kalksalpeter + Eisen', short: 'Peters + Kalk&shy;salpeter + Eisen', badge: 'Empfehlung', bloom: '2,80 €', tank: '15 ct', nutrients: [140, 48, 81, 117, 35, '0,9'],
    pro: 'Fast dieselben Nährstoffe wie mit Core, aber weniger als halb so teuer.', con: 'Core bringt Spurenelemente mit, Kalksalpeter nicht. Das Eisenchelat ersetzt nur das Eisen. Mangan und Bor bleiben rund ein Drittel niedriger als mit Core.',
    use: 'Sobald dein Athena Core leer ist, vorher lohnt sich der Kauf nicht. Zum Testen reicht 1 kg Kalksalpeter ab rund 5 €, das sind etwa 60 Tanks. Er zieht Wasser und gehört in einen dichten Eimer.', extra: calciumNitrateTable},
  {key: 'petersCore', name: 'Peters + Athena Core', short: 'Peters + Core', plan: /peters/i, bloom: '6,30 €', tank: '35 ct', nutrients: [141, 48, 81, 119, 35, '0,9'],
    pro: 'Alles dafür ist schon da. Core liefert Calcium, Stickstoff und Spurenelemente in einem.', con: 'Core allein macht 24 der 35 Cent je Tank aus.',
    use: 'Der richtige Weg, bis Core aufgebraucht ist. Peters enthält kein Calcium, deshalb braucht es Core oder Kalksalpeter dazu.'},
  {key: 'athena', name: 'Athena Pro', short: 'Athena', plan: /athena/i, bloom: '14 €', tank: '77 ct', nutrients: [75, 59, 177, 134, 35, '1,3'],
    pro: 'Einfach: zwei Pulver aus einem System mit Dosiertabelle des Herstellers. Liefert am meisten Eisen.', con: 'Teuerste Variante und mit den Mengen im 40-L-Plan am wenigsten Stickstoff in der Hauptblüte.',
    use: 'Gut, wenn du beim gewohnten System bleiben oder Reste verbrauchen willst.'},
  {key: 'hakaphos', name: 'Hakaphos Basis 2 + Kalksalpeter', short: 'Haka&shy;phos', bloom: '1,60 €', tank: '9 ct', nutrients: [105, 23, 133, 154, 34, '0,6'],
    pro: 'Die billigste Variante.', con: 'Weniger Stickstoff als Peters, dazu wenig Phosphor, Eisen und Bor. Zwei 25-kg-Säcke kosten zusammen rund 110 €. Gegenüber Peters + Core rechnet sich das erst nach etwa 420 Tanks.',
    use: 'Nur bei sehr viel mehr Tanks oder wenn es Peters nicht mehr gibt. Der pH-Wert im Topf steigt damit eher, also den Drain-pH mitmessen.', extra: hakaphosTable},
];

function calciumNitrateTable() {
  return `<p><b>Kalksalpeter statt Core, je 40 L</b></p>${knowledgeTable(['Phase', 'Core', 'Kalksalpeter'], [
    ['Stecklinge', '8 g', '7 g'], ['Wachstum W1–2', '12 g', '11 g'], ['Wachstum ab W3', '15 g', '13,5 g'],
    ['Blüte W1–2', '17 g', '15,5 g'], ['Blüte W3–6', '18 g', '16 g'], ['Blüte ab W7', '13 g', '11,5 g'], ['Zum Spülen', '12 g', '11 g'],
  ])}<p>Das sind rund 10 % weniger Gramm als bei Core. Die anderen Produkte bleiben gleich. Kalksalpeter immer zuletzt und in einem eigenen Becher lösen, sonst flockt es aus.</p>
    <p><b>Eisenchelat: 0,1 g je 40 L</b></p><p>Gerechnet mit 13 % Eisen, in jeder Stufe gleich. Am einfachsten 1 g in 100 ml Wasser lösen, dunkel lagern und davon 10 ml je Tank zugeben. Werden junge Blätter zwischen grünen Adern gelb, zuerst den Drain-pH prüfen. Ist er in Ordnung, fehlt meist Eisen.</p>`;
}
function hakaphosTable() {
  return `<p><b>Rezept in Gramm je 40 L bei 100 %</b></p>${knowledgeTable(['Phase', 'Haka&shy;phos', 'Kalk&shy;salp.', 'Bitter&shy;salz', 'Ziel-EC'], [
    ['Stecklinge', 5, 8, 3, '900–1050'], ['Wachstum W1–2', 7, 13, 5, '1150–1300'], ['Wachstum ab W3', 10, 19, 6, '1450–1600'],
    ['Blüte W1–2', 14, 22, 7, '1700–1850'], ['Blüte W3–6', 16, 24, 7, '1800–2000'], ['Blüte ab W7', 12, 16, 6, '1400–1600'],
  ])}<p>EC in µS/cm mit 500 aus dem Leitungswasser, pH 5,8–6,0. Nur mit Phosphorsäure als pH-Minus, sonst fehlt Phosphor. Auch dann sind es nur rund 16 bis 23 mg/L. Beim Abwiegen Handschuhe und Schutzbrille tragen.</p>`;
}

function fertilizerArticle() {
  const variant = item => {
    const plan = item.plan && plans().find(entry => item.plan.test(entry.name || '')), badge = item.badge || (plan ? 'Plan vorhanden' : '');
    return `<details class="card know-variant" data-variant="${item.key}" ${item.badge ? 'data-best' : ''}><summary><span class="grow1"><b>${item.name}</b>${badge ? `<span class="know-badge">${badge}</span>` : ''}</span><span class="know-price">ca. ${item.bloom}<small>je Blüte</small></span></summary>
      <dl><dt>Vorteil</dt><dd>${item.pro}</dd><dt>Nachteil</dt><dd>${item.con}</dd><dt>Wann sinnvoll</dt><dd>${item.use}</dd></dl>
      ${item.extra ? item.extra() : ''}${plan ? `<button class="btn block" onclick="${invCall('go', {v: 'plan', id: plan.id})}">Düngeplan öffnen</button>` : ''}</details>`;
  };
  return `<div class="card know-lead"><b>Kurz gesagt</b><p>Bleib bei Peters und verbrauche zuerst dein Athena Core. Danach ersetzen Kalksalpeter und etwas Eisenchelat das Core. Das liefert gleich viel Stickstoff für weniger als die Hälfte.</p><p>Hakaphos spart noch gut einen Euro mehr pro Blüte, liefert aber weniger Stickstoff.</p></div>

    <div class="h2">Kosten und Nutzen</div><div class="card">${knowledgeTable(['Variante', 'Je Blüte', 'Je Tank', 'Stick&shy;stoff'], FERTILIZERS.map(item => [item.name, item.bloom, item.tank, item.nutrients[0]]), 0)}
    <p class="muted small">Ein Zelt, 60 Tage Blüte, alle drei Tage ein 40-L-Tank. „Je Tank“ und Stickstoff (mg/L) gelten für Blüte Woche 3–6 bei 100 %. Die Beträge sind ungefähr.</p></div>

    <div class="h2">Varianten im Detail</div>${FERTILIZERS.map(variant).join('')}

    <div class="h2">Nährstoffe in der Hauptblüte</div><div class="card">${knowledgeTable(['mg/L', 'N', 'P', 'K', 'Ca', 'Mg', 'Fe'], FERTILIZERS.map(item => [item.short, ...item.nutrients]), 0)}
    <p class="muted small">Blüte Woche 3–6 bei 100 %, mit Leitungswasser und Bittersalz gerechnet. N ist Stickstoff, P Phosphor, K Kalium, Ca Calcium, Mg Magnesium, Fe Eisen. Beim Phosphor kommen rund 13 mg/L aus dem pH-Minus, gerechnet mit deinen 10 ml auf 40 L und 15 % Phosphorsäure.</p></div>

    <div class="h2">Was Studien zeigen</div><div class="card">${knowledgeList([
    `<b>Zu wenig Stickstoff kostet Blüten.</b> In einer ${knowledgeLink('https://www.sciencedirect.com/science/article/abs/pii/S0926669021002806', 'Studie')} stieg der Blütenertrag bis 160 mg/L und danach nicht weiter. Eine ${knowledgeLink('https://pmc.ncbi.nlm.nih.gov/articles/PMC8635921/', 'andere')} sah das Optimum bei 194 mg/L. Alle vier Varianten liegen darunter, Peters am nächsten. Sehr viel Stickstoff senkte in der ersten Studie den THC-Gehalt.`,
    `<b>Zu schwach düngen kostet auch Blüten.</b> Ein ${knowledgeLink('https://www.frontiersin.org/journals/plant-science/articles/10.3389/fpls.2023.1233232/full', 'Versuch')} verglich drei Stärken derselben Nährlösung. Je Pflanze waren es 16,1 g Blüten bei 80, 22,6 g bei 160 und 26,3 g bei 240 mg/L Stickstoff. Beim CBD-Ertrag kam die mittlere Stufe schon auf 95 % der höchsten.`,
    `<b>Ein sehr hoher EC bringt nichts.</b> In einem ${knowledgeLink('https://digitalcommons.usu.edu/cgi/viewcontent.cgi?article=1187&context=etd2023', 'Hydroversuch')} brachte EC 4000 nicht mehr Ertrag als EC 2000. Mehr als 15 mg/L Phosphor half dort auch nicht. Eine ${knowledgeLink('https://pmc.ncbi.nlm.nih.gov/articles/PMC8320666/', 'andere Studie')} rät in der Blüte zu mindestens 30.`,
    `<b>35 mg/L Magnesium reichen.</b> Das war in der ${knowledgeLink('https://pmc.ncbi.nlm.nih.gov/articles/PMC12739851', 'Blüte')} ein guter Wert für Ertrag und Qualität. Im ${knowledgeLink('https://pmc.ncbi.nlm.nih.gov/articles/PMC10386616/', 'Wachstum')} waren es 35 bis 70 mg/L. Dafür ist das Bittersalz in den Plänen.`,
    `<b>Eisen im Blick behalten.</b> Eine ${knowledgeLink('https://www.cannabisbusinesstimes.com/article/iron-rate-fertility-cannabis-cultivation-plant-nutrition', 'Empfehlung aus den USA')} nennt 3 bis 3,5 mg/L für die Blüte, die Daten dazu waren aber nicht eindeutig. Alle vier Varianten liegen darunter.`,
    '<b>Für teure Marken fehlt der Beleg.</b> Ein kontrollierter Ertragsvergleich zwischen Athena und einfachen Nährsalzen war nicht zu finden.',
  ])}<p class="muted small">Die Versuche liefen mit anderen Sorten und Systemen. Sie zeigen die Richtung, keinen festen Ertrag.</p></div>

    <div class="h2">Einordnung</div><div class="card">${knowledgeList([
    '<b>Dünger ist nicht der große Kostenblock.</b> Eine 720-W-Lampe braucht in 60 Tagen Blüte etwa 520 kWh. Bei 33 Cent sind das rund 170 €.',
    '<b>Wichtiger ist der Drain-EC.</b> Liegt er 500 bis 1500 über der Gabe, die Stärke am Zelt um 10 % senken. Liegt er mehr als 1500 darüber, spülen, wie es im Düngeplan steht.',
    `<b>Nach einer Umstellung vorsichtig anfangen.</b> Höchstens ${CHANGEOVER_PCT} % und nur so stark, dass der EC etwa ${EC_STEP} über der letzten Gabe liegt. Die Stärke am Zelt ändert alle Pulver gemeinsam. Das pH-Minus nicht mitkürzen, sondern nach Messung zugeben.`,
    '<b>Neue Mengen zuerst an zwei bis drei Pflanzen testen.</b> Die Rezepte mit Peters und Hakaphos sind gerechnet, nicht erprobt.',
  ])}</div>

    <details class="card know-sources"><summary><span class="grow1">Preise und Quellen</span></summary>${knowledgeList([
    `${knowledgeLink('https://www.agrarshop-online.com/icl-peters-professional-blossom-booster.php', 'Peters Blossom Booster')} 83,95 € und ${knowledgeLink('https://www.agrarshop-online.com/icl-peters-professional-grow-mix.php', 'Grow-Mix')} 73,95 € je 15 kg`,
    `${knowledgeLink('https://bloomtech.de/athena-pro-core', 'Athena Core')} und ${knowledgeLink('https://bloomtech.de/athena-pro-bloom', 'Bloom')} je 152,10 € für 11,34 kg`,
    `${knowledgeLink('https://www.unkrautvernichter-shop.de/Kalksalpeter-CALCINIT-25-kg-Yara.html', 'Kalksalpeter Calcinit')} 26,49 € je 25 kg zuzüglich 6,90 € Versand, ${knowledgeLink('https://www.duengerexperte.de/de/YaraTera-Calcinit.html', 'kleine Packungen')} ab 4,98 €`,
    `${knowledgeLink('https://www.testbericht.de/produkte/compo-fetrilon-13-20-g', 'Eisenchelat Compo Fetrilon 13 %')} 4,99 € je 20 g, das reicht für 200 Tanks`,
    `${knowledgeLink('https://www.agrarshop-online.com/compo-expert-hakaphos-basis-2.php', 'Hakaphos Basis 2')} 76,95 € je 25 kg`,
    `${knowledgeLink('https://www.kiesundco.de/epsotop-bittersalz-25-kg', 'Bittersalz')} 20,99 € je 25 kg ohne Versand`,
    `Inhaltsstoffe: ${knowledgeLink('https://www.htgsupply.com/wp-content/uploads/2024/10/PRO_CORE_LABEL.pdf', 'Athena Core')}, ${knowledgeLink('https://cdn.shopify.com/s/files/1/0910/5912/6550/files/Athena-Pro-Bloom-Product-Label.pdf', 'Athena Bloom')}, ${knowledgeLink('https://www.duengerexperte.de/media/products/NS_Hakaphos_basis_2.pdf', 'Hakaphos')}`,
    `Strompreis: ${knowledgeLink('https://www.stromauskunft.de/strompreise/', 'stromauskunft.de')}`,
  ])}<p class="muted small">Preise aus Shopseiten im Dezember 2026, vor dem Kauf prüfen. pH-Minus und Zusätze sind nicht eingerechnet. Links brauchen Internet, der Artikel selbst geht auch offline.</p></details>
    <p class="muted small know-date">Stand 25.12.2026</p>`;
}

const knowledgeEntries = () => [...KNOWLEDGE.map(entry => ({...entry, target: {v: 'knowledge', id: entry.id}})), ...KNOWLEDGE_PAGES.map(entry => ({...entry, id: entry.route, target: {v: entry.route}}))];
const knowledgeRow = entry => `<button class="lrow" onclick="${invCall('go', entry.target)}"><span class="ico">${picsartIcon(entry.icon)}</span><span class="grow1">${esc(entry.title)}<span class="know-teaser">${esc(entry.teaser)}</span></span><span class="muted">›</span></button>`;
/* Weiterlesen am Ende eines Artikels: Artikel mit ihrer id, Seiten der App mit ihrer Route. */
const knowledgeRows = ids => ids.map(id => knowledgeRow(knowledgeEntries().find(entry => entry.id === id))).join('');

function vKnowledge() {
  const article = R.id && knowledgeArticle(R.id);
  if (article) return makeHeader(article.title, article.teaser, '', '', true) + `<div class="wrap know-page" data-article="${article.id}">${article.body()}</div>`;
  const entries = knowledgeEntries();
  return head('Wissen') + `<div class="wrap know-page">${[...new Set(entries.map(entry => entry.group))].map(group => `<div class="h2">${group}</div><div>${entries.filter(entry => entry.group === group).map(knowledgeRow).join('')}</div>`).join('')}</div>`;
}
