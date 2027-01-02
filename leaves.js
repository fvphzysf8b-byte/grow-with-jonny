/* Leaf check: signs on the leaves plus the measurements in the diary lead to likely causes, the next step and a second look.
   The app only ranks causes. Which one is saved is up to the user, nothing is written before that.
   Signs and pictures: LEAF_SIGNS in coco.js. Sources, weights and own assumptions: docs/mangelerkennung.md */

/* An open finding fades after this time, like the ones for pests. */
const LEAF_DAYS = 21;
/* New leaves show after about a week whether a change helped. */
const LEAF_LOOK_DAYS = 7;
/* Drain pH outside this range blocks single nutrients. */
const LEAF_PH = [5.5, 6.5];
/* Degrees above the target of the phase that count as heat. */
const LEAF_HOT = 2;
/* From this week of flowering on lower leaves turn yellow by themselves, from LEAF_RIPE on nothing is raised any more. */
const LEAF_FADING = 6;
const LEAF_RIPE = 7;
/* The lamps got this much stronger. */
const LEAF_BRIGHTER = 1.1;
/* Weaker matches only distract. */
const LEAF_LEAST = 2;
/* A cause leads clearly with this score and this distance to the next one. */
const LEAF_CLEAR = 5;
const LEAF_LEAD = 2;

/* The last two do not come from feeding, but look similar at first sight. */
const LEAF_TILES = [...LEAF_SIGNS,
  {key: 'dots', picture: 'pests/thrips', title: 'Feine helle Punkte', tile: 'Helle Punkte'},
  {key: 'powder', picture: 'pests/mildew', title: 'Weißer, mehliger Belag', tile: 'Weißer Belag'},
];
const leafSign = key => LEAF_TILES.find(sign => sign.key === key);
const LEAF_WHERE = [['low', 'Unten'], ['top', 'Oben'], ['all', 'Überall']];
/* Questions that only show up when the answer matters for the chosen signs. */
const LEAF_ASKS = {
  pot: {l: 'Wie schwer ist der Topf?', signs: ['droop', 'curl', 'claw', 'edges'], options: [['light', 'Leicht'], ['normal', 'Mittel'], ['heavy', 'Schwer']]},
  under: {l: 'Blattunterseite mit der Lupe', signs: ['dots', 'spots', 'twisted', 'bronze'], options: [['clean', 'Sauber'], ['seen', 'Tiere oder Kot']]},
};
const LEAF_PESTS = ['spiderMites', 'thrips', 'aphids', 'whitefly', 'broadMites'];

/* Peters brings no calcium. Other products may contain it, so nothing is claimed about them. */
const PETERS = /peters|grow[\s-]?mix|(bloom|blossom)[\s-]?booster|plant[\s-]?starter/i;
const CALCIUM = /\bcore\b|calc|kalk|cal-?mag/i;
const EPSOM = /bittersalz|epsom|magnesium|cal-?mag/i;

/* ---------- What the diary knows ---------- */

function leafFacts(env) {
  const logs = recentLogs(env), repotted = logs.find(log => (log.acts || []).includes('transplant'));
  const feeds = logs.filter(isFeed), meals = feeds.filter(log => !isFlush(log)), since = feeds.filter(log => !repotted || log.date >= repotted.date);
  const drain = drainState(env, logs), over = drain?.ec != null && drain.base != null ? drain.ec - drain.base : null;
  const recipes = meals.filter(log => log.nutrients?.length).slice(0, 3).map(log => log.nutrients.map(item => item.name || ''));
  const lacks = pattern => recipes.length > 0 && recipes.every(names => names.some(name => PETERS.test(name)) && !names.some(name => pattern.test(name)));
  const stage = envStage(env)?.raw, last = meals.find(log => feedEc(log) != null), gap = stage?.ec && last ? middle(stage.ec) - feedEc(last) : 0;
  const phase = envPhase(env), target = TARGET[phase], weekAgo = addDays(ymd(), -CLIMATE_AVERAGE_DAYS), today = nowLocal();
  const temps = logsOfEnv(env.id).filter(log => log.envId === env.id && !isCheckPoint(log) && log.env?.temp != null && log.date.slice(0, 10) > weekAgo && log.date <= today && climateLightState(log) !== 'off').map(log => log.env.temp);
  const hottest = temps.length ? Math.max(...temps) : null;
  const brighter = lightingEvents(env).find(log => {
    const before = lampTotal(log.lighting.before || []), after = lampTotal(log.lighting.after || []);
    return log.date <= today && log.date.slice(0, 10) >= addDays(ymd(), -DRAIN_DAYS) && before > 0 && after >= before * LEAF_BRIGHTER;
  });
  return {
    env, phase, week: tentConditions(env).flowerWeek, plan: planOf(env), drain, over,
    /* After a flush the reading can still be raised. */
    salt: over == null ? null : drain.state === 'flush' ? 'flush' : over >= DRAIN_RAISED ? 'raised' : 'fine',
    drainPh: since.find(log => log.water?.rph != null), feedPh: meals.find(log => log.water?.ph != null),
    meals: recipes.length, noCalcium: lacks(CALCIUM), noEpsom: lacks(EPSOM),
    weak: gap > EC_JUMP ? {last: feedEc(last), plan: middle(stage.ec)} : null,
    hot: hottest != null && target && hottest >= target.t[1] + LEAF_HOT ? hottest : null, warm: hottest,
    brighter, dark: lightAt(env, today) === 'off',
    pests: openFindings(env).filter(({pest}) => LEAF_PESTS.includes(pest)).map(({pest}) => pest),
    /* Causes whose steps did not help so far. */
    stuck: openLeafFindings(env).filter(finding => leafStuck(finding)).flatMap(finding => finding.causes),
  };
}

const phOf = log => log?.water?.rph;
const lowPh = facts => phOf(facts.drainPh) < LEAF_PH[0];
const highPh = facts => phOf(facts.drainPh) > LEAF_PH[1];
const phText = facts => `Drain-pH ${fmtN(phOf(facts.drainPh), 1)} am ${fmtShort(facts.drainPh.date)}`;
const saltText = ({drain, over}) => `Drain-EC ${ecText(drain.ec)} am ${fmtShort(drain.log.date)}, ${over > 0 ? `${fmtN(over, 0)} über der Gabe` : 'nicht über der Gabe'}`;
const lastMeals = count => count === 1 ? 'In der letzten Gabe' : `In den letzten ${count} Gaben`;
const inPlan = (plan, pattern) => (plan?.products || []).find(name => pattern.test(name));

/* ---------- Causes ---------- */

/* Mixing stronger only helps while the pots hold no surplus salt and the harvest is not close. */
function strongerSteps(facts) {
  if (facts.salt === 'flush' || facts.salt === 'raised') return ['Nicht stärker mischen, solange der Drain-EC zu hoch ist.', 'Zuerst das Salz im Topf senken, danach neu beurteilen.'];
  if (facts.week >= LEAF_RIPE) return ['So kurz vor der Ernte nichts mehr ändern.'];
  if (!facts.salt) return ['Zuerst den Drain-EC messen.', `Liegt er höchstens ${fmtN(DRAIN_RAISED, 0)} über der Gabe, die Stärke am Zelt um 5 bis 10 % erhöhen.`];
  return ['Die Stärke am Zelt um 5 bis 10 % erhöhen.', 'Nichts einzeln nachkippen, auch kein PK.'];
}

const againstSalt = facts => facts.salt === 'flush' && [-3, `${saltText(facts)}: Dünger ist genug da`];
const weakFeed = facts => facts.weak && [2, `Zuletzt EC ${fmtN(facts.weak.last, 0)}, der Plan sieht bei 100 % etwa ${fmtN(facts.weak.plan, 0)} vor`];

/* signs: 3 = typical, 1 = possible. where: where it starts. clues: [points, text] from diary and questions, minus speaks against it.
   problem: the name under which it is saved, without one there is nothing to save. todo: first steps. */
const LEAF_CAUSES = {
  salt: {
    l: 'Zu viel Salz im Topf', problem: 'Überdüngung', signs: {edges: 3, tips: 3, claw: 1, droop: 1}, where: {low: 1, all: 1, top: -1},
    clues: (facts, {pot}) => [
      facts.salt === 'flush' && [4, saltText(facts)], facts.salt === 'raised' && [2, saltText(facts)], facts.salt === 'fine' && [-2, `${saltText(facts)}, das passt`],
      pot === 'light' && [1, 'Im leichten Topf wird das Salz stärker'],
    ],
    todo: ({salt}) => ({
      flush: ['Beim nächsten Mal spülen statt düngen.', 'Danach bei jeder Gabe 15 bis 20 % ablaufen lassen.'],
      raised: ['Beim nächsten Düngen 15 bis 20 % ablaufen lassen.', '10 % schwächer mischen.'],
      fine: ['Nicht stärker mischen und beobachten.', 'Werden es mehr braune Stellen, 10 % schwächer mischen.'],
    })[salt] || ['Beim nächsten Düngen den Drain-EC messen.', 'Bis dahin nicht stärker mischen.'],
  },
  potassium: {
    l: 'Kalium fehlt', problem: 'Kaliummangel', signs: {edges: 2, spots: 1, bronze: 1, curl: 1}, where: {low: 1},
    clues: facts => [againstSalt(facts), facts.salt === 'fine' && [2, `${saltText(facts)}: kein Salzstau`], weakFeed(facts)],
    todo: strongerSteps,
  },
  magnesium: {
    l: 'Magnesium fehlt', problem: 'Magnesiummangel', signs: {between: 3, edges: 1, spots: 1}, where: {low: 1, top: -1},
    clues: facts => [
      facts.noEpsom && [2, `${lastMeals(facts.meals)} steht kein Bittersalz`], lowPh(facts) && [1, `${phText(facts)}, das bremst Magnesium`],
      facts.salt === 'flush' && [1, `${saltText(facts)}: zu viel Kalium verdrängt Magnesium`],
    ],
    todo: ({noEpsom, plan}) => [noEpsom ? `Bittersalz in jede Gabe, ${inPlan(plan, EPSOM) ? 'Menge laut Düngeplan' : 'Menge laut Packung'}.` : 'Bittersalz wie im Plan geben, nicht zusätzlich dosieren.', 'pH der Gabe auf 5,8 bis 6,0 einstellen.'],
  },
  calcium: {
    l: 'Calcium fehlt', problem: 'Calciummangel', signs: {spots: 3, twisted: 2, curl: 1}, where: {}, flower: {low: 1}, growth: {top: 1, low: -1},
    clues: (facts, {under}) => [
      facts.noCalcium && [2, `${lastMeals(facts.meals)} steht kein Dünger mit Calcium, Peters enthält keins`], lowPh(facts) && [1, `${phText(facts)}, das bremst Calcium`],
      under === 'clean' && [1, 'Unterseite sauber, also eher keine Schädlinge'],
    ],
    todo: ({noCalcium, plan}) => [noCalcium ? `${inPlan(plan, CALCIUM) ? esc(inPlan(plan, CALCIUM)) : 'Core oder Kalksalpeter'} in jede Gabe, immer in einem eigenen Becher lösen.` : 'Core oder Kalksalpeter nie weglassen.', 'Regelmäßig gießen. Calcium kommt nur mit dem Wasser in die Blätter.', 'Alte Flecken bleiben. Wichtig ist, dass keine neuen kommen.'],
  },
  iron: {
    l: 'Eisen oder Mangan kommt nicht an', problem: 'Eisenmangel', signs: {young: 3, between: 1}, where: {top: 2, low: -2},
    clues: (facts, {pot}) => [
      highPh(facts) && [3, `${phText(facts)}, über 6,5 ist Eisen blockiert`], facts.drainPh && !highPh(facts) && [-1, `${phText(facts)}, daran liegt es eher nicht`],
      pot === 'heavy' && [1, 'Im nassen Topf nehmen Wurzeln schlecht Eisen auf'],
    ],
    todo: () => ['pH der Gabe auf 5,8 einstellen.', 'Den Topf leichter werden lassen, bevor du wieder gießt.', 'Wer Core durch Kalksalpeter ersetzt, braucht Eisenchelat dazu.'],
  },
  nitrogen: {
    l: 'Stickstoff fehlt', problem: 'Stickstoffmangel', signs: {even: 3}, where: {low: 2, top: -2},
    clues: facts => [againstSalt(facts), facts.salt === 'fine' && [1, `${saltText(facts)}: kein Salzstau`], weakFeed(facts), facts.week >= LEAF_RIPE && [-3, `Blütewoche ${facts.week}, da ist Gelb normal`]],
    todo: strongerSteps,
  },
  ripening: {
    l: 'Normales Abreifen', signs: {even: 3, between: 1}, where: {low: 2, top: -2}, when: facts => facts.week >= LEAF_FADING,
    clues: facts => [[facts.week >= LEAF_RIPE ? 3 : 1, `Blütewoche ${facts.week}`]],
    todo: () => ['Nichts ändern. Die Pflanze zieht Nährstoffe aus alten Blättern.', 'Abgefallene Blätter vom Topf sammeln.'],
  },
  sulfur: {
    l: 'Schwefel fehlt', problem: 'Schwefelmangel', signs: {even: 2, young: 1}, where: {top: 2, low: -2},
    clues: facts => [facts.noEpsom && [1, `${lastMeals(facts.meals)} steht kein Bittersalz, es liefert Schwefel`]],
    todo: ({plan}) => [`Bittersalz geben, ${inPlan(plan, EPSOM) ? 'Menge laut Düngeplan' : 'Menge laut Packung'}. Es enthält Schwefel.`, 'pH der Gabe auf 5,8 bis 6,0 einstellen.'],
  },
  phosphorus: {
    l: 'Phosphor fehlt', problem: 'Phosphormangel', signs: {bronze: 3}, where: {low: 1, top: -2},
    clues: () => [[-1, 'Selten, Peters und Athena enthalten genug Phosphor']],
    todo: () => ['pH der Gabe auf 5,8 bis 6,0 einstellen.', 'Töpfe nicht auf kaltem Boden stehen lassen. Kalte Wurzeln nehmen wenig Phosphor auf.', 'Keinen PK-Booster geben.'],
  },
  surplus: {
    l: 'Zu viel Stickstoff', problem: 'Stickstoffüberschuss', signs: {claw: 3}, where: {all: 1, top: 1},
    clues: (facts, {pot}) => [facts.salt === 'flush' && [1, saltText(facts)], facts.weak && [-1, `Zuletzt nur EC ${fmtN(facts.weak.last, 0)}`], pot === 'heavy' && [-1, 'Schwerer Topf: eher zu nass']],
    todo: ({phase, plan}) => ['10 % schwächer mischen und eine Woche beobachten.', ...(phase === 'flower' && !plan ? ['In der Blüte einen Blütedünger nehmen.'] : []), 'Gekrümmte Blätter bleiben so. Neue Blätter beurteilen.'],
  },
  light: {
    l: 'Zu viel Licht', problem: 'Lichtstress', signs: {pale: 3, young: 1}, where: {top: 2, low: -3},
    clues: facts => [facts.brighter && [2, `Lampen am ${fmtShort(facts.brighter.date)} heller gestellt`]],
    todo: () => ['Lampe höher hängen oder etwa 10 % dunkler stellen.', 'Sind nur die Triebe direkt unter der Lampe betroffen, diese herunterbinden.'],
  },
  heat: {
    l: 'Zu heiß', problem: 'Hitzestress', signs: {curl: 3}, where: {top: 1},
    clues: facts => [facts.hot != null && [3, `Bis ${fmtN(facts.hot, 1)} °C bei Licht in den letzten ${CLIMATE_AVERAGE_DAYS} Tagen`], facts.hot == null && facts.warm != null && [-1, `Höchstens ${fmtN(facts.warm, 1)} °C gemessen`]],
    todo: () => ['Temperatur direkt an den Triebspitzen messen.', 'Abluft erhöhen, sonst Lampe höher hängen oder dimmen.'],
  },
  dry: {
    l: 'Zu trocken', problem: 'Unterwässerung', signs: {droop: 3, curl: 1, edges: 1}, where: {all: 1},
    clues: (facts, {pot}) => [pot === 'light' && [3, 'Topf ist leicht'], pot === 'heavy' && [-5, 'Topf ist schwer']],
    todo: () => ['Langsam und in zwei Runden gießen, bis unten etwas abläuft.', 'Künftig früher gießen. Der Topf soll nie ganz austrocknen.'],
  },
  wet: {
    l: 'Zu nass', problem: 'Überwässerung', signs: {droop: 3, claw: 1}, where: {all: 1},
    clues: (facts, {pot}) => [pot === 'heavy' && [3, 'Topf ist schwer'], pot === 'light' && [-5, 'Topf ist leicht']],
    todo: () => ['Erst wieder gießen, wenn der Topf deutlich leichter ist.', 'Ablauf absaugen. Kein Topf soll im Wasser stehen.'],
  },
  night: {
    l: 'Schlafstellung im Dunkeln', signs: {droop: 2}, where: {all: 1}, when: facts => facts.dark,
    clues: () => [[2, 'Gerade ist Licht aus']], todo: () => ['Nichts ändern und bei Licht noch einmal ansehen.'],
  },
  pest: {
    l: 'Schädlinge', signs: {dots: 4, twisted: 2, spots: 1, bronze: 1}, where: {},
    clues: (facts, {under}) => [under === 'seen' && [6, 'Tiere oder Kot auf der Unterseite'], under === 'clean' && [-3, 'Unterseite sauber'], facts.pests.length > 0 && [1, `Offener Befund: ${pestNames(facts.pests)}`]],
    todo: () => ['Schädling bestimmen, bevor du etwas am Dünger änderst.'],
  },
  mildew: {
    l: 'Mehltau', problem: 'Mehltau', signs: {powder: 4}, where: {}, clues: () => [],
    todo: () => ['Mit dem Finger abwischen. Kommt der Belag nach einigen Tagen wieder, ist es Mehltau.'],
  },
};
const LEAF_BY_PROBLEM = Object.fromEntries(Object.entries(LEAF_CAUSES).filter(([key, {problem}]) => problem && key !== 'mildew').map(([key, {problem}]) => [problem, key]));
/* Names a problem entry can be saved with, the older ones first. Values from older versions stay selectable. */
const leafProblems = saved => [...new Set([...PROBLEMS, ...Object.keys(LEAF_BY_PROBLEM), ...saved])];

/* input: {signs, where, pot, under}. The best three causes that fit at least one sign. */
function rankLeafCauses(input, facts) {
  return Object.entries(LEAF_CAUSES).map(([key, cause]) => {
    const matched = input.signs.filter(sign => cause.signs[sign]);
    if (!matched.length || cause.when && !cause.when(facts)) return null;
    const place = {...cause.where, ...(facts.phase === 'flower' ? cause.flower : cause.growth)}[input.where] || 0;
    const clues = cause.clues(facts, input).filter(Boolean);
    if (facts.stuck.includes(key)) clues.push([-2, 'Bei der letzten Nachkontrolle war es damit nicht besser']);
    return {key, cause, matched, clues, score: matched.reduce((sum, sign) => sum + cause.signs[sign], 0) + place + clues.reduce((sum, [points]) => sum + points, 0)};
  }).filter(entry => entry?.score >= LEAF_LEAST).sort((a, b) => b.score - a.score || b.matched.length - a.matched.length).slice(0, 3);
}
const clearLead = ([first, second]) => first.score >= LEAF_CLEAR && (!second || first.score - second.score >= LEAF_LEAD);

/* Measurements that would settle it. */
function leafMissing(ranked, facts) {
  const has = (...keys) => ranked.some(({key}) => keys.includes(key));
  return [has('salt', 'potassium', 'nitrogen', 'magnesium') && !facts.salt && 'Drain-EC', has('iron', 'magnesium', 'calcium') && !facts.drainPh && 'Drain-pH'].filter(Boolean);
}

/* ---------- Section in the entry form ---------- */

const leafTent = env => !!env && env.kind !== 'dry' && !isDomeEnv(env);
const leafChip = (name, value, label, current) => `<button type="button" class="chip ${value === current ? 'on' : ''}" aria-pressed="${value === current}" data-leaf-${name}="${value}">${label}</button>`;

/* guided: opened as a leaf check, the picture comes first. Otherwise the names do and the pictures help when unsure. */
function leafSection(entry, guided) {
  const {signs = [], where = '', pot = '', under = ''} = entry.leaf || {}, saved = entry.problems || [];
  const chips = `<div class="chips" data-multi="problems">${leafProblems(saved).map(name => `<button type="button" class="chip ${saved.includes(name) ? 'on' : ''}" data-v="${esc(name)}">${esc(name)}</button>`).join('')}</div>`;
  const guide = `<div data-leaf-guide>
    <div class="lbl">Was siehst du?</div>
    <div class="leaf-tiles">${LEAF_TILES.map(({key, picture, tile}) => `<button type="button" class="leaf-tile ${signs.includes(key) ? 'on' : ''}" aria-pressed="${signs.includes(key)}" data-leaf-sign="${key}"><img src="assets/${picture}.svg" width="64" height="64" alt=""><span>${tile}</span></button>`).join('')}</div>
    <div class="lbl">Wo fängt es an?</div><div class="chips">${LEAF_WHERE.map(([key, label]) => leafChip('where', key, label, where)).join('')}</div>
    ${Object.entries({pot, under}).map(([name, current]) => `<div data-leaf-ask="${name}" hidden><div class="lbl">${LEAF_ASKS[name].l}</div><div class="chips">${LEAF_ASKS[name].options.map(([key, label]) => leafChip(name, key, label, current)).join('')}</div></div>`).join('')}
    <div data-leaf-result aria-live="polite"></div></div>`;
  return guided ? `<h4>${picsartIcon('leafCheck', '🌿')} Blätter</h4>${guide}
      <details class="pest-help" data-leaf-names><summary>Ursache selbst wählen</summary>${chips}</details>
      <label class="field" data-leaf-remind><span>An neue Blätter erinnern</span><select name="leafLook">${[[0, 'Nicht erinnern'], [3, 'In 3 Tagen'], [LEAF_LOOK_DAYS, 'In 7 Tagen'], [14, 'In 14 Tagen']].map(([days, label]) => `<option value="${days}" ${days === LEAF_LOOK_DAYS ? 'selected' : ''}>${label}</option>`).join('')}</select></label>`
    : `<h4>🐛 Problem</h4>${chips}<details class="pest-help" data-leaf-fold ${signs.length ? 'open' : ''}><summary>Unsicher? Blätter mit Bildern vergleichen</summary>${guide}</details>`;
}

const chosenLeaf = (section, name) => $(`[data-leaf-${name}].on`, section)?.dataset['leaf' + name[0].toUpperCase() + name.slice(1)] || '';
function leafInput(section) {
  const signs = $$('[data-leaf-sign].on', section).map(tile => tile.dataset.leafSign);
  const asked = name => LEAF_ASKS[name].signs.some(sign => signs.includes(sign)) ? chosenLeaf(section, name) : '';
  return {signs, where: chosenLeaf(section, 'where'), pot: asked('pot'), under: asked('under')};
}

function leafCandidateHTML({key, cause, matched, clues}, total, facts, open) {
  const action = key === 'pest' ? '<button type="button" class="btn block" data-color="pest" data-leaf-pests>Schädlinge kontrollieren</button>'
    : `${key === 'salt' && facts.salt === 'flush' ? '<button type="button" class="btn block" data-color="feed" data-leaf-flush>Spülanleitung</button>' : ''}${cause.problem ? `<button type="button" class="btn block" data-color="pest" data-leaf-take="${esc(cause.problem)}">Auswählen</button>` : '<p class="small muted">Dafür brauchst du keinen Eintrag.</p>'}`;
  return `<details class="pest-choice leaf-choice" data-leaf-cause="${key}" ${open ? 'open' : ''}><summary><span class="grow1"><b>${cause.l}</b>${total > 1 ? `<span class="small muted">passt zu ${matched.length} von ${total} Zeichen</span>` : ''}</span></summary>
    ${clues.length ? `<ul class="pest-checks small">${[...clues].sort((a, b) => b[0] - a[0]).map(([points, text]) => `<li data-clue="${points > 0 ? 'for' : 'against'}"><span aria-hidden="true">${points > 0 ? '✓' : '✗'}</span><span><span class="sr-only">${points > 0 ? 'Dafür: ' : 'Dagegen: '}</span>${text}</span></li>`).join('')}</ul>` : ''}
    ${stepsHTML(cause.todo(facts))}${action}</details>`;
}

function leafResultHTML(input, facts) {
  if (!input.signs.length) return '<p class="muted small">Tippe an, was zu deinen Blättern passt. Die App vergleicht es mit deinen Messwerten.</p>';
  const ranked = rankLeafCauses(input, facts);
  if (!ranked.length) return '<p class="small">Dazu passt keine Ursache gut. Wähl ein weiteres Zeichen oder mach ein Foto für später.</p>';
  const missing = leafMissing(ranked, facts);
  return `<div class="lbl">${clearLead(ranked) ? 'Das passt am besten' : ranked.length > 1 ? 'Mehrere Ursachen möglich' : 'Möglich'}</div>
    ${missing.length ? `<p class="small drain-hint" data-leaf-missing><b>${missing.join(' und ')} ${missing.length > 1 ? 'fehlen' : 'fehlt'}.</b> Beim nächsten Düngen den Ablauf auffangen und messen, dann ist die Einschätzung sicherer.</p>` : ''}
    ${ranked.map((entry, index) => leafCandidateHTML(entry, input.signs.length, facts, !index)).join('')}`;
}

/* envId and plantIds are functions, because both can change while the form is open. Returns the redraw for another tent. */
function bindLeaf(sheet, {envId, plantIds}) {
  const section = $('[data-sec=problem]', sheet), result = $('[data-leaf-result]', section), names = $('[data-multi=problems]', section);
  const nameChip = name => $$('.chip', names).find(chip => chip.dataset.v === name);
  let shown = '';
  const drawTaken = () => $$('[data-leaf-take]', section).forEach(button => {
    const on = nameChip(button.dataset.leafTake).classList.contains('on');
    pressChip(button, on);
    button.textContent = on ? '✓ Ausgewählt' : 'Auswählen';
    button.closest('.leaf-choice').classList.toggle('taken', on);
  });
  const draw = () => {
    const env = get(envId()), fits = leafTent(env), input = leafInput(section);
    $('[data-leaf-guide]', section).hidden = !fits;
    $$('[data-leaf-fold],[data-leaf-remind]', section).forEach(part => { part.hidden = !fits; });
    if (!fits) $$('[data-leaf-names]', section).forEach(names => { names.open = true; });
    $$('[data-leaf-ask]', section).forEach(ask => { ask.hidden = !LEAF_ASKS[ask.dataset.leafAsk].signs.some(sign => input.signs.includes(sign)); });
    /* The diary is read as it is today, also for an older entry. */
    const older = input.signs.length > 0 && $('[name=date]', sheet).value.slice(0, 10) < ymd();
    const html = fits ? (older ? '<p class="small muted">Verglichen mit den heutigen Messwerten.</p>' : '') + leafResultHTML(input, leafFacts(env)) : '';
    if (html !== shown) result.innerHTML = shown = html;
    drawTaken();
  };
  section.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const {leafSign: sign, leafTake: take} = button.dataset;
    if (sign) pressChip(button, !button.classList.contains('on'));
    for (const name of ['where', 'pot', 'under']) if (button.hasAttribute('data-leaf-' + name)) {
      const on = !button.classList.contains('on');
      $$(`[data-leaf-${name}]`, section).forEach(other => pressChip(other, on && other === button));
    }
    if (take) nameChip(take).classList.toggle('on');
    if (button.hasAttribute('data-leaf-flush')) return openFlush(envId(), {fromForm: true});
    if (button.hasAttribute('data-leaf-pests')) return editInspection({envId: envId(), plantIds: plantIds()}, dueInspection(envId()));
    if (take || button.closest('[data-multi=problems]')) return drawTaken();
    draw();
  });
  $('[name=date]', sheet).addEventListener('change', draw);
  draw();
  return draw;
}

/* Everything the section adds to a saved entry. The result of a second look stays with its entry. */
function readLeaf(sheet, before, envId) {
  const section = $('[data-sec=problem]', sheet), {check, since} = before || {};
  if (!leafTent(get(envId))) return before || null;
  const input = Object.fromEntries(Object.entries(leafInput(section)).filter(([, value]) => value.length));
  return input.signs || check ? {signs: [], ...input, ...(check ? {check} : {}), ...(since ? {since} : {})} : null;
}

/* Entry form for a check. */
const editLeafCheck = (envId, plantIds, leaf) => {
  if (!growingPlants(envId).length) return toast('Keine wachsenden Pflanzen in diesem Zelt');
  return editLog({envId, plantIds, acts: ['problem'], leafCheck: true, leaf, date: dayStamp()});
};

const leafTask = envId => openTasks(envId, 'leaf').sort((a, b) => (a.due || '').localeCompare(b.due || ''))[0];

/* The reminder saved together with the check. An open one moves instead of standing there twice. */
function leafReminder(sheet, log) {
  const days = Number($('[name=leafLook]', sheet)?.value || 0);
  if (!days || !leafTent(get(log.envId))) return [];
  const due = addDays(log.date.slice(0, 10), days);
  return [{...(leafTask(log.envId) || {id: uid(), type: 'task', done: false, repeat: 0, created: new Date().toISOString(), title: 'Neue Blätter ansehen', envId: log.envId, act: 'leaf'}), due: due < ymd() ? ymd() : due}];
}

/* ---------- Diary ---------- */

const LEAF_CHECKS = {gone: 'neue Blätter gesund', better: 'besser', same: 'unverändert', worse: 'schlimmer'};
const leafCausesOf = log => (log.acts || []).includes('problem') ? (log.problems || []).map(name => LEAF_BY_PROBLEM[name]).filter(Boolean) : [];
/* Pests and mildew are followed up in their own block. */
const isLeafLog = log => leafCausesOf(log).length > 0 || !!log.leaf && !log.problems?.length;

/* Plain text, names typed by the user are escaped by the caller. */
function problemText(log) {
  const names = (log.problems || []).join(', '), {signs = [], where, check} = log.leaf || {};
  if (check) return `Blätter nachgesehen: ${LEAF_CHECKS[check] || ''}${names ? ` · ${names}` : ''}`;
  const seen = signs.map(key => leafSign(key)?.title).filter(Boolean), place = LEAF_WHERE.find(([key]) => key === where)?.[1];
  return seen.length ? `${names ? 'Verdacht: ' + names : 'Ursache offen'} · ${seen.join(', ')}${place ? ` (${place.toLowerCase()})` : ''}` : names;
}

/* ---------- Open findings and the second look ---------- */

/* Newest leaf entry of every plant now in the tent. Healthy new leaves close it. */
function openLeafFindings(env) {
  const plants = plantsIn(env.id).map(plant => plant.id), since = addDays(ymd(), -LEAF_DAYS), covered = new Set(), open = [];
  if (!plants.length) return open;
  /* Entries of the same minute: the one saved last counts. */
  const logs = currentTentLogs(env).filter(log => log.date.slice(0, 10) >= since && isLeafLog(log)).sort((a, b) => b.date.localeCompare(a.date) || (b.updated || 0) - (a.updated || 0));
  for (const log of logs) {
    const ids = plants.filter(id => !covered.has(id) && (!log.plantIds?.length || log.plantIds.includes(id)));
    ids.forEach(id => covered.add(id));
    if (ids.length && log.leaf?.check !== 'gone') open.push({log, ids, causes: leafCausesOf(log), check: log.leaf?.check || '', since: log.leaf?.since || log.date.slice(0, 10)});
  }
  return open;
}
const leafStuck = finding => ['same', 'worse'].includes(finding.check);
const leafFindingName = finding => finding.causes.map(key => LEAF_CAUSES[key].l).join(', ') || 'Ursache noch offen';

const askLeaves = finding => dialog(`<p><b>Wie sehen die neuen Blätter aus?</b></p><p class="small muted">${leafFindingName(finding)} · seit ${fmtShort(finding.since)}<br>Alte Schäden zählen nicht, sie bleiben sichtbar.</p>
  <button class="btn primary" data-k="gone">Gesund</button><button class="btn" data-k="better">Besser, noch nicht gut</button>
  <button class="btn" data-k="same">Unverändert</button><button class="btn" data-k="worse">Schlimmer</button><button class="btn" data-k="">Abbrechen</button>`);

/* One tap books the second look. A reminder that is due is completed with it, one for later as well once nothing is left to look at. */
async function lookAtLeaves(envId, logId, task) {
  const find = () => openLeafFindings(get(envId)).find(finding => finding.log.id === logId), finding = find();
  if (!finding) return toast('Dieser Eintrag ist inzwischen abgeschlossen');
  const check = await askLeaves(finding), current = check && find();
  if (!check) return;
  if (!current) return toast('Dieser Eintrag wurde inzwischen geändert');
  const due = task ? get(task.id) : leafTask(envId), closed = check === 'gone' && openLeafFindings(get(envId)).length === 1;
  const open = due && !due.done && (task || due.due <= ymd() || closed) ? due : null;
  const {log, ids, since} = current, {pot, under, ...leaf} = log.leaf || {signs: []};
  const entry = {id: open ? taskLogId(open) : uid(), type: 'log', envId, plantIds: ids, date: nowLocal(), acts: ['problem'], problems: (log.problems || []).filter(name => LEAF_BY_PROBLEM[name]), leaf: {...leaf, check, since}, photos: []};
  if (open) { if (!await completeTask(open, entry.id, [entry])) return; }
  else try { await putFormItems([entry]); render(); } catch (error) { return saveErr(error); }
  toast(check === 'gone' ? 'Eingetragen, damit ist es erledigt' : 'Nachkontrolle eingetragen', [leafStuck({check}) ? ['Neu prüfen', () => editLeafCheck(envId, ids, {signs: leaf.signs, where: leaf.where})] : ['Bearbeiten', () => editLog(get(entry.id))]]);
}

/* Without an open finding there is nothing left to look at. */
async function completeLeafTask(task) {
  const finding = openLeafFindings(get(task.envId))[0];
  if (finding) return lookAtLeaves(task.envId, finding.log.id, task);
  if (await completeTask(task)) toast('Erledigt. In diesem Zelt ist kein Blattproblem mehr offen.');
}

/* ---------- Block in the tent ---------- */

/* One early hint from the measurements, before the leaves show anything. */
function leafRisk(env) {
  const facts = leafFacts(env), calcium = inPlan(facts.plan, CALCIUM);
  if (facts.salt === 'flush') return '';
  if (highPh(facts)) return `<b>${phText(facts)} ist zu hoch.</b> Eisen kommt dann schlecht an. Die nächste Gabe mit pH 5,8 mischen.`;
  if (lowPh(facts)) return `<b>${phText(facts)} ist zu niedrig.</b> Calcium und Magnesium kommen dann schlechter an. Die nächste Gabe mit pH 6,0 mischen.`;
  if (facts.noCalcium) return `<b>${lastMeals(facts.meals)} steht kein Calcium.</b> Peters enthält keins. ${calcium ? `Laut Plan gehört <span data-user-text>${esc(calcium)}</span> in jede Gabe.` : 'Core oder Kalksalpeter gehört in jede Gabe.'}`;
  return '';
}

function leafPanel(env, finding, open) {
  const {log, ids, causes, check, since} = finding, args = [env.id, log.id], stuck = leafStuck(finding), look = addDays(log.date.slice(0, 10), LEAF_LOOK_DAYS);
  const again = `<button class="btn block" data-color="pest" data-leaf-again onclick="${invCall('editLeafCheck', env.id, ids, {signs: log.leaf?.signs || [], where: log.leaf?.where || ''})}">${causes.length ? 'Ursache neu prüfen' : 'Ursache bestimmen'}</button>`;
  const steps = causes.length && !stuck ? `<div><b>Jetzt tun</b>${stepsHTML(LEAF_CAUSES[causes[0]].todo(leafFacts(env)))}</div>` : '';
  const body = !causes.length ? again : stuck ? `<p class="small">Am ${fmtShort(log.date)} ${LEAF_CHECKS[check]}. Vielleicht steckt etwas anderes dahinter.</p>${again}`
    : `${steps}<p class="small muted">${check === 'better' ? `Am ${fmtShort(log.date)} besser. ` : ''}${look > ymd() ? `Ab ${fmtShort(look)} neue Blätter beurteilen.` : 'Jetzt neue Blätter beurteilen.'} Bis dahin sonst nichts ändern.</p>
      <button class="btn block" data-color="pest" data-leaf-look onclick="${invCall('lookAtLeaves', ...args)}">Neue Blätter eintragen</button>`;
  return panelHTML(env, 'leaf-' + esc(log.id), {title: leafFindingName(finding), status: [`Verdacht seit ${fmtShort(since)}`, affectedText(env, ids)].filter(Boolean).join(' · '), body}, open);
}

/* The next step with one button, like the block for pests. */
function leafCard(env) {
  if (!leafTent(env) || !growingPlants(env.id).length) return '';
  const findings = openLeafFindings(env), risk = findings.length ? '' : leafRisk(env), title = `<h5>${picsartIcon('veg', '🌿')} Blätter & Nährstoffe</h5>`;
  return `<section class="card pest-card leaf-card" data-leaf-card aria-label="Blätter und Nährstoffe">${findings.length ? title : `<div class="leaf-row"><div class="grow1">${title}${risk ? '' : '<p class="small muted">Gelb, fleckig oder hängend?</p>'}</div><button class="btn" data-color="pest" data-leaf-check aria-label="Blätter prüfen" onclick="${invCall('editLeafCheck', env.id)}">${picsartIcon('leafCheck', '🌿')} Prüfen</button></div>`}
    ${findings.map((finding, index) => leafPanel(env, finding, !index)).join('')}
    ${risk ? `<p class="small leaf-risk" data-leaf-risk>${risk}</p>` : ''}</section>`;
}

const plantLeafButton = plant => leafTent(get(plant.envId)) && !['drying', 'curing'].includes(curPhase(plant).k) ? `<button class="btn block" data-color="pest" data-leaf-check style="margin-top:10px" onclick="${invCall('editLeafCheck', plant.envId, [plant.id])}">${picsartIcon('leafCheck', '🌿')} Blätter prüfen</button>` : '';

/* The article belongs to no tent: start where a finding is open, otherwise in the first one with growing plants. */
function leafArticleButton() {
  const tents = envs().filter(env => leafTent(env) && growingPlants(env.id).length), tent = tents.find(env => openLeafFindings(env).length) || tents[0];
  return tent ? `<button class="btn block" data-color="pest" data-leaf-check onclick="${invCall('editLeafCheck', tent.id)}">${picsartIcon('leafCheck', '🌿')} Meine Blätter prüfen</button>` : '';
}

/* For the report to Claude: what is open and what the app advises. */
function aiLeafText(env) {
  if (!leafTent(env) || !growingPlants(env.id).length) return [];
  const findings = openLeafFindings(env), risk = findings.length ? '' : leafRisk(env);
  return risk ? ['Hinweis der App zu den Blättern: ' + aiPlain(risk)] : findings.map(finding => `Offenes Blattproblem: ${aiPlain(problemText(finding.log))} · seit ${aiDate(finding.since)} · ${aiCount(finding.ids.length, 'Pflanze', 'Pflanzen')}${finding.causes.length ? ` · Rat der App: ${aiPlain(LEAF_CAUSES[finding.causes[0]].todo(leafFacts(env)).join(' '))}` : ''}`);
}
