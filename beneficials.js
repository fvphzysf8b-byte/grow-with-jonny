/* Pest findings, beneficial insects, prevention and powdery mildew.
   Suggestions are derived from saved entries. Nothing is written until the user saves a form.
   Species data and sources: docs/nuetzlinge.md */
const FINDING_DAYS = 21;
const FINDING_SNOOZE_DAYS = 14;
const CLIMATE_AVERAGE_DAYS = 7;
const FINDING_LEVELS = [['single', 'Einzelne Tiere'], ['spots', 'Einzelne Herde'], ['all', 'Überall']];

const PEST_INFO = {
  spiderMites: {l: 'Spinnmilben', signs: 'Helle Sprenkel auf dem Blatt, Tiere und runde Eier auf der Unterseite, später Gespinst.'},
  thrips: {l: 'Thripse', signs: 'Silbrige Flecken mit schwarzen Kotpunkten, schmale Larven auf der Blattunterseite, Fänge auf Blautafeln.',
    extra: 'Raubmilben auf den Blättern fressen nur junge Larven. Die Bodenraubmilbe erwischt zusätzlich die Puppen im Substrat.'},
  aphids: {l: 'Blattläuse', signs: 'Weiche Tiere in Gruppen an Trieben und Blattunterseiten, weiße Häutungsreste, klebriger Honigtau.'},
  fungusGnats: {l: 'Trauermücken', signs: 'Kleine schwarze Mücken am Topfrand und auf Gelbtafeln, glasige Larven mit schwarzem Kopf oben im Substrat.'},
  whitefly: {l: 'Weiße Fliege', signs: 'Weiße Falter fliegen beim Berühren der Blätter auf.'},
  broadMites: {l: 'Weichhaut-/Rostmilben', signs: 'Neue Blätter verdreht oder bronzefarben, Ränder eingerollt. Nur mit starker Vergrößerung sichtbar, leicht mit Nährstoffmangel zu verwechseln.',
    extra: 'Gegen Rostmilben an Hanf sind Raubmilben bisher nur im Labor getestet. Stark befallene Pflanzen besser aussortieren.'},
  rootAphids: {l: 'Wurzelläuse', signs: 'Wirkt wie Nährstoffmangel, olivrote Läuse sitzen an den Wurzeln.',
    extra: 'Bodenraubmilben allein reichen nicht. Substrat nach dem Durchgang entsorgen und das Zelt eine Woche leer lassen.'},
  mildew: {l: 'Mehltau', signs: 'Weiße, mehlige Flecken auf der Blattoberseite, die sich zuerst abwischen lassen und wiederkommen.'}
};
/* Names used by the existing problem chips. */
const PROBLEM_PESTS = {'Spinnmilben': 'spiderMites', 'Thripse': 'thrips', 'Trauermücken': 'fungusGnats', 'Blattläuse': 'aphids', 'Mehltau': 'mildew'};

/* amount: per m² and release [single, all]; area of use decides "place". Order = first choice first. */
const BENEFICIALS = [
  {key: 'persimilis', name: 'Phytoseiulus persimilis', kind: 'Raubmilbe', pests: ['spiderMites'], temp: [13, 27], rh: 60, amount: [2, 50], unit: 'Tiere', repeat: 7, visibleOnly: true,
    use: 'Etwa zwei Drittel direkt auf die Herde geben. Verhungert ohne Spinnmilben.'},
  {key: 'californicus', name: 'Neoseiulus californicus', kind: 'Raubmilbe', pests: ['spiderMites', 'broadMites'], temp: [13, 32], rh: 60, rhMin: 40, amount: [25, 125], unit: 'Tiere', repeat: 7,
    use: 'Wöchentlich, mindestens fünfmal. Tütchen nach 4 bis 6 Wochen erneuern.'},
  {key: 'swirskii', name: 'Amblyseius swirskii', kind: 'Raubmilbe', pests: ['thrips', 'whitefly', 'broadMites'], temp: [20, 32], rh: 60, amount: [50, 300], unit: 'Tiere', repeat: 28,
    use: 'Früh in der Blüte einsetzen, bevor die Pflanzen klebrig werden. Unter 18 °C wirkungslos.'},
  {key: 'cucumeris', name: 'Neoseiulus cucumeris', kind: 'Raubmilbe', pests: ['thrips'], temp: [12, 30], rh: 65, amount: [50, 100], unit: 'Tiere', repeat: 28, rests: {hours: 12, below: 21},
    use: 'Passt vor allem ins Anzuchtzelt. Tütchen nach etwa 4 Wochen erneuern.'},
  {key: 'scimitus', name: 'Stratiolaelaps scimitus', kind: 'Bodenraubmilbe', trade: 'Hypoaspis miles', pests: ['fungusGnats', 'thrips', 'rootAphids'], temp: [15, 30], soil: true, amount: [100, 150], unit: 'Tiere', repeat: 42,
    use: 'Auf das feuchte Substrat streuen, nicht untermischen. Alle 6 bis 8 Wochen erneuern.'},
  {key: 'feltiae', name: 'Steinernema feltiae', kind: 'SF-Nematoden', pests: ['fungusGnats'], temp: [8, 28], soil: true, amount: [.5, .75], unit: 'Mio.', repeat: 28,
    use: 'Abends auf das Substrat ausbringen, gleich nach dem Anrühren und dabei umrühren. Substrat 3 Wochen feucht halten.'},
  {key: 'chrysoperla', name: 'Chrysoperla carnea', kind: 'Florfliegenlarven', pests: ['aphids'], temp: [13, 35], amount: [5, 20], unit: 'Larven', repeat: 14,
    use: 'Direkt auf die Herde geben. Siedelt sich nicht an, daher nach 1 bis 2 Wochen nachsetzen.'},
  {key: 'matricariae', name: 'Aphidius matricariae', kind: 'Schlupfwespe', pests: ['aphids'], temp: [15, 30], amount: [.5, 2], unit: 'Tiere', repeat: 7, wasp: true, preventive: true,
    use: 'Vorbeugend in der Vegetation, nicht als Rettung. Beim Kauf auf genau diese Art achten.'},
  {key: 'aphidoletes', name: 'Aphidoletes aphidimyza', kind: 'Gallmücke', pests: ['aphids'], temp: [20, 25], amount: [1, 2], unit: 'Tiere', repeat: 7, minHours: 13,
    use: 'Braucht lange Tage, ruht bei 12 Stunden Licht.'},
  {key: 'encarsia', name: 'Encarsia formosa', kind: 'Schlupfwespe', pests: ['whitefly'], temp: [20, 27], rh: 50, amount: [2, 3], unit: 'Tiere', repeat: 14, wasp: true,
    use: 'Dreimal im Abstand von 1 bis 2 Wochen.'},
  {key: 'orius', name: 'Orius', kind: 'Raubwanze', pests: ['thrips'], temp: [15, 35], amount: [.5, 1], unit: 'Tiere', repeat: 14, minHours: 16,
    use: 'Nur bei langen Tagen sinnvoll, ruht in der Blüte.'}
];
const beneficial = key => BENEFICIALS.find(species => species.key === key);
const releaseUnits = [...new Set(BENEFICIALS.map(species => species.unit)), 'Tütchen'];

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
const agentRule = name => AGENT_RULES.find(rule => rule.match.test(name || ''));

/* ---------- Findings ---------- */

const isRelease = log => !!beneficial(log?.pest?.key);
const pestNames = keys => keys.map(key => PEST_INFO[key]?.l).filter(Boolean).join(', ');

/* Older problem entries name a pest without saying how certain it was. */
function findingOf(log) {
  if (log.finding) return log.finding;
  const pests = (log.problems || []).map(name => PROBLEM_PESTS[name]).filter(Boolean);
  return pests.length ? {result: 'suspect', pests} : null;
}

function findingText(finding) {
  if (!finding) return '';
  if (finding.result === 'none') return 'Nichts gefunden';
  const level = finding.result === 'sure' && FINDING_LEVELS.find(([key]) => key === finding.level);
  return `${finding.result === 'sure' ? 'Bestätigt' : 'Verdacht'}: ${pestNames(finding.pests || [])}${level ? ' · ' + level[1] : ''}`;
}

/* Entries that describe the plants now in the tent, newest first. */
function currentTentLogs(env) {
  const plants = new Set(plantsIn(env.id).map(plant => plant.id));
  const now = nowLocal();
  return logsOfEnv(env.id, true).filter(log => log.date <= now &&
    (!log.plantIds?.length ? log.envId === env.id : log.plantIds.some(id => plants.has(id))));
}

/* Open findings, one per pest. "Nothing found" closes older findings on the checked plants;
   a new finding also replaces older suspicions there. */
function openFindings(env) {
  const plants = plantsIn(env.id).map(plant => plant.id);
  if (!plants.length) return [];
  const since = addDays(ymd(), -FINDING_DAYS);
  const affected = log => log.plantIds?.length ? plants.filter(id => log.plantIds.includes(id)) : plants;
  const later = [];
  const open = new Map();
  for (const log of currentTentLogs(env)) {
    if (log.date.slice(0, 10) < since) break;
    const finding = findingOf(log);
    if (!finding) continue;
    const ids = affected(log);
    const closed = later.some(check => (check.result === 'none' || finding.result === 'suspect') && ids.every(id => check.ids.has(id)));
    if (!closed) for (const pest of (finding.pests || []).filter(key => PEST_INFO[key])) {
      const known = open.get(pest);
      if (!known || !known.sure && finding.result === 'sure') {
        open.set(pest, {pest, sure: finding.result === 'sure', level: finding.level || '', date: log.date.slice(0, 10), logId: log.id});
      }
    }
    if (log.finding) later.push({result: finding.result, ids: new Set(ids)});
  }
  return [...open.values()].sort((a, b) => b.sure - a.sure);
}

const lastInspection = env => currentTentLogs(env).find(log => (log.acts || []).includes('inspect'));

/* ---------- Conditions in the tent ---------- */

function tentArea(env) {
  const sides = String(env.size || '').replace(/,/g, '.').match(/\d+(\.\d+)?/g)?.slice(0, 2).map(Number);
  if (sides?.length !== 2 || sides.some(side => !side)) return null;
  const metres = sides.every(side => side < 10) ? sides : sides.map(side => side / 100);
  return metres[0] * metres[1];
}

function lightHours(env) {
  if (env.lightOn && env.lightOff) {
    const minutes = time => time.split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
    return ((minutes(env.lightOff) - minutes(env.lightOn) + 1440) % 1440 || 1440) / 60;
  }
  const hours = parseFloat(env.schedule);
  return Number.isFinite(hours) ? hours : null;
}

function averageClimate(env) {
  const since = addDays(ymd(), -CLIMATE_AVERAGE_DAYS);
  const now = nowLocal();
  const logs = logsOfEnv(env.id).filter(log => log.env && log.envId === env.id && log.date.slice(0, 10) > since && log.date <= now);
  const mean = key => {
    const values = logs.map(log => log.env[key]).filter(value => value != null);
    return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
  };
  return {temp: mean('temp'), rh: mean('rh')};
}

function tentConditions(env) {
  const flowering = plantsIn(env.id).map(plant => ageAt(plant)).filter(age => age.ph.k === 'flower');
  return {...averageClimate(env), hours: lightHours(env), area: tentArea(env),
    flowerWeek: flowering.length ? Math.max(...flowering.map(age => age.pweek)) : 0};
}

/* blocks: does not work here. cautions: works less well. facts: checked and fine. */
function speciesFit(species, conditions, level) {
  const blocks = [], cautions = [], facts = [];
  const {temp, rh, hours, flowerWeek} = conditions;
  const range = `${species.temp[0]}–${species.temp[1]} °C`;
  if (temp == null) cautions.push(`Temperatur der letzten ${CLIMATE_AVERAGE_DAYS} Tage fehlt, braucht ${range}`);
  else if (temp < species.temp[0] || temp > species.temp[1]) blocks.push(`Ø ${fmtN(temp, 1)} °C, braucht ${range}`);
  else facts.push(`Ø ${fmtN(temp, 1)} °C passt (${range})`);
  if (species.rh) {
    if (rh == null) cautions.push(`Luftfeuchte der letzten ${CLIMATE_AVERAGE_DAYS} Tage fehlt, ab ${species.rh} % ideal`);
    else if (rh >= species.rh) facts.push(`Ø ${fmtN(rh, 0)} % Luftfeuchte passt`);
    else if (species.rhMin && rh >= species.rhMin) facts.push(`Ø ${fmtN(rh, 0)} % Luftfeuchte geht, ab ${species.rh} % besser`);
    else cautions.push(`Ø ${fmtN(rh, 0)} % Luftfeuchte ist trocken, braucht ab ${species.rh} %`);
  }
  if (species.minHours && hours != null) {
    if (hours < species.minHours) blocks.push(`ruht bei ${fmtN(hours, 1)} Stunden Licht`);
    else facts.push(`${fmtN(hours, 1)} Stunden Licht passen`);
  }
  if (species.rests && hours != null && hours <= species.rests.hours) {
    if (temp != null && temp < species.rests.below) blocks.push(`ruht bei ${fmtN(hours, 1)} Stunden Licht unter ${species.rests.below} °C`);
    else cautions.push(`kann bei ${fmtN(hours, 1)} Stunden Licht ruhen, wenn es unter ${species.rests.below} °C wird`);
  }
  if (species.visibleOnly && level === 'single') cautions.push('lohnt sich erst bei deutlichem Befall');
  if (species.preventive && level) cautions.push('hilft vorbeugend, nicht gegen einen bestehenden Befall');
  if (flowerWeek >= 6 && !species.soil) cautions.push('ab Blütewoche 6 nicht mehr auf die Blüten streuen, nur gezielt auf Blätter');
  return {blocks, cautions, facts};
}

/* Soil mites only support against thrips and root aphids, so they never lead there. */
const supportsOnly = (species, pest) => species.key === 'scimitus' && pest !== 'fungusGnats';

function speciesFor(env, pest, level) {
  const conditions = tentConditions(env);
  return BENEFICIALS.filter(species => species.pests.includes(pest))
    .map(species => ({species, fit: speciesFit(species, conditions, level), support: supportsOnly(species, pest)}))
    .sort((a, b) => (a.fit.blocks.length > 0) - (b.fit.blocks.length > 0) || a.support - b.support ||
      a.fit.cautions.length - b.fit.cautions.length);
}

function roundAmount(value) {
  const step = value >= 1000 ? 50 : value >= 100 ? 10 : value >= 20 ? 5 : value >= 3 ? 1 : .1;
  return Math.round(Math.ceil(value / step - 1e-9) * step * 10) / 10;
}

function releaseAmount(species, area, level) {
  if (!area) return null;
  const [low, high] = species.amount;
  const perM2 = level === 'all' ? high : level === 'spots' ? (low + high) / 2 : low;
  const amount = roundAmount(perM2 * area);
  return species.unit === 'Mio.' ? amount : Math.ceil(amount);
}

const amountText = species => `${fmtN(species.amount[0], 2)}–${fmtN(species.amount[1], 2)} ${species.unit} pro m²`;

/* ---------- Releases and compatibility ---------- */

/* Latest release of each species, as long as it is probably still working. */
function activeReleases(env, date = ymd()) {
  const seen = new Set();
  return currentTentLogs(env).filter(log => {
    if (!isRelease(log) || log.date.slice(0, 10) > date || seen.has(log.pest.key)) return false;
    seen.add(log.pest.key);
    return dayDiff(log.date.slice(0, 10), date) < beneficial(log.pest.key).repeat;
  });
}

const openTasks = (envId, act) => all('task').filter(task => !task.done && task.envId === envId && task.act === act);
const releaseTask = (envId, key) => openTasks(envId, 'pest').find(task => task.beneficial === key);

/* Products a reminder will book: the chosen one, otherwise the last one used. */
function plannedAgent(task) {
  if (task.beneficial) return '';
  if (task.pestId) return get(task.pestId)?.name || '';
  return logsOfEnv(task.envId).find(log => log.pest?.name && !isRelease(log))?.pest.name || '';
}

const affects = (rule, species) => rule && (!rule.waspsOnly || species.wasp);

/* Warnings before releasing: products used recently or planned soon. */
function releaseConflicts(env, species, date) {
  const conflicts = [];
  const seen = new Set();
  for (const log of currentTentLogs(env)) {
    const rule = !isRelease(log) && agentRule(log.pest?.name);
    const day = log.date.slice(0, 10);
    if (!affects(rule, species) || day > date || seen.has(rule)) continue;
    seen.add(rule);
    if (dayDiff(day, date) < rule.days) conflicts.push(`${rule.l} (zuletzt ${fmtShort(day)}): ${rule.text}.`);
  }
  for (const task of openTasks(env.id, 'pest')) {
    const rule = agentRule(plannedAgent(task));
    if (affects(rule, species) && task.due && task.due <= addDays(date, species.repeat)) {
      conflicts.push(`${rule.l} ist für ${fmtShort(task.due)} geplant: ${rule.text}.`);
    }
  }
  return conflicts;
}

/* Warning before spraying while beneficials are at work. */
function sprayConflict(envId, name, date = ymd()) {
  const env = get(envId);
  const rule = agentRule(name);
  if (!env || env.type !== 'env' || !rule) return '';
  const active = activeReleases(env, date).filter(log => affects(rule, beneficial(log.pest.key)));
  if (!active.length) return '';
  return `In ${env.name} sind Nützlinge im Einsatz (${active.map(log => log.pest.name).join(', ')}). ${rule.l}: ${rule.text}.`;
}

const compatHTML = lines => lines.length
  ? `<div class="pest-note" role="status">${picsartIcon('defense', '🐞')}<div><b>Verträglichkeit</b>${lines.map(line => `<p>${esc(line)}</p>`).join('')}</div></div>` : '';

/* ---------- Inspection form (section in the entry form) ---------- */

const pestChip = (key, on) => `<button type="button" class="chip ${on ? 'on' : ''}" aria-pressed="${on}" data-finding-pest="${key}">${PEST_INFO[key].l}</button>`;

function findingSection(finding) {
  const {result = '', pests = [], level = ''} = finding || {};
  const choice = (name, value, label, current) =>
    `<button type="button" class="chip ${value === current ? 'on' : ''}" aria-pressed="${value === current}" data-${name}="${value}">${label}</button>`;
  return `<h4>${picsartIcon('inspect', '🔍')} Befund</h4>
    <div class="chips">${[['none', 'Nichts gefunden'], ['suspect', 'Verdacht'], ['sure', 'Bestätigt']].map(([k, l]) => choice('finding-result', k, l, result)).join('')}</div>
    <div data-finding-pests ${result && result !== 'none' ? '' : 'hidden'}>
      <div class="lbl">Schädling</div><div class="chips">${Object.keys(PEST_INFO).filter(key => key !== 'mildew').map(key => pestChip(key, pests.includes(key))).join('')}</div>
      <div class="lbl">Pilz</div><div class="chips">${pestChip('mildew', pests.includes('mildew'))}</div>
      <div data-finding-signs class="muted small"></div>
      <div data-finding-levels ${result === 'sure' ? '' : 'hidden'}><div class="lbl">Wie stark?</div><div class="chips">${FINDING_LEVELS.map(([k, l]) => choice('finding-level', k, l, level)).join('')}</div></div>
    </div>`;
}

function bindFinding(sheet) {
  const section = $('[data-sec=inspect]', sheet);
  const press = (button, on) => {
    button.classList.toggle('on', on);
    button.setAttribute('aria-pressed', on);
  };
  const single = name => $$(`[data-finding-${name}]`, section).forEach(button => button.onclick = () => {
    const on = !button.classList.contains('on');
    $$(`[data-finding-${name}]`, section).forEach(other => press(other, on && other === button));
    draw();
  });
  const draw = () => {
    const {result, pests} = readFinding(sheet) || {};
    $('[data-finding-pests]', section).hidden = !result || result === 'none';
    $('[data-finding-levels]', section).hidden = result !== 'sure';
    $('[data-finding-signs]', section).innerHTML = (pests || []).map(key => `<p><b>${PEST_INFO[key].l}:</b> ${PEST_INFO[key].signs}</p>`).join('');
  };
  single('result');
  single('level');
  $$('[data-finding-pest]', section).forEach(button => button.onclick = () => {
    press(button, !button.classList.contains('on'));
    draw();
  });
  draw();
}

function readFinding(sheet) {
  const chosen = name => $(`[data-finding-${name}].on`, sheet)?.dataset['finding' + name[0].toUpperCase() + name.slice(1)];
  const result = chosen('result');
  if (!result) return null;
  if (result === 'none') return {result};
  const pests = $$('[data-finding-pest].on', sheet).map(button => button.dataset.findingPest);
  const level = result === 'sure' && chosen('level');
  return {result, pests, ...(level ? {level} : {})};
}

/* An empty string means the finding can be saved. */
function findingProblem(finding, required) {
  if (!finding) return required ? 'Bitte auswählen, ob du etwas gefunden hast' : '';
  return finding.result !== 'none' && !finding.pests.length ? 'Bitte mindestens einen Schädling oder Mehltau auswählen' : '';
}

const askFinding = () => dialog(`<p><b>Kontrolle eintragen</b></p>
  <button class="btn primary" data-k="none">Nichts gefunden</button>
  <button class="btn" data-k="finding">Befund eintragen</button>
  <button class="btn" data-k="">Abbrechen</button>`);

/* Completing the reminder books the check. Without a result nothing is saved. */
async function completeInspection(task) {
  const choice = await askFinding();
  const current = get(task.id);
  if (!choice || !current || current.done) return;
  const quick = buildQuick('inspect', current.envId, current.plantIds, {date: nowLocal()});
  if (quick.err) return toast(quick.err);
  if (choice === 'finding') {
    return editLog({envId: quick.l.envId, plantIds: quick.l.plantIds, acts: ['inspect'], inspection: true,
      onSave: log => {
        const open = get(task.id);
        if (open && !open.done && log.envId === open.envId) return completeTask(open, log.id);
      }});
  }
  const log = {...quick.l, finding: {result: 'none'}};
  if (await completeTask(current, log.id, [log])) toast('Kontrolle ohne Befund eingetragen', [['Bearbeiten', () => editLog(get(log.id))]]);
}

/* A reminder that is due is completed together with the check. */
async function inspectTent(envId) {
  const day = dayStamp();
  const due = openTasks(envId, 'inspect').filter(task => task.due && task.due <= ymd()).sort((a, b) => a.due.localeCompare(b.due))[0];
  if (due && day.slice(0, 10) === ymd()) return completeInspection(due);
  const choice = await askFinding();
  if (!choice) return;
  const quick = buildQuick('inspect', envId, null, {date: day});
  if (quick.err) return toast(quick.err);
  if (choice === 'finding') return editLog({envId, plantIds: quick.l.plantIds, acts: ['inspect'], inspection: true, date: day});
  try {
    await putFormItems([{...quick.l, finding: {result: 'none'}}]);
    render();
    toast('Kontrolle ohne Befund eingetragen', [['Bearbeiten', () => editLog(get(quick.l.id))]]);
  } catch (error) {
    saveErr(error);
  }
}

const confirmFinding = (envId, finding) => editLog({envId, acts: ['inspect'], inspection: true, finding: {...finding, result: 'sure'}});

/* ---------- Release form ---------- */

function editRelease(envId, seed = {}) {
  const env = get(envId);
  const plants = env ? plantsIn(envId).filter(plant => !['drying', 'curing'].includes(curPhase(plant).k)) : [];
  if (!plants.length) return toast('Keine wachsenden Pflanzen in diesem Zelt');
  const taskRevision = seed.taskId && get(seed.taskId)?.updated;
  const found = openFindings(env).find(({pest, sure}) => sure && pest !== 'mildew');
  const first = beneficial(seed.key) || found && speciesFor(env, found.pest, found.level)[0].species || beneficial('californicus');
  const area = tentArea(env);
  const nextCheck = () => openTasks(envId, 'inspect').map(task => task.due).filter(Boolean).sort()[0];
  const checkSoon = nextCheck() && nextCheck() <= addDays(ymd(), 7);
  const sheet = formSheet('Nützlinge einsetzen', [
    {n: 'key', l: 'Nützling', t: 'select', noEmpty: true, o: BENEFICIALS.map(species => [species.key, `${species.name} (${species.kind})`])},
    {n: 'against', l: 'Gegen', t: 'select', noEmpty: true, o: [['', 'Vorbeugend']]},
    [{n: 'dose', l: 'Menge', t: 'number'}, {n: 'unit', l: 'Einheit', t: 'select', noEmpty: true, o: releaseUnits}],
    {n: 'date', l: 'Ausgebracht am', t: 'datetime-local', d: dayStamp()},
    [{n: 'repeat', l: 'Erneut einsetzen', t: 'select', noEmpty: true, o: [[0, 'Nicht erinnern'], [7, 'Nach 7 Tagen'], [14, 'Nach 14 Tagen'], [28, 'Nach 4 Wochen'], [42, 'Nach 6 Wochen']]},
      {n: 'check', l: 'Danach kontrollieren', t: 'select', noEmpty: true, o: [[0, 'Nicht erinnern'], [3, 'Nach 3 Tagen'], [7, 'Nach 7 Tagen']], d: checkSoon ? 0 : 7}],
    {n: 'note', l: 'Notiz', t: 'textarea'}
  ], {key: first.key}, async values => {
    const species = beneficial(values.key);
    const dose = num(values.dose);
    const current = get(envId);
    if (!current) { toast('Dieses Zelt wurde inzwischen gelöscht'); return false; }
    if (dose == null || dose <= 0) { toast('Bitte die ausgebrachte Menge eintragen'); return false; }
    if (!values.date || values.date > nowLocal()) { toast('Bitte einen Zeitpunkt bis jetzt wählen'); return false; }
    const task = seed.taskId && get(seed.taskId);
    if (seed.taskId && (!task || task.done || task.updated !== taskRevision)) { toast('Diese Erinnerung wurde inzwischen geändert. Bitte neu öffnen'); return false; }
    const day = values.date.slice(0, 10);
    const log = {id: uid(), type: 'log', envId, date: values.date, acts: ['pest'], photos: [], note: values.note,
      plantIds: plants.map(plant => plant.id).filter(id => get(id)?.envId === envId),
      pest: {name: species.name, dose, unit: values.unit, method: 'Nützlinge', key: species.key, against: values.against}};
    const writes = [log];
    let next = null;
    if (Number(values.repeat)) {
      const open = releaseTask(envId, species.key);
      next = {...(open && open.id !== task?.id ? open : {id: uid(), type: 'task', done: false, repeat: 0, created: new Date().toISOString()}),
        title: species.name + ' erneut einsetzen', envId, act: 'pest', beneficial: species.key, against: values.against,
        due: addDays(day, Number(values.repeat))};
      writes.push(next);
    }
    if (task) writes.push({...task, done: true, logId: log.id, nextId: next?.id || null});
    if (Number(values.check)) writes.push({id: uid(), type: 'task', done: false, repeat: 0, created: new Date().toISOString(),
      title: 'Schädlingskontrolle nach ' + species.name, envId, act: 'inspect', due: addDays(day, Number(values.check))});
    await putFormItems(writes);
    render();
    toast('Einsatz im Zelt-Tagebuch gespeichert');
  });
  const form = $('form', sheet);
  const control = name => $(`[name=${name}]`, form);
  form.insertAdjacentHTML('afterbegin', `<p class="muted small" data-user-text>${esc(env.name)} · ${plants.length} ${plants.length === 1 ? 'Pflanze' : 'Pflanzen'}${area ? ` · ${fmtN(area, 1)} m²` : ''}</p>`);
  control('unit').closest('.grid2').insertAdjacentHTML('afterend', '<p class="muted small" data-release-info></p>');
  control('check').closest('.grid2').insertAdjacentHTML('afterend', `${nextCheck() ? `<p class="muted small">Die nächste Kontrolle steht schon am ${fmtShort(nextCheck())}.</p>` : ''}<div data-release-compat></div>`);
  const drawCompat = () => {
    $('[data-release-compat]', form).innerHTML = compatHTML(releaseConflicts(get(envId) || env, beneficial(control('key').value), control('date').value.slice(0, 10) || ymd()));
  };
  /* The suggested amount follows species and target until the user types an own value. */
  let typed = false;
  const drawAmount = () => {
    const species = beneficial(control('key').value);
    const target = control('against').value;
    const level = target && openFindings(env).find(finding => finding.pest === target)?.level || '';
    if (!typed) {
      control('dose').value = releaseAmount(species, area, level) ?? '';
      control('unit').value = species.unit;
    }
    $('[data-release-info]', form).textContent = `Richtwert ${amountText(species)}. Die Angabe auf der Packung geht vor. ${species.use}`;
  };
  const drawSpecies = target => {
    const species = beneficial(control('key').value);
    control('against').innerHTML = [['', 'Vorbeugend'], ...species.pests.map(key => [key, PEST_INFO[key].l])]
      .map(([key, label]) => `<option value="${key}">${label}</option>`).join('');
    const found = openFindings(env).find(finding => finding.sure && species.pests.includes(finding.pest))?.pest;
    control('against').value = species.pests.includes(target) ? target : target === '' ? '' : found || '';
    control('repeat').value = species.repeat;
    typed = false;
    drawAmount();
    drawCompat();
  };
  control('key').addEventListener('change', () => drawSpecies(control('against').value || undefined));
  control('against').addEventListener('change', drawAmount);
  control('dose').addEventListener('input', () => { typed = true; });
  control('unit').addEventListener('change', () => { typed = true; });
  control('date').addEventListener('change', drawCompat);
  drawSpecies(seed.against);
  return sheet;
}

/* ---------- Suggestions in the tent ---------- */

const pestHintKey = (env, finding) => `pest:${env.id}:${finding.pest}:${finding.logId}`;
const pestHintHidden = (env, finding) => roomHintRecord(pestHintKey(env, finding))?.until > ymd();

async function setPestHint(keys, until, message) {
  const card = document.querySelector('[data-pest-card]');
  if (!card) return;
  await saveAction(card, async () => {
    await putFormItems(keys.map(key => ({...(roomHintRecord(key) || {id: 'room-hint:' + key, type: 'roomHint', created: new Date().toISOString()}), until})));
    render();
    if (message) toast(message);
  })();
}
const hidePestHint = key => setPestHint([key], addDays(ymd(), FINDING_SNOOZE_DAYS), `Für ${FINDING_SNOOZE_DAYS} Tage ausgeblendet`);
const restorePestHints = envId => setPestHint(openFindings(get(envId)).map(finding => pestHintKey(get(envId), finding)).filter(roomHintRecord), null);

const onShoppingList = name => buyItems().some(item => !item.archived && !item.bought && !stockReceipt(item.id) && sameStockName(item.name, name));

function buyBeneficial(envId, key, amount) {
  const species = beneficial(key);
  const env = get(envId);
  editBuyItem(null, {name: species.name, quantity: 1, unit: 'Packung',
    note: `${species.kind}${env ? ` für ${env.name}` : ''}${amount ? `, etwa ${fmtN(amount, 2)} ${species.unit}` : ''}. Lebende Ware, erst kurz vor dem Einsatz bestellen.`});
}

function buyControl(envId, species, amount) {
  return onShoppingList(species.name) ? '<span class="st ok small" data-beneficial-listed>✓ auf der Liste</span>'
    : `<button class="btn" data-color="action" data-beneficial-buy onclick="${invCall('buyBeneficial', envId, species.key, amount)}">${picsartIcon('shopping', '🛒')} Auf die Liste</button>`;
}

const speciesName = species => `<b><i>${species.name}</i></b><span class="small muted">${species.kind}${species.trade ? ` · oft als ${species.trade} verkauft` : ''}</span>`;

function suggestionHTML(env, finding) {
  const {pest, level} = finding;
  const options = speciesFor(env, pest, level || 'single');
  const best = options.find(({fit, support}) => !fit.blocks.length && !support) || options.find(({fit}) => !fit.blocks.length);
  const others = options.filter(option => option !== best);
  const amount = best && releaseAmount(best.species, tentArea(env), level);
  const reasons = ({fit}) => [...fit.blocks, ...fit.cautions].join(', ');
  return `<div class="pest-suggestion" data-suggestion="${pest}">
    <div class="small muted">Passt zum Befund „${PEST_INFO[pest].l}“</div>
    ${best ? `<div class="pest-species">${speciesName(best.species)}</div>
      <ul class="pest-checks small">${best.fit.facts.map(fact => `<li class="ok">✓ ${fact}</li>`).join('')}${best.fit.cautions.map(caution => `<li class="warn">! ${caution}</li>`).join('')}</ul>
      <div class="small">${amount ? `Menge: etwa <b>${fmtN(amount, 2)} ${best.species.unit}</b> für ${fmtN(tentArea(env), 1)} m²` : `Menge: ${amountText(best.species)}`}. ${best.species.use}</div>
      ${PEST_INFO[pest].extra ? `<p class="small muted">${PEST_INFO[pest].extra}</p>` : ''}
      <div class="pest-actions"><button class="btn" data-color="pest" data-release onclick="${invCall('editRelease', env.id, {key: best.species.key, against: pest})}">Einsetzen</button>${buyControl(env.id, best.species, amount)}<button class="btn" data-hide-hint onclick="${invCall('hidePestHint', pestHintKey(env, finding))}">Ausblenden</button></div>`
      : '<p class="small">Bei deinem Klima und Lichtplan passt gerade keine Art aus dem Katalog.</p>'}
    ${others.length ? `<details><summary>Weitere Arten · ${others.length}</summary>${others.map(option => `<div class="pest-other"><div class="grow1">${speciesName(option.species)}<span class="small">${option.support ? 'Nur als Ergänzung im Substrat' : ''}${option.support && reasons(option) ? ', ' : ''}${reasons(option)}</span></div>${option.fit.blocks.length ? '' : `<button class="btn" onclick="${invCall('editRelease', env.id, {key: option.species.key, against: pest})}">Einsetzen</button>`}</div>`).join('')}</details>` : ''}
  </div>`;
}

function findingRow(env, finding) {
  const level = finding.sure && FINDING_LEVELS.find(([key]) => key === finding.level);
  return `<div class="pest-finding" data-finding="${finding.pest}">${picsartIcon('problem', '🐛')}<div class="grow1"><b>${PEST_INFO[finding.pest].l}</b><span class="small ${finding.sure ? 'st bad' : 'muted'}">${finding.sure ? 'Bestätigt' : 'Verdacht'} · ${fmtShort(finding.date)}${level ? ' · ' + level[1] : ''}</span></div></div>`;
}

function suspicionHTML(env, suspicions) {
  return `<div class="pest-suggestion" data-suspicion><p class="small">Bitte erst mit Lupe oder Mikroskop prüfen. Jeder Nützling frisst nur bestimmte Schädlinge.</p>
    ${suspicions.map(({pest}) => `<p class="small"><b>${PEST_INFO[pest].l}:</b> ${PEST_INFO[pest].signs}</p>`).join('')}
    <button class="btn block" data-color="pest" data-confirm-finding onclick="${invCall('confirmFinding', env.id, suspicions.length === 1 ? {pests: [suspicions[0].pest]} : {})}">Befund bestätigen</button></div>`;
}

function releasesHTML(env) {
  const active = activeReleases(env);
  if (!active.length) return '';
  return `<div class="pest-active"><div class="small muted">Im Einsatz</div>${active.map(log => {
    const task = releaseTask(env.id, log.pest.key);
    const renew = task?.due || addDays(log.date.slice(0, 10), beneficial(log.pest.key).repeat);
    return `<button class="pest-row" onclick="editLog(get(${esc(JSON.stringify(log.id))}))"><span class="grow1"><b><i>${esc(log.pest.name)}</i></b><span class="small muted">seit ${fmtShort(log.date)} · erneuern ab ${fmtShort(renew)}</span></span><span aria-hidden="true">›</span></button>`;
  }).join('')}</div>`;
}

/* ---------- Prevention by phase ---------- */

const PREVENTION = {
  young: {l: 'Anzucht und Vegetation', tips: ['Jede neue Pflanze vor dem Einzug mit der Lupe prüfen, fremde Stecklinge getrennt halten.', 'Je Pflanze ein Tütchen gegen Spinnmilben und eins gegen Thripse an ein schattiges Blatt hängen.', 'Etwa 60 % Luftfeuchte halten, das hilft Raubmilben.', 'Nur befallsfreie Pflanzen ins Blütezelt stellen.'], species: ['scimitus', 'californicus', 'cucumeris']},
  early: {l: 'Blütewoche 1 und 2', tips: ['Jetzt vorbeugen, bevor die Pflanzen klebrig werden. Tütchen in den Schatten hängen.', 'Bodenraubmilben im Substrat erneuern.', 'Gelb- und Blautafeln einmal pro Woche auszählen.'], species: ['californicus', 'swirskii', 'scimitus']},
  middle: {l: 'Blütewoche 3 bis 5', tips: ['Alle 3 Tage kontrollieren, vor allem die Blattunterseiten im unteren Drittel.', 'Nützlinge nur noch bei einem Befund nachsetzen.'], species: []},
  late: {l: 'Ab Blütewoche 6', tips: ['Nichts mehr auf die Blüten streuen oder sprühen.', 'Befallene Blätter entfernen und in einer Tüte entsorgen.', 'Stark befallene Pflanzen später getrennt trocknen.'], species: []},
  empty: {l: 'Leeres Zelt', tips: ['Alte Tütchen und Pflanzenreste entsorgen.', 'Gründlich reinigen und möglichst eine Woche leer lassen, bevor neue Pflanzen einziehen.'], species: []}
};

function preventionStage(env) {
  if (!plantsIn(env.id).length) return 'empty';
  const week = tentConditions(env).flowerWeek;
  return !week ? 'young' : week <= 2 ? 'early' : week <= 5 ? 'middle' : 'late';
}

/* Clean tents first, affected tents last: pests travel on hands and clothes. */
function otherAffectedTents(env) {
  return envs().filter(other => other.id !== env.id && other.kind !== 'dry' && !isDomeEnv(other) && openFindings(other).some(({pest}) => pest !== 'mildew')).map(other => other.name);
}

function preventionHTML(env) {
  const stage = PREVENTION[preventionStage(env)];
  const affected = openFindings(env).length ? [] : otherAffectedTents(env);
  const active = new Set(activeReleases(env).map(log => log.pest.key));
  const prone = [...new Set(plantsIn(env.id).map(plant => plant.strain).filter(name => name && strainByName(name)?.mildew === 'prone'))];
  return `<details data-prevention><summary>Vorbeugen · ${stage.l}</summary>
    <ul class="pest-tips">${[...(affected.length ? [`Befund in ${affected.map(esc).join(' und ')}: immer zuerst hier arbeiten, danach dort.`] : []), ...(prone.length ? [`${prone.map(esc).join(' und ')}: anfällig für Mehltau. Blätter mitkontrollieren und Luft im Bestand bewegen.`] : []), ...stage.tips].map(tip => `<li>${tip}</li>`).join('')}</ul>
    ${stage.species.map(beneficial).map(species => `<div class="pest-other"><div class="grow1">${speciesName(species)}</div>${active.has(species.key) ? '<span class="st ok small">✓ im Einsatz</span>' : `<button class="btn" onclick="${invCall('editRelease', env.id, {key: species.key, against: ''})}">Einsetzen</button>`}</div>`).join('')}
    <button class="btn block" onclick="go({v:'beneficials'})">Alle Nützlinge ansehen</button></details>`;
}

/* Block in the tent page. Empty tents only show how to prepare for the next run. */
function pestCard(env) {
  if (env.kind === 'dry' || isDomeEnv(env)) return '';
  const findings = openFindings(env);
  const pests = findings.filter(({pest}) => pest !== 'mildew');
  const sure = pests.filter(finding => finding.sure);
  const visible = sure.filter(finding => !pestHintHidden(env, finding));
  const mildew = findings.find(({pest}) => pest === 'mildew');
  const last = lastInspection(env);
  const growing = plantsIn(env.id).length > 0;
  return `<section class="card pest-card" data-pest-card aria-label="Schädlinge und Nützlinge"><h5>${picsartIcon('defense', '🐞')} Schädlinge & Nützlinge</h5>
    ${findings.map(finding => findingRow(env, finding)).join('')}
    ${growing && !findings.length ? `<p class="small muted">${last ? `Letzte Kontrolle ${ago(last.date)}${last.finding?.result === 'none' ? ', nichts gefunden' : ''}.` : 'Noch keine Kontrolle eingetragen.'}</p>` : ''}
    ${visible.map(finding => suggestionHTML(env, finding)).join('')}
    ${sure.length > visible.length ? `<button class="pest-restore muted small" data-restore-hints onclick="${invCall('restorePestHints', env.id)}">Ausgeblendeten Vorschlag zeigen</button>` : ''}
    ${pests.length > sure.length ? suspicionHTML(env, pests.filter(finding => !finding.sure)) : ''}
    ${mildew ? mildewTentHTML(env, mildew) : ''}
    ${releasesHTML(env)}
    ${growing ? `<div class="pest-actions pest-main"><button class="btn" data-inspect onclick="${invCall('inspectTent', env.id)}">${picsartIcon('inspect', '🔍')} Kontrolle</button><button class="btn" data-color="pest" onclick="${invCall('editRelease', env.id)}">${picsartIcon('defense', '🐞')} Nützling</button></div>` : ''}
    ${preventionHTML(env)}</section>`;
}

/* One line on the overview card, only while a finding is open. */
function pestLine(env) {
  const findings = openFindings(env);
  if (!findings.length) return '';
  const names = sure => pestNames(findings.filter(finding => finding.sure === sure).map(({pest}) => pest));
  return `<div class="pest-line small" data-pest-line>${picsartIcon('problem', '🐛')}<span>${[names(true) && `<b>Befund:</b> ${names(true)}`, names(false) && `<b>Verdacht:</b> ${names(false)}`].filter(Boolean).join(' · ')}</span></div>`;
}

/* ---------- Catalogue page ---------- */

function vBeneficials() {
  const stages = Object.values(PREVENTION);
  return head('Nützlinge & Vorbeugen') + `<div class="wrap pest-page">
    <p class="muted small">Nützlinge wirken am besten vorbeugend ab der Anzucht. Gegen einen starken Befall in der späten Blüte können sie nur noch dämpfen.</p>
    <div class="h2">Vorbeugen</div>
    <div class="card">${stages.map(stage => `<details><summary>${stage.l}</summary><ul class="pest-tips">${stage.tips.map(tip => `<li>${tip}</li>`).join('')}</ul>${stage.species.length ? `<p class="small"><b>Passende Arten:</b> ${stage.species.map(key => `<i>${beneficial(key).name}</i>`).join(', ')}</p>` : ''}</details>`).join('')}</div>
    <div class="h2">Nützlinge nach Schädling</div>
    ${Object.entries(PEST_INFO).filter(([key]) => key !== 'mildew').map(([key, pest]) => `<details class="card" data-pest-guide="${key}"><summary>${pest.l}</summary><p class="small"><b>Erkennen:</b> ${pest.signs}</p>${BENEFICIALS.filter(species => species.pests.includes(key)).map(species => `<div class="pest-guide">${speciesName(species)}<span class="small">${species.temp[0]}–${species.temp[1]} °C${species.rh ? ` · ab ${species.rh} % Luftfeuchte` : ''}${species.minHours ? ` · ab ${species.minHours} Stunden Licht` : ''} · ${amountText(species)}</span><span class="small">${species.use}</span>${buyControl(null, species)}</div>`).join('')}${pest.extra ? `<p class="small muted">${pest.extra}</p>` : ''}</details>`).join('')}
    <button class="lrow" onclick="go({v:'mildew'})"><span class="ico">${picsartIcon('problem', '🐛')}</span><span class="grow1">Mehltau</span><span class="muted">eigener Weg ›</span></button>
    <div class="h2">Verträglichkeit mit Mitteln</div>
    <div class="card">${AGENT_RULES.map(rule => `<p class="small"><b>${rule.l}:</b> ${rule.text}.</p>`).join('')}</div>
    <p class="muted small">Viele Mengen stammen aus dem Gemüse- und Zierpflanzenbau, für Cannabis gibt es wenige Versuche. Die Angabe auf der Packung geht vor.</p></div>`;
}

/* ---------- Powdery mildew: a fungus, so it never leads to beneficials ---------- */

const MILDEW_STEPS = {
  young: {l: 'Vegetation', steps: ['Befallene Blätter in eine Tüte schneiden und entsorgen.', 'Danach wöchentlich mit Kaliumhydrogencarbonat oder Bacillus subtilis behandeln.', 'Dichte Stellen auslichten und Luft im Bestand bewegen.']},
  early: {l: 'Blütewoche 1 bis 3', steps: ['Befallene Blätter in eine Tüte schneiden und entsorgen.', 'Kaliumhydrogencarbonat oder Bacillus subtilis zuerst an einem Blatt testen, dann wöchentlich anwenden.', 'Keinen Schwefel mehr auf die Blüten bringen.']},
  late: {l: 'Ab Blütewoche 4', steps: ['Nicht mehr in die Blüten sprühen.', 'Befallene Blätter entfernen und die Luft im Bestand bewegen.', 'Bei starkem Befall die Pflanze herausnehmen, bevor andere angesteckt werden.']},
  harvest: {l: 'Ernte', steps: ['Befallene Blüten entsorgen. Nicht rauchen und nicht verarbeiten.', 'Befallene Pflanzen getrennt trocknen und das Zelt danach gründlich reinigen.']}
};

function mildewStage(env) {
  const week = tentConditions(env).flowerWeek;
  return !week ? 'young' : week <= 3 ? 'early' : 'late';
}

const stepsHTML = steps => `<ol class="pest-tips">${steps.map(step => `<li>${step}</li>`).join('')}</ol>`;

function mildewClimate(env) {
  const {temp, rh} = averageClimate(env);
  const hints = [];
  if (temp != null && temp < 21) hints.push(`Ø ${fmtN(temp, 1)} °C sind eher kühl, über 21 °C ist günstiger.`);
  if (rh != null && rh > TARGET.flower.h[1] && tentConditions(env).flowerWeek) hints.push(`Ø ${fmtN(rh, 0)} % Luftfeuchte liegen über dem Zielbereich der Blüte.`);
  return hints;
}

function mildewTentHTML(env, finding) {
  const stage = MILDEW_STEPS[mildewStage(env)];
  return `<div class="pest-suggestion" data-mildew><div class="small muted">Mehltau · ${stage.l}</div>
    ${finding.sure ? stepsHTML([...stage.steps, ...mildewClimate(env)])
      : `<p class="small">${PEST_INFO.mildew.signs} Harzdrüsen haben unter dem Mikroskop Stiel und Kopf, Mehltau zeigt Pilzfäden.</p><button class="btn block" data-color="pest" data-confirm-mildew onclick="${invCall('confirmFinding', env.id, {pests: ['mildew']})}">Befund bestätigen</button>`}
    <button class="btn block" onclick="go({v:'mildew'})">Mehr zu Mehltau</button></div>`;
}

function vMildew() {
  const tents = envs().filter(env => env.kind !== 'dry' && !isDomeEnv(env)).map(env => ({env, finding: openFindings(env).find(({pest}) => pest === 'mildew')})).filter(({finding}) => finding);
  const prone = strains().filter(strain => strain.mildew === 'prone').map(strain => strain.name);
  return head('Mehltau') + `<div class="wrap pest-page">
    <p class="muted small">Mehltau ist ein Pilz. Nützlinge helfen dagegen nicht. Es zählen Klima, Hygiene und frühes Eingreifen.</p>
    ${tents.map(({env, finding}) => `<div class="card" data-mildew-tent><b data-user-text>${esc(env.name)}</b><div class="small ${finding.sure ? 'st bad' : 'muted'}">${finding.sure ? 'Bestätigt' : 'Verdacht'} · ${fmtShort(finding.date)}</div>${stepsHTML([...MILDEW_STEPS[mildewStage(env)].steps, ...mildewClimate(env)])}<button class="btn block" onclick="${invCall('go', {v: 'env', id: env.id, tab: 'plants'})}">Zelt öffnen</button></div>`).join('') || '<div class="card small">Kein offener Mehltau-Befund in deinen Zelten.</div>'}
    <div class="h2">Erkennen</div><div class="card small"><p>${PEST_INFO.mildew.signs}</p><p>Harzdrüsen haben unter dem Mikroskop Stiel und Kopf, Mehltau zeigt Pilzfäden.</p></div>
    <div class="h2">Vorbeugen</div><div class="card"><ul class="pest-tips"><li>Temperatur gleichmäßig halten, auch nachts möglichst über 21 °C.</li><li>Luft im Bestand bewegen und dichte Stellen auslichten.</li><li>Neue Pflanzen vor dem Einzug prüfen.</li><li>Bei jeder Sorte notieren, wie robust sie ist. Das geht in der Sorten-Bibliothek.</li></ul>${prone.length ? `<p class="small" data-user-text><b>Bei dir anfällig:</b> ${prone.map(esc).join(', ')}</p>` : ''}</div>
    <div class="h2">Vorgehen bei Befall</div><div class="card">${Object.values(MILDEW_STEPS).map(stage => `<details><summary>${stage.l}</summary>${stepsHTML(stage.steps)}</details>`).join('')}</div>
    <div class="h2">Zusammen mit Nützlingen</div><div class="card small"><p>Schwefel schadet Raubmilben bis zu 6 Wochen. Entscheide dich je Zelt für einen Weg.</p><p>Kaliumhydrogencarbonat passt besser. Vor dem Freilassen vollständig trocknen lassen.</p></div>
    <p class="muted small">Ob ein Mittel in Deutschland für Hanf zugelassen ist, steht auf dem Etikett. Bitte vor dem Kauf prüfen.</p></div>`;
}
