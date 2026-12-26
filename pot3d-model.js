/* Water and salt in one coco pot, calculated on a grid from the center to the wall and from top to bottom.
   No page elements in here, so the tests can run it without a browser.
   Units: cm, hours, EC in mS/cm. The app shows µS/cm. Sources and assumptions: docs/topf-3d.md */
const PotModel = (() => {
  const NR = 8, NZ = 14, N = NR * NZ;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  /* Measured for pure coir (Water 2018, 10, 722): van Genuchten a and n, residual and saturated water content, conductivity in cm/h. */
  const COIR = {a: .117, n: 1.725, tr: .182, ts: .915, ks: 7.8 * 60};
  /* Share of the roots that has to be comfortable before the plant drinks less. */
  const COMPENSATION = .7;
  /* Highest EC the plant takes out of each liter it drinks, and the share of tap water salt it takes along. */
  const HUNGER = 2.8, TAP_UPTAKE = .55;
  /* Spreading of the flow paths in the coco in cm. */
  const SPREAD = 1;
  /* Longest time step in hours. */
  const LONGEST = 1.5;

  function retention(h, o) {
    const s = COIR;
    if (h >= 0) { o.th = s.ts; o.C = 0; o.K = s.ks; return o; }
    const m = 1 - 1 / s.n, x = Math.pow(-s.a * h, s.n), full = Math.pow(1 + x, -m), y = x / (1 + x), b = 1 - Math.pow(y, m);
    o.th = s.tr + (s.ts - s.tr) * full;
    o.C = (s.ts - s.tr) * m * s.n * x / (-h) * full / (1 + x);
    o.K = s.ks * Math.sqrt(full) * b * b;
    return o;
  }

  const potSize = liters => { const R = Math.cbrt(liters * 1000 / (2 * Math.PI)); return {R, H: 2 * R}; };

  /* A pot right after watering. start is the EC of the nutrient salt, tap that of the salt from tap water. */
  function create({liters, roots, start, tap = 0, uptake = 1}) {
    const {R, H} = potSize(liters), dr = R / NR, dz = H / NZ, f = () => new Float64Array(N), o = {};
    const S = {liters, uptake, R, H, dr, dz, t: 0, dt: .01, h: f(), th: f(), C: f(), K: f(), salt: f(), bal: f(), V: f(), Ar: f(), Az: f(), qr: f(), qz: f(), qb: new Float64Array(NR),
      sink: f(), up: f(), ev: f(), root: f(), x: f(), rhs: f(), diag: f(), ar: f(), az: f(), pr: f(), pd: f(), pq: f(), pz: f(), h1: f(), th1: f(), flux: f(),
      pour: null, inW: 0, outW: 0, evW: 0, upW: 0, inS: 0, outS: 0, upS: 0, eventIn: 0, eventW: 0, eventS: 0, ratio: 1, steps: 0};
    let total = 0;
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NR; i++) {
      const k = j * NR + i;
      S.V[k] = Math.PI * dr * dr * (2 * i + 1) * dz; S.Ar[k] = 2 * Math.PI * (i + 1) * dr * dz; S.Az[k] = S.V[k] / dz;
      S.h[k] = -(NZ - j - .5) * dz; S.th[k] = retention(S.h[k], o).th;
      S.salt[k] = S.th[k] * S.V[k] * start; S.bal[k] = S.th[k] * S.V[k] * tap;
      S.root[k] = roots ? roots[k] : Math.exp(-j / NZ * 1.5); total += S.root[k];
    }
    for (let k = 0; k < N; k++) S.root[k] /= total;
    S.full = S.W0 = water(S); S.S0 = saltMass(S);
    return S;
  }
  const water = S => { let sum = 0; for (let k = 0; k < N; k++) sum += S.th[k] * S.V[k]; return sum; };
  const saltMass = S => { let sum = 0; for (let k = 0; k < N; k++) sum += S.salt[k] + S.bal[k]; return sum; };
  const ec = (S, k) => (S.salt[k] + S.bal[k]) / (S.th[k] * S.V[k]);
  const rootEc = S => { let sum = 0; for (let k = 0; k < N; k++) sum += S.root[k] * ec(S, k); return sum; };
  /* What would run off right now: the lowest layer, weighted by its water. */
  const bottomEc = S => { let salt = 0, wet = 0; for (let k = N - 2 * NR; k < N; k++) { salt += S.salt[k] + S.bal[k]; wet += S.th[k] * S.V[k]; } return salt / wet; };

  /* 1. Roots drink less where it is dry or salty, the others make up for part of it. need: plant in cm³/h, surface in cm/h. */
  function rootUptake(S, need, tolerance) {
    let sum = 0;
    for (let k = 0; k < N; k++) {
      const dry = 1 / (1 + Math.pow(Math.max(0, -S.h[k]) / 150, 3)), salty = 1 / (1 + Math.pow(ec(S, k) / (2 * tolerance), 3));
      sum += S.up[k] = S.root[k] * dry * salty;
    }
    const share = Math.min(1, sum / COMPENSATION), factor = sum > 1e-9 ? need.plant * share / sum : 0;
    S.ratio = share;
    for (let k = 0; k < N; k++) S.up[k] *= factor;
    /* Evaporation from the surface and through the fabric takes water only, the salt stays. */
    S.ev.fill(0);
    const slow = k => 1 / (1 + Math.pow(Math.max(0, -S.h[k]) / 300, 2));
    for (let i = 0; i < NR; i++) S.ev[i] += need.surface * S.Az[i] * slow(i);
    for (let j = 0; j < NZ; j++) { const k = j * NR + NR - 1; S.ev[k] += need.surface * S.Ar[k] * slow(k); }
    for (let k = 0; k < N; k++) S.sink[k] = S.up[k] + S.ev[k];
  }

  /* 2. Linear system: conjugate gradients with a Jacobi preconditioner. */
  function solve(S) {
    const {x, rhs, diag, ar, az, pr: r, pd: d, pq: q, pz: z} = S;
    const multiply = (v, o) => { for (let j = 0, k = 0; j < NZ; j++) for (let i = 0; i < NR; i++, k++) {
      let a = diag[k] * v[k];
      if (i) a -= ar[k - 1] * v[k - 1]; if (i < NR - 1) a -= ar[k] * v[k + 1];
      if (j) a -= az[k - NR] * v[k - NR]; if (j < NZ - 1) a -= az[k] * v[k + NR];
      o[k] = a;
    } };
    multiply(x, q);
    let rz = 0, b = 0;
    for (let k = 0; k < N; k++) { r[k] = rhs[k] - q[k]; z[k] = r[k] / diag[k]; d[k] = z[k]; rz += r[k] * z[k]; b += rhs[k] * rhs[k] / diag[k]; }
    const stop = 1e-10 * b + 1e-10;
    for (let n = 0; n < 200 && rz > stop; n++) {
      multiply(d, q);
      let dq = 0; for (let k = 0; k < N; k++) dq += d[k] * q[k];
      const step = rz / dq; let next = 0;
      for (let k = 0; k < N; k++) { x[k] += step * d[k]; r[k] -= step * q[k]; z[k] = r[k] / diag[k]; next += r[k] * z[k]; }
      const keep = next / rz; rz = next;
      for (let k = 0; k < N; k++) d[k] = z[k] + keep * d[k];
    }
  }

  /* 3. Water flow: Richards equation in finite volumes, mixed form with the modified Picard iteration (Celia 1990). 0 when it does not converge. */
  function waterStep(S, dt) {
    const {dr, dz, h, h1, th1, C, K, ar, az, Ar, Az, V, diag, rhs, x} = S, o = {};
    h1.set(h);
    for (let n = 0; n < 14; n++) {
      for (let k = 0; k < N; k++) { retention(h1[k], o); th1[k] = o.th; C[k] = o.C + 1e-6; K[k] = o.K; }
      for (let j = 0, k = 0; j < NZ; j++) for (let i = 0; i < NR; i++, k++) {
        ar[k] = i < NR - 1 ? (K[k] + K[k + 1]) / 2 * Ar[k] / dr : 0; az[k] = j < NZ - 1 ? (K[k] + K[k + NR]) / 2 * Az[k] / dz : 0;
      }
      for (let j = 0, k = 0; j < NZ; j++) for (let i = 0; i < NR; i++, k++) {
        const c = C[k] * V[k] / dt;
        diag[k] = c + ar[k] + az[k] + (i ? ar[k - 1] : 0) + (j ? az[k - NR] : 0);
        rhs[k] = c * h1[k] - (th1[k] - S.th[k]) * V[k] / dt - S.sink[k] - az[k] * dz + (j ? az[k - NR] * dz : 0);
        if (j === 0 && S.pour) rhs[k] += S.pour.q[i];
        /* Water leaves the bottom only once it presses there. */
        if (j === NZ - 1 && h1[k] > -dz / 2) { const g = K[k] * Az[k] / (dz / 2); diag[k] += g; rhs[k] -= g * dz / 2; }
      }
      x.set(h1); solve(S);
      let error = 0;
      for (let k = 0; k < N; k++) { const v = x[k], m = retention(v, o).th; error = Math.max(error, Math.abs(m - th1[k]) + (v > 0 ? Math.abs(v - h1[k]) * .002 : 0)); h1[k] = v; }
      if (!(error < 1e6)) return 0;
      if (error < 2e-4) {
        for (let j = 0, k = 0; j < NZ; j++) for (let i = 0; i < NR; i++, k++) {
          S.qr[k] = i < NR - 1 ? ar[k] * (h1[k] - h1[k + 1]) : 0; S.qz[k] = j < NZ - 1 ? az[k] * (h1[k] - h1[k + NR] + dz) : 0;
          if (j === NZ - 1) S.qb[i] = Math.max(0, h1[k] > -dz / 2 ? K[k] * Az[k] / (dz / 2) * (h1[k] + dz / 2) : 0);
        }
        return n + 1;
      }
    }
    return 0;
  }

  /* 4. Salt moves with the water, spreads and evens out. The coarse grid already spreads by half a cell, so that much is taken off. Nutrient salt and tap water salt are counted separately. */
  function saltStep(S, dt) {
    const {qr, qz, qb, Ar, Az, dr, dz, V, flux, th1, th} = S; let speed = 1e-9;
    for (let k = 0; k < N; k++) {
      const t = Math.min(th[k], th1[k]), sr = 1 + 2 * SPREAD / dr, sz = 1 + 2 * SPREAD / dz;
      const a = Math.abs(qr[k]) * sr + Math.abs(qz[k]) * sz + (k >= NR ? Math.abs(qz[k - NR]) * sz : 0) + (k % NR ? Math.abs(qr[k - 1]) * sr : 0) + (k >= N - NR ? qb[k % NR] : 0) + .12 * V[k] / Math.min(dr, dz) ** 2 * t * 2;
      speed = Math.max(speed, a / (t * V[k]));
    }
    const parts = Math.max(1, Math.ceil(dt * speed * 1.1)), d = dt / parts;
    for (const salt of [S.salt, S.bal]) for (let u = 0; u < parts; u++) {
      flux.fill(0);
      const w = (u + .5) / parts, c = k => salt[k] / ((th[k] * (1 - w) + th1[k] * w) * V[k]);
      const face = (k, m, Q, A, L) => {
        const a = c(k), b = c(m), t = (th1[k] + th1[m]) / 2, D = Math.max(0, SPREAD - L / 2) * Math.abs(Q) / A + t * .068 * Math.pow(t, 7 / 3) / (COIR.ts * COIR.ts), F = Q * (Q > 0 ? a : b) + D * A * (a - b) / L;
        flux[k] -= F; flux[m] += F;
      };
      for (let j = 0, k = 0; j < NZ; j++) for (let i = 0; i < NR; i++, k++) {
        if (i < NR - 1) face(k, k + 1, qr[k], Ar[k], dr);
        if (j < NZ - 1) face(k, k + NR, qz[k], Az[k], dz);
        else { const F = qb[i] * c(k); flux[k] -= F; S.outS += F * d; S.eventS += F * d; }
        if (!j && S.pour) { const F = S.pour.q[i] * (salt === S.bal ? S.pour.tap : S.pour.ec); flux[k] += F; S.inS += F * d; }
        const v = c(k), a = S.up[k] * v * Math.min(1, S.uptake * (salt === S.bal ? TAP_UPTAKE : HUNGER / (v + .6)));
        flux[k] -= a; S.upS += a * d;
      }
      for (let k = 0; k < N; k++) salt[k] += flux[k] * d;
    }
  }

  /* Pour cm³ over the whole surface within d hours. */
  function pour(S, volume, feed, tap, d = .15) {
    const q = new Float64Array(NR); let area = 0;
    for (let i = 0; i < NR; i++) area += S.Az[i];
    for (let i = 0; i < NR; i++) q[i] = S.Az[i] * volume / area / d;
    S.pour = {q, ec: feed, tap, end: S.t + d, volume, d};
    S.eventIn = volume; S.eventW = S.eventS = 0;
  }

  /* One time step of at most max hours. It shrinks until the water flow converges. */
  function step(S, max, need, tolerance = 3.5) {
    const limit = Math.min(max, LONGEST, S.pour ? Math.max(1e-7, S.pour.end - S.t) : LONGEST);
    rootUptake(S, need, tolerance);
    let dt = Math.min(S.dt, limit), rounds;
    while (!(rounds = waterStep(S, dt))) { dt /= 3; if (dt < 1e-7) { dt = 1e-7; break; } }
    saltStep(S, dt);
    S.h.set(S.h1); S.th.set(S.th1); S.t += dt; S.steps++;
    let out = 0; for (let i = 0; i < NR; i++) out += S.qb[i];
    S.outW += out * dt; S.eventW += out * dt; S.running = out;
    for (let k = 0; k < N; k++) { S.upW += S.up[k] * dt; S.evW += S.ev[k] * dt; }
    if (S.pour) { S.inW += S.pour.volume / S.pour.d * dt; if (S.t >= S.pour.end - 1e-9) S.pour = null; }
    if (dt >= S.dt * .99 || rounds > 8) S.dt = clamp(dt * (rounds < 5 ? 1.5 : rounds < 8 ? 1.1 : .7), 1e-5, LONGEST);
    else if (dt < S.dt * .4 && dt < limit) S.dt = dt;
    return dt;
  }

  /* EC of what has run off since the last feed, null while hardly anything did. */
  const drainEc = S => S.eventW > 5 ? S.eventS / S.eventW : null;
  /* Moves all salt by one factor, used to follow a measured drain EC. */
  function adjust(S, factor) { const before = saltMass(S); for (let k = 0; k < N; k++) { S.salt[k] *= factor; S.bal[k] *= factor; } S.S0 += saltMass(S) - before; }
  const balance = S => ({water: (water(S) - S.W0 - S.inW + S.outW + S.evW + S.upW) / Math.max(1, S.inW), salt: (saltMass(S) - S.S0 - S.inS + S.outS + S.upS) / Math.max(1, S.inS)});
  const vpd = (temp, rh) => .6108 * Math.exp(17.27 * temp / (temp + 237.3)) * (1 - rh / 100);

  return {NR, NZ, N, clamp, potSize, create, step, pour, water, saltMass, ec, rootEc, bottomEc, drainEc, adjust, balance, vpd};
})();
