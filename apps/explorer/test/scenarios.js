// Real model results for the explorer's tests: the scenarios the page opens on and the ones that
// change what the chart and tables say (an SEP event as event fluence, interplanetary space).
import fs from 'node:fs';
import * as SR from '../../../model/index.js';

const ORBITS = JSON.parse(fs.readFileSync(new URL('../../../data/orbit_data.json', import.meta.url), 'utf8'));

const base = {
  where: 'orbit',
  orbit: ORBITS.orbits.find((o) => o.key === 'c_400_51.6'),
  EP: ORBITS.EP,
  EE: ORBITS.EE,
  r_AU: 1,
  phi: 600,
  kp: 2,
  solar: 'min',
  sep: null,
  sepMode: 'peak',
  sepHours: 48,
  flare: null,
  geoWorst: false,
  openL5: true,
  acr: true,
  trappedCorr: false,
  neutronModel: 'ogo6',
  jovian: true,
  dateMs: Date.parse('2026-11-22T00:00:00Z'),
  solarNeutrons: null,
};

// each evaluated once per test file (a model evaluation takes about 0.1 s)
const once = (f) => {
  let r = null;
  return () => (r ??= f());
};

/** The ISS orbit, quiet: the explorer's opening scenario. */
export const issQuiet = once(() => SR.evaluate(base));

/** The ISS orbit with the 2003 Oct 28 SEP event and its solar neutrons, as event fluence. */
export const issFluence = once(() =>
  SR.evaluate({ ...base, sep: 'sep2003_oct28', sepMode: 'fluence', solarNeutrons: '2003oct28' }),
);

/** Interplanetary space at 1 AU. */
export const ip1AU = once(() => SR.evaluate({ ...base, where: 'ip', orbit: null }));

export { SR };
