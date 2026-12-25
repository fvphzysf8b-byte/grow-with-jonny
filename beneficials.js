/* Pest findings, beneficial insects, prevention and powdery mildew.
   Suggestions are derived from saved entries. Nothing is written until the user saves a form.
   Pests, species and tips: pest-data.js. Combinations and waiting times: compat.js. Sources: docs/nuetzlinge.md */
const FINDING_DAYS = 21;
const FINDING_SNOOZE_DAYS = 14;
const CLIMATE_AVERAGE_DAYS = 7;
/* Releases on leaves should be finished this long before the harvest. */
const LEAF_DEADLINE_DAYS = 28;
/* In the substrate a release should work at least this long before the harvest. */
const SOIL_USE_DAYS = 7;
/* An empty tent should stay empty for this long. */
const FALLOW_DAYS = 14;
/* Species that need at least this temperature may rest while the lights are off. */
const WARM_FROM = 18;
/* From this week on nothing is sprayed into the buds. */
const NO_SPRAY_WEEK = 4;
/* From this week on the plants are prepared for the harvest. */
const LATE_FLOWER_WEEK = 6;
/* Sticky traps are replaced after about four weeks. */
const TRAP_DAYS = 28;

const beneficial = key => BENEFICIALS.find(species => species.key === key);
const releaseUnits = [...new Set(BENEFICIALS.map(species => species.unit)), 'Tütchen'];

/* Names of tents, plants or strains typed by the user. */
const namesHTML = names => `<span data-user-text>${esc(names.length > 1 ? names.slice(0, -1).join(', ') + ' und ' + names.at(-1) : names[0])}</span>`;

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
   a new finding also replaces older suspicions there. "checked" names all plants of an identified suspicion,
   because the entry itself only lists the affected ones. */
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
    const ids = affected(log).filter(id => !later.some(check => (check.result === 'none' || finding.result === 'suspect') && check.ids.has(id)));
    if (ids.length) for (const pest of (finding.pests || []).filter(key => PEST_INFO[key])) {
      const known = open.get(pest);
      if (!known || !known.sure && finding.result === 'sure') {
        open.set(pest, {pest, sure: finding.result === 'sure', level: finding.level || '', at: log.date, date: log.date.slice(0, 10), logId: log.id, ids});
      }
    }
    if (log.finding) later.push({result: finding.result, ids: new Set([...affected(log), ...(finding.checked || [])])});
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

/* Without a light plan nobody knows whether there is a dark period. */
const hasDarkness = hours => hours != null && hours < 24;

/* Measurements of the last days: means, the coldest value and the means with the lights off. */
function recentClimate(env) {
  const since = addDays(ymd(), -CLIMATE_AVERAGE_DAYS);
  const now = nowLocal();
  const logs = logsOfEnv(env.id).filter(log => log.env && log.envId === env.id && log.date.slice(0, 10) > since && log.date <= now);
  const values = (key, light) => logs.filter(log => !light || climateLightState(log) === light).map(log => log.env[key]).filter(value => value != null);
  const mean = list => list.length ? list.reduce((sum, value) => sum + value, 0) / list.length : null;
  const temps = values('temp');
  return {temp: mean(temps), rh: mean(values('rh')), coldest: temps.length ? Math.min(...temps) : null,
    darkTemp: mean(values('temp', 'off')), darkRh: mean(values('rh', 'off'))};
}

const growingPlants = envId => plantsIn(envId).filter(plant => !['drying', 'curing'].includes(curPhase(plant).k));

/* Earliest expected harvest. Empty without plants in flower. */
const expectedHarvest = env => plantsIn(env.id).map(plant => flowerTarget(plant)?.date).filter(Boolean).sort()[0] || '';

/* Leaves have to be clean again before the harvest. In the substrate the time until it works counts, plus a week of use.
   That week is dropped while a release also protects young plants in other tents. */
const lastUsefulDay = (species, harvest, protects) => harvest && addDays(harvest, -(!species.soil ? LEAF_DEADLINE_DAYS : protects ? species.days : species.days + SOIL_USE_DAYS));

const otherTents = env => envs().filter(other => other.id !== env.id && other.kind !== 'dry');

/* Other tents and domes with plants before flowering. Pests from the substrate harm those most. */
const youngTents = env => otherTents(env).filter(other => growingPlants(other.id).some(plant => curPhase(plant).k !== 'flower')).map(other => other.name);

/* Other tents in which this pest is confirmed. All tents share one room, so flying pests reach every one of them. */
const tentsWith = (env, pest) => otherTents(env).filter(other => openFindings(other).some(finding => finding.sure && finding.pest === pest)).map(other => other.name);

function tentConditions(env) {
  const flowering = plantsIn(env.id).map(plant => ageAt(plant)).filter(age => age.ph.k === 'flower');
  return {...recentClimate(env), hours: lightHours(env), area: tentArea(env), harvest: expectedHarvest(env), young: youngTents(env),
    flowerWeek: flowering.length ? Math.max(...flowering.map(age => age.pweek)) : 0};
}

/* blocks: does not work here. cautions: works less well. facts: checked and fine. late: too close to the harvest.
   dry: missing humidity in percent. */
function speciesFit(species, conditions, level) {
  const blocks = [], cautions = [], facts = [];
  const {temp, rh, coldest, darkTemp, hours, flowerWeek, harvest, young} = conditions;
  const range = `${species.temp[0]}–${species.temp[1]} °C`;
  const lastDay = lastUsefulDay(species, harvest, young.length > 0);
  const late = !!lastDay && ymd() > lastDay;
  if (temp == null) cautions.push(`Temperatur der letzten ${CLIMATE_AVERAGE_DAYS} Tage fehlt, braucht ${range}`);
  else if (temp < species.temp[0] || temp > species.temp[1]) blocks.push(`Ø ${fmtN(temp, 1)} °C, braucht ${range}`);
  else {
    facts.push(`Ø ${fmtN(temp, 1)} °C passt (${range})`);
    if (coldest < species.temp[0]) cautions.push(`Kältester Wert ${fmtN(coldest, 1)} °C, aktiv erst ab ${species.temp[0]} °C`);
    else if (darkTemp == null && species.temp[0] >= WARM_FROM && hasDarkness(hours)) cautions.push(`Temperatur bei Licht aus fehlt, aktiv erst ab ${species.temp[0]} °C`);
  }
  if (species.rh) {
    if (rh == null) cautions.push(`Luftfeuchte der letzten ${CLIMATE_AVERAGE_DAYS} Tage fehlt, ab ${species.rh} % ideal`);
    else if (rh >= species.rh) facts.push(`Ø ${fmtN(rh, 0)} % Luftfeuchte passt`);
    else if (species.rhMin && rh >= species.rhMin) cautions.push(`Bei Ø ${fmtN(rh, 0)} % Luftfeuchte jagt sie noch, vermehrt sich aber kaum, besser ab ${species.rh} %`);
    else cautions.push(`Ø ${fmtN(rh, 0)} % Luftfeuchte ist trocken, braucht ab ${species.rh} %`);
  }
  if (species.minHours && hours != null) {
    if (hours < species.minHours) blocks.push(`Ruht bei ${fmtN(hours, 1)} Stunden Licht`);
    else facts.push(`${fmtN(hours, 1)} Stunden Licht passen`);
  }
  if (species.visibleOnly && level === 'single') cautions.push('Lohnt sich erst bei deutlichem Befall');
  if (species.preventive && level) cautions.push('Hilft vorbeugend, nicht gegen einen bestehenden Befall');
  if (species.slow && level) cautions.push('Baut sich langsam auf, besser schon vor dem Befall einsetzen');
  if (lastDay && !late) facts.push(`Sinnvoll bis ${fmtShort(lastDay)}, danach ist es zu kurz bis zur Ernte`);
  if (species.soil && lastDay && !late && ymd() > lastUsefulDay(species, harvest)) cautions.push(`Kurz vor der Ernte, schützt vor allem die jungen Pflanzen (${namesHTML(young)})`);
  if (!species.soil && !late && flowerWeek >= 5) cautions.push('Die Pflanzen sind schon klebrig, darum unsicherer');
  return {blocks, cautions, facts, late, dry: species.rh && rh != null ? Math.max(0, species.rh - rh) : 0};
}

/* A species that can start now beats one that has to wait longer than this. */
const SHORT_WAIT_DAYS = 3;

/* Species that cannot control a pest alone never lead there. */
const supportsOnly = (species, pest) => !!species.support?.includes(pest);

function speciesFor(env, pest, level) {
  const conditions = tentConditions(env), soon = addDays(ymd(), SHORT_WAIT_DAYS);
  const waits = ({warnings}) => warnings.some(({kind, from}) => kind === 'residue' && !(from <= soon));
  return BENEFICIALS.filter(species => species.pests.includes(pest))
    .map(species => ({species, fit: speciesFit(species, conditions, level), support: supportsOnly(species, pest), warnings: releaseWarnings(env, species)}))
    .sort((a, b) => (a.fit.blocks.length > 0) - (b.fit.blocks.length > 0) || a.fit.late - b.fit.late || a.support - b.support ||
      waits(a) - waits(b) || a.fit.cautions.length - b.fit.cautions.length || a.fit.dry - b.fit.dry);
}

function roundAmount(value) {
  const step = value >= 1000 ? 50 : value >= 100 ? 10 : value >= 20 ? 5 : value >= 3 ? 1 : .1;
  return Math.round(Math.ceil(value / step - 1e-9) * step * 10) / 10;
}

const rateFor = ([low, high], level) => level === 'all' ? high : level === 'spots' ? (low + high) / 2 : low;

function releaseAmount(species, area, level) {
  return area ? Math.ceil(roundAmount(rateFor(species.amount, level) * area)) : null;
}

/* Nematodes in millions: they live in the substrate, so the pots count and not the floor of the tent. */
function nematodeAmount(species, env, level) {
  const {pots, total} = potVolume(env);
  return pots ? roundAmount(total ? rateFor(species.perLiter, level) * total / 1e6 : species.perPot * pots) : null;
}

/* Sachets for prevention are counted per plant, nematodes by the pots, everything else per square metre. */
function releasePlan(env, species, against, level) {
  const sachets = species.sachet && !against;
  return sachets ? {amount: growingPlants(env.id).length, unit: 'Tütchen', repeat: SACHET_DAYS, sachets}
    : {amount: species.perLiter ? nematodeAmount(species, env, level) : releaseAmount(species, tentArea(env), level), unit: species.unit, repeat: species.repeat, sachets};
}

const potCount = env => { const {length} = growingPlants(env.id); return `${length} ${length === 1 ? 'Topf' : 'Töpfe'}`; };
const amountText = species => species.perLiter ? `${species.perLiter.map(value => fmtN(value, 0)).join('–')} je Liter Substrat` : `${fmtN(species.amount[0], 2)}–${fmtN(species.amount[1], 2)} ${species.unit} pro m²`;

/* ---------- Releases and reminders ---------- */

/* Releases that no product has ended early. */
const workingReleases = env => activeReleases(env).filter(log => !releaseLoss(env, log));

const releaseDays = log => log.pest.unit === 'Tütchen' ? SACHET_DAYS : beneficial(log.pest.key).repeat;

/* Latest release of each species, as long as it is probably still working. */
function activeReleases(env, date = ymd()) {
  const seen = new Set();
  return currentTentLogs(env).filter(log => {
    if (!isRelease(log) || log.date.slice(0, 10) > date || seen.has(log.pest.key)) return false;
    seen.add(log.pest.key);
    return dayDiff(log.date.slice(0, 10), date) < releaseDays(log);
  });
}

/* True when a species that only needs two doses was already given shortly before this date. */
const secondDose = (env, species, date) => !!species.twice && currentTentLogs(env).some(log =>
  log.pest?.key === species.key && log.date < date && dayDiff(log.date.slice(0, 10), date.slice(0, 10)) <= 2 * species.repeat);

const openTasks = (envId, act) => all('task').filter(task => !task.done && task.envId === envId && task.act === act);
const releaseTask = (envId, key) => openTasks(envId, 'pest').find(task => task.beneficial === key);

/* What a reminder will book: the chosen product, otherwise the last one used. */
function plannedTreatment(task) {
  if (task.beneficial) return null;
  if (task.pestId) return pestProduct(task.pestId) || null;
  return logsOfEnv(task.envId).find(log => log.pest?.name && !releasedSpecies(log))?.pest || null;
}
const plannedAgent = task => plannedTreatment(task)?.name || '';

/* ---------- Identification by signs (entry form and catalogue page) ---------- */

/* traps: date of the sticky traps that already hang in the tent. */
const stepText = (step, traps) => !step.hang ? step.text || step : traps ? `Klebetafeln vom ${fmtShort(traps)} vergleichen: ${step.check}` : step.hang;
const stepsHTML = (steps, traps = '') => `<ol class="pest-tips">${steps.map(step => `<li>${stepText(step, traps)}</li>`).join('')}</ol>`;
const pestPicture = (pest, size = 76) => `<img class="pest-picture" src="assets/pests/${pest}.svg" width="${size}" height="${size}" alt="">`;

function pressChip(button, on) {
  button.classList.toggle('on', on);
  button.setAttribute('aria-pressed', on);
}

/* Typical signs count twice as much as possible ones. */
function rankPests(signs) {
  const ranked = new Map();
  for (const [, , pests] of PEST_SIGNS.flatMap(group => group.signs).filter(([key]) => signs.includes(key))) {
    pests.forEach((pest, index) => {
      const entry = ranked.get(pest) || {pest, hits: 0, score: 0};
      entry.hits++;
      entry.score += index ? 1 : 2;
      ranked.set(pest, entry);
    });
  }
  return [...ranked.values()].sort((a, b) => b.score - a.score || b.hits - a.hits).slice(0, 3);
}

/* The latest runoff measurement helps to tell salt damage from pests. */
function runoffHTML(envId) {
  const since = addDays(ymd(), -FINDING_DAYS);
  const log = envId && logsOfEnv(envId).find(log => log.water?.rec != null && log.date.slice(0, 10) >= since && log.date <= nowLocal());
  if (!log) return '';
  const {ec, rec} = log.water;
  return `<p class="small" data-runoff><b>Letzte Messung am ${fmtShort(log.date)}:</b> ${ec != null ? `Nährlösung ${fmtN(ec, 0)}, ` : ''}Runoff ${fmtN(rec, 0)} µS/cm.${ec > 0 && rec >= ec * 1.5 ? ' Der Runoff liegt deutlich höher. Das spricht für Salz im Substrat.' : ''}</p>`;
}

/* Picture and name at a glance, how to be sure when opened. */
function candidateHTML({pest, hits}, total, {envId, page}, open) {
  const info = PEST_INFO[pest] || NOT_A_PEST;
  return `<details class="pest-choice" data-candidate="${pest}" ${open ? 'open' : ''}><summary>${pestPicture(pest, 64)}<span class="grow1"><b>${info.l}</b>${total > 1 ? `<span class="small muted">passt zu ${hits} von ${total} Anzeichen</span>` : ''}</span></summary>
    <p class="small">${info.look}</p><p class="small"><b>So prüfst du:</b> ${info.test}</p>
    ${PEST_INFO[pest] ? `<button type="button" class="btn block" data-color="pest" data-take-pest="${pest}" onclick="takePest(this)">${page ? 'Als Verdacht eintragen' : 'Auswählen'}</button>` : runoffHTML(envId) + (page ? leafArticleButton() : '')}</details>`;
}

/* The best match starts open. */
function candidatesHTML(signs, context) {
  if (!signs.length) return '<p class="muted small">Tippe an, was du siehst. Dann erscheinen hier passende Schädlinge.</p>';
  return `<div class="lbl">Das passt am besten</div>${rankPests(signs).map((entry, index) => candidateHTML(entry, signs.length, context, !index)).join('')}`;
}

function identifyHTML(page = false) {
  return `<div class="pest-identify" data-identify ${page ? 'data-page' : ''}>
    ${PEST_SIGNS.map(group => `<div class="lbl">${group.l}</div><div class="chips">${group.signs.map(([key, label]) => `<button type="button" class="chip" aria-pressed="false" data-color="note" data-sign="${key}" onclick="toggleSign(this)">${label}</button>`).join('')}</div>`).join('')}
    <div data-candidates aria-live="polite">${candidatesHTML([])}</div></div>`;
}

function toggleSign(button) {
  const root = button.closest('[data-identify]');
  const sheet = button.closest('.overlay');
  pressChip(button, !button.classList.contains('on'));
  $('[data-candidates]', root).innerHTML = candidatesHTML($$('[data-sign].on', root).map(chip => chip.dataset.sign),
    {envId: sheet && $('[data-env].on', sheet)?.dataset.env, page: 'page' in root.dataset});
  if (sheet) showTakenPests(sheet);
}

/* The page belongs to no tent: the form starts with one that has a finding, another can be chosen there. */
function tentToCheck() {
  const tents = envs().filter(env => env.kind !== 'dry' && !isDomeEnv(env) && growingPlants(env.id).length);
  return tents.find(env => openFindings(env).length) || tents[0];
}

/* In the form a candidate selects its pest, on the page it opens a new entry. */
function takePest(button) {
  const pest = button.dataset.takePest;
  const sheet = button.closest('.overlay');
  if (sheet) return $(`[data-finding-pest="${pest}"]`, sheet).click();
  const env = tentToCheck();
  if (!env) return toast('Keine wachsenden Pflanzen in deinen Zelten');
  editInspection({envId: env.id, finding: {result: 'suspect', pests: [pest]}});
}

function showTakenPests(sheet) {
  $$('[data-take-pest]', sheet).forEach(button => {
    const on = !!$(`[data-finding-pest="${button.dataset.takePest}"].on`, sheet);
    pressChip(button, on);
    button.textContent = on ? '✓ Ausgewählt' : 'Auswählen';
    button.closest('.pest-choice').classList.toggle('taken', on);
  });
}

/* ---------- Leaves under the live microscope ---------- */

const SCOPE_PESTS = ['spiderMites', 'thrips', 'broadMites', 'aphids', 'whitefly', 'mildew'];
const SCOPE_TIPS = [
  '<b>Blatt umdrehen.</b> Milben, Eier und Larven sitzen meist auf der Unterseite.',
  '<b>Klein anfangen.</b> Mit schwacher Vergrößerung suchen, dann näher heran.',
  '<b>Kurz warten.</b> Tiere bewegen sich. Eier und Harzdrüsen bleiben liegen.',
  '<b>Harzdrüsen erkennen.</b> Sie sind einzelne Köpfchen, meist mit Stiel.',
  '<b>Mehrere Blätter ansehen,</b> auch die jüngsten an der Spitze.'
];
const LEAF_VIEW = {
  title: 'Schädlings-Mikroskopie',
  glare: 'Zu hell. Helle Tiere und Eier gehen im Licht unter. Dimm das Licht oder dreh das Blatt etwas.',
  aside: () => `<div class="lbl">Zum Vergleichen</div><div class="scope-pests">${SCOPE_PESTS.map(key => `<details name="scope-pest" data-scope-pest="${key}"><summary>${pestPicture(key, 48)}<span>${PEST_INFO[key].l.replace('/', '/<wbr>')}</span></summary><p class="small">${PEST_INFO[key].look}</p></details>`).join('')}</div>
    <details class="tri-fold"><summary>So findest du sie</summary>${tipsHTML(SCOPE_TIPS)}</details>`
};
/* onDone gets the shots as files. Where they are kept is up to the form. */
const openLeafMicroscope = onDone => openLiveMicroscope({files: [], max: 12}, {...LEAF_VIEW, onDone});
const leafScopeButton = attributes => canUseLiveMicroscope() ? `<button type="button" class="btn block" data-leaf-scope ${attributes}>${picsartIcon('microscope')} Blätter mikroskopieren</button>` : '';

/* Opens the check with the microscope on top. An open suspicion brings its plants and pests along, the result stays open. */
function scopeLeaves(envId = tentToCheck()?.id) {
  const env = get(envId);
  if (!env || !growingPlants(envId).length) return toast('Keine wachsenden Pflanzen in deinen Zelten');
  const suspicions = openFindings(env).filter(finding => !finding.sure && finding.pest !== 'mildew');
  const ids = [...new Set(suspicions.flatMap(finding => finding.ids))];
  const suspects = suspicions.map(({pest}) => pest);
  return editInspection({envId, scope: true, ...(ids.length ? {plantIds: ids, finding: {pests: suspects.length === 1 ? suspects : [], suspects, checked: ids}} : {})}, dueInspection(envId));
}

/* ---------- Inspection form (section in the entry form) ---------- */

const pestChip = (key, on, hidden) => `<button type="button" class="chip ${on ? 'on' : ''}" aria-pressed="${on}" data-finding-pest="${key}" ${hidden ? 'hidden' : ''}>${PEST_INFO[key].l}</button>`;

/* suspects: several pests of an open suspicion. They are compared by picture, all others stay folded. */
function findingSection(finding) {
  const {result = '', pests = [], level = '', suspects = []} = finding || {};
  const choice = (name, value, label, current) =>
    `<button type="button" class="chip ${value === current ? 'on' : ''}" aria-pressed="${value === current}" data-${name}="${value}">${label}</button>`;
  const compare = suspects.length > 1;
  const chips = `<div class="chips">${Object.keys(PEST_INFO).map(key => pestChip(key, pests.includes(key), compare && suspects.includes(key))).join('')}</div>`;
  return `<h4>${picsartIcon('inspect', '🔍')} Befund</h4>${leafScopeButton('data-form-scope')}
    <div class="chips">${[['none', 'Nichts gefunden'], ['suspect', 'Verdacht'], ['sure', 'Bestätigt']].map(([k, l]) => choice('finding-result', k, l, result)).join('')}</div>
    <div data-finding-pests ${result && result !== 'none' ? '' : 'hidden'}>
      <div class="lbl">Was ist es?</div>${compare ? suspects.map(pest => candidateHTML({pest}, 0, {})).join('') : chips}
      ${compare ? `<details class="pest-help" data-other-pests><summary>Etwas anderes</summary>${chips}</details>` : ''}
      <details class="pest-help" data-identify-help><summary>Unsicher? Nach Anzeichen bestimmen</summary>${identifyHTML()}</details>
      <div data-finding-signs class="small"></div>
      <div data-finding-levels ${result === 'sure' ? '' : 'hidden'}><div class="lbl">Wie stark?</div><div class="chips">${FINDING_LEVELS.map(([k, l]) => choice('finding-level', k, l, level)).join('')}</div><p data-level-text class="muted small"></p></div>
    </div>
    <details class="pest-help"><summary>So kontrollierst du gründlich</summary>${stepsHTML(INSPECTION_STEPS)}</details>`;
}

const findsPest = sheet => ['suspect', 'sure'].includes(readFinding(sheet)?.result);

/* The plant selection of a check means different things with and without a finding. */
function plantsLabel(sheet) {
  if (!$('[data-sec=inspect].on', sheet)) return 'Pflanzen';
  const result = readFinding(sheet)?.result;
  return !result || result === 'none' ? 'Kontrollierte Pflanzen' : 'Befallene Pflanzen (nur diese auswählen)';
}

function bindFinding(sheet, onChange) {
  const section = $('[data-sec=inspect]', sheet);
  const single = name => $$(`[data-finding-${name}]`, section).forEach(button => button.onclick = () => {
    const on = !button.classList.contains('on');
    $$(`[data-finding-${name}]`, section).forEach(other => pressChip(other, on && other === button));
    draw();
  });
  const draw = () => {
    const {result, pests, level} = readFinding(sheet) || {};
    $('[data-finding-pests]', section).hidden = !result || result === 'none';
    $('[data-finding-levels]', section).hidden = result !== 'sure';
    $('[data-finding-signs]', section).innerHTML = !pests?.length ? '' : $('[data-other-pests]', section) ? `<p><b>Ausgewählt:</b> ${pestNames(pests)}</p>`
      : pests.map(key => `<p><b>${PEST_INFO[key].l}:</b> ${PEST_INFO[key].signs}</p>`).join('');
    $('[data-level-text]', section).textContent = FINDING_LEVELS.find(([key]) => key === level)?.[2] || '';
    const label = $('[data-plants-label]', sheet);
    if (label) label.textContent = plantsLabel(sheet);
    showTakenPests(sheet);
    onChange?.();
  };
  single('result');
  single('level');
  $$('[data-finding-pest]', section).forEach(button => button.onclick = () => {
    pressChip(button, !button.classList.contains('on'));
    draw();
  });
  draw();
}

function readFinding(sheet, checked) {
  const chosen = name => $(`[data-finding-${name}].on`, sheet)?.dataset['finding' + name[0].toUpperCase() + name.slice(1)];
  const result = chosen('result');
  if (!result) return null;
  if (result === 'none') return {result};
  const pests = $$('[data-finding-pest].on', sheet).map(button => button.dataset.findingPest);
  const level = result === 'sure' && chosen('level');
  return {result, pests, ...(level ? {level} : {}), ...(checked?.length ? {checked} : {})};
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

const dueInspection = envId => openTasks(envId, 'inspect').filter(task => task.due && task.due <= ymd()).sort((a, b) => a.due.localeCompare(b.due))[0];

/* Entry form for a check. A reminder is completed together with the saved entry. */
function editInspection(seed, task) {
  return editLog({...seed, acts: ['inspect'], inspection: true, onSave: task && (log => {
    const open = get(task.id);
    if (open && !open.done && log.envId === open.envId) return completeTask(open, log.id);
  })});
}

const NO_PLANTS_TO_CHECK = 'Keine wachsenden Pflanzen in diesem Zelt. Du kannst die Erinnerung ändern oder löschen.';

/* Completing the reminder books the check. Without a result nothing is saved. */
async function completeInspection(task) {
  if (!growingPlants(task.envId).length) return toast(NO_PLANTS_TO_CHECK);
  const choice = await askFinding();
  const current = get(task.id);
  if (!choice || !current || current.done) return;
  const quick = buildQuick('inspect', current.envId, current.plantIds, {date: nowLocal()});
  if (quick.err) return toast(quick.err);
  if (choice === 'finding') {
    return editInspection({envId: quick.l.envId, plantIds: quick.l.plantIds}, task);
  }
  const log = {...quick.l, id: taskLogId(current), finding: {result: 'none'}};
  if (await completeTask(current, log.id, [log])) toast('Kontrolle ohne Befund eingetragen', [['Bearbeiten', () => editLog(get(log.id))]]);
}

/* A reminder that is due is completed together with the check. */
async function inspectTent(envId) {
  const day = dayStamp();
  const due = dueInspection(envId);
  if (due && day.slice(0, 10) === ymd()) return completeInspection(due);
  const choice = await askFinding();
  if (!choice) return;
  const quick = buildQuick('inspect', envId, null, {date: day});
  if (quick.err) return toast(quick.err);
  if (choice === 'finding') return editInspection({envId, plantIds: quick.l.plantIds, date: day});
  try {
    await putFormItems([{...quick.l, finding: {result: 'none'}}]);
    render();
    toast('Kontrolle ohne Befund eingetragen', [['Bearbeiten', () => editLog(get(quick.l.id))]]);
  } catch (error) {
    saveErr(error);
  }
}

/* One suspect is preselected, several are compared in the form. */
function confirmFinding(envId, suspects, plantIds) {
  return editInspection({envId, plantIds, finding: {result: 'sure', pests: suspects.length === 1 ? suspects : [], suspects, checked: plantIds}}, dueInspection(envId));
}

/* A dated reminder for the next check, saved only from the form. */
function planInspection(envId) {
  const days = openFindings(get(envId)).length ? 3 : 7;
  formSheet('Kontrolle planen', [[{n: 'due', l: 'Nächste Kontrolle', t: 'date', d: addDays(ymd(), days)}, {n: 'repeat', l: 'Wiederholen', t: 'select', noEmpty: true, o: REPEATS, d: days}]], null, async values => {
    if (!get(envId)) { toast('Dieses Zelt wurde inzwischen gelöscht'); return false; }
    if (!values.due) { toast('Bitte ein Datum wählen'); return false; }
    await putFormItems([{id: uid(), type: 'task', done: false, created: new Date().toISOString(), title: 'Schädlingskontrolle', envId, act: 'inspect', due: values.due, repeat: Number(values.repeat)}]);
    render();
    toast('Kontrolle geplant');
  });
}

/* ---------- Release form ---------- */

const flowering = env => tentConditions(env).flowerWeek > 0;

/* Storage, release and what success looks like. Without a tent both ways of releasing are shown. */
function guideHTML(species, env) {
  const row = (title, text) => `<div><dt>${title}</dt><dd>${text}</dd></div>`;
  const place = [species.scatter && (env && flowering(env) ? FLOWER_PLACE : species.scatter), species.sachet && PLACE_SACHET, species.place].filter(Boolean).join(' ');
  const dark = env?.lightOn && env.lightOff ? `, hier von ${esc(env.lightOff)} bis ${esc(env.lightOn)} Uhr` : '';
  return `<dl class="pest-guide-list">${row('Lagern', species.keep)}${species.dark ? row('Zeitpunkt', `Bei Licht aus${dark}. Licht und trockene Luft schaden ihnen.`) : ''}${row('Ausbringen', place)}${species.scatter && !env ? row('In der Blüte', FLOWER_PLACE) : ''}${row('Wirkung', `Frühestens nach etwa ${species.days / 7} Wochen.`)}${row('Erfolg', species.success)}</dl>`;
}

const packText = (species, plan) => plan.sachets || !plan.amount || !(plan.amount < species.pack) ? ''
  : species.packNote || `Die kleinste Packung (meist ab ${fmtN(species.pack, 0)} ${species.unit}) reicht. Alles ausbringen, lebende Ware hält sich nicht.`;

function editRelease(envId, seed = {}) {
  const env = get(envId);
  const plants = env ? growingPlants(envId) : [];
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
  form.insertAdjacentHTML('afterbegin', `<p class="muted small" data-user-text>${esc(env.name)} · ${plants.length} ${plants.length === 1 ? 'Pflanze' : 'Pflanzen'}${area ? ` · ${fmtN(area, 1)} m²` : ''}</p>${
    seed.from ? `<p class="small" data-release-moved data-user-text>Die Pflanzen sind aus ${esc(get(seed.from).name)} hierher umgezogen.</p>` : ''}`);
  control('unit').closest('.grid2').insertAdjacentHTML('afterend', '<div class="small pest-release-info" data-release-info></div>');
  control('date').closest('.field').insertAdjacentHTML('afterend', '<div data-release-compat></div>');
  if (nextCheck()) control('check').closest('.grid2').insertAdjacentHTML('afterend', `<p class="muted small">Am ${fmtShort(nextCheck())} steht schon eine Kontrolle an.</p>`);
  /* Too early: the form offers a reminder for the first possible day instead. */
  const drawCompat = () => {
    const warnings = releaseWarnings(get(envId) || env, beneficial(control('key').value), control('date').value.slice(0, 10) || ymd(), {taskId: seed.taskId});
    const from = possibleFrom(warnings), box = $('[data-release-compat]', form);
    box.innerHTML = warningsHTML(warnings) + (from > ymd() ? `<button type="button" class="btn block" data-color="reminder" data-release-later>${picsartIcon('reminder', '🔔')} Für den ${fmtShort(from)} vormerken</button>` : '');
    const later = $('[data-release-later]', box);
    if (later) later.onclick = () => {
      const {key, against} = Object.fromEntries(new FormData(form));
      closeOverlay(sheet);
      planRelease(envId, {key, against, due: from, taskId: seed.taskId});
    };
  };
  /* The suggested amount follows species and target until the user types an own value. */
  let typed = false;
  const drawAmount = () => {
    const species = beneficial(control('key').value);
    const target = control('against').value;
    const level = target && openFindings(env).find(finding => finding.pest === target)?.level || '';
    const plan = releasePlan(env, species, target, level);
    if (!typed) {
      control('dose').value = plan.amount ?? '';
      control('unit').value = plan.unit;
    }
    const conditions = tentConditions(env), {late, blocks} = speciesFit(species, conditions, level);
    const lastDay = lastUsefulDay(species, conditions.harvest, conditions.young.length > 0);
    control('repeat').value = secondDose(env, species, nowLocal()) || lastDay && addDays(ymd(), plan.repeat) > lastDay ? 0 : plan.repeat;
    $('[data-release-info]', form).innerHTML = `<p>${plan.sachets ? 'Richtwert 1 Tütchen je Pflanze.' : `Richtwert ${amountText(species)}.`} Die Angabe auf der Packung geht vor. ${packText(species, plan)}</p>
      ${late || blocks.length ? `<p class="st bad">${late ? 'So kurz vor der Ernte wirkt dieser Nützling nur noch unsicher.' : `Passt gerade nicht: ${blocks.join(', ')}.`}</p>` : ''}
      <details class="pest-help"><summary>Anleitung</summary><p>${species.use}</p>${guideHTML(species, env)}</details>`;
  };
  const drawSpecies = target => {
    const species = beneficial(control('key').value);
    control('against').innerHTML = [['', 'Vorbeugend'], ...species.pests.map(key => [key, PEST_INFO[key].l])]
      .map(([key, label]) => `<option value="${key}">${label}</option>`).join('');
    const found = openFindings(env).find(finding => finding.sure && species.pests.includes(finding.pest))?.pest;
    control('against').value = species.pests.includes(target) ? target : target === '' ? '' : found || '';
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

/* A reminder is meant for the plants treated before or, in a tent that is empty by now, for those moved out since it was made.
   When they all grow in one other tent, the form opens there. */
function openReleaseTask(task) {
  const growIn = ids => envs().filter(env => growingPlants(env.id).some(plant => ids.includes(plant.id))).map(env => env.id);
  const treated = growIn(logsOfEnv(task.envId).find(log => log.pest?.key === task.beneficial)?.plantIds || []);
  const moved = growingPlants(task.envId).length ? [] : all('log').filter(log => log.move?.from === task.envId && log.move.at >= task.created).flatMap(log => log.plantIds);
  const tents = treated.length ? treated : growIn(moved);
  const envId = tents.length === 1 ? tents[0] : task.envId;
  return editRelease(envId, {key: task.beneficial, against: task.against, taskId: task.id, from: envId === task.envId ? '' : task.envId});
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

function buyBeneficial(envId, key, amount, unit) {
  const species = beneficial(key);
  const env = get(envId);
  editBuyItem(null, {name: species.name, quantity: 1, unit: 'Packung',
    note: `${species.kind}${env ? ` für ${env.name}` : ''}${amount ? `, etwa ${fmtN(amount, 2)} ${unit || species.unit}` : ''}. Lebende Ware, erst kurz vor dem Einsatz bestellen.`});
}

function buyControl(envId, species, plan = {}) {
  return onShoppingList(species.name) ? '<span class="st ok small" data-beneficial-listed>✓ auf der Liste</span>'
    : `<button class="btn" data-color="action" data-beneficial-buy onclick="${invCall('buyBeneficial', envId, species.key, plan.amount ?? null, plan.unit ?? null)}">${picsartIcon('shopping', '🛒')} Auf die Liste</button>`;
}

const speciesName = species => `<b><i>${species.name}</i></b><span class="small muted">${species.kind}${species.trade ? ` · oft als ${species.trade} verkauft` : ''}</span>`;
const releaseButton = (env, species, against) => `<button class="btn" data-color="pest" data-release onclick="${invCall('editRelease', env.id, {key: species.key, against})}">Einsetzen</button>`;

/* Folded blocks. A state chosen by the user is kept while the app stays open. */
const pestPanels = new Map();
function keepPanel(panel, id, rendered) {
  if (pestPanels.has(id) || panel.open !== rendered) pestPanels.set(id, panel.open);
}
function foldState(id, openByDefault) {
  const open = pestPanels.get(id) ?? openByDefault;
  return `${open ? 'open' : ''} ontoggle="${esc(`keepPanel(this,${JSON.stringify(id)},${open})`)}"`;
}

function panelHTML(env, key, {title, status, sure, body}, openByDefault) {
  return `<details class="pest-panel" data-finding="${key}" ${foldState(`${env.id}:${key}`, openByDefault)}>
    <summary>${picsartIcon(key === 'mildew' ? 'mildew' : 'problem', '🐛')}<span class="grow1"><b>${title}</b><span class="small ${sure ? 'st bad' : 'muted'}">${status}</span></span></summary>${body}</details>`;
}

function affectedText(env, ids) {
  const total = plantsIn(env.id).length;
  return ids.length < total ? `<span class="nowrap">${ids.length} von ${total} Pflanzen</span>` : '';
}

function findingStatus(env, finding) {
  const level = finding.sure && FINDING_LEVELS.find(([key]) => key === finding.level);
  return [finding.sure ? 'Bestätigt' : 'Verdacht', fmtShort(finding.date), level && level[1], affectedText(env, finding.ids)].filter(Boolean).join(' · ');
}

/* Date of the sticky traps that still hang in the tent. */
function hangingTraps(env) {
  const log = currentTentLogs(env).find(log => /tafel/i.test(log.pest?.name || ''));
  return log && dayDiff(log.date.slice(0, 10), ymd()) < TRAP_DAYS ? log.date : '';
}

/* First steps against a confirmed pest. They work without any beneficial. */
function firstSteps(env, pest) {
  const info = PEST_INFO[pest];
  const week = tentConditions(env).flowerWeek;
  return [...(week && info.flower || info.now), ...(week >= LATE_FLOWER_WEEK && info.harvest ? [info.harvest] : [])]
    .map(step => env.medium === 'Coco' && step.coco || step);
}

const reasons = ({species, fit, support, warnings}) => [support && `Nur als Ergänzung${species.soil ? ' im Substrat' : ''}`, ...fit.blocks, fit.late && 'Zu kurz vor der Ernte', delayText(warnings), ...fit.cautions].filter(Boolean).join('. ').replaceAll('..', '.');

function otherSpeciesHTML(env, options, pest) {
  return options.map(option => `<div class="pest-other"><div class="grow1">${speciesName(option.species)}<span class="small">${reasons(option)}</span></div>${option.fit.blocks.length ? '' : releaseButton(env, option.species, pest)}</div>`).join('');
}

/* Why the species of this pest no longer make sense before the harvest. */
function tooLateHTML(options, best, {harvest, young}) {
  const late = options.filter(({fit}) => fit.late);
  if (!late.length || best && !best.support) return '';
  const leaf = late.some(({species}) => !species.soil);
  const next = !leaf && young.length ? `Behandle jetzt vor allem die Töpfe der jungen Pflanzen (${namesHTML(young)}).` : 'Plane sie im nächsten Durchgang früh ein.';
  return `<p class="small" data-too-late>${leaf ? `Auf den Blättern brauchen Nützlinge 2 bis 3 Wochen und sollten 4 Wochen vor der Ernte fertig sein. Hier wäre das der ${fmtShort(addDays(harvest, -LEAF_DEADLINE_DAYS))} gewesen.` : 'Bis zur Ernte bleibt zu wenig Zeit, bis sie wirken.'} ${next}</p>`;
}

const checksHTML = cautions => cautions.length ? `<ul class="pest-checks small">${cautions.map(caution => `<li class="warn">! ${caution}</li>`).join('')}</ul>` : '';

/* One line says whether a beneficial makes sense, everything about it is folded. */
function suggestionHTML(env, finding) {
  const {pest, level} = finding;
  const conditions = tentConditions(env);
  const options = speciesFor(env, pest, level || 'single');
  const best = options.find(({fit}) => !fit.blocks.length && !fit.late);
  const others = options.filter(option => option !== best);
  const tooLate = tooLateHTML(options, best, conditions);
  const plan = best && releasePlan(env, best.species, pest, level);
  const title = best ? `${!best.support ? 'Passender Nützling' : best.species.soil ? 'Im Substrat hilft noch' : 'Nur als Ergänzung'}: ${best.species.kind}`
    : tooLate ? 'Für Nützlinge ist es jetzt zu spät' : 'Gerade passt kein Nützling';
  return `<details data-suggestion="${pest}" ${foldState(`${env.id}:${pest}:species`, false)}><summary>${title}</summary>
    ${tooLate}
    ${best ? `<div class="pest-species">${speciesName(best.species)}</div>
      <p class="small">${plan.amount ? `Etwa <b>${fmtN(plan.amount, 2)} ${plan.unit}</b> für ${best.species.perLiter ? potCount(env) : `${fmtN(conditions.area, 1)} m²`}.` : `${amountText(best.species)}.`} ${packText(best.species, plan)}</p>
      ${checksHTML([...importantWarnings(best.warnings).map(({title, text}) => `<span data-user-text>${esc(title)}: ${esc(text)}</span>`), ...best.fit.cautions])}
      <div class="pest-actions">${releaseButton(env, best.species, pest)}${buyControl(env.id, best.species, plan)}</div>
      <details><summary>Anleitung</summary><p class="small">${best.species.use}</p>${best.fit.facts.length ? `<ul class="pest-checks small">${best.fit.facts.map(fact => `<li class="ok">✓ ${fact}</li>`).join('')}</ul>` : ''}${guideHTML(best.species, env)}${PEST_INFO[pest].extra ? `<p class="small muted">${PEST_INFO[pest].extra}</p>` : ''}</details>
      ${others.length ? `<details><summary>Weitere Arten · ${others.length}</summary>${otherSpeciesHTML(env, others, pest)}</details>` : ''}`
      : `${tooLate ? '<div class="lbl">Trotzdem möglich</div>' : '<p class="small">Bei deinem Klima und Lichtplan passt keine Art aus dem Katalog.</p>'}${otherSpeciesHTML(env, others, pest)}`}
    <button class="pest-link muted small" data-hide-hint onclick="${invCall('hidePestHint', pestHintKey(env, finding))}">Vorschlag ausblenden</button>
  </details>`;
}

/* ---------- Progress after a release ---------- */

const TREATMENT_DAYS = 42;
const releasesAgainst = (env, pest) => currentTentLogs(env).filter(log => isRelease(log) && log.pest.against === pest && log.date.slice(0, 10) >= addDays(ymd(), -TREATMENT_DAYS));

/* Compares the last check before the first release with the latest one: 1 better, 0 same, -1 worse, null unknown. */
function releaseOutcome(env, finding, first) {
  const rank = level => FINDING_LEVELS.findIndex(([key]) => key === level);
  const before = currentTentLogs(env).find(log => log.date <= first.date && log.finding?.result === 'sure' && log.finding.pests?.includes(finding.pest));
  if (!before?.finding.level || !finding.level || finding.at <= first.date) return null;
  return Math.sign(rank(before.finding.level) - rank(finding.level));
}

function releaseProgress(env, finding) {
  const releases = releasesAgainst(env, finding.pest);
  if (!releases.length) return null;
  const first = releases.at(-1);
  const effect = addDays(first.date.slice(0, 10), beneficial(first.pest.key).days);
  const waiting = ymd() < effect;
  const outcome = releaseOutcome(env, finding, first);
  const active = workingReleases(env).some(log => log.pest.against === finding.pest);
  const text = !active && releaseLoss(env, releases[0]) ? 'Der letzte Einsatz ist durch ein Mittel gestört. Erst nach dem Abstand neu einsetzen.'
    : outcome === 1 ? 'Weniger als vor dem Einsatz. Weiter kontrollieren und wie geplant erneuern.'
    : outcome === -1 ? 'Mehr als vor dem Einsatz. Nicht abwarten: Schritte oben wiederholen und eine andere Art prüfen.'
    : waiting ? `Wirkung erst ab etwa ${fmtShort(effect)} zu erwarten.`
    : outcome === 0 ? 'Bisher keine Besserung. Menge und Klima prüfen oder eine andere Art wählen.'
    : 'Jetzt kontrollieren, ob es weniger geworden ist.';
  return {text, good: outcome === 1, suggest: !active || outcome === -1 || outcome === 0 && !waiting};
}

function releaseRow(env, log) {
  const task = releaseTask(env.id, log.pest.key);
  const renew = task?.due || addDays(log.date.slice(0, 10), releaseDays(log));
  const last = lastInspection(env);
  const clean = last?.finding?.result === 'none' && last.date > log.date;
  const loss = releaseLoss(env, log);
  const status = loss ? `<span class="small st bad" data-release-loss data-user-text>Nach ${esc(loss.name)} am ${fmtShort(loss.day)} wohl nicht mehr wirksam. ${sentence(`Neu einsetzen ab ${fmtShort(loss.from)}`)}</span>`
    : `<span class="small muted">seit ${fmtShort(log.date)} · ${!task && secondDose(env, beneficial(log.pest.key), log.date) ? 'zweite Gabe' : `erneuern ab ${fmtShort(renew)}`}${clean ? ' · zuletzt nichts gefunden' : ''}</span>`;
  return `<button class="pest-row" onclick="editLog(get(${esc(JSON.stringify(log.id))}))"><span class="grow1"><b><i>${esc(log.pest.name)}</i></b>${status}</span><span aria-hidden="true">›</span></button>`;
}

const releasesHTML = (env, releases) => releases.length ? `<div class="pest-active"><div class="small muted">Eingesetzt</div>${releases.map(log => releaseRow(env, log)).join('')}</div>` : '';

function surePanel(env, finding, open) {
  const progress = releaseProgress(env, finding);
  const hidden = pestHintHidden(env, finding);
  const releases = activeReleases(env).filter(log => log.pest.against === finding.pest);
  return panelHTML(env, finding.pest, {title: PEST_INFO[finding.pest].l, status: findingStatus(env, finding), sure: true,
    body: `<div><b>Jetzt tun</b>${stepsHTML(firstSteps(env, finding.pest), hangingTraps(env))}</div>
      ${releasesHTML(env, releases)}
      ${progress ? `<p class="small ${progress.good ? 'st ok' : ''}" data-progress>${progress.text}</p>` : ''}
      ${hidden || progress && !progress.suggest ? '' : suggestionHTML(env, finding)}`}, open);
}

function suspicionPanel(env, suspicions, open) {
  const suspects = suspicions.map(({pest}) => pest);
  const ids = [...new Set(suspicions.flatMap(finding => finding.ids))];
  return panelHTML(env, 'suspicion', {title: 'Verdacht: ' + pestNames(suspects), status: [fmtShort(suspicions[0].date), affectedText(env, ids)].filter(Boolean).join(' · '),
    body: `<button class="btn block" data-color="pest" data-confirm-finding onclick="${invCall('confirmFinding', env.id, suspects, ids)}">Jetzt bestimmen</button>
      <p class="small muted">Bis dahin befallene Blätter entfernen und dieses Zelt zuletzt versorgen.</p>`}, open);
}

function checkStatusHTML(env) {
  const last = lastInspection(env);
  const due = openTasks(env.id, 'inspect').map(task => task.due).filter(Boolean).sort()[0];
  const today = last?.date.slice(0, 10) === ymd();
  const next = !due || today && due <= ymd() ? '' : due <= ymd() ? ' Kontrolle ist fällig.' : ` ${sentence(`Nächste am ${fmtShort(due)}`)}`;
  return `<p class="small muted" data-check-status>${last ? `Letzte Kontrolle ${ago(last.date)}${last.finding?.result === 'none' ? ', nichts gefunden' : ''}.` : 'Noch nicht kontrolliert.'}${next}${due ? '' : ` <button class="pest-inline" data-plan-check onclick="${invCall('planInspection', env.id)}">${last ? 'Nächste' : 'Kontrolle'} planen</button>`}</p>`;
}

/* ---------- Prevention by phase ---------- */

/* Findings of the previous run still matter for an empty tent. */
const PREVIOUS_RUN_DAYS = 60;

function preventionStage(env) {
  if (!plantsIn(env.id).length) return 'empty';
  const week = tentConditions(env).flowerWeek;
  return !week ? 'young' : week <= 2 ? 'early' : week < LATE_FLOWER_WEEK ? 'middle' : 'late';
}

/* Clean tents first, affected tents last: pests travel on hands and clothes. */
const otherAffectedTents = env => otherTents(env).filter(other => !isDomeEnv(other) && openFindings(other).some(({pest}) => pest !== 'mildew')).map(other => other.name);

function previousPests(env) {
  const since = addDays(ymd(), -PREVIOUS_RUN_DAYS);
  return [...new Set(all('log').filter(log => log.envId === env.id && log.finding?.result === 'sure' && log.date.slice(0, 10) >= since).flatMap(log => log.finding.pests || []))].filter(key => PEST_INFO[key]);
}

/* Break of an empty tent: day of the harvest that emptied it, the cleaning since then and the last day of the break. */
function tentBreak(env) {
  const emptied = tentRuns(env.id)[0]?.date.slice(0, 10);
  if (!emptied) return {};
  const cleaned = logsOfEnv(env.id).find(log => log.acts?.includes('clean') && log.date.slice(0, 10) >= emptied)?.date.slice(0, 10);
  return {emptied, cleaned, until: addDays(emptied, FALLOW_DAYS)};
}

/* Predatory mites need humid air. rh: measured mean, unknown on the catalogue page. */
function humidityTip({humidity}, rh) {
  if (!humidity) return [];
  return [rh != null && rh < humidity ? `Ø ${fmtN(rh, 0)} % Luftfeuchte ist für Raubmilben zu trocken. Etwa ${humidity} % anstreben und Tütchen aus Folie nehmen.` : `Etwa ${humidity} % Luftfeuchte halten, das hilft Raubmilben.`];
}

function preventionTips(env, stage) {
  const prone = [...new Set(plantsIn(env.id).map(plant => plant.strain).filter(name => name && strainByName(name)?.mildew === 'prone'))];
  const previous = stage === 'empty' ? previousPests(env) : [];
  const {emptied, cleaned, until} = stage === 'empty' ? tentBreak(env) : {};
  return [
    ...(previous.length ? [`Im letzten Durchgang gefunden: ${pestNames(previous)}. Beim nächsten Mal ab dem ersten Tag vorbeugen.`] : []),
    ...(until > ymd() ? [`Leer seit ${fmtShort(emptied)}${cleaned ? ` und gereinigt am ${fmtShort(cleaned)}` : ''}, zwei Wochen sind am ${fmtShort(until)} um.`] : []),
    ...(prone.length ? [`${namesHTML(prone)}: anfällig für Mehltau. Blätter mitkontrollieren und Luft im Bestand bewegen.`] : []),
    ...humidityTip(PREVENTION[stage], recentClimate(env).rh),
    ...PREVENTION[stage].tips.filter(tip => !cleaned || tip !== CLEAN_TIP)
  ];
}

const tipsHTML = tips => `<ul class="pest-tips">${tips.map(tip => `<li>${tip}</li>`).join('')}</ul>`;

/* Species for the phase, those that do not work in this climate last. Nematodes lead while fungus gnats fly in from another tent. */
function preventionSpecies(env, stage) {
  const conditions = tentConditions(env), keys = PREVENTION[stage].species;
  return [...(keys.length && tentsWith(env, 'fungusGnats').length ? ['feltiae'] : []), ...keys].map(beneficial)
    .map(species => ({species, fit: speciesFit(species, conditions, '')}))
    .sort((a, b) => (a.fit.blocks.length > 0) - (b.fit.blocks.length > 0));
}

/* Everything without a deadline: active species, tips for the phase, the free release form and the catalogue. */
function preventionHTML(env, releases) {
  const stage = preventionStage(env);
  const active = new Set(workingReleases(env).map(log => log.pest.key));
  const working = releases.filter(log => active.has(log.pest.key)).length;
  return `<details data-prevention ${foldState(`${env.id}:prevention`, false)}><summary>Nützlinge & Vorbeugen${working ? ` · ${working} im Einsatz` : ''}</summary>${releasesHTML(env, releases)}
    <div class="lbl">${PREVENTION[stage].l}</div>${tipsHTML(preventionTips(env, stage))}
    ${preventionSpecies(env, stage).map(({species, fit}) => {
      const plan = releasePlan(env, species, '', '');
      const warnings = active.has(species.key) ? [] : importantWarnings(releaseWarnings(env, species)), delay = delayText(warnings);
      return `<details data-prevent="${species.key}" ${foldState(`${env.id}:prevent:${species.key}`, false)}><summary>${species.kind} gegen ${PEST_INFO[species.pests[0]].l}${active.has(species.key) ? ' <span class="st ok small">✓ im Einsatz</span>' : delay || fit.blocks.length ? ` <span class="st bad small">${delay || 'passt gerade nicht'}</span>` : ''}</summary>
        <div class="pest-species">${speciesName(species)}</div><p class="small">${plan.amount ? `<b>${fmtN(plan.amount, 2)} ${plan.unit}</b>` : amountText(species)} gegen ${pestNames(species.pests)}.</p>
        ${checksHTML([...warnings.map(({title, text}) => `<span data-user-text>${esc(title)}: ${esc(text)}</span>`), ...fit.blocks, ...fit.cautions])}
        <div class="pest-actions">${releaseButton(env, species, '')}${buyControl(env.id, species, plan)}</div></details>`;
    }).join('')}
    ${growingPlants(env.id).length ? `<button class="btn block" data-color="pest" data-release-any onclick="${invCall('editRelease', env.id)}">Nützling eintragen</button>` : ''}
    <button class="btn block" data-compat-page onclick="${invCall('go', {v: 'compat', id: env.id})}">Kombinationen prüfen</button>
    <button class="btn block" onclick="go({v:'beneficials'})">Alle Schädlinge und Nützlinge</button>
    ${openFindings(env).some(finding => finding.sure && pestHintHidden(env, finding)) ? `<button class="pest-link muted small" data-restore-hints onclick="${invCall('restorePestHints', env.id)}">Ausgeblendeten Vorschlag zeigen</button>` : ''}</details>`;
}

/* Block in the tent page: the next step with one button, everything else folded.
   Confirmed findings come first and only the first block is open. */
function pestCard(env) {
  if (env.kind === 'dry' || isDomeEnv(env)) return '';
  const findings = openFindings(env);
  const sure = findings.filter(finding => finding.sure && finding.pest !== 'mildew');
  const suspicions = findings.filter(finding => !finding.sure && finding.pest !== 'mildew');
  const mildew = findings.find(({pest}) => pest === 'mildew');
  const growing = plantsIn(env.id).length > 0;
  const affected = growing && !findings.length ? otherAffectedTents(env) : [];
  const otherReleases = activeReleases(env).filter(log => !sure.some(({pest}) => pest === log.pest.against));
  const panels = [
    ...sure.map(finding => ({sure: true, html: open => surePanel(env, finding, open)})),
    ...(suspicions.length ? [{sure: false, html: open => suspicionPanel(env, suspicions, open)}] : []),
    ...(mildew ? [{sure: mildew.sure, html: open => mildewPanel(env, mildew, open)}] : [])
  ].sort((a, b) => b.sure - a.sure);
  /* A suspicion brings its own button. */
  const check = growing && (!panels.length || panels[0].sure);
  return `<section class="card pest-card" data-pest-card aria-label="Schädlinge und Nützlinge"><h5>${picsartIcon('defense', '🐞')} Schädlinge & Nützlinge</h5>
    ${growing ? checkStatusHTML(env) : ''}
    ${affected.length ? `<p class="small st bad" data-tent-order>Befund oder Verdacht in ${namesHTML(affected)}. Hier immer zuerst arbeiten${tentsWith(env, 'fungusGnats').length ? ' und wegen der Trauermücken die Töpfe mitbehandeln' : ', danach dort'}.</p>` : ''}
    ${panels.map((panel, index) => panel.html(!index)).join('')}
    ${check ? `<button class="btn block" data-color="pest" data-inspect onclick="${invCall('inspectTent', env.id)}">${picsartIcon('inspect', '🔍')} Kontrolle eintragen</button>` : ''}
    ${growingPlants(env.id).length ? leafScopeButton(`onclick="${invCall('scopeLeaves', env.id)}"`) : ''}
    ${plannedWarningsHTML(env)}
    ${preventionHTML(env, otherReleases)}</section>`;
}

/* Domes have no block of their own. One line while fungus gnats threaten the seedlings. */
function domePestLine(env) {
  const tents = plantsIn(env.id).length ? tentsWith(env, 'fungusGnats') : [];
  return tents.length ? `<p class="small st bad" data-dome-gnats>Trauermücken in ${namesHTML(tents)}. Hier immer zuerst arbeiten und den Dome nach dem Lüften gleich schließen.</p>` : '';
}

/* One line on the overview card, only while a finding is open. */
function pestLine(env) {
  const findings = openFindings(env);
  if (!findings.length) return '';
  const names = sure => pestNames(findings.filter(finding => finding.sure === sure).map(({pest}) => pest));
  return `<div class="tent-line small" data-pest-line>${picsartIcon('problem', '🐛')}<span>${[names(true) && `<b>Befund:</b> ${names(true)}`, names(false) && `<b>Verdacht:</b> ${names(false)}`].filter(Boolean).join('<br>')}</span></div>`;
}

/* ---------- Catalogue page ---------- */

const speciesNeeds = species => [`${species.temp[0]}–${species.temp[1]} °C`, species.rh && `ab ${species.rh} % Luftfeuchte`, species.minHours && `ab ${fmtN(species.minHours, 1)} Stunden Licht`, amountText(species)].filter(Boolean).join(' · ');

function pestGuideHTML(key, pest) {
  return `<details class="card" data-pest-guide="${key}"><summary class="pest-summary">${pestPicture(key, 48)}<span>${pest.l}</span></summary>
    <p class="small"><b>Anzeichen:</b> ${pest.signs}</p><p class="small"><b>Aussehen:</b> ${pest.look}</p><p class="small"><b>So prüfst du:</b> ${pest.test}</p>
    <p class="small"><b>Zuerst tun</b>${pest.flower ? ', in der Vegetation' : ''}</p>${stepsHTML(pest.now)}
    ${pest.flower ? `<p class="small"><b>Zuerst tun</b>, in der Blüte</p>${stepsHTML([...pest.flower, ...(pest.harvest ? [pest.harvest] : [])])}` : ''}
    ${BENEFICIALS.filter(species => species.pests.includes(key)).map(species => `<div class="pest-guide">${speciesName(species)}<span class="small">${speciesNeeds(species)}</span><span class="small">${species.use}</span>
      <details><summary>Anleitung</summary>${guideHTML(species)}</details>${buyControl(null, species)}</div>`).join('')}
    ${pest.extra ? `<p class="small muted">${pest.extra}</p>` : ''}</details>`;
}

function vBeneficials() {
  return head('Nützlinge & Vorbeugen') + `<div class="wrap pest-page">
    <div class="h2">Schädling bestimmen</div>
    <div class="card">${leafScopeButton('onclick="scopeLeaves()"')}${identifyHTML(true)}</div>
    <div class="know-more">${knowledgeRows(['blatt-mikroskop'])}</div>
    <div class="h2">Schädlinge und passende Nützlinge</div>
    ${Object.entries(PEST_INFO).filter(([key]) => key !== 'mildew').map(([key, pest]) => pestGuideHTML(key, pest)).join('')}
    <button class="card pest-summary" onclick="go({v:'mildew'})">${pestPicture('mildew', 48)}<span class="grow1">Mehltau</span><span class="muted small">eigene Seite ›</span></button>
    <details class="card"><summary>Seltener im Zelt</summary>${RARE_PESTS.map(([name, text]) => `<p class="small"><b>${name}:</b> ${text}</p>`).join('')}</details>
    <div class="h2">Vorbeugen und kontrollieren</div>
    <div class="card">${Object.values(PREVENTION).map(stage => `<details><summary>${stage.l}</summary>${tipsHTML([...humidityTip(stage), ...stage.tips])}${stage.species.length ? `<p class="small"><b>Passende Arten:</b> ${stage.species.map(key => `<i>${beneficial(key).name}</i>`).join(', ')}</p>` : ''}</details>`).join('')}
      <details><summary>So kontrollierst du gründlich</summary>${stepsHTML(INSPECTION_STEPS)}</details></div>
    <button class="card pest-summary" onclick="go({v:'compat'})">${picsartIcon('compat')}<span class="grow1">Kombinationen prüfen<span class="small muted">Abstände, Resistenz und was zusammenpasst</span></span><span class="muted" aria-hidden="true">›</span></button>
    <p class="muted small">Nützlinge wirken am besten vorbeugend ab der Anzucht. Viele Mengen stammen aus dem Gemüse- und Zierpflanzenbau, für Cannabis gibt es wenige Versuche. Die Angabe auf der Packung geht vor. Die Bilder sind Zeichnungen, die Größen stimmen nicht überein.</p></div>`;
}

/* ---------- Powdery mildew: a fungus, so it never leads to beneficials ---------- */

/* In flower the humidity should stay below this while the lights are off and the air cools down. */
const DARK_HUMIDITY = 60;

function mildewStage(env) {
  const week = tentConditions(env).flowerWeek;
  return !week ? 'young' : week < NO_SPRAY_WEEK ? 'early' : 'late';
}

/* onlyWarnings: the tent shows what to change, the page also what already fits or was not measured. */
function mildewClimateHTML(env, onlyWarnings = false) {
  const {rh, darkRh, hours, flowerWeek} = tentConditions(env);
  const check = (label, value, max) => value == null ? ''
    : value > max ? `<li class="warn">! ${label} ${fmtN(value, 0)} % Luftfeuchte, besser höchstens ${max} %</li>`
    : onlyWarnings ? '' : `<li class="ok">✓ ${label} ${fmtN(value, 0)} % Luftfeuchte passt</li>`;
  const unknown = !onlyWarnings && rh != null && darkRh == null && hasDarkness(hours);
  const rows = check('Ø', rh, TARGET[flowerWeek ? 'flower' : 'veg'].h[1])
    + (flowerWeek ? check('Bei Licht aus Ø', darkRh, DARK_HUMIDITY) : '')
    + (unknown ? '<li class="warn">! Luftfeuchte bei Licht aus ist nicht gemessen, dann ist sie am höchsten</li>' : '');
  return rows && `<ul class="pest-checks small" data-mildew-climate>${rows}</ul>`;
}

function mildewPanel(env, finding, open) {
  const stage = MILDEW_STEPS[mildewStage(env)];
  return panelHTML(env, 'mildew', {title: PEST_INFO.mildew.l, status: findingStatus(env, finding), sure: finding.sure,
    body: `<div data-mildew>${finding.sure ? `<div><b>Jetzt tun</b> <span class="small muted">${stage.l}</span>${stepsHTML(stage.steps)}</div>${mildewClimateHTML(env, true)}`
      : `<button class="btn block" data-color="pest" data-confirm-mildew onclick="${invCall('confirmFinding', env.id, ['mildew'], finding.ids)}">Befund bestätigen</button><p class="small muted">${PEST_INFO.mildew.test}</p>`}
      <button class="pest-link small" data-mildew-page onclick="go({v:'mildew'})">Mittel und Vorbeugung ansehen</button></div>`}, open);
}

function vMildew() {
  const {signs, test} = PEST_INFO.mildew;
  const tents = envs().filter(env => env.kind !== 'dry' && !isDomeEnv(env)).map(env => ({env, finding: openFindings(env).find(({pest}) => pest === 'mildew')})).filter(({finding}) => finding);
  const prone = strains().filter(strain => strain.mildew === 'prone').map(strain => strain.name);
  return head('Mehltau') + `<div class="wrap pest-page">
    <p class="muted small">Mehltau ist ein Pilz. Nützlinge helfen dagegen nicht. Es zählen Klima, Hygiene und frühes Eingreifen.</p>
    ${tents.map(({env, finding}) => `<div class="card" data-mildew-tent><b data-user-text>${esc(env.name)}</b><div class="small ${finding.sure ? 'st bad' : 'muted'}">${findingStatus(env, finding)}</div>${stepsHTML(MILDEW_STEPS[mildewStage(env)].steps)}${mildewClimateHTML(env)}<button class="btn block" onclick="${invCall('go', {v: 'env', id: env.id, tab: 'plants'})}">Zelt öffnen</button></div>`).join('') || '<div class="card small">Kein offener Mehltau-Befund in deinen Zelten.</div>'}
    <div class="h2">Erkennen</div><div class="card pest-candidate">${pestPicture('mildew')}<div class="grow1"><p class="small">${signs}</p><p class="small"><b>So prüfst du:</b> ${test}</p></div></div>
    <div class="h2">Vorgehen bei Befall</div><div class="card">${Object.values(MILDEW_STEPS).map(stage => `<details><summary>${stage.l}</summary>${stepsHTML(stage.steps)}</details>`).join('')}</div>
    <div class="h2">Mittel im Vergleich</div><div class="card">${MILDEW_TREATMENTS.map(({l, when, text}) => `<div class="pest-guide" data-treatment><b>${l}</b><span class="small st">${when}</span><span class="small">${text}</span></div>`).join('')}</div>
    <div class="h2">Vorbeugen</div><div class="card">${tipsHTML(['Luftfeuchte bei Licht aus im Blick behalten. Kühlt das Zelt ab, steigt sie.', 'Luft im Bestand bewegen und dichte Stellen auslichten.', 'Neue Pflanzen vor dem Einzug prüfen und jede Woche kontrollieren.', 'Bei jeder Sorte notieren, wie robust sie ist. Das geht in der Sorten-Bibliothek.'])}${prone.length ? `<p class="small"><b>Bei dir anfällig:</b> ${namesHTML(prone)}</p>` : ''}</div>
    <div class="h2">Zusammen mit Nützlingen</div><div class="card small"><p>Kaliumhydrogencarbonat passt am besten. Vor dem Freilassen vollständig trocknen lassen.</p><p>Nach Schwefel je nach Art bis zu 4 Wochen warten.</p><button class="btn block" onclick="go({v:'compat'})">Kombinationen prüfen</button></div>
    <p class="muted small">Für Cannabis war am 24.12.2026 in Deutschland kein zugelassenes Pflanzenschutzmittel zu finden. Erlaubt ist ein Mittel nur für die Pflanzen auf dem Etikett.</p></div>`;
}
