/* The whole grow room, the last choice of „Klima“ on the page „Simulation“: heat, moisture and air between the tents, and what another exhaust changes.
   Where everything stands is one record (ROOM_PLAN), private like all entries and never in the code:
   {size: {w, d, h}, door: {x, w, gap}, fresh: {temp, rh}, shafts: [{key, name, x, y}], tents: [{env, x, z, turn, shaft, next, air}]}.
   cm from the middle of the floor, x to the right, z to the front. Door and shafts are in the front wall. gap: a curtain hangs in the door and leaves so many cm above the floor.
   turn: 0, 90, 180 or 270, where the entrance of the tent points: front, right, back, left. shaft: where the exhaust goes, empty means into the room, next: after a change that is planned.
   air: fresh air, exhaust and fans of a tent until they are entered at the tent itself. Sizes, lamps and readings come from the tents. Background: docs/klima-3d.md */

const ROOM_PLAN = 'room-plan', ROOM_VIEW = 'room';
const ROOM_TURNS = [[0, 'nach vorne'], [90, 'nach rechts'], [180, 'nach hinten'], [270, 'nach links']];
let roomPage = {mode: 2, look: 'bands', slice: true, axis: 'horizontal'}, roomFrameId = 0, roomToken = 0;

/* Empty without a usable size. */
function roomPlan() {
  const plan = get(ROOM_PLAN); if (!plan || !['w', 'd', 'h'].every(key => plan.size?.[key] > 0) || !plan.door) return null;
  return {...plan, shafts: plan.shafts || [], tents: plan.tents || []};
}
const roomBox = name => $(`[data-room-${name}]`);

/* ---------- What the app knows ---------- */

/* Tents of the plan by id of the tent. running: with plants and readings, idle: empty, counted like a running one, off: something is missing. */
function roomData(plan) {
  const list = plan.tents.map(item => { const env = get(item.env), size = env?.type === 'env' && tentSpace(env); return size && {...item, key: env.id, env, name: env.name, W: size.width, D: size.depth, H: Math.min(size.height, plan.size.h - 5)}; }).filter(Boolean);
  const oldest = addDays(ymd(), -AIR_READING_DAYS), reading = roomMeasurements().find(entry => entry.date.slice(0, 10) >= oldest && entry.date <= nowLocal());
  const running = [], idle = [], off = [];
  for (const tent of list) {
    if (tent.env.kind === 'dry' || isDomeEnv(tent.env)) continue;
    const grows = growingPlants(tent.env.id).length, data = grows && airData(tent.env);
    if (!grows) idle.push(tent); else if (data.missing) off.push(tent); else running.push({...tent, data});
  }
  /* The values of the running tent that is most alike, in its own size. */
  const alike = tent => [...running].sort((a, b) => Math.abs(a.W * a.D - tent.W * tent.D) - Math.abs(b.W * b.D - tent.W * tent.D))[0];
  const {fresh} = plan, missing = [!running.length && 'tents', !reading && 'reading', (fresh?.temp == null || fresh?.rh == null) && 'fresh'].filter(Boolean);
  const box = {equipment: roomPlacedEquipment(plan), W: plan.size.w, D: plan.size.d, H: plan.size.h, door: plan.door, tents: list.map(({key, x, z, turn, W, D, H}) => ({key, x, z, turn, W, D, H}))};
  const like = running.length ? idle.map(tent => ({...tent, like: alike(tent), setup: airSetup(tent.env)})) : [];
  return {plan, box, list, running, idle: like, off, reading, missing, planned: list.some(tent => tent.next && tent.next !== tent.shaft), key: airHash([box, fresh, reading, plan.tents, like.map(tent => [tent.key, tent.like.key, tent.setup]), running.map(tent => tent.data.key)])};
}

/* ---------- Page ---------- */

const ROOM_MISSING = {
  tents: () => ['In keinem Zelt des Plans wachsen Pflanzen mit einer Klimamessung bei Licht aus den letzten zwei Wochen.', ''],
  reading: () => ['Es fehlt eine Messung vom Raumklima aus den letzten zwei Wochen.', '<button class="btn block" data-color="climate" onclick="editRoomMeasurement()">Raumklima messen</button>'],
  fresh: () => ['Es fehlt, wie warm und feucht die Luft ist, die von nebenan hereinkommt.', '<button class="btn block" onclick="editRoomPlan()">Raum einrichten</button>'],
};
function vRoom() {
  const plan = R.roomPlacement?.plan || roomPlan();
  if (!plan) return `<div class="card pot-empty"><b>Dein Growraum in 3D</b><p>Trag einmal ein, wie groß der Raum ist und wo Zelte, Tür und Abluftschächte sind. Dann siehst du, wie die Luft zwischen den Zelten zieht.</p><button class="btn primary block" onclick="editRoomPlan()">Raum einrichten</button></div>`;
  const data = roomData(plan);
  R.after = () => mountRoom(data);
  return `<div class="sim-workspace"><div class="sim-results">  ${data.missing.length ? `<div class="card pot-empty"><b>Für die Klimaberechnung fehlen noch Angaben</b>${data.missing.map(key => { const [text, action] = ROOM_MISSING[key](); return `<p>${text}</p>${action}`; }).join('')}</div>` : ''}
  <div class="card pot-ahead" data-room-finding aria-live="polite"></div>
  <div class="tiles pot-tiles" data-room-tiles></div>
  <div data-room-baseline></div></div>${simScene("room", `<div class="pot-stage air-stage ${R.roomPlacement ? 'room-arranging' : ''}" data-room-stage>
    <div class="pot-time" data-room-state role="status"></div>
    ${airLookIn('room')}
    <div class="air-pins" data-room-pins aria-hidden="true"></div>
    ${R.roomPlacement ? '<div class="room-arrange-pins" data-room-arrange-pins aria-label="Objekte im 3D-Raum"></div>' : '<button type="button" class="btn room-arrange-toggle" data-room-arrange>Anordnen</button>'}
    ${R.roomPlacement ? '<div class="room-arrange-stage-actions"><button type="button" class="btn" data-room-stage-cancel>Verwerfen</button><button type="button" class="btn primary" data-room-stage-save>Sichern</button></div>' : ''}
    <div class="pot-legend" data-room-legend></div>
    <div class="pot-views" role="group" aria-label="Was zeigen die Farben?">${AIR_MODES.slice(0, 3).map(([name], index) => `<button data-room-mode="${index}">${name}</button>`).join('')}</div></div>
  ${airSliceIn('room', roomPage)}
`)}</div>
  ${R.roomPlacement ? roomPlacementHTML(plan) : ''}
  <div class="card air-controls" data-room-controls></div>
  <div class="card air-setup"><b>Dein Raum</b><p class="small" data-room-text></p><button class="btn block" data-room-edit>Raum einrichten</button></div>
  <details class="card pot-basis"><summary><span class="grow1">Womit gerechnet wird</span></summary><div data-room-basis></div></details>`;
}
function mountRoom(data) {
  const page = roomPage, stage = roomBox('stage');
  if (page.data?.key !== data.key || !page.front) {
    roomStop();
    const store = airStore.all(), known = Object.fromEntries(data.running.map(tent => [tent.key, store[tent.key]?.key === tent.data.key ? store[tent.key].fit : null]).filter(([, fit]) => fit));
    Object.assign(page, {data, fits: known, compared: !R.roomPlacement && store[ROOM_VIEW]?.key === data.key ? store[ROOM_VIEW].compared : null, base: null, later: false, idle: true, picture: null, range: null, busy: true, failed: ''});
    if (!data.missing.length) {
      page.front = roomWorker('front', roomHear); page.back = roomWorker('back', roomHearBack);
      const missing = data.running.filter(tent => !known[tent.key]);
      if (missing.length) page.back.postMessage({do: 'fits', tents: missing.map(tent => ({key: tent.key, tent: tent.data.tent, setup: tent.data.setup}))}); else roomReady();
    }
  } else Object.assign(page, {data});
  roomPlacementBind(data.plan);
  airBindView('room', page, roomBox, data.box);
  roomBox('edit').onclick = editRoomPlan;
  if (data.missing.length) {
    roomBox('state').innerHTML = '<b>Growraum</b>Raumplan';
    for (const key of ['controls','finding','tiles','basis']) roomBox(key).hidden = true;
    roomText();
  } else roomAll();
  PotScene.load().then(() => {
    if (!stage.isConnected) return;
    if (!AirScene.mount(stage, ROOM_VIEW, {turn: -.12, tilt: page.axis === 'vertical' ? .15 : .82})) return roomFail('Die 3D-Ansicht geht auf diesem Gerät nicht. Die berechneten Werte stehen in der Ergebnisübersicht.');
    roomBuild();
    new ResizeObserver((_, observer) => stage.isConnected ? AirScene.resize(stage) : observer.disconnect()).observe(stage);
  }).catch(() => { if (stage.isConnected) roomFail('Die 3D-Ansicht konnte nicht geladen werden. Die berechneten Werte stehen in der Ergebnisübersicht.'); });
  cancelAnimationFrame(roomFrameId); roomFrameId = requestAnimationFrame(roomLoop);
}
function roomFail(text) { roomPage.failed = text; roomTell(); }
/* Leaving the view ends the calculation and gives the 3D settings of the tents back. */
function roomStop() { const {front, back} = roomPage; front?.terminate(); back?.terminate(); roomPage.front = roomPage.back = null; }
function roomLoop(now) {
  const stage = roomBox('stage');
  if (!stage) { AirScene.set({slice: true}); if (!airBox('stage')) AirScene.view?.leave(); return roomStop(); }
  roomFrameId = requestAnimationFrame(roomLoop);
  if (stage.closest('[inert]') || !AirScene.ready || !AirScene.view.due(now)) return;
  AirScene.draw(now);
  if (R.roomPlacement) roomPlacementPins(); else airPinsIn(roomBox('pins'), AirScene.pins);
}

/* ---------- Talking to the workers ---------- */

function roomWorker(side, hear) {
  const worker = new Worker(`tent3d-air-worker.js?v=${APP_BUILD}`);
  worker.onmessage = ({data}) => { if (worker === roomPage[side] && (side === 'back' || data.token === roomToken) && roomBox('stage')) hear(data); };
  worker.onerror = () => { if (worker === roomPage[side]) roomFail('Die Berechnung ist abgebrochen. Bitte die Seite neu öffnen.'); };
  return worker;
}
/* What every tent does to the room. later: after the change, idle: empty tents run too. */
function roomLoads(later, idle) {
  const {data, fits} = roomPage, vent = tent => (later && tent.next || tent.shaft) ? 'shaft' : 'room', load = (tent, setup, fit) => ({setup, flow: fit.flow, lost: fit.lost, outT: fit.out.T, outM: fit.out.m, vent: vent(tent)});
  return Object.fromEntries([...data.running.map(tent => [tent.key, load(tent, tent.data.setup, fits[tent.key])]), ...(idle ? data.idle.map(tent => [tent.key, load(tent, tent.setup, fits[tent.like.key])]) : [])]);
}
/* All tents are fitted. The room was measured while the empty tents were empty. */
function roomReady() {
  const page = roomPage, {data: {box, reading, plan: {fresh}, planned, idle}} = page, air = (T, rh) => ({T, m: AirModel.vapor(T, rh)}), seen = air(reading.temp, reading.rh);
  page.base = R.roomPlacement?.base || AirRoom.fit(box, roomLoads(false, false), AirRoom.start(box, seen), seen, air(fresh.temp, fresh.rh)); roomRun();
  if (page.compared) return;
  const cases = {}; for (const later of planned ? [false, true] : [false]) for (const full of idle.length ? [false, true] : [false]) cases[roomCase(later, full)] = roomLoads(later, full);
  page.back.postMessage({do: 'compare', plan: box, cases, base: page.base});
}
const roomCase = (later, idle) => `${later ? 'later' : 'now'}${idle && roomPage.data.idle.length ? '+' : ''}`;
function roomRun() { const {data: {box}, base, later, idle, front} = roomPage; roomPage.busy = true; if (base && front) front.postMessage({do: 'room', token: ++roomToken, plan: box, loads: roomLoads(later, idle), base}); }
function roomHear(message) {
  const page = roomPage;
  if (message.kind === 'picture') { page.picture = message; page.range = airSpread(message, page.range, {T: 3, rh: 9}); airLegendIn(roomBox('legend'), page); if (AirScene.ready) roomShow(); roomPlacementReading(); }
  if (message.kind === 'settled') { page.busy = false; roomTell(); }
}
function roomHearBack(message) {
  const page = roomPage, {data} = page;
  if (message.kind === 'fit') { page.fits[message.key] = message.fit; airStore.save(message.key, {key: data.running.find(tent => tent.key === message.key).data.key, fit: message.fit}); }
  if (message.kind === 'fits') { roomReady(); roomAll(); }
  if (message.kind === 'compared') { page.compared = message.result; if (!R.roomPlacement) airStore.save(ROOM_VIEW, {key: data.key, compared: message.result}); page.back.terminate(); roomAll(); }
}

/* ---------- Picture ---------- */

function roomBuild() {
  const page = roomPage, {data: {plan, box, list, running, idle}, later} = page, looks = {}, links = [];
  for (const tent of list) {
    const {env, key, W, D, H} = tent, runs = running.find(item => item.key === key), empty = idle.find(item => item.key === key), dry = env.kind === 'dry', setup = runs?.data.setup || empty?.setup, on = runs || empty && page.idle;
    const lamps = runs ? runs.data.current : airLamps(env, tentSpace(env)), shown = lamps.length ? lamps : tentLampPlaces(1, W, D);
    looks[key] = {name: env.name, tone: envTone(env), door: dry ? null : tentDoor(env, W), ghost: dry || !setup, watt: on ? 1 : 0, lamps: shown, inlets: setup ? AirTent.openings(tent, setup) : [], idle: !on};
    if (!setup) continue;
    const to = later && tent.next || tent.shaft, shaft = plan.shafts.find(item => item.key === to), [side, end] = AirTent.EXHAUST[setup.out], at = AirRoom.world(tent, [side * (W / 2 - 25), H, end * (D / 2 - 26)]), {out} = AirRoom.ports(box, tent, setup), high = Math.min(H + 22, box.H - 8);
    if (shaft) links.push({points: [[at.x, H - 4, at.z], [at.x, high, at.z], [(at.x + shaft.x) / 2, high + 3, (at.z + box.D / 2) / 2], [shaft.x, shaft.y, box.D / 2 - 18], [shaft.x, shaft.y, box.D / 2 + 4]]});
    else links.push({open: true, points: [[at.x, H - 4, at.z], [at.x, H + 12, at.z], [out.x, H + 12, out.z], [out.x, H - 4, out.z]]});
  }
  AirScene.build('room', {...box, shafts: plan.shafts}, looks, links, [-.3, 0, .3].map(part => ({x: box.door.x + part * box.door.w, y: box.door.gap ? 13 : 80, z: box.D / 2 - 12})));
  AirScene.set({...airViewState(page), light: true}); if (page.picture) roomShow();
}
const roomShow = () => AirScene.show(roomPage.picture, roomPage.range, false, AirModel.inside, AirModel.risk);

/* ---------- Controls and words ---------- */

function roomAll() { roomControls(); roomTell(); roomText(); roomBasis(); airLegendIn(roomBox('legend'), roomPage); }
const roomNames = list => list.map(tent => tent.name).join(list.length === 2 ? ' und ' : ', ');
function roomControls() {
  const page = roomPage, {data, later, idle} = page, box = roomBox('controls'), row = airRow('room'), focus = document.activeElement?.closest('[data-room-set]')?.dataset;
  box.hidden = !data.planned && !data.idle.length;
  box.innerHTML = '<b>Ausprobieren</b>' + (data.planned ? row('Abluft', 'later', [[false, 'wie jetzt'], [true, 'nach dem Umbau']], later) : '') + (data.idle.length ? row(roomNames(data.idle), 'idle', [[false, 'leer'], [true, 'läuft mit']], idle) : '');
  $$('[data-room-set]', box).forEach(button => button.onclick = () => { page[button.dataset.roomSet] = button.dataset.value === 'true'; roomRun(); if (AirScene.ready) roomBuild(); roomAll(); });
  if (focus) $(`[data-room-set="${focus.roomSet}"][data-value="${focus.value}"]`, box)?.focus({preventScroll: true});
}
const roomTens = value => fmtN(Math.round(value / 10) * 10, 0);
/* Heat that a tent without a shaft leaves in the room: its warm exhaust and its walls. */
const roomHeat = tent => { const fit = roomPage.fits[tent.like?.key || tent.key]; return fit.lost + fit.flow / 3600 * AirModel.HEAT * (fit.out.T - roomPage.data.reading.temp); };
function roomTell() {
  const page = roomPage, {data, compared, later, idle, busy, failed, base} = page, box = roomBox('finding'); if (!box || data.missing.length) return;
  roomBox('state').innerHTML = `<b>Growraum</b>${failed || (!base ? 'Zelte werden abgeglichen …' : busy ? 'Luft stellt sich ein …' : 'Blaue Ringe: Zuluft')}`;
  const chosen = compared?.[roomCase(later, idle)]; box.dataset.state = '';
  if (!chosen) { box.innerHTML = `<h2>${data.planned ? 'Ich vergleiche vorher und nachher' : 'Ich rechne den Raum durch'}</h2><p class="muted">Das dauert beim ersten Mal ein bis zwei Minuten. Du kannst oben schon zuschauen.</p>`; roomBox('tiles').innerHTML = ''; return; }
  const {door, tents} = data.box, now = compared[roomCase(false, idle)], then = compared[roomCase(true, idle)], counted = [...data.running, ...(idle ? data.idle : [])], inside = counted.filter(tent => !(later && tent.next || tent.shaft)), way = door.gap ? 'unter dem Vorhang' : 'durch die Tür', dT = now.T - (then || now).T;
  const [state, title, text] = later && then ? ['ok', Math.abs(dT) < .05 ? 'Der Umbau ändert die Wärme im Raum kaum' : `Der Umbau macht den Raum etwa ${fmtN(Math.abs(dT), 1)} °C ${dT > 0 ? 'kühler' : 'wärmer'}`, `Dafür strömen ${way} etwa ${roomTens(then.fresh)} statt ${roomTens(now.fresh)} m³ Luft pro Stunde nach. Der Weg für die Luft muss offen bleiben.`]
    : inside.length ? ['warn', `${roomNames(inside)} ${inside.length > 1 ? 'heizen' : 'heizt'} den Raum mit etwa ${roomTens(inside.reduce((sum, tent) => sum + roomHeat(tent), 0))} W`, `Die Abluft bleibt im Raum, und die Zelte saugen sie wieder an.${data.planned ? ' Tippe auf „nach dem Umbau“, um den Unterschied zu sehen.' : ''}`]
    : ['ok', 'Alle Zelte blasen nach draußen', `Dafür strömen ${way} etwa ${roomTens(chosen.fresh)} m³ Luft pro Stunde nach.`];
  const saved = compared[roomCase(false, true)] || now;
  const format = value => fmtN(value.T, 1) + ' °C · ' + fmtN(value.rh, 0) + ' % rF';
  const baseline = roomBox('baseline');
  const comparison = simComparison(format(saved), later || !idle && data.idle.length ? format(chosen) : '');
  if (baseline.innerHTML !== comparison) baseline.innerHTML = comparison;
  const empty = compared[roomCase(later, false)], more = chosen.T - empty.T;
  const idleText = idle && data.idle.length ? `<p><b data-user-text>${esc(roomNames(data.idle))}</b> ${data.idle.length > 1 ? 'sind' : 'ist'} mitgerechnet: Der Raum ${Math.abs(more) < .05 ? 'bleibt gleich warm' : `wird damit etwa ${fmtN(Math.abs(more), 1)} °C ${more > 0 ? 'wärmer' : 'kühler'}`}, ${way} strömen etwa ${roomTens(chosen.fresh)} statt ${roomTens(empty.fresh)} m³ pro Stunde nach.</p>` : '';
  const draft = door.gap && chosen.fresh > 0 ? `<p><b>Sog am Vorhang:</b> Durch den Spalt am Boden zieht die Luft mit etwa ${fmtN(chosen.fresh / 3600 / (door.w * door.gap / 1e4), 1)} m/s herein.</p>` : '';
  box.dataset.state = state; box.innerHTML = `<h2 data-user-text>${esc(title)}</h2><p>${text}</p>${idleText}${draft}<p class="small muted">Berechnet und noch nicht nachgemessen.</p>`;
  const both = part => then && Math.abs(now[part] - then[part]) >= .05 ? `jetzt ${fmtN(now[part], part === 'T' ? 1 : 0)}, nach dem Umbau ${fmtN(then[part], part === 'T' ? 1 : 0)}` : 'Mittel im ganzen Raum';
  const drawn = tents.filter(tent => chosen.intake[tent.key]).map(tent => ({name: data.list.find(item => item.key === tent.key).name, ...chosen.intake[tent.key]})), warmest = drawn.reduce((a, b) => b.T > a.T ? b : a);
  roomBox('tiles').innerHTML = [potTile('climate', `${fmtN(chosen.T, 1)} °C`, 'im Raum', both('T')), potTile('hum', `${fmtN(chosen.rh, 0)} %`, 'Luftfeuchte', both('rh')), potTile('fan', `${fmtN(warmest.T, 1)} °C`, 'wärmste Zuluft', `${esc(warmest.name)}, mit ${fmtN(AirModel.humid(warmest.T, warmest.m), 0)} % Luftfeuchte`), potTile('circ', `${roomTens(chosen.fresh)} m³/h`, 'ziehen die Schächte', 'aus deinen Messungen geschätzt')].join('');
}
function roomText() {
  const {plan, list} = roomPage.data, name = key => plan.shafts.find(shaft => shaft.key === key)?.name, {size, door} = plan;
  roomBox('text').textContent = `${fmtN(size.w / 100, 2)} × ${fmtN(size.d / 100, 2)} m, ${fmtN(size.h / 100, 2)} m hoch. ${door.gap ? `Tür mit Vorhang, unten ${fmtN(door.gap, 0)} cm Spalt` : 'Offene Tür'}. ${list.filter(tent => tent.env.kind !== 'dry').map(tent => `${tent.name}: Abluft ${name(tent.shaft) ? `in ${name(tent.shaft)}` : 'in den Raum'}${tent.next && tent.next !== tent.shaft ? `, geplant ${name(tent.next)}` : ''}`).join('. ')}.`;
}
function roomBasis() {
  const {data: {plan, reading, running, idle, off, list}, fits, base, compared} = roomPage, box = roomBox('basis'), dry = list.filter(tent => tent.env.kind === 'dry'), now = compared?.now;
  const rows = [
    ['Aus deinem Plan', 'Größe des Raums, Plätze der Zelte, Schächte und Tür. Größe, Eingang, Lampen und Zuluft der Zelte kommen aus den Zelten.'],
    ['Gemessen', `Raum ${fmtN(reading.temp, 1)} °C und ${fmtN(reading.rh, 0)} % (${fmtShort(reading.date)}, ${reading.date.slice(11, 16)}). Von nebenan kommen ${fmtN(plan.fresh.temp, 1)} °C und ${fmtN(plan.fresh.rh, 0)} %.`],
    ['Aus den Zelten', running.map(tent => `${tent.name}: ${fits[tent.key] ? `etwa ${roomTens(fits[tent.key].flow)} m³ Abluft pro Stunde` : 'wird gerade abgeglichen'}`).join(', ') + '. Das ist aus deinen Klimamessungen geschätzt.'],
    ['Daraus gesucht', `Der Wärmeverlust der Raumwände, damit die gemessene Temperatur herauskommt.${plan.door.gap ? now ? ` Die Feuchte wird nur verglichen: gerechnet ${fmtN(now.rh, 0)} %, gemessen ${fmtN(reading.rh, 0)} %.` : '' : base ? ` Damit auch die Feuchte passt, tauscht die offene Tür zusätzlich etwa ${roomTens(base.mix)} m³ pro Stunde aus.` : ''}`],
    ...(plan.door.gap ? [['Vorhang', 'Die Schächte ziehen die Luft unter dem Vorhang herein, ganz unten am Boden. Zurück durch den Vorhang geht in der Rechnung nichts.']] : []),
    ...idle.map(tent => [tent.name, `Ist gerade leer. Läuft es mit, gelten Lampen, Pflanzen und Abluft von ${tent.like.name}. Der Abgleich nutzt den leeren Zustand, wie bei der Messung.`]),
    ...(off.length ? [[roomNames(off), 'Fehlt in der Rechnung, weil dort eine Angabe oder eine aktuelle Klimamessung fehlt. Was genau, steht beim Zelt.']] : []),
    ...(dry.length ? [[roomNames(dry), 'Steht nur im Bild und im Weg der Luft, seine Wärme und Feuchte sind nicht mitgerechnet.']] : []),
    ['Genauigkeit', 'Die Luft wird in Würfeln von etwa 17 cm gerechnet. Gut für „wohin zieht die Luft“, nicht für Kommastellen.'],
  ];
  box.innerHTML = `<dl>${rows.map(([name, text]) => `<dt data-user-text>${esc(name)}</dt><dd data-user-text>${esc(text)}</dd>`).join('')}</dl>`;
}

/* ---------- Plan from above ---------- */

function editRoomPlan() {
  const old = get(ROOM_PLAN), revision = old?.updated, plan = structuredClone(roomPlan() || {size: {w: 400, d: 300, h: 240}, door: {x: 100, w: 90, gap: null}, fresh: {}, shafts: [{key: 'one', name: 'Schacht 1', x: 0, y: 215}], tents: []}), {size, door, shafts} = plan, fresh = plan.fresh ||= {};
  /* A tent that is not in the plan yet waits in the middle and is only saved after it was switched on. */
  const tents = envs().filter(env => !isDomeEnv(env) && tentSpace(env)).map(env => { const {width: W, depth: D} = tentSpace(env), item = plan.tents.find(tent => tent.env === env.id); return {env: env.id, x: 0, z: 0, turn: 0, shaft: '', next: '', ...item, name: env.name, dry: env.kind === 'dry', tone: envTone(env), in: !!item, W, D}; });
  const {clamp} = PotModel, foot = tent => { const {w, d} = AirRoom.foot(tent); return {w, d}; };
  const keep = () => {
    door.w = clamp(door.w, 40, size.w); door.x = clamp(door.x, (door.w - size.w) / 2, (size.w - door.w) / 2);
    for (const shaft of shafts) { shaft.x = clamp(shaft.x, 10 - size.w / 2, size.w / 2 - 10); shaft.y = clamp(shaft.y, 10, size.h - 10); }
    for (const tent of tents) { const {w, d} = foot(tent); tent.x = clamp(tent.x, Math.min(0, (w - size.w) / 2), Math.max(0, (size.w - w) / 2)); tent.z = clamp(tent.z, Math.min(0, (d - size.d) / 2), Math.max(0, (size.d - d) / 2)); }
  };
  /* People measure from the walls, the plan counts from the middle. */
  const number = (id, group, label, value, set, low = 0, high = 3000, hint = '') => { fields[id] = {value, set}; return `<label class="field"><span>${label}</span><input type="number" inputmode="decimal" step="any" min="${low}" max="${high}" placeholder="${hint}" data-room-field="${id}" aria-label="${esc(group)}: ${label}"></label>`; };
  const select = (id, group, label, options, value, set) => { fields[id] = {value, set, pick: true}; return `<label class="field"><span>${label}</span><select data-room-field="${id}" aria-label="${esc(group)}: ${label}">${options.map(([key, text]) => `<option value="${key}">${esc(text)}</option>`).join('')}</select></label>`; };
  const group = (title, body, more = '') => `<fieldset class="tent-plan-group" ${more}><legend data-user-text>${esc(title)}</legend>${body}</fieldset>`, fields = {};
  const sheet = openOverlay(`<div class="shead"><button class="btn" data-x>Abbrechen</button><b>Raum einrichten</b><button class="btn primary" data-s>Sichern</button></div><div class="sbody"><div class="in tent-plan room-plan">
    <p>Dein Raum von oben. Unten ist die Wand mit Tür und Schächten. Zieh alles an seinen Platz oder trag die Maße ein.</p>
    <svg role="img" aria-label="Raum von oben mit Zelten, Tür und Schächten"></svg><div data-room-form></div></div></div>`), svg = $('svg', sheet), form = $('[data-room-form]', sheet);
  const left = (get, set) => [() => get() + size.w / 2, value => set(value - size.w / 2)], front = (get, set) => [() => size.d / 2 - get(), value => set(size.d / 2 - value)];
  function build() {
    const vents = [['', 'in den Raum'], ...shafts.map(shaft => [shaft.key, shaft.name])];
    form.innerHTML = group('Raum', number('w', 'Raum', 'Breite (cm)', () => size.w, value => { size.w = value; }, 150, 2000) + number('d', 'Raum', 'Tiefe (cm)', () => size.d, value => { size.d = value; }, 100, 2000) + number('h', 'Raum', 'Höhe (cm)', () => size.h, value => { size.h = value; }, 180, 500))
      + group('Tür', number('doorX', 'Tür', 'Mitte ab linker Wand (cm)', ...left(() => door.x, value => { door.x = value; })) + number('doorW', 'Tür', 'Breite (cm)', () => door.w, value => { door.w = value; }, 40, 400) + select('curtain', 'Tür', 'Davor', [['', 'nichts, offen'], ['1', 'ein Vorhang']], () => door.gap ? '1' : '', value => { door.gap = value ? 18 : null; }) + number('gap', 'Tür', 'Spalt unter dem Vorhang (cm)', () => door.gap, value => { door.gap = value; }, 1, 100))
      + group('Luft von nebenan', '<p class="small muted">Gemessen vor der Tür, dort wo die Luft herkommt.</p>' + number('temp', 'Luft von nebenan', 'Temperatur (°C)', () => fresh.temp, value => { fresh.temp = value; }, -10, 45) + number('rh', 'Luft von nebenan', 'Luftfeuchte (%)', () => fresh.rh, value => { fresh.rh = value; }, 5, 100))
      + shafts.map((shaft, index) => group(shaft.name, number(`sx${index}`, shaft.name, 'Mitte ab linker Wand (cm)', ...left(() => shaft.x, value => { shaft.x = value; })) + number(`sy${index}`, shaft.name, 'Höhe (cm)', () => shaft.y, value => { shaft.y = value; }, 10, 500))).join('')
      + `<div class="pot-buttons"><button type="button" class="btn" data-room-more ${shafts.length > 5 ? 'disabled' : ''}>Schacht hinzufügen</button><button type="button" class="btn" data-room-less ${shafts.length ? '' : 'disabled'}>Letzten entfernen</button></div>`
      + tents.map((tent, index) => group(tent.name, select(`in${index}`, tent.name, 'Steht im Raum', [['', 'nein'], ['1', 'ja']], () => tent.in ? '1' : '', value => { tent.in = !!value; }) + (tent.in ? select(`turn${index}`, tent.name, 'Eingang zeigt', ROOM_TURNS, () => tent.turn, value => { tent.turn = Number(value); }) + number(`x${index}`, tent.name, 'Mitte ab linker Wand (cm)', ...left(() => tent.x, value => { tent.x = value; })) + number(`z${index}`, tent.name, 'Mitte ab vorderer Wand (cm)', ...front(() => tent.z, value => { tent.z = value; })) + (tent.dry ? '' : select(`shaft${index}`, tent.name, 'Abluft jetzt', vents, () => tent.shaft, value => { tent.shaft = value; }) + select(`next${index}`, tent.name, 'Abluft geplant', [['', 'bleibt so'], ...vents.slice(1)], () => tent.next, value => { tent.next = value; })) : ''))).join('');
    $$('[data-room-field]', form).forEach(input => input.onchange = () => {
      const {set, pick} = fields[input.dataset.roomField], value = pick ? input.value : num(input.value), low = Number(input.min), high = Number(input.max);
      if (pick) set(value); else if (Number.isFinite(value)) set(clamp(value, low, high));
      else if (['temp', 'rh'].includes(input.dataset.roomField)) set(null);
      keep(); if (pick) { const id = input.dataset.roomField; build(); $(`[data-room-field="${id}"]`, form).focus({preventScroll: true}); } else draw();
    });
    $('[data-room-more]', form).onclick = () => { const number = shafts.length + 1; shafts.push({key: uid(), name: `Schacht ${number}`, x: 0, y: 215}); keep(); build(); };
    $('[data-room-less]', form).onclick = () => { const {key} = shafts.pop(); for (const tent of tents) for (const name of ['shaft', 'next']) if (tent[name] === key) tent[name] = ''; build(); };
    draw();
  }
  function draw() {
    const {w: W, d: D} = size, text = W * .032; svg.style.setProperty('--plan-text', `${text}px`); svg.setAttribute('viewBox', `${-W / 2 - 6} ${-D / 2 - 6} ${W + 12} ${D + 12 + text * 1.6}`);
    svg.innerHTML = `<rect class="tent" x="${-W / 2}" y="${-D / 2}" width="${W}" height="${D}"/>`
      + tents.map((tent, index) => { if (!tent.in) return ''; const {w, d} = foot(tent), face = {0: [0, 1], 90: [1, 0], 180: [0, -1], 270: [-1, 0]}[tent.turn], long = (face[0] ? d : w) * .5, thick = 7; return `<g data-room-item="tent${index}" data-tone="${tent.tone}"><rect class="room-tent" x="${tent.x - w / 2}" y="${tent.z - d / 2}" width="${w}" height="${d}" rx="3"/><rect class="edge" x="${tent.x + face[0] * (w / 2 - thick / 2) - (face[0] ? thick : long) / 2}" y="${tent.z + face[1] * (d / 2 - thick / 2) - (face[0] ? long : thick) / 2}" width="${face[0] ? thick : long}" height="${face[0] ? long : thick}"/><text x="${tent.x}" y="${tent.z + text / 3}">${esc(tent.name)}</text></g>`; }).join('')
      + `<g data-room-item="door"><rect class="edge" x="${door.x - door.w / 2}" y="${D / 2 - 5}" width="${door.w}" height="10"/><rect class="grip" x="${door.x - door.w / 2}" y="${D / 2 - 22}" width="${door.w}" height="${28 + text}"/><text x="${door.x}" y="${D / 2 + text * 1.3}">${door.gap ? 'Vorhang' : 'Tür'}</text></g>`
      + shafts.map((shaft, index) => `<g data-room-item="shaft${index}"><circle cx="${shaft.x}" cy="${D / 2}" r="11"/><circle class="grip" cx="${shaft.x}" cy="${D / 2}" r="26"/><text x="${shaft.x}" y="${D / 2 + text * 1.3}">${index + 1}</text></g>`).join('');
    $$('[data-room-field]', form).forEach(input => { const {value, pick} = fields[input.dataset.roomField], now = value(); input.value = pick ? now : now == null ? '' : Math.round(now * 10) / 10; });
    $('[data-room-field=gap]', form).closest('.field').hidden = !door.gap;
  }
  let drag = null; const at = event => { const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse()); return [point.x, point.y]; };
  svg.onpointerdown = event => { const id = event.target.closest('[data-room-item]')?.dataset.roomItem; if (!id) return; event.preventDefault(); svg.setPointerCapture(event.pointerId); const item = id === 'door' ? door : id.startsWith('tent') ? tents[id.slice(4)] : shafts[id.slice(5)]; drag = {item, from: at(event), x: item.x, z: item.z}; };
  svg.onpointermove = event => { if (!drag) return; const [x, z] = at(event); drag.item.x = Math.round(drag.x + x - drag.from[0]); if (drag.z != null) drag.item.z = Math.round(drag.z + z - drag.from[1]); keep(); draw(); };
  svg.onpointerup = svg.onpointercancel = () => { drag = null; };
  keep(); build();
  $('[data-s]', sheet).onclick = saveAction(sheet, async () => {
    if (old ? !invCurrent(ROOM_PLAN, revision, 'Der Raumplan') : get(ROOM_PLAN)) { if (!old) toast('Der Raumplan wurde inzwischen angelegt. Bitte neu öffnen'); return; }
    /* Tents that cannot be shown now, because their size is missing, stay in the plan. */
    const hidden = plan.tents.filter(tent => !tents.some(item => item.env === tent.env)), saved = tents.filter(tent => tent.in).map(({env, x, z, turn, shaft, next, air}) => ({env, x, z, turn, shaft, next, ...(air && {air})}));
    await putFormItems([{...old, id: ROOM_PLAN, type: 'roomPlan', created: old?.created || new Date().toISOString(), size, door, fresh, shafts, tents: [...saved, ...hidden]}]);
    closeOverlay(sheet); render(); toast('Raum gespeichert');
  });
}
