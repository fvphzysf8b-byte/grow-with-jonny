/* Runs the air model beside the page and sends pictures, started by tent3d-air.js and room3d.js. */
importScripts(`tent3d-air-model.js${location.search}`, `tent3d-air-tent.js${location.search}`, `room3d-model.js${location.search}`);
let job = null, token = 0, last = 0, S = null;
const send = (kind, data, moves) => postMessage({kind, token, ...data}, moves || []);
function show(state, note) { const at = performance.now(); if (at - last < 140) return; last = at; const p = AirModel.picture(state); send('picture', {...p, note}, [p.flow.buffer, p.value.buffer, p.ways.line.buffer]); }
/* A job is a generator, so new wishes get through between the steps. */
function work(generator, id) {
  token = id; job = generator;
  const go = () => { if (job !== generator) return; const end = performance.now() + 40; let step; do step = generator.next(); while (!step.done && performance.now() < end); if (!step.done) setTimeout(go, 0); };
  go();
}

const flowers = tent => tent.phase === 'flower', first = (tent, form) => AirTent.start(tent, form, {T: tent.day.T, m: AirModel.vapor(tent.day.T, tent.day.rh)});
/* Shows the pictures of a fit and returns its result. */
function* watch(generator) { for (;;) { const step = generator.next(); if (step.done) return step.value; show(step.value, 'fit'); yield; } }

/* The tent as chosen on the page. measured: where everything is when the readings were taken, setup: what is being tried out. */
function* live({tent, setup, measured, now, checks = [], fit: known}) {
  const form = AirTent.shape(tent); let fit = known;
  S ||= first(tent, form);
  if (!fit) { fit = yield* watch(AirTent.fitDay(tent, form, measured, S)); send('fit', {fit}); }
  if (!now.light && !fit.nightAir) { yield* watch(AirTent.fitNight(tent, form, measured, S, fit)); send('fit', {fit}); }
  AirModel.setup(S, AirTent.config(tent, form, setup, fit, now));
  const reference = (now.light ? tent.day : tent.night) || {};
  const tell = done => {
    const leafChecks = done ? [reference, ...checks].flatMap(reading =>
      reading.point && Number.isFinite(reading.leafTemp) ?
        [{name: reading.name, date: reading.date, temperature: reading.leafTemp,
          vpd: AirModel.vpd(reading.T, reading.rh, reading.leafTemp),
          modeled: AirModel.leafClimate(S, reading.point)}] : []) : [];
    send('values', {
      checks: done ? checks.map(check => ({...check, modeled: AirModel.around(S, check.point, 20)})) : [],
      judge: AirModel.judge(S, flowers(tent)),
      leaf: done ? AirModel.leafClimate(S) : null,
      leafChecks,
      sensor: AirTent.referenceSample(S, reference, form.sensor),
      done,
    });
  };
  const end = S.t + 300; let told = 0;
  while (S.t < end) { AirModel.step(S, .12); show(S); if (performance.now() - told > 500) { told = performance.now(); tell(false); } yield; }
  last = 0; show(S); tell(true);
}
/* What would help: every way starts from the same air, moved to the mean it will have. */
function* help({tent, now, fit, ways}) {
  const form = AirTent.shape(tent), base = first(tent, form), before = AirTent.config(tent, form, ways[0].setup, fit, now), was = AirTent.mixed(base, before);
  AirModel.setup(base, before); while (base.t < 150) { AirModel.step(base); yield; }
  for (const way of ways) {
    const state = structuredClone(base), o = AirTent.config(tent, form, way.setup, fit, {...now, exhaust: way.exhaust ?? 1}), next = AirTent.mixed(state, o);
    AirTent.shift(state, next.T - was.T, next.m - was.m); AirModel.setup(state, o); const end = state.t + 80; while (state.t < end) { AirModel.step(state); yield; }
    send('way', {way: way.key, judge: AirModel.judge(state, flowers(tent))});
  }
  send('ways', {});
}
/* The room needs the fits of all tents that run. */
function* fits({tents}) {
  for (const {key, tent, setup} of tents) { const form = AirTent.shape(tent), fitting = AirTent.fitDay(tent, form, setup, first(tent, form)); let step; while (!(step = fitting.next()).done) yield; send('fit', {key, fit: step.value}); }
  send('fits', {});
}
/* Every change starts from the air that is there, moved to the mean it will have. */
function* room({plan, loads, base}) {
  const next = {T: base.seen.T, m: base.seen.m}; S ||= Object.assign(AirRoom.start(plan, base.seen), {at: next});
  const mean = AirRoom.mixed(plan, loads, S, base); AirTent.shift(S, mean.T - S.at.T, mean.m - S.at.m); S.at = mean; AirModel.setup(S, AirRoom.config(plan, loads, base));
  const end = S.t + 500; while (S.t < end) { AirModel.step(S, .25); show(S); yield; }
  last = 0; show(S); send('settled', {});
}
/* Room air and the air at the openings of every tent, for each way to vent. */
function* compare({plan, cases, base}) {
  const result = {};
  for (const [name, loads] of Object.entries(cases)) {
    const state = AirRoom.start(plan, base.seen), mean = AirRoom.mixed(plan, loads, state, base), o = AirRoom.config(plan, loads, base); AirTent.shift(state, mean.T - base.seen.T, mean.m - base.seen.m);
    AirModel.setup(state, o); while (state.t < 220) { AirModel.step(state, .25); yield; }
    const intake = {}; for (const tent of plan.tents) if (loads[tent.key]) { const list = AirRoom.ports(plan, tent, loads[tent.key].setup).intakes.map(at => AirModel.around(state, at, 25)), part = name => list.reduce((sum, at) => sum + at[name], 0) / list.length; intake[tent.key] = {T: part('T'), m: part('m')}; }
    result[name] = {...AirRoom.mean(state), fresh: o.fresh, intake};
  }
  send('compared', {result});
}
onmessage = ({data}) => work({live, help, fits, room, compare}[data.do](data), data.token);
