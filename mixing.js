/* Mixing guide, flushing and the drain check behind it.
   Grams, target EC and the wording of the steps come from the feeding plan, nothing extra is stored.
   Sources and the estimate for the flush volume: docs/mischanleitung.md */

/* Drain EC above the EC of the feed in µS/cm, the same limits as in the rules of both plans. */
const DRAIN_RAISED = 500;
const DRAIN_FLUSH = 1500;
const DRAIN_DAYS = 14;

/* A weak feed with its own name, so the diary needs no extra field. The strength of the tent does not change it. */
const FLUSH_NAME = 'Spülmischung';
const FLUSH_TANK = 40;
const FLUSH_PRODUCTS = {'Bittersalz': 4, 'Athena Core': 12};
const FLUSH_EC = 900;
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
function drainState(env) {
  if (!env || env.kind === 'dry' || isDomeEnv(env)) return null;
  const logs = recentLogs(env), repotted = logs.find(log => (log.acts || []).includes('transplant'))?.date || '';
  const feeds = logs.filter(log => isFeed(log) && log.date >= repotted);
  const reading = feeds.find(log => log.water?.rec != null), flush = feeds.find(isFlush);
  const latest = flush && (!reading || flush.date > reading.date) ? flush : reading;
  if (!latest) return null;
  const given = feeds.find(log => !isFlush(log) && feedEc(log) != null && log.date <= latest.date) || latest, base = feedEc(given);
  const drain = {log: latest, ec: latest.water?.rec, base, planned: given.water?.ec == null, limit: base == null ? null : base + DRAIN_FLUSH, flushed: isFlush(latest)};
  if (latest !== reading) return {...drain, state: feeds[0] === latest ? 'missing' : 'unmeasured'};
  if (base == null) return null;
  const over = drain.ec - base;
  if (over > DRAIN_FLUSH) return {...drain, state: 'flush'};
  if (drain.flushed) return {...drain, state: feeds[0] === latest ? 'flushed' : 'fine'};
  return {...drain, state: over >= DRAIN_RAISED ? 'raised' : 'fine'};
}
const needsFlush = env => drainState(env)?.state === 'flush';

/* One line on the overview card, only while the pots have to be flushed. */
function drainLine(env) {
  const drain = drainState(env);
  return drain?.state === 'flush' ? `<div class="drain-line small" data-drain-line>${picsartIcon('water', '💧')}<span><b>Spülen nötig:</b> <span class="nowrap">Drain-EC ${ecText(drain.ec)}</span></span></div>` : '';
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
  return drain?.state === 'raised' ? `<p class="small drain-hint">${drainReading(drain)} Heute 15–20 % unten ablaufen lassen und 10 % schwächer mischen.</p>` : '';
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

/* Plans without own steps: every product on its own, calcium last. */
function defaultSteps(plan) {
  const rank = name => /core|calc|kalk|cal-?mag/i.test(name) ? 2 : /bittersalz|epsom|magnesiumsulfat/i.test(name) ? 1 : 0;
  return [...MIX_STEPS.slice(0, 2), ...[...(plan.products || [])].sort((a, b) => rank(a) - rank(b)).map(name => `${name} ${OWN_CUP}`), ...MIX_STEPS.slice(5)];
}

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
function mixSteps({plan, stage, liters, env}) {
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
  const acid = find(/pH-Minus/i), check = find(/Gesamt-EC|Zielbereich|Ziel-EC/i);
  if (acid) acid.hint = MIX_SAFETY;
  if (check && stage?.ec) check.target = `Ziel-EC ${rng(stage.ec, ' µS', 0)}`;
  return steps;
}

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
    step.target ? `<span class="mix-dose"><b>${step.target}</b></span>` : ''}<span class="mix-text">${esc(step.text)}</span>${
    step.hint ? `<span class="mix-hint small">${step.hint}</span>` : ''}</span></button></li>`;
}

/* Stays on top of an open entry form, so nothing typed there is lost. view(liters) returns {key, lead, steps}. */
function openGuide({title, tank, controls = '', view, more = '', action, onAction}) {
  const o = openOverlay(`<div class="shead"><span class="mix-side"></span><b>${title}</b><button class="btn primary" data-x>Fertig</button></div><div class="sbody"><div class="in mix">
    ${controls}<div data-mix-lead></div>
    <label class="mix-amount"><span class="grow1">Ich mische</span><input name="mixliters" type="number" inputmode="decimal" min="1" step="any" value="${tank}"><span>Liter</span></label>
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
    const current = view(liters);
    key = `${current.key}|${liters}`;
    ticks = readTicks(key);
    $('[data-mix-lead]', o).innerHTML = current.lead;
    $('[data-mix-list]', o).innerHTML = current.steps.map(mixStepHTML).join('');
    mark();
  };
  $('[name=mixliters]', o).oninput = event => {
    const value = num(event.target.value);
    if (value > 0) { liters = value; draw(); }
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
function openMixing(envId, {planId, stageKey, fromForm} = {}) {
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
    view: liters => {
      const pct = planPct(env), scaled = stage && scaleStage(plan, stage, pct);
      const place = env ? [`<b data-user-text>${esc(env.name)}</b>`, stage && esc(stage.name), stage && pct !== 100 && `<span class="nowrap">Stärke ${pct} %</span>`].filter(Boolean).join(' · ') : '';
      return {key: [env?.id, plan?.id, stage?.key, pct].join('|'), steps: mixSteps({plan, stage: scaled, liters, env}),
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

/* Liters for all pots. Pots without a size count like the average of the others. */
function flushVolume(env) {
  const pots = growingPlants(env.id), sizes = pots.map(plant => potLiters(plant.pot)).filter(size => size > 0);
  if (!sizes.length) return null;
  const total = sizes.reduce((sum, size) => sum + size, 0) / sizes.length * pots.length, step = total < 40 ? 1 : 10;
  return {pots: pots.length, liters: FLUSH_SHARE.map(share => Math.max(step, Math.round(total * share / step) * step))};
}

function flushSteps(liters, limit) {
  const dose = name => [[{name, amount: gramText(FLUSH_PRODUCTS[name] * liters / FLUSH_TANK)}]];
  return [
    {text: `Tank mit etwa ${rng([liters * .8, liters * .875], ' L')} Wasser füllen. Den größten Teil des pH-Minus zugeben, bis etwa pH 6, und umrühren.`, hint: MIX_SAFETY},
    {doses: dose('Bittersalz'), text: 'In einem eigenen Becher lösen, in den Tank geben und umrühren.'},
    {doses: dose('Athena Core'), text: 'Zuletzt in einem eigenen Becher lösen, in den Tank geben und umrühren.'},
    {target: `EC etwa ${ecText(FLUSH_EC)} · pH ${fmtN(DEF_PH)}`, text: `Auf ${fmtN(liters)} L auffüllen, EC messen und pH einstellen.`},
    {text: 'Topf für Topf langsam und in Portionen gießen. Ablaufendes Wasser gleich absaugen.'},
    {target: `Drain-EC unter ${ecText(limit)}`, text: 'Frischen Drain direkt unter dem Topf auffangen und messen. Weitergießen, bis der Wert passt.'},
  ];
}
const flushEntry = envId => ({envId, acts: ['feed'], mixName: FLUSH_NAME, nutrients: Object.entries(FLUSH_PRODUCTS).map(([name, dose]) => ({name, dose, unit: 'g/Tank'}))});

function openFlush(envId, onUse) {
  const env = get(envId), drain = drainState(env);
  if (!drain?.limit) return toast('Dafür fehlt eine Düngung mit EC und Runoff EC');
  const volume = flushVolume(env);
  openGuide({
    title: 'Spülanleitung', tank: FLUSH_TANK,
    view: liters => {
      const tanks = volume?.liters.map(value => Math.max(1, Math.round(value / liters)));
      return {key: `flush|${envId}`, steps: flushSteps(liters, drain.limit),
        lead: `<p><b data-user-text>${esc(env.name)}</b>${drain.ec == null ? '' : ` · Drain-EC zuletzt ${ecText(drain.ec)}`}</p><p class="small muted">${volume ? `Rechne mit etwa ${rng(volume.liters, ' L', 0)} für ${volume.pots === 1 ? 'einen Topf' : `${volume.pots} Töpfe`}, also ${rng(tanks, '', 0)} ${tanks[1] === 1 ? 'Tank' : 'Tanks'}.` : 'Rechne mit bis zu 1 L je Liter Topf.'} Das Spülen ersetzt heute das Düngen.</p>`};
    },
    more: mixDetails('So misst du den Drain-EC', DRAIN_STEPS) + mixDetails('Warum diese Reihenfolge?', MIX_REASONS),
    action: onUse ? 'In den Eintrag übernehmen' : 'Spülen eintragen', onAction: onUse || (() => editLog(flushEntry(envId))),
  });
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
  return `<div class="card know-lead"><b>Kurz gesagt</b><p>Erst Wasser, dann pH-Minus, dann die Pulver, Calcium zuletzt. Danach auffüllen, EC messen und den pH fein einstellen.</p></div>
    ${guides.length ? `<div class="h2">Mit Mengen aus deinem Plan</div><div>${guides.map(plan => `<button class="lrow" onclick="${invCall('openMixing', null, {planId: plan.id})}"><span class="ico">${picsartIcon('plan', '📋')}</span><span class="grow1" data-user-text>${esc(plan.name)}</span><span class="muted">›</span></button>`).join('')}</div>` : ''}
    <div class="h2">Reihenfolge</div><div class="card">${numbered(MIX_STEPS)}<p class="muted small">${MIX_SAFETY}</p></div>
    <div class="h2">Warum so?</div><div class="card">${knowledgeList(MIX_REASONS)}</div>

    <div class="h2">Drain-EC messen</div><div class="card">${numbered(DRAIN_STEPS)}
      <dl><dt>Bis ${raised} über der Gabe</dt><dd>Passt, weiter wie bisher.</dd><dt>${raised} bis ${limit} darüber</dt><dd>15–20 % unten ablaufen lassen und 10 % schwächer mischen.</dd><dt>Mehr als ${limit} darüber</dt><dd>Spülen.</dd></dl>
      <p class="muted small">Werte in µS/cm. Die Grenzen sind Richtwerte aus den Düngeplänen.</p></div>

    <div class="h2">Töpfe spülen</div><div class="card"><p>Auf ${FLUSH_TANK} L kommen ${Object.entries(FLUSH_PRODUCTS).map(([name, dose]) => `${dose} g ${name}`).join(' und ')}. Das ergibt einen EC von etwa ${FLUSH_EC} bei pH ${fmtN(DEF_PH)}, also einen sehr schwachen Dünger mit Calcium und Magnesium.</p>${numbered([
    'Mischen wie oben: Wasser, pH-Minus, Bittersalz, Core zuletzt.',
    'Topf für Topf langsam und in Portionen gießen. Ablaufendes Wasser gleich absaugen.',
    `Ein Topf ist fertig, wenn sein frischer Drain weniger als ${limit} über der letzten Gabe liegt.`,
    'Danach die nächsten Gaben nicht stärker mischen als vor dem Spülen.',
  ])}<p class="muted small">Rechne mit etwa 0,7 bis 1 L je Liter Topf. Bei 11-L-Töpfen sind das 7 bis 11 L je Topf. Das ist geschätzt, entscheidend ist der gemessene Drain-EC.</p></div>

    <div class="h2">Auf einen Plan umstellen</div><div class="card">${knowledgeList([
    `<b>In kleinen Schritten.</b> Pro Schritt etwa ${EC_STEP} bis ${EC_JUMP} mehr als bei der letzten Gabe. Ein plötzlicher Sprung kann die Pflanzen stressen.`,
    `<b>Mit dem Prozentregler am Zelt.</b> In der ersten Woche höchstens ${CHANGEOVER_PCT} %. Hat die letzte Gabe einen EC, schlägt das Zelt die passende Stärke vor.`,
    '<b>Nach zwei bis drei Gaben erhöhen</b>, wenn die Blätter gesund sind und der Drain-EC passt.',
    '<b>Die Stufe an die Pflanzen anpassen.</b> Sind sie langsamer oder schneller als der Kalender, am Zelt unter „Stufe“ eine andere wählen. Mit der nächsten Phase läuft sie wieder nach Datum.',
  ])}</div>

    <details class="card know-sources"><summary><span class="grow1">Quellen</span></summary>${knowledgeList([
    `Säure vor den Nährsalzen: ${knowledgeLink('https://multisite-assets.icl-growingsolutions.com/wp-content/uploads/sites/26/2024/05/06063602/Mischen-Nahrsalze-Part-2_neu.pdf', 'ICL, Hersteller von Peters')}`,
    `Calcium getrennt von Sulfat und Phosphat: ${knowledgeLink('https://assets.test.icl-growingsolutions.com/wp-content/uploads/sites/26/2024/05/10113208/Mischen-Nahrsalze-Part-1-2.pdf', 'ICL')} und ${knowledgeLink('https://extension.missouri.edu/publications/g6984', 'University of Missouri')}`,
    `Ausfällung über pH 7: ${knowledgeLink('https://core.ac.uk/download/322412202.pdf', 'Nutrient Solutions for Hydroponic Systems')}`,
    `Drain auffangen: ${knowledgeLink('https://ncagr.gov/ncsu-pour-through-extraction-procedure/download', 'NC State University')}`,
    `EC schrittweise erhöhen: ${knowledgeLink('https://sensiseeds.com/en/blog/electrical-conductivity-ec-in-cannabis-cultivation', 'Sensi Seeds')} und ${knowledgeLink('https://www.zamnesia.com/us/grow-weed/346-cannabis-ec-pmm-explained', 'Zamnesia')}`,
    `Menge zum Spülen: ${knowledgeLink('https://www.hanf-magazin.com/growing/indoor-growing/warum-steigt-der-ec-wert-im-drainwasser/', 'Hanf-Magazin')} und ${knowledgeLink('https://cagardenweb.ucanr.edu/Houseplants/Soluble_Salts/', 'University of California')}`,
  ])}<p class="muted small">Zum vollständigen Durchspülen nennen beide Quellen 1 bis 2 L je Liter Topf. Hier geht es nur darum, wieder unter die Grenze zu kommen.</p></details>
    <p class="muted small know-date">Stand 23.12.2026</p>`;
}
