/* Measuring checklist. Opens the same forms and records that the models already read. */
const simMeasureButton = (label, action, ...args) =>
  `<button class="btn" type="button" onclick="${invCall(action, ...args)}">${label}</button>`;
const simMeasureCard = (title, items, actions = '') =>
  `<section class="card sim-measure-card"><h2>${title}</h2><dl>${items.map(([name, text]) => `<dt>${name}</dt><dd>${text}</dd>`).join('')}</dl><div class="chips">${actions}</div></section>`;

function vSimulationMeasurements() {
  const tents = lightTents(), env = tents.find(item => item.id === R.id) || tents[0];
  const choose = env ? `<div class="pot-choose">${simTents(tents, env)}</div>` : '';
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
  const potCard = plant ? card('Topf und Drain', [
    ['Topfgröße', potLiters(plant.pot) ? fmtN(potLiters(plant.pot)) + ' L eingetragen' : 'Am gewählten Topf in Litern erfassen.'],
    ['Bei den nächsten 2–3 normalen Gaben', 'Je Topf Gießmenge und gesammelten Ablauf in Litern, dazu EC der Nährlösung und Runoff-EC in µS/cm eintragen. pH und Runoff-pH ergänzen. Das Modell nutzt Ablaufanteile von 0 bis 40 % aus Einzelmessungen der letzten 21 Tage.'],
    ['Im Modell', pot.missing ? 'Für diesen Topf fehlen noch Modell-Eingaben.' : `${pot.readings} Drain-EC-Werte · ${pot.poured} Gaben mit Menge${pot.runoffShare != null ? ' · Ablaufanteil aus Messpaaren' : ' · Ablaufanteil wird geschätzt'}`],
  ], `<label class="field"><span>Topf für die Messung</span><select data-sim-measure-plant>${plants.map(item => `<option value="${esc(item.id)}" ${item.id === plant.id ? 'selected' : ''}>${esc(item.name)}</option>`).join('')}</select></label>`
    + simMeasureButton('Topfgröße eintragen', 'editPlant', plant) + simMeasureButton('Gabe und Drain eintragen', 'editLog', {envId:env.id, plantIds:[plant.id], acts:['feed']})) : '';
  if (plant) R.after = () => {
    $('[data-sim-measure-plant]').onchange = event => {
      R.measurePlant = event.target.value; render(); $('[data-sim-measure-plant]')?.focus({preventScroll:true});
    };
  };
  return choose + `<div class="sim-measure">` + potCard + card('Licht und Aufbau', [
    ['Einmal und nach einem Umbau', 'Innenmaße, Pflanzenfläche, Pflanzenhöhe ab Substrat und Abstand von der Leuchte bis zu den obersten Blättern messen.'],
    ['Je Lampe', 'Leuchtfläche, Position, Dimmstufe und Leistung erfassen. Falls vorhanden, die gemessene Leistung der Leuchte in Watt eintragen. Den Reflexionsgrad der Innenwände laut Datenblatt im Zeltplan ergänzen.'],
    ['Im Modell', light && !light.missing ? `${light.every.length} Leuchte(n) mit Watt · Lampenabstand ${light.plan.gap ? fmtN(light.plan.gap) + ' cm eingetragen' : 'geschätzt'}` : 'Zeltmaße oder Lampenleistung fehlen.'],
  ], lamps + geometry) + card('Klima im Zelt', [
    ['Bei Licht an und bei Licht aus', 'Je eine Messung von Temperatur und Luftfeuchte am gleichen Ort auf Höhe der Pflanzen erfassen. Messzeit und Lichtzustand prüfen.'],
    ['Messung bei Licht an', air?.missing && !air.missing.includes('climate') ? 'Zeltmaße oder Lampendaten fehlen noch.' : date(air?.tent?.day)], ['Messung bei Licht aus', air?.missing ? 'Wird angezeigt, sobald das Klimamodell starten kann.' : date(air?.tent?.night)],
    ['Nach Umbauten', 'Abluftstufe, Schlauchdurchmesser und -länge, Bögen, Filter und Positionen der Ventilatoren im Lüftungsplan prüfen. Wenn möglich die tatsächliche Abluft in m³/h bei dieser Stufe messen und eintragen.'],
  ], env ? simMeasureButton('Zeltklima eintragen', 'editLog', {envId:env.id, acts:['env']}) +
       (air && !air.missing ? simMeasureButton('Lüftung einrichten','editAirPlan',env.id) : '') : '')
  + card('Growraum und Zuluft', [
    ['Zeitnah zum Zeltklima', 'Temperatur und Luftfeuchte außerhalb der Zelte im Growraum messen. Für die Zuluft zusätzlich direkt vor der Tür auf der anderen Seite messen.'],
    ['Raumklima', date(room)],
    ['Zuluft im Raumplan', plan?.fresh?.temp != null && plan.fresh.rh != null ? `${fmtN(plan.fresh.temp,1)} °C · ${fmtN(plan.fresh.rh,0)} % eingetragen` : 'Temperatur und Luftfeuchte fehlen.'],
    ['Aufbau', 'Raummaße, Zeltpositionen, Tür, Vorhangspalt, Schächte und Geräte nachmessen. Für einen Umluftventilator Luftmenge und Blasrichtung in „Anordnen“ eintragen.'],
  ], simMeasureButton('Raumklima eintragen','editRoomMeasurement') + simMeasureButton('Raumplan und Zuluft','editRoomPlan') +
       simMeasureButton('Zum 3D-Raum','openSimPart','air',ROOM_VIEW))
  + '</div>';
}
