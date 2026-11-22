// The radiation.space chart: a small, purpose-built chart for log spectra and live time series.
// See docs/architecture/charts.md. createChart is the interactive component; the pure helpers are
// exported for apps and tests. A live card that only needs a sparkline imports ./spark.js instead.

export { createChart } from './chart.js';
export {
  layout,
  drawBase,
  drawOverlay,
  hitTest,
  resolveAxes,
  dashFor,
  DASHES,
  DEFAULT_THEME,
} from './render.js';
export { toCSV, toPNG, exportName, figureLayout, drawFigure } from './export.js';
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
