/* Dimensions and observations follow the plant. Coordinates belong to its current tent. */
const ELEVEN_LITER_POT = {w: 23.5, d: 23.5, h: 27};

function elevenLiterPotUpdates(plants) {
  return plants.filter(plant => {
    if (potLiters(plant.pot) !== 11) return false;
    const pot = plant.simPlant?.pot;
    return Object.entries(ELEVEN_LITER_POT).some(([key, value]) => pot?.[key] !== value);
  }).map(plant => ({
    ...plant,
    simPlant: {...plant.simPlant, pot: {...plant.simPlant?.pot, ...ELEVEN_LITER_POT}},
  }));
}

async function applyElevenLiterPots(button) {
  if (button.disabled) return;
  const records = elevenLiterPotUpdates(all('plant'));
  if (!records.length) {
    toast('Keine 11-Liter-Töpfe mit abweichenden Maßen gefunden.');
    return;
  }
  button.disabled = true;
  try {
    await putFormItems(records);
    toast(records.length === 1 ? 'Ein 11-Liter-Topf wurde angepasst.' : records.length + ' 11-Liter-Töpfe wurden angepasst.');
  } catch {
    toast('Die Topfmaße konnten nicht gespeichert werden.');
  } finally { button.disabled = false; }
}

const TENT_PLANT_STATES = {normal: 'Unauffällig', droop: 'Hängende Blätter', pale: 'Aufgehellte Blätter', yellow: 'Gelbe Blätter'};
const tentPotLiters = (plant, fallback) => {
  const {w, d, h} = plant.simPlant?.pot || {};
  return potLiters(plant.pot) || (w > 0 && d > 0 && h > 0 ? w * d * h / 1000 : fallback);
};

function tentPlantFoot(plant, volume, W, D) {
  const size = PotModel.potSize(Math.max(POT_MIN, tentPotLiters(plant, volume) || 11));
  const rect = plant.simPlant?.pot;
  if (rect?.w > 0 && rect.d > 0 && rect.h > 0) return {rect: true, w: Math.min(W, rect.w), d: Math.min(D, rect.d), H: rect.h, R: size.R};
  const R = Math.min(size.R, W / 2, D / 2);
  return {rect: false, R, H: size.H, w: R * 2, d: R * 2};
}

function translateTentGroup(layout, selected, x, z, width, depth, overlap) {
  const members = layout.filter(pot => selected.has(pot.id));
  const anchor = members.find(pot => pot.id === selected.values().next().value);
  if (!anchor) return {error:'Wähle mindestens einen Topf aus.'};
  const dx = x - anchor.x, dz = z - anchor.z;
  const moved = members.map(pot => ({...pot, x: +(pot.x + dx).toFixed(2), z: +(pot.z + dz).toFixed(2)}));
  if (moved.some(pot => Math.abs(pot.x) + pot.w / 2 > width / 2 + .001 || Math.abs(pot.z) + pot.d / 2 > depth / 2 + .001)) {
    return {error:'Die Gruppe stößt an die Zeltwand. Wähle einen anderen Zielplatz.'};
  }
  const others = layout.filter(pot => !selected.has(pot.id));
  if (moved.some(pot => others.some(other => overlap(pot, other)))) {
    return {error:'Am Zielplatz steht ein anderer Topf. Wähle einen anderen Zielplatz.'};
  }
  return {moved};
}

const fitTentPlant = ({x, z}, {w, d}, W, D) => ({
  x: PotModel.clamp(x, (w - W) / 2, (W - w) / 2),
  z: PotModel.clamp(z, (d - D) / 2, (D - d) / 2),
});

function tentPlantLayout(env, space, plants = growingPlants(env.id)) {
  if (!plants.length) return [];
  const {width: W, depth: D, height: H} = space, area = tentPots(env, W, D), volume = potVolume(env).size;
  const places = tentPotPlaces(plants.length, area), stamp = nowLocal();
  const dates = new Map(), findings = new Map(), gaps = new Map(), moves = new Map(), ids = new Set(plants.map(p => p.id));
  const latest = (map, id, log) => {
    const old = map.get(id);
    if (!old || old.date < log.date || (old.date === log.date && (old.updated || 0) < (log.updated || 0))) map.set(id, log);
  };
  for (const log of all('log')) {
    if (log.date > stamp) continue;
    const [id] = log.plantIds || [];
    if (log.move && log.move.from !== log.move.to) {
      for (const pid of log.plantIds || []) if (ids.has(pid)) latest(moves, pid, log);
    }
    if (log.envId === env.id && ids.has(log.lampGapPlantId) && Number.isFinite(log.lampGap) && log.lampGap > 0) latest(gaps, log.lampGapPlantId, log);
    if (Number(log.height) > 0 && ids.has(id) && log.plantIds.every(other => other === id)) latest(dates, id, log);
    if (log.leaf?.signs?.length || log.leaf?.check) {
      for (const id of log.plantIds || []) if (ids.has(id)) latest(findings, id, log);
    }
  }
  const reach = Math.min(42, Math.max(12, Math.sqrt(area.w * area.d / Math.max(1, plants.length)) / 2));
  const layout = plants.map((plant, index) => {
    const id = plant.id, own = plant.simPlant || {}, foot = tentPlantFoot(plant, volume, W, D);
    const pos = env.tentPlan?.plantPositions?.[id], fixed = Number.isFinite(pos?.x) && Number.isFinite(pos?.z);
    const phase = curPhase(plant), days = Math.max(1, dayDiff(plant.phases?.[phase.k] || ymd(), ymd()) + 1);
    const flower = phase.k === 'flower' ? days : 0, size = flower ? 1 : PotModel.clamp(potCanopy(phase.k, Math.ceil(days / 7)) * 1.9, .12, .8);
    const measured = dates.get(id), finding = findings.get(id)?.leaf, gap = gaps.get(id), move = moves.get(id);
    const afterMove = !move || gap && (gap.date > move.date ||
      gap.date === move.date && (+gap.updated || 0) > (+move.updated || 0));
    const lampReading = gap && afterMove && (!measured || gap.date >= measured.date) ? gap : null;
    const signs = finding?.check === 'gone' ? [] : finding?.signs || [];
    const observed = signs.includes('droop') ? 'droop' : signs.includes('pale') ? 'pale' : signs.some(sign => ['even', 'young', 'between'].includes(sign)) ? 'yellow' : 'normal';
    const height = Number(measured?.height) || own.height || env.tentPlan?.tall || Math.round(16 + 74 * size + Math.min(18, flower * .6));
    return {
      id, name: plant.name, phase: phase.k, day: days, fixed, ...fitTentPlant(fixed ? pos : places[index], foot, W, D), ...foot,
      height, source: measured ? 'gemessen' : own.height ? 'voreingestellt' : env.tentPlan?.tall ? 'Zeltwert' : 'geschätzt',
      plantH: Math.min(height, Math.max(1, H - foot.H - 30)), plantR: own.crown > 0 ? own.crown / 2 : reach * (.52 + .48 * size),
      size, flower, lampReading, state: finding ? observed : Object.hasOwn(TENT_PLANT_STATES, own.state) ? own.state : 'normal',
      stateSource: finding ? 'Tagebuch' : Object.hasOwn(TENT_PLANT_STATES, own.state) ? 'Voreinstellung' : '',
    };
  });
  const individual = layout.filter(pot => pot.lampReading).sort((a,b) => byDate(a.lampReading,b.lampReading));
  if (!individual.length) return layout;

  // One lamp plane for the tent. An individual reading supplies a height relative to that plane.
  const common = tentLampDistance(env, stamp), anchor = individual[0];
  const knownTop = Math.max(...layout.map(pot => pot.H + pot.plantH));
  const reference = common.reading ? knownTop + common.value : anchor.H + anchor.plantH + anchor.lampReading.lampGap;
  const lampY = Math.min(H - 14, Math.max(knownTop + 1, reference));
  return layout.map(pot => ({...pot, lampY, plantH: pot.lampReading ?
    Math.max(1, lampY - pot.lampReading.lampGap - pot.H) : pot.plantH}));
}

function tentOccupancy(env) {
  const plants = growingPlants(env.id);
  if (!plants.length) return '<p class="small muted" data-sim-occupancy>0 Pflanzen · Zelt leer</p>';
  const groups = new Map();
  for (const plant of plants) {
    const phase = curPhase(plant).l;
    groups.set(phase, (groups.get(phase) || 0) + 1);
  }
  return `<p class="small muted" data-sim-occupancy>${plants.length} ${plants.length === 1 ? 'Pflanze' : 'Pflanzen'} · ${[...groups].map(([phase, n]) => `${n} × ${esc(phase)}`).join(' · ')}</p>`;
}

function domeModelPlants(dome) {
  return growingPlants(dome.id).map(plant => domeClone(plant) ? 'cutting' : hasSprouted(plant) ? 'seedling' : 'seed');
}

function tentDomes(env, space = tentSpace(env)) {
  if (!space) return [];
  return cuttingDomesIn(env.id).flatMap(dome => {
    const p = dome.simPlacement;
    if (p?.parent !== env.id || ![p.x,p.z,p.y,p.w,p.d,p.h].every(Number.isFinite)) return [];
    const {width: W, depth: D, height: H} = space;
    if (Math.min(p.w,p.d,p.h) <= 0 || p.w > W || p.d > D || p.h > H) return [];
    return [{...p, plants:domeModelPlants(dome), x:PotModel.clamp(p.x,(p.w-W)/2,(W-p.w)/2), z:PotModel.clamp(p.z,(p.d-D)/2,(D-p.d)/2), y:PotModel.clamp(p.y,0,H-p.h)}];
  });
}

function tentDomeOutlines(env,space) {
  return tentDomes(env,space).map(({x,z,w,d}) => `<rect x="${x-w/2}" y="${z-d/2}" width="${w}" height="${d}" rx="3" fill="#60ba9b" fill-opacity=".4" stroke="#226b57" stroke-dasharray="3 2" pointer-events="none"/>`).join('');
}

function tentDomeButton(env) {
  return tentSpace(env) && cuttingDomesIn(env.id).length
    ? `<button class="btn" type="button" onclick="${invCall('editTentDome',env.id)}">Dome positionieren</button>` : '';
}

function editTentDome(envId) {
  const env = get(envId), space = env && tentSpace(env), domes = env ? cuttingDomesIn(env.id) : [];
  if (!space || !domes.length) return;
  const {width: W, depth: D, height: H} = space;
  const door = tentDoor(env,W), pots = tentPlantLayout(env,space);
  const fields = [['x','Mitte ab linker Wand',W],['z','Mitte ab Eingang',D],['y','Höhe der Unterkante',H],['w','Breite',W],['d','Tiefe',D],['h','Höhe der Haube',H]];
  const sheet = openOverlay(`<div class="shead"><button class="btn" data-x>Abbrechen</button><b>Dome positionieren</b><button class="btn primary" data-s>Sichern</button></div>
    <div class="sbody"><div class="in tent-plan plant-plan">
      <label class="field"><span>Dome</span><select data-dome-position>${domes.map(dome=>`<option value="${esc(dome.id)}">${esc(dome.name)}</option>`).join('')}</select></label>
      <p class="small">Tippe im Plan auf die neue Mitte des Domes oder gib die Position in Zentimetern ein. Die grauen Flächen zeigen die Töpfe.</p>
      <svg viewBox="${-W/2-4} ${-D/2-4} ${W+8} ${D+24}" role="img" aria-label="Zeltplan von oben, Eingang unten">
        <rect class="tent" x="${-W/2}" y="${-D/2}" width="${W}" height="${D}"/>
        ${pots.map(p=>`<rect x="${p.x-p.w/2}" y="${p.z-p.d/2}" width="${p.w}" height="${p.d}" rx="2" fill="#71878c" opacity=".55"/>`).join('')}
        <rect x="${door.x-door.w/2}" y="${D/2-2}" width="${door.w}" height="4" rx="1" fill="#a55340"/>
        <text x="${door.x}" y="${D/2+12}" text-anchor="middle" fill="currentColor">Eingang</text>
        <rect data-dome-footprint rx="3" fill="#60ba9b" fill-opacity=".72" stroke="#226b57" stroke-width="2"/>
      </svg><div class="grid2">${fields.map(([name,label,max])=>`<label class="field"><span>${label} (cm)</span><input name="${name}" type="number" step="any" min="${'wdh'.includes(name)?1:0}" max="${max}" required></label>`).join('')}</div>
    </div></div>`);
  const select = $('[data-dome-position]',sheet), svg = $('svg',sheet), footprint = $('[data-dome-footprint]',svg);
  const inputs = Object.fromEntries(fields.map(([key])=>[key,$(`[name=${key}]`,sheet)]));
  const read = () => Object.fromEntries(fields.map(([key])=>[key,inputs[key].valueAsNumber]));
  const show = () => {
    const {x,z,w,d} = read();
    for (const [key,value] of Object.entries({x:x-W/2-w/2,y:D/2-z-d/2,width:w,height:d})) footprint.setAttribute(key,Number.isFinite(value)?value:0);
  };
  const load = () => {
    const p = domes.find(dome=>dome.id===select.value).simPlacement;
    const saved = p?.parent===envId ? p : {x:0,z:0,y:0,w:Math.min(40,W),d:Math.min(25,D),h:Math.min(20,H)};
    const values = {...saved,x:saved.x+W/2,z:D/2-saved.z};
    for (const [key] of fields) inputs[key].value = values[key];
    show();
  };
  select.onchange = load;
  for (const input of Object.values(inputs)) input.oninput = show;
  svg.onclick = event => {
    const {w,d} = read(), matrix = svg.getScreenCTM();
    if (!matrix || !(w>0 && w<=W && d>0 && d<=D)) return;
    const point = new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
    inputs.x.value = PotModel.clamp(Math.round((point.x+W/2)*10)/10,w/2,W-w/2);
    inputs.z.value = PotModel.clamp(Math.round((D/2-point.y)*10)/10,d/2,D-d/2);
    show();
  };
  load();
  $('[data-s]',sheet).onclick = saveAction(sheet,async()=>{
    const initial = domes.find(dome=>dome.id===select.value), current = get(select.value);
    if (!current || current.parentEnvId!==envId || get(envId)?.size!==env.size || canon(initial.simPlacement)!==canon(current.simPlacement)) {
      toast('Dome oder Zelt wurde geändert. Bitte öffne den Plan neu.'); return false;
    }
    const {x,z,y,w,d,h} = read();
    if (Object.values(inputs).some(input=>!input.checkValidity()) || x<w/2 || x>W-w/2 || z<d/2 || z>D-d/2 || y+h>H) {
      toast('Der Dome muss mit allen Maßen innerhalb des Zelts liegen.'); return false;
    }
    await putFormItems([{...current,simPlacement:{parent:envId,x:x-W/2,z:D/2-z,y,w,d,h}}]);
    closeOverlay(sheet); render();
  });
}

function tentPlantsButton(env, plant = '') {
  return (tentSpace(env) && growingPlants(env.id).length
    ? `<button class="btn" type="button" data-tent-plants onclick="${invCall('editTentPlants', env.id, plant)}">Töpfe und Pflanzen</button>` : '') + tentDomeButton(env);
}

function editTentPlants(envId, plantId = '') {
  const env = get(envId), space = env && tentSpace(env), plants = space ? growingPlants(envId) : [];
  if (!plants.length) return;
  const {width: W, depth: D, height: H} = space, {x: doorX, w: doorW} = tentDoor(env, W);
  const oldPositions = env.tentPlan?.plantPositions || {}, positions = {...oldPositions}, overrides = new Map(), changed = new Set();
  const previewEnv = {...env, tentPlan: {...env.tentPlan, plantPositions: positions}};
  let selected = plants.some(p => p.id === plantId) ? plantId : plants[0].id, layout, drag, placing = false;
  const group = new Set();
  let groupMode = false;
  const field = (key, label, min, max) => `<label class="field"><span>${label} (cm)</span><input data-plant-field="${key}" type="number" inputmode="decimal" min="${min}" max="${max}" step="any"></label>`;
  const groupField = (...args) => field(...args).replace('data-plant-field', 'data-group-field');
  const sheet = openOverlay(`<div class="shead"><button class="btn" data-x>Abbrechen</button><b>Töpfe und Pflanzen</b><button class="btn primary" data-s>Sichern</button></div>
    <div class="sbody"><div class="in tent-plan plant-plan">
      <h3 data-user-text>${esc(env.name)}</h3>
      ${tentDomeButton(env)}
      <button type="button" class="btn" data-plant-multi aria-pressed="false">Mehrere auswählen</button>
      <button type="button" class="btn" data-plant-place aria-pressed="false">Position wählen</button>
      <p class="small muted" data-plant-gesture>Wähle einen Topf und tippe auf „Position wählen“. Tippe dann auf den Zielplatz im Plan.</p>
      <svg viewBox="${-W / 2 - 4} ${-D / 2 - 4} ${W + 8} ${D + 24}" style="--plan-text:${Math.min(W, D) * .075}px" role="img" aria-label="Topfpositionen von oben, Eingang unten">
        <rect class="tent" x="${-W / 2}" y="${-D / 2}" width="${W}" height="${D}" rx="2"/>
        ${tentDomeOutlines(env,space)}
        <g class="door"><rect class="edge" x="${doorX - doorW / 2}" y="${D / 2 - 2}" width="${doorW}" height="4" rx="1"/><text x="${doorX}" y="${D / 2 + 12}">Eingang</text></g>
        <g data-plant-spots>${plants.map((p, index) => `<g data-plant-spot="${index}"><rect/><ellipse/><text dy=".35em">${index + 1}</text></g>`).join('')}</g>
      </svg>
      <details data-plant-group-list hidden><summary>Pflanzen für die Auswahl anzeigen</summary>
        ${plants.map((p, index) => `<label class="plant-group-choice"><input type="checkbox" data-plant-member="${index}">${index + 1} · ${esc(p.name)}</label>`).join('')}
      </details>
      <p class="small" data-plant-group-status role="status" hidden></p>
      <div data-plant-group-editor hidden>
        <fieldset class="tent-plan-group"><legend>Ausgewählte Pflanzen</legend>
          <label class="field"><span>Sichtbarer Zustand</span><select data-group-state><option value="">Unverändert</option><option value="diary">Aus dem Tagebuch</option>${Object.entries(TENT_PLANT_STATES).map(([id, name]) => `<option value="${id}">${name}</option>`).join('')}</select></label>
          ${groupField('height', 'Höhe ab Substrat', 1, H)}${groupField('crown', 'Kronendurchmesser', 1, Math.max(W,D))}
        </fieldset>
        <details><summary>Rechteckige Topfmaße gemeinsam ändern</summary>
          <fieldset class="tent-plan-group"><legend>Topfmaße</legend>
            ${groupField('w', 'Breite', 5, W)}${groupField('d', 'Tiefe', 5, D)}${groupField('h', 'Topfhöhe', 5, H - 31)}
          </fieldset>
        </details>
        <p class="small muted">Tagebuchwerte haben Vorrang. Leere Felder lassen die Voreinstellungen unverändert.</p>
        <button type="button" class="btn" data-group-apply>Auf Auswahl anwenden</button>
      </div>
      <label class="field" data-plant-single><span>Pflanze</span><select data-plant-choice>${plants.map((p, index) => `<option value="${esc(p.id)}">${index + 1} · ${esc(p.name)}</option>`).join('')}</select></label>
      <p class="small muted" data-plant-single data-plant-summary aria-live="polite"></p>
      <fieldset class="tent-plan-group" data-plant-single><legend>Topfposition</legend>
        ${field('x', 'Mitte ab linker Wand', 0, W)}${field('z', 'Mitte ab Eingang', 0, D)}
        <p class="small plant-plan-alert" data-plant-overlap role="status" hidden></p>
        <button type="button" class="btn" data-plant-auto>Platz automatisch wählen</button>
      </fieldset>
      <fieldset class="tent-plan-group" data-plant-single><legend>Topf</legend>
        <label class="field"><span>Form</span><select data-plant-form><option value="round">Rund</option><option value="rect">Rechteckig</option></select></label>
        <button type="button" class="btn" data-plant-rotate>Um 90° drehen</button>
        ${field('w', 'Breite', 5, W)}${field('d', 'Tiefe', 5, D)}${field('h', 'Topfhöhe', 5, H - 31)}
      </fieldset>
      <fieldset class="tent-plan-group" data-plant-single><legend>Pflanze in 3D</legend>
        ${field('height', 'Höhe ab Substrat', 1, H)}${field('crown', 'Kronendurchmesser', 1, Math.max(W,D))}
        <label class="field"><span>Sichtbarer Zustand</span><select data-plant-state><option value="">Aus dem Tagebuch</option>${Object.entries(TENT_PLANT_STATES).map(([id, name]) => `<option value="${id}">${name}</option>`).join('')}</select></label>
        <p class="small muted">Die letzte Einzelmessung und die letzte Blattbeobachtung im Tagebuch haben Vorrang. Deine Voreinstellungen gelten, wenn der jeweilige Tagebuchwert fehlt.</p>
      </fieldset>
    </div></div>`);
  const svg = $('svg', sheet), shape = $('[data-plant-form]', sheet), choice = $('[data-plant-choice]', sheet), fields = Object.fromEntries($$('[data-plant-field]', sheet).map(input => [input.dataset.plantField, input]));
  const placeButton = $('[data-plant-place]', sheet), gesture = $('[data-plant-gesture]', sheet);
  const spots = $$('[data-plant-spot]', svg), active = () => layout.find(p => p.id === selected);
  const own = () => overrides.get(selected) || plants.find(p => p.id === selected).simPlant || {};
  const write = next => overrides.set(selected, next);
  const put = (node, values) => Object.entries(values).forEach(([key, value]) => node.setAttribute(key, value));
  const overlap = (a, b) => {
    const x = Math.abs(a.x - b.x), z = Math.abs(a.z - b.z);
    if (!a.rect && !b.rect) return Math.hypot(x, z) < a.R + b.R - .05;
    if (a.rect && b.rect) return x < (a.w + b.w) / 2 - .05 && z < (a.d + b.d) / 2 - .05;
    const rect = a.rect ? a : b, round = a.rect ? b : a;
    return Math.hypot(Math.max(0, x - rect.w / 2), Math.max(0, z - rect.d / 2)) < round.R - .05;
  };
  const display = (sync = true, recompute = sync, keep = '') => {
    if (recompute) layout = tentPlantLayout(previewEnv, space, plants.map(p => overrides.has(p.id) ? {...p, simPlant: overrides.get(p.id)} : p));
    const a = active(), count = layout.filter(p => p.id !== a.id && overlap(a, p)).length, warning = $('[data-plant-overlap]', sheet);
    warning.hidden = !count; warning.textContent = count ? 'Der Topf überlappt mit einem anderen Topf.' : '';
    layout.forEach((p, i) => {
      const node = spots[i], box = $('rect', node), circle = $('ellipse', node);
      node.classList.toggle('on', groupMode ? group.has(p.id) : p.id === selected);
      node.classList.toggle('group-anchor', groupMode && p.id === group.values().next().value);
      node.classList.toggle('fixed', p.fixed);
      node.setAttribute('transform', `translate(${p.x} ${p.z})`);
      box.style.display = p.rect ? '' : 'none'; circle.style.display = p.rect ? 'none' : '';
      put(box, {x: -p.w / 2, y: -p.d / 2, width: p.w, height: p.d, rx: 1.5});
      put(circle, {rx: p.R, ry: p.R});
    });
    if (keep !== 'x') fields.x.value = +(a.x + W / 2).toFixed(1);
    if (keep !== 'z') fields.z.value = +(D / 2 - a.z).toFixed(1);
    $('[data-plant-summary]', sheet).textContent = `${fmtN(a.height)} cm ${a.source}${a.plantH < a.height ? ' · für die Zeltansicht auf ' + fmtN(a.plantH) + ' cm begrenzt' : ''} · ${a.fixed ? 'Fester Platz' : 'Automatischer Platz'} · ${PH[a.phase]?.l || ''} T${a.day} · ${TENT_PLANT_STATES[a.state]}${a.stateSource ? ' (' + a.stateSource + ')' : ''}`;
    if (!sync) return;
    choice.value = selected; shape.value = a.rect ? 'rect' : 'round';
    for (const key of ['w', 'd', 'h']) { fields[key].closest('label').hidden = !a.rect; fields[key].value = a.rect ? own().pot[key] : ''; }
    $('[data-plant-rotate]', sheet).hidden = !a.rect;
    fields.height.value = own().height || ''; fields.height.placeholder = Math.round(a.height);
    fields.crown.value = own().crown || ''; fields.crown.placeholder = Math.round(a.plantR * 2);
    $('[data-plant-state]', sheet).value = own().state || '';
  };
  const move = (x, z, from = active(), keep = '') => {
    const fit = fitTentPlant({x, z}, from, W, D);
    positions[selected] = {x: +fit.x.toFixed(2), z: +fit.z.toFixed(2)};
    changed.add(selected); Object.assign(active(), fit, {fixed: true}); display(false, false, keep);
  };
  const point = event => new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
  const setPlacing = on => {
    placing = on;
    svg.classList.toggle('placing', on);
    placeButton.setAttribute('aria-pressed', String(on));
    gesture.textContent = groupMode
      ? on ? 'Tippe dorthin, wo der doppelt umrandete Topf stehen soll.' : 'Tippe auf die Töpfe, die du zusammen verschieben möchtest.'
      : on ? 'Tippe auf den Zielplatz. Du kannst weiterhin über den Plan scrollen.'
      : 'Wähle einen Topf und tippe auf „Position wählen“. Tippe dann auf den Zielplatz im Plan.';
  };
  const groupButton = $('[data-plant-multi]', sheet), groupStatus = $('[data-plant-group-status]', sheet);
  const groupList = $('[data-plant-group-list]', sheet), checks = $$('[data-plant-member]', groupList);
  const groupEditor = $('[data-plant-group-editor]', sheet), groupState = $('[data-group-state]', groupEditor);
  const groupInputs = Object.fromEntries($$('[data-group-field]', groupEditor).map(input => [input.dataset.groupField,input]));
  const applyGroupEdits = () => {
    const filled = Object.entries(groupInputs).filter(([,input]) => input.value !== '');
    if (!group.size || !filled.length && !groupState.value) return true;
    const invalid = filled.find(([,input]) => !input.checkValidity() || !Number.isFinite(input.valueAsNumber));
    if (invalid) {
      invalid[1].closest('details')?.setAttribute('open','');
      invalid[1].focus(); toast('Bitte prüfe die eingegebenen Maße.'); return false;
    }
    const {w,d,h,...size} = Object.fromEntries(filled.map(([key,input]) => [key,input.valueAsNumber]));
    const hasPot = w != null || d != null || h != null;
    if (hasPot && [w,d,h].some(value => value == null)) {
      toast('Für gemeinsame Topfmaße bitte Breite, Tiefe und Höhe eintragen.'); return false;
    }
    if (hasPot) {
      const proposed = layout.map(pot => group.has(pot.id) ? {...pot, w,d,rect:true} : pot);
      if (proposed.some(pot => group.has(pot.id) &&
        (Math.abs(pot.x) + w/2 > W/2 || Math.abs(pot.z) + d/2 > D/2 ||
          proposed.some(other => other.id !== pot.id && overlap(pot,other))))) {
        toast('Die neuen Topfmaße passen an den aktuellen Positionen nicht. Verschiebe zuerst die betroffenen Töpfe.');
        return false;
      }
    }
    for (const id of group) {
      const next = {...(overrides.get(id) || plants.find(p => p.id === id).simPlant), ...size};
      if (groupState.value === 'diary') delete next.state;
      else if (groupState.value) next.state = groupState.value;
      if (hasPot) next.pot = {w,d,h};
      overrides.set(id,next);
    }
    for (const input of Object.values(groupInputs)) input.value = '';
    groupState.value = '';
    display(false, true);
    toast('Änderungen für die ausgewählten Pflanzen übernommen.');
    return true;
  };
  $('[data-group-apply]', groupEditor).onclick = applyGroupEdits;

  const showGroup = () => {
    groupEditor.hidden = !groupMode || !group.size;

    placeButton.disabled = groupMode && !group.size;
    placeButton.textContent = groupMode ? 'Gruppe verschieben' : 'Position wählen';
    groupStatus.textContent = group.size ? group.size + ' ausgewählt. Der doppelt umrandete Topf markiert den Bezugspunkt.' : '';
    checks.forEach((check, i) => { check.checked = group.has(plants[i].id); });
    display(false, false);
  };
  const pickGroup = id => {
    if (group.has(id)) group.delete(id); else group.add(id);
    showGroup();
  };
  groupButton.onclick = () => {
    groupMode = !groupMode;
    group.clear();
    for (const input of Object.values(groupInputs)) input.value = '';
    groupState.value = '';
    groupButton.setAttribute('aria-pressed', String(groupMode));
    groupButton.textContent = groupMode ? 'Einzelmodus' : 'Mehrere auswählen';
    groupStatus.hidden = groupList.hidden = !groupMode;
    for (const item of $$('[data-plant-single]', sheet)) item.hidden = groupMode;
    setPlacing(false);
    showGroup();
  };
  checks.forEach((check, i) => check.onchange = () => { setPlacing(false); pickGroup(plants[i].id); });
  placeButton.onclick = () => setPlacing(!placing);
  svg.onclick = event => {
    const spot = event.target.closest('[data-plant-spot]');
    if (placing && (spot || event.target.classList.contains('tent'))) {
      const at = point(event);
      if (groupMode) {
        const {moved, error} = translateTentGroup(layout, group, at.x, at.y, W, D, overlap);
        if (error) { groupStatus.textContent = error; return; }
        for (const {id, x, z} of moved) {
          positions[id] = {x, z};
          changed.add(id);
          Object.assign(layout.find(pot => pot.id === id), {x, z, fixed:true});
        }
        showGroup();
      } else move(at.x, at.y);
      setPlacing(false);
    } else if (spot) {
      if (groupMode) { pickGroup(plants[Number(spot.dataset.plantSpot)].id); return; }
      selected = plants[Number(spot.dataset.plantSpot)].id;
      display();
    }
  };
  spots.forEach((node, i) => {
    node.onpointerdown = event => {
      if (event.button !== 0 || drag || groupMode || placing || event.pointerType !== 'mouse') return;
      selected = plants[i].id; display();
      drag = {pointer: event.pointerId, start: point(event), pot: active()};
      node.setPointerCapture(event.pointerId);
    };
    node.onpointermove = event => {
      if (drag?.pointer !== event.pointerId) return;
      const at = point(event), {start, pot} = drag, x = at.x - start.x, z = at.y - start.y;
      if (Math.hypot(x, z) > .5 || drag.next) {
        drag.next = fitTentPlant({x: pot.x + x, z: pot.z + z}, pot, W, D);
        node.setAttribute('transform', `translate(${drag.next.x} ${drag.next.z})`);
      }
    };
    node.onpointerup = event => {
      if (drag?.pointer !== event.pointerId) return;
      const next = drag.next; drag = null;
      if (next) move(next.x, next.z);
    };
    node.onlostpointercapture = () => { if (drag) { drag = null; display(false); } };
  });
  choice.onchange = () => { selected = choice.value; setPlacing(false); display(); };
  for (const key of ['x', 'z']) {
    fields[key].oninput = () => {
      const value = fields[key].valueAsNumber, p = active();
      if (Number.isFinite(value)) move(key === 'x' ? value - W / 2 : p.x, key === 'z' ? D / 2 - value : p.z, p, key);
    };
    fields[key].onchange = () => display(false);
  }
  $('[data-plant-auto]', sheet).onclick = () => { delete positions[selected]; changed.add(selected); display(); };
  const changePot = (pot, sync = true) => {
    const next = {...own()};
    if (pot) next.pot = pot; else delete next.pot;
    write(next); display(sync, true);
  };
  shape.onchange = () => {
    const a = active();
    changePot(shape.value === 'rect' ? {w: Math.min(W, Math.round(a.w)), d: Math.min(D, Math.round(a.d)), h: Math.min(H - 31, Math.round(a.H))} : null);
  };
  $('[data-plant-rotate]', sheet).onclick = () => {
    const {w, d, h} = own().pot;
    if (d > W || w > D) { toast('Gedreht passt der Topf nicht ins Zelt'); return; }
    changePot({w: d, d: w, h});
  };
  for (const key of ['w', 'd', 'h']) {
    fields[key].oninput = () => {
      const value = fields[key].valueAsNumber;
      if (Number.isFinite(value) && fields[key].checkValidity()) changePot({...own().pot, [key]: value}, false);
    };
    fields[key].onchange = () => display();
  }
  for (const key of ['height', 'crown']) {
    const input = fields[key];
    input.oninput = () => {
      if (!input.checkValidity()) return;
      const next = {...own()};
      if (Number.isFinite(input.valueAsNumber)) next[key] = input.valueAsNumber; else delete next[key];
      write(next); display(false, true);
    };
    input.onchange = () => display();
  }
  $('[data-plant-state]', sheet).onchange = event => {
    const next = {...own()};
    if (!event.target.value) delete next.state; else next.state = event.target.value;
    write(next); display();
  };
  $('[data-s]', sheet).onclick = saveAction(sheet, async () => {
    if (groupMode && !applyGroupEdits()) return false;
    const now = get(envId), current = new Map(growingPlants(envId).map(p => [p.id, p]));
    const records = [], ids = new Set([...changed, ...overrides.keys()]);
    const outdated = [...ids].some(id => {
      const currentPlant = current.get(id);
      if (!currentPlant) return true;
      const moved = changed.has(id) && canon(oldPositions[id]) !== canon(now?.tentPlan?.plantPositions?.[id]);
      const old = plants.find(p => p.id === id);
      return moved || (overrides.has(id) && canon(old.simPlant) !== canon(currentPlant.simPlant));
    });
    if (!now || now.size !== env.size || outdated) {
      toast('Zelt oder Pflanzen wurden geändert. Bitte öffne den Plan neu'); return;
    }
    for (const [id, next] of overrides) {
      const {simPlant: previous, ...record} = current.get(id), simPlant = Object.keys(next).length ? next : null;
      if (canon(previous) !== canon(simPlant)) records.push({...record, simPlant});
    }
    if (changed.size) {
      const {plantPositions: previous, ...plan} = now.tentPlan || {}, next = {...previous};
      for (const id of changed) { if (positions[id]) next[id] = positions[id]; else delete next[id]; }
      if (Object.keys(next).length) plan.plantPositions = next;
      const tentPlan = Object.keys(plan).length ? plan : null;
      if (canon(now.tentPlan) !== canon(tentPlan)) records.push({...now, tentPlan});
    }
    if (records.length) await putFormItems(records);
    closeOverlay(sheet); render(); toast('Pflanzenplan gespeichert');
  });
  display();
}
