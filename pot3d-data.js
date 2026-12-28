/* The own pots in 3D, part 1: what the tent, the feeds, the lamp and the climate say, and the calculation from it.
   Reads entries only, nothing is saved. Sources, assumptions and the calibration: docs/topf-3d.md */

const POT_DAYS = 42, POT_AHEAD = 28, POT_TUNE_DAYS = 21, POT_TREND_DAYS = 14, POT_TREND_AHEAD = 8;
const POT_HOUR = 36e5;
/* Smallest pot the calculation can follow in a reasonable time. */
const POT_MIN = 2;
/* Share of a feed that runs off and how much salt the plants take compared with the assumption. The pair that explains the measured drain EC best is used. */
/* Told by the user: about 3 L for each 11 L pot at every feed, 15 % of it runs off. */
const POT_POUR = 3 / 11, POT_RUNOFF = .15;
const POT_TUNES = [POT_RUNOFF, .1, .2].flatMap(share => [1, .7, .4, .15, 1.4].map(uptake => [share, uptake]));
/* Water use per m² of closed canopy: liters per MJ of lamp power, and per hour and kPa of VPD.
   Set so that 250 W/m² over 12 hours at VPD 1.2 use 5 L, the middle of COCO_USE. */
const POT_LIGHT_USE = .29, POT_AIR_USE = .13, POT_NIGHT = .15, POT_WATTS = 250;
/* A fan that moves the air around the leaves raises the part that depends on the air. */
const POT_FAN = 1.1;
/* Evaporation from the coco in cm per day and kPa, and the largest canopy of one plant in m². */
const POT_SURFACE = .05, POT_CANOPY = .6;
/* EC in mS/cm around which the plants start to drink less. */
const POT_TOLERANCE = 3.5;

/* Share of the full canopy by phase and week. */
function potCanopy(phase, week) {
  if (phase === 'flower') return [.55, .75, 1, 1, 1, 1, 1][week - 1] ?? .8;
  if (phase === 'veg') return [.15, .23, .31][week - 1] ?? .4;
  return .06;
}

const potMs = date => new Date(date.length > 10 ? date : date + 'T12:00').getTime();
const potMean = list => list.length ? list.reduce((sum, value) => sum + value, 0) / list.length : null;
const potTents = () => envs().filter(isPotTent);
/* Only coco: the measured water values belong to it. */
const isPotTent = env => env.kind !== 'dry' && !isDomeEnv(env) && (!env.medium || env.medium === 'Coco');

/* Everything the calculation needs as plain values. Times are hours since the start of the first day. EC in µS/cm. */
/* Some pots of a tent may have been flushed, others not. The one with the highest drain EC speaks for the tent. */
function potMain(env) {
  const plants = growingPlants(env.id), latest = new Map();
  for (const log of all('log')) if (isFeed(log) && log.date <= nowLocal()) for (const id of log.plantIds || []) { const seen = latest.get(id) || latest.set(id, {}).get(id); if (!(seen.date > log.date)) { seen.date = log.date; seen.flush = isFlush(log); } if (log.water?.rec != null && !(seen.at > log.date)) { seen.at = log.date; seen.rec = log.water.rec; } }
  const salt = plant => { const seen = latest.get(plant.id); return !seen || seen.flush && seen.date > seen.at ? 0 : seen.rec || 0; };
  return plants.reduce((most, plant) => !most || salt(plant) > salt(most) ? plant : most, null);
}
function potData(env, plantId, now = Date.now()) {
  const plants = growingPlants(env.id), plant = plants.find(item => item.id === plantId) || potMain(env);
  if (!plant) return {missing: ['plants']};
  const volume = potVolume(env), liters = tentPotLiters(plant, volume.size), area = tentArea(env), missing = [];
  const choices = plants.map(item => ({id: item.id, name: item.name, pot: tentPotLiters(item, volume.size)}));
  if (!area) missing.push('area');
  if (!liters) missing.push('pot');
  const today = ymd(new Date(now)), oldest = addDays(today, -POT_DAYS), stamp = nowLocal();
  const logs = all('log').filter(log => (log.plantIds || []).includes(plant.id) && log.date <= (ymd() === today ? stamp : today + 'T23:59')).sort((a, b) => a.date.localeCompare(b.date));
  const repotted = logs.filter(log => (log.acts || []).includes('transplant')).at(-1)?.date || '';
  const feeds = logs.filter(log => isFeed(log) && log.date.slice(0, 10) >= oldest && log.date >= repotted), known = feeds.filter(log => feedEc(log) != null);
  if (!known.length) missing.push('feeds');
  if (missing.length) return {missing, plant: plant.id, plants: choices};

  const plan = planOf(env), usual = known.filter(log => !isFlush(log)).at(-1) || known.at(-1), tapDefault = waterEc(plan) ?? DEF_ECIN, assumed = [];
  /* The first drain reading tells how much salt is in the pot. Freshly repotted coco starts with the first feed. */
  const fresh = repotted.slice(0, 10) >= oldest, first = fresh ? feeds[0] : feeds.find(log => log.water?.rec != null) || feeds[0], start = potMs(first.date), midnight = new Date(start).setHours(0, 0, 0, 0);
  const hour = ms => (ms - midnight) / POT_HOUR;
  let lastEc = feedEc(first) ?? feedEc(known[0]);
  const events = feeds.filter(log => log.date >= first.date).map(log => {
    const flush = isFlush(log), ec = feedEc(log) ?? (flush ? flushMixOf(env, log.water?.ecin ?? tapDefault).ec : null) ?? lastEc;
    if (feedEc(log) == null && !assumed.includes('ec')) assumed.push('ec');
    if (!flush) lastEc = ec;
    return {t: hour(potMs(log.date)), ec, tap: Math.min(ec, log.water?.ecin ?? tapDefault), flush, rec: log.water?.rec ?? null, given: log.water?.amount > 0 ? log.water.amount : null, id: log.id};
  });
  // Recent ordinary feed and drain volumes must refer to the same plant and event.
  const runoff = feeds.filter(log => !isFlush(log) && (log.plantIds || []).length === 1 && log.date.slice(0, 10) >= addDays(today, -POT_TUNE_DAYS))
    .flatMap(log => {
      const {amount, runoff} = log.water || {};
      return amount > 0 && runoff != null && runoff >= 0 && runoff <= amount * .4 ? [runoff / amount] : [];
    }).sort((a, b) => a - b);
  const runoffShare = runoff.length ? (runoff[Math.floor((runoff.length - 1) / 2)] + runoff[Math.floor(runoff.length / 2)]) / 2 : null;
  if (!fresh && first.water?.rec == null) assumed.push('start');

  const hours = lightHours(env) ?? (curPhase(plant).k === 'flower' ? 12 : 18), on = env.lightOn ? env.lightOn.split(':').reduce((sum, part) => sum * 60 + Number(part), 0) / 60 : 6;
  if (lightHours(env) == null || !env.lightOn) assumed.push('light');

  /* Climate of each day, lights on and off: the readings of three days around it, otherwise the mean of all, otherwise the target range. */
  const readings = logsOfEnv(env.id).filter(log => log.env && log.env.measurePoint?.role !== 'check' && log.envId === env.id && (log.env.temp != null || log.env.rh != null) && log.date.slice(0, 10) >= addDays(oldest, -7) && log.date <= stamp)
    .map(log => ({t: hour(potMs(log.date)), temp: log.env.temp, rh: log.env.rh, light: climateLightState(log) || 'on'})).sort((a, b) => a.t - b.t);
  const target = TARGET[curPhase(plant).k] || TARGET.veg, value = (key, light, t) => {
    const has = readings.filter(item => item[key] != null), near = has.filter(item => Math.abs(item.t - t) <= 84);
    return potMean((near.some(item => item.light === light) ? near.filter(item => item.light === light) : near.length ? near : has.some(item => item.light === light) ? has.filter(item => item.light === light) : has).map(item => Number(item[key])));
  };
  if (!readings.some(item => item.temp != null) || !readings.some(item => item.rh != null)) assumed.push('climate');
  const nowHour = hour(now), days = Math.ceil(nowHour / 24) + POT_AHEAD + 2, recent = Math.min(nowHour, readings.at(-1)?.t ?? nowHour);
  let lampAssumed = false; const fan = (env.equipment || []).some(item => item.type === 'circ'), share = Math.min(POT_CANOPY, area / plants.length);
  const calendar = Array.from({length: days}, (_, index) => {
    const date = addDays(ymd(new Date(midnight + 12 * POT_HOUR)), index), t = Math.min(index * 24 + 12, recent), age = phaseAt(plant, date), begun = plant.phases?.[age.k];
    const lamp = envWattOn(env, date > today ? today : date);
    if (!lamp || lamp.assumed) lampAssumed = true;
    const air = light => ({temp: value('temp', light, t) ?? (target.t[0] + target.t[1]) / 2, rh: value('rh', light, t) ?? (target.h[0] + target.h[1]) / 2});
    return {canopy: potCanopy(age.k, begun ? Math.max(1, Math.floor(dayDiff(begun, date) / 7) + 1) : 1), watts: lamp?.w ?? POT_WATTS * area, on: air('on'), off: air('off')};
  });
  if (lampAssumed) assumed.push('lamp');

  /* Continue like in the last weeks: same distance, same time of day, same mix. */
  const dates = [...new Set(feeds.map(log => log.date.slice(0, 10)))].slice(-6);
  const gap = dates.length > 1 ? Math.max(1, Math.round(dayDiff(dates[0], dates.at(-1)) / (dates.length - 1))) : 2;
  if (dates.length < 2) assumed.push('gap');
  const last = events.at(-1), goal = flowerTarget(plant), end = goal && !goal.reached ? Math.min(POT_AHEAD, dayDiff(today, goal.date)) : POT_AHEAD;
  /* Liters per pot at a usual feed: the entered amounts, otherwise what the user told. */
  const poured = events.filter(event => event.given && !event.flush).slice(-6).map(event => event.given), pour = potMean(poured) ?? POT_POUR * Math.max(POT_MIN, liters);
  /* Flowering plants drink what the usual feed leaves in the pot. This scales the use calculated from lamp and climate. */
  const day0 = Math.floor(nowHour / 24), calculated = potMean(Array.from({length: Math.min(14, day0 + 1)}, (_, back) => Array.from({length: 24}, (_, h) => potNeed({days: calendar, hours, on, fan, area, share}, (day0 - back) * 24 + h).plant).reduce((sum, value) => sum + value, 0) / 1000));
  const thirst = curPhase(plant).k === 'flower' && dates.length > 1 && calculated ? PotModel.clamp(pour * (1 - (runoffShare ?? POT_RUNOFF)) / gap / calculated, .4, 1.3) : 1;
  const tent = tentSpace(env), layout = tentPlantLayout(env, tent, plants);
  return {
    thirst, pour, poured: events.filter(event => event.given).length, env: env.id, name: env.name, plant: plant.id, plants: choices,
    midnight, start: hour(start), now: nowHour, end: nowHour + Math.max(7, end) * 24, liters: Math.max(POT_MIN, liters), potKnown: !!potLiters(plant.pot), area, share,
    events, runoffShare, startEc: fresh ? events[0].ec : first.water?.rec ?? events[0].ec, fresh, on, hours, days: calendar, fan,
    gap, ec: feedEc(usual), tap: Math.min(feedEc(usual), usual.water?.ecin ?? tapDefault), feedHour: last.t % 24, limit: flushLimit(plan), raised: DRAIN_RAISED, flushEc: flushMixOf(env).ec ?? Math.round(tapDefault + FLUSH_FEED), flushNow: drainState(env, logs.filter(log => log.date.slice(0, 10) >= addDays(today, -DRAIN_DAYS)).reverse())?.state === 'flush',
    tent, layout, domes:tentDomes(env,tent), lampGap: tentLayoutLampGap(layout) ?? tentLampDistance(env).value ?? 34, door: tentDoor(env, tent.width), stand: tentPots(env, tent.width, tent.depth), tone: envTone(env),
    gear: (env.equipment || []).map(item => item.type), lamps: tentLamps(env, tent.width, tent.depth), phase: curPhase(plant).k, flowerDay: goal?.day || 0, flowerStart: goal?.start || '', drainPh: logs.filter(log => log.water?.rph != null && log.date >= oldest && log.date >= repotted).at(-1)?.water.rph ?? null, readings: events.filter(event => event.rec != null).length, climateCount: readings.length, assumed,
  };
}

/* ---------- Calculation ---------- */

const potLight = (data, t) => ((t - data.on) % 24 + 24) % 24 < data.hours;
/* What plant and coco take from one pot at this moment: cm³ per hour, cm per hour. change: own values of the player. */
function potNeed(data, t, change = {}) {
  const day = data.days[PotModel.clamp(Math.floor(t / 24), 0, data.days.length - 1)], light = potLight(data, t) && change.light !== 0, air = light ? day.on : day.off;
  const vpd = Math.max(.05, PotModel.vpd(air.temp + (change.temp || 0), PotModel.clamp(air.rh + (change.rh || 0), 5, 100))), wind = data.fan ? POT_FAN : 1;
  const perArea = light ? POT_LIGHT_USE * day.watts * (change.light ?? 1) / data.area * .0036 + POT_AIR_USE * vpd * wind : POT_NIGHT * POT_AIR_USE * vpd * wind;
  return {plant: perArea * day.canopy * data.share * 1000 * (data.thirst ?? 1), surface: POT_SURFACE * vpd * wind / 24, vpd};
}

/* Picture of one moment for the 3D view and the values next to it. */
function potFrame(S) {
  const {N} = PotModel, wet = new Float32Array(N), ec = new Float32Array(N), up = new Float32Array(N);
  for (let k = 0; k < N; k++) { wet[k] = S.th[k]; ec[k] = PotModel.ec(S, k); up[k] = S.up[k] / S.V[k]; }
  return {t: S.t, wet, ec, up, root: PotModel.rootEc(S) * 1000, bottom: PotModel.bottomEc(S) * 1000, water: PotModel.water(S) / 1000, full: S.full / 1000, pour: S.pour ? 1 : 0, drain: S.running || 0, ratio: S.ratio};
}

const POT_FINE = [.02, .05, .08, .12, .16, .22, .3, .45, .7, 1.1, 2, 3];
/* Runs one pot through its feeds. follow: move the salt to each measured drain EC, keep: collect the pictures. A generator, so the page stays usable. */
function* potRun(data, S, {to, events, share, change, follow, trend = 1, keep}) {
  const frames = [], drains = [], errors = [], {clamp} = PotModel;
  let index = events.findIndex(event => event.t >= S.t - 1e-6), open = null, fine = [], next = S.t, count = 0;
  if (index < 0) index = events.length;
  const close = () => {
    const event = open; open = null;
    const ec = (PotModel.drainEc(S) ?? PotModel.bottomEc(S)) * 1000;
    drains.push({t: event.t, ec, rec: event.rec ?? null, own: event.ec, flush: !!event.flush, out: S.eventW / 1000, amount: event.amount, id: event.id});
    if (!follow) { if (trend !== 1 && !event.flush && event.t < data.now + POT_TREND_DAYS * 24) PotModel.adjust(S, trend); return; }
    if (event.rec == null) return;
    const move = clamp(Math.pow(event.rec / ec, .8), .4, 2.5);
    errors.push(Math.abs(ec - event.rec));
    PotModel.adjust(S, move);
  };
  while (S.t < to - 1e-6) {
    if (index < events.length && S.t >= events[index].t - 1e-6) {
      if (open) close();
      const event = events[index++], missing = Math.max(0, S.full - PotModel.water(S)), flushed = FLUSH_SHARE.reduce((sum, value) => sum + value, 0) / 2 * S.liters * 1000;
      event.amount = (event.given ? event.given * 1000 : event.flush ? Math.max(flushed, missing * 1.3) : Math.max(40, missing) / (1 - share)) / 1000;
      PotModel.pour(S, event.amount * 1000, (event.ec - event.tap) / 1000, event.tap / 1000, event.flush ? .6 : .15);
      open = event; fine = POT_FINE.map(offset => event.t + offset); next = S.t;
    }
    if (keep && S.t >= next - 1e-6) { frames.push(potFrame(S)); while (fine.length && fine[0] <= S.t + 1e-6) fine.shift(); next = fine.length ? fine[0] : S.t + 3; }
    const until = Math.min(to, index < events.length ? events[index].t : to, open ? open.t + 3 : to, keep ? next : to);
    if (until > S.t + 1e-7) PotModel.step(S, until - S.t, potNeed(data, S.t, change), POT_TOLERANCE); else S.t = until;
    if (open && S.t >= open.t + 3 - 1e-6) close();
    if (++count % 30 === 0) yield;
  }
  if (keep) frames.push(potFrame(S));
  return {S, frames, drains, error: potMean(errors)};
}
const potStart = (data, roots, uptake = 1, from = data.start, ec = data.startEc) => {
  const tap = Math.min(ec * .5, data.tap), S = PotModel.create({liters: data.liters, roots, start: (ec - tap) / 1000, tap: tap / 1000, uptake});
  S.t = from; return S;
};

/* Past: find the drain share that explains the readings best, then follow them up to now. */
function* potPast(data, roots) {
  const from = Math.max(data.start, data.now - POT_TUNE_DAYS * 24), first = data.events.find(event => event.t >= from && (event.rec != null || from === data.start));
  const compared = first ? data.events.filter(event => event.t > first.t && event.rec != null).length : 0;
  let share = data.runoffShare ?? POT_RUNOFF, uptake = 1, best = Infinity, tuned = false;
  if (compared) for (const [part, factor] of data.runoffShare == null ? POT_TUNES : POT_TUNES.slice(0, 5).map(([, factor]) => [data.runoffShare, factor])) {
    const run = yield* potRun(data, potStart(data, roots, factor, first.t, first === data.events[0] ? data.startEc : first.rec), {to: data.now, events: data.events.map(event => ({...event})), share: part, follow: true});
    /* Close results: rather stay with the assumption. */
    const error = run.error == null ? Infinity : run.error * (1 + .15 * Math.abs(Math.log(factor)));
    if (error < best) { best = error; share = part; uptake = factor; tuned = true; }
  }
  const past = yield* potRun(data, potStart(data, roots, uptake), {to: data.now, events: data.events.map(event => ({...event})), share, follow: true, keep: true});
  const trend = yield* potTrend(data, past, share);
  return {...past, share, uptake, trend, tuned, compared: past.drains.filter(drain => drain.rec != null).length - (data.fresh ? 0 : 1)};
}

/* A rise or fall in the last readings goes on for a while in the forecast, even where the calculation alone would level off. Returns the push for each feed. */
function* potTrend(data, past, share) {
  const flushed = past.drains.findLastIndex(drain => drain.flush), late = past.drains.slice(flushed + 1).filter(drain => drain.rec != null && drain.t > data.now - POT_TREND_DAYS * 24);
  if (late.length < 3) return 1;
  const t = potMean(late.map(drain => drain.t)), ec = potMean(late.map(drain => drain.rec)), slope = late.reduce((sum, drain) => sum + (drain.t - t) * (drain.rec - ec), 0) / late.reduce((sum, drain) => sum + (drain.t - t) ** 2, 0);
  const last = late.at(-1), events = potFeeds({...data, end: data.now + POT_TREND_AHEAD * 24 + data.gap * 24}); let trend = 1;
  for (let round = 0; round < 2; round++) {
    const run = yield* potRun(data, structuredClone(past.S), {to: data.now + POT_TREND_AHEAD * 24, events: events.map(event => ({...event})), share, trend}), end = run.drains.at(-1);
    if (!end) return 1;
    trend = PotModel.clamp(trend * Math.pow(Math.max(200, last.rec + slope * (end.t - last.t)) / end.ec, 1 / run.drains.length), .95, 1.15);
  }
  return trend;
}

/* Feeds to come: like before, with changes, and with a flush instead of feed number flushAt. */
function potFeeds(data, {gap = data.gap, ec = data.ec, flushAt = -1} = {}) {
  const last = data.events.at(-1), events = [];
  let t = last.t + gap * 24;
  if (t < data.now) { t = Math.floor(data.now / 24) * 24 + data.feedHour; if (t < data.now) t = data.now + 1; }
  for (let index = 0; t < data.end; index++, t += gap * 24) events.push(index === flushAt ? {t, ec: data.flushEc, tap: Math.min(data.flushEc, data.tap), flush: true} : {t, ec, tap: Math.min(ec, data.tap)});
  return events;
}
const potWeaker = data => Math.round((data.tap + (data.ec - data.tap) * .9) / 10) * 10;

/* How strongly salt may hold back nutrients, from the EC around the roots. The steps are an assumption, see docs/topf-3d.md. */
const POT_LOCKOUT = [3000, 6000];
const potLockout = root => root < POT_LOCKOUT[0] ? 0 : root < POT_LOCKOUT[1] ? 1 : 2;

/* One way to go on, with the first day above the limits. */
function* potAhead(data, past, way) {
  const events = potFeeds(data, way), copy = events.map(event => ({...event})), run = yield* potRun(data, structuredClone(past.S), {to: data.end, events, share: way.share ?? past.share, change: way.change, trend: Math.pow(past.trend, (way.gap || data.gap) / data.gap), keep: true});
  const feeds = run.drains.filter(drain => !drain.flush), over = drain => drain.ec - data.ec, limitOf = drains => drains.find(drain => !drain.flush && over(drain) > data.limit)?.t ?? null;
  /* The span: once with less and once with more salt taken up, and as uncertain as the readings showed. */
  const span = [], doubt = PotModel.clamp((past.error ?? 300) / data.ec / 3, .02, .06);
  if (way.key === 'same') for (const sign of [1, -1]) {
    const S = structuredClone(past.S); S.uptake *= 1 - .4 * sign;
    const edge = yield* potRun(data, S, {to: data.end, events: copy.map(event => ({...event})), share: past.share, trend: past.trend * (1 + sign * doubt)});
    span.push({drains: edge.drains, limitAt: limitOf(edge.drains)});
  }
  return {...way, ...run, events, span, limitAt: limitOf(run.drains), raisedAt: feeds.find(drain => over(drain) >= data.raised)?.t ?? null,
    peak: Math.max(...feeds.map(drain => drain.ec), 0), last: feeds.at(-1)?.ec ?? null, thirsty: Math.min(...run.frames.map(frame => frame.ratio))};
}

/* The ways worth comparing. The flush comes one feed before the limit would be passed. */
function* potWays(data, past, report = () => {}) {
  const ways = [], add = function* (way) { const done = yield* potAhead(data, past, way); ways.push(done); report(ways); return done; };
  const same = yield* add({key: 'same', title: 'So weiter wie bisher'});
  const more = Math.max(COCO_RUNOFF, past.share);
  if (past.share < .15) yield* add({key: 'runoff', title: 'Mehr Ablauf: 15–20 %', share: COCO_RUNOFF});
  if (data.gap > 1) yield* add({key: 'often', title: `${data.gap - 1 === 1 ? 'Jeden Tag' : `Alle ${data.gap - 1} Tage`} düngen, 15–20 % Ablauf`, gap: data.gap - 1, share: more});
  yield* add({key: 'weaker', title: '10 % schwächer, 15–20 % Ablauf', ec: potWeaker(data), share: more});
  if (same.limitAt != null || data.flushNow) {
    const index = data.flushNow ? 0 : Math.max(0, same.events.findIndex(event => event.t >= same.limitAt - 1e-6) - 1);
    yield* add({key: 'flush', title: 'Einmal spülen, dann 15–20 % Ablauf', flushAt: index, share: more});
  }
  return ways;
}
/* The smallest change that stays below the flush limit, otherwise the one with the lowest peak at the end. */
function potBest(data, ways) {
  if (data.flushNow) return ways.find(way => way.key === 'flush');
  const calm = ways.filter(way => way.limitAt == null);
  return calm.find(way => way.last - data.ec < data.raised) || calm.sort((a, b) => a.last - b.last)[0] || ways.find(way => way.key === 'flush') || ways[0];
}

/* Space colonization (Runions 2007): free spots in the coco pull the nearest root towards them. */
function potRoots(R, H, seed = 7) {
  const random = () => { seed = seed * 16807 % 2147483647; return seed / 2147483647; }, {clamp} = PotModel;
  const step = H / 30, reach = H * .3, eaten = step * 1.7, spots = [], nodes = [{x: 0, y: 0, z: 0, up: -1, w: 0}];
  for (let i = 0; i < 1100; i++) { const a = random() * 2 * Math.PI, r = Math.sqrt(random()) * R * .97, y = Math.pow(random(), 1.15) * H * .97; spots.push({x: r * Math.cos(a), y, z: r * Math.sin(a), n: 0, d: 1e9}); }
  const see = from => { for (const spot of spots) for (let n = from; n < nodes.length; n++) { const o = nodes[n], d = Math.hypot(spot.x - o.x, spot.y - o.y, spot.z - o.z); if (d < spot.d) { spot.d = d; spot.n = n; } } };
  see(0);
  for (let round = 0; round < 140 && spots.length && nodes.length < 2200; round++) {
    const pull = new Map();
    for (const spot of spots) if (spot.d < reach || round < 8) { const o = nodes[spot.n], v = pull.get(spot.n) || [0, 0, 0]; v[0] += (spot.x - o.x) / spot.d; v[1] += (spot.y - o.y) / spot.d; v[2] += (spot.z - o.z) / spot.d; pull.set(spot.n, v); }
    if (!pull.size) break;
    const from = nodes.length;
    for (const [n, v] of pull) {
      const o = nodes[n]; for (let i = 0; i < 3; i++) v[i] += (random() - .5) * .5;
      const l = Math.hypot(...v) || 1; let x = o.x + v[0] / l * step, z = o.z + v[2] / l * step; const y = clamp(o.y + v[1] / l * step, 0, H * .985), wall = Math.hypot(x, z) / (R * .985);
      if (wall > 1) { x /= wall; z /= wall; }
      nodes.push({x, y, z, up: n, w: 0});
    }
    see(from);
    for (let i = spots.length; i--;) if (spots[i].d < eaten) spots.splice(i, 1);
  }
  for (let n = nodes.length - 1; n > 0; n--) { const o = nodes[n]; o.w ||= 1; nodes[o.up].w += o.w; }
  for (const o of nodes) o.r = Math.pow(o.w, 1 / 2.5);
  return nodes;
}
function potRootShare(nodes, R, H) {
  const {NR, NZ, N} = PotModel, share = new Float64Array(N).fill(1.2);
  for (const o of nodes) share[Math.min(NZ - 1, Math.floor(o.y / H * NZ)) * NR + Math.min(NR - 1, Math.floor(Math.hypot(o.x, o.z) / R * NR))]++;
  return share;
}
