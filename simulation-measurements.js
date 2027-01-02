/* Measuring checklist. Opens the same forms and records that the models already read. */
const simMeasureButton = (label, action, ...args) =>
  `<button class="btn" type="button" onclick="${invCall(action, ...args)}">${label}</button>`;
const simMeasureCard = (title, items, actions = '') =>
  `<section class="card sim-measure-card"><h2>${title}</h2><dl>${items.map(([name, text]) => `<dt>${name}</dt><dd>${text}</dd>`).join('')}</dl><div class="chips">${actions}</div></section>`;

function vSimulationMeasurements() {
  const tents = lightTents(), env = tents.find(item => item.id === R.id) || tents[0];
  const light = env && lightData(env), air = env && growingPlants(env.id).length ? airData(env) : null;
  const plants = env && isPotTent(env) ? growingPlants(env.id) : [];
  const plant = plants.find(item => item.id === R.measurePlant) || plants[0];
  const pot = plant && potData(env, plant.id);
  const recent = addDays(ymd(), -AIR_READING_DAYS);
  const room = roomMeasurements().find(item => item.date <= nowLocal() && item.date.slice(0, 10) >= recent);
  const plan = roomPlan();
  const date = reading => reading ? esc(fmtShort(reading.date)) + ' · ' + esc(reading.date.slice(11, 16)) : 'fehlt im Modellzeitraum';
  const geometry = env ? simMeasureButton('Zelt bearbeiten', 'editEnv', env) : '';
  const lamps = env && tentSpace(env) ? simMeasureButton('Zeltplan und Lampen', 'editTentPlan', env.id) : geometry;
  const card = (title, items, actions) => simMeasureCard(title, items, actions);
  const lastPoints = env ? logsOfEnv(env.id).filter(log => log.envId === env.id && log.env?.measurePoint).sort((a,b) => b.date.localeCompare(a.date)) : [];
  const unique = new Map();
  for (const log of lastPoints) if (!unique.has(log.env.measurePoint.name)) unique.set(log.env.measurePoint.name, log);
  const pointCard = env && tentSpace(env) ? card('Messpunkte im Zelt', [
    ['Referenz', 'Miss bei Licht an und aus am selben Punkt auf Höhe der Pflanzenspitzen. Die genaue Position mit allen drei Abständen geht in den Klimaabgleich ein.'],
    ['Blattklima', 'Wenn du ein Blattthermometer hast, miss am gleichen Punkt und zur gleichen Zeit auch die Blattoberfläche. Daraus berechnet die App das Blatt-VPD für den Vergleich mit dem Modell.'],
    ['Kontrolle', 'Miss möglichst direkt danach zwischen den Pflanzen und knapp über der Abtropfwanne. Halte Licht, Lüfterstufen und Türstellung gleich. Die Klimaansicht zeigt die Abweichung für Kontrollmessungen binnen 90 Minuten zur Referenz.'],
    ...[...unique.values()].slice(0, 6).map(log => [esc(log.env.measurePoint.name), `${date(log)} · ${log.env.measurePoint.role === 'check' ? 'Kontrolle' : 'Referenz'} · ${simMeasureButton('Erneut messen', 'editSimPoint', env.id, log.id)} ${simMeasureButton('Messpunkt bearbeiten', 'editSimPoint', env.id, log.id, true)}`]),
  ], simMeasureButton('Messpunkt eintragen', 'editSimPoint', env.id)) : '';
  const potCard = plant ? card('Topf und Drain', [
    ['Topfgröße', potLiters(plant.pot) ? fmtN(potLiters(plant.pot)) + ' L eingetragen' : 'Am gewählten Topf in Litern erfassen.'],
    ['Bei den nächsten 2–3 normalen Gaben', 'Je Topf Gießmenge und gesammelten Ablauf in Litern, dazu EC der Nährlösung und Runoff-EC in µS/cm eintragen. pH und Runoff-pH ergänzen. Das Modell nutzt Ablaufanteile von 0 bis 40 % aus Einzelmessungen der letzten 21 Tage.'],
    ['Zusätzliche Kontrolle', 'Wiege denselben Topf vor dem Gießen und nach dem Abtropfen. Notiere Gewicht und Uhrzeit. Die Gewichte dienen als Vergleich für die Trocknung.'],
    ['Im Modell', pot.missing ? 'Für diesen Topf fehlen noch Modell-Eingaben.' : `${pot.readings} Drain-EC-Werte · ${pot.poured} Gaben mit Menge${pot.runoffShare != null ? ' · Ablaufanteil aus Messpaaren' : ' · Ablaufanteil wird geschätzt'}`],
  ], `<label class="field"><span>Topf für die Messung</span><select data-sim-measure-plant>${plants.map(item => `<option value="${esc(item.id)}" ${item.id === plant.id ? 'selected' : ''}>${esc(item.name)}</option>`).join('')}</select></label>`
    + simMeasureButton('Topfgröße eintragen', 'editPlant', plant) + simMeasureButton('Gabe und Drain eintragen', 'editLog', {envId:env.id, plantIds:[plant.id], acts:['feed']})) : '';
  if (plant) R.after = () => {
    $('[data-sim-measure-plant]').onchange = event => {
      R.measurePlant = event.target.value; render(); $('[data-sim-measure-plant]')?.focus({preventScroll:true});
    };
  };
  return `<div class="sim-measure">` + pointCard + potCard + card('Licht und Aufbau', [
    ['Einmal und nach einem Umbau', 'Innenmaße, Pflanzenfläche, Pflanzenhöhe ab Substrat und Abstand von der Leuchte bis zu den obersten Blättern messen. Miss auch den Kronendurchmesser für Lichtverteilung und Luftwege.'],
    ['Je Lampe', 'Leuchtfläche, Position, Dimmstufe und Leistung erfassen. Falls vorhanden, die gemessene Leistung der Leuchte in Watt eintragen. Den Reflexionsgrad der Innenwände laut Datenblatt im Zeltplan ergänzen.'],
    ['Im Modell', light && !light.missing ? `${light.every.length} Leuchte(n) mit Watt · Lampenabstand ${light.lampDistance.value ? fmtN(light.lampDistance.value, 1) + ' cm · ' + (light.lampDistance.reading ? 'Tagebuch' : 'Voreinstellung') : 'geschätzt'}` : 'Zeltmaße oder Lampenleistung fehlen.'],
  ], (env ? simMeasureButton('Lampenabstand eintragen', 'editLog', {envId:env.id,acts:['measure'],lampGapEntry:true}) : '') + lamps + geometry + (env && tentSpace(env) && growingPlants(env.id).length ? simMeasureButton('Töpfe und Pflanzen', 'editTentPlants', env.id) : '')) + card('Klima im Zelt', [
    ['Bei Licht an und bei Licht aus', 'Je eine Messung von Temperatur und Luftfeuchte am gleichen Ort auf Höhe der Pflanzen erfassen. Messzeit und Lichtzustand prüfen.'],
    ['Messung bei Licht an', air?.missing && !air.missing.includes('climate') ? 'Zeltmaße oder Lampendaten fehlen noch.' : date(air?.tent?.day)], ['Messung bei Licht aus', air?.missing ? 'Wird angezeigt, sobald das Klimamodell starten kann.' : date(air?.tent?.night)],
    ['Nach Umbauten', 'Abluftstufe, Schlauchdurchmesser und -länge, Bögen, Filter und Positionen der Ventilatoren im Lüftungsplan prüfen. Wenn möglich die tatsächliche Abluft in m³/h bei dieser Stufe messen und eintragen.'],
  ], env ? simMeasureButton('Zeltklima eintragen', 'editLog', {envId:env.id, acts:['env']}) +
       (tentSpace(env) ? simMeasureButton('Lüftung einrichten','editAirPlan',env.id) : '') : '')
  + card('Growraum und Zuluft', [
    ['Zeitnah zum Zeltklima', 'Temperatur und Luftfeuchte außerhalb der Zelte im Growraum messen. Für die Zuluft zusätzlich direkt vor der Tür auf der anderen Seite messen.'],
    ['Raumklima', date(room)],
    ['Zuluft im Raumplan', plan?.fresh?.temp != null && plan.fresh.rh != null ? `${fmtN(plan.fresh.temp,1)} °C · ${fmtN(plan.fresh.rh,0)} % eingetragen` : 'Temperatur und Luftfeuchte fehlen.'],
    ['Aufbau', 'Raummaße, Zeltpositionen, Tür, Vorhangspalt, Schächte und Geräte nachmessen. Für einen Umluftventilator Luftmenge und Blasrichtung in „Anordnen“ eintragen.'],
  ], simMeasureButton('Raumklima eintragen','editRoomMeasurement') + simMeasureButton('Raumplan und Zuluft','editRoomPlan') +
       simMeasureButton('Zum 3D-Raum','openSimPart','air',ROOM_VIEW))
  + '</div>';
}

/* Coordinates are stored as measured, with the origin at the left wall, floor and entrance. */
function simPointAt(point, space) {
  if (!space || !point || !['reference', 'check'].includes(point.role)) return null;
  const {width, height, depth} = space, {x, y, z} = point;
  if (![x, y, z].every(Number.isFinite) || x < 0 || x > width || y < 0 || y > height || z < 0 || z > depth) return null;
  return {x: x - width / 2, y, z: depth / 2 - z};
}

function editSimPoint(envId, repeatId, editing = false) {
  const env = get(envId), space = env && tentSpace(env);
  if (!space) return;
  const prior = get(repeatId), point = prior?.envId === envId ? prior.env?.measurePoint : null;
  if (editing && !point) return;
  const entry = editing ? prior : null;
  const sheet = openOverlay(`<div class="shead"><button class="btn" data-x>Abbrechen</button><b>Klima am Messpunkt</b><button class="btn primary" data-s>Sichern</button></div>
    <div class="sbody"><div class="in"><p>${esc(env.name)}</p>
    <label class="field"><span>Messpunkt</span><input name="name" maxlength="60" value="${esc(point?.name || '')}" placeholder="z. B. Zwischen den Pflanzen"></label>
    <label class="field"><span>Verwendung</span><select name="role"><option value="reference">Referenz für den Abgleich</option><option value="check" ${point?.role === 'check' ? 'selected' : ''}>Kontrollpunkt zum Vergleichen</option></select></label>
    <div class="grid2">${nf('x','Ab linker Wand (cm)',point?.x)}${nf('z','Ab Eingang (cm)',point?.z)}${nf('y','Über dem Boden (cm)',point?.y)}</div>
    <label class="field"><span>Messzeit</span><input type="datetime-local" name="date" value="${esc((entry?.date || nowLocal()).slice(0,16))}"></label>
    <label class="field"><span>Licht zum Messzeitpunkt</span><select name="light"><option value="">Bitte wählen</option><option value="on" ${entry?.env.lightState === 'on' ? 'selected' : ''}>Licht an</option><option value="off" ${entry?.env.lightState === 'off' ? 'selected' : ''}>Licht aus</option></select></label>
    <div class="grid2">${nf('temp','Temperatur (°C)',entry?.env.temp)}${nf('rh','Luftfeuchte (%)',entry?.env.rh)}</div>
    ${nf('leafTemp','Blatttemperatur (°C, optional)',entry?.env.leafTemp)}
    <label class="field"><span>Notiz zum Aufbau</span><input name="note" value="${esc(entry?.note || '')}" placeholder="z. B. Abluft 60 %, Tür geschlossen"></label>
    ${entry ? '<button class="btn danger block" type="button" style="margin-top:20px" data-del>Messung löschen</button>' : ''}
    </div></div>`);
  const field = name => sheet.querySelector(`[name=${name}]`), value = name => field(name).value, number = name => field(name).valueAsNumber;
  const remove = $('[data-del]', sheet);
  if (remove) remove.onclick = saveAction(sheet, async () => {
    if (!invCurrent(entry.id, entry.updated, 'Dieser Messpunkt')) return;
    if (!await confirmDlg('Diese Messung löschen?', 'Löschen', true)) return;
    if (!invCurrent(entry.id, entry.updated, 'Dieser Messpunkt')) return;
    await deleteDiaryEntry(get(entry.id)); closeOverlay(sheet); render();
  });
  $('[data-s]', sheet).onclick = saveAction(sheet, async () => {
    const current = get(envId), name = value('name').trim(), date = value('date'), lightState = value('light');
    const measurePoint = {name, role: value('role'), x: number('x'), y: number('y'), z: number('z')};
    const temp = number('temp'), rh = number('rh'), leafTemp = number('leafTemp');
    if (!name || !simPointAt(measurePoint, current && tentSpace(current))) return toast('Bitte benenne den Messpunkt und gib seine Lage im Zelt an');
    if (!date || date > nowLocal() || !lightState) return toast('Bitte gib die Messzeit und den Lichtzustand an');
    if (![temp, rh].every(Number.isFinite)) return toast('Bitte Temperatur und Luftfeuchte eingeben');
    if (!validClimate(temp, rh)) return;
    if (entry && !invCurrent(entry.id,entry.updated,'Dieser Messpunkt')) return;
    if (field('leafTemp').validity.badInput) return toast('Bitte eine gültige Blatttemperatur eingeben');
    if (Number.isFinite(leafTemp) && !validClimate(leafTemp, null)) return;
    const values = {...entry?.env,temp,rh,lightState,lightStateSource:'manual',measurePoint};
    if (Number.isFinite(leafTemp)) values.leafTemp = leafTemp; else delete values.leafTemp;
    await putFormItems([{id:uid(), type:'log', plantIds:[], photos:[], ...entry, envId, envName:current.name, date, acts:entry?.acts || ['env'],
      note:value('note').trim(), env:values}]);
    closeOverlay(sheet); render(); toast('Messpunkt gespeichert');
  });
}
