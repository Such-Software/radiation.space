/**
 * The names a v2 link uses (architecture 4.3): one frozen slug per population, preset, display
 * flag, place, orbit, reference event, flare class and panel.
 *
 * A slug, once shipped, stays: an old link must keep opening what it opened. Renaming a row or a
 * preset in layers.js changes nothing here; a new one needs a slug added here (the registry test
 * fails until it has one). apps/viz3d/test/fixtures/url-registry-v2.json snapshots every slug and
 * the test allows additions only. Breaking that needs v=3, with the v2 decoder kept.
 *
 * Population slugs are lowercase letters only and never end in a digit, because band digits
 * follow them in the `l` key (tp012).
 */

const freeze = (o) => Object.freeze(o);

/** Population rows (layers.js ROWS ids) to slugs. */
export const ROW_SLUGS = freeze({
  sw: 'sw',
  gcr_p: 'gcrp',
  gcr_he: 'gcrhe',
  gcr_hz: 'gcrhz',
  acr: 'acr',
  jov: 'jov',
  sep: 'sep',
  flare: 'flare',
  sn: 'sn',
  tp: 'tp',
  te: 'te',
  alb: 'alb',
  gcre: 'gcre',
});

/**
 * Layer presets (layers.js PRESETS names) to slugs. `none` is the empty set, so a link can name
 * "no populations" and add to it.
 */
export const PRESET_SLUGS = freeze({
  Overview: 'overview',
  'Radiation belts': 'belts',
  'Inner heliosphere': 'inner',
  'Jovian electrons': 'jovian',
  'Solar storm': 'storm',
  'Cosmic rays near Earth': 'cosmic',
  Everything: 'everything',
  'All bands': 'allbands',
});
export const NO_LAYERS_SLUG = 'none';

/** Display flags (the Display checkboxes, st.ctx); the slug is the flag. */
export const CTX_FLAGS = freeze(['spiral', 'orbits', 'field', 'mp', 'sats', 'probes', 'labels', 'stars']);

/** Places the camera can focus on: the Sun, the planets and the Moon (astro.js keys). */
export const BODY_SLUGS = freeze({
  sun: 'sun',
  mercury: 'mercury',
  venus: 'venus',
  earth: 'earth',
  moon: 'moon',
  mars: 'mars',
  jupiter: 'jupiter',
  saturn: 'saturn',
  uranus: 'uranus',
  neptune: 'neptune',
});

/** Deep-space probes (data/spacecraft.json keys). */
export const PROBE_SLUGS = freeze({
  voyager1: 'voyager1',
  voyager2: 'voyager2',
  newhorizons: 'newhorizons',
  pioneer10: 'pioneer10',
  pioneer11: 'pioneer11',
});

/** Reference spacecraft orbits (orbits.js ORBIT_DEFS keys). As a focus, an orbit is followed. */
export const ORBIT_SLUGS = freeze({
  'c_400_51.6': 'iss',
  c_800_98: 'sso',
  'c_1400_51.6': 'leo1400',
  'c_20200_51.6': 'gps',
  geo: 'geo',
  molniya: 'molniya',
  gto: 'gto',
});

/** The free view: the camera let go of every body (st.focus 'free'). */
export const FREE_SLUG = 'free';

/** Reference SEP events (model/src/sep.js EVENTS keys). */
export const EVENT_SLUGS = freeze({
  sep1989_sep29: '1989sep29',
  sep1989_oct19: '1989oct19',
  sep2000_jul14: '2000jul14',
  sep2001_nov04: '2001nov04',
  sep2003_oct28: '2003oct28',
  sep2005_jan20: '2005jan20',
  sep2006_dec13: '2006dec13',
  sep1972_aug04: '1972aug04',
});

/** GOES flare classes the event controls offer (index.html #flare); the slug is the class. */
export const FLARES = freeze(['M1', 'X1', 'X5', 'X10', 'X17', 'X28']);

/**
 * Panels a link can open (`u`). The names are the live-ux track's: `now` the Now card's Details
 * (the Now sheet on a phone), `dose` and `spectra` the Dose and spectra drawer on its tab,
 * `layers` the Layers drawer, `places` the phone's Places sheet (a desktop has the navigation bar
 * and ignores it), `help` the shortcuts, `time` the time panel (the full-height sheet on a phone).
 */
export const PANELS = freeze(['now', 'dose', 'spectra', 'layers', 'time', 'help', 'places']);

/** Walls of the dose panel (dose.js WALLS and MOON_WALLS): g/cm² of aluminum, or a habitat's id. */
export const WALL_SLUGS = freeze({
  1: 'al1',
  3: 'al3',
  10: 'al10',
  30: 'al30',
  iss: 'iss',
  soil50: 'soil50',
  soil100: 'soil100',
  soil200: 'soil200',
});

/** Durations of the dose panel (dose.js DUR), by days, and the whole of a simulated event. */
export const DURATION_SLUGS = freeze({
  [1 / 24]: '1h',
  1: '1d',
  30: '30d',
  182.6: '6mo',
  365.25: '1y',
  5479: '15y',
  event: 'event',
});

/**
 * Reverse lookup: slug to key, for one or more tables above. The result has no prototype, because
 * it is indexed with text straight from a link: on a plain object `toString` and `constructor`
 * would read as slugs and put a function into the state.
 */
export function bySlug(...tables) {
  const out = Object.create(null);
  for (const table of tables) for (const [k, s] of Object.entries(table)) out[s] = k;
  return out;
}
