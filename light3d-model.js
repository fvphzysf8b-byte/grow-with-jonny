/* Light in the tent, part 1: how much of the lamp reaches each place. No DOM, runs in Node.
   Units: cm and watts. Origin: middle of the tent floor, x right, y up, z to the viewer.
   Every lamp is a field of small emitters that shine downwards. The walls are mirrors that swallow a part (image method).
   Sources, checks and assumptions: docs/licht-3d.md */
const LightModel = (() => {
  /* Light per watt (µmol/J) and reflection of the lining. Fitted or assumed, see the document. */
  const YIELD = 2.6, WALL = .75;
  /* What counts as 100 % in each phase. Only used inside, the page always shows percent. */
  const FULL = {seedling: 200, veg: 450, flower: 800};
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  /* Dimmed LEDs turn slightly more of the power into light: about 4 % at half power (Kusuma 2020, current droop). */
  const flux = lamp => lamp.on ? lamp.watt * (lamp.yield || YIELD) * (1 + .08 * (1 - clamp(lamp.watt / (lamp.max || lamp.watt || 1)))) : 0;
  /* Emitters of all lamps, mirrored at the four walls. Five numbers each: place, light, focus.
     Focus 1 is a bare LED (120°), 2.0 a lens with 90°. */
  function sources(tent, wall = tent.wall ?? WALL) {
    const {W, D, lamps} = tent, list = [], far = W > 1.5 * D ? 2 : 3;
    for (const lamp of lamps) {
      const light = flux(lamp), focus = lamp.focus || 1; if (!light) continue;
      const nx = Math.max(2, Math.round(lamp.w / 18)), nz = Math.max(2, Math.round(lamp.d / 18)), part = light / nx / nz;
      for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
        const x = lamp.x + ((i + .5) / nx - .5) * lamp.w, z = lamp.z + ((k + .5) / nz - .5) * lamp.d;
        for (let a = -far; a <= far; a++) for (let b = -3; b <= 3; b++) {
          const loss = wall ** (Math.abs(a) + Math.abs(b));
          if (!loss) continue;
          list.push(a * W + (a % 2 ? -x : x), lamp.y, b * D + (b % 2 ? -z : z), part * loss, focus);
        }
      }
    }
    return Float64Array.from(list);
  }
  /* Light on a flat spot at this place, in µmol per m² and second. LED chips shine like a dull surface (Lambert). */
  function at(list, x, y, z) {
    let sum = 0;
    for (let i = 0; i < list.length; i += 5) {
      const h = list[i + 1] - y; if (h <= 0) continue;
      const dx = list[i] - x, dz = list[i + 2] - z, r2 = dx * dx + dz * dz + h * h;
      const m = list[i + 4]; sum += m === 1 ? 2 * list[i + 3] * h * h / (r2 * r2) : (m + 1) * list[i + 3] * Math.pow(h * h / r2, (m + 1) / 2) / r2;
    }
    return sum / (2 * Math.PI) * 1e4;
  }
  /* Mean over the top of one plant. */
  function plant(list, pot) {
    let sum = 0; const r = pot.plantR * .6, y = pot.H + pot.plantH;
    for (let i = 0; i < 7; i++) sum += at(list, pot.x + (i ? r * Math.cos(i * Math.PI / 3) : 0), y, pot.z + (i ? r * Math.sin(i * Math.PI / 3) : 0));
    return sum / 7;
  }
  /* Percent of what this phase needs, over a grid. */
  function map(tent, y, nx, nz) {
    const list = sources(tent), out = new Float32Array(nx * nz), full = FULL[tent.phase];
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) out[k * nx + i] = at(list, ((i + .5) / nx - .5) * tent.W, y, ((k + .5) / nz - .5) * tent.D) / full * 100;
    return out;
  }
  // Optical depth k × LAI. Normal keeps the app's original contrast.
  const FOLIAGE = {open: 1.15, normal: 2.3, dense: 3.45};
  function shade(pot, x, y, foliage) {
    if (!(pot.plantH > 0 && pot.plantR > 0)) return 1;
    const depth = clamp((pot.H + pot.plantH - y) / pot.plantH);
    const cover = clamp((pot.plantR * 1.25 - Math.abs(pot.x - x)) / (pot.plantR * .5));
    return Math.exp(-(FOLIAGE[foliage] ?? FOLIAGE.normal) * depth * cover);
  }
  /* Upright cut through one row of pots. Leaves above swallow light, roughly: about a tenth is left at the bottom. */
  function slice(tent, z, top, nx, ny) {
    const list = sources(tent), out = new Float32Array(nx * ny), full = FULL[tent.phase], row = tent.pots.filter(pot => Math.abs(pot.z - z) < 1);
    for (let k = 0; k < ny; k++) for (let i = 0; i < nx; i++) {
      const x = ((i + .5) / nx - .5) * tent.W, y = (k + .5) / ny * top; let transmittance = 1;
      for (const pot of row) transmittance *= shade(pot, x, y, tent.foliage);
      out[k * nx + i] = at(list, x, y, z) / full * 100 * transmittance;
    }
    return out;
  }
  /* Relative light at each plant's centre, halfway down compared with its top. */
  function canopyReach(tent) {
    const list = sources(tent);
    let above = 0, within = 0;
    for (const pot of tent.pots) {
      if (!(pot.plantH > 0 && pot.plantR > 0)) continue;
      const y = pot.H + pot.plantH / 2;
      above += at(list, pot.x, pot.H + pot.plantH, pot.z);
      within += at(list, pot.x, y, pot.z) * shade(pot, pot.x, y, tent.foliage);
    }
    return above > 0 ? within / above : null;
  }
  function pots(tent) {
    const list = sources(tent), values = tent.pots.map(pot => plant(list, pot) / FULL[tent.phase] * 100), mean = values.reduce((a, b) => a + b, 0) / values.length;
    return {values, mean, min: Math.min(...values), max: Math.max(...values), even: Math.min(...values) / mean};
  }
  /* Share of the lamp light that arrives on the area at the plant tops, and what is left 40 cm further down without any leaves. */
  function reach(tent) {
    const list = sources(tent), {W, D} = tent, y = tent.canopy.top; let up = 0, down = 0; const nx = 12, nz = 8;
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) up += at(list, ((i + .5) / nx - .5) * W, y, ((k + .5) / nz - .5) * D) / nx / nz;
    const lamp = tent.lamps[0], near = at(list, lamp.x, y, lamp.z); down = at(list, lamp.x, y - 40, lamp.z);
    return {share: up * W * D / 1e4 / tent.lamps.reduce((sum, item) => sum + flux(item), 0), deep: down / near};
  }
  /* 0 far too little, 1 a bit low, 2 fits, 3 much, 4 too much. */
  const LEVELS = [45, 70, 130, 170];
  const level = percent => LEVELS.filter(edge => percent >= edge).length;
  const place = (tent, gap) => ({...tent, lamps: tent.lamps.map(lamp => ({...lamp, y: tent.canopy.top + gap}))});
  /* The distance where the darkest plant gains more than the average loses, without any plant getting too much. */
  function best(tent, from, to) {
    let found = null; const steps = [];
    for (let gap = from; gap <= to; gap += 5) { const r = pots(place(tent, gap)); steps.push({gap, ...r}); }
    for (const step of steps) { const score = step.min + Math.min(100, step.mean) - 3 * Math.max(0, step.max - 130); if (!found || score > found.score + .25) found = {...step, score}; }
    return {...found, steps};
  }
  return {YIELD, WALL, FULL, LEVELS, clamp, sources, at, plant, map, slice, canopyReach, pots, reach, flux, level, place, best};
})();
