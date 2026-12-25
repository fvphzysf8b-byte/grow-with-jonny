/* Mixing guide, flushing and the drain check behind it.
   Grams, target EC and the wording of the steps come from the feeding plan. Its flush mix is derived from its products,
   only changed values are stored in plan.flush. Sources and estimates: docs/mischanleitung.md */

/* Drain EC above the EC of the feed in µS/cm. A plan can set its own limit for flushing. */
const DRAIN_RAISED = 500;
const DRAIN_FLUSH = 1500;
const DRAIN_DAYS = 14;
/* After so many days without a drain reading a new feed asks for one. */
const DRAIN_REMIND = 7;

/* A weak feed with its own name, so the diary needs no extra field. The strength of the tent does not change it. */
const FLUSH_NAME = 'Spülmischung';
const FLUSH_TANK = 40;
const FLUSH_PRODUCTS = ['Bittersalz', 'Athena Core'];
/* Products that are enough for flushing: g per liter and µS/cm per g/L. The calcium and magnesium stay in the coco. */
const FLUSH_SALTS = [
  {match: /bittersalz|epsom|magnesiumsulfat/i, dose: .1, ec: 750},
  {match: /\bcore\b/i, dose: .3, ec: 1100, calcium: true},
  {match: /kalksalpeter|calcinit|calciumnitrat/i, dose: .275, ec: 1200, calcium: true},
];
/* Fertilizer in the mix in µS/cm when a plan has none of these calcium products: its whole feed, weakened. */
const FLUSH_FEED = 400;
/* Estimated liters per liter of pot until the drain EC is below the limit again. */
const FLUSH_SHARE = [0.65, 1];

/* Highest strength in the first week after a changeover, as in the rules of both plans. */
const CHANGEOVER_PCT = 85;
/* One step up from the last feed and the jump that is too big for one feed, both in µS/cm. */
const EC_STEP = 100;
const EC_JUMP = 150;

const isFlush = log => (log?.mixName || '').startsWith(FLUSH_NAME);
const isFeed = log => (log.acts || []).includes('feed');
const ecText = value => `${fmtN(value, 0)} µS`;
const middle = range => (range[0] + range[1]) / 2;
const flushLimit = plan => plan?.flush?.over ?? DRAIN_FLUSH;
/* EC of a feed: measured, otherwise the target it was mixed for. */
const feedEc = log => log.water?.ec ?? (log.planStage?.ec ? middle(log.planStage.ec) : null);

/* Entries of the plants growing in this tent, newest first. They follow the plants to another tent. */
function recentLogs(env) {
  const plants = new Set(growingPlants(env.id).map(plant => plant.id)), today = ymd(), since = addDays(today, -DRAIN_DAYS);
  return plants.size ? all('log').filter(log => log.date.slice(0, 10) >= since && log.date.slice(0, 10) <= today && (log.plantIds || []).some(id => plants.has(id))).sort(byDate) : [];
}

/* Strength in steps of 5 % that stays below this EC at the current stage, without an upper limit. NaN without a plan target. */
function pctFor(env, ec) {
  const current = envStage(env), base = current?.plan.baseEc || 0, full = current?.raw?.ec ? middle(current.raw.ec) - base : 0;
  return full > 0 ? Math.max(10, Math.floor((ec - base) / full * 20) * 5) : NaN;
}
/* After a changeover or a flush never above the changeover strength. */
const pctBelow = (env, ec) => Math.min(CHANGEOVER_PCT, pctFor(env, ec));

/* ---------- Drain check ---------- */

/* Latest drain reading of the plants in this tent, compared with their last normal feed. Repotting starts over. */
function drainState(env, logs) {
  if (!env || env.kind === 'dry' || env.kind === 'mush' || isDomeEnv(env)) return null;
  logs ??= recentLogs(env);
  const repotted = logs.find(log => (log.acts || []).includes('transplant'))?.date || '', limit = flushLimit(planOf(env));
  const feeds = logs.filter(log => isFeed(log) && log.date >= repotted);
  const reading = feeds.find(log => log.water?.rec != null), flush = feeds.find(isFlush);
  const latest = flush && (!reading || flush.date > reading.date) ? flush : reading;
  if (!latest) return null;
  const given = feeds.find(log => !isFlush(log) && feedEc(log) != null && log.date <= latest.date) || latest, base = feedEc(given);
  const drain = {log: latest, ec: latest.water?.rec, base, own: given === latest, planned: given.water?.ec == null, limit: base == null ? null : base + limit, flushed: isFlush(latest)};
  if (latest !== reading) return {...drain, state: feeds[0] === latest ? 'missing' : 'unmeasured'};
  if (base == null) return null;
  const over = drain.ec - base;
  if (over > limit) return {...drain, state: 'flush'};
  if (drain.flushed) return {...drain, state: feeds[0] === latest ? 'flushed' : 'fine'};
  return {...drain, state: over >= DRAIN_RAISED ? 'raised' : 'fine'};
}
const needsFlush = env => drainState(env)?.state === 'flush';

/* What a new feed says about a missing drain reading, empty while the last one is recent enough. Repotting starts over. */
function drainDue(env) {
  if (!env || env.kind === 'dry' || isDomeEnv(env) || needsFlush(env)) return '';
  const drain = drainState(env), day = date => `<span class="nowrap">${fmtShort(date)}</span>`;
  if (['missing', 'unmeasured'].includes(drain?.state)) return `Seit dem Spülen am ${day(drain.log.date)} fehlt er.`;
  const logs = recentLogs(env), repotted = logs.find(log => (log.acts || []).includes('transplant'))?.date || '', feeds = logs.filter(log => isFeed(log) && log.date >= repotted);
  const reading = feeds.find(log => log.water?.rec != null), since = (reading || feeds.at(-1))?.date;
  if (!since || dayDiff(since.slice(0, 10), ymd()) < DRAIN_REMIND) return '';
  return reading ? `Zuletzt am ${day(since)} eingetragen.` : `Seit dem ${day(since)} ist keiner eingetragen.`;
}

/* One line on the overview card, only while the pots have to be flushed. */
function drainLine(env) {
  const drain = drainState(env);
  return drain?.state === 'flush' ? `<div class="tent-line small" data-drain-line>${picsartIcon('water', '💧')}<span><b>Spülen nötig:</b> <span class="nowrap">Drain-EC ${ecText(drain.ec)}</span></span></div>` : '';
}

const drainReading = drain => `Drain-EC ${ecText(drain.ec)} am ${fmtShort(drain.log.date)}, die Gabe hatte${drain.planned ? ' laut Plan' : ''} ${fmtN(drain.base, 0)}.`;
const drainButton = (label, action) => `<button class="btn block" data-color="feed" data-drain-action onclick="${action}">${label}</button>`;
const DRAIN_BOXES = {
  flush: (env, drain) => [drain.flushed ? 'Noch einmal spülen' : 'Nächste Gabe: spülen',
    drain.flushed ? `Nach dem Spülen lag der Drain-EC noch bei ${ecText(drain.ec)}. Ziel ist unter ${fmtN(drain.limit, 0)}.` : `${drainReading(drain)} In den Töpfen steckt zu viel Salz.`,
    drainButton('Spülanleitung', invCall('openFlush', env.id))],
  missing: (env, drain) => ['Drain-EC nachtragen', `Am ${fmtShort(drain.log.date)} gespült, der Drain-EC danach fehlt noch.`,
    drainButton('Eintrag öffnen', `editLog(get(${esc(JSON.stringify(drain.log.id))}))`)],
  unmeasured: (env, drain) => ['Drain-EC messen', `Seit dem Spülen am ${fmtShort(drain.log.date)} fehlt ein Messwert. Beim nächsten Düngen auffangen, messen und eintragen.`, ''],
  flushed: (env, drain) => ['Gespült, jetzt wieder düngen', `Der Drain-EC liegt jetzt bei ${ecText(drain.ec)}. Die nächsten Gaben höchstens mit EC ${fmtN(drain.base, 0)} mischen und 15–20 % unten ablaufen lassen.`,
    planPct(env) > pctBelow(env, drain.base) ? drainButton(`Stärke auf ${pctBelow(env, drain.base)} % stellen`, invCall('setPlanPct', env.id, pctBelow(env, drain.base) - planPct(env))) : ''],
  raised: (env, drain) => ['Drain-EC etwas hoch', `${drainReading(drain)} Beim nächsten Düngen 15–20 % unten ablaufen lassen und 10 % schwächer mischen.`, ''],
};

/* Block in the tent page: what the last reading means and the next step with one button. */
function drainBox(env) {
  const drain = drainState(env);
  if (!DRAIN_BOXES[drain?.state]) return '';
  const [title, text, action] = DRAIN_BOXES[drain.state](env, drain);
  return `<div class="card drain-box" data-drain="${drain.state}"><b>${picsartIcon('water', '💧')} ${title}</b><p class="small">${text}</p>${action}</div>`;
}

/* Hint above the amounts of a new entry. */
function drainHint(env, flushing) {
  const drain = drainState(env);
  if (flushing) return `<p class="small drain-hint">Zum Schluss den Drain-EC unten bei „Runoff EC“ eintragen.${drain?.limit ? ` Ziel ist unter ${ecText(drain.limit)}.` : ''}</p>`;
  if (drain?.state === 'flush') return `<div class="drain-hint"><p class="small"><b>Diesmal spülen statt düngen.</b> ${drainReading(drain)}</p><button type="button" class="btn" data-flush>Spülanleitung</button></div>`;
  const due = drainDue(env);
  return (drain?.state === 'raised' ? `<p class="small drain-hint">${drainReading(drain)} Heute 15–20 % unten ablaufen lassen und 10 % schwächer mischen.</p>` : '')
    + (due ? `<p class="small drain-hint" data-drain-due><b>Runoff EC mitmessen.</b> ${due} Ablauf auffangen, messen und unten eintragen.</p>` : '');
}

const drainOver = drain => `${fmtN(drain.ec - drain.base, 0)} über der ${drain.own ? '' : 'letzten '}Gabe`;
const DRAIN_CHECKS = {
  flush: drain => drain.flushed ? ['Noch zu hoch.', `Weiterspülen, bis der Wert unter ${ecText(drain.limit)} liegt.`] : [`Zu hoch: ${drainOver(drain)}.`, 'Nächstes Mal spülen statt düngen.'],
  raised: drain => [`Etwas hoch: ${drainOver(drain)}.`, 'Nächstes Mal 15–20 % unten ablaufen lassen und 10 % schwächer mischen.'],
};

/* A drain EC that is being typed into an entry, judged like the saved ones. Only this entry and the feeds before it count. */
function drainCheck(env, draft) {
  const drain = drainState(env, [draft, ...(env ? recentLogs(env) : []).filter(log => log.id !== draft.id && log.date <= draft.date)]);
  if (draft.water.rec == null || !env || env.kind === 'dry' || isDomeEnv(env)) return {html: ''};
  if (!drain) return {html: '<p class="small muted">Trag oben den EC der Gabe ein, dann bewertet die App den Drain-EC.</p>'};
  /* Still typing: the first digits of a longer number are no reading yet */
  if (draft.water.rec < drain.base / 2) return {html: ''};
  const check = DRAIN_CHECKS[drain.state]?.(drain);
  if (!check) return {html: `<p class="small st ok">✓ ${drain.flushed ? 'Ziel erreicht' : 'Drain-EC passt'}</p>`};
  return {drain, html: `<div class="drain-hint"><p class="small"><b>${check[0]}</b> ${check[1]}</p>${drain.state === 'flush' && !drain.flushed ? '<button type="button" class="btn" data-flush-next>Spülanleitung</button>' : ''}</div>`};
}

/* ---------- Gentle steps towards the plan ---------- */

/* Compares the plan at its current stage and strength with the last normal feeds and suggests a strength in steps of 5 %.
   start: first feeds with this plan. jump: too much at once. up: two feeds at this strength went well.
   The plan's own steps at the same strength are fine, and where the plan itself gets weaker nothing is raised. */
function planPace(env) {
  if (Number.isNaN(pctFor(env, 0)) || DRAIN_BOXES[drainState(env)?.state]) return null;
  const feeds = recentLogs(env).filter(log => isFeed(log) && !isFlush(log) && feedEc(log) != null), last = feeds[0];
  if (!last) return null;
  const {plan, raw} = envStage(env), base = plan.baseEc || 0, pct = planPct(env), now = base + (middle(raw.ec) - base) * pct / 100, before = plan.stages[plan.stages.indexOf(raw) - 1];
  const onPlan = log => log.planStage?.planId === plan.id, follows = onPlan(last), ec = feedEc(last), lastPct = follows ? last.planStage.pct || 100 : 0;
  const room = pctFor(env, ec + (follows ? EC_JUMP : EC_STEP)), capped = Math.min(CHANGEOVER_PCT, room);
  const settled = feeds.length > 1 && feeds.slice(0, 2).every(log => onPlan(log) && Math.abs(feedEc(log) - now) <= EC_STEP / 2);
  const jump = now - ec > EC_JUMP && pct > lastPct, easing = before?.ec && middle(before.ec) > middle(raw.ec);
  const kind = jump ? 'jump' : !easing && capped > pct && (follows ? settled : now < ec) ? follows ? 'up' : 'start' : null;
  return {kind, pct: jump && lastPct >= CHANGEOVER_PCT ? room : capped, last: fmtN(Math.round(ec / 10) * 10, 0), start: follows ? CHANGEOVER_PCT : capped};
}

const PACE_TEXTS = {
  jump: pace => `Zuletzt EC ${pace.last}. Besser in kleinen Schritten erhöhen.`,
  start: pace => `Zuletzt EC ${pace.last}. Zum Einstieg passen hier <span class="nowrap">${pace.pct} %</span>.`,
  up: pace => `Zweimal mit etwa EC ${pace.last} gedüngt. Sind Blätter und Drain-EC gut, weiter erhöhen.`,
};

/* Above the amounts in the tent. From the changeover strength on, raising is up to the user. */
function planStep(env) {
  const pace = planPace(env);
  return pace?.kind ? `<div class="plan-step" data-plan-step="${pace.kind}"><span class="small">${PACE_TEXTS[pace.kind](pace)}</span><button class="btn" onclick="${invCall('setPlanPct', env.id, pace.pct - planPct(env))}">Auf ${pace.pct} % stellen</button></div>` : '';
}

/* Strength to start with when a plan is chosen, and why. */
const startPct = env => planPace(env)?.start ?? CHANGEOVER_PCT;
const startHint = env => startPct(env) < CHANGEOVER_PCT ? `Zuletzt EC ${planPace(env).last}. Zum Einstieg passen hier <span class="nowrap">${startPct(env)} %</span>.` : `Nach einer Umstellung die erste Woche mit höchstens ${CHANGEOVER_PCT} % düngen.`;

/* ---------- Steps with amounts ---------- */

const MIX_SAFETY = 'Säure ins Wasser geben, nie umgekehrt. Handschuhe und Schutzbrille tragen.';
const OWN_CUP = 'in einem eigenen Becher lösen, in den Tank geben und umrühren.';
const MIX_STEPS = [
  'Tank zu etwa vier Fünfteln mit Wasser füllen und den Ausgangs-EC messen.',
  'Den größten Teil des pH-Minus zugeben, bis etwa pH 6, und umrühren.',
  `Grunddünger ${OWN_CUP}`,
  `Bittersalz ${OWN_CUP}`,
  `Dünger mit Calcium zuletzt ${OWN_CUP} Das ist Athena Core oder Kalksalpeter.`,
  'Mit Wasser auffüllen, Gesamt-EC messen und mit dem Ziel vergleichen.',
  'Zusätze wie Enzyme zugeben und umrühren.',
  'pH einstellen, kurz warten und nochmals messen.',
];
const MIX_REASONS = [
  '<b>Säure vor den Pulvern.</b> So verteilt sie sich im ganzen Tank. Über pH 7 können Calcium und Phosphor ausfallen, die Pflanze kann sie dann nicht mehr aufnehmen.',
  '<b>Calcium nie mit den anderen Pulvern in einen Becher.</b> Dort ist die Lösung so stark, dass Calcium mit Sulfat Gips bildet und mit Phosphat ausflockt. Peters und Bittersalz bringen beides mit.',
  '<b>Core oder Kalksalpeter zuletzt.</b> Beide enthalten Calcium. Im vollen Tank ist alles so verdünnt, dass es gelöst bleibt.',
];

const gramText = value => `${fmtN(value, value < 1 ? 2 : 1)} g`;
const wholeWord = name => new RegExp(`(^|[^\\p{L}\\p{N}])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu');

/* „32–35 L“ follows the chosen amount, „je 40 L“ keeps its meaning. */
function scaleLiters(text, factor) {
  if (factor === 1) return text;
  return text.replace(/(je |pro )?(\d+(?:,\d+)?)(?:\s*[–-]\s*(\d+(?:,\d+)?))?(\s?)(L|Liter)\b/g, (match, per, low, high, gap, unit) =>
    per ? match : `${fmtN(num(low) * factor)}${high ? `–${fmtN(num(high) * factor)}` : ''}${gap}${unit}`);
}

/* Base fertilizer, then Epsom salt, calcium last. */
const mixRank = name => /core|calc|kalk|cal-?mag/i.test(name) ? 2 : /bittersalz|epsom|magnesiumsulfat/i.test(name) ? 1 : 0;
const inMixOrder = names => [...names].sort((a, b) => mixRank(a) - mixRank(b));

/* Plans without own steps: every product on its own. */
const defaultSteps = plan => [...MIX_STEPS.slice(0, 2), ...inMixOrder(plan.products || []).map(name => `${name} ${OWN_CUP}`), ...MIX_STEPS.slice(5)];

/* Fixed additives of the plan and the extra plans that are due in this tent. Several options mean either–or. */
function mixExtras({plan, stage, liters, env}) {
  const milliliters = (name, dose) => ({name, amount: `${fmtN(dose * liters)} ml`});
  return [
    ...(plan?.additives || []).filter(name => stage?.adds?.[name]?.[0] != null).map(name => [milliliters(name, (stage.adds[name][0] + stage.adds[name][1]) / 2)]),
    ...(env ? addonsOf(env).filter(addon => addonStatus(env, addon).due) : []).map(addon => (addon.options || []).map(option => milliliters(option.name, option.dose))),
  ];
}

/* Steps of the plan with the amounts at the first step that names the product.
   Steps for products that this stage does not need are left out, products without a step get their own. */
function mixSteps({plan, stage, liters, env, acid = null}) {
  const factor = plan?.tank ? liters / plan.tank : 1;
  let steps = (!plan ? MIX_STEPS : plan.steps?.length ? plan.steps : defaultSteps(plan)).map(text => ({text: scaleLiters(text, factor), doses: []}));
  const find = pattern => steps.find(step => pattern.test(step.text));
  const rest = [];
  if (stage) for (const name of plan.products || []) {
    const range = stage.amounts?.[name], step = find(wholeWord(name));
    if (step) step.product = true;
    if (range?.[0] != null) (step?.doses || rest).push([{name, amount: gramText(mid(range) * factor), range: range[0] === range[1] ? '' : `${fmtN(range[0] * factor)}–${fmtN(range[1] * factor)}`}]);
  }
  const lastProduct = steps.map(step => !!step.product).lastIndexOf(true);
  if (rest.length) steps.splice(lastProduct < 0 ? 2 : lastProduct + 1, 0, {text: `Jedes Pulver ${OWN_CUP}`, doses: rest});
  steps = steps.filter(step => !step.product || step.doses.length);
  const extras = mixExtras({plan, stage, liters, env}), extraStep = find(/zusätze|zusatz/i);
  if (extras.length && extraStep) extraStep.doses.push(...extras);
  else if (extras.length) steps.splice(-1, 0, {text: 'Zusätze zugeben und umrühren.', doses: extras});
  else if (env && extraStep) steps = steps.filter(step => step !== extraStep);
  const down = find(/pH-Minus/i), last = steps.at(-1), check = find(/Gesamt-EC|Zielbereich|Ziel-EC/i);
  if (down) {
    down.doses.unshift(...acidDose(acid));
    down.hint = acidHint(acid);
    if (acid && last !== down && /\bpH\b/.test(last.text)) last.hint = acidRest(acid);
  }
  if (check && stage?.ec) check.target = `Ziel-EC ${rng(stage.ec, ' µS', 0)}`;
  return steps;
}

/* ---------- pH-down ---------- */

/* The carbonate hardness decides how much acid the water needs, its pH hardly tells. So the amount comes from the last real mix
   and grows with the liters. First a share of it, the rest while measuring. Reasons and numbers: docs/mischanleitung.md */
const ACID_FIRST = 0.8;
const ACID_CAREFUL = 0.5;
/* From these differences in µS/cm and pH on the water may not be the same any more. */
const WATER_EC_CHANGE = 100;
const WATER_PH_CHANGE = 0.5;
const acidMl = value => `${fmtN(value, value < 10 ? 1 : 0)} ml`;

/* Latest amount, entered in the guide or in a feed: {ml, liters, date, ec, ph} with the tap water of that day. Null when nothing was measured. */
function acidRef(ignoreId) {
  const own = get(WATER_ID), log = all('log').filter(({id, date, water}) => id !== ignoreId && water?.acid > 0 && water.acidL > 0 && date <= nowLocal()).sort(byDate)[0];
  const entered = own?.acid > 0 && {ml: own.acid, liters: own.acidL, date: own.acidAt, ec: own.acidEc, ph: own.acidPh};
  const used = log && {ml: log.water.acid, liters: log.water.acidL, date: log.date, ec: log.water.ecin, ph: log.water.phin};
  return entered && used ? used.date > entered.date ? used : entered : entered || used || null;
}

/* Tap water pH measured in the guide, only for a feed on the same day. */
const freshPh = () => { const own = get(WATER_ID); return own?.phAt?.slice(0, 10) === ymd() ? own.ph : null; };

/* What differs from the water of the last amount, empty when it is the same or unknown. */
function waterChange(ref, {ec, ph}) {
  return [ref.ec != null && ec != null && Math.abs(ec - ref.ec) >= WATER_EC_CHANGE && `EC ${fmtN(ec, 0)} statt ${fmtN(ref.ec, 0)}`,
    ref.ph != null && ph != null && Math.abs(ph - ref.ph) >= WATER_PH_CHANGE - 1e-9 && `pH ${fmtN(ph, 1)} statt ${fmtN(ref.ph, 1)}`].filter(Boolean).join(' und ');
}

/* Amount for the first step and the rest for the last one. */
function acidPlan(liters, water) {
  const ref = acidRef();
  if (!ref) return null;
  const total = ref.ml / ref.liters * liters, changed = waterChange(ref, water), first = total * (changed ? ACID_CAREFUL : ACID_FIRST);
  return {ref, total, first, rest: total - first, changed};
}
const acidDose = acid => acid ? [[{name: 'pH-Minus', amount: acidMl(acid.first)}]] : [];
const acidHint = acid => `${!acid ? 'Die gebrauchten ml danach im Eintrag notieren, dann steht hier beim nächsten Mal die Menge.' :
  acid.changed ? `Dein Wasser ist anders als bei der letzten Messung (${acid.changed}). Deshalb erst die Hälfte von ${acidMl(acid.total)}, dann messen.` :
  `${fmtN(ACID_FIRST * 100)} % von ${acidMl(acid.total)}. Gemessen am ${fmtShort(acid.ref.date)}: ${acidMl(acid.ref.ml)} auf ${fmtN(acid.ref.liters)} L. Mit anderem pH-Minus neu messen.`} ${MIX_SAFETY}`;
const acidRest = acid => acid ? `Rechnerisch fehlen noch etwa ${acidMl(acid.rest)} pH-Minus. In kleinen Schritten zugeben und jedes Mal messen.` : '';

/* ---------- Overlay with steps to tick off ---------- */

/* Half a day, so a break or midnight does not reset the list, but the next feed starts fresh. */
const MIX_TICKS = 'gwj.mixSteps';
const TICK_AGE = 12 * 60 * 60 * 1000;
function readTicks(key) {
  try {
    const saved = JSON.parse(ls.get(MIX_TICKS));
    return new Set(saved?.key === key && Date.now() - saved.at < TICK_AGE ? saved.done : []);
  } catch (error) { return new Set(); }
}
const saveTicks = (key, ticks) => ls.set(MIX_TICKS, ticks.size ? JSON.stringify({key, at: Date.now(), done: [...ticks]}) : null);

function mixStepHTML(step, index) {
  const dose = ({name, amount, range}) => `<b>${amount}</b> ${esc(name)}${range ? ` <small>(${range} g)</small>` : ''}`;
  return `<li><button type="button" class="mix-step" data-mix-step="${index}"><span class="mix-mark" aria-hidden="true"></span><span class="mix-body">${
    (step.doses || []).map(options => `<span class="mix-dose">${options.map(dose).join(' <small>oder</small> ')}</span>`).join('')}${
    step.target ? `<span class="mix-dose mix-target"><b>${step.target}</b></span>` : ''}<span class="mix-text">${esc(step.text)}</span>${
    step.hint ? `<span class="mix-hint small">${step.hint}</span>` : ''}</span></button></li>`;
}

/* Stays on top of an open entry form, so nothing typed there is lost. water is the tap water {ec, ph}, onWater keeps changed values.
   view(liters, water) returns {key, lead, steps}. */
function openGuide({title, tank, controls = '', water, onWater, view, more = '', action, onAction}) {
  const field = (label, name, value, hint = '') => `<label class="field"><span>${label}</span><input name="${name}" type="number" inputmode="decimal" min="0" step="any" value="${value ?? ''}" placeholder="${hint}"></label>`;
  const shownAcid = () => { const ref = acidRef(); return ref ? Math.round(ref.ml / ref.liters * tank * 10) / 10 : null; };
  water = {ec: waterEc(), ph: freshPh(), ...water};
  const o = openOverlay(`<div class="shead"><span class="mix-side"></span><b>${title}</b><button class="btn primary" data-x>Fertig</button></div><div class="sbody"><div class="in mix">
    ${controls}<div data-mix-lead></div>
    <div class="grid2 mix-fields">${field('Ich mische (Liter)', 'mixliters', tank)}${onWater ? field('Ausgangs-EC (µS)', 'mixwater', water.ec) + field('Ausgangs-pH', 'mixph', water.ph, 'optional') : ''}${field(`pH-Minus (ml je ${fmtN(tank)} L)`, 'mixacid', shownAcid(), 'noch keine Messung')}</div><div data-mix-water aria-live="polite"></div>
    <ol class="mix-steps" data-mix-list></ol>
    <button type="button" class="mix-link small" data-mix-reset>Von vorn beginnen</button>
    ${action ? `<button type="button" class="btn primary block" data-mix-action>${action}</button>` : ''}
    ${more}</div></div>`);
  let liters = tank, key, ticks;
  const mark = () => {
    $$('[data-mix-step]', o).forEach((button, index) => {
      const done = ticks.has(index);
      button.setAttribute('aria-pressed', done);
      $('.mix-mark', button).textContent = done ? '✓' : index + 1;
    });
    $('[data-mix-reset]', o).hidden = !ticks.size;
  };
  const draw = () => {
    const current = view(liters, water);
    key = `${current.key}|${liters}`;
    ticks = readTicks(key);
    $('[data-mix-lead]', o).innerHTML = current.lead;
    $('[data-mix-water]', o).innerHTML = current.water || '';
    $('[data-mix-list]', o).innerHTML = current.steps.map(mixStepHTML).join('');
    mark();
  };
  $('[name=mixliters]', o).oninput = event => {
    const value = num(event.target.value);
    if (value > 0) { liters = value; draw(); }
  };
  const waterField = $('[name=mixwater]', o);
  if (waterField) {
    waterField.oninput = () => {
      const value = num(waterField.value);
      if (value == null || !validFeedValue(value) || waterUnitWrong(value)) return;
      water.ec = value;
      draw();
    };
    waterField.onchange = () => {
      if (waterUnitWrong(num(waterField.value))) toast('Bitte in µS/cm eintragen, also 500 statt 0,5');
      waterField.value = water.ec;
      onWater({ec: water.ec});
    };
    const phField = $('[name=mixph]', o), readPh = () => { const value = num(phField.value); return !phField.validity.badInput && validFeedValue(value, 14); };
    phField.oninput = () => { if (readPh()) { water.ph = num(phField.value); draw(); } };
    phField.onchange = () => {
      if (!readPh()) { toast('Ausgangs-pH muss zwischen 0 und 14 liegen'); phField.value = water.ph ?? ''; return; }
      onWater({ph: water.ph});
    };
  }
  /* Empty removes the entered amount, then the last feed counts again. */
  const acidField = $('[name=mixacid]', o);
  acidField.onchange = () => {
    const value = num(acidField.value);
    if (acidField.validity.badInput || !validFeedValue(value)) toast('pH-Minus muss bei 0 oder höher liegen');
    else saveWater(value > 0 ? {acid: value, acidL: tank, acidAt: nowLocal(), acidEc: water.ec, acidPh: water.ph ?? null} : {acid: null});
    acidField.value = shownAcid() ?? '';
    draw();
  };
  $('[data-mix-list]', o).onclick = event => {
    const button = event.target.closest('[data-mix-step]');
    if (!button) return;
    const index = Number(button.dataset.mixStep);
    if (!ticks.delete(index)) ticks.add(index);
    saveTicks(key, ticks);
    mark();
  };
  $('[data-mix-reset]', o).onclick = () => { ticks.clear(); saveTicks(key, ticks); mark(); $('[data-mix-step]', o)?.focus(); };
  if (action) $('[data-mix-action]', o).onclick = () => { closeOverlay(o); onAction?.(); };
  draw();
  return {o, draw};
}
const mixDetails = (title, items) => items.length ? `<details class="mix-more"><summary>${title}</summary><ul>${items.map(item => `<li>${item}</li>`).join('')}</ul></details>` : '';

/* From the tent or the entry form, which keeps its chosen stage. The plan page and the article have no tent of their own:
   there the tents with this plan come first, because their strength may differ from 100 %. */
const keepWater = ({ec, ph}) => ec !== undefined ? setWaterEc(ec) : saveWater({ph, phAt: nowLocal()});
function openMixing(envId, {planId, stageKey, fromForm, water, onWater = keepWater} = {}) {
  let env = get(envId), stage;
  const plan = planId ? get(planId) : planOf(env), stages = plan?.stages || [];
  const tents = env ? [] : envs().filter(tent => tent.planId === plan?.id && envStage(tent)?.raw);
  const choose = (tent, key) => { env = tent; stage = stages.find(item => item.key === key) || env && envStage(env)?.raw; };
  if (env) choose(env, stageKey);
  else choose(tents[0], tents.length ? null : stages[0]?.key);
  const options = (label, items) => items.length ? `<optgroup label="${label}">${items.map(([value, text]) => `<option value="${esc(value)}">${esc(text)}</option>`).join('')}</optgroup>` : '';
  const {o, draw} = openGuide({
    title: 'Mischanleitung', tank: plan?.tank || 40,
    controls: envId || !stages.length ? '' : `<label class="field mix-stage"><span>Mengen für</span><select data-mix-stage>${options('Zelte mit diesem Plan', tents.map(tent => [`tent:${tent.id}`, tent.name]))}${options('Stufen bei 100 % Stärke', stages.map(item => [`stage:${item.key}`, item.name]))}</select></label>`,
    water: water ? {...water, ec: water.ec ?? waterEc(plan)} : {ec: waterEc(plan), ph: freshPh()}, onWater: stages.length ? onWater : null,
    view: (liters, water) => {
      const pct = planPct(env), scaled = stage && waterStage(plan, scaleStage(plan, stage, pct), water.ec);
      const place = env ? [`<b data-user-text>${esc(env.name)}</b>`, stage && esc(stage.name), stage && pct !== 100 && `<span class="nowrap">Stärke ${pct} %</span>`].filter(Boolean).join(' · ') : '';
      return {key: [env?.id, plan?.id, stage?.key, pct].join('|'), steps: mixSteps({plan, stage: scaled, liters, env, acid: acidPlan(liters, water)}), water: waterNoteHTML(scaled),
        lead: `${place ? `<p>${place}</p>` : ''}<p class="small muted">${scaled ? `Ziel: EC ${rng(scaled.ec, ' µS', 0)} · pH ${rng(scaled.ph, '', 1)}` : plan ? 'Für diese Phase hat der Plan keine Stufe.' : 'Mit einem Düngeplan am Zelt stehen hier auch die Mengen.'}</p>`};
    },
    more: mixDetails('Warum diese Reihenfolge?', MIX_REASONS) + mixDetails('Regeln aus dem Plan', (plan?.rules || []).map(esc)),
    action: fromForm ? 'Zurück zum Eintrag' : envId ? 'Düngen eintragen' : '',
    onAction: fromForm ? null : () => editLog({envId, acts: ['feed']}),
  });
  const select = $('[data-mix-stage]', o);
  if (select) select.onchange = () => {
    const [kind, ...rest] = select.value.split(':'), id = rest.join(':');
    choose(kind === 'tent' ? get(id) : null, kind === 'stage' ? id : null);
    draw();
  };
}

/* ---------- Flushing ---------- */

/* „11 L“, „11L“, „11-L-Topf“ and a bare „11“ are liters, „30 cm“ is not. */
function potLiters(text) {
  const match = /^\s*(\d+(?:[.,]\d+)?)\s*$|(\d+(?:[.,]\d+)?)[\s-]*(?:l|liter)\b/i.exec(text || '');
  return match ? num(match[1] || match[2]) : null;
}

/* Average and total size of all pots in liters, 0 when no size is known. Pots without a size count like the average of the others. */
function potVolume(env) {
  const plants = growingPlants(env.id), sizes = plants.map(plant => potLiters(plant.pot)).filter(size => size > 0);
  const size = sizes.length ? sizes.reduce((sum, value) => sum + value, 0) / sizes.length : 0;
  return {pots: plants.length, size, total: size * plants.length, mixed: new Set(sizes).size > 1};
}

/* Liters for all pots and, when they are the same size, for each of them. */
function flushVolume(env) {
  const {pots, size, total, mixed} = potVolume(env), step = total < 40 ? 1 : 10;
  return total ? {pots, liters: FLUSH_SHARE.map(share => Math.max(step, Math.round(total * share / step) * step)),
    each: mixed ? null : FLUSH_SHARE.map(share => Math.round(size * share * 2) / 2)} : null;
}

/* Flush mix for one full tank. Suggestion: the calcium product and Epsom salt of the plan, otherwise its feed weakened to about the same EC.
   plan.flush replaces single values, 0 leaves a product out. Like the stages, the amounts belong to the tap water of the plan: with other water the EC of the mix stays
   and the products fill up the rest, water says by how much. ec is null when it cannot be estimated, then nothing is converted. open means that no amounts are known. */
function flushMix(plan, stage, water = waterEc(plan)) {
  const products = flushProducts(plan), own = plan?.flush || {}, tank = plan?.tank || FLUSH_TANK, base = plan?.baseEc ?? DEF_ECIN;
  const salt = name => FLUSH_SALTS.find(item => item.match.test(name)), feed = item => item?.ec ? middle(item.ec) - base : 0;
  const calcium = products.find(name => salt(name)?.calcium), epsom = products.find(name => salt(name) && !salt(name).calcium);
  const weak = calcium ? null : feed(stage) > 0 ? stage : (plan.stages || []).filter(item => feed(item) > 0).sort((a, b) => feed(a) - feed(b))[0];
  const share = weak ? Math.min(1, FLUSH_FEED / feed(weak)) : 0;
  const suggested = name => calcium ? [calcium, epsom].includes(name) ? salt(name).dose * tank : 0 : weak?.amounts?.[name]?.[0] != null ? middle(weak.amounts[name]) * share : 0;
  const items = products.map(name => ({name, dose: own.amounts?.[name] ?? roundGram(suggested(name))})).filter(item => item.dose > 0);
  const changed = products.some(name => own.amounts?.[name] != null), known = (calcium || changed) && items.every(item => salt(item.name));
  const added = known ? items.reduce((sum, item) => sum + item.dose / tank * salt(item.name).ec, 0) : changed ? NaN : weak ? feed(weak) * share : FLUSH_FEED;
  const goal = own.ec ?? (Number.isNaN(added) ? null : Math.round((base + added) / 50) * 50), mix = {tank, items, ec: goal, open: !items.length && !changed};
  if (water == null || water === base || waterUnitWrong(water) || goal == null) return mix;
  if (!items.length || goal <= base || plan && plan.baseEc == null) return {...mix, ec: own.ec ?? Math.round((water + added) / 50) * 50};
  const factor = Math.max(0, (goal - water) / (goal - base));
  return {...mix, items: items.map(item => ({...item, dose: roundGram(item.dose * factor)})).filter(item => item.dose > 0), ec: factor ? goal : Math.round(water / 50) * 50, water: {ec: water, base, factor}};
}
const flushProducts = plan => inMixOrder(plan?.products?.length ? plan.products : FLUSH_PRODUCTS);
/* The mix as written in the plan, without converting it to the tap water. */
const plainFlushMix = plan => flushMix(plan, null, plan?.baseEc ?? DEF_ECIN);
function flushWaterHTML(mix, typed) {
  const {ec, base, factor} = mix.water || {}, percent = Math.round(Math.abs(factor - 1) * 100);
  const text = waterUnitWrong(typed) ? waterNote(null, typed) : !mix.water ? '' : !factor ? `Das Wasser hat mit ${ecText(ec)} schon so viel EC wie die Spülmischung. Bitte weicheres Wasser zumischen.` :
    `Wasser ${ecText(Math.abs(ec - base))} ${ec > base ? 'über' : 'unter'} dem Plan (${fmtN(base, 0)}), deshalb ${percent ? percent + ' % ' : 'etwas '}${ec > base ? 'weniger' : 'mehr'} Dünger. Der EC der Mischung bleibt.`;
  return text ? `<p class="small water-note" data-water-note>${text}</p>` : '';
}
/* „4 g Bittersalz und 12 g Athena Core auf 40 L“ */
const flushText = plan => flushMixText(plainFlushMix(plan));
function flushMixText({tank, items, open}) {
  const doses = items.map(({name, dose}) => `${gramText(dose)} ${name}`), last = doses.pop();
  const mix = doses.length ? `${doses.join(', ')} und ${last}` : last || (open ? 'Stark verdünnter Dünger' : 'Nur Wasser');
  return `${mix} auf ${fmtN(tank)} L`.replace(/(\d) (g|L)\b/g, '$1\u00a0$2');
}
const roundGram = value => value < 1 ? Math.round(value * 100) / 100 : Math.round(value * 10) / 10;

function flushSteps({mix, liters, limit, over, each, acid}) {
  const last = mix.items.length - 1, cup = index => `${index && index === last ? 'Zuletzt in' : 'In'} einem eigenen Becher lösen, in den Tank geben und umrühren.`;
  return [
    {doses: acidDose(acid), text: `Tank mit etwa ${rng([liters * .8, liters * .875], ' L')} Wasser füllen. Den größten Teil des pH-Minus zugeben, bis etwa pH 6, und umrühren.`, hint: acidHint(acid)},
    ...mix.items.map(({name, dose}, index) => ({doses: [[{name, amount: gramText(dose * liters / mix.tank)}]], text: cup(index)})),
    ...(mix.open ? [{text: 'Den Dünger aus dem Plan in kleinen Mengen zugeben, Calcium zuletzt.'}] : []),
    {target: `${mix.ec == null ? '' : `EC etwa ${ecText(mix.ec)} · `}pH ${fmtN(DEF_PH)}`, text: `Auf ${fmtN(liters)} L auffüllen, EC messen und pH einstellen.`, hint: acidRest(acid)},
    {target: each ? `Etwa ${rng(each, ' L')} je Topf` : `Etwa ${rng(FLUSH_SHARE, ' L')} je Liter Topf`, text: 'Topf für Topf langsam und in Portionen gießen. Ablaufendes Wasser gleich absaugen.'},
    {target: limit ? `Drain-EC unter ${ecText(limit)}` : `Drain-EC höchstens ${ecText(over)} über der letzten Gabe`, text: 'Frischen Drain direkt unter dem Topf auffangen und messen. Weitergießen, bis der Wert passt.'},
  ];
}

const flushMixOf = (env, water) => flushMix(planOf(env), env && envStage(env)?.raw, water);
const flushRows = mix => mix.items.map(item => ({...item, unit: 'g/Tank'}));
const flushEntry = envId => ({envId, acts: ['feed'], mixName: FLUSH_NAME, nutrients: flushRows(flushMixOf(get(envId)))});

/* „Spülen“ as an action of its own: in the entry form, in the plus menu and among the quick actions. Saved as a feed with the name of the mix. */
const FLUSH_ACT = {k: 'flush', l: 'Spülen', i: '💧'};
function startFlush({envId, plantIds, date} = {}) {
  /* Without a tent in view the one that needs it, otherwise the first one with growing plants */
  if (envId === undefined) {
    const tents = envs().filter(env => env.kind !== 'dry' && !isDomeEnv(env));
    envId = (tents.find(needsFlush) || tents.find(env => growingPlants(env.id).length) || tents[0])?.id;
    if (!envId) return toast('Lege zuerst ein Growzelt an');
  }
  editLog({...flushEntry(envId), plantIds: plantIds?.length ? plantIds : undefined, date});
}

/* Block of the entry form with the mix for the typed tap water. Amounts that differ, changed by hand or saved earlier, are only replaced with the button. */
function flushCard(env, water, rows) {
  const plan = planOf(env), mix = flushMixOf(env, water), names = flushProducts(plan), volume = env && flushVolume(env);
  const amounts = list => list.filter(({name}) => names.includes(name)).map(({name, dose, unit}) => `${name}|${dose}|${unit}`).sort().join();
  const differs = !mix.open && amounts(rows) !== amounts(flushRows(mix));
  return `<div class="card flush-card" data-flush-card><p class="small"><b>💧 Spülmischung</b> <span class="muted">${plan ? `· aus dem Plan „<span data-user-text>${esc(plan.name)}</span>“` : '· Standardmischung ohne Plan'}</span></p>
    <p class="small" data-flush-mix>${differs ? `Für <span class="nowrap">Ausgangs-EC ${fmtN(water, 0)}</span> wären es ` : ''}${esc(flushMixText(mix))}${mix.ec == null ? '' : `, <span class="nowrap">EC etwa ${ecText(mix.ec)}</span>`}.</p>
    ${volume ? `<p class="small muted">Rechne mit etwa ${rng(volume.liters, ' L', 0)} für ${volume.pots === 1 ? 'einen Topf' : `${volume.pots} Töpfe`}.</p>` : ''}
    <div class="plan-actions">${differs ? '<button type="button" class="btn" data-flush-fill>Mengen umrechnen</button>' : ''}<button type="button" class="btn" data-flush-guide>Spülanleitung</button></div></div>`;
}

/* What follows the flush: back to the plan, not stronger than before. */
const flushAfter = (env, plan, drain) => [
  'Den Drain-EC im Eintrag bei „Runoff EC“ notieren. Das Zelt zeigt dann, ob es reicht.',
  `Die nächste Gabe wieder ${env && envStage(env)?.raw ? `laut Plan mit „${esc(envStage(env).raw.name)}“` : plan ? 'laut Plan' : 'normal'} mischen, aber nicht stärker als ${drain?.base ? `<span class="nowrap">EC ${fmtN(drain.base, 0)}</span>` : 'vor dem Spülen'}.`,
  'Bei jeder Gabe 15–20 % unten ablaufen lassen, damit sich nicht wieder Salz sammelt.',
];

/* From the tent, the entry form, the plan page and the article. Without a tent the limit stays relative to the last feed. */
function openFlush(envId, {planId, drain, onUse, fromForm, water, onWater = keepWater} = {}) {
  const env = get(envId), plan = planId ? get(planId) : planOf(env), volume = env && flushVolume(env);
  drain ||= env && drainState(env);
  openGuide({
    title: 'Spülanleitung', tank: plan?.tank || FLUSH_TANK, onWater,
    water: {ph: freshPh(), ...water, ec: water?.ec ?? waterEc(plan)},
    view: (liters, water) => {
      const mix = env ? flushMixOf(env, water.ec) : flushMix(plan, null, water.ec);
      const tanks = volume?.liters.map(value => Math.max(1, Math.round(value / liters)));
      return {key: ['flush', envId, plan?.id].join('|'), steps: flushSteps({mix, liters, limit: drain?.limit, over: flushLimit(plan), each: volume?.each, acid: acidPlan(liters, water)}), water: flushWaterHTML(mix),
        lead: `${env ? `<p><b data-user-text>${esc(env.name)}</b>${drain?.ec == null ? '' : ` · Drain-EC zuletzt ${ecText(drain.ec)}`}</p>` : ''}<p class="small muted">${plan ? `Mischung aus dem Plan „<span data-user-text>${esc(plan.name)}</span>“.` : 'Ohne Düngeplan am Zelt gilt die Standardmischung.'}${volume ? ` Rechne mit etwa ${rng(volume.liters, ' L', 0)} für ${volume.pots === 1 ? 'einen Topf' : `${volume.pots} Töpfe`}, also ${rng(tanks, '', 0)} ${tanks[1] === 1 ? 'Tank' : 'Tanks'}.` : ''} Das Spülen ersetzt ${env ? 'heute das Düngen' : 'eine normale Gabe'}.</p>`};
    },
    more: mixDetails('Was kommt danach?', flushAfter(env, plan, drain)) + mixDetails('So misst du den Drain-EC', DRAIN_STEPS) + mixDetails('Warum diese Reihenfolge?', MIX_REASONS),
    action: fromForm ? 'Zurück zum Eintrag' : onUse ? 'In den Eintrag übernehmen' : env ? 'Spülen eintragen' : '',
    onAction: fromForm ? null : onUse || (() => editLog(flushEntry(envId))),
  });
}

/* Section on the plan page. Tents with this plan that have to be flushed now come first. */
function flushSection(plan) {
  const mix = plainFlushMix(plan), tents = envs().filter(env => env.planId === plan.id && needsFlush(env)), same = value => value == null ? null : [value, value];
  const amounts = Object.fromEntries(mix.items.map(({name, dose}) => [name, same(dose)]));
  return `<div class="h2">Spülen bei hohem Drain-EC</div><div class="card drain-plan" data-flush-plan>
    <p class="small">Liegt der Drain-EC mehr als <b class="nowrap">${ecText(flushLimit(plan))}</b> über der Gabe, spülen statt düngen. ${flushLimit(plan) > DRAIN_RAISED ? `Ab ${fmtN(DRAIN_RAISED, 0)} darüber reichen <span class="nowrap">15–20 %</span> Ablauf und <span class="nowrap">10 %</span> weniger Stärke.` : ''}</p>
    ${amountTable({tank: mix.tank, products: Object.keys(amounts)}, {amounts, ec: same(mix.ec), ph: same(DEF_PH)}, calcL())}
    ${tents.map(env => `<p class="small" data-flush-now>${picsartIcon('water', '💧')}<span><b data-user-text>${esc(env.name)}</b> muss gespült werden, Drain-EC zuletzt ${ecText(drainState(env).ec)}.</span></p>${drainButton('Spülanleitung für dieses Zelt', invCall('openFlush', env.id))}`).join('') || drainButton('Spülanleitung', invCall('openFlush', null, {planId: plan.id}))}</div>`;
}

/* Own values in the plan form. draft() returns what is filled in so far. Empty fields keep the suggestion shown as placeholder,
   so it still fits after changes to products, tank or tap water. Returns a function that reads the values to store. */
function mountFlushFields(form, flush, draft) {
  const box = $('[data-flush-fields]', form), field = (label, attribute, value) => `<label class="field"><span>${label}</span><input type="number" inputmode="decimal" min="0" step="any" ${attribute} value="${value ?? ''}"></label>`;
  const read = () => {
    const amounts = Object.fromEntries($$('[data-flush-dose]', box).map(input => [input.dataset.flushDose, num(input.value)]).filter(([, dose]) => dose != null));
    const values = {amounts: Object.keys(amounts).length ? amounts : null, ec: num($('[data-flush-ec]', box).value), over: num($('[data-flush-over]', box).value)};
    return Object.values(values).some(value => value != null) ? Object.fromEntries(Object.entries(values).filter(([, value]) => value != null)) : null;
  };
  const suggest = plan => {
    const own = read(), mix = plainFlushMix({...plan, flush: null});
    $$('[data-flush-dose]', box).forEach(input => { input.placeholder = fmtN(mix.items.find(item => item.name === input.dataset.flushDose)?.dose || 0, 2); });
    $('[data-flush-ec]', box).placeholder = plainFlushMix({...plan, flush: {amounts: own?.amounts}}).ec ?? '';
    $('[data-flush-state]', form).textContent = own ? 'eigene Werte' : 'Vorschlag';
  };
  const draw = (plan, own) => {
    box.innerHTML = `<div class="grid2">${plan.products.map(name => field(`${esc(name)} (g)`, `data-flush-dose="${esc(name)}"`, own?.amounts?.[name])).join('')}${field('EC der Mischung (µS)', 'data-flush-ec', own?.ec)}${field('Spülen ab (µS über der Gabe)', `data-flush-over placeholder="${DRAIN_FLUSH}"`, own?.over)}</div>`;
    suggest(plan);
  };
  draw(draft(), flush);
  box.oninput = () => suggest(draft());
  form.addEventListener('change', event => {
    if (box.contains(event.target)) return;
    const plan = draft(), names = $$('[data-flush-dose]', box).map(input => input.dataset.flushDose);
    if (names.join('\n') === plan.products.join('\n')) suggest(plan); else draw(plan, read());
  });
  return read;
}

/* ---------- Knowledge article ---------- */

const DRAIN_STEPS = [
  'Beim Gießen eine saubere Schale unter den Topf stellen.',
  'Die ersten 50 ml auffangen, die unten herauskommen, und EC und pH messen.',
  'Mindestens drei Töpfe messen und vergleichen.',
  'Nicht aus der Wanne messen. Dort mischt sich altes Wasser dazu.',
];

function mixingArticle() {
  const numbered = items => `<ol class="know-list">${items.map(item => `<li>${item}</li>`).join('')}</ol>`;
  const guides = plans().filter(plan => plan.stages?.length), raised = fmtN(DRAIN_RAISED, 0), limit = fmtN(DRAIN_FLUSH, 0);
  const rows = (open, teaser) => guides.length ? `<div class="mix-plans">${guides.map(plan => `<button class="lrow" onclick="${invCall(open, null, {planId: plan.id})}"><span class="ico">${picsartIcon('plan', '📋')}</span><span class="grow1" data-user-text>${esc(plan.name)}${teaser ? `<span class="know-teaser">${esc(teaser(plan))}</span>` : ''}</span><span class="muted">›</span></button>`).join('')}</div>` : '';
  return `<div class="card know-lead"><b>Kurz gesagt</b><p>Erst Wasser, dann pH-Minus, dann die Pulver, Calcium zuletzt. Danach auffüllen, EC messen und den pH fein einstellen.</p></div>
    ${guides.length ? `<div class="h2">Mit Mengen aus deinem Plan</div>${rows('openMixing')}` : ''}
    <div class="h2">Reihenfolge</div><div class="card">${numbered(MIX_STEPS)}<p class="muted small">${MIX_SAFETY}</p></div>
    <div class="h2">Ausgangs-EC</div><div class="card"><p>Der Ziel-EC enthält das Leitungswasser. Hat dein Wasser mehr EC als im Plan angenommen, passt weniger Dünger hinein, bei weniger EC mehr. Trag den gemessenen Wert am Zelt oder in der Mischanleitung ein, dann rechnet die App die Gramm um. Der Ziel-EC bleibt gleich. Das gilt auch für die Spülmischung.</p></div>
    <div class="h2">Wie viel pH-Minus?</div><div class="card"><p>Entscheidend ist die Karbonathärte, denn sie fängt die Säure ab. Der Ausgangs-pH verrät davon fast nichts. Am genauesten ist deshalb deine eigene Messung: Trag beim Düngen die gebrauchten ml ein. Beim nächsten Mal rechnet die Mischanleitung sie auf deine Liter um. Gib erst 80 % davon zu, den Rest in kleinen Schritten mit dem Messgerät. Mit einem anderen pH-Minus neu messen.</p></div>
    <div class="h2">Warum so?</div><div class="card">${knowledgeList(MIX_REASONS)}</div>

    <div class="h2">Drain-EC messen</div><div class="card">${numbered(DRAIN_STEPS)}
      <dl><dt>Bis ${raised} über der Gabe</dt><dd>Passt, weiter wie bisher.</dd><dt>${raised} bis ${limit} darüber</dt><dd>15–20 % unten ablaufen lassen und 10 % schwächer mischen.</dd><dt>Mehr als ${limit} darüber</dt><dd>Spülen.</dd></dl>
      <p class="muted small">Werte in µS/cm. Das sind Richtwerte. Ab wann gespült wird, lässt sich in jedem Düngeplan ändern.</p></div>

    <div class="h2">Töpfe spülen</div><div class="card"><p>Eintragen kannst du es mit der Aktion „Spülen“, am Zelt, an der Pflanze oder über das Plus. Gespült wird mit einem sehr schwachen Dünger, der Calcium und Magnesium enthält. ${guides.length ? 'Die Mischung steht in jedem Düngeplan.' : `Dafür kommen ${flushText()}. Das ergibt einen EC von etwa ${fmtN(plainFlushMix().ec, 0)} bei pH ${fmtN(DEF_PH)}.`}</p>${numbered([
    'Mischen wie oben: Wasser, pH-Minus, Bittersalz, Calcium zuletzt.',
    'Topf für Topf langsam und in Portionen gießen. Ablaufendes Wasser gleich absaugen.',
    `Ein Topf ist fertig, wenn sein frischer Drain weniger als ${limit} über der letzten Gabe liegt.`,
    'Danach die nächsten Gaben nicht stärker mischen als vor dem Spülen.',
  ])}<p class="muted small">Rechne mit etwa 0,7 bis 1 L je Liter Topf. Bei 11-L-Töpfen sind das 7 bis 11 L je Topf. Das ist geschätzt, entscheidend ist der gemessene Drain-EC.</p></div>${rows('openFlush', flushText)}

    <div class="h2">Auf einen Plan umstellen</div><div class="card">${knowledgeList([
    `<b>In kleinen Schritten.</b> Pro Schritt etwa ${EC_STEP} bis ${EC_JUMP} mehr als bei der letzten Gabe. Ein plötzlicher Sprung kann die Pflanzen stressen.`,
    `<b>Mit dem Prozentregler am Zelt.</b> In der ersten Woche höchstens ${CHANGEOVER_PCT} %. Hat die letzte Gabe einen EC, schlägt das Zelt die passende Stärke vor.`,
    '<b>Nach zwei bis drei Gaben erhöhen</b>, wenn die Blätter gesund sind und der Drain-EC passt.',
    '<b>Die Stufe an die Pflanzen anpassen.</b> Sind sie langsamer oder schneller als der Kalender, am Zelt unter „Stufe“ eine andere wählen. Mit der nächsten Phase läuft sie wieder nach Datum.',
  ])}</div>
    <div class="h2">Weiterlesen</div><div>${knowledgeRows(['messgeraete'])}</div>

    <details class="card know-sources"><summary><span class="grow1">Quellen</span></summary>${knowledgeList([
    `Säure vor den Nährsalzen: ${knowledgeLink('https://multisite-assets.icl-growingsolutions.com/wp-content/uploads/sites/26/2024/05/06063602/Mischen-Nahrsalze-Part-2_neu.pdf', 'ICL, Hersteller von Peters')}`,
    `Calcium getrennt von Sulfat und Phosphat: ${knowledgeLink('https://assets.test.icl-growingsolutions.com/wp-content/uploads/sites/26/2024/05/10113208/Mischen-Nahrsalze-Part-1-2.pdf', 'ICL')} und ${knowledgeLink('https://extension.missouri.edu/publications/g6984', 'University of Missouri')}`,
    `Ausfällung über pH 7: ${knowledgeLink('https://core.ac.uk/download/322412202.pdf', 'Nutrient Solutions for Hydroponic Systems')}`,
    `Drain auffangen: ${knowledgeLink('https://ncagr.gov/ncsu-pour-through-extraction-procedure/download', 'NC State University')}`,
    `EC schrittweise erhöhen: ${knowledgeLink('https://sensiseeds.com/en/blog/electrical-conductivity-ec-in-cannabis-cultivation', 'Sensi Seeds')} und ${knowledgeLink('https://www.zamnesia.com/us/grow-weed/346-cannabis-ec-pmm-explained', 'Zamnesia')}`,
    `Menge zum Spülen: ${knowledgeLink('https://www.hanf-magazin.com/growing/indoor-growing/warum-steigt-der-ec-wert-im-drainwasser/', 'Hanf-Magazin')} und ${knowledgeLink('https://cagardenweb.ucanr.edu/Houseplants/Soluble_Salts/', 'University of California')}. Beide nennen zum vollständigen Durchspülen 1 bis 2 L je Liter Topf. Hier geht es nur darum, wieder unter die Grenze zu kommen.`,
    `Schwacher Dünger statt klarem Wasser: ${knowledgeLink('https://floraflex.com/blogs/floraflex-media/salt-buildup-coco-rockwool-dryback-fix', 'FloraFlex')} und ${knowledgeLink('https://learn.hydrobuilder.com/growing-in-coco/', 'Hydrobuilder')}, beides Händler. ${knowledgeLink('https://www.canna-uk.com/using_canna_coco', 'CANNA')} spült Coco auch mit angesäuertem Wasser.`,
    `Drain-Ziele von Athena: ${knowledgeLink('https://cdn.shopify.com/s/files/1/0910/5912/6550/files/Athena_Pro_And_Blended_Hand_Watering_SOP.pdf?v=1740548816', 'Anleitung des Herstellers')}. In der Blüte sind es das 1,3- bis 2,3-Fache der Gabe. Mit den schwächeren Gaben im Athena-Plan landet man ungefähr an derselben Grenze wie hier.`,
  ])}<p class="muted small">Eine Spülmischung für zwischendurch war bei den Herstellern von Peters und Athena nicht zu finden. Die Mengen in den Plänen sind gerechnet.</p></details>
    <p class="muted small know-date">Stand 25.12.2026</p>`;
}
