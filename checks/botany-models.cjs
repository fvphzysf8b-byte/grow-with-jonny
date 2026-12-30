/* Physical invariants for the Botany calculations reused by the app. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const load = (file, name) => vm.runInNewContext(
  fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8') + '\n' + name);
const Air = load('tent3d-air-model.js', 'AirModel');
const Light = load('light3d-model.js', 'LightModel');

const neutral = Air.leafEnergy(24, 100, .25, 0, .005);
assert.ok(Math.abs(neutral.temperature - 24) < .001);
assert.ok(neutral.vpd < .001);
const off = Air.leafEnergy(24, 55, .25, 0, .005);
assert.ok(Air.vpd(24, 55, 27) > Air.vpd(24, 55));
const on = Air.leafEnergy(24, 55, .25, 160, .005);
assert.ok(on.temperature > off.temperature && on.vpd > off.vpd);
assert.ok(Air.leafEnergy(24, 55, .25, 160, .010).temperature < on.temperature);
assert.ok(Air.leafEnergy(24, 55, 1, 200, .0025).temperature <
  Air.leafEnergy(24, 55, .03, 200, .0025).temperature);

const S = Air.create({W: 60, D: 60, H: 100, plants: [{x: 0, z: 0, bottom: 20, top: 65, r: 25}],
  start: {T: 24, m: Air.vapor(24, 55)}});
const setup = {flow: 0, sinks: [], inlets: [], fans: [], air: S.air, gram: 0};
Air.setup(S, {...setup, watt: 100});
const lit = Air.leafClimate(S);
assert.ok(S.leafRadiation.some(x => x > 0) && lit.vpd[1] > lit.vpd[0]);
Air.setup(S, {...setup, watt: 0});
assert.ok(S.leafRadiation.every(x => x === 0));
const dark = Air.leafClimate(S);
assert.ok(dark.temperature[1] < lit.temperature[1]);
assert.ok(Air.leafClimate(S, {x: 0, y: 58, z: 0}), 'Leaf cells close to a reading are selected');
assert.equal(Air.leafClimate(S, {x: 0, y: 4, z: 0}), null, 'No canopy extrapolation to the floor');
S.solid.fill(1);
assert.equal(Air.leafClimate(S), null);

const pot = {x: 0, z: 0, H: 20, plantH: 50, plantR: 18};
const tent = {W: 100, D: 100, H: 160, phase: 'veg', pots: [pot],
  lamps: [{x: 0, y: 120, z: 0, w: 45, d: 45, on: true, watt: 100}]};
const reach = foliage => Light.canopyReach({...tent, foliage});
assert.ok(reach('open') > reach('normal') && reach('normal') > reach('dense'));
assert.equal(Light.canopyReach({...tent, lamps: []}), null);
assert.deepEqual(Light.pots(tent).values, Light.pots({...tent, foliage: 'dense'}).values);
const cut = foliage => Light.slice({...tent, foliage}, 0, 100, 1, 4);
assert.ok(cut('open')[1] > cut('dense')[1]);
assert.equal(cut('open')[3], cut('dense')[3]);
console.log('Botany-Modelle: Blattenergiebilanz, Tag/Nacht, Blatttemperatur, VPD und Abschattung geprüft.');
