// Planar motion in vacuum, perpendicular to a uniform magnetic field directed
// into the page. Path length, not elapsed time, is the independent variable.
// The signed curvature follows p[GeV/c] = 0.299792458 |q/e| B[T] r[m].
export const fieldSource = {
  label: 'CERN · Measuring momentum from curvature',
  url: 'https://indico.cern.ch/event/438866/contributions/1085165/attachments/1257072/1856194/TrackerDesign_ZDrasal.pdf#page=7',
};
export function orbit(charge, tesla, momentum = 0.1) {
  if (![charge, tesla, momentum].every(Number.isFinite) || momentum <= 0)
    throw new RangeError('Expected finite charge, field and positive momentum.');
  const k = (0.299792458 * charge * tesla) / momentum;
  return {
    radius: k ? 1 / Math.abs(k) : Infinity,
    point(s) {
      return k ? [Math.sin(k * s) / k, (2 * Math.sin((k * s) / 2) ** 2) / k] : [s, 0];
    },
  };
}
