/**
 * Measurements to model inputs at one moment: `inputsAt(snapshot)`.
 *
 * The live job (services/ingest/derive.mjs) calls it every run and publishes the result; the
 * browser calls it only in replay, for hours the derived history does not cover. Both pass the
 * same snapshot shape, so both get the same inputs. Pure: no DOM, no I/O, no clock.
 *
 * What each input is, and where it comes from:
 *
 *   phi    monthly modulation potential (phi.js)
 *   kp     3-hour or estimated Kp for the cutoffs (kp.js)
 *   protons  the GOES >=10 MeV proton flux that decides whether an event is on
 *   sep    the spectrum of a solar particle event in progress, fitted to GOES (sepfit.js), or null
 *   solar  the trapped-belt epoch, assumed (conventions.js, beltEpoch)
 *   wind   the L1 solar wind: shapes the magnetopause, changes no dose
 *
 * Each input carries `value` (null when there is none), `measured` (true for a measurement,
 * false for an assumed or published value) and `basis`, words the page prints as they are. `sep`
 * is null outside an event; during one it is the measured spectrum, with its own basis.
 *
 * Every rule and choice is in conventions.js; every flag's text is in flags.js.
 */
import { CONVENTIONS, RULES } from './conventions.js';
import { phiAt } from './phi.js';
import { kpAt } from './kp.js';
import { sepAt } from './sepfit.js';

/** Terms of each source, for the commercial switch (live-model design 2.5.4). */
export const LICENSES = Object.freeze({ swpc: 'open', usoskin_monthly: 'cite' });

const iso = (t) => new Date(t).toISOString().replace('.000Z', 'Z');

/**
 * @param {object} snap
 * @param {number} snap.t the moment, ms
 * @param {{first: string, last: string, mv: number[]}} snap.phiTable data/phi_monthly.json
 * @param {{fields: Array, rows: Array}} [snap.protons] `protons` feed rows from at least
 *   sepBackgroundHours before an event start up to t
 * @param {string|number} [snap.sepSince] the start of an event in progress, when the rows do not
 *   reach it (the live job keeps it between runs)
 * @param {Array} [snap.kp] `kp` feed rows, [interval start, Kp]
 * @param {Array} [snap.kp1m] `kp1m` feed rows, [time, estimated Kp]
 * @param {{t: string, speed?: number|null}} [snap.wind] the newest L1 solar-wind row at t, with its
 *   speed in km/s
 * @returns {{t: string, phi: object, kp: object, protons: object, sep: object|null, solar: object,
 *   wind: object|null, flags: string[], conventions: object, rules: object}} `flags` gathers the
 *   flags of every input; `sep` also carries its own
 */
export function inputsAt(snap) {
  const t = snap.t;
  const phi = phiAt(t, snap.phiTable);
  const kpv = kpAt(t, snap.kp || [], snap.kp1m || []);
  const kp = { ...kpv, license: LICENSES.swpc };
  if (kp.measured && kp.value >= RULES.stormKp) kp.flags = [...kp.flags, 'storm_cutoffs'];
  let sep = null;
  const sepFlags = [];
  if (snap.protons) {
    const s = sepAt(snap.protons, t, { since: snap.sepSince });
    if (s && s.state === 'unknown') sepFlags.push(...s.flags);
    else if (s) {
      sep = { ...s, basis: sepBasis(s), license: LICENSES.swpc };
      sepFlags.push(...s.flags);
    }
  } else sepFlags.push('protons_missing');
  const ge10 = snap.protons ? newestAt(snap.protons, RULES.sepEvent.channel, t) : null;
  const protons = {
    value: ge10 ? Number(ge10.value.toPrecision(4)) : null,
    unit: 'pfu',
    measured: !!ge10,
    t: ge10 ? iso(ge10.t) : null,
    basis: !ge10
      ? `no GOES proton measurement in the last ${CONVENTIONS.protonsMaxAgeMin} minutes`
      : `GOES ≥10 MeV protons: ${sep ? 'a solar particle event is on' : 'no solar particle event'} (NOAA's threshold, ${RULES.sepEvent.pfu} pfu)`,
    license: LICENSES.swpc,
  };
  const solar = {
    value: CONVENTIONS.beltEpoch,
    measured: false,
    basis: `assumed, AP8/AE8 ${CONVENTIONS.beltEpoch.toUpperCase()}`,
  };
  const wind = snap.wind
    ? {
        value: typeof snap.wind.speed === 'number' ? snap.wind.speed : null,
        unit: 'km/s',
        measured: true,
        t: snap.wind.t,
        basis: 'shapes the magnetopause; does not change this dose',
      }
    : null;
  return {
    t: iso(t),
    phi,
    kp,
    protons,
    sep,
    solar,
    wind,
    flags: [...new Set([...phi.flags, ...kp.flags, ...sepFlags])],
    conventions: CONVENTIONS,
    rules: RULES,
  };
}

/** What the SEP input rests on, in words. */
function sepBasis(s) {
  if (s.band)
    return 'Band function fitted to the GOES integral channels, less the quiet level of the day before';
  if (s.table) return 'GOES integral channels joined, not fitted';
  return 'too few GOES channels above their quiet level to describe the spectrum';
}

/** The newest value of a proton channel at or before t, no older than protonsMaxAgeMin. */
function newestAt(protons, name, t) {
  const i = protons.fields.findIndex((f) => (typeof f === 'string' ? f : f.name) === name);
  if (i < 0) return null;
  let best = null;
  for (const r of protons.rows) {
    const ms = typeof r[0] === 'number' ? r[0] : Date.parse(r[0]);
    if (ms > t || typeof r[i + 1] !== 'number') continue;
    if (!best || ms > best.t) best = { t: ms, value: r[i + 1] };
  }
  return best && t - best.t <= CONVENTIONS.protonsMaxAgeMin * 60e3 ? best : null;
}

/**
 * The scenario fields evaluate() takes from a set of inputs: phi, Kp, belt epoch and, during an
 * event, the measured spectrum in 'rate' mode. Place, date and model options are the caller's.
 */
export function scenarioInputs(inputs) {
  const sc = { phi: inputs.phi.value, kp: inputs.kp.value, solar: inputs.solar.value, sep: null };
  if (inputs.sep && inputs.sep.spectrum) {
    sc.sep = inputs.sep.spectrum;
    sc.sepMode = 'rate';
  }
  return sc;
}
