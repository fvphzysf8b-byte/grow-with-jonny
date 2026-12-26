/* What stays from an evaluation by Claude: tips for a period, lasting facts about this grow and reminders.
   The user copies the lines at the end of the answer, the app saves only what is ticked. The answer itself is not kept.
   Everything stays with its tent and the day of its evaluation. What became of it goes back into the next PDF,
   so that the tips fit this grow better each time.
   Records: aiNote {kind: 'tip' | 'fact', text, envId, from, until, rating, source}. Reminders are tasks with {ai, rating, result, skipped},
   ai and source hold the day of the evaluation. */

const AI_LINES = {
  task: 'Erinnerung | JJJJ-MM-TT | Zelt | Schritt',
  tip: 'Tipp | JJJJ-MM-TT bis JJJJ-MM-TT | Zelt | Text',
  fact: 'Gelernt | Zelt | Text',
};
const AI_KINDS = {erinnerung: 'task', tipp: 'tip', gelernt: 'fact'};
const AI_WORD = /^(Erinnerung|Tipp|Gelernt)(\s*\d+)?:?$/i;
const AI_RATINGS = {helped: 'hat geholfen', wrong: 'passt nicht'};
const AI_TIP_DAYS = 14, AI_HISTORY_DAYS = 90;
const AI_HARVEST_DAYS = 14, AI_AGAIN_DAYS = 7, AI_SHOT_DAYS = 14, AI_EMPTY_DAYS = 45;

const aiNotes = kind => all('aiNote').filter(note => note.kind === kind);
const aiFacts = () => aiNotes('fact').sort((a, b) => (a.created || '').localeCompare(b.created || ''));
const aiSteps = () => all('task').filter(task => task.ai);
const aiTentName = record => get(record.envId)?.name || 'Allgemein';
const aiTipState = (tip, today = ymd()) => tip.rating === 'wrong' || tip.until < today ? 'past' : tip.from > today ? 'coming' : 'now';
const aiActive = record => record.type === 'task' ? !record.done : aiTipState(record) !== 'past';
/* Reminders ticked off before 1.0.84 have no day of their own */
const aiDoneDay = task => task.doneAt || ymd(new Date(task.updated));

/* Reminders and tips by the day of their evaluation, newest first. What is still open comes before what is over. */
function aiEvaluations(belongs) {
  const days = new Map();
  for (const record of [...aiSteps(), ...aiNotes('tip')].filter(belongs)) {
    const day = record.ai || record.source || record.from;
    days.set(day, [...days.get(day) || [], record]);
  }
  const order = date => (a, b) => aiActive(b) - aiActive(a) || date(a).localeCompare(date(b));
  return [...days].sort(([a], [b]) => b.localeCompare(a)).map(([day, records]) => ({
    day, records, active: records.some(aiActive),
    steps: records.filter(record => record.type === 'task').sort(order(step => step.done ? aiDoneDay(step) : step.due || '9')),
    tips: records.filter(record => record.type === 'aiNote').sort(order(tip => tip.from)),
  }));
}

/* ---------- What is worth evaluating now ---------- */

/* The app only proposes tent and topic, calculated each time and never stored.
   Whatever the last evaluation of this tent already knew is no reason any more. */
function aiSuggestion(env) {
  const today = ymd(), last = aiEvaluations(record => record.envId === env.id)[0]?.day || '', fresh = date => date.slice(0, 10) > last;
  if (env.kind === 'dry') return null;
  if (!plantsIn(env.id).length) {
    const run = isDomeEnv(env) || isNurseryEnv(env) ? null : allHarvestRuns().filter(({envId, date}) => envId === env.id && date).sort(byDate)[0];
    return run && fresh(run.date) && run.date.slice(0, 10) >= addDays(today, -AI_EMPTY_DAYS) ? {topic: 'run', why: `Zelt leer, zuletzt geerntet am ${fmtShort(run.date)}`} : null;
  }
  const drain = needsFlush(env) ? drainState(env) : null, sure = aiPests(env, true), suspected = aiPests(env, false), harvest = expectedHarvest(env);
  const shot = aiMicroscopy(env.id).find(({date, plants}) => fresh(date) && date.slice(0, 10) > addDays(today, -AI_SHOT_DAYS) && date.slice(0, 10) <= today && plants.some(plant => plant.envId === env.id)), shots = shot && 'Mikroskop-Aufnahmen vom ' + fmtShort(shot.date);
  if (drain && fresh(drain.log.date) || openFindings(env).some(({date}) => fresh(date)))
    return {topic: 'problem', why: [drain && `Drain-EC ${ecText(drain.ec)}`, sure.length && aiNames(sure) + ' bestätigt', suspected.length && 'Verdacht auf ' + aiNames(suspected)].filter(Boolean).join(', ')};
  if (last <= addDays(today, -AI_AGAIN_DAYS) && harvest && harvest <= addDays(today, AI_HARVEST_DAYS)) return {topic: 'harvest', why: [harvest <= today ? 'Blüteziel erreicht' : `Blüteziel ca. ${fmtFlowerTarget(harvest)}`, shots].filter(Boolean).join(', ')};
  if (shots) return {topic: 'micro', why: shots};
  if (last > addDays(today, -AI_AGAIN_DAYS)) return null;
  return last ? {topic: 'overview', why: `Letzte Auswertung ${roomDaysAgo(dayDiff(last, today))}`} : null;
}
const AI_URGENCY = ['problem', 'harvest', 'micro', 'run', 'overview'];
const aiSuggestions = () => withViewCache(() => envs().map(env => ({env, ...aiSuggestion(env)})).filter(({topic}) => topic)
  .sort((a, b) => AI_URGENCY.indexOf(a.topic) - AI_URGENCY.indexOf(b.topic)).slice(0, 3));

/* ---------- For the next evaluation ---------- */

/* Short sign with which Claude can replace a line. Reminders the user turned into an action or a series are left alone. */
const aiSign = record => record.id.replace(/\W/g, '').slice(-4).toLowerCase();
const aiReplaceable = {
  task: () => aiSteps().filter(step => !step.done && !step.act && !step.repeat),
  tip: () => aiNotes('tip').filter(aiActive),
  fact: aiFacts,
};
const aiSignText = (kind, record) => aiReplaceable[kind]().includes(record) ? ` (${aiSign(record)})` : '';
const aiConcerns = (record, envId) => !envId || !get(record.envId) || record.envId === envId;
const aiLearnedLines = envId => aiFacts().filter(note => aiConcerns(note, envId)).map(note => `- (${aiSign(note)}) ${aiTentName(note)}: ${aiLine(note.text)}`);

/* What was entered when the reminder was ticked off */
const aiEntered = step => step.done && get(step.logId) ? aiLogText(get(step.logId)).replace(/\p{Extended_Pictographic}\uFE0F?\s*/gu, '') : '';

function aiStepText(step) {
  const state = step.skipped ? 'verworfen am ' + aiDate(aiDoneDay(step)) : step.done ? 'erledigt am ' + aiDate(aiDoneDay(step)) : !step.due ? 'offen, ohne Datum' : step.due < ymd() ? 'überfällig seit ' + aiDate(step.due) : 'offen, fällig am ' + aiDate(step.due);
  return `- Schritt${aiSignText('task', step)} · ${aiTentName(step)}: ${[aiLine(step.title), state, step.repeat && `alle ${step.repeat} Tage`, step.done && (AI_RATINGS[step.rating] || 'nicht bewertet'), aiEntered(step) && 'eingetragen: ' + aiEntered(step), step.done && step.result && 'Ergebnis: ' + aiLine(step.result)].filter(Boolean).join(' · ')}${step.done ? '' : aiTaskHints(step)}`;
}
function aiTipText(tip) {
  const period = {now: 'gilt bis ' + aiDate(tip.until), coming: `gilt ab ${aiDate(tip.from)} bis ${aiDate(tip.until)}`, past: `galt ab ${aiDate(tip.from)} bis ${aiDate(tip.until)}`}[aiTipState(tip)];
  return `- Tipp${aiSignText('tip', tip)} · ${aiTentName(tip)}: ${aiLine(tip.text)} · ${period} · ${AI_RATINGS[tip.rating] || 'nicht bewertet'}`;
}

/* Everything still open and what ended in the last 90 days */
function aiHistory(envId) {
  const since = addDays(ymd(), -AI_HISTORY_DAYS), ended = record => record.type === 'task' ? aiDoneDay(record) : record.until;
  const evaluations = aiEvaluations(record => aiConcerns(record, envId) && (aiActive(record) || ended(record) >= since));
  const total = key => evaluations.reduce((sum, evaluation) => sum + evaluation[key].length, 0);
  return {steps: total('steps'), tips: total('tips'), lines: evaluations.flatMap(({day, steps, tips}) => ['### Auswertung vom ' + aiDate(day), ...steps.map(aiStepText), ...tips.map(aiTipText)])};
}

/* ---------- Reading the answer ---------- */

/* Real calendar days only, 2026-12-24 as well as 24.12.2026 */
function aiReadDays(text) {
  return [...text.matchAll(/(\d{4})-(\d\d)-(\d\d)|(\d{1,2})\.(\d{1,2})\.(\d{4})/g)]
    .map(([, year, month, day, day2, month2, year2]) => `${year || year2}-${z2(Number(month || month2))}-${z2(Number(day || day2))}`)
    .filter(day => { const date = new Date(day + 'T12:00'); return !isNaN(date) && ymd(date) === day; });
}

function aiReadTent(name) {
  const wanted = name.toLowerCase(), tents = envs().map(env => ({id: env.id, name: (env.name || '').trim().toLowerCase()})).filter(tent => tent.name && wanted);
  const named = tents.filter(tent => tent.name === wanted), near = named.length ? named : tents.filter(tent => wanted.includes(tent.name) || tent.name.includes(wanted));
  return near.length === 1 ? near[0].id : null;
}

/* Spraying is checked with the rules of the app, because Claude can overlook a distance or the week of flower */
function aiSprayHint(text, envId, day) {
  const env = get(envId);
  if (!env || !/sprüh|spritz/i.test(text) || /\b(nicht|kein\w*|ohne|statt)\b/i.test(text)) return '';
  const agent = AGENTS.find(({key, match}) => key !== 'oil' && match.test(text));
  const [first] = importantWarnings(sprayWarnings(env, {name: agent?.l || 'Mittel', method: 'Sprühen'}, laterDay(day, ymd())));
  return first ? `${sentence(first.title)} ${first.text}` : '';
}

/* Finds the lines for the app anywhere in the text, also with list signs or bold type around them.
   assigned: tents the user chose for single lines */
function aiReadAnswer(text, assigned = new Map()) {
  const today = ymd(), seen = new Set();
  return text.split(/\r?\n/).map(line => {
    const cells = line.replace(/^[\s>*•\-`|]*(\d+\.\s+)?|[\s`|]+$/g, '').split('|').map(cell => cell.replace(/\*\*|`/g, '').replace(/\s+/g, ' ').trim());
    const kind = AI_KINDS[cells[0].match(AI_WORD)?.[1].toLowerCase()], days = kind === 'fact' ? [] : aiReadDays(cells[1] || ''), [name = '', words = '', extra = ''] = cells.slice(kind === 'fact' ? 1 : 2);
    if (!kind || !words || /JJJJ/.test(line) || kind === 'fact' && /^Zelt$/.test(name)) return null;
    const read = aiReadTent(name), envId = read || assigned.get(line) || null, unknown = !envId && name && !/^allgemein$/i.test(name) ? name : '', entry = {kind, envId, line, open: !read, text: (unknown ? unknown + ': ' : '') + words};
    const sign = extra.match(/ersetzt\W+(\w{4})\b/i)?.[1].toLowerCase(), old = sign && aiReplaceable[kind]().find(record => aiSign(record) === sign);
    const same = record => (record.envId || null) === envId && sameStockName(record.text ?? record.title, entry.text), moved = record => record !== old && same(record);
    /* The same answer read a second time must not reset a rating or bring back what is done */
    const taken = dates => old && same(old) && Object.entries(dates).every(([key, value]) => (old[key] || null) === value);
    if (kind === 'task') {
      const due = days[0] ? laterDay(days[0], today) : null;
      Object.assign(entry, {old, due, known: (taken({due}) || all('task').some(task => (!task.done || task.ai === today) && moved(task))) && 'schon als Erinnerung eingetragen', hint: aiSprayHint(words, envId, days[0] || today)});
    }
    if (kind === 'tip') {
      const from = days[0] || today, until = days[1] >= from ? days[1] : addDays(from, AI_TIP_DAYS);
      Object.assign(entry, {old, from, until, known: taken({from, until}) || aiNotes('tip').some(moved) ? 'schon übernommen' : until < today && 'schon vorbei', hint: aiSprayHint(words, envId, from)});
    }
    if (kind === 'fact') Object.assign(entry, {old, known: aiFacts().some(same) && 'schon übernommen'});
    const key = [kind, envId, entry.text.toLowerCase()].join('|');
    return seen.has(key) ? null : seen.add(key) && entry;
  }).filter(Boolean);
}

/* ---------- Taking over ---------- */

const aiPeriod = ({from, until}) => until < ymd() ? 'bis ' + fmtShort(until) : `${from > ymd() ? `ab ${fmtShort(from)} ` : ''}bis ${fmtShort(until)}`;
function aiEntryHTML(entry, index, checked) {
  const meta = [{task: entry.due ? fmtDay(entry.due) : 'Ohne Datum', tip: entry.from && aiPeriod(entry)}[entry.kind], !entry.open && aiTentName(entry)].filter(Boolean).join(' · ');
  return `<div class="ai-entry" data-ai-entry="${entry.kind}"><label><input type="checkbox" value="${index}" ${entry.known ? 'disabled' : checked ? 'checked' : ''}><span data-user-text><b>${esc(entry.text)}</b><span class="muted small">${[esc(meta), entry.known].filter(Boolean).join(' · ')}</span>
    ${entry.old && !entry.known ? `<span class="small">Ersetzt: ${esc(entry.old.text ?? entry.old.title)}</span>` : ''}${entry.hint ? `<span class="small ai-hint" data-ai-hint>Hinweis der App: ${esc(entry.hint)}</span>` : ''}</span></label>
    ${entry.open ? `<select data-ai-assign="${index}" aria-label="${esc('Zelt für: ' + entry.text)}"><option value="">Allgemein, kein bestimmtes Zelt</option>${envs().map(env => `<option value="${esc(env.id)}" ${env.id === entry.envId ? 'selected' : ''}>${esc(env.name)}</option>`).join('')}</select>` : ''}</div>`;
}
const AI_GROUPS = [['task', 'Erinnerungen', 'Erinnerung'], ['tip', 'Tipps', 'Tipp'], ['fact', 'Gelernt', 'Erkenntnis']];

function openAiAnswer(parent = null) {
  const sheet = openOverlay(`<div class="shead"><button class="btn" data-x>Abbrechen</button><b>Übernehmen</b><button class="btn primary" data-s disabled>Sichern</button></div><div class="sbody"><div class="in ai-share">
    <p>Kopiere in Claude den Kasten am Ende der Antwort. Die ganze Antwort geht auch.</p>
    <button type="button" class="btn primary block" data-ai-paste>Einfügen</button>
    <label class="field"><span>Oder hier von Hand einfügen</span><textarea data-ai-text rows="3" autocomplete="off"></textarea></label>
    <div data-ai-found role="status"></div></div></div>`);
  const input = $('[data-ai-text]', sheet), found = $('[data-ai-found]', sheet), save = $('[data-s]', sheet);
  const assigned = new Map(), left = new Set();
  let entries = [];
  const chosen = () => $$('.ai-entry input:checked', found).map(box => entries[Number(box.value)]);
  const draw = () => {
    entries = aiReadAnswer(input.value, assigned);
    found.innerHTML = entries.length ? AI_GROUPS.map(([kind, title]) => {
      const rows = entries.map((entry, index) => entry.kind === kind ? aiEntryHTML(entry, index, !left.has(entry.line)) : '').join('');
      return rows && `<div class="lbl">${title}</div>${rows}`;
    }).join('') : input.value.trim() ? '<p>Darin stehen keine Zeilen für die App. Schreib Claude: „Gib mir die Zeilen für die App.“</p>' : '';
    save.disabled = !chosen().length;
  };
  input.oninput = draw;
  found.onchange = ({target}) => {
    if (target.dataset.aiAssign) {
      assigned.set(entries[Number(target.dataset.aiAssign)].line, target.value);
      draw();
      $(`[data-ai-assign="${target.dataset.aiAssign}"]`, found)?.focus();
      return;
    }
    left[target.checked ? 'delete' : 'add'](entries[Number(target.value)].line);
    save.disabled = !chosen().length;
  };
  const paste = async () => {
    const text = await navigator.clipboard.readText();
    if (!text.trim()) throw new Error('Zwischenablage leer');
    return text;
  };
  $('[data-ai-paste]', sheet).onclick = async () => {
    try {
      input.value = await paste();
      draw();
    } catch (error) {
      input.focus();
      toast('Bitte lange ins Textfeld tippen und „Einsetzen“ wählen');
    }
  };
  /* The tap that opened the sheet may read the clipboard. Only an answer is taken over, anything else stays unnoticed. */
  paste().then(text => { if (sheet.isConnected && !input.value && aiReadAnswer(text).length) { input.value = text; draw(); } }).catch(() => {});
  save.onclick = saveAction(sheet, async () => {
    const picked = chosen(), today = ymd(), created = new Date().toISOString();
    await putFormItems(picked.map(({kind, text, envId, due, from, until, old}) => {
      const tent = get(envId) ? envId : null, current = old && get(old.id), kept = current && (kind === 'fact' || aiActive(current)) ? current : null;
      if (kind === 'task') return {...(kept || {id: uid(), type: 'task', repeat: 0, act: null, mixId: null, pestId: null, done: false, created}), title: text, envId: tent, due, plantIds: kept?.envId === tent && kept.plantIds || null, ai: today, result: null};
      if (kind === 'tip') return {...(kept || {id: uid(), type: 'aiNote', kind, created}), text, envId: tent, from, until, rating: null, source: today};
      return {...(kept || {id: uid(), type: 'aiNote', kind, created}), text, envId: tent, source: today};
    }));
    ls.set('gwj.aiShared', null);
    for (const {envId} of picked) pestPanels.set('ai:' + (get(envId) ? envId : ''), true);
    closeOverlay(sheet);
    if (parent) closeOverlay(parent);
    if (R.v === 'ai') render(); else go({v: 'ai'});
    toast(AI_GROUPS.map(([kind, many, one]) => [picked.filter(entry => entry.kind === kind).length, one, kind === 'fact' ? 'Erkenntnisse' : many]).filter(([count]) => count).map(([count, one, many]) => aiCount(count, one, many)).join(', ') + ' übernommen');
  });
  return sheet;
}

/* ---------- Ticking off ---------- */

/* The words of a reminder tell which form belongs to it, the first match counts: "Temperatur bei Licht aus messen" is about the climate.
   A tent only gets the forms it has elsewhere too, so no feeding in a dome. */
const AI_LEAF_WORD = /blatt|blätt|schädling|milbe|thrips|laus|läuse|mehltau/i;
const aiGrows = env => env.kind !== 'dry' && !isDomeEnv(env);
const aiPlanted = env => aiGrows(env) && growingPlants(env.id).length;
const AI_FORMS = [
  {label: 'Trichome aufnehmen', tent: env => aiPlanted(env) && strainGroups(env.id, plantsIn(env.id)).length, fits: title => /trichom/i.test(title) || /mikroskop/i.test(title) && !AI_LEAF_WORD.test(title), open: tickTrichomes},
  {label: 'Fotos eintragen', fits: title => /foto|nahaufnahme/i.test(title), open: ({envId}, onSave) => editLog({envId, acts: ['photo'], onSave})},
  {label: 'Düngen eintragen', tent: aiPlanted, fits: title => /spül|runoff|drain|düng|\bgabe\b/i.test(title), open: ({envId}, onSave) => editLog({...needsFlush(get(envId)) ? flushEntry(envId) : {envId, acts: ['feed']}, onSave})},
  {label: 'Messwert eintragen', fits: title => /temperatur|luftfeucht|klima|\brlf\b/i.test(title) && /mess|ables|prüf|notier/i.test(title), open: ({envId}, onSave) => quickClimate(envId, onSave)},
  {label: 'Licht einstellen', tent: aiGrows, fits: title => /lampe|\bled\b|dimm|licht.*%/i.test(title), open: ({envId}, onSave) => editLighting(envId, onSave)},
  {label: 'Kontrolle eintragen', tent: aiPlanted, fits: title => /kontrolle\b|schädling|\blupe|mikroskop|blattunterseite|(milben|läuse|mücken|thripse).*(prüf|kontroll|such)/i.test(title), open: step => editInspection({envId: step.envId}, step)},
];
function aiForm(step) {
  const env = get(step.envId), title = step.title || '';
  return env && !/\b(nicht|kein\w*)\b/i.test(title) && AI_FORMS.find(({fits, tent = () => true}) => fits(title) && tent(env));
}

/* Trichomes belong to a strain, not to the diary. The assessment becomes the result of the reminder. */
async function tickTrichomes(step) {
  const strains = strainGroups(step.envId, plantsIn(step.envId)), named = strains.filter(({name}) => step.title.toLowerCase().includes(name.toLowerCase())), choices = named.length ? named : strains;
  const pick = choices.length === 1 ? 0 : await dialog(`<p><b>Welche Sorte?</b></p>${choices.map(({name}, index) => `<button class="btn" data-user-text data-k="${index}">${esc(name)}</button>`).join('')}<button class="btn" data-k="">Abbrechen</button>`);
  if (!choices[pick]) return;
  editMicroscopy(null, choices[pick], false, async entry => {
    const current = get(step.id);
    if (current && !current.done) await completeTask({...current, result: aiRipeness(entry) || current.result || null});
  });
}

/* Values that are entered reach the diary and the next evaluation. Nothing is booked by itself. */
async function tickAiStep(step, onSave) {
  const form = aiForm(step);
  if (!form) return completeTask(step);
  const choice = await dialog(`<p data-user-text><b>${esc(step.title)}</b></p><p class="muted small">Was du einträgst, kennt Claude bei der nächsten Auswertung.</p>
    <button class="btn primary" data-k="form">${form.label}</button><button class="btn" data-k="done">Nur abhaken</button><button class="btn" data-k="">Abbrechen</button>`);
  const current = get(step.id);
  if (!choice || !current || current.done) return;
  return choice === 'form' ? form.open(current, onSave) : completeTask(current);
}

/* ---------- Ratings and results ---------- */

/* A second tap on the same rating takes it back */
async function rateAi(id, rating) {
  const record = get(id);
  if (!record) return;
  const next = record.rating === rating ? null : rating, tip = record.type === 'aiNote';
  try { await putFormItems([{...record, rating: next, ...tip ? {} : {doneAt: aiDoneDay(record)}}]); } catch (error) { saveErr(error); return; }
  render();
  if (next) toast(tip && next === 'wrong' ? 'Gemerkt, der Tipp ist ausgeblendet' : 'Gemerkt für die nächste Auswertung', tip && next === 'wrong' ? [['Rückgängig', () => rateAi(id, 'wrong')]] : undefined);
}

/* An open reminder that does not fit is put away. The next evaluation learns that it was not carried out. */
async function dropAiStep(id) {
  const step = get(id);
  if (!step || step.done) return;
  try { await putFormItems([{...step, done: true, doneAt: ymd(), skipped: true, rating: 'wrong'}]); } catch (error) { saveErr(error); return; }
  render();
  toast('Verworfen und für die nächste Auswertung gemerkt', [['Rückgängig', () => toggleTask(id)]]);
}

function aiDeleteButton(form, id, question) {
  $('form', form).insertAdjacentHTML('beforeend', '<button type="button" class="btn danger block" data-del>Löschen</button>');
  $('[data-del]', form).onclick = async () => {
    if (!await confirmDlg(question, 'Löschen', true)) return;
    await del(id);
    closeOverlay(form);
    render();
  };
}

/* What came of a reminder, for the next evaluation */
function noteAiStep(id) {
  const step = get(id);
  if (!step) return;
  const form = formSheet('Ergebnis', [
    {n: 'result', l: 'Was kam dabei heraus?', t: 'textarea'},
    {n: 'rating', l: 'Bewertung', t: 'select', o: [['helped', 'Hat geholfen'], ['wrong', 'Passt nicht']]},
  ], step, async ({result, rating}) => {
    if (!invCurrent(id, step.updated, 'Diese Erinnerung')) return false;
    await putFormItems([{...get(id), result, rating: rating || null, doneAt: aiDoneDay(step)}]);
    render();
    toast('Gemerkt für die nächste Auswertung');
  });
  $('form', form).insertAdjacentHTML('afterbegin', `<p class="ai-origin" data-user-text><b>${taskTitleHTML(step)}</b><span class="muted small">${step.skipped ? 'Verworfen' : 'Erledigt'} am ${fmtDay(aiDoneDay(step))} · ${esc(aiTentName(step))} · Auswertung vom ${fmtDay(step.ai)}</span></p>`);
  aiDeleteButton(form, id, 'Diese Erinnerung löschen?');
}

/* Shown in the form of an open reminder */
const aiOriginHTML = task => task?.ai ? `<p class="ai-origin">${picsartIcon('claudeReminder','🔔')} <b>Von Claude</b><span class="muted small">Aus der KI-Auswertung vom ${fmtDay(task.ai)} · Was daraus wird, erfährt Claude in der nächsten Auswertung.</span></p><button type="button" class="btn block" data-ai-drop>Passt nicht, verwerfen</button>` : '';

function editAiNote(id = '') {
  const note = get(id), tip = note?.kind === 'tip', updated = note?.updated;
  const form = formSheet(tip ? 'Tipp' : 'Gelernt', [
    {n: 'text', l: tip ? 'Tipp' : 'Was soll Claude über deinen Grow wissen?', t: 'textarea'},
    {n: 'envId', l: 'Zelt', t: 'select', o: envs().map(env => [env.id, env.name])},
    ...tip ? [[{n: 'from', l: 'Von', t: 'date'}, {n: 'until', l: 'Bis', t: 'date'}]] : [],
  ], note, async values => {
    if (!values.text) { toast('Bitte einen Text eingeben'); return false; }
    if (tip && !(values.from && values.until >= values.from)) { toast('Bitte einen gültigen Zeitraum wählen'); return false; }
    if (note && !invCurrent(id, updated, tip ? 'Dieser Tipp' : 'Diese Erkenntnis')) return false;
    await putFormItems([{...(note ? get(id) : {id: uid(), type: 'aiNote', kind: 'fact', created: new Date().toISOString(), source: null}), ...values, envId: values.envId || null}]);
    if (!note) pestPanels.set('ai:' + values.envId, true);
    render();
    toast('Gespeichert');
  });
  if (note) aiDeleteButton(form, id, tip ? 'Diesen Tipp löschen?' : 'Diese Erkenntnis löschen?');
}

/* ---------- Page and tent ---------- */

/* Once rated, only the chosen rating stays */
function aiRatingHTML(record, extra = '') {
  const chips = Object.entries({helped: 'Hat geholfen', wrong: 'Passt nicht'}).filter(([rating]) => !AI_RATINGS[record.rating] || record.rating === rating);
  return `<div class="chips">${chips.map(([rating, label]) => `<button type="button" class="chip ${record.rating === rating ? 'on' : ''}" aria-pressed="${record.rating === rating}" data-ai-rate="${rating}" onclick="${invCall('rateAi', record.id, rating)}">${label}</button>`).join('')}${extra}</div>`;
}

function aiStepHTML(step) {
  const late = !step.done && step.due && step.due < ymd(), when = step.skipped ? 'Verworfen am ' + fmtDay(aiDoneDay(step)) : step.done ? 'Erledigt am ' + fmtDay(aiDoneDay(step)) : dueLabel(step);
  return `<div class="ai-item ${step.done ? 'over' : ''}" data-ai-step="${esc(step.id)}"><div class="ai-step"><button type="button" class="ai-check" onclick="${invCall('toggleTask', step.id)}" aria-pressed="${!!step.done}" aria-label="${esc((step.done ? 'Wieder öffnen: ' : 'Erledigt: ') + step.title)}"><span class="chk ${step.done ? 'on' : ''}">${step.skipped ? '–' : step.done ? '✓' : ''}</span></button>
    <button type="button" class="ai-text" onclick="${esc(`editTask(get(${JSON.stringify(step.id)}))`)}">${taskTitleHTML(step)}<span class="small ${late ? 'ai-hint' : 'muted'}">${when}${step.done ? '' : taskWarningHTML(step)}</span>${aiEntered(step) ? `<span class="small" data-user-text>Eingetragen: ${esc(aiEntered(step))}</span>` : ''}${step.done && step.result ? `<span class="small" data-user-text>Ergebnis: ${esc(step.result)}</span>` : ''}</button></div>
    ${step.done && !step.skipped ? aiRatingHTML(step, step.result ? '' : `<button type="button" class="chip" data-ai-note onclick="${invCall('noteAiStep', step.id)}">+ Ergebnis</button>`) : ''}</div>`;
}

const aiTipHTML = tip => `<div class="ai-item ${aiActive(tip) ? '' : 'over'}" data-ai-tip="${esc(tip.id)}"><button type="button" class="ai-text" data-user-text onclick="${invCall('editAiNote', tip.id)}">${esc(tip.text)}<span class="muted small">${aiPeriod(tip)}</span></button>
  ${aiTipState(tip) === 'coming' ? '' : aiRatingHTML(tip)}</div>`;

const aiEvaluationHTML = ({day, steps, tips}) => `<section data-ai-day="${esc(day)}"><h3 class="ai-day">Auswertung vom ${fmtDay(day)}</h3>${[['Erinnerungen', steps, aiStepHTML], ['Tipps', tips, aiTipHTML]].map(([title, records, html]) => records.length ? `<h4 class="ai-kind">${title}</h4>${records.map(html).join('')}` : '').join('')}</section>`;

function aiSummary(records) {
  const open = records.filter(record => record.type === 'task' && !record.done), late = open.filter(step => step.due && step.due < ymd()), tips = records.filter(record => record.kind === 'tip' && aiActive(record));
  return [open.length && `${open.length} offen${late.length ? `, davon ${late.length} überfällig` : ''}`, tips.length && aiCount(tips.length, 'Tipp', 'Tipps')].filter(Boolean).join(' · ') || 'nichts offen';
}

/* One closed row in the tent, only while something from Claude is open there */
function aiTentTips(env) {
  const evaluations = aiEvaluations(record => record.envId === env.id && aiActive(record));
  return evaluations.length ? `<details class="card ai-fold ai-tent" data-ai-tent ${foldState(env.id + ':ai', false)}><summary>${picsartIcon('ai')}<span>Von Claude <span class="muted small">${aiSummary(evaluations.flatMap(({records}) => records))}</span></span></summary>${evaluations.map(aiEvaluationHTML).join('')}</details>` : '';
}

const aiTentIcon = env => picsartIcon(env.kind === 'dry' ? 'dryingTent' : isDomeEnv(env) ? 'dome' : 'tent', envIcon(env));

/* The newest evaluation and everything with something open stay in view, the rest folds away */
function aiTentCard({id, name, icon, evaluations, facts}, open) {
  const past = evaluations.filter(({active}, index) => index && !active), shown = evaluations.filter(evaluation => !past.includes(evaluation));
  return `<details class="card ai-fold" data-ai-group="${esc(id)}" ${foldState('ai:' + id, open)}><summary>${icon}<span><span data-user-text>${esc(name)}</span><span class="ai-count muted small">${evaluations.length ? aiSummary(evaluations.flatMap(({records}) => records)) : aiCount(facts.length, 'Erkenntnis', 'Erkenntnisse')}</span></span></summary>${shown.map(aiEvaluationHTML).join('')}
    ${facts.length ? `<section data-ai-facts><h3 class="ai-day">Gelernt</h3>${facts.map(note => `<button type="button" class="ai-text" data-ai-fact="${esc(note.id)}" data-user-text onclick="${invCall('editAiNote', note.id)}">${esc(note.text)}<span class="muted small">${note.source ? 'Auswertung vom ' + fmtDay(note.source) : 'von dir'}</span></button>`).join('')}</section>` : ''}
    ${past.length ? `<details class="ai-fold" data-ai-past ${foldState(`ai:${id}:past`, false)}><summary><span>Frühere Auswertungen <span class="muted small">${past.length}</span></span></summary>${past.map(aiEvaluationHTML).join('')}</details>` : ''}</details>`;
}

/* A tap opens the sheet with this tent and topic. The user decides there and shares. */
const aiSuggestionHTML = ({env, topic, why}) => `<button type="button" data-ai-suggest="${esc(env.id)}" onclick="${invCall('openAiShare', env.id, topic)}">${aiTentIcon(env)}<span data-user-text><b>${esc(env.name)}: ${aiTopic(topic).label}</b><span class="muted small">${esc(why)}</span></span></button>`;

/* Shared in the last two days, but the answer has not been taken over yet */
const aiWaiting = () => { const at = ls.get('gwj.aiShared') || ''; return at.slice(0, 10) >= addDays(ymd(), -1) ? at : ''; };

function vAi() {
  const groups = [...envs().map(env => ({id: env.id, name: env.name, icon: aiTentIcon(env)})), {id: '', name: 'Allgemein', icon: picsartIcon('note', '📝')}].map(group => {
    const belongs = record => (get(record.envId)?.id || '') === group.id;
    return {...group, evaluations: aiEvaluations(belongs), facts: aiFacts().filter(belongs)};
  }).filter(({evaluations, facts}) => evaluations.length || facts.length);
  const waiting = aiWaiting(), suggestions = aiSuggestions(), last = groups.flatMap(({evaluations}) => evaluations.map(({day}) => day)).sort().pop();
  return head('KI-Auswertung') + `<div class="wrap ai-page">
    <button class="btn ${waiting ? '' : 'primary'} block" data-ai-start onclick="openAiShare()">Auswertung starten</button>
    <button class="btn ${waiting ? 'primary' : ''} block" data-ai-answer onclick="openAiAnswer()">Antwort übernehmen</button>
    ${waiting || last ? `<p class="muted small" data-ai-next>${waiting ? `PDF erstellt am ${fmtDay(waiting)} um ${waiting.slice(11, 16)} Uhr. Es fehlt noch die Antwort von Claude.` : 'Letzte Auswertung am ' + fmtDay(last)}</p>` : ''}
    ${suggestions.length ? `<div class="h2">Lohnt sich gerade</div><div class="card ai-next">${suggestions.map(aiSuggestionHTML).join('')}</div>` : ''}
    <div class="h2">Nach Zelt</div>${groups.length ? groups.map(group => aiTentCard(group, groups.length === 1)).join('') : '<div class="card"><p class="muted small">Noch nichts übernommen. Starte eine Auswertung und übernimm danach die Antwort. Dann stehen hier je Zelt die Erinnerungen und Tipps. Was du abhakst und bewertest, fließt in die nächste Auswertung ein.</p></div>'}
    <button class="btn block" data-ai-add onclick="editAiNote()">+ Etwas über deinen Grow ergänzen</button></div>`;
}
