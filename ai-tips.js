/* What stays from an evaluation by Claude: tips for a period, lasting facts about this grow and reminders.
   The user copies the lines at the end of the answer, the app saves only what is ticked. The answer itself is not kept.
   Ratings and facts go back into the next PDF, so that the tips fit this grow better each time.
   Records: aiNote {kind: 'tip' | 'fact', text, envId, from, until, rating, source}, reminders carry the day of the evaluation in task.ai. */

const AI_LINES = {
  task: 'Erinnerung | JJJJ-MM-TT | Zelt | Schritt',
  tip: 'Tipp | JJJJ-MM-TT bis JJJJ-MM-TT | Zelt | Text',
  fact: 'Gelernt | Zelt | Text',
};
const AI_KINDS = {erinnerung: 'task', tipp: 'tip', gelernt: 'fact'};
const AI_WORD = /^(Erinnerung|Tipp|Gelernt)(\s*\d+)?:?$/i;
const AI_RATINGS = {helped: 'hat geholfen', wrong: 'passt nicht'};
const AI_TIP_DAYS = 14, AI_HISTORY_DAYS = 90;

const aiNotes = kind => all('aiNote').filter(note => note.kind === kind);
const aiFacts = () => aiNotes('fact').sort((a, b) => (a.created || '').localeCompare(b.created || ''));
const aiNoteTent = note => get(note.envId)?.name || 'Allgemein';
const aiTipState = (tip, today = ymd()) => tip.rating === 'wrong' || tip.until < today ? 'past' : tip.from > today ? 'coming' : 'now';
const aiTips = state => aiNotes('tip').filter(tip => aiTipState(tip) === state).sort((a, b) => state === 'past' ? b.until.localeCompare(a.until) : a.from.localeCompare(b.from));

/* ---------- For the next evaluation ---------- */

/* Short sign with which Claude can replace a fact */
const aiSign = note => note.id.slice(-4);
const aiConcerns = (record, envId) => !envId || !get(record.envId) || record.envId === envId;
const aiLearnedLines = envId => aiFacts().filter(note => aiConcerns(note, envId)).map(note => `- (${aiSign(note)}) ${aiNoteTent(note)}: ${aiLine(note.text)}`);

function aiAdviceLines(envId) {
  const since = addDays(ymd(), -AI_HISTORY_DAYS), tips = aiNotes('tip').filter(tip => tip.until >= since && aiConcerns(tip, envId));
  const steps = all('task').filter(task => task.ai && task.done && task.ai >= since && aiConcerns(task, envId));
  return [
    ...tips.sort((a, b) => b.from.localeCompare(a.from)).map(tip => `- Tipp ${aiDate(tip.from)} bis ${aiDate(tip.until)} · ${aiNoteTent(tip)}: ${aiLine(tip.text)} · ${AI_RATINGS[tip.rating] || 'nicht bewertet'}`),
    ...steps.sort((a, b) => b.updated - a.updated).map(task => `- Schritt erledigt am ${aiDate(ymd(new Date(task.updated)))} · ${get(task.envId)?.name || 'Allgemein'}: ${aiLine(task.title)}`),
  ];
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

/* Finds the lines for the app anywhere in the text, also with list signs or bold type around them */
function aiReadAnswer(text) {
  const today = ymd(), seen = new Set();
  return text.split(/\r?\n/).map(line => {
    const cells = line.replace(/^[\s>*•\-`|]*(\d+\.\s+)?|[\s`|]+$/g, '').split('|').map(cell => cell.replace(/\*\*|`/g, '').replace(/\s+/g, ' ').trim());
    const kind = AI_KINDS[cells[0].match(AI_WORD)?.[1].toLowerCase()], days = kind === 'fact' ? [] : aiReadDays(cells[1] || ''), [name = '', words = '', extra = ''] = cells.slice(kind === 'fact' ? 1 : 2);
    if (!kind || !words || /JJJJ/.test(line) || kind === 'fact' && /^Zelt$/.test(name)) return null;
    const envId = aiReadTent(name), unknown = !envId && name && !/^allgemein$/i.test(name) ? name : '', entry = {kind, envId, text: (unknown ? unknown + ': ' : '') + words};
    const same = record => (record.envId || null) === envId && sameStockName(record.text ?? record.title, entry.text);
    if (kind === 'task') Object.assign(entry, {due: days[0] ? laterDay(days[0], today) : null, known: all('task').some(task => !task.done && same(task)) && 'schon als Erinnerung eingetragen', hint: aiSprayHint(words, envId, days[0] || today)});
    if (kind === 'tip') {
      const from = days[0] || today, until = days[1] >= from ? days[1] : addDays(from, AI_TIP_DAYS);
      Object.assign(entry, {from, until, known: aiNotes('tip').some(same) ? 'schon übernommen' : until < today && 'schon vorbei', hint: aiSprayHint(words, envId, from)});
    }
    if (kind === 'fact') {
      const sign = extra.match(/ersetzt\W+(\w{4})\b/i)?.[1].toLowerCase(), old = sign && aiFacts().find(note => aiSign(note) === sign);
      Object.assign(entry, {old, known: aiFacts().some(same) && 'schon übernommen'});
    }
    const key = [kind, envId, entry.text.toLowerCase()].join('|');
    return seen.has(key) ? null : seen.add(key) && entry;
  }).filter(Boolean);
}

/* ---------- Taking over ---------- */

const aiPeriod = ({from, until}) => `${from > ymd() ? `ab ${fmtShort(from)} ` : ''}bis ${fmtShort(until)}`;
function aiEntryHTML(entry, index) {
  const meta = [{task: entry.due ? fmtDay(entry.due) : 'Ohne Datum', tip: entry.from && aiPeriod(entry)}[entry.kind], get(entry.envId)?.name || 'Allgemein'].filter(Boolean).join(' · ');
  return `<label class="ai-entry" data-ai-entry="${entry.kind}"><input type="checkbox" value="${index}" ${entry.known ? 'disabled' : 'checked'}><span data-user-text><b>${esc(entry.text)}</b><span class="muted small">${esc(meta)}${entry.known ? ' · ' + entry.known : ''}</span>
    ${entry.old ? `<span class="small">Ersetzt: ${esc(entry.old.text)}</span>` : ''}${entry.hint ? `<span class="small ai-hint" data-ai-hint>Hinweis der App: ${esc(entry.hint)}</span>` : ''}</span></label>`;
}
const AI_GROUPS = [['task', 'Erinnerungen', 'Erinnerung'], ['tip', 'Tipps', 'Tipp'], ['fact', 'Gelernt', 'Erkenntnis']];

function openAiAnswer(parent = null) {
  const sheet = openOverlay(`<div class="shead"><button class="btn" data-x>Abbrechen</button><b>Übernehmen</b><button class="btn primary" data-s disabled>Sichern</button></div><div class="sbody"><div class="in ai-share">
    <p>Kopiere in Claude den Kasten am Ende der Antwort. Die ganze Antwort geht auch.</p>
    <button type="button" class="btn primary block" data-ai-paste>Einfügen</button>
    <label class="field"><span>Oder hier von Hand einfügen</span><textarea data-ai-text rows="3" autocomplete="off"></textarea></label>
    <div data-ai-found role="status"></div></div></div>`);
  const input = $('[data-ai-text]', sheet), found = $('[data-ai-found]', sheet), save = $('[data-s]', sheet);
  let entries = [];
  const chosen = () => $$('.ai-entry input:checked', found).map(box => entries[Number(box.value)]);
  const draw = () => {
    entries = aiReadAnswer(input.value);
    found.innerHTML = entries.length ? AI_GROUPS.map(([kind, title]) => {
      const rows = entries.map((entry, index) => entry.kind === kind ? aiEntryHTML(entry, index) : '').join('');
      return rows && `<div class="lbl">${title}</div>${rows}`;
    }).join('') : input.value.trim() ? '<p>Darin stehen keine Zeilen für die App. Schreib Claude: „Gib mir die Zeilen für die App.“</p>' : '';
    save.disabled = !chosen().length;
  };
  input.oninput = draw;
  found.onchange = () => { save.disabled = !chosen().length; };
  $('[data-ai-paste]', sheet).onclick = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) throw new Error('Zwischenablage leer');
      input.value = text;
      draw();
    } catch (error) {
      input.focus();
      toast('Bitte lange ins Textfeld tippen und „Einsetzen“ wählen');
    }
  };
  save.onclick = saveAction(sheet, async () => {
    const picked = chosen(), today = ymd(), created = new Date().toISOString();
    await putFormItems(picked.map(({kind, text, envId, due, from, until, old}) => {
      const tent = get(envId) ? envId : null;
      if (kind === 'task') return {id: uid(), type: 'task', title: text, envId: tent, due, repeat: 0, act: null, mixId: null, pestId: null, done: false, created, ai: today};
      if (kind === 'tip') return {id: uid(), type: 'aiNote', kind, text, envId: tent, from, until, rating: null, created, source: today};
      return {...(old && get(old.id) || {id: uid(), type: 'aiNote', kind, created}), text, envId: tent, source: today};
    }));
    closeOverlay(sheet);
    if (parent) closeOverlay(parent);
    if (R.v === 'ai') render(); else go({v: 'ai'});
    toast(AI_GROUPS.map(([kind, many, one]) => [picked.filter(entry => entry.kind === kind).length, one, kind === 'fact' ? 'Erkenntnisse' : many]).filter(([count]) => count).map(([count, one, many]) => aiCount(count, one, many)).join(', ') + ' übernommen');
  });
  return sheet;
}

/* ---------- Page and tent ---------- */

/* A second tap on the same rating takes it back */
async function rateAiTip(id, rating) {
  const tip = get(id);
  if (!tip) return;
  const next = tip.rating === rating ? null : rating;
  try { await putFormItems([{...tip, rating: next}]); } catch (error) { saveErr(error); return; }
  render();
  if (next) toast(next === 'wrong' ? 'Gemerkt, der Tipp ist ausgeblendet' : 'Gemerkt für die nächste Auswertung', next === 'wrong' ? [['Rückgängig', () => rateAiTip(id, 'wrong')]] : undefined);
}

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
    render();
    toast('Gespeichert');
  });
  if (!note) return;
  $('form', form).insertAdjacentHTML('beforeend', '<button type="button" class="btn danger block" data-del>Löschen</button>');
  $('[data-del]', form).onclick = async () => {
    if (!await confirmDlg(tip ? 'Diesen Tipp löschen?' : 'Diese Erkenntnis löschen?', 'Löschen', true)) return;
    await del(id);
    closeOverlay(form);
    render();
  };
}

function aiTipHTML(tip, withTent) {
  const past = aiTipState(tip) === 'past', button = (rating, label) => `<button type="button" class="chip ${tip.rating === rating ? 'on' : ''}" aria-pressed="${tip.rating === rating}" data-ai-rate="${rating}" onclick="${invCall('rateAiTip', tip.id, rating)}">${label}</button>`;
  return `<div class="ai-tip" data-ai-tip="${esc(tip.id)}"><button type="button" class="ai-text" data-user-text onclick="${invCall('editAiNote', tip.id)}">${esc(tip.text)}<span class="muted small">${withTent ? esc(aiNoteTent(tip)) + ' · ' : ''}${past && tip.until < ymd() ? 'bis ' + fmtShort(tip.until) : aiPeriod(tip)}</span></button>
    ${aiTipState(tip) === 'coming' ? '' : `<div class="chips">${button('helped', 'Hat geholfen')}${button('wrong', 'Passt nicht')}</div>`}</div>`;
}

/* One closed row in the tent, only while there are tips for it */
function aiTentTips(env) {
  const tips = aiTips('now').filter(tip => tip.envId === env.id);
  return tips.length ? `<details class="card ai-fold ai-tent" data-ai-tent ${foldState(env.id + ':ai', false)}><summary>${picsartIcon('inspect', '🔍')} Tipps von Claude <span class="muted">${tips.length}</span></summary>${tips.map(tip => aiTipHTML(tip, false)).join('')}</details>` : '';
}

function vAi() {
  const now = aiTips('now'), coming = aiTips('coming'), past = aiTips('past'), facts = aiFacts();
  const fold = (key, title, tips) => tips.length ? `<details class="card ai-fold" data-ai-list="${key}" ${foldState('ai:' + key, false)}><summary>${title} <span class="muted">${tips.length}</span></summary>${tips.map(tip => aiTipHTML(tip, true)).join('')}</details>` : '';
  return head('KI-Auswertung') + `<div class="wrap ai-page">
    <button class="btn primary block" data-ai-start onclick="openAiShare()">Auswertung starten</button>
    <button class="btn block" data-ai-answer onclick="openAiAnswer()">Antwort übernehmen</button>
    <div class="h2">Aktuelle Tipps</div><div class="card" data-ai-list="now">${now.length ? now.map(tip => aiTipHTML(tip, true)).join('') : '<p class="muted small">Noch keine Tipps. Starte eine Auswertung und übernimm danach die Antwort. Deine Bewertungen fließen in die nächste Auswertung ein.</p>'}</div>
    ${fold('coming', 'Kommende Tipps', coming)}
    <div class="h2">Gelernt<button data-ai-add onclick="editAiNote()">+ Ergänzen</button></div><div class="card" data-ai-list="facts">${facts.length ? facts.map(note => `<button type="button" class="ai-text" data-ai-fact="${esc(note.id)}" data-user-text onclick="${invCall('editAiNote', note.id)}">${esc(note.text)}<span class="muted small">${esc(aiNoteTent(note))}${note.source ? '' : ' · von dir'}</span></button>`).join('') : '<p class="muted small">Hier sammelt sich, was Claude über deinen Grow gelernt hat. Du kannst auch selbst etwas ergänzen, etwa Gewohnheiten oder Ziele.</p>'}</div>
    ${fold('past', 'Frühere Tipps', past)}</div>`;
}
