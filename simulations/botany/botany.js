    (function() {
        'use strict';

        // =========================================================================
        // UTILITIES & SEEDED PRNG (Mulberry32)
        // =========================================================================
        function createPRNG(seed) {
            return function() {
                let t = seed += 0x6D2B79F5;
                t = Math.imul(t ^ (t >>> 15), t | 1);
                t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
                return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
            };
        }
        const rand = createPRNG(20260420);
        const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
        const lerp = (a, b, t) => a + (b - a) * t;
        const smoothstep = (e0, e1, x) => {
            const t = clamp((x - e0) / (e1 - e0), 0, 1);
            return t * t * (3 - 2 * t);
        };

        // =========================================================================
        // MODULE 1: SPACE COLONIZATION 3D ROOT ENGINE + MYCORRHIZAL HYPHAE
        // =========================================================================
        class SpaceColonizationEngine {
            constructor(bounds, seed = 4201) {
                this.bounds = bounds;
                this.rng = createPRNG(seed);
                this.attractors = [];
                this.nodes = [];
                this.influenceRadius = 0.64;
                this.killRadius = 0.15;
                this.stepLength = 0.105;
                this.maxNodes = 270;
                this.generate();
            }

            generate() {
                const attrCount = 290;
                for (let i = 0; i < attrCount; i++) {
                    const r = Math.pow(this.rng(), 0.55) * this.bounds.x;
                    const theta = this.rng() * Math.PI * 2;
                    const y = this.bounds.yMax - Math.pow(this.rng(), 0.75) * (this.bounds.yMax - this.bounds.yMin);
                    this.attractors.push({
                        pos: new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r)
                    });
                }

                this.nodes.push({ pos: new THREE.Vector3(0, 0, 0), parent: -1, depth: 0, weight: 1 });
                this.nodes.push({ pos: new THREE.Vector3(0, -0.14, 0), parent: 0, depth: 1, weight: 1 });

                const activeAttractors = this.attractors.slice();
                for (let iter = 0; iter < 58 && this.nodes.length < this.maxNodes && activeAttractors.length > 0; iter++) {
                    const pulls = new Map();
                    for (let aIdx = activeAttractors.length - 1; aIdx >= 0; aIdx--) {
                        const attr = activeAttractors[aIdx];
                        let closestIdx = -1, minDist = Infinity;
                        for (let nIdx = 0; nIdx < this.nodes.length; nIdx++) {
                            const d = attr.pos.distanceTo(this.nodes[nIdx].pos);
                            if (d < minDist) { minDist = d; closestIdx = nIdx; }
                        }
                        if (minDist < this.killRadius) {
                            activeAttractors.splice(aIdx, 1);
                        } else if (minDist < this.influenceRadius && closestIdx !== -1) {
                            const dir = attr.pos.clone().sub(this.nodes[closestIdx].pos).normalize();
                            if (!pulls.has(closestIdx)) pulls.set(closestIdx, { sum: new THREE.Vector3(), count: 0 });
                            const p = pulls.get(closestIdx);
                            p.sum.add(dir); p.count++;
                        }
                    }
                    if (pulls.size === 0) break;

                    pulls.forEach((p, parentIdx) => {
                        if (this.nodes.length >= this.maxNodes) return;
                        const parent = this.nodes[parentIdx];
                        const avgDir = p.sum.divideScalar(p.count);
                        avgDir.y -= 0.15;
                        avgDir.x += (this.rng() - 0.5) * 0.19;
                        avgDir.z += (this.rng() - 0.5) * 0.19;
                        avgDir.normalize();

                        const newPos = parent.pos.clone().addScaledVector(avgDir, this.stepLength);
                        newPos.x = clamp(newPos.x, -this.bounds.x, this.bounds.x);
                        newPos.z = clamp(newPos.z, -this.bounds.z, this.bounds.z);
                        newPos.y = clamp(newPos.y, this.bounds.yMin, this.bounds.yMax);
                        this.nodes.push({ pos: newPos, parent: parentIdx, depth: parent.depth + 1, weight: 1 });
                    });
                }

                for (let i = this.nodes.length - 1; i > 0; i--) {
                    const p = this.nodes[i].parent;
                    if (p >= 0) this.nodes[p].weight += this.nodes[i].weight;
                }
            }

            getMetrics(day, mycoPct) {
                const progress = smoothstep(1, 66, day);
                const mycoBoost = 0.78 + (mycoPct / 100) * 0.22;
                const visibleCount = Math.max(2, Math.floor(this.nodes.length * progress * mycoBoost));
                let maxDepth = 1;
                for (let i = 0; i < visibleCount; i++) {
                    if (this.nodes[i].depth > maxDepth) maxDepth = this.nodes[i].depth;
                }
                return { visibleCount, maxDepth, volumePct: Math.round(progress * mycoBoost * 96) };
            }
        }

        // =========================================================================
        // MODULE 2: MULDER ANTAGONISM, ROOT-ZONE OXYGEN & SUBSTRATE ENGINE
        // =========================================================================
        class MulderNutritionEngine {
            compute(state, growDay) {
                const { n, p, k, camg, si, ph, doMgL, tRoot, myco, substrate, water } = state;

                // Gesamt-EC aus Einzel-Ionen (ppm -> mS/cm Näherung)
                const totalPpm = n + p + k + camg + si * 0.4;
                const ec = clamp(totalPpm / 345, 0.25, 3.6);

                // Optimale Zielwerte je nach Entwicklungsstadium
                const isFlower = growDay >= 36;
                const optN = isFlower ? 115 : 175;
                const optP = isFlower ? 85 : 50;
                const optK = isFlower ? 225 : 150;
                const optCaMg = 145;

                // Substrat-spezifisches pH-Optimum (Hydro/Coco 5.6-6.2, Living Soil 6.1-6.8)
                const optPhCenter = (substrate === 'soil') ? 6.45 : 5.85;
                const phDist = Math.abs(ph - optPhCenter);
                const phLowLock = ph < 5.5 ? clamp((5.5 - ph) / 1.0, 0, 0.75) : 0;   // blockiert P, Ca, Mg
                const phHighLock = ph > 6.8 ? clamp((ph - 6.8) / 1.0, 0, 0.75) : 0;  // blockiert Fe, Mn, P

                // Wurzeltemperatur (Aquaporin-Optimum 19-23°C) & Gelöster Sauerstoff (DO)
                const doSatMax = clamp(14.6 - 0.28 * tRoot, 6.5, 11.5);
                const effDO = Math.min(doMgL, doSatMax + (substrate === 'aero' ? 1.5 : 0));
                const hypoxiaFactor = clamp((effDO - 2.0) / 4.2, 0.22, 1.05);
                const aquaporinFactor = 1.0 - clamp(Math.abs(tRoot - 20.5) / 14, 0, 0.48);
                const subBonus = substrate === 'aero' ? 1.12 : (substrate === 'dwc' ? 1.08 : (substrate === 'coco' ? 1.04 : 1.0));
                const rootUptakeMod = clamp(hypoxiaFactor * aquaporinFactor * subBonus, 0.25, 1.15);

                // Mulder-Antagonismen:
                // Hohes K hemmt Ca & Mg; hohes N hemmt K/B; hohes P hemmt Fe/Zn; Mykorrhiza boostet P & Wasser
                const kAntagOnCaMg = k > 260 ? clamp((k - 260) / 220, 0, 0.48) : 0;
                const nAntagOnK = n > 230 ? clamp((n - 230) / 180, 0, 0.35) : 0;
                const mycoPBoost = 1.0 + (myco / 100) * 0.28;

                const effN = clamp((n / optN) * (1 - phDist * 0.16) * rootUptakeMod, 0.1, 1.45);
                const effP = clamp((p / optP) * (1 - phLowLock * 0.65 - phHighLock * 0.45) * mycoPBoost * rootUptakeMod, 0.1, 1.4);
                const effK = clamp((k / optK) * (1 - nAntagOnK - phLowLock * 0.3) * rootUptakeMod, 0.1, 1.4);
                const effCaMg = clamp((camg / optCaMg) * (1 - kAntagOnCaMg - phLowLock * 0.7) * rootUptakeMod, 0.1, 1.35);

                // Shader-Symptom-Intensitäten [0..1]
                const nDeficit = clamp((0.78 - effN) / 0.58, 0, 1);
                const pDeficit = clamp((0.72 - effP) / 0.55, 0, 1);
                const camgDeficit = clamp((0.75 - effCaMg) / 0.55, 0, 1) + phHighLock * 0.35;
                const tipBurn = clamp(Math.max((ec - 2.35) / 1.0, (n - 245) / 95), 0, 1);
                const rootRot = clamp((4.8 - effDO) / 2.6 + (tRoot > 24.5 && water > 85 ? (tRoot - 24.5) * 0.14 : 0), 0, 1);

                return {
                    ec, effDO, rootUptakeMod,
                    effNPct: Math.round(clamp(effN, 0, 1.1) * 91),
                    effPPct: Math.round(clamp(effP, 0, 1.1) * 91),
                    effKPct: Math.round(clamp(effK, 0, 1.1) * 91),
                    effCaMgPct: Math.round(clamp(effCaMg, 0, 1.1) * 91),
                    nDeficit: clamp(nDeficit, 0, 1),
                    pDeficit: clamp(pDeficit, 0, 1),
                    camgDeficit: clamp(camgDeficit, 0, 1),
                    tipBurn,
                    rootRot,
                    kAntagOnCaMg
                };
            }
        }

        // =========================================================================
        // MODULE 3: FvCB C3 PHOTOSYNTHESIS + EMERSON FAR-RED + UV-B PHOTOINHIBITION
        // =========================================================================
        class FvCBPhotosynthesisEngine {
            constructor() {
                this.R = 8.314;
                this.O2 = 210;
                this.theta = 0.7;
                this.baseAlpha = 0.24;
            }

            arrhenius(k25, Ha, Tk) {
                return k25 * Math.exp((Ha * (Tk - 298.15)) / (298.15 * this.R * Tk));
            }

            peakedArrhenius(k25, Ha, Hd, dS, Tk) {
                const base = this.arrhenius(k25, Ha, Tk);
                const num = 1 + Math.exp((298.15 * dS - Hd) / (298.15 * this.R));
                const den = 1 + Math.exp((Tk * dS - Hd) / (Tk * this.R));
                return base * (num / den);
            }

            compute(ppfd, TleafC, Ca, rh, waterPct, mulder, uvb, farRedPct, mycoPct, day) {
                const Tk = TleafC + 273.15;

                // Emerson Enhancement Effect durch 730nm Fernrot (optimal bei 5-12%)
                const emersonBoost = 1.0 + Math.sin(clamp(farRedPct / 16, 0, 1) * Math.PI * 0.75) * 0.11;
                // UV-B Photoinhibition ab > 3.5 W/m²
                const uvbInhib = uvb > 3.5 ? clamp(1.0 - (uvb - 3.5) * 0.14, 0.68, 1.0) : 1.0;

                const nutFactor = clamp(
                    1.0 - mulder.nDeficit * 0.38 - mulder.pDeficit * 0.22 - mulder.camgDeficit * 0.20 - mulder.tipBurn * 0.24 - mulder.rootRot * 0.32,
                    0.35, 1.08
                );
                const ageFactor = day > 78 ? clamp(1 - (day - 78) * 0.016, 0.58, 1.0) : 1.0;

                const Vcmax25 = 98.0 * nutFactor * ageFactor * uvbInhib;
                const Jmax25  = 170.0 * nutFactor * ageFactor * emersonBoost * uvbInhib;
                const TPU25   = 11.6 * nutFactor;
                const Rd25    = 1.5;

                const Vcmax = this.arrhenius(Vcmax25, 65330, Tk);
                const Jmax  = this.peakedArrhenius(Jmax25, 43540, 200000, 650, Tk);
                const TPU   = this.arrhenius(TPU25, 53100, Tk);
                const Kmc   = this.arrhenius(272.38, 79430, Tk);
                const Kmo   = this.arrhenius(165.82, 36380, Tk);
                const GammaStar = this.arrhenius(42.75, 37830, Tk);
                const Rd    = this.arrhenius(Rd25, 46390, Tk);

                const alpha = this.baseAlpha * emersonBoost;
                const I2 = alpha * ppfd;
                const J = (I2 + Jmax - Math.sqrt(Math.max(0, Math.pow(I2 + Jmax, 2) - 4 * this.theta * I2 * Jmax))) / (2 * this.theta);

                const effWater = waterPct + (mycoPct / 100) * 10;
                const waterStress = clamp((effWater - 14) / 54, 0.14, 1.0) * (1 - mulder.rootRot * 0.45);
                const g0 = 0.012;
                const g1 = 9.2 * waterStress;
                let Ci = Ca * 0.72;
                let An = 0, Ac = 0, Aj = 0, Ap = 3 * TPU, gs = 0.25;

                for (let iter = 0; iter < 5; iter++) {
                    Ac = (Vcmax * (Ci - GammaStar)) / (Ci + Kmc * (1 + this.O2 / Kmo));
                    Aj = (J * (Ci - GammaStar)) / (4 * Ci + 8 * GammaStar);
                    Ap = 3 * TPU;
                    An = Math.min(Ac, Aj, Ap) - Rd;
                    gs = clamp(g0 + g1 * (Math.max(0.1, An) * (rh / 100)) / Math.max(50, Ca), 0.02, 0.95);
                    Ci = clamp(Ca - (1.6 * An) / gs, GammaStar + 5, Ca);
                }

                let limitation = 'RuBP-REGENERATION LIMITIERT (Aj)';
                if (ppfd < 20) limitation = 'DUNKELATMUNG / NACHTPHASE (Rd)';
                else if (Ac <= Aj && Ac <= Ap) limitation = 'RUBISCO / CO₂-LIMITIERT (Ac)';
                else if (Ap <= Ac && Ap <= Aj) limitation = 'TRIOSEPHOSPHAT-LIMITIERT (Ap)';

                return { An: Math.max(-2.2, An), Ac, Aj, Ap, Rd, Vcmax, Jmax, gs, Ci, limitation };
            }
        }

        // =========================================================================
        // MODULE 4: GRAAMANS / PENMAN–MONTEITH + WIND AERODYNAMIC CONDUCTANCE g_b
        // =========================================================================
        class GraamansEnergyBalanceEngine {
            tetensSVP(tempC) {
                return 0.6108 * Math.exp((17.27 * tempC) / (tempC + 237.3));
            }

            compute(TairC, rh, ppfd, gs, windMS, lai, day) {
                const ea = this.tetensSVP(TairC) * (rh / 100);
                const Rn = ppfd * 0.217 * 0.86;
                const rhoCp = 1200;
                const gamma = 0.066;
                // Aerodynamische Grenzschichtleitfähigkeit g_b als Funktion der Windgeschwindigkeit u (m/s)
                const gb = 0.008 + 0.042 * Math.sqrt(Math.max(0.03, windMS));
                const gs_ms = gs * 0.0245;

                let Tleaf = TairC - 0.8, vpdLeaf = 1.0, lambdaE = 0;
                for (let i = 0; i < 6; i++) {
                    const esLeaf = this.tetensSVP(Tleaf);
                    vpdLeaf = Math.max(0.04, esLeaf - ea);
                    const gTotal = (gb * gs_ms) / Math.max(0.0001, gb + gs_ms);
                    lambdaE = (rhoCp / gamma) * gTotal * vpdLeaf;
                    const H = Rn - lambdaE;
                    Tleaf = clamp(TairC + H / (rhoCp * gb * 2.15), TairC - 5.0, TairC + 6.5);
                }

                const canopyArea = 0.02 + clamp(lai * 0.14, 0.01, 0.62);
                const etMmDay = (lambdaE / 2.45e6) * 86400;
                const etMlPlantDay = Math.max(10, etMmDay * canopyArea * 1000 * (day >= 36 ? 0.62 : 0.82));

                return { Tleaf, vpdLeaf, lambdaE, etMlPlantDay, gb };
            }
        }

        // =========================================================================
        // MODULE 5: OPENGROWBOX CLOSED-LOOP PID CONTROLLER
        // =========================================================================
        class PIDController {
            constructor(kp, ki, kd, minOut = 0, maxOut = 100) {
                this.kp = kp; this.ki = ki; this.kd = kd;
                this.minOut = minOut; this.maxOut = maxOut;
                this.integral = 0; this.prevError = 0;
            }
            update(setpoint, measured, dt) {
                const error = setpoint - measured;
                this.integral = clamp(this.integral + error * dt, -20, 20);
                const derivative = dt > 0 ? (error - this.prevError) / dt : 0;
                this.prevError = error;
                return {
                    output: clamp(this.kp * error + this.ki * this.integral + this.kd * derivative, this.minOut, this.maxOut),
                    error
                };
            }
        }

        // =========================================================================
        // MODULE 6: UNIFIED GLSL BOTANICAL SHADER (SSS + WIND + MULDER + ANTHOCYAN + HEATMAPS)
        // =========================================================================
        const plantShaderUniforms = {
            uTime: { value: 0.0 },
            uWindSpeed: { value: 0.65 },
            uPlantTopY: { value: 4.0 },
            uSSSLightPos: { value: new THREE.Vector3(0, 11.5, 0) },
            uSSSColor: { value: new THREE.Color(0x6ee755) },
            uSSSIntensity: { value: 0.6 },
            uViewMode: { value: 0 },       // 0: SSS, 1: Beer-Lambert PPFD, 2: FLIR Thermo-IR
            uLAI: { value: 3.2 },
            uExtinctionK: { value: 0.68 },
            uPPFDNorm: { value: 0.65 },
            uTLeafC: { value: 23.5 },
            uTAirC: { value: 24.5 },
            // Biologische Symptome & Pigmente
            uNDeficit: { value: 0.0 },     // Basale Chlorose (unten -> oben)
            uPDeficit: { value: 0.0 },     // Dunkelgrün-Bronzierung
            uCaMgDeficit: { value: 0.0 },  // Interkostale Rostpunkte
            uTipBurn: { value: 0.0 },      // Verbrannte Blattspitzen
            uAnthocyanin: { value: 0.0 },  // Nachtkälte-Purpling
            uUVBFrost: { value: 0.2 },     // UVR8 Harz-Glitzern an oberen Blättern/Calyxen
            uCureOlive: { value: 0.0 }     // Post-Harvest Chlorophyll-Abbau -> Olivgold
        };

        function injectBotanicalShader(material, isCalyx = false) {
            material.onBeforeCompile = function(shader) {
                Object.keys(plantShaderUniforms).forEach(k => {
                    shader.uniforms[k] = plantShaderUniforms[k];
                });

                shader.vertexShader = shader.vertexShader
                    .replace('#include <common>', `
                        #include <common>
                        uniform float uTime;
                        uniform float uWindSpeed;
                        uniform float uPlantTopY;
                        varying vec3 vBotWorldPos;
                        varying vec3 vBotWorldNormal;
                        varying vec2 vLeafUV;
                        varying float vHeightNorm;
                    `)
                    .replace('#include <uv_vertex>', `
                        #include <uv_vertex>
                        vLeafUV = uv;
                    `)
                    .replace('#include <project_vertex>', `
                        vec4 botWorldPos = modelMatrix * vec4(transformed, 1.0);
                        float hNorm = clamp(botWorldPos.y / max(0.45, uPlantTopY), 0.0, 1.15);
                        vHeightNorm = hNorm;

                        // 3D Vertex-Shader Wind & Thigmomorphogenese-Turbulenz
                        float swayAmp = uWindSpeed * 0.026 * pow(clamp(hNorm, 0.0, 1.0), 1.35);
                        float flutter = ${isCalyx ? '0.35' : '1.0'} * uWindSpeed * 0.018 * vLeafUV.y;
                        float phase = botWorldPos.x * 2.3 + botWorldPos.z * 1.9 + botWorldPos.y * 1.1;
                        botWorldPos.x += sin(uTime * (1.8 + uWindSpeed * 1.4) + phase) * (swayAmp + flutter);
                        botWorldPos.z += cos(uTime * (1.5 + uWindSpeed * 1.2) + phase * 0.8) * (swayAmp * 0.8 + flutter);
                        botWorldPos.y -= abs(sin(uTime * 2.2 + phase)) * flutter * 0.35;

                        vBotWorldPos = botWorldPos.xyz;
                        vBotWorldNormal = normalize(mat3(modelMatrix) * objectNormal);

                        vec4 mvPosition = viewMatrix * botWorldPos;
                        gl_Position = projectionMatrix * mvPosition;
                    `);

                shader.fragmentShader = shader.fragmentShader
                    .replace('#include <common>', `
                        #include <common>
                        uniform vec3 uSSSLightPos;
                        uniform vec3 uSSSColor;
                        uniform float uSSSIntensity;
                        uniform int uViewMode;
                        uniform float uLAI;
                        uniform float uExtinctionK;
                        uniform float uPPFDNorm;
                        uniform float uTLeafC;
                        uniform float uTAirC;
                        uniform float uNDeficit;
                        uniform float uPDeficit;
                        uniform float uCaMgDeficit;
                        uniform float uTipBurn;
                        uniform float uAnthocyanin;
                        uniform float uUVBFrost;
                        uniform float uCureOlive;
                        varying vec3 vBotWorldPos;
                        varying vec3 vBotWorldNormal;
                        varying vec2 vLeafUV;
                        varying float vHeightNorm;

                        float hash21(vec2 p) {
                            p = fract(p * vec2(123.34, 456.21));
                            p += dot(p, p + 45.32);
                            return fract(p.x * p.y);
                        }

                        vec3 jetRamp(float t) {
                            t = clamp(t, 0.0, 1.0);
                            vec3 c1 = vec3(0.08, 0.07, 0.32);
                            vec3 c2 = vec3(0.02, 0.55, 0.82);
                            vec3 c3 = vec3(0.15, 0.82, 0.35);
                            vec3 c4 = vec3(0.98, 0.80, 0.10);
                            vec3 c5 = vec3(0.94, 0.22, 0.18);
                            vec3 c6 = vec3(1.00, 0.96, 0.98);
                            if (t < 0.22) return mix(c1, c2, t / 0.22);
                            if (t < 0.48) return mix(c2, c3, (t - 0.22) / 0.26);
                            if (t < 0.74) return mix(c3, c4, (t - 0.48) / 0.26);
                            if (t < 0.92) return mix(c4, c5, (t - 0.74) / 0.18);
                            return mix(c5, c6, (t - 0.92) / 0.08);
                        }

                        vec3 flirRamp(float t) {
                            t = clamp(t, 0.0, 1.0);
                            vec3 k1 = vec3(0.05, 0.02, 0.22);
                            vec3 k2 = vec3(0.42, 0.05, 0.58);
                            vec3 k3 = vec3(0.85, 0.18, 0.28);
                            vec3 k4 = vec3(0.98, 0.65, 0.08);
                            vec3 k5 = vec3(1.00, 0.98, 0.86);
                            if (t < 0.28) return mix(k1, k2, t / 0.28);
                            if (t < 0.55) return mix(k2, k3, (t - 0.28) / 0.27);
                            if (t < 0.82) return mix(k3, k4, (t - 0.55) / 0.27);
                            return mix(k4, k5, (t - 0.82) / 0.18);
                        }
                    `)
                    .replace('#include <dithering_fragment>', `
                        float hN = clamp(vHeightNorm, 0.0, 1.0);
                        float cumLAI = (1.0 - hN) * uLAI;
                        float beerFactor = exp(-uExtinctionK * cumLAI);

                        if (uViewMode == 1) {
                            // Beer-Lambert 3D PPFD-Heatmap I(z) = I_0 * exp(-k * LAI(z))
                            float localPPFD = clamp(uPPFDNorm * beerFactor * (0.82 + 0.18 * max(0.0, vBotWorldNormal.y)), 0.0, 1.0);
                            gl_FragColor.rgb = jetRamp(localPPFD);
                        } else if (uViewMode == 2) {
                            // FLIR Thermo-IR Blatttemperatur-Karte
                            float localTemp = uTLeafC + (hN - 0.45) * 2.1 * uPPFDNorm + (1.0 - beerFactor) * -0.9;
                            float tNorm = clamp((localTemp - 15.0) / 20.0, 0.0, 1.0);
                            gl_FragColor.rgb = flirRamp(tNorm);
                        } else {
                            // 1) Stickstoff-Mangel: Basale Chlorose (unten zuerst gelb)
                            float basalMask = smoothstep(0.75, 0.05, hN);
                            float nChloro = clamp(uNDeficit * basalMask * 1.25, 0.0, 0.92);
                            gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.86, 0.78, 0.22), nChloro);

                            // 2) Phosphor-Mangel: Dunkelgrün-bläulich mit Anthocyan-Bronzierung
                            gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.14, 0.20, 0.18), uPDeficit * 0.55);

                            // 3) CalMag-Mangel: Prozedurale rostbraune Interkostal-Punkte
                            if (uCaMgDeficit > 0.04) {
                                float spotNoise = hash21(floor(vLeafUV * vec2(26.0, 48.0)));
                                float midMask = smoothstep(0.08, 0.35, abs(vLeafUV.x - 0.5));
                                if (spotNoise > (1.0 - uCaMgDeficit * 0.42) && midMask > 0.2) {
                                    gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.48, 0.23, 0.07), 0.82);
                                }
                            }

                            // 4) Nutrient Burn: Verbrannte Blattspitzen bei hohem EC/N
                            ${isCalyx ? '' : `
                            if (uTipBurn > 0.03) {
                                float tipStart = 1.0 - uTipBurn * 0.24;
                                float tipMask = smoothstep(tipStart, 1.0, vLeafUV.y);
                                gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.38, 0.22, 0.08), tipMask * 0.92);
                            }
                            `}

                            // 5) Anthocyan-Purpling bei kühlen Nächten (obere Krone & Ränder/Calyxe)
                            if (uAnthocyanin > 0.02) {
                                float edgeMask = ${isCalyx ? '0.85' : 'smoothstep(0.18, 0.48, abs(vLeafUV.x - 0.5)) * 0.75 + smoothstep(0.55, 1.0, vLeafUV.y) * 0.35'};
                                float topMask = smoothstep(0.28, 0.95, hN);
                                float purp = clamp(uAnthocyanin * topMask * edgeMask, 0.0, 0.82);
                                gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.26, 0.07, 0.34), purp);
                            }

                            // 6) UV-B / UVR8 Harz-Frost an Calyxen & oberen Zuckerblättern
                            float frostZone = ${isCalyx ? '0.85' : 'smoothstep(0.62, 0.98, hN) * (1.0 - vLeafUV.y * 0.5)'};
                            float microGlint = hash21(floor(vBotWorldPos.xz * 120.0 + vBotWorldPos.y * 90.0));
                            if (uUVBFrost > 0.05 && microGlint > (0.93 - uUVBFrost * 0.16)) {
                                gl_FragColor.rgb += vec3(0.32, 0.36, 0.38) * frostZone * uUVBFrost;
                            }

                            // 7) Post-Harvest Curing: Chlorophyll-Abbau -> Olivgold
                            if (uCureOlive > 0.01) {
                                gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.42, 0.39, 0.20), uCureOlive * 0.78);
                            }

                            // 8) Barré-Brisebois Subsurface Scattering (SSS)
                            vec3 sssL = normalize(uSSSLightPos - vBotWorldPos);
                            vec3 sssV = normalize(cameraPosition - vBotWorldPos);
                            vec3 sssH = normalize(sssL + normalize(vBotWorldNormal) * 0.48);
                            float sssTerm = pow(clamp(dot(sssV, -sssH), 0.0, 1.0), 2.6) * beerFactor;
                            gl_FragColor.rgb += uSSSColor * sssTerm * uSSSIntensity;
                        }
                        #include <dithering_fragment>
                    `);
            };
            material.needsUpdate = true;
        }

        // =========================================================================
        // SIMULATIONS-STATE (INKL. ALLER 12 NEUEN FAKTOREN)
        // =========================================================================
        const state = {
            day: 62,
            isPlaying: false,
            timeMode: 'lapse',
            speed: 1,
            genetics: 'hybrid',
            autoflower: false,
            training: 'natural',
            lollipop: 0,
            climateMode: 'manual',
            spectrum: 'auto',
            photoperiod: 12,
            isNightView: false,
            viewMode: 'sss',
            targetVPD: 1.20,
            ppfd: 850,
            uvb: 1.2,
            farRed: 6,
            temp: 24.5,
            dif: 5.5,
            rh: 52,
            co2: 650,
            wind: 0.65,
            substrate: 'soil',
            water: 78,
            doMgL: 8.2,
            tRoot: 20.5,
            myco: 65,
            ph: 6.2,
            n: 130,
            p: 75,
            k: 210,
            camg: 145,
            si: 55,
            ipmActive: false,
            showAttractors: false,
            showFlow: false,
            showLabels: false,
            curveMode: 'ppfd',
            actuators: { fan: 48, hum: 30, led: 65, co2: 22, pidErr: 0 }
        };

        const GENETICS = {
            sativa: { name: 'Sativa Landrace', heightMul: 1.22, leafWidth: 0.74, colaRadius: 0.86, yieldMul: 1.06, thc: 24.0, cbd: 0.5, myrc: 0.55, lim: 1.15, cary: 0.48, pin: 0.95 },
            hybrid: { name: 'Balanced Hybrid', heightMul: 1.00, leafWidth: 1.00, colaRadius: 1.00, yieldMul: 1.00, thc: 22.0, cbd: 0.9, myrc: 0.92, lim: 0.82, cary: 0.72, pin: 0.55 },
            indica: { name: 'Indica Kush',     heightMul: 0.82, leafWidth: 1.28, colaRadius: 1.24, yieldMul: 0.97, thc: 20.8, cbd: 1.6, myrc: 1.35, lim: 0.45, cary: 1.08, pin: 0.35 }
        };

        const scEngine = new SpaceColonizationEngine({ x: 1.15, yMin: -1.46, yMax: -0.06, z: 1.15 });
        const mulderEngine = new MulderNutritionEngine();
        const fvcbEngine = new FvCBPhotosynthesisEngine();
        const energyEngine = new GraamansEnergyBalanceEngine();
        const pidVPD = new PIDController(45, 10, 6, 0, 100);
        const pidCO2 = new PIDController(0.18, 0.03, 0.02, 0, 100);

        let lastTelemetry = {};
        let ipmState = { botrytis: 5, pm: 6, mites: 4, pythium: 3 };

        // =========================================================================
        // THREE.JS r160 SZENE, KAMERA, RENDERER & BELEUCHTUNG
        // =========================================================================
        const container = document.getElementById('canvas-container');
        const scene = new THREE.Scene();
        scene.fog = new THREE.FogExp2(0x050a10, 0.029);

        const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 120);
        camera.position.set(6.4, 5.1, 8.4);

        let renderer;
        try {
            renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        } catch {
            document.getElementById('webglStatus').hidden = false;
            return;
        }
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
        renderer.setSize(window.innerWidth, window.innerHeight);
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.shadowMap.autoUpdate = false;
        renderer.useLegacyLights = true;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMappingExposure = 1.02;
        container.appendChild(renderer.domElement);
        renderer.domElement.setAttribute('aria-label', 'Drehbare 3D-Ansicht der Beispielpflanze');
        const view = View3D.create(renderer.domElement, () => {
            renderer.setPixelRatio(Math.min(View3D.sharpness(), 1.5));
            renderer.setSize(window.innerWidth, window.innerHeight);
        });
        view.mount(container, 'botany');
        renderer.domElement.addEventListener('webglcontextlost', () => {
            document.getElementById('webglStatus').hidden = false;
        });

        const hemiLight = new THREE.HemisphereLight(0xe4ebe2, 0x293324, 0.56);
        scene.add(hemiLight);

        const growLight = new THREE.SpotLight(0xffe8cc, 2.8, 28, Math.PI / 3.5, 0.65, 1.1);
        growLight.position.set(0, 11.5, 0);
        growLight.castShadow = true;
        growLight.shadow.mapSize.width = 1024;
        growLight.shadow.mapSize.height = 1024;
        scene.add(growLight);

        const rimLight = new THREE.DirectionalLight(0xd0ece0, 0.62);
        rimLight.position.set(-7, 6, -6);
        scene.add(rimLight);

        const fillLight = new THREE.DirectionalLight(0xffeed9, 0.48);
        fillLight.position.set(6, 3, 5);
        scene.add(fillLight);

        const coneMat = new THREE.MeshBasicMaterial({
            color: 0xe0f2fe, transparent: true, opacity: 0.038,
            side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending
        });
        const lightCone = new THREE.Mesh(new THREE.ConeGeometry(4.9, 11.5, 32, 1, true), coneMat);
        lightCone.position.set(0, 5.75, 0);
        scene.add(lightCone);

        // =========================================================================
        // PROZEDURALE BLATT-TEXTUREN & SHADER-MATERIALIEN
        // =========================================================================
        function createLeafletTextures() {
            const c = document.createElement('canvas'); c.width = 256; c.height = 512;
            const ctx = c.getContext('2d');
            const b = document.createElement('canvas'); b.width = 256; b.height = 512;
            const bctx = b.getContext('2d');

            const drawOutline = (g) => {
                g.beginPath();
                g.moveTo(128, 505);
                const steps = 16;
                for (let i = 1; i <= steps; i++) {
                    const t = i / steps, y = 505 - t * 495;
                    const w = Math.sin(Math.pow(t, 0.85) * Math.PI) * 92;
                    const tooth = (i < steps && i > 1) ? 14 * Math.sin(t * Math.PI) : 0;
                    g.lineTo(128 + w + tooth, y + 6);
                    g.lineTo(128 + w * 0.88, y - 5);
                }
                g.lineTo(128, 6);
                for (let i = steps; i >= 1; i--) {
                    const t = i / steps, y = 505 - t * 495;
                    const w = Math.sin(Math.pow(t, 0.85) * Math.PI) * 92;
                    const tooth = (i < steps && i > 1) ? 14 * Math.sin(t * Math.PI) : 0;
                    g.lineTo(128 - w * 0.88, y - 5);
                    g.lineTo(128 - w - tooth, y + 6);
                }
                g.closePath();
            };

            ctx.save(); drawOutline(ctx); ctx.clip();
            const grad = ctx.createLinearGradient(0, 512, 0, 0);
            grad.addColorStop(0, '#183f1c');
            grad.addColorStop(0.5, '#29692e');
            grad.addColorStop(1, '#478e41');
            ctx.fillStyle = grad; ctx.fillRect(0, 0, 256, 512);

            ctx.strokeStyle = 'rgba(153, 191, 111, 0.58)'; ctx.lineWidth = 3.5;
            ctx.beginPath(); ctx.moveTo(128, 510); ctx.lineTo(128, 12); ctx.stroke();

            ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(155, 212, 125, 0.36)';
            for (let i = 1; i < 16; i++) {
                const y = 480 - i * 29, sp = Math.sin((i / 16) * Math.PI) * 85;
                ctx.beginPath(); ctx.moveTo(128, y); ctx.quadraticCurveTo(128 + sp * 0.5, y - 12, 128 + sp, y - 28); ctx.stroke();
                ctx.beginPath(); ctx.moveTo(128, y); ctx.quadraticCurveTo(128 - sp * 0.5, y - 12, 128 - sp, y - 28); ctx.stroke();
            }
            const grain = createPRNG(271);
            for (let i = 0; i < 12500; i++) {
                ctx.fillStyle = i % 2 ? 'rgba(128,176,99,.13)' : 'rgba(10,38,12,.16)';
                ctx.fillRect(grain() * 256, grain() * 512, 1.7, 1.7);
            }
            ctx.restore();

            bctx.fillStyle = '#404040'; bctx.fillRect(0, 0, 256, 512);
            bctx.strokeStyle = '#ffffff'; bctx.lineWidth = 6;
            bctx.beginPath(); bctx.moveTo(128, 510); bctx.lineTo(128, 12); bctx.stroke();
            bctx.lineWidth = 2.5; bctx.strokeStyle = '#b0b0b0';
            for (let i = 1; i < 16; i++) {
                const y = 480 - i * 29, sp = Math.sin((i / 16) * Math.PI) * 85;
                bctx.beginPath(); bctx.moveTo(128, y); bctx.quadraticCurveTo(128 + sp * 0.5, y - 12, 128 + sp, y - 28); bctx.stroke();
                bctx.beginPath(); bctx.moveTo(128, y); bctx.quadraticCurveTo(128 - sp * 0.5, y - 12, 128 - sp, y - 28); bctx.stroke();
            }

            return { map: new THREE.CanvasTexture(c), bumpMap: new THREE.CanvasTexture(b) };
        }

        const leafTex = createLeafletTextures();
        leafTex.map.colorSpace = THREE.SRGBColorSpace;
        leafTex.map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        const stemMat = new THREE.MeshStandardMaterial({ color: 0x5c9646, roughness: 0.76, metalness: 0.05 });
        const petioleMat = new THREE.MeshStandardMaterial({ color: 0x5c9646, roughness: 0.72, metalness: 0.05 });

        const leafMat = new THREE.MeshStandardMaterial({
            map: leafTex.map, bumpMap: leafTex.bumpMap, bumpScale: 0.011,
            color: 0xdfead7, roughness: 0.64, metalness: 0, alphaTest: 0.35, side: THREE.DoubleSide
        });
        injectBotanicalShader(leafMat, false);

        const calyxMat = new THREE.MeshStandardMaterial({ color: 0x4c7c3e, roughness: 0.62, metalness: 0.06 });
        injectBotanicalShader(calyxMat, true);

        const pistilMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
        const rootMat = new THREE.MeshStandardMaterial({ color: 0xe6d7b2, roughness: 0.85 });

        // =========================================================================
        // LABOR-UMGEBUNG & 4-MODUS SUBSTRAT-WURZELKUBUS (SOIL, COCO, DWC, AERO)
        // =========================================================================
        const labGroup = new THREE.Group();
        scene.add(labGroup);

        const gridHelper = new THREE.GridHelper(18, 18, 0x22d3ee, 0x102336);
        gridHelper.position.y = -1.6;
        gridHelper.material.transparent = true;
        gridHelper.material.opacity = 0.15;
        labGroup.add(gridHelper);

        const axesHelper = new THREE.AxesHelper(2.2);
        axesHelper.position.set(-1.5, -1.58, -1.5);
        labGroup.add(axesHelper);

        const boundingBox = new THREE.LineSegments(
            new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
            new THREE.LineBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.22 })
        );
        labGroup.add(boundingBox);

        const cubeGroup = new THREE.Group();
        cubeGroup.position.y = -0.8;
        scene.add(cubeGroup);

        const glassGeo = new THREE.BoxGeometry(2.8, 1.6, 2.8);
        cubeGroup.add(new THREE.Mesh(glassGeo, new THREE.MeshPhysicalMaterial({
            color: 0x67e8f9, transparent: true, opacity: 0.11, roughness: 0.15, depthWrite: false
        })));
        cubeGroup.add(new THREE.LineSegments(
            new THREE.EdgesGeometry(glassGeo),
            new THREE.LineBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.48 })
        ));

        // 1) Living Soil / Coco Deckschicht + Volumenblock
        const soilTopMat = new THREE.MeshStandardMaterial({ color: 0x231a14, roughness: 0.96 });
        const soilMesh = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.20, 2.68), soilTopMat);
        soilMesh.position.y = 0.69;
        soilMesh.receiveShadow = true;
        cubeGroup.add(soilMesh);

        const mediaBlockMat = new THREE.MeshStandardMaterial({
            color: 0x261b13, transparent: true, opacity: 0.32, roughness: 0.95, depthWrite: false
        });
        const mediaBlock = new THREE.Mesh(new THREE.BoxGeometry(2.66, 1.36, 2.66), mediaBlockMat);
        mediaBlock.position.y = -0.09;
        cubeGroup.add(mediaBlock);

        // 2) Coco-Perlit 70/30 weiße Perlit-Körner
        const perliteCount = 220;
        const perlitePos = new Float32Array(perliteCount * 3);
        for (let i = 0; i < perliteCount; i++) {
            perlitePos[i * 3] = (rand() - 0.5) * 2.55;
            perlitePos[i * 3 + 1] = -0.72 + rand() * 1.48;
            perlitePos[i * 3 + 2] = (rand() - 0.5) * 2.55;
        }
        const perliteGeo = new THREE.BufferGeometry();
        perliteGeo.setAttribute('position', new THREE.BufferAttribute(perlitePos, 3));
        const perlitePoints = new THREE.Points(perliteGeo, new THREE.PointsMaterial({
            color: 0xf1f5f9, size: 0.048, transparent: true, opacity: 0.85
        }));
        perlitePoints.visible = false;
        cubeGroup.add(perlitePoints);

        // 3) DWC Hydroponik Wasservolumen + Luftstein + aufsteigende DO-Bläschen
        const dwcWaterMat = new THREE.MeshPhysicalMaterial({
            color: 0x0284c7, transparent: true, opacity: 0.26, roughness: 0.12, depthWrite: false
        });
        const dwcWater = new THREE.Mesh(new THREE.BoxGeometry(2.68, 1.34, 2.68), dwcWaterMat);
        dwcWater.position.y = -0.10;
        dwcWater.visible = false;
        cubeGroup.add(dwcWater);

        const airStone = new THREE.Mesh(
            new THREE.CylinderGeometry(0.22, 0.22, 0.10, 16),
            new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.7 })
        );
        airStone.position.y = -0.72;
        airStone.visible = false;
        cubeGroup.add(airStone);

        const maxBubbles = 220;
        const bubblePos = new Float32Array(maxBubbles * 3);
        const bubbleMeta = [];
        for (let i = 0; i < maxBubbles; i++) {
            const a = rand() * Math.PI * 2, r = rand() * 0.85;
            bubbleMeta.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, y: -0.7 + rand() * 1.25, speed: 0.45 + rand() * 0.65, wobble: rand() * 6.28 });
        }
        const bubbleGeo = new THREE.BufferGeometry();
        bubbleGeo.setAttribute('position', new THREE.BufferAttribute(bubblePos, 3));
        const bubblePoints = new THREE.Points(bubbleGeo, new THREE.PointsMaterial({
            color: 0xe0f2fe, size: 0.042, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending
        }));
        bubblePoints.visible = false;
        cubeGroup.add(bubblePoints);

        // 4) Aeroponik Sprühnebel + NetPot-Kragen
        const netPot = new THREE.Mesh(
            new THREE.CylinderGeometry(0.32, 0.22, 0.26, 14),
            new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 })
        );
        netPot.position.y = 0.68;
        netPot.visible = false;
        cubeGroup.add(netPot);

        const mistCount = 200;
        const mistPos = new Float32Array(mistCount * 3);
        const mistMeta = [];
        for (let i = 0; i < mistCount; i++) {
            mistMeta.push({
                x: (rand() - 0.5) * 2.3, y: -0.68 + rand() * 1.3, z: (rand() - 0.5) * 2.3,
                vx: (rand() - 0.5) * 0.35, vy: 0.12 + rand() * 0.25, phase: rand() * 6.28
            });
        }
        const mistGeo = new THREE.BufferGeometry();
        mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPos, 3));
        const aeroMist = new THREE.Points(mistGeo, new THREE.PointsMaterial({
            color: 0xbae6fd, size: 0.075, transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, depthWrite: false
        }));
        aeroMist.visible = false;
        cubeGroup.add(aeroMist);

        // =========================================================================
        // SPACE-COLONIZATION WURZELN + GOLDEN MYKORRHIZA-HYPHEN NETZWERK
        // =========================================================================
        const rootSegCount = scEngine.nodes.length - 1;
        const rootInstanced = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.65, 1, 6), rootMat, rootSegCount);
        scene.add(rootInstanced);

        // Golden schimmerndes Mykorrhiza-Hyphen-Netzwerk (Rhizophagus irregularis)
        const maxHyphaeSegs = 340;
        const hyphaePositions = new Float32Array(maxHyphaeSegs * 6);
        const hyphaeGeo = new THREE.BufferGeometry();
        hyphaeGeo.setAttribute('position', new THREE.BufferAttribute(hyphaePositions, 3));
        const hyphaeMat = new THREE.LineBasicMaterial({
            color: 0xfbbf24, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending
        });
        const hyphaeLines = new THREE.LineSegments(hyphaeGeo, hyphaeMat);
        scene.add(hyphaeLines);

        // Precompute Hyphae Offsets pro Wurzelknoten
        const hyphaeOffsets = [];
        for (let i = 1; i < scEngine.nodes.length; i++) {
            hyphaeOffsets.push(
                new THREE.Vector3((rand() - 0.5) * 0.28, (rand() - 0.5) * 0.18, (rand() - 0.5) * 0.28),
                new THREE.Vector3((rand() - 0.5) * 0.34, (rand() - 0.5) * 0.22, (rand() - 0.5) * 0.34)
            );
        }

        const dummyObj = new THREE.Object3D();
        const upVec = new THREE.Vector3(0, 1, 0);

        function updateRootAndMycoMesh(day, mycoPct, rootRot, substrate) {
            const metrics = scEngine.getMetrics(day, mycoPct);
            const maxWeight = scEngine.nodes[0].weight;

            // Wurzelfarbe: Weiß in Aero/DWC, Creme in Soil/Coco, Braun bei Hypoxie/Pythium
            const healthyRootCol = (substrate === 'aero' || substrate === 'dwc')
                ? new THREE.Color(0xf8fafc)
                : new THREE.Color(0xdccba3);
            rootMat.color.copy(healthyRootCol).lerp(new THREE.Color(0x4a2c16), rootRot * 0.88);

            for (let i = 1; i < scEngine.nodes.length; i++) {
                const idx = i - 1;
                if (i >= metrics.visibleCount) {
                    dummyObj.scale.set(0, 0, 0);
                    dummyObj.updateMatrix();
                    rootInstanced.setMatrixAt(idx, dummyObj.matrix);
                    continue;
                }
                const node = scEngine.nodes[i];
                const parent = scEngine.nodes[node.parent];
                const mid = parent.pos.clone().add(node.pos).multiplyScalar(0.5);
                const dir = node.pos.clone().sub(parent.pos);
                const len = dir.length();
                const radius = 0.007 + Math.pow(node.weight / maxWeight, 0.38) * 0.064;
                dummyObj.position.copy(mid);
                dummyObj.quaternion.setFromUnitVectors(upVec, dir.normalize());
                dummyObj.scale.set(radius, len * 1.04, radius);
                dummyObj.updateMatrix();
                rootInstanced.setMatrixAt(idx, dummyObj.matrix);
            }
            rootInstanced.instanceMatrix.needsUpdate = true;

            // Update Mykorrhiza-Hyphen
            const activeHyphae = mycoPct > 2 ? Math.min(maxHyphaeSegs, Math.floor((metrics.visibleCount - 2) * (mycoPct / 100) * 1.35)) : 0;
            hyphaeLines.visible = activeHyphae > 0;
            hyphaeMat.opacity = 0.16 + (mycoPct / 100) * 0.46;
            const hArr = hyphaeGeo.attributes.position.array;
            let segIdx = 0;
            for (let i = 3; i < metrics.visibleCount && segIdx < activeHyphae; i++) {
                const nPos = scEngine.nodes[i].pos;
                const off = hyphaeOffsets[(i * 2) % hyphaeOffsets.length];
                const scale = 0.45 + (mycoPct / 100) * 0.75;
                hArr[segIdx * 6]     = nPos.x;
                hArr[segIdx * 6 + 1] = nPos.y;
                hArr[segIdx * 6 + 2] = nPos.z;
                hArr[segIdx * 6 + 3] = clamp(nPos.x + off.x * scale, -1.28, 1.28);
                hArr[segIdx * 6 + 4] = clamp(nPos.y + off.y * scale, -1.52, -0.05);
                hArr[segIdx * 6 + 5] = clamp(nPos.z + off.z * scale, -1.28, 1.28);
                segIdx++;
            }
            hyphaeGeo.setDrawRange(0, segIdx * 2);
            hyphaeGeo.attributes.position.needsUpdate = true;

            return metrics;
        }

        // Attraktor-Punktwolke
        const attrPos = new Float32Array(scEngine.attractors.length * 3);
        scEngine.attractors.forEach((a, i) => {
            attrPos[i * 3] = a.pos.x; attrPos[i * 3 + 1] = a.pos.y; attrPos[i * 3 + 2] = a.pos.z;
        });
        const attrGeo = new THREE.BufferGeometry();
        attrGeo.setAttribute('position', new THREE.BufferAttribute(attrPos, 3));
        const attractorPoints = new THREE.Points(attrGeo, new THREE.PointsMaterial({
            color: 0x22d3ee, size: 0.05, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending
        }));
        attractorPoints.visible = false;
        scene.add(attractorPoints);

        // =========================================================================
        // 3D SCROG-NETZ (SCREEN OF GREEN) & POST-HARVEST TROCKNUNGSSTANGE
        // =========================================================================
        const scrogGroup = new THREE.Group();
        const frameMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.65, roughness: 0.3 });
        const scrogSize = 3.2;
        const barGeo = new THREE.CylinderGeometry(0.025, 0.025, scrogSize, 8);
        for (const s of [-1, 1]) {
            const b1 = new THREE.Mesh(barGeo, frameMat); b1.rotation.z = Math.PI / 2; b1.position.z = s * scrogSize / 2; scrogGroup.add(b1);
            const b2 = new THREE.Mesh(barGeo, frameMat); b2.rotation.x = Math.PI / 2; b2.position.x = s * scrogSize / 2; scrogGroup.add(b2);
        }
        // Weiße elastische ScroG-Gitterfäden
        const netPts = [];
        const cells = 8;
        for (let i = 1; i < cells; i++) {
            const p = -scrogSize / 2 + (i / cells) * scrogSize;
            netPts.push(new THREE.Vector3(p, 0, -scrogSize / 2), new THREE.Vector3(p, 0, scrogSize / 2));
            netPts.push(new THREE.Vector3(-scrogSize / 2, 0, p), new THREE.Vector3(scrogSize / 2, 0, p));
        }
        const netLines = new THREE.LineSegments(
            new THREE.BufferGeometry().setFromPoints(netPts),
            new THREE.LineBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.55 })
        );
        scrogGroup.add(netLines);
        scrogGroup.visible = false;
        scene.add(scrogGroup);

        const dryingBar = new THREE.Mesh(
            new THREE.CylinderGeometry(0.032, 0.032, 3.4, 10),
            new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.7, roughness: 0.3 })
        );
        dryingBar.rotation.z = Math.PI / 2;
        dryingBar.position.set(0, 5.25, 0);
        dryingBar.visible = false;
        scene.add(dryingBar);

        // =========================================================================
        // PROZEDURALE 3D-CANNABISPFLANZE (NATÜRLICH, TOPPING, LST, MAINLINING, SCROG)
        // =========================================================================
        const plantGroup = new THREE.Group();
        scene.add(plantGroup);

        function createCurvedLeafletGeo() {
            const geo = new THREE.PlaneGeometry(0.44, 1.0, 6, 14);
            geo.translate(0, 0.5, 0);
            const pos = geo.attributes.position;
            for (let i = 0; i < pos.count; i++) {
                const y = pos.getY(i), x = pos.getX(i);
                pos.setZ(i, -Math.pow(y, 2) * 0.18 + Math.abs(x) * 0.22 + x * 0.22 * Math.sin(y * Math.PI));
            }
            geo.computeVertexNormals();
            return geo;
        }
        const sharedLeafletGeo = createCurvedLeafletGeo();

        function createFanLeaf(fingerCount) {
            const leafGroup = new THREE.Group();
            const petiole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.54, 5), petioleMat);
            petiole.rotation.x = Math.PI / 2; petiole.position.z = 0.27;
            leafGroup.add(petiole);

            const bladePivot = new THREE.Group();
            bladePivot.position.z = 0.53;
            leafGroup.add(bladePivot);

            const half = Math.floor(fingerCount / 2);
            for (let i = -half; i <= half; i++) {
                const ratio = half === 0 ? 0 : Math.abs(i) / half;
                const finger = new THREE.Mesh(sharedLeafletGeo, leafMat);
                finger.rotation.x = Math.PI / 2 + 0.12;
                finger.rotation.z = -i * (fingerCount >= 7 ? 0.49 : 0.60);
                finger.scale.set(1 - ratio * 0.35, 1 - ratio * 0.48, 1);
                finger.castShadow = true;
                bladePivot.add(finger);
            }
            leafGroup.userData.bladePivot = bladePivot;
            return leafGroup;
        }

        function createCola(isMain = false) {
            const colaGroup = new THREE.Group();
            const height = isMain ? 1.52 : 0.90;
            const clusters = isMain ? 24 : 14;
            const calyxGeo = new THREE.DodecahedronGeometry(0.11, 1);
            const pistilGeo = new THREE.CylinderGeometry(0.005, 0.002, 0.22, 4);

            for (let i = 0; i < clusters; i++) {
                const t = i / clusters, y = t * height;
                const r = (1 - Math.pow(t, 1.3)) * (isMain ? 0.32 : 0.21) + 0.05;
                const ang = i * 2.39996;

                const calyx = new THREE.Mesh(calyxGeo, calyxMat);
                calyx.position.set(Math.cos(ang) * r * 0.65, y, Math.sin(ang) * r * 0.65);
                const s = (1 - t * 0.45) * (isMain ? 1.15 : 0.86) * (0.8 + rand() * 0.4);
                calyx.scale.set(s, s * 1.25, s);
                calyx.rotation.set(rand(), rand(), rand());
                calyx.castShadow = true;
                colaGroup.add(calyx);

                if (i % 2 === 0) {
                    for (let p = 0; p < 2; p++) {
                        const pistil = new THREE.Mesh(pistilGeo, pistilMat);
                        const pa = ang + (p - 0.5) * 0.8;
                        pistil.position.set(Math.cos(pa) * (r + 0.06), y + 0.04, Math.sin(pa) * (r + 0.06));
                        pistil.rotation.set((rand() - 0.5) * 1.4, pa, (rand() - 0.5) * 1.4);
                        colaGroup.add(pistil);
                    }
                }
                if (i % 3 === 0 && t < 0.88) {
                    const sLeaf = new THREE.Mesh(sharedLeafletGeo, leafMat);
                    sLeaf.position.set(Math.cos(ang) * r * 0.4, y, Math.sin(ang) * r * 0.4);
                    sLeaf.rotation.y = -ang + Math.PI / 2; sLeaf.rotation.x = Math.PI / 2.6;
                    const ls = (isMain ? 0.46 : 0.33) * (1 - t * 0.4);
                    sLeaf.scale.set(ls, ls * 1.1, ls);
                    colaGroup.add(sLeaf);
                }
            }

            const pCount = isMain ? 175 : 85;
            const pPos = new Float32Array(pCount * 3);
            for (let i = 0; i < pCount; i++) {
                const t = rand(), r = (1 - Math.pow(t, 1.2)) * (isMain ? 0.42 : 0.26) + 0.06, a = rand() * Math.PI * 2;
                pPos[i * 3] = Math.cos(a) * r; pPos[i * 3 + 1] = t * height; pPos[i * 3 + 2] = Math.sin(a) * r;
            }
            const pGeo = new THREE.BufferGeometry();
            pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
            const pMat = new THREE.PointsMaterial({ color: 0xf8fafc, size: 0.033, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending });
            colaGroup.add(new THREE.Points(pGeo, pMat));
            colaGroup.userData.sparkleMat = pMat;
            return colaGroup;
        }

        // A shared centreline keeps the growing stem, nodes and apex in contact.
        const axisPoint = (t, height, bend) => new THREE.Vector3(
            bend * t * (0.65 + 0.35 * Math.sin(t * 8)),
            t * height,
            bend * t * 0.43 * Math.sin(t * 6 + 0.4)
        );

        const ribbedStem = stemMat.clone();
        ribbedStem.color.setHex(0xffffff);
        ribbedStem.vertexColors = true;
        const bark = new THREE.Color(0x697944), shoot = new THREE.Color(0x63833f);
        function makeStem(rings, sides) {
            const geo = new THREE.BufferGeometry();
            const count = (rings + 1) * sides;
            geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
            geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
            const triangles = [];
            for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) {
                const a = i * sides + j, b = i * sides + (j + 1) % sides;
                triangles.push(a, a + sides, b, b, a + sides, b + sides);
            }
            const tip = rings * sides;
            for (let j = 1; j < sides - 1; j++) triangles.push(tip, tip + j + 1, tip + j);
            geo.setIndex(triangles);
            const mesh = new THREE.Mesh(geo, ribbedStem);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            return {mesh, rings, sides};
        }

        function shapeStem({mesh, rings, sides}, path, radius, nodes = []) {
            const {position, color} = mesh.geometry.attributes;
            const tint = new THREE.Color();
            for (let row = 0; row <= rings; row++) {
                const t = row / rings, p = path(t);
                const tangent = path(Math.min(1, t + .005)).sub(path(Math.max(0, t - .005))).normalize();
                const right = new THREE.Vector3(tangent.y, -tangent.x, 0).normalize();
                const across = right.clone().cross(tangent);
                const swelling = nodes.reduce((sum, node) => sum + .14 * Math.exp(-((t - node) ** 2) / .00014), 1);
                const width = radius * swelling * (0.09 + 0.91 * (1 - t) ** 0.73);
                for (let j = 0; j < sides; j++) {
                    const angle = j / sides * Math.PI * 2;
                    const rib = Math.cos(5 * angle + 0.6 * t);
                    const r = width * (1 + rib * .08);
                    const index = row * sides + j;
                    const surface = p.clone().addScaledVector(right, Math.cos(angle) * r)
                        .addScaledVector(across, Math.sin(angle) * r);
                    position.setXYZ(index, surface.x, surface.y, surface.z);
                    tint.copy(bark).lerp(shoot, t).multiplyScalar(.91 + .12 * rib);
                    color.setXYZ(index, tint.r, tint.g, tint.b);
                }
            }
            position.needsUpdate = color.needsUpdate = true;
            mesh.geometry.computeVertexNormals();
            mesh.geometry.computeBoundingSphere();
        }

        const mainStem = makeStem(65, 12);
        plantGroup.add(mainStem.mesh);
        const apex = new THREE.Group();
        const newLeaves = [createFanLeaf(3), createFanLeaf(3)];
        newLeaves.forEach((leaf, i) => {
            leaf.rotation.set(-.35, i * Math.PI, 0);
            apex.add(leaf);
        });
        plantGroup.add(apex);

        const cotyledonGroup = new THREE.Group();
        const cotGeo = new THREE.SphereGeometry(0.14, 10, 8); cotGeo.scale(1.4, 0.25, 0.8);
        const cotMat = new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.6 });
        for (const s of [-1, 1]) {
            const cot = new THREE.Mesh(cotGeo, cotMat);
            cot.position.set(s * 0.16, 0, 0); cot.rotation.z = -s * 0.15;
            cotyledonGroup.add(cot);
        }
        plantGroup.add(cotyledonGroup);

        const nodeConfigs = [
            { yNorm: 0.15, fingers: 1, minDay: 5,  branch: false },
            { yNorm: 0.26, fingers: 3, minDay: 10, branch: true  },
            { yNorm: 0.38, fingers: 5, minDay: 16, branch: true  },
            { yNorm: 0.51, fingers: 7, minDay: 22, branch: true  },
            { yNorm: 0.64, fingers: 9, minDay: 28, branch: true  },
            { yNorm: 0.77, fingers: 7, minDay: 34, branch: true  },
            { yNorm: 0.89, fingers: 5, minDay: 40, branch: false }
        ];

        const nodes = [], allColas = [];
        nodeConfigs.forEach((cfg, idx) => {
            const nodeGroup = new THREE.Group();
            nodeGroup.rotation.y = idx * (Math.PI / 2) + (rand() - 0.5) * 0.20;
            plantGroup.add(nodeGroup);

            const pairLeaves = [], pairBranches = [];
            for (const side of [-1, 1]) {
                const leaf = createFanLeaf(cfg.fingers);
                leaf.rotation.y = side === 1 ? 0 : Math.PI;
                leaf.rotation.x = 0.28;
                nodeGroup.add(leaf);
                pairLeaves.push(leaf);

                if (cfg.branch) {
                    const br = new THREE.Group();
                    br.rotation.y = side === 1 ? Math.PI / 2 : -Math.PI / 2;
                    br.rotation.z = -side * 0.52;
                    br.rotation.set(0, side > 0 ? 0.25 : Math.PI + 0.18, 0);
                    const brLen = 1.10 - idx * 0.085;
                    const path = t => new THREE.Vector3(brLen * t, brLen * (.28 * t + .46 * t * t), .10 * Math.sin(t * 3));
                    const branchStem = makeStem(20, 8);
                    shapeStem(branchStem, path, .021 - idx * .0014, [.31, .62, .83]);
                    br.add(branchStem.mesh);
                    const leaves = [.31, .62, .83].map((at, j) => {
                        const leaf = createFanLeaf(Math.max(3, cfg.fingers - 2));
                        leaf.position.copy(path(at));
                        leaf.rotation.set(.16 + j * .08, j % 2 ? -.58 : 2.25, 0);
                        br.add(leaf);
                        return leaf;
                    });
                    const sideCola = createCola(false);
                    sideCola.position.copy(path(1));
                    br.add(sideCola);
                    allColas.push({ cola: sideCola, mode: 'side', yNorm: cfg.yNorm });

                    nodeGroup.add(br);
                    pairBranches.push({ group: br, side, leaves, sideCola });
                }
            }
            nodes.push({ group: nodeGroup, cfg, pairLeaves, pairBranches });
        });

        const mainCola = createCola(true);
        plantGroup.add(mainCola);
        allColas.push({ cola: mainCola, mode: 'single', yNorm: 1.0 });

        // Topping Zwillings-Gabel
        const toppingGroup = new THREE.Group();
        plantGroup.add(toppingGroup);
        for (const side of [-1, 1]) {
            const fork = new THREE.Group();
            fork.rotation.z = side * 0.44;
            const fStem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.036, 0.95, 6), stemMat);
            fStem.position.y = 0.47;
            fork.add(fStem);
            const twin = createCola(true);
            twin.position.y = 0.76; twin.scale.setScalar(0.85);
            fork.add(twin);
            allColas.push({ cola: twin, mode: 'topping', yNorm: 0.95 });
            toppingGroup.add(fork);
        }
        toppingGroup.visible = false;

        // Mainlining / 8-Cola Symmetrischer Manifold + ScroG Canopy-Kronen
        const manifoldGroup = new THREE.Group();
        plantGroup.add(manifoldGroup);
        const manifoldSpokes = [];
        for (let i = 0; i < 8; i++) {
            const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
            const spoke = new THREE.Group();
            spoke.rotation.y = ang;

            // Horizontaler Manifold-Arm + vertikaler Steig-Trieb
            const hArm = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.030, 0.92, 6), stemMat);
            hArm.rotation.z = -Math.PI / 2 + 0.16;
            hArm.position.set(0.45, 0.08, 0);
            spoke.add(hArm);

            const riser = new THREE.Group();
            riser.position.set(0.88, 0.15, 0);
            const vStem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.85, 6), stemMat);
            vStem.position.y = 0.42;
            riser.add(vStem);

            const mLeaf = createFanLeaf(5);
            mLeaf.position.y = 0.45; mLeaf.scale.setScalar(0.62);
            riser.add(mLeaf);

            const mCola = createCola(false);
            mCola.position.y = 0.76;
            riser.add(mCola);
            allColas.push({ cola: mCola, mode: 'manifold', yNorm: 0.92 });

            spoke.add(riser);
            manifoldGroup.add(spoke);
            manifoldSpokes.push({ spoke, hArm, riser, mCola });
        }
        manifoldGroup.visible = false;

        // =========================================================================
        // 3D VASCULAR TRANSPIRATION FLOW PARTIKEL
        // =========================================================================
        const flowCount = 150;
        const flowGeo = new THREE.BufferGeometry();
        const flowPos = new Float32Array(flowCount * 3);
        const flowData = [];
        for (let i = 0; i < flowCount; i++) {
            flowData.push({ progress: rand(), angle: rand() * Math.PI * 2, speed: 0.14 + rand() * 0.12, spread: 0.35 + rand() * 0.75 });
        }
        flowGeo.setAttribute('position', new THREE.BufferAttribute(flowPos, 3));
        const flowParticles = new THREE.Points(flowGeo, new THREE.PointsMaterial({
            color: 0x22d3ee, size: 0.055, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending
        }));
        scene.add(flowParticles);

        // =========================================================================
        // 3D ANATOMIE-PINS & KAMERA-PRESETS
        // =========================================================================
        let currentPlantHeight = 4.0;
        let currentFlowSpeed = 1.0;
        let cameraTarget = [0, 2.4, 0], cameraDistance = 11.6, cameraPreset = 'overview';

        function setCameraPreset(preset, immediate = false) {
            const h = currentPlantHeight;
            let pos, target;
            if (preset === 'overview') {
                pos = new THREE.Vector3(6.4, Math.max(3.4, h * 0.92), 8.4);
                target = new THREE.Vector3(0, h * 0.48, 0);
            } else if (preset === 'cola') {
                pos = new THREE.Vector3(1.8, h + 0.65, 2.3);
                target = new THREE.Vector3(0, Math.max(0.8, h - 0.35), 0);
            } else if (preset === 'roots') {
                pos = new THREE.Vector3(3.3, 0.45, 3.9);
                target = new THREE.Vector3(0, -0.78, 0);
            }
            if (!pos) return;
            cameraPreset = preset;
            const offset = pos.sub(target);
            cameraTarget = target.toArray();
            cameraDistance = offset.length();
            view.go({turn: Math.atan2(offset.x, offset.z), tilt: Math.atan2(offset.y, Math.hypot(offset.x, offset.z))}, immediate);
        }

        const labelsLayer = document.getElementById('labels-layer');
        const anatomyAnchors = [
            { id: 'cola', label: 'Cola, UVR8 & Anthocyan', title: 'Blütenstand (Cola) & Sekundärmetabolite', desc: 'UV-B stimuliert über den UVR8-Photorezeptor Trichomdichte & THCA. Kühle Nächte (<17°C) induzieren Anthocyan-Purpling.', cam: 'cola', getPos: () => new THREE.Vector3(0, currentPlantHeight + 0.5, 0) },
            { id: 'leaf', label: 'Fächerblatt & Mulder-GLSL', title: 'Fächerblatt: SSS, Beer-Lambert & Mulder-Matrix', desc: 'Simuliert Subsurface Scattering, Beer-Lambert Lichtabschwächung I(z) sowie Mulder-Nährstoffantagonismen (Chlorose, CaMg-Rost, Tip-Burn).', cam: 'overview', getPos: () => new THREE.Vector3(1.15, currentPlantHeight * 0.58, 0.4) },
            { id: 'stem', label: 'Stamm (SiO₂ & Wind)', title: 'Thigmomorphogenese & Silizium-Zellwand', desc: 'Canopy-Wind (0.4–1.1 m/s) und Monokieselsäure (SiO₂) verdicken das Leitgewebe und reduzieren Turgor-Welken.', cam: 'overview', getPos: () => new THREE.Vector3(-0.2, currentPlantHeight * 0.32, 0.2) },
            { id: 'roots', label: 'Wurzeln, DO & Mykorrhiza', title: 'Rhizosphäre: Space Colonization, O₂ & Hyphen', desc: 'Gelöster Sauerstoff (DO) steuert die Wurzelatmung; Mykorrhiza-Hyphen erweitern das Absorptionsvolumen für Phosphor und Wasser.', cam: 'roots', getPos: () => new THREE.Vector3(0.55, -0.75, 0.55) }
        ];

        anatomyAnchors.forEach(a => {
            const el = document.createElement('button');
            el.className = 'anatomy-pin hidden px-2 py-1 rounded-full bg-slate-950/85 border border-cyan-400/70 text-[10px] font-mono-tech text-cyan-200 shadow-[0_0_10px_rgba(34,211,238,0.35)] flex items-center gap-1.5 cursor-pointer';
            el.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-ping"></span><span>${a.label}</span>`;
            el.addEventListener('click', () => {
                document.getElementById('tooltipTitle').textContent = a.title;
                document.getElementById('tooltipDesc').textContent = a.desc;
                document.getElementById('anatomyTooltip').classList.remove('hidden');
                setCameraPreset(a.cam);
            });
            labelsLayer.appendChild(el);
            a.el = el;
        });
        document.getElementById('closeTooltip').addEventListener('click', () => document.getElementById('anatomyTooltip').classList.add('hidden'));

        function updateAnatomyLabels() {
            const w = window.innerWidth, h = window.innerHeight;
            anatomyAnchors.forEach(a => {
                if (!state.showLabels || state.day > 90) { a.el.classList.add('hidden'); return; }
                const v = a.getPos().project(camera);
                if (v.z > 1) a.el.classList.add('hidden');
                else {
                    a.el.classList.remove('hidden');
                    a.el.style.left = `${(v.x * 0.5 + 0.5) * w}px`;
                    a.el.style.top = `${(-v.y * 0.5 + 0.5) * h}px`;
                }
            });
        }

        // =========================================================================
        // 2D CANVAS: 120x TRICHOM- & IPM-MIKROSKOP (MIT UV-B DICHTE, MEHLTAU & MILBEN)
        // =========================================================================
        const tCanvas = document.getElementById('trichomeCanvas');
        const tCtx = tCanvas.getContext('2d');
        const glands = [];
        for (let i = 0; i < 34; i++) {
            glands.push({
                x: 10 + (i / 33) * 290 + (rand() - 0.5) * 6,
                baseY: 87 + (rand() - 0.5) * 12,
                stalkH: 17 + rand() * 23,
                headR: 4.6 + rand() * 3.1,
                tilt: (rand() - 0.5) * 8,
                thr: rand(),
                uvSlot: rand(),
                phase: rand() * Math.PI * 2
            });
        }

        function renderTrichomeMicroscope(day, elapsed = 0) {
            const w = tCanvas.width, h = tCanvas.height;
            tCtx.clearRect(0, 0, w, h);

            const isPurp = plantShaderUniforms.uAnthocyanin.value > 0.25;
            const bg = tCtx.createLinearGradient(0, 0, 0, h);
            bg.addColorStop(0, '#040c14');
            bg.addColorStop(0.65, isPurp ? '#1d122b' : '#0d2620');
            bg.addColorStop(1, day > 90 ? '#36331e' : (isPurp ? '#30173d' : '#1b4228'));
            tCtx.fillStyle = bg; tCtx.fillRect(0, 0, w, h);

            // Blattoberfläche im Querschnitt
            tCtx.beginPath(); tCtx.moveTo(0, h); tCtx.quadraticCurveTo(w * 0.5, h - 28, w, h - 6); tCtx.lineTo(w, h); tCtx.closePath();
            tCtx.fillStyle = day > 90 ? '#474325' : (isPurp ? '#3b1c4a' : '#23592d');
            tCtx.fill();

            // IPM Mikroskop-Symptome: Spinnmilben-Saugpunkte & Echter Mehltau-Hyphenschleier
            if (ipmState.mites > 28) {
                const spots = Math.floor((ipmState.mites - 25) * 0.35);
                tCtx.fillStyle = 'rgba(250, 240, 170, 0.72)';
                for (let i = 0; i < spots; i++) {
                    const sx = (i * 47 + 19) % (w - 16) + 8;
                    const sy = h - 6 - ((i * 23) % 14);
                    tCtx.beginPath(); tCtx.arc(sx, sy, 1.7, 0, Math.PI * 2); tCtx.fill();
                }
            }
            if (ipmState.pm > 28) {
                const pmAlpha = clamp((ipmState.pm - 25) / 75, 0.08, 0.55);
                const pmGrad = tCtx.createRadialGradient(w * 0.5, h - 14, 5, w * 0.5, h - 14, 110);
                pmGrad.addColorStop(0, `rgba(248, 250, 252, ${pmAlpha})`);
                pmGrad.addColorStop(1, 'rgba(248, 250, 252, 0)');
                tCtx.fillStyle = pmGrad;
                tCtx.fillRect(0, h - 42, w, 42);
            }

            let pctClear = 100, pctMilky = 0, pctAmber = 0;
            const flowerG = smoothstep(44, 56, day);
            if (day >= 50) {
                const r = clamp((day - 50) / 40, 0, 1);
                pctAmber = Math.round(smoothstep(0.45, 1.0, r) * 38);
                pctMilky = Math.round(smoothstep(0.05, 0.72, r) * (100 - pctAmber));
                pctClear = Math.max(0, 100 - pctMilky - pctAmber);
            }

            // UV-B steigert aktive Drüsenköpfe (bis 1.38x Dichte)
            const uvbDensity = 0.78 + clamp(state.uvb / 3.4, 0, 1) * 0.60 - (state.uvb > 3.8 ? (state.uvb - 3.8) * 0.15 : 0);
            document.getElementById('pctClear').textContent = day < 46 ? '—' : pctClear + '%';
            document.getElementById('pctMilky').textContent = day < 46 ? '—' : pctMilky + '%';
            document.getElementById('pctAmber').textContent = day < 46 ? '—' : pctAmber + '%';
            document.getElementById('trichDensity').textContent = uvbDensity.toFixed(2) + 'x';

            const tag = document.getElementById('trichomeTag');
            if (ipmState.botrytis > 45 || ipmState.pm > 45 || ipmState.mites > 45) {
                tag.textContent = '⚠ PATHOGEN-BEFALL';
                tag.className = 'absolute bottom-1.5 right-2 text-[9px] font-mono-tech px-1.5 py-0.5 rounded bg-rose-500/30 text-rose-200 border border-rose-400';
            } else if (day > 90) {
                tag.textContent = 'CURING / GEREIFT';
                tag.className = 'absolute bottom-1.5 right-2 text-[9px] font-mono-tech px-1.5 py-0.5 rounded bg-purple-500/25 text-purple-300 border border-purple-500/40';
            } else if (day < 46) {
                tag.textContent = 'VEGETATIV';
                tag.className = 'absolute bottom-1.5 right-2 text-[9px] font-mono-tech px-1.5 py-0.5 rounded bg-slate-800/80 text-slate-300 border border-slate-600';
            } else if (day < 74) {
                tag.textContent = 'HARZBILDUNG';
                tag.className = 'absolute bottom-1.5 right-2 text-[9px] font-mono-tech px-1.5 py-0.5 rounded bg-cyan-500/25 text-cyan-300 border border-cyan-500/40';
            } else {
                tag.textContent = 'ERNTEREIF';
                tag.className = 'absolute bottom-1.5 right-2 text-[9px] font-mono-tech px-1.5 py-0.5 rounded bg-amber-500/25 text-amber-300 border border-amber-500/40';
            }

            if (flowerG <= 0.02) return;
            const visibleThreshold = clamp(uvbDensity / 1.38, 0.45, 1.0);
            glands.forEach(g => {
                if (g.uvSlot > visibleThreshold) return;
                const sway = Math.sin(elapsed * (1.2 + state.wind * 2.2) + g.phase) * (0.8 + state.wind * 1.6);
                const sH = g.stalkH * flowerG, hR = g.headR * (0.4 + 0.6 * flowerG);
                const tx = g.x + g.tilt * flowerG + sway, ty = g.baseY - sH;
                tCtx.beginPath(); tCtx.moveTo(g.x - 1.6, g.baseY); tCtx.quadraticCurveTo(g.x, g.baseY - sH * 0.5, tx, ty);
                tCtx.strokeStyle = isPurp ? 'rgba(216, 180, 254, 0.55)' : 'rgba(210, 238, 225, 0.55)';
                tCtx.lineWidth = 2.1; tCtx.stroke();

                const aR = pctAmber / 100, mR = (pctAmber + pctMilky) / 100;
                tCtx.beginPath(); tCtx.arc(tx, ty, hR, 0, Math.PI * 2);
                tCtx.fillStyle = g.thr < aR ? 'rgba(217,119,6,0.92)' : (g.thr < mR ? 'rgba(241,245,249,0.89)' : 'rgba(186,230,253,0.36)');
                tCtx.fill(); tCtx.strokeStyle = 'rgba(255,255,255,0.45)'; tCtx.lineWidth = 0.8; tCtx.stroke();
            });
        }

        // =========================================================================
        // 2D CANVAS: LIVE FvCB KURVE
        // =========================================================================
        const fCanvas = document.getElementById('fvcbCanvas');
        const fCtx = fCanvas.getContext('2d');

        function renderFvCBChart(Tleaf, liveFvcb, mulder) {
            const w = fCanvas.width, h = fCanvas.height;
            const padL = 28, padB = 20, padT = 10, padR = 10;
            const pw = w - padL - padR, ph = h - padT - padB;
            fCtx.clearRect(0, 0, w, h);
            fCtx.fillStyle = '#04090f'; fCtx.fillRect(0, 0, w, h);

            fCtx.strokeStyle = 'rgba(34, 211, 238, 0.12)'; fCtx.lineWidth = 1;
            for (let i = 0; i <= 4; i++) {
                const y = padT + (i / 4) * ph;
                fCtx.beginPath(); fCtx.moveTo(padL, y); fCtx.lineTo(w - padR, y); fCtx.stroke();
            }

            const maxA = 38;
            const isPPFD = state.curveMode === 'ppfd';
            const maxX = 1500;

            fCtx.beginPath();
            for (let i = 0; i <= 38; i++) {
                const xVal = (i / 38) * maxX;
                const res = isPPFD
                    ? fvcbEngine.compute(xVal, Tleaf, state.co2, state.rh, state.water, mulder, state.uvb, state.farRed, state.myco, state.day)
                    : fvcbEngine.compute(state.ppfd, Tleaf, Math.max(80, xVal), state.rh, state.water, mulder, state.uvb, state.farRed, state.myco, state.day);
                const px = padL + (xVal / maxX) * pw;
                const py = padT + ph - clamp((res.An / maxA), 0, 1) * ph;
                if (i === 0) fCtx.moveTo(px, py); else fCtx.lineTo(px, py);
            }
            fCtx.strokeStyle = '#22d3ee'; fCtx.lineWidth = 2; fCtx.stroke();

            const curX = isPPFD ? (state.isNightView ? 0 : state.ppfd) : state.co2;
            const lx = padL + clamp(curX / maxX, 0, 1) * pw;
            const ly = padT + ph - clamp(liveFvcb.An / maxA, 0, 1) * ph;
            fCtx.beginPath(); fCtx.arc(lx, ly, 4.5, 0, Math.PI * 2);
            fCtx.fillStyle = '#34d399'; fCtx.fill();
            fCtx.strokeStyle = '#ffffff'; fCtx.lineWidth = 1.5; fCtx.stroke();

            fCtx.fillStyle = '#94a3b8'; fCtx.font = '9px JetBrains Mono';
            fCtx.fillText('An', 5, 14);
            fCtx.fillText('0', 10, padT + ph + 3);
            fCtx.fillText(isPPFD ? `Licht (0–${lightPct(maxX)} % vom Ziel)` : 'CO₂ Ca (80–1500 ppm)', padL + 36, h - 5);
        }

        // =========================================================================
        // HAUPT-SIMULATIONS-UPDATE (ALLE 12 BIOPHYSIKALISCHEN FAKTOREN)
        // =========================================================================
        // Licht wird nur in Prozent des Ziels der Phase gezeigt, gerechnet wird intern weiter.
        const lightTarget = day => day > 90 ? 100 : day < 15 ? 260 : day < 36 ? 620 : day < 76 ? 980 : 820;
        const lightPct = value => Math.round(value / lightTarget(state.day) * 100);

        function updateSimulation() {
            renderer.shadowMap.needsUpdate = true;
            const d = state.day;
            const isCuring = d > 90;
            const growDay = Math.min(d, 90);
            const gen = GENETICS[state.genetics];

            // Tag-/Nacht-Thermoperiode (DIF = T_day - T_night)
            const tNight = clamp(state.temp - state.dif, 10, 34);
            const activeAirTemp = state.isNightView ? tNight : state.temp;
            const activePPFD = (isCuring || state.isNightView) ? 0 : state.ppfd;

            // Photoperiodik & Phytochrom Pfr/Ptotal + Reveg-Check
            const revegStress = (!state.autoflower && !isCuring && growDay >= 38 && state.photoperiod > 14);
            document.getElementById('revegAlert').classList.toggle('hidden', !revegStress);
            const flowerInductionMod = revegStress ? 0.35 : (state.autoflower ? 1.05 : 1.0);

            // 1. Mulder-Nährstoffmatrix & Substrat-Wurzelphysik
            const mulder = mulderEngine.compute(state, growDay);
            document.getElementById('valEC').textContent = `${mulder.ec.toFixed(2)} mS/cm`;
            document.getElementById('effN').textContent = mulder.effNPct + '%'; document.getElementById('barEffN').style.width = mulder.effNPct + '%';
            document.getElementById('effP').textContent = mulder.effPPct + '%'; document.getElementById('barEffP').style.width = mulder.effPPct + '%';
            document.getElementById('effK').textContent = mulder.effKPct + '%'; document.getElementById('barEffK').style.width = mulder.effKPct + '%';
            document.getElementById('effCaMg').textContent = mulder.effCaMgPct + '%'; document.getElementById('barEffCaMg').style.width = mulder.effCaMgPct + '%';

            const mulderBadge = document.getElementById('mulderStatus');
            if (mulder.tipBurn > 0.25) { mulderBadge.textContent = 'EC-TOXIZITÄT'; mulderBadge.className = 'text-[8px] text-rose-400'; }
            else if (mulder.kAntagOnCaMg > 0.15) { mulderBadge.textContent = 'K → CaMg BLOCK'; mulderBadge.className = 'text-[8px] text-amber-300'; }
            else if (mulder.nDeficit > 0.25 || mulder.camgDeficit > 0.25) { mulderBadge.textContent = 'MANGEL / pH-LOCK'; mulderBadge.className = 'text-[8px] text-amber-300'; }
            else { mulderBadge.textContent = 'AUSGEWOGEN'; mulderBadge.className = 'text-[8px] text-emerald-400'; }

            // 2. Beer-Lambert Leaf Area Index (LAI) & Lollipopping
            const lollipopFrac = state.lollipop / 100;
            const rawLAI = (0.18 + smoothstep(6, 58, growDay) * 4.15) * (state.genetics === 'indica' ? 1.16 : (state.genetics === 'sativa' ? 0.88 : 1.0));
            const effLAI = Math.max(0.15, rawLAI * (1 - lollipopFrac * 0.48));
            const kExt = (state.training === 'scrog' || state.training === 'mainline') ? 0.54 : 0.68;
            const bottomPPFD = Math.round(activePPFD * Math.exp(-kExt * effLAI));
            document.getElementById('statLAI').textContent = `LAI ${effLAI.toFixed(2)} m²/m²`;
            document.getElementById('statBeer').textContent = `${lightPct(bottomPPFD)} %`;
            document.getElementById('valPPFD').textContent = lightPct(state.ppfd);
            document.getElementById('sliderPPFD').setAttribute('aria-valuetext', `${lightPct(state.ppfd)} % vom Ziel`);
            if (plantShaderUniforms.uViewMode.value === 1) document.getElementById('legendMax').textContent = `${lightPct(1300)} %`;

            // 3. Gekoppelte FvCB + Graamans Energiebilanz (inkl. Wind g_b)
            let Tleaf = activeAirTemp - 0.9;
            let fvcb = fvcbEngine.compute(activePPFD, Tleaf, state.co2, state.rh, state.water, mulder, state.uvb, state.farRed, state.myco, growDay);
            let energy = energyEngine.compute(activeAirTemp, state.rh, activePPFD, fvcb.gs, state.wind, effLAI, growDay);
            Tleaf = energy.Tleaf;
            fvcb = fvcbEngine.compute(activePPFD, Tleaf, state.co2, state.rh, state.water, mulder, state.uvb, state.farRed, state.myco, growDay);
            energy = energyEngine.compute(activeAirTemp, state.rh, activePPFD, fvcb.gs, state.wind, effLAI, growDay);

            // 4. °Brix Kohlenhydrat-Sink-Source-Bilanz & Silizium-Zellwandstabilität
            const dli = isCuring ? 0 : (state.ppfd * state.photoperiod * 0.0036);
            const siStrength = clamp(state.si / 80, 0, 1.15);
            const brix = clamp(
                6.5 + (Math.max(0, fvcb.An) / 28) * 10.5 + (dli / 52) * 3.8 + siStrength * 1.6 - mulder.tipBurn * 2.5,
                5.5, 24.0
            );
            document.getElementById('diagBrix').textContent = `${brix.toFixed(1)} °Bx`;
            document.getElementById('headerBrix').textContent = `| ${brix.toFixed(1)} °Bx`;

            // 5. Substrat-3D-Darstellung im Wurzelkubus (Soil / Coco / DWC / Aero)
            const sub = state.substrate;
            soilMesh.visible = (sub === 'soil' || sub === 'coco');
            mediaBlock.visible = (sub === 'soil' || sub === 'coco');
            perlitePoints.visible = (sub === 'coco');
            dwcWater.visible = (sub === 'dwc');
            airStone.visible = (sub === 'dwc');
            bubblePoints.visible = (sub === 'dwc');
            netPot.visible = (sub === 'dwc' || sub === 'aero');
            aeroMist.visible = (sub === 'aero');

            if (sub === 'soil') {
                soilTopMat.color.setHex(0x221812);
                mediaBlockMat.color.setHex(0x241911);
                mediaBlockMat.opacity = 0.34;
            } else if (sub === 'coco') {
                soilTopMat.color.setHex(0x4a2e1b);
                mediaBlockMat.color.setHex(0x4f311c);
                mediaBlockMat.opacity = 0.30;
            }

            // 6. Lichtspektrum, Fernrot-Tönung & Tag/Nacht-Beleuchtung
            let baseCol = new THREE.Color(0xffdfb8);
            if (isCuring) baseCol.setHex(0x4f46e5);
            else if (state.isNightView) baseCol.setHex(0x1e293b);
            else if (state.spectrum === '6500K') baseCol.setHex(0xdbeafe);
            else if (state.spectrum === '3000K') baseCol.setHex(0xffd6a5);
            else baseCol.setHex(growDay >= 36 ? 0xffdfb8 : 0xdbeafe);

            // Fernrot 730nm & UV-B mischen sichtbar in den Lichtkegel ein
            if (!isCuring && !state.isNightView) {
                baseCol.lerp(new THREE.Color(0xf43f5e), (state.farRed / 20) * 0.32);
                baseCol.lerp(new THREE.Color(0xa855f7), (state.uvb / 5) * 0.16);
            }
            growLight.color.copy(baseCol);
            growLight.intensity = isCuring ? 0.55 : (state.isNightView ? 0.18 : (state.ppfd / 850) * 2.20);
            hemiLight.intensity = state.isNightView ? 0.20 : 0.56;
            coneMat.color.copy(baseCol);
            coneMat.opacity = (isCuring || state.isNightView) ? 0.008 : (0.010 + (state.ppfd / 1500) * 0.020);

            // 7. 3D-Morphologie: Stretch (Fernrot + DIF), Thigmomorphogenese, ScroG, Mainlining & Lollipopping
            const heightG = smoothstep(1, 72, growDay);
            const shadeAvoidStretch = 1.0 + (state.farRed / 20) * 0.24 + clamp(state.dif / 12, -0.1, 0.18);
            const autoCompact = state.autoflower ? 0.86 : 1.0;
            const trainHMul = state.training === 'scrog' ? 0.58
                : (state.training === 'mainline' ? 0.64
                : (state.training === 'lst' ? 0.78
                : (state.training === 'topping' ? 0.86 : 1.0)));

            const matureHeight = 4.7 * gen.heightMul * trainHMul * shadeAvoidStretch * autoCompact;
            const nodeElevations = [];
            let axisHeight = .10 + .20 * smoothstep(1, 8, growDay), previous = 0;
            for (const {cfg} of nodes) {
                axisHeight += matureHeight * (cfg.yNorm - previous) * smoothstep(cfg.minDay - 4, cfg.minDay + 10, growDay);
                nodeElevations.push(axisHeight);
                previous = cfg.yNorm;
            }
            const stemH = axisHeight + .07 + matureHeight * .05 * heightG;
            currentPlantHeight = stemH;
            const thigmoThick = 1.0 + clamp(state.wind / 1.4, 0, 0.28) + siStrength * 0.18;
            const radius = (.009 + smoothstep(1, 65, growDay) * .039) * thigmoThick;
            const mainStemScaleY = (state.training === 'mainline' && growDay >= 20) ? Math.min(stemH, 0.95) : stemH;
            const bend = .012 + .34 * heightG;
            const mainAxis = t => axisPoint(t, mainStemScaleY, bend);
            const atHeight = y => mainAxis(Math.min(1, y / mainStemScaleY));
            shapeStem(mainStem, mainAxis, radius, nodeElevations.filter(y => y < mainStemScaleY).map(y => y / mainStemScaleY));
            apex.position.copy(mainAxis(1));
            apex.rotation.y = Math.floor(nodeElevations.length / 2) * Math.PI / 2 + .3;
            apex.scale.setScalar(.05 + .32 * smoothstep(3, 17, growDay));
            apex.visible = growDay > 3 && !isCuring && !(state.training === 'mainline' && growDay >= 20);

            // P-Mangel färbt Blattstiele rötlich-violett
            petioleMat.color.setHex(0x5c9646).lerp(new THREE.Color(0x7e2253), clamp(mulder.pDeficit * 0.9 + (tNight < 16.5 ? 0.35 : 0), 0, 0.9));

            // Post-Harvest Hängemodus vs. Wachstum
            dryingBar.visible = isCuring;
            if (isCuring) {
                plantGroup.rotation.z = Math.PI;
                plantGroup.position.y = 5.25;
                scrogGroup.visible = false;
            } else {
                plantGroup.rotation.z = state.training === 'lst' ? -0.18 * smoothstep(18, 45, growDay) : 0;
                plantGroup.position.y = 0;
                scrogGroup.visible = (state.training === 'scrog' && growDay >= 20);
                scrogGroup.position.y = Math.max(1.2, stemH * 0.88);
            }

            const cotS = smoothstep(1, 4, growDay) * (1 - smoothstep(14, 22, growDay));
            cotyledonGroup.visible = cotS > 0.02 && !isCuring;
            cotyledonGroup.position.copy(atHeight(Math.min(.27, mainStemScaleY * .78)));
            cotyledonGroup.scale.setScalar(cotS);

            // Turgor-Welken (Silizium reduziert Welken!) & Sturm-/Windbrand-Krallen (>1.8 m/s)
            const rawWilting = clamp((40 - state.water) / 34, 0, 1);
            const waterWilting = rawWilting * (1 - siStrength * 0.38);
            const heatStress = clamp((state.temp - 29.5) / 5.5, 0, 1);
            const windClaw = state.wind > 1.65 ? clamp((state.wind - 1.65) / 0.85, 0, 1) : 0;
            const cureProgress = isCuring ? clamp((d - 90) / 14, 0, 1) : 0;

            const isTopped = state.training === 'topping';
            const isLST = state.training === 'lst';
            const isMainline = state.training === 'mainline';
            const isScroG = state.training === 'scrog';

            nodes.forEach((n, idx) => {
                const g = smoothstep(n.cfg.minDay, n.cfg.minDay + 15, growDay);
                const lollipopCut = (!isCuring && growDay >= 24 && n.cfg.yNorm < lollipopFrac);
                const hideForMainline = (isMainline && growDay >= 20 && idx >= 2);

                n.group.visible = g > 0.01 && !lollipopCut && !hideForMainline;
                n.group.position.copy(atHeight(Math.min(nodeElevations[idx], isScroG ? scrogGroup.position.y - .08 : stemH)));

                const ls = g * (0.95 - idx * 0.04) * (1 - cureProgress * 0.28);
                n.pairLeaves.forEach((l, side) => {
                    l.scale.set(ls * gen.leafWidth * (1 - heatStress * 0.22 - windClaw * 0.15), ls, ls);
                    l.rotation.x = 0.39 - g * .23 + (side ? -.07 : .06) + waterWilting * 0.82 + windClaw * 0.42 - heatStress * 0.26 + cureProgress * 0.55;
                });

                const bg = smoothstep(n.cfg.minDay + 6, n.cfg.minDay + 25, growDay);
                n.pairBranches.forEach((bObj) => {
                    const b = bObj.group;
                    b.visible = bg > 0.01 && !lollipopCut;
                    const stretch = (isTopped || isLST || isScroG) ? 1.22 : 1;
                    b.scale.set(bg * stretch, bg * (isScroG ? .65 : 1), bg);
                    bObj.leaves.forEach((leaf, j) => leaf.scale.setScalar(
                        (.67 - .105 * j) * smoothstep(.08 + j * .13, .57 + j * .11, bg)));
                    const spreadAngle = isScroG ? 1.18 : (isLST ? 0.82 : (isTopped ? 0.66 : 0.52));
                    b.rotation.z = bObj.side * (0.09 - 0.14 * spreadAngle);
                    bObj.sideCola.rotation.z = bObj.side * (isScroG ? 1.05 : 0.25);
                });
            });

            const flowerS = smoothstep(37, 84, growDay) * flowerInductionMod;
            mainCola.position.copy(atHeight(stemH - .065));
            apex.scale.multiplyScalar(1 - .66 * flowerS);
            toppingGroup.position.copy(atHeight(stemH - .35));
            toppingGroup.visible = isTopped && growDay >= 22;

            // Mainlining & ScroG 8-Cola Kronen-Teppich
            const useManifold = (isMainline || isScroG) && growDay >= 20;
            manifoldGroup.visible = useManifold;
            manifoldGroup.position.copy(atHeight(isMainline ? Math.min(stemH, 0.92) : scrogGroup.position.y - .16));
            const spokeSpread = isScroG ? 1.32 : 0.95;
            manifoldSpokes.forEach(ms => {
                const mg = smoothstep(20, 42, growDay);
                ms.spoke.scale.set(spokeSpread * mg, mg, spokeSpread * mg);
            });

            const lollipopAssimilateBoost = 1.0 + lollipopFrac * 0.26;
            const brixSwelling = 0.82 + (brix / 22) * 0.34;

            allColas.forEach(c => {
                if (c.mode === 'single') c.cola.visible = (!isTopped && !useManifold) && flowerS > 0.02;
                else if (c.mode === 'topping') c.cola.visible = isTopped && flowerS > 0.02;
                else if (c.mode === 'manifold') c.cola.visible = useManifold && flowerS > 0.02;
                else c.cola.visible = !isMainline && flowerS > 0.02;

                const s = flowerS * brixSwelling * lollipopAssimilateBoost * (1 - cureProgress * 0.15);
                const rMul = gen.colaRadius * (c.mode === 'topping' ? 0.86 : (c.mode === 'manifold' ? 0.94 : 1.0));
                c.cola.scale.set(s * rMul, s * (0.65 + 0.35 * flowerS), s * rMul);
                if (c.cola.userData.sparkleMat) {
                    c.cola.userData.sparkleMat.opacity = smoothstep(47, 82, growDay) * (0.65 + clamp(state.uvb / 4, 0, 0.35));
                }
            });

            const pCol = new THREE.Color(0xf8fafc);
            if (growDay < 72) pCol.lerp(new THREE.Color(0xf97316), smoothstep(52, 72, growDay));
            else pCol.setHex(0xf97316).lerp(new THREE.Color(0x7c2d12), smoothstep(72, 90, growDay));
            pistilMat.color.copy(pCol);

            // 8. GLSL Shader Uniforms aktualisieren (Anthocyan, Mulder, UV-B, Beer-Lambert, Curing)
            const anthocyanin = (growDay >= 42 && tNight < 17.5)
                ? clamp(((17.5 - tNight) / 6.5) * smoothstep(42, 75, growDay), 0, 0.95)
                : 0.0;

            plantShaderUniforms.uWindSpeed.value = isCuring ? 0.08 : state.wind;
            plantShaderUniforms.uPlantTopY.value = Math.max(0.6, stemH + flowerS * 1.2);
            plantShaderUniforms.uSSSIntensity.value = (isCuring || state.isNightView) ? 0.06 : clamp(state.ppfd / 3500, 0.08, 0.27);
            plantShaderUniforms.uLAI.value = effLAI;
            plantShaderUniforms.uExtinctionK.value = kExt;
            plantShaderUniforms.uPPFDNorm.value = clamp(activePPFD / 1300, 0.02, 1.0);
            plantShaderUniforms.uTLeafC.value = energy.Tleaf;
            plantShaderUniforms.uTAirC.value = activeAirTemp;
            plantShaderUniforms.uNDeficit.value = clamp(mulder.nDeficit + smoothstep(76, 90, growDay) * 0.42, 0, 1);
            plantShaderUniforms.uPDeficit.value = mulder.pDeficit;
            plantShaderUniforms.uCaMgDeficit.value = mulder.camgDeficit;
            plantShaderUniforms.uTipBurn.value = mulder.tipBurn;
            plantShaderUniforms.uAnthocyanin.value = anthocyanin;
            plantShaderUniforms.uUVBFrost.value = smoothstep(45, 80, growDay) * clamp(0.25 + state.uvb / 3.5, 0.2, 1.0);

            // Post-Harvest Curing-Kinetik (Wasseraktivität a_w, Chlorophyll & Mono-/Sesquiterpene)
            const aw = isCuring
                ? clamp(0.50 + (state.rh / 100) * 0.18 + (1 - cureProgress) * 0.34, 0.42, 0.95)
                : 0.96;
            const chloroDegrade = isCuring
                ? clamp(cureProgress * (aw >= 0.54 && aw <= 0.68 ? 0.92 : 0.48), 0, 0.95)
                : 0;
            plantShaderUniforms.uCureOlive.value = chloroDegrade;

            // 9. Wurzeln + Mykorrhiza
            const rootMetrics = updateRootAndMycoMesh(growDay, state.myco, mulder.rootRot, state.substrate);
            document.getElementById('scNodes').textContent = rootMetrics.visibleCount;
            document.getElementById('scDepth').textContent = `+${state.myco}%`;
            document.getElementById('scVol').textContent = `${Math.round(clamp(mulder.rootUptakeMod, 0, 1.1) * 90)}%`;

            const boxH = stemH + flowerS * 1.45 + 0.4;
            const boxW = isScroG ? 3.3 : (1.6 + smoothstep(10, 55, growDay) * 2.5);
            boundingBox.scale.set(boxW, boxH, boxW);
            boundingBox.position.y = boxH / 2;
            boundingBox.visible = !isCuring;

            currentFlowSpeed = isCuring ? 0.04 : clamp((energy.etMlPlantDay / 320) * mulder.rootUptakeMod, 0.18, 2.6);
            flowParticles.visible = state.showFlow && !isCuring;

            // 10. IPM Schädlings- & Pathogen-Dynamik (Botrytis, Mehltau, Spinnmilben, Pythium)
            const immuneShield = clamp(0.35 + siStrength * 0.32 + clamp(state.uvb / 3.5, 0, 0.18) + (brix / 24) * 0.22, 0.25, 0.98);
            const ipmSuppress = state.ipmActive ? 0.38 : 1.0;
            const airflowProt = clamp(state.wind / 0.8 + lollipopFrac * 0.8, 0, 1.4);

            const botrytisRisk = isCuring
                ? (aw > 0.66 ? clamp((aw - 0.65) * 320, 10, 98) : 4)
                : clamp(((growDay >= 46 ? 1 : 0.2) * Math.max(0, state.rh - 55) * 2.4 - airflowProt * 18) * (1.25 - immuneShield * 0.5) * ipmSuppress, 2, 98);

            const pmRisk = isCuring ? 4 : clamp(
                (Math.max(0, state.rh - 54) * 1.7 + (state.dif > 8 ? 14 : 0) - state.uvb * 8 - airflowProt * 12) * (1.25 - immuneShield * 0.6) * ipmSuppress,
                3, 96
            );

            const miteRisk = isCuring ? 2 : clamp(
                (Math.max(0, state.temp - 25.5) * 8.5 + Math.max(0, 48 - state.rh) * 1.8 - state.wind * 10) * (1.2 - immuneShield * 0.45) * (state.ipmActive ? 0.22 : 1.0),
                2, 96
            );

            const pythiumRisk = clamp(mulder.rootRot * 92 * (state.ipmActive ? 0.48 : 1.0) * (1 - (state.myco / 100) * 0.25), 2, 98);

            ipmState = {
                botrytis: Math.round(botrytisRisk),
                pm: Math.round(pmRisk),
                mites: Math.round(miteRisk),
                pythium: Math.round(pythiumRisk)
            };

            const setRiskUI = (idTxt, idBar, val) => {
                const el = document.getElementById(idTxt);
                el.textContent = val + '%';
                el.className = val > 40 ? 'text-rose-400 font-semibold' : (val > 20 ? 'text-amber-300' : 'text-emerald-300');
                document.getElementById(idBar).style.width = val + '%';
            };
            setRiskUI('riskBotrytis', 'barBotrytis', ipmState.botrytis);
            setRiskUI('riskPM', 'barPM', ipmState.pm);
            setRiskUI('riskMites', 'barMites', ipmState.mites);
            setRiskUI('riskPythium', 'barPythium', ipmState.pythium);

            const maxPathogen = Math.max(ipmState.botrytis, ipmState.pm, ipmState.mites, ipmState.pythium);
            const overallHealth = Math.round(clamp(
                100 - mulder.nDeficit * 22 - mulder.camgDeficit * 18 - mulder.tipBurn * 24 - maxPathogen * 0.45 - (revegStress ? 22 : 0),
                12, 100
            ));
            document.getElementById('diagHealth').textContent = overallHealth + ' %';
            document.getElementById('diagHealth').className = overallHealth >= 80 ? 'text-emerald-300 font-semibold text-xs' : (overallHealth >= 55 ? 'text-amber-300 font-semibold text-xs' : 'text-rose-400 font-semibold text-xs');
            document.getElementById('diagImmune').textContent = Math.round(immuneShield * 100) + ' %';

            // Klinische Diagnose-Notizen
            const notes = [];
            if (revegStress) notes.push('⚠ Photoperiodischer Reveg-Stress (>14h Licht in Blüte).');
            if (mulder.nDeficit > 0.25) notes.push('• Basale N-Chlorose (ältere Fächerblätter vergilben).');
            if (mulder.pDeficit > 0.25) notes.push('• P-Mangel: Dunkle Blätter & violette Petiolen.');
            if (mulder.camgDeficit > 0.22) notes.push('• Ca:Mg-Mangel: Interkostale Rostflecken (pH/K prüfen).');
            if (mulder.tipBurn > 0.2) notes.push('• Nutrient Burn: Verbrannte Blattspitzen durch hohen EC/N.');
            if (ipmState.botrytis > 35) notes.push('⚠ Akutes Botrytis-Risiko in dichten Colas (RLF senken / Wind ↑).');
            if (ipmState.pm > 35) notes.push('⚠ Echter Mehltau auf Blattoberflächen (Mikroskop beachten).');
            if (ipmState.mites > 35) notes.push('⚠ Spinnmilben-Befall (Saugpunkte; Raubmilben aktivieren!).');
            if (ipmState.pythium > 35) notes.push('⚠ Wurzel-Hypoxie / Pythium (DO erhöhen, T_root ~20°C).');
            if (anthocyanin > 0.25) notes.push(`✦ Anthocyan-Synthese aktiv (${Math.round(anthocyanin * 100)}% Nachtkälte-Purpling).`);
            if (notes.length === 0) notes.push('✓ Optimale Homöostase: Hohe Assimilation, gesunde Rhizosphäre & intakte Cuticula.');
            document.getElementById('diagNotes').innerHTML = notes.map(x => `<div>${x}</div>`).join('');

            // 11. Header, VPD & Stadien-Anzeige
            let stageName = 'KEIMLING', sIdx = 0, vpdMin = 0.4, vpdMax = 0.8;
            if (isCuring)          { stageName = 'TROCKNUNG & CURING'; sIdx = 5; vpdMin = 0.7; vpdMax = 1.0; }
            else if (growDay >= 76){ stageName = 'REIFE / SPÄTBLÜTE'; sIdx = 4; vpdMin = 1.2; vpdMax = 1.6; }
            else if (growDay >= 49){ stageName = 'BLÜTEPHASE'; sIdx = 3; vpdMin = 1.0; vpdMax = 1.5; }
            else if (growDay >= 36){ stageName = 'VORBLÜTE / STRETCH'; sIdx = 2; vpdMin = 0.9; vpdMax = 1.3; }
            else if (growDay >= 15){ stageName = 'WACHSTUM (VEG)'; sIdx = 1; vpdMin = 0.8; vpdMax = 1.2; }

            document.getElementById('headerStage').textContent = stageName;
            document.getElementById('headerDay').textContent = Math.round(d);
            document.getElementById('sliderDayDisplay').textContent = Math.round(d);
            document.getElementById('headerCycle').textContent = isCuring
                ? '0/24h CURING'
                : `${state.photoperiod}/${24 - state.photoperiod}h ${state.autoflower ? 'AUTO' : 'PHOTO'}`;
            document.querySelectorAll('.stage-btn').forEach((b, i) => b.classList.toggle('active', i === sIdx));

            const vpdEl = document.getElementById('vpdValDisplay');
            vpdEl.textContent = `${energy.vpdLeaf.toFixed(2)} kPa`;
            vpdEl.className = (energy.vpdLeaf >= vpdMin && energy.vpdLeaf <= vpdMax) ? 'text-emerald-300 font-semibold' : 'text-amber-300 font-semibold';
            document.getElementById('lightValDisplay').textContent = `${lightPct(isCuring || state.isNightView ? 0 : state.ppfd)} %`;
            document.getElementById('tleafQuick').textContent = `${energy.Tleaf.toFixed(1)} / ${tNight.toFixed(0)}°C`;

            // 12. Biosynthese (UVR8 THCA-Boost, Curing a_w, Monoterpen- vs. Sesquiterpen-Flüchtigkeit)
            const heightCm = Math.round((8 + heightG * 112) * gen.heightMul * trainHMul * shadeAvoidStretch * autoCompact);
            const trainYieldMul = isScroG ? 1.28 : (isMainline ? 1.24 : (isTopped ? 1.18 : (isLST ? 1.14 : 1.0)));
            const autoDliBonus = state.autoflower ? clamp(0.88 + (state.photoperiod - 12) * 0.03, 0.88, 1.18) : 1.0;
            const estYield = growDay < 40 ? 0 : Math.round(
                flowerS * 120 * gen.yieldMul * trainYieldMul * autoDliBonus * (0.65 + (brix / 20) * 0.55) * (overallHealth / 95)
            );
            document.getElementById('statHeight').textContent = `${heightCm} cm | ${Math.round(anthocyanin * 100)}% Purp`;
            document.getElementById('statYield').textContent = estYield > 0 ? `${estYield} g (Trocken)` : '—';
            document.getElementById('statTleaf').textContent = `${energy.Tleaf.toFixed(1)}°C`;
            document.getElementById('statET').textContent = `${Math.round(energy.etMlPlantDay)} mL/d`;
            document.getElementById('statLE').textContent = `${Math.round(energy.lambdaE)} W/m²`;

            const curePanel = document.getElementById('curingPanel');
            curePanel.classList.toggle('hidden', !isCuring);
            if (isCuring) {
                const restMoist = clamp(10.5 + (aw - 0.60) * 32 + (1 - cureProgress) * 48, 6.5, 74);
                document.getElementById('cureAw').textContent = `${aw.toFixed(2)} a_w`;
                document.getElementById('cureMoist').textContent = `${restMoist.toFixed(1)} %`;
                document.getElementById('cureChloro').textContent = `${Math.round(chloroDegrade * 100)} %`;
                const cStab = document.getElementById('cureStab');
                if (aw >= 0.58 && aw <= 0.62) { cStab.textContent = 'OPTIMAL (0.58–0.62)'; cStab.className = 'text-[8px] px-1.5 py-0.5 rounded bg-emerald-500/25 text-emerald-300'; }
                else if (aw > 0.65) { cStab.textContent = 'SCHIMMELGEFAHR!'; cStab.className = 'text-[8px] px-1.5 py-0.5 rounded bg-rose-500/30 text-rose-200'; }
                else { cStab.textContent = 'ÜBERTROCKNET'; cStab.className = 'text-[8px] px-1.5 py-0.5 rounded bg-amber-500/25 text-amber-200'; }
            }

            const resinP = smoothstep(45, 84, growDay) * flowerInductionMod;
            const uvr8ThcBoost = 1.0 + clamp(state.uvb / 3.2, 0, 1) * 0.16 - (state.uvb > 3.8 ? (state.uvb - 3.8) * 0.12 : 0);
            const ox = smoothstep(74, 98, d);
            const thca = resinP * gen.thc * uvr8ThcBoost * (1 - ox * 0.08);
            const cbga = growDay < 40 ? 0 : smoothstep(40, 62, growDay) * 2.9 * (1 - smoothstep(64, 88, growDay) * 0.72);
            const cbda = resinP * gen.cbd;
            const cbn = ox * 1.55;

            document.getElementById('bioTHCA').textContent = thca.toFixed(1) + '%'; document.getElementById('barTHCA').style.width = clamp(thca / 28 * 100, 0, 100) + '%';
            document.getElementById('bioCBGA').textContent = cbga.toFixed(1) + '%'; document.getElementById('barCBGA').style.width = clamp(cbga / 3.5 * 100, 0, 100) + '%';
            document.getElementById('bioCBDA').textContent = cbda.toFixed(1) + '%'; document.getElementById('barCBDA').style.width = clamp(cbda / 3 * 100, 0, 100) + '%';
            document.getElementById('bioCBN').textContent  = cbn.toFixed(2) + '%'; document.getElementById('barCBN').style.width  = clamp(cbn / 2 * 100, 0, 100) + '%';

            // Differenzierte Flüchtigkeit: Monoterpene (Myrcen, Limonen, Pinen) verdampfen schneller bei Hitze als Sesquiterpene (Caryophyllen)
            const refTemp = isCuring ? 18.0 : 25.0;
            const monoKeep = clamp(1 - Math.max(0, state.temp - refTemp) * (isCuring ? 0.055 : 0.045), 0.35, 1.0);
            const sesquiKeep = clamp(1 - Math.max(0, state.temp - (refTemp + 3)) * 0.020, 0.65, 1.0);
            const terpStage = smoothstep(48, 82, growDay) * (0.85 + (brix / 24) * 0.25);

            document.getElementById('terpLossTag').textContent = `MONO-ERHALT: ${Math.round(monoKeep * 100)}%`;
            const setTerp = (idB, idV, val) => {
                document.getElementById(idB).style.width = clamp(val / 1.55 * 100, 0, 100) + '%';
                document.getElementById(idV).textContent = val.toFixed(2) + '%';
            };
            setTerp('barMyrc', 'valMyrc', gen.myrc * terpStage * monoKeep);
            setTerp('barLim',  'valLim',  gen.lim * terpStage * monoKeep);
            setTerp('barPin',  'valPin',  gen.pin * terpStage * monoKeep);
            setTerp('barCary', 'valCary', gen.cary * terpStage * sesquiKeep);

            // FvCB Tab
            document.getElementById('fvcbAn').textContent = `${fvcb.An.toFixed(1)} µmol/m²/s`;
            document.getElementById('fvcbAcAj').textContent = `${Math.round(fvcb.Ac)} / ${Math.round(fvcb.Aj)} / ${Math.round(fvcb.Ap)}`;
            document.getElementById('fvcbGs').textContent = `${fvcb.gs.toFixed(2)} | ${energy.gb.toFixed(3)}`;
            document.getElementById('fvcbCi').textContent = `${Math.round(fvcb.Ci)} ppm`;
            document.getElementById('fvcbLimitBadge').textContent = fvcb.limitation;
            renderFvCBChart(energy.Tleaf, fvcb, mulder);

            // OpenCannabis v2.0 JSON Telemetrie-Paket
            lastTelemetry = {
                schema: 'OpenCannabis/Isley-v2.0',
                timestamp: new Date().toISOString(),
                cultivar: { genetics: state.genetics, autoflower: state.autoflower, name: gen.name, training: state.training, lollipop_pct: state.lollipop, day: Number(d.toFixed(1)), stage: stageName },
                photobiology: { light_pct_of_target: lightPct(state.ppfd), photoperiod_h: state.photoperiod, spectrum: state.spectrum, uvb_Wm2: state.uvb, far_red_730nm_pct: state.farRed, lai: Number(effLAI.toFixed(2)), bottom_canopy_light_pct: lightPct(bottomPPFD) },
                climate_thermoperiod: { T_day_C: state.temp, DIF_C: state.dif, T_night_C: Number(tNight.toFixed(1)), T_leaf_C: Number(energy.Tleaf.toFixed(2)), rh_pct: Math.round(state.rh), vpd_leaf_kPa: Number(energy.vpdLeaf.toFixed(2)), co2_ppm: Math.round(state.co2), wind_ms: state.wind },
                rhizosphere_mulder: { substrate: state.substrate, water_pct: state.water, dissolved_oxygen_mgL: Number(mulder.effDO.toFixed(2)), T_root_C: state.tRoot, mycorrhiza_pct: state.myco, ph: state.ph, ec_mScm: Number(mulder.ec.toFixed(2)), ppm: { N: state.n, P: state.p, K: state.k, CaMg: state.camg, SiO2: state.si } },
                physiology_brix_ipm: { health_pct: overallHealth, brix_deg: Number(brix.toFixed(2)), anthocyanin_pct: Math.round(anthocyanin * 100), ipm_beneficials: state.ipmActive, pathogen_risk_pct: ipmState },
                fvcb_kinetics: { An: Number(fvcb.An.toFixed(2)), Ac: Number(fvcb.Ac.toFixed(2)), Aj: Number(fvcb.Aj.toFixed(2)), Ap: Number(fvcb.Ap.toFixed(2)), gs: Number(fvcb.gs.toFixed(3)), gb_ms: Number(energy.gb.toFixed(3)), Ci: Math.round(fvcb.Ci), limitation: fvcb.limitation },
                curing_postharvest: isCuring ? { water_activity_aw: Number(aw.toFixed(3)), chlorophyll_degraded_pct: Math.round(chloroDegrade * 100), mono_terpene_retention_pct: Math.round(monoKeep * 100) } : null,
                cannabinoids_pct: { CBGA: Number(cbga.toFixed(2)), THCA: Number(thca.toFixed(2)), CBDA: Number(cbda.toFixed(2)), CBN: Number(cbn.toFixed(2)) },
                estimated_dry_yield_g: estYield
            };
        }

        // =========================================================================
        // AUTO-OPTIMAL PRESET ENGINE (STADIEN- & SUBSTRATGERECHTE ZIELWERTE)
        // =========================================================================
        function applyAutoOptimal() {
            const d = state.day;
            const isHydro = (state.substrate === 'dwc' || state.substrate === 'aero');
            const isCoco = (state.substrate === 'coco');

            state.ph = isHydro ? 5.8 : (isCoco ? 5.9 : 6.4);
            state.doMgL = isHydro ? 9.6 : 8.4;
            state.tRoot = 20.5;
            state.myco = 80;
            state.si = 65;
            state.water = isHydro ? 92 : 78;

            if (d > 90) {
                // Post-Harvest Trocknung & Curing (60°F / 60% RH Prinzip -> 16-18°C, 60% RH, Dunkel)
                state.ppfd = 100; state.uvb = 0.0; state.farRed = 0;
                state.temp = 17.5; state.dif = 1.0; state.rh = 60; state.co2 = 420; state.wind = 0.25;
            } else if (d < 15) {
                // Keimling
                state.photoperiod = state.autoflower ? 20 : 18;
                state.ppfd = 260; state.uvb = 0.1; state.farRed = 3;
                state.temp = 24.8; state.dif = 3.0; state.rh = 72; state.co2 = 480; state.wind = 0.35;
                state.n = 95; state.p = 40; state.k = 100; state.camg = 110;
            } else if (d < 36) {
                // Vegetativ
                state.photoperiod = state.autoflower ? 20 : 18;
                state.ppfd = 620; state.uvb = 0.5; state.farRed = 5;
                state.temp = 25.6; state.dif = 4.0; state.rh = 62; state.co2 = 750; state.wind = 0.65;
                state.n = 180; state.p = 55; state.k = 160; state.camg = 145;
            } else if (d < 76) {
                // Hauptblüte
                state.photoperiod = state.autoflower ? 18 : 12;
                state.ppfd = 980; state.uvb = 1.8; state.farRed = 8;
                state.temp = 24.8; state.dif = 6.0; state.rh = 50; state.co2 = 1050; state.wind = 0.85;
                state.n = 120; state.p = 90; state.k = 235; state.camg = 150;
            } else {
                // Spätblüte / Reife (kühle Nächte für Terpenerhalt & Anthocyan)
                state.photoperiod = state.autoflower ? 18 : 12;
                state.ppfd = 820; state.uvb = 2.4; state.farRed = 6;
                state.temp = 22.5; state.dif = 7.5; state.rh = 44; state.co2 = 600; state.wind = 0.90;
                state.n = 70; state.p = 75; state.k = 210; state.camg = 130;
            }

            syncAllControlsToUI();
            updateSimulation();
        }

        function syncAllControlsToUI() {
            const map = [
                ['sliderPPFD', 'valPPFD', Math.round(state.ppfd)],
                ['sliderPhoto', 'valPhoto', state.photoperiod],
                ['sliderUVB', 'valUVB', state.uvb.toFixed(1)],
                ['sliderFR', 'valFR', state.farRed],
                ['sliderTemp', 'valTemp', state.temp.toFixed(1)],
                ['sliderDIF', 'valDIF', (state.dif >= 0 ? '+' : '') + state.dif.toFixed(1)],
                ['sliderRH', 'valRH', Math.round(state.rh)],
                ['sliderCO2', 'valCO2', Math.round(state.co2)],
                ['sliderWind', 'valWind', state.wind.toFixed(2)],
                ['sliderWater', 'valWater', Math.round(state.water)],
                ['sliderDO', 'valDO', state.doMgL.toFixed(1)],
                ['sliderTRoot', 'valTRoot', state.tRoot.toFixed(1)],
                ['sliderMyco', 'valMyco', state.myco],
                ['sliderPH', 'valPH', state.ph.toFixed(1)],
                ['sliderN', 'valN', state.n],
                ['sliderP', 'valP', state.p],
                ['sliderK', 'valK', state.k],
                ['sliderCaMg', 'valCaMg', state.camg],
                ['sliderSi', 'valSi', state.si],
                ['sliderLollipop', 'valLollipop', state.lollipop]
            ];
            map.forEach(([sId, vId, val]) => {
                const sEl = document.getElementById(sId);
                if (sEl) sEl.value = parseFloat(val);
                const vEl = document.getElementById(vId);
                if (vEl) vEl.textContent = val;
            });
        }

        // =========================================================================
        // OPENGROWBOX & PID CLOSED-LOOP STEPPER
        // =========================================================================
        function updateActuatorBars() {
            const a = state.actuators;
            document.getElementById('actFanBar').style.width = a.fan + '%'; document.getElementById('actFanVal').textContent = Math.round(a.fan) + '%';
            document.getElementById('actHumBar').style.width = a.hum + '%'; document.getElementById('actHumVal').textContent = Math.round(a.hum) + '%';
            document.getElementById('actLedBar').style.width = a.led + '%'; document.getElementById('actLedVal').textContent = Math.round(a.led) + '%';
            document.getElementById('actCo2Bar').style.width = a.co2 + '%'; document.getElementById('actCo2Val').textContent = Math.round(a.co2) + '%';
            document.getElementById('pidErrDisplay').textContent = `e(t): ${a.pidErr >= 0 ? '+' : ''}${a.pidErr.toFixed(2)}`;
        }

        function stepClimateAutomation(dt, elapsed) {
            if (state.climateMode === 'manual') {
                state.actuators.led = clamp(state.ppfd / 15, 0, 100);
                updateActuatorBars();
                return;
            }
            if (state.climateMode === 'ogb') {
                const d = state.day;
                let tT = 24.5, tRH = 52, tCO2 = 850;
                const tPPFD = lightTarget(d);
                if (d > 90)      { tT = 17.5; tRH = 60; tCO2 = 420; }
                else if (d < 15) { tT = 24.8; tRH = 72; tCO2 = 480; }
                else if (d < 36) { tT = 25.5; tRH = 62; tCO2 = 750; }
                else if (d < 76) { tT = 24.6; tRH = 50; tCO2 = 1020; }
                else             { tT = 22.2; tRH = 44; tCO2 = 580; }

                const k = Math.min(1, dt * 2.5);
                state.temp += (tT - state.temp) * k;
                state.rh   += (tRH - state.rh) * k;
                state.ppfd += (tPPFD - state.ppfd) * k;
                state.co2  += (tCO2 - state.co2) * k;
                state.actuators = { fan: 54, hum: clamp(tRH - 10, 15, 85), led: clamp(state.ppfd / 15, 0, 100), co2: clamp((state.co2 - 380) / 11, 0, 100), pidErr: 0 };
                syncAllControlsToUI(); updateActuatorBars(); updateSimulation();
                return;
            }
            if (state.climateMode === 'pid') {
                const curVPD = lastTelemetry.climate_thermoperiod ? lastTelemetry.climate_thermoperiod.vpd_leaf_kPa : 1.15;
                const resVPD = pidVPD.update(state.targetVPD, curVPD, dt);
                const resCO2 = pidCO2.update(950, state.co2, dt);
                const disturbance = Math.sin(elapsed * 0.7) * 0.25;
                const fanOut = clamp(50 + resVPD.error * 40, 15, 100);
                const humOut = clamp(50 - resVPD.error * 55, 0, 100);

                state.rh   = clamp(state.rh + (humOut - fanOut * 0.85) * 0.08 * dt + disturbance * dt, 30, 82);
                state.temp = clamp(state.temp + (24.5 - state.temp) * 0.4 * dt - (fanOut - 50) * 0.015 * dt, 18, 30);
                state.co2  = clamp(state.co2 + (resCO2.output - 20) * 3.5 * dt, 380, 1500);

                state.actuators = { fan: fanOut, hum: humOut, led: clamp(state.ppfd / 15, 0, 100), co2: resCO2.output, pidErr: resVPD.error };
                syncAllControlsToUI(); updateActuatorBars(); updateSimulation();
            }
        }

        // =========================================================================
        // UI EVENT LISTENER
        // =========================================================================
        document.getElementById('btnAutoOptimal').addEventListener('click', applyAutoOptimal);

        const daySlider = document.getElementById('daySlider');
        const timeElapsed = document.getElementById('timeElapsed');
        const speedButton = document.getElementById('btnSpeed');
        const msPerDay = 86400000;
        const speeds = [1, 5, 15];
        let speedIdx = 0, liveStarted = null, liveElapsed = 0, baseDay = state.day;
        let lastGrowthUpdate = 0;

        function elapsedLive(now) {
            return liveElapsed + (liveStarted === null ? 0 : Math.max(0, now - liveStarted));
        }

        function showClock() {
            const seconds = Math.floor(elapsedLive(Date.now()) / 1000);
            const label = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
                .map(unit => String(unit).padStart(2, '0')).join(':');
            if (timeElapsed.value !== label) timeElapsed.value = label;
        }

        function setPlaying(on) {
            if (state.timeMode === 'live') {
                const now = Date.now();
                liveElapsed = elapsedLive(now);
                liveStarted = on ? now : null;
                state.day = Math.min(104, baseDay + liveElapsed / msPerDay);
                showClock();
            }
            state.isPlaying = on;
            document.getElementById('iconPlay').classList.toggle('hidden', on);
            document.getElementById('iconPause').classList.toggle('hidden', !on);
            document.getElementById('btnPlayPause').setAttribute('aria-pressed', on);
        }

        function jumpToDay(day) {
            state.day = baseDay = day;
            liveElapsed = 0;
            liveStarted = state.timeMode === 'live' && state.isPlaying ? Date.now() : null;
            showClock();
            daySlider.value = state.day;
            updateSimulation();
        }

        const timeButtons = document.querySelectorAll('[data-time-mode]');
        timeButtons.forEach(button => button.addEventListener('click', () => {
            const mode = button.dataset.timeMode;
            if (state.timeMode === mode) return;
            setPlaying(false);
            state.timeMode = mode;
            jumpToDay(state.day);
            timeElapsed.hidden = mode !== 'live';
            speedButton.hidden = mode === 'live';
            timeButtons.forEach(item => item.setAttribute('aria-pressed', item === button));
        }));
        daySlider.addEventListener('input', event => jumpToDay(Number(event.target.value)));
        document.getElementById('btnPlayPause').addEventListener('click', () => {
            if (!state.isPlaying && state.day >= 104) jumpToDay(1);
            setPlaying(!state.isPlaying);
        });
        speedButton.addEventListener('click', () => {
            speedIdx = (speedIdx + 1) % speeds.length;
            state.speed = speeds[speedIdx];
            speedButton.textContent = state.speed + '×';
        });
        document.querySelectorAll('.stage-btn').forEach(button => button.addEventListener('click', () =>
            jumpToDay(Number(button.dataset.day))));

        // Rechte 4 Analyse-Tabs
        document.querySelectorAll('.rtab-btn').forEach(btn => btn.addEventListener('click', () => {
            document.querySelectorAll('.rtab-btn').forEach(b => b.classList.toggle('active', b === btn));
            document.querySelectorAll('.rtab-pane').forEach(p => p.classList.add('hidden'));
            document.getElementById('rtab-' + btn.dataset.rtab).classList.remove('hidden');
        }));

        // 3D-Ansichtsmodi (Realistisch SSS | PPFD-Heatmap | Thermo-IR | Mesh-Wireframe)
        document.querySelectorAll('.view-btn').forEach(btn => btn.addEventListener('click', () => {
            const vm = btn.dataset.view;
            state.viewMode = vm;
            document.querySelectorAll('.view-btn').forEach(b => b.classList.toggle('active', b.dataset.view === vm));

            const isWire = (vm === 'wire');
            [stemMat, petioleMat, leafMat, calyxMat, rootMat].forEach(m => m.wireframe = isWire);
            plantShaderUniforms.uViewMode.value = vm === 'ppfd' ? 1 : (vm === 'thermo' ? 2 : 0);

            const legend = document.getElementById('heatmapLegend');
            if (vm === 'ppfd') {
                legend.classList.remove('hidden');
                document.getElementById('legendLabel').textContent = 'LICHT VOM ZIEL:';
                document.getElementById('legendMin').textContent = '0 %';
                document.getElementById('legendMax').textContent = `${lightPct(1300)} %`;
            } else if (vm === 'thermo') {
                legend.classList.remove('hidden');
                document.getElementById('legendLabel').textContent = 'FLIR THERMO-IR (T_LEAF):';
                document.getElementById('legendMin').textContent = '15 °C';
                document.getElementById('legendMax').textContent = '35 °C';
            } else {
                legend.classList.add('hidden');
            }
            updateSimulation();
        }));

        // Tag/Nacht Umschalter im Viewport
        document.getElementById('btnDayNight').addEventListener('click', e => {
            state.isNightView = !state.isNightView;
            e.currentTarget.textContent = state.isNightView ? '🌙 NACHT' : '☀ TAG';
            e.currentTarget.className = state.isNightView
                ? 'px-2 py-0.5 rounded border border-indigo-400 bg-indigo-500/25 text-indigo-200 transition cursor-pointer'
                : 'px-2 py-0.5 rounded border border-amber-500/40 bg-amber-500/15 text-amber-200 transition cursor-pointer';
            updateSimulation();
        });

        // Pill-Gruppen (Genetik, Autoflower, Training, Substrat, Klima, Spektrum)
        document.querySelectorAll('.gen-btn').forEach(b => b.addEventListener('click', () => {
            state.genetics = b.dataset.gen;
            document.querySelectorAll('.gen-btn').forEach(x => x.classList.toggle('active', x === b));
            updateSimulation();
        }));
        document.querySelectorAll('.auto-btn').forEach(b => b.addEventListener('click', () => {
            state.autoflower = (b.dataset.auto === 'auto');
            document.querySelectorAll('.auto-btn').forEach(x => x.classList.toggle('active', x === b));
            if (state.autoflower && state.photoperiod < 18) {
                state.photoperiod = 18;
                syncAllControlsToUI();
            }
            updateSimulation();
        }));
        document.querySelectorAll('.train-btn').forEach(b => b.addEventListener('click', () => {
            state.training = b.dataset.train;
            document.querySelectorAll('.train-btn').forEach(x => x.classList.toggle('active', x === b));
            updateSimulation();
        }));
        document.querySelectorAll('.sub-btn').forEach(b => b.addEventListener('click', () => {
            state.substrate = b.dataset.sub;
            document.querySelectorAll('.sub-btn').forEach(x => x.classList.toggle('active', x === b));
            updateSimulation();
        }));
        document.querySelectorAll('.mode-btn').forEach(b => b.addEventListener('click', () => {
            state.climateMode = b.dataset.mode;
            document.querySelectorAll('.mode-btn').forEach(x => x.classList.toggle('active', x === b));
            document.getElementById('pidTargetWrap').classList.toggle('hidden', state.climateMode !== 'pid');
            updateSimulation();
        }));
        document.querySelectorAll('.spec-btn').forEach(b => b.addEventListener('click', () => {
            state.spectrum = b.dataset.spec;
            document.querySelectorAll('.spec-btn').forEach(x => x.classList.toggle('active', x === b));
            updateSimulation();
        }));

        // Alle Slider binden
        const bindSlider = (id, valId, key, parseFn, fmtFn = v => v) => {
            document.getElementById(id).addEventListener('input', e => {
                state[key] = parseFn(e.target.value);
                document.getElementById(valId).textContent = fmtFn(state[key]);
                updateSimulation();
            });
        };
        bindSlider('sliderTargetVPD', 'valTargetVPD', 'targetVPD', parseFloat, v => v.toFixed(2));
        bindSlider('sliderPPFD', 'valPPFD', 'ppfd', parseInt);
        bindSlider('sliderPhoto', 'valPhoto', 'photoperiod', parseInt);
        bindSlider('sliderUVB', 'valUVB', 'uvb', parseFloat, v => v.toFixed(1));
        bindSlider('sliderFR', 'valFR', 'farRed', parseInt);
        bindSlider('sliderTemp', 'valTemp', 'temp', parseFloat, v => v.toFixed(1));
        bindSlider('sliderDIF', 'valDIF', 'dif', parseFloat, v => (v >= 0 ? '+' : '') + v.toFixed(1));
        bindSlider('sliderRH', 'valRH', 'rh', parseInt);
        bindSlider('sliderCO2', 'valCO2', 'co2', parseInt);
        bindSlider('sliderWind', 'valWind', 'wind', parseFloat, v => v.toFixed(2));
        bindSlider('sliderWater', 'valWater', 'water', parseInt);
        bindSlider('sliderDO', 'valDO', 'doMgL', parseFloat, v => v.toFixed(1));
        bindSlider('sliderTRoot', 'valTRoot', 'tRoot', parseFloat, v => v.toFixed(1));
        bindSlider('sliderMyco', 'valMyco', 'myco', parseInt);
        bindSlider('sliderPH', 'valPH', 'ph', parseFloat, v => v.toFixed(1));
        bindSlider('sliderN', 'valN', 'n', parseInt);
        bindSlider('sliderP', 'valP', 'p', parseInt);
        bindSlider('sliderK', 'valK', 'k', parseInt);
        bindSlider('sliderCaMg', 'valCaMg', 'camg', parseInt);
        bindSlider('sliderSi', 'valSi', 'si', parseInt);
        bindSlider('sliderLollipop', 'valLollipop', 'lollipop', parseInt);

        document.querySelectorAll('.cam-btn').forEach(b => b.addEventListener('click', () => setCameraPreset(b.dataset.cam)));

        document.getElementById('btnIPM').addEventListener('click', e => {
            state.ipmActive = !state.ipmActive;
            e.currentTarget.classList.toggle('active', state.ipmActive);
            e.currentTarget.textContent = state.ipmActive ? '🐞 NÜTZLINGE: AKTIV' : '🐞 NÜTZLINGE: AUS';
            updateSimulation();
        });

        document.getElementById('btnAttractors').addEventListener('click', e => {
            state.showAttractors = !state.showAttractors;
            attractorPoints.visible = state.showAttractors;
            e.currentTarget.classList.toggle('active', state.showAttractors);
        });
        document.getElementById('btnLabels').addEventListener('click', e => {
            state.showLabels = !state.showLabels;
            e.currentTarget.classList.toggle('active', state.showLabels);
            if (!state.showLabels) document.getElementById('anatomyTooltip').classList.add('hidden');
            updateAnatomyLabels();
        });
        document.getElementById('btnFlow').addEventListener('click', e => {
            state.showFlow = !state.showFlow;
            e.currentTarget.classList.toggle('active', state.showFlow);
            updateSimulation();
        });

        document.getElementById('btnCurvePPFD').addEventListener('click', () => {
            state.curveMode = 'ppfd';
            document.getElementById('btnCurvePPFD').classList.add('active');
            document.getElementById('btnCurveCi').classList.remove('active');
            updateSimulation();
        });
        document.getElementById('btnCurveCi').addEventListener('click', () => {
            state.curveMode = 'ci';
            document.getElementById('btnCurveCi').classList.add('active');
            document.getElementById('btnCurvePPFD').classList.remove('active');
            updateSimulation();
        });

        const compact = matchMedia('(max-width: 1050px)');
        const sides = ['Left', 'Right'];
        const toggleFor = side => document.getElementById('toggle' + side + 'Btn');
        function panel(side, open) {
            const content = document.getElementById(side.toLowerCase() + 'PanelContent');
            const toggle = toggleFor(side);
            if (!open && content.contains(document.activeElement)) toggle.focus({preventScroll: true});
            document.getElementById(side.toLowerCase() + 'Panel').classList.toggle('closed', !open);
            content.inert = !open;
            toggle.setAttribute('aria-expanded', open);
        }
        for (const side of sides) {
            panel(side, !compact.matches);
            const toggle = toggleFor(side);
            toggle.addEventListener('click', () => {
                const open = toggle.getAttribute('aria-expanded') === 'false';
                if (open && compact.matches) panel(sides.find(other => other !== side), false);
                panel(side, open);
            });
        }
        compact.addEventListener('change', event => {
            if (event.matches) sides.forEach(side => panel(side, false));
        });
        document.addEventListener('keydown', event => {
            if (event.key !== 'Escape' || event.defaultPrevented) return;
            const open = sides.filter(side => toggleFor(side).getAttribute('aria-expanded') === 'true');
            if (!open.length) return;
            open.forEach(side => panel(side, false));
            event.preventDefault();
        });

        document.getElementById('btnExportJSON').addEventListener('click', () => {
            const blob = new Blob([JSON.stringify(lastTelemetry, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `cannabis_v2_tag${Math.round(state.day)}_${state.genetics}_${state.substrate}.json`;
            document.body.appendChild(a); a.click(); document.body.removeChild(a);
            URL.revokeObjectURL(url);
        });

        // =========================================================================
        // 60 FPS ANIMATION LOOP (VERTEX-WIND, DWC-BLÄSCHEN, AEROPONIK-NEBEL & XYLEM)
        // =========================================================================
        const clock = new THREE.Clock();

        let lastRender = 0;
        function animate(now = 0) {
            requestAnimationFrame(animate);
            if (document.hidden || (!view.busy && now - lastRender < 32)) return;
            lastRender = now;
            const dt = Math.min(clock.getDelta(), 0.05);
            const elapsed = clock.getElapsedTime();

            plantShaderUniforms.uTime.value = elapsed;

            if (state.isPlaying) {
                const live = state.timeMode === 'live';
                state.day = live ? Math.min(104, baseDay + elapsedLive(Date.now()) / msPerDay)
                    : state.day + dt * state.speed * 1.4;
                if (live) showClock();
                if (state.day >= 104) {
                    if (live) setPlaying(false);
                    else state.day = 1;
                }
                if (!state.isPlaying || now - lastGrowthUpdate >= (live ? 1000 : 80)) {
                    daySlider.value = state.day;
                    updateSimulation();
                    lastGrowthUpdate = now;
                }
            }

            stepClimateAutomation(dt, elapsed);
            renderTrichomeMicroscope(state.day, elapsed);

            // DWC Hydroponik Sauerstoff-Bläschen (Dichte proportional zu DO mg/L)
            if (bubblePoints.visible) {
                const activeBubbles = Math.floor(clamp((state.doMgL / 12) * maxBubbles, 18, maxBubbles));
                bubbleGeo.setDrawRange(0, activeBubbles);
                const bArr = bubbleGeo.attributes.position.array;
                for (let i = 0; i < activeBubbles; i++) {
                    const bm = bubbleMeta[i];
                    bm.y += dt * bm.speed * (0.6 + state.doMgL * 0.08);
                    if (bm.y > 0.55) bm.y = -0.72;
                    bArr[i * 3]     = bm.x + Math.sin(elapsed * 3.5 + bm.wobble) * 0.03;
                    bArr[i * 3 + 1] = bm.y;
                    bArr[i * 3 + 2] = bm.z + Math.cos(elapsed * 3.1 + bm.wobble) * 0.03;
                }
                bubbleGeo.attributes.position.needsUpdate = true;
            }

            // Aeroponik Hochdruck-Sprühnebel
            if (aeroMist.visible) {
                const mArr = mistGeo.attributes.position.array;
                for (let i = 0; i < mistCount; i++) {
                    const mm = mistMeta[i];
                    mm.y += dt * mm.vy;
                    if (mm.y > 0.62) mm.y = -0.70;
                    mArr[i * 3]     = mm.x + Math.sin(elapsed * 2.0 + mm.phase) * 0.08;
                    mArr[i * 3 + 1] = mm.y;
                    mArr[i * 3 + 2] = mm.z + Math.cos(elapsed * 1.8 + mm.phase) * 0.08;
                }
                mistGeo.attributes.position.needsUpdate = true;
            }

            // Vaskulärer Xylem-Transpirationsfluss
            if (flowParticles.visible) {
                const arr = flowGeo.attributes.position.array;
                for (let i = 0; i < flowCount; i++) {
                    const fd = flowData[i];
                    fd.progress += dt * fd.speed * currentFlowSpeed;
                    if (fd.progress > 1) fd.progress = 0;
                    const p = fd.progress;
                    let x, y, z;
                    if (p < 0.25) {
                        const t = p / 0.25, r = (1 - t) * 1.05;
                        x = Math.cos(fd.angle) * r; y = -1.35 + t * 1.35; z = Math.sin(fd.angle) * r;
                    } else {
                        const t = (p - 0.25) / 0.75, r = 0.08 + Math.pow(t, 1.8) * fd.spread * (0.4 + currentPlantHeight * 0.24);
                        const sw = fd.angle + t * 2.4;
                        x = Math.cos(sw) * r; y = t * (currentPlantHeight + 0.55); z = Math.sin(sw) * r;
                    }
                    arr[i * 3] = x; arr[i * 3 + 1] = y; arr[i * 3 + 2] = z;
                }
                flowGeo.attributes.position.needsUpdate = true;
            }

            const overview = cameraPreset === 'overview';
            const at = overview ? [0, currentPlantHeight * 0.47 - 0.38, 0] : cameraTarget;
            const framing = overview ? Math.max(7.6, currentPlantHeight * 1.65 + 4.4) : cameraDistance;
            view.frame(camera, dt, {
                at, far: framing * Math.max(1, 0.78 * window.innerHeight / window.innerWidth),
                box: {W: 10, D: 10, H: 10},
            });
            camera.near = 0.08;
            camera.updateProjectionMatrix();
            updateAnatomyLabels();
            renderer.render(scene, camera);
        }

        window.addEventListener('resize', () => {
            camera.aspect = window.innerWidth / window.innerHeight;
            camera.updateProjectionMatrix();
            renderer.setSize(window.innerWidth, window.innerHeight);
        });

        window.addEventListener('load', () => {
            updateSimulation();
            setCameraPreset('overview', true);
            document.documentElement.dataset.botanyReady = 'true';
            requestAnimationFrame(animate);
        }, {once: true});
    })();
