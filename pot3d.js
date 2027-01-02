/* The own pots in 3D, part 2: the page „Simulation“ and the warning at the tent.
   Runs along with the real time or as a time lapse. The calculation saves nothing: a flush is only planned with the reminder form, places of the lamps with pot3d-tent.js. Background: docs/topf-3d.md */

const POT_VIEWS = [['Salz', 'niedrig', 'hoch'], ['Wasser', 'trocken', 'nass'], ['Wurzeln', 'trinken wenig', 'trinken viel']];
/* Hours per second in the time lapse, slower while a pot is being watered. */
const POT_SPEED = 9, POT_SLOW = .3;
const POT_WARN_DAYS = 14, POT_CACHE = 'gwj.potWarn';
let potPage = {view: 0, near: 1, live: true}, potRunsDone = new Map(), potFrameId = 0;

const potDate = (data, t) => new Date(data.midnight + t * POT_HOUR), potDay = (data, t) => ymd(potDate(data, t));
const potClock = date => `${z2(date.getHours())}:${z2(date.getMinutes())}`;
const potNow = data => (Date.now() - data.midnight) / POT_HOUR;
const potEc = value => value == null || !Number.isFinite(value) ? '–' : fmtN(Math.round(value / 10) * 10, 0);
/* The flush is a span like in the flush guide, a single number would look too exact. */
const potFlushText = data => `${FLUSH_SHARE.map(share => fmtN(Math.round(data.liters * share), 0)).join(' bis ')} L`;
const potLitersText = value => `${fmtN(value, value < 10 ? 1 : 0)} L`;
/* „Do. 5. Jan., Blütetag 47“ */
const potWhen = (data, t) => `${fmtShort(potDay(data, t))}${data.flowerStart ? `, Blütetag ${dayDiff(data.flowerStart, potDay(data, t)) + 1}` : ''}`;
const potIn = (data, t) => { const days = dayDiff(potDay(data, data.now), potDay(data, t)); return days < 1 ? 'heute' : days === 1 ? 'morgen' : `in etwa ${days} Tagen`; };
/* How sure the day is: the two edges of the forecast. */
function potSpan(data, way) {
  const day = t => dayDiff(potDay(data, data.now), potDay(data, t)), [early, late] = way.span.map(edge => edge.limitAt), middle = day(way.limitAt), from = early == null ? middle : Math.min(middle, day(early)), to = late == null ? null : Math.max(middle, day(late));
  if (from === to) return '';
  return ` Ganz sicher ist der Tag nicht: ${from < 1 ? 'Es kann heute schon so weit sein' : `Frühestens ist es in ${from} ${from === 1 ? 'Tag' : 'Tagen'} so weit`}, ${to == null ? 'vielleicht bleibt es auch darunter' : `spätestens in ${to}`}.`;
}
/* Changes when an entry, the tent or a plant changes, not with the time or the places of the lamps. */
const potKey = data => { const {now, end, lamps, door, stand, layout, lampGap, ...rest} = data; let hash = 7; for (const char of JSON.stringify(rest)) hash = (hash * 31 + char.charCodeAt(0)) | 0; return `${data.env}|${data.plant}|${hash}`; };

/* Works through a calculation in small slices, so the page stays usable. Stops when wanted() says no. */
function potWork(job, wanted, slice, pause) {
  return new Promise(done => {
    const go = () => {
      if (!wanted()) return done(null);
      /* A moving view goes first. */
      const calmly = View3D.busy, end = performance.now() + (calmly ? 3 : slice); let step;
      do step = job.next(); while (!step.done && performance.now() < end);
      if (step.done) done(step.value); else setTimeout(go, calmly ? 14 : pause);
    };
    setTimeout(go, pause);
  });
}
const potShape = () => { const {R, H} = PotModel.potSize(11); return potShape.nodes ||= potRoots(R, H); };
const potShare = () => { const {R, H} = PotModel.potSize(11); return potShape.share ||= potRootShare(potShape(), R, H); };
/* The roots are grown once and stretched to the size of the pot. */
const potNodes = data => { const factor = Math.cbrt(data.liters / 11); return potShape().map(o => ({...o, x: o.x * factor, y: o.y * factor, z: o.z * factor})); };

/* ---------- Page ---------- */

let simLastTent = '';
const SIM_PARTS = [
  ['overview', 'Übersicht', () => simOverview()],
  ['', 'Topf', () => vPot()],
  ['light', 'Licht', () => vLight()],
  ['air', 'Zeltklima', () => vAir()],
  ['room', 'Growraum', () => vRoom()],
  ['measure', 'Messplan', () => vSimulationMeasurements()],
  ['botany', 'Botany', () => vBotany()],
];
const simPart = () => R.sim === 'air' && R.id === ROOM_VIEW ? 'room' : R.sim ?? 'overview';
const simCurrentTent = () => {
  const tents = airTents();
  return tents.find(item => item.id === R.id) || tents.find(item => item.id === simLastTent)
    || tents.find(item => growingPlants(item.id).length) || tents[0];
};

function selectSimulationTent(id) {
  openSimPart(simPart(), id);
  $('.sim-context select')?.focus({preventScroll: true});
}

function openSimPart(key, envId = R.id) {
  const tent = airTents().find(item => item.id === envId) || simCurrentTent();
  if (tent) simLastTent = tent.id;
  const room = key === 'room' || key === 'air' && envId === ROOM_VIEW;
  R = {...R, v: 'simulation', id: room ? ROOM_VIEW : tent?.id, sim: room ? 'air' : key};
  delete R.roomPlacement;
  if (!room) delete R.roomSceneOpen;
  render();
}

const simTabs = () => '<div class="tabs sim-tabs" role="group" aria-label="Simulation">' +
  SIM_PARTS.map(([key, name]) => {
    const on = key === simPart();
    return '<button class="tab ' + (on ? 'on' : '') + '" data-color="action" aria-pressed="' + on +
      '" data-sim="' + key + '" onclick="' + invCall('openSimPart', key, key === 'room' ? ROOM_VIEW : simCurrentTent()?.id || '') +
      '">' + name + '</button>';
  }).join('') + '</div>';

function simSetup(env, room) {
  const hasSpace = env && tentSpace(env);
  const items = room ? [['Raum einrichten', 'editRoomPlan']] : [
    ['Zeltmaße bearbeiten', 'editEnv', env],
    ...(hasSpace ? [['Zeltplan und Lampen', 'editTentPlan', env.id], ['Lüftung einrichten', 'editAirPlan', env.id]] : []),
    ...(hasSpace && growingPlants(env.id).length ? [['Töpfe und Pflanzen', 'editTentPlants', env.id]] : []),
  ];
  return '<details class="sim-setup"><summary>Aufbau bearbeiten</summary><div class="chips">' +
    items.map(([name, editor, ...args]) => simMeasureButton(name, editor, ...args)).join('') + '</div></details>';
}

const BOTANY_DOCUMENT = 'simulations/botany/index.html';
const BOTANY_STYLES = ['simulations/botany/utilities.css', 'view3d.css', 'simulations/botany/botany.css'];
const BOTANY_SCRIPTS = ['assets/vendor/three.min.js', 'view3d.js', 'simulations/botany/botany.js'];
let botanyDocument;

function loadBotanyDocument() {
  // The sandbox has an opaque origin. Read its files in the App so the
  // service worker can supply them even when the network is unavailable.
  return botanyDocument ||= Promise.all([BOTANY_DOCUMENT, ...[...BOTANY_STYLES, ...BOTANY_SCRIPTS].map(file => file.startsWith('assets/vendor/') ? file : file + '?v=' + APP_BUILD)].map(async path => {
    const response = await fetch(path);
    if (!response.ok) throw new Error('Botany-Datei fehlt: ' + path);
    return response.text();
  })).then(([html, ...resources]) => {
    const doc = document.implementation.createHTMLDocument();
    // Parse in a template so the source document cannot fetch assets or run scripts here.
    const template = doc.createElement('template');
    template.innerHTML = html.replace(/^[\s\S]*?<html[^>]*>|<\/html>\s*$/gi, '');
    const markup = template.content;
    const csp = markup.querySelector('meta[http-equiv="Content-Security-Policy"]');
    csp.content = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'none'; base-uri 'none'; form-action 'none'";
    // Published HTML can contain extra tags added by the hosting layer.
    // The sandbox loads only the app resources listed above, in their own order.
    markup.querySelectorAll('link, style, script').forEach(tag => tag.remove());
    const element = (type, text) => {
      const tag = doc.createElement(type);
      tag.textContent = text.replace(/<\/(script|style)/gi, '<\\/$1');
      return tag;
    };
    csp.after(...resources.slice(0, BOTANY_STYLES.length).map(css => element('style', css)));
    markup.append(...resources.slice(BOTANY_STYLES.length).map(js => element('script', js)));
    return '<!DOCTYPE html><html lang="de">' + template.innerHTML + '</html>';
  }).catch(error => { botanyDocument = undefined; throw error; });
}

function vBotany() {
  R.after = () => {
    const frame = $('[data-botany-frame]'), button = $('[data-botany-load]');
    const open = async () => {
      button.disabled = true;
      button.textContent = '3D-Ansicht wird geladen …';
      try {
        const html = await loadBotanyDocument();
        if (!frame.isConnected) return;
        frame.srcdoc = html;
        frame.hidden = false;
        button.hidden = true;
      } catch {
        button.textContent = '3D-Ansicht erneut laden';
        button.disabled = false;
      }
    };
    button.onclick = open;
    open();
  };
  return `<section class="card botany-panel">
    <h2>Cannabis-Entwicklung in 3D</h2>
    <p class="small muted">Beispielpflanze mit Modellwerten für Wachstum, Klima und Wurzeln.</p>
    <button class="btn" type="button" data-botany-load>3D-Ansicht laden</button>
    <iframe title="Botany – Interaktive Pflanzenentwicklung" data-botany-frame
      sandbox="allow-scripts allow-downloads" hidden></iframe>
  </section>`;
}

function vSimulation() {
  const part = simPart(), botany = part === 'botany', room = part === 'room', env = simCurrentTent(), tents = airTents();
  if (!room && env) { R.id = env.id; simLastTent = env.id; }
  const selected = SIM_PARTS.find(([key]) => key === part) || SIM_PARTS[0];
  const context = botany ? '' : room ? '<strong>Ganzer Growraum</strong>' : env ?
    '<label><span>Zelt</span><select aria-label="Zelt für die Simulation" onchange="selectSimulationTent(this.value)">' +
    tents.map(tent => '<option value="' + esc(tent.id) + '"' + (tent.id === env.id ? ' selected' : '') +
      '>' + esc(tent.name) + '</option>').join('') + '</select></label>' : '';
  const setup = env || room ? simSetup(env, room) : '';
  const html = selected[2]();
  const after = R.after;
  R.after = () => {
    initSimulationScenes();
    after?.();
  };
  return head('Simulation') + '<div class="wrap pot-page">' + simTabs() +
    (context ? '<div class="sim-context">' + context + setup + '</div>' : '') + html + '</div>';
}

function tentViewButton(env) {
 return `<button type="button" class="btn tent-view-button" data-tent-view="${esc(env.id)}" aria-label="3D-Ansicht öffnen · ${esc(env.name)}"
  onclick="${invCall('openTentView',env.id)}"><span>3D-Ansicht</span><span aria-hidden="true">›</span></button>`;
}
function simOverview() {
  const env = simCurrentTent();
  const botanyCard = '<section class="card sim-summary"><h2>Botany</h2><p>Entwicklungsstadien einer Beispielpflanze in 3D ansehen.</p><div class="chips">' +
    simMeasureButton('Botany öffnen', 'openSimPart', 'botany') + '</div></section>';
  if (!env) return '<div class="sim-overview"><div class="card pot-empty"><h2>Noch kein Growzelt</h2><p>Lege ein Growzelt an, um Topf, Licht und Zeltklima zu simulieren.</p>' +
    simMeasureButton('Growzelt anlegen', 'editEnv') + '</div>' + botanyCard + '</div>';
  const plants = growingPlants(env.id), light = lightData(env), air = airData(env);
  const potPlant = isPotTent(env) && (plants.find(item => item.id === potPage.plant) || plants[0]);
  const pot = potPlant && potData(env, potPlant.id);
  const lastDrain = pot && pot.events?.filter(event => event.rec != null).at(-1);
  const lightHint = !plants.length ? 'Für dieses Zelt sind keine wachsenden Pflanzen eingetragen.' : light.missing ?
    'Zeltmaße oder Lampenleistung ergänzen.' : light.lampDistance.value ?
      'Abstand ' + (light.lampDistance.reading ? 'gemessen' : 'voreingestellt') + ': ' + fmtN(light.lampDistance.value, 1) + ' cm.' : 'Lampenabstand wird angenommen.';
  const climateHint = !plants.length ? 'Für dieses Zelt sind keine wachsenden Pflanzen eingetragen.' :
    air.missing?.includes('climate') ? 'Referenzmessung bei Licht an fehlt.' : air.missing ?
      'Zeltmaße oder Lampendaten ergänzen.' : air.tent.night ?
        'Referenzmessungen bei Licht an und aus vorhanden.' : 'Referenzmessung bei Licht aus fehlt.';
  const potHint = !pot ? 'Die Vorhersage nutzt eine wachsende Pflanze im Coco-Topf.' : pot.missing ?
    'Prüfe Topfgröße, Zeltmaße und Dünge-Einträge.' : lastDrain ?
      'Zuletzt gemessen: ' + potEc(lastDrain.rec) + ' µS/cm Drain-EC.' : 'Drain-EC wird geschätzt. Eine Kontrollmessung hilft beim Abgleich.';
  const canMeasure = plants.length && tentSpace(env) && (air.missing?.includes('climate') || !air.missing && !air.tent.night);
  const card = (name, hint, key, action, extra = '') =>
    '<section class="card sim-summary"><h2>' + name + '</h2><p>' + hint + '</p><div class="chips">' +
    simMeasureButton(action, 'openSimPart', key, env.id) + extra + '</div></section>';
  return '<div class="sim-overview">' +
    '<section class="card sim-summary"><h2>Zelt in 3D</h2><div class="chips">' + tentViewButton(env) + '</div></section>' +
    card('Topf', potHint, '', 'Topfübersicht öffnen') +
    card('Licht', lightHint, 'light', 'Lichtverteilung ansehen') +
    card('Zeltklima', climateHint, 'air', 'Klima ansehen', canMeasure ? simMeasureButton('Referenzmessung eintragen', 'editSimPoint', env.id) : '') +
    botanyCard +
    card('Messplan', 'Fehlende Angaben und Messpunkte für den ausgewählten Aufbau prüfen.', 'measure', 'Messplan öffnen') +
    card('Ganzer Growraum', roomPlan() ? 'Raumklima und Abluft zwischen den Zelten ansehen.' : 'Für die Raumsimulation zuerst einen Raumplan anlegen.', 'room', 'Growraum öffnen') + '</div>';
}

function simScene(kind, markup) {
  return '<div class="sim-visual"><button class="btn sim-scene-toggle" type="button" aria-expanded="false" aria-controls="sim-scene-' +
    kind + '">3D-Ansicht öffnen</button><div id="sim-scene-' + kind + '" class="sim-scene" data-sim-scene>' + markup + '</div></div>';
}

function initSimulationScenes() {
  const desktop = matchMedia('(min-width: 1000px)').matches;
  for (const scene of $$('[data-sim-scene]')) {
    const button = scene.previousElementSibling;
    const show = expanded => {
      button.setAttribute('aria-expanded', expanded);
      button.textContent = expanded ? '3D-Ansicht schließen' : '3D-Ansicht öffnen';
      // Keep measurements and engine resize observers usable while the preview is closed.
      scene.inert = !expanded;
      scene.parentElement.classList.toggle('on', expanded);
    };
    const room = scene.id === 'sim-scene-room';
    const chosen = room ? R.roomSceneOpen : R.simScenes?.[scene.id];
    show(room && !!R.roomPlacement || (chosen ?? desktop));
    button.onclick = () => {
      const expanded = scene.inert;
      if (room) R.roomSceneOpen = expanded; else (R.simScenes ||= {})[scene.id] = expanded;
      show(expanded);
    };
  }
}

function simComparison(saved, variant, label = 'Berechnet') {
  return '<dl class="sim-comparison"><div><dt>Gespeicherter Aufbau · ' + label + '</dt><dd>' +
    saved + '</dd></div>' + (variant ? '<div><dt>Testvariante · ' + label + '</dt><dd>' +
    variant + '</dd></div>' : '') + '</dl>';
}

function openSimulation(envId, plantId) {
  potPage.live = true; potPage.playing = false;
  if (plantId) Object.assign(potPage, {env: envId, plant: plantId, pick: '', own: null});
  go({v: 'simulation', id: envId, sim: envId ? '' : 'overview'});
}

const potDrainAction = (envId, plantId, label = 'Drain-Messung eintragen') =>
  `<button class="btn" data-color="feed" onclick="${invCall('editLog', {envId, plantIds: [plantId], acts: ['feed']})}">${label}</button>`;

const POT_MISSING = {
  plants: () => ['Hier wächst gerade keine Pflanze.', ''],
  area: env => ['Die Zeltgröße fehlt, zum Beispiel 120x240x200.', `<button class="btn block" onclick="editEnv(get('${env.id}'))">Zelt bearbeiten</button>`],
  pot: (env, data) => ['Die Topfgröße fehlt, zum Beispiel 11 L.', `<button class="btn block" onclick="editPlant(get('${data.plant}'))">Pflanze bearbeiten</button>`],
  feeds: (env, data) => ['Es fehlt noch ein Dünge-Eintrag mit EC aus den letzten sechs Wochen.', potDrainAction(env.id, data.plant, 'Düngen und Drain eintragen')],
};

function vPot() {
  const tents = envs().filter(env => env.kind !== 'dry' && !isDomeEnv(env)), env = tents.find(item => item.id === R.id) || tents.find(item => drainState(item)) || tents.find(item => growingPlants(item.id).length) || tents[0];
  if (!env) return '<div class="card pot-empty"><b>Noch kein Topf zum Simulieren</b><p>Sobald in einem Zelt mit Coco Pflanzen wachsen, siehst du sie hier in 3D.</p></div>';
  if (!isPotTent(env)) return `<div class="pot-choose">${tentPlantsButton(env)}</div>${tentOccupancy(env)}${tentOverview(env)}`;
  const data = potData(env, potPage.env === env.id ? potPage.plant : '');
  if (potPage.env !== env.id) Object.assign(potPage, {env: env.id, plant: data.plant || '', pick: '', own: null});
  const choose = `<div class="pot-choose">${tentPlantsButton(env, data.plant)}
    ${data.plants?.length > 1 ? `<label class="pot-plant"><span>Topf</span><select data-pot-plant aria-label="Topf auswählen">${data.plants.map(plant => `<option value="${plant.id}" ${plant.id === data.plant ? 'selected' : ''}>${esc(plant.name)}${plant.pot ? ` · ${fmtN(plant.pot)} L` : ''}</option>`).join('')}</select></label>` : ''}</div>${tentOccupancy(env)}`;
  if (!data.plant) return choose + tentOverview(env);
  R.after = () => {
    const select = potBox('plant');
    if (select) select.onchange = () => {
      Object.assign(potPage, {plant: select.value, pick: '', own: null});
      render(); potBox('plant')?.focus({preventScroll: true});
    };
    if (!data.missing) mountPot(data);
  };
  if (data.missing) {
    const bind = R.after;
    R.after = null;
    const overview = tentSpace(env) ? tentOverview(env) : '', mount = R.after;
    R.after = () => { bind(); mount?.(); };
    return `${choose}<div class="card pot-empty"><b>Für den Topf fehlt noch etwas</b>${data.missing.map(key => { const [text, action] = POT_MISSING[key](env, data); return `<p>${text}</p>${action}`; }).join('')}</div>${overview}`;
  }
  return choose + potPageHTML(data);
}

const potPageHTML = data => `
<div class="sim-workspace"><div class="sim-results"><div data-pot-panel="overview">
  <div class="pot-snapshot" data-pot-snapshot aria-live="polite"></div>
  ${potDrainAction(data.env, data.plant)}
  <div class="card pot-lock" data-pot-lock></div>
  <div data-pot-ahead></div>
  <div class="card pot-chart"><b>Drain-EC in µS/cm</b><div data-pot-chart></div></div>
  <details class="card pot-own"><summary><span class="grow1">Selbst durchspielen</span></summary><p class="small muted">Startet mit deinen echten Werten. Es ändert nichts an deinen Einträgen.</p><div data-pot-own></div></details>
  <details class="card pot-basis"><summary><span class="grow1">Womit gerechnet wird</span></summary><div data-pot-basis></div></details></div></div>
${simScene("pot", `<div data-pot-panel="scene">  <div class="pot-stage" data-pot-stage>
    <div class="pot-time" data-pot-time></div>
    <div class="pot-near" role="group" aria-label="Ausschnitt"><button data-pot-near="1">Topf</button><button data-pot-near="0">Zelt</button></div>
    <div class="pot-legend" data-pot-legend></div>
    <div class="pot-views" role="group" aria-label="Was zeigt der Schnitt?">${POT_VIEWS.map(([name], index) => `<button data-pot-view="${index}">${name}</button>`).join('')}</div>
    <p class="pot-wait" data-pot-wait role="status">Dein Topf wird berechnet …</p></div>
  <div class="card pot-player"><div class="pot-buttons"><button class="btn" data-pot-play></button><button class="btn" data-pot-live>Echtzeit</button></div>
    <div class="pot-track"><input type="range" min="0" max="1000" step="any" data-pot-slider aria-label="Zeitpunkt"><div class="pot-marks" data-pot-marks></div></div>
    </div>
  <button class="btn block" data-pot-tent hidden>Zelt einrichten</button>
  <div class="tiles pot-tiles" data-pot-tiles></div>
</div>`)}</div>`;

const potBox = name => $(`[data-pot-${name}]`);
function mountPot(data) {
  const key = potKey(data), known = potRunsDone.get(key), page = potPage;
  page.plant = data.plant;
  if (known && Date.now() - known.at < 30 * 6e4) { page.run = known; const {lamps, door, stand, layout, lampGap, domes} = data; Object.assign(known.data, {lamps, door, stand, layout, lampGap, domes}); }
  else {
    page.run = {key, at: Date.now(), data, past: null, ways: [], complete: false};
    potRunsDone.set(key, page.run); if (potRunsDone.size > 8) potRunsDone.delete(potRunsDone.keys().next().value);
    potCalculate(page.run);
  }
  const run = page.run, stage = potBox('stage');
  if (page.cursor == null || page.live || page.cursorKey !== run.data.midnight) { page.cursor = potNow(run.data); page.cursorKey = run.data.midnight; page.live = true; }
  $$('[data-pot-view]').forEach(button => button.onclick = () => { page.view = Number(button.dataset.potView); page.drawn = null; potControls(); });
  $$('[data-pot-near]').forEach(button => button.onclick = () => { page.near = Number(button.dataset.potNear); PotScene.near(page.near); potBox('tent').hidden = !!page.near; potControls(); });
  potBox('play').onclick = () => { page.playing = !page.playing; if (page.playing) { page.live = false; if (page.cursor >= potEnd(run) - .5) page.cursor = run.data.start; } potControls(); };
  potBox('tent').onclick = () => editTentPlan(run.data.env);
  potBox('live').onclick = () => { page.live = true; page.playing = false; page.cursor = potNow(run.data); potControls(); potValues(true); };
  potBox('slider').oninput = event => { page.live = page.playing = false; page.cursor = run.data.start + event.target.value / 1000 * (potEnd(run) - run.data.start); potControls(); potValues(true); };
  potControls(); potAll();
  potBox('tent').hidden = !!page.near;
  const chart = potBox('chart');
  new ResizeObserver((_, observer) => {
    if (chart.isConnected) potChart(); else observer.disconnect();
  }).observe(chart);
  let requested = false;
  const scenePanel = stage.closest('[data-sim-scene]');
  const toggle = scenePanel.previousElementSibling;
  const togglePot = () => {
    const scene = !scenePanel.inert;
    cancelAnimationFrame(potFrameId);
    if (!scene) { page.playing = false; potControls(); return; }
    page.last = performance.now(); potFrameId = requestAnimationFrame(potLoop);
    if (requested) { if ($('canvas', stage)) PotScene.resize(stage); return; }
    requested = true;
    PotScene.load().then(() => {
      if (!stage.isConnected) return;
      if (!PotScene.mount(stage, run.data, potNodes(run.data), page.near)) return potNo3d();
      page.drawn = null;
      new ResizeObserver((_, observer) => {
        if (stage.isConnected && stage.clientWidth) PotScene.resize(stage);
        else if (!stage.isConnected) observer.disconnect();
      }).observe(stage);
    }).catch(() => { if (stage.isConnected) potNo3d(); });
  };
  toggle.addEventListener('click', togglePot);
  if (!scenePanel.inert) togglePot();
}
function potNo3d() { const wait = potBox('wait'); wait.hidden = false; wait.dataset.failed = ''; wait.textContent = 'Die 3D-Ansicht geht auf diesem Gerät nicht. Werte und Vorhersage findest du in der Übersicht.'; }

/* First the pot up to now, then the ways to go on. */
async function potCalculate(run) {
  const wanted = () => potPage.run === run && !!potBox('stage'), leave = () => { potRunsDone.delete(run.key); };
  run.past = await potWork(potPast(run.data, potShare()), wanted, 12, 0);
  if (!run.past) return leave();
  potAll();
  const done = await potWork(potWays(run.data, run.past, ways => { run.ways = [...ways]; if (ways.length === 1) potAll(); }), wanted, 12, 0);
  if (!done) return leave();
  run.complete = true; run.best = potBest(run.data, run.ways); potRemember(run); potAll();
}

const potEnd = run => run.data.end;
const potWay = run => run.ways.find(way => way.key === potPage.pick) || run.ways[0];
/* The two pictures around a moment. After now those of the chosen way. */
function potMoment(run, t) {
  if (!run.past) return null;
  const way = potWay(run), list = t > run.data.now && way ? way.frames : run.past.frames;
  let low = 0, high = list.length - 1;
  while (high - low > 1) { const middle = (low + high) >> 1; if (list[middle].t <= t) low = middle; else high = middle; }
  const a = list[low], b = list[high] || a;
  return {a, b, mix: b.t > a.t ? PotModel.clamp((t - a.t) / (b.t - a.t)) : 0};
}
const potValue = (moment, key) => moment.a[key] + (moment.b[key] - moment.a[key]) * moment.mix;

function potLoop(now) {
  const page = potPage, run = page.run;
  if (!run || !potBox('stage')) { PotScene.view?.leave(); page.run = page.run?.complete ? page.run : null; return; }
  potFrameId = requestAnimationFrame(potLoop);
  if (document.hidden || document.body.classList.contains('modal') || !page.playing && !(PotScene.view ? PotScene.view.due(now) : now - page.last >= 30)) return;
  const dt = Math.min(.1, (now - page.last) / 1000); page.last = now;
  if (page.live) page.cursor = Math.min(potNow(run.data), potEnd(run));
  const moment = potMoment(run, page.cursor);
  if (page.playing && moment) {
    if (!run.ways.length && page.cursor > run.data.now) page.cursor = run.data.now;
    page.cursor += dt * (moment.a.pour || moment.b.pour || moment.a.drain > 40 ? POT_SLOW : POT_SPEED);
    if (page.cursor >= potEnd(run)) { page.cursor = potEnd(run); page.playing = false; potControls(); }
  }
  if (moment && PotScene.ready && $('canvas', potBox('stage'))) {
    const mark = [run.key, page.cursor.toFixed(3), page.view, page.pick, run.ways.length > 0].join();
    if (mark !== page.drawn) {
      page.drawn = mark;
      const {data} = run, day = data.days[PotModel.clamp(Math.floor(page.cursor / 24), 0, data.days.length - 1)];
      PotScene.show(moment, {view: page.view, light: potLight(data, page.cursor), power: PotModel.clamp(day.watts / data.area / 280, .2, 1), burn: PotModel.clamp((potValue(moment, 'root') / 1000 - 2.6) / 3.5)});
    }
    if (!potBox('wait').dataset.failed) potBox('wait').hidden = true;
    PotScene.draw(now);
  }
  if (now - (page.told || 0) > (page.playing ? 110 : 1000)) { page.told = now; potValues(); }
}

/* ---------- Values, forecast and chart ---------- */

function potControls() {
  const {view, near, playing, live} = potPage, on = (selector, test) => $$(selector).forEach(button => button.setAttribute('aria-pressed', test(button)));
  if (!potBox('stage')) return;
  on('[data-pot-view]', button => Number(button.dataset.potView) === view); on('[data-pot-near]', button => Number(button.dataset.potNear) === near); on('[data-pot-live]', () => live);
  potBox('play').textContent = playing ? 'Anhalten' : 'Zeitraffer'; potBox('play').setAttribute('aria-pressed', playing);
  potBox('legend').dataset.view = view; potBox('legend').innerHTML = `<span>${POT_VIEWS[view][1]}</span><i></i><span>${POT_VIEWS[view][2]}</span>`;
}

const potTile = (icon, value, label, note = '') => `<div class="tile">${picsartIcon(icon)}<b>${value}</b><span>${label}</span>${note ? `<small>${note}</small>` : ''}</div>`;
function potValues(force) {
  const {run, cursor, live} = potPage; if (!run || !potBox('time')) return;
  const {data} = run, date = potDate(data, cursor), today = ymd(date) === ymd(), future = cursor > potNow(data) + .02;
  potBox('time').innerHTML = `<b>${live ? '<i></i>Jetzt' : today ? 'Heute' : fmtShort(ymd(date))}</b><span>${potClock(date)} · Licht ${potLight(data, cursor) ? 'an' : 'aus'}${future ? ' · Vorhersage' : ''}</span>`;
  if (document.activeElement !== potBox('slider') || !force) potBox('slider').value = (cursor - data.start) / (potEnd(run) - data.start) * 1000;
  potBox('slider').setAttribute('aria-valuetext', `${fmtShort(ymd(date))} ${potClock(date)}`);
  potNowLine();
  const moment = potMoment(run, cursor); if (!moment) return;
  const full = potValue(moment, 'full'), water = potValue(moment, 'water'), drinks = Array.from({length: 24}, (_, hour) => potNeed(data, Math.floor(cursor / 24) * 24 + hour, future ? potWay(run)?.change : {}).plant).reduce((sum, value) => sum + value, 0) / 1000 * potValue(moment, 'ratio');
  const way = potWay(run), next = way?.events.find(event => event.t > cursor), tiles = [
    potTile('water', potEc(potValue(moment, 'bottom')), 'EC unten im Topf', `µS/cm, so käme der Drain. Im Wurzelraum ${potEc(potValue(moment, 'root'))}`),
    potTile('hum', `${fmtN(water / full * 100, 0)} %`, 'Wasser im Topf', `etwa ${fmtN(Math.max(0, full - water), 1)} kg leichter als voll`),
    potTile('veg', potLitersText(drinks), 'trinkt der Topf am Tag', potValue(moment, 'ratio') < .8 ? 'gebremst, zu trocken oder zu salzig' : ''),
    next?.amount ? potTile(next.flush ? 'water' : 'feed', next.flush ? potFlushText(data) : `ca. ${potLitersText(next.amount)}`, `je Topf ${next.flush ? 'beim Spülen' : 'bei der nächsten Gabe'}`, `${fmtShort(potDay(data, next.t))}`) : '',
  ].join('');
  const current = potMoment(run, data.now);
  if (current) potLock(data, potValue(current, 'root'));
  if (tiles !== potPage.tiles || !potBox('tiles').childElementCount) { potPage.tiles = tiles; potBox('tiles').innerHTML = tiles; }
}

/* Risk that salt holds back nutrients. A hint only: which nutrient it would be, the EC does not tell. */
const POT_LOCK = [['niedrig', '', ''], ['mittel', 'tips', 'Die Pflanze kommt schwerer an Wasser und Nährstoffe. Braune Spitzen sind möglich.'], ['hoch', 'edges', 'Calcium und Magnesium können knapp werden, obwohl genug im Topf ist. Braune Ränder sind möglich.']];
function potLock(data, root) {
  const level = potLockout(root), [name, key, text] = POT_LOCK[level], sign = LEAF_SIGNS.find(item => item.key === key), ph = data.drainPh, box = potBox('lock');
  const more = ph > LEAF_PH[1] ? `Letzter Drain-pH ${fmtN(ph)}: Eisen und Mangan können blockiert sein.` : ph != null && ph < LEAF_PH[0] ? `Letzter Drain-pH ${fmtN(ph)}: Nährstoffe können schlechter ankommen.` : '', state = `${level}${more}`;
  if (box.dataset.state === state) return;
  box.dataset.state = state; box.dataset.level = more && !level ? 1 : level;
  box.innerHTML = `${sign ? `<img src="assets/${sign.picture}.svg" alt="${esc(sign.title)}">` : ''}<div class="grow1"><b>Risiko für Nährstoff-Sperren: ${name}</b>${[text, more].filter(Boolean).map(line => `<p>${line}</p>`).join('')}${text || more ? '<small>Nur ein Hinweis aus den Werten. Ob es so ist, zeigen die Blätter.</small>' : ''}</div>`;
}

/* What happens when everything goes on like this, and what helps. */
function potHeadline(run) {
  const {data, ways} = run, same = ways[0], days = Math.round((data.end - data.now) / 24), limit = potEc(data.ec + data.limit);
  if (data.flushNow) return ['bad', 'Jetzt spülen', 'Der letzte Drain-EC liegt über der Spülgrenze.'];
  if (same.limitAt != null) return ['bad', `Übersalzung ${potIn(data, same.limitAt)}`, `Wenn du so weitermachst, steigt der Drain-EC etwa am ${potWhen(data, same.limitAt)} über ${limit} µS.${potSpan(data, same)}`];
  if (same.span[0]?.limitAt != null) return ['warn', 'Viel Salz, es könnte knapp werden', `Der Drain-EC bleibt wahrscheinlich unter ${limit} µS. Im ungünstigen Fall ist die Spülgrenze ${potIn(data, same.span[0].limitAt)} erreicht. Miss beim nächsten Düngen den Drain-EC.`];
  if (same.last - data.ec >= data.raised) return ['warn', 'Etwas viel Salz, aber keine Übersalzung in Sicht', `Der Drain-EC pendelt sich bei etwa ${potEc(same.last)} µS ein. Gespült werden müsste erst ab ${limit}.`];
  return ['ok', 'Alles im Rahmen', `In den nächsten ${days} Tagen ist keine Übersalzung zu erwarten.`];
}
function potAdvice(run) {
  const {data, best} = run; if (!best) return '';
  if (best.key === 'same') return 'Mach so weiter.';
  const flush = best.events.find(event => event.flush);
  if (flush) return `<b>Mein Rat:</b> ${data.flushNow ? 'die nächste Gabe durch Spülen ersetzen' : `am ${potWhen(data, flush.t)} spülen statt düngen`}, etwa ${potFlushText(data)} je Topf, bis der Drain-EC passt. Danach bei jeder Gabe 15–20 % ablaufen lassen.`;
  return `<b>Mein Rat:</b> ${esc(best.title)}. Damit liegt der Drain-EC am Ende bei etwa ${potEc(best.last)} µS.`;
}
const potWayResult = (data, way) => way.limitAt != null ? `über der Spülgrenze ${potIn(data, way.limitAt)}` : `am Ende etwa ${potEc(way.last)} µS`;

function potAll() {
  const {run} = potPage; if (!run || !potBox('ahead')) return;
  const {data} = run, way = potWay(run);
  potPage.drawn = null;
  const measured = data.events.filter(event => event.rec != null).at(-1), current = potMoment(run, data.now);
  potBox('snapshot').innerHTML = `
    <div class="card"><span>Zuletzt gemessen</span><strong>${measured ? potEc(measured.rec) + ' µS/cm' : '–'}</strong><small>${measured ? fmtShort(potDay(data, measured.t)) + ' · Drain-EC' : 'Keine Drain-Messung im Modellzeitraum'}</small></div>
    <div class="card"><span>Heute berechnet</span><strong>${current ? potEc(potValue(current, 'bottom')) + ' µS/cm' : '–'}</strong><small>EC unten im Topf · Modellwert</small></div>`;
  if (!way) potBox('ahead').innerHTML = '<div class="card pot-ahead"><p class="muted">Die Vorhersage folgt gleich.</p></div>';
  else {
    const [state, title, text] = potHeadline(run), chosen = potPage.pick || 'same', events = way.events.slice(0, 5);
    const flush = [way, run.best].map(item => item?.events.find(event => event.flush)).find(Boolean);
    potBox('ahead').innerHTML = `<div class="card pot-ahead" data-state="${state}"><h2>${title}</h2><p>${text}</p>${run.complete ? `<p>${potAdvice(run)}</p>` : '<p class="muted">Ich vergleiche noch, was hilft …</p>'}
      <p class="small muted">Grobe Schätzung, noch nicht an echten Töpfen bestätigt. Entscheidend ist der gemessene Runoff EC.</p>
      ${flush ? `<button class="btn block" data-color="reminder" data-pot-remind>Spülen am ${fmtShort(potDay(data, flush.t))} vormerken</button>` : ''}
      ${simComparison(potWayResult(data, run.ways.find(item => item.key === "same") || way), chosen === "same" ? "" : potWayResult(data, way))}
      <div class="pot-ways" role="radiogroup" aria-label="So könnte es weitergehen">${run.ways.map(item => `<button role="radio" aria-checked="${item.key === chosen}" data-pot-way="${item.key}"><span class="pot-dot"></span><span class="grow1"><b>${esc(item.title)}</b><small class="${item.limitAt != null ? 'bad' : ''}">${potWayResult(data, item)}</small></span>${item === run.best ? '<em>Mein Rat</em>' : ''}</button>`).join('')}</div>
      <div class="pot-plan"><b>Die nächsten Gaben</b>${events.map(event => `<div><span>${fmtShort(potDay(data, event.t))}</span><span>${event.flush ? 'Spülen' : 'Düngen'}, EC ${potEc(event.ec)}</span><b>${event.flush ? potFlushText(data) : `ca. ${potLitersText(event.amount || 0)}`} je Topf</b></div>`).join('')}</div></div>`;
    $$('[data-pot-way]').forEach(button => button.onclick = () => { potPage.pick = button.dataset.potWay; potAll(); $(`[data-pot-way="${potPage.pick}"]`)?.focus({preventScroll: true}); });
    const remind = potBox('remind'); if (remind) remind.onclick = () => { editTask(null, data.env, potDay(data, flush.t)); const field = $('.overlay [name=title]'); if (field) field.value = 'Spülen statt düngen'; };
  }
  potBox('marks').innerHTML = `<span style="left:0">${fmtShort(potDay(data, data.start))}</span><span class="now" style="left:${(data.now - data.start) / (data.end - data.start) * 100}%">jetzt</span><span style="right:0">${fmtShort(potDay(data, data.end))}</span>`;
  potBasis(run); potOwn(run); potChart(); potValues();
}

/* Measured points against the calculated line, the forecast dashed, the limits of the app as areas. */
function potChart() {
  const {run} = potPage, box = potBox('chart'); if (!run?.past || !box || !box.clientWidth) return;
  const {data, past} = run, way = potWay(run), W = box.clientWidth, H = 210, left = 42, bottom = H - 24, top = 10, ahead = way ? way.drains.filter(drain => drain.t > data.now) : [];
  const last = past.drains.at(-1), edges = way?.span?.map(edge => edge.drains.filter(drain => drain.t > data.now)) || [], values = [...past.drains.flatMap(drain => [drain.ec, drain.rec || 0]), ...ahead.map(drain => drain.ec), ...edges.flat().map(drain => drain.ec), ...run.ways.flatMap(item => [...item.drains, ...item.span.flatMap(edge => edge.drains)].map(drain => drain.ec)), data.ec + data.limit];
  const most = Math.ceil(Math.max(...values) * 1.06 / 500) * 500, least = Math.max(0, Math.floor(Math.min(data.ec, ...values.filter(Boolean)) * .85 / 500) * 500);
  const X = t => left + (t - data.start) / (data.end - data.start) * (W - left - 8), Y = value => bottom - (value - least) / (most - least) * (bottom - top), line = list => list.map((drain, index) => `${index ? 'L' : 'M'}${X(drain.t).toFixed(1)} ${Y(drain.ec).toFixed(1)}`).join('');
  const step = most - least > 3000 ? 1000 : 500, ticks = []; for (let value = least; value <= most; value += step) ticks.push(value);
  const limit = Y(data.ec + data.limit), raised = Y(data.ec + data.raised), days = (data.end - data.start) / 24, every = Math.ceil(days / Math.max(2, Math.floor((W - left) / 82)));
  const labels = []; for (let day = 0; day < days - every * .4; day += every) labels.push(data.start + day * 24);
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Drain-EC gemessen und berechnet. ${esc(way ? potHeadline(run)[1] : '')}">
    <rect class="zone bad" x="${left}" y="${top}" width="${W - left - 8}" height="${Math.max(0, limit - top)}"/><rect class="zone warn" x="${left}" y="${limit}" width="${W - left - 8}" height="${Math.max(0, raised - limit)}"/>
    ${ticks.map(value => `<line class="grid" x1="${left}" x2="${W - 8}" y1="${Y(value)}" y2="${Y(value)}"/><text x="${left - 6}" y="${Y(value) + 4}" text-anchor="end">${fmtN(value, 0)}</text>`).join('')}
    ${labels.map((t, index) => `<text x="${X(t)}" y="${H - 5}" text-anchor="${index ? 'middle' : 'start'}">${fmtShort(potDay(data, t))}</text>`).join('')}
    <text class="zone-text" x="${left + 6}" y="${top + 15}">spülen</text><line class="now" x1="${X(data.now)}" x2="${X(data.now)}" y1="${top}" y2="${bottom}"/>
    ${edges.length && edges[0].length ? `<path class="span" d="${line([last, ...edges[0]])}${line([...edges[1]].reverse()).replace('M', 'L')}Z"/>` : ''}
    ${way && way !== run.ways[0] ? `<path class="other" d="${line([last, ...run.ways[0].drains.filter(drain => drain.t > data.now)])}"/>` : ''}<path class="sim" d="${line(past.drains)}"/><path class="sim ahead" d="${ahead.length ? line([last, ...ahead]) : ''}"/>
    ${past.drains.filter(drain => drain.rec != null).map(drain => `<circle class="dot" cx="${X(drain.t)}" cy="${Y(drain.rec)}" r="4.5"/>`).join('')}<line class="cursor" data-pot-cursor y1="${top}" y2="${bottom}"/></svg>
    <p class="pot-key"><span><i class="dot"></i>gemessen</span><span><i class="sim"></i>berechnet</span><span><i class="ahead"></i>${way ? esc(way.title) : 'Vorhersage'}</span>${way && way !== run.ways[0] ? '<span><i class="other"></i>wie bisher</span>' : ''}</p>`;
  potChart.X = X; potNowLine();
}
function potNowLine() { const line = potBox('cursor'), {run, cursor} = potPage; if (!line || !run) return; const x = potChart.X(PotModel.clamp(cursor, run.data.start, run.data.end)); line.setAttribute('x1', x); line.setAttribute('x2', x); }

/* ---------- Own values ---------- */

const POT_OWN = [
  {key: 'gap', label: 'Düngen alle … Tage', step: 1, min: 1, max: 7, start: data => data.gap},
  {key: 'ec', label: 'EC der Gabe (µS/cm)', step: 50, min: 300, max: 3500, start: data => data.ec},
  {key: 'share', label: 'Ablauf (%)', step: 5, min: 0, max: 40, start: (data, past) => Math.round(past.share * 100)},
  {key: 'light', label: 'Lampe (% von heute)', step: 10, min: 0, max: 200, start: () => 100},
  {key: 'temp', label: 'Temperatur, Licht an (°C)', step: 1, min: 12, max: 38, start: data => Math.round(potToday(data).on.temp)},
  {key: 'rh', label: 'Luftfeuchte, Licht an (%)', step: 5, min: 20, max: 90, start: data => Math.round(potToday(data).on.rh)},
];
const potToday = data => data.days[Math.min(data.days.length - 1, Math.floor(data.now / 24))];
function potOwn(run) {
  const box = potBox('own'); if (!run.past || box.contains(document.activeElement) && box.childElementCount) return;
  const {data, past} = run, start = Object.fromEntries(POT_OWN.map(field => [field.key, field.start(data, past)])), own = potPage.own ||= {...start};
  box.innerHTML = POT_OWN.map(({key, label, step, min, max}) => `<div class="pot-field"><span>${label}</span><div class="stepper"><button class="btn" data-by="${-step}" data-for="${key}" aria-label="${label} verringern">−</button><input aria-label="${label}" data-pot-field="${key}" type="number" inputmode="decimal" min="${min}" max="${max}" step="${step}" value="${own[key]}"><button class="btn" data-by="${step}" data-for="${key}" aria-label="${label} erhöhen">+</button></div></div>`).join('')
    + '<p class="small" data-pot-result role="status"></p><button class="btn block" data-pot-reset>Zurück zu meinen echten Werten</button>';
  const set = (key, value) => { const field = POT_OWN.find(item => item.key === key); if (!Number.isFinite(value)) value = start[key]; own[key] = PotModel.clamp(value, field.min, field.max); $(`[data-pot-field="${key}"]`).value = own[key]; clearTimeout(potOwn.wait); potOwn.wait = setTimeout(() => potOwnRun(run, start), 350); };
  $$('[data-by]', box).forEach(button => button.onclick = () => set(button.dataset.for, own[button.dataset.for] + Number(button.dataset.by)));
  $$('[data-pot-field]', box).forEach(input => input.onchange = () => set(input.dataset.potField, num(input.value)));
  $('[data-pot-reset]', box).onclick = () => { potPage.own = null; potPage.pick = ''; run.ways = run.ways.filter(way => way.key !== 'own'); document.activeElement?.blur(); potAll(); };
  const mine = run.ways.find(way => way.key === 'own'); if (mine) potBox('result').textContent = `Ergebnis: ${potWayResult(data, mine)}.`;
}
async function potOwnRun(run, start) {
  if (!run.complete || potPage.run !== run || !potBox('result')) return;
  const own = {...potPage.own}, token = potOwn.token = {}, {data, past} = run;
  potBox('result').textContent = 'Wird berechnet …';
  const way = await potWork(potAhead(data, past, {key: 'own', title: 'Meine eigenen Werte', gap: Math.round(own.gap), ec: own.ec, share: own.share === start.share ? past.share : own.share / 100, change: {light: own.light / 100, temp: own.temp - start.temp, rh: own.rh - start.rh}}), () => potOwn.token === token && potPage.run === run && !!potBox('result'), 12, 0);
  if (!way) return;
  run.ways = [...run.ways.filter(item => item.key !== 'own'), way]; potPage.pick = 'own'; potAll();
  if (potBox('result')) potBox('result').textContent = `Ergebnis: ${potWayResult(data, way)}. Der Topf oben zeigt jetzt diese Vorhersage.`;
}

/* ---------- What it is based on ---------- */

const POT_ASSUMED = {ec: 'Bei einzelnen Gaben fehlt der EC, dort gilt der Wert davor.', start: 'Noch kein Runoff EC eingetragen. Der Start im Topf ist angenommen.', light: 'Lichtzeiten sind nicht vollständig eingetragen.', climate: 'Klimawerte fehlen, es gilt der Zielbereich der Phase.', lamp: 'Die Dimmung der Lampe ist nicht für jeden Tag erfasst, es gilt die volle Leistung.', gap: 'Der Abstand der Gaben ist angenommen, dafür braucht es zwei Dünge-Einträge.'};
function potBasis(run) {
  const {data, past} = run, chosen = data.layout.find(p => p.id === data.plant), day = potToday(data), last = data.events.at(-1), measured = past?.drains.filter(drain => drain.rec != null).slice(1) || [];
  const rows = [
    ['Topf', `${fmtN(data.liters)} L${data.potKnown ? '' : chosen.rect ? ' (aus den Topfmaßen geschätzt)' : ' (Zeltdurchschnitt)'} · ${chosen.rect ? 'Rechtecktopf, Substratmodell radial angenähert' : 'Rundtopf'} · ${data.plants.length} im Zelt`],
    ['Letzte Gabe', `${fmtShort(potDay(data, last.t))}, EC ${potEc(last.ec)}, Leitungswasser ${potEc(last.tap)}`],
    ['Rhythmus', data.gap === 1 ? 'jeden Tag' : `alle ${data.gap} Tage`],
    ['Lampe', `${fmtN(day.watts, 0)} W, ${fmtN(data.hours)} Stunden`],
    ['Plätze im Zelt', chosen.fixed ? 'Fester Platz für diese Pflanze' : 'Automatischer Platz für diese Pflanze'],
    ['Klima', `${fmtN(day.on.temp)} °C und ${fmtN(day.on.rh, 0)} % bei Licht, ${fmtN(day.off.temp)} °C und ${fmtN(day.off.rh, 0)} % im Dunkeln`],
    ['Umluft', data.fan ? 'Ventilator eingetragen, etwas mehr Verdunstung' : 'kein Ventilator eingetragen'],
    ['Verbrauch', data.thirst === 1 ? 'aus Lampe, Klima und Pflanzengröße' : `aus Lampe und Klima, angepasst an etwa ${potLitersText(data.pour)} je Topf und Gabe`],
    ['Gießmenge', data.poured ? `bei ${data.poured} von ${data.events.length} Gaben eingetragen${data.poured < data.events.length ? ', sonst berechnet' : ''}` : 'nicht eingetragen, wird berechnet'],
    ['Drain-Messungen', `${data.readings} in diesem Zeitraum`],
    past && ['Ablauf', data.runoffShare != null ? `${fmtN(data.runoffShare * 100, 0)} % aus eingetragenen Mengen` : past.tuned ? `etwa ${fmtN(past.share * 100, 0)} % passen am besten zu deinen Messungen` : `${fmtN(past.share * 100, 0)} % angenommen`],
  ].filter(Boolean);
  potBox('basis').innerHTML = `<dl>${rows.map(([name, text]) => `<dt>${name}</dt><dd>${text}</dd>`).join('')}</dl>
    ${measured.length ? `<p><b>So genau ist es bisher:</b> Vor den Messungen lag die Rechnung im Schnitt ${potEc(past.error)} µS daneben. Danach richtet sie sich nach deinem Wert.</p><div class="pot-compare">${measured.slice(-4).reverse().map(drain => `<div><span>${fmtShort(potDay(data, drain.t))}</span><span>gemessen <b>${potEc(drain.rec)}</b></span><span>berechnet ${potEc(drain.ec)}</span></div>`).join('')}</div>` : ''}
    ${data.assumed.length ? `<p><b>Noch angenommen:</b></p><ul>${data.assumed.map(key => `<li>${POT_ASSUMED[key]}</li>`).join('')}</ul>` : ''}
    <p class="small muted">Zwischen deinen Einträgen ist alles gerechnet, auch in Echtzeit. Am besten prüfst du es mit der Waage und dem Runoff EC.</p>`;
}

/* ---------- Warning at the tent ---------- */

const potCache = () => { try { return JSON.parse(localStorage.getItem(POT_CACHE)) || {}; } catch { return {}; } };
/* Only on this device and only the day the limit is passed. It counts for one day and as long as the entries stay the same. */
function potRemember({data, ways, key}) {
  const cache = potCache(), at = ways[0].limitAt;
  if (data.plant !== potMain(get(data.env))?.id) return;
  cache[data.env] = {key, on: ymd(), limit: at == null || data.readings < 2 ? '' : potDay(data, at)};
  try { localStorage.setItem(POT_CACHE, JSON.stringify(cache)); } catch { /* without storage it is calculated again */ }
}
/* The day the pots will be too salty if everything goes on, empty when nothing is coming up. Tents that need a flush already say so. */
function potWarnDay(env) {
  const known = potCache()[env.id];
  if (!known?.limit || known.on !== ymd() || !isPotTent(env) || !growingPlants(env.id).length || dayDiff(ymd(), known.limit) > POT_WARN_DAYS) return '';
  const data = potData(env); return !data.missing && !data.flushNow && potKey(data) === known.key ? known.limit : '';
}
function potWarnText(day) { const days = Math.max(0, dayDiff(ymd(), day)); return `Übersalzung ${days < 1 ? 'droht heute' : days === 1 ? 'droht morgen' : `in etwa ${days} Tagen`}`; }
/* The simulation stays accessible even when there is no warning. */
function potLine(env) { return isPotTent(env) && growingPlants(env.id).length ? `<div data-pot-line="${esc(env.id)}">${potLineHTML(env)}</div>` : ''; }
function potLineHTML(env) {
  const logs = recentLogs(env).filter(log => log.date <= nowLocal());
  const flagged = growingPlants(env.id).filter(plant =>
    drainState(env, logs.filter(log => log.plantIds?.includes(plant.id)))?.state === 'flush');
  const day = flagged.length ? '' : potWarnDay(env);
  const target = flagged[0] || (day ? potMain(env) : null);
  const label = flagged.length ? `${flagged.length} ${flagged.length === 1 ? 'Topf' : 'Töpfe'} prüfen` : day ? potWarnText(day) : 'Simulation';
  const detail = target ? `<small data-user-text>${esc(target.name)}${day ? ' · Prognose' : ''}</small>` : '';
  return `<button type="button" class="tent-line small ${target ? 'pot-warn' : 'pot-link'}" onclick="event.stopPropagation();${invCall('openSimulation', env.id, target?.id || '')}">${picsartIcon('simulation', '🪴')}<span><b>${label}</b>${detail}</span><span aria-hidden="true">›</span></button>`;
}

/* Quietly calculates the tents on screen once a day and after new entries, in very small slices. */
let potWatching = false;
async function potWatch() {
  if (potWatching) return; potWatching = true;
  try {
    for (const env of potTents()) {
      if (!$(`[data-pot-line="${CSS.escape(env.id)}"]`)) continue;
      const data = potData(env); if (data.missing || data.flushNow || data.readings < 2) continue;
      const key = potKey(data), known = potCache()[env.id]; if (known?.key === key && known.on === ymd()) continue;
      const wanted = () => ['today', 'garden', 'env'].includes(R.v) && !document.hidden, past = await potWork(potPast(data, potShare()), wanted, 5, 25), same = past && await potWork(potAhead(data, past, {key: 'same'}), wanted, 5, 25);
      if (!same) return;
      potRemember({data, key, ways: [same]});
      $$(`[data-pot-line="${CSS.escape(env.id)}"]`).forEach(place => { place.innerHTML = potLineHTML(env); });
    }
  } finally { potWatching = false; }
}
let potWatchTimer; const potWatchSoon = () => { clearTimeout(potWatchTimer); potWatchTimer = setTimeout(potWatch, 2500); };
