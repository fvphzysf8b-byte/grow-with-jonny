/* Suggested room work, derived from existing records. Nothing is created until the user saves a form. */
const ROOM_HINT_LIMIT = 2;
const ROOM_HINT_SNOOZE_DAYS = 14;
const ROOM_HARVEST_LEAD_DAYS = 10;
const ROOM_EQUIPMENT_DAYS = 30;
const ROOM_EQUIPMENT_CARE = [
  {type: 'meter', title: 'Messgeräte kalibrieren', category: 'Messgeräte', match: /kalibrier/i},
  {type: 'airPurifier', title: 'Raumluftfilter reinigen', category: 'Reinigung', match: /raumluftfilter|luftreiniger/i},
  {type: 'dehum', title: 'Entfeuchter reinigen', category: 'Reinigung', match: /entfeuchter/i}
];
const ROOM_ACTIONS = [
  ['Messgeräte kalibrieren', 'Messgeräte'],
  ['pH-Elektrode reinigen', 'Messgeräte'],
  ['Wassertank reinigen', 'Reinigung'],
  ['Raumluftfilter reinigen', 'Reinigung'],
  ['Entfeuchter reinigen', 'Reinigung'],
  ['Belüftung prüfen', 'Belüftung'],
  ['Aufräumen', 'Ordnung'],
  ['Müll entsorgen', 'Ordnung']
];

const roomTitleKey = title => (title || '').trim().toLocaleLowerCase('de');
const roomRhythmKey = title => 'rhythm:' + roomTitleKey(title);
const roomLogDay = entry => (entry.date || '').slice(0, 10);
const roomDaysAgo = days => days === 0 ? 'heute' : days === 1 ? 'gestern' : `vor ${days} Tagen`;

/* Completed work up to today, newest first. */
function roomHistory() {
  const today = ymd();
  return roomLogEntries().filter(entry => !entry.cancelled && !entry.archived && roomLogDay(entry) && roomLogDay(entry) <= today);
}

/* Median distance between the days this work was done; needs at least three different days. */
function roomRhythm(entries) {
  const days = [...new Set(entries.map(roomLogDay))].sort();
  if (days.length < 3) return null;
  const gaps = days.slice(1).map((day, i) => dayDiff(days[i], day)).sort((a, b) => a - b);
  const middle = gaps.length >> 1;
  return Math.round(gaps.length % 2 ? gaps[middle] : (gaps[middle - 1] + gaps[middle]) / 2);
}

function roomHarvestHint(history) {
  const dryTents = dryEnvs();
  const next = headerFlowerGroups(activePlants())[0];
  if (!dryTents.length || !next) return null;
  const {start, date, reached} = next.target;
  const today = ymd();
  if (date > addDays(today, ROOM_HARVEST_LEAD_DAYS)) return null;
  const key = 'harvest:' + next.envId + ':' + start;
  const since = addDays(date, -ROOM_HARVEST_LEAD_DAYS);
  if (history.some(entry => entry.hintKey === key || /trockenzelt/i.test(entry.title) && roomLogDay(entry) >= since)) return null;
  // A cleaned tent or its open cleaning reminder already covers this.
  const inDryTent = record => dryTents.some(tent => tent.id === record.envId);
  if (all('task').some(task => !task.done && task.act === 'clean' && inDryTent(task)) ||
      all('log').some(log => (log.acts || []).includes('clean') && inDryTent(log) && roomLogDay(log) >= since)) return null;
  const hanging = dryTents.reduce((sum, tent) => sum + plantsIn(tent.id).length, 0);
  const free = dryTents.some(tent => !plantsIn(tent.id).length);
  const occupied = free ? '' : ` · Im Trockenzelt ${hanging === 1 ? 'hängt noch 1 Pflanze' : `hängen noch ${hanging} Pflanzen`}`;
  return {
    key, title: 'Trockenzelt vorbereiten', category: 'Reinigung', match: /trockenzelt/i,
    due: [today, addDays(date, -3)].sort()[1],
    reason: `${next.envName}: Blüteziel ${reached ? 'erreicht' : 'ca. ' + fmtFlowerTarget(date)}${occupied}`
  };
}

function roomClimateHint(history) {
  if (!headerFlowerGroups(activePlants()).length) return null;
  const match = /belüftung prüfen/i;
  const key = 'climate';
  const checked = history.find(entry => entry.hintKey === key || match.test(entry.title))?.date || '';
  const since = addDays(ymd(), -3);
  const recent = roomMeasurements().filter(m => m.date.slice(0, 10) >= since && m.date > checked).slice(0, 2);
  if (recent.length < 2) return null;
  const {t, h} = TARGET.flower;
  const issues = [
    ...(recent.every(m => m.rh > h[1]) ? [`${fmtN(recent[0].rh, 0)} % Luftfeuchte (Zielbereich Blüte bis ${h[1]} %)`] : []),
    ...(recent.every(m => m.temp > t[1]) ? [`${fmtN(recent[0].temp, 1)} °C (Zielbereich Blüte bis ${t[1]} °C)`] : [])
  ];
  if (!issues.length) return null;
  return {key, title: 'Belüftung prüfen', category: 'Belüftung', match, due: ymd(),
    reason: `Raumklima zweimal zu hoch, zuletzt ${issues.join(' und ')}.`};
}

function roomEquipmentHints(history) {
  const present = new Set(roomEquipment().map(device => device.category));
  return ROOM_EQUIPMENT_CARE.filter(care => present.has(care.type)).flatMap(care => {
    const key = 'equipment:' + care.type;
    const entries = history.filter(entry => entry.hintKey === key || care.match.test(entry.title));
    const own = roomRhythm(entries);
    const interval = own || ROOM_EQUIPMENT_DAYS;
    const age = entries.length ? dayDiff(roomLogDay(entries[0]), ymd()) : null;
    if (age !== null && age < interval) return [];
    const last = age === null ? 'Noch kein Eintrag im Logbuch' : 'Zuletzt ' + roomDaysAgo(age);
    return [{...care, key, due: ymd(), reason: `${last}, ${own ? 'bei dir sonst' : 'Richtwert'} etwa alle ${interval} Tage.`}];
  });
}

/* Repeated own work whose usual distance has passed. Work that was dropped long ago stays quiet. */
function roomRhythmHints(history) {
  const groups = new Map();
  for (const entry of history) {
    if (entry.hintKey && !entry.hintKey.startsWith('rhythm:')) continue;
    if (ROOM_EQUIPMENT_CARE.some(care => care.match.test(entry.title))) continue;
    const key = entry.hintKey || roomRhythmKey(entry.title);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  }
  return [...groups].flatMap(([key, entries]) => {
    const interval = roomRhythm(entries);
    const age = dayDiff(roomLogDay(entries[0]), ymd());
    if (!interval || interval < 3 || age < interval || age > interval * 4) return [];
    const {title, category} = entries[0];
    return [{key, title, category: category || 'Sonstiges', due: ymd(),
      match: {test: other => roomTitleKey(other) === roomTitleKey(title)},
      reason: `Zuletzt ${roomDaysAgo(age)}, bei dir sonst etwa alle ${interval} Tage.`}];
  });
}

const roomHintRecord = key => get('room-hint:' + key);

/* Suggestions that are neither planned already nor hidden, most time-critical first. */
function roomHints(hidden = false) {
  const history = roomHistory();
  const open = roomTodos().filter(todo => !todo.done && !todo.archived);
  const seen = new Set();
  return [roomHarvestHint(history), roomClimateHint(history),
    ...roomEquipmentHints(history), ...roomRhythmHints(history)]
    .filter(hint => {
      if (!hint || open.some(todo => todo.hintKey === hint.key || hint.match.test(todo.title))) return false;
      if ((roomHintRecord(hint.key)?.until > ymd()) !== hidden) return false;
      const title = roomTitleKey(hint.title);
      return !seen.has(title) && seen.add(title);
    });
}

function roomHintRow(hint) {
  const seed = {title: hint.title, category: hint.category, hintKey: hint.key};
  return `<article class="room-hint" data-room-hint="${esc(hint.key)}">
    <div class="row">${roomCategoryIcon(hint.category)}
      <div class="grow1" data-user-text><b>${esc(hint.title)}</b><span class="small muted">${esc(hint.reason)}</span></div>
    </div>
    <div class="room-hint-actions">
      <button class="btn" data-color="action" data-hint-plan onclick="${invCall('editRoomTodo', null, {...seed, due: hint.due})}">Als To-do</button>
      <button class="btn" data-hint-done onclick="${invCall('editRoomLog', null, seed)}">Schon erledigt</button>
      <button class="btn" data-hint-hide onclick="${invCall('hideRoomHint', hint.key)}">Ausblenden</button>
    </div>
  </article>`;
}

function roomHintsHTML() {
  const hints = roomHints();
  const hidden = roomHints(true).length;
  if (!hints.length && !hidden) return '';
  const more = hints.slice(ROOM_HINT_LIMIT);
  return `<section class="room-hints" aria-label="Passende Vorschläge">
    ${hints.length ? `<div class="h2">Passt gerade · ${hints.length}</div>
    <div class="card">
      ${hints.slice(0, ROOM_HINT_LIMIT).map(roomHintRow).join('')}
      ${more.length ? `<details><summary>${more.length} ${more.length === 1 ? 'weiterer Vorschlag' : 'weitere Vorschläge'}</summary>${more.map(roomHintRow).join('')}</details>` : ''}
    </div>` : ''}
    ${hidden ? `<button class="room-hints-restore muted small" data-hints-restore onclick="restoreRoomHints()">Ausgeblendete Vorschläge zeigen · ${hidden}</button>` : ''}
  </section>`;
}

async function hideRoomHint(key) {
  const row = document.querySelector(`[data-room-hint="${CSS.escape(key)}"]`);
  if (!row) return;
  await saveAction(row, async () => {
    const record = roomHintRecord(key) || {id: 'room-hint:' + key, type: 'roomHint', created: new Date().toISOString()};
    await putFormItems([{...record, until: addDays(ymd(), ROOM_HINT_SNOOZE_DAYS)}]);
    render();
    toast(`Für ${ROOM_HINT_SNOOZE_DAYS} Tage ausgeblendet`);
  })();
}

async function restoreRoomHints() {
  const section = document.querySelector('.room-hints');
  if (!section) return;
  await saveAction(section, async () => {
    await putFormItems(roomHints(true).map(hint => ({...roomHintRecord(hint.key), until: null})));
    render();
  })();
}

/* The user's most frequent room work first, then the standard actions. */
function roomFrequentActions(limit = 10) {
  const actions = new Map();
  for (const {title, category} of roomHistory()) {
    const key = roomTitleKey(title);
    if (!actions.has(key)) actions.set(key, {title, category: category || 'Sonstiges', count: 0});
    actions.get(key).count++;
  }
  const own = [...actions.values()].filter(action => action.count > 1).sort((a, b) => b.count - a.count).slice(0, 4);
  const known = new Set(own.map(action => roomTitleKey(action.title)));
  const standard = ROOM_ACTIONS.filter(([title]) => !known.has(roomTitleKey(title))).map(([title, category]) => ({title, category}));
  return [...own, ...standard].slice(0, limit);
}

/* One-tap title and date for new log entries, including work done on earlier days. */
function roomLogShortcuts(sheet, withActions) {
  const title = $('[name=title]', sheet);
  const category = $('[name=category]', sheet);
  const date = $('[name=date]', sheet);
  const chips = (label, className, items) => {
    const box = document.createElement('div');
    box.className = 'chips ' + className;
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', label);
    for (const {html, apply} of items) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip';
      chip.innerHTML = html;
      chip.onclick = apply;
      box.appendChild(chip);
    }
    return box;
  };
  if (withActions) {
    title.closest('div').after(chips('Häufige Aktionen', 'room-log-actions', roomFrequentActions().map(action => ({
      html: `${roomCategoryIcon(action.category)} <span data-user-text>${esc(action.title)}</span>`,
      apply: () => {
        title.value = action.title;
        category.value = action.category;
        category.dispatchEvent(new Event('change', {bubbles: true}));
      }
    }))));
  }
  const days = [['Heute', 0], ['Gestern', 1], ['Vor 3 Tagen', 3], ['Vor 1 Woche', 7]];
  date.closest('div').after(chips('Zeitpunkt', 'room-log-days', days.map(([label, back]) => ({
    html: label,
    apply: () => {
      date.value = addDays(ymd(), -back) + 'T' + nowTime();
      date.dispatchEvent(new Event('change', {bubbles: true}));
    }
  }))));
}
