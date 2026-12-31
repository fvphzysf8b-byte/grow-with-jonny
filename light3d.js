/* Light in the tent, part 3: the page. How much light reaches each plant, with the lamps of the app and the places from pot3d-tent.js.
   Trying out another distance, dimming or lamp saves nothing. Shows percent only. Background: docs/licht-3d.md */

/* The usual distance as long as none was measured. */
const LIGHT_GAP = 45, LIGHT_LOW = 15;
/* Other lamps with the same power, to compare. drawn: size and place as entered. */
const LIGHT_ONE = {
  own: {drawn: true},
  long: {name: 'Leisten, lang', size: 'etwa 200 × 95 cm', w: 200, d: 95},
  board: {name: 'Platten, kompakt', size: 'etwa 65 × 60 cm', w: 65, d: 60},
  lens: {name: 'Strahler mit Linsen', size: 'etwa 65 × 60 cm, Licht gebündelt auf 90°', w: 65, d: 60, focus: 2},
  two: {name: 'Zwei halb so starke', size: 'je etwa 84 × 96 cm, gleicher Strom', w: 84, d: 96, two: true},
};
const LIGHT_MORE = {
  own: {drawn: true},
  board: {name: 'Platten, kompakt', size: 'je etwa 60 × 30 cm', w: 60, d: 30},
  lens: {name: 'Strahler mit Linsen', size: 'je etwa 60 × 30 cm, Licht gebündelt auf 90°', w: 60, d: 30, focus: 2},
};
let lightPage = {view: 'tent', own: {}}, lightFrameId = 0;

const lightPct = value => `${Math.round(value)} %`, lightBox = name => $(`[data-light-${name}]`);
const lightPhase = plants => { const keys = plants.map(plant => curPhase(plant).k); return ['flower', 'veg'].find(key => keys.includes(key)) || 'seedling'; };
/* Tents with plants first, empty ones are shown with example plants. */
const lightTents = () => envs().filter(env => env.kind !== 'dry' && !isDomeEnv(env)).sort((a, b) => !growingPlants(a.id).length - !growingPlants(b.id).length);

/* Everything the calculation needs from the app as plain values. */
function lightData(env) {
  const space = tentSpace(env), every = effectiveLamps(env), known = every.filter(lamp => lamp.maxWatt > 0 || lamp.measuredWatt > 0), missing = [];
  if (!space) missing.push('area');
  if (!known.length) missing.push('lamps');
  if (missing.length) return {missing};
  const {width: W, depth: D, height: H} = space, plants = growingPlants(env.id), plan = env.tentPlan || {}, area = tentPots(env, W, D);
  if (!plants.length) return {missing: ['plants']};
  const lampDistance = tentLampDistance(env), phase = lightPhase(plants), layout = tentPlantLayout(env, space, plants);
  const canopyTop = Math.max(...layout.map(p => p.H + p.plantH)), most = Math.max(1, H - 14 - canopyTop);
  const preferredGap = tentLayoutLampGap(layout) ?? lampDistance.value ?? LIGHT_GAP;
  const minGap = Math.min(LIGHT_LOW, most, Math.max(1, preferredGap));
  return {id: env.id, name: env.name, tone: envTone(env), W, D, H, phase, count: plants.length, preferredGap, domes: tentDomes(env,space), layout, canopyTop, most, minGap, area, lampDistance, individual: layout.some(pot => pot.lampReading), door: tentDoor(env, W), plan, every: known, all: every,
    gap: LightModel.clamp(preferredGap, minGap, most), spread: area.w < W - 5 || area.d < D - 5};
}

/* The lamps in use: as in the app, or the ones that are being tried out. When all are off, all are shown. */
function lightUsed(data) {
  const {use} = lightOwn(data), on = data.every.filter(lamp => lamp.enabled);
  return use === 'all' ? data.every : data.every[use] ? [data.every[use]] : on.length ? on : data.every;
}
const lightOwn = data => lightPage.own[data.id] ||= {};
const lightForms = data => lightUsed(data).length > 1 ? LIGHT_MORE : LIGHT_ONE;
const lightForm = data => { const {form} = lightOwn(data); return lightForms(data)[form] ? form : 'own'; };
const lightGap = data => LightModel.clamp(lightOwn(data).gap ?? data.gap, data.minGap, data.most);
/* Without an entered dimming the full power counts, as in the rest of the app. */
const lightPercent = (data, lamp) => lamp.dimmable ? lightOwn(data).dim ?? lamp.percent ?? 100 : 100;
function lightWatt(data, lamp) {
  const max = lamp.maxWatt || lamp.measuredWatt;
  return {max, watt: lamp.measuredWatt != null && !(lamp.dimmable && lightOwn(data).dim != null) ? lamp.measuredWatt : max * lightPercent(data, lamp) / 100};
}

/* The tent with its lamps for the calculation and the picture. */
function lightTent(data, form = lightForm(data), gap = lightGap(data)) {
  const {W, D, H, area} = data, shape = lightForms(data)[form], top = data.canopyTop, used = lightUsed(data), places = tentHang({tentPlan: data.plan}, used, data.all, W, D);
  const body = {w: Math.min(shape.w, W), d: Math.min(shape.d, D), focus: shape.focus || 1};
  let lamps = used.map((lamp, i) => ({...lightWatt(data, lamp), ...places[i], ...(!shape.drawn && body)}));
  if (shape.two) lamps = [-1, 1].map(side => ({...lamps[0], max: lamps[0].max / 2, watt: lamps[0].watt / 2, x: side * W / 4, w: Math.min(shape.w, W / 2), z: 0}));
  else if (!shape.drawn) lamps = lamps.map(lamp => ({...lamp, ...tentLampFit(lamp, W, D)}));
  return {id: data.id, tone: data.tone, door: data.door, W, D, H, wall: data.plan.reflectance == null ? undefined : data.plan.reflectance / 100, phase: data.phase, area,
    pots: data.layout, domes:data.domes, foliage: lightOwn(data).foliage || 'normal', canopy: {bottom: Math.min(...data.layout.map(p => p.H)), top}, lamps: lamps.map(lamp => ({...lamp, on: true, y: top + gap}))};
}

/* ---------- Page ---------- */

/* A geometry-only view is available even before there are measurements or plants. */
function tentPreviewModel(env, showSetup = false) {
  if (isDomeEnv(env)) {
    const placed = env.simPlacement || {};
    const dimension = (key,fallback) => Number.isFinite(placed[key]) && placed[key]>0 ? placed[key] : fallback;
    const w=dimension('w',40), d=dimension('d',25), h=dimension('h',20), plants=domeModelPlants(env);
    return {preview:true,domeOnly:true,W:w,D:d,H:h,pots:[],lamps:[],drying:0,area:{x:0,z:0,w,d},canopy:{top:0,bottom:0},domes:[{x:0,z:0,y:0,w,d,h,plants}]};
  }
  const space = tentSpace(env);
  if (!space) return null;
  const {width: W, depth: D, height: H} = space, pots = tentPlantLayout(env, space), area = tentPots(env, W, D);
  const top = pots.length ? Math.max(...pots.map(p => p.H + p.plantH)) : 0;
  const stamp = nowLocal(), list = effectiveLamps(env, stamp), positions = tentHang(env, list, list, W, D);
  const y = pots.length ? Math.min(H - 14, top + (tentLayoutLampGap(pots) ?? tentLampDistance(env, stamp).value ?? 45)) : H - 16;
  const dry = env.kind === 'dry';
  const light = showSetup && !dry ? (pots.length ? lightAt(env, stamp) : 'off') : null;
  const lamps = positions.map((lamp, i) => {
    const source = list[i], max = source.maxWatt || source.measuredWatt || 0;
    const watt = source.measuredWatt ?? max * (source.dimmable ? source.percent ?? 100 : 100) / 100;
    return {...lamp, y, max, watt, on: light === 'on' && !!source.enabled && watt > 0};
  });
  return {preview: true, light, W, D, H, area, pots, domes:tentDomes(env,space), tone: envTone(env),
    door: tentDoor(env, W), canopy: {top, bottom: 0}, lamps,
    drying: dry ? plantsIn(env.id).filter(plant => curPhase(plant).k === 'drying').length : 0};
}

function openTentView(id) {
  go({v: 'tent3d', id, scroll: window.scrollY});
}

function vTent3d() {
  const env = get(R.id), size = tentSpace(env);
  const subtitle = size ? `${size.width} × ${size.depth} × ${size.height} cm` : isDomeEnv(env) ? domeCounts(env) : env.kind === 'dry' ? 'Trockenzelt' : 'Growzelt';
  const dome = tentDomeButton(env);
  const simulation = env.kind === 'dry' || isDomeEnv(env) ? '' :
    '<div class="tent-view-links"><button class="btn" onclick="' + invCall('openSimulation', env.id) + '">Zur Simulation</button></div>';
  return makeHeader(env.name, subtitle, '', '', true) +
    '<div class="wrap tent-view">' + tentOverview(env, true) + (dome ? '<div class="tent-view-links">' + dome + '</div>' : '') + simulation + '</div>';
}

function tentOverview(env, full = false) {
  const tent = tentPreviewModel(env, full);
  if (!tent) return `<div class="card pot-empty"><p>Für die 3D-Ansicht fehlen die Zeltmaße.</p><button class="btn" onclick="editEnv(${invCall('get', env.id)})">Zelt bearbeiten</button></div>`;
  const count = tent.pots.length + tent.drying + (tent.domes || []).reduce((total,dome)=>total+dome.plants.length,0);
  R.after = () => {
    const stage = $('[data-tent-overview]'), status = $('[role=status]', stage);
    PotScene.load().then(() => {
      if (!stage.isConnected) return;
      if (!LightScene.mount(stage, env.id)) throw new Error('WebGL');
      LightScene.build(tent); LightScene.show(tent, 'tent'); LightScene.say(`${env.name} · ${count} ${count === 1 ? 'Pflanze' : 'Pflanzen'}`); status.hidden = true;
      const resize = new ResizeObserver(() => stage.isConnected ? LightScene.resize(stage) : resize.disconnect());
      resize.observe(stage);
      let settled = false;
      const redraw = () => { settled = false; };
      stage.addEventListener('click', redraw);
      stage.addEventListener('pointerup', redraw);
      const draw = now => {
        if (!stage.isConnected) return;
        requestAnimationFrame(draw);
        const view = LightScene.view;
        if (document.body.classList.contains('modal') || !view || (full && settled && !view.busy) || !view.due(now)) return;
        LightScene.draw(now);
        settled = !view.busy;
      };
      requestAnimationFrame(draw);
    }).catch(() => { if (stage.isConnected) status.textContent = 'Die 3D-Ansicht konnte nicht geladen werden.'; });
  };
  return '<div class="pot-stage light-stage' + (full ? ' tent-view-stage' : '') + (tent.domeOnly ? ' dome-view-stage' : '') + '" data-tent-overview><p class="pot-wait" role="status">Zelt wird aufgebaut …</p></div>';
}

const LIGHT_MISSING = {area: 'Die Zeltgröße fehlt, zum Beispiel 120x240x200.', lamps: 'Es fehlt noch eine Lampe mit Watt.'};
function vLight() {
  const tents = lightTents(), env = tents.find(item => item.id === R.id) || tents[0];
  if (!env) return '<div class="card pot-empty"><b>Noch kein Zelt zum Simulieren</b><p>Leg im Garten ein Growzelt mit Größe und Lampe an.</p></div>';
  const data = lightData(env), choose = `<div class="pot-choose">${tentPlantsButton(env)}</div>${tentOccupancy(env)}`;
  if (!growingPlants(env.id).length) return choose + tentOverview(env);
  if (data.missing) return `${choose}<div class="card pot-empty"><b>Für das Licht fehlt noch etwas</b>${data.missing.map(key => `<p>${LIGHT_MISSING[key]}</p>`).join('')}<button class="btn block" onclick="editEnv(get('${env.id}'))">Zelt bearbeiten</button></div>${tentSpace(env) ? tentOverview(env) : ''}`;
  R.after = () => mountLight(data);
  return choose + lightHTML(data);
}
const lightLink = (url, text) => `<a href="${url}" target="_blank" rel="noopener">${text}</a>`;
const lightHTML = data => `<div class="sim-workspace"><div class="sim-results">  <div class="card light-say" data-light-say aria-live="polite"></div>
  <div data-light-baseline></div></div>${simScene("light", `<div class="pot-stage light-stage" data-light-stage><div data-light-tags></div><div class="light-gap" data-light-line hidden><b></b></div>
    <div class="pot-views" role="group" aria-label="Ansicht">${[['tent', 'Zelt'], ['top', 'Von oben'], ['cut', 'Querschnitt']].map(([key, name]) => `<button data-light-view="${key}">${name}</button>`).join('')}</div>
    <p class="pot-wait" data-light-wait role="status">Dein Zelt wird aufgebaut …</p></div>
  <div class="light-key" aria-hidden="true"><i></i><div><span style="left:12%">zu wenig</span><span style="left:32%">knapp</span><span style="left:55%">passt</span><span style="left:86%">viel</span></div></div>
`)}</div>
  <div class="card light-controls">
    <label><span>Lampe über den Pflanzen</span><output data-light-gap-out></output><input type="range" step="any" min="${data.minGap}" max="${data.most}" data-light-gap></label><div class="light-mark"><span data-light-mark>am günstigsten</span></div>
    ${data.lampDistance.value || data.individual ? '' : `<p class="small muted">${data.gap} cm sind nur ein Beispiel. Miss einmal nach und trage den Abstand unten ein.</p>`}
    ${data.every.length > 1 ? `<b class="light-label">Lampen im Einsatz</b><div class="chips" role="group" aria-label="Lampen im Einsatz">${[['all', data.every.length === 2 ? 'Beide' : 'Alle'], ...data.every.map((lamp, i) => [i, `Nur ${fmtN(lamp.maxWatt || lamp.measuredWatt, 0)} W`])].map(([key, name]) => `<button class="chip" data-light-use="${key}">${name}</button>`).join('')}</div>` : ''}
    <label data-light-dimmer><span data-light-dim-name></span><output data-light-dim-out></output><input type="range" step="5" min="20" max="100" data-light-dim></label>
    <label><span>Blattdichte für den Querschnitt</span>
      <select data-light-foliage><option value="open">Locker</option><option value="normal">Mittel</option><option value="dense">Dicht</option></select>
    </label>
    <button class="btn block" data-light-reset>Zurück zu den Werten der App</button>
    <button class="btn block" data-light-plan>Lampen und Zelt einrichten</button></div>
  <div class="card light-high"><b>Was die Höhe ausmacht</b><p class="small muted">Prozent an den Pflanzen, je nach Abstand der Lampe.</p><svg data-light-chart role="img"></svg>
    <div class="light-facts"><div><b data-light-share></b>des Lampenlichts kommen oben bei den Pflanzen an, der Rest geht in die Wände</div><div><b data-light-deep></b>davon bleiben 40 cm tiefer übrig, auch ganz ohne Blätter dazwischen</div><div><b data-light-canopy-reach></b>des Lichts an der Spitze kommt auf halber Kronenhöhe an (geschätzt, mit Abschattung)</div></div></div>
  <details class="card pot-basis" data-light-more><summary><span class="grow1">Andere Lampen vergleichen</span></summary><p>Gleiche Leistung, gleiche Höhe. Der Balken reicht von der dunkelsten bis zur hellsten Pflanze. Tippe eine an, um sie im Zelt zu sehen.</p><div class="light-forms" role="group" aria-label="Bauart der Lampe" data-light-forms></div></details>
  <details class="card pot-basis"><summary><span class="grow1">Was Messungen und Studien zeigen</span></summary><ul>
    <li><b>Bauart.</b> Je größer die leuchtende Fläche, desto gleichmäßiger das Licht. Von 38 auf 61 cm Abstand verlor eine schmale Lampe in der Mitte 37 % (${lightLink('https://cdn.shopify.com/s/files/1/1538/8585/files/350R_PPFD_Report.pdf', 'Messung')}). Eine große Leistenlampe verlor von 30 auf 46 cm nur 18 % (${lightLink('https://cdn.shopify.com/s/files/1/1538/8585/files/HLG_Tomahawk_720W_PPFD_L0123127_01-30-202301.pdf', 'Messung')}).</li>
    <li><b>Höhe.</b> Mehr Abstand nimmt der Mitte Licht und gibt es den Rändern. Bei derselben Leistenlampe stieg es in der äußersten Ecke des Messfelds um 63 %.</li>
    <li><b>Wände.</b> Sie holen einen Teil zurück. Eine Simulationsstudie kam mit reflektierenden Wänden auf bis zu 20 % mehr Licht (${lightLink('https://www.mdpi.com/2076-3417/15/21/11768', 'Studie')}).</li>
    <li><b>Dimmen.</b> LEDs mit halbem Strom machen aus jedem Watt nur etwa 4 % mehr Licht (${lightLink('https://academic.oup.com/hr/article/doi/10.1038/s41438-020-0283-7/6445391', 'Studie')}). Halb gedimmt heißt also fast genau halb so hell.</li>
    <li><b>Ertrag.</b> Mit zwei Dritteln mehr Licht wog die trockene Blüte je Pflanze 62 % mehr (${lightLink('https://pmc.ncbi.nlm.nih.gov/articles/PMC9551646/', 'Studie')}). Das ist keine Vorhersage für dein Zelt.</li>
    <li><b>Tiefe.</b> Je dichter die Pflanzen standen, desto weniger Licht kam unten an. Die untersten Blüten hatten bis zu 90 % weniger Wirkstoffe als die obersten (${lightLink('https://pmc.ncbi.nlm.nih.gov/articles/PMC9559401', 'Studie')}).</li></ul></details>
  <details class="card pot-basis"><summary><span class="grow1">Womit gerechnet wird</span></summary><dl data-light-basis></dl>
    <p>100 % ist ein gutes Ziel für diese Phase. Unter 70 % gilt als knapp, unter 45 % als zu wenig, ab 130 % als viel. Diese Grenzen sind angenommen, in Studien vertrugen Blüten auch deutlich mehr.</p>
    <p>An vier vermessenen LED-Lampen lag die Rechnung 2 bis 9 % daneben. Im Zelt schätze ich die Unsicherheit auf etwa 20 %, ohne eingetragene Lampenmaße mehr. Verlässlicher ist der Vergleich zwischen den Pflanzen.</p>
    <p class="small muted">Unter „Töpfe und Pflanzen“ kannst du die festen Plätze und Pflanzenhöhen eintragen.</p></details>`;

function mountLight(data) {
  const page = lightPage, stage = lightBox('stage'), own = lightOwn(data);
  let waiting = 0; const soon = () => { cancelAnimationFrame(waiting); waiting = requestAnimationFrame(lightUpdate); };
  page.data = data; page.built = '';
  $$('[data-light-view]').forEach(button => button.onclick = () => { page.view = button.dataset.lightView; LightScene.front(); lightUpdate(); });
  $$('[data-light-use]').forEach(button => button.onclick = () => { const key = button.dataset.lightUse; own.use = key === 'all' ? key : Number(key); lightUpdate(); });
  lightBox('gap').oninput = event => { own.gap = Number(event.target.value); soon(); };
  lightBox('dim').oninput = event => { own.dim = Number(event.target.value); soon(); };
  lightBox('foliage').onchange = event => { own.foliage = event.target.value === 'normal' ? undefined : event.target.value; lightUpdate(); };
  lightBox('reset').onclick = () => { page.own[data.id] = {}; mountLight(data); };
  lightBox('plan').onclick = () => editTentPlan(data.id);
  lightBox('more').ontoggle = lightCompare;
  page.ready = false; lightUpdate();
  PotScene.load().then(() => {
    if (!stage.isConnected) return;
    if (!LightScene.mount(stage, data.id)) throw new Error('kein WebGL');
    page.ready = true; page.built = ''; lightBox('wait').hidden = true; lightUpdate();
    new ResizeObserver((_, observer) => { if (stage.isConnected) { LightScene.resize(stage); soon(); } else observer.disconnect(); }).observe(stage);
    cancelAnimationFrame(lightFrameId); lightFrameId = requestAnimationFrame(lightLoop);
  }).catch(() => { if (stage.isConnected) lightBox('wait').textContent = 'Die 3D-Ansicht geht auf diesem Gerät nicht. Die berechneten Werte stehen in der Ergebnisübersicht.'; });
}
function lightLoop(now) {
  const stage = lightBox('stage');
  if (!stage) { LightScene.view?.leave(); return; }
  if (!lightPage.ready) return;
  lightFrameId = requestAnimationFrame(lightLoop);
  if (stage.closest('[inert]') || document.body.classList.contains('modal') || !LightScene.ready || !LightScene.view.due(now)) return;
  LightScene.draw(now); lightFollow();
}

/* ---------- Values and advice ---------- */

function lightUpdate() {
  const page = lightPage, {data} = page; if (!lightBox('stage') || !data) return;
  const own = lightOwn(data), used = lightUsed(data), gap = lightGap(data), tent = page.tent = lightTent(data), result = page.result = LightModel.pots(tent), best = page.best = LightModel.best(tent, Math.min(30, data.most), data.most);
  const dimmer = used.find(lamp => lamp.dimmable), dim = dimmer && lightPercent(data, dimmer), press = (selector, test) => $$(selector).forEach(button => { const on = test(button); button.setAttribute('aria-pressed', on); button.classList.toggle('on', on && button.classList.contains('chip')); });
  press('[data-light-view]', button => button.dataset.lightView === page.view);
  press('[data-light-use]', button => button.dataset.lightUse === 'all' ? used.length === data.every.length : used.length === 1 && data.every.length > 1 && data.every[button.dataset.lightUse] === used[0]);
  lightBox('foliage').value = tent.foliage;
  lightBox('gap').value = gap; lightBox('gap-out').textContent = `${Math.round(gap)} cm`;
  lightBox('dimmer').hidden = !dimmer; if (dimmer) { lightBox('dim').value = dim; lightBox('dim-out').textContent = lightPct(dim); lightBox('dim-name').textContent = data.every.length > 1 ? `Dimmung ${dimmer.name}` : 'Dimmung'; }
  const part = (best.gap - data.minGap) / Math.max(1, data.most - data.minGap), mark = lightBox('mark'); mark.style.left = `${part * 100}%`; mark.style.transform = `translateX(-${part * 100}%)`; mark.dataset.side = part > .5 ? 'right' : 'left';
  lightBox('reset').hidden = !Object.values(own).some(value => value != null);
  const trial = Object.entries(own).some(([key, value]) => key !== 'foliage' && value != null);
  let saved = result;
  if (trial) {
    // Reuse the same model with the saved settings and immediately restore the test.
    page.own[data.id] = {};
    try { saved = LightModel.pots(lightTent(data)); }
    finally { page.own[data.id] = own; }
  }
  const format = values => lightPct(values.min) + ' bis ' + lightPct(values.max) + ' des Lichtziels';
  const baseline = lightBox('baseline'), comparison = simComparison(format(saved), trial ? format(result) : '');
  if (baseline.innerHTML !== comparison) baseline.innerHTML = comparison;
  lightSay(data, tent, result, best, used, dimmer); lightBasis(data, used); lightCompare(); lightChart(data, gap, result);
  if (!page.ready) return;
  const key = JSON.stringify([data.id, tent.domes, tent.lamps.map(({x, z, w, d}) => [x, z, w, d])]); if (key !== page.built) { page.built = key; LightScene.build(tent); }
  LightScene.show(tent, page.view); lightTags(); LightScene.say(`${data.name}: ${$('.light-say h2').textContent}. ${$('.light-say p').textContent}`);
}

/* „hinten links“ and so on, seen from the entrance. */
function lightWhere(tent, values, value) {
  const {x: mid, z: deep, w: W, d: D} = tent.area, same = tent.pots.filter((_, i) => Math.abs(values[i] - value) < 1).map(pot => ({x: pot.x - mid, z: pot.z - deep})), pot = same[0];
  const sides = same.some(item => item.x < -W * .12) && same.some(item => item.x > W * .12), ends = same.some(item => item.z < -D * .12) && same.some(item => item.z > D * .12);
  if (sides && ends) return 'in den Ecken'; if (ends) return Math.abs(pot.x) <= W * .12 ? 'in der Mitte' : pot.x < 0 ? 'links' : 'rechts';
  if (sides) return `${pot.z > D * .12 ? 'vorne ' : pot.z < -D * .12 ? 'hinten ' : ''}links und rechts`;
  const side = pot.x < -W * .12 ? 'links' : pot.x > W * .12 ? 'rechts' : '', depth = pot.z > D * .12 ? 'vorne' : pot.z < -D * .12 ? 'hinten' : '';
  return side ? [depth, side].filter(Boolean).join(' ') : `${depth ? `${depth} ` : ''}in der Mitte`;
}

function lightSay(data, tent, result, best, used, dimmer) {
  const {level} = LightModel, levels = result.values.map(level), many = test => levels.filter(test).length, low = many(item => item === 0), short = many(item => item === 1), high = many(item => item >= 3), burn = many(item => item === 4);
  const plants = n => data.count === 1 ? 'Die Pflanze bekommt' : n === 1 ? 'Eine Pflanze bekommt' : n === data.count ? `Alle ${n} Pflanzen bekommen` : `${n} von ${data.count} Pflanzen bekommen`;
  const own = lightOwn(data), gap = lightGap(data), tips = [], add = (text, label, run) => tips.push({text, label, run}), pct = lightPct;
  const title = burn ? `${plants(burn)} sehr viel Licht` : low ? `${plants(low)} zu wenig Licht` : short ? `${plants(short)} eher knapp Licht` : high ? `${plants(high)} viel Licht` : data.count === 1 ? 'Die Pflanze bekommt genug Licht' : 'Alle Pflanzen bekommen genug Licht';
  const text = data.count === 1 || pct(result.min) === pct(result.max) ? `Oben an den Pflanzen sind es ${pct(result.mean)}.` : `Am hellsten ist es ${lightWhere(tent, result.values, result.max)} mit ${pct(result.max)}, am dunkelsten ${lightWhere(tent, result.values, result.min)} mit ${pct(result.min)}.`;
  if (burn) add('Ab 170 % rate ich vorsichtshalber zu mehr Abstand oder weniger Leistung. In einer Studie vertrugen Blüten auch mehr, dann müssen Wasser und Dünger aber mithalten.');
  /* Only when it is worth hanging the lamp somewhere else. */
  if (Math.abs(best.gap - gap) >= 5 && (best.min - result.min >= 5 || result.max > LightModel.LEVELS[2] && result.max - best.max >= 10)) {
    const dark = `Die dunkelste Pflanze bekäme ${pct(best.min)} statt ${pct(result.min)}`, bright = `${pct(best.max)} statt ${pct(result.max)}`;
    add(best.gap < gap ? `Etwa ${best.gap} cm wären hier günstiger. ${dark}.` : `Bei etwa ${best.gap} cm verteilt sich das Licht gleichmäßiger. ${pct(best.min) === pct(result.min) ? `Die hellste Pflanze bekäme ${bright}, die dunkelste bliebe bei ${pct(result.min)}.` : `${dark}, die hellste ${bright}.`}`, `${best.gap} cm ausprobieren`, () => { own.gap = best.gap; });
  }
  if (dimmer && lightPercent(data, dimmer) < 100 && result.mean < 85) {
    const full = LightModel.pots({...tent, lamps: tent.lamps.map((lamp, i) => used[i] && !used[i].dimmable ? lamp : {...lamp, watt: lamp.max})});
    if (full.max < LightModel.LEVELS[3]) add(`Die Lampe ist gedimmt. Mit 100 % stiege der Durchschnitt von ${pct(result.mean)} auf ${pct(full.mean)}. Dann trinken die Pflanzen auch mehr.`, '100 % ausprobieren', () => { own.dim = 100; });
  }
  if (result.even < .75 && data.count > 1) add('Tausche ab und zu die dunkelsten mit den hellsten Plätzen, solange kein Netz gespannt ist.');
  const examples = [!data.lampDistance.value && !data.individual && own.gap == null && 'der Abstand der Lampe', !lightSized(data, used) && (used.length > 1 ? 'die Maße der Lampen' : 'die Maße der Lampe')].filter(Boolean), box = lightBox('say');
  const readings = tent.pots.flatMap((pot, index) => pot.lampReading ?
    ['<li><b>' + esc(pot.name) + '</b> · ' + fmtN(pot.lampReading.lampGap,1) + ' cm gemessen · ' + pct(result.values[index]) + ' des Lichtziels (berechnet)</li>'] : []);
  const details = readings.length ? '<details><summary>Einzelmessungen und Licht je Pflanze</summary><ul>' + readings.join('') + '</ul></details>' : '';
  const html = `<h2>${title}</h2><p>${text}</p>${details}${tips.length ? `<ul>${tips.map((tip, i) => `<li><span>${esc(tip.text)}</span>${tip.run ? `<button class="btn" data-light-tip="${i}">${tip.label}</button>` : ''}</li>`).join('')}</ul>` : ''}${examples.length ? `<p class="small muted">Noch angenommen: ${examples.join(', ').replace(/, ([^,]*)$/, ' und $1')}.</p>` : ''}`;
  if (box.innerHTML !== html) box.innerHTML = html;
  $$('[data-light-tip]', box).forEach(button => button.onclick = () => { tips[button.dataset.lightTip].run(); lightUpdate(); });
}

const lightSize = (data, shape, used) => shape.drawn ? tentHang({tentPlan: data.plan}, used, data.all, data.W, data.D).map(place => `${Math.round(place.w)} × ${Math.round(place.d)} cm`).join(' und ') : shape.size;
const lightSized = (data, used) => used.every(({id}) => data.plan.lamps?.[id]?.w && data.plan.lamps[id].d);
const lightName = (data, shape) => shape.name || (lightSized(data, lightUsed(data)) ? 'Deine Lampe, wie eingetragen' : 'Deine Lampe, Größe angenommen');
function lightBasis(data, used) {
  const own = lightOwn(data), off = !data.every.some(lamp => lamp.enabled), skipped = data.all.length - data.every.length, shape = lightForms(data)[lightForm(data)];
  const rows = [
    ['Zelt', `${data.W} × ${data.D} × ${data.H} cm`], ['Pflanzen', `${data.count} · ${Math.round(Math.min(...data.layout.map(p => p.plantH)))} bis ${Math.round(Math.max(...data.layout.map(p => p.plantH)))} cm ab Substrat`],
    ['Ihr Platz', `${data.layout.filter(p => p.fixed).length} feste Plätze, übrige Töpfe automatisch verteilt`],
    ['Lampen', used.map(lamp => `${lamp.name}: ${fmtN(lightWatt(data, lamp).watt, 0)} W`).join(', ') + (own.use != null || own.dim != null ? ' (ausprobiert)' : off ? ' (zurzeit aus)' : used.some(lamp => lamp.dimmable && lamp.percent == null && lamp.measuredWatt == null) ? ' (Dimmung nicht erfasst, volle Leistung)' : '') + (skipped ? `. ${skipped} ohne Watt nicht mitgerechnet` : '')],
    ['Leuchtfläche', `${lightName(data, shape)}, ${lightSize(data, shape, used)}`], ['Abstrahlung', !shape.drawn ? shape.focus ? 'mit Linsen, gebündelt' : 'offene LEDs, breit' : used.map(lamp => data.plan.lamps?.[lamp.id]?.focus ? 'mit Linsen, gebündelt' : 'offene LEDs, breit').filter((text, i, all) => all.indexOf(text) === i).join(' und ')],
    ['Ausbeute', used.every(lamp => data.plan.lamps?.[lamp.id]?.yield) ? 'nach Datenblatt, eingetragen' : 'üblicher Wert für LEDs (angenommen)'], ['Abstand', `${Math.round(lightGap(data))} cm (${own.gap != null ? 'ausprobiert' : (data.individual || data.lampDistance.reading) && Math.abs(data.gap-data.preferredGap) > .01 ? 'Modellgrenze · Messwert '+fmtN(data.preferredGap,1)+' cm' : data.individual ? 'aus Einzelmessungen' : data.lampDistance.reading ? 'im Tagebuch gemessen' : data.lampDistance.value ? 'voreingestellt' : 'Beispiel'})`], ['Wände', data.plan.reflectance == null ? '75 % Reflexion (angenommen)' : `${fmtN(data.plan.reflectance)} % Reflexion (eingetragen)`]];
  lightBox('basis').innerHTML = rows.map(([name, text]) => `<dt>${name}</dt><dd>${esc(text)}</dd>`).join('');
}

/* Same power, same height, other lamp: from the darkest to the brightest plant. Calculated only when it is open. */
function lightCompare() {
  const {data} = lightPage, box = lightBox('forms'); if (!data || !box || !lightBox('more').open) return;
  const used = lightUsed(data), chosen = lightForm(data), cut = value => Math.min(100, value / 2), had = document.activeElement?.dataset?.lightForm;
  box.innerHTML = Object.entries(lightForms(data)).map(([key, shape]) => { const r = LightModel.pots(lightTent(data, key)); return `<button data-light-form="${key}" aria-pressed="${key === chosen}"><b>${lightName(data, shape)}</b><small>${lightSize(data, shape, used)}</small><span class="light-range"><i style="left:${cut(r.min)}%;width:${Math.max(1.5, cut(r.max) - cut(r.min))}%"></i><u style="left:${cut(r.mean)}%"></u></span><span>${lightPct(r.min)} bis ${lightPct(r.max)}, Schnitt ${lightPct(r.mean)}</span></button>`; }).join('');
  $$('[data-light-form]', box).forEach(button => button.onclick = () => { lightOwn(data).form = button.dataset.lightForm === 'own' ? null : button.dataset.lightForm; lightUpdate(); });
  if (had) $(`[data-light-form="${had}"]`)?.focus({preventScroll: true});
}

/* What the height does: brightest, mean and darkest plant from the lowest to the highest possible place. */
function lightChart(data, gap, result) {
  const svg = lightBox('chart'), w = svg.clientWidth || 320, h = 220, right = 82, left = 36, low = 24, {most,minGap} = data, steps = [], M = LightModel;
  for (let at = minGap; at < most; at += Math.max(3, Math.round((most - minGap) / 12))) steps.push({at, ...M.pots(lightTent(data, undefined, at))});
  steps.push({at: most, ...M.pots(lightTent(data, undefined, most))});
  const high = Math.max(140, Math.ceil(Math.max(...steps.map(step => step.max)) / 20) * 20), x = at => left + (at - minGap) / Math.max(1, most - minGap) * (w - left - right), y = value => 10 + (1 - value / high) * (h - 10 - low), end = steps.at(-1);
  const path = key => steps.map((step, i) => `${i ? 'L' : 'M'}${x(step.at).toFixed(1)} ${y(step[key]).toFixed(1)}`).join(''), lines = [['max', 'hellste'], ['mean', 'Schnitt'], ['min', 'dunkelste']].map(([key, text]) => ({key, text, at: y(end[key])}));
  for (let i = 1; i < 3; i++) lines[i].at = Math.max(lines[i].at, lines[i - 1].at + 15);
  const over = lines[2].at - (h - low); if (over > 0) for (const line of lines) line.at -= over;
  const marks = most > 60 ? [minGap, Math.round((minGap + most) / 20) * 10, most] : [...new Set([minGap, most])];
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.setAttribute('height', h); svg.setAttribute('aria-label', `Bei ${minGap} cm ${lightPct(steps[0].min)} bis ${lightPct(steps[0].max)}, bei ${most} cm ${lightPct(end.min)} bis ${lightPct(end.max)}`);
  svg.innerHTML = `<rect class="ok" x="${left}" width="${w - left - right}" y="${y(130)}" height="${y(70) - y(130)}"/><text x="${left + 6}" y="${y(130) + 15}">passt</text>${[0, 70, 130].map(v => `<text x="${left - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('')}<line class="base" x1="${left}" x2="${w - right}" y1="${y(0)}" y2="${y(0)}"/>
    ${marks.map(v => `<text x="${x(v)}" y="${h - 4}" text-anchor="middle">${v} cm</text>`).join('')}<line class="now" x1="${x(gap)}" x2="${x(gap)}" y1="10" y2="${y(0)}"/>${lines.map(({key, text, at}) => `<path class="${key}" d="${path(key)}"/><circle class="${key}" cx="${x(gap)}" cy="${y(result[key])}" r="4.5"/><text class="${key}" x="${w - right + 7}" y="${at + 4}">${text}</text>`).join('')}`;
  const canopy = M.canopyReach(lightPage.tent);
  lightBox('canopy-reach').textContent = canopy == null ? '–' : lightPct(canopy * 100);
  const {share, deep} = M.reach(lightPage.tent); lightBox('share').textContent = lightPct(share * 100); lightBox('deep').textContent = lightPct(deep * 100);
}

/* ---------- Labels in the picture ---------- */

/* From above all plants, in the cut the front row that is cut, in the tent the darkest and the brightest. */
function lightTags() {
  const {tent, result, view} = lightPage, row = LightScene.row, end = [result.values.indexOf(result.min), result.values.indexOf(result.max)];
  const show = result.values.map((value, i) => ({value, pot: tent.pots[i], i})).filter(({pot, i}) => view === 'top' || (view === 'cut' ? Math.abs(pot.z - row) < 1 : end.includes(i)));
  const box = lightBox('tags'); box.innerHTML = show.map(({value}) => `<span class="${LightModel.level(value) ? '' : 'low'}">${lightPct(value)}</span>`).join('') + (view === 'cut' ? '' : '<span class="door">Eingang</span>');
  lightPage.tags = [...show.map(({pot}, i) => ({pot, node: box.children[i]})), ...(view === 'cut' ? [] : [{node: box.lastElementChild}])];
}
function lightFollow() {
  const {tent, tags, view, data} = lightPage, top = view === 'top', {spot} = LightScene;
  for (const {pot, node} of tags || []) { const [x, y, seen] = pot ? spot(pot.x, pot.H + pot.plantH + (top ? 0 : 6), pot.z) : spot(tent.door.x, top ? tent.canopy.top : 0, tent.D / 2 + (top ? 9 : 4)); node.hidden = !seen; node.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`; }
  const line = lightBox('line'), right = tent.area.x + tent.area.w / 2 - (data.spread ? 0 : tent.area.w * .5 / Math.max(1, new Set(tent.pots.map(pot => Math.round(pot.x))).size) * 2); const shown = !top && !LightScene.view.walking && LightScene.view.tilt < .6; line.hidden = !shown;
  if (shown) { const [x, a] = spot(right, tent.lamps[0].y, 0), [, b] = spot(right, tent.canopy.top, 0); Object.assign(line.style, {left: `${x}px`, top: `${a}px`, height: `${Math.max(0, b - a)}px`}); line.firstElementChild.textContent = `${Math.round(lightGap(data))} cm`; }
}
