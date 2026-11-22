// The radiation.space chart: a small, purpose-built chart for log spectra and live time series.
// See docs/architecture/charts.md. The pure helpers are exported for apps and tests; the
// interactive component is createChart.

export { makeScale, padDomain, zoomDomain, scaleDomain, toUnit, fromUnit } from './scale.js';
export { logTicks, linearTicks, timeTicks, ticksFor, thin, niceStep, plain, dayLabel } from './ticks.js';
export {
  segments,
  nearestIndex,
  lowerBound,
  yExtent,
  xExtent,
  decimate,
  valid,
  unitGroups,
} from './series.js';
export { describe, dataTable, valueAt, samplePoints } from './describe.js';
