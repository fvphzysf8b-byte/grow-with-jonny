/* Climate in the tent in 3D, the view „Klima“ of the page „Simulation“: what the app knows about the tent, the controls and the result in words.
   The calculation runs in workers that end with the view. Saved is only env.tentPlan.air from the form, see AirTent.place.
   Finished fits stay on this device. Background: docs/klima-3d.md */

const AIR_MODES = [['Wärme', '#1a5cdb,#29bdb8,#fac73d,#eb331f'], ['Feuchte', '#f5d18c,#85ccc7,#1f80db,#292499'], ['Luftstrom', '#db294d,#fab842 33%,#5cd199 67%,#b8f5ff'], ['Schimmel', '#339e5c,#b8cc47,#fa9e29,#db1a29']];
const AIR_LOOKS = [
  ['bands', 'Bahnen'], ['dust', 'Partikel'], ['arrows', 'Richtungspfeile'], ['still', 'Ruhige Zonen'],
];
const AIR_LOOK_HINTS = {
  bands: 'Die Bahnen zeigen, welchen Weg die Luft nimmt.',
  dust: 'Die Partikel folgen der Strömung und machen Wirbel sichtbar.',
  arrows: 'Die Pfeile zeigen die Richtung im Schnitt. Längere Pfeile bedeuten mehr Luftbewegung.',
  still: 'Bernstein markiert Luft unter 0,10 m/s im Schnitt. Das ist ein Modellwert.',
};
const airLookIn = kind => `<div class="pot-near air-look"><select aria-label="Luft darstellen als" data-${kind}-look>${AIR_LOOKS.map(([key, label]) => `<option value="${key}">${label}</option>`).join('')}</select></div>`;
const airSliceIn = (kind, page) => `<div class="card air-view-controls">
    <div class="air-view-top">
      <div class="air-axis" role="group" aria-label="Schnittebene"><button type="button" class="btn" data-${kind}-axis="vertical">Vertikal</button><button type="button" class="btn" data-${kind}-axis="horizontal">Horizontal</button></div>
      <button type="button" class="btn" data-${kind}-slice>Fläche</button>
      <button type="button" class="btn" data-${kind}-pause>Animation pausieren</button>
    </div>
    <label class="air-cut"><span data-${kind}-cut-label></span><input type="range" min="-1" max="1" step=".02" value="${page.cut ?? -.1}" data-${kind}-cut><output data-${kind}-cut-out></output></label>
    <p class="small muted" data-${kind}-look-hint></p>
  </div>`;
const airCutAt = ({H, D}, axis, cut) => {
  const rim = axis === 'horizontal' ? Math.min(25, H * .14) : Math.min(6, D * .1);
  return axis === 'horizontal' ? rim + (cut + 1) / 2 * (H - 2 * rim) : cut * (D / 2 - rim);
};
const airIsLayer = look => look === 'arrows' || look === 'still';
const airViewState = ({mode, look, axis, cut, slice, paused}) => ({mode, look, axis, cut: cut ?? -.1, slice, paused: !!paused});

function airBindView(kind, page, box, dimensions) {
  function sync() {
    const {mode, look, axis, slice, paused, cut} = airViewState(page);
    const horizontal = axis === 'horizontal', depth = airCutAt(dimensions, axis, cut);
    const label = horizontal ? 'Höhe' : 'Tiefe', value = `${fmtN(Math.round(horizontal ? depth : dimensions.D / 2 - depth), 0)} cm`;
    $$('[data-' + kind + '-mode]').forEach(button => button.setAttribute('aria-pressed', Number(button.dataset[kind + 'Mode']) === mode));
    $$('[data-' + kind + '-axis]').forEach(button => button.setAttribute('aria-pressed', button.dataset[kind + 'Axis'] === axis));
    box('look').value = look;
    box('slice').setAttribute('aria-pressed', look === 'still' || slice);
    box('slice').disabled = look === 'still';
    box('pause').hidden = airIsLayer(look);
    box('pause').setAttribute('aria-pressed', paused);
    box('pause').textContent = paused ? 'Animation fortsetzen' : 'Animation pausieren';
    box('cut-label').textContent = label;
    box('cut-out').textContent = value;
    box('cut').setAttribute('aria-valuetext', horizontal ? `${value} über dem Boden` : `${value} vom Eingang`);
    box('look-hint').textContent = AIR_LOOK_HINTS[look];
    airLegendIn(box('legend'), page);
  }
  const apply = () => { AirScene.set(airViewState(page)); sync(); };
  $$('[data-' + kind + '-mode]').forEach(button => button.onclick = () => {
    page.mode = Number(button.dataset[kind + 'Mode']);
    if (page.mode !== 2 && airIsLayer(page.look)) page.look = 'bands';
    apply();
  });
  box('look').onchange = () => {
    page.look = box('look').value;
    if (airIsLayer(page.look)) page.mode = 2;
    apply();
  };
  $$('[data-' + kind + '-axis]').forEach(button => button.onclick = () => {
    const axis = button.dataset[kind + 'Axis'];
    if (page.axis === axis) return;
    page.axis = axis; apply();
    AirScene.view?.tiltTo(axis === 'horizontal' ? .74 : .15);
  });
  box('cut').oninput = () => { page.cut = Number(box('cut').value); apply(); };
  box('slice').onclick = () => { page.slice = !page.slice; apply(); };
  box('pause').onclick = () => { page.paused = !page.paused; apply(); };
  sync();
}
/* Raise the number when the model changes, then every tent is fitted again. */
const AIR_CACHE = 'gwj.airFit', AIR_FORMAT = 3;
/* Readings older than this say little about the tent now. The room counts when it was measured close to the reading in the tent. Both in days. */
const AIR_READING_DAYS = 14, AIR_ROOM_DAYS = 3;
const AIR_CHOICES = {
  in: [['sideRight', 'rechte Zeltwand'], ['sideLeft', 'linke Zeltwand'], ['frontRight', 'vorne rechts'], ['frontLeft', 'vorne links'], ['frontMiddle', 'vorne Mitte'], ['frontLeft,frontRight', 'vorne, beide Ecken']],
  out: [['left', 'hinten links'], ['middle', 'hinten Mitte'], ['right', 'hinten rechts'], ['frontLeft', 'vorne links'], ['frontRight', 'vorne rechts']],
  fan: [['', 'keiner'], ['right', 'rechtes Ende'], ['left', 'linkes Ende'], ['frontRight', 'Ecke vorne rechts'], ['frontLeft', 'Ecke vorne links'], ['backRight', 'Ecke hinten rechts'], ['backLeft', 'Ecke hinten links']],
  aim: [['', 'über die Pflanzen'], ['right', 'nach rechts'], ['left', 'nach links'], ['back', 'nach hinten'], ['front', 'nach vorne'], ['up', 'nach oben'], ['down', 'nach unten']],
  height: [['top', 'über den Pflanzen'], ['tips', 'auf Höhe der Spitzen'], ['low', 'unter dem Blätterdach']],
};
const AIR_OPPOSITE = {left: 'right', right: 'left', frontLeft: 'backRight', backRight: 'frontLeft', frontRight: 'backLeft', backLeft: 'frontRight'};
/* m/s right at a fan. More than this is a typing error. */
const AIR_FASTEST = 12;
let airPage = {mode: 2, look: 'bands', slice: true, axis: 'vertical'}, airFrameId = 0;

/* ---------- What the app knows ---------- */

const airTents = () => envs().filter(env => env.kind !== 'dry' && !isDomeEnv(env));
const airLampWatt = lamp => lamp.measuredWatt ?? (lamp.dimmable && lamp.percent != null ? lamp.maxWatt * lamp.percent / 100 : lamp.maxWatt) ?? 0;
/* The lamps that hang at a time, with their places and their power. */
function airLamps(env, {width, depth}, date) {
  const every = effectiveLamps(env, date), on = every.filter(lamp => lamp.enabled), places = tentHang(env, on, every, width, depth);
  return on.map((lamp, index) => { const {x, z, w, d} = places[index]; return {x, z, w, d, watt: airLampWatt(lamp), name: lamp.name || `Lampe ${index + 1}`, assumed: lamp.dimmable && lamp.percent == null && lamp.measuredWatt == null}; }).filter(lamp => lamp.watt > 0);
}
const airWatt = lamps => lamps.reduce((sum, lamp) => sum + lamp.watt, 0);
/* Entered at the tent, else what the plan of the room says about it. */
const airEntered = env => env.tentPlan?.air || roomPlan()?.tents.find(tent => tent.env === env.id)?.air;
/* Without an entry: fresh air low on one side, exhaust high on the other, fans as in the equipment. */
function airSetup(env) {
  const air = airEntered(env); if (air) return air;
  const fans = (env.equipment || []).filter(item => item.type === 'circ').length;
  return {in: ['sideRight'], out: 'left', fans: [['right', 'top'], ['left', 'top']].slice(0, fans)};
}

function airData(env) {
  const plants = growingPlants(env.id), size = tentSpace(env), missing = [], stamp = nowLocal(), oldest = addDays(ymd(), -AIR_READING_DAYS);
  if (!plants.length) return {missing: ['plants']};
  const readings = logsOfEnv(env.id).filter(log => log.envId === env.id && log.env?.temp != null && log.env.rh != null && log.date <= stamp && log.date.slice(0, 10) >= oldest).sort((a, b) => b.date.localeCompare(a.date));
  const references = readings.filter(log => !log.env.measurePoint || log.env.measurePoint.role === 'reference' && simPointAt(log.env.measurePoint, size));
  const read = log => ({T: Number(log.env.temp), rh: Number(log.env.rh), date: log.date,
    point: simPointAt(log.env.measurePoint, size) || undefined, name: log.env.measurePoint?.name,
    ...(Number.isFinite(log.env.leafTemp) ? {leafTemp: log.env.leafTemp} : {})});
  const phaseOf = log => climateLightState(log) || 'on';
  const reading = light => { const log = references.find(item => item.env.measurePoint && phaseOf(item) === light) || references.find(item => phaseOf(item) === light); return log && read(log); }, day = reading('on'), night = reading('off');
  const lampSignature = date => JSON.stringify(size && airLamps(env,size,date).map(({x,z,w,d,watt})=>[x,z,w,d,watt]));
  const currentLampSignature = lampSignature(stamp);
  const daySetupMatches = !day || lampSignature(day.date) === currentLampSignature;
  const checksFor = (reference, light) => {
    if (!reference || light === 'on' && !daySetupMatches) return [];
    const nearest = new Map(), gap = log => Math.abs(potMs(log.date) - potMs(reference.date));
    for (const log of readings) {
      const point = log.env.measurePoint;
      if (point?.role !== 'check' || !simPointAt(point, size) || phaseOf(log) !== light || gap(log) > 90 * 60e3 || light === 'on' && lampSignature(log.date) !== currentLampSignature) continue;
      const before = nearest.get(point.name);
      if (!before || gap(log) < gap(before)) nearest.set(point.name, log);
    }
    return [...nearest.values()].slice(0, 8).map(read);
  };

  const then = size && airLamps(env, size, day?.date), now = size && airLamps(env, size);
  if (!size) missing.push('area'); else if (!then.length) missing.push('lamp');
  if (!day) missing.push('climate');
  if (missing.length) return {missing};
  const away = item => Math.abs(potMs(item.date) - potMs(day.date)) / (24 * POT_HOUR), near = roomMeasurements().filter(item => away(item) <= AIR_ROOM_DAYS).sort((a, b) => away(a) - away(b))[0];
  const main = plants.find(plant => curPhase(plant).k === 'flower') || plants[0], phase = curPhase(main).k, week = Math.max(1, Math.floor(dayDiff(main.phases?.[phase] || ymd(), ymd()) / 7) + 1), pots = potVolume(env), {width: W, depth: D, height: H} = size;
  const tent = {
    W, D, H, stand: tentPots(env, W, D), individual: tentPlantLayout(env, size, plants), liters: pots.size || 11, phase, flowerDay: phase === 'flower' ? week * 7 - 3 : 0, canopy: potCanopy(phase, week), tall: env.tentPlan?.tall || null, gap: tentLampDistance(env).value,
    watt: airWatt(then), lamps: then, day, night: night || null, room: near ? {T: near.temp, rh: near.rh, date: near.date} : {T: Math.min(20, day.T - 3), rh: 55},
  };
  tent.gap = tentLayoutLampGap(tent.individual) ?? tent.gap;
  const checks = {on: checksFor(day, 'on'), off: checksFor(night, 'off')};
  const target = TARGET[phase] || TARGET.veg, setup = airSetup(env), current = now.length ? now : then;
  const geometry = tent.individual.map(({x, z, rect, R, w, d, H, plantH, plantR}) => ({x, z, rect, R, w, d, H, plantH, plantR}));
  // Leaf checks are observations for validation only. Keep them out of the climate fit.
  const airOnly = ({leafTemp, name, ...reading}) => reading;
  const key = airHash([AIR_FORMAT, {...tent, individual: geometry,
    day: airOnly(day), night: night ? airOnly(night) : null}, airFitSetup(setup)]);
  const checksKey = JSON.stringify(checks);
  const leafKey = airHash([day.name, day.leafTemp, night?.name, night?.leafTemp, checksKey]);
  return {env: env.id, name: env.name, tone: envTone(env), door: tentDoor(env, W), checks, daySetupMatches,
    target: {T: target.t, rh: target.h}, tent, current, setup, planned: !!airEntered(env), key,
    waysKey: airHash([key, current]), checksKey, leafKey};
}
function airHash(value) { let hash = 7; for (const char of JSON.stringify(value)) hash = (hash * 31 + char.charCodeAt(0)) | 0; return String(hash); }
const airStore = {
  all() { try { return JSON.parse(localStorage.getItem(AIR_CACHE)) || {}; } catch { return {}; } },
  save(env, values) { try { localStorage.setItem(AIR_CACHE, JSON.stringify({...this.all(), [env]: values})); } catch { /* The next visit calculates again. */ } },
};

/* ---------- Page ---------- */

const AIR_MISSING = {
  area: env => ['Die Zeltgröße fehlt, zum Beispiel 120x240x200.', `<button class="btn block" onclick="editEnv(get('${env.id}'))">Zelt bearbeiten</button>`],
  lamp: env => ['Es ist keine Lampe mit Leistung eingetragen, die an ist.', `<button class="btn block" onclick="editEnv(get('${env.id}'))">Zelt bearbeiten</button>`],
  climate: env => [`Es fehlt eine Referenzmessung bei Licht an. Erfasse Temperatur und Luftfeuchte für einen Zeitpunkt in den letzten ${AIR_READING_DAYS} Tagen.`, `<button class="btn block" data-color="climate" onclick="${invCall('quickClimate', env.id)}">Klima eintragen</button>`],
};
function vAir() {
  if (R.id === ROOM_VIEW) return vRoom();
  const tents = airTents(), env = tents.find(item => item.id === R.id) || tents.find(item => growingPlants(item.id).length) || tents[0];
  if (!env) return '<div class="card pot-empty"><b>Noch kein Zelt zum Simulieren</b><p>Sobald in einem Zelt Pflanzen wachsen, siehst du hier die Luft in 3D.</p></div>';
  return airPageHTML(env);
}
function airPageHTML(env) {
  if (!growingPlants(env.id).length) return tentDomeButton(env) + tentOccupancy(env) + tentOverview(env);
  const data = airData(env);
  const plants = `<div class="pot-choose">${tentPlantsButton(env)}</div>${tentOccupancy(env)}`;
  if (data.missing) return `${plants}<div class="card pot-empty"><b>Für das Klima fehlt noch etwas</b>${data.missing.map(key => { const [text, action] = AIR_MISSING[key](env); return `<p>${text}</p>${action}`; }).join('')}</div>${tentSpace(env) ? tentOverview(env) : ''}`;
  R.after = () => mountAir(data);
  return `${plants}<div class="sim-workspace"><div class="sim-results">  <div class="card pot-ahead" data-air-finding aria-live="polite"></div>
  <div class="tiles pot-tiles" data-air-tiles></div>
<div data-air-reference></div><div data-air-baseline></div><div data-air-leaf></div></div>${simScene("air", `<div class="pot-stage air-stage" data-air-stage>
    <div class="pot-time" data-air-state role="status"></div>
    ${airLookIn('air')}
    <div class="air-pins" data-air-pins aria-hidden="true"></div>
    <div class="pot-legend" data-air-legend></div>
    <div class="pot-views" role="group" aria-label="Was zeigen die Farben?">${AIR_MODES.map(([name], index) => `<button data-air-mode="${index}">${name}</button>`).join('')}</div></div>
  ${airSliceIn('air', airPage)}
`)}</div>
  <div class="card air-controls" data-air-controls></div>
  <div data-air-checks></div>
  <div data-air-ways></div>
  <div data-air-duct></div>
  <div class="card air-setup"><b>Dein Aufbau</b><p class="small" data-air-setup></p><div class="pot-buttons"><button class="btn" data-air-plan>Lüftung einrichten</button><button class="btn" data-air-tent>Zelt einrichten</button></div></div>
  <details class="card pot-basis"><summary><span class="grow1">Womit gerechnet wird</span></summary><div data-air-basis></div></details>`;
}

const airBox = name => $(`[data-air-${name}]`), airCopy = value => JSON.parse(JSON.stringify(value));
const airRange = ([low, high], digits) => fmtN(low, digits) === fmtN(high, digits) ? fmtN(low, digits) : `${fmtN(low, digits)} – ${fmtN(high, digits)}`;
const airFlower = () => airPage.data.tent.phase === 'flower';

function mountAir(data) {
  const page = airPage, stage = airBox('stage');
  if (page.data?.env !== data.env || page.data.waysKey !== data.waysKey || !page.front) {
    airStop();
    const known = airStore.all()[data.env], fit = known?.key === data.key ? known.fit : null;
    Object.assign(page, {data, fit, ways: known?.waysKey === data.waysKey ? known.ways : null, list: [], setup: airCopy(data.setup), light: true, exhaust: 1, wind: 1, lamp: 'all', way: '', duct: '', values: null, picture: null, range: null, fitting: !fit, busy: true, failed: ''});
    page.front = airWorker(airHear); airRun(); airHelp();
  } else {
    /* Only the way of the exhaust was entered: the fit stays, what was tried out ends. */
    const other = JSON.stringify(page.data.setup) !== JSON.stringify(data.setup), changedChecks = page.data.checksKey !== data.checksKey || page.data.leafKey !== data.leafKey; Object.assign(page, {data});
    if (other) { Object.assign(page, {setup: airCopy(data.setup), exhaust: 1, wind: 1, way: '', duct: ''}); }
    if (other || changedChecks) airRun();
  }
  airBindView('air', page, airBox, page.data.tent);
  airBox('plan').onclick = () => editAirPlan(data.env);
  airBox('tent').onclick = () => editTentPlan(data.env);
  airAll();
  PotScene.load().then(() => {
    if (!stage.isConnected) return;
    if (!AirScene.mount(stage, data.env, {turn: data.setup.in.includes('sideRight') ? -.3 : .3, tilt: page.axis === 'horizontal' ? .74 : .1})) return airFail('Die 3D-Ansicht geht auf diesem Gerät nicht. Die berechneten Werte stehen in der Ergebnisübersicht.');
    airBuild();
    new ResizeObserver((_, observer) => stage.isConnected ? AirScene.resize(stage) : observer.disconnect()).observe(stage);
  }).catch(() => { if (stage.isConnected) airFail('Die 3D-Ansicht konnte nicht geladen werden. Die berechneten Werte stehen in der Ergebnisübersicht.'); });
  cancelAnimationFrame(airFrameId); airFrameId = requestAnimationFrame(airLoop);
}
function airFail(text) { airPage.failed = text; airTell(); }
function airStop() { const {front, back} = airPage; front?.terminate(); back?.terminate(); airPage.front = airPage.back = null; }
/* Draws while the view is open. Leaving it ends the calculation. */
function airLoop(now) {
  const stage = airBox('stage');
  if (!stage) { if (!roomBox('stage')) AirScene.view?.leave(); return airStop(); }
  airFrameId = requestAnimationFrame(airLoop);
  if (stage.closest('[inert]') || document.body.classList.contains('modal') || !AirScene.ready || !AirScene.view.due(now)) return;
  AirScene.draw(now); airPins();
}

/* ---------- Talking to the workers ---------- */

let airToken = 0;
function airWorker(hear) {
  const worker = new Worker(`tent3d-air-worker.js?v=${APP_BUILD}`);
  worker.onmessage = ({data}) => { if ((worker === airPage.back || worker === airPage.front && data.token === airToken) && airBox('stage')) hear(data); };
  worker.onerror = () => { if (worker === airPage.front) airFail('Die Berechnung ist abgebrochen. Bitte die Seite neu öffnen.'); };
  return worker;
}
/* The tent with the lamps chosen on the page. A single lamp hangs in the middle, like in the plan. */
function airLit() {
  const {data, lamp} = airPage, {stand} = data.tent, one = data.current[lamp], lamps = one ? [{...one, x: stand.x, z: stand.z}] : data.current;
  return {...data.tent, lamps, watt: airWatt(lamps)};
}
const airBlow = ({setup, wind}) => wind === 1 ? setup : {...setup, fans: setup.fans.map(([place, height, own]) => [place, height, {...own, boost: wind}])};
function airRun() {
  const {data, front, light, exhaust, fit} = airPage; if (!front) return;
  airPage.busy = true; airPage.values = null;
  front.postMessage({do: 'live', token: ++airToken, tent: data.tent, setup: airBlow(airPage), measured: data.setup, checks: data.checks[light ? 'on' : 'off'], fit, now: {light, exhaust, tent: airLit()}});
}
function airHear(message) {
  const page = airPage;
  if (message.kind === 'picture') { page.fitting = message.note === 'fit'; airScale(message); page.picture = message; if (AirScene.ready) airShow(); }
  if (message.kind === 'fit') { page.fit = message.fit; airRemember(); airBasis(); airDuct(); airHelp(); }
  if (message.kind === 'values') { page.values = message; page.fitting = false; page.busy = !message.done; airTell(); }
}
const airRemember = () => { const {data, fit, ways} = airPage; airStore.save(data.env, {key: data.key, fit, waysKey: ways && data.waysKey, ways}); };
/* The comparison runs once, beside the picture. */
function airHelp() {
  const page = airPage; if (page.ways || page.back || !page.fit) return;
  page.back = airWorker(message => {
    if (message.kind === 'way') page.list.push({way: message.way, judge: message.judge});
    if (message.kind === 'ways') { page.ways = page.list; page.back.terminate(); page.back = null; airRemember(); airTell(); }
    airWays();
  });
  page.back.postMessage({do: 'help', tent: page.data.tent, fit: page.fit, now: {light: true, exhaust: 1, tent: {...page.data.tent, lamps: page.data.current, watt: airWatt(page.data.current)}}, ways: airWaysOf(page.data.setup)});
}

/* ---------- Picture ---------- */

function airBuild() {
  const {data, setup} = airPage, tent = {...airLit(), domes:tentDomes(get(data.env)), name: data.name, tone: data.tone, door: data.door}, shape = AirTent.shape(tent), place = AirTent.place(tent, shape, setup);
  airPage.shape = shape; AirScene.build('tent', tent, shape, place, AirTent.openings(tent, setup).map((opening, index) => ({...opening, y: place.inlets[index].y + 4})));
  AirScene.set({...airViewState(airPage), light: airPage.light}); if (airPage.picture) airShow();
}
const airShow = () => AirScene.show(airPage.picture, airPage.range, airFlower(), AirModel.inside, AirModel.risk);
/* Color range: wide enough that small differences do not look dramatic, steady while something is tried out. */
function airSpread({value}, before, least) {
  const T = [], rh = []; for (let c = 0; c < value.length; c += 21) { T.push(value[c]); rh.push(value[c + 1]); }
  const range = (list, was, least) => {
    list.sort((a, b) => a - b); const low = list[Math.floor(.02 * (list.length - 1))], high = list[Math.floor(.98 * (list.length - 1))], middle = (low + high) / 2, half = Math.max(least / 2, (high - low) / 2 * 1.15);
    return was ? [Math.min(was[0], low - .02 * least), Math.max(was[1], high + .02 * least)] : [middle - half, middle + half];
  };
  return {T: range(T, before?.T, least.T), rh: range(rh, before?.rh, least.rh)};
}
function airScale(picture) {
  const page = airPage; if (page.fitting && picture.t < 40) page.range = null;
  page.range = airSpread(picture, page.range, {T: 5, rh: 14}); airLegend();
}
const airLegend = () => airLegendIn(airBox('legend'), airPage);
function airLegendIn(box, {mode, range, look}) {
  const ends = [range ? range.T.map(value => `${fmtN(value, 0)}°`) : ['kühl', 'warm'], range ? range.rh.map(value => `${fmtN(value, 0)} %`) : ['trocken', 'feucht'], ['steht', 'weht'], ['niedrig', 'hoch']][mode];
  const html = look === 'still' ? '<i class="air-legend-still"></i><span>unter 0,10 m/s</span>'
    : look === 'arrows' ? '<span aria-hidden="true">➜</span><span>Pfeillänge = Tempo</span>'
    : `<span>${ends[0]}</span><i style="background:linear-gradient(90deg,${AIR_MODES[mode][1]})"></i><span>${ends[1]}</span>`; if (box.dataset.now !== html) { box.dataset.now = html; box.innerHTML = html; }
}
function airPins() {
  const judge = airPage.values?.judge, list = [...AirScene.pins];
  if (judge) { const [at, text] = [[judge.warm, `${fmtN(judge.warm.T, 1)} °C`], [judge.moist, `${fmtN(judge.moist.rh, 0)} %`], [judge.calm, 'steht fast'], [judge.moist, `in der Blüte ${fmtN(judge.moist.bud, 0)} %`]][airPage.mode]; if (airPage.mode !== 3 || airFlower()) list.push({text, at: [at.x, at.y, at.z], hot: true}); }
  const phase = airPage.light ? 'on' : 'off', reference = (airPage.light ? airPage.data.tent.day : airPage.data.tent.night)?.point;
  if (reference) list.push({text: 'Referenz', at: [reference.x, reference.y, reference.z]});
  for (const {name, point} of airPage.data.checks[phase].slice(0, 3)) {
    list.push({text: name, at: [point.x, point.y, point.z]});
  }
  airPinsIn(airBox('pins'), list);
}
/* Labels at places in the picture, kept inside of it. */
function airPinsIn(box, list) {
  const width = box.parentNode.clientWidth;
  while (box.childElementCount > list.length) box.lastChild.remove(); while (box.childElementCount < list.length) box.append(document.createElement('span'));
  list.forEach((pin, index) => { const item = box.children[index]; if (item.textContent !== pin.text) item.textContent = pin.text; item.className = pin.hot ? 'hot' : ''; const [x, y, seen] = AirScene.project(pin.at); item.hidden = !seen; if (!seen) return; const half = item.offsetWidth / 2 + 6; item.style.transform = `translate(${Math.round(PotModel.clamp(x, half, width - half) - half + 6)}px,${Math.round(y - 12)}px)`; });
}

/* ---------- Controls ---------- */

/* kind: the page the buttons belong to, the tent (air) or the room. */
const airRow = kind => (label, name, options, value) => `<div class="air-row"><span data-user-text>${esc(label)}</span><div role="group" aria-label="${esc(label)}">${options.map(([key, text]) => `<button data-${kind}-set="${name}" data-value="${key}" aria-pressed="${String(key) === String(value)}" data-user-text>${esc(text)}</button>`).join('')}</div></div>`;
function airControls() {
  const {data, light, exhaust, wind, lamp, setup} = airPage;
  const row = airRow('air');
  const box = airBox('controls'), focus = document.activeElement?.closest('[data-air-set]')?.dataset;
  box.innerHTML = '<b>Ausprobieren</b>' + row('Licht', 'light', [[true, 'an'], [false, 'aus']], light) + (data.current.length > 1 ? row('Lampen', 'lamp', [['all', 'alle'], ...data.current.map((item, index) => [index, `nur ${item.name}`])], lamp) : '')
    + row('Abluft', 'exhaust', airStages(data.setup), exhaust) + row('Ventilator', 'fans', [[0, 'aus'], [1, 'einer'], [2, 'zwei']], setup.fans.length)
    + (setup.fans.length ? row('Sein Wind', 'wind', [[.5, 'halb'], [1, 'jetzt'], [1.5, '+50 %'], [2, '2-fach']], wind) : '');
  $$('[data-air-set]', box).forEach(button => button.onclick = () => airSet(button.dataset.airSet, button.dataset.value));
  if (focus) $(`[data-air-set="${focus.airSet}"][data-value="${focus.value}"]`, box)?.focus({preventScroll: true});
}
/* Shares of the flow now. With the step of the exhaust they are steps of the device. */
function airStages({exhaust: {stage} = {}}) {
  if (!stage) return [[0, 'aus'], [1, 'jetzt'], [1.5, '+50 %'], [2, '2-fach']];
  return [[0, 'aus'], ...[...new Set([50, 100, stage])].sort((a, b) => a - b).map(step => [step / stage, `${step === stage ? 'jetzt ' : ''}${fmtN(step, 0)} %`])];
}
function airSet(name, value) {
  const page = airPage; page.way = page.duct = '';
  if (name === 'light') page.light = value === 'true';
  if (name === 'exhaust' || name === 'wind') page[name] = Number(value);
  if (name === 'lamp') Object.assign(page, {lamp: value, light: true});
  if (name === 'fans') { const {fans} = page.data.setup, first = fans[0] || ['right', 'top'], second = fans[1] || airTwin(first); page.setup = {...page.setup, fans: [first, second].slice(0, Number(value))}; }
  airChanged(name !== 'exhaust' && name !== 'wind');
}
/* build: something in the tent looks different. */
function airChanged(build) { airRun(); if (AirScene.ready) { if (build) airBuild(); } airAll(); }
function airAll() { airControls(); airLegend(); airTell(); airWays(); airDuct(); airBasis(); airSetupText(); }

/* ---------- In words ---------- */

function airWhere(at) {
  const {W, D} = airPage.data.tent, {bottom, top} = airPage.shape ||= AirTent.shape(airLit()), high = (at.y - bottom) / (top - bottom);
  return `${high < .4 ? 'unten' : high > .75 ? 'oben' : 'auf halber Höhe'}${at.z < -D / 6 ? ' hinten' : at.z > D / 6 ? ' vorne' : ''} ${at.x < -W / 6 ? 'links' : at.x > W / 6 ? 'rechts' : 'in der Mitte'}`;
}
/* The most important thing first: how bad, headline, sentence. */
function airFinding() {
  const {values: {judge, sensor}, data: {target: {T, rh}}, light} = airPage, warm = judge.T[1] > T[1] + .3, cool = sensor.T < T[0] - .5, moist = judge.rh[1] > rh[1] + 4;
  if (airFlower() && judge.damp > .02) return ['bad', 'Schimmelgefahr in den Blüten', `Bei ${fmtN(judge.damp * 100, 0)} % der Blätter und Blüten ist es innen feuchter als 85 %, am stärksten ${airWhere(judge.moist)}. Ab dort kann Grauschimmel keimen, wenn es stundenlang so bleibt.`];
  if (light && warm) return [judge.T[1] > T[1] + 3 ? 'bad' : 'warn', 'Es wird zu warm', `Bis ${fmtN(judge.T[1], 1)} °C zwischen den Pflanzen, am wärmsten ${airWhere(judge.warm)}. Gut wären höchstens ${T[1]} °C.`];
  if (light && cool) return ['warn', 'Es ist zu kühl', `Am Referenzpunkt sind es ${fmtN(sensor.T, 1)} °C. Gut wären mindestens ${T[0]} °C.`];
  if (moist) return ['warn', 'Zu feucht zwischen den Blättern', `Bis ${fmtN(judge.rh[1], 0)} % Luftfeuchte, am feuchtesten ${airWhere(judge.moist)}. Gut wären höchstens ${rh[1]} %.`];
  if (judge.still > .4) return ['warn', 'Zwischen den Blättern steht die Luft', `Bei ${fmtN(judge.still * 100, 0)} % der Blätter bewegt sich die Luft kaum, am wenigsten ${airWhere(judge.calm)}. Genau dort staut sich Feuchte.${light ? ' Temperatur und Feuchte passen.' : ''}`];
  return ['ok', 'Das Klima passt', `${airRange(judge.T, 1)} °C und ${airRange(judge.rh, 0)} % Luftfeuchte zwischen den Pflanzen, die Luft bewegt sich fast überall.`];
}
const airAsNow = () => airPage.light && airPage.exhaust === 1 && airPage.wind === 1 && airPage.lamp === 'all' && JSON.stringify(airPage.setup) === JSON.stringify(airPage.data.setup);
function airTell() {
  const {values, fit, fitting, busy, light, failed} = airPage, box = airBox('finding'); if (!box) return;
  airBox('state').innerHTML = `<b>${light ? 'Licht an' : 'Licht aus'}</b>${failed || (!fit || fitting ? 'Abgleich mit deiner Messung …' : busy ? 'Luft stellt sich ein …' : 'Luft ist eingependelt')}`;
  const checks = airBox('checks'), matching = airPage.exhaust === 1 && airPage.wind === 1 && airPage.lamp === 'all' && JSON.stringify(airPage.setup) === JSON.stringify(airPage.data.setup);
  const ref = light ? airPage.data.tent.day : airPage.data.tent.night;
  const reference = ref ? (ref.point ? 'Gemessen am Referenzpunkt: ' : 'Klimaeintrag ohne Messort · Modellreferenz auf Höhe der Pflanzenspitzen: ') + fmtN(ref.T, 1) + ' °C · ' + fmtN(ref.rh, 0) + ' % rF' : 'Referenzmessung bei Licht aus fehlt.';
  const referenceBox = airBox('reference');
  if (referenceBox.textContent !== reference) referenceBox.textContent = reference;
  const wind = airPage.setup.fans.length, saved = airPage.data.setup.fans.length;
  const setupText = (fans, setting, multiplier, lamps) => fans + ' Ventilator(en) · Abluft ' + fmtN(setting * 100, 0) +
    ' % der Ausgangsstufe' + (fans ? ' · Wind ' + fmtN(multiplier * 100, 0) + ' % der Ausgangsstärke' : '') +
    (lamps === 'all' ? '' : ' · nur Lampe ' + (Number(lamps) + 1));
  const baselineBox = airBox('baseline');
  const comparison = simComparison(setupText(saved, 1, 1, 'all'), matching ? '' :
    setupText(wind, airPage.exhaust, airPage.wind, airPage.lamp), 'Einstellungen');
  const baselineKey = airPage.data.waysKey + (light ? ':day' : ':night');
  if (airPage.baselineKey !== baselineKey) {
    airPage.baselineKey = baselineKey;
    airPage.baselineJudge = null;
  }
  if (matching && !busy && values?.judge) airPage.baselineJudge = values.judge;
  const savedJudge = airPage.baselineJudge || (light && airPage.ways?.find(item => item.way.key === 'same')?.judge);
  const describe = judge => airRange(judge.T, 1) + ' °C · ' + airRange(judge.rh, 0) + ' % rF zwischen den Pflanzen';
  const results = weatherComparison(savedJudge, values?.judge);
  const markup = comparison + results;
  if (baselineBox.innerHTML !== markup) baselineBox.innerHTML = markup;

  function weatherComparison(saved, variant) {
    if (matching || !variant || busy) return '';
    return simComparison(saved ? describe(saved) : 'Für diese Lichtphase noch kein Ergebnis berechnet.', describe(variant));
  }
  if (checks) {
    const rows = matching && !busy ? values?.checks || [] : [];
    checks.innerHTML = rows.length ? `<section class="card sim-measure-card"><h2>Kontrollmessungen</h2><p class="small muted">Vergleich mit der eingependelten Simulation. Für den Vergleich müssen Lüftung und Türstellung bei der Messung gleich gewesen sein. Abweichung ist berechnet minus gemessen.</p><dl>${rows.map(({name, date, T, rh, modeled}) => `<dt>${esc(name)} · ${esc(fmtShort(date))} · ${esc(date.slice(11,16))}</dt><dd>Gemessen ${fmtN(T,1)} °C · ${fmtN(rh,1)} % rF${Number.isFinite(modeled.T) ? `<br>Berechnet ${fmtN(modeled.T,1)} °C · ${fmtN(modeled.rh,1)} % rF<br>Abweichung ${fmtN(modeled.T-T,1)} °C · ${fmtN(modeled.rh-rh,1)} Prozentpunkte` : '<br>Am Messpunkt konnte keine freie Luftzelle ausgewertet werden.'}</dd>`).join('')}</dl></section>` : light && !airPage.data.daySetupMatches ? '<p class="small muted">Kontrollvergleich pausiert: Lampenleistung oder Position unterscheiden sich von der Tagesreferenz.</p>' : '';
  }
  airTellLeaf(values, matching && !busy && (!light || airPage.data.daySetupMatches));
  if (!values?.judge) { box.dataset.state = ''; box.innerHTML = `<h2>${fit ? 'Die Luft stellt sich um' : 'Ich gleiche mit deiner Messung ab'}</h2><p class="muted">${fit ? 'Du kannst oben schon zuschauen.' : 'Das dauert beim ersten Mal etwa eine Minute. Du kannst oben schon zuschauen.'}</p>`; airBox('tiles').innerHTML = ''; return; }
  const {judge, sensor} = values, [state, title, text] = airFinding(), best = airAsNow() && airBest();
  box.dataset.state = state; box.innerHTML = `<h2>${title}</h2><p>${text}</p>${best ? `<p><b>Mein Rat:</b> ${best.advice}</p>` : ''}<p class="small muted">Die Farbflächen zeigen berechnete Werte. Kontrollmessungen geben an ihren Messorten Auskunft über die Abweichung.</p>`;
  airBox('tiles').innerHTML = [
    potTile('climate', `${airRange(judge.T, 1)} °C`, 'zwischen den Pflanzen', `am Referenzpunkt ${fmtN(sensor.T, 1)} °C`), potTile('hum', `${airRange(judge.rh, 0)} %`, 'Luftfeuchte dort', `am Referenzpunkt ${fmtN(sensor.rh, 0)} %`),
    potTile('circ', `${fmtN(judge.still * 100, 0)} %`, 'der Blätter fast ohne Wind', 'Luft langsamer als 0,1 m/s'),
    airFlower() ? potTile('mildew', judge.bud >= 85 ? 'hoch' : judge.bud >= 75 ? 'mittel' : 'niedrig', 'Schimmelrisiko', `in dichten Blüten bis etwa ${fmtN(judge.bud, 0)} % feucht`) : potTile('fan', `${fmtN(judge.speed, 2)} m/s`, 'Luft an den Blättern', 'gut sind etwa 0,2 bis 0,5'),
  ].join('');
}

function airTellLeaf(values, comparable) {
  const box = airBox('leaf');
  if (!box) return;
  const estimate = values?.leaf;
  const readings = comparable ? values?.leafChecks || [] : [];
  const checks = readings.map(item => {
    const {name, date, temperature, vpd, modeled} = item;
    return `<dt>${esc(name || 'Referenzpunkt')} · ${esc(fmtShort(date))} · ${esc(date.slice(11, 16))}</dt>
      <dd>Gemessenes Blatt: ${fmtN(temperature, 1)} °C · Blatt-VPD aus der Messung: ${fmtN(vpd, 2)} kPa<br>
      ${modeled ? `Modell am Messpunkt: ${airRange(modeled.temperature, 1)} °C · ${airRange(modeled.vpd, 2)} kPa` :
        'In der Nähe des Messpunkts liegt keine Blattzelle im Modell.'}</dd>`;
  }).join('');
  const markup = estimate || checks ? `<section class="card sim-summary">
    <h2>Klima am Blatt</h2>
    ${estimate ? `<p><b>${airRange(estimate.temperature, 1)} °C</b> Blatttemperatur · <b>${airRange(estimate.vpd, 2)} kPa</b> Blatt-VPD</p>
    <p class="small muted">Geschätzte Spanne zwischen den Pflanzen. Blatt-VPD ist die Dampfdruckdifferenz zwischen Blatt und Luft.</p>` : ''}
    ${checks ? '<h3>Abgleich am Messpunkt</h3><dl>' + checks + '</dl>' : ''}
    <div class="chips">${simMeasureButton('Blatttemperatur eintragen', 'editSimPoint', airPage.data.env)}</div>
  </section>` : '';
  if (box.innerHTML !== markup) box.innerHTML = markup;
}

/* ---------- What helps ---------- */

/* An entry of a fan with only the figures that are there. */
function airFan(place, height, own) { const known = Object.entries(own || {}).filter(([, value]) => value != null && value !== ''); return known.length ? [place, height, Object.fromEntries(known)] : [place, height]; }
/* The same fan at the opposite place. */
const airTwin = ([place, height, {size, flow, stage, y} = {}], other) => airFan(AIR_OPPOSITE[place], other || height, {size, flow, stage, y: other ? null : y});
function airWaysOf(setup) {
  const [fan, more] = setup.fans, {stage} = setup.exhaust || {}, stronger = Math.min(1.5, 100 / (stage || 1)), list = [{key: 'same', title: 'So wie jetzt', setup}];
  if (!fan) list.push({key: 'one', title: 'Einen Ventilator aufhängen', advice: 'Häng einen Ventilator auf, der über die Pflanzen bläst.', setup: {...setup, fans: [['right', 'top']]}});
  else {
    if (!more) list.push({key: 'two', title: 'Zweiter Ventilator gegenüber', advice: 'Häng einen zweiten Ventilator am anderen Ende auf, auf gleicher Höhe.', setup: {...setup, fans: [fan, airTwin(fan)]}}, {key: 'under', title: 'Zweiter Ventilator unter dem Blätterdach', advice: 'Stell einen zweiten Ventilator unten neben die Töpfe, er bläst unter dem Blätterdach durch.', setup: {...setup, fans: [fan, airTwin(fan, 'low')]}});
    if (fan[1] !== 'tips') list.push({key: 'tips', title: 'Ventilator auf Höhe der Spitzen', advice: 'Häng den Ventilator tiefer, auf Höhe der Triebspitzen.', setup: {...setup, fans: [airFan(fan[0], 'tips', {...fan[2], y: null}), ...setup.fans.slice(1)]}});
  }
  if (stronger < 1.05) return list;
  const wanted = stage && `Stufe ${fmtN(stage * stronger, 0)} %`;
  return [...list, {key: 'more', title: wanted ? `Abluft auf ${wanted}` : 'Abluft 50 % stärker', advice: wanted ? `Stell die Abluft auf ${wanted}.` : 'Stell die Abluft etwa 50 % stärker.', setup, exhaust: stronger}];
}
/* Lower is better: standing air, moist flowers, and too warm or too cold leaves. */
const airScore = judge => { const {T} = airPage.data.target; return judge.still * 40 + Math.max(0, judge.bud - 70) * 1.5 + Math.max(0, judge.T[1] - T[1]) * 5 + Math.max(0, T[0] - judge.T[0]) * 3; };
/* Only something that is clearly better than now. */
function airBest() {
  const {ways, data} = airPage; if (!ways?.length) return null;
  const best = ways.reduce((a, b) => airScore(b.judge) < airScore(a.judge) ? b : a);
  return best.way !== 'same' && airScore(best.judge) < airScore(ways[0].judge) * .85 - 1 ? airWaysOf(data.setup).find(item => item.key === best.way) : null;
}
function airWays() {
  const {ways, list, data, way} = airPage, box = airBox('ways'), shown = ways || list; if (!box) return;
  if (!shown.length) { box.innerHTML = ''; return; }
  const every = airWaysOf(data.setup), best = airBest(), chosen = way || (airAsNow() ? 'same' : ''), focus = document.activeElement?.dataset?.airWay;
  box.innerHTML = `<div class="card"><b>Was hilft gegen stehende Luft?</b><p class="small muted">Anteil der Blätter fast ohne Wind, bei Licht. Tippe auf eine Zeile, um sie oben zu sehen.</p><div class="pot-ways" role="radiogroup" aria-label="Was hilft">${shown.map(({way: key, judge}) => `<button role="radio" aria-checked="${key === chosen}" data-air-way="${key}"><span class="pot-dot"></span><span class="grow1"><b>${every.find(item => item.key === key).title}</b><small>${fmtN(judge.still * 100, 0)} % ohne Wind, ${airRange(judge.T, 1)} °C</small></span>${best?.key === key ? '<em>am besten</em>' : ''}</button>`).join('')}</div>${ways ? '' : '<p class="small muted">Weitere Möglichkeiten werden noch gerechnet …</p>'}</div>`;
  $$('[data-air-way]', box).forEach(button => button.onclick = () => { const item = every.find(other => other.key === button.dataset.airWay); Object.assign(airPage, {way: item.key, duct: '', light: true, lamp: 'all', wind: 1, exhaust: item.exhaust ?? 1, setup: airCopy(item.setup)}); airChanged(true); });
  if (focus) $(`[data-air-way="${focus}"]`, box)?.focus({preventScroll: true});
}

/* ---------- Where the air comes and goes ---------- */

const airName = (list, key) => AIR_CHOICES[list].find(([value]) => value === key)?.[1] || '';
function airSetupText() {
  const {setup, planned} = airPage.data, {inlet = {}, exhaust = {}, duct = {}, filter = {}} = setup, list = parts => parts.filter(Boolean).join(', ');
  const strength = ({size, flow, stage}) => list([size && `${fmtN(size, 0)} cm`, flow && `${fmtN(flow, 0)} m³/h`, stage && `Stufe ${fmtN(stage, 0)} %`]);
  const fans = setup.fans.map(([place, height, own = {}]) => list([airName('fan', place), own.y ? `${fmtN(own.y, 0)} cm hoch` : airName('height', height), Number.isFinite(own.yaw) ? `Richtung ${fmtN(own.yaw, 0)}°` : own.aim && `bläst ${airName('aim', own.aim)}`, strength(own)])).join(' und ');
  const hose = list([duct.size && `${fmtN(duct.size, 0)} mm`, duct.length && `${fmtN(duct.length, 1)} m`, duct.kind && DUCT_KINDS.find(([key]) => key === duct.kind)[1], duct.bends != null && `${duct.bends} ${duct.bends === 1 ? 'Bogen' : 'Bögen'}`]), carbon = filter.none ? 'Ohne Aktivkohlefilter.' : filter.flow ? `Filter für ${fmtN(filter.flow, 0)} m³/h.` : '';
  airBox('setup').textContent = `${planned ? '' : 'Noch nicht eingetragen, angenommen ist: '}Zuluft ${inlet.y ? `${fmtN(inlet.y, 0)} cm hoch` : 'unten'}, ${airName('in', setup.in.join())}. Abluft ${list([`${exhaust.y ? `${fmtN(exhaust.y, 0)} cm hoch` : 'oben'} ${airName('out', setup.out)}`, strength({flow: exhaust.most, stage: exhaust.stage}), exhaust.measuredFlow && `${fmtN(exhaust.measuredFlow)} m³/h gemessen`])}. ${[hose && `Weg nach draußen: ${hose}.`, carbon].filter(Boolean).join(' ')} ${fans ? `Ventilator: ${fans}.` : 'Kein Ventilator.'}`.replace(/\s+/g, ' ');
}
/* Everything can stay empty except the places. Then the usual value is used, shown in the empty field. */
function editAirPlan(envId, part) {
  const env = get(envId), space = env && tentSpace(env); if (!space) return;
  const {width: W, depth: D, height: H} = space, {in: inlets, out, fans, inlet = {}, exhaust = {}, ...way} = airSetup(env), revision = env.updated;
  const select = (name, label, list, value) => field({n: name, l: label, t: 'select', noEmpty: true, o: AIR_CHOICES[list] || list}, value);
  const number = (name, label, group, value, low, high, usual) => `<label class="field"><span>${label}</span><input name="${name}" type="number" inputmode="decimal" step="any" min="${low}" max="${high}" value="${value ?? ''}" placeholder="${usual}" aria-label="${group}: ${label}"></label>`;
  const group = (name, body, more = '') => `<fieldset class="tent-plan-group" ${more}><legend>${name}</legend>${body}</fieldset>`;
  /* People measure from the walls, the picture counts from the middle. */
  const fan = index => { const [place = '', height = 'top', own = {}] = fans[index] || [], n = index + 1, name = `Ventilator ${n}`; return {
    main: group(name, select(`fan${n}`, 'Platz', 'fan', place) + select(`height${n}`, 'Höhe', 'height', height) + select(`aim${n}`, 'Bläst', 'aim', own.aim || '') +
      `<div class="air-fan-map" data-fan-map="${n}"><p class="small">Zieh den Ventilator an seinen Platz und die Pfeilspitze in die gewünschte Richtung.</p>
      <svg viewBox="-12 -12 ${W + 24} ${D + 34}" role="img" aria-label="Ventilatorposition und Richtung von oben, Eingang unten">
      <rect x="0" y="0" width="${W}" height="${D}" class="fan-map-floor"/>
      <text x="${W/2}" y="${D+13}" text-anchor="middle" fill="currentColor">Eingang</text>
      <path data-fan-arrow fill="none" stroke="currentColor" stroke-width="2" pointer-events="none"/>
      <circle data-fan-direction r="5" fill="#287864"/><circle data-fan-position r="6" fill="#326998"/></svg></div>` +
      number(`yaw${n}`, 'Richtung von oben (°)', name, own.yaw, 0, 360, '0 = nach hinten, 90 = nach rechts') +
      number(`pitch${n}`, 'Neigung (°)', name, own.pitch, -90, 90, 'positiv = nach oben') + number(`size${n}`, 'Durchmesser (cm)', name, own.size, 8, 60, 'üblich 22') + number(`flow${n}`, 'Luftmenge (m³/h)', name, own.flow, 20, 5000, 'vom Gerät') + number(`stage${n}`, 'Stufe (%)', name, own.stage, 1, 100, '100'), `data-air-fan="${n}"`),
    exact: group(name, number(`y${n}`, 'Höhe über Boden (cm)', name, own.y, 8, H - 8, 'wie oben') + number(`x${n}`, 'Mitte ab linker Wand (cm)', name, own.x == null ? null : own.x + W / 2, 8, W - 8, 'wie oben') + number(`z${n}`, 'Mitte ab Eingang (cm)', name, own.z == null ? null : D / 2 - own.z, 8, D - 8, 'wie oben'), `data-air-fan="${n}"`),
  }; }, both = [fan(0), fan(1)];
  const exact = [inlet.y, inlet.w, inlet.h, exhaust.y, ...fans.flatMap(([, , own = {}]) => [own.x, own.y, own.z]), exhaust.pressure, way.filter?.loss].some(value => value != null);
  const sheet = formSheet('Lüftung einrichten', [], null, async input => {
    const wrong = $$('input[type=number]', sheet).find(item => !item.closest('[data-air-off]') && !item.disabled && !item.validity.valid);
    if (wrong) { wrong.closest('details')?.setAttribute('open', ''); wrong.focus(); toast(`${wrong.getAttribute('aria-label')}: bitte ${fmtN(Number(wrong.min), 0)} bis ${fmtN(Number(wrong.max), 0)}`); return false; }
    if (!invCurrent(envId, revision, 'Dieses Zelt')) return false;
    const read = name => input[name] === '' ? null : num(input[name]), known = values => Object.fromEntries(Object.entries(values).filter(([, value]) => value != null));
    const list = [1, 2].filter(n => input[`fan${n}`]).map(n => { const x = read(`x${n}`), z = read(`z${n}`); return airFan(input[`fan${n}`], input[`height${n}`], {x: x == null ? null : x - W / 2, y: read(`y${n}`), z: z == null ? null : D / 2 - z, size: read(`size${n}`), flow: read(`flow${n}`), stage: read(`stage${n}`), aim: input[`aim${n}`], yaw:read(`yaw${n}`), pitch:read(`pitch${n}`)}); });
    if (list.some(([, , own]) => own?.flow && AirTent.fanSpeed({size: own.size, flow: own.flow}) > AIR_FASTEST)) { toast('Luftmenge und Durchmesser eines Ventilators passen nicht zusammen'); return false; }
    const air = {in: input.in.split(','), out: input.out, fans: list}, sizes = known({y: read('inY'), w: read('inW'), h: read('inH'), cover: input.cover || null}), device = known({y: read('outY'), most: read('most'), stage: read('stage'), pressure: read('pressure'), measuredFlow: read('measuredFlow')});
    if (Object.keys(sizes).length) air.inlet = sizes;
    if (Object.keys(device).length) air.exhaust = device;
    ductRead(air, input, read);
    await putFormItems([{...env, tentPlan: {...env.tentPlan, air}}]);
    render(); toast('Lüftung gespeichert');
  });
  const form = $('form', sheet), gear = ductGear(env, 'fan');
  form.innerHTML = `<p>Von vorne auf das Zelt gesehen, der Eingang ist vorne und bleibt zu. Zahlen kannst du leer lassen, dann gilt der übliche Wert.</p>
    ${group('Zuluft', select('in', 'Platz der Zuluft', 'in', inlets.join()) + select('cover', 'Vor der Öffnung', DUCT_COVERS, inlet.cover || ''))}
    ${group('Abluft', select('out', 'Platz der Abluft', 'out', out) + number('most', 'Luftmenge laut Gerät (m³/h)', 'Abluft', exhaust.most, 20, 3000, gear.flow || 'vom Gerät') + number('stage', 'Stufe (%)', 'Abluft', exhaust.stage, 1, 100, 'unbekannt') + number('measuredFlow', 'Tatsächliche Abluft gemessen (m³/h)', 'Abluft', exhaust.measuredFlow, 12, 3000, 'optional, bei dieser Stufe') + '<p class="small muted">Gemeint ist die Stufe bei deiner letzten Klimamessung. Wie viel Luft wirklich durchgeht, rechnet die App aus der Messung.</p>' + gearNote(gear), 'data-air-out')}
    ${ductForm(env, way, {number, select, group})}
    ${both.map(item => item.main).join('')}
    <details class="air-exact" ${exact ? 'open' : ''}><summary>Genaue Plätze und Maße</summary>${group('Zuluft', number('inY', 'Höhe über Boden (cm)', 'Zuluft', inlet.y, 5, H - 5, 'üblich 14') + number('inW', 'Öffnung breit (cm)', 'Zuluft', inlet.w, 5, 150, 'üblich 40') + number('inH', 'Öffnung hoch (cm)', 'Zuluft', inlet.h, 5, 100, 'üblich 26'))}${group('Abluft', number('outY', 'Höhe über Boden (cm)', 'Abluft', exhaust.y, 12, H - 12, `üblich ${H - 18}`) + number('pressure', 'Druck laut Gerät (Pa)', 'Abluft', exhaust.pressure, 30, 2000, 'üblich 300'))}${group('Aktivkohlefilter', number('carbonLoss', 'Widerstand bei Nennleistung (Pa)', 'Aktivkohlefilter', way.filter?.loss, 5, 600, 'üblich 100'), 'data-air-carbon')}${both.map(item => item.exact).join('')}</details>`;
  const hide = () => {
    $$('[data-air-fan]', form).forEach(box => box.toggleAttribute('data-air-off', !$(`[name=fan${box.dataset.airFan}]`, form).value));
    const none = !!$('[name=carbon]', form).value; for (const name of ['carbonFlow', 'carbonLoss']) { const input = $(`[name=${name}]`, form); input.disabled = none; input.closest('.field').hidden = none; } $('[data-air-carbon]', form).hidden = none;
  };
  const layout = tentPlantLayout(env,space), top = Math.max(30,...layout.map(p=>p.H+p.plantH));
  const reference = {top,sensor:{y:top},potH:Math.max(0,...layout.map(p=>p.H))};
  for (const map of $$('[data-fan-map]',form)) {
    const n = map.dataset.fanMap, svg = $('svg',map);
    const el = key => $(`[name=${key}${n}]`,form);
    const numberOf = key => Number.isFinite(el(key).valueAsNumber) ? el(key).valueAsNumber : undefined;
    const location = () => {
      const x = numberOf('x'), z = numberOf('z');
      const own = {x:x==null?undefined:x-W/2,z:z==null?undefined:D/2-z,y:numberOf('y'),yaw:numberOf('yaw'),pitch:numberOf('pitch'),aim:el('aim').value};
      const setup = {in:inlets,out,fans:[[el('fan').value || 'right',el('height').value,own]]};
      return AirTent.place({W,D,H},reference,setup).fans[0];
    };
    const draw = () => {
      const p = location(), x = p.x+W/2, z = p.z+D/2, a = Math.atan2(p.dx,-p.dz), length = Math.min(W,D)*.23;
      const tip = [x+Math.sin(a)*length,z-Math.cos(a)*length];
      for (const [part,px,pz] of [['position',x,z],['direction',...tip]]) {
        const handle = $(`[data-fan-${part}]`,svg);
        handle.setAttribute('cx',px); handle.setAttribute('cy',pz);
      }
      const wing = offset => [tip[0]-Math.sin(a+offset)*9,tip[1]+Math.cos(a+offset)*9].join(' ');
      $('[data-fan-arrow]',svg).setAttribute('d',`M${x} ${z} L${tip.join(' ')} M${wing(-.55)} L${tip.join(' ')} L${wing(.55)}`);
    };
    let drag;
    const move = event => {
      if (drag?.id !== event.pointerId) return;
      const matrix = svg.getScreenCTM(); if (!matrix) return;
      const point = new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
      if (drag.direction) {
        const p = location(), dx = point.x-p.x-W/2, dz = point.y-p.z-D/2;
        if (Math.hypot(dx,dz)>1) el('yaw').value = (Math.round(Math.atan2(dx,-dz)*180/Math.PI)+360)%360;
      } else {
        el('x').value = PotModel.clamp(Math.round(point.x*10)/10,8,W-8);
        el('z').value = PotModel.clamp(Math.round((D-point.y)*10)/10,8,D-8);
      }
      draw();
    };
    svg.onpointerdown = event => {
      if (event.button !== 0 || drag) return;
      drag = {id:event.pointerId,direction:event.target.hasAttribute('data-fan-direction')};
      svg.setPointerCapture(event.pointerId);
      if (!event.target.hasAttribute('data-fan-position') && !drag.direction) move(event);
    };
    svg.onpointermove = move;
    svg.onlostpointercapture = () => {drag=null};
    el('fan').addEventListener('change',()=>{el('x').value='';el('z').value='';draw()});
    el('aim').addEventListener('change',()=>{el('yaw').value='';el('pitch').value='';draw()});
    form.addEventListener('input',draw);
    form.addEventListener('change',draw);
    draw();
  }
  form.addEventListener('change', hide); hide();
  if (part === 'duct') $('[data-air-out]', form).scrollIntoView();
}

/* ---------- What it is based on ---------- */

const AIR_SOURCES = [['Feuchte in Cannabisblüten', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10294073/'], ['Grauschimmel ab 85 %', 'https://www.umass.edu/agriculture-food-environment/greenhouse-floriculture/fact-sheets/botrytis-blight-of-greenhouse-crops'], ['Luftbewegung im Gewächshaus', 'https://www.canr.msu.edu/uploads/resources/pdfs/boundary-layer.pdf'], ['Wirbelmodell nach FDS (NIST)', 'https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.1018e6.pdf']];
function airBasis() {
  const {data: {tent}, fit} = airPage, box = airBox('basis'); if (!box) return;
  const at = item => `${fmtN(item.T, 1)} °C und ${fmtN(item.rh, 0)} % (${fmtShort(item.date.slice(0, 10))}, ${item.date.slice(11, 16)})`, round = value => fmtN(Math.round(value / 10) * 10, 0), miss = fit?.miss, assumed = tent.lamps.some(lamp => lamp.assumed);
  const {setup} = airPage.data, {most, stage} = setup.exhaust || {}, full = most && fit && fit.flow > AirTent.limit(setup) * .98, own = setup.fans.map(entry => entry[2] || {});
  const guessed = [own.some(fan => !fan.size) && 'Ventilator mit 22 cm Durchmesser', own.some(fan => !fan.flow) && 'Wind am Ventilator mit 2,8 m/s bei voller Stufe', tent.individual.some(p => p.source === 'geschätzt') && 'Höhe einzelner Pflanzen', !tent.gap && 'Abstand der Lampe', 'Wärmeverlust der Zeltwand'].filter(Boolean);
  const rows = [
    ['Aus der App', `${tent.individual.length} ${tent.individual.length === 1 ? 'Pflanze' : 'Pflanzen'}, individuelle Topfplätze und Pflanzengrößen, Lampen mit ${fmtN(tent.watt, 0)} W${assumed ? '. Die Dimmung ist nicht erfasst, es gilt die volle Leistung' : ''}.`],
    ['Fester Punkt', `Deine Messung bei Licht: ${at(tent.day)}. ${tent.night ? `Ohne Licht: ${at(tent.night)}.` : 'Ohne Licht gibt es keine Messung, das ist geschätzt.'}`],
    ['Luft im Raum', tent.room.date ? `${at(tent.room)}.` : `Keine Raumklima-Messung in der Nähe. Angenommen sind ${fmtN(tent.room.T, 0)} °C und ${tent.room.rh} %. Mit einer eigenen Messung wird es genauer.`],
    ['Daraus gesucht', fit ? `Die Abluft bewegt etwa ${round(fit.flow)} m³ pro Stunde, die Pflanzen geben etwa ${round(fit.gram)} g Wasser pro Stunde ab.${most ? ` Laut deiner Angabe schafft die Abluft${stage ? ` auf Stufe ${fmtN(stage, 0)} %` : ''} höchstens ${round(AirTent.limit(setup))} m³. Was davon Filter und Schlauch wegnehmen, steht oben beim Abluftweg.` : ''}` : 'Wird gerade berechnet.'],
    ...(miss && (Math.abs(miss.T) > .7 || Math.abs(miss.rh) > 4) ? [['Passt nicht zusammen', `Mit diesen Angaben trifft die Rechnung deine Messung nicht, sie liegt ${fmtN(Math.abs(miss.T), 1)} °C und ${fmtN(Math.abs(miss.rh), 0)} % daneben. Prüfe Lampe, Zeltgröße${full ? ', Luftmenge der Abluft' : ''} und Raumklima.`]] : []),
    ['Angenommen', `${guessed.join(', ')}. Beim Schimmelrisiko ist angenommen, wie stark Wind die Feuchte in der Blüte senkt.${tent.gap ? '' : ' Den Lampenabstand kannst du über die Aktion „Lampenabstand“ messen.'}${own.some(fan => !fan.size || !fan.flow) ? ' Ventilatoren unter „Lüftung einrichten“.' : ''}`],
    ['Genauigkeit', 'Die Luft wird in Würfeln von etwa 10 cm gerechnet. An zwei bekannten Fällen geprüft: Ein Ventilatorstrahl passt ab 2 m auf etwa 20 %, aufsteigende Warmluft auf etwa 25 %. Näher dran ist es ungenauer.'],
  ];
  box.innerHTML = `<dl>${rows.map(([name, text]) => `<dt>${name}</dt><dd>${text}</dd>`).join('')}</dl><p class="small">Quellen: ${AIR_SOURCES.map(([name, url]) => `<a href="${url}" target="_blank" rel="noopener">${name}</a>`).join(', ')}</p>`;
}
