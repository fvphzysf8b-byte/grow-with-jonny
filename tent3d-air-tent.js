/* From the tent data to the air model: where lamp, exhaust, fan and plants are, and the fit to the last reading.
   Plain values only, no page elements. Also runs in the worker. */
const AirTent = (() => {
  const M = AirModel, {clamp} = M;
  /* Diameter and air speed of a usual clip fan. Example until the real ones are known. */
  const FAN = {r: 11, speed: 2.8};
  /* m³ per hour: more than the exhaust of a tent moves. Reached only when the readings do not fit together. */
  const MOST = 800;
  /* With the figures of the device: filter and hose only take away from it, so it is an upper limit and not the flow itself. */
  const limit = ({exhaust: {most, stage} = {}}) => most ? most * (stage || 100) / 100 : MOST;
  /* m/s from the figures: volume through the disc of the fan. Everything that was not entered is like FAN. */
  const fanSize = ({size} = {}) => size ? size / 2 : FAN.r;
  const fanSpeed = (own = {}) => (own.flow ? own.flow / 3600 / (Math.PI * (fanSize(own) / 100) ** 2) : FAN.speed) * (own.stage || 100) / 100 * (own.boost || 1);
  /* Share of the daytime evaporation while the lamp is off. Assumption, same as in the pot simulation. */
  const NIGHT = .15;
  const potSize = liters => { const R = Math.cbrt(liters * 1000 / (2 * Math.PI)); return {R, H: 2 * R}; };

  /* tent.individual contains the measured or estimated dimensions from the plant plan. The common geometry also supports example tents.
     stand: {x, z, w, d}, the part of the floor with the pots. lamps: {x, z, w, d, watt}. */
  function shape(tent) {
    const {H, stand} = tent, n = tent.individual?.length ?? tent.places.length, {R, H: potH} = potSize(tent.liters);
    const flower = tent.phase === 'flower', size = flower ? 1 : clamp(tent.canopy * 1.9, .12, .8), tall = tent.tall || 16 + 74 * size + (flower ? Math.min(18, tent.flowerDay * .6) : 0), reach = Math.min(Math.max(14, Math.sqrt(Math.min(.6, stand.w * stand.d / 1e4 / n)) * 50), 9 + 34 * size);
    const pots = tent.individual || tent.places.map(({x, z}) => ({x, z, R, H: potH}));
    const top = tent.individual ? Math.max(...pots.map(p => p.H + p.plantH)) : Math.min(potH + tall, H - 40);
    const bottom = tent.individual ? Math.min(...pots.map(p => p.H + p.plantH * .12)) : potH + (top - potH) * .12;
    const y = Math.min(H - 14, top + (tent.gap || 34));
    return {pots, size, tall: top - potH, reach, potH, R, top, bottom, lamps: tent.lamps.filter(lamp => lamp.watt > 0).map(lamp => ({...lamp, y})), sensor: {x: stand.x, y: Math.min(top, H - 20), z: stand.z}};
  }
  const plants = o => o.pots.map(pot => ({x: pot.x, z: pot.z, r: pot.plantR ?? o.reach, bottom: pot.plantH == null ? o.bottom : pot.H + pot.plantH * .12, top: pot.plantH == null ? o.top : pot.H + pot.plantH}));

  const HEIGHTS = {top: o => Math.min(o.top + 14, o.sensor.y + 14), tips: o => o.top - 14, low: o => o.potH + 14};
  /* Openings for fresh air. The front is where the door is. */
  const openings = ({W, D}, setup) => setup.in.map(key => ({frontLeft: {side: 'front', x: 26 - W / 2, z: D / 2}, frontMiddle: {side: 'front', x: 0, z: D / 2}, frontRight: {side: 'front', x: W / 2 - 26, z: D / 2}, sideLeft: {side: 'left', x: -W / 2, z: D * .22}, sideRight: {side: 'right', x: W / 2, z: D * .22}})[key]);
  /* Places the user can choose. setup: {in: [side], out, fans: [[place, height, own]], inlet: {y, w, h}, exhaust: {y, most, stage}}.
     own: {x, y, z, size, flow, stage, aim}, exact figures of a fan. Only what was entered is there. */
  const EXHAUST = {left: [-1, -1], middle: [0, -1], right: [1, -1], frontLeft: [-1, 1], frontRight: [1, 1]};
  const AIMS = {right: [1, 0, 0], left: [-1, 0, 0], front: [0, 0, 1], back: [0, 0, -1], up: [0, 1, 0], down: [0, -1, 0]};
  function place(tent, o, setup) {
    const {W, D, H} = tent, {inlet = {}, exhaust = {}} = setup, [side, end] = EXHAUST[setup.out], within = (value, usual, edge, most) => clamp(value ?? usual, edge, most - edge);
    /* In a corner it blows across the plants, in the middle of an end along the tent. */
    const spots = {left: [-1, 0], right: [1, 0], frontLeft: [-1, 1], frontRight: [1, 1], backLeft: [-1, -1], backRight: [1, -1]};
    const fan = (key, height, own = {}) => {
      const [a, b] = spots[key], x = within(own.x == null ? null : own.x + W / 2, a * (W / 2 - 16) + W / 2, 8, W) - W / 2, z = within(own.z == null ? null : own.z + D / 2, b * (D / 2 - 16) + D / 2, 8, D) - D / 2, y = within(own.y, HEIGHTS[height](o), 8, H);
      const aim = [-a * W * .3, height === 'top' ? o.top - 4 : y, -b * D * .12];
      const preset = AIMS[own.aim] || [aim[0] - x, aim[1] - y, aim[2] - z];
      const rad = Math.PI / 180;
      const yaw = Number.isFinite(own.yaw) ? own.yaw * rad : Math.atan2(preset[0], -preset[2]);
      const pitch = Number.isFinite(own.pitch) ? own.pitch * rad : Number.isFinite(own.yaw) ? 0 : Math.atan2(preset[1], Math.hypot(preset[0], preset[2]));
      const [dx, dy, dz] = Number.isFinite(own.yaw) || Number.isFinite(own.pitch)
        ? [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)] : preset;
      return {x, y, z, dx, dy, dz, r: fanSize(own), speed: fanSpeed(own)};
    };
    return {
      sink: {x: side * (W / 2 - 32), y: within(exhaust.y, H - 18, 12, H), z: end * (D / 2 - 26), w: 44, h: 24, d: 30}, inlets: openings(tent, setup).map(q => ({...q, y: within(inlet.y, 14, 5, H), w: inlet.w || 40, h: inlet.h || 26, share: 1 / setup.in.length})),
      fans: setup.fans.map(entry => fan(...entry)),
    };
  }

  /* All of it for one moment. fit: {flow, gram, vpd, air, nightAir}. now: {light, exhaust, shift, tent: the same tent with other lamps}. */
  function config(tent, o, setup, fit, now) {
    const p = place(tent, o, setup), air = now.light ? fit.air : fit.nightAir || fit.air, shift = now.shift || {T: 0, m: 0}, lit = now.tent || tent, share = lit.watt / tent.watt;
    return {flow: Math.max(12, fit.flow * now.exhaust), air: {T: air.T + shift.T, m: Math.max(1, air.m + shift.m)}, sinks: [p.sink], inlets: p.inlets, fans: p.fans, lamps: now.light ? shape(lit).lamps : [], watt: now.light ? lit.watt : 0, gram: fit.gram * (now.light ? NIGHT + (1 - NIGHT) * share : NIGHT), vpd: now.light ? fit.vpd : fit.nightVpd || fit.vpd};
  }
  /* Cells of 10 cm, larger ones in very large tents so the phone keeps up. */
  const start = (tent, o, air) => M.create({W: tent.W, D: tent.D, H: tent.H, plants: plants(o), solids: tent.individual?.map(p => ({x: p.x, z: p.z, w: p.w, d: p.d, h: p.H, radius: p.rect ? null : p.R})), start: air, fine: Math.max(10, Math.cbrt(tent.W * tent.D * tent.H / 6000))});

  /* Moves the whole field, so a new state does not take minutes to build up. */
  function shift(S, T, m) { for (const list of [S.T, S.meanT]) for (let c = 0; c < S.n; c++) list[c] += T; for (const list of [S.m, S.meanM]) for (let c = 0; c < S.n; c++) list[c] = Math.max(1, list[c] + m); }
  /* Mean state of a well mixed tent, to jump close to the result of a change. */
  function mixed(S, o) { const flow = o.flow / 3600; return {T: o.air.T + (o.watt - M.VAPOR * o.gram / 3600) / (M.HEAT * flow + M.wallArea(S) * M.WALL), m: o.air.m + o.gram / o.flow}; }

  /* The last reading in the tent and in the room are fixed. Searched: how much air the exhaust moves and how much water the plants give off. out: the air it blows out.
     In the dark only the incoming air is searched, because the exhaust was already found. A generator, so pictures can be shown meanwhile. */
  function referenceSample(S, reading, fallback) {
    if (reading.point) {
      const local = M.around(S, reading.point, 20);
      if (Number.isFinite(local.T)) return local;
    }
    return M.around(S, fallback);
  }

  function* fitDay(tent, o, setup, S) {
    const sample = () => referenceSample(S, tent.day, o.sensor);
    const seen = {T: tent.day.T, m: M.vapor(tent.day.T, tent.day.rh)}, air = {T: tent.room.T, m: M.vapor(tent.room.T, tent.room.rh)}, area = M.wallArea(S), most = limit(setup), measured = setup.exhaust?.measuredFlow;
    let out = {T: seen.T + .8, m: seen.m + .1}, more = 1; const fit = {air, vpd: M.vpd(tent.day.T, tent.day.rh)};
    for (let round = 0; round < 3; round++) {
      Object.assign(fit, M.balance({watt: tent.watt, area, air, seen, out})); const wanted = fit.gram; fit.gram *= more; fit.flow = measured ?? Math.min(most, fit.flow);
      M.setup(S, config(tent, o, setup, fit, {light: true, exhaust: 1}));
      for (let i = 0; i < (round ? 420 : 700); i++) { M.step(S); if (i % 6 === 0) yield S; }
      const here = sample(), there = M.outlet(S); shift(S, seen.T - here.T, seen.m - here.m);
      more = clamp(more * wanted / Math.max(1, S.given), .4, 3);
      out = {T: seen.T + there.T - here.T, m: seen.m + there.m - here.m};
    }
    /* Then without jumps, until the reading stays where it is: too warm means more air, too moist means less water. */
    for (let round = 0; round < 7; round++) {
      for (let i = 0; i < 400; i++) { M.step(S); if (i % 6 === 0) yield S; }
      const here = sample(), part = clamp(1 + .8 * (here.T - seen.T) / Math.max(1, seen.T - air.T), .8, 1.25); fit.miss = {T: here.T - seen.T, rh: here.rh - tent.day.rh};
      if (round > 1 && Math.abs(fit.miss.T) < .2 && Math.abs(fit.miss.rh) < 1.2) break;
      const flow = measured ?? Math.min(most, fit.flow * part); fit.gram *= flow / fit.flow * clamp((seen.m - air.m) / Math.max(.2, here.m - air.m), .8, 1.25); fit.flow = flow; M.setup(S, config(tent, o, setup, fit, {light: true, exhaust: 1}));
    }
    fit.out = M.outlet(S); return fit;
  }
  function* fitNight(tent, o, setup, S, fit) {
    if (!tent.night) { fit.nightAir = {T: fit.air.T - .5, m: fit.air.m}; fit.nightVpd = fit.vpd; fit.nightGuess = true; return fit; }
    const sample = () => referenceSample(S, tent.night, o.sensor);
    const seen = {T: tent.night.T, m: M.vapor(tent.night.T, tent.night.rh)}; fit.nightAir = {T: seen.T, m: seen.m - .3}; fit.nightVpd = M.vpd(tent.night.T, tent.night.rh);
    for (let round = 0; round < 3; round++) {
      const now = sample(); shift(S, seen.T - now.T, seen.m - now.m);
      M.setup(S, config(tent, o, setup, fit, {light: false, exhaust: 1}));
      for (let i = 0; i < 450; i++) { M.step(S); if (i % 6 === 0) yield S; }
      const here = sample(); fit.nightAir = {T: fit.nightAir.T + seen.T - here.T, m: Math.max(1, fit.nightAir.m + seen.m - here.m)};
    }
    return fit;
  }

  return {shift, mixed, referenceSample, shape, place, config, start, fitDay, fitNight, openings, limit, fanSize, fanSpeed, FAN, EXHAUST};
})();
