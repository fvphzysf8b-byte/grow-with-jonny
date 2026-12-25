function roomMeasurements() {
  return viewCached('roomMeasurements', () => all('roomClimate')
    .filter(m => Number.isFinite(Date.parse(m.date)) && Number.isFinite(m.temp) && Number.isFinite(m.rh))
    .sort((a, b) => byDate(a, b) || b.updated - a.updated || a.id.localeCompare(b.id)));
}

function roomClimateHeader() {
  const latest = roomMeasurements()[0];
  const date = latest?.date.slice(0, 10);
  const temperature = latest ? fmtN(latest.temp, 2) + ' °C' : '';
  const humidity = latest ? fmtN(latest.rh, 2) + ' %' : '';
  const caption = latest ? [temperature, humidity, fmtShort(date) + ' · ' + latest.date.slice(11, 16)].join(' · ') : 'Noch keine Messung';
  return `<button class="header-room-climate" type="button" onclick="go({v:'roomClimate'})" aria-label="Raumklima · ${esc(caption)}" title="${esc(caption)}">
    ${picsartIcon('roomClimate')}
    <span class="header-room-climate-copy"><b>Raumklima</b>${latest ? `<span class="header-room-climate-values"><span>${temperature}</span><span>${humidity}</span></span>` : ''}</span>
  </button>`;
}

function editRoomMeasurement(id) {
  const old = id ? get(id) : null;
  if (id && old?.type !== 'roomClimate') return;
  const revision = old?.updated;
  const sheet=formSheet(old ? 'Messung bearbeiten' : 'Raumklima messen', [
    {n: 'date', l: 'Datum und Uhrzeit', t: 'datetime-local'},
    [{n: 'temp', l: 'Temperatur (°C)', t: 'number'}, {n: 'rh', l: 'Luftfeuchte (%)', t: 'number'}],
    {n: 'note', l: 'Notiz · optional', t: 'textarea'}
  ], old || {date: nowLocal()}, async v => {
    if (!invCurrent(id, revision, 'Diese Messung')) return false;
    const date = new Date(v.date);
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v.date) || !Number.isFinite(date.getTime()) ||
        v.date !== ymd(date) + 'T' + z2(date.getHours()) + ':' + z2(date.getMinutes()) || date.getTime() > Date.now()) {
      toast('Bitte einen gültigen Messzeitpunkt bis jetzt angeben');
      return false;
    }
    const temp = num(v.temp), rh = num(v.rh);
    if (temp == null || rh == null) {
      toast('Bitte Temperatur und Luftfeuchte eingeben');
      return false;
    }
    if (!validClimate(temp, rh)) return false;
    await putFormItems([{...(old || {id: uid(), type: 'roomClimate', created: new Date().toISOString()}),
      date: v.date, temp, rh, note: v.note}]);
    render();
    toast('Messung gespeichert');
  });
  if(old){
    $('form',sheet).insertAdjacentHTML('beforeend','<button type="button" class="btn danger block" data-remove-room-measurement>Messung löschen</button>');
    $('[data-remove-room-measurement]',sheet).onclick=saveAction(sheet,async()=>{
      if(!invCurrent(id,revision,'Diese Messung')||!await confirmDlg('Diese Raumklima-Messung wirklich löschen?','Löschen',true)||!invCurrent(id,revision,'Diese Messung'))return;
      await putFormItems([],[],[id]);closeOverlay(sheet);render();toast('Messung gelöscht');
    });
  }
}

// A single dot is not a trend: start with the shortest period that shows two measurements.
function roomClimatePeriod(entries) {
  const wanted = Math.min(2, entries.length);
  return CHART_PERIODS.map(([days]) => days).find(days => {
    const range = chartPeriod(days, entries);
    return entries.filter(entry => chartInPeriod(entry, range)).length >= wanted;
  }) ?? 0;
}

function roomClimateRange(measurements, key, label, unit) {
  let low = Infinity, high = -Infinity;
  for (const m of measurements) {
    low = Math.min(low, m[key]);
    high = Math.max(high, m[key]);
  }
  const values = low === high ? fmtN(low, 2) : `${fmtN(low, 2)} bis ${fmtN(high, 2)}`;
  return `<div><b>${label}</b><span>${measurements.length ? `${values} ${unit}` : '—'}</span></div>`;
}

function roomClimateRow(entry) {
  const time = fmtDay(entry.date.slice(0, 10)) + ' · ' + entry.date.slice(11, 16);
  const isMeasurement = entry.type === 'roomClimate';
  return `<article class="card room-climate-row" ${isMeasurement ? 'data-room-measurement' : 'data-room-climate-event'}>
    <div class="row">
      ${isMeasurement ? picsartIcon('roomClimate') : roomCategoryIcon(entry.category)}
      <div class="grow1"><b data-user-text>${isMeasurement ? `${fmtN(entry.temp, 2)} °C · ${fmtN(entry.rh, 2)} %` : esc(entry.title)}</b>
        <time datetime="${esc(entry.date)}" class="muted small">${esc(time)}</time></div>
      ${isMeasurement ? `<button class="btn" onclick="${invCall('editRoomMeasurement', entry.id)}">Bearbeiten</button>` : ''}
    </div>
    ${entry.note ? `<p class="enote" data-user-text>${esc(entry.note)}</p>` : ''}
  </article>`;
}

function vRoomClimate() {
  const metric = R.chartMetric === 'rh' ? 'rh' : 'temp';
  const {title, unit} = CHART_METRICS[metric];
  const roomEntries = roomMeasurements();
  const days = chartSelectedPeriod(roomClimatePeriod(roomEntries));
  const logEntries = roomLogEntries().filter(entry => !entry.cancelled && !entry.archived);
  const range = chartPeriod(days, [...roomEntries, ...logEntries]);
  const measurements = roomEntries.filter(entry => chartInPeriod(entry, range));
  const events = logEntries.filter(entry => chartInPeriod(entry, range));
  const history = [...measurements, ...events].sort(byDate);
  const limit = R.roomClimateLimit || 20;
  const data = chartPoints(measurements, entry => entry[metric]);
  return head('Growraum-Klima') + `<div class="wrap room-climate">
    <div class="row room-climate-actions">
      <button class="btn primary" data-new-room-measurement onclick="editRoomMeasurement()">+ Messung eintragen</button>
      <button class="btn" type="button" onclick="go({v:'roomTodos',todoFilter:'equipment'})">${picsartIcon('tools')} Ausrüstung</button>
    </div>
    ${chartPeriodControls(days)}
    <div class="chart-controls">
      <label class="field"><span>Messwert</span><select data-chart-metric aria-label="Messwert" onchange="setChartMetric(this.value)">
        <option value="temp" ${metric === 'temp' ? 'selected' : ''}>Temperatur</option><option value="rh" ${metric === 'rh' ? 'selected' : ''}>Luftfeuchte</option>
      </select></label>
    </div>
    <h2 class="h2">Tiefst- und Höchstwerte</h2>
    <div class="room-climate-ranges">
      ${roomClimateRange(measurements, 'temp', 'Temperatur', '°C')}
      ${roomClimateRange(measurements, 'rh', 'Luftfeuchte', '%')}
    </div>
    ${chartSection([{title, unit, metric, range, events: [], sets: [{label: title, data}], openPoint: editRoomMeasurement}], false)}
    <h2 class="h2">Messungen und Raumaktionen</h2>
    ${history.slice(0, limit).map(roomClimateRow).join('') || '<p class="muted">Keine Einträge im gewählten Zeitraum.</p>'}
    ${history.length > limit ? '<button class="btn block" onclick="showMore(\'roomClimateLimit\', (R.roomClimateLimit || 20) + 20)">Weitere Einträge anzeigen</button>' : ''}
  </div>`;
}
