/* The way of the exhaust in the view „Klima“: what carbon filter, hose, bends and openings take away from the fan,
   whether the rest is enough for the tent and whether the filter fits. Part of tent3d-air.js, with its data and controls.
   Entered with „Lüftung einrichten“, saved in env.tentPlan.air as duct, filter, exhaust.pressure and inlet.cover. Nothing else is saved.
   Sources, ranges and assumptions: docs/klima-3d.md. Change values there and here together. */

/* Pure calculation. parts: {most: m³/h of the fan without anything attached, stage: %, pressure: Pa at most, size: mm, length: m, bends, kind,
   filter: null or {flow: rated m³/h, loss: Pa at that flow}, inlet: {area: m², cover}, gap: {area: m², times}}. All of them filled in, see AirDuct.usual.
   lean: -1 the unfavorable end of everything that was not entered, 0 the middle, 1 the favorable end. */
const AirDuct = (() => {
  const RHO = 1.19, NU = 1.5e-5;
  /* Unfavorable, middle, favorable. Loss coefficient per bend of 90°. */
  const PRESSURE = [200, 300, 420], FILTER = [180, 100, 42], BEND = {hose: [3.3, 2, 1.2], pipe: [1, .5, .3]};
  /* How much shorter the hose lies than it is when stretched. */
  const KINDS = {pipe: null, tight: .04, loose: .15, squeezed: .3};
  /* Fresh air through an opening: like a hole with a sharp edge. A net leaves half of it free, a filter mat needs Pa per m/s. */
  const HOLE = 2.7, MAT = 28;
  const SIZES = [100, 125, 150, 160, 200, 250, 315], pick = (list, lean) => list[lean + 1];
  const speed = (Q, area) => Q / 3600 / area, ram = v => RHO / 2 * v * v;
  const round = size => Math.PI * (size / 2000) ** 2;
  /* Pa per m. Compressed hose after measurements at 150, 200 and 250 mm. */
  function friction(Q, size, kind) {
    const D = size / 1000, v = Math.max(.01, speed(Q, round(size))), rough = kind === 'pipe' ? .00015 : .001, f = (-1.8 * Math.log10((rough / D / 3.7) ** 1.11 + 6.9 * NU / (v * D))) ** -2;
    const slope = size <= 150 ? 25.4 : size <= 200 ? 25.4 - (size - 150) * .076 : Math.max(16.2, 21.6 - (size - 200) * .108);
    return f / D * ram(v) * (1 + slope * (KINDS[kind] || 0));
  }
  function losses(Q, {size, length, bends, kind, filter, inlet, gap}, lean = 0) {
    const pushed = ram(speed(Q, round(size))), load = filter ? Q / filter.flow : 0, within = v => HOLE * ram(v), at = speed(Q, inlet.area);
    return {
      filter: filter ? (filter.loss || pick(FILTER, lean)) * (.4 * load + .6 * load * load) : 0, hose: friction(Q, size, kind) * length + pushed, bends: bends * pick(kind === 'pipe' ? BEND.pipe : BEND.hose, lean) * pushed,
      inlet: within(inlet.cover === 'net' ? 2 * at : at) + (inlet.cover === 'mat' ? MAT * at : 0) + (gap ? within(speed(Q * gap.times, gap.area)) : 0),
    };
  }
  const total = list => Object.values(list).reduce((sum, value) => sum + value, 0);
  /* m³/h where fan and losses meet. The fan loses pressure with the square of the flow and follows its step. */
  function flow(parts, stage = parts.stage || 100, lean = 0) {
    const s = stage / 100, most = parts.most, pressure = parts.pressure || pick(PRESSURE, lean); let low = 0, high = most * s;
    for (let i = 0; i < 40; i++) { const Q = (low + high) / 2; if (pressure * (s * s - (Q / most) ** 2) > total(losses(Q, parts, lean))) low = Q; else high = Q; }
    return low;
  }
  const span = (parts, stage) => [-1, 0, 1].map(lean => flow(parts, stage, lean));
  const sizeFor = most => most <= 250 ? 100 : most <= 400 ? 125 : most <= 800 ? 150 : most <= 1200 ? 200 : 250;
  /* The usual value for everything that is open. open: names of these. */
  function usual(given) {
    const {most} = given, open = [], or = (key, value) => given[key] ?? (open.push(key), value);
    const parts = {...given, size: or('size', sizeFor(most)), length: or('length', 3), bends: or('bends', 2), kind: or('kind', 'loose')};
    if (given.filter) { if (!given.filter.flow) open.push('filter'); parts.filter = {...given.filter, flow: given.filter.flow || most}; if (!given.filter.loss) open.push('loss'); }
    if (!given.pressure) open.push('pressure');
    return {parts, open};
  }
  /* Rated flow a fan needs so that this much arrives. */
  function rated(need, given, lean = 0) { let most = 100; while (most < 3000 && flow(usual({...given, most}).parts, 100, lean) < need) most += 25; return most; }
  return {flow, span, losses, usual, rated, sizeFor, SIZES, KINDS};
})();

/* ---------- What the app knows ---------- */

const DUCT_KINDS = [['', 'unbekannt'], ['pipe', 'glattes Rohr'], ['tight', 'Flex, straff'], ['loose', 'Flex, locker'], ['squeezed', 'Flex, gestaucht']];
const DUCT_COVERS = [['', 'nichts'], ['net', 'Netz'], ['mat', 'Filtermatte']];
/* The tent should stay at this temperature with all lamps at full power. The room may get warmer by DUCT_WARMER. */
const DUCT_GOAL = 25, DUCT_WARMER = 2;
const ductTens = value => fmtN(Math.round(value / 10) * 10, 0), ductSpan = ([low, high]) => ductTens(low) === ductTens(high) ? ductTens(low) : `${ductTens(low)} bis ${ductTens(high)}`;

/* m³/h from the text of a piece of equipment, for example „300 m³/h“. */
function ductGear(env, type) {
  const items = (env.equipment || []).filter(item => item.type === type), text = items.map(({name, note}) => [name, note].filter(Boolean).join(', ')).find(Boolean) || '';
  const [, found] = text.match(/(\d[\d.]*)\s*(?:m³|m3|cbm)/i) || [], flow = found && Number(found.replace(/\.(?=\d{3}\b)/g, ''));
  return {text, flow: flow >= 20 && flow <= 3000 ? flow : null};
}
/* Entries that say nothing about the air in the tent itself. They must not start a new fit. */
function airFitSetup(setup) {
  const {duct, filter, ...rest} = setup;
  if (rest.exhaust) { const {pressure, ...exhaust} = rest.exhaust; if (Object.keys(exhaust).length) rest.exhaust = exhaust; else delete rest.exhaust; }
  if (rest.inlet) { const {cover, ...inlet} = rest.inlet; if (Object.keys(inlet).length) rest.inlet = inlet; else delete rest.inlet; }
  return rest;
}
/* All parts of the way. most is empty as long as nothing is known about the fan. */
function ductGiven(env, setup) {
  const {exhaust = {}, duct = {}, filter = {}, inlet = {}} = setup, plan = roomPlan(), place = plan?.tents.find(tent => tent.env === env.id), fan = ductGear(env, 'fan'), carbon = ductGear(env, 'filter');
  const times = plan?.tents.filter(tent => tent.shaft && get(tent.env)?.kind !== 'dry').length;
  return {
    most: exhaust.most || fan.flow, stage: exhaust.stage, pressure: exhaust.pressure, ...duct, filter: filter.none ? null : {flow: filter.flow || carbon.flow, loss: filter.loss},
    inlet: {area: (inlet.w || 40) * (inlet.h || 26) / 1e4 * setup.in.length, cover: inlet.cover}, gap: plan?.door.gap && place?.shaft ? {area: plan.door.w * plan.door.gap / 1e4, times} : null,
  };
}
/* How much air the tent needs, from the fit: the evaporation and the heat through the walls are known from there. */
function ductNeed({tent, target, current}, fit, lamps) {
  const {W, D, H, day} = tent, walls = (2 * (W + D) * H + W * D) / 1e4 * AirModel.WALL, most = Math.max(...[lamps, airWatt(current), tent.watt].map(Number)), seen = {T: day.T, m: AirModel.vapor(day.T, day.rh)};
  const state = (flow, watt, warmer) => { const gram = fit.gram * (.15 + .85 * watt / tent.watt), T = fit.air.T + warmer; return {T: T + (watt - AirModel.VAPOR * gram / 3600) / (AirModel.HEAT * flow / 3600 + walls), m: fit.air.m + gram / flow}; };
  const now = state(fit.flow, tent.watt, 0), off = {T: seen.T - now.T, m: seen.m - now.m};
  const enough = warmer => { for (let flow = 40; flow <= 1500; flow += 10) { const {T, m} = state(flow, most, warmer), at = T + off.T; if (at <= DUCT_GOAL && AirModel.humid(at, m + off.m) <= target.rh[1]) return flow; } return null; };
  return {watt: most, range: [enough(0), enough(DUCT_WARMER)]};
}
const ductFull = env => effectiveLamps(env).filter(lamp => lamp.enabled).reduce((sum, lamp) => sum + (lamp.maxWatt || airLampWatt(lamp)), 0);

/* Everything the card shows. example: no fan is known, a fan that would do is used instead. */
function ductResult() {
  const {data, fit} = airPage, env = get(data.env); if (!fit || !env) return null;
  const given = ductGiven(env, data.setup), need = ductNeed(data, fit, ductFull(env)), [low, high] = need.range, enough = high || low, example = !given.most;
  const buy = enough && [low, enough].map(flow => Math.ceil(AirDuct.rated(flow, given) / 50) * 50); if (example) given.most = buy ? buy[1] : 500;
  const {parts, open} = AirDuct.usual(given), now = AirDuct.span(parts), full = AirDuct.span(parts, 100);
  return {given, parts, open, need, enough, example, buy, now, full, load: parts.filter && full[1] / parts.filter.flow, losses: AirDuct.losses(now[1], parts), ways: ductWays(parts, now[1])};
}
/* What would bring more air at the same step. */
function ductWays(parts, now) {
  const {size, kind, length, bends, filter, most} = parts, wider = AirDuct.SIZES.find(item => item >= size * 1.2), ways = [
    ['loose', 'squeezed'].includes(kind) && {key: 'tight', title: 'Schlauch kürzen und straff ziehen', parts: {kind: 'tight'}},
    wider && {key: 'wide', title: `Schlauch mit ${wider} mm`, parts: {size: wider}},
    bends > 0 && {key: 'bend', title: 'Ein Bogen weniger', parts: {bends: bends - 1}},
    length > 2 && {key: 'short', title: 'Schlauch halb so lang', parts: {length: length / 2}},
    filter && {key: 'filter', title: `Filter für ${fmtN(filter.flow * 1.5, 0)} m³/h`, parts: {filter: {...filter, flow: filter.flow * 1.5}}},
    {key: 'fan', title: `Lüfter mit ${fmtN(most * 1.5, 0)} m³/h`, note: ', bei gleichem Druck', parts: {most: most * 1.5}},
  ];
  return ways.filter(Boolean).map(way => ({...way, flow: AirDuct.flow({...parts, ...way.parts})})).filter(way => way.flow > now * 1.03).sort((a, b) => b.flow - a.flow).slice(0, 4);
}

/* ---------- Card ---------- */

/* State, headline, sentence. The span contains what is only assumed. */
function ductFinding({example, buy, need, enough, full, parts}) {
  const [low, high] = need.range, wanted = low && high ? `${ductSpan([low, high])} m³ pro Stunde` : low ? `mindestens ${ductTens(low)} m³ pro Stunde` : '';
  if (!low) return ['warn', 'Mehr Abluft allein reicht hier nicht', `Die Luft im Raum ist zu warm oder zu feucht, um das Zelt bei voller Lampe auf ${DUCT_GOAL} °C und passender Feuchte zu halten. Kühle oder trockne zuerst die Zuluft.`];
  if (example) return ['', `Nötig ist ein Lüfter mit etwa ${buy[0] === buy[1] ? fmtN(buy[0], 0) : `${fmtN(buy[0], 0)} bis ${fmtN(buy[1], 0)}`} m³/h`, `So viel muss auf dem Gerät stehen, damit ${wanted} durchs Zelt gehen. Den Rest nehmen Filter und Schlauch weg. Trag deine Geräte ein, dann siehst du, ob sie reichen.`];
  const step = [40, 50, 60, 70, 80, 90, 100].find(stage => AirDuct.flow(parts, stage) >= enough), arrives = `Auf voller Stufe kommen etwa ${ductSpan([full[0], full[2]])} m³ pro Stunde an, nötig sind ${wanted}.`;
  if (full[0] >= enough) return ['ok', 'Dein Lüfter reicht', `${arrives} Etwa Stufe ${step} % genügt.`];
  if (full[1] >= low) return ['warn', 'Dein Lüfter reicht knapp', `${arrives} An warmen Tagen fehlt dann vielleicht Luft.`];
  return ['bad', 'Dein Lüfter ist zu schwach', `${arrives} Unten siehst du, was am meisten bringt.`];
}
function ductFilterText({parts: {filter}, load, open, full}) {
  if (!filter) return ''; const size = `${fmtN(filter.flow, 0)} m³/h`;
  if (open.includes('filter')) return 'Beim Filter ist die Nennleistung des Lüfters angenommen. Ob deiner passt, zeigt erst seine eigene Angabe.';
  if (load <= .83) return `Der Filter passt: Er schafft ${size}, bei voller Stufe gehen etwa ${ductTens(full[1])} hindurch.`;
  if (load <= 1) return `Der Filter reicht knapp: Er schafft ${size}, bei voller Stufe gehen etwa ${ductTens(full[1])} hindurch. Besser sind 20 bis 30 % Reserve.`;
  return `Der Filter ist zu klein: Er schafft ${size}, bei voller Stufe gehen etwa ${ductTens(full[1])} hindurch. Dann kommt Geruch durch. Bis etwa Stufe ${fmtN(Math.floor(10 / load) * 10, 0)} % passt er.`;
}
/* The reading in the tent also tells how much air moves. Both should be close. */
function ductCheck({example, now, parts}) {
  const {flow} = airPage.fit; if (example) return '';
  if (flow < now[0] * .7) return `Aus deiner Klimamessung kommen nur etwa ${ductTens(flow)} m³ pro Stunde heraus. ${parts.stage ? 'Prüf Knicke, den Filter und ob die eingetragene Stufe stimmt.' : 'Trag die Stufe ein, auf der er bei der Messung lief.'}`;
  if (flow > now[2] * 1.3) return `Aus deiner Klimamessung kommen eher ${ductTens(flow)} m³ pro Stunde heraus. Dann stimmt eine Angabe nicht, zum Beispiel die Stufe oder das Raumklima.`;
  return `Das passt zu deiner Klimamessung: Daraus ergeben sich etwa ${ductTens(flow)} m³ pro Stunde.`;
}
const DUCT_LOSSES = [['filter', 'Filter'], ['hose', 'Schlauch'], ['bends', 'Bögen'], ['inlet', 'Zuluft']];
const DUCT_OPEN = {pressure: 'Druck des Lüfters (300 Pa)', size: p => `${p.size} mm Durchmesser`, length: p => `${fmtN(p.length, 1)} m Schlauch`, kind: 'locker verlegt', bends: p => `${p.bends} Bögen`, filter: p => `Filter für ${fmtN(p.filter.flow, 0)} m³/h`, loss: 'Widerstand des Filters (100 Pa)'};
function airDuct() {
  const box = airBox('duct'), page = airPage; if (!box) return;
  const result = ductResult(); if (!result) { box.innerHTML = ''; return; }
  const {parts, open, example, now, losses} = result, [state, title, text] = ductFinding(result), sum = Object.values(losses).reduce((a, b) => a + b, 0), pipe = parts.kind === 'pipe', focus = document.activeElement?.dataset?.ductWay;
  const bars = DUCT_LOSSES.filter(([key]) => key !== 'filter' || parts.filter).map(([key, name]) => { const share = losses[key] / sum * 100; return `<div class="duct-loss"><span>${key === 'hose' && pipe ? 'Rohr' : name}</span><i><b style="width:${share.toFixed(1)}%"></b></i><span>${share < 1 ? 'unter 1' : fmtN(share, 0)} %</span></div>`; }).join('');
  const notes = [ductFilterText(result), ductCheck(result)].filter(Boolean).map(line => `<p>${line}</p>`).join('');
  const assumed = open.map(key => typeof DUCT_OPEN[key] === 'function' ? DUCT_OPEN[key](parts) : DUCT_OPEN[key]);
  box.innerHTML = `<div class="card pot-ahead air-duct" data-state="${state}"><h2>${title}</h2><p>${text}</p>${notes}
    <b>Was den Lüfter bremst</b>${example ? `<p class="small muted">Beispiel mit einem Lüfter für ${fmtN(parts.most, 0)} m³/h.</p>` : ''}${bars}
    <b>Was mehr Luft bringt</b><p class="small muted">${example ? 'Mit dem Beispiel-Lüfter' : parts.stage ? `Bei Stufe ${fmtN(parts.stage, 0)} %` : 'Bei voller Stufe'}. Tippe auf eine Zeile, um die Luft oben zu sehen.</p>
    <div class="pot-ways" role="radiogroup" aria-label="Was mehr Luft bringt">${[{key: '', title: example ? 'Beispiel' : 'So wie jetzt', flow: now[1]}, ...result.ways].map(way => `<button role="radio" aria-checked="${way.key === page.duct}" data-duct-way="${way.key}"><span class="pot-dot"></span><span class="grow1"><b>${way.title}</b><small>etwa ${ductTens(way.flow)} m³ pro Stunde${way.note || ''}</small></span>${way.key ? `<em>+${fmtN((way.flow / now[1] - 1) * 100, 0)} %</em>` : ''}</button>`).join('')}</div>
    ${assumed.length ? `<p class="small muted">Angenommen: ${assumed.join(', ')}.</p>` : ''}<button class="btn block" data-duct-edit>Abluftweg eintragen</button></div>`;
  $$('[data-duct-way]', box).forEach(button => button.onclick = () => { const way = result.ways.find(item => item.key === button.dataset.ductWay); Object.assign(page, {duct: way?.key || '', way: '', exhaust: way ? way.flow / now[1] : 1}); airChanged(false); });
  $('[data-duct-edit]', box).onclick = () => editAirPlan(page.data.env, 'duct');
  if (focus != null) $(`[data-duct-way="${focus}"]`, box)?.focus({preventScroll: true});
}

/* ---------- Form ---------- */

const gearNote = ({text}) => text ? `<p class="small muted" data-user-text>Aus der Ausrüstung: ${esc(text)}</p>` : '';
/* Fields of „Lüftung einrichten“. number, select and group come from editAirPlan. */
function ductForm(env, {duct = {}, filter = {}}, {number, select, group}) {
  const carbon = ductGear(env, 'filter');
  return group('Aktivkohlefilter', select('carbon', 'Vorhanden', [['', 'ja'], ['none', 'nein']], filter.none ? 'none' : '') + number('carbonFlow', 'Nennleistung (m³/h)', 'Aktivkohlefilter', filter.flow, 20, 3000, carbon.flow || 'vom Etikett') + gearNote(carbon))
    + group('Schlauch bis nach draußen', number('ductSize', 'Durchmesser (mm)', 'Schlauch', duct.size, 80, 400, 'üblich 150') + number('ductLength', 'Länge (m)', 'Schlauch', duct.length, .2, 30, 'üblich 3') + select('ductKind', 'Art', DUCT_KINDS, duct.kind || '') + number('ductBends', 'Bögen (je 90°)', 'Schlauch', duct.bends, 0, 12, 'üblich 2'), 'data-air-duct-fields');
}
/* Adds what was entered to the setup. read: number of a field or null. */
function ductRead(air, input, read) {
  const known = values => Object.fromEntries(Object.entries(values).filter(([, value]) => value != null && value !== ''));
  const duct = known({size: read('ductSize'), length: read('ductLength'), bends: read('ductBends'), kind: input.ductKind}), filter = input.carbon ? {none: true} : known({flow: read('carbonFlow'), loss: read('carbonLoss')});
  if (Object.keys(duct).length) air.duct = duct; if (Object.keys(filter).length) air.filter = filter;
}
