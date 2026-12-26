/* The tent of all simulations: where the lamps hang, where the pots stand and where the tent opens. Entered once per tent in a plan seen from above.
   Units: cm. Origin: middle of the tent floor, x to the right, z to the front. The entrance is always in front, so the picture shows the tent as seen when opening it.
   Saved in env.tentPlan = {door: {x, w}, pots: {x, z, w, d}, lamps: {[lampId]: {x, z, w, d}}, gap, tall}. The light is calculated from it, the forecast of the pots is not.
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
/* Without an entry the pots fill the whole tent. */
const tentPots = (env, W, D) => tentLampFit(env.tentPlan?.pots || {x: 0, z: 0, w: W, d: D}, W, D, TENT_LEAST.pots);
const tentPlace = (env, lamp, usual, W, D) => tentLampFit(env.tentPlan?.lamps?.[lamp.id] || usual, W, D);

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
  const {width: W, depth: D, height: H} = space, lamps = effectiveLamps(env), usual = tentLampPlaces(lamps.length, W, D);
  const start = saved => ({door: tentDoor(saved, W), pots: tentPots(saved, W, D), lamps: lamps.map((lamp, index) => tentPlace(saved, lamp, usual[index], W, D))});
  let plan = start(env), reset = false;
  /* People measure from the walls, the picture counts from the middle. */
  const fields = [
    ['Mitte ab linker Wand', item => item.x + W / 2, (item, value) => ({...item, x: value - W / 2})],
    ['Mitte ab Eingang', item => D / 2 - item.z, (item, value) => ({...item, z: D / 2 - value})],
    ['Breite', item => item.w, (item, value) => ({...item, w: value})],
    ['Tiefe', item => item.d, (item, value) => ({...item, d: value})],
  ];
  const own = id => id === 'door' ? [fields[0], fields[2]] : fields, item = id => plan[id] || plan.lamps[id];
  const set = (id, value) => { reset = false; if (id === 'door') plan.door = tentDoorFit(value, W); else if (id === 'pots') plan.pots = tentLampFit(value, W, D, TENT_LEAST.pots); else plan.lamps[id] = tentLampFit(value, W, D); };
  const group = (id, name) => `<fieldset class="tent-plan-group" data-plan-group="${id}"><legend data-user-text>${esc(name)}</legend>${own(id).map(([label], index) => `<label class="field"><span>${label} (cm)</span><input type="number" inputmode="decimal" min="0" max="${Math.max(W, D)}" step="any" data-plan-field="${index}" aria-label="${esc(name)}: ${label} in cm"></label>`).join('')}</fieldset>`;
  const sheet = openOverlay(`<div class="shead"><button class="btn" data-x>Abbrechen</button><b>Zelt einrichten</b><button class="btn primary" data-s>Sichern</button></div><div class="sbody"><div class="in tent-plan">
    <p>Dein Zelt von oben, der Eingang ist unten. Zieh Lampen, Pflanzenbereich und Eingang an ihren Platz.</p>
    <svg style="--plan-text:${W * .04}px" viewBox="-${W / 2 + 4} -${D / 2 + 4} ${W + 8} ${D + 24}" role="img" aria-label="Zelt von oben mit Lampen, Pflanzenbereich und Eingang"><rect class="tent" x="${-W / 2}" y="${-D / 2}" width="${W}" height="${D}" rx="2"/>
      <g class="pots" data-plan-item="pots"><rect rx="3"/><text>Pflanzen</text></g>
      ${lamps.map((lamp, index) => `<g class="lamp" data-plan-item="${index}"><rect rx="3"/><text>${esc(lamp.maxWatt ? `${fmtN(lamp.maxWatt, 0)} W` : `Lampe ${index + 1}`)}</text></g>`).join('')}
      <g class="door" data-plan-item="door"><rect class="grip" height="26"/><rect class="edge" height="5" rx="2"/><text>Eingang</text></g></svg>
    ${lamps.length > 1 ? '<p class="small muted">Ist nur eine Lampe an, hängt sie in der Simulation in der Mitte.</p>' : ''}
    <fieldset class="tent-plan-group"><legend>Höhen</legend><p class="small muted">Für das Licht. Leer lassen, solange du nicht gemessen hast.</p>${[['gap', 'Lampe über den Pflanzen'], ['tall', 'Pflanzen über dem Topf']].map(([key, label]) => `<label class="field"><span>${label} (cm)</span><input type="number" inputmode="decimal" min="1" max="${H}" step="any" data-plan-high="${key}" value="${env.tentPlan?.[key] ?? ''}" aria-label="${label} in cm"></label>`).join('')}</fieldset>
    ${lamps.map((lamp, index) => group(index, lamp.name || `Lampe ${index + 1}`)).join('')}${group('pots', 'Pflanzenbereich')}${group('door', 'Eingang')}
    <button type="button" class="btn block" data-plan-reset>Übliche Plätze verwenden</button></div></div>`);
  const svg = $('svg', sheet);
  const draw = active => {
    ['pots', ...lamps.keys()].forEach(id => { const {x, z, w, d} = item(id), box = $(`[data-plan-item="${id}"]`, svg), rect = $('rect', box), text = $('text', box); for (const [key, value] of Object.entries({x: x - w / 2, y: z - d / 2, width: w, height: d})) rect.setAttribute(key, value); text.setAttribute('x', x); text.setAttribute('y', id === 'pots' ? z - d / 2 + W * .045 : z + 4); });
    const {x, w} = plan.door, door = $('[data-plan-item=door]', svg); for (const [name, y] of [['grip', D / 2 - 8], ['edge', D / 2 - 2.5]]) { const rect = $(`.${name}`, door); rect.setAttribute('x', x - w / 2); rect.setAttribute('y', y); rect.setAttribute('width', w); } const text = $('text', door); text.setAttribute('x', x); text.setAttribute('y', D / 2 + 15);
    $$('[data-plan-group]', sheet).forEach(box => own(box.dataset.planGroup).forEach(([, read], index) => { const input = $(`[data-plan-field="${index}"]`, box); if (input !== active) input.value = Math.round(read(item(box.dataset.planGroup))); }));
  };
  $$('[data-plan-group]', sheet).forEach(box => $$('input', box).forEach((input, index) => input.onchange = () => { const value = num(input.value), id = box.dataset.planGroup; if (Number.isFinite(value)) set(id, own(id)[index][2](item(id), value)); draw(); }));
  $$('[data-plan-item]', svg).forEach(node => {
    const id = node.dataset.planItem; let from = null;
    const at = event => { const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse()); return [point.x, point.y]; };
    node.onpointerdown = event => { event.preventDefault(); node.setPointerCapture(event.pointerId); from = {at: at(event), item: {...item(id)}}; };
    node.onpointermove = event => { if (!from) return; const [x, z] = at(event); set(id, {...from.item, x: from.item.x + x - from.at[0], ...(id === 'door' ? {} : {z: from.item.z + z - from.at[1]})}); draw(); };
    node.onpointerup = node.onpointercancel = () => { from = null; };
  });
  $('[data-plan-reset]', sheet).onclick = () => { plan = start({}); reset = true; draw(); };
  $('[data-s]', sheet).onclick = saveAction(sheet, async () => {
    const now = get(envId); if (!now) { toast('Dieses Zelt gibt es nicht mehr'); return; }
    const round = item => Object.fromEntries(Object.entries(item).map(([key, value]) => [key, Math.round(value)]));
    /* Lamps that are not shown any more keep their place, they may come back. */
    const {door: _door, pots: _pots, lamps: places, gap: _gap, tall: _tall, ...next} = now.tentPlan || {};
    for (const input of $$('[data-plan-high]', sheet)) { const value = num(input.value); if (value > 0) next[input.dataset.planHigh] = Math.min(H, value); }
    if (!reset) Object.assign(next, {door: round(plan.door), pots: round(plan.pots), lamps: {...places, ...Object.fromEntries(lamps.map((lamp, index) => [lamp.id, round(plan.lamps[index])]))}});
    await putFormItems([{...now, tentPlan: Object.keys(next).length ? next : null}]);
    closeOverlay(sheet); render(); toast('Plätze gespeichert');
  });
  draw();
}
