/* Pilzzucht: eigener Bereich unter „Mehr“, unabhängig von Zelten und Pflanzen.
   Artenneutral: Die App zeichnet auf, was der Nutzer einträgt. Hinterlegte Zielwerte und
   Anleitungen gibt es nur für die legalen Speisepilze; für alles andere gibt es „Eigene Kultur“
   mit frei eingetragenen Werten. Quellen, Rechenweg und Annahmen: docs/pilzzucht.md
   Datensätze: env mit kind:'mush' (Pilzbox), type:'batch' (Charge), normale Logs und Erinnerungen. */

const isMushEnv = e => e?.kind === 'mush';
const mushEnvs = () => all('env').filter(isMushEnv).sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || byName(a, b));
const batches = () => all('batch').filter(b => !b.archived);
const batchesIn = id => batches().filter(b => b.envId === id).sort(byName);
const mushBox = b => get(b?.envId);

/* ---------- Phasen ---------- */
/* Die Phasen stehen in der Reihenfolge des Zuchtgangs. Weitergeschaltet wird nur vom Nutzer. */
const MUSH_PHASES = [
  {k: 'inoculate', l: 'Inokuliert', i: '💉', icon: 'syringe'},
  {k: 'colonize', l: 'Durchwachsen', i: '🧫', icon: 'germination'},
  {k: 'initiate', l: 'Fruchtung eingeleitet', i: '🚿', icon: 'water'},
  {k: 'pinning', l: 'Pinning', i: '🌱', icon: 'seedling'},
  {k: 'fruiting', l: 'Fruchtung', i: '🍄', icon: 'mushroom'},
  {k: 'rest', l: 'Ruhe', i: '🌙', icon: 'lightOff'},
  {k: 'spent', l: 'Abgeerntet', i: '📦', icon: 'archive'},
];
const MPH = Object.fromEntries(MUSH_PHASES.map(p => [p.k, p]));
const mushPhaseIcon = k => picsartIcon(MPH[k]?.icon, MPH[k]?.i || '🍄');
/* Fruchtungsklima gilt, sobald eingeleitet wurde */
const FRUIT_PHASES = ['initiate', 'pinning', 'fruiting', 'rest'];

function batchPhase(b, date = ymd()) {
  const set = b?.phases || {};
  let found = MPH.inoculate;
  for (const p of MUSH_PHASES) if (set[p.k] && set[p.k] <= date) found = p;
  return found;
}
const batchStart = b => (b?.phases || {}).inoculate || (b?.created || '').slice(0, 10) || ymd();
const batchDay = (b, date = ymd()) => Math.max(1, dayDiff(batchStart(b), date) + 1);
function batchPhaseDay(b, date = ymd()) {
  const ph = batchPhase(b, date), since = (b.phases || {})[ph.k] || batchStart(b);
  return Math.max(1, dayDiff(since, date) + 1);
}

/* ---------- Kulturen ---------- */
/* Richtwerte aus den Quellen in docs/pilzzucht.md. t = °C, h = % rel. Luftfeuchte,
   co2 = ppm als Anhalt für die Frischluft, run = Tage Durchwachsen, flush = Tage je Welle.
   Nur legale Speisepilze. Eigene Kulturen trägt der Nutzer selbst ein. */
const MUSH_CULTURES = [
  {key: 'oyster', name: 'Austernseitling', latin: 'Pleurotus ostreatus', run: [18, 24], runDays: [10, 20], t: [7, 18], h: [85, 95], co2: 800, flush: [5, 10],
    note: 'Robust und schnell. Reagiert bei wenig Frischluft sofort mit langen Stielen und kleinen Hüten.'},
  {key: 'blueOyster', name: 'Blauer Austernseitling', latin: 'Pleurotus columbinus', run: [18, 24], runDays: [7, 14], t: [7, 18], h: [85, 95], co2: 1000, flush: [5, 10],
    note: 'Wie der Austernseitling, mag es eher kühl.'},
  {key: 'pulmo', name: 'Sommerausternseitling', latin: 'Pleurotus pulmonarius', run: [24, 29], runDays: [8, 14], t: [18, 24], h: [90, 95], co2: 800, flush: [3, 5],
    note: 'Verträgt Wärme besser als der normale Austernseitling.'},
  {key: 'pink', name: 'Rosenseitling', latin: 'Pleurotus djamor', run: [24, 30], runDays: [7, 10], t: [20, 30], h: [85, 90], co2: 1000, flush: [3, 5],
    note: 'Die wärmste Kultur hier. Wächst sehr schnell und hält sich nach der Ernte nur kurz.'},
  {key: 'golden', name: 'Limonenseitling', latin: 'Pleurotus citrinopileatus', run: [24, 29], runDays: [10, 14], t: [21, 29], h: [90, 95], co2: 1000, flush: [3, 5],
    note: 'Warm und feucht. Büschel sehen schnell fertig aus, bevor sie es sind.'},
  {key: 'king', name: 'Kräuterseitling', latin: 'Pleurotus eryngii', run: [22, 24], runDays: [12, 16], t: [15, 21], h: [85, 90], co2: 2000, flush: [4, 8],
    note: 'Braucht etwas mehr CO₂ als die anderen Seitlinge, sonst werden die Stiele dünn.'},
  {key: 'shiitake', name: 'Shiitake', latin: 'Lentinula edodes', run: [21, 27], runDays: [35, 70], t: [14, 17], h: [85, 95], co2: 1400, flush: [5, 8],
    note: 'Langes Durchwachsen, der Block bräunt sich. Zwischen den Wellen braucht er eine Pause.'},
  {key: 'pioppino', name: 'Pioppino', latin: 'Cyclocybe aegerita', run: [21, 27], runDays: [14, 21], t: [13, 18], h: [90, 95], co2: 2000, flush: [4, 6],
    note: 'Braucht beim Einleiten einen kühlen Reiz.'},
  {key: 'lions', name: 'Igelstachelbart', latin: 'Hericium erinaceus', run: [21, 24], runDays: [12, 24], t: [18, 24], h: [90, 95], co2: 1000, flush: [4, 5],
    note: 'Mag es feucht. Wird die Luft zu trocken, bleiben die Stacheln kurz.'},
  {key: 'enoki', name: 'Enoki', latin: 'Flammulina velutipes', run: [21, 24], runDays: [14, 18], t: [10, 16], h: [90, 95], co2: 3000, flush: [5, 8],
    note: 'Die einzige Kultur hier, die viel CO₂ will: Davon werden die Stiele lang.'},
  {key: 'reishi', name: 'Reishi', latin: 'Ganoderma lucidum', run: [21, 27], runDays: [10, 20], t: [21, 27], h: [90, 95], co2: 2000, flush: [40, 60],
    note: 'Dauert lange. Viel CO₂ gibt Geweihe, wenig Frischluft braucht es trotzdem nicht.'},
];
const MUSH_CUSTOM = 'custom';
const culture = key => MUSH_CULTURES.find(c => c.key === key) || null;
const cultureOf = e => culture(e?.cultureKey);
function cultureName(e) {
  if (!e) return '';
  const c = cultureOf(e);
  return c ? c.name : (e.cultureName || '').trim() || 'Kultur offen';
}

/* Eigene Kultur: der Nutzer trägt seine Werte an der Box ein, sonst gibt es keinen Zielbereich. */
function ownCare(e) {
  const own = e?.own || {};
  const pair = (a, b) => a != null && b != null ? [a, b] : null;
  return {run: pair(own.runFrom, own.runTo), t: pair(own.tFrom, own.tTo), h: pair(own.hFrom, own.hTo), co2: own.co2 ?? null, runDays: null, flush: null, note: ''};
}
const careOf = e => cultureOf(e) || ownCare(e);

/* Der empfindlichste Stand zählt: Sobald eine Charge eingeleitet ist, gilt das Fruchtungsklima. */
function mushPhase(e, date = ymd()) {
  const bs = batchesIn(e.id).filter(b => batchStart(b) <= date);
  if (!bs.length) return null;
  const live = bs.filter(b => batchPhase(b, date).k !== 'spent');
  if (!live.length) return 'spent';
  return live.some(b => FRUIT_PHASES.includes(batchPhase(b, date).k)) ? 'fruit' : 'run';
}

/* Zielbereich für Klima-Eintrag und Zeltkarte. Ohne Kultur und ohne eigene Werte: kein Ziel. */
/* Wurde in diesem Behälter vor höchstens vier Tagen eine Charge eingeleitet? */
function justInitiated(e, date) {
  return batchesIn(e.id).some(b => {
    const at = (b.phases || {}).initiate;
    return at && at <= date && dayDiff(at, date) <= 4 && batchPhase(b, date).k !== 'spent';
  });
}
function mushCare(e, date = ymd()) {
  const phase = mushPhase(e, date);
  if (!phase || phase === 'spent') return null;
  const c = careOf(e), fruit = phase === 'fruit';
  const t = fruit ? c.t : c.run;
  let h = fruit ? c.h : [60, 80];
  if (!t) return null;
  /* Erste vier Tage nach dem Einleiten feuchter, damit die Primordien nicht vertrocknen (Cornell) */
  const fresh = fruit && h && justInitiated(e, date);
  if (fresh) h = [Math.max(85, h[0]), Math.max(h[1], 85)];
  const name = cultureName(e);
  return {
    l: (fruit ? 'Fruchtung' : 'Durchwachsen') + (fresh ? ', erste Tage' : ''),
    culture: name,
    t, h,
    light: fruit ? 'Hell genug zum Lesen, etwa 12 Stunden am Tag. Kein bestimmtes Spektrum.' : 'Dunkel, Licht bringt jetzt nichts.',
    air: fruit ? 'Mehrmals am Tag kräftig lüften' + (c.co2 ? ', Anhalt unter ' + fmtN(c.co2, 0) + ' ppm CO₂' : '') + '.' : 'Keine Frischluft nötig, der Beutel oder Filter reicht.',
    co2: fruit ? c.co2 : null,
  };
}

/* ---------- Aktionen ---------- */
const MUSH_ACTIONS = {
  mushInoculate: {k: 'mushInoculate', l: 'Inokuliert', i: '💉', icon: 'syringe', color: 'phase'},
  mushMoisten: {k: 'mushMoisten', l: 'Befeuchtet', i: '💦', icon: 'hum', color: 'climate'},
  mushAir: {k: 'mushAir', l: 'Gelüftet', i: '🌬️', icon: 'circ', color: 'climate'},
  mushInit: {k: 'mushInit', l: 'Fruchtung eingeleitet', i: '🚿', icon: 'water', color: 'phase'},
  mushHarvest: {k: 'mushHarvest', l: 'Ernte', i: '⚖️', icon: 'harvest', color: 'harvest'},
  mushContam: {k: 'mushContam', l: 'Kontamination', i: '🦠', icon: 'contam', color: 'pest'},
  mushClean: {k: 'mushClean', l: 'Gereinigt', i: '🧼', icon: 'clean', color: 'note'},
};
const MUSH_ACT_LIST = Object.values(MUSH_ACTIONS);
/* Mit einem Tipp buchbar, der Rest öffnet das Formular */
const MUSH_TAP_ACTS = ['mushMoisten', 'mushAir', 'mushClean'];
const MUSH_TASK_ACTS = [['mushMoisten', '💦 Befeuchten'], ['mushAir', '🌬️ Lüften'], ['mushContam', '🦠 Kontamination prüfen']];
const isMushLog = l => (l?.acts || []).some(a => MUSH_ACTIONS[a]);

/* ---------- Ernte und biologische Effizienz ---------- */
const mushHarvests = id => logsOfEnv(id, true).filter(l => l.mush && l.mush.fresh != null).sort((a, b) => a.date.localeCompare(b.date));
const harvestsOfBatch = b => mushHarvests(b.envId).filter(l => (l.plantIds || []).includes(b.id));
/* Flush-Nummer wird nicht gespeichert, sondern aus den Ernten gezählt: Löschen und Korrigieren bleiben stimmig. */
const flushCount = b => harvestsOfBatch(b).length;
const nextFlush = b => flushCount(b) + 1;
function freshTotal(b) {
  return harvestsOfBatch(b).reduce((sum, l) => sum + (l.mush.fresh || 0) / Math.max(1, (l.plantIds || []).length), 0);
}
function dryTotal(b) {
  return harvestsOfBatch(b).reduce((sum, l) => sum + (l.mush.dry || 0) / Math.max(1, (l.plantIds || []).length), 0);
}
/* BE % = frische Ernte ÷ Trockensubstrat. In der Pilzzucht die übliche Kennzahl. */
function bioEfficiency(b) {
  const kg = +b?.dryKg;
  if (!kg || kg <= 0) return null;
  const fresh = freshTotal(b);
  return fresh > 0 ? Math.round(fresh / (kg * 1000) * 100) : null;
}
const boxFresh = e => batchesIn(e.id).reduce((n, b) => n + freshTotal(b), 0);
function boxEfficiency(e) {
  const bs = batchesIn(e.id).filter(b => +b.dryKg > 0);
  if (!bs.length) return null;
  const fresh = bs.reduce((n, b) => n + freshTotal(b), 0), kg = bs.reduce((n, b) => n + +b.dryKg, 0);
  return fresh > 0 ? Math.round(fresh / (kg * 1000) * 100) : null;
}
const mushDays = n => n === 1 ? '1 Tag' : n + ' Tagen';
const mushAgo = n => n <= 0 ? 'heute' : n === 1 ? 'gestern' : 'vor ' + n + ' Tagen';
const mushGrams = g => g >= 1000 ? fmtN(g / 1000, 2) + ' kg' : fmtN(g, 0) + ' g';

/* ---------- Kontamination ---------- */
/* Die App ordnet nur Möglichkeiten mit Gründen dafür und dagegen. Was gespeichert wird,
   wählt der Nutzer. Quellen: docs/pilzzucht.md */
const CONTAM_SIGNS = [
  {k: 'green', l: 'Grüne Sporen'},
  {k: 'fluffy', l: 'Weißer, flauschiger Belag über dem Substrat'},
  {k: 'cobweb', l: 'Graue Spinnweben, wachsen über Nacht'},
  {k: 'blackHeads', l: 'Schwarze Köpfchen auf hohen Fäden'},
  {k: 'yellowRings', l: 'Gelbe oder blaugrüne Kreise'},
  {k: 'slime', l: 'Nasse, schmierige Stellen'},
  {k: 'sour', l: 'Säuerlicher Geruch'},
  {k: 'musty', l: 'Muffiger Geruch'},
  {k: 'capSpots', l: 'Braune Flecken auf den Hüten'},
  {k: 'flies', l: 'Kleine schwarze Mücken'},
  {k: 'stall', l: 'Myzel wächst nicht weiter'},
];
const CONTAM_SIGN = Object.fromEntries(CONTAM_SIGNS.map(s => [s.k, s.l]));
const CONTAMS = [
  {k: 'trichoderma', name: 'Trichoderma (Grünschimmel)', for: ['green', 'fluffy', 'stall'], against: ['sour', 'slime', 'flies'],
    look: 'Erst ein weißer, auffällig schneller Belag, dann leuchtend blaugrüne Sporen.',
    why: 'Kommt mit Staub und über die Hände herein und wächst schneller als die Kultur.',
    step: 'Den befallenen Beutel verschlossen und ungeöffnet entsorgen, nicht im Raum aufschneiden. Danach Box, Werkzeug und Hände reinigen.'},
  {k: 'cobweb', name: 'Spinnwebschimmel', for: ['cobweb', 'musty'], against: ['green', 'sour'],
    look: 'Grauer, wattiger Flaum, der sich in ein bis zwei Tagen über alles legt.',
    why: 'Zu wenig Luftbewegung bei hoher Luftfeuchte.',
    step: 'Befallene Stelle früh mit 3 % Wasserstoffperoxid einsprühen, mehr lüften und die Luftfeuchte senken.'},
  {k: 'rhizopus', name: 'Schwarzer Brotschimmel', for: ['blackHeads', 'fluffy'], against: ['green', 'slime'],
    look: 'Wie Spinnweben, aber mit winzigen schwarzen Köpfchen auf langen Fäden.',
    why: 'Sporen aus Staub und Erde, oft über Fliegen.',
    step: 'Substrat verschlossen entsorgen. Die Sporen reizen die Atemwege, also nicht daran riechen.'},
  {k: 'penicillium', name: 'Penicillium', for: ['yellowRings', 'musty'], against: ['cobweb', 'slime'],
    look: 'Runde Flecken, erst weiß, dann grün oder gelb.',
    why: 'Sehr feine Sporen aus der Raumluft, meist schon bei der Brut oder beim Beimpfen.',
    step: 'Kleine Stellen beobachten, großflächigen Befall entsorgen. Sauberer beimpfen.'},
  {k: 'bacillus', name: 'Nassfleck / Sauerfäule', for: ['slime', 'sour', 'stall'], against: ['green', 'cobweb'],
    look: 'Graue, schleimige Stellen, meist unten, mit säuerlichem Geruch.',
    why: 'Bakteriensporen überleben das Sterilisieren, wenn das Korn vorher nicht lange genug gewässert wurde.',
    step: 'Charge entsorgen. Beim nächsten Mal das Korn 12 bis 24 Stunden bei Zimmertemperatur quellen lassen.'},
  {k: 'pseudomonas', name: 'Braune Flecken (Pseudomonas)', for: ['capSpots'], against: ['green', 'cobweb', 'stall'],
    look: 'Braune Flecken auf den Hüten, später schmierig.',
    why: 'Zu viel Wasser auf den Pilzen: zu oft gesprüht, Kondenswasser oder zu wenig Frischluft.',
    step: 'Nicht direkt auf die Pilze sprühen und mehr lüften, damit die Hüte abtrocknen. Die Ernte bleibt essbar.'},
  {k: 'gnats', name: 'Trauermücken', for: ['flies', 'stall'], against: ['green', 'capSpots'],
    look: 'Kleine schwarze Mücken an der Box, die Larven fressen im Myzel.',
    why: 'Kommen von außen herein und tragen Schimmelsporen mit.',
    step: 'Gelbtafeln aufhängen, Öffnungen mit feinem Gaze schließen. Sie verschleppen Schimmel, deshalb nicht laufen lassen.'},
];
const contamByKey = k => CONTAMS.find(c => c.k === k) || null;

/* Rangfolge wie bei „Blätter prüfen“: höchstens drei, mit Gründen dafür und dagegen. */
function contamRank(signs) {
  const set = new Set(signs || []);
  if (!set.size) return [];
  return CONTAMS.map(c => {
    const pro = c.for.filter(s => set.has(s)), con = c.against.filter(s => set.has(s));
    return {c, pro, con, score: pro.length * 2 - con.length};
  }).filter(x => x.pro.length).sort((a, b) => b.score - a.score || a.c.name.localeCompare(b.c.name)).slice(0, 3);
}
function contamRankHTML(signs) {
  const list = contamRank(signs);
  if (!list.length) return signs?.length ? '<p class="muted small">Dazu passt keins der hinterlegten Bilder. Trag ein Foto und eine Notiz ein.</p>' : '';
  const names = s => s.map(k => CONTAM_SIGN[k]).join(', ').toLowerCase();
  return list.map(({c, pro, con}, i) => `<div class="mush-guess ${i ? '' : 'top'}"><label class="mush-pick"><input type="radio" name="contamPick" value="${c.k}"><b>${esc(c.name)}</b></label>
    <div class="small">${esc(c.look)}</div>
    <div class="small"><span class="k">Dafür</span> ${esc(names(pro))}${con.length ? `<br><span class="k">Dagegen</span> ${esc(names(con))}` : ''}</div>
    <div class="small muted">${esc(c.step)}</div></div>`).join('')
    + '<p class="muted tiny">Die App vergleicht nur, was du angetippt hast. Welche Ursache gespeichert wird, wählst du.</p>';
}

/* ---------- Abschnitte im Eintrag-Formular ---------- */
function mushHarvestSection(entry) {
  const m = entry?.mush || {};
  return `<h4>${picsartIcon('harvest', '⚖️')} Ernte</h4>
   <div class="grid2">${nf('m_fresh', 'Frisch gesamt (g)', m.fresh, 'z. B. 420')}${nf('m_dry', 'Trocken gesamt (g)', m.dry, 'später')}</div>
   <div class="muted small" style="margin-top:6px">Anteil je Charge = Gesamt ÷ Anzahl gewählter Chargen. Das Trockengewicht kannst du später nachtragen.</div>
   <div data-mush-flush class="small" style="margin-top:6px"></div>`;
}
function mushContamSection(entry) {
  const saved = entry?.contam || {};
  return `<h4>${picsartIcon('contam', '🦠')} Kontamination</h4>
   <div class="small">Was siehst oder riechst du? Mehrfachauswahl.</div>
   <div class="chips" style="margin-top:8px" data-multi="contam">${CONTAM_SIGNS.map(s => `<button type="button" class="chip ${(saved.signs || []).includes(s.k) ? 'on' : ''}" data-v="${s.k}">${esc(s.l)}</button>`).join('')}</div>
   <div data-contam-guess aria-live="polite"></div>`;
}
/* Bindet beide Abschnitte: Flush-Nummer und Rangfolge aktualisieren sich beim Tippen. */
function bindMush(sheet, {batchIds, entry}) {
  const guess = $('[data-contam-guess]', sheet), flush = $('[data-mush-flush]', sheet);
  const draw = () => {
    const signs = $$('[data-multi=contam] .chip.on', sheet).map(b => b.dataset.v);
    const picked = $('[name=contamPick]:checked', sheet)?.value || entry?.contam?.cause;
    guess.innerHTML = contamRankHTML(signs);
    const hit = picked && $(`[name=contamPick][value="${picked}"]`, sheet);
    if (hit) hit.checked = true;
    const bs = batchIds().map(get).filter(Boolean);
    flush.innerHTML = bs.length === 1 ? `Das wird <b>Flush ${nextFlush(bs[0])}</b> von ${esc(bs[0].name)}.` : bs.length ? `Für ${bs.length} Chargen.` : '<span class="muted">Noch keine Charge gewählt.</span>';
  };
  $$('[data-multi=contam] .chip', sheet).forEach(b => b.addEventListener('click', () => setTimeout(draw, 0)));
  sheet.addEventListener('change', ev => {
    if (ev.target.name === 'contamPick') draw();
  });
  draw();
  return draw;
}
function readMushHarvest(sheet) {
  const v = n => num($(`[name=${n}]`, sheet)?.value);
  const fresh = v('m_fresh'), dry = v('m_dry');
  if (fresh == null && dry == null) return null;
  if (fresh != null && fresh < 0 || dry != null && dry < 0) return 'negative';
  return {fresh: fresh ?? 0, ...(dry != null ? {dry} : {})};
}
function readContam(sheet) {
  const signs = $$('[data-multi=contam] .chip.on', sheet).map(b => b.dataset.v);
  const cause = $('[name=contamPick]:checked', sheet)?.value || null;
  if (!signs.length && !cause) return null;
  return {signs, ...(cause && signs.length ? {cause} : {})};
}
/* Zeilen im Tagebuch */
function mushLogLines(l) {
  const out = [];
  if (l.mush) {
    const p = [];
    if (l.mush.fresh != null) p.push('frisch ' + mushGrams(l.mush.fresh));
    if (l.mush.dry != null) p.push('trocken ' + mushGrams(l.mush.dry));
    if ((l.plantIds || []).length > 1) p.push(l.plantIds.length + ' Chargen');
    if (p.length) out.push([picsartIcon('harvest', '⚖️'), p.join(' · ')]);
  }
  if (l.contam) {
    const c = contamByKey(l.contam.cause);
    const signs = (l.contam.signs || []).map(k => CONTAM_SIGN[k]).filter(Boolean).join(', ');
    out.push([picsartIcon('contam', '🦠'), (c ? '<b>' + esc(c.name) + '</b>' : 'Kontamination geprüft') + (signs ? ' · ' + esc(signs) : '')]);
  }
  return out;
}

/* ---------- Übersicht ---------- */
function mushKpis() {
  const es = mushEnvs(), bs = batches().filter(b => batchPhase(b).k !== 'spent');
  const fresh = es.reduce((n, e) => n + boxFresh(e), 0);
  return [[es.length, es.length === 1 ? 'Pilzbox' : 'Pilzboxen'], [bs.length, bs.length === 1 ? 'Charge' : 'Chargen'], [fresh ? mushGrams(fresh) : '—', 'frisch geerntet', true]];
}
function mushPhaseLine(e) {
  const bs = batchesIn(e.id);
  if (!bs.length) return '<span class="tent-phase">Box leer</span>';
  const counts = {};
  bs.forEach(b => {
    const k = batchPhase(b).k;
    counts[k] = (counts[k] || 0) + 1;
  });
  const keys = MUSH_PHASES.filter(p => counts[p.k]);
  const top = keys[keys.length - 1], rest = bs.length - counts[top.k];
  return `<span class="tent-phase">${mushPhaseIcon(top.k)} ${top.l}${counts[top.k] > 1 ? ' · ' + counts[top.k] : ''}${rest ? ' <span class="muted">+' + rest + '</span>' : ''}</span>`;
}
function mushInfo(e) {
  const rows = [], bs = batchesIn(e.id);
  if (!bs.length) return '';
  const be = boxEfficiency(e), fresh = boxFresh(e);
  const line = (icon, text, bad) => `<div class="tent-line"><span>${icon}</span><span class="${bad ? 'st bad' : ''}">${text}</span></div>`;
  rows.push(climLine(e));
  const open = openContam(e);
  if (open) rows.push(line(picsartIcon('contam', '🦠'), esc(open.name.replace(/\s*\(.*\)/, '')) + ' ' + mushAgo(dayDiff(open.date, ymd())) + ' eingetragen', true));
  rows.push(line(picsartIcon('germination', '🧫'), bs.length + (bs.length === 1 ? ' Charge · ' : ' Chargen · ') + esc(cultureName(e))));
  if (fresh) rows.push(line(picsartIcon('harvest', '⚖️'), 'Bisher ' + mushGrams(fresh) + (be ? ' · BE ' + be + ' %' : '')));
  return rows.join('');
}
/* Ein eingetragener Befund gilt 21 Tage, danach läuft er aus. */
const CONTAM_DAYS = 21;
function openContam(e) {
  const l = logsOfEnv(e.id, true).filter(x => x.contam?.cause && dayDiff(x.date.slice(0, 10), ymd()) <= CONTAM_DAYS).sort((a, b) => b.date.localeCompare(a.date))[0];
  const c = l && contamByKey(l.contam.cause);
  return c ? {name: c.name, date: l.date.slice(0, 10), key: c.k} : null;
}

function mushCard(e) {
  const bs = batchesIn(e.id);
  const info = mushInfo(e);
  return `<div class="ecard mush-card" data-mush-card="${esc(e.id)}" data-tone="clay">
   <button class="ehead" onclick="${invCall('go', {v: 'mushBox', id: e.id, tab: 'batches'})}">
    <div class="tent-row"><div class="ename" data-user-text>${picsartIcon('mushroom', '🍄')} ${esc(e.name)}</div>${mushPhaseLine(e)}</div>
   </button>
   ${info ? `<div class="tent-info">${info}</div>` : ''}
   ${mushQuick(e)}
   ${bs.length ? `<div class="pstrip">${bs.map(batchMini).join('')}<button data-new-item class="pmini add" onclick="${invCall('editBatch', null, e.id)}"><div class="pthumb">＋</div><div class="pmname">Charge</div></button></div>` : ''}</div>`;
}
function mushQuick(e, batchId) {
  const tap = k => invCall('mushTap', k, e.id, ...(batchId ? [[batchId]] : []));
  return `<div class="eqa mush-quick"><button data-action="climate" onclick="${invCall('quickClimate', e.id)}"><span>🌡️</span>Klima</button>
   <button data-action="climate" onclick="${tap('mushMoisten')}"><span>💦</span>Befeuchten</button>
   <button data-action="climate" onclick="${tap('mushAir')}"><span>🌬️</span>Lüften</button></div>`;
}
function batchMini(b) {
  const ph = batchPhase(b);
  return `<button class="pmini" onclick="${invCall('go', {v: 'batch', id: b.id, tab: 'log'})}"><div class="pthumb">${picsartIcon('mushroom', '🍄')}</div><div class="pmname" data-user-text>${miniName(b.name)}</div><div class="pmsub">${ph.l} T${batchPhaseDay(b)}</div></button>`;
}

function vMush() {
  const es = mushEnvs();
  const head = bighead('Pilzzucht');
  if (!es.length) return head + `<div class="wrap"><div class="empty"><div class="big">🍄</div>Noch keine Pilzbox.<p class="muted small">Eine Pilzbox ist ein Zuchtbehälter: Growbox, Martha-Zelt, Monotub oder ein Regal. Die Zelte und Pflanzen bleiben davon unberührt.</p></div>
   <button data-new-item class="btn primary block" onclick="editMushEnv()">＋ Pilzbox anlegen</button>
   ${mushKnowledgeRow()}</div>`;
  return head + `<div class="wrap">${es.map(mushCard).join('')}
   <button data-new-item class="btn block" style="margin-top:14px" onclick="editMushEnv()">＋ Pilzbox anlegen</button>
   ${mushKnowledgeRow()}</div>`;
}
const mushKnowledgeRow = () => typeof knowledgeRows === 'function' ? `<div class="h2">Wissen</div><div>${knowledgeRows(['pilze-grundlagen', 'pilze-substrat', 'pilze-klima', 'pilze-kontamination'])}</div>` : '';
/* Eine Zeile zum Nachlesen, dort wo die Box benutzt wird */
const mushBoxKnowledge = e => typeof knowledgeRows !== 'function' ? '' : `<div class="know-more">${knowledgeRows([mushPhase(e) === 'fruit' ? 'pilze-ernte' : 'pilze-klima'])}</div>`;

/* ---------- Eine Box ---------- */
function vMushBox() {
  const e = get(R.id);
  if (!e) return vMush();
  const tab = ['batches', 'log', 'charts', 'gallery'].includes(R.tab) ? R.tab : 'batches';
  const nav = tabs([['batches', 'Chargen'], ['log', 'Tagebuch'], ['charts', 'Verlauf'], ['gallery', 'Galerie']], tab);
  const title = head(e.name, 'mushMenu()');
  const logs = logsOfEnv(e.id, true);
  if (tab === 'charts') return title + `<div class="wrap chart-view">${nav}${chartDashboard(e)}</div>`;
  if (tab === 'log') return title + `<div class="wrap">${nav}${logFilterBar(logs)}${timeline(filterLogs(logs), 'env')}</div>`;
  if (tab === 'gallery') return title + `<div class="wrap">${nav}${gallery(photosOf(logs))}</div>`;
  const bs = batchesIn(e.id), care = mushCare(e);
  return title + `<div class="wrap mush-view">${nav}
   <section class="card mush-box" data-tone="clay">
    <div class="tent-meta"><span>${[e.boxKind && MUSH_BOX_KINDS.find(k => k[0] === e.boxKind)?.[1], e.size].filter(Boolean).map(esc).join(' · ') || 'Art und Größe über ⋯ → Bearbeiten'}</span><button class="btn" onclick="${invCall('editMushEnv', e.id)}">${picsartIcon('germination', '🧫')} Kultur wählen</button></div>
    ${bs.length ? `<div class="tent-info">${climLine(e)}${care ? `<div class="muted tiny climate-target">${targetText(care)}</div>` : '<div class="muted tiny climate-target">Kein Zielbereich: Kultur oder eigene Werte fehlen.</div>'}</div>` : ''}
    ${care ? `<div class="mush-guide">${mushGuideRow('lightOn', 'Licht', care.light)}${mushGuideRow('circ', 'Frischluft', care.air)}</div>` : ''}
    ${mushActions(e, bs)}
    ${mushNextStep(e, bs)}
    ${mushYield(e, bs)}
   </section>
   ${bs.length ? bs.map(batchRow).join('') : `<div class="empty"><div class="big">🧫</div>Noch keine Charge in dieser Box.</div>`}
   <button data-new-item class="btn block" style="margin-top:12px" onclick="${invCall('editBatch', null, e.id)}">＋ Charge anlegen</button>
   ${mushBoxKnowledge(e)}
  </div>`;
}
const mushGuideRow = (icon, label, text) => `<div class="mush-guide-row"><span class="mush-guide-icon">${picsartIcon(icon)}</span><span><b>${label}</b> ${esc(text)}</span></div>`;
const MUSH_BOX_KINDS = [['box', 'Growbox'], ['martha', 'Martha-Zelt'], ['tub', 'Monotub'], ['shelf', 'Regal'], ['chamber', 'Fruchtungsbox'], ['other', 'Sonstiges']];

function mushActions(e, bs) {
  /* Symbol ausdrücklich setzen: 🚿 würde sonst als Bewässerung ersetzt */
  const act = (k, icon, label, call) => `<button data-action="${MUSH_ACTIONS[k]?.color || 'action'}" onclick="${call}"><span aria-hidden="true">${picsartIcon(MUSH_ACTIONS[k]?.icon, MUSH_ACTIONS[k]?.i || icon)}</span>${label}</button>`;
  const log = acts => invCall('editLog', {envId: e.id, acts});
  return `<div class="eqa mush-actions" role="group" aria-label="Aktionen für diese Pilzbox">
   ${act('mushInoculate', '💉', 'Inokulieren', log(['mushInoculate']))}
   ${act('mushMoisten', '💦', 'Befeuchten', invCall('mushTap', 'mushMoisten', e.id))}
   ${act('mushAir', '🌬️', 'Lüften', invCall('mushTap', 'mushAir', e.id))}
   <button data-action="climate" onclick="${invCall('quickClimate', e.id)}"><span aria-hidden="true">🌡️</span>Klima</button>
   ${act('mushInit', '🚿', 'Fruchtung', log(['mushInit']))}
   ${bs.length ? act('mushHarvest', '⚖️', 'Ernte', log(['mushHarvest'])) : ''}
   ${act('mushContam', '🦠', 'Befall', log(['mushContam']))}
   <button data-action="photo" onclick="${invCall('editLog', {envId: e.id, acts: ['photo']})}"><span aria-hidden="true">📷</span>Foto</button>
   <button data-action="reminder" onclick="${invCall('editTask', null, e.id)}"><span aria-hidden="true">🔔</span>Erinnern</button>
  </div>`;
}

/* Nur der nächste Schritt mit einem Knopf, wie am Zelt. */
function mushNextStep(e, bs) {
  const open = openContam(e);
  if (open) {
    const c = contamByKey(open.key);
    return `<div class="sec on mush-step" data-mush-step="contam" style="--ci:#a42e44;--ce:#d6a0ad"><h4>${picsartIcon('contam', '🦠')} ${esc(c.name)}</h4><div class="small">${esc(c.step)}</div>
     <button class="btn" onclick="${invCall('editLog', {envId: e.id, acts: ['mushContam']})}">Kontrolle eintragen</button></div>`;
  }
  if (!bs.length) return '';
  const care = careOf(e), ready = bs.filter(b => batchPhase(b).k === 'fruiting');
  const colonizing = bs.filter(b => batchPhase(b).k === 'colonize');
  if (ready.length) {
    const days = care.flush ? `Meist ${rng(care.flush, ' Tage', 0)} nach dem Pinnen.` : '';
    return `<div class="sec on mush-step" style="--ci:#8a4f3c;--ce:#cbb0a2"><h4>${picsartIcon('mushroom', '🍄')} Nächster Schritt</h4>
     <div class="small">${ready.length === 1 ? esc(ready[0].name) + ' fruchtet' : ready.length + ' Chargen fruchten'} seit ${mushDays(batchPhaseDay(ready[0]))}. ${esc(days)} Bei Seitlingen gilt: ernten, solange die Hutränder noch eingerollt sind.</div>
     <button class="btn primary" onclick="${invCall('editLog', {envId: e.id, acts: ['mushHarvest'], plantIds: ready.map(b => b.id)})}">${picsartIcon('harvest', '⚖️')} Ernte eintragen</button></div>`;
  }
  if (colonizing.length) {
    const b = colonizing[0], day = batchPhaseDay(b), run = care.runDays;
    const text = run ? (day >= run[0] ? `Durchwachsen seit ${mushDays(day)}, laut Richtwert ${rng(run, ' Tage', 0)}. Prüf, ob der Block ganz weiß ist.` : `Durchwachsen seit ${mushDays(day)}. Richtwert sind ${rng(run, ' Tage', 0)}.`) : `Durchwachsen seit ${mushDays(day)}.`;
    return `<div class="sec on mush-step" style="--ci:#637030;--ce:#bac58c"><h4>${picsartIcon('germination', '🧫')} Nächster Schritt</h4><div class="small">${esc(text)}</div>
     <button class="btn" onclick="${invCall('editLog', {envId: e.id, acts: ['mushInit'], plantIds: colonizing.map(x => x.id)})}">${picsartIcon('water', '🚿')} Fruchtung einleiten</button></div>`;
  }
  return '';
}
function mushYield(e, bs) {
  const fresh = boxFresh(e);
  if (!fresh) return '';
  const be = boxEfficiency(e), kg = bs.reduce((n, b) => n + (+b.dryKg || 0), 0);
  return `<div class="sec on" style="--ci:#426886;--ce:#9cb4c9"><h4>${picsartIcon('harvest', '⚖️')} Ertrag dieser Box</h4>
   <div class="small">${mushGrams(fresh)} frisch${bs.some(b => dryTotal(b)) ? ' · ' + mushGrams(bs.reduce((n, b) => n + dryTotal(b), 0)) + ' trocken' : ''}${kg ? ' · Substrat trocken ' + fmtN(kg, 2) + ' kg' : ''}${be ? ' · <b>BE ' + be + ' %</b>' : ''}</div>
   ${be ? '<div class="muted tiny">BE % = frische Ernte ÷ Trockensubstrat. 75 bis 100 % gelten als gut.</div>' : '<div class="muted tiny">Für BE % fehlt die Trockenmenge des Substrats an der Charge.</div>'}</div>`;
}
function batchRow(b) {
  const ph = batchPhase(b), be = bioEfficiency(b), fresh = freshTotal(b), n = flushCount(b);
  const meta = [b.substrate, (+b.dryKg ? fmtN(b.dryKg, 2) + ' kg trocken' : ''), 'inokuliert ' + fmtDay(batchStart(b)), ph.l + ' T' + batchPhaseDay(b), n ? 'Flush ' + n : ''].filter(Boolean);
  return `<button class="prow mush-batch" data-tone="clay" onclick="${invCall('go', {v: 'batch', id: b.id, tab: 'log'})}"><b data-user-text>${mushPhaseIcon(ph.k)} ${esc(b.name)}</b>
   <div class="muted small">${meta.map(esc).join(' · ')}</div>
   ${fresh ? `<div class="small">${mushGrams(fresh)} frisch${be ? ' · BE ' + be + ' %' : ''}</div>` : ''}</button>`;
}

/* ---------- Eine Charge ---------- */
function vBatch() {
  const b = get(R.id);
  if (!b) return vMush();
  const e = mushBox(b);
  const tab = ['log', 'gallery'].includes(R.tab) ? R.tab : 'log';
  const nav = tabs([['log', 'Tagebuch'], ['gallery', 'Galerie']], tab);
  const logs = all('log').filter(l => (l.plantIds || []).includes(b.id)).sort((a, b2) => b2.date.localeCompare(a.date));
  const ph = batchPhase(b), be = bioEfficiency(b);
  const title = head(b.name, 'batchMenu()');
  const facts = `<div class="card mush-batch-head" data-tone="clay">
    <div class="tent-meta"><span>${[cultureName(e), b.substrate, +b.dryKg ? fmtN(b.dryKg, 2) + ' kg trocken' : ''].filter(Boolean).map(esc).join(' · ')}</span><button class="btn" onclick="${invCall('editBatch', b.id)}">Bearbeiten</button></div>
    <div class="tent-info"><div class="tent-line"><span>${mushPhaseIcon(ph.k)}</span><span>${ph.l} · Tag ${batchPhaseDay(b)} · insgesamt ${batchDay(b)} Tage</span></div>
     ${e ? `<div class="tent-line"><span>${picsartIcon('mushroom', '🍄')}</span><span>Steht in ${esc(e.name)}</span></div>` : ''}
     ${freshTotal(b) ? `<div class="tent-line"><span>${picsartIcon('harvest', '⚖️')}</span><span>${flushCount(b)} Flush${flushCount(b) === 1 ? '' : 'es'} · ${mushGrams(freshTotal(b))} frisch${be ? ' · BE ' + be + ' %' : ''}</span></div>` : ''}</div>
    ${mushPhaseStrip(b)}
    ${e ? mushQuick(e, b.id) : ''}</div>`;
  if (tab === 'gallery') return title + `<div class="wrap">${nav}${facts}${gallery(photosOf(logs))}</div>`;
  return title + `<div class="wrap">${nav}${facts}${timeline(logs, 'env')}</div>`;
}
function mushPhaseStrip(b) {
  const now = batchPhase(b).k;
  return `<div class="mush-phases">${MUSH_PHASES.map(p => {
    const date = (b.phases || {})[p.k];
    return `<button class="mush-phase ${p.k === now ? 'on' : ''} ${date ? 'done' : ''}" onclick="${invCall('editBatch', b.id)}" title="${esc(p.l)}"><span>${mushPhaseIcon(p.k)}</span><small>${date ? fmtShort(date) : p.l}</small></button>`;
  }).join('')}</div>`;
}


/* ---------- Formulare ---------- */
function editMushEnv(id) {
  const ex = id ? get(id) : null;
  const own = ex?.own || {};
  const o = openOverlay(`<div class="shead"><button class="btn" data-x>Abbrechen</button><b>${picsartIcon('mushroom', '🍄')} ${ex ? 'Pilzbox' : 'Neue Pilzbox'}</b><button class="btn primary" data-s>Sichern</button></div>
   <div class="sbody"><div class="in">
    <label class="field"><span>Name</span><input name="name" value="${esc(ex?.name || '')}" placeholder="z. B. Pilzbox 1"></label>
    <div class="lbl">Art</div><div class="chips" data-single="boxKind">${MUSH_BOX_KINDS.map(([k, l]) => `<button type="button" class="chip ${(ex?.boxKind || 'box') === k ? 'on' : ''}" data-v="${k}">${esc(l)}</button>`).join('')}</div>
    <label class="field" style="margin-top:12px"><span>Größe</span><input name="size" value="${esc(ex?.size || '')}" placeholder="z. B. 60 × 60 × 120"></label>
    <div class="lbl">Kultur</div>
    <select name="cultureKey" aria-label="Kultur">${MUSH_CULTURES.map(c => `<option value="${c.key}" ${ex?.cultureKey === c.key ? 'selected' : ''}>${esc(c.name)} · ${esc(c.latin)}</option>`).join('')}<option value="${MUSH_CUSTOM}" ${ex && !culture(ex.cultureKey) ? 'selected' : ''}>Eigene Kultur</option></select>
    <div data-culture-note class="muted small" style="margin-top:6px"></div>
    <div data-own hidden>
     <label class="field" style="margin-top:10px"><span>Name der Kultur</span><input name="cultureName" value="${esc(ex?.cultureName || '')}" placeholder="z. B. Braunkappe"></label>
     <div class="lbl">Eigene Zielwerte</div>
     <div class="grid2">${nf('runFrom', 'Durchwachsen von °C', own.runFrom)}${nf('runTo', 'bis °C', own.runTo)}</div>
     <div class="grid2">${nf('tFrom', 'Fruchtung von °C', own.tFrom)}${nf('tTo', 'bis °C', own.tTo)}</div>
     <div class="grid2">${nf('hFrom', 'Luftfeuchte von %', own.hFrom)}${nf('hTo', 'bis %', own.hTo)}</div>
     <div class="grid2">${nf('co2', 'CO₂ höchstens ppm', own.co2, 'optional')}</div>
     <p class="muted small">Ohne eigene Werte zeigt die App für diese Box keinen Zielbereich. Sie erfindet keine.</p>
    </div>
    <div class="lbl">Notiz</div><textarea aria-label="Notiz" name="note" placeholder="Brut, Herkunft, Besonderheiten">${esc(ex?.note || '')}</textarea>
    ${ex ? '<button class="btn danger block" style="margin-top:20px" data-del>Pilzbox löschen</button>' : ''}
   </div></div>`);
  const sel = $('[name=cultureKey]', o), ownBox = $('[data-own]', o), note = $('[data-culture-note]', o);
  const upd = () => {
    const c = culture(sel.value);
    ownBox.hidden = !!c;
    note.textContent = c ? c.note : '';
  };
  sel.onchange = upd;
  upd();
  $$('[data-single] .chip', o).forEach(b => b.onclick = () => {
    $$('.chip', b.parentElement).forEach(x => x.classList.remove('on'));
    b.classList.add('on');
  });
  setTimeout(() => $('[name=name]', o)?.focus(), 250);
  if (ex) $('[data-del]', o).onclick = saveAction(o, async () => {
    const bs = batchesIn(ex.id);
    const k = await dialog(`<p><b>${esc(ex.name)}</b> löschen?${bs.length ? ` ${bs.length} ${bs.length === 1 ? 'Charge bleibt' : 'Chargen bleiben'} erhalten und verliert${bs.length === 1 ? '' : 'en'} nur die Box.` : ''}</p><button class="btn danger" data-k="y">Löschen</button><button class="btn" data-k="">Abbrechen</button>`);
    if (k !== 'y') return;
    await putFormItems(bs.map(b => ({...b, envId: null})), [], [ex.id]);
    closeOverlay(o);
    R = {v: 'mush'};
    render();
    toast('Pilzbox gelöscht');
  });
  $('[data-s]', o).onclick = saveAction(o, async () => {
    const name = $('[name=name]', o).value.trim();
    if (!name) return toast('Bitte einen Namen eintragen');
    const key = sel.value, custom = !culture(key);
    const v = n => num($(`[name=${n}]`, o).value);
    const record = {
      ...(ex || {id: uid(), type: 'env', kind: 'mush', colorTone: 'clay', order: mushEnvs().length, created: new Date().toISOString()}),
      name, size: $('[name=size]', o).value.trim(), note: $('[name=note]', o).value.trim(),
      boxKind: $('[data-single=boxKind] .chip.on', o)?.dataset.v || 'box',
      cultureKey: custom ? '' : key,
      cultureName: custom ? $('[name=cultureName]', o).value.trim() : '',
      own: custom ? {runFrom: v('runFrom'), runTo: v('runTo'), tFrom: v('tFrom'), tTo: v('tTo'), hFrom: v('hFrom'), hTo: v('hTo'), co2: v('co2')} : null,
    };
    record.kind = 'mush';
    if (!badRange(record)) return;
    await putFormItems([record]);
    closeOverlay(o);
    if (!ex) go({v: 'mushBox', id: record.id, tab: 'batches'});
    else render();
    toast('Gespeichert');
  });
}
/* Eigene Zielwerte müssen zueinander passen, sonst stünde ein unmöglicher Bereich an der Box. */
function badRange(e) {
  const o = e.own;
  if (!o) return true;
  for (const [a, b, label] of [['runFrom', 'runTo', 'Durchwachsen'], ['tFrom', 'tTo', 'Fruchtung'], ['hFrom', 'hTo', 'Luftfeuchte']]) {
    if (o[a] != null && o[b] != null && o[a] > o[b]) {
      toast(`Bei „${label}“ ist der erste Wert größer als der zweite`);
      return false;
    }
  }
  if (o.hFrom != null && (o.hFrom < 0 || o.hFrom > 100) || o.hTo != null && (o.hTo < 0 || o.hTo > 100)) {
    toast('Luftfeuchte liegt zwischen 0 und 100 %');
    return false;
  }
  return true;
}

function editBatch(id, envId) {
  const ex = id ? get(id) : null;
  const boxes = mushEnvs();
  if (!ex && !boxes.length) return toast('Lege zuerst eine Pilzbox an');
  const eid = ex?.envId || envId || boxes[0].id;
  const phases = {...(ex?.phases || {})};
  const o = openOverlay(`<div class="shead"><button class="btn" data-x>Abbrechen</button><b>${picsartIcon('germination', '🧫')} ${ex ? 'Charge' : 'Neue Charge'}</b><button class="btn primary" data-s>Sichern</button></div>
   <div class="sbody"><div class="in">
    <label class="field"><span>Name</span><input name="name" value="${esc(ex?.name || '')}" placeholder="z. B. Auster #1"></label>
    <div class="lbl">Pilzbox</div><div class="chips">${boxes.map(e => `<button type="button" class="chip ${e.id === eid ? 'on' : ''}" data-env="${e.id}">${esc(e.name)}</button>`).join('')}</div>
    <label class="field" style="margin-top:12px"><span>Substrat</span><input name="substrate" list="mushsub" value="${esc(ex?.substrate || '')}" placeholder="z. B. Strohpellets"></label>
    <datalist id="mushsub">${['Strohpellets', 'Buchenspäne', 'Buchenspäne mit Kleie', 'Stroh', 'Kaffeesatz', 'Masters Mix', 'Roggen (Körnerbrut)'].map(x => `<option value="${x}">`).join('')}</datalist>
    <div class="grid2">${nf('dryKg', 'Substrat trocken (kg)', ex?.dryKg, 'für BE %')}${nf('spawnKg', 'Brut (kg)', ex?.spawnKg, 'optional')}</div>
    <div class="lbl">Phasen</div>
    <div class="mush-dates">${MUSH_PHASES.map(p => `<label class="field"><span>${esc(p.l)}</span><input type="date" name="ph_${p.k}" max="${ymd()}" value="${esc(phases[p.k] || (p.k === 'inoculate' && !ex ? ymd() : ''))}"></label>`).join('')}</div>
    <div class="muted small">Leere Felder bedeuten: noch nicht so weit. Die App schaltet nichts von selbst weiter.</div>
    <div class="lbl">Notiz</div><textarea aria-label="Notiz" name="note" placeholder="Brutquelle, Charge, Besonderheiten">${esc(ex?.note || '')}</textarea>
    ${ex ? '<button class="btn danger block" style="margin-top:20px" data-del>Charge löschen</button>' : ''}
   </div></div>`);
  let pick = eid;
  $$('[data-env]', o).forEach(b => b.onclick = () => {
    pick = b.dataset.env;
    $$('[data-env]', o).forEach(x => x.classList.toggle('on', x === b));
  });
  setTimeout(() => $('[name=name]', o)?.focus(), 250);
  if (ex) $('[data-del]', o).onclick = saveAction(o, async () => {
    const k = await dialog(`<p><b>${esc(ex.name)}</b> löschen? Einträge und Fotos dieser Charge bleiben im Tagebuch der Box.</p><button class="btn danger" data-k="y">Löschen</button><button class="btn" data-k="">Abbrechen</button>`);
    if (k !== 'y') return;
    await putFormItems([], [], [ex.id]);
    closeOverlay(o);
    R = {v: 'mushBox', id: ex.envId, tab: 'batches'};
    render();
    toast('Charge gelöscht');
  });
  $('[data-s]', o).onclick = saveAction(o, async () => {
    const name = $('[name=name]', o).value.trim();
    if (!name) return toast('Bitte einen Namen eintragen');
    const set = {};
    let last = '';
    for (const p of MUSH_PHASES) {
      const v = $(`[name=ph_${p.k}]`, o).value;
      if (!v) continue;
      if (v > ymd()) return toast('Phasendaten dürfen nicht in der Zukunft liegen');
      if (last && v < last) return toast('Die Phasendaten müssen in der Reihenfolge des Zuchtgangs liegen');
      set[p.k] = last = v;
    }
    if (!Object.keys(set).length) set.inoculate = ymd();
    const record = {
      ...(ex || {id: uid(), type: 'batch', created: new Date().toISOString()}),
      type: 'batch', name, envId: pick, phases: set,
      substrate: $('[name=substrate]', o).value.trim(),
      dryKg: num($('[name=dryKg]', o).value), spawnKg: num($('[name=spawnKg]', o).value),
      note: $('[name=note]', o).value.trim(),
    };
    await putFormItems([record]);
    closeOverlay(o);
    render();
    toast('Gespeichert');
  });
}

/* ---------- Mit einem Tipp buchen ---------- */
async function mushTap(kind, envId, batchIds) {
  const a = MUSH_ACTIONS[kind];
  if (!a) return;
  const e = get(envId);
  const ids = batchIds && batchIds.length ? batchIds : batchesIn(envId).map(b => b.id);
  const l = {id: uid(), type: 'log', envId, envName: e?.name, plantIds: ids, date: nowLocal(), acts: [kind], photos: []};
  await putFormItems([l]);
  render();
  toast(a.i + ' ' + a.l, [['Bearbeiten', () => editLog(get(l.id))], ['Rückgängig', async () => {
    await putFormItems([], [], [l.id]);
    render();
  }]]);
}

/* ---------- Menüs ---------- */
async function mushMenu() {
  const e = get(R.id);
  if (!e) return;
  const k = await sheetMenu([['edit', 'Bearbeiten'], ['batch', 'Charge anlegen'], ['task', 'Erinnerung']]);
  if (k === 'edit') editMushEnv(e.id);
  if (k === 'batch') editBatch(null, e.id);
  if (k === 'task') editTask(null, e.id);
}
async function batchMenu() {
  const b = get(R.id);
  if (!b) return;
  const k = await sheetMenu([['edit', 'Bearbeiten'], ['log', 'Eintrag']]);
  if (k === 'edit') editBatch(b.id);
  if (k === 'log') editLog({envId: b.envId, plantIds: [b.id]});
}

/* ---------- Heute und Kalender ---------- */
/* Erinnerungen laufen über die vorhandenen Aufgaben. Hier kommt nur dazu, was die Box selbst meldet. */
function mushDueRows() {
  return mushEnvs().flatMap(e => {
    const open = openContam(e);
    if (!open) return [];
    return [{envId: e.id, name: e.name, text: open.name}];
  });
}

/* ================= Wissen: sechs Artikel =================
   Gleicher Rahmen wie die Coco-Artikel. Quellen und Annahmen: docs/pilzzucht.md
   Klimawerte kommen immer aus MUSH_CULTURES, nicht aus eigenen Zahlen im Text. */

const mushArticle = opts => cocoArticle({date: '25.12.2026', ...opts});
const mushSources = () => [
  knowledgeLink('https://smallfarms.cornell.edu/projects/mushrooms/methods-of-commercial-mushroom-cultivation-in-the-northeastern-united-states/2-seven-stages-of-cultivation', 'Cornell Small Farms: Seven Stages of Cultivation') + ' – Phasen, Klima, Frischluft, Licht',
  knowledgeLink('https://growersofmushroom.it/en/pages/parametri-di-coltivazione-per-specie', 'Growers of Mushroom: Kulturparameter je Art') + ' – Temperatur, Luftfeuchte, CO₂',
  knowledgeLink('https://grocycle.com/mushroom-contamination/', 'GroCycle: Mushroom Contamination') + ' – Kontaminationen erkennen',
  knowledgeLink('https://extension.psu.edu/green-mold-of-mushrooms', 'Penn State Extension: Green Mold of Mushrooms') + ' – Trichoderma',
];

function mushBasicsArticle() {
  return mushArticle({
    lead: [
      'Ein Pilz ist keine Pflanze. Er betreibt keine Fotosynthese, sondern verdaut sein Substrat von außen. Licht steuert bei ihm nur die Form, nicht das Wachstum.',
      'Was du erntest, ist nur der Fruchtkörper. Der eigentliche Pilz ist das Myzel im Substrat und lebt dort weiter.',
    ],
    sections: [
      ['Der Weg einer Kultur', cocoCard(cocoSteps([
        '<b>Kultur.</b> Aus Sporen oder einem Stück Fruchtkörper wächst Myzel, meist auf Agar.',
        '<b>Brut.</b> Das Myzel durchwächst Körner. Diese Körnerbrut ist die Saat für das Substrat.',
        '<b>Inokulation.</b> Brut kommt ins vorbereitete Substrat, etwa 5 bis 10 % der Masse.',
        '<b>Durchwachsen.</b> Dunkel und warm, bis der Block ganz weiß ist. Frischluft braucht es dabei nicht.',
        '<b>Einleiten.</b> Kühler, heller, feuchter und viel Frischluft. Das ist der Reiz zum Fruchten.',
        '<b>Pinning.</b> Kleine Köpfchen (Primordien) erscheinen. Jetzt nicht mehr stören.',
        '<b>Ernte und Pause.</b> Nach der Welle ruht der Block, dann kommt der nächste Flush.',
      ]))],
      ['Warum Frischluft so wichtig ist', cocoCard('<p>Pilze atmen wie wir: Sie verbrauchen Sauerstoff und geben CO₂ ab. Steht die Luft, steigt das CO₂ im Behälter schnell an. Die meisten Arten reagieren darauf mit langen Stielen und kleinen, trichterförmigen Hüten.</p><p>Bei Pflanzen ist CO₂ ein Dünger, bei Pilzen ein Bremsklotz. Deshalb hat der Pilzbereich ein CO₂-Feld, die Zelte nicht.</p>')],
      ['Die drei Zahlen je Kultur', cocoTable(['Kultur', 'Durchwachsen', 'Fruchtung', 'Luftfeuchte'],
        MUSH_CULTURES.map(c => [c.name, rng(c.run, ' °C', 0), rng(c.t, ' °C', 0), rng(c.h, ' %', 0)]))],
    ],
    folds: [['Hintergrund: Flush und Pause', '<div class="card"><p>Ein Block gibt meist zwei bis vier Wellen. Die erste ist die größte, danach nimmt es deutlich ab. Zwischen den Wellen sammelt das Myzel wieder Reserven, das dauert je nach Art eine bis drei Wochen.</p><p>Bricht der Ertrag früher ein als erwartet, liegt es meist am Wasser: Der Block trocknet mit jeder Welle aus.</p></div>']],
    more: ['pilze-substrat', 'pilze-klima'],
    sources: mushSources(),
  });
}

function mushSubstrateArticle() {
  return mushArticle({
    lead: [
      'Sauberkeit entscheidet mehr als alles andere. Jeder Schimmel wächst schneller als dein Pilz und ist nur im Vorsprung zu schlagen.',
      'Zwei Wege: Holzsubstrate werden sterilisiert, Stroh wird pasteurisiert. Was du nimmst, hängt von der Kultur ab.',
    ],
    sections: [
      ['Sterilisieren oder pasteurisieren?', cocoTable(['Verfahren', 'Womit', 'Wofür'], [
        ['Sterilisieren', 'Druckkochtopf, etwa 121 °C, 1,5 bis 2,5 Stunden', 'Körnerbrut, Holzspäne mit Kleie, Masters Mix'],
        ['Pasteurisieren', 'Heißes Wasser 65 bis 80 °C, 1 bis 2 Stunden', 'Stroh und Strohpellets für Seitlinge'],
        ['Kalk-Pasteurisierung', 'Kalkwasser, 12 bis 24 Stunden kalt', 'Stroh, ohne Kochen'],
      ]) + cocoNote('Nährstoffreiches Substrat braucht immer den Druckkochtopf. Pasteurisiertes Stroh funktioniert nur, weil Seitlinge sehr durchsetzungsstark sind.')],
      ['Sauber arbeiten, ohne Labor', cocoCard(cocoSteps([
        '<b>Ruhige Luft.</b> Fenster zu, Lüftung aus, 15 Minuten vorher nicht putzen oder staubsaugen.',
        '<b>Flächen wischen</b> mit 70 % Alkohol, Hände und Außenseite der Tüte ebenso.',
        '<b>Kurz offen.</b> Beutel nur so lange öffnen, wie nötig, und nicht darüber sprechen oder atmen.',
        '<b>Viel Brut.</b> Mehr Brut heißt kürzeres Durchwachsen und weniger Zeit für Schimmel.',
      ]))],
      ['Wie feucht ist richtig?', cocoCard('<p>Die Faustregel heißt Quetschtest: Du drückst eine Handvoll Substrat kräftig zusammen. Es sollen ein paar Tropfen kommen, kein Strahl. Zu nasses Substrat kippt ins Bakterielle, zu trockenes wächst langsam durch.</p>')],
    ],
    folds: [['Hintergrund: Wie viel Brut?', '<div class="card"><p>Üblich sind 5 bis 10 % Brut bezogen auf das feuchte Substrat, bei Stroh gern mehr. Mehr Brut kostet nur Brut, spart aber Tage – und jeder gesparte Tag ist ein Tag weniger Risiko.</p></div>']],
    more: ['pilze-kontamination', 'pilze-grundlagen'],
    sources: mushSources(),
  });
}

function mushClimateArticle() {
  return mushArticle({
    lead: [
      'Durchwachsen und Fruchten sind zwei verschiedene Klimas. Dazwischen stellst du fast alles um.',
      'Luftfeuchte hoch halten, aber nicht die Pilze nass machen: Wasser auf dem Hut gibt braune Flecken.',
    ],
    sections: [
      ['Durchwachsen', cocoCard('<p>Warm, dunkel, geschlossen. Frischluft ist nicht nötig, der Filter im Beutel reicht. Licht bringt in dieser Phase nichts.</p><p>Die Temperatur im Block liegt einige Grad über der Raumtemperatur, weil das Myzel selbst Wärme erzeugt. Bei dicht gestapelten Blöcken deshalb eher kühler halten.</p>')],
      ['Fruchtung', cocoCard('<p>Kühler, hell und viel Frischluft. „Hell genug zum Lesen“ reicht völlig, ein bestimmtes Spektrum braucht es nicht. Zwölf Stunden am Tag sind üblich.</p><p>Beim Lüften gilt: lieber kurz und kräftig als dauerhaft schwach. Ein kurzer kompletter Luftwechsel alle paar Stunden bringt mehr als ein ständig leicht geöffneter Spalt, der nur die Luftfeuchte frisst.</p>')],
      ['Luftfeuchte', cocoCard('<p>In den ersten Tagen nach dem Einleiten über 85 %, damit die Primordien nicht vertrocknen. Danach reichen etwa 80 %. Nicht auf die Pilze sprühen, sondern an Wände und Boden.</p>' + cocoNote('Trockene Hutränder, die einreißen, heißen zu trocken. Lange Stiele mit kleinen Hüten heißen zu wenig Frischluft. Beides sieht man am selben Tag.'))],
      ['Deine Kulturen', cocoTable(['Kultur', 'Fruchtung', 'Luftfeuchte', 'CO₂ als Anhalt'],
        MUSH_CULTURES.map(c => [c.name, rng(c.t, ' °C', 0), rng(c.h, ' %', 0), 'unter ' + fmtN(c.co2, 0) + ' ppm']))],
    ],
    folds: [['Hintergrund: Woher die CO₂-Werte kommen', '<div class="card"><p>Die Werte sind Erfahrungswerte aus dem gewerblichen Anbau, keine scharfen Grenzen. Enoki ist die Ausnahme: Dort wird CO₂ bewusst hoch gehalten, weil die langen Stiele erwünscht sind.</p><p>Ein CO₂-Messgerät ist nett, aber nicht nötig. Die Pilze selbst zeigen es dir zuverlässiger.</p></div>']],
    more: ['pilze-grundlagen', 'pilze-ernte'],
    sources: mushSources(),
  });
}

function mushContamArticle() {
  return mushArticle({
    lead: [
      'Grün ist fast immer Trichoderma und fast immer verloren. Entscheidend ist, dass du den Beutel nicht im Raum öffnest.',
      'Der Rest unterscheidet sich vor allem im Geruch und in der Geschwindigkeit.',
    ],
    sections: [
      ['Woran du es erkennst', cocoTable(['Was du siehst', 'Wahrscheinlich', 'Was tun'],
        CONTAMS.map(c => [c.look, c.name, c.step]))],
      ['Die wichtigste Regel', cocoCard('<p>Einen befallenen Block nie im Zuchtraum aufschneiden oder ausschütten. Eine einzige Trichoderma-Stelle setzt Millionen Sporen frei, und die bleiben wochenlang im Raum. Beutel zubinden, nach draußen tragen, danach Flächen wischen.</p>')],
      ['Vorbeugen', cocoCard(cocoSteps([
        '<b>Sauber trennen.</b> Arbeiten mit offener Brut nie dort, wo befallene Blöcke standen.',
        '<b>Fliegen draußen halten.</b> Trauermücken tragen Schimmelsporen von Block zu Block.',
        '<b>Nicht zu nass.</b> Stehendes Wasser im Behälter ist die Einladung für Bakterien.',
        '<b>Genug Brut nehmen,</b> damit der Block schnell zu ist.',
      ]))],
    ],
    folds: [['Hintergrund: Warum Grünschimmel so stark ist', '<div class="card"><p>Trichoderma lebt davon, andere Pilze zu zersetzen. In der gewerblichen Champignonzucht verursachte ein einzelner Stamm (Th4) in Pennsylvania zwischen 1994 und 1996 Ernteausfälle von 30 bis 100 %. Dagegen hilft keine Behandlung, nur Hygiene.</p></div>']],
    more: ['pilze-substrat', 'pilze-klima'],
    sources: mushSources(),
  });
}

function mushHarvestArticle() {
  return mushArticle({
    lead: [
      'Geerntet wird, bevor der Pilz Sporen wirft. Bei Seitlingen heißt das: solange die Hutränder noch eingerollt sind.',
      'Die Kennzahl der Pilzzucht ist BE %: frische Ernte geteilt durch das trockene Substrat.',
    ],
    sections: [
      ['Wann ernten?', cocoCard(cocoTable(['Kultur', 'Zeichen', 'Dauer der Welle'], [
        ['Seitlinge', 'Hutränder noch leicht eingerollt, bevor sie flach oder wellig werden', rng(culture('oyster').flush, ' Tage', 0)],
        ['Shiitake', 'Hut zu etwa 70 % geöffnet, Schleier gerade gerissen', rng(culture('shiitake').flush, ' Tage', 0)],
        ['Igelstachelbart', 'Stacheln noch kurz und weiß, vor dem Vergilben', rng(culture('lions').flush, ' Tage', 0)],
        ['Pioppino', 'Bevor der Schleier reißt, dann sporen sie stark', rng(culture('pioppino').flush, ' Tage', 0)],
      ])) + cocoNote('Ein Büschel immer ganz ernten, nicht einzelne Pilze herauspflücken: Die Reste faulen und ziehen Bakterien an.')],
      ['Biologische Effizienz', cocoCard('<p>BE % = frische Ernte ÷ Trockengewicht des Substrats × 100. Ein Block mit 2 kg trockenem Substrat, der 1,5 kg frische Pilze bringt, liegt bei 75 %.</p><p>Als Anhalt: 75 bis 100 % über alle Wellen gelten als gut, über 100 % ist sehr gut. Die Zahl sagt nichts über Geschmack, nur über die Ausbeute.</p>' + cocoNote('Dafür trägst du an der Charge die Trockenmenge des Substrats ein. Ohne sie rechnet die App nichts aus und erfindet auch nichts.'))],
      ['Zwischen den Wellen', cocoCard('<p>Nach der Ernte die Schnittstelle sauber halten und den Block wieder etwas feuchter stellen. Viele tauchen ihn für ein paar Stunden in kaltes Wasser. Die nächste Welle kommt meist nach ein bis drei Wochen.</p><p>Wird der Block weich, riecht sauer oder bleibt zwei Wochen ohne Reaktion, ist er durch.</p>')],
    ],
    folds: [['Hintergrund: Trocknen und lagern', '<div class="card"><p>Frische Pilze halten im Kühlschrank wenige Tage, am besten in Papier statt in Folie. Zum Trocknen in Scheiben schneiden und bei etwa 40 bis 50 °C trocknen, bis sie brechen statt biegen.</p><p>Trockengewicht sind grob 10 % des Frischgewichts. Das Feld „Trocken gesamt“ im Ernte-Eintrag kannst du später nachtragen.</p></div>']],
    more: ['pilze-grundlagen', 'pilze-klima'],
    sources: mushSources(),
  });
}

/* Sachliche Einordnung ohne Anleitung: Diese Arten fallen in Deutschland unter das BtMG.
   Der Artikel nennt Biologie und Rechtslage und keine Zuchtschritte. */
function mushLegalArticle() {
  return mushArticle({
    lead: [
      '<i>Psilocybe cubensis</i> und die „Echten Hawaiianer“ (<i>Panaeolus cyanescens</i>, früher <i>Copelandia</i>) sind psilocybinhaltige Pilze.',
      'In Deutschland fällt ihre Zucht unter das Betäubungsmittelgesetz. Dieser Bereich der App ist deshalb artenneutral: Er zeichnet auf, was du einträgst, und enthält für diese Arten keine Zuchtanleitung und keine hinterlegten Zielwerte.',
    ],
    sections: [
      ['Die beiden Arten', cocoTable(['', 'Psilocybe cubensis', 'Panaeolus cyanescens'], [
        ['Lebensweise', 'Auf Rinderdung und gedüngtem Weideboden', 'Ebenfalls auf Dung, pantropisch'],
        ['Verbreitung', 'Tropen und Subtropen, Mittel- und Südamerika, Südostasien, Golfküste der USA', 'Tropen weltweit, Hawaii, Karibik, Südostasien'],
        ['Aussehen', 'Hut 1,6 bis 8 cm, braun, mit Ring am Stiel', 'Hut 1,5 bis 4 cm, hellbraun bis fast weiß ausblassend, ohne Ring'],
        ['Wirkstoffgehalt', 'Faustregel etwa 15 mg Psilocybin je Gramm Trockenmasse', 'In einer Untersuchung von 25 Proben rund 2,5 % Psilocybin und 1,2 % Psilocin'],
      ]) + cocoNote('Beide laufen beim Anfassen blau an. Das kommt daher, dass Psilocin bei Luftkontakt oxidiert, und gilt als Hinweis, nicht als Bestimmung.')],
      ['Rechtslage in Deutschland', cocoCard('<p>Psilocybin und Psilocin stehen in Anlage I des Betäubungsmittelgesetzes, also unter den nicht verkehrsfähigen Stoffen. Die allgemeinen Klauseln der Anlage erfassen auch biologisches Material, das zur Vermehrung oder Gewinnung dieser Stoffe geeignet ist, wenn ein Missbrauch zu Rauschzwecken beabsichtigt ist.</p><p>Der Bundesgerichtshof hat 2006 entschieden, dass Pilze unter den Pflanzenbegriff des § 2 Abs. 1 Nr. 1 BtMG fallen (1 StR 384/06). Anbau, Herstellung, Besitz und Handel sind damit nach § 29 BtMG strafbar.</p><p>Sporen selbst enthalten kein Psilocybin, deshalb wird ihr Verkauf teils anders bewertet. An der Strafbarkeit der Zucht ändert das nichts.</p>' + cocoNote('Das ist eine kurze Einordnung und keine Rechtsberatung.'))],
      ['Was der Pilzbereich stattdessen kann', cocoCard('<p>Die Struktur ist artenneutral: Boxen, Chargen, Phasen, Klima, Ernte je Flush und Kontamination funktionieren für jede Kultur. Hinterlegte Zielwerte und Anleitungen gibt es für die legalen Speisepilze. Für alles andere trägst du unter „Eigene Kultur“ deine eigenen Werte ein.</p>')],
    ],
    folds: [['Hintergrund: Warum „Echte Hawaiianer“', '<div class="card"><p>Der Name stammt aus dem Handel und meint <i>Panaeolus cyanescens</i>, die früher in der Gattung <i>Copelandia</i> stand. Mit Hawaii hat die Art nur zu tun, weil sie dort auf Weiden häufig vorkommt; ursprünglich ist sie pantropisch.</p><p>Botanisch gehören die beiden Arten in verschiedene Familien und sind nicht näher miteinander verwandt, obwohl sie dieselben Wirkstoffe bilden.</p></div>']],
    more: ['pilze-grundlagen'],
    sources: [
      knowledgeLink('https://www.gesetze-im-internet.de/btmg_1981/anlage_i.html', 'BtMG Anlage I') + ' – Psilocybin und Psilocin, allgemeine Klauseln',
      knowledgeLink('https://www.hrr-strafrecht.de/hrr/1/06/1-384-06.pdf', 'BGH, Beschluss vom 25.10.2006 – 1 StR 384/06') + ' – Pilze als „Pflanzen“ im Sinne des BtMG',
      knowledgeLink('https://en.wikipedia.org/wiki/Psilocybe_cubensis', 'Wikipedia: Psilocybe cubensis') + ' – Verbreitung, Aussehen, Gehalt',
      knowledgeLink('https://en.wikipedia.org/wiki/Panaeolus_cyanescens', 'Wikipedia: Panaeolus cyanescens') + ' – Verbreitung, Aussehen, Laussmann &amp; Meier-Giebing 2010',
    ],
  });
}
