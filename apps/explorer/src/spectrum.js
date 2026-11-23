// The spectrum explorer's view of a model result, as pure functions: what the chart draws (series
// grouped by unit, the app's view), the bin table and its CSV, and the species tab and hidden
// series in the address. No DOM, so apps/explorer/test can check them on real model output.

import { integrate } from '../../../model/index.js';
import { colorOf, dashOf } from '../../shared/palette.js';
import { asciiUnits } from '../../shared/format.js';
import { toCSV } from '../../shared/chart/export.js';

/** Component id -> label, in legend and table order. Colors and dashes are apps/shared/palette.js. */
export const COMP = {
  gcr: 'GCR',
  acr: 'Anomalous cosmic rays',
  sep: 'SEP',
  trapped: 'Trapped (AP8/AE8)',
  albedo: 'Atmospheric albedo',
  secondary: 'Secondary (splash/re-entrant)',
  cxb: 'Cosmic X/γ background',
  solar: 'Sun, quiet continuum',
  flare: 'Sun, flare',
  solar_wind: 'Solar wind',
  geo_plasma: 'GEO hot plasma (worst case)',
  jovian: 'Jovian electrons',
  solar_n: 'Solar-flare neutrons',
  trapped_acr: 'Trapped ACR',
  flare_hxr: 'Flare hard X-rays',
  flare_lines: 'Flare γ lines',
};

/** Components that are a solar event: shown as event fluence in "Event fluence" mode. */
export const EVENT_COMPS = ['sep', 'solar_n'];

/** Species tabs: model key, label. The label, lowercased, is the tab's name in the address. */
export const TABS = [
  ['gamma', 'Photons'],
  ['n', 'Neutrons'],
  ['e-', 'Electrons'],
  ['e+', 'Positrons'],
  ['H', 'Protons'],
  ['He', 'Helium'],
  ['C', 'Carbon'],
  ['O', 'Oxygen'],
  ['Si', 'Silicon'],
  ['Fe', 'Iron'],
  ['pi', 'Pions'],
];

export const tabLabel = (sp) => TABS.find((t) => t[0] === sp)?.[1] ?? sp;

/** Nuclei heavier than protons are given per nucleon. */
export const perNucleon = (sp) => !['gamma', 'n', 'e-', 'e+', 'pi', 'mu', 'H'].includes(sp);

/** Energy unit of a species: MeV, or MeV/n for nuclei. */
export const energyUnit = (sp) => (perNucleon(sp) ? 'MeV/n' : 'MeV');

/** "per energy" of a species: MeV⁻¹, or (MeV/n)⁻¹ for nuclei. */
export const perEnergy = (sp) => (perNucleon(sp) ? '(MeV/n)⁻¹' : 'MeV⁻¹');

/** What the energy axis is: photon energy, or kinetic energy. */
export const energyName = (sp) => (sp === 'gamma' ? 'photon energy' : 'kinetic energy');

/** Lowest energy drawn: photons from 1 keV (the Sun's soft continuum below is in the bin table). */
export const lowestDrawn = (sp) => (sp === 'gamma' ? 1e-3 : 0);

const isEvent = (c, fluence) => fluence && EVENT_COMPS.includes(c);

/** Total of a species: every component, less the event ones in fluence mode (other units). */
export function totalOf(res, sp, fluence) {
  const t = new Float64Array(res.E.length);
  const d = res.data[sp] || {};
  for (const c in d) {
    if (isEvent(c, fluence)) continue;
    for (let i = 0; i < t.length; i++) t[i] += d[c][i];
  }
  return t;
}

/** Integral over [a, b] of one component, or of the Total when `comp` is not given. */
export function integ(res, sp, a, b, { comp = null, fluence = false } = {}) {
  const d = res.data[sp] || {};
  const F = comp ? d[comp] || new Float64Array(res.E.length) : totalOf(res, sp, fluence);
  return integrate(res.E, F, a, b);
}

/** Units of the chart's two groups for a species. */
export function units(sp) {
  const pe = perEnergy(sp);
  return {
    rate: { label: `omni flux (cm⁻² s⁻¹ ${pe})`, csv: asciiUnits(`cm⁻² s⁻¹ ${pe}`) },
    fluence: { label: `event fluence (cm⁻² ${pe})`, csv: asciiUnits(`cm⁻² ${pe} (event fluence)`) },
  };
}

const componentSeries = (c, x, y, fluence) => ({
  id: c,
  label: COMP[c],
  x,
  y,
  color: colorOf(c),
  dash: dashOf(c),
  width: 2,
  unit: isEvent(c, fluence) ? 'fluence' : 'rate',
});

const totalSeries = (x, y) => ({
  id: 'total',
  label: 'Total',
  x,
  y,
  color: colorOf('total'),
  dash: dashOf('total'),
  width: 1,
  unit: 'rate',
  role: 'total',
});

/**
 * The chart spec of one species: a series per component that rises above its floor in the drawn
 * range, the Total when there is more than one, and the app's view: x padded 0.2 decade around the
 * drawn data; y from 1e-12 of the largest rate to half a decade above it, as the Plotly chart had.
 * In fluence mode the event lines have their own range on the right axis: the same 12.5 decades
 * moved by whole decades to hold the largest fluence, so the grid lines serve both axes and a
 * fluence never sets the range of the rates.
 * Series start at the lowest drawn energy, so the readout and the data table never show a Total
 * that includes a component the chart leaves out (the Sun's light below 1 keV).
 * `edges` gives the bin bands that the bin table highlights.
 */
export function chartSpec(res, sp, { fluence = false, edges = [] } = {}) {
  const lo = lowestDrawn(sp);
  let i0 = 0;
  while (i0 < res.E.length && res.E[i0] < lo) i0++;
  const cut = (a) => Array.prototype.slice.call(a, i0);
  const E = cut(res.E);
  const d = res.data[sp] || {};
  const tot = cut(totalOf(res, sp, fluence));
  const rmax = Math.max(0, ...tot);
  let fmax = 0;
  for (const c in d) if (isEvent(c, fluence)) fmax = Math.max(fmax, ...cut(d[c]));
  // the left axis is the rates' (the event's alone when there is no rate at all)
  const top = rmax > 0 ? rmax : fmax;
  const yDom = top > 0 ? [top * 1e-12, top * 10 ** 0.5] : null;
  const floor = yDom ? yDom[0] : 0;
  const fDom = rmax > 0 && fmax > 0 ? yDom.map((v) => v * 10 ** Math.ceil(Math.log10(fmax / rmax))) : null;
  const floorFor = (c) => (fDom && isEvent(c, fluence) ? fDom[0] : floor);
  const series = [];
  let xmin = Infinity;
  let xmax = 0;
  for (const c of Object.keys(COMP)) {
    if (!d[c]) continue;
    const y = cut(d[c]);
    const f = floorFor(c);
    if (!(Math.max(...y) > f)) continue;
    for (let i = 0; i < E.length; i++)
      if (y[i] > f) {
        xmin = Math.min(xmin, E[i]);
        xmax = Math.max(xmax, E[i]);
      }
    series.push(componentSeries(c, E, y, fluence));
  }
  if (series.length > 1) series.push(totalSeries(E, tot));
  const u = units(sp);
  if (fDom) u.fluence = { ...u.fluence, domain: fDom, floor: fDom[0] };
  const pad = 10 ** 0.2;
  return {
    x: {
      label: `${energyName(sp)} (${energyUnit(sp)})`,
      csvName: 'E',
      domain: series.length ? [xmin / pad, xmax * pad] : [1e-3, 1e5],
    },
    y: yDom ? { domain: yDom } : {},
    units: u,
    series,
    floor,
    bands: edges.slice(0, -1).map((x0, k) => ({ id: `b${k}`, x0, x1: edges[k + 1] })),
    empty: 'None at this location',
  };
}

/**
 * The spectrum as CSV: every component of the species on the whole model grid, also those the chart
 * leaves out (below its floor, or photons under 1 keV), and the Total, with a unit per column.
 */
export function spectrumCSV(res, sp, { fluence = false, header = [] } = {}) {
  const d = res.data[sp] || {};
  const series = Object.keys(COMP)
    .filter((c) => d[c])
    .map((c) => componentSeries(c, res.E, d[c], fluence));
  series.push(totalSeries(res.E, totalOf(res, sp, fluence)));
  const spec = {
    x: { type: 'log', label: `${energyName(sp)} (${energyUnit(sp)})`, csvName: 'E' },
    units: units(sp),
    series,
  };
  return toCSV(spec, {
    header: [
      ...header,
      `species ${sp}; E is ${energyName(sp)} in ${energyUnit(sp)}; values on the model's energy grid`,
    ],
  });
}

/** Bin edges from text: positive numbers, sorted. */
export const parseEdges = (s) =>
  String(s)
    .split(/[,\s]+/)
    .map(Number)
    .filter((x) => Number.isFinite(x) && x > 0)
    .sort((a, b) => a - b);

/** The bin table of a species: the components present and a row per bin, Total last. */
export function binTable(res, sp, edges, { fluence = false } = {}) {
  const d = res.data[sp] || {};
  const comps = Object.keys(COMP).filter((c) => d[c]);
  const rows = [];
  for (let k = 0; k < edges.length - 1; k++) {
    const r = { lo: edges[k], hi: edges[k + 1] };
    for (const c of comps) r[c] = integ(res, sp, edges[k], edges[k + 1], { comp: c });
    r.total = integ(res, sp, edges[k], edges[k + 1], { fluence });
    rows.push(r);
  }
  return { sp, comps, rows };
}

/** Event columns of a bin table in fluence mode (in cm⁻² per bin, outside the Total). */
export const eventColumns = (comps, fluence) => comps.filter((c) => isEvent(c, fluence));

/** Header text of a bin table column. */
export function binHeader(c, fluence) {
  if (c === 'total') return fluence ? 'Total (rates)' : 'Total';
  return COMP[c] + (isEvent(c, fluence) ? ' (fluence, cm⁻²)' : '');
}

/** The unit note beside the bin table's title. */
export function binUnitNote(sp, comps, fluence) {
  const ev = eventColumns(comps, fluence);
  return (
    `· ${tabLabel(sp).toLowerCase()}, cm⁻² s⁻¹ per bin` +
    (ev.length ? `; ${ev.map((c) => COMP[c]).join(' and ')} as event fluence, cm⁻² per bin` : '')
  );
}

/**
 * The bin table as CSV. Column names are the plain ids, as they always were; the units move to a
 * `# units:` line, one per column, with event columns marked as fluence outside the total.
 */
export function binsCSV({ sp, comps, rows }, { fluence = false, header = [] } = {}) {
  const ev = eventColumns(comps, fluence);
  const rate = [...comps.filter((c) => !ev.includes(c)), 'total'];
  const unitParts = [`E_lo, E_hi ${energyUnit(sp)}`, `${rate.join(', ')} cm^-2 s^-1`];
  if (ev.length) unitParts.push(`${ev.join(', ')} cm^-2 (event fluence, not in total)`);
  const lines = [
    ...header.map((h) => `# ${h}`),
    `# species ${sp}; E_lo and E_hi are ${energyName(sp)} in ${energyUnit(sp)}; omnidirectional flux integrated over each bin`,
    `# units: ${unitParts.join('; ')}`,
    ['E_lo', 'E_hi', ...comps, 'total'].join(','),
    ...rows.map((r) =>
      [r.lo, r.hi, ...comps.map((c) => r[c]), r.total].map((v) => v.toExponential(4)).join(','),
    ),
  ];
  return lines.join('\n') + '\n';
}

// ---- the address: species tab and hidden series (?sp=iron&hide=acr.gcr)

const slugOf = (sp) => tabLabel(sp).toLowerCase();

/** Read the species tab and its hidden series from a query string. Unknown values are ignored. */
export function readView(search) {
  const q = new URLSearchParams(search);
  const raw = q.get('sp');
  const tab = raw
    ? (TABS.find(([k, l]) => l.toLowerCase() === raw.toLowerCase() || k === raw)?.[0] ?? null)
    : null;
  const known = new Set([...Object.keys(COMP), 'total']);
  const hide = (q.get('hide') ?? '').split('.').filter((id) => known.has(id));
  return { tab, hidden: new Set(hide) };
}

/**
 * Write the species tab and its hidden series into a query string, keeping every other parameter.
 * Protons and nothing hidden are the defaults and are left out. Returns the new search ('' or
 * '?...').
 */
export function writeView(search, { tab, hidden }) {
  const q = new URLSearchParams(search);
  q.delete('sp');
  q.delete('hide');
  if (tab && tab !== 'H') q.set('sp', slugOf(tab));
  const ids = [...(hidden ?? [])].filter(Boolean).sort();
  if (ids.length) q.set('hide', ids.join('.'));
  const s = q.toString();
  return s ? `?${s}` : '';
}
