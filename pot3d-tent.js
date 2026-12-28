/* The tent of all simulations: where the lamps hang, where the pots stand and where the tent opens. Entered once per tent in a plan seen from above.
   Units: cm. Origin: middle of the tent floor, x to the right, z to the front. The entrance is always in front, so the picture shows the tent as seen when opening it.
   Saved in env.tentPlan = {door: {x, w}, pots: {x, z, w, d}, lamps: {[lampId]: {x, z, w, d, focus, yield}}, gap, tall}. The light is calculated from it, the forecast of the pots is not.
   Of a lamp only what was entered is saved: place, size of the lit area, focus 2 for lenses, yield in µmol/J from the data sheet. Power and dimming belong to the lamps of the app.
   gap: from the lamp to the plants, tall: height of the plants above the pot. Both are missing until they are measured. */

/* Smallest sides of a lamp, the entrance and the area with the pots. */
const TENT_LEAST = {lamp: 10, door: 20, pots: 40};

/* Size of the tent in cm, the longer side is the width. Empty without an entered size. */
function tentSpace(env) {
  const sizes = (env.size || '').match(/\d+([.,]\d+)?/g)?.map(num) || [], [a, b, height] = sizes.map(side => sizes.slice(0, 2).every(part => part < 10) ? side * 100 : side);
  return tentArea(env) ? {width: Math.max(a, b), depth: Math.min(a, b), height: height >= 100 ? height : 200} : null;
}
/* Even places for the pots in their area, the first row is in front. Which plant stands where is unknown. */
function tentPotPlaces(count, {x, z, w, d}) {
  const columns = Math.min(count, Math.max(1, Math.round(Math.sqrt(count * w / d)))), rows = Math.ceil(count / columns);
  return Array.from({length: count}, (_, i) => { const row = Math.floor(i / columns), inRow = Math.min(columns, count - row * columns); return {x: x + (i % columns + .5 - inRow / 2) * w / columns, z: z + d / 2 - (row + .5) * d / rows}; });
}

/* The usual places as long as nothing is entered: one lamp in the middle, several next to each other. */
function tentLampPlaces(count, W, D) {
  if (count < 2) return [{x: 0, z: 0, w: Math.min(W * .84, D * .95), d: D * .8}];
  return Array.from({length: count}, (_, i) => W >= D * 1.5
    ? {x: ((i + .5) / count - .5) * W * .9, z: 0, w: W * .9 / count * .8, d: D * .8}
    : {x: 0, z: (.5 - (i + .5) / count) * D * .9, w: W * .75, d: D * .9 / count * .75});
}
const tentLampFit = ({x, z, w, d}, W, D, least = TENT_LEAST.lamp) => {
  const {clamp} = PotModel, wide = clamp(w, least, W), deep = clamp(d, least, D);
  return {x: clamp(x, (wide - W) / 2, (W - wide) / 2), z: clamp(z, (deep - D) / 2, (D - deep) / 2), w: wide, d: deep};
};
const tentDoorFit = ({x, w}, W) => { const wide = PotModel.clamp(w, TENT_LEAST.door, W); return {x: PotModel.clamp(x, (wide - W) / 2, (W - wide) / 2), w: wide}; };
const tentDoor = (env, W) => tentDoorFit(env.tentPlan?.door || {x: 0, w: W * .6}, W);
/* A lamp distance belongs to the tent, even when the log also has selected plants. */
function tentLampDistance(env, at = nowLocal()) {
  if (!env || env.kind === 'dry' || isDomeEnv(env)) return {value: null, reading: null};
  let reading = null;
  for (const log of logsOfEnv(env.id)) {
    if (log.envId !== env.id || log.lampGapPlantId || !log.date || log.date > at || !Number.isFinite(log.lampGap) || log.lampGap <= 0) continue;
    if (!reading || log.date > reading.date || log.date === reading.date && (+log.updated || 0) > (+reading.updated || 0)) reading = log;
  }
  const plan = Number(env.tentPlan?.gap);
  return {value: reading?.lampGap ?? (Number.isFinite(plan) && plan > 0 ? plan : null), reading};
}

function tentLayoutLampGap(layout) {
  const y = layout[0]?.lampY;
  return y == null ? null : y - Math.max(...layout.map(pot => pot.H + pot.plantH));
}

/* Without an entry the pots fill the whole tent. */
const tentPots = (env, W, D) => tentLampFit(env.tentPlan?.pots || {x: 0, z: 0, w: W, d: D}, W, D, TENT_LEAST.pots);
const tentPlace = (env, lamp, usual, W, D) => { const {focus, yield: light, ...place} = env.tentPlan?.lamps?.[lamp.id] || {}; return {...tentLampFit({...usual, ...place}, W, D), ...(focus && {focus}), ...(light && {yield: light})}; };

/* The lamps that hang now. A single one out of several moves to the middle. */
function tentLamps(env, W, D) {
  const every = effectiveLamps(env), used = every.filter(lamp => lamp.enabled), list = used.length ? used : every;
  if (!list.length) return [{...tentLampPlaces(1, W, D)[0], level: 1}];
  const places = tentHang(env, list, every, W, D), level = lamp => !lamp.enabled ? 0 : lamp.dimmable && lamp.percent != null ? lamp.percent / 100 : 1, most = Math.max(...list.map(level)) || 1;
  return list.map((lamp, index) => ({...places[index], level: level(lamp) / most}));
}
function tentHang(env, list, every, W, D) {
  const usual = tentLampPlaces(list.length, W, D), alone = list.length === 1 && every.length > 1;
  return list.map((lamp, index) => alone ? {...tentPlace(env, lamp, tentLampPlaces(every.length, W, D)[0], W, D), x: 0, z: 0} : tentPlace(env, lamp, usual[index], W, D));
}

/* ---------- Plan from above ---------- */

function editTentPlan(envId) {
  const env = get(envId), space = env && tentSpace(env); if (!space) return;
  const {width: W, depth: D, height: H} = space, first = effectiveLamps(env), revision = lightingRevision(env), shown = lampFingerprint(first);
  /* Only what was entered. Everything else follows the usual places, also when a lamp is added. */
  let arrangeMarkedPots = false;
  let {door = null, pots = null} = env.tentPlan || {}, lamps = first; const own = structuredClone(env.tentPlan?.lamps || {});
  const saved = () => ({tentPlan: {door, pots, lamps: own}});
  const item = id => id === 'door' ? tentDoor(saved(), W) : id === 'pots' ? tentPots(saved(), W, D) : tentPlace(saved(), {id}, tentLampPlaces(lamps.length, W, D)[lamps.findIndex(lamp => lamp.id === id)], W, D);
  const round = (value, keys) => Object.fromEntries(keys.map(key => [key, Math.round(value[key])]));
  const set = (id, value, keys) => {
    if (id === 'door') door = round(tentDoorFit(value, W), ['x', 'w']); else if (id === 'pots') pots = round(tentLampFit(value, W, D, TENT_LEAST.pots), ['x', 'z', 'w', 'd']);
    else own[id] = {...own[id], ...round(tentLampFit(value, W, D), keys)};
  };
  /* People measure from the walls, the picture counts from the middle. */
  const PLACE = ['x', 'z'], fields = {
    w: ['Breite', item => item.w, (item, value) => ({...item, w: value}), ['w']],
    d: ['Tiefe', item => item.d, (item, value) => ({...item, d: value}), ['d']],
    x: ['Mitte ab linker Wand', item => item.x + W / 2, (item, value) => ({...item, x: value - W / 2}), PLACE],
    z: ['Mitte ab Eingang', item => D / 2 - item.z, (item, value) => ({...item, z: D / 2 - value}), PLACE],
  };
  const group = (id, name, title, keys, hint = '') => `<fieldset class="tent-plan-group" data-plan-group="${esc(id)}"><legend>${esc(title)}</legend>${hint && `<p class="small muted">${hint}</p>`}${keys.map(key => `<label class="field"><span>${fields[key][0]} (cm)</span><input type="number" inputmode="decimal" min="0" max="${Math.max(W, D)}" step="any" data-plan-field="${key}" aria-label="${esc(name)}: ${fields[key][0]} in cm"></label>`).join('')}</fieldset>`;
  const lampName = lamp => lamp.name || 'Lampe';
  const sheet = openOverlay(`<div class="shead"><button class="btn" data-x>Abbrechen</button><b>Zelt einrichten</b><button class="btn primary" data-s>Sichern</button></div><div class="sbody"><div class="in tent-plan">
    <p>Dein Zelt von oben, der Eingang ist unten. Zieh Lampen, Pflanzenbereich und Eingang an ihren Platz.</p>
    ${tentDomeButton(env)}
    <svg style="--plan-text:${W * .04}px" viewBox="-${W / 2 + 4} -${D / 2 + 4} ${W + 8} ${D + 24}" role="img" aria-label="Zelt von oben mit Lampen, Pflanzenbereich und Eingang"><rect class="tent" x="${-W / 2}" y="${-D / 2}" width="${W}" height="${D}" rx="2"/>
      <g class="pots" data-plan-item="pots"><rect rx="3"/><text>Pflanzen</text></g>${tentDomeOutlines(env,space)}<g data-plan-lamps></g>
      <g class="door" data-plan-item="door"><rect class="grip" height="26"/><rect class="edge" height="5" rx="2"/><text>Eingang</text></g></svg>
    <button type="button" class="btn block" data-plan-marked>Markierte Anordnung übernehmen</button>
    <p class="small muted" data-plan-marked-status role="status"></p>
    <h3>Lampen</h3><p class="small muted">Gilt für Topf, Licht und Klima. Änderst du Leistung, Dimmung oder Einsatz, steht das ab jetzt auch im Tagebuch.</p><div data-plan-editor></div>
    <h3>Höhen und Plätze</h3>
    ${tentPlantsButton(env)}
    <fieldset class="tent-plan-group"><legend>Innenwände</legend><label class="field"><span>Reflexionsgrad (%)</span><input type="number" step="any" min="0" max="95" data-plan-reflectance value="${env.tentPlan?.reflectance ?? ''}" placeholder="75"></label><p class="small muted">Wert vom Materialdatenblatt oder für einen Vergleich angeben. Leer verwendet die bisherige Annahme von 75 %.</p></fieldset>
    <fieldset class="tent-plan-group"><legend>Höhen</legend><p class="small muted">Leer lassen, solange du nicht gemessen hast.</p>${[['gap', 'Lampe über den Pflanzen'], ['tall', 'Pflanzen über dem Topf']].map(([key, label]) => `<label class="field"><span>${label} (cm)</span><input type="number" inputmode="decimal" min="1" max="${H}" step="any" data-plan-high="${key}" value="${env.tentPlan?.[key] ?? ''}" aria-label="${label} in cm"></label>`).join('')}</fieldset>
    ${group('pots', 'Pflanzenbereich', 'Pflanzenbereich', ['w', 'd', 'x', 'z'])}${group('door', 'Eingang', 'Eingang', ['w', 'x'])}
    <button type="button" class="btn block" data-plan-reset>Übliche Plätze verwenden</button></div></div>`);
  const svg = $('svg', sheet), box = $('[data-plan-editor]', sheet);
  /* A size that was not measured is only a hint in the empty field. */
  const draw = () => {
    ['pots', ...lamps.map(lamp => lamp.id)].forEach(id => { const {x, z, w, d} = item(id), node = $(`[data-plan-item="${id}"]`, svg), rect = $('rect', node), text = $('text', node); for (const [key, value] of Object.entries({x: x - w / 2, y: z - d / 2, width: w, height: d})) rect.setAttribute(key, value); text.setAttribute('x', x); text.setAttribute('y', id === 'pots' ? z - d / 2 + W * .045 : z + 4); });
    const {x, w} = item('door'), node = $('[data-plan-item=door]', svg); for (const [name, y] of [['grip', D / 2 - 8], ['edge', D / 2 - 2.5]]) { const rect = $(`.${name}`, node); rect.setAttribute('x', x - w / 2); rect.setAttribute('y', y); rect.setAttribute('width', w); } const text = $('text', node); text.setAttribute('x', x); text.setAttribute('y', D / 2 + 15);
    $$('[data-plan-group]', sheet).forEach(part => { const now = item(part.dataset.planGroup); $$('input', part).forEach(input => { const key = input.dataset.planField, value = Math.round(fields[key][1](now)), guess = (key === 'w' || key === 'd') && lamps.some(lamp => lamp.id === part.dataset.planGroup) && !own[part.dataset.planGroup]?.[key]; input.value = guess ? '' : value; input.placeholder = guess ? value : ''; }); });
    lamps.forEach(lamp => { const {w, d} = item(lamp.id), watt = lamp.maxWatt ? `${fmtN(lamp.maxWatt, 0)} W` : ''; $(`[data-plan-item="${lamp.id}"] text`, svg).textContent = watt || 'Lampe'; $(`[data-lamp-id="${lamp.id}"] [data-lamp-short]`, box).textContent = [watt, own[lamp.id]?.w && own[lamp.id].d ? `${Math.round(w)} × ${Math.round(d)} cm` : 'Maße offen', !lamp.enabled && 'aus'].filter(Boolean).join(' · '); });
  };
  const wire = root => {
    $$('[data-plan-group] input', root).forEach(input => input.onchange = () => { const value = num(input.value), id = input.closest('[data-plan-group]').dataset.planGroup, [, , change, keys] = fields[input.dataset.planField]; if (Number.isFinite(value)) set(id, change(item(id), value), keys); else if (keys !== PLACE && own[id]) delete own[id][keys[0]]; draw(); });
    $$('[data-plan-item]', root).forEach(node => {
      const id = node.dataset.planItem; let from = null;
      const at = event => { const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse()); return [point.x, point.y]; };
      node.onpointerdown = event => { event.preventDefault(); node.setPointerCapture(event.pointerId); from = {at: at(event), item: item(id)}; };
      node.onpointermove = event => { if (!from) return; const [x, z] = at(event); set(id, {...from.item, x: from.item.x + x - from.at[0], ...(id === 'door' ? {} : {z: from.item.z + z - from.at[1]})}, PLACE); draw(); };
      node.onpointerup = node.onpointercancel = () => { from = null; };
    });
  };
  /* The lamps themselves come from the same editor as in „Licht einstellen“, here with size, place and kind. */
  const editor = mountLampEditor(box, first, {
    extra: lamp => group(lamp.id, lampName(lamp), 'Leuchtfläche', ['w', 'd'], 'Miss die Fläche mit den LEDs, ohne Netzteil. Grau heißt geschätzt.') + group(lamp.id, lampName(lamp), 'Platz im Zelt', ['x', 'z']),
    more: lamp => `<div class="grid2"><label class="field"><span>Abstrahlung</span><select data-plan-focus aria-label="${esc(lampName(lamp))}: Abstrahlung"><option value="">ohne Linsen</option><option value="2" ${own[lamp.id]?.focus ? 'selected' : ''}>mit Linsen</option></select></label><label class="field"><span>Lichtausbeute (µmol/J)</span><input type="number" inputmode="decimal" min="0.5" max="4" step="any" data-plan-yield placeholder="${fmtN(LightModel.YIELD)}" value="${own[lamp.id]?.yield ?? ''}" aria-label="${esc(lampName(lamp))}: Lichtausbeute"></label></div><p class="small muted">Die Lichtausbeute steht im Datenblatt. Leer heißt ${fmtN(LightModel.YIELD)}, üblich für LEDs.</p>`,
    drawn: list => {
      lamps = list;
      $('[data-plan-lamps]', svg).innerHTML = lamps.map(lamp => `<g class="lamp" data-plan-item="${esc(lamp.id)}"><rect rx="3"/><text></text></g>`).join('');
      $$('[data-lamp-id]', box).forEach(row => {
        const keep = (key, value) => { const {[key]: _old, ...rest} = own[row.dataset.lampId] || {}; own[row.dataset.lampId] = value ? {...rest, [key]: value} : rest; };
        $('[data-plan-focus]', row).onchange = event => keep('focus', Number(event.target.value));
        $('[data-plan-yield]', row).onchange = event => { const value = num(event.target.value); keep('yield', value > 0 && PotModel.clamp(value, .5, 4)); event.target.value = own[row.dataset.lampId].yield ?? ''; };
      });
      wire(box); wire($('[data-plan-lamps]', svg)); draw();
    },
  });
  box.addEventListener('change', () => { lamps = editor.read(); draw(); });
  wire(sheet);
  $('[data-plan-marked]', sheet).onclick = () => {
    // Relative positions traced from the supplied plan, with the entrance at the bottom.
    set('pots', {x: -.055 * W, z: .038 * D, w: .6 * W, d: .86 * D});
    arrangeMarkedPots = true;
    $('[data-plan-marked-status]', sheet).textContent = 'Pflanzenbereich übernommen. Zehn passende Töpfe werden beim Sichern vorne und hinten zu je fünf angeordnet.';
    draw();
  };
  /* Measured sizes stay, only the places go back. */
  $('[data-plan-reset]', sheet).onclick = () => { arrangeMarkedPots = false; $('[data-plan-marked-status]', sheet).textContent = ''; door = pots = null; for (const id of Object.keys(own)) { delete own[id].x; delete own[id].z; } draw(); };
  $('[data-s]', sheet).onclick = saveAction(sheet, async () => {
    const now = get(envId), after = editor.read(), date = nowLocal(), changed = lampFingerprint(after) !== shown; if (!now) { toast('Dieses Zelt gibt es nicht mehr'); return; }
    if (changed && (!validateLamps(after, date) || !lightingEditIsCurrent(now, revision))) return;
    const {door: _door, pots: _pots, lamps: _lamps, gap: _gap, tall: _tall, reflectance: _reflectance, ...next} = now.tentPlan || {};
    for (const input of $$('[data-plan-high]', sheet)) { const value = num(input.value); if (value > 0) next[input.dataset.planHigh] = Math.min(H, value); }
    const reflectance = $('[data-plan-reflectance]', sheet);
    if (!reflectance.checkValidity()) { toast('Reflexionsgrad muss zwischen 0 und 95 % liegen'); reflectance.focus(); return; }
    if (reflectance.value !== '') next.reflectance = Number(reflectance.value);
    /* Lamps that are not shown any more keep their values, they may come back. */
    const entered = Object.fromEntries(Object.entries(own).filter(([, values]) => Object.keys(values).length));
    if (door) next.door = door; if (pots) next.pots = pots; if (Object.keys(entered).length) next.lamps = entered;
    if (arrangeMarkedPots && pots) {
      const plants = growingPlants(envId);
      if (plants.length === 10) {
        const cellWidth = pots.w / 5, cellDepth = pots.d / 2, volume = potVolume(now).size;
        const fits = plants.every(plant => {
          const foot = tentPlantFoot(plant, volume, W, D);
          return foot.w <= cellWidth && foot.d <= cellDepth;
        });
        if (!fits) { toast('Die zehn Töpfe passen mit ihren Maßen nicht in zwei Reihen. Bitte Pflanzenbereich vergrößern.'); return false; }
        next.plantPositions = {...next.plantPositions};
        plants.forEach((plant, index) => {
          const x = pots.x + (index % 5 - 2) * cellWidth;
          const z = pots.z + (index < 5 ? .5 : -.5) * cellDepth;
          next.plantPositions[plant.id] = {x: +x.toFixed(2), z: +z.toFixed(2)};
        });
      }
    }
    /* Another power, dimming or use is a dated change of the light like in „Licht einstellen“. */
    const [tent, ...more] = changed ? lightingRecords(now, after, date, plantsAtLightingDate(now, date)) : [now];
    await putFormItems([{...tent, tentPlan: Object.keys(next).length ? next : null}, ...more]);
    if (changed) delete lightPage.own[envId];
    closeOverlay(sheet); render(); toast('Zelt gespeichert');
  });
}
