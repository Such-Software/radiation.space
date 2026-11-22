#!/usr/bin/env node
/**
 * Build data/mission.json, everything the Fly to Mars game needs from the model, computed once.
 *
 * The game carries no model and no shielding table: every dose it shows is looked up here. The
 * numbers are the radiation.space model's, through its dose to targets (model/src/targets.js, the
 * path the 3D explorer's dose strip uses: the wall, then 5 g/cm2 of body, dose equivalent), so the
 * "one JS model" rule holds through this generator and the drift test
 * (apps/mission/test/data.test.js), which recomputes a sample with the functions exported here.
 *
 * Inputs:
 *   engine/spacerad/data/phi_usoskin2017_monthly.csv   monthly phi to 2016 (Usoskin et al. 2017)
 *   engine/spacerad/data/phi_oulu_monthly.csv          monthly phi from 2017 (Oulu updated series)
 *   engine/spacerad/data/sep_storms_cycle23.csv        the storms (Top 30 list and NOAA's list)
 *   engine/spacerad/data/swpc_sep_events_1996_2008.csv NOAA's proton events, for minor alerts
 *   model/ and data/shield_data.json                   the model and its shielding responses
 *   tools/lib/lambert.mjs                              transfers and launch windows
 *
 * Output blocks (each with `src`: 'model', a citation '[ref:<id>]', or 'setting:<key>'):
 *   phi       monthly phi from 1995 to the last published month
 *   gcr       crew dose equivalent rate, mSv/day, by phi, heliocentric distance and depth
 *   storms    the 30 storms: timing, flare, fluences, spectrum (library or fitted stand-in),
 *             >10 MeV time profile, crew dose equivalent at every depth
 *   alerts    NOAA events of 1996 to 2008 that are not storms (they add no dose)
 *   windows   the six Mars windows of cycle 23 and those of 2026 to 2035, three transits each
 *   msl       the model's silicon dose rate on Curiosity's cruise, for the reality check
 *   limits    NASA-STD-3001 numbers the game scores against
 *
 *   node tools/build-mission-data.mjs            write data/mission.json (a few seconds)
 *   node tools/data-manifest.mjs --write         then record its hash
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import * as SR from '../model/index.js';
import * as targets from '../model/src/targets.js';
import SHIELD from '../data/shield_data.json' with { type: 'json' };
import { rigidity } from '../model/src/kinematics.js';
import { readMonthlyCsv } from './fetch-oulu-phi.mjs';
import { repoRoot } from './lib/files.mjs';
import {
  searchWindow,
  transitsOn,
  transfer,
  elementsFromState,
  MU_SUN,
  WINDOW,
  PARKING_ALT,
} from './lib/lambert.mjs';

const ROOT = repoRoot(import.meta.url);
/** The dose strip's numbers behind `wall` g/cm2 (model/src/targets.js), on the site's shielding table. */
const orbitDose = (raw, wall) => targets.orbitDose(raw, wall, SHIELD);
/** The dose panel's four target rows behind `wall` g/cm2 (model/src/targets.js). */
const computeDoses = (raw, wall) => targets.computeDoses(raw, wall, SHIELD);
const DATA = path.join(ROOT, 'engine/spacerad/data');
export const OUT = path.join(ROOT, 'data/mission.json');
const DAY_MS = 86400000;
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);

// ------------------------------------------------------------------ settings

/**
 * Game settings that decide which depths can occur. A shelter sector is the hull wall, plus the
 * ship's structure on that side, plus water panels stacked against it; outside the shelter the
 * depth is the hull wall. Water counts as the same mass of aluminum (the model knows only
 * aluminum). Sectors stop at 95 g/cm2 so that, with the 5 g/cm2 body, no dose is read past the
 * 100 g/cm2 shell where the shielding table ends.
 */
export const SETTINGS = {
  walls: [3, 10, 20, 30, 60], // g/cm2 Al equivalent, the Plan screen's choices
  structure: [0, 10, 20], // g/cm2 of ship structure behind a sector
  panel: 10, // g/cm2 per water panel
  panelsPerSlot: 3, // most panels a sector holds
  sectorCap: 95, // g/cm2, deepest sector
  body: 5, // g/cm2, organ depth of the dose strip (dose equivalent at 5 g/cm2)
};

/** Every depth (g/cm2, without the body) the game can produce, ascending. */
export function depthSet(s = SETTINGS) {
  const out = new Set();
  for (const w of s.walls)
    for (const st of s.structure) {
      const slots = Math.min(s.panelsPerSlot, Math.floor((s.sectorCap - w - st) / s.panel));
      for (let k = 0; k <= slots; k++) out.add(w + st + k * s.panel);
    }
  return [...out].sort((a, b) => a - b);
}

/** Grid of the cosmic-ray table. */
export const GCR_GRID = {
  phi: Array.from({ length: 33 }, (_, i) => 400 + 25 * i), // MV, 400 to 1200
  r: [1.0, 1.5], // AU: Earth's orbit and Mars's mean distance
};

/**
 * The generator's own settings, written into the JSON so that every 'setting:<key>' source in it
 * resolves to a value and a reason (the game's settings.js lists its own the same way).
 */
export const GENERATOR_SETTINGS = {
  depths: {
    value: SETTINGS,
    reason:
      'Shelter sector depth = hull wall + structure + water panels, capped at 95 g/cm2 so that with the 5 g/cm2 body no dose is read past the 100 g/cm2 shielding table; water counted as the same mass of aluminum',
  },
  onset_at_flare: {
    value: true,
    reason:
      'An injection inside a longer NOAA event has no listed onset; its rise is taken to start at the flare maximum',
  },
  median_rise: {
    value: 'median of the listed rise times',
    reason: 'A storm with no listed time of maximum rises over the median of the listed storms',
  },
  windows: {
    value: { ...WINDOW, parkingAltKm: PARKING_ALT },
    reason:
      'Economy: cheapest flight of at most a year; Fast: cheapest of at most 150 days; Standard: cheapest at or below their midpoint. A departure day is in the window when its cheapest burn is within 0.1 km/s of the best',
  },
  launch_step: {
    value: 3,
    reason: 'Launch-day samples in a future window, every 3 days; Launch now takes the nearest',
  },
};

// ------------------------------------------------------------------ rounding

/** Round to n significant figures (the JSON's numbers; the drift test applies the same). */
export const sig = (x, n = 4) => (x === 0 || !Number.isFinite(x) ? x : Number(x.toPrecision(n)));

// ------------------------------------------------------------------ phi

/** Monthly phi from 1995 to the last published month: { first, last, mv[] }. */
export function phiSeries() {
  const t2 = readMonthlyCsv(fs.readFileSync(path.join(DATA, 'phi_usoskin2017_monthly.csv'), 'utf8'));
  const ou = readMonthlyCsv(fs.readFileSync(path.join(DATA, 'phi_oulu_monthly.csv'), 'utf8'));
  for (const [k, v] of ou)
    if (t2.has(k) && Math.abs(t2.get(k) - v) > 10)
      console.warn(`build-mission-data: ${k}: Table 2 ${t2.get(k)} MV, Oulu ${v} MV`);
  const all = new Map([...t2, ...ou]);
  const keys = [...all.keys()].filter((k) => k >= '1995-01').sort();
  const mv = [];
  for (let k = keys[0]; k <= keys.at(-1); k = nextMonth(k)) {
    if (!all.has(k)) throw new Error(`phi: no value for ${k}`);
    mv.push(all.get(k));
  }
  return { first: keys[0], last: keys.at(-1), mv };
}
const nextMonth = (k) => {
  const [y, m] = k.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
};
/** Mean monthly phi over [fromMs, toMs], each month weighted by its days inside. */
export function phiMean(series, fromMs, toMs) {
  let sum = 0,
    n = 0;
  for (let t = fromMs; t < toMs; t += DAY_MS) {
    const d = new Date(t);
    const i =
      (d.getUTCFullYear() - Number(series.first.slice(0, 4))) * 12 +
      d.getUTCMonth() -
      (Number(series.first.slice(5)) - 1);
    const v = series.mv[Math.min(Math.max(i, 0), series.mv.length - 1)];
    sum += v;
    n++;
  }
  return sum / n;
}

// ------------------------------------------------------------------ doses

/** The quiet interplanetary environment (cosmic rays, anomalous cosmic rays, Jovian electrons). */
const quiet = (phi, r) => SR.evaluate({ where: 'ip', r_AU: r, phi });

/** Crew dose equivalent from the quiet environment, mSv/day, behind `depth` g/cm2 Al plus the body. */
export function gcrDose(phi, r, depth, raw = quiet(phi, r)) {
  return orbitDose(raw, depth).mSv;
}

const LIBRARY = ['sep2000_jul14', 'sep2001_nov04', 'sep2003_oct28', 'sep2005_jan20', 'sep2006_dec13'];
const R10 = rigidity(10, 1),
  R30 = rigidity(30, 1);
const TMP = '__mission_storm';

/**
 * The spectrum that plays a storm: its library event, or a stand-in fitted to both listed
 * fluences. A stand-in takes the library shape whose F(>30)/F(>10) is nearest the listed ratio
 * (in log) and tilts it, J'(>R) = a J(>R) (R / R30)^-b; that is again a Band function, with both
 * indices raised by b and J0 multiplied by a R30^b, so the model's own SEP code evaluates it.
 */
export function stormSpectrum(st) {
  const lib = (k) => [SR.sepIntegral(k, 10), SR.sepIntegral(k, 30)];
  if (st.library_key) {
    const [m10, m30] = lib(st.library_key);
    return { key: st.library_key, parent: st.library_key, a: 1, b: 0, ratio: [m10 / st.f10, m30 / st.f30] };
  }
  const want = Math.log(st.f30 / st.f10);
  const parent = LIBRARY.reduce((best, k) => {
    const [m10, m30] = lib(k),
      d = Math.abs(Math.log(m30 / m10) - want);
    return !best || d < best.d ? { k, d } : best;
  }, null).k;
  const [m10, m30] = lib(parent);
  const a = st.f30 / m30;
  const b = Math.log((a * m10) / st.f10) / Math.log(R10 / R30);
  if (Math.abs(b) > 1) console.warn(`build-mission-data: storm ${st.id}: stand-in tilt b = ${b.toFixed(2)}`);
  return { key: null, parent, a, b, ratio: [1, 1] };
}

/** Band rows of a spectrum (the library's own, or the tilted parent's). */
function bandRows(spec) {
  return SR.EVENTS[spec.parent].band.map(([J0, g1, g2, R0]) => [
    J0 * spec.a * Math.pow(R30, spec.b),
    g1 + spec.b,
    g2 + spec.b,
    R0,
  ]);
}

/**
 * Event-integrated solar protons of a storm at 1 AU (heavy ions by the model's abundances), as a
 * model result holding only the `sep` component, like the 3D explorer's whole-event dose. Beyond
 * 1 AU the model holds a storm at its 1 AU strength, so the ship's distance does not enter.
 */
export function stormRaw(spec) {
  const key = spec.key || TMP;
  if (!spec.key) SR.EVENTS[TMP] = { band: bandRows(spec), peak: null, label: 'Mars game stand-in' };
  try {
    const f = SR.evaluate({
      where: 'ip',
      r_AU: 1,
      phi: 600,
      sep: key,
      sepMode: 'fluence',
      acr: false,
      jovian: false,
    });
    const data = {};
    for (const sp in f.data) if (f.data[sp].sep) data[sp] = { sep: f.data[sp].sep };
    return { E: f.E, data, flags: [], meta: f.meta };
  } finally {
    if (!spec.key) delete SR.EVENTS[TMP];
  }
}

/** Crew dose equivalent from a whole storm, mSv, behind `depth` g/cm2 plus the body. */
export function stormDose(raw, depth) {
  return orbitDose(raw, depth).mSv / 86400; // fluence spectra: the "per day" figure is per second x 86400
}

// ------------------------------------------------------------------ storms

function readCsv(file) {
  const lines = fs
    .readFileSync(path.join(DATA, file), 'utf8')
    .split('\n')
    .filter((l) => l && !l.startsWith('#'));
  const split = (l) => {
    const out = [];
    let cur = '',
      q = false;
    for (let i = 0; i < l.length; i++) {
      const c = l[i];
      if (q) {
        if (c === '"' && l[i + 1] === '"') ((cur += '"'), i++);
        else if (c === '"') q = false;
        else cur += c;
      } else if (c === '"') q = true;
      else if (c === ',') (out.push(cur), (cur = ''));
      else cur += c;
    }
    out.push(cur);
    return out;
  };
  const head = split(lines[0]);
  return lines.slice(1).map((l) => Object.fromEntries(split(l).map((v, i) => [head[i], v])));
}

/** NOAA S level of a >10 MeV peak in pfu [ref: swpc_scales]: S1 at 10, one level per decade. */
export const sLevel = (pfu) => (pfu >= 10 ? Math.min(5, Math.floor(Math.log10(pfu))) : 0);

/** The storm rows, typed. */
export function readStorms() {
  return readCsv('sep_storms_cycle23.csv').map((r) => ({
    ...r,
    top30_rank: Number(r.top30_rank),
    peak_pfu: Number(r.peak_pfu),
    lat: r.lat === '' ? null : Number(r.lat),
    lon: Number(r.lon),
    f10: Number(r.f10),
    f30: Number(r.f30),
    top30_peak: Number(r.top30_peak),
    covers: r.covers.split(';'),
  }));
}

/**
 * The >10 MeV time profile: log-linear rise from 10 pfu at onset to the peak P at maximum, then
 * exponential decay with time constant tau to all clear at 10 pfu. tau is set so that 4 pi times
 * the profile's integral equals the storm's F(>10):
 *   F10 / 4 pi = T (P - 10) / ln(P / 10) + tau (P - 10).
 * @param {number} F10 fluence above 10 MeV, cm^-2 (the model's for library storms)
 * @param {number} Th rise time, hours
 * @param {number} P peak, pfu
 */
export function profile(F10, Th, P) {
  const T = Th * 3600,
    rise = (T * (P - 10)) / Math.log(P / 10);
  let tau = F10 / (4 * Math.PI) / (P - 10) - T / Math.log(P / 10),
    scale = 1;
  if (tau < 3600) {
    tau = 3600;
    scale = F10 / (4 * Math.PI) / (rise + tau * (P - 10));
  }
  return {
    T_h: Th,
    tau_h: tau / 3600,
    clear_h: Th + (tau * Math.log(P / 10)) / 3600, // onset to all clear
    pre: rise / (rise + tau * (P - 10)), // share of F(>10) before the peak
    scale,
  };
}

const hoursBetween = (a, b) => (Date.parse(b) - Date.parse(a)) / 3600000;

/** Sources of a storm's fields; a storm's own `src` lists only the fields that differ. */
export const STORM_SRC = {
  f10: '[ref:caltech_sampex_top30_sep]',
  f30: '[ref:caltech_sampex_top30_sep]',
  onset: '[ref:swpc_sep_list]',
  max: '[ref:swpc_sep_list]',
  peak_pfu: '[ref:swpc_sep_list]',
  s: '[ref:swpc_scales]',
  flare: '[ref:swpc_sep_list]',
  lat: '[ref:swpc_sep_list]',
  lon: '[ref:swpc_sep_list]',
  spectrum: 'model',
  profile: 'model',
  mSv: 'model',
};
const LOC_SRC = {
  noaa: '[ref:swpc_sep_list]',
  xrs: '[ref:noaa_goes_xrs_reports]',
  top30: '[ref:caltech_sampex_top30_sep]',
};
function stormSrc(r, spec) {
  const own = {
    onset: r.timing === 'flare' || r.timing === 'estimated' ? '[ref:noaa_goes_xrs_reports]' : STORM_SRC.onset,
    max: r.timing === 'estimated' ? 'setting:median_rise' : STORM_SRC.max,
    peak_pfu: r.peak_src === 'top30' ? '[ref:caltech_sampex_top30_sep]' : STORM_SRC.peak_pfu,
    flare: r.flare_src === 'xrs' ? '[ref:noaa_goes_xrs_reports]' : STORM_SRC.flare,
    lat: LOC_SRC[r.loc_src],
    lon: LOC_SRC[r.loc_src],
    spectrum: spec.key ? '[ref:hu_semones_2022]' : STORM_SRC.spectrum,
  };
  return Object.fromEntries(Object.entries(own).filter(([k, v]) => v !== STORM_SRC[k]));
}

/** Every storm, with spectrum, profile and dose at every depth. */
export function buildStorms(depths = depthSet()) {
  const rows = readStorms();
  // Rise time where no maximum is listed: the median of the listed rises
  const rises = rows
    .filter((r) => r.max && r.timing === 'noaa')
    .map((r) => hoursBetween(r.onset, r.max))
    .sort((a, b) => a - b);
  const medianRise = rises[Math.floor(rises.length / 2)];
  return rows.map((r) => {
    const spec = stormSpectrum(r);
    const raw = stormRaw(spec);
    const F10 = spec.key ? SR.sepIntegral(spec.key, 10) : r.f10;
    const Th = r.max ? hoursBetween(r.onset, r.max) : medianRise;
    const prof = profile(F10, Th, r.peak_pfu);
    if (prof.scale < 1) console.warn(`build-mission-data: storm ${r.id}: tau held at 1 h, profile scaled`);
    return { row: r, spec, prof, F10, mSv: depths.map((d) => stormDose(raw, d)) };
  });
}

// ------------------------------------------------------------------ windows

/** Guesses near each window's best departure; the search finds the rest. */
export const WINDOW_GUESSES = {
  cycle23: ['1996-11-15', '1999-01-15', '2001-04-15', '2003-06-10', '2005-08-15', '2007-10-01'],
  future: ['2026-11-01', '2028-12-15', '2031-02-01', '2033-04-15', '2035-06-15'],
};
/** Launch-day sampling inside a future window, days (Launch now takes the nearest sample). */
export const LAUNCH_STEP = GENERATOR_SETTINGS.launch_step.value;

/** A transfer in the JSON's form. */
export function transitJson(x) {
  const el = elementsFromState(x.r1, x.v1);
  return {
    dep: iso(x.depMs),
    arr: iso(x.arrMs),
    days: x.tof,
    vinf_dep: sig(x.vinfDep),
    vinf_arr: sig(x.vinfArr),
    dv: sig(x.dv),
    c3: sig(x.c3),
    conic: {
      a: sig(el.a, 7),
      e: sig(el.e, 6),
      i: sig(el.i, 5),
      node: sig(el.node, 6),
      peri: sig(el.peri, 6),
      M: sig(el.M, 6),
    },
  };
}

/** Field order of a launch sample's transit tuple. */
export const LAUNCH_FIELDS = [
  'dep',
  'days',
  'vinf_dep',
  'vinf_arr',
  'dv',
  'a',
  'e',
  'i',
  'node',
  'peri',
  'M',
];

/** A transfer as a compact tuple in {@link LAUNCH_FIELDS} order (launch-day samples). */
export function transitTuple(x) {
  const el = elementsFromState(x.r1, x.v1);
  return [
    iso(x.depMs),
    x.tof,
    sig(x.vinfDep, 3),
    sig(x.vinfArr, 3),
    sig(x.dv, 3),
    sig(el.a, 5),
    sig(el.e, 4),
    sig(el.i, 4),
    sig(el.node, 4),
    sig(el.peri, 4),
    sig(el.M, 4),
  ];
}

/** One window: extent, the three transits, and launch-day samples for a future window. */
export function buildWindow(guess, era) {
  const w = searchWindow(Date.parse(guess));
  const out = {
    id: Number(iso(w.eco.depMs).slice(0, 4)),
    era,
    open: iso(w.open),
    close: iso(w.close),
    transits: { eco: transitJson(w.eco), std: transitJson(w.std), fast: transitJson(w.fast) },
  };
  if (era === 'future') {
    out.launches = [];
    for (let t = w.open; t <= w.close; t += LAUNCH_STEP * DAY_MS) {
      const x = transitsOn(t);
      out.launches.push([transitTuple(x.eco), transitTuple(x.std), transitTuple(x.fast)]);
    }
  }
  return out;
}

// ------------------------------------------------------------------ MSL

/** RAD's cruise measurement interval [ref: zeitlin_2013] and Curiosity's transfer. */
export const MSL = {
  from: '2011-12-06',
  to: '2012-07-14',
  launch: '2011-11-26',
  landing: '2012-08-06',
  rad: 33.2,
};

/**
 * The model's silicon dose rate behind 10 g/cm2 at the wall, averaged over RAD's cruise interval
 * with the ship on Curiosity's transfer (Lambert arc launch to landing) and the monthly phi.
 */
export function mslCheck(series, stepDays = 30) {
  const dep = Date.parse(MSL.launch),
    tof = (Date.parse(MSL.landing) - dep) / DAY_MS;
  const x = transfer(dep, tof);
  const el = elementsFromState(x.r1, x.v1);
  const n = Math.sqrt(MU_SUN / el.a ** 3);
  const lp = el.node + el.peri;
  let si = 0,
    r = 0,
    phi = 0,
    k = 0;
  for (let t = Date.parse(MSL.from); t <= Date.parse(MSL.to); t += stepDays * DAY_MS) {
    const p = SR.keplerXYZ([el.a, el.e, el.i, lp + el.M, lp, el.node], (n * (t - dep)) / DAY_MS);
    const rr = Math.hypot(...p),
      ph = phiMean(series, t, t + DAY_MS);
    const chip = computeDoses(quiet(ph, rr), 10).find((d) => d.id === 'chipin');
    si += chip.perDay * 1e3; // rad(Si)/day to mrad(Si)/day
    r += rr;
    phi += ph;
    k++;
  }
  return { si: si / k, r: r / k, phi: phi / k };
}

// ------------------------------------------------------------------ assemble

export function build({ log = console.log } = {}) {
  const t0 = Date.now();
  const depths = depthSet();
  const series = phiSeries();

  log('build-mission-data: cosmic-ray table');
  const gcr = GCR_GRID.r.map((r) =>
    GCR_GRID.phi.map((phi) => {
      const raw = quiet(phi, r);
      return depths.map((d) => sig(gcrDose(phi, r, d, raw)));
    }),
  );

  log('build-mission-data: storms');
  const storms = buildStorms(depths);
  const covered = new Set(storms.flatMap((s) => s.row.covers));
  const alerts = readCsv('swpc_sep_events_1996_2008.csv').filter((a) => !covered.has(`noaa:${a.onset}`));

  log('build-mission-data: windows');
  const windows = [
    ...WINDOW_GUESSES.cycle23.map((g) => buildWindow(g, 'cycle23')),
    ...WINDOW_GUESSES.future.map((g) => buildWindow(g, 'future')),
  ];
  const inCruise = (t, tr) => t >= Date.parse(tr.dep) && t <= Date.parse(tr.arr) + DAY_MS;
  for (const w of windows) {
    if (w.era !== 'cycle23') continue;
    w.phi_mean = {};
    w.storms = {};
    w.alerts = {};
    for (const [k, tr] of Object.entries(w.transits)) {
      w.phi_mean[k] = sig(phiMean(series, Date.parse(tr.dep), Date.parse(tr.arr)), 3);
      w.storms[k] = storms.filter((s) => inCruise(Date.parse(s.row.onset), tr)).map((s) => s.row.id);
      w.alerts[k] = alerts.filter((a) => inCruise(Date.parse(a.onset), tr)).map((a) => a.onset);
    }
  }

  log('build-mission-data: Curiosity check');
  const msl = mslCheck(series);

  const json = {
    note: 'Generated by tools/build-mission-data.mjs; do not edit. Doses are the radiation.space model (good to a factor of 2 to 3); see the wiki.',
    settings: GENERATOR_SETTINGS,
    depths: { gcm2: depths, body: SETTINGS.body, src: 'setting:depths' },
    phi: {
      first: series.first,
      last: series.last,
      mv: series.mv,
      src: [
        { from: series.first, to: '2016-12', src: '[ref:usoskin_2017]', note: 'Table 2' },
        { from: '2017-01', to: series.last, src: '[ref:usoskin_2017]', note: 'Oulu updated series' },
      ],
    },
    gcr: {
      phi: GCR_GRID.phi,
      r: GCR_GRID.r,
      mSv_day: gcr,
      index: 'mSv_day[r][phi][depth], depth from depths.gcm2; the body is added',
      src: 'model',
    },
    storms: storms.map(({ row: r, spec, prof, F10, mSv }) => ({
      id: r.id,
      rank: r.top30_rank,
      onset: r.onset,
      max: r.max || null,
      peak_pfu: r.peak_pfu,
      s: sLevel(r.peak_pfu),
      flare: r.flare_src === 'none' ? null : { max: r.flare_max, class: r.flare_class, src: r.flare_src },
      backside: r.top30_xray === '',
      lat: r.lat,
      lon: r.lon,
      f10: r.f10,
      f30: r.f30,
      spectrum: spec.key
        ? { library: spec.key, model_over_list: spec.ratio.map((x) => sig(x, 3)) }
        : { parent: spec.parent, a: sig(spec.a), b: sig(spec.b) },
      profile: {
        f10_used: sig(F10),
        rise_h: sig(prof.T_h),
        tau_h: sig(prof.tau_h),
        clear_h: sig(prof.clear_h),
        pre: sig(prof.pre, 3),
        scale: sig(prof.scale),
        timing: r.timing,
      },
      mSv: mSv.map((x) => sig(x)),
      rp: r.rp || null,
      covers: r.covers,
      note: r.note,
      src: stormSrc(r, spec),
    })),
    storms_src: STORM_SRC,
    alerts: alerts.map((a) => ({
      onset: a.onset,
      max: a.max,
      peak_pfu: Number(a.peak_pfu),
      s: sLevel(Number(a.peak_pfu)),
      flare: a.importance,
      location: a.location,
      src: '[ref:swpc_sep_list]',
    })),
    windows,
    windows_launch_fields: { transits: ['eco', 'std', 'fast'], tuple: LAUNCH_FIELDS },
    windows_src: {
      dates: 'model',
      vinf: 'model',
      dv: 'model',
      note: 'Lambert arcs between the Standish & Williams positions [ref:standish_williams_1992]; burn from a 400 km parking orbit with the IAU 2015 nominal Earth [ref:prsa_2016]',
    },
    msl: {
      from: MSL.from,
      to: MSL.to,
      wall_gcm2: 10,
      phi_mean: sig(msl.phi, 3),
      r_mean: sig(msl.r, 3),
      model_mrad_si_day: sig(msl.si, 3),
      measured_mrad_si_day: MSL.rad,
      src: { model_mrad_si_day: 'model', measured_mrad_si_day: '[ref:zeitlin_2013]' },
    },
    limits: {
      career_mSv: 600,
      shelter_gcm2: { under_6_months: 15, over_6_months: 20 },
      gcr_free_space_mSv_day: 1.3,
      src: '[ref:nasa_std_3001]',
      note: 'NASA-STD-3001 Vol. 1 Rev. C: 4.8.2 [V1 4030], Table 4.8-4 (water equivalent), 4.8.5 [V1 4033]',
    },
  };
  log(`build-mission-data: done in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  return json;
}

/** The JSON text as written (stable key order, two-space indent, numeric arrays on one line). */
export function serialize(json) {
  const text = JSON.stringify(json, null, 2);
  // Fold arrays of numbers (and of short strings) onto one line to keep the file small and readable
  return `${text.replace(/\[\s+([^[\]{}]*?)\s+\]/g, (m, inner) => (/^[\s\d.,eE+"\-:A-Za-z_]*$/.test(inner) ? `[${inner.replace(/\s*\n\s*/g, ' ')}]` : m))}\n`;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const text = serialize(build());
  fs.writeFileSync(OUT, text);
  console.log(
    `build-mission-data: wrote ${path.relative(ROOT, OUT)}, ${text.length} bytes, sha256 ${createHash('sha256').update(text).digest('hex').slice(0, 12)}`,
  );
}
