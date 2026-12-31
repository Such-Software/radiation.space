// The spectrum explorer's sentence for the chart's text alternative: what the numbers say, taken
// from the same integrals the page shows, not from the picture. The chart adds the structure (axes,
// series, units, what is hidden) in front of it.
//
// It states the integral flux of the Total above three energies and, in "Event fluence" mode, each
// event's fluence above 10 MeV (MeV/n) in its own unit. It does not say where a spectrum peaks:
// most totals are largest at the lowest energy of the grid, so a peak says little.

import { fmt } from '../../shared/format.js';
import { COMP, EVENT_COMPS, energyUnit, integ, tabLabel } from './spectrum.js';

/** Thresholds of the integral sentence: 10 keV, 100 keV and 1 MeV for photons, else 1, 10, 100. */
export const thresholds = (sp) => (sp === 'gamma' ? [0.01, 0.1, 1] : [1, 10, 100]);

const energyText = (e, unit) => (e < 1 ? `${Math.round(e * 1000)} keV` : `${e} ${unit}`);

/**
 * The sentence for species `sp` of a model result. `ids` are the series the chart draws (an empty
 * list: nothing at this location).
 */
export function summarize(res, sp, { fluence = false, ids = [] } = {}) {
  const name = tabLabel(sp).toLowerCase();
  if (!ids.length) return `No ${name} at this location in this scenario.`;
  const unit = energyUnit(sp);
  const top = res.E[res.E.length - 1];
  const parts = thresholds(sp).map((e, k) => {
    const v = fmt(integ(res, sp, e, top, { fluence }));
    return k === 0
      ? `${v} per cm² per second above ${energyText(e, unit)}`
      : `${v} above ${energyText(e, unit)}`;
  });
  let s = `${tabLabel(sp)}, total: ${parts.join(', ')}.`;
  if (fluence) {
    for (const c of EVENT_COMPS) {
      if (!ids.includes(c)) continue;
      const v = fmt(integ(res, sp, 10, top, { comp: c }));
      s += ` ${COMP[c]}, whole event, above 10 ${unit}: ${v} per cm², not in the total.`;
    }
  }
  return s;
}
