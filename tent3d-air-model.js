/* Air, heat and moisture in one tent, calculated on a coarse grid of boxes.
   No page elements in here: runs in a worker and in the page.
   Units inside: m, s, °C, g/m³ of water vapour. Positions come in as cm, origin in the middle of the floor,
   x to the right, y up, z towards the viewer, like the tent in pot3d-scene.js. Sources, checks and assumptions: docs/klima-3d.md */
const AirModel = (() => {
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  /* Heat needed to warm 1 m³ of air by 1 K (J) and to evaporate 1 g of water (J). */
  const HEAT = 1206, VAPOR = 2450, G = 9.81;
  /* Heat passing the tent wall, W per m² and K. Two still air films and a thin cloth. Assumption. */
  const WALL = 3;
  /* Share of the lamp power that leaves the fixture as warm air. The rest is light, which ends as heat on leaves and floor. */
  const FIXTURE = .5;
  /* Air resistance of the leaves: drag coefficient, and leaf area per m³ in a dense canopy. */
  const DRAG = .2, LEAVES = 4;
  /* Mixing by swirls the grid cannot see: viscosity (SMALL · cell · shear)², Smagorinsky 1963. Warmth and vapour mix twice as well as momentum.
     SWIRL is the least mixing in calm air, m²/s. RUB is the friction of walls and floor. */
  const SMALL = .17, SWIRL = .0005, MIX = 2, RUB = .005, SWAY = .06, SAFE = 1.8;
  /* Air slower than this counts as standing. */
  const STILL = .1;

  const pressure = t => .6108 * Math.exp(17.27 * t / (t + 237.3));
  /* Water vapour of saturated air in g/m³. */
  const full = t => 2165 * pressure(t) / (t + 273.15);
  const humid = (t, w) => 100 * w / full(t), vapor = (t, rh) => full(t) * rh / 100;
  /* Same formula as the app: leaf 2 °C cooler than the air. */
  const vpd = (t, rh, leaf = t - 2) => Math.max(0, pressure(leaf) - pressure(t) * rh / 100);

  /* Diagnostic leaf energy balance. Energy in W/m² of modeled leaf area.
     Use the conductance curve from Botany and solve absorbed light = sensible + latent heat. */
  function leafEnergy(T, rh, wind, radiation, stomata) {
    const airPressure = pressure(T) * clamp(rh / 100);
    const boundary = .008 + .042 * Math.sqrt(Math.max(.03, wind));
    const sensible = HEAT * boundary * 2.15;
    const latent = HEAT / .066 * boundary * stomata / (boundary + stomata);
    const flux = leafT => latent * Math.max(0, pressure(leafT) - airPressure);
    // The lower bound subtracts the latent flux at air temperature. At the
    // upper bound, all absorbed light would go into sensible heat.
    let low = T - flux(T) / sensible, high = T + radiation / sensible;
    for (let i = 0; i < 16; i++) {
      const probe = (low + high) / 2;
      if (sensible * (probe - T) + flux(probe) > radiation) high = probe;
      else low = probe;
    }
    const temperature = (low + high) / 2;
    return {temperature, vpd: Math.max(0, pressure(temperature) - airPressure)};
  }

  /* Two assumed stomatal conductances bound each cell's illustrative result. */
  function leafClimate(S, point) {
    const cool = [], warm = [], lowVpd = [], highVpd = [];
    each(S, (c, x, y, z) => {
      if (S.solid[c] || S.leaf[c] <= .8) return;
      if (point && (Math.abs(x - point.x) > 20 || Math.abs(y - point.y) > 10 || Math.abs(z - point.z) > 20)) return;
      const T = S.meanT[c], rh = humid(T, S.meanM[c]), wind = S.meanS[c], radiation = S.leafRadiation[c];
      if (![T, rh, wind, radiation].every(Number.isFinite)) return;
      const open = leafEnergy(T, rh, wind, radiation, .010);
      const closed = leafEnergy(T, rh, wind, radiation, .0025);
      cool.push(open.temperature); warm.push(closed.temperature);
      lowVpd.push(open.vpd); highVpd.push(closed.vpd);
    });
    if (!cool.length) return null;
    const percentile = (values, at) => values.sort((a, b) => a - b)[Math.floor((values.length - 1) * at)];
    return {temperature: [percentile(cool, .03), percentile(warm, .97)],
      vpd: [percentile(lowVpd, .03), percentile(highVpd, .97)]};
  }

  /* box: {W, D, H} cm. fine: wanted edge of one cell in cm. */
  function create({W, D, H, solids = [], plants = [], fine = 10, start}) {
    const nx = Math.max(6, Math.round(W / fine)), ny = Math.max(6, Math.round(H / fine)), nz = Math.max(6, Math.round(D / fine)), n = nx * ny * nz;
    const hx = W / nx / 100, hy = H / ny / 100, hz = D / nz / 100, f = () => new Float32Array(n);
    const S = {nx, ny, nz, n, hx, hy, hz, W, D, H, t: 0,
      u: new Float32Array((nx + 1) * ny * nz), v: new Float32Array(nx * (ny + 1) * nz), w: new Float32Array(nx * ny * (nz + 1)),
      p: f(), T: f().fill(start.T), m: f().fill(start.m), solid: new Uint8Array(n), leaf: f(), leafRadiation: f(), nu: f(), heat: f(), wet: f(), sink: f(), wall: f(), blow: f(), blowT: f(), blowM: f(),
      meanT: f().fill(start.T), meanM: f().fill(start.m), meanS: f(), meanV: new Float32Array(3 * n), fans: [], inlets: [], air: {...start}};
    S.u2 = S.u.slice(); S.v2 = S.v.slice(); S.w2 = S.w.slice(); S.T2 = f(); S.m2 = f(); S.rhs = f();
    each(S, (c, x, y, z) => {
      if (solids.some(o => y >= (o.y || 0) && y < (o.y || 0) + o.h && (o.radius ? (x - o.x) ** 2 + (z - o.z) ** 2 < o.radius ** 2 : Math.abs(x - o.x) < o.w / 2 && Math.abs(z - o.z) < o.d / 2))) S.solid[c] = 1;
      /* Leaves: round bushes, open at the stem, dense at the top. */
      let a = 0;
      for (const o of plants) { const r = Math.hypot(x - o.x, z - o.z) / o.r, q = (y - o.bottom) / (o.top - o.bottom); if (q > 0 && q < 1 && r < 1.05) a += LEAVES * (.35 + .65 * q) * (1 - .45 * r * r); }
      S.leaf[c] = Math.min(LEAVES * 1.3, a);
    });
    masks(S); return S;
  }
  function each(S, use) {
    const {nx, ny, nz} = S; let c = 0;
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, c++) use(c, (i + .5) * S.hx * 100 - S.W / 2, (j + .5) * S.hy * 100, (k + .5) * S.hz * 100 - S.D / 2, i, j, k);
  }
  function cell(S, x, y, z) {
    const i = clamp(Math.floor((x + S.W / 2) / 100 / S.hx), 0, S.nx - 1), j = clamp(Math.floor(y / 100 / S.hy), 0, S.ny - 1), k = clamp(Math.floor((z + S.D / 2) / 100 / S.hz), 0, S.nz - 1);
    return i + S.nx * (j + S.ny * k);
  }
  /* Which faces of each cell are open to the next cell. */
  function masks(S) {
    const {nx, ny, nz, solid} = S, sx = nx, sz = nx * ny;
    S.open = [0, 1, 2, 3, 4, 5].map(() => new Uint8Array(S.n)); S.area = new Float32Array(S.n);
    each(S, (c, x, y, z, i, j, k) => {
      if (solid[c]) return;
      const next = [i > 0 && c - 1, i < nx - 1 && c + 1, j > 0 && c - sx, j < ny - 1 && c + sx, k > 0 && c - sz, k < nz - 1 && c + sz], size = [S.hy * S.hz, S.hx * S.hz, S.hx * S.hy];
      next.forEach((o, side) => { if (o !== false && !solid[o]) S.open[side][c] = 1; else if (o === false && side !== 2) S.area[c] += size[side >> 1]; });
    });
    S.openU = new Uint8Array(S.u.length); S.openV = new Uint8Array(S.v.length); S.openW = new Uint8Array(S.w.length);
    each(S, (c, x, y, z, i, j, k) => { if (S.open[1][c]) S.openU[i + 1 + (nx + 1) * (j + ny * k)] = 1; if (S.open[3][c]) S.openV[i + nx * (j + 1 + (ny + 1) * k)] = 1; if (S.open[5][c]) S.openW[i + nx * (j + ny * (k + 1))] = 1; });
    S.grids = {u: grid(S.openU, nx + 1, ny, nz, 0), v: grid(S.openV, nx, ny + 1, nz, 1), w: grid(S.openW, nx, ny, nz + 1, 2), c: grid(solid.map(a => 1 - a), nx, ny, nz, 3)};
    /* Tangential faces next to a wall or the floor. */
    S.rub = {}; for (const [key, own] of [['u', 0], ['v', 1], ['w', 2]]) { const g = S.grids[key]; S.rub[key] = new Float32Array(g.open.length); for (let q = 0; q < g.open.length; q++) if (g.open[q]) for (let a = 0; a < 3; a++) if (a !== own) { const at = spot(g.size, q)[a], size = [S.hx, S.hy, S.hz][a]; if (at === 0 || !g.open[q - g.stride[a]]) S.rub[key][q] += RUB / size; if (at === g.size[a] - 1 || !g.open[q + g.stride[a]]) S.rub[key][q] += RUB / size; } }
  }
  const spot = ([sx, sy], q) => [q % sx, (q / sx | 0) % sy, q / (sx * sy) | 0];
  /* One kind of value (faces of u, v, w or cells) with its neighbours. link: 1 next one exists, 2 the one before too, 4 the one after next too. */
  function grid(open, sx, sy, sz, own) {
    const size = [sx, sy, sz], stride = [1, sx, sx * sy], place = q => spot(size, q), g = {open, size, stride, own};
    g.link = size.map((most, a) => { const list = new Uint8Array(open.length), s = stride[a]; for (let q = 0; q < open.length; q++) { const at = place(q)[a]; if (at < most - 1 && (open[q] || open[q + s]) && (own < 3 || (open[q] && open[q + s]))) list[q] = 1 + (at > 0 && open[q - s] ? 2 : 0) + (at < most - 2 && open[q + 2 * s] ? 4 : 0); } return list; });
    g.drift = size.map(() => new Float32Array(open.length)); g.mix = size.map(() => new Float32Array(open.length)); g.sum = new Float32Array(open.length); g.faces = g.link.map(list => Int32Array.from([...list.keys()].filter(q => list[q]))); return g;
  }

  /* Openings, exhaust, fans, heat and water. Can be called again while the air keeps moving.
     flow: m³/h through the exhaust. inlets: {x,y,z,side,w,h}. sinks: {x,y,z,w,h,d,share}. fans: {x,y,z,dx,dy,dz,speed,r}.
     blows: air blown in from a tent {x,y,z,w,h,d,flow,T,m}. heats: {x,y,z,w,h,d,watt}. waters: {…,gram} g/h. */
  function setup(S, o) {
    const {n} = S, volume = S.hx * S.hy * S.hz, flow = o.flow / 3600; S.o = o;
    S.air = {T: o.air.T, m: o.air.m}; S.heat.fill(0); S.wet.fill(0); S.sink.fill(0); S.wall.fill(0); S.blow.fill(0);
    const box = q => { const list = []; each(S, (c, x, y, z) => { if (!S.solid[c] && Math.abs(x - q.x) <= q.w / 2 && Math.abs(y - q.y) <= q.h / 2 && Math.abs(z - q.z) <= q.d / 2) list.push(c); }); return list.length ? list : [cell(S, q.x, q.y, q.z)]; };
    for (const q of o.sinks) { const list = box(q); for (const c of list) S.sink[c] += flow * (q.share ?? 1) / list.length / volume; }
    for (const q of o.blows || []) { const list = box(q); for (const c of list) { S.blow[c] = q.flow / 3600 / list.length / volume; S.blowT[c] = q.T; S.blowM[c] = q.m; S.sink[c] -= S.blow[c]; } }
    for (const q of o.heats || []) { const list = box(q); for (const c of list) S.heat[c] += q.watt / list.length / volume / HEAT; }
    for (const q of o.waters || []) { const list = box(q); for (const c of list) S.wet[c] += q.gram / 3600 / list.length / volume; }
    let leaves = 0, cover = 0; const top = new Float32Array(S.nx * S.nz).fill(1), light = new Float32Array(n);
    for (let j = S.ny - 1; j >= 0; j--) for (let k = 0; k < S.nz; k++) for (let i = 0; i < S.nx; i++) { const c = i + S.nx * (j + S.ny * k), q = i + S.nx * k, pass = Math.exp(-.7 * S.leaf[c] * S.hy); light[c] = top[q] * (1 - pass); top[q] *= pass; leaves += S.leaf[c]; if (!j) cover += top[q] / top.length; }
    /* Light: what the leaves catch warms them, the rest warms the floor. */
    const shine = (o.watt || 0) * (1 - FIXTURE); let caught = 0; for (let c = 0; c < n; c++) caught += light[c];
    for (let c = 0; c < n; c++) {
      const absorbed = caught ? shine * (1 - cover) * light[c] / caught : 0;
      S.heat[c] += absorbed / volume / HEAT;
      S.leafRadiation[c] = S.leaf[c] ? absorbed / (S.leaf[c] * volume) : 0;
    }
    for (let k = 0; k < S.nz; k++) for (let i = 0; i < S.nx; i++) S.heat[i + S.nx * S.ny * k] += shine * cover / S.nx / S.nz / volume / HEAT;
    for (const lamp of o.lamps || []) { const list = box({x: lamp.x, y: lamp.y + 4, z: lamp.z, w: lamp.w, h: 9, d: lamp.d}); for (const c of list) S.heat[c] += lamp.watt * FIXTURE / list.length / volume / HEAT; }
    /* Water from the leaves follows light and leaf area. */
    S.give = new Float32Array(n); for (let c = 0; c < n; c++) S.give[c] = leaves ? (o.watt && caught ? .5 * light[c] / caught + .5 * S.leaf[c] / leaves : S.leaf[c] / leaves) * (o.gram || 0) / 3600 / volume : 0;
    S.dry = o.vpd || 1;
    for (let c = 0; c < n; c++) S.wall[c] = S.area[c] * (o.wall ?? WALL) / volume / HEAT;
    /* Fresh air comes in through faces of the outer wall. */
    S.u.forEach((_, i) => { if (!S.openU[i]) S.u[i] = 0; }); S.v.forEach((_, i) => { if (!S.openV[i]) S.v[i] = 0; }); S.w.forEach((_, i) => { if (!S.openW[i]) S.w[i] = 0; });
    S.inlets = [];
    for (const q of o.inlets) {
      const every = [];
      each(S, (c, x, y, z, i, j, k) => {
        if (S.solid[c]) return;
        const edge = {left: i === 0, right: i === S.nx - 1, back: k === 0, front: k === S.nz - 1}[q.side], along = q.side === 'left' || q.side === 'right' ? z - q.z : x - q.x;
        if (edge) every.push({away: Math.max(0, Math.abs(y - q.y) - q.h / 2) + Math.max(0, Math.abs(along) - q.w / 2), face: q.side === 'left' ? ['u', (S.nx + 1) * (j + S.ny * k), 1, c, 0] : q.side === 'right' ? ['u', S.nx + (S.nx + 1) * (j + S.ny * k), -1, c, 0] : q.side === 'back' ? ['w', i + S.nx * j, 1, c, 2] : ['w', i + S.nx * (j + S.ny * S.nz), -1, c, 2]});
      });
      /* An opening smaller than a cell still gets the nearest one. */
      const near = every.reduce((least, {away}) => Math.min(least, away), Infinity), faces = every.filter(({away}) => away <= near + 1e-6).map(({face}) => face);
      S.inlets.push(...faces.map(face => ({face, share: (q.share ?? 1) / faces.length})));
    }
    for (const {face: [key, at, sign, , axis], share} of S.inlets) S[key][at] = sign * flow * share / (axis ? S.hx * S.hy : S.hy * S.hz);
    S.fans = (o.fans || []).map(q => {
      const l = Math.hypot(q.dx, q.dy, q.dz), d = [q.dx / l, q.dy / l, q.dz / l], r = Math.max(q.r, 50 * Math.max(S.hx, S.hy, S.hz) * 1.05), hits = [];
      each(S, (c, x, y, z) => { if (S.solid[c]) return; const e = [x - q.x, y - q.y, z - q.z], a = e[0] * d[0] + e[1] * d[1] + e[2] * d[2], away = Math.sqrt(Math.max(0, e[0] ** 2 + e[1] ** 2 + e[2] ** 2 - a * a)); if (Math.abs(a) <= 100 * S.hx * .75 && away <= r) hits.push(c); });
      if (!hits.length) hits.push(cell(S, q.x, q.y, q.z));
      /* Thrust of the real disc, area · speed², spread over the cells. So the stream does not depend on the size of the cells. */
      return {hits, d, push: Math.PI * (q.r / 100) ** 2 * q.speed ** 2 / hits.length / volume};
    });
  }

  /* Strength of the small swirls in every cell, then what crosses every face between two neighbours. Stays the same during one step. */
  function swirls(S) {
    const {nx, ny, nz, hx, hy, hz, u, v, w, nu, solid} = S, sx = nx, sz = nx * ny, keys = ['u', 'v', 'w'], cube = (SMALL * Math.cbrt(hx * hy * hz)) ** 2;
    const [cu, cv, cw] = S.centre ||= [0, 1, 2].map(() => new Float32Array(S.n)); let c = 0;
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, c++) { const e = i + (nx + 1) * (j + ny * k), g = i + nx * (j + (ny + 1) * k); cu[c] = .5 * (u[e] + u[e + 1]); cv[c] = .5 * (v[g] + v[g + nx]); cw[c] = .5 * (w[c] + w[c + sz]); }
    const {open: [l, r, d, t, b, f]} = S, slope = (a, lo, hi, s, size) => ((hi ? a[c + s] : a[c]) - (lo ? a[c - s] : a[c])) / size / Math.max(1, lo + hi);
    c = 0;
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, c++) {
      if (solid[c]) { nu[c] = 0; continue; }
      const e = i + (nx + 1) * (j + ny * k), g = i + nx * (j + (ny + 1) * k), xx = (u[e + 1] - u[e]) / hx, yy = (v[g + nx] - v[g]) / hy, zz = (w[c + sz] - w[c]) / hz;
      const xy = slope(cu, d[c], t[c], sx, hy) + slope(cv, l[c], r[c], 1, hx), xz = slope(cu, b[c], f[c], sz, hz) + slope(cw, l[c], r[c], 1, hx), yz = slope(cv, b[c], f[c], sz, hz) + slope(cw, d[c], t[c], sx, hy);
      nu[c] = SWIRL + cube * Math.sqrt(2 * (xx * xx + yy * yy + zz * zz) + xy * xy + xz * xz + yz * yz);
    }
    return Math.max(...keys.map(key => drift(S, key)));
  }
  function drift(S, key) {
    const {nx, ny, nz, hx, hy, hz, nu} = S, h = [hx, hy, hz], list = [S.u, S.v, S.w], strides = {u: [1, nx + 1, (nx + 1) * ny], v: [1, nx, nx * (ny + 1)], w: [1, nx, nx * ny]}, keys = ['u', 'v', 'w'];
    let fast = 0;
    {
      const g = S.grids[key], {own, size: [gx, gy, gz]} = g; g.sum.fill(0);
      for (let a = 0; a < 3; a++) {
        const link = g.link[a], move = g.drift[a], mix = g.mix[a], s = g.stride[a], go = list[a], st = strides[keys[a]], per = 1 / h[a], soft = (key === 'c' ? MIX : 1) / (h[a] * h[a]), step = [1, nx, nx * ny]; let q = 0;
        for (let k = 0; k < gz; k++) for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++, q++) {
          if (!link[q]) continue;
          /* Cell behind this place, and face of the carrying speed between q and the next one. */
          let speed, swirl; const cell = i + nx * (j + ny * k);
          if (own === 3) { speed = go[i * st[0] + j * st[1] + k * st[2] + st[a]]; swirl = .5 * (nu[cell] + nu[cell + step[a]]); }
          else if (own === a) { speed = .5 * (go[q] + go[q + s]); swirl = nu[cell]; }
          else { const at = i * st[0] + j * st[1] + k * st[2] + st[a], back = [i, j, k][own] > 0 ? st[own] : 0, inner = [i, j, k][own] < [nx, ny, nz][own]; if (!inner || !back) continue; speed = .5 * (go[at] + go[at - back]); swirl = .5 * (nu[cell] + nu[cell - step[own]]); }
          move[q] = speed * per; mix[q] = swirl * soft; const load = Math.abs(move[q]) + 2 * mix[q]; g.sum[q] += load; g.sum[q + s] += load;
        }
      }
      for (let q = 0; q < g.sum.length; q++) if (g.sum[q] > fast) fast = g.sum[q];
    }
    return fast;
  }
  /* Carries values with the air: second order where the values are smooth, first order at edges (van Leer), so nothing overshoots.
     What leaves one place arrives at the next one. */
  function flux(g, from, to, s) {
    to.set(from);
    for (let a = 0; a < 3; a++) {
      const link = g.link[a], move = g.drift[a], mix = g.mix[a], n = g.stride[a], faces = g.faces[a];
      for (let o = 0; o < faces.length; o++) {
        const q = faces[o], has = link[q], here = from[q], next = from[q + n], gap = next - here, c = s * move[q]; let face;
        if (c > 0) { const before = has & 2 ? here - from[q - n] : 0; face = here; if (before * gap > 0) face += (1 - c) * before * gap / (before + gap); to[q + n] += c * (face - next); to[q] -= c * (face - here); }
        else { const after = has & 4 ? from[q + 2 * n] - next : 0; face = next; if (after * gap > 0) face -= (1 + c) * after * gap / (after + gap); to[q] -= c * (face - here); to[q + n] += c * (face - next); }
        const even = s * mix[q] * gap; to[q] += even; to[q + n] -= even;
      }
    }
  }

  /* Velocity: carried along and mixed, then buoyancy, leaves, walls, fans, and the pressure that keeps the volume. */
  function move(S, dt) {
    const {nx, ny, nz} = S; S.parts = Math.max(1, Math.ceil(dt * swirls(S) / SAFE));
    for (let part = 0; part < S.parts; part++) for (const key of ['u', 'v', 'w']) { const g = S.grids[key], from = S[key], to = S[key + 2]; flux(g, from, to, dt / S.parts); for (let q = 0; q < from.length; q++) if (!g.open[q]) to[q] = from[q]; S[key] = to; S[key + 2] = from; }
    for (const key of ['u', 'v', 'w']) { const a = S[key], rub = S.rub[key]; for (let q = 0; q < a.length; q++) if (rub[q]) a[q] /= 1 + dt * rub[q] * Math.abs(a[q]); }
    const {u, v, w, T, m, leaf} = S; let mean = 0, count = 0;
    for (let c = 0; c < S.n; c++) if (!S.solid[c]) { mean += T[c]; count++; }
    mean /= count;
    let c = 0;
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, c++) {
      if (S.solid[c]) continue;
      const e = i + (nx + 1) * (j + ny * k), f = i + nx * (j + (ny + 1) * k), g = i + nx * (j + ny * k), gz = g + nx * ny;
      /* Warm air rises, moist air is a little lighter too. */
      if (S.open[3][c]) { const up = c + nx; v[f + nx] += dt * G * ((.5 * (T[c] + T[up]) - mean) / 295 + .0005 * .5 * (m[c] + m[up] - 2 * S.air.m)); }
      if (leaf[c]) { const a = .5 * (u[e] + u[e + 1]), b = .5 * (v[f] + v[f + nx]), d = .5 * (w[g] + w[gz]), keep = 1 / (1 + .5 * dt * DRAG * leaf[c] * Math.sqrt(a * a + b * b + d * d)); if (S.openU[e]) u[e] *= keep; if (S.openU[e + 1]) u[e + 1] *= keep; if (S.openV[f]) v[f] *= keep; if (S.openV[f + nx]) v[f + nx] *= keep; if (S.openW[g]) w[g] *= keep; if (S.openW[gz]) w[gz] *= keep; }
    }
    /* The stream of a real fan is restless. It swings a little around its direction. */
    for (const fan of S.fans) { const [x, y, z] = fan.d, side = Math.hypot(x, z) || 1, a = SWAY * Math.sin(S.t * 4.1), b = SWAY * Math.sin(S.t * 2.9 + 1); fan.to = [x - a * z / side, y + b, z + a * x / side]; }
    for (const fan of S.fans) for (const at of fan.hits) {
      const i = at % nx, j = (at / nx | 0) % ny, k = at / (nx * ny) | 0, e = i + (nx + 1) * (j + ny * k), f = i + nx * (j + (ny + 1) * k), g = i + nx * (j + ny * k), push = .5 * dt * fan.push;
      for (const [a, open, q, to] of [[u, S.openU, e, fan.to[0]], [u, S.openU, e + 1, fan.to[0]], [v, S.openV, f, fan.to[1]], [v, S.openV, f + nx, fan.to[1]], [w, S.openW, g, fan.to[2]], [w, S.openW, g + nx * ny, fan.to[2]]]) if (open[q]) a[q] += to * push;
    }
    project(S, 14);
  }
  function project(S, rounds) {
    const {nx, ny, nz, hx, hy, hz, u, v, w, p, open, solid} = S, X = 1 / (hx * hx), Y = 1 / (hy * hy), Z = 1 / (hz * hz), sy = nx, sz = nx * ny, {rhs} = S, [l, r, d, t, b, f] = open;
    S.diag ||= Float32Array.from(p, (_, c) => { const all = X * (l[c] + r[c]) + Y * (d[c] + t[c]) + Z * (b[c] + f[c]); return all ? 1.7 / all : 0; });
    let c = 0, over = 0, count = 0;
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, c++) { if (solid[c]) { rhs[c] = 0; continue; } const e = i + (nx + 1) * (j + ny * k), g = i + nx * (j + (ny + 1) * k), q = i + nx * (j + ny * k); rhs[c] = (u[e + 1] - u[e]) / hx + (v[g + nx] - v[g]) / hy + (w[q + sz] - w[q]) / hz + S.sink[c]; over += rhs[c]; count++; }
    over /= count;
    for (let round = 0; round < rounds * 2; round++) for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) {
      const from = (round + j + k) & 1, row = nx * (j + ny * k);
      for (let q = row + from; q < row + nx; q += 2) { if (solid[q] || !S.diag[q]) continue; let sum = over - rhs[q]; if (l[q]) sum += X * (p[q - 1] - p[q]); if (r[q]) sum += X * (p[q + 1] - p[q]); if (d[q]) sum += Y * (p[q - sy] - p[q]); if (t[q]) sum += Y * (p[q + sy] - p[q]); if (b[q]) sum += Z * (p[q - sz] - p[q]); if (f[q]) sum += Z * (p[q + sz] - p[q]); p[q] += S.diag[q] * sum; }
    }
    c = 0;
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, c++) { if (r[c]) u[i + 1 + (nx + 1) * (j + ny * k)] -= (p[c + 1] - p[c]) / hx; if (t[c]) v[i + nx * (j + 1 + (ny + 1) * k)] -= (p[c + sy] - p[c]) / hy; if (f[c]) w[i + nx * (j + ny * (k + 1))] -= (p[c + sz] - p[c]) / hz; }
  }

  /* Warmth and vapour travel on the new air field, together with what lamp, leaves, walls and openings add. */
  function carry(S, dt) {
    const {hx, hy, hz, solid, wall, give, air} = S;
    const parts = S.parts, s = dt / parts, cells = S.grids.c;
    let given = 0;
    for (let part = 0; part < parts; part++) {
      const {T, m, T2, m2} = S; given = 0; flux(cells, T, T2, s); flux(cells, m, m2, s);
      for (let c = 0; c < S.n; c++) {
        if (solid[c]) continue;
        const Tc = T[c], mc = m[c]; let dT = 0, dm = 0, a;
        /* Leaves give more into dry air and less into moist air. */
        let water = 0; if (give[c]) { const dryness = pressure(Tc - 1) - pressure(Tc) * mc / full(Tc); water = give[c] * (.35 + .65 * clamp(dryness / S.dry, 0, 2)) * (dryness <= 0 ? 0 : 1); given += water; }
        if (S.blow[c]) { a = s * S.blow[c]; dT += a * (S.blowT[c] - Tc); dm += a * (S.blowM[c] - mc); }
        T2[c] += dT + s * (S.heat[c] + wall[c] * ((S.o.around ?? air.T) - Tc) - water * VAPOR / HEAT); m2[c] += dm + s * (S.wet[c] + water);
      }
      for (const {face: [key, at, sign, to, axis]} of S.inlets) { const a = s * Math.abs(S[key][at]) / (axis ? hz : hx); T2[to] += a * (air.T - T[to]); m2[to] += a * (air.m - m[to]); }
      /* Air cannot hold more than saturation, the rest settles as dew. */
      for (let q = 0; q < S.n; q++) { const most = full(T2[q]); if (m2[q] > most) m2[q] = most; }
      [S.T, S.T2] = [T2, T]; [S.m, S.m2] = [m2, m];
    }
    S.given = given * hx * hy * hz * 3600;
  }

  function step(S, dt = .12, slow = 15) {
    move(S, dt); S.parts = Math.max(1, Math.ceil(dt * drift(S, 'c') / SAFE)); carry(S, dt); S.t += dt;
    const {nx, ny, nz, u, v, w, T, m, meanT, meanM, meanS, meanV} = S, a = Math.min(1, dt / Math.min(slow, S.t + dt)); let c = 0;
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, c++) {
      const e = i + (nx + 1) * (j + ny * k), g = i + nx * (j + (ny + 1) * k), q = i + nx * (j + ny * k), x = u[e] + u[e + 1], y = v[g] + v[g + nx], z = w[q] + w[q + nx * ny];
      meanT[c] += (T[c] - meanT[c]) * a; meanM[c] += (m[c] - meanM[c]) * a; meanS[c] += (.5 * Math.sqrt(x * x + y * y + z * z) - meanS[c]) * a;
      meanV[3 * c] += (.5 * x - meanV[3 * c]) * a; meanV[3 * c + 1] += (.5 * y - meanV[3 * c + 1]) * a; meanV[3 * c + 2] += (.5 * z - meanV[3 * c + 2]) * a;
    }
  }
  const run = (S, seconds, dt = .12) => { for (let left = seconds; left > 1e-6; left -= dt) step(S, dt); return S; };

  /* Mean over a box, from the calm values. */
  function around(S, {x, y, z}, size = 30) {
    let T = 0, m = 0, count = 0; each(S, (c, a, b, d) => { if (!S.solid[c] && Math.abs(a - x) <= size && Math.abs(b - y) <= size / 2 && Math.abs(d - z) <= size) { T += S.meanT[c]; m += S.meanM[c]; count++; } });
    return {T: T / count, m: m / count, rh: humid(T / count, m / count)};
  }
  function outlet(S) { let T = 0, m = 0, sum = 0; for (let c = 0; c < S.n; c++) if (S.sink[c] > 0) { T += S.meanT[c] * S.sink[c]; m += S.meanM[c] * S.sink[c]; sum += S.sink[c]; } return {T: T / sum, m: m / sum}; }
  const wallArea = S => S.area.reduce((sum, a) => sum + a, 0);
  /* Air exchange and evaporation that explain a reading: lamp power = warm air + vapour carried out + heat through the walls. */
  function balance({watt, area, air, seen, out}) {
    const dT = Math.max(.4, out.T - air.T), dm = Math.max(.1, out.m - air.m), lost = area * WALL * Math.max(0, seen.T - air.T);
    const flow = clamp(3600 * (watt - lost) / (HEAT * dT + VAPOR * dm), 40, 600);
    return {flow, gram: flow * dm, lost};
  }

  /* Humidity inside a flower. Cannabis flowers were measured about 20 points moister than the room, moving air lowers that. The curve is an assumption. */
  const inside = (rh, speed, flowers) => Math.min(100, rh + (flowers ? 20 : 8) * (1 - .55 * Math.min(1, speed / .4)));
  const risk = rh => clamp((rh - 60) / 35);
  /* Numbers for the page: only where leaves are. */
  function judge(S, flowers) {
    const list = []; each(S, (c, x, y, z) => { if (S.leaf[c] > .8) { const rh = humid(S.meanT[c], S.meanM[c]); list.push({x, y, z, T: S.meanT[c], rh, s: S.meanS[c], bud: inside(rh, S.meanS[c], flowers)}); } });
    if (!list.length) return null;
    const sorted = key => list.map(o => o[key]).sort((a, b) => a - b), part = (key, q) => sorted(key)[Math.min(list.length - 1, Math.floor(q * list.length))], most = (key, sign = 1) => list.reduce((a, b) => sign * b[key] > sign * a[key] ? b : a);
    return {T: [part('T', .03), part('T', .97)], rh: [part('rh', .03), part('rh', .97)], speed: part('s', .5), still: list.filter(o => o.s < STILL).length / list.length, bud: part('bud', .95), damp: list.filter(o => o.bud >= 85).length / list.length, warm: most('T'), moist: most('bud'), calm: most('s', -1)};
  }
  /* Ways of the air for the picture, through the calm air field: from fans and openings on, and back from the exhaust.
     Every line has POINTS places of x, y, z in cm and the travel time in s. Time below 0: the line has ended. */
  const POINTS = 90;
  function starts(o) {
    const list = [], ring = (p, d, r, n, back, kind) => { const l = Math.hypot(...d) || 1, [a, b, c] = d.map(x => x / l), flat = Math.hypot(a, c) || 1, side = [-c / flat, 0, a / flat], up = [side[1] * c - side[2] * b, side[2] * a - side[0] * c, side[0] * b - side[1] * a]; for (let i = 0; i < n; i++) { const w = i / n * 2 * Math.PI + .4; list.push({at: p.map((x, k) => x + r * (Math.cos(w) * side[k] + Math.sin(w) * up[k])), back, kind}); } };
    for (const q of o.fans || []) ring([q.x, q.y, q.z], [q.dx, q.dy, q.dz], 7, 8, 1, 0);
    for (const q of o.inlets) { const d = {left: [1, 0, 0], right: [-1, 0, 0], front: [0, 0, -1], back: [0, 0, 1]}[q.side], wide = o.blows ? .32 * q.w : 9; for (let i = 0; i < 6; i++) list.push({at: [q.x + 8 * d[0] + (d[0] ? 0 : (i % 3 - 1) * wide), q.y + (i < 3 ? -.18 : .22) * q.h, q.z + 8 * d[2] + (d[2] ? 0 : (i % 3 - 1) * wide)], back: 1, kind: 1}); }
    for (const q of o.sinks) if (!o.blows || q.y < 150) ring([q.x, q.y, q.z], [0, 1, 0], .5 * q.w + 4, o.blows ? 4 : 5, -1, 2);
    for (const q of o.blows || []) ring([q.x, q.y, q.z], [0, 0, 1], 12, 6, 1, 0);
    return list;
  }
  function paths(S) {
    const {nx, ny, nz, W, D, H, meanV} = S, seeds = starts(S.o), line = new Float32Array(seeds.length * POINTS * 4), reach = 3.5 * Math.max(1, S.hx * 100 / 10);
    const speed = ([x, y, z]) => { const a = clamp((x / W + .5) * nx - .5, 0, nx - 1.001), b = clamp(y / H * ny - .5, 0, ny - 1.001), c = clamp((z / D + .5) * nz - .5, 0, nz - 1.001), i = a | 0, j = b | 0, k = c | 0, out = [0, 0, 0]; for (let q = 0; q < 8; q++) { const o = 3 * (i + (q & 1) + nx * (j + (q >> 1 & 1) + ny * (k + (q >> 2)))), part = (q & 1 ? a - i : 1 - a + i) * (q & 2 ? b - j : 1 - b + j) * (q & 4 ? c - k : 1 - c + k); for (let e = 0; e < 3; e++) out[e] += part * meanV[o + e]; } return out; };
    seeds.forEach(({at, back}, n) => {
      let p = at, time = 0, dead = false;
      for (let i = 0; i < POINTS; i++) {
        line.set([...p, dead ? -1 : time], 4 * (n * POINTS + i)); if (dead) continue;
        const a = speed(p), l = Math.hypot(...a); if (l < .025) { dead = true; continue; }
        const b = speed(p.map((x, e) => x + back * .5 * reach * a[e] / l)), m = Math.hypot(...b); if (m < .02) { dead = true; continue; }
        p = p.map((x, e) => x + back * reach * b[e] / m); time += reach / 100 / m;
        if (Math.abs(p[0]) > W / 2 - 1 || Math.abs(p[2]) > D / 2 - 1 || p[1] < 1 || p[1] > H - 1 || S.solid[cell(S, ...p)]) dead = true;
      }
    });
    return {line, kinds: Uint8Array.from(seeds, o => o.kind), points: POINTS};
  }
  /* Pictures for the page: velocity and calm values of every cell. */
  function picture(S) {
    const {nx, ny, nz, n, u, v, w} = S, flow = new Float32Array(3 * n), value = new Float32Array(3 * n); let c = 0;
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, c++) { const e = i + (nx + 1) * (j + ny * k), g = i + nx * (j + (ny + 1) * k), q = i + nx * (j + ny * k); flow[3 * c] = .5 * (u[e] + u[e + 1]); flow[3 * c + 1] = .5 * (v[g] + v[g + nx]); flow[3 * c + 2] = .5 * (w[q] + w[q + nx * ny]); value[3 * c] = S.meanT[c]; value[3 * c + 1] = humid(S.meanT[c], S.meanM[c]); value[3 * c + 2] = S.meanS[c]; }
    return {nx, ny, nz, flow, value, t: S.t, ways: paths(S), leaf: S.leaf, solid: S.solid};
  }
  return {create, setup, step, run, around, outlet, balance, wallArea, judge, picture, inside, risk, leafClimate, leafEnergy, each, vapor, humid, full, vpd, clamp, STILL, WALL, HEAT, VAPOR};
})();
