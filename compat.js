/* Warns before combining products and beneficial insects: harm, waiting times, burnt leaves, resistance and sprays into the buds.
   Data: pest-data.js. Sources and own assumptions: docs/kombinationen.md.
   Warnings never block and never write anything. Only the user changes entries and reminders. */

/* Uses of one mode of action count as a row within about one flowering run. */
const RESIST_DAYS = 60;
/* Twice in a row is fine, the third time is the one to avoid. */
const RESIST_LIMIT = 2;
/* Distance for products the app does not know. */
const UNKNOWN_DAYS = 7;
/* Wasps stick to sticky traps right after the release. */
const TRAP_FREE_DAYS = 4;
/* Nematodes are inside the larvae after this time, later treatments hardly reach them. */
const NEMATODE_DAYS = 3;
/* How far ahead to look for a day without a conflict. */
const SEARCH_DAYS = 60;
/* stop: harms clearly. warn: be careful. note: good to know, never asks. */
const WARNING_LEVELS = ['stop', 'warn', 'note'];

const logDay = log => log.date.slice(0, 10);
const laterDay = (a, b) => a > b ? a : b;
const waitText = days => days === 7 ? '1 Woche' : days % 7 ? `${days} ${days === 1 ? 'Tag' : 'Tage'}` : `${days / 7} Wochen`;
/* Short dates may already end with a full stop. */
const sentence = text => text.replace(/\.?$/, '.');
const dayText = day => day === ymd() ? 'heute' : 'am ' + fmtShort(day);
const usedText = (name, day) => `${name} ${day === ymd() ? 'von heute' : 'vom ' + fmtShort(day)}`;

/* ---------- Products and species ---------- */

/* The ingredient chosen at the product wins, otherwise the name decides. Null: unknown. */
function agentOf(product) {
  const name = (product?.name || '').normalize('NFC').trim();
  const chosen = product?.agent || name && pestProducts().find(item => sameStockName(item.name, name))?.agent;
  return AGENTS.find(agent => chosen ? agent.key === chosen : agent.match.test(name) || agent.traps && product?.method === 'Gelbtafeln') || null;
}

/* Releases typed in by hand, such as "Raubmilben", may not name a species. They count as sensitive as the most sensitive one. */
function releasedSpecies(log) {
  if (isRelease(log)) return beneficial(log.pest.key);
  if (log.pest?.method !== 'Nützlinge' || !log.pest.name) return null;
  const name = log.pest.name.toLowerCase();
  return BENEFICIALS.find(species => name.includes(species.name.split(' ').at(-1).toLowerCase())) || {name: log.pest.name, repeat: SACHET_DAYS, any: true};
}

/* Poured products reach the animals in the substrate, not those on the leaves. wet: harmless once it has dried.
   deadly: kills most animals for sure, even if they do not get wet. */
function effectOn(agent, species, method) {
  if (!agent) return {harm: 2, days: UNKNOWN_DAYS, assumed: 'harm'};
  if (method === 'Gießen' && !species.soil && !species.any && !agent.vapour) return {harm: 1, days: 0};
  const worst = () => Object.values(agent.effects).sort((a, b) => b[0] - a[0] || b[1] - a[1])[0];
  const poured = method === 'Gießen' && agent.poured?.[species.key], wet = !!agent.wet && !poured;
  const [harm, days, assumed] = species.any ? worst() : poured || agent.effects[species.key] || agent.effects.all;
  return {harm, days, assumed, wet, deadly: harm >= 3 && assumed !== 'harm' && !wet};
}

const isNematode = species => species.key === 'feltiae';
const insideLarvae = (species, released, day) => isNematode(species) && day >= addDays(released, NEMATODE_DAYS);

const isGroup = (agent, name) => agent.key === name || agent[name] === true;
const speciesPair = (first, second) => SPECIES_PAIRS.find(({a, b}) => a === first.key && b === second.key || a === second.key && b === first.key);

/* ---------- What happened in the tent ---------- */

/* Products used on the plants now in the tent, newest first. */
const treatments = (env, date, ignoreId) => currentTentLogs(env).filter(log =>
  log.pest?.name && !releasedSpecies(log) && log.id !== ignoreId && logDay(log) <= date);

/* The product that killed most of the released animals, with the first day for a new release.
   Treating single plants leaves the animals on the others alive. */
function releaseLoss(env, release, date = ymd(), ignoreId) {
  const species = releasedSpecies(release);
  if (species.any) return null;
  const plants = growingPlants(env.id).map(plant => plant.id);
  const everywhere = log => !log.plantIds?.length || plants.every(id => log.plantIds.includes(id));
  return treatments(env, date, ignoreId).filter(log => log.date > release.date && everywhere(log) && !insideLarvae(species, logDay(release), logDay(log))).flatMap(log => {
    const agent = agentOf(log.pest);
    const {days, deadly} = effectOn(agent, species, log.pest.method);
    return deadly ? [{name: log.pest.name, day: logDay(log), from: addDays(logDay(log), days)}] : [];
  }).sort((a, b) => b.from.localeCompare(a.from))[0] || null;
}

/* Releases that are probably still working on that day. */
function releasesAtWork(env, date, ignoreId) {
  const seen = new Set();
  return currentTentLogs(env).flatMap(log => {
    const species = log.id !== ignoreId && logDay(log) <= date && releasedSpecies(log);
    if (!species || seen.has(species.name)) return [];
    seen.add(species.name);
    const until = addDays(logDay(log), isRelease(log) ? releaseDays(log) : species.repeat);
    return date < until && !releaseLoss(env, log, date, ignoreId) ? [{species, until, day: logDay(log)}] : [];
  });
}

const nematodesAtWork = env => releasesAtWork(env, ymd()).some(({species}) => isNematode(species));
/* First day on which the last nematodes are inside the larvae. Until then runoff washes them out. Empty if there are none. */
const nematodesInsideFrom = env => releasesAtWork(env, ymd()).filter(({species, day}) => isNematode(species) && !insideLarvae(species, day, ymd())).map(({day}) => addDays(day, NEMATODE_DAYS))[0] || '';

/* Days on which a reminder is due from today on, up to a last day. Overdue work counts as today. */
function dueDays(task, last) {
  if (!task.due) return [];
  const days = [laterDay(task.due, ymd())];
  while (task.repeat && days.at(-1) < last) days.push(addDays(days.at(-1), task.repeat));
  return days.filter(day => day <= last);
}

/* Goes from one use in the way to the next until a day is free. Every use blocks the days from start until before end.
   hits: the last one per product. now: those in the way on the chosen day. Without day: planned uses leave no gap. */
function findFreeDay(uses, date) {
  const hits = new Map(), blocking = day => uses.filter(({start, end}) => start <= day && day < end), now = blocking(date);
  let day = date;
  for (let found = now; found.length; found = blocking(day)) {
    for (const use of found) if (!hits.has(use.id) || hits.get(use.id).end < use.end) hits.set(use.id, use);
    day = found.map(({end}) => end).sort().at(-1);
    if (day > addDays(date, SEARCH_DAYS)) return {hits: [...hits.values()], now: [...new Map([...now].reverse().map(use => [use.id, use])).values()]};
  }
  return {day, hits: [...hits.values()], now};
}

const plannedProducts = (env, taskId) => openTasks(env.id, 'pest').filter(task => task.id !== taskId && !task.beneficial)
  .map(task => ({task, product: plannedTreatment(task)})).filter(({product}) => product?.name && product.method !== 'Nützlinge');

const flowerWeekOn = (env, date) => Math.max(0, ...plantsIn(env.id).map(plant => ageAt(plant, date)).filter(age => age.ph.k === 'flower').map(age => age.pweek));

const byLevel = warnings => warnings.sort((a, b) => WARNING_LEVELS.indexOf(a.level) - WARNING_LEVELS.indexOf(b.level));

/* ---------- Before a release ---------- */

/* What a product does to the animals. Without a name the sentence refers to a product named before. */
function harmText(agent, {assumed, deadly, wet}, name) {
  const subject = name || 'Das';
  return !agent ? `${name ? 'Zu ' + name : 'Dazu'} fehlen Angaben.`
    : assumed === 'harm' ? `Ob ${name || 'das'} den Tieren schadet, ist nicht sicher belegt.`
    : wet ? `${subject} tötet Tiere, die nass werden.`
    : deadly ? `${subject} tötet die meisten Tiere.` : `${subject} kostet einen Teil der Tiere.`;
}

/* A product that still harms the animals, used before or planned meanwhile. */
function residueWarning({agent, name, day, task, days, assumed, deadly, end}) {
  const base = {kind: 'residue', from: end, level: deadly && days > 1 ? 'stop' : 'warn', title: `${assumed ? 'Besser erst' : 'Erst'} ab ${fmtShort(end)}`};
  if (task) return {...base, text: `${name} ist ${dayText(day)} geplant. ${days > 1 ? `Danach ${assumed ? 'vorsichtshalber ' : ''}${waitText(days)} warten` : 'Frühestens am Tag danach einsetzen'} oder die Erinnerung verschieben.`};
  if (days <= 1) return {...base, title: 'Erst trocknen lassen', text: `${usedText(name, day)} muss vor dem Einsatz vollständig trocken sein.`};
  if (!assumed) return {...base, text: `${usedText(name, day)} schadet dieser Art noch. ${waitText(days)} Abstand halten.`};
  return {...base, text: `${assumed === 'distance' ? `Wie lange ${usedText(name, day)} noch schadet, ist nicht belegt.` : `Zu ${usedText(name, day)} fehlen ${agent ? 'sichere Daten' : 'Angaben'}.`} Vorsichtshalber ${waitText(days)} warten.`};
}

/* Reminders that repeat before the product has worn off never leave a day for a release. */
function noGapWarning(hits) {
  const planned = hits.filter(({task}) => task), names = [...new Set(planned.map(({name}) => name))];
  return {kind: 'residue', level: planned.some(({deadly}) => deadly) ? 'stop' : 'warn', title: 'Zu wenig Abstand geplant',
    text: `${names.join(' und ')} ${names.length > 1 ? 'stehen' : 'steht'} so oft an, dass kein freier Tag für Nützlinge bleibt. Erst die Erinnerung ändern.`};
}

/* Every use of a product, done or planned, with the days on which it harms this species. */
function harmfulUses(env, species, date, taskId) {
  const usesOf = (product, days, task) => {
    const agent = agentOf(product), effect = effectOn(agent, species, product.method);
    return agent?.traps ? [] : days.map(day => ({...effect, id: agent?.key || product.name, agent, name: product.name, task, day, start: day, end: addDays(day, effect.days)}));
  };
  return [...treatments(env, date).flatMap(log => usesOf(log.pest, [logDay(log)])),
    ...plannedProducts(env, taskId).flatMap(({task, product}) => usesOf(product, dueDays(task, addDays(date, SEARCH_DAYS)), task))];
}

/* Residues, treatments planned later and other beneficials at work. */
function releaseWarnings(env, species, date = ymd(), {taskId} = {}) {
  const uses = harmfulUses(env, species, date, taskId), {day: free, hits} = findFreeDay(uses, date);
  const named = new Set(hits.map(({id}) => id)), planned = [];
  const later = uses.filter(({task, day, harm}) => task && harm >= 2 && day >= date && day < addDays(date, species.repeat) && !insideLarvae(species, date, day)).sort((a, b) => a.day.localeCompare(b.day));
  for (const use of later) {
    if (named.has(use.id)) continue;
    named.add(use.id);
    planned.push({kind: 'planned', level: use.deadly ? 'stop' : 'warn', title: `${use.name} ist ${dayText(use.day)} geplant`,
      text: `${harmText(use.agent, use)} Erinnerung verschieben oder den Nützling erst danach einsetzen.`});
  }

  const pairs = releasesAtWork(env, date).flatMap(({species: other}) => {
    const pair = speciesPair(species, other);
    if (!pair || pair.good) return [];
    return [pair.mild ? {kind: 'pair', level: 'note', title: `Passt bedingt zu ${other.name}`, text: pair.text}
      : {kind: 'pair', level: 'warn', title: `Besser nicht zusammen mit ${other.name}`, text: pair.text}];
  });
  const flush = isNematode(species) && needsFlush(env)
    ? [{kind: 'flush', level: 'warn', title: 'Erst spülen', text: 'Der Drain-EC ist zu hoch. Viel Wasser nach dem Einsatz schwemmt die Nematoden aus dem Topf.'}] : [];
  const traps = species.wasp && hangingTraps(env)
    ? [{kind: 'traps', level: 'warn', title: 'Klebetafeln abnehmen', text: `Gelb- und Blautafeln fangen auch Schlupfwespen. Nach dem Freilassen ${TRAP_FREE_DAYS} Tage abnehmen, danach nur wenige zur Kontrolle.`}] : [];
  return byLevel([...flush, ...(free ? hits.map(residueWarning) : [noGapWarning(hits)]), ...planned, ...pairs, ...traps]);
}

/* First day on which nothing has to be waited for. Empty if the chosen day is fine. */
const possibleFrom = warnings => warnings.map(({from}) => from || '').sort().at(-1) || '';

/* Short form for lists: when a release is possible again. */
function delayText(warnings) {
  const from = possibleFrom(warnings);
  return from ? `Erst ab ${fmtShort(from)}` : warnings.find(({kind}) => kind === 'residue')?.title || '';
}

/* ---------- Before a treatment ---------- */

function harmWarning(env, name, agent, method, date, ignoreId) {
  const hit = releasesAtWork(env, date, ignoreId).filter(({species, day}) => !insideLarvae(species, day, date))
    .map(release => ({...release, ...effectOn(agent, release.species, method), ...(isNematode(release.species) ? {until: addDays(release.day, NEMATODE_DAYS)} : {})})).filter(({harm}) => harm >= 2);
  if (!hit.length) return [];
  const worst = hit.find(({deadly}) => deadly) || hit.find(({assumed}) => assumed !== 'harm') || hit[0];
  const again = addDays(date, Math.max(...hit.map(({days}) => days))), until = hit.map(release => release.until).sort().at(-1);
  const advice = worst.deadly ? sentence(`Neu einsetzen ${worst.assumed ? 'besser' : 'geht'} erst ab ${fmtShort(again)}`)
    : !agent ? 'Auf dem Etikett nachsehen.'
    : worst.wet ? 'Nur befallene Stellen behandeln, trocken ist der Belag harmlos.'
    : worst.assumed === 'harm' ? 'Besser verzichten, solange sie arbeiten.' : 'Danach kontrollieren und bei Bedarf nachsetzen.';
  const names = hit.map(({species}) => species.name).join(' und ');
  const working = hit.every(({species}) => isNematode(species)) ? `${names} dringt noch bis etwa ${fmtShort(until)} in die Larven ein` : `${names} ${hit.length > 1 ? 'arbeiten' : 'arbeitet'} noch bis etwa ${fmtShort(until)}`;
  return [{kind: 'harm', ask: true, level: worst.deadly ? 'stop' : 'warn', from: worst.wet ? '' : until, title: 'Nützlinge im Einsatz',
    text: `${sentence(working)} ${harmText(agent, worst, name)} ${advice}`}];
}

/* A release that is due before the product has worn off. */
function plannedReleaseWarnings(env, name, agent, method, date, taskId) {
  return openTasks(env.id, 'pest').filter(task => task.id !== taskId && task.due && beneficial(task.beneficial)).flatMap(task => {
    const species = beneficial(task.beneficial), {days, assumed} = effectOn(agent, species, method);
    const due = laterDay(task.due, ymd()), from = addDays(date, days);
    return days > 1 && due >= date && due < from ? [{kind: 'release', ask: true, level: 'warn', title: 'Nützlinge sind geplant',
      text: sentence(`${species.name} steht für den ${fmtShort(due)} an. Nach ${name} ${assumed ? 'vorsichtshalber erst' : 'geht das erst'} ab ${fmtShort(from)}`)}] : [];
  });
}

/* Two products that do not get along, in both directions. Poured products do not reach the leaves. */
function mixWarnings(env, agent, method, date, {ignoreId, taskId}) {
  if (!agent) return [];
  return AGENT_PAIRS.flatMap(pair => {
    const other = isGroup(agent, pair.a) ? pair.b : isGroup(agent, pair.b) ? pair.a : '';
    const reaches = way => !pair.burns || way !== 'Gießen';
    if (!other || !reaches(method)) return [];
    const usesOf = ({name, ...product}, days, task) => {
      const used = agentOf({name, ...product});
      return used && used !== agent && isGroup(used, other) && reaches(product.method)
        ? days.map(day => ({id: name, name, task, day, start: addDays(day, 1 - pair.days), end: addDays(day, pair.days)})) : [];
    };
    const {day: free, hits, now} = findFreeDay([...treatments(env, date, ignoreId).flatMap(log => usesOf(log.pest, [logDay(log)])),
      ...plannedProducts(env, taskId).flatMap(({task, product}) => usesOf(product, dueDays(task, addDays(date, SEARCH_DAYS)), task))], date);
    return (free ? hits : now).map(({name, task, day, end}) => ({kind: 'mix', ask: true, level: pair.burns ? 'stop' : 'warn', from: free ? end : '',
      title: task ? `${name} ist ${dayText(day)} geplant` : free ? `Erst ab ${fmtShort(end)}` : `Zu wenig Abstand zu ${name}`,
      text: `${pair.text} ${task ? `${waitText(pair.days)} Abstand halten.` : pair.days > 1 ? `Nach ${usedText(name, day)} ${waitText(pair.days)} warten.` : `${name} steht für denselben Tag im Tagebuch.`}`}));
  });
}

/* Confirmed pests that all live in the substrate: sprays do not reach them, and only few poured products are proven there. */
function reachWarning(env, agent, method) {
  const sprayed = method === 'Sprühen';
  if (agent?.idle || agent?.mildew || !sprayed && !(agent && method === 'Gießen')) return [];
  const pests = openFindings(env).filter(({sure}) => sure).map(({pest}) => pest);
  if (!pests.length || pests.some(pest => !SOIL_PESTS[pest] || !sprayed && agent.drench?.includes(pest))) return [];
  const [spray, helps] = SOIL_PESTS[pests[0]], unproven = pests[0] === 'fungusGnats' && agent?.unproven || 'Dazu ist kein Versuch bekannt.';
  return [{kind: 'reach', level: 'warn', title: sprayed ? `Hilft kaum gegen ${pestNames(pests)}` : `Gegen ${pestNames(pests)} nicht belegt`,
    text: `${sprayed ? spray : unproven} ${helps}`.trim()}];
}

/* Taken up by the roots: the last weeks before the harvest stay free. */
function harvestWarning(env, agent, method, date) {
  const harvest = method === 'Gießen' && agent?.uptake && expectedHarvest(env);
  return harvest && addDays(date, agent.uptake) > harvest ? [{kind: 'harvest', level: 'warn', title: 'Zu kurz vor der Ernte',
    text: `Die Wurzeln nehmen das Mittel auf. Vorsichtshalber in den letzten ${waitText(agent.uptake)} vor der Ernte nicht mehr gießen.`}] : [];
}

/* Unknown products are told apart by their name. */
const modeOf = (product, agent) => agent ? agent.key : product.name.trim().toLowerCase();

/* Earlier days on which the same mode of action was used in a row, newest first. Only another product ends the row. */
function sameModeDays(env, product, agent, date, ignoreId) {
  const days = new Set(), since = addDays(date, -RESIST_DAYS);
  for (const log of currentTentLogs(env)) {
    if (!log.pest?.name || releasedSpecies(log) || log.id === ignoreId || logDay(log) >= date) continue;
    if (logDay(log) < since) break;
    const used = agentOf(log.pest);
    if (used?.idle) continue;
    if (modeOf(log.pest, used) !== modeOf(product, agent)) break;
    days.add(logDay(log));
  }
  return [...days];
}

/* A confirmed pest that did not get less although the same mode of action was used twice between two checks. */
function pestWithoutEffect(env, product, agent) {
  const rank = level => FINDING_LEVELS.findIndex(([key]) => key === level);
  const logs = currentTentLogs(env), since = addDays(ymd(), -TREATMENT_DAYS);
  return openFindings(env).find(({pest, sure, level, at}) => {
    const first = sure && level && logs.filter(log => logDay(log) >= since && log.finding?.result === 'sure' && log.finding.level && log.finding.pests?.includes(pest)).at(-1);
    if (!first || rank(level) < rank(first.finding.level)) return false;
    const used = logs.filter(log => log.pest?.name && !releasedSpecies(log) && log.date > first.date && log.date < at && modeOf(log.pest, agentOf(log.pest)) === modeOf(product, agent));
    return new Set(used.map(logDay)).size >= RESIST_LIMIT;
  })?.pest || '';
}

/* Missing effect can have many reasons, so checking comes before changing. */
function resistanceWarning(env, product, agent, date, {ignoreId, repeat}) {
  if (agent?.idle) return [];
  const stuck = pestWithoutEffect(env, product, agent);
  if (stuck) return [{kind: 'resist', level: 'warn', title: 'Noch keine Wirkung zu sehen',
    text: `Nach zwei Behandlungen mit ${product.name} sind es nicht weniger ${PEST_INFO[stuck].l}. Erst prüfen, ob der Schädling stimmt und das Mittel ihn überall trifft, auch auf den Blattunterseiten. Sonst die Wirkung wechseln.`}];
  if (agent?.resist === 'none') return [];
  const days = sameModeDays(env, product, agent, date, ignoreId);
  if (days.length >= RESIST_LIMIT) return [{kind: 'resist', level: 'warn', title: `Das ${days.length + 1}. Mal hintereinander`,
    text: `${sentence(`Zuletzt am ${days.slice(0, RESIST_LIMIT).reverse().map(fmtShort).join(' und ')}`)} Schädlinge ${agent && agent.resist !== 'unknown' ? 'können' : 'könnten'} unempfindlich werden. Erst kontrollieren, dann die Wirkung wechseln.`}];
  return repeat ? [{kind: 'rhythm', level: 'note', title: 'Besser nach Bedarf', text: 'Erst kontrollieren und nur bei einem Befund spritzen. Ein fester Rhythmus fördert Resistenzen und trifft auch Nützlinge.'}] : [];
}

/* Everything to know before a product is used in this tent on that day. No advice on how to use a product nobody should use. */
function sprayWarnings(env, product, date = ymd(), options = {}) {
  const name = product?.name?.trim();
  if (!name || env?.type !== 'env' || product.key || product.method === 'Nützlinge') return [];
  const agent = agentOf(product), {method} = product, {ignoreId, taskId} = options;
  if (agent?.traps) {
    const wasps = releasesAtWork(env, date, ignoreId).filter(({species}) => species.wasp);
    return wasps.length ? [{kind: 'traps', level: 'warn', title: 'Schlupfwespen im Einsatz', text: 'Gelb- und Blautafeln fangen sie weg. Nur wenige zur Kontrolle aufhängen.'}] : [];
  }
  const note = agent?.note ? [{kind: 'info', level: agent.risk ? 'stop' : 'note', title: agent.note[0], text: agent.note[1]}] : [];
  const conflicts = [...harmWarning(env, name, agent, method, date, ignoreId), ...mixWarnings(env, agent, method, date, options)];
  const reach = reachWarning(env, agent, method), releases = plannedReleaseWarnings(env, name, agent, method, date, taskId);
  if (agent?.risk) return byLevel([...note, ...conflicts, ...reach, ...releases]);
  const week = flowerWeekOn(env, date);
  return byLevel([
    ...conflicts,
    ...(method === 'Sprühen' && week >= NO_SPRAY_WEEK ? [{kind: 'flower', level: 'warn', title: 'Nicht in die Blüten sprühen', text: `Das ist Blütewoche ${week}. Besser befallene Blätter entfernen oder nur unten gezielt behandeln.`}] : []),
    ...harvestWarning(env, agent, method, date),
    ...reach,
    ...releases,
    ...resistanceWarning(env, product, agent, date, options),
    ...note,
    ...(agent ? [] : [{kind: 'unknown', level: 'note', title: 'Wirkstoff unbekannt', text: 'Darum nur allgemeine Hinweise. Beim Mittel unter Pflanzenschutz kannst du ihn auswählen.'}])
  ]);
}

/* ---------- Showing warnings ---------- */

const importantWarnings = warnings => warnings.filter(({level}) => level !== 'note');

function warningsHTML(warnings) {
  if (!warnings.length) return '';
  return `<div class="pest-note" data-level="${warnings[0].level}" role="status">${picsartIcon('defense', '🐞')}<div data-user-text>${warnings.map(({kind, level, title, text}) =>
    `<div data-warning="${kind}" data-level="${level}"><b>${esc(title)}</b><p>${esc(text)}</p></div>`).join('')}</div></div>`;
}

/* One tap books an entry, so important warnings ask first. */
const confirmWarnings = async warnings => await dialog(`<div data-warnings data-user-text>${warnings.map(({title, text}) => `<p><b>${esc(title)}</b><br>${esc(text)}</p>`).join('')}</div>
  <button class="btn primary" data-k="ok">Trotzdem eintragen</button><button class="btn" data-k="no">Abbrechen</button>`) === 'ok';

/* A reminder is checked for the day it is due, overdue ones for today. */
function taskWarnings(task) {
  const env = get(task.envId);
  if (task.done || task.act !== 'pest' || env?.type !== 'env') return [];
  const date = laterDay(task.due || '', ymd()), species = beneficial(task.beneficial);
  return species ? releaseWarnings(env, species, date, {taskId: task.id}) : sprayWarnings(env, plannedTreatment(task), date, {taskId: task.id, repeat: task.repeat});
}

/* Short text behind a reminder, so that the problem is seen before the work is done. */
function taskWarningHTML(task) {
  const [first] = importantWarnings(taskWarnings(task));
  return first ? ` · <span class="task-warning" data-task-warning data-user-text>! ${esc(first.title)}</span>` : '';
}

/* Reminders in the tent that do not fit. One row each, a tap opens the reminder. */
function plannedWarningsHTML(env) {
  return openTasks(env.id, 'pest').filter(task => task.due).sort((a, b) => a.due.localeCompare(b.due)).map(task => {
    const [first] = importantWarnings(taskWarnings(task));
    return first ? `<button class="pest-row pest-alert" data-planned-warning="${first.kind}" data-level="${first.level}" data-user-text onclick="editTask(get(${esc(JSON.stringify(task.id))}))"><span class="grow1"><b>${esc(beneficial(task.beneficial)?.name || plannedAgent(task))} ${dayText(laterDay(task.due, ymd()))} geplant</b><span class="small">${esc(sentence(first.title))} ${esc(first.text)} <u class="nowrap">Ändern</u></span></span></button>` : '';
  }).join('');
}

/* Warnings in the reminder form. The first possible day only fills the date field, saving is up to the user. */
function drawTaskWarnings(sheet, task) {
  const control = name => $(`[name=${name}]`, sheet), pestId = control('pestp').value, box = $('[data-task-compat]', sheet);
  const warnings = taskWarnings({id: task?.id, done: task?.done, act: 'pest', envId: control('env').value, pestId, beneficial: pestId ? null : task?.beneficial,
    due: control('due').value, repeat: Number(control('rep').value)});
  const from = possibleFrom(warnings);
  box.innerHTML = warningsHTML(warnings) + (from ? `<button type="button" class="btn block" data-color="reminder" data-move-due>${picsartIcon('reminder', '🔔')} Auf den ${fmtShort(from)} verschieben</button>` : '');
  const move = $('[data-move-due]', box);
  if (move) move.onclick = () => {
    control('due').value = from;
    drawTaskWarnings(sheet, task);
  };
}

/* A reminder for the first day without a conflict, saved only from the form. */
function planRelease(envId, {key, against = '', due, taskId}) {
  const species = beneficial(key);
  return formSheet('Einsatz vormerken', [{n: 'due', l: `${species.name} einsetzen am`, t: 'date', d: due}], null, async values => {
    if (!get(envId)) { toast('Dieses Zelt wurde inzwischen gelöscht'); return false; }
    if (!values.due) { toast('Bitte ein Datum wählen'); return false; }
    const known = [get(taskId), releaseTask(envId, key)].find(task => task && !task.done);
    await putFormItems([{...(known || {id: uid(), type: 'task', done: false, repeat: 0, created: new Date().toISOString()}),
      title: species.name + ' einsetzen', envId, act: 'pest', beneficial: key, against, due: values.due}]);
    render();
    toast('Einsatz vorgemerkt');
  });
}

/* ---------- Ingredient of a product (form in the product list) ---------- */

const agentMissing = product => product.method !== 'Nützlinge' && !agentOf(product);

const agentFieldHTML = product => `<div data-agent-field><div class="lbl">Wirkstoff</div><select name="agent" aria-label="Wirkstoff"><option value=""></option>${[...AGENTS].sort((a, b) => a.l.localeCompare(b.l, 'de')).map(({key, l}) =>
  `<option value="${key}" ${product?.agent === key ? 'selected' : ''}>${l}</option>`).join('')}<option value="other" ${product?.agent === 'other' ? 'selected' : ''}>Nicht in der Liste</option></select><p class="muted small" data-agent-info></p></div>`;

/* Returns the function that redraws the field after the method has changed. Beneficials have no ingredient. */
function bindAgentField(sheet, method) {
  const name = $('[name=name]', sheet), select = $('[name=agent]', sheet);
  const draw = () => {
    const found = AGENTS.find(agent => agent.match.test(name.value)), agent = select.value ? AGENTS.find(({key}) => key === select.value) : found;
    $('[data-agent-field]', sheet).hidden = method() === 'Nützlinge';
    select.options[0].textContent = found ? `Am Namen erkannt: ${found.l}` : 'Am Namen nicht erkannt';
    $('[data-agent-info]', sheet).textContent = !agent ? 'Ohne Wirkstoff kann die App nur allgemein warnen.'
      : agent.traps ? 'Fangen auch Schlupfwespen.' : `Wirkung: ${agent.group}. Resistenzen ${RESIST_TEXT[agent.resist]}.`;
  };
  name.addEventListener('input', draw);
  select.addEventListener('change', draw);
  draw();
  return draw;
}

/* ---------- Page: what fits together ---------- */

const SIGNS = {ok: '✓', note: '✓', warn: '!', stop: '✕'};
const signHTML = level => `<span class="compat-sign" data-level="${level}" aria-hidden="true">${SIGNS[level]}</span>`;

const compatTents = () => envs().filter(env => env.kind !== 'dry' && !isDomeEnv(env));

function tentStateHTML(env) {
  const since = addDays(ymd(), -TREATMENT_DAYS), seen = new Set();
  const used = treatments(env, ymd()).filter(log => logDay(log) >= since && !seen.has(log.pest.name) && seen.add(log.pest.name));
  const planned = openTasks(env.id, 'pest').filter(task => task.due && !importantWarnings(taskWarnings(task)).length), problems = plannedWarningsHTML(env);
  const row = (label, entries, none) => `<div><dt>${label}</dt><dd data-user-text>${entries.map(esc).join(', ') || none}</dd></div>`;
  return `<dl class="compat-state">${row('Zuletzt', used.map(log => `${log.pest.name} (${fmtShort(log.date)})`), 'Nichts in den letzten 6 Wochen')}
    ${row('Im Einsatz', releasesAtWork(env, ymd()).map(({species, until}) => `${species.name} (bis etwa ${fmtShort(until)})`), 'Keine Nützlinge')}
    ${planned.length || !problems ? row('Geplant', planned.map(task => `${beneficial(task.beneficial)?.name || plannedAgent(task) || task.title} (${fmtShort(task.due)})`), 'Nichts') : ''}</dl>${problems}`;
}

function productRowsHTML(env) {
  const products = pestProducts().filter(product => product.method !== 'Nützlinge');
  if (!products.length) return '<p class="small muted">Noch keine Mittel angelegt.</p>';
  return products.map(product => {
    const all = sprayWarnings(env, product), warnings = importantWarnings(all), level = warnings[0]?.level || 'ok';
    const lines = [...(warnings.length ? [] : [agentOf(product) ? 'Heute kein Konflikt' : 'Heute kein Konflikt bekannt']), ...all.map(({title, text}) => `<b>${esc(sentence(title))}</b> ${esc(text)}`)];
    return `<div class="compat-row" data-product="${esc(product.id)}" data-level="${level}">${signHTML(level)}<div class="grow1" data-user-text><b>${esc(product.name)}</b><span class="small">${lines.map(line => `<span>${line}</span>`).join('')}</span></div></div>`;
  }).join('');
}

/* Species with the same answer share one row: at work, possible today, possible later, not suitable. */
function speciesRowsHTML(env) {
  const conditions = tentConditions(env), rows = new Map(), working = new Set(releasesAtWork(env, ymd()).map(({species}) => species.key));
  const add = (level, title, species, reasons = []) => {
    const id = [title, ...reasons].join('|'), row = rows.get(id) || {level, title, names: [], reasons};
    row.names.push(species.name);
    rows.set(id, row);
  };
  for (const species of BENEFICIALS) {
    const {late, blocks} = speciesFit(species, conditions, ''), warnings = importantWarnings(releaseWarnings(env, species)), from = possibleFrom(warnings);
    const [first, ...others] = warnings.sort((a, b) => (b.from === from) - (a.from === from));
    if (working.has(species.key)) add('ok', 'Schon im Einsatz', species);
    else if (late) add('stop', 'Zu kurz vor der Ernte', species);
    else if (blocks.length) add('stop', blocks.join(', '), species);
    else if (first) add('warn', first.title, species, [first.text, ...others.map(({title, text}) => `${sentence(title)} ${text}`)]);
    else add('ok', 'Heute kein Konflikt', species);
  }
  const order = ['ok', 'warn', 'stop'];
  return [...rows].sort(([, a], [, b]) => order.indexOf(a.level) - order.indexOf(b.level)).map(([id, {level, title, names, reasons}]) =>
    `<div class="compat-row" data-species-group="${esc(id)}" data-level="${level}">${signHTML(level)}<div class="grow1" data-user-text><b>${esc(title)}</b><span class="small"><i>${names.join(', ')}</i>${reasons.map(reason => `<span>${esc(reason)}</span>`).join('')}</span></div></div>`).join('');
}

/* Two things compared without a tent. The choice is kept while the app stays open. */
const compared = {first: '', second: ''};

function compareItem(value) {
  const [kind, ...rest] = value.split(':'), id = rest.join(':');
  if (kind === 'species') return {species: beneficial(id), name: beneficial(id)?.name};
  if (kind === 'agent') return {agent: AGENTS.find(agent => agent.key === id), name: AGENTS.find(agent => agent.key === id)?.l};
  const product = get(id);
  return {agent: agentOf(product), name: product?.name, method: product?.method};
}

function compareOptions(selected) {
  const products = pestProducts().filter(product => product.method !== 'Nützlinge'), known = new Set(products.map(product => agentOf(product)?.key));
  const group = (label, entries) => entries.length ? `<optgroup label="${label}">${entries.map(([value, name]) => `<option value="${esc(value)}" ${value === selected ? 'selected' : ''}>${esc(name)}</option>`).join('')}</optgroup>` : '';
  return group('Deine Mittel', products.map(product => ['product:' + product.id, product.name]))
    + group('Weitere Mittel', AGENTS.filter(agent => !known.has(agent.key)).map(agent => ['agent:' + agent.key, agent.l]))
    + group('Nützlinge', BENEFICIALS.map(species => ['species:' + species.key, `${species.name} (${species.kind})`]));
}

function compareSpecies(first, second) {
  if (first === second) return ['ok', 'Dieselbe Art', `Nach ${waitText(first.repeat)} erneuern.`];
  const pair = speciesPair(first, second);
  return !pair ? ['ok', 'Kein Konflikt bekannt', 'Die Quellen nennen kein Problem. Gezielt geprüft ist diese Kombination damit nicht.']
    : pair.good ? ['ok', 'Ergänzt sich gut', pair.text] : pair.mild ? ['ok', 'Passt bedingt zusammen', pair.text] : ['warn', 'Besser nicht zusammen', pair.text];
}

/* A product nobody should use needs no further comparison. */
function compareRisk(...items) {
  const agent = items.find(({agent}) => agent?.risk)?.agent;
  return agent && ['stop', agent.note[0], agent.note[1]];
}

function compareAgents(first, second) {
  if (!first.agent || !second.agent) return ['warn', 'Wirkstoff unbekannt', `Zu ${(first.agent ? second : first).name} fehlen Angaben. Wähle den Wirkstoff am Mittel aus oder sieh auf dem Etikett nach.`];
  if (first.agent === second.agent) return first.agent.resist !== 'none'
    ? ['warn', 'Dieselbe Wirkung', 'Höchstens zweimal hintereinander, danach wechseln. Sonst können Schädlinge unempfindlich werden.']
    : ['ok', 'Dieselbe Wirkung', 'Resistenzen sind hier kaum zu erwarten.'];
  const pair = AGENT_PAIRS.find(({a, b}) => isGroup(first.agent, a) && isGroup(second.agent, b) || isGroup(first.agent, b) && isGroup(second.agent, a));
  if (!pair) return ['ok', 'Kein Konflikt bekannt', 'Trotzdem nicht mischen, sondern an verschiedenen Tagen ausbringen.'];
  const poured = [first, second].filter(({method}) => method === 'Gießen').map(({name}) => `${name} ist bei dir zum Gießen angelegt. So kommt es nicht auf die Blätter und der Abstand entfällt.`);
  return pair.burns ? ['stop', `${waitText(pair.days)} Abstand`, pair.text, 'Das gilt in beide Richtungen, egal welches Mittel zuerst kommt.', ...poured] : ['warn', 'Nicht am selben Tag', pair.text];
}

function compareRelease({agent, name, method}, species) {
  if (!agent) return ['warn', 'Wirkstoff unbekannt', `Wähle ihn am Mittel ${name} aus oder sieh auf dem Etikett nach.`];
  if (agent.traps) return species.wasp ? ['warn', 'Tafeln fangen Schlupfwespen', `Nach dem Freilassen ${TRAP_FREE_DAYS} Tage abnehmen, danach nur wenige zur Kontrolle.`] : ['ok', 'Passt zusammen', 'Die Tafeln stören diese Art nicht.'];
  const {harm, days, assumed, wet, deadly} = effectOn(agent, species, species.soil ? method : null);
  const after = days <= 1 ? 'Nach dem Mittel warten, bis alles trocken ist.' : assumed ? `Nach dem Mittel vorsichtshalber ${waitText(days)} warten. Belegt ist der Abstand nicht.` : `Nach dem Mittel ${waitText(days)} warten.`;
  const working = isNematode(species) ? `Nach dem Einsatz ${waitText(NEMATODE_DAYS)} warten, dann sind die Nematoden in den Larven.`
    : `Nach dem Einsatz arbeiten die Tiere etwa ${waitText(species.repeat)}. So lange besser nicht behandeln.`;
  const poured = method === 'Gießen' && !species.soil && !agent.vapour ? ['Gegossen erreicht das Mittel die Tiere auf den Blättern kaum. Die Abstände gelten fürs Sprühen.'] : [];
  const note = agent.note ? [agent.note.join('. ')] : [];
  if (assumed === 'harm') return ['warn', 'Nicht sicher belegt', 'Ob es dieser Art schadet, ist nicht verlässlich untersucht.', after, working, ...poured, ...note];
  if (harm < 2) return ['ok', 'Passt zusammen', days ? after : 'Kein Abstand nötig.'];
  if (wet) return ['warn', 'Nur gezielt behandeln', 'Es schadet Tieren, die nass werden. Trocken ist der Belag harmlos.', after];
  return deadly ? ['stop', 'Tötet die meisten Tiere', after, working, ...poured, ...note] : ['warn', 'Kostet einen Teil der Tiere', after, 'Nach einer Behandlung kontrollieren und bei Bedarf nachsetzen.', ...poured];
}

function compareHTML() {
  const first = compareItem(compared.first), second = compareItem(compared.second);
  const [level, title, ...lines] = compareRisk(first, second) || (first.species && second.species ? compareSpecies(first.species, second.species)
    : first.species ? compareRelease(second, first.species) : second.species ? compareRelease(first, second.species) : compareAgents(first, second));
  return `<div class="compat-row" data-level="${level}">${signHTML(level)}<div class="grow1" data-user-text><b>${title}</b><span class="small">${lines.map(line => `<span>${esc(line)}</span>`).join('')}</span></div></div>`;
}

function setCompared(select) {
  compared[select.name] = select.value;
  $('[data-compare-result]').innerHTML = compareHTML();
}

function compareCard() {
  const values = [...pestProducts().filter(product => product.method !== 'Nützlinge').map(product => 'product:' + product.id), ...AGENTS.map(agent => 'agent:' + agent.key), ...BENEFICIALS.map(species => 'species:' + species.key)];
  if (!values.includes(compared.first)) compared.first = values.find(value => !compareItem(value).agent?.traps);
  if (!values.includes(compared.second)) compared.second = 'species:californicus';
  const select = (name, label) => `<label class="field"><span>${label}</span><select name="${name}" onchange="setCompared(this)">${compareOptions(compared[name])}</select></label>`;
  return `<div class="card" data-compare>${select('first', 'Das eine')}${select('second', 'Das andere')}<div data-compare-result aria-live="polite">${compareHTML()}</div></div>`;
}

/* Species with the same distance are named together, the largest group becomes "all others". */
function distanceText(agent) {
  if (agent.traps) return `Fangen auch Schlupfwespen. Nach dem Freilassen ${TRAP_FREE_DAYS} Tage abnehmen.`;
  const groups = new Map();
  for (const species of BENEFICIALS) {
    const {days, assumed} = effectOn(agent, species), wait = days <= 1 ? (days ? 'nach dem Trocknen' : 'kein Abstand nötig') : (assumed ? 'vorsichtshalber ' : '') + waitText(days);
    groups.set(wait, {days, names: [...(groups.get(wait)?.names || []), species.name]});
  }
  const [[common], ...rest] = [...groups].sort(([, a], [, b]) => b.names.length - a.names.length);
  const parts = rest.sort(([, a], [, b]) => b.days - a.days).map(([wait, {names}]) => `${names.join(', ')}: ${wait}`);
  const poured = Object.entries(agent.poured || {}).map(([key, [, days]]) => `Gegossen bei ${beneficial(key).name}: ${waitText(days)}`);
  return `${[...parts, `${parts.length ? 'Alle anderen' : 'Alle Arten'}: ${common}`, ...poured].join('. ')}.`;
}

const factLines = entries => entries.map(([title, text]) => `<p class="small"><b>${title}:</b> ${text}</p>`).join('');

const COMPAT_SOURCES = [
  ['https://www.isip.de/resource/blob/456492/42d912cb30478b420005c534ff17be9c/informationen-zum-nuetzlingseinsatz-data.pdf', 'Landwirtschaftskammer NRW', 'Nebenwirkungen und Wartezeiten'],
  ['https://www.lksh.de/fileadmin/PDFs/Landwirtschaft/Pflanzenschutz/Pflanzenschutzmittel_Zulassungslisten_Gartenbau/Zierpflanzen/Zugelassene_Pflanzenschutzmittel_im_Zierpflanzenbau.pdf', 'Landwirtschaftskammer Schleswig-Holstein', 'Wirkung auf Nützlinge'],
  ['https://www.e-nema.de/assets/Uploads/CompatList/compat-updated.pdf', 'e-nema', 'Mittel und Nematoden'],
  ['https://bookstore.ksre.ksu.edu/pubs/steinernema-feltiae-biological-control-agent-of-fungus-gnat-larvae_MF3649.pdf', 'Kansas State University', 'Nematoden einsetzen'],
  ['https://webdoc.agsci.colostate.edu/hempinsects/PDFs/Fungus%20Gnats%20extra%20info.pdf', 'Colorado State University', 'Trauermücken an Hanf'],
  ['https://ask.ifas.ufl.edu/publication/IN1216/pdf', 'University of Florida', 'Neemöl und Raubmilben'],
  ['https://ipm.ucanr.edu/PMG/PESTNOTES/pn7405.html', 'University of California', 'Schwefel und Öl'],
  ['https://ipm.ucanr.edu/agriculture/floriculture-and-ornamental-nurseries/managing-pesticide-resistance/', 'University of California', 'Resistenz'],
  ['https://greenhouse.cornell.edu/pests-diseases/suggestions-for-managing-insecticide-resistance-in-the-greenhouse', 'Cornell University', 'Resistenz im Gewächshaus'],
  ['https://cals.cornell.edu/integrated-pest-management/outreach-education/fact-sheets/amblyseius-swirskii-predatory-mite', 'Cornell University', 'Raubmilben untereinander'],
  ['https://extension.umd.edu/sites/extension.umd.edu/files/2026-02/Greenhouse%20BioControl%20Website%20Article%20Version.pdf', 'University of Maryland', 'Raubmilben kombinieren'],
  ['https://irac-online.org/documents/moa-classification/', 'IRAC', 'Wirkstoffgruppen'],
  ['https://aeru.herts.ac.uk/aeru/bpdb/Reports/485.htm', 'University of Hertfordshire', 'Abbau und Zulassung von Nikotin'],
  ['https://stacks.cdc.gov/view/cdc/171093/cdc_171093_DS1.pdf', 'NIOSH', 'Nikotin auf Flächen']
];

/* What fits into this tent today. Without plants only cleaning matters. */
function tentTodayHTML(env) {
  if (!growingPlants(env.id).length) return `<div class="card" data-compat-state>${tentStateHTML(env)}
    <p class="small" data-compat-empty><b>Hier stehen gerade keine Pflanzen.</b> Vor dem nächsten Durchgang:</p>${tipsHTML(preventionTips(env, 'empty'))}</div>`;
  return `<div class="card" data-compat-state>${tentStateHTML(env)}</div>
    <div class="h2">Deine Mittel heute</div><div class="card">${productRowsHTML(env)}</div>
    <div class="h2">Nützlinge heute</div><div class="card">${speciesRowsHTML(env)}</div>`;
}

function vCompat() {
  const tents = compatTents(), env = tents.find(({id}) => id === R.id) || tents.find(({id}) => growingPlants(id).length) || tents[0];
  const details = (title, body) => `<details><summary>${title}</summary>${body}</details>`;
  return head('Kombinationen prüfen') + `<div class="wrap pest-page compat-page">
    ${tents.length > 1 ? `<div class="chips" role="group" aria-label="Zelt">${tents.map(tent => `<button class="chip ${tent === env ? 'on' : ''}" aria-pressed="${tent === env}" data-env="${esc(tent.id)}" data-user-text onclick="R.id=${esc(JSON.stringify(tent.id))};render()">${esc(tent.name)}</button>`).join('')}</div>` : ''}
    ${env ? tentTodayHTML(env) : ''}
    <div class="h2">Zwei Dinge vergleichen</div>${compareCard()}
    <div class="h2">Vorbeugen</div><div class="card">${tipsHTML(COMBINE_TIPS)}${env && growingPlants(env.id).length ? details(`Jetzt im Zelt: ${PREVENTION[preventionStage(env)].l}`, tipsHTML(preventionTips(env, preventionStage(env)))) : ''}
      <button class="btn block" onclick="go({v:'beneficials'})">Schädlinge und Nützlinge nachschlagen</button></div>
    <div class="h2">Zum Nachlesen</div><div class="card">
      ${details('Resistenz vermeiden', tipsHTML(RESISTANCE_TIPS) + factLines(AGENTS.filter(agent => !agent.idle).map(agent => [agent.l, `${agent.group === agent.l ? '' : agent.group + ', '}Resistenzen ${RESIST_TEXT[agent.resist]}`])))}
      ${details('Abstand zwischen Mittel und Nützling', factLines(AGENTS.map(agent => [agent.l, distanceText(agent)])))}
      ${details('Mittel untereinander', factLines(AGENT_PAIRS.map(({a, b, days, text}) => [`${agentGroupName(a)} und ${agentGroupName(b)}`, `${text} ${days > 1 ? `${waitText(days)} Abstand.` : 'Nicht am selben Tag.'}`])))}
      ${details('Nützlinge untereinander', factLines(SPECIES_PAIRS.map(({a, b, good, mild, text}) => [`${good || mild ? '✓' : '!'} ${beneficial(a).name} und ${beneficial(b).name}`, text])))}
      ${details('Quellen', `<ul class="know-list">${COMPAT_SOURCES.map(([url, name, topic]) => `<li>${knowledgeLink(url, name)}: ${topic}</li>`).join('')}</ul>`)}</div>
    <p class="muted small">Die Abstände gelten fürs Sprühen und stammen meist aus dem Gemüse- und Zierpflanzenbau. Das Etikett geht vor. Stand 24.12.2026.</p></div>`;
}

const agentGroupName = name => ({oily: 'Öl oder Neem', living: 'Bacillus-Mittel'})[name] || AGENTS.find(agent => agent.key === name).l;
