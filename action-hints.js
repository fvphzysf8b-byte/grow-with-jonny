/* Suggestions for "Was hast du gemacht?" and "Was ist zu tun?", derived from existing records.
   Picking one only fills the open form. Nothing is written until the user saves it.
   Sources, intervals and assumptions: docs/vorschlaege.md */
const HINT_LIMIT = 3;
/* A habit counts from the entries of this many days. */
const HINT_HISTORY_DAYS = 45;
/* A step of the previous run is offered from this many days before to this many days after its day. */
const HINT_EARLY_DAYS = 2;
const HINT_LATE_DAYS = 5;
/* New reminders may plan a step of the previous run this far ahead. */
const HINT_AHEAD_DAYS = 14;
const HINT_CHECK_DAYS = 7;
const HINT_FINDING_DAYS = 3;
const HINT_TRICHOME_DAYS = 14;

/* What a suggestion can be about. act: action of the entry, task: action of a new reminder, title: for reminders without one. */
const HINT_SUBJECTS = {
  feed: {l: 'Düngen', icon: 'feed', act: 'feed'},
  flush: {l: 'Spülen', icon: 'water', act: 'flush'},
  inspect: {l: 'Schädlingskontrolle', icon: 'inspect', act: 'inspect', task: 'inspect', match: /schädlingskontrolle/i},
  pest: {l: 'Abwehrmittel', icon: 'defense', act: 'pest'},
  env: {l: 'Klima messen', icon: 'climate', act: 'env', task: 'env', match: /klima|(temperatur|luftfeucht).*mess/i},
  measure: {l: 'Höhe messen', icon: 'measure', act: 'measure', title: '📏 Höhe messen', match: /höhe/i},
  net: {l: 'Netz spannen', icon: 'net', act: 'net', title: '🕸️ Netz spannen', match: /netz/i},
  transplant: {l: 'Umtopfen', icon: 'transplant', act: 'transplant', task: 'transplant', match: /umtopf/i},
  photo: {l: 'Fotos machen', icon: 'photo', title: '📷 Fotos machen', match: /foto/i},
  domeMoisten: {l: 'Dome befeuchten', icon: 'water', act: 'domeMoisten', task: 'domeMoisten', match: /befeucht|besprüh/i},
  domeAir: {l: 'Dome lüften', icon: 'circ', act: 'domeAir', task: 'domeAir', match: /lüft/i}
};
/* Growing steps that happen once or a few times per run and therefore follow the day of the phase. */
const HINT_STEPS = new Set(['net', 'transplant']);
const HINT_HABITS = new Set(['inspect', 'measure', 'photo', 'domeMoisten', 'domeAir']);
const HINT_TASK_ACTS = {feed: 'feed', inspect: 'inspect', pest: 'pest', env: 'env', transplant: 'transplant', domeMoisten: 'domeMoisten', domeAir: 'domeAir'};
const HINT_CUTS = ['Beschneiden', 'Topping', 'FIM', 'Entlauben', 'Lollipopping', 'Stecklinge genommen'];

const trainSubject = names => ({l: names.join(' und '), icon: names.every(name => HINT_CUTS.includes(name)) ? 'prune' : 'training', act: 'train', training: names,
  task: names.length === 1 && names[0] === 'Beschneiden' ? 'prune' : undefined, title: '✂️ ' + names.join(' und '), match: {test: title => names.some(name => title.toLowerCase().includes(name.toLowerCase()))}});
const hintSubject = key => key.startsWith('train:') ? trainSubject(key.slice(6).split('+')) : HINT_SUBJECTS[key];
const hintAgo = days => days <= 0 ? 'heute' : roomDaysAgo(days);
const hintEvery = days => days === 1 ? 'jeden Tag' : `alle ${days} Tage`;

function logSubjects(log) {
  const acts = log.acts || [];
  return [...acts.filter(act => act !== 'train' && act !== 'pest' && HINT_SUBJECTS[act]),
    ...(acts.includes('train') ? (log.training || []).map(name => 'train:' + name) : []),
    ...((log.photos || []).length && !(log.scoped || []).length ? ['photo'] : [])];
}

/* Entries of the plants growing here up to this day, newest first. Measurements without plants belong to the tent itself. */
function hintHistory(env, day) {
  const plants = new Set(growingPlants(env.id).map(plant => plant.id)), since = addDays(day, -HINT_HISTORY_DAYS);
  return all('log').filter(log => log.date && log.date.slice(0, 10) >= since && log.date.slice(0, 10) <= day &&
    ((log.plantIds || []).some(id => plants.has(id)) || log.envId === env.id && !(log.plantIds || []).length)).sort(byDate);
}

/* Subjects the user repeats, with the usual distance and the days since the last time. Work dropped long ago stays quiet. */
function hintHabits(history, day) {
  const groups = new Map();
  for (const log of history) for (const key of logSubjects(log)) {
    if (HINT_STEPS.has(key)) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(log);
  }
  return [...groups].flatMap(([key, logs]) => {
    const interval = Math.max(1, roomRhythm(logs) || 0), last = logs[0].date.slice(0, 10), age = dayDiff(last, day);
    return roomRhythm(logs) == null || age > interval * 4 ? [] : [{key, interval, last, age}];
  });
}

/* ---------- Steps of the previous run ---------- */

const stepSubjects = log => logSubjects(log).filter(key => HINT_STEPS.has(key) || key.startsWith('train:'));

/* Days of the phase on which these plants had each step. Work spread over neighbouring days counts once. */
function phaseSteps(plants, phase, start, until) {
  const ids = new Set(plants.map(plant => plant.id)), steps = new Map();
  for (const log of all('log')) {
    const date = (log.date || '').slice(0, 10);
    if (!date || date < start || date > until || !(log.plantIds || []).some(id => ids.has(id))) continue;
    if (!plants.some(plant => log.plantIds.includes(plant.id) && phaseAt(plant, date).k === phase)) continue;
    for (const key of stepSubjects(log)) steps.set(key, (steps.get(key) || new Set()).add(dayDiff(start, date) + 1));
  }
  return new Map([...steps].map(([key, days]) => [key, [...days].sort((a, b) => a - b).filter((day, i, list) => !i || day - list[i - 1] > 2)]));
}

/* Next steps of the most recent earlier run in the same phase that these plants have not had yet. */
function previousRunSteps(env, day, ahead) {
  const growing = growingPlants(env.id), found = [];
  const starts = new Set(growing.map(plant => { const phase = phaseAt(plant, day).k, start = plant.phases?.[phase]; return start && start <= day ? phase + ':' + start : ''; }).filter(Boolean));
  for (const group of starts) {
    const [phase, start] = group.split(':'), today = dayDiff(start, day) + 1;
    const own = phaseSteps(growing.filter(plant => plant.phases?.[phase] === start), phase, start, day);
    const earlier = new Map(), seen = new Set();
    for (const plant of all('plant')) {
      const from = plant.phases?.[phase];
      if (from && from < start) earlier.set(from, [...(earlier.get(from) || []), plant]);
    }
    for (const [from, plants] of [...earlier].sort((a, b) => b[0].localeCompare(a[0]))) {
      for (const [key, days] of phaseSteps(plants, phase, from, day)) {
        if (seen.has(key)) continue;
        seen.add(key);
        const next = days.slice((own.get(key) || []).length).find(value => value >= today - HINT_LATE_DAYS);
        if (next && next <= today + ahead) found.push({key, phase, next, today, date: addDays(start, next - 1)});
      }
    }
  }
  /* Defoliating and lollipopping on the same day is one job. */
  const merged = new Map();
  for (const step of found) {
    const id = step.key.startsWith('train:') ? 'train:' + step.date : step.key, same = merged.get(id);
    if (same && same.key.startsWith('train:') && same.key !== step.key) same.key += '+' + step.key.slice(6); else if (!same) merged.set(id, {...step});
  }
  return [...merged.values()].sort((a, b) => a.date.localeCompare(b.date));
}
const stepReason = ({phase, next, today}) => `Letzter Run: ${PH[phase].l} T${next}, jetzt T${today}`;

/* ---------- Was hast du gemacht? ---------- */

/* The entry a reminder asks for. Empty where the diary form cannot answer it. */
function taskSubject(task) {
  const title = task.title || '';
  if (task.curingReminder || task.beneficial) return '';
  if (task.act === 'prune') return 'train:' + (TRAININGS.find(name => title.toLowerCase().includes(name.toLowerCase())) || 'Beschneiden');
  if (task.act) return HINT_TASK_ACTS[task.act] || '';
  if (/\b(nicht|kein\w*)\b|runoff|drain|kalibrier/i.test(title)) return '';
  const training = TRAININGS.find(name => title.toLowerCase().includes(name.toLowerCase()));
  if (training) return 'train:' + training;
  if (/düng|\bgabe\b/i.test(title)) return 'feed';
  return ['transplant', 'net', 'inspect', 'env', 'measure'].find(key => HINT_SUBJECTS[key].match.test(title)) || '';
}

const domeFits = (env, act) => isDomeEnv(env) ? ['env', 'problem', 'domeMoisten', 'domeAir'].includes(act) : !DOME_ACTIONS[act];

/* Likely work for this tent on this day, most certain first. Reminders are completed together with the entry. */
function actionHints(env, day = ymd()) {
  if (!env || day > ymd()) return [];
  const growing = growingPlants(env.id).length > 0, history = hintHistory(env, day), hints = [];
  const add = (key, reason, extra = {}) => {
    const subject = hintSubject(key);
    if (domeFits(env, subject.act) && (growing || key === 'env') && !hints.some(hint => hint.key === key)) hints.push({...subject, key, reason, ...extra});
  };
  const doneToday = new Set(history.filter(log => log.date.slice(0, 10) === day).flatMap(logSubjects));
  for (const task of all('task').filter(task => !task.done && task.envId === env.id && task.due && task.due <= addDays(day, 1)).sort((a, b) => a.due.localeCompare(b.due))) {
    const key = taskSubject(task), late = dayDiff(task.due, day);
    if (key && !(late < 0 && doneToday.has(key))) add(key, `Erinnerung ${late > 0 ? 'seit ' + fmtShort(task.due) : late < 0 ? (day === ymd() ? 'für morgen' : 'vom ' + fmtShort(task.due)) : 'für ' + (day === ymd() ? 'heute' : 'diesen Tag')}`, {taskId: task.id, pestId: task.pestId});
  }
  const flushing = day === ymd() && needsFlush(env);
  if (flushing) add('flush', 'Der Drain-EC ist zu hoch');
  for (const step of previousRunSteps(env, day, HINT_EARLY_DAYS)) add(step.key, stepReason(step));
  const order = ['feed', 'inspect'], rank = key => key === 'env' ? 9 : order.includes(key) ? order.indexOf(key) : 5;
  for (const habit of hintHabits(history, day).sort((a, b) => rank(a.key) - rank(b.key))) {
    if (habit.age < habit.interval || doneToday.has(habit.key) || habit.key === 'photo' || habit.key === 'feed' && flushing) continue;
    add(habit.key, `Zuletzt ${day === ymd() ? hintAgo(habit.age) : 'am ' + fmtShort(habit.last)}, sonst ${hintEvery(habit.interval)}`);
  }
  return hints.slice(0, HINT_LIMIT);
}

/* ---------- Was ist zu tun? ---------- */

const plannedAlready = (env, {task, match}) => all('task').some(other => !other.done && (!other.envId || other.envId === env.id) &&
  (task && other.act === task || match && match.test(other.title || '')));

/* Useful reminders for one tent with a date. Feeding follows the weight of the pots and is never planned here. */
function tentTaskHints(env) {
  const today = ymd(), growing = growingPlants(env.id), hints = [];
  if (!growing.length) return hints;
  const add = (subject, due, reason) => {
    if (!plannedAlready(env, subject) && !hints.some(hint => hint.l === subject.l)) hints.push({...subject, envId: env.id, envName: env.name, due: due && due < today ? today : due, reason});
  };
  const history = hintHistory(env, today), habits = hintHabits(history, today);
  const finding = openFindings(env)[0], checked = history.find(log => (log.acts || []).includes('inspect'))?.date.slice(0, 10);
  if (!isDomeEnv(env)) {
    const own = habits.find(habit => habit.key === 'inspect')?.interval;
    const interval = finding ? Math.min(own || HINT_FINDING_DAYS, HINT_FINDING_DAYS) : own || HINT_CHECK_DAYS;
    const last = checked ? `Zuletzt ${hintAgo(dayDiff(checked, today))}` : 'Noch keine Kontrolle eingetragen';
    add(HINT_SUBJECTS.inspect, checked ? addDays(checked, interval) : today, `${last}, ${finding ? 'bei einem Befund' : own ? 'bei dir sonst' : 'am besten'} ${hintEvery(interval)}`);
  }
  for (const step of previousRunSteps(env, today, HINT_AHEAD_DAYS)) add(hintSubject(step.key), step.date, stepReason(step));
  const goal = expectedHarvest(env);
  if (goal && addDays(today, HINT_TRICHOME_DAYS + 7) >= goal) {
    const ids = new Set(growing.map(plant => plant.id));
    const looked = all('microscopy').some(entry => (entry.captured || '').slice(0, 10) > addDays(today, -7) && (entry.plantIds || [entry.plantId]).some(id => ids.has(id)));
    if (!looked) add({l: 'Trichome prüfen', icon: 'microscope', title: '🔬 Trichome prüfen', match: /trichom/i}, addDays(goal, -HINT_TRICHOME_DAYS), `Blüteziel ca. ${fmtFlowerTarget(goal)}`);
  }
  const climate = history.find(log => log.env && log.envId === env.id && !isCheckPoint(log)), measured = climate?.date.slice(0, 10);
  if (climate && measured >= addDays(today, -2)) {
    const issues = climateCheck(climate.env.temp, climate.env.rh, climateTarget(env)).iss;
    if (issues.length) add({...HINT_SUBJECTS.env, l: 'Klima nachmessen'}, addDays(measured, 1), `Zuletzt ${[climate.env.temp != null && fmtN(climate.env.temp, 1) + ' °C', climate.env.rh != null && fmtN(climate.env.rh, 0) + ' %'].filter(Boolean).join(' und ')}: ${issues.join(', ')}`);
  }
  if (isNurseryEnv(env) && growing.every(plant => curPhase(plant).k === 'veg')) {
    const free = moveTargets(env.id).find(target => !plantsIn(target.id).length);
    if (free) add({l: `Umzug nach ${free.name}`, icon: 'tent', title: `⛺ Umzug nach ${free.name}`, match: /umzug|umziehen|verschieben/i}, null, `${free.name} ist frei, das Datum wählst du`);
  }
  for (const habit of habits) if (HINT_HABITS.has(habit.key) && habit.key !== 'inspect' && domeFits(env, hintSubject(habit.key).act)) add(hintSubject(habit.key), addDays(habit.last, habit.interval), `Zuletzt ${hintAgo(habit.age)}, sonst ${hintEvery(habit.interval)}`);
  return hints;
}

/* For the chosen tent, otherwise the most urgent ones of all tents with the tent named. */
function taskHints(envId) {
  const list = envId ? [get(envId)].filter(Boolean) : envs();
  const hints = list.filter(env => env.kind !== 'dry').flatMap(tentTaskHints);
  if (!envId) hints.sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
  return hints.slice(0, HINT_LIMIT);
}

/* ---------- Display ---------- */

/* Up to three rows with name and reason. pick runs on a tap, on tells which row is part of the form. */
function drawHints(box, hints, {pick, on}) {
  box.hidden = !hints.length;
  box.innerHTML = hints.length ? `<div class="hint-title">Passt gerade</div>${hints.map((hint, i) => `<button type="button" class="hint-row" data-hint="${i}"><span class="hint-icon">${picsartIcon(hint.icon)}</span><span class="hint-text"><b data-user-text>${esc(hint.l)}</b><span data-user-text>${esc(hint.reason)}</span></span><span class="hint-mark" aria-hidden="true"></span></button>`).join('')}` : '';
  const mark = () => $$('[data-hint]', box).forEach(row => {
    const active = on(hints[row.dataset.hint]);
    row.setAttribute('aria-pressed', active);
    $('.hint-mark', row).textContent = active ? '✓' : '+';
  });
  $$('[data-hint]', box).forEach(row => row.onclick = () => { pick(hints[row.dataset.hint]); mark(); });
  mark();
  return mark;
}

/* Suggestions of the diary form. The form passes how to read and change its own actions. */
function bindActionHints(sheet, form) {
  const box = $('[data-action-hints]', sheet), ticked = new Map();
  let mark = () => {}, shown = '', checking = false;
  const active = hint => form.has(hint) && (!hint.taskId || ticked.has(hint.taskId));
  const pick = hint => {
    if (active(hint)) {
      ticked.delete(hint.taskId);
      if (hint.key === 'inspect') checking = false;
      return form.drop(hint);
    }
    if (hint.taskId) ticked.set(hint.taskId, hint);
    if (hint.key === 'inspect') checking = true;
    form.add(hint);
    if (hint.taskId) toast('Die Erinnerung wird beim Sichern abgehakt');
  };
  return {
    /* A new tent or day starts over. What the form was opened for is no suggestion any more, unless a reminder waits for it. */
    draw() {
      const env = form.envId(), day = form.day();
      if (env + day === shown) return;
      shown = env + day; ticked.clear(); checking = false;
      mark = drawHints(box, actionHints(get(env), day).filter(hint => hint.taskId || !form.has(hint)), {pick, on: active});
    },
    mark: () => mark(),
    needsFinding: () => checking,
    /* Reminders whose action is still part of the entry */
    tasks: () => [...ticked.values()].filter(form.has).map(hint => get(hint.taskId)).filter(task => task && !task.done && task.envId === form.envId())
  };
}

/* The entry and the reminders it answers belong together: the first one is saved in one step with it. */
async function saveWithReminders(records, log, tasks) {
  if (!tasks.length) { await putFormItems(records); return true; }
  for (const [i, task] of tasks.entries()) if (!await completeTask(get(task.id), log.id, i ? [] : records)) return false;
  return true;
}

/* Suggestions of a new reminder. A day chosen in the calendar stays. */
function bindTaskHints(sheet, {fixedDue, setAct}) {
  const box = $('[data-task-hints]', sheet), title = $('[name=title]', sheet), env = $('[name=env]', sheet), due = $('[name=due]', sheet);
  let chosen = null, mark = () => {};
  const when = day => day === ymd() ? 'Heute' : day === addDays(ymd(), 1) ? 'Morgen' : fmtDay(day);
  const forForm = hint => ({...hint, l: env.value ? hint.l : `${hint.l} · ${hint.envName}`,
    reason: fixedDue || !hint.due ? hint.reason : `${when(hint.due)} · ${hint.reason}`,
    title: hint.title || [...TASK_ACTS, ...DOME_TASK_ACTS].find(([key]) => key === hint.task)?.[1] || hint.l});
  const pick = hint => {
    chosen = hint;
    setAct(hint.task || '');
    title.value = hint.title;
    env.value = hint.envId;
    if (!fixedDue) due.value = hint.due || '';
    due.dispatchEvent(new Event('change', {bubbles: true}));
  };
  const draw = () => { mark = drawHints(box, taskHints(env.value).map(forForm), {pick, on: hint => chosen === hint && title.value === hint.title}); };
  env.addEventListener('change', () => { chosen = null; draw(); });
  title.addEventListener('input', () => mark());
  $$('[data-a],[data-sug]', sheet).forEach(button => button.addEventListener('click', () => mark()));
  draw();
}

/* ---------- Growraum ---------- */

/* Open tasks that may just have been done, then the same suggestions as in the tab "Offen". */
function roomActionHints() {
  const open = roomTodos().filter(todo => !todo.done && !todo.archived && (!todo.due || todo.due <= addDays(ymd(), HINT_AHEAD_DAYS)));
  return [...open.map(todo => ({l: todo.title, category: todo.category || 'Sonstiges', todoId: todo.id, reason: `Offene Aufgabe${todo.due ? ' · ' + roomDueShort(todo) : ''}`})), ...roomTaskHints()].slice(0, HINT_LIMIT);
}
const roomTaskHints = () => roomHints().map(hint => ({...hint, l: hint.title, hintKey: hint.key}));

/* Suggestions above the title of a new room task or room entry. chosen() is the one the title still belongs to. */
function bindRoomHints(sheet, hints, onPick = () => {}) {
  const title = $('[name=title]', sheet), category = $('[name=category]', sheet), box = document.createElement('div');
  let chosen = null;
  box.className = 'act-hints';
  title.closest('div').after(box);
  const on = hint => chosen === hint && title.value.trim() === hint.l;
  const mark = drawHints(box, hints.slice(0, HINT_LIMIT).map(hint => ({...hint, icon: ROOM_CATEGORY_ICONS[hint.category] || 'note'})), {on, pick: hint => {
    chosen = hint;
    title.value = hint.l;
    category.value = hint.category;
    category.dispatchEvent(new Event('change', {bubbles: true}));
    onPick(hint);
  }});
  title.addEventListener('input', mark);
  return {mark, chosen: () => chosen && on(chosen) ? chosen : null};
}
