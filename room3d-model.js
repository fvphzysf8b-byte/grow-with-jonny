/* The whole grow room for the air model: tents as closed boxes that draw air in, blow it out and give off heat.
   Plain values only, no page elements. Also runs in the worker. Background: docs/klima-3d.md */
const AirRoom = (() => {
  const M = AirModel, {clamp} = M;
  /* Heat through the walls of the room, W per m² and K. Assumption. */
  const WALL = 1.2;
  /* m³ per hour that a room always exchanges, so moisture cannot pile up without end. */
  const LEAST = 20;

  /* From a place inside a tent to the room. turn in degrees, like rotation.y in three.js. */
  const world = (tent, [x, y, z]) => { const a = tent.turn * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return {x: tent.x + x * c + z * s, y, z: tent.z - x * s + z * c}; };
  const foot = tent => { const across = tent.turn % 180 !== 0; return {x: tent.x, z: tent.z, w: across ? tent.D : tent.W, d: across ? tent.W : tent.D, h: tent.H}; };
  /* Where a tent draws its air and where an exhaust without shaft blows, just outside of it.
     An opening right at a wall of the room draws its air around the front corner. */
  function ports(plan, tent, setup) {
    const away = {front: [0, 14], left: [-14, 0], right: [14, 0]}, side = AirTent.EXHAUST[setup.out][0] * (tent.W / 2 - 30), inside = ({x, z}) => Math.abs(x) < plan.W / 2 - 5 && Math.abs(z) < plan.D / 2 - 5;
    const within = at => ({...at, x: clamp(at.x, 10 - plan.W / 2, plan.W / 2 - 10), z: clamp(at.z, 10 - plan.D / 2, plan.D / 2 - 10)});
    const intake = q => { const at = world(tent, [q.x + away[q.side][0], 20, q.z + away[q.side][1]]); return within(inside(at) ? at : world(tent, [Math.sign(q.x) * (tent.W / 2 - 12), 20, tent.D / 2 + 14])); };
    return {intakes: AirTent.openings(tent, setup).map(intake), out: within(world(tent, [side, tent.H - 18, tent.D / 2 + 14]))};
  }

  /* plan: {W, D, H, door: {x, w, gap}, tents: [{key, x, z, turn, W, D, H}]}. gap: a curtain hangs in the door and leaves so many cm above the floor.
     loads per key: {setup, flow, lost, outT, outM, vent: 'shaft' | 'room'}. base: {air: at the door, around: behind the walls, mix: m³/h that the door exchanges on top}. */
  function config(plan, loads, base) {
    const {door, equipment = []} = plan, sinks = [], blows = [], heats = []; let flow = 0;
    for (const tent of plan.tents) {
      const load = loads[tent.key]; if (!load) continue;
      const {w, d} = foot(tent), {intakes, out} = ports(plan, tent, load.setup); if (load.lost > 0) heats.push({x: tent.x, y: tent.H / 2, z: tent.z, w: w + 40, h: tent.H + 40, d: d + 40, watt: load.lost});
      for (const intake of intakes) sinks.push({...intake, w: 44, h: 36, d: 40, flow: load.flow / intakes.length});
      if (load.vent === 'shaft') flow += load.flow; else blows.push({...out, w: 40, h: 36, d: 40, flow: load.flow, T: load.outT, m: load.outM});
    }
    if (base.mix) sinks.push({x: door.x, y: 180, z: plan.D / 2 - 8, w: door.w, h: 40, d: 18, flow: base.mix});
    const all = sinks.reduce((sum, sink) => sum + sink.flow, 0), opening = door.gap ? {y: door.gap / 2, h: door.gap} : base.mix ? {y: 75, h: 150} : {y: 100, h: 200};
    const fans = equipment.filter(item => item.kind === 'circ' && item.flow > 0).map(item => {
      const angle = (item.turn || 0) * Math.PI / 180, dx = Math.sin(angle), dz = Math.cos(angle);
      const r = Math.max(5, Math.min(item.w, item.h) * .35), offset = item.d / 2 + 8;
      return {x: clamp(item.x + dx * offset, 6 - plan.W / 2, plan.W / 2 - 6),
        y: (item.y || 0) + item.h * .68, z: clamp(item.z + dz * offset, 6 - plan.D / 2, plan.D / 2 - 6), dx, dy: 0, dz, r,
        speed: Math.min(7, item.flow / 3600 / (Math.PI * (r / 100) ** 2))};
    });
    return {flow: all, fans, air: base.air, wall: WALL, around: base.around, sinks: sinks.map(sink => ({...sink, share: sink.flow / all})), blows, heats, fresh: flow, inlets: [{side: 'front', x: door.x, w: door.w, ...opening, share: (flow + base.mix) / all}]};
  }
  const deviceFoot = item => ({...foot({...item, W: item.w, D: item.d, H: item.h, turn: item.turn || 0}), y: item.y || 0});
  const start = (plan, air) => M.create({W: plan.W, D: plan.D, H: plan.H, fine: 17, solids: [...plan.tents.map(foot), ...(plan.equipment || []).map(deviceFoot)], start: air});
  function gains(plan, loads, seen) {
    let watt = 0, gram = 0, flow = 0;
    for (const tent of plan.tents) { const load = loads[tent.key]; if (!load) continue; watt += load.lost; if (load.vent === 'shaft') flow += load.flow; else { watt += load.flow / 3600 * M.HEAT * (load.outT - seen.T); gram += load.flow * (load.outM - seen.m); } }
    return {watt, gram, flow};
  }
  /* Air at the door and in the room are measured. Searched: how cold it is behind the walls (from the heat) and how much an open door exchanges (from the vapour).
     Behind a curtain the exhausts only pull air in, nothing flows back, so there the vapour is only compared. */
  function fit(plan, loads, S, seen, air) {
    const {watt, gram, flow} = gains(plan, loads, seen), all = Math.max(LEAST, plan.door.gap ? flow : clamp(gram / Math.max(.1, seen.m - air.m), flow, flow + 400));
    return {air, seen, mix: all - flow, around: seen.T - (watt - all / 3600 * M.HEAT * (seen.T - air.T)) / (M.wallArea(S) * WALL)};
  }
  /* Mean room air after a change, before the flow is calculated. */
  function mixed(plan, loads, S, base) {
    const {watt, gram, flow} = gains(plan, loads, base.seen), all = Math.max(LEAST, flow + base.mix), walls = M.wallArea(S) * WALL, carry = all / 3600 * M.HEAT;
    return {T: (watt + carry * base.air.T + walls * base.around) / (carry + walls), m: base.air.m + gram / all};
  }
  function mean(S) { let T = 0, m = 0, n = 0; for (let c = 0; c < S.n; c++) if (!S.solid[c]) { T += S.meanT[c]; m += S.meanM[c]; n++; } return {T: T / n, rh: M.humid(T / n, m / n)}; }
  return {world, foot, deviceFoot, ports, config, start, fit, mixed, mean};
})();
