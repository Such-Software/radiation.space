#!/usr/bin/env node
/**
 * Command-line access to the browser model, for scripting and for checking it against the
 * Python reference engine. Output is CSV on stdout.
 */
import fs from 'node:fs';
import * as SR from './index.js';

const HELP = `Usage: node model/cli.js [--orbit A,I | --orbit NAME | --ip R] [options]

Where
  --orbit A,I          circular orbit from the precomputed grid: altitude (km), inclination (deg)
  --orbit NAME         geo, molniya or gto
  --ip R               free interplanetary space at R AU
  --list               list the available orbits and SEP reference events

Conditions
  --phi MV             modulation potential, Usoskin et al. (2017) scale (default 600)
  --kp N               planetary Kp index (default 2)
  --solar min|max      AP8/AE8 model (default min)
  --date YYYY-MM-DD    date, used for the Jovian-electron connection (default 2025-01-01)
  --hlon DEG           heliocentric longitude of an --ip point
  --stormer            keep the Stormer cutoff above L = 5
  --no-acr  --no-jovian

Events
  --sep KEY            SEP reference event (see --list)
  --sep-mode MODE      peak | average | fluence (default peak)
  --sep-hours H        event duration for 'average' (default 48)
  --flare CLASS        GOES class, for example X5
  --solar-neutrons P   1982jun03 | 2003oct28 | a scale factor
  --geo-worst          add the ECSS worst-case geostationary plasma

Inside a spacecraft
  --shield T           aluminum wall, g/cm^2: 0.3, 1, 3, 10, 30, 60 or 100
  --dose               print dose and dose equivalent in water

Output
  --species a,b        species keys (default H,e-,He,Fe,n,gamma)
  --edges e1,e2,...    bin edges, MeV (MeV/n for nuclei)
  --diff               print differential spectra instead of bins

Flux is omnidirectional: cm^-2 s^-1 per bin, or cm^-2 s^-1 MeV^-1 with --diff.`;

const load = (name) => JSON.parse(fs.readFileSync(new URL(`../data/${name}`, import.meta.url), 'utf8'));

function parseArgs(argv) {
  const opt = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) continue;
    const key = argv[i].slice(2);
    opt[key] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
  }
  return opt;
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

/** Every option the tool takes: an unknown one is a typo, and a typo must not pass for a default. */
const OPTIONS = new Set([
  'orbit',
  'ip',
  'list',
  'help',
  'phi',
  'kp',
  'solar',
  'date',
  'hlon',
  'stormer',
  'no-acr',
  'no-jovian',
  'sep',
  'sep-mode',
  'sep-hours',
  'flare',
  'solar-neutrons',
  'geo-worst',
  'shield',
  'dose',
  'species',
  'edges',
  'diff',
]);

const opt = parseArgs(process.argv.slice(2));
for (const key of Object.keys(opt))
  if (!OPTIONS.has(key)) fail(`Unknown option --${key}. Run with --help to see the options.`);

/** A numeric option: its default when absent, a finite number within [min, max] otherwise. */
function num(key, fallback, { min = -Infinity, max = Infinity, unit = '' } = {}) {
  if (opt[key] == null) return fallback;
  const v = opt[key] === true ? NaN : Number(opt[key]);
  if (!Number.isFinite(v) || v < min || v > max) {
    const range = Number.isFinite(max)
      ? `from ${min} to ${max}`
      : Number.isFinite(min)
        ? `of ${min} or more`
        : '';
    fail(`--${key} takes a number${range ? ' ' + range : ''}${unit ? ' ' + unit : ''}; got "${opt[key]}".`);
  }
  return v;
}
/** An option that is one of a few words. */
function oneOf(key, fallback, words) {
  if (opt[key] == null) return fallback;
  if (!words.includes(opt[key])) fail(`--${key} takes ${words.join(' | ')}; got "${opt[key]}".`);
  return opt[key];
}

if (opt.help) {
  console.log(HELP);
  process.exit(0);
}

const ORBITS = load('orbit_data.json');
if (opt.list) {
  console.log(
    `Orbits: circular, altitudes ${ORBITS.alts.join(', ')} km, inclinations ${ORBITS.incs.join(', ')} deg;`,
  );
  console.log('        named: geo, molniya, gto');
  console.log('SEP reference events:');
  for (const [key, ev] of Object.entries(SR.EVENTS))
    console.log(
      `  ${key.padEnd(15)}${ev.label}${ev.peak ? '' : '  (no recorded peak: use --sep-mode average or fluence)'}`,
    );
  process.exit(0);
}

const neutrons = opt['solar-neutrons'];
if (opt.sep != null && !Object.hasOwn(SR.EVENTS, opt.sep))
  fail(`Unknown SEP reference event "${opt.sep}". Run with --list to see them.`);
const dateMs = Date.parse(`${opt.date || '2025-01-01'}T00:00:00Z`);
if (!Number.isFinite(dateMs)) fail(`--date takes YYYY-MM-DD; got "${opt.date}".`);
const sc = {
  phi: num('phi', 600, { min: 0, max: 2000, unit: 'MV' }),
  kp: num('kp', 2, { min: 0, max: 9 }),
  solar: oneOf('solar', 'min', ['min', 'max']),
  sep: opt.sep || null,
  sepMode: oneOf('sep-mode', 'peak', ['peak', 'average', 'fluence']),
  sepHours: num('sep-hours', 48, { min: 0.01, unit: 'hours' }),
  flare: opt.flare || null,
  geoWorst: !!opt['geo-worst'],
  openL5: !opt.stormer,
  EP: ORBITS.EP,
  EE: ORBITS.EE,
  dateMs,
  jovian: !opt['no-jovian'],
  acr: !opt['no-acr'],
  hlon: num('hlon', null, { min: -360, max: 360, unit: 'degrees' }),
  solarNeutrons: neutrons ? (isFinite(+neutrons) ? +neutrons : neutrons) : null,
};
if (opt.ip) {
  sc.where = 'ip';
  sc.r_AU = num('ip', 1, { min: 0.01, max: 200, unit: 'AU' });
} else {
  const name = String(opt.orbit || '400,51.6');
  const key = name.includes(',') ? `c_${name.split(',').map(Number).join('_')}` : name;
  sc.where = 'orbit';
  sc.orbit = ORBITS.orbits.find((o) => o.key === key);
  if (!sc.orbit) fail(`Unknown orbit "${name}". Run with --list to see the grid.`);
}

let res = SR.evaluate(sc);
const thickness = num('shield', 0, { min: 0, unit: 'g/cm^2' });
let SHIELD = null;
if (thickness > 0 || opt.dose) SHIELD = load('shield_data.json');
if (thickness > 0) {
  if (!SHIELD.thicknesses.includes(thickness))
    fail(`--shield must be one of ${SHIELD.thicknesses.join(', ')} g/cm^2; got ${opt.shield}.`);
  res = SR.shield(res, thickness, SHIELD);
}

const species = String(opt.species || 'H,e-,He,Fe,n,gamma').split(',');
const edges = String(opt.edges || '0.001,0.01,0.1,1,10,100,1000,10000,100000')
  .split(',')
  .map(Number);
const place = sc.where === 'ip' ? `interplanetary r=${sc.r_AU} AU` : sc.orbit.label;
console.log(
  `# ${place}; phi=${sc.phi} MV; kp=${sc.kp}; AP8/AE8 ${sc.solar.toUpperCase()}` +
    (sc.sep ? `; SEP ${sc.sep} (${sc.sepMode})` : '') +
    (sc.flare ? `; flare ${sc.flare}` : '') +
    (sc.solarNeutrons ? `; solar neutrons ${sc.solarNeutrons}` : '') +
    (thickness ? `; inside ${thickness} g/cm2 Al` : ''),
);
for (const flag of res.flags) console.log(`# FLAG: ${flag}`);

if (opt.dose) {
  if (!thickness)
    console.log(
      '# NOTE: --dose without --shield is the dose to a bare surface, dominated by low-energy particles.',
    );
  const d = SR.dose(res, SHIELD, ['sep', 'solar_n'], sc.sepMode === 'fluence');
  console.log(
    `# dose (water): ${d.mGy_day.toPrecision(4)} mGy/day (charged ${d.charged_mGy_day.toPrecision(3)} point dose` +
      ` + neutrons and photons ${d.neutral_mGy_day.toPrecision(3)} in a 15 cm water sphere);` +
      ` dose equivalent (ICRP 60): ${d.mSv_day.toPrecision(4)} mSv/day; <Q> = ${d.Q.toFixed(2)}`,
  );
}

if (opt.diff) {
  const cols = species.flatMap((sp) => Object.keys(res.data[sp] || {}).map((c) => [sp, c]));
  console.log(`E_MeV,${cols.map(([sp, c]) => `${sp}:${c}`).join(',')}`);
  res.E.forEach((e, i) =>
    console.log(
      `${e.toExponential(4)},${cols.map(([sp, c]) => res.data[sp][c][i].toExponential(4)).join(',')}`,
    ),
  );
} else {
  console.log('species,component,E_lo,E_hi,flux');
  for (const sp of species) {
    const comps = res.data[sp] || {};
    for (const c of [...Object.keys(comps), 'total']) {
      const F = c === 'total' ? SR.total(res, sp) : comps[c];
      for (let k = 0; k < edges.length - 1; k++)
        console.log(
          [
            sp,
            c,
            edges[k],
            edges[k + 1],
            SR.integrate(res.E, F, edges[k], edges[k + 1]).toExponential(4),
          ].join(','),
        );
    }
  }
}
