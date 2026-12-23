/* Wissen: fest mitgelieferte Artikel, ohne gespeicherte Datensätze. Annahmen und Rechenweg stehen in docs/duengervergleich.md.
   Neuer Artikel: Eintrag in KNOWLEDGE ergänzen. Vorhandene Seiten der App werden über KNOWLEDGE_PAGES verlinkt, nicht kopiert. */
const KNOWLEDGE = [
  {id: 'duengervergleich', group: 'Düngen', icon: 'feed', title: 'Düngervergleich', teaser: 'Peters, Athena und Hakaphos: Kosten, Nährstoffe und Empfehlung.', body: fertilizerArticle},
];
const KNOWLEDGE_PAGES = [
  {route: 'beneficials', group: 'Pflanzenschutz', icon: 'defense', title: 'Nützlinge & Vorbeugen', teaser: 'Schädlinge erkennen, vorbeugen und Nützlinge einsetzen.'},
  {route: 'mildew', group: 'Pflanzenschutz', icon: 'problem', title: 'Mehltau', teaser: 'Erkennen, vorbeugen und Schritte je Phase.'},
];
const knowledgeArticle = id => KNOWLEDGE.find(article => article.id === id);

const knowledgeLink = (url, text) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${text}</a>`;
const knowledgeList = items => `<ul class="know-list">${items.map(item => `<li>${item}</li>`).join('')}</ul>`;
const knowledgeTable = (head, rows, best = -1) => `<table class="atab know-table"><thead><tr>${head.map(cell => `<th scope="col">${cell}</th>`).join('')}</tr></thead><tbody>${rows.map((row, i) => `<tr ${i === best ? 'class="best"' : ''}>${row.map((cell, j) => j ? `<td>${cell}</td>` : `<th scope="row">${cell}</th>`).join('')}</tr>`).join('')}</tbody></table>`;

/* Kosten: 40-L-Tank bei 100 % in Blüte Woche 3–6. Je Blüte: 20 Tanks, gewichtet nach den Stufen. Preise Dezember 2026. */
const FERTILIZERS = [
  {key: 'petersCalcium', name: 'Peters + Kalksalpeter', badge: 'Empfehlung', bloom: '2,30 €', tank: '13 ct', nitrogen: 140,
    pro: 'Bester Nutzen fürs Geld: so viel Stickstoff wie mit Core, aber gut 60 % günstiger.', con: 'Kalksalpeter muss neu gekauft werden und zieht Wasser. Er gehört in einen dichten Eimer.',
    use: 'Sinnvoll, sobald dein Athena Core leer ist. Vorher lohnt sich der Kauf nicht.', extra: calciumNitrateTable},
  {key: 'petersCore', name: 'Peters + Athena Core', plan: /peters/i, bloom: '6,30 €', tank: '35 ct', nitrogen: 141,
    pro: 'Alles dafür ist schon da. Nährstoffe wie bei der Empfehlung.', con: 'Core allein macht 24 der 35 Cent je Tank aus.',
    use: 'Der richtige Weg, bis Core aufgebraucht ist. Peters enthält kein Calcium, deshalb braucht es Core oder Kalksalpeter dazu.'},
  {key: 'athena', name: 'Athena Pro', plan: /athena/i, bloom: '14 €', tank: '77 ct', nitrogen: 75,
    pro: 'Einfach: zwei Pulver aus einem System mit Dosiertabelle des Herstellers.', con: 'Teuerste Variante und am wenigsten Stickstoff in der Hauptblüte.',
    use: 'Gut, wenn du beim gewohnten System bleiben oder Reste verbrauchen willst.'},
  {key: 'hakaphos', name: 'Hakaphos Basis 2 + Kalksalpeter', bloom: '1,60 €', tank: '9 ct', nitrogen: 105,
    pro: 'Die billigste Variante. Wenig Phosphor passt gut zu Phosphorsäure als pH-Minus.', con: 'Weniger Stickstoff als Peters, und zwei 25-kg-Säcke kosten zusammen rund 110 €. Gegenüber Peters + Core rechnet sich das erst nach etwa 420 Tanks.',
    use: 'Nur bei sehr viel mehr Tanks oder wenn es Peters nicht mehr gibt. Der pH-Wert im Topf steigt damit eher, also den Drain-pH mitmessen.', extra: hakaphosTable},
];

function calciumNitrateTable() {
  return `<p><b>Kalksalpeter statt Core, je 40 L</b></p>${knowledgeTable(['Phase', 'Core', 'Kalksalpeter'], [
    ['Stecklinge', '8 g', '7 g'], ['Wachstum W1–2', '12 g', '11 g'], ['Wachstum ab W3', '15 g', '13,5 g'],
    ['Blüte W1–2', '17 g', '15,5 g'], ['Blüte W3–6', '18 g', '16 g'], ['Blüte ab W7', '13 g', '11,5 g'],
  ])}<p class="small">Das sind 10 % weniger Gramm als bei Core. Die anderen Produkte bleiben gleich. Kalksalpeter immer zuletzt und in einem eigenen Becher lösen, sonst flockt es aus.</p>`;
}
function hakaphosTable() {
  return `<p><b>Rezept in Gramm je 40 L bei 100 %</b></p>${knowledgeTable(['Phase', 'Haka&shy;phos', 'Kalk&shy;salp.', 'Bitter&shy;salz', 'Ziel-EC'], [
    ['Stecklinge', 5, 8, 3, '900–1050'], ['Wachstum W1–2', 7, 13, 5, '1150–1300'], ['Wachstum ab W3', 10, 19, 6, '1450–1600'],
    ['Blüte W1–2', 14, 22, 7, '1700–1850'], ['Blüte W3–6', 16, 24, 7, '1800–2000'], ['Blüte ab W7', 12, 16, 6, '1400–1600'],
  ])}<p class="small">EC in µS/cm mit 500 aus dem Leitungswasser, pH 5,8–6,0. Nur mit Phosphorsäure als pH-Minus, sonst fehlt Phosphor. Beim Abwiegen Handschuhe und Schutzbrille tragen.</p>`;
}

function fertilizerArticle() {
  const variant = item => {
    const plan = item.plan && plans().find(entry => item.plan.test(entry.name || '')), badge = item.badge || (plan ? 'Plan vorhanden' : '');
    return `<details class="card know-variant" data-variant="${item.key}" ${item.badge ? 'data-best' : ''}><summary><span class="grow1"><b>${item.name}</b>${badge ? `<span class="know-badge">${badge}</span>` : ''}</span><span class="know-price">ca. ${item.bloom}<small>je Blüte</small></span></summary>
      <dl><dt>Vorteil</dt><dd>${item.pro}</dd><dt>Nachteil</dt><dd>${item.con}</dd><dt>Wann sinnvoll</dt><dd>${item.use}</dd></dl>
      ${item.extra ? item.extra() : ''}${plan ? `<button class="btn block" onclick="${invCall('go', {v: 'plan', id: plan.id})}">Düngeplan öffnen</button>` : ''}</details>`;
  };
  return `<div class="card know-lead"><b>Kurz gesagt</b><p>Bleib bei Peters. Verbrauche dein Athena Core und ersetze es danach durch Kalksalpeter. Das bringt am meisten Stickstoff für wenig Geld.</p><p>Hakaphos ist noch etwas billiger, spart aber weniger als einen Euro pro Blüte und liefert weniger Stickstoff.</p></div>

    <div class="h2">Kosten und Nutzen</div><div class="card">${knowledgeTable(['Variante', 'Je Blüte', 'Je Tank', 'Stick&shy;stoff'], FERTILIZERS.map(item => [item.name, item.bloom, item.tank, item.nitrogen]), 0)}
    <p class="muted small">Ein Zelt, 60 Tage Blüte, alle drei Tage ein 40-L-Tank. „Je Tank“ und Stickstoff (mg/L) gelten für Blüte Woche 3–6 bei 100 %. Die Beträge sind ungefähr.</p></div>

    <div class="h2">Varianten im Detail</div>${FERTILIZERS.map(variant).join('')}

    <div class="h2">Nährstoffe in der Hauptblüte</div><div class="card">${knowledgeTable(['mg/L', 'N', 'P', 'K', 'Ca', 'Mg'], [['Peters', 141, 105, 81, 119, 35], ['Athena', 75, 116, 177, 134, 35], ['Haka&shy;phos', 105, 80, 133, 154, 34]], 0)}
    <p class="muted small">Blüte Woche 3–6 bei 100 %, mit Leitungswasser und Bittersalz gerechnet. Peters gilt für Core und Kalksalpeter. Beim Phosphor kommen rund 70 mg/L aus der Phosphorsäure im pH-Minus.</p></div>

    <div class="h2">Was Studien zeigen</div><div class="card">${knowledgeList([
    `<b>Stickstoff bringt Ertrag, bis etwa 160 mg/L.</b> Darüber stieg der Blütenertrag in einer ${knowledgeLink('https://www.sciencedirect.com/science/article/abs/pii/S0926669021002806', 'Studie')} nicht weiter, und sehr viel Stickstoff senkte den THC-Gehalt. In einer ${knowledgeLink('https://www.frontiersin.org/journals/plant-science/articles/10.3389/fpls.2023.1233232/full', 'zweiten Studie')} waren es 16,1 g je Pflanze bei 80 mg/L und 22,6 g bei 160 mg/L.`,
    `<b>Mehr Salz bringt nichts.</b> In einem ${knowledgeLink('https://digitalcommons.usu.edu/cgi/viewcontent.cgi?article=1187&context=etd2023', 'Hydroversuch')} brachte EC 4000 nicht mehr Ertrag als EC 2000. Mehr als 15 mg/L Phosphor half dort auch nicht.`,
    `<b>Magnesium um 35 mg/L reicht.</b> Das war in einem ${knowledgeLink('https://pmc.ncbi.nlm.nih.gov/articles/PMC10386616/', 'Versuch')} der beste Bereich. Dafür ist das Bittersalz in den Plänen.`,
    '<b>Für teure Marken fehlt der Beleg.</b> Ein kontrollierter Ertragsvergleich zwischen Athena und einfachen Nährsalzen war nicht zu finden.',
  ])}<p class="muted small">Die Versuche liefen mit anderen Sorten und Systemen. Sie zeigen die Richtung, keinen festen Ertrag.</p></div>

    <div class="h2">Einordnung</div><div class="card">${knowledgeList([
    '<b>Dünger ist nicht der große Kostenblock.</b> Eine 720-W-Lampe braucht in 60 Tagen Blüte etwa 520 kWh. Bei 33 Cent sind das rund 170 €.',
    '<b>Wichtiger ist der Drain-EC.</b> Liegt er 500 bis 1500 über der Gabe, die Stärke am Zelt um 10 % senken. Liegt er mehr als 1500 darüber, spülen, wie es im Düngeplan steht.',
    '<b>Nach jeder Umstellung mit 85 % starten.</b> Die Stärke am Zelt ändert alle Pulver gemeinsam. Das pH-Minus nicht mitkürzen, sondern nach Messung zugeben.',
    '<b>Neue Mengen zuerst an zwei bis drei Pflanzen testen.</b> Die Rezepte mit Peters und Hakaphos sind gerechnet, nicht erprobt.',
  ])}</div>

    <details class="card know-sources"><summary><span class="grow1">Preise und Quellen</span></summary>${knowledgeList([
    `${knowledgeLink('https://www.agrarshop-online.com/icl-peters-professional-blossom-booster.php', 'Peters Blossom Booster')} 83,95 € und ${knowledgeLink('https://www.agrarshop-online.com/icl-peters-professional-grow-mix.php', 'Grow-Mix')} 73,95 € je 15 kg`,
    `${knowledgeLink('https://bloomtech.de/athena-pro-core', 'Athena Core')} und ${knowledgeLink('https://bloomtech.de/athena-pro-bloom', 'Bloom')} je 152,10 € für 11,34 kg`,
    `${knowledgeLink('https://www.unkrautvernichter-shop.de/Kalksalpeter-CALCINIT-25-kg-Yara.html', 'Kalksalpeter Calcinit')} 26,49 € je 25 kg zuzüglich 6,90 € Versand`,
    `${knowledgeLink('https://www.agrarshop-online.com/compo-expert-hakaphos-basis-2.php', 'Hakaphos Basis 2')} 76,95 € je 25 kg`,
    `${knowledgeLink('https://www.kiesundco.de/epsotop-bittersalz-25-kg', 'Bittersalz')} 20,99 € je 25 kg ohne Versand`,
    `Strompreis: ${knowledgeLink('https://www.stromauskunft.de/strompreise/', 'stromauskunft.de')}`,
  ])}<p class="muted small">Preise aus Shopseiten im Dezember 2026, vor dem Kauf prüfen. pH-Minus und Zusätze sind nicht eingerechnet. Links brauchen Internet, der Artikel selbst geht auch offline.</p></details>
    <p class="muted small know-date">Stand 23.12.2026</p>`;
}

function vKnowledge() {
  const article = R.id && knowledgeArticle(R.id);
  if (article) return makeHeader(article.title, article.teaser, '', '', true) + `<div class="wrap know-page" data-article="${article.id}">${article.body()}</div>`;
  const entries = [...KNOWLEDGE.map(entry => ({...entry, target: {v: 'knowledge', id: entry.id}})), ...KNOWLEDGE_PAGES.map(entry => ({...entry, target: {v: entry.route}}))];
  return head('Wissen') + `<div class="wrap know-page">${[...new Set(entries.map(entry => entry.group))].map(group => `<div class="h2">${group}</div><div>${entries.filter(entry => entry.group === group).map(entry => `<button class="lrow" onclick="${invCall('go', entry.target)}"><span class="ico">${picsartIcon(entry.icon)}</span><span class="grow1">${esc(entry.title)}<span class="know-teaser">${esc(entry.teaser)}</span></span><span class="muted">›</span></button>`).join('')}</div>`).join('')}</div>`;
}
