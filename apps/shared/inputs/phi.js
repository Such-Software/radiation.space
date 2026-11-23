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
      ? 'newest published monthly value, Usoskin et al. (2017) series'
      : 'published monthly values, Usoskin et al. (2017) series',
    flags: held ? ['phi_held'] : [],
  };
}
