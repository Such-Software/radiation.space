/**
 * spacerad browser model: public entry point.
 *
 * A dependency-free port of the Python reference engine (engine/spacerad) that runs in any
 * browser and in Node. The Python engine is the reference; model/test/parity.test.js holds this
 * port to it.
 *
 * Typical use:
 *
 *     import * as SR from './model/index.js';
 *     const res = SR.evaluate({ where: 'ip', r_AU: 1, phi: 600 });
 *     SR.integrate(res.E, SR.total(res, 'H'), 10, 1e5);   // protons above 10 MeV, cm^-2 s^-1
 *
 * Earth-orbit scenarios and shielding need the precomputed tables in data/, which the caller
 * loads and passes in; the model itself does no I/O.
 *
 * Units are stated once in src/constants.js. Sources are tagged in each module as [ref:<id>],
 * where <id> is a key of data/references.json.
 */

// Grid and species
export { E_GRID, EL } from './src/constants.js';

// Scenario evaluation, shielding and dose
export { evaluate } from './src/evaluate.js';
export { shield } from './src/shielding.js';
export { dose } from './src/dose.js';
export { ISS_INTERIOR, sectors } from './src/habitat.js';
export { moonSurface, SHELTERS, regolithDepth } from './src/moon.js';
export {
  SUIT,
  BODY,
  HABITATS,
  CATEGORIES,
  categoryOf,
  SI_PER_WATER,
  mmAl,
  wallText,
  maxShell,
  doseAt,
  doseBehind,
  orbitDose,
  computeDoses,
} from './src/targets.js';

// Working with a result
export { total, integrate } from './src/numerics.js';

// Individual models, for callers that need one quantity at one point
export { rigidity, energyFromR } from './src/kinematics.js';
export { forceField, phiAtR, phiForDate, HELIOPAUSE } from './src/gcr.js';
export { solarWind, TERMINATION_SHOCK } from './src/plasma.js';
export { cutoff } from './src/geomagnetic.js';
export { EVENTS, sepIntegral, checkMeasured } from './src/sep.js';
export { acrJ } from './src/acr.js';
export { yieldAt } from './src/albedo.js';
export { flareNorm, goesFlux, lineFluxes, battaglia } from './src/photons.js';
export { PLANET_EL, elementsAt, keplerXYZ, helioXYZ, helioLon } from './src/planets.js';
export { jovConn, jovJ } from './src/jovian.js';
export { solarNeutron } from './src/solar_neutrons.js';
