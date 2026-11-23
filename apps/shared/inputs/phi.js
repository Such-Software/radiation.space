/**
 * The solar modulation potential phi for a moment: the published monthly series.
 *
 * phi sets the galactic and anomalous cosmic rays everywhere in the model. Its source is the
 * monthly series of Usoskin et al. (2017) as the Oulu Cosmic Ray Station keeps it up to date
 * [ref:usoskin_2017], packed in data/phi_monthly.json, which the caller loads and passes.
 * Between month midpoints phi is interpolated; past the newest month its value is held and its age
 * given, so the page can say how old it is (docs/workflows.md, "Refresh the phi table").
 *
 * The series is cited, not licensed for a use (license 'cite'); its terms are recorded in
 * data/provenance.json.
 */
import { phiForDate } from '../../../model/src/gcr.js';

/**
 * @param {number} t time, ms
 * @param {{first: string, last: string, mv: number[]}} table data/phi_monthly.json
 * @returns {{value: number, unit: 'MV', measured: false, src: 'monthly', month: string, age_days: number,
 *   license: 'cite', basis: string, flags: string[]}} value in MV, to the nearest MV
 */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "Dec 2025, 11 months old" for a held value, from its month and age in days. */
function heldText(month, ageDays) {
  const m = /^(\d{4})-(\d{2})/.exec(month || '');
  const name = m ? `${MONTHS[+m[2] - 1]} ${m[1]}` : month;
  const mo = Math.round(ageDays / 30.44);
  const age = mo >= 2 ? `${mo} months old` : `${Math.max(1, Math.floor(ageDays))} days old`;
  return `${name}, ${age}`;
}

export function phiAt(t, table) {
  const r = phiForDate(t, table),
    held = r.ageDays > 0;
  return {
    value: Math.round(r.phi),
    unit: 'MV',
    measured: false,
    src: 'monthly',
    month: r.month,
    age_days: Math.floor(r.ageDays),
    license: 'cite',
    basis: held
      ? `newest published monthly value (${heldText(r.month, r.ageDays)}), Usoskin et al. (2017) series`
      : 'published monthly values, Usoskin et al. (2017) series',
    flags: held ? ['phi_held'] : [],
  };
}
